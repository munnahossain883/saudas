import React, { useMemo, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  PauseCircle,
  PlusCircle,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldOff,
  X,
} from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { MemberAvatar } from '../../components/MemberAvatar';
import {
  IdCardInitialAction,
  PrintableMemberCardModal,
} from '../../components/PrintableMemberCardModal';
import { useApp } from '../../contexts/AppContext';
import {
  adminSetMemberPrivateStatus,
  createOrUpdateMemberPublic,
  generateOrReissueIdCardDoc,
  recordAuditLog,
  setIdCardStatusDoc,
  syncAdminMemberToIdCard,
} from '../../services/firestoreService';
import { BloodGroup, Member, MemberIdCardRecord, PhoneVisibilityStatus } from '../../types';
import { getDefaultAvatarDataUrl } from '../../utils/imageUtils';
import {
  canAdminManageIdCards,
  formatBengaliDate,
  getStatusLabelBn,
  shouldResetPhoneApprovalOnPhoneChange,
  toBengaliNumber,
} from '../../utils/logic';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export const AdminIdCardsPage: React.FC = () => {
  const {
    effectiveRole,
    effectivePermissions,
    hasPermission,
    isSuperAdmin,
    members,
    privateMembers,
    memberIdCards,
    designations,
    addToast,
  } = useApp();

  const canManageCards =
    isSuperAdmin ||
    hasPermission('id_cards.manage') ||
    hasPermission('members.edit');
  const canViewCards =
    canManageCards ||
    hasPermission('id_cards.view') ||
    canAdminManageIdCards(effectiveRole, effectivePermissions);

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'active' | 'unissued' | 'expired' | 'suspended' | 'revoked'
  >('all');
  const [selectedCard, setSelectedCard] = useState<MemberIdCardRecord | null>(null);
  const [cardInitialAction, setCardInitialAction] = useState<IdCardInitialAction>('preview');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [statusModalTarget, setStatusModalTarget] = useState<{
    card: MemberIdCardRecord;
    mode: 'suspended' | 'revoked';
  } | null>(null);
  const [statusReason, setStatusReason] = useState('প্রশাসনিক সিদ্ধান্তে নিষ্ক্রিয় করা হয়েছে');

  // Inline Edit Photo & Card Details state
  const [editingTarget, setEditingTarget] = useState<{
    member: Member;
    card: MemberIdCardRecord | null;
  } | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [initialEditPhone, setInitialEditPhone] = useState('');
  const [editAreaAddress, setEditAreaAddress] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editBloodGroup, setEditBloodGroup] = useState<BloodGroup>('O+');
  const [editBloodGroupConsent, setEditBloodGroupConsent] = useState(true);
  const [editPublicContactConsent, setEditPublicContactConsent] = useState(false);
  const [editPhoneVisibilityApproved, setEditPhoneVisibilityApproved] = useState(false);
  const [editWhatsappConsent, setEditWhatsappConsent] = useState(false);
  const [editWhatsappEnabled, setEditWhatsappEnabled] = useState(false);
  const [editIssueDate, setEditIssueDate] = useState('');
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [editPhotoThumb, setEditPhotoThumb] = useState('');
  const [editPhotoStamp, setEditPhotoStamp] = useState('');
  const [photoUploadBusy, setPhotoUploadBusy] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  const cardByMemberId = useMemo(() => {
    const map: Record<string, MemberIdCardRecord> = {};
    for (const c of memberIdCards) {
      map[c.memberId || c.id] = c;
    }
    return map;
  }, [memberIdCards]);

  const isCardExpired = (c: MemberIdCardRecord | null) =>
    Boolean(c && (c.status === 'expired' || (c.status === 'active' && c.expiryDate < todayIso)));

  const stats = useMemo(() => {
    const approvedCount = members.filter((m) => m.status === 'approved').length;
    const activeCardsCount = memberIdCards.filter(
      (c) => c.status === 'active' && c.memberStatus === 'approved' && c.expiryDate >= todayIso
    ).length;
    const expiredCardsCount = memberIdCards.filter(
      (c) => c.status === 'expired' || (c.status === 'active' && c.expiryDate < todayIso)
    ).length;
    const suspendedCardsCount = memberIdCards.filter((c) => c.status === 'suspended').length;
    const revokedCardsCount = memberIdCards.filter((c) => c.status === 'revoked').length;
    const unissuedCount = members.filter(
      (m) => m.status === 'approved' && !cardByMemberId[m.id]
    ).length;
    return {
      approvedCount,
      activeCardsCount,
      expiredCardsCount,
      suspendedCardsCount,
      revokedCardsCount,
      unissuedCount,
    };
  }, [members, memberIdCards, cardByMemberId, todayIso]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members
      .map((m) => ({ member: m, card: cardByMemberId[m.id] || null }))
      .filter(({ member, card }) => {
        const expired = isCardExpired(card);
        if (filterMode === 'active') {
          if (!card || card.status !== 'active' || expired || member.status !== 'approved') return false;
        } else if (filterMode === 'unissued') {
          if (member.status !== 'approved' || Boolean(card)) return false;
        } else if (filterMode === 'expired') {
          if (!expired) return false;
        } else if (filterMode === 'suspended') {
          if (!card || card.status !== 'suspended') return false;
        } else if (filterMode === 'revoked') {
          if (!card || card.status !== 'revoked') return false;
        }

        if (!q) return true;
        return (
          member.name.toLowerCase().includes(q) ||
          member.memberIdCode.toLowerCase().includes(q) ||
          (card?.cardNumber || '').toLowerCase().includes(q) ||
          member.designation.toLowerCase().includes(q)
        );
      });
  }, [members, cardByMemberId, search, filterMode, todayIso]);

  if (!canViewCards) {
    return (
      <div className="bg-white border border-red-200 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900">প্রবেশাধিকার সংরক্ষিত</h1>
        <p className="text-sm text-slate-600">
          সদস্যদের প্রাইভেট ডিজিটাল আইডি কার্ড দেখার বা পরিচালনার অনুমতি আপনার বর্তমানে নির্ধারিত দায়িত্বে নেই।
        </p>
      </div>
    );
  }

  const openCardModal = (card: MemberIdCardRecord, action: IdCardInitialAction) => {
    setCardInitialAction(action);
    setSelectedCard(card);
  };

  const openEditDetailsModal = (member: Member, card: MemberIdCardRecord | null) => {
    const priv = member.uid ? privateMembers[member.uid] : undefined;
    setEditingTarget({ member, card });
    setEditName(card?.fullName || member.name);
    setEditDesignation(card?.designation || member.designation);
    const resolvedPhone = (
      card?.phoneNumber ||
      card?.phone ||
      priv?.phoneNumber ||
      priv?.phone ||
      member.phoneNumber ||
      member.phone ||
      ''
    ).trim();
    const consent =
      card?.phoneVisibilityConsent !== undefined
        ? Boolean(card.phoneVisibilityConsent)
        : card?.publicContactConsent !== undefined
        ? Boolean(card.publicContactConsent)
        : member.phoneVisibilityConsent !== undefined
        ? Boolean(member.phoneVisibilityConsent)
        : Boolean(member.publicContactConsent);
    const approved = Boolean(
      (card?.phoneVisibilityApproved ?? member.phoneVisibilityApproved) && consent
    );
    const waConsent = Boolean(card?.whatsappConsent ?? member.whatsappConsent);
    const waEnabled = Boolean(
      (card?.whatsappEnabled ?? member.whatsappEnabled) && waConsent && approved
    );

    setEditPhone(resolvedPhone);
    setInitialEditPhone(resolvedPhone);
    setEditAreaAddress(
      (
        card?.area ||
        card?.presentAddress ||
        member.area ||
        priv?.presentAddress ||
        priv?.address ||
        member.presentAddress ||
        ''
      ).trim()
    );
    setEditDob(card?.dob || priv?.dob || member.dob || '');
    setEditBloodGroup(card?.bloodGroup || member.bloodGroup);
    setEditBloodGroupConsent(
      card?.bloodGroupConsent !== undefined
        ? Boolean(card.bloodGroupConsent)
        : member.bloodGroupConsent !== undefined
        ? Boolean(member.bloodGroupConsent)
        : true
    );
    setEditPublicContactConsent(consent);
    setEditPhoneVisibilityApproved(approved);
    setEditWhatsappConsent(waConsent);
    setEditWhatsappEnabled(waEnabled);
    setEditIssueDate(card?.issueDate || '');
    setEditExpiryDate(card?.expiryDate || '');
    setEditPhoto(
      (card?.photo && card.photo.trim()) ||
        (priv?.photo && priv.photo.trim()) ||
        member.photo ||
        ''
    );
    setEditPhotoThumb(
      (card?.photoThumbUrl && card.photoThumbUrl.trim()) ||
        (priv?.photoThumbUrl && priv.photoThumbUrl.trim()) ||
        member.photoThumbUrl ||
        ''
    );
    setEditPhotoStamp(card?.photoUpdatedAt || priv?.photoUpdatedAt || member.photoUpdatedAt || '');
  };

  const handleSaveEditedDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingDetails || photoUploadBusy || !editingTarget || !editName.trim()) return;
    setSavingDetails(true);
    try {
      const { member } = editingTarget;
      const stamp = editPhotoStamp || String(Date.now());
      const unifiedAddr = editAreaAddress.trim() || member.area || 'যশোর';
      const cleanPhone = editPhone.trim();
      const consent = Boolean(editPublicContactConsent);
      const approved = Boolean(consent && editPhoneVisibilityApproved && cleanPhone);
      const waConsent = Boolean(editWhatsappConsent);
      const waEnabled = Boolean(approved && waConsent && editWhatsappEnabled);
      const visStatus: PhoneVisibilityStatus = !consent
        ? 'consent_missing'
        : approved
        ? 'approved'
        : 'pending_review';

      const updatedMember: Member = {
        ...member,
        name: editName.trim(),
        designation: editDesignation.trim() || member.designation,
        phone: cleanPhone,
        phoneNumber: cleanPhone,
        publicPhone: member.status === 'approved' && approved ? cleanPhone : '',
        publicContactConsent: consent,
        phoneVisibilityConsent: consent,
        phoneVisibilityApproved: approved,
        phoneVisibilityStatus: visStatus,
        whatsappConsent: waConsent,
        whatsappEnabled: waEnabled,
        area: unifiedAddr,
        presentAddress: unifiedAddr,
        dob: editDob.trim(),
        bloodGroup: editBloodGroup,
        bloodGroupConsent: editBloodGroupConsent,
        photo: editPhoto.trim() || member.photo,
        photoThumbUrl:
          editPhotoThumb.trim() ||
          (editPhoto.trim() === (member.photo || '').trim() ? member.photoThumbUrl || '' : ''),
        photoUpdatedAt: stamp,
      };

      await createOrUpdateMemberPublic(updatedMember, false);
      const parallelFollowUps: Promise<unknown>[] = [
        syncAdminMemberToIdCard(updatedMember, {
          issueDate: editIssueDate.trim() || undefined,
          expiryDate: editExpiryDate.trim() || undefined,
        }),
        recordAuditLog('ADMIN_SYNC_ID_CARD_DETAILS', 'member_id_cards', updatedMember.id, undefined, {
          name: updatedMember.name,
          designation: updatedMember.designation,
          publicContactConsent: consent,
          phoneVisibilityApproved: approved,
          whatsappEnabled: waEnabled,
        }),
      ];

      if (updatedMember.uid) {
        const hasPriv = Boolean(privateMembers[updatedMember.uid]);
        parallelFollowUps.push(
          adminSetMemberPrivateStatus(
            updatedMember.uid,
            {
              status: updatedMember.status,
              role: 'member',
              name: updatedMember.name,
              designation: updatedMember.designation,
              phone: cleanPhone,
              phoneNumber: cleanPhone,
              publicContactConsent: consent,
              phoneVisibilityConsent: consent,
              phoneVisibilityApproved: approved,
              phoneVisibilityStatus: visStatus,
              whatsappConsent: waConsent,
              whatsappEnabled: waEnabled,
              area: unifiedAddr,
              address: unifiedAddr,
              presentAddress: unifiedAddr,
              dob: updatedMember.dob,
              bloodGroup: updatedMember.bloodGroup,
              bloodGroupConsent: updatedMember.bloodGroupConsent,
              photo: updatedMember.photo,
              photoThumbUrl: updatedMember.photoThumbUrl,
              photoUpdatedAt: stamp,
            },
            !hasPriv
          )
        );
      }

      await Promise.all(parallelFollowUps);

      addToast({
        type: 'success',
        title: 'সদস্যের ছবি ও আইডি কার্ডের তথ্য হালনাগাদ হয়েছে',
        message: 'সদস্য প্রোফাইল, ডিজিটাল আইডি কার্ড ও কিউআর যাচাইকরণ তথ্য সিঙ্ক হয়েছে।',
      });
      setEditingTarget(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'হালনাগাদ ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSavingDetails(false);
    }
  };

  const handleGenerateOrReissue = async (member: Member, existingCard?: MemberIdCardRecord | null) => {
    if (member.status !== 'approved') {
      addToast({
        type: 'error',
        title: 'অকার্যকর সদস্য',
        message: 'স্থগিত বা নিষিদ্ধ সদস্যের জন্য সক্রিয় আইডি কার্ড ইস্যু করা যাবে না।',
      });
      return;
    }

    setProcessingId(member.id);
    try {
      const priv = member.uid ? privateMembers[member.uid] : undefined;
      const unifiedAddr = (
        member.area ||
        priv?.presentAddress ||
        priv?.address ||
        member.presentAddress ||
        'যশোর'
      ).trim();
      const issued = await generateOrReissueIdCardDoc({
        member: {
          ...member,
          area: unifiedAddr,
          presentAddress: unifiedAddr,
          dob: priv?.dob || member.dob,
          photo: (priv?.photo && priv.photo.trim()) || member.photo,
          photoUpdatedAt: priv?.photoUpdatedAt || member.photoUpdatedAt,
        },
        existingCard,
        privatePhone: priv?.phone || member.phone || '',
      });
      addToast({
        type: 'success',
        title: existingCard
          ? 'আইডি কার্ড পুনঃইস্যু সম্পন্ন হয়েছে'
          : 'নতুন ডিজিটাল আইডি কার্ড তৈরি হয়েছে',
        message: existingCard
          ? `${member.name}-এর পূর্বের কার্ড টোকেন বাতিল করে নতুন কার্ড (${issued.cardNumber}) চালু হয়েছে।`
          : `${member.name}-এর জন্য কার্ড (${issued.cardNumber}) সক্রিয় হয়েছে।`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'কার্ড ইস্যু ব্যর্থ',
        message: err instanceof Error ? err.message : 'পুনরায় চেষ্টা করুন।',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleActivateCard = async (card: MemberIdCardRecord) => {
    setProcessingId(card.memberId || card.id);
    try {
      await setIdCardStatusDoc(card, 'active');
      addToast({
        type: 'success',
        title: 'ডিজিটাল আইডি কার্ড সক্রিয় হয়েছে',
        message: `${card.fullName}-এর কার্ড (${card.cardNumber}) এখন ব্যবহারযোগ্য ও বৈধ।`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সক্রিয় করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalTarget) return;
    const { card, mode } = statusModalTarget;
    setProcessingId(card.memberId || card.id);
    try {
      await setIdCardStatusDoc(card, mode, statusReason.trim());
      addToast({
        type: 'warning',
        title: mode === 'suspended' ? 'আইডি কার্ড সাময়িক স্থগিত করা হয়েছে' : 'আইডি কার্ড বাতিল করা হয়েছে',
        message:
          mode === 'suspended'
            ? `${card.fullName}-এর কিউআর যাচাইয়ে এখন "সাময়িক স্থগিত (Suspended)" প্রদর্শিত হবে।`
            : `${card.fullName}-এর কিউআর যাচাইয়ে এখন "বাতিলকৃত (Revoked)" প্রদর্শিত হবে।`,
      });
      setStatusModalTarget(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'কার্ড অবস্থা পরিবর্তন ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">প্রাইভেট ডিজিটাল আইডি কার্ড ব্যবস্থাপনা</h1>
          <p className="text-xs text-slate-500">
            সদস্যের ছবি ও তথ্য আপডেট, কার্ড তৈরি/পুনঃইস্যু, PDF ডাউনলোড, প্রিন্ট, সক্রিয়, সাময়িক স্থগিত ও বাতিল করুন।
          </p>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">অনুমোদিত সদস্য</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {toBengaliNumber(stats.approvedCount)}
          </p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-2xl p-4">
          <p className="text-xs text-emerald-700 font-semibold">সক্রিয় কার্ড</p>
          <p className="text-2xl font-bold text-emerald-800 mt-1 tabular-nums">
            {toBengaliNumber(stats.activeCardsCount)}
          </p>
        </div>
        <div className="bg-white border border-blue-200 rounded-2xl p-4">
          <p className="text-xs text-blue-700 font-semibold">ইস্যু অপেক্ষমাণ</p>
          <p className="text-2xl font-bold text-blue-900 mt-1 tabular-nums">
            {toBengaliNumber(stats.unissuedCount)}
          </p>
        </div>
        <div className="bg-white border border-amber-200 rounded-2xl p-4">
          <p className="text-xs text-amber-700 font-semibold">সাময়িক স্থগিত</p>
          <p className="text-2xl font-bold text-amber-800 mt-1 tabular-nums">
            {toBengaliNumber(stats.suspendedCardsCount)}
          </p>
        </div>
        <div className="bg-white border border-red-200 rounded-2xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-red-700 font-semibold">বাতিলকৃত কার্ড</p>
          <p className="text-2xl font-bold text-red-700 mt-1 tabular-nums">
            {toBengaliNumber(stats.revokedCardsCount)}
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="সদস্যের নাম, সদস্য আইডি (SAUDAS-2026-...) বা কার্ড নম্বর দিয়ে খুঁজুন..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <select
          value={filterMode}
          onChange={(e) => setFilterMode(e.target.value as typeof filterMode)}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          aria-label="কার্ডের অবস্থা অনুযায়ী ফিল্টার"
        >
          <option value="all">সকল সদস্য ({toBengaliNumber(members.length)})</option>
          <option value="active">সক্রিয় কার্ড ({toBengaliNumber(stats.activeCardsCount)})</option>
          <option value="unissued">ইস্যু হয়নি ({toBengaliNumber(stats.unissuedCount)})</option>
          <option value="expired">মেয়াদোত্তীর্ণ ({toBengaliNumber(stats.expiredCardsCount)})</option>
          <option value="suspended">সাময়িক স্থগিত ({toBengaliNumber(stats.suspendedCardsCount)})</option>
          <option value="revoked">বাতিলকৃত ({toBengaliNumber(stats.revokedCardsCount)})</option>
        </select>
      </div>

      {/* Member ID Card Registry Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
              <th className="py-3 px-4 font-bold">সদস্য ও আইডি</th>
              <th className="py-3 px-4 font-bold">পদবী ও সদস্য অবস্থা</th>
              <th className="py-3 px-4 font-bold">কার্ড নম্বর ও মেয়াদ</th>
              <th className="py-3 px-4 font-bold">কার্ডের অবস্থা</th>
              <th className="py-3 px-4 font-bold text-right">ব্যবস্থাপনা</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ member, card }) => {
              const expired = isCardExpired(card) || member.status === 'expired';
              const isCardActive = Boolean(
                card && card.status === 'active' && !expired && member.status === 'approved'
              );
              const isSuspended = card?.status === 'suspended' || member.status === 'suspended';
              const isBusy = processingId === member.id;

              return (
                <tr key={member.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <MemberAvatar
                        src={(card?.photo && card.photo.trim()) || member.photo}
                        thumbUrl={(card?.photoThumbUrl && card.photoThumbUrl.trim()) || member.photoThumbUrl}
                        name={member.name}
                        version={card?.photoUpdatedAt || member.photoUpdatedAt}
                        className="w-9 h-9 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{member.name}</p>
                        <p className="text-[11px] font-mono text-emerald-800">{member.memberIdCode}</p>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-800">{member.designation}</p>
                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                        member.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-800'
                          : member.status === 'suspended'
                          ? 'bg-amber-50 text-amber-800'
                          : member.status === 'expired'
                          ? 'bg-orange-50 text-orange-800'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      সদস্য: {getStatusLabelBn(member.status)}
                    </span>
                  </td>

                  <td className="py-3 px-4">
                    {card ? (
                      <div className="space-y-0.5">
                        <p className="font-mono font-bold text-slate-800 text-xs">{card.cardNumber}</p>
                        <p className="text-[11px] text-slate-500">
                          মেয়াদ: {formatBengaliDate(card.expiryDate)}
                          {card.reissueCount > 0
                            ? ` • পুনঃইস্যু (${toBengaliNumber(card.reissueCount)})`
                            : ''}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">এখনো কার্ড তৈরি হয়নি</span>
                    )}
                  </td>

                  <td className="py-3 px-4">
                    {!card ? (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-bold">
                        ইস্যু অপেক্ষমাণ
                      </span>
                    ) : isCardActive ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                        <BadgeCheck className="w-3 h-3" />
                        সক্রিয় (Valid)
                      </span>
                    ) : isSuspended ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold">
                        <PauseCircle className="w-3 h-3" />
                        সাময়িক স্থগিত (Suspended)
                      </span>
                    ) : expired ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[11px] font-bold">
                        <ShieldAlert className="w-3 h-3" />
                        মেয়াদোত্তীর্ণ (Expired)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-700 text-[11px] font-bold">
                        <ShieldOff className="w-3 h-3" />
                        বাতিলকৃত (Revoked)
                      </span>
                    )}
                  </td>

                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {canManageCards && (
                        <button
                          type="button"
                          onClick={() => openEditDetailsModal(member, card)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                          title="ছবি ও কার্ডের তথ্য সম্পাদনা"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-emerald-700" />
                          <span className="hidden xl:inline">ছবি ও তথ্য</span>
                        </button>
                      )}

                      {card && (
                        <>
                          <button
                            type="button"
                            onClick={() => openCardModal(card, 'preview')}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                            title="কার্ড প্রিভিউ"
                          >
                            <Eye className="w-3.5 h-3.5 text-emerald-700" />
                            <span>দেখুন</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openCardModal(card, 'download-pdf')}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold cursor-pointer"
                            title="PDF ডাউনলোড"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">PDF</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openCardModal(card, 'print-both')}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                            title="দুই পাশ প্রিন্ট"
                          >
                            <Printer className="w-3.5 h-3.5 text-emerald-700" />
                          </button>
                        </>
                      )}

                      {member.status === 'approved' && canManageCards && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleGenerateOrReissue(member, card)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${
                            card
                              ? 'border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                              : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                          }`}
                        >
                          {card ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>{isBusy ? 'প্রস্তুত...' : 'পুনঃইস্যু'}</span>
                            </>
                          ) : (
                            <>
                              <PlusCircle className="w-3.5 h-3.5" />
                              <span>{isBusy ? 'তৈরি হচ্ছে...' : 'কার্ড তৈরি'}</span>
                            </>
                          )}
                        </button>
                      )}

                      {card && card.status === 'active' && canManageCards && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setStatusModalTarget({ card, mode: 'suspended' });
                              setStatusReason('প্রশাসনিক কারণে সাময়িক স্থগিত করা হয়েছে');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                            title="কার্ড সাময়িক স্থগিত করুন"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>স্থগিত</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setStatusModalTarget({ card, mode: 'revoked' });
                              setStatusReason('প্রশাসনিক সিদ্ধান্তে বাতিল করা হয়েছে');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                            title="কার্ড বাতিল করুন"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>বাতিল</span>
                          </button>
                        </>
                      )}

                      {card && card.status !== 'active' && member.status === 'approved' && canManageCards && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleActivateCard(card)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>সক্রিয় করুন</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                  <Award className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  কোনো সদস্য বা আইডি কার্ড পাওয়া যায়নি।
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Edit Photo & Card Details Modal (Mobile-Safe Sticky Header / Scrollable Body / Sticky Footer) */}
      {editingTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-2.5 sm:p-4">
          <form
            onSubmit={handleSaveEditedDetails}
            className="bg-white rounded-2xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-100 bg-white">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                ছবি ও আইডি কার্ডের তথ্য হালনাগাদ ({editingTarget.member.memberIdCode})
              </h2>
              <button
                type="button"
                onClick={() => setEditingTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
              <ImageUploadField
                folder="profiles"
                label="সদস্যের ছবি (JPG, JPEG, PNG, WebP)"
                hint="ছবি আপলোডের পর সংরক্ষণ বাটনে ক্লিক করলে প্রোফাইল ও আইডি কার্ড সিঙ্ক হবে।"
                previewVariant="avatar"
                defaultFallbackUrl={getDefaultAvatarDataUrl(editName || editingTarget.member.name || 'সদস্য')}
                value={editPhoto}
                onChange={(url) => {
                  setEditPhoto(url);
                  if (!url) setEditPhotoThumb('');
                  setEditPhotoStamp(String(Date.now()));
                }}
                onThumbnailChange={setEditPhotoThumb}
                onBusyChange={setPhotoUploadBusy}
                disabled={savingDetails}
                buttonLabel="নতুন ছবি আপলোড করুন"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">পূর্ণ নাম *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">পদবী *</label>
                  <select
                    value={editDesignation}
                    onChange={(e) => setEditDesignation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {designations.map((d) => (
                      <option key={d.id} value={d.title}>
                        {d.title}
                      </option>
                    ))}
                    {!designations.some((d) => d.title === editDesignation) && (
                      <option value={editDesignation}>{editDesignation}</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মোবাইল</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => {
                      const nextPhone = e.target.value;
                      setEditPhone(nextPhone);
                      if (
                        shouldResetPhoneApprovalOnPhoneChange(initialEditPhone, nextPhone) &&
                        editPhoneVisibilityApproved
                      ) {
                        setEditPhoneVisibilityApproved(false);
                        setEditWhatsappEnabled(false);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">রক্তের গ্রুপ</label>
                  <select
                    value={editBloodGroup}
                    onChange={(e) => setEditBloodGroup(e.target.value as BloodGroup)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">জন্ম তারিখ</label>
                  <input
                    type="date"
                    value={editDob}
                    onChange={(e) => setEditDob(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">এলাকা / ঠিকানা *</label>
                <input
                  type="text"
                  required
                  value={editAreaAddress}
                  onChange={(e) => setEditAreaAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {editingTarget.card && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">কার্ড ইস্যু তারিখ</label>
                    <input
                      type="date"
                      value={editIssueDate}
                      onChange={(e) => setEditIssueDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">মেয়াদ উত্তীর্ণের তারিখ</label>
                    <input
                      type="date"
                      value={editExpiryDate}
                      onChange={(e) => setEditExpiryDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editBloodGroupConsent}
                    onChange={(e) => setEditBloodGroupConsent(e.target.checked)}
                  />
                  <span>ডিজিটাল আইডি কার্ডে রক্তের গ্রুপ প্রদর্শন সক্রিয় রাখুন</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editPublicContactConsent}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditPublicContactConsent(checked);
                      if (!checked) {
                        setEditPhoneVisibilityApproved(false);
                        setEditWhatsappEnabled(false);
                      }
                    }}
                  />
                  <span>পাবলিক তালিকা ও QR যাচাইকরণ পেজে মোবাইল নম্বর প্রদর্শনের সম্মতি (সদস্য সম্মতি)</span>
                </label>

                <label
                  className={`flex items-center gap-2 text-xs ${
                    editPublicContactConsent && editPhone.trim()
                      ? 'text-emerald-900 font-semibold cursor-pointer'
                      : 'text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!editPublicContactConsent || !editPhone.trim()}
                    checked={editPublicContactConsent && editPhoneVisibilityApproved}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditPhoneVisibilityApproved(checked);
                      if (!checked) setEditWhatsappEnabled(false);
                    }}
                  />
                  <span>অ্যাডমিন অনুমোদন: ডিরেক্টরি ও QR যাচাইকরণ পেজে ফোন প্রকাশ করুন</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editWhatsappConsent}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditWhatsappConsent(checked);
                      if (!checked) setEditWhatsappEnabled(false);
                    }}
                  />
                  <span>সদস্যের WhatsApp যোগাযোগ সম্মতি সক্রিয়</span>
                </label>

                <label
                  className={`flex items-center gap-2 text-xs ${
                    editPublicContactConsent &&
                    editPhoneVisibilityApproved &&
                    editWhatsappConsent &&
                    editPhone.trim()
                      ? 'text-emerald-800 font-semibold cursor-pointer'
                      : 'text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={
                      !editPublicContactConsent ||
                      !editPhoneVisibilityApproved ||
                      !editWhatsappConsent ||
                      !editPhone.trim()
                    }
                    checked={
                      editPublicContactConsent &&
                      editPhoneVisibilityApproved &&
                      editWhatsappConsent &&
                      editWhatsappEnabled
                    }
                    onChange={(e) => setEditWhatsappEnabled(e.target.checked)}
                  />
                  <span>WhatsApp যোগাযোগ বাটন সক্রিয় করুন</span>
                </label>
              </div>
            </div>

            <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-white flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingDetails || photoUploadBusy}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {savingDetails ? 'সংরক্ষণ হচ্ছে...' : photoUploadBusy ? 'ছবি আপলোড হচ্ছে...' : 'সংরক্ষণ ও আইডি কার্ড সিঙ্ক করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Suspend / Revoke Confirmation Modal */}
      {statusModalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmStatusUpdate}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200"
          >
            <div
              className={`flex items-center gap-2.5 ${
                statusModalTarget.mode === 'suspended' ? 'text-amber-700' : 'text-red-700'
              }`}
            >
              {statusModalTarget.mode === 'suspended' ? (
                <PauseCircle className="w-5 h-5" />
              ) : (
                <ShieldOff className="w-5 h-5" />
              )}
              <h2 className="text-lg font-bold">
                {statusModalTarget.mode === 'suspended'
                  ? 'ডিজিটাল আইডি কার্ড সাময়িক স্থগিত করুন'
                  : 'ডিজিটাল আইডি কার্ড বাতিল করুন'}
              </h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              সদস্য <strong>{statusModalTarget.card.fullName}</strong> ({statusModalTarget.card.cardNumber})-এর
              কার্ড {statusModalTarget.mode === 'suspended' ? 'সাময়িক স্থগিত' : 'বাতিল'} করলে
              সদস্য এটি ব্যবহার করতে পারবেন না এবং কিউআর যাচাইয়ে{' '}
              <strong>
                {statusModalTarget.mode === 'suspended'
                  ? '"সাময়িক স্থগিত (Suspended)"'
                  : '"বাতিলকৃত (Revoked)"'}
              </strong>{' '}
              প্রদর্শিত হবে।
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">কারণ উল্লেখ করুন</label>
              <input
                type="text"
                required
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStatusModalTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="submit"
                disabled={processingId === (statusModalTarget.card.memberId || statusModalTarget.card.id)}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                  statusModalTarget.mode === 'suspended'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {statusModalTarget.mode === 'suspended'
                  ? 'কার্ড স্থগিত করুন'
                  : 'কার্ড বাতিল করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedCard && (
        <PrintableMemberCardModal
          card={selectedCard}
          initialAction={cardInitialAction}
          onClose={() => setSelectedCard(null)}
        />
      )}
    </div>
  );
};
