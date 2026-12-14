import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Droplet,
  ExternalLink,
  Eye,
  FileText,
  HandHeart,
  Hospital,
  Lock,
  MapPin,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { useApp } from '../../contexts/AppContext';
import {
  deleteBloodRequestDoc,
  recordApplicationActionAndUpdateStatusDoc,
  recordAuditLog,
} from '../../services/firestoreService';
import {
  AssistanceApplication,
  AssistanceStatus,
  BloodRequest,
  BloodRequestStatus,
} from '../../types';
import {
  formatBengaliDate,
  formatTaka,
  getAssistanceCategoryLabelBn,
  getStatusLabelBn,
  isAdminAssignmentActive,
  toBengaliNumber,
} from '../../utils/logic';

type HubTab = 'humanitarian' | 'blood';

interface AdminApplicationsHubPageProps {
  defaultTab?: HubTab;
}

const HUMANITARIAN_STATUS_OPTIONS: { value: AssistanceStatus; label: string }[] = [
  { value: 'submitted', label: 'জমা হয়েছে' },
  { value: 'under_review', label: 'পর্যালোচনাধীন' },
  { value: 'approved', label: 'অনুমোদিত' },
  { value: 'provided', label: 'সহায়তা প্রদান সম্পন্ন' },
  { value: 'rejected', label: 'প্রত্যাখ্যাত' },
  { value: 'cancelled', label: 'বাতিলকৃত' },
];

const BLOOD_STATUS_OPTIONS: { value: BloodRequestStatus; label: string }[] = [
  { value: 'pending', label: 'অপেক্ষমাণ' },
  { value: 'under_review', label: 'পর্যালোচনাধীন' },
  { value: 'approved', label: 'অনুমোদিত ও প্রচার' },
  { value: 'searching_donor', label: 'রক্তদাতা খোঁজা হচ্ছে' },
  { value: 'donor_found', label: 'রক্তদাতা পাওয়া গেছে' },
  { value: 'fulfilled', label: 'সম্পন্ন (সংগৃহীত)' },
  { value: 'completed', label: 'সম্পন্ন' },
  { value: 'rejected', label: 'প্রত্যাখ্যাত' },
  { value: 'cancelled', label: 'বাতিলকৃত' },
  { value: 'expired', label: 'মেয়াদোত্তীর্ণ' },
];

const ACTION_TITLE_PRESETS = [
  'অ্যাডমিন আবেদনটি পর্যালোচনা করেছেন',
  'আবেদনকারীর সঙ্গে যোগাযোগ করা হয়েছে',
  'প্রয়োজনীয় তথ্য যাচাই করা হয়েছে',
  'সহায়তার ব্যবস্থা গ্রহণ করা হয়েছে',
  'রক্তদাতার সাথে সমন্বয় চলছে',
  'আবেদন সম্পন্ন হয়েছে',
];

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'approved':
    case 'donor_found':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'searching_donor':
    case 'under_review':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'provided':
    case 'fulfilled':
    case 'completed':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'rejected':
    case 'cancelled':
    case 'expired':
      return 'bg-red-100 text-red-700 border-red-200';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-200';
  }
}

