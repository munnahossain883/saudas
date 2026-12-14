import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  FileSearch,
  Mail,
  MapPin,
  Phone,
  Search,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { MemberAvatar } from '../../components/MemberAvatar';
import { useApp } from '../../contexts/AppContext';
import {
  adminSetMemberPrivateStatus,
  adminSyncRegisteredUserMembership,
  createNotificationDoc,
  createOrUpdateMemberPublic,
  generateOrReissueIdCardDoc,
  recordAuditLog,
  updateMemberApplicationDetails,
  updateMemberApplicationStatus,
  upsertMemberDirectoryContactAndClaim,
} from '../../services/firestoreService';
import { BloodGroup, Member, MemberApplication, UserRole } from '../../types';
import { formatBengaliDate, getStatusLabelBn, isAdminAssignmentActive, toBengaliNumber } from '../../utils/logic';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

const COMMITTEE_LABELS: Record<'executive' | 'general' | 'advisory', string> = {
  executive: 'কার্যনির্বাহী পরিষদ',
  general: 'সাধারণ সদস্য',
  advisory: 'উপদেষ্টা পরিষদ',
};

export const AdminApplicationsPage: React.FC = () => {
  const {
    memberApplications,
    members,
    privateMembers,
    directoryPrivateMap,
    uidMemberLinks,
    adminRoles,
    designations,
    addToast,
  } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'under_review' | 'approved' | 'rejected'>('all');
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});
  const [designationMap, setDesignationMap] = useState<Record<string, string>>({});
  const [committeeMap, setCommitteeMap] = useState<Record<string, Member['committeeType']>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [viewingApp, setViewingApp] = useState<MemberApplication | null>(null);
  const [editingApp, setEditingApp] = useState<MemberApplication | null>(null);

  // Edit application modal form states
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAreaAddress, setEditAreaAddress] = useState('');
  const [editBloodGroup, setEditBloodGroup] = useState<BloodGroup>('O+');
  const [editProfession, setEditProfession] = useState('');
  const [editRequestedDesignation, setEditRequestedDesignation] = useState('সাধারণ সদস্য');
  const [editCommitteeType, setEditCommitteeType] = useState<Member['committeeType']>('general');
  const [editJoinReason, setEditJoinReason] = useState('');
  const [editReviewNotes, setEditReviewNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const stats = useMemo(() => {
    const total = memberApplications.length;
    const pending = memberApplications.filter(
      (a) => a.status === 'pending' || a.status === 'under_review'
    ).length;
    const approved = memberApplications.filter((a) => a.status === 'approved').length;
    const rejected = memberApplications.filter((a) => a.status === 'rejected').length;
    return { total, pending, approved, rejected };
  }, [memberApplications]);

  const filteredApplications = useMemo(() => {
    const q = search.trim().toLowerCase();
    return memberApplications.filter((app) => {
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (!q) return true;
      return (
        app.fullName.toLowerCase().includes(q) ||
        (app.phone || '').toLowerCase().includes(q) ||
        (app.email || '').toLowerCase().includes(q) ||
        (app.area || '').toLowerCase().includes(q) ||
        (app.address || '').toLowerCase().includes(q) ||
        (app.requestedDesignation || '').toLowerCase().includes(q)
      );
    });
  }, [memberApplications, search, statusFilter]);

  const openEditModal = (app: MemberApplication) => {
    setEditingApp(app);
    setEditFullName(app.fullName);
    setEditPhone(app.phone || '');
    setEditEmail(app.email || '');
    setEditAreaAddress((app.area || app.address || '').trim());
    setEditBloodGroup(app.bloodGroup);
    setEditProfession(app.profession || '');
    setEditRequestedDesignation(app.requestedDesignation || 'সাধারণ সদস্য');
    setEditCommitteeType(app.committeeType || 'general');
    setEditJoinReason(app.joinReason || '');
    setEditReviewNotes(app.reviewNotes || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApp || !editFullName.trim()) return;
    setSavingEdit(true);
    try {
      const cleanAddr = editAreaAddress.trim() || 'যশোর';
      await updateMemberApplicationDetails(editingApp.id, {
        fullName: editFullName.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim(),
        area: cleanAddr,
        address: cleanAddr,
        bloodGroup: editBloodGroup,
        profession: editProfession.trim() || 'সমাজসেবক',
        requestedDesignation: editRequestedDesignation,
        committeeType: editCommitteeType,
        joinReason: editJoinReason.trim(),
        reviewNotes: editReviewNotes.trim(),
      });
      await recordAuditLog(
        'UPDATE_MEMBER_APPLICATION',
        'member_applications',
        editingApp.id,
        { fullName: editingApp.fullName },
        { fullName: editFullName.trim(), requestedDesignation: editRequestedDesignation }
      );
      addToast({ type: 'success', title: 'আবেদনের তথ্য হালনাগাদ হয়েছে' });
      setEditingApp(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'হালনাগাদ ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleApprove = async (app: MemberApplication) => {
    setProcessingId(app.id);
    try {
      const nextSerial = members.reduce((max, m) => Math.max(max, m.serialNo || 0), 74) + 1;
      const memberIdCode = `SAUDAS-2026-${String(nextSerial).padStart(3, '0')}`;
      const applicantUid = (app.applicantUid || '').trim();
      const linkedMemberId = applicantUid ? uidMemberLinks[applicantUid]?.memberId : undefined;
      const existingMemberDoc =
        (applicantUid
          ? members.find(
              (m) => (m.uid || '').trim() === applicantUid || (linkedMemberId && m.id === linkedMemberId)
            )
          : undefined) || members.find((m) => m.id === `mem_${applicantUid || app.id}`);

      const memberId = existingMemberDoc?.id || `mem_${applicantUid || app.id}`;
      const chosenDesignation =
        designationMap[app.id] ||
        app.requestedDesignation ||
        existingMemberDoc?.designation ||
        'সাধারণ সদস্য';
      const chosenCommittee =
        committeeMap[app.id] || app.committeeType || existingMemberDoc?.committeeType || 'general';
      const photoStamp = String(Date.now());
      const resolvedConsent =
        app.bloodGroupConsent !== undefined ? Boolean(app.bloodGroupConsent) : true;
      const unifiedAreaAddress = (app.area || app.address || existingMemberDoc?.area || 'যশোর').trim();

      const applicantPriv = app.applicantUid ? privateMembers[app.applicantUid] : undefined;
      const resolvedPhoneConsent =
        existingMemberDoc?.phoneVisibilityConsent !== undefined
          ? Boolean(existingMemberDoc.phoneVisibilityConsent)
          : existingMemberDoc?.publicContactConsent !== undefined
          ? Boolean(existingMemberDoc.publicContactConsent)
          : Boolean(applicantPriv?.phoneVisibilityConsent ?? applicantPriv?.publicContactConsent);
      const resolvedPhoneApproved = existingMemberDoc?.phoneVisibilityApproved === true;
      const resolvedWhatsappConsent = Boolean(
        existingMemberDoc?.whatsappConsent ?? applicantPriv?.whatsappConsent
      );
      const resolvedWhatsappEnabled = Boolean(
        existingMemberDoc?.whatsappEnabled &&
          resolvedWhatsappConsent &&
          resolvedPhoneConsent &&
          resolvedPhoneApproved
      );

      const approvedMember: Member = {
        id: memberId,
        uid: applicantUid || existingMemberDoc?.uid,
        serialNo: existingMemberDoc?.serialNo || nextSerial,
        memberIdCode: existingMemberDoc?.memberIdCode || memberIdCode,
        name: app.fullName || existingMemberDoc?.name || 'সদস্য',
        phone: app.phone || existingMemberDoc?.phone || '',
        phoneNumber: app.phone || existingMemberDoc?.phoneNumber || existingMemberDoc?.phone || '',
        designation: chosenDesignation,
        committeeType: chosenCommittee,
        bloodGroup: app.bloodGroup,
        photo: app.photo || existingMemberDoc?.photo || '',
        photoUpdatedAt: photoStamp,
        area: unifiedAreaAddress,
        presentAddress: unifiedAreaAddress,
        dob: app.dob || existingMemberDoc?.dob || '',
        profession: app.profession || existingMemberDoc?.profession || 'সমাজসেবক',
        publicContactConsent: resolvedPhoneConsent,
        phoneVisibilityConsent: resolvedPhoneConsent,
        phoneVisibilityApproved: resolvedPhoneApproved,
        phoneVisibilityStatus: resolvedPhoneApproved
          ? 'approved'
          : resolvedPhoneConsent
          ? 'pending_review'
          : 'consent_missing',
        whatsappConsent: resolvedWhatsappConsent,
        whatsappEnabled: resolvedWhatsappEnabled,
        bloodGroupConsent: resolvedConsent,
        isFeatured: existingMemberDoc?.isFeatured ?? false,
        status: 'approved',
        role: 'member',
        joinedDate: existingMemberDoc?.joinedDate || new Date().toISOString().slice(0, 10),
        isAvailableForBlood: existingMemberDoc?.isAvailableForBlood ?? true,
      };

      await createOrUpdateMemberPublic(approvedMember, !existingMemberDoc);

      if (app.email || app.phone) {
        await upsertMemberDirectoryContactAndClaim({
          memberId,
          memberIdCode: approvedMember.memberIdCode,
          email: app.email || '',
          phone: app.phone || '',
          phoneNumber: app.phone || '',
          linkedUid: applicantUid,
          allDirectoryContacts: directoryPrivateMap,
        });
      }

      if (app.applicantUid) {
        const hasPrivateDoc = Boolean(privateMembers[app.applicantUid]);
        const activeAdminAssignment = adminRoles.find(
          (a) => a.uid === app.applicantUid && isAdminAssignmentActive(a)
        );
        const preservedRole: UserRole = activeAdminAssignment?.adminRole || 'member';

        await adminSetMemberPrivateStatus(
          app.applicantUid,
          {
            status: 'approved',
            role: preservedRole,
            statusReason: '',
            statusUpdatedAt: new Date().toISOString(),
            memberId,
            memberIdCode: approvedMember.memberIdCode,
            designation: chosenDesignation,
            name: app.fullName,
            phone: app.phone,
            phoneNumber: app.phone,
            email: app.email,
            area: unifiedAreaAddress,
            address: unifiedAreaAddress,
            presentAddress: unifiedAreaAddress,
            dob: app.dob || '',
            bloodGroup: app.bloodGroup,
            bloodGroupConsent: resolvedConsent,
            publicContactConsent: resolvedPhoneConsent,
            phoneVisibilityConsent: resolvedPhoneConsent,
            phoneVisibilityApproved: resolvedPhoneApproved,
            phoneVisibilityStatus: approvedMember.phoneVisibilityStatus,
            whatsappConsent: resolvedWhatsappConsent,
            whatsappEnabled: resolvedWhatsappEnabled,
            profession: app.profession,
            photo: app.photo,
            photoUpdatedAt: photoStamp,
          },
          !hasPrivateDoc
        );

        await adminSyncRegisteredUserMembership(app.applicantUid, {
          accountRole: preservedRole,
          membershipStatus: 'approved',
          memberId,
          memberIdCode: approvedMember.memberIdCode,
        });

        await createNotificationDoc({
          recipientUid: app.applicantUid,
          recipientMemberId: approvedMember.memberIdCode,
          type: 'membership',
          title: 'আপনার সাউদাস সদস্যপদ অনুমোদিত হয়েছে!',
          message: `অভিনন্দন ${app.fullName}, আপনার সদস্য আইডি ${approvedMember.memberIdCode} এবং পদবী "${chosenDesignation}" নির্ধারিত হয়েছে।`,
          relatedId: app.id,
          link: '/dashboard',
        });
      }

      await updateMemberApplicationStatus(
        app.id,
        'approved',
        approvedMember.memberIdCode,
        reviewNotesMap[app.id] || 'সফলভাবে যাচাই ও অনুমোদিত'
      );

      await generateOrReissueIdCardDoc({
        member: approvedMember,
        privatePhone: app.phone,
      });

      await recordAuditLog(
        'APPROVE_MEMBER_APPLICATION',
        'member_applications',
        app.id,
        { status: app.status },
        { status: 'approved', memberIdCode: approvedMember.memberIdCode, designation: chosenDesignation }
      );

      addToast({
        type: 'success',
        title: 'সদস্যপদ অনুমোদিত হয়েছে',
        message: `${app.fullName}-এর জন্য আইডি ${approvedMember.memberIdCode} ও ডিজিটাল আইডি কার্ড তৈরি হয়েছে।`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'অনুমোদন ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleStatusUpdate = async (
    app: MemberApplication,
    nextStatus: 'under_review' | 'rejected'
  ) => {
    setProcessingId(app.id);
    try {
      const notes =
        reviewNotesMap[app.id] ||
        (nextStatus === 'rejected' ? 'প্রয়োজনীয় তথ্য অসম্পূর্ণ' : 'তথ্য যাচাই চলছে');
      await updateMemberApplicationStatus(app.id, nextStatus, undefined, notes);

      if (app.applicantUid) {
        const hasPrivateDoc = Boolean(privateMembers[app.applicantUid]);
        await adminSetMemberPrivateStatus(
          app.applicantUid,
          {
            status: nextStatus,
            role: nextStatus === 'rejected' ? 'rejected' : 'pending',
          },
          !hasPrivateDoc
        );
        await adminSyncRegisteredUserMembership(app.applicantUid, {
          accountRole: 'registered_user',
          membershipStatus: nextStatus === 'rejected' ? 'rejected' : 'pending',
        });

        await createNotificationDoc({
          recipientUid: app.applicantUid,
          recipientMemberId: app.assignedMemberId || '',
          type: 'membership',
          title: `সদস্যপদ আবেদন: ${getStatusLabelBn(nextStatus)}`,
          message: notes,
          relatedId: app.id,
          link: '/application-status',
        });
      }

      await recordAuditLog(
        `MEMBER_APPLICATION_${nextStatus.toUpperCase()}`,
        'member_applications',
        app.id,
        { status: app.status },
        { status: nextStatus, notes }
      );

      addToast({
        type: nextStatus === 'rejected' ? 'warning' : 'info',
        title: `আবেদন "${getStatusLabelBn(nextStatus)}" চিহ্নিত হয়েছে`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'আপডেট ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">সদস্যপদ আবেদন ব্যবস্থাপনা</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          নতুন সদস্যপদের আবেদন যাচাই, সম্পাদনা, অনুমোদন ও পদবীসহ ইউনিক সদস্য আইডি বরাদ্দ দিন।
        </p>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">মোট আবেদন</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {toBengaliNumber(stats.total)}
          </p>
        </div>
        <div className="bg-white border border-amber-200 rounded-2xl p-4">
          <p className="text-xs text-amber-700 font-semibold">অপেক্ষমাণ / পর্যালোচনা</p>
          <p className="text-2xl font-bold text-amber-800 mt-1 tabular-nums">
            {toBengaliNumber(stats.pending)}
          </p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-2xl p-4">
          <p className="text-xs text-emerald-700 font-semibold">অনুমোদিত</p>
          <p className="text-2xl font-bold text-emerald-800 mt-1 tabular-nums">
            {toBengaliNumber(stats.approved)}
          </p>
        </div>
        <div className="bg-white border border-red-200 rounded-2xl p-4">
          <p className="text-xs text-red-700 font-semibold">প্রত্যাখ্যাত</p>
          <p className="text-2xl font-bold text-red-700 mt-1 tabular-nums">
            {toBengaliNumber(stats.rejected)}
          </p>
        </div>
      </div>

      {/* Search & Status Tabs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, মোবাইল নম্বর, ইমেইল বা এলাকা / ঠিকানা দিয়ে খুঁজুন..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { key: 'all', label: `সকল (${toBengaliNumber(stats.total)})` },
            { key: 'pending', label: 'অপেক্ষমাণ' },
            { key: 'under_review', label: 'পর্যালোচনাধীন' },
            { key: 'approved', label: 'অনুমোদিত' },
            { key: 'rejected', label: 'প্রত্যাখ্যাত' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key as typeof statusFilter)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredApplications.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="কোনো সদস্যপদ আবেদন পাওয়া যায়নি"
          description="নতুন কেউ সদস্যপদের জন্য আবেদন করলে বা ফিল্টার পরিবর্তন করলে এখানে দেখতে পাবেন।"
        />
      ) : (
        <div className="space-y-4">
          {filteredApplications.map((app) => {
            const unifiedAddr = (app.area || app.address || '').trim();
            const chosenDesignation =
              designationMap[app.id] || app.requestedDesignation || 'সাধারণ সদস্য';
            const chosenCommittee = committeeMap[app.id] || app.committeeType || 'general';

            return (
              <div
                key={app.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                    <MemberAvatar
                      src={app.photo}
                      name={app.fullName}
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">{app.fullName}</h2>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            app.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : app.status === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {getStatusLabelBn(app.status)}
                        </span>
                        {app.requestedDesignation && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 text-[11px] font-bold">
                            প্রত্যাশিত পদবী: {app.requestedDesignation}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold">
                          <Phone className="w-3.5 h-3.5 text-emerald-700" />
                          {app.phone}
                        </span>
                        {app.email && (
                          <span className="inline-flex items-center gap-1 break-all">
                            <Mail className="w-3.5 h-3.5 text-blue-700" />
                            {app.email}
                          </span>
                        )}
                        <span>
                          রক্তের গ্রুপ: <strong className="text-red-700">{app.bloodGroup}</strong>
                        </span>
                        <span>পেশা: {app.profession}</span>
                      </div>

                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>এলাকা / ঠিকানা: {unifiedAddr || 'উল্লেখ নেই'}</span>
                      </p>
                      <p className="text-xs text-slate-400">
                        আবেদনের তারিখ: {formatBengaliDate(app.createdAt)} • কমিটি:{' '}
                        {COMMITTEE_LABELS[app.committeeType || 'general']}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {app.assignedMemberId && (
                      <span className="px-3 py-1 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-mono font-bold">
                        আইডি: {app.assignedMemberId}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setViewingApp(app)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-emerald-700" />
                      <span>আবেদন দেখুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(app)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-blue-700" />
                      <span>সম্পাদনা করুন</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-100 rounded-xl p-3">
                  <strong>যোগদানের উদ্দেশ্য:</strong> {app.joinReason}
                </p>

                {(app.status === 'pending' || app.status === 'under_review') && (
                  <div className="pt-2 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
                    <select
                      value={chosenDesignation}
                      onChange={(e) =>
                        setDesignationMap((p) => ({ ...p, [app.id]: e.target.value }))
                      }
                      className="lg:col-span-3 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      aria-label="পদবী নির্বাচন"
                    >
                      {designations.map((d) => (
                        <option key={d.id} value={d.title}>
                          পদবী: {d.title}
                        </option>
                      ))}
                      {!designations.some((d) => d.title === chosenDesignation) && (
                        <option value={chosenDesignation}>পদবী: {chosenDesignation}</option>
                      )}
                    </select>

                    <select
                      value={chosenCommittee}
                      onChange={(e) =>
                        setCommitteeMap((p) => ({
                          ...p,
                          [app.id]: e.target.value as Member['committeeType'],
                        }))
                      }
                      className="lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      aria-label="কমিটি নির্বাচন"
                    >
                      <option value="general">সাধারণ সদস্য</option>
                      <option value="executive">কার্যনির্বাহী পরিষদ</option>
                      <option value="advisory">উপদেষ্টা পরিষদ</option>
                    </select>

                    <input
                      type="text"
                      value={reviewNotesMap[app.id] ?? app.reviewNotes ?? ''}
                      onChange={(e) =>
                        setReviewNotesMap((p) => ({ ...p, [app.id]: e.target.value }))
                      }
                      placeholder="পর্যালোচনা মন্তব্য লিখুন..."
                      className="lg:col-span-3 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />

                    <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-2">
                      {app.status === 'pending' && (
                        <button
                          type="button"
                          disabled={processingId === app.id}
                          onClick={() => handleStatusUpdate(app, 'under_review')}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-bold cursor-pointer"
                        >
                          <FileSearch className="w-3.5 h-3.5" />
                          <span>পর্যালোচনাধীন</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={processingId === app.id}
                        onClick={() => handleApprove(app)}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>অনুমোদন করুন</span>
                      </button>
                      <button
                        type="button"
                        disabled={processingId === app.id}
                        onClick={() => handleStatusUpdate(app, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 disabled:opacity-60 text-red-700 border border-red-200 text-xs font-bold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>প্রত্যাখ্যান করুন</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* View Application Details Modal */}
      {viewingApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200">
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">আবেদনকারীর পূর্ণ বিবরণ</h2>
              <button
                type="button"
                onClick={() => setViewingApp(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
              <div className="flex items-center gap-4 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <MemberAvatar
                  src={viewingApp.photo}
                  name={viewingApp.fullName}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-600 bg-white shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <h3 className="text-lg font-bold text-slate-900">{viewingApp.fullName}</h3>
                  <p className="text-xs font-semibold text-emerald-800">
                    আবেদনকৃত পদবী: {viewingApp.requestedDesignation || 'সাধারণ সদস্য'}
                  </p>
                  <p className="text-xs text-slate-500">
                    কমিটি: {COMMITTEE_LABELS[viewingApp.committeeType || 'general']} • অবস্থা:{' '}
                    {getStatusLabelBn(viewingApp.status)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <div>
                  <span className="text-slate-500 block">মোবাইল নম্বর</span>
                  <strong className="text-slate-900 font-mono">{viewingApp.phone}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">ইমেইল ঠিকানা</span>
                  <strong className="text-slate-900 break-all">{viewingApp.email || 'প্রদান করা হয়নি'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">রক্তের গ্রুপ</span>
                  <strong className="text-red-700">{viewingApp.bloodGroup}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">পেশা</span>
                  <strong className="text-slate-900">{viewingApp.profession}</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">এলাকা / ঠিকানা</span>
                  <strong className="text-slate-900">
                    {viewingApp.area || viewingApp.address || 'উল্লেখ নেই'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">আবেদনের তারিখ</span>
                  <strong className="text-slate-900">{formatBengaliDate(viewingApp.createdAt)}</strong>
                </div>
                {viewingApp.assignedMemberId && (
                  <div>
                    <span className="text-slate-500 block">বরাদ্দকৃত সদস্য আইডি</span>
                    <strong className="text-emerald-800 font-mono">{viewingApp.assignedMemberId}</strong>
                  </div>
                )}
              </div>

              <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 text-xs space-y-1">
                <p className="font-bold text-emerald-900">সংস্থায় যোগদানের কারণ:</p>
                <p className="text-slate-700 leading-relaxed">{viewingApp.joinReason}</p>
              </div>

              {viewingApp.reviewNotes && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs space-y-1">
                  <p className="font-bold text-slate-900">পর্যালোচনা মন্তব্য:</p>
                  <p className="text-slate-700">{viewingApp.reviewNotes}</p>
                </div>
              )}
            </div>

            <div className="shrink-0 p-4 border-t border-slate-100 bg-white flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = viewingApp;
                  setViewingApp(null);
                  openEditModal(target);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                সম্পাদনা করুন
              </button>
              <button
                type="button"
                onClick={() => setViewingApp(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Application Modal */}
      {editingApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">আবেদনের তথ্য সম্পাদনা</h2>
              <button
                type="button"
                onClick={() => setEditingApp(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">পূর্ণ নাম *</label>
                  <input
                    type="text"
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মোবাইল নম্বর *</label>
                  <input
                    type="text"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ইমেইল</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">রক্তের গ্রুপ *</label>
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">পেশা *</label>
                  <input
                    type="text"
                    required
                    value={editProfession}
                    onChange={(e) => setEditProfession(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">প্রত্যাশিত পদবী</label>
                  <select
                    value={editRequestedDesignation}
                    onChange={(e) => setEditRequestedDesignation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {designations.map((d) => (
                      <option key={d.id} value={d.title}>
                        {d.title}
                      </option>
                    ))}
                    {!designations.some((d) => d.title === editRequestedDesignation) && (
                      <option value={editRequestedDesignation}>{editRequestedDesignation}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">কমিটি</label>
                  <select
                    value={editCommitteeType}
                    onChange={(e) =>
                      setEditCommitteeType(e.target.value as Member['committeeType'])
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="general">সাধারণ সদস্য</option>
                    <option value="executive">কার্যনির্বাহী পরিষদ</option>
                    <option value="advisory">উপদেষ্টা পরিষদ</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">যোগদানের কারণ *</label>
                <textarea
                  rows={2}
                  required
                  value={editJoinReason}
                  onChange={(e) => setEditJoinReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">পর্যালোচনা মন্তব্য</label>
                <input
                  type="text"
                  value={editReviewNotes}
                  onChange={(e) => setEditReviewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="shrink-0 px-5 py-4 border-t border-slate-100 bg-white flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingApp(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {savingEdit ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
