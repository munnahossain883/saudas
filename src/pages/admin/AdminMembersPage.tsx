import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Ban,
  CheckCircle2,
  Edit3,
  Link2,
  Link2Off,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Tag,
  Unlink,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { MemberAvatar } from '../../components/MemberAvatar';
import { Pagination } from '../../components/Pagination';
import { PrintableMemberCardModal } from '../../components/PrintableMemberCardModal';
import { useApp } from '../../contexts/AppContext';
import {
  adminLinkMemberToUserAccount,
  adminReconcileMemberStatusInconsistencies,
  adminSetMemberPrivateStatus,
  adminSyncRegisteredUserMembership,
  adminUnlinkMemberAccount,
  adminUpdateMemberLifecycleStatus,
  createOrUpdateMemberPublic,
  generateOrReissueIdCardDoc,
  recordAuditLog,
  syncAdminMemberToIdCard,
  syncMemberStatusToIdCard,
  upsertMemberDirectoryContactAndClaim,
} from '../../services/firestoreService';
import {
  BloodGroup,
  Member,
  MemberIdCardRecord,
  MemberRegistrationStatus,
  PhoneVisibilityStatus,
  RegisteredUserAccount,
  UserRole,
} from '../../types';
import { getDefaultAvatarDataUrl } from '../../utils/imageUtils';
import {
  canLinkUserToMember,
  computeMemberIntegrityAudit,
  detectMemberStatusInconsistencies,
  filterMembersWithRegistrationStatus,
  getExpectedMembershipStatusForMember,
  getPhoneVisibilityStatusLabelBn,
  getStatusLabelBn,
  isAdminAssignmentActive,
  paginateItems,
  resolveMemberPhoneVisibilityStatus,
  resolveMemberRegistrationMap,
  shouldResetPhoneApprovalOnPhoneChange,
  toBengaliNumber,
} from '../../utils/logic';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