export const AdminApplicationsHubPage: React.FC<AdminApplicationsHubPageProps> = ({
  defaultTab,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    firebaseUser,
    currentMemberProfile,
    members,
    adminRoles,
    assistanceApplications,
    bloodRequests,
    applicationActions,
    applicationInternalNotes,
    hasPermission,
    isSuperAdmin,
    addToast,
  } = useApp();

  const canManageAssist = isSuperAdmin || hasPermission('assistance.manage');
  const canManageBlood = isSuperAdmin || hasPermission('blood.manage');

  const urlTabParam = searchParams.get('tab');
  const resolvedInitialTab: HubTab = useMemo(() => {
    if (urlTabParam === 'blood' && canManageBlood) return 'blood';
    if (urlTabParam === 'humanitarian' && canManageAssist) return 'humanitarian';
    if (defaultTab === 'blood' && canManageBlood) return 'blood';
    if (defaultTab === 'humanitarian' && canManageAssist) return 'humanitarian';
    return canManageAssist ? 'humanitarian' : 'blood';
  }, [urlTabParam, defaultTab, canManageAssist, canManageBlood]);

  const [activeTab, setActiveTab] = useState<HubTab>(resolvedInitialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    setActiveTab(resolvedInitialTab);
    setStatusFilter('all');
  }, [resolvedInitialTab]);

  // Review Modal State
  const [reviewItem, setReviewItem] = useState<
    | { type: 'humanitarian'; data: AssistanceApplication }
    | { type: 'blood'; data: BloodRequest }
    | null
  >(null);
  const [nextStatus, setNextStatus] = useState<string>('');
  const [assignedAdminUid, setAssignedAdminUid] = useState<string>('');
  const [actionTitle, setActionTitle] = useState<string>(ACTION_TITLE_PRESETS[0]);
  const [publicComment, setPublicComment] = useState<string>('');
  const [nextSteps, setNextSteps] = useState<string>('');
  const [closingRemarks, setClosingRemarks] = useState<string>('');
  const [internalNote, setInternalNote] = useState<string>('');
  const [savingAction, setSavingAction] = useState(false);

  const activeAdminOptions = useMemo(() => {
    const active = adminRoles
      .filter((a) => isAdminAssignmentActive(a))
      .map((a) => ({
        uid: a.uid,
        name: a.name || a.email || 'প্রশাসক',
        roleLabel: a.roleNameBn || 'অ্যাডমিন',
      }));
    if (
      firebaseUser?.uid &&
      !active.some((a) => a.uid === firebaseUser.uid)
    ) {
      active.unshift({
        uid: firebaseUser.uid,
        name: currentMemberProfile?.name || firebaseUser.displayName || firebaseUser.email || 'প্রশাসক',
        roleLabel: 'বর্তমান অ্যাডমিন',
      });
    }
    return active;
  }, [adminRoles, firebaseUser, currentMemberProfile]);

  const memberByUid = useMemo(() => {
    const map = new Map<string, { memberIdCode: string; name: string }>();
    for (const m of members) {
      if (m.uid && m.uid.trim()) {
        map.set(m.uid.trim(), { memberIdCode: m.memberIdCode, name: m.name });
      }
    }
    return map;
  }, [members]);

  const handleSwitchTab = (tab: HubTab) => {
    setActiveTab(tab);
    setStatusFilter('all');
    if (searchParams.get('tab')) {
      setSearchParams({ tab });
    }
  };

  // Filtered Lists
  const filteredAssistance = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assistanceApplications
      .filter((app) => {
        if (statusFilter !== 'all' && app.status !== statusFilter) return false;
        if (!q) return true;
        const memberCode =
          app.applicantMemberId ||
          (app.applicantUid ? memberByUid.get(app.applicantUid)?.memberIdCode : '') ||
          '';
        return (
          (app.applicationId || app.id).toLowerCase().includes(q) ||
          app.applicantName.toLowerCase().includes(q) ||
          app.contactPhone.toLowerCase().includes(q) ||
          (app.area || app.address || '').toLowerCase().includes(q) ||
          memberCode.toLowerCase().includes(q) ||
          app.description.toLowerCase().includes(q)
        );
      })
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [assistanceApplications, statusFilter, searchQuery, memberByUid]);

  const filteredBlood = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bloodRequests
      .filter((req) => {
        if (statusFilter !== 'all' && req.status !== statusFilter) return false;
        if (!q) return true;
        const memberCode =
          req.applicantMemberId ||
          (req.postedByUid ? memberByUid.get(req.postedByUid)?.memberIdCode : '') ||
          '';
        return (
          (req.applicationId || req.requestIdCode || req.id).toLowerCase().includes(q) ||
          req.patientName.toLowerCase().includes(q) ||
          req.hospital.toLowerCase().includes(q) ||
          req.location.toLowerCase().includes(q) ||
          req.contactPerson.toLowerCase().includes(q) ||
          req.contactPhone.toLowerCase().includes(q) ||
          req.bloodGroup.toLowerCase().includes(q) ||
          memberCode.toLowerCase().includes(q)
        );
      })
      .slice()
      .sort((a, b) => (b.postedAt || '').localeCompare(a.postedAt || ''));
  }, [bloodRequests, statusFilter, searchQuery, memberByUid]);

  // Metrics for active tab
  const kpiCards = useMemo(() => {
    if (activeTab === 'humanitarian') {
      const total = assistanceApplications.length;
      const pending = assistanceApplications.filter(
        (a) => a.status === 'submitted' || a.status === 'under_review'
      ).length;
      const approved = assistanceApplications.filter((a) => a.status === 'approved').length;
      const provided = assistanceApplications.filter((a) => a.status === 'provided').length;
      const closed = assistanceApplications.filter(
        (a) => a.status === 'rejected' || a.status === 'cancelled'
      ).length;
      return [
        { label: 'মোট সহায়তা আবেদন', value: total, cls: 'bg-white text-slate-900' },
        { label: 'জমা / পর্যালোচনাধীন', value: pending, cls: 'bg-amber-50/70 text-amber-800' },
        { label: 'অনুমোদিত', value: approved, cls: 'bg-emerald-50/70 text-emerald-800' },
        { label: 'সহায়তা সম্পন্ন', value: provided, cls: 'bg-blue-50/70 text-blue-800' },
        { label: 'প্রত্যাখ্যাত / বাতিল', value: closed, cls: 'bg-red-50/70 text-red-700' },
      ];
    }
    const total = bloodRequests.length;
    const pending = bloodRequests.filter(
      (b) => b.status === 'pending' || b.status === 'under_review'
    ).length;
    const active = bloodRequests.filter(
      (b) =>
        b.status === 'approved' ||
        b.status === 'searching_donor' ||
        b.status === 'donor_found'
    ).length;
    const done = bloodRequests.filter(
      (b) => b.status === 'fulfilled' || b.status === 'completed'
    ).length;
    const closed = bloodRequests.filter(
      (b) => b.status === 'rejected' || b.status === 'cancelled' || b.status === 'expired'
    ).length;
    return [
      { label: 'মোট রক্তের আবেদন', value: total, cls: 'bg-white text-slate-900' },
      { label: 'অপেক্ষমাণ / যাচাই', value: pending, cls: 'bg-amber-50/70 text-amber-800' },
      { label: 'সক্রিয় / ডোনার খোঁজা', value: active, cls: 'bg-emerald-50/70 text-emerald-800' },
      { label: 'সংগৃহীত / সম্পন্ন', value: done, cls: 'bg-blue-50/70 text-blue-800' },
      { label: 'বাতিল / প্রত্যাখ্যাত', value: closed, cls: 'bg-red-50/70 text-red-700' },
    ];
  }, [activeTab, assistanceApplications, bloodRequests]);

  const openHumanitarianModal = (app: AssistanceApplication) => {
    setReviewItem({ type: 'humanitarian', data: app });
    setNextStatus(app.status);
    setAssignedAdminUid(app.assignedAdminUid || firebaseUser?.uid || '');
    setActionTitle('অ্যাডমিন আবেদনটি পর্যালোচনা করেছেন');
    setPublicComment(app.reviewerNotes || '');
    setNextSteps(app.nextSteps || '');
    setClosingRemarks(app.closingRemarks || '');
    setInternalNote('');
  };

  const openBloodModal = (req: BloodRequest) => {
    setReviewItem({ type: 'blood', data: req });
    setNextStatus(req.status);
    setAssignedAdminUid(req.assignedAdminUid || firebaseUser?.uid || '');
    setActionTitle('রক্তদাতার সাথে সমন্বয় চলছে');
    setPublicComment(req.adminRemarks || '');
    setNextSteps(req.nextSteps || '');
    setClosingRemarks(req.closingRemarks || '');
    setInternalNote('');
  };

  const handleSaveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewItem) return;

    setSavingAction(true);
    try {
      const selectedAdmin = activeAdminOptions.find((a) => a.uid === assignedAdminUid);
      if (reviewItem.type === 'humanitarian') {
        const app = reviewItem.data;
        const appId =
          app.applicationId ||
          `HLP-${(app.createdAt || '').slice(0, 4) || '2026'}-${app.id.slice(-6).toUpperCase()}`;
        await recordApplicationActionAndUpdateStatusDoc({
          applicationType: 'humanitarian',
          docId: app.id,
          applicationId: appId,
          applicantUid: app.applicantUid || '',
          applicantMemberId:
            app.applicantMemberId ||
            (app.applicantUid ? memberByUid.get(app.applicantUid)?.memberIdCode : ''),
          status: nextStatus as AssistanceStatus,
          actionTitle: actionTitle.trim() || `অবস্থা পরিবর্তন: ${getStatusLabelBn(nextStatus)}`,
          publicComment: publicComment.trim(),
          nextSteps: nextSteps.trim(),
          closingRemarks: closingRemarks.trim(),
          internalNote: internalNote.trim(),
          assignedAdminUid: selectedAdmin?.uid || '',
          assignedAdminName: selectedAdmin?.name || '',
        });
        addToast({
          type: 'success',
          title: 'আবেদন আপডেট ও টাইমলাইন সংরক্ষিত হয়েছে',
          message: `${appId} — ${getStatusLabelBn(nextStatus)}`,
        });
      } else {
        const req = reviewItem.data;
        const appId =
          req.applicationId ||
          req.requestIdCode ||
          `BLD-${(req.postedAt || '').slice(0, 4) || '2026'}-${req.id.slice(-6).toUpperCase()}`;
        await recordApplicationActionAndUpdateStatusDoc({
          applicationType: 'blood',
          docId: req.id,
          applicationId: appId,
          applicantUid: req.postedByUid || '',
          applicantMemberId:
            req.applicantMemberId ||
            (req.postedByUid ? memberByUid.get(req.postedByUid)?.memberIdCode : ''),
          status: nextStatus as BloodRequestStatus,
          actionTitle: actionTitle.trim() || `অবস্থা পরিবর্তন: ${getStatusLabelBn(nextStatus)}`,
          publicComment: publicComment.trim(),
          nextSteps: nextSteps.trim(),
          closingRemarks: closingRemarks.trim(),
          internalNote: internalNote.trim(),
          assignedAdminUid: selectedAdmin?.uid || '',
          assignedAdminName: selectedAdmin?.name || '',
          previousBloodHistory: req.statusHistory,
          bloodMeta: {
            bloodGroup: req.bloodGroup,
            hospital: req.hospital,
            location: req.location,
            patientName: req.patientName,
          },
        });
        addToast({
          type: 'success',
          title: 'রক্তের আবেদন ও সমন্বয় তথ্য আপডেট হয়েছে',
          message: `${appId} — ${getStatusLabelBn(nextStatus)}`,
        });
      }
      setInternalNote('');
      setReviewItem(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'আপডেট সংরক্ষণ করা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSavingAction(false);
    }
  };

  const handleDeleteBlood = async (req: BloodRequest) => {
    try {
      await deleteBloodRequestDoc(req.id);
      await recordAuditLog('DELETE_BLOOD_REQUEST', 'blood_requests', req.id);
      addToast({ type: 'info', title: 'রক্তের আবেদনটি মুছে ফেলা হয়েছে' });
      if (reviewItem?.type === 'blood' && reviewItem.data.id === req.id) {
        setReviewItem(null);
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'মুছে ফেলা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  const modalTimeline = useMemo(() => {
    if (!reviewItem) return [];
    return applicationActions
      .filter((a) => a.applicationDocId === reviewItem.data.id)
      .slice()
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }, [reviewItem, applicationActions]);

  const modalInternalNotes = useMemo(() => {
    if (!reviewItem) return [];
    return applicationInternalNotes
      .filter((n) => n.applicationDocId === reviewItem.data.id)
      .slice()
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }, [reviewItem, applicationInternalNotes]);

  const renderIdentityBadge = (uid?: string, explicitMemberId?: string) => {
    const resolvedId =
      (explicitMemberId || '').trim() || (uid ? memberByUid.get(uid)?.memberIdCode : '') || '';
    if (resolvedId) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
          <ShieldCheck className="w-3 h-3 shrink-0" />
          <span>SAUDAS সদস্য ({resolvedId})</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
        <span>নিবন্ধিত ব্যবহারকারী (সদস্য নন)</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-emerald-700 shrink-0" />
            <span>মানবিক সহায়তা ও রক্তের আবেদন ব্যবস্থাপনা হাব</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            আবেদন যাচাই, দায়িত্বশীল অ্যাডমিন নির্ধারণ, টাইমলাইন আপডেট এবং গোপনীয় অভ্যন্তরীণ নোট পরিচালনা করুন।
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200 self-start">
          {canManageAssist && (
            <button
              type="button"
              onClick={() => handleSwitchTab('humanitarian')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                activeTab === 'humanitarian'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <HandHeart className="w-4 h-4 shrink-0" />
              <span>মানবিক সহায়তার আবেদন ({toBengaliNumber(assistanceApplications.length)})</span>
            </button>
          )}
          {canManageBlood && (
            <button
              type="button"
              onClick={() => handleSwitchTab('blood')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                activeTab === 'blood'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <Droplet className="w-4 h-4 shrink-0" />
              <span>রক্তের আবেদন ({toBengaliNumber(bloodRequests.length)})</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {kpiCards.map((kpi) => (
          <div key={kpi.label} className={`rounded-2xl border border-slate-200 p-3.5 ${kpi.cls}`}>
            <p className="text-[11px] font-bold opacity-85">{kpi.label}</p>
            <p className="text-xl font-bold mt-1 tabular-nums">{toBengaliNumber(kpi.value)}</p>
          </div>
        ))}
      </div>

      {/* Search & Status Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'humanitarian'
                ? 'স্থায়ী আইডি (HLP-...), নাম, ফোন, এলাকা বা সদস্য আইডি দিয়ে খুঁজুন...'
                : 'স্থায়ী আইডি (BLD-...), রোগী, হাসপাতাল, রক্তের গ্রুপ বা ফোন দিয়ে খুঁজুন...'
            }
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="আবেদনের অবস্থা ফিল্টার"
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">সকল অবস্থা</option>
          {(activeTab === 'humanitarian' ? HUMANITARIAN_STATUS_OPTIONS : BLOOD_STATUS_OPTIONS).map(
            (opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            )
          )}
        </select>
      </div>

      {/* Humanitarian List */}
      {activeTab === 'humanitarian' && (
        <>
          {filteredAssistance.length === 0 ? (
            <EmptyState
              icon={HandHeart}
              title="কোনো মানবিক সহায়তার আবেদন পাওয়া যায়নি"
              description="নির্বাচিত অনুসন্ধান বা অবস্থায় কোনো আবেদন নেই।"
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredAssistance.map((app) => {
                const permanentId =
                  app.applicationId ||
                  `HLP-${(app.createdAt || '').slice(0, 4) || '2026'}-${app.id.slice(-6).toUpperCase()}`;
                return (
                  <div
                    key={app.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-300 transition"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                              {permanentId}
                            </span>
                            {renderIdentityBadge(app.applicantUid, app.applicantMemberId)}
                          </div>
                          <h2 className="text-base font-bold text-slate-900">
                            {app.applicantName} — {getAssistanceCategoryLabelBn(app.category)}
                          </h2>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 ${getStatusBadgeClass(
                            app.status
                          )}`}
                        >
                          {getStatusLabelBn(app.status)}
                        </span>
                      </div>

                      <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs text-slate-600 space-y-1">
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-emerald-700" />
                            <strong className="font-mono text-slate-800">{app.contactPhone}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>{app.area || app.address}</span>
                          </span>
                        </p>
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>জমা: {formatBengaliDate(app.createdAt || app.submittedDate || '')}</span>
                          </span>
                          {Boolean(app.requestedAmount && app.requestedAmount > 0) && (
                            <span className="font-bold text-emerald-800">
                              প্রত্যাশিত সহায়তা: {formatTaka(app.requestedAmount!)}
                            </span>
                          )}
                        </p>
                        {app.assignedAdminName && (
                          <p className="text-emerald-800 font-semibold flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>দায়িত্বপ্রাপ্ত অ্যাডমিন: {app.assignedAdminName}</span>
                          </p>
                        )}
                      </div>

                      <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">
                        {app.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <div className="flex items-center gap-2 text-xs">
                        {app.documentUrl ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold">
                            <FileText className="w-3.5 h-3.5" />
                            <span>নথি সংযুক্ত</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">নথি সংযুক্ত নেই</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openHumanitarianModal(app)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>পর্যালোচনা ও পদক্ষেপ</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Blood Requests List */}
      {activeTab === 'blood' && (
        <>
          {filteredBlood.length === 0 ? (
            <EmptyState
              icon={Droplet}
              title="কোনো রক্তের আবেদন পাওয়া যায়নি"
              description="নির্বাচিত অনুসন্ধান বা অবস্থায় কোনো রক্তের আবেদন নেই।"
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredBlood.map((req) => {
                const permanentId =
                  req.applicationId ||
                  req.requestIdCode ||
                  `BLD-${(req.postedAt || '').slice(0, 4) || '2026'}-${req.id.slice(-6).toUpperCase()}`;
                return (
                  <div
                    key={req.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-red-200 transition"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-xl bg-red-600 text-white font-bold flex items-center justify-center shrink-0">
                            {req.bloodGroup}
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                                {permanentId}
                              </span>
                              {renderIdentityBadge(req.postedByUid, req.applicantMemberId)}
                            </div>
                            <h2 className="text-base font-bold text-slate-900 truncate">
                              {req.patientName} ({toBengaliNumber(req.unitsNeeded)} ব্যাগ)
                            </h2>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 ${getStatusBadgeClass(
                            req.status
                          )}`}
                        >
                          {getStatusLabelBn(req.status)}
                        </span>
                      </div>

                      <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs text-slate-600 space-y-1">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                          <Hospital className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          <span>
                            {req.hospital} • {req.location}
                          </span>
                        </p>
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-emerald-700" />
                            <span>
                              {req.contactPerson} (<strong className="font-mono">{req.contactPhone}</strong>)
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              প্রয়োজন: {formatBengaliDate(req.neededDate)}
                              {req.neededTime ? ` (${req.neededTime})` : ''}
                            </span>
                          </span>
                        </p>
                        {req.assignedAdminName && (
                          <p className="text-emerald-800 font-semibold flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>সমন্বয়কারী অ্যাডমিন: {req.assignedAdminName}</span>
                          </p>
                        )}
                        {req.adminRemarks && (
                          <p className="text-slate-700 pt-0.5 line-clamp-1">
                            সর্বশেষ মন্তব্য: {req.adminRemarks}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => void handleDeleteBlood(req)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                        title="আবেদন মুছে ফেলুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>মুছুন</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openBloodModal(req)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition"
                      >
                        <Eye className="w-3.5 h-3.5 text-emerald-400" />
                        <span>পর্যালোচনা ও সমন্বয়</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Full Review, Timeline, Internal Note & Action Composer Modal */}
      {reviewItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-3xl max-w-4xl w-full max-h-[94dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-white">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-xs font-bold">
                    {reviewItem.type === 'humanitarian'
                      ? reviewItem.data.applicationId || reviewItem.data.id
                      : reviewItem.data.applicationId ||
                        reviewItem.data.requestIdCode ||
                        reviewItem.data.id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-bold ${getStatusBadgeClass(
                      reviewItem.data.status
                    )}`}
                  >
                    {getStatusLabelBn(reviewItem.data.status)}
                  </span>
                  {renderIdentityBadge(
                    reviewItem.type === 'humanitarian'
                      ? reviewItem.data.applicantUid
                      : reviewItem.data.postedByUid,
                    reviewItem.data.applicantMemberId
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-1 truncate">
                  {reviewItem.type === 'humanitarian'
                    ? `${reviewItem.data.applicantName} — ${getAssistanceCategoryLabelBn(
                        reviewItem.data.category
                      )}`
                    : `${reviewItem.data.bloodGroup} রক্ত (${toBengaliNumber(
                        reviewItem.data.unitsNeeded
                      )} ব্যাগ) — ${reviewItem.data.patientName}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setReviewItem(null)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs sm:text-sm">
              {/* Left column: Full submitted details + Timeline + Internal Notes */}
              <div className="lg:col-span-6 space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
                  <h3 className="text-sm font-bold text-slate-900">আবেদনের সম্পূর্ণ তথ্য</h3>
                  {reviewItem.type === 'humanitarian' ? (
                    <>
                      <p>
                        আবেদনকারী: <strong>{reviewItem.data.applicantName}</strong>
                      </p>
                      <p>
                        মোবাইল: <strong className="font-mono">{reviewItem.data.contactPhone}</strong>
                        {reviewItem.data.emergencyContact
                          ? ` • জরুরি যোগাযোগ: ${reviewItem.data.emergencyContact}`
                          : ''}
                      </p>
                      <p>
                        এলাকা ও ঠিকানা: {reviewItem.data.area ? `${reviewItem.data.area} — ` : ''}
                        {reviewItem.data.address}
                      </p>
                      <p>
                        জমার তারিখ:{' '}
                        {formatBengaliDate(
                          reviewItem.data.createdAt || reviewItem.data.submittedDate || ''
                        )}
                        {reviewItem.data.requestedAmount
                          ? ` • প্রত্যাশিত পরিমাণ: ${formatTaka(reviewItem.data.requestedAmount)}`
                          : ''}
                      </p>
                      {reviewItem.data.supportDetails && (
                        <p className="text-slate-700">
                          প্রয়োজনীয় সহায়তার ধরন: {reviewItem.data.supportDetails}
                        </p>
                      )}
                      <p className="text-slate-800 bg-white border border-slate-200 rounded-xl p-2.5 leading-relaxed whitespace-pre-line">
                        {reviewItem.data.description}
                      </p>
                      {reviewItem.data.documentUrl && (
                        <div className="pt-2 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800">সংযুক্ত প্রমাণপত্র:</span>
                            <a
                              href={reviewItem.data.documentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 font-bold hover:underline"
                            >
                              <span>নতুন ট্যাবে দেখুন</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                          {reviewItem.data.documentUrl.startsWith('data:image') ||
                          /\.(png|jpe?g|webp|gif)(\?|$)/i.test(reviewItem.data.documentUrl) ? (
                            <img
                              src={reviewItem.data.documentUrl}
                              alt="আবেদনের সংযুক্ত নথি"
                              className="w-full max-h-48 object-contain rounded-xl border border-slate-200 bg-white"
                            />
                          ) : null}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <p>
                        রোগীর নাম: <strong>{reviewItem.data.patientName}</strong> (
                        {reviewItem.data.bloodGroup} •{' '}
                        {toBengaliNumber(reviewItem.data.unitsNeeded)} ব্যাগ)
                      </p>
                      <p>
                        হাসপাতাল: <strong>{reviewItem.data.hospital}</strong>
                        {reviewItem.data.hospitalAddress
                          ? ` (${reviewItem.data.hospitalAddress})`
                          : ''}
                      </p>
                      <p>এলাকা: {reviewItem.data.location}</p>
                      <p>
                        যোগাযোগ: {reviewItem.data.contactPerson} (
                        <strong className="font-mono">{reviewItem.data.contactPhone}</strong>)
                      </p>
                      <p>
                        প্রয়োজনের তারিখ: {formatBengaliDate(reviewItem.data.neededDate)}
                        {reviewItem.data.neededTime ? ` • সময়: ${reviewItem.data.neededTime}` : ''}
                      </p>
                      {reviewItem.data.patientCondition && (
                        <p>রোগীর অবস্থা: {reviewItem.data.patientCondition}</p>
                      )}
                      {reviewItem.data.reason && <p>কারণ/বিবরণ: {reviewItem.data.reason}</p>}
                    </>
                  )}
                </div>

                {/* Public Timeline */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-emerald-700" />
                    <span>আবেদনকারীর কাছে দৃশ্যমান টাইমলাইন ({toBengaliNumber(modalTimeline.length)})</span>
                  </h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {modalTimeline.length === 0 &&
                    reviewItem.type === 'blood' &&
                    Array.isArray(reviewItem.data.statusHistory) &&
                    reviewItem.data.statusHistory.length > 0 ? (
                      reviewItem.data.statusHistory.map((item, idx) => (
                        <div
                          key={`${item.updatedAt}_${idx}`}
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-emerald-900">
                              {item.labelBn || getStatusLabelBn(item.status)}
                            </strong>
                            <span className="text-[11px] text-slate-500">
                              {formatBengaliDate(item.updatedAt)}
                            </span>
                          </div>
                          {item.note && <p className="text-slate-700">{item.note}</p>}
                        </div>
                      ))
                    ) : modalTimeline.length === 0 ? (
                      <p className="text-xs text-slate-400">এখনো কোনো টাইমলাইন পদক্ষেপ যুক্ত হয়নি।</p>
                    ) : (
                      modalTimeline.map((act) => (
                        <div
                          key={act.id}
                          className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-slate-900">{act.actionTitle}</strong>
                            <span className="text-[11px] text-slate-500">
                              {formatBengaliDate(act.createdAt)}
                            </span>
                          </div>
                          {act.publicComment && <p className="text-slate-700">{act.publicComment}</p>}
                          {act.nextSteps && (
                            <p className="text-emerald-800 font-medium">পরবর্তী ধাপ: {act.nextSteps}</p>
                          )}
                          <p className="text-[11px] text-slate-400">হালনাগাদকারী: {act.actorName}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Admin-Only Isolated Internal Notes */}
                <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3.5 space-y-2">
                  <h3 className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>অ্যাডমিন অভ্যন্তরীণ নোট (আবেদনকারীর কাছে দৃশ্যমান নয়)</span>
                  </h3>
                  {modalInternalNotes.length === 0 ? (
                    <p className="text-[11px] text-amber-800/80">
                      এখনো কোনো গোপনীয় অভ্যন্তরীণ নোট সংরক্ষণ করা হয়নি।
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {modalInternalNotes.map((note) => (
                        <div
                          key={note.id}
                          className="bg-white border border-amber-200 rounded-xl p-2.5 text-xs space-y-0.5"
                        >
                          <p className="text-slate-800">{note.note}</p>
                          <p className="text-[10px] text-slate-500">
                            {note.authorName} • {formatBengaliDate(note.createdAt)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right column: Action Composer */}
              <form onSubmit={handleSaveAction} className="lg:col-span-6 space-y-3.5">
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 space-y-3">
                  <h3 className="text-sm font-bold text-emerald-950 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>নতুন পদক্ষেপ ও অবস্থা হালনাগাদ করুন</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        পরবর্তী অবস্থা *
                      </label>
                      <select
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                      >
                        {(reviewItem.type === 'humanitarian'
                          ? HUMANITARIAN_STATUS_OPTIONS
                          : BLOOD_STATUS_OPTIONS
                        ).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        দায়িত্বপ্রাপ্ত অ্যাডমিন
                      </label>
                      <select
                        value={assignedAdminUid}
                        onChange={(e) => setAssignedAdminUid(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                      >
                        <option value="">নির্ধারিত নয়</option>
                        {activeAdminOptions.map((adm) => (
                          <option key={adm.uid} value={adm.uid}>
                            {adm.name} ({adm.roleLabel})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      গৃহীত পদক্ষেপের শিরোনাম (টাইমলাইনে দেখাবে) *
                    </label>
                    <input
                      type="text"
                      required
                      value={actionTitle}
                      onChange={(e) => setActionTitle(e.target.value)}
                      placeholder="যেমন: আবেদনকারীর সঙ্গে যোগাযোগ করা হয়েছে"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {ACTION_TITLE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setActionTitle(preset)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer border transition ${
                            actionTitle === preset
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      আবেদনকারীর জন্য মন্তব্য / আপডেট বার্তা (পাবলিক টু আবেদনকারী)
                    </label>
                    <textarea
                      rows={2}
                      value={publicComment}
                      onChange={(e) => setPublicComment(e.target.value)}
                      placeholder="আবেদনকারীকে জানাতে চান এমন বিস্তারিত বার্তা লিখুন..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      পরবর্তী ধাপ / করণীয় নির্দেশনা (Next Steps)
                    </label>
                    <input
                      type="text"
                      value={nextSteps}
                      onChange={(e) => setNextSteps(e.target.value)}
                      placeholder="যেমন: আগামীকাল বিকাল ৩টায় কাগজপত্র নিয়ে অফিসে যোগাযোগ করুন"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      সমাপনী মন্তব্য (Closing Remarks — ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={closingRemarks}
                      onChange={(e) => setClosingRemarks(e.target.value)}
                      placeholder="প্রদান সম্পন্ন বা নিষ্পত্তি হলে সমাপনী মন্তব্য লিখুন..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>

                  <div className="pt-2 border-t border-emerald-200">
                    <label className="flex items-center gap-1 text-[11px] font-bold text-amber-900 mb-1">
                      <Lock className="w-3 h-3 text-amber-700" />
                      <span>অ্যাডমিন অভ্যন্তরীণ নোট (শুধু অ্যাডমিনদের জন্য, আবেদনকারী দেখতে পাবে না)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={internalNote}
                      onChange={(e) => setInternalNote(e.target.value)}
                      placeholder="গোপনীয় যাচাই মন্তব্য বা সমন্বয়ের অভ্যন্তরীণ তথ্য..."
                      className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/40 text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingAction}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {savingAction
                        ? 'সংরক্ষণ ও নোটিফিকেশন পাঠানো হচ্ছে...'
                        : 'পদক্ষেপ সংরক্ষণ ও আবেদনকারীকে অবহিত করুন'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