function getRegistrationBadgeClass(status: MemberRegistrationStatus): string {
  switch (status) {
    case 'linked':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'needs_verification':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'link_conflict':
      return 'bg-red-100 text-red-700 border-red-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export const AdminMembersPage: React.FC = () => {
  const {
    members,
    registeredUsers,
    privateMembers,
    directoryPrivateMap,
    uidMemberLinks,
    memberIdCards,
    adminRoles,
    designations,
    firebaseUser,
    isSuperAdmin,
    hasPermission,
    addToast,
  } = useApp();

  const canEditMemberAccounts = isSuperAdmin || hasPermission('members.edit');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [registrationFilter, setRegistrationFilter] = useState<'all' | MemberRegistrationStatus>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [selectedIdCard, setSelectedIdCard] = useState<MemberIdCardRecord | null>(null);

  // Form fields for add/edit member
  const [name, setName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [initialContactEmail, setInitialContactEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [initialPhone, setInitialPhone] = useState('');
  const [memberIdCode, setMemberIdCode] = useState('');
  const [designation, setDesignation] = useState('সদস্য');
  const [committeeType, setCommitteeType] = useState<Member['committeeType']>('general');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [areaAddress, setAreaAddress] = useState('রামপুর, যশোর');
  const [dob, setDob] = useState('');
  const [joinedDate, setJoinedDate] = useState('');
  const [profession, setProfession] = useState('সমাজসেবক');
  const [memberStatus, setMemberStatus] = useState<'approved' | 'suspended' | 'banned' | 'expired'>('approved');
  const [statusReason, setStatusReason] = useState('');
  const [photo, setPhoto] = useState('');
  const [photoThumbUrl, setPhotoThumbUrl] = useState('');
  const [photoUpdatedAt, setPhotoUpdatedAt] = useState('');
  const [serialNo, setSerialNo] = useState(75);
  const [publicContactConsent, setPublicContactConsent] = useState(false);
  const [phoneVisibilityApproved, setPhoneVisibilityApproved] = useState(false);
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [whatsappEnabled, setWhatsappEnabled] = useState(false);
  const [bloodGroupConsent, setBloodGroupConsent] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isAvailableForBlood, setIsAvailableForBlood] = useState(true);
  const [photoUploadBusy, setPhotoUploadBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  // Status Action Modal & Safe Reconciliation State
  const [statusActionModal, setStatusActionModal] = useState<{
    member: Member;
    nextStatus: 'approved' | 'suspended' | 'banned' | 'expired';
    reason: string;
  } | null>(null);
  const [updatingStatusBusy, setUpdatingStatusBusy] = useState(false);
  const [showReconcileModal, setShowReconcileModal] = useState(false);
  const [reconcilingBusy, setReconcilingBusy] = useState(false);

  // Searchable Registered User Linking Panel State
  const [showUserPicker, setShowUserPicker] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [pendingNewLinkUser, setPendingNewLinkUser] = useState<RegisteredUserAccount | null>(null);
  const [linkingBusy, setLinkingBusy] = useState(false);
  const [confirmUnlinkMember, setConfirmUnlinkMember] = useState<Member | null>(null);

  const statusInconsistencies = useMemo(
    () =>
      detectMemberStatusInconsistencies({
        members,
        privateMembers,
        registeredUsers,
        memberIdCards,
        uidMemberLinks,
      }),
    [members, privateMembers, registeredUsers, memberIdCards, uidMemberLinks]
  );

  const integrityAuditMap = useMemo(
    () =>
      computeMemberIntegrityAudit({
        members,
        privateMembers,
        registeredUsers,
        memberIdCards,
        uidMemberLinks,
      }),
    [members, privateMembers, registeredUsers, memberIdCards, uidMemberLinks]
  );

  const registrationMap = useMemo(
    () =>
      resolveMemberRegistrationMap({
        members,
        registeredUsers,
        privateMembers,
        directoryPrivateMap,
      }),
    [members, registeredUsers, privateMembers, directoryPrivateMap]
  );

  const regStats = useMemo(() => {
    let linked = 0;
    let unregistered = 0;
    let needsVerification = 0;
    let linkConflict = 0;
    for (const m of members) {
      const reg = registrationMap[m.id]?.registrationStatus || 'unregistered';
      if (reg === 'linked') linked++;
      else if (reg === 'needs_verification') needsVerification++;
      else if (reg === 'link_conflict') linkConflict++;
      else unregistered++;
    }
    return { linked, unregistered, needsVerification, linkConflict };
  }, [members, registrationMap]);

  const filtered = useMemo(
    () =>
      filterMembersWithRegistrationStatus({
        members,
        registrationMap,
        search,
        statusFilter,
        registrationFilter,
      }),
    [members, registrationMap, search, statusFilter, registrationFilter]
  );

  const paginated = useMemo(() => paginateItems(filtered, currentPage, 20), [filtered, currentPage]);

  const filteredPickerUsers = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    return registeredUsers.filter((u) => {
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.memberIdCode || '').toLowerCase().includes(q)
      );
    });
  }, [registeredUsers, userSearchQuery]);

  const openEditModal = (m: Member) => {
    setIsAddingNew(false);
    setEditingMember(m);
    const priv = m.uid ? privateMembers[m.uid] : undefined;
    const reg = registrationMap[m.id];
    const resolvedEmail = (
      directoryPrivateMap[m.id]?.email ||
      reg?.linkedUser?.email ||
      priv?.email ||
      m.email ||
      ''
    ).trim();

    const resolvedPhone = (
      priv?.phoneNumber ||
      priv?.phone ||
      directoryPrivateMap[m.id]?.phoneNumber ||
      directoryPrivateMap[m.id]?.phone ||
      m.phoneNumber ||
      m.phone ||
      ''
    ).trim();
    const consent =
      m.phoneVisibilityConsent !== undefined
        ? Boolean(m.phoneVisibilityConsent)
        : priv?.phoneVisibilityConsent !== undefined
        ? Boolean(priv.phoneVisibilityConsent)
        : Boolean(m.publicContactConsent);
    const approved = Boolean((m.phoneVisibilityApproved || priv?.phoneVisibilityApproved) && consent);
    const waConsent = Boolean(m.whatsappConsent || priv?.whatsappConsent);
    const waEnabled = Boolean((m.whatsappEnabled || priv?.whatsappEnabled) && waConsent && approved);

    setName(m.name);
    setContactEmail(resolvedEmail);
    setInitialContactEmail(resolvedEmail);
    setPhone(resolvedPhone);
    setInitialPhone(resolvedPhone);
    setMemberIdCode(m.memberIdCode || '');
    setDesignation(m.designation);
    setCommitteeType(m.committeeType);
    setBloodGroup(m.bloodGroup);
    setAreaAddress((m.area || priv?.presentAddress || priv?.address || m.presentAddress || '').trim());
    setDob(priv?.dob || m.dob || '');
    setJoinedDate(m.joinedDate || '2026-01-01');
    setProfession(m.profession || 'সমাজসেবক');
    setMemberStatus(
      m.status === 'suspended' || m.status === 'banned' || m.status === 'expired'
        ? m.status
        : 'approved'
    );
    setStatusReason(m.statusReason || priv?.statusReason || '');
    setPhoto((priv?.photo && priv.photo.trim()) || m.photo || '');
    setPhotoThumbUrl((priv?.photoThumbUrl && priv.photoThumbUrl.trim()) || m.photoThumbUrl || '');
    setPhotoUpdatedAt(priv?.photoUpdatedAt || m.photoUpdatedAt || '');
    setSerialNo(m.serialNo || 75);
    setPublicContactConsent(consent);
    setPhoneVisibilityApproved(approved);
    setWhatsappConsent(waConsent);
    setWhatsappEnabled(waEnabled);
    setBloodGroupConsent(m.bloodGroupConsent !== undefined ? Boolean(m.bloodGroupConsent) : true);
    setIsFeatured(Boolean(m.isFeatured));
    setIsAvailableForBlood(Boolean(m.isAvailableForBlood));
    setShowUserPicker(false);
    setUserSearchQuery('');
    setPendingNewLinkUser(null);
  };

  const openAddModal = () => {
    if (!canEditMemberAccounts) return;
    setIsAddingNew(true);
    const maxSerial = members.reduce((max, m) => Math.max(max, m.serialNo || 0), 74);
    const nextSerial = maxSerial + 1;
    const todayIso = new Date().toISOString().slice(0, 10);
    const nextCode = `SAUDAS-2026-${String(nextSerial).padStart(3, '0')}`;
    setEditingMember({
      id: `mem_${Date.now()}`,
      serialNo: nextSerial,
      memberIdCode: nextCode,
      name: '',
      designation: 'সাধারণ সদস্য',
      committeeType: 'general',
      bloodGroup: 'O+',
      photo: '',
      area: 'যশোর',
      profession: 'সমাজসেবক',
      publicContactConsent: false,
      phoneVisibilityConsent: false,
      phoneVisibilityApproved: false,
      phoneVisibilityStatus: 'consent_missing',
      whatsappConsent: false,
      whatsappEnabled: false,
      bloodGroupConsent: true,
      status: 'approved',
      role: 'member',
      joinedDate: todayIso,
      isAvailableForBlood: true,
    });
    setName('');
    setContactEmail('');
    setInitialContactEmail('');
    setPhone('');
    setInitialPhone('');
    setMemberIdCode(nextCode);
    setDesignation('সাধারণ সদস্য');
    setCommitteeType('general');
    setBloodGroup('O+');
    setAreaAddress('যশোর');
    setDob('');
    setJoinedDate(todayIso);
    setProfession('সমাজসেবক');
    setMemberStatus('approved');
    setStatusReason('');
    setPhoto('');
    setPhotoThumbUrl('');
    setPhotoUpdatedAt('');
    setSerialNo(nextSerial);
    setPublicContactConsent(false);
    setPhoneVisibilityApproved(false);
    setWhatsappConsent(false);
    setWhatsappEnabled(false);
    setBloodGroupConsent(true);
    setIsFeatured(false);
    setIsAvailableForBlood(true);
    setShowUserPicker(false);
    setUserSearchQuery('');
    setPendingNewLinkUser(null);
  };

  const handleLinkUserToExistingMember = async (
    targetMember: Member,
    userAcc: RegisteredUserAccount,
    isRepair = false
  ) => {
    if (!canEditMemberAccounts) return;
    const linkCheck = canLinkUserToMember({
      uid: userAcc.uid,
      targetMemberId: targetMember.id,
      members,
    });
    const lockHolder = uidMemberLinks[userAcc.uid]?.memberId;
    if (!linkCheck.allowed || (lockHolder && lockHolder !== targetMember.id)) {
      addToast({
        type: 'error',
        title: 'অ্যাকাউন্ট ইতিমধ্যেই সংযুক্ত',
        message: linkCheck.conflictingMember
          ? `এই লগইন অ্যাকাউন্টটি "${linkCheck.conflictingMember.name}" (${linkCheck.conflictingMember.memberIdCode})-এর সাথে সংযুক্ত রয়েছে।`
          : 'এই লগইন অ্যাকাউন্টটি অন্য একটি সদস্য রেকর্ডের সাথে সংযুক্ত রয়েছে।',
      });
      return;
    }

    setLinkingBusy(true);
    try {
      const resolvedEmail = (contactEmail.trim() || userAcc.email || '').trim();
      await adminLinkMemberToUserAccount({
        member: targetMember,
        userAccount: userAcc,
        targetPhone: phone.trim() || targetMember.phone,
        contactEmail: resolvedEmail,
        isRepair,
      });

      if (editingMember && editingMember.id === targetMember.id) {
        setEditingMember({
          ...editingMember,
          uid: userAcc.uid,
        });
        if (!contactEmail.trim() && userAcc.email) {
          setContactEmail(userAcc.email);
          setInitialContactEmail(userAcc.email);
        }
        setShowUserPicker(false);
      }

      addToast({
        type: 'success',
        title: isRepair ? 'অ্যাকাউন্ট সংযোগ মেরামত হয়েছে' : 'লগইন অ্যাকাউন্ট সংযুক্ত হয়েছে',
        message: `${targetMember.name} (${targetMember.memberIdCode}) এখন ${userAcc.email || userAcc.displayName}-এর সাথে সংযুক্ত।`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সংযোগ সম্পন্ন করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleConfirmUnlink = async () => {
    if (!confirmUnlinkMember || !canEditMemberAccounts) return;
    setLinkingBusy(true);
    try {
      const reg = registrationMap[confirmUnlinkMember.id];
      await adminUnlinkMemberAccount({
        member: confirmUnlinkMember,
        contactEmail: reg?.contactEmail || contactEmail.trim(),
      });

      if (editingMember && editingMember.id === confirmUnlinkMember.id) {
        setEditingMember({
          ...editingMember,
          uid: '',
        });
      }
      setConfirmUnlinkMember(null);
      addToast({
        type: 'info',
        title: 'লগইন অ্যাকাউন্ট সংযোগ বিচ্ছিন্ন হয়েছে',
        message: `${confirmUnlinkMember.name}-এর মূল সদস্য রেকর্ড (${confirmUnlinkMember.memberIdCode}), ছবি ও পদবী অক্ষত রাখা হয়েছে।`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সংযোগ বিচ্ছিন্ন করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || photoUploadBusy || linkingBusy || !editingMember || !name.trim() || !canEditMemberAccounts) return;
    setSaving(true);
    try {
      const stamp = photoUpdatedAt || String(Date.now());
      const resolvedPhoto = photo.trim() || editingMember.photo || getDefaultAvatarDataUrl(name.trim());
      const resolvedPhotoThumbUrl =
        photoThumbUrl.trim() ||
        (photo.trim() === (editingMember.photo || '').trim() ? editingMember.photoThumbUrl || '' : '');
      const unifiedAddr = areaAddress.trim() || 'যশোর';
      const resolvedMemberCode =
        memberIdCode.trim() ||
        editingMember.memberIdCode ||
        `SAUDAS-2026-${String(serialNo).padStart(3, '0')}`;

      // Preserve existing UID untouched during standard edit; UID linking happens strictly via adminLinkMemberToUserAccount
      const preservedUid = isAddingNew ? undefined : editingMember.uid || undefined;
      const cleanPhone = phone.trim();
      const consent = Boolean(publicContactConsent);
      const approved = Boolean(consent && phoneVisibilityApproved && cleanPhone);
      const waConsent = Boolean(whatsappConsent);
      const waEnabled = Boolean(approved && waConsent && whatsappEnabled);
      const visStatus: PhoneVisibilityStatus = !consent
        ? 'consent_missing'
        : approved
        ? 'approved'
        : editingMember.phoneVisibilityApproved && !phoneVisibilityApproved
        ? 'revoked'
        : 'pending_review';
      const nextPublicPhone = memberStatus === 'approved' && approved ? cleanPhone : '';

      const nowIso = new Date().toISOString();
      const cleanStatusReason = memberStatus === 'approved' ? '' : statusReason.trim();
      const statusChanged = isAddingNew || memberStatus !== editingMember.status || cleanStatusReason !== (editingMember.statusReason || '');

      const updated: Member = {
        ...editingMember,
        uid: preservedUid,
        serialNo,
        memberIdCode: resolvedMemberCode,
        name: name.trim(),
        phone: cleanPhone,
        phoneNumber: cleanPhone,
        publicPhone: nextPublicPhone,
        designation: designation.trim(),
        committeeType,
        bloodGroup,
        area: unifiedAddr,
        presentAddress: unifiedAddr,
        dob: dob.trim(),
        joinedDate: joinedDate.trim() || editingMember.joinedDate || '2026-01-01',
        profession: profession.trim() || 'সমাজসেবক',
        photo: resolvedPhoto,
        photoThumbUrl: resolvedPhotoThumbUrl,
        photoUpdatedAt: stamp,
        publicContactConsent: consent,
        phoneVisibilityConsent: consent,
        phoneVisibilityApproved: approved,
        phoneVisibilityStatus: visStatus,
        whatsappConsent: waConsent,
        whatsappEnabled: waEnabled,
        bloodGroupConsent,
        isFeatured,
        isAvailableForBlood,
        status: memberStatus,
        statusReason: cleanStatusReason || undefined,
        statusUpdatedAt: statusChanged ? nowIso : editingMember.statusUpdatedAt,
        statusUpdatedByUid: statusChanged ? firebaseUser?.uid || '' : editingMember.statusUpdatedByUid,
      };

      await createOrUpdateMemberPublic(updated, isAddingNew);

      const cleanContactEmail = contactEmail.trim();
      const followUpWrites: Promise<unknown>[] = [
        upsertMemberDirectoryContactAndClaim({
          memberId: updated.id,
          memberIdCode: resolvedMemberCode,
          email: cleanContactEmail,
          previousEmail: initialContactEmail,
          phone: cleanPhone,
          phoneNumber: cleanPhone,
          linkedUid: isAddingNew ? '' : updated.uid || '',
          allDirectoryContacts: directoryPrivateMap,
        }),
        syncAdminMemberToIdCard(updated),
        recordAuditLog(
          isAddingNew ? 'CREATE_MEMBER' : 'UPDATE_MEMBER',
          'members_public',
          updated.id,
          isAddingNew ? undefined : { name: editingMember.name, designation: editingMember.designation },
          {
            name: updated.name,
            designation: updated.designation,
            status: updated.status,
            memberIdCode: resolvedMemberCode,
            uid: (isAddingNew ? pendingNewLinkUser?.uid : updated.uid) || '',
            phoneVisibilityApproved: approved,
            whatsappEnabled: waEnabled,
          }
        ),
      ];

      if (isAddingNew && pendingNewLinkUser) {
        followUpWrites.push(
          adminLinkMemberToUserAccount({
            member: updated,
            userAccount: pendingNewLinkUser,
            targetPhone: cleanPhone,
            contactEmail: cleanContactEmail || pendingNewLinkUser.email,
          })
        );
      } else if (updated.uid) {
        const hasPriv = Boolean(privateMembers[updated.uid]);
        const activeAdminAssignment = adminRoles.find(
          (a) => a.uid === updated.uid && isAdminAssignmentActive(a)
        );
        const preservedRole: UserRole =
          memberStatus === 'approved'
            ? activeAdminAssignment?.adminRole || 'member'
            : memberStatus;

        followUpWrites.push(
          adminSetMemberPrivateStatus(
            updated.uid,
            {
              status: memberStatus,
              role: preservedRole,
              statusReason: cleanStatusReason,
              statusUpdatedAt: statusChanged ? nowIso : editingMember.statusUpdatedAt,
              statusUpdatedByUid: statusChanged ? firebaseUser?.uid || '' : editingMember.statusUpdatedByUid,
              memberId: updated.id,
              memberIdCode: resolvedMemberCode,
              designation: updated.designation,
              name: updated.name,
              email: cleanContactEmail || undefined,
              phone: cleanPhone,
              phoneNumber: cleanPhone,
              area: unifiedAddr,
              address: unifiedAddr,
              presentAddress: unifiedAddr,
              dob: updated.dob,
              bloodGroup: updated.bloodGroup,
              bloodGroupConsent: updated.bloodGroupConsent,
              profession: updated.profession,
              photo: updated.photo,
              photoThumbUrl: updated.photoThumbUrl,
              photoUpdatedAt: stamp,
              publicContactConsent: consent,
              phoneVisibilityConsent: consent,
              phoneVisibilityApproved: approved,
              phoneVisibilityStatus: visStatus,
              whatsappConsent: waConsent,
              whatsappEnabled: waEnabled,
              isAvailableForBlood: updated.isAvailableForBlood,
            },
            !hasPriv
          ),
          adminSyncRegisteredUserMembership(updated.uid, {
            accountRole: preservedRole,
            membershipStatus: getExpectedMembershipStatusForMember(memberStatus),
            memberId: updated.id,
            memberIdCode: resolvedMemberCode,
          })
        );
      }

      if (
        !isAddingNew &&
        (memberStatus !== editingMember.status || cleanStatusReason !== (editingMember.statusReason || ''))
      ) {
        followUpWrites.push(syncMemberStatusToIdCard(updated.id, memberStatus, cleanStatusReason));
      }

      await Promise.all(followUpWrites);

      addToast({
        type: 'success',
        title: isAddingNew ? 'নতুন সদস্য যুক্ত হয়েছে' : 'সদস্যের তথ্য, ছবি ও আইডি কার্ড হালনাগাদ হয়েছে',
      });
      setEditingMember(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সংরক্ষণ ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenMemberIdCard = async (m: Member) => {
    const existing = memberIdCards.find((c) => c.memberId === m.id || c.id === m.id);
    if (existing) {
      setSelectedIdCard(existing);
      return;
    }
    if (m.status !== 'approved') {
      addToast({
        type: 'warning',
        title: 'কার্ড প্রদর্শিত নয়',
        message: 'স্থগিত বা নিষিদ্ধ সদস্যের জন্য নতুন ডিজিটাল আইডি কার্ড ইস্যু করা যাবে না।',
      });
      return;
    }
    try {
      const priv = m.uid ? privateMembers[m.uid] : undefined;
      const issued = await generateOrReissueIdCardDoc({
        member: {
          ...m,
          fatherName: priv?.fatherName || m.fatherName,
          motherName: priv?.motherName || m.motherName,
          presentAddress: priv?.presentAddress || priv?.address || m.presentAddress,
          permanentAddress: priv?.permanentAddress || m.permanentAddress,
          dob: priv?.dob || m.dob,
          photo: (priv?.photo && priv.photo.trim()) || m.photo,
          photoThumbUrl: (priv?.photoThumbUrl && priv.photoThumbUrl.trim()) || m.photoThumbUrl,
          photoUpdatedAt: priv?.photoUpdatedAt || m.photoUpdatedAt,
        },
        privatePhone: priv?.phone || directoryPrivateMap[m.id]?.phone || m.phone || '',
      });
      setSelectedIdCard(issued);
      addToast({ type: 'success', title: 'নতুন ডিজিটাল আইডি কার্ড তৈরি হয়েছে' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'কার্ড খোলা সম্ভব হয়নি',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  const openStatusActionModal = (
    m: Member,
    defaultNext: 'approved' | 'suspended' | 'banned' | 'expired'
  ) => {
    setStatusActionModal({
      member: m,
      nextStatus: defaultNext,
      reason: defaultNext === 'approved' ? '' : m.statusReason || '',
    });
  };

  const handleConfirmLifecycleStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusActionModal || !canEditMemberAccounts) return;
    setUpdatingStatusBusy(true);
    try {
      await adminUpdateMemberLifecycleStatus({
        member: statusActionModal.member,
        nextStatus: statusActionModal.nextStatus,
        reason: statusActionModal.reason.trim(),
      });
      addToast({
        type: 'success',
        title: `সদস্যপদ অবস্থা "${getStatusLabelBn(statusActionModal.nextStatus)}" করা হয়েছে`,
        message: 'Public ডিরেক্টরি, পোর্টাল প্রোফাইল, ইউজার অ্যাকাউন্ট ও আইডি কার্ড সিঙ্ক হয়েছে।',
      });
      setStatusActionModal(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'স্ট্যাটাস পরিবর্তন ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setUpdatingStatusBusy(false);
    }
  };

  const handleRunSafeReconciliation = async () => {
    if (!canEditMemberAccounts) return;
    setReconcilingBusy(true);
    try {
      const res = await adminReconcileMemberStatusInconsistencies({
        members,
        privateMembers,
        registeredUsers,
        memberIdCards,
        uidMemberLinks,
        adminsList: adminRoles,
      });
      addToast({
        type: 'success',
        title: 'সদস্যপদ স্ট্যাটাস নিরাপদভাবে সমন্বয় হয়েছে',
        message: `${toBengaliNumber(res.reconciledCount)}টি রেকর্ডের অডিট ব্যাকআপ রেখে সব কালেকশন সিঙ্ক করা হয়েছে।`,
      });
      setShowReconcileModal(false);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সমন্বয় সম্পন্ন করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setReconcilingBusy(false);
    }
  };

  const currentRegInfo = editingMember ? registrationMap[editingMember.id] : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">সদস্য ব্যবস্থাপনা</h1>
          <p className="text-xs text-slate-500">
            সদস্যদের মূল রেকর্ড অক্ষত রেখে লগইন অ্যাকাউন্ট সংযোগ, ৬-স্তর সদস্যপদ স্ট্যাটাস, ছবি, পদবী ও ডিজিটাল আইডি কার্ড সিঙ্ক পরিচালনা করুন।
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canEditMemberAccounts && (
            <button
              type="button"
              onClick={() => setShowReconcileModal(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                statusInconsistencies.length > 0
                  ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <RefreshCw className="w-4 h-4 text-amber-700" />
              <span>
                স্ট্যাটাস সিঙ্ক অডিট ({toBengaliNumber(statusInconsistencies.length)})
              </span>
            </button>
          )}
          <Link
            to="/admin/designations"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            <Tag className="w-4 h-4 text-emerald-700" />
            <span>পদবি ব্যবস্থাপনা ({toBengaliNumber(designations.length)})</span>
          </Link>
          {canEditMemberAccounts && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন সদস্য যোগ করুন</span>
            </button>
          )}
        </div>
      </div>

      {/* Automatic Status Inconsistency Detection Banner */}
      {canEditMemberAccounts && statusInconsistencies.length > 0 && (
        <div
          data-testid="status-inconsistency-banner"
          className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-amber-950">
                {toBengaliNumber(statusInconsistencies.length)}টি সদস্য রেকর্ডে পুরোনো বা অসামঞ্জস্যপূর্ণ স্ট্যাটাস পাওয়া গেছে
              </p>
              <p className="text-xs text-amber-800">
                Admin তালিকার মূল স্ট্যাটাস (`members_public`) এর সাথে `members_private`, `users` বা আইডি কার্ডের পুরোনো স্ট্যাটাস মিলছে না। ব্যাকআপসহ নিরাপদ সমন্বয় চালিয়ে এক ক্লিকে ঠিক করতে পারবেন।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowReconcileModal(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>অসামঞ্জস্য যাচাই ও সমাধান করুন</span>
          </button>
        </div>
      )}

      {/* Registration Status Diagnostic KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() =>
            setRegistrationFilter((prev) => (prev === 'linked' ? 'all' : 'linked'))
          }
          className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
            registrationFilter === 'linked'
              ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200'
              : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-800">অ্যাকাউন্ট সংযুক্ত</span>
            <Link2 className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-emerald-950 mt-1 tabular-nums">
            {toBengaliNumber(regStats.linked)} জন
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setRegistrationFilter((prev) => (prev === 'unregistered' ? 'all' : 'unregistered'))
          }
          className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
            registrationFilter === 'unregistered'
              ? 'bg-slate-100 border-slate-400 ring-2 ring-slate-200'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">রেজিস্ট্রেশন করেনি</span>
            <UserX className="w-4 h-4 text-slate-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {toBengaliNumber(regStats.unregistered)} জন
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setRegistrationFilter((prev) =>
              prev === 'needs_verification' ? 'all' : 'needs_verification'
            )
          }
          className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
            registrationFilter === 'needs_verification'
              ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-200'
              : 'bg-white border-amber-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800">অ্যাকাউন্ট যাচাই প্রয়োজন</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-900 mt-1 tabular-nums">
            {toBengaliNumber(regStats.needsVerification)} জন
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setRegistrationFilter((prev) => (prev === 'link_conflict' ? 'all' : 'link_conflict'))
          }
          className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
            registrationFilter === 'link_conflict'
              ? 'bg-red-50 border-red-400 ring-2 ring-red-200'
              : 'bg-white border-red-200 hover:border-red-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-red-700">অ্যাকাউন্ট সংযোগে সমস্যা</span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-2xl font-bold text-red-800 mt-1 tabular-nums">
            {toBengaliNumber(regStats.linkConflict)} জন
          </p>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="নাম, আইডি কোড, পদবী, এলাকা বা সংযুক্ত ইমেইল দিয়ে খুঁজুন..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          aria-label="সদস্যপদ অবস্থা ফিল্টার"
        >
          <option value="all">সকল অবস্থা ({toBengaliNumber(members.length)})</option>
          <option value="approved">অনুমোদিত</option>
          <option value="suspended">সাময়িক স্থগিত</option>
          <option value="banned">নিষিদ্ধ</option>
          <option value="expired">মেয়াদোত্তীর্ণ</option>
        </select>
        <select
          value={registrationFilter}
          onChange={(e) => {
            setRegistrationFilter(e.target.value as 'all' | MemberRegistrationStatus);
            setCurrentPage(1);
          }}
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          aria-label="রেজিস্ট্রেশন স্ট্যাটাস ফিল্টার"
        >
          <option value="all">সকল নিবন্ধন স্ট্যাটাস</option>
          <option value="linked">অ্যাকাউন্ট সংযুক্ত ({toBengaliNumber(regStats.linked)})</option>
          <option value="unregistered">রেজিস্ট্রেশন করেনি ({toBengaliNumber(regStats.unregistered)})</option>
          <option value="needs_verification">
            অ্যাকাউন্ট যাচাই প্রয়োজন ({toBengaliNumber(regStats.needsVerification)})
          </option>
          <option value="link_conflict">
            অ্যাকাউন্ট সংযোগে সমস্যা ({toBengaliNumber(regStats.linkConflict)})
          </option>
        </select>
      </div>

      {/* Members Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
              <th className="py-3 px-4 font-bold">ক্রম / আইডি</th>
              <th className="py-3 px-4 font-bold">সদস্যের নাম</th>
              <th className="py-3 px-4 font-bold">পদবী ও এলাকা</th>
              <th className="py-3 px-4 font-bold">রক্ত</th>
              <th className="py-3 px-4 font-bold">সদস্যপদ</th>
              <th className="py-3 px-4 font-bold">নিবন্ধন ও অ্যাকাউন্ট</th>
              <th className="py-3 px-4 font-bold text-right">ব্যবস্থাপনা</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginated.items.map((m) => {
              const reg = registrationMap[m.id];
              const audit = integrityAuditMap[m.id];
              const repairableUser =
                reg?.hasConflict && m.uid
                  ? registeredUsers.find((u) => u.uid === m.uid)
                  : undefined;

              return (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">
                    #{toBengaliNumber(m.serialNo || 0)}
                    <span className="block text-[10px] text-slate-400">{m.memberIdCode}</span>
                    <span
                      className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-mono ${
                        audit?.hasFirebaseUid
                          ? 'bg-slate-100 text-slate-700'
                          : audit?.accountMappingStatus === 'missing_uid'
                          ? 'bg-red-100 text-red-700 font-bold'
                          : 'bg-slate-50 text-slate-400'
                      }`}
                      title={audit?.firebaseUid || 'Firebase UID যুক্ত নেই'}
                    >
                      {audit?.hasFirebaseUid
                        ? `UID: ${audit.firebaseUid.slice(0, 6)}...`
                        : 'UID: নেই'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <MemberAvatar
                        src={m.photo}
                        thumbUrl={m.photoThumbUrl}
                        name={m.name}
                        version={m.photoUpdatedAt}
                        className="w-9 h-9 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{m.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {(m.uid ? privateMembers[m.uid]?.phoneNumber || privateMembers[m.uid]?.phone : '') ||
                            directoryPrivateMap[m.id]?.phoneNumber ||
                            directoryPrivateMap[m.id]?.phone ||
                            m.phoneNumber ||
                            m.phone ||
                            'ফোন সংরক্ষিত'}
                        </p>
                        {(() => {
                          const vis = resolveMemberPhoneVisibilityStatus(m);
                          return (
                            <span
                              className={`inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                vis.canShowPhone
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : vis.status === 'pending_review'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {vis.canShowWhatsapp
                                ? 'পাবলিক + WhatsApp'
                                : vis.canShowPhone
                                ? 'পাবলিক দৃশ্যমান'
                                : vis.status === 'pending_review'
                                ? 'অনুমোদন অপেক্ষমাণ'
                                : 'ফোন লুকানো'}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-emerald-800">{m.designation}</p>
                    <p className="text-xs text-slate-500">{m.area}</p>
                  </td>
                  <td className="py-3 px-4 font-bold text-red-700">{m.bloodGroup}</td>
                  <td className="py-3 px-4">
                    <div className="space-y-1">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                          m.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : m.status === 'suspended'
                            ? 'bg-amber-100 text-amber-800'
                            : m.status === 'expired'
                            ? 'bg-slate-200 text-slate-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {getStatusLabelBn(m.status)}
                      </span>
                      {audit && (
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                              audit.digitalIdStatus === 'active'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : audit.digitalIdStatus === 'desynced'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            আইডি কার্ড: {audit.digitalIdLabelBn}
                          </span>
                        </div>
                      )}
                      {m.status !== 'approved' && m.statusReason && (
                        <p className="text-[10px] text-slate-500 max-w-[160px] truncate" title={m.statusReason}>
                          কারণ: {m.statusReason}
                        </p>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="space-y-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold ${getRegistrationBadgeClass(
                          reg?.registrationStatus || 'unregistered'
                        )}`}
                      >
                        {reg?.registrationStatus === 'linked' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : reg?.registrationStatus === 'link_conflict' ||
                          reg?.registrationStatus === 'needs_verification' ? (
                          <AlertTriangle className="w-3 h-3" />
                        ) : (
                          <Link2Off className="w-3 h-3" />
                        )}
                        <span>{reg?.registrationLabelBn || 'রেজিস্ট্রেশন করেনি'}</span>
                      </span>
                      {audit && (
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              audit.verificationStatus === 'verified'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-900 border-amber-300'
                            }`}
                          >
                            {audit.verificationLabelBn}
                          </span>
                          {(audit.accountMappingStatus === 'missing_uid' ||
                            audit.accountMappingStatus === 'missing_link_doc' ||
                            audit.accountMappingStatus === 'uid_conflict') && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                              {audit.accountMappingLabelBn}
                            </span>
                          )}
                        </div>
                      )}
                      {(reg?.linkedUser?.email || reg?.contactEmail) && (
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 break-all">
                          <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{reg?.linkedUser?.email || reg?.contactEmail}</span>
                        </p>
                      )}
                      {reg?.hasConflict && (
                        <div className="space-y-1">
                          <p className="text-[10px] text-red-700 font-semibold">
                            {reg.conflictMessage}
                          </p>
                          {canEditMemberAccounts && repairableUser && (
                            <button
                              type="button"
                              disabled={linkingBusy}
                              onClick={() => void handleLinkUserToExistingMember(m, repairableUser, true)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>সংযোগ মেরামত করুন</span>
                            </button>
                          )}
                        </div>
                      )}
                      {!reg?.hasConflict && reg?.verificationReason && (
                        <p className="text-[10px] text-amber-800">{reg.verificationReason}</p>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleOpenMemberIdCard(m)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        title="প্রাইভেট আইডি কার্ড দেখুন"
                      >
                        <Award className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(m)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                        title="সম্পাদনা, ছবি ও অ্যাকাউন্ট সংযোগ"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {canEditMemberAccounts &&
                        (m.status === 'approved' ? (
                          <button
                            type="button"
                            onClick={() => openStatusActionModal(m, 'suspended')}
                            className="p-1.5 rounded-lg border border-amber-200 hover:bg-amber-50 text-amber-700 cursor-pointer"
                            title="স্থগিত / নিষিদ্ধ / মেয়াদোত্তীর্ণ করুন"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openStatusActionModal(m, 'approved')}
                            className="p-1.5 rounded-lg border border-emerald-200 hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                            title="পুনরায় অনুমোদন / সক্রিয় করুন"
                          >
                            <UserCheck className="w-4 h-4" />
                          </button>
                        ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Pagination
        currentPage={paginated.currentPage}
        totalPages={paginated.totalPages}
        totalItems={paginated.totalItems}
        onPageChange={setCurrentPage}
      />

      {/* Add/Edit Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-2.5 sm:p-4">
          <form
            onSubmit={handleSaveMember}
            className="bg-white rounded-2xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            {/* Sticky Header */}
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-100 bg-white">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="truncate">
                  {isAddingNew ? 'নতুন সদস্য যোগ করুন' : 'সদস্যের তথ্য, ছবি ও অ্যাকাউন্ট সংযোগ'}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
              {/* Admin Photo Upload Preview */}
              <ImageUploadField
                folder="profiles"
                label="সদস্যের প্রোফাইল ও আইডি কার্ডের ছবি (JPG, PNG, WebP)"
                hint="সংরক্ষণ বাটনে ক্লিক করলে প্রোফাইল, তালিকা ও আইডি কার্ডে আপডেট হবে।"
                previewVariant="avatar"
                defaultFallbackUrl={getDefaultAvatarDataUrl(name || editingMember.name || 'সদস্য')}
                value={photo || editingMember.photo || ''}
                onChange={(url) => {
                  setPhoto(url);
                  if (!url) setPhotoThumbUrl('');
                  setPhotoUpdatedAt(String(Date.now()));
                }}
                onThumbnailChange={setPhotoThumbUrl}
                onBusyChange={setPhotoUploadBusy}
                disabled={saving || !canEditMemberAccounts}
                buttonLabel="ছবি পরিবর্তন / আপলোড করুন"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">পূর্ণ নাম *</label>
                  <input
                    type="text"
                    required
                    disabled={!canEditMemberAccounts}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">সদস্য আইডি কোড *</label>
                  <input
                    type="text"
                    required
                    disabled={!canEditMemberAccounts}
                    value={memberIdCode}
                    onChange={(e) => setMemberIdCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono disabled:bg-slate-50"
                  />
                </div>
              </div>

              {/* Dedicated Searchable Login Account Linking Panel (Zero manual UID text input) */}
              <div
                data-testid="login-account-linking-panel"
                className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                      <Link2 className="w-4 h-4 text-emerald-700" />
                      <span>লগইন অ্যাকাউন্ট সংযোগ</span>
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      একটি নিবন্ধিত Google/Email অ্যাকাউন্ট সর্বোচ্চ একটি সদস্য রেকর্ডের সাথেই সংযুক্ত হতে পারবে।
                    </p>
                  </div>
                  {!isAddingNew && currentRegInfo && (
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${getRegistrationBadgeClass(
                        currentRegInfo.registrationStatus
                      )}`}
                    >
                      {currentRegInfo.registrationLabelBn}
                    </span>
                  )}
                </div>

                {isAddingNew ? (
                  <div className="space-y-2">
                    {pendingNewLinkUser ? (
                      <div className="bg-white border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <MemberAvatar
                            src={pendingNewLinkUser.photoURL}
                            name={pendingNewLinkUser.displayName}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {pendingNewLinkUser.displayName}
                            </p>
                            <p className="text-[11px] text-slate-600 truncate">
                              {pendingNewLinkUser.email}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPendingNewLinkUser(null)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                        >
                          নির্বাচন বাতিল
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-3">
                        <span className="text-xs text-slate-600">
                          নতুন সদস্যের জন্য চাইলে নিবন্ধিত অ্যাকাউন্ট বাছাই করতে পারেন (ঐচ্ছিক)।
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowUserPicker((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>অ্যাকাউন্ট খুঁজুন</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : editingMember.uid ? (
                  <div className="space-y-2.5">
                    <div className="bg-white border border-emerald-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <MemberAvatar
                          src={currentRegInfo?.linkedUser?.photoURL || editingMember.photo}
                          name={currentRegInfo?.linkedUser?.displayName || editingMember.name}
                          className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {currentRegInfo?.linkedUser?.displayName || editingMember.name}
                          </p>
                          <p className="text-[11px] text-slate-600 break-all">
                            {currentRegInfo?.linkedUser?.email || contactEmail || 'নিবন্ধিত অ্যাকাউন্ট সংযুক্ত'}
                          </p>
                        </div>
                      </div>

                      {canEditMemberAccounts && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {currentRegInfo?.hasConflict &&
                            registeredUsers.find((u) => u.uid === editingMember.uid) && (
                              <button
                                type="button"
                                disabled={linkingBusy}
                                onClick={() => {
                                  const match = registeredUsers.find(
                                    (u) => u.uid === editingMember.uid
                                  );
                                  if (match) {
                                    void handleLinkUserToExistingMember(editingMember, match, true);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>সংযোগ মেরামত করুন</span>
                              </button>
                            )}
                          <button
                            type="button"
                            disabled={linkingBusy}
                            onClick={() => setShowUserPicker((v) => !v)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            অ্যাকাউন্ট পরিবর্তন করুন
                          </button>
                          <button
                            type="button"
                            disabled={linkingBusy}
                            onClick={() => setConfirmUnlinkMember(editingMember)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                            <span>সংযোগ বিচ্ছিন্ন করুন</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {currentRegInfo?.hasConflict && (
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5 font-semibold">
                        সমস্যা: {currentRegInfo.conflictMessage}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-slate-800">
                        {currentRegInfo?.registrationStatus === 'needs_verification'
                          ? 'অ্যাকাউন্ট যাচাই প্রয়োজন'
                          : 'এখনো কোনো লগইন অ্যাকাউন্ট সংযুক্ত নয় (রেজিস্ট্রেশন করেনি)'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {currentRegInfo?.verificationReason ||
                          'সদস্য Google দিয়ে সাইন-আপ করে থাকলে নিবন্ধিত ব্যবহারকারীর তালিকা থেকে বাছাই করে সংযুক্ত করুন।'}
                      </p>
                    </div>
                    {canEditMemberAccounts && (
                      <button
                        type="button"
                        onClick={() => setShowUserPicker((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>অ্যাকাউন্ট সংযুক্ত করুন</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Searchable Registered User Picker */}
                {showUserPicker && canEditMemberAccounts && (
                  <div className="bg-white border border-emerald-300 rounded-2xl p-3 space-y-2.5 shadow-xs">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={userSearchQuery}
                          onChange={(e) => setUserSearchQuery(e.target.value)}
                          placeholder="নাম বা Google ইমেইল দিয়ে নিবন্ধিত ব্যবহারকারী খুঁজুন..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowUserPicker(false)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                      >
                        বন্ধ
                      </button>
                    </div>

                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
                      {filteredPickerUsers.length === 0 ? (
                        <p className="p-4 text-center text-xs text-slate-500">
                          কোনো নিবন্ধিত ব্যবহারকারী পাওয়া যায়নি।
                        </p>
                      ) : (
                        filteredPickerUsers.map((u) => {
                          const linkCheck = canLinkUserToMember({
                            uid: u.uid,
                            targetMemberId: editingMember.id,
                            members,
                          });
                          const lockHolderId = uidMemberLinks[u.uid]?.memberId;
                          const lockHolderMember = lockHolderId
                            ? members.find((m) => m.id === lockHolderId)
                            : undefined;
                          const isAlreadyLinkedElsewhere =
                            !linkCheck.allowed ||
                            Boolean(lockHolderId && lockHolderId !== editingMember.id);
                          const isCurrentUser = !isAddingNew && editingMember.uid === u.uid;

                          return (
                            <div
                              key={u.uid}
                              className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <MemberAvatar
                                  src={u.photoURL}
                                  name={u.displayName}
                                  className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {u.displayName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 break-all">{u.email}</p>
                                  {isAlreadyLinkedElsewhere && (
                                    <p className="text-[10px] font-bold text-amber-700">
                                      ইতিমধ্যেই সংযুক্ত:{' '}
                                      {linkCheck.conflictingMember?.name ||
                                        lockHolderMember?.name ||
                                        'অন্য সদস্য'}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={linkingBusy || isAlreadyLinkedElsewhere || isCurrentUser}
                                onClick={() => {
                                  if (isAddingNew) {
                                    setPendingNewLinkUser(u);
                                    if (!contactEmail.trim() && u.email) {
                                      setContactEmail(u.email);
                                    }
                                    setShowUserPicker(false);
                                  } else {
                                    void handleLinkUserToExistingMember(editingMember, u, false);
                                  }
                                }}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                                  isCurrentUser
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : isAlreadyLinkedElsewhere
                                    ? 'bg-slate-100 text-slate-400 border border-slate-200'
                                    : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                }`}
                              >
                                {isCurrentUser
                                  ? 'বর্তমানে সংযুক্ত'
                                  : isAlreadyLinkedElsewhere
                                  ? 'ইতিমধ্যেই সংযুক্ত'
                                  : linkingBusy
                                  ? 'সংযুক্ত হচ্ছে...'
                                  : 'সংযুক্ত করুন'}
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    নিবন্ধিত/যোগাযোগ ইমেইল (শুধুমাত্র অ্যাডমিন-প্রাইভেট)
                  </label>
                  <input
                    type="email"
                    disabled={!canEditMemberAccounts}
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="member@example.com (নিরাপদ Google অটো-ম্যাচের জন্য)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মোবাইল নম্বর</label>
                  <input
                    type="text"
                    disabled={!canEditMemberAccounts}
                    value={phone}
                    onChange={(e) => {
                      const nextPhone = e.target.value;
                      setPhone(nextPhone);
                      if (
                        !isAddingNew &&
                        shouldResetPhoneApprovalOnPhoneChange(initialPhone, nextPhone) &&
                        phoneVisibilityApproved
                      ) {
                        setPhoneVisibilityApproved(false);
                        setWhatsappEnabled(false);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
                  />
                  {!isAddingNew && shouldResetPhoneApprovalOnPhoneChange(initialPhone, phone) && (
                    <p className="mt-1 text-[11px] font-semibold text-amber-800">
                      নম্বর পরিবর্তিত হয়েছে — প্রদর্শনের জন্য অনুমোদন পুনরায় যাচাই করুন।
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">পদবী *</label>
                  <select
                    disabled={!canEditMemberAccounts}
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white disabled:bg-slate-50"
                  >
                    {designations.map((d) => (
                      <option key={d.id} value={d.title}>
                        {d.title}
                      </option>
                    ))}
                    {!designations.some((d) => d.title === designation) && (
                      <option value={designation}>{designation}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">কমিটি *</label>
                  <select
                    disabled={!canEditMemberAccounts}
                    value={committeeType}
                    onChange={(e) => setCommitteeType(e.target.value as Member['committeeType'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white disabled:bg-slate-50"
                  >
                    <option value="executive">কার্যনির্বাহী পরিষদ</option>
                    <option value="general">সাধারণ সদস্য</option>
                    <option value="advisory">উপদেষ্টা পরিষদ</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">রক্তের গ্রুপ</label>
                  <select
                    disabled={!canEditMemberAccounts}
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white disabled:bg-slate-50"
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">সদস্যপদ অবস্থা</label>
                  <select
                    disabled={!canEditMemberAccounts}
                    value={memberStatus}
                    onChange={(e) => {
                      const next = e.target.value as 'approved' | 'suspended' | 'banned' | 'expired';
                      setMemberStatus(next);
                      if (next === 'approved') setStatusReason('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white disabled:bg-slate-50"
                  >
                    <option value="approved">অনুমোদিত (সক্রিয়)</option>
                    <option value="suspended">সাময়িক স্থগিত</option>
                    <option value="banned">নিষিদ্ধ</option>
                    <option value="expired">মেয়াদোত্তীর্ণ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ক্রমিক নং</label>
                  <input
                    type="number"
                    disabled={!canEditMemberAccounts}
                    value={serialNo}
                    onChange={(e) => setSerialNo(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
                  />
                </div>
              </div>

              {memberStatus !== 'approved' && (
                <div>
                  <label className="block text-xs font-bold text-amber-900 mb-1">
                    স্থগিত / নিষিদ্ধ / মেয়াদোত্তীর্ণ হওয়ার কারণ (Member Portal-এ প্রদর্শিত হবে)
                  </label>
                  <input
                    type="text"
                    disabled={!canEditMemberAccounts}
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    placeholder="উদাঃ নিয়ম লঙ্ঘন বা নির্ধারিত মেয়াদ উত্তীর্ণ হওয়ায়..."
                    className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/40 text-sm disabled:bg-slate-50"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">এলাকা / ঠিকানা *</label>
                <input
                  type="text"
                  required
                  disabled={!canEditMemberAccounts}
                  value={areaAddress}
                  onChange={(e) => setAreaAddress(e.target.value)}
                  placeholder="গ্রাম / মহল্লা, থানা / উপজেলা, জেলা"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">জন্ম তারিখ</label>
                  <input
                    type="date"
                    disabled={!canEditMemberAccounts}
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">যোগদানের তারিখ</label>
                  <input
                    type="date"
                    disabled={!canEditMemberAccounts}
                    value={joinedDate}
                    onChange={(e) => setJoinedDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">পেশা</label>
                  <input
                    type="text"
                    disabled={!canEditMemberAccounts}
                    value={profession}
                    onChange={(e) => setProfession(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs text-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-200">
                  <span className="font-bold text-slate-900">
                    ফোন নম্বর ও WhatsApp প্রদর্শন নিয়ন্ত্রণ (৩-স্তর গোপনীয়তা)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                      publicContactConsent && phoneVisibilityApproved && memberStatus === 'approved'
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : publicContactConsent
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {getPhoneVisibilityStatusLabelBn(
                      !publicContactConsent
                        ? 'consent_missing'
                        : phoneVisibilityApproved && memberStatus === 'approved'
                        ? 'approved'
                        : 'pending_review'
                    )}
                  </span>
                </div>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditMemberAccounts}
                    checked={publicContactConsent}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPublicContactConsent(checked);
                      if (!checked) {
                        setPhoneVisibilityApproved(false);
                        setWhatsappEnabled(false);
                      }
                    }}
                    className="mt-0.5"
                  />
                  <span>সদস্যের ফোন প্রদর্শন সম্মতি (Member Consent) সক্রিয়</span>
                </label>

                <label
                  className={`flex items-start gap-2 ${
                    canEditMemberAccounts && publicContactConsent && phone.trim()
                      ? 'cursor-pointer'
                      : 'opacity-60 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!canEditMemberAccounts || !publicContactConsent || !phone.trim()}
                    checked={publicContactConsent && phoneVisibilityApproved}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPhoneVisibilityApproved(checked);
                      if (!checked) setWhatsappEnabled(false);
                    }}
                    className="mt-0.5"
                  />
                  <span className="font-semibold text-emerald-900">
                    অ্যাডমিন অনুমোদন: Public Directory, হোমপেজ ও রক্তদাতা তালিকায় ফোন নম্বর প্রকাশ করুন
                  </span>
                </label>

                {!publicContactConsent && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    সদস্যের সম্মতি না থাকায় Public Directory-তে ফোন নম্বর প্রদর্শনের অনুমোদন দেওয়া যাবে না।
                  </p>
                )}

                <div className="pt-1 border-t border-slate-200 space-y-2">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEditMemberAccounts}
                      checked={whatsappConsent}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setWhatsappConsent(checked);
                        if (!checked) setWhatsappEnabled(false);
                      }}
                      className="mt-0.5"
                    />
                    <span>সদস্যের WhatsApp যোগাযোগ সম্মতি (WhatsApp Consent) সক্রিয়</span>
                  </label>

                  <label
                    className={`flex items-start gap-2 ${
                      canEditMemberAccounts &&
                      publicContactConsent &&
                      phoneVisibilityApproved &&
                      whatsappConsent &&
                      phone.trim()
                        ? 'cursor-pointer'
                        : 'opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={
                        !canEditMemberAccounts ||
                        !publicContactConsent ||
                        !phoneVisibilityApproved ||
                        !whatsappConsent ||
                        !phone.trim()
                      }
                      checked={
                        publicContactConsent &&
                        phoneVisibilityApproved &&
                        whatsappConsent &&
                        whatsappEnabled
                      }
                      onChange={(e) => setWhatsappEnabled(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span className="font-semibold text-emerald-800">
                      সবুজ WhatsApp বাটন সক্রিয় করুন (ফোন দৃশ্যমান ও WhatsApp সম্মতি থাকলেই কাজ করবে)
                    </span>
                  </label>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-700 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditMemberAccounts}
                    checked={bloodGroupConsent}
                    onChange={(e) => setBloodGroupConsent(e.target.checked)}
                  />
                  <span>ডিজিটাল আইডি কার্ডে রক্তের গ্রুপ প্রদর্শন সক্রিয়</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditMemberAccounts}
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                  />
                  <span>হোমপেজের প্রধান নেতৃত্বে প্রদর্শন করুন</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditMemberAccounts}
                    checked={isAvailableForBlood}
                    onChange={(e) => setIsAvailableForBlood(e.target.checked)}
                  />
                  <span>রক্তদানের জন্য সক্রিয়</span>
                </label>
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-white flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              {canEditMemberAccounts && (
                <button
                  type="submit"
                  disabled={saving || photoUploadBusy || linkingBusy}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {saving ? 'সংরক্ষণ হচ্ছে...' : photoUploadBusy ? 'ছবি আপলোড হচ্ছে...' : 'সংরক্ষণ ও সিঙ্ক করুন'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Explicit Unlink Confirmation Modal */}
      {confirmUnlinkMember && (
        <div className="fixed inset-0 z-[60] bg-slate-900/75 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 shadow-lg"
          >
            <div className="flex items-center gap-2.5 text-red-700">
              <Unlink className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-bold">লগইন অ্যাকাউন্ট সংযোগ বিচ্ছিন্ন করবেন?</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              সদস্য <strong>{confirmUnlinkMember.name}</strong> ({confirmUnlinkMember.memberIdCode}) থেকে
              বর্তমান লগইন অ্যাকাউন্ট সংযোগ বিচ্ছিন্ন করা হবে।
            </p>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900">
              সদস্যের মূল রেকর্ড, সদস্য আইডি ({confirmUnlinkMember.memberIdCode}), প্রোফাইল ছবি, পদবী ও ডিরেক্টরি তথ্য সম্পূর্ণ অক্ষত থাকবে। পরবর্তীতে যেকোনো সময় নতুন অ্যাকাউন্ট সংযুক্ত করা যাবে।
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={linkingBusy}
                onClick={() => setConfirmUnlinkMember(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                disabled={linkingBusy}
                onClick={() => void handleConfirmUnlink()}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {linkingBusy ? 'বিচ্ছিন্ন হচ্ছে...' : 'হ্যাঁ, সংযোগ বিচ্ছিন্ন করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6-Status Lifecycle Action Modal */}
      {statusActionModal && (
        <div className="fixed inset-0 z-[60] bg-slate-900/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmLifecycleStatusChange}
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 shadow-lg"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">সদস্যপদ স্ট্যাটাস পরিবর্তন</h3>
              <button
                type="button"
                disabled={updatingStatusBusy}
                onClick={() => setStatusActionModal(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-0.5">
              <p className="font-bold text-slate-900">{statusActionModal.member.name}</p>
              <p className="text-slate-600 font-mono">
                {statusActionModal.member.memberIdCode} • বর্তমান অবস্থা:{' '}
                <strong className="text-slate-900">{getStatusLabelBn(statusActionModal.member.status)}</strong>
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">নতুন সদস্যপদ অবস্থা নির্বাচন করুন</label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { key: 'approved', label: 'অনুমোদিত / সক্রিয়', activeClass: 'bg-emerald-50 border-emerald-500 text-emerald-900' },
                    { key: 'suspended', label: 'সাময়িক স্থগিত', activeClass: 'bg-amber-50 border-amber-500 text-amber-900' },
                    { key: 'banned', label: 'নিষিদ্ধ / বাতিল', activeClass: 'bg-red-50 border-red-500 text-red-900' },
                    { key: 'expired', label: 'মেয়াদোত্তীর্ণ', activeClass: 'bg-slate-100 border-slate-500 text-slate-900' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setStatusActionModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              nextStatus: opt.key,
                              reason: opt.key === 'approved' ? '' : prev.reason,
                            }
                          : null
                      )
                    }
                    className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                      statusActionModal.nextStatus === opt.key
                        ? opt.activeClass
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {statusActionModal.nextStatus !== 'approved' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  কারণ লিখুন (সদস্য পোর্টালে ও নোটিফিকেশনে দেখাবে)
                </label>
                <textarea
                  rows={3}
                  value={statusActionModal.reason}
                  onChange={(e) =>
                    setStatusActionModal((prev) => (prev ? { ...prev, reason: e.target.value } : null))
                  }
                  placeholder="সংক্ষিপ্ত প্রশাসনিক কারণ লিখুন..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={updatingStatusBusy}
                onClick={() => setStatusActionModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={updatingStatusBusy}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {updatingStatusBusy ? 'আপডেট হচ্ছে...' : 'সব ডকুমেন্টে সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safe Status Consistency Audit & Reconciliation Modal */}
      {showReconcileModal && (
        <div className="fixed inset-0 z-[60] bg-slate-900/75 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-3xl max-w-xl w-full max-h-[88dvh] flex flex-col overflow-hidden border border-slate-200 shadow-lg"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-amber-700" />
                <h3 className="text-base font-bold text-slate-900">
                  সদস্যপদ স্ট্যাটাস সিঙ্ক অডিট ও নিরাপদ সমন্বয়
                </h3>
              </div>
              <button
                type="button"
                disabled={reconcilingBusy}
                onClick={() => setShowReconcileModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-emerald-900 leading-relaxed">
                <strong>নিরাপত্তা নিশ্চয়তা:</strong> এই টুলটি `members_public`-এর মূল অনুমোদিত/সঠিক স্ট্যাটাসকে ভিত্তি ধরে কেবল পুরোনো বা অসামঞ্জস্যপূর্ণ `members_private`, `users` ও আইডি কার্ড স্ট্যাটাস সিঙ্ক করে। কোনো সদস্য রেকর্ড মুছে ফেলা হবে না এবং UID, Member ID, ছবি বা পদবী অপরিবর্তিত থাকবে। চালানোর আগে স্বয়ংক্রিয়ভাবে অডিট লগ ব্যাকআপ সংরক্ষণ করা হবে।
              </div>

              {statusInconsistencies.length === 0 ? (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
                  <p className="font-bold text-slate-900 text-sm">
                    সকল সদস্যের স্ট্যাটাস সম্পূর্ণ সামঞ্জস্যপূর্ণ রয়েছে!
                  </p>
                  <p className="text-slate-500">
                    Admin প্যানেল এবং Member Portal-এর কোনো ডেটাবেস রেকর্ডে অমিল পাওয়া যায়নি।
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="font-bold text-slate-800">
                    মোট অসামঞ্জস্যপূর্ণ রেকর্ড: {toBengaliNumber(statusInconsistencies.length)}টি
                  </p>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                    {statusInconsistencies.map((inc) => {
                      const audit = integrityAuditMap[inc.memberId];
                      return (
                        <div key={inc.memberId} className="p-3 bg-white space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-bold text-slate-900">
                              {inc.memberName} ({inc.memberIdCode})
                            </span>
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              সঠিক অবস্থা: {getStatusLabelBn(inc.authoritativeStatus)}
                            </span>
                          </div>
                          {audit && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[10px] bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-700">
                              <div>UID: <span className="font-mono">{audit.hasFirebaseUid ? audit.firebaseUid.slice(0, 10) : 'নেই'}</span></div>
                              <div>অনুমোদন: <strong>{audit.approvalStatusLabelBn}</strong></div>
                              <div>আইডি কার্ড: <strong>{audit.digitalIdLabelBn}</strong></div>
                              <div>অ্যাকাউন্ট ম্যাপিং: <strong>{audit.accountMappingLabelBn}</strong></div>
                              <div>যাচাই: <strong>{audit.verificationLabelBn}</strong></div>
                            </div>
                          )}
                          <ul className="list-disc list-inside text-[11px] text-amber-800 space-y-0.5">
                            {inc.reasonsBn.map((r, idx) => (
                              <li key={idx}>{r}</li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-2 bg-white">
              <button
                type="button"
                disabled={reconcilingBusy}
                onClick={() => setShowReconcileModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বন্ধ করুন
              </button>
              {statusInconsistencies.length > 0 && (
                <button
                  type="button"
                  disabled={reconcilingBusy}
                  onClick={() => void handleRunSafeReconciliation()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {reconcilingBusy
                      ? 'ব্যাকআপ ও সমন্বয় চলছে...'
                      : 'ব্যাকআপসহ নিরাপদ সমন্বয় করুন'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedIdCard && (
        <PrintableMemberCardModal
          card={selectedIdCard}
          onClose={() => setSelectedIdCard(null)}
        />
      )}
    </div>
  );
};
