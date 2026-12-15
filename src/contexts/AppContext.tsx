import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { onIdTokenChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  defaultOrganizationSettings,
  initialAnnouncements,
  initialBloodRequests,
  initialDesignations,
  initialEvents,
  initialGalleryItems,
  initialHomepageBanners,
  initialMembers,
  initialPaymentAccounts,
} from '../data/seedData';
import { auth, BOOTSTRAP_SUPER_ADMIN_EMAIL, db } from '../lib/firebase';
import { ConnectivitySnapshot, FailedModuleRecord, useConnectivity } from '../hooks/useConnectivity';
import { cacheService } from '../services/cacheService';
import {
  fetchCollectionCountSafe,
  fetchServerFirstDoc,
  fetchServerFirstQuery,
  notifyMutationInvalidation,
  subscribeModuleInvalidations,
} from '../services/dataLayer';
import { completeGoogleRedirectSignIn } from '../services/authService';
import { ensureRegisteredUserAccountDoc } from '../services/firestoreService';
import {
  AdminPermissionKey,
  AdminRoleDefinition,
  AdminRoleEntry,
  AnnouncementItem,
  ApplicationActionItem,
  ApplicationInternalNoteItem,
  AssistanceApplication,
  AuditLogItem,
  BloodRequest,
  CentralMembershipStatus,
  ChatMessage,
  DesignationItem,
  DonationRecord,
  EventProgram,
  EventProposal,
  ExpenseRecord,
  GalleryItem,
  HomepageBanner,
  Member,
  MemberApplication,
  MemberDirectoryPrivateRecord,
  MemberIdCardRecord,
  NotificationItem,
  PaymentAccount,
  RegisteredUserAccount,
  ResolvedMembershipState,
  SiteContactSettings,
  ToastMessage,
  UidMemberLinkRecord,
  UserRole,
  VerificationErrorKind,
} from '../types';
import {
  CACHE_POLICY_REGISTRY,
  getRequiredModulesForRoute,
  ManagedModuleKey,
  resolveFreshModuleData,
} from '../utils/cachePolicy';
import { logPerfTiming, logStartupDiagnostic } from '../utils/diagnostics';
import { getDefaultAvatarDataUrl } from '../utils/imageUtils';
import {
  ALL_ADMIN_PERMISSION_KEYS,
  BackendErrorCategory,
  canAdminManageIdCards,
  canCoordinateBlood,
  canManageFinances,
  canManageMembers,
  classifyErrorCategory,
  ConnectionState,
  countUnreadNotifications,
  getAdminRoleDisplayList,
  getBengaliErrorMessage,
  getRoleLabelBn,
  hasAdminPermission,
  isAdminAssignmentActive,
  isAdminRole,
  mapBackendCategoryToVerificationKind,
  mergeNotificationsWithReadReceipts,
  normalizeGalleryItem,
  PREDEFINED_ADMIN_ROLES,
  PUBLIC_ACTIVE_BLOOD_STATUSES,
  resolveCentralMembershipState,
  resolveEffectivePermissions,
} from '../utils/logic';

export type ModuleDataKey = ManagedModuleKey;

export type ModuleErrorMap = Partial<Record<ModuleDataKey, FailedModuleRecord>>;
export type ModuleLoadingMap = Partial<Record<ModuleDataKey, boolean>>;
export type ModuleOfflineMap = Partial<Record<ModuleDataKey, boolean>>;

export interface DashboardCountsSummary {
  approvedMembersCount: number | null;
  totalMembersCount: number | null;
  publishedEventsCount: number | null;
  auditLogsCount: number | null;
  registeredUsersCount: number | null;
}

const INITIAL_SAFE_CONTACT_SETTINGS: SiteContactSettings = {
  orgNameBn: defaultOrganizationSettings.orgNameBn,
  orgNameEn: defaultOrganizationSettings.orgNameEn,
  centralOfficeAddress: '',
  hotlineNumber: '',
  email: defaultOrganizationSettings.email,
  headerNoticeText: '',
  logoUrl: '',
  facebookUrl: defaultOrganizationSettings.facebookUrl,
  youtubeUrl: defaultOrganizationSettings.youtubeUrl,
};

interface AppContextValue {
  authReady: boolean;
  membershipLoading: boolean;
  centralMembershipStatus: CentralMembershipStatus;
  membershipState: ResolvedMembershipState;
  ownMembershipError: string | null;
  retryMembershipVerification: () => Promise<void>;
  connectionState: ConnectionState;
  backendErrorCategory: BackendErrorCategory;
  retryConnectivityCheck: () => Promise<void>;
  connectivityDiagnostics: ConnectivitySnapshot;
  moduleErrors: ModuleErrorMap;
  moduleLoading: ModuleLoadingMap;
  moduleOfflineCached: ModuleOfflineMap;
  isOfflineCachedData: boolean;
  clearModuleError: (key: ModuleDataKey) => void;
  retryModuleData: (key?: ModuleDataKey) => Promise<void>;
  ensureModulesLoaded: (keys: ModuleDataKey[]) => void;
  firebaseUser: User | null;
  effectiveRole: UserRole;
  effectiveRoleNameBn: string;
  effectivePermissions: AdminPermissionKey[];
  ownAdminAssignment: AdminRoleEntry | null;
  ownUserAccount: RegisteredUserAccount | null;
  ownUidMemberLink: UidMemberLinkRecord | null;
  hasPermission: (perm: AdminPermissionKey) => boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isApprovedMember: boolean;
  currentMemberProfile: Member | null;
  isDbSeeded: boolean;
  loadingData: boolean;
  approvedMembersCount: number;
  countsSummary: DashboardCountsSummary;

  members: Member[];
  registeredUsers: RegisteredUserAccount[];
  privateMembers: Record<string, Partial<Member>>;
  directoryPrivateMap: Record<string, MemberDirectoryPrivateRecord>;
  uidMemberLinks: Record<string, UidMemberLinkRecord>;
  memberIdCards: MemberIdCardRecord[];
  ownIdCard: MemberIdCardRecord | null;
  adminRoles: AdminRoleEntry[];
  customAdminRoles: AdminRoleDefinition[];
  allAdminRoleDefinitions: AdminRoleDefinition[];
  memberApplications: MemberApplication[];
  designations: DesignationItem[];
  bloodRequests: BloodRequest[];
  events: EventProgram[];
  eventProposals: EventProposal[];
  paymentAccounts: PaymentAccount[];
  donations: DonationRecord[];
  expenses: ExpenseRecord[];
  assistanceApplications: AssistanceApplication[];
  applicationActions: ApplicationActionItem[];
  applicationInternalNotes: ApplicationInternalNoteItem[];
  announcements: AnnouncementItem[];
  messages: ChatMessage[];
  notifications: NotificationItem[];
  galleryItems: GalleryItem[];
  homepageBanners: HomepageBanner[];
  auditLogs: AuditLogItem[];
  contactSettings: SiteContactSettings;
  unreadNotificationsCount: number;

  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function formatTs(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

function mapMemberPublicDoc(d: { id: string; data: () => Record<string, unknown> }): Member {
  const data = d.data();
  const publicPhone = String(data.publicPhone || '');
  const phoneVisibilityConsent =
    data.phoneVisibilityConsent !== undefined
      ? Boolean(data.phoneVisibilityConsent)
      : Boolean(data.publicContactConsent);
  const phoneVisibilityApproved = data.phoneVisibilityApproved === true;
  const whatsappConsent = Boolean(data.whatsappConsent);
  const whatsappEnabled = Boolean(data.whatsappEnabled);
  const status = (data.status as Member['status']) || 'approved';
  const phoneVisibilityStatus: Member['phoneVisibilityStatus'] =
    (data.phoneVisibilityStatus as Member['phoneVisibilityStatus']) ||
    (status !== 'approved'
      ? 'hidden'
      : !phoneVisibilityConsent
      ? 'consent_missing'
      : phoneVisibilityApproved
      ? 'approved'
      : 'pending_review');
  return {
    id: d.id,
    uid: typeof data.uid === 'string' ? data.uid : undefined,
    serialNo: typeof data.serialNo === 'number' ? data.serialNo : undefined,
    memberIdCode: String(data.memberIdCode || `SAUDAS-${d.id}`),
    name: String(data.name || ''),
    fatherName: String(data.fatherName || ''),
    motherName: String(data.motherName || ''),
    phone: publicPhone,
    phoneNumber: publicPhone,
    publicPhone,
    designation: String(data.designation || 'সদস্য'),
    committeeType: (data.committeeType as Member['committeeType']) || 'general',
    bloodGroup: (data.bloodGroup as Member['bloodGroup']) || 'O+',
    photo: String(data.photo || '') || getDefaultAvatarDataUrl(String(data.name || 'স')),
    photoThumbUrl: typeof data.photoThumbUrl === 'string' && data.photoThumbUrl.trim() ? data.photoThumbUrl.trim() : undefined,
    photoUpdatedAt: String(data.photoUpdatedAt || ''),
    area: String(data.area || ''),
    presentAddress: String(data.presentAddress || ''),
    permanentAddress: String(data.permanentAddress || ''),
    profession: String(data.profession || ''),
    publicContactConsent: phoneVisibilityConsent,
    phoneVisibilityConsent,
    phoneVisibilityApproved,
    phoneVisibilityStatus,
    whatsappConsent,
    whatsappEnabled,
    bloodGroupConsent: data.bloodGroupConsent !== undefined ? Boolean(data.bloodGroupConsent) : true,
    isFeatured: Boolean(data.isFeatured),
    status,
    statusReason: typeof data.statusReason === 'string' && data.statusReason.trim() ? data.statusReason.trim() : undefined,
    statusUpdatedAt: typeof data.statusUpdatedAt === 'string' && data.statusUpdatedAt.trim() ? data.statusUpdatedAt.trim() : undefined,
    statusUpdatedByUid: typeof data.statusUpdatedByUid === 'string' && data.statusUpdatedByUid.trim() ? data.statusUpdatedByUid.trim() : undefined,
    role: 'member',
    joinedDate: String(data.joinedDate || '2026-01-01'),
    isAvailableForBlood: Boolean(data.isAvailableForBlood),
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const connectivity = useConnectivity();
  const { reportModuleSuccess, reportModuleFailure, retryConnectivityCheck, connectionState } = connectivity;
  const isOfflineOrUnreachable =
    connectionState === 'DEVICE_OFFLINE' || connectionState === 'BACKEND_UNAVAILABLE';

  const [authReady, setAuthReady] = useState(false);
  const [roleSettledForUid, setRoleSettledForUid] = useState<string | null>(null);
  const [appsSettledForUid, setAppsSettledForUid] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [ownAdminAssignment, setOwnAdminAssignment] = useState<AdminRoleEntry | null>(null);
  const [ownPrivateDoc, setOwnPrivateDoc] = useState<Partial<Member> | null>(null);
  const [ownUserAccount, setOwnUserAccount] = useState<RegisteredUserAccount | null>(null);
  const [ownUidMemberLink, setOwnUidMemberLink] = useState<UidMemberLinkRecord | null>(null);
  const [ownLinkedPublicMember, setOwnLinkedPublicMember] = useState<Member | null>(null);
  const [ownMembershipError, setOwnMembershipError] = useState<string | null>(null);
  const [ownMembershipErrorKind, setOwnMembershipErrorKind] = useState<VerificationErrorKind | null>(null);
  const [missingPublicRecordForLink, setMissingPublicRecordForLink] = useState(false);
  const backfilledGoogleUidsRef = useRef<Set<string>>(new Set());
  const prevUidRef = useRef<string | null>(null);

  // Synchronous hydration of unexpired public-ttl snapshots (zero stale seed flash)
  const initialCachedSettings = useMemo(() => cacheService.getFreshSessionData<SiteContactSettings>('settings'), []);
  const initialCachedMembers = useMemo(() => cacheService.getFreshSessionData<Member[]>('members'), []);
  const initialCachedEvents = useMemo(() => cacheService.getFreshSessionData<EventProgram[]>('events'), []);
  const initialCachedNotices = useMemo(() => cacheService.getFreshSessionData<AnnouncementItem[]>('announcements'), []);
  const initialCachedGallery = useMemo(() => cacheService.getFreshSessionData<GalleryItem[]>('gallery'), []);
  const initialCachedBanners = useMemo(() => cacheService.getFreshSessionData<HomepageBanner[]>('homepage_banners'), []);
  const initialCachedDesignations = useMemo(() => cacheService.getFreshSessionData<DesignationItem[]>('designations'), []);
  const initialCachedPayments = useMemo(() => cacheService.getFreshSessionData<PaymentAccount[]>('payment_accounts'), []);
  const initialCachedApprovedCount = useMemo(() => cacheService.getCachedApprovedMembersCount(), []);

  const [moduleErrors, setModuleErrors] = useState<ModuleErrorMap>({});
  const [moduleLoading, setModuleLoading] = useState<ModuleLoadingMap>(() => ({
    settings: !initialCachedSettings,
    members: !initialCachedMembers,
    blood_requests: true,
    events: !initialCachedEvents,
    announcements: !initialCachedNotices,
  }));
  const [moduleOfflineCached, setModuleOfflineCached] = useState<ModuleOfflineMap>({});
  const [moduleEpochs, setModuleEpochs] = useState<Partial<Record<ModuleDataKey, number>>>({});
  const [manualModules, setManualModules] = useState<Set<ModuleDataKey>>(new Set());
  const [retryEpoch, setRetryEpoch] = useState(0);

  // Public collections (strictly null unless server or unexpired TTL cache responds — never flash stale seedData!)
  const [firestoreMembers, setFirestoreMembers] = useState<Member[] | null>(() => initialCachedMembers);
  const membersScopeLoadedRef = useRef<'none' | 'home' | 'full'>(
    initialCachedMembers && initialCachedMembers.length > 20 ? 'full' : initialCachedMembers ? 'home' : 'none'
  );
  const [firestoreDesignations, setFirestoreDesignations] = useState<DesignationItem[] | null>(
    () => initialCachedDesignations
  );
  const [firestoreBlood, setFirestoreBlood] = useState<BloodRequest[] | null>(null);
  const [firestoreEvents, setFirestoreEvents] = useState<EventProgram[] | null>(() => initialCachedEvents);
  const [firestorePayments, setFirestorePayments] = useState<PaymentAccount[] | null>(() => initialCachedPayments);
  const [firestoreNotices, setFirestoreNotices] = useState<AnnouncementItem[] | null>(() => initialCachedNotices);
  const [firestoreGallery, setFirestoreGallery] = useState<GalleryItem[] | null>(() =>
    initialCachedGallery ? initialCachedGallery.map((item) => normalizeGalleryItem(item)) : null
  );
  const galleryScopeLoadedRef = useRef<'none' | 'home' | 'full'>(
    initialCachedGallery && initialCachedGallery.length > 16 ? 'full' : initialCachedGallery ? 'home' : 'none'
  );
  const [firestoreBanners, setFirestoreBanners] = useState<HomepageBanner[] | null>(() => initialCachedBanners);
  const [firestoreSettings, setFirestoreSettings] = useState<SiteContactSettings | null>(
    () => initialCachedSettings
  );
  const settingsRevalidatedOnMountRef = useRef(false);

  // Server aggregate counts (via getCountFromServer, hydrated from TTL cache when available)
  const [countsSummary, setCountsSummary] = useState<DashboardCountsSummary>(() => ({
    approvedMembersCount: initialCachedApprovedCount,
    totalMembersCount: null,
    publishedEventsCount: null,
    auditLogsCount: null,
    registeredUsersCount: null,
  }));

  // Private/Role-gated collections
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserAccount[]>([]);
  const [privateMembers, setPrivateMembers] = useState<Record<string, Partial<Member>>>({});
  const [directoryPrivateMap, setDirectoryPrivateMap] = useState<Record<string, MemberDirectoryPrivateRecord>>({});
  const [uidMemberLinks, setUidMemberLinks] = useState<Record<string, UidMemberLinkRecord>>({});
  const [memberIdCards, setMemberIdCards] = useState<MemberIdCardRecord[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRoleEntry[]>([]);
  const [customAdminRoles, setCustomAdminRoles] = useState<AdminRoleDefinition[]>([]);
  const [memberApplications, setMemberApplications] = useState<MemberApplication[]>([]);
  const [eventProposals, setEventProposals] = useState<EventProposal[]>([]);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [assistanceApplications, setAssistanceApplications] = useState<AssistanceApplication[]>([]);
  const [applicationActions, setApplicationActions] = useState<ApplicationActionItem[]>([]);
  const [applicationInternalNotes, setApplicationInternalNotes] = useState<ApplicationInternalNoteItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [rawNotifications, setRawNotifications] = useState<NotificationItem[]>([]);
  const [notificationReadReceipts, setNotificationReadReceipts] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setModLoading = useCallback((key: ModuleDataKey, loading: boolean) => {
    setModuleLoading((prev) => (prev[key] === loading ? prev : { ...prev, [key]: loading }));
  }, []);

  const setModOffline = useCallback((key: ModuleDataKey, offlineCached: boolean) => {
    setModuleOfflineCached((prev) => {
      if (Boolean(prev[key]) === offlineCached) return prev;
      const next = { ...prev };
      if (offlineCached) next[key] = true;
      else delete next[key];
      return next;
    });
  }, []);

  const clearModuleError = useCallback((key: ModuleDataKey) => {
    setModuleErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const recordModuleOk = useCallback(
    (key: ModuleDataKey, labelBn: string, startedAt: number) => {
      clearModuleError(key);
      setModLoading(key, false);
      setModOffline(key, false);
      reportModuleSuccess(labelBn, Date.now() - startedAt);
    },
    [clearModuleError, setModLoading, setModOffline, reportModuleSuccess]
  );

  const recordModuleErr = useCallback(
    (key: ModuleDataKey, labelBn: string, error: unknown, startedAt?: number) => {
      const latency = startedAt ? Date.now() - startedAt : undefined;
      const rec = reportModuleFailure(labelBn, error, latency);
      setModLoading(key, false);
      setModuleErrors((prev) => ({ ...prev, [key]: rec }));
      console.warn(`[SAUDAS:${key}] ${rec.errorCode}: ${rec.rawMessage}`);
    },
    [reportModuleFailure, setModLoading]
  );

  const ensureModulesLoaded = useCallback((keys: ModuleDataKey[]) => {
    setManualModules((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const k of keys) {
        if (!next.has(k)) {
          next.add(k);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  // Listen to targeted mutation invalidations & cross-tab BroadcastChannel sync
  useEffect(() => {
    const bumpEpochs = (modules: ModuleDataKey[]) => {
      setModuleEpochs((prev) => {
        const next = { ...prev };
        for (const m of modules) {
          next[m] = (next[m] || 0) + 1;
        }
        return next;
      });
    };
    const unsubMutations = subscribeModuleInvalidations(bumpEpochs);
    const unsubBroadcast = cacheService.subscribeCacheInvalidation(bumpEpochs);
    return () => {
      unsubMutations();
      unsubBroadcast();
    };
  }, []);

  const retryModuleData = useCallback(
    async (key?: ModuleDataKey) => {
      if (key) {
        clearModuleError(key);
        cacheService.invalidateModules([key], auth.currentUser?.uid || null);
        setModuleEpochs((prev) => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
      } else {
        setModuleErrors({});
        cacheService.invalidateModules(
          Object.keys(CACHE_POLICY_REGISTRY) as ModuleDataKey[],
          auth.currentUser?.uid || null
        );
        setRetryEpoch((e) => e + 1);
      }
      await retryConnectivityCheck();
    },
    [clearModuleError, retryConnectivityCheck]
  );

  // 1. Firebase Auth & ID Token Session Listener (Purges user-scoped caches cleanly on sign-out / UID switch)
  useEffect(() => {
    let settled = false;
    const safetyTimer = setTimeout(() => {
      if (!settled) {
        logStartupDiagnostic('auth_session', 'Auth initialization fallback ready triggered');
        setAuthReady(true);
      }
    }, 3500);

    const resetSignedOutState = (closingUid?: string | null) => {
      cacheService.purgeUserScopedCache(closingUid || undefined);
      setOwnAdminAssignment(null);
      setOwnPrivateDoc(null);
      setOwnUserAccount(null);
      setOwnUidMemberLink(null);
      setOwnLinkedPublicMember(null);
      setOwnMembershipError(null);
      setOwnMembershipErrorKind(null);
      setMissingPublicRecordForLink(false);
      setRoleSettledForUid(null);
      setAppsSettledForUid(null);
      setRegisteredUsers([]);
      setPrivateMembers({});
      setDirectoryPrivateMap({});
      setUidMemberLinks({});
      setMemberIdCards([]);
      setAdminRoles([]);
      setCustomAdminRoles([]);
      setMemberApplications([]);
      setEventProposals([]);
      setDonations([]);
      setExpenses([]);
      setAssistanceApplications([]);
      setApplicationActions([]);
      setApplicationInternalNotes([]);
      setMessages([]);
      setRawNotifications([]);
      setNotificationReadReceipts({});
      setAuditLogs([]);
      setModuleErrors({});
    };

    completeGoogleRedirectSignIn()
      .then((res) => {
        if (res.collisionError) {
          addToast({
            type: 'warning',
            title: 'ইমেইল অ্যাকাউন্ট পাওয়া গেছে',
            message: res.collisionError.message,
          });
        }
      })
      .catch(() => {});

    const unsub = onIdTokenChanged(
      auth,
      (user) => {
        settled = true;
        clearTimeout(safetyTimer);
        const nextUid = user?.uid || null;
        if (prevUidRef.current && prevUidRef.current !== nextUid) {
          cacheService.purgeUserScopedCache(prevUidRef.current);
        }
        prevUidRef.current = nextUid;
        setFirebaseUser(user);
        logStartupDiagnostic(
          'auth_session',
          user ? 'Restored/refreshed authenticated user session' : 'Initialized unauthenticated public session'
        );
        if (!user) {
          resetSignedOutState(prevUidRef.current);
        }
        setAuthReady(true);
      },
      (error) => {
        settled = true;
        clearTimeout(safetyTimer);
        logStartupDiagnostic('auth_session', 'Auth listener error; continuing cleanly as guest', {
          message: error.message,
        });
        setFirebaseUser(null);
        resetSignedOutState(prevUidRef.current);
        prevUidRef.current = null;
        setAuthReady(true);
      }
    );
    return () => {
      clearTimeout(safetyTimer);
      unsub();
    };
  }, []);

  // Stable primitives so token refreshes NEVER tear down Firestore listeners
  const activeUid = firebaseUser?.uid || null;
  const authEmail = firebaseUser?.email || null;
  const authEmailVerified = Boolean(firebaseUser?.emailVerified);

  // 2. Own Admin Assignment, Private Profile, Account, UID Link & Linked Public Card (Keyed on activeUid, NOT firebaseUser object)
  useEffect(() => {
    if (!authReady || !activeUid) {
      setRoleSettledForUid(null);
      setAppsSettledForUid(null);
      setOwnMembershipError(null);
      setOwnMembershipErrorKind(null);
      setMissingPublicRecordForLink(false);
      if (authReady && !activeUid) {
        setOwnAdminAssignment(null);
        setOwnPrivateDoc(null);
        setOwnUserAccount(null);
        setOwnUidMemberLink(null);
        setOwnLinkedPublicMember(null);
        setRegisteredUsers([]);
        setPrivateMembers({});
        setDirectoryPrivateMap({});
        setUidMemberLinks({});
        setMemberIdCards([]);
        setAdminRoles([]);
        setCustomAdminRoles([]);
        setMemberApplications([]);
        setEventProposals([]);
        setDonations([]);
        setExpenses([]);
        setAssistanceApplications([]);
        setApplicationActions([]);
        setApplicationInternalNotes([]);
        setMessages([]);
        setRawNotifications([]);
        setNotificationReadReceipts({});
        setAuditLogs([]);
      }
      return;
    }

    let cancelled = false;
    let adminSettled = false;
    let privSettled = false;
    let userSettled = false;
    let uidLinkSettled = false;
    let pubOwnSettled = false;
    const checkAllSettled = () => {
      if (!cancelled && adminSettled && privSettled && userSettled && uidLinkSettled && pubOwnSettled) {
        setRoleSettledForUid(activeUid);
      }
    };
    const fallbackTimer = setTimeout(() => {
      if (!cancelled) {
        setRoleSettledForUid(activeUid);
      }
    }, 3200);

    const releaseAdminListener = cacheService.registerListener('admins/own');
    const unsubAdmin = onSnapshot(
      doc(db, 'admins', activeUid),
      (snap) => {
        if (cancelled) return;
        cacheService.recordRead(1);
        setOwnAdminAssignment(snap.exists() ? (snap.data() as AdminRoleEntry) : null);
        adminSettled = true;
        checkAllSettled();
      },
      (error) => {
        if (cancelled) return;
        console.warn('Admin doc check warning:', error.message);
        adminSettled = true;
        checkAllSettled();
      }
    );

    const releasePrivListener = cacheService.registerListener('members_private/own');
    const unsubPriv = onSnapshot(
      doc(db, 'members_private', activeUid),
      (snap) => {
        if (cancelled) return;
        cacheService.recordRead(1);
        const privData = snap.exists() ? (snap.data() as Partial<Member>) : null;
        setOwnPrivateDoc(privData);
        if (privData) {
          cacheService.setModuleData('members_private', privData, activeUid);
        }
        clearModuleError('members_private');
        privSettled = true;
        checkAllSettled();
      },
      (error) => {
        if (cancelled) return;
        recordModuleErr('members_private', 'ব্যক্তিগত সদস্য প্রোফাইল', error);
        privSettled = true;
        checkAllSettled();
      }
    );

    const releaseUserListener = cacheService.registerListener('users/own');
    const unsubUserAcc = onSnapshot(
      doc(db, 'users', activeUid),
      (snap) => {
        if (cancelled) return;
        cacheService.recordRead(1);
        if (snap.exists()) {
          const data = snap.data() as RegisteredUserAccount;
          setOwnUserAccount({
            ...data,
            uid: data.uid || activeUid,
            createdAt: formatTs(data.createdAt),
            updatedAt: formatTs(data.updatedAt),
          });
        } else {
          setOwnUserAccount(null);
          const currentUser = auth.currentUser;
          if (currentUser && !backfilledGoogleUidsRef.current.has(activeUid)) {
            backfilledGoogleUidsRef.current.add(activeUid);
            ensureRegisteredUserAccountDoc(currentUser).catch((err) => {
              console.warn('Registered user account backfill warning:', err);
            });
          }
        }
        userSettled = true;
        checkAllSettled();
      },
      (error) => {
        if (cancelled) return;
        console.warn('Own user account check warning:', error.message);
        userSettled = true;
        checkAllSettled();
      }
    );

    const releaseUidLinkListener = cacheService.registerListener('uid_member_links/own');
    const unsubUidLink = onSnapshot(
      doc(db, 'uid_member_links', activeUid),
      (snap) => {
        if (cancelled) return;
        cacheService.recordRead(1);
        setOwnUidMemberLink(snap.exists() ? (snap.data() as UidMemberLinkRecord) : null);
        uidLinkSettled = true;
        checkAllSettled();
      },
      (error) => {
        if (cancelled) return;
        console.warn('Own UID link check warning:', error.message);
        uidLinkSettled = true;
        checkAllSettled();
      }
    );

    // Single deduplicated real-time listener for user's own authoritative `members_public` record by UID
    const ownPublicQuery = query(collection(db, 'members_public'), where('uid', '==', activeUid), limit(1));
    const releasePubOwnListener = cacheService.registerListener('members_public/own');
    const unsubPubOwn = onSnapshot(
      ownPublicQuery,
      { includeMetadataChanges: true },
      (snap) => {
        if (cancelled) return;
        if (!snap.metadata.fromCache) {
          cacheService.recordRead(1);
        }
        if (!snap.empty) {
          setOwnLinkedPublicMember(mapMemberPublicDoc(snap.docs[0]));
          setOwnMembershipError(null);
          setOwnMembershipErrorKind(null);
          setMissingPublicRecordForLink(false);
          pubOwnSettled = true;
          checkAllSettled();
          return;
        }
        // Only settle empty once server confirms (or offline when navigator is offline)
        const navOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (!snap.metadata.fromCache || navOffline) {
          setOwnLinkedPublicMember(null);
          setOwnMembershipError(null);
          setOwnMembershipErrorKind(null);
          pubOwnSettled = true;
          checkAllSettled();
        }
      },
      (error) => {
        if (cancelled) return;
        const category = classifyErrorCategory(error, {
          navigatorOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
        });
        setOwnMembershipError(getBengaliErrorMessage(category));
        setOwnMembershipErrorKind(mapBackendCategoryToVerificationKind(category));
        pubOwnSettled = true;
        checkAllSettled();
      }
    );

    return () => {
      cancelled = true;
      clearTimeout(fallbackTimer);
      releaseAdminListener();
      releasePrivListener();
      releaseUserListener();
      releaseUidLinkListener();
      releasePubOwnListener();
      unsubAdmin();
      unsubPriv();
      unsubUserAcc();
      unsubUidLink();
      unsubPubOwn();
    };
  }, [authReady, activeUid, retryEpoch, clearModuleError, recordModuleErr]);

  // 2B. Targeted fallback lookup if `ownPublicQuery` returned empty despite a memberId claim in uid_member_links / members_private / users
  const fallbackCandidateMemberId =
    ownUidMemberLink?.memberId ||
    (typeof ownPrivateDoc?.memberId === 'string' ? ownPrivateDoc.memberId : '') ||
    (typeof ownUserAccount?.memberId === 'string' ? ownUserAccount.memberId : '') ||
    '';

  useEffect(() => {
    if (!authReady || !activeUid || roleSettledForUid !== activeUid) return;
    if (ownLinkedPublicMember || !fallbackCandidateMemberId) {
      setMissingPublicRecordForLink(false);
      return;
    }

    let cancelled = false;
    getDocFromServer(doc(db, 'members_public', fallbackCandidateMemberId))
      .then((snap) => {
        if (cancelled) return;
        cacheService.recordRead(1);
        if (snap.exists()) {
          setOwnLinkedPublicMember(mapMemberPublicDoc(snap));
          setMissingPublicRecordForLink(false);
          setOwnMembershipError(null);
          setOwnMembershipErrorKind(null);
        } else {
          setMissingPublicRecordForLink(true);
          setOwnMembershipError(getBengaliErrorMessage('not_found'));
          setOwnMembershipErrorKind('not_found');
        }
      })
      .catch((error) => {
        if (cancelled) return;
        const category = classifyErrorCategory(error, {
          navigatorOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
        });
        if (category === 'permission' && !ownUidMemberLink?.memberId) {
          setOwnMembershipError(getBengaliErrorMessage('missing_uid_mapping'));
          setOwnMembershipErrorKind('missing_uid_mapping');
        } else {
          setOwnMembershipError(getBengaliErrorMessage(category));
          setOwnMembershipErrorKind(mapBackendCategoryToVerificationKind(category));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    activeUid,
    roleSettledForUid,
    ownLinkedPublicMember,
    fallbackCandidateMemberId,
    ownUidMemberLink?.memberId,
    retryEpoch,
  ]);

  const retryMembershipVerification = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    setOwnMembershipError(null);
    setOwnMembershipErrorKind(null);
    setMissingPublicRecordForLink(false);
    if (uid) {
      cacheService.invalidateModules(['members', 'members_private', 'uid_member_links'], uid);
      try {
        const snap = await getDocsFromServer(
          query(collection(db, 'members_public'), where('uid', '==', uid), limit(1))
        );
        if (!snap.empty) {
          setOwnLinkedPublicMember(mapMemberPublicDoc(snap.docs[0]));
          setOwnMembershipError(null);
          setOwnMembershipErrorKind(null);
        } else if (fallbackCandidateMemberId) {
          const fallbackSnap = await getDocFromServer(
            doc(db, 'members_public', fallbackCandidateMemberId)
          );
          if (fallbackSnap.exists()) {
            setOwnLinkedPublicMember(mapMemberPublicDoc(fallbackSnap));
            setMissingPublicRecordForLink(false);
            setOwnMembershipError(null);
            setOwnMembershipErrorKind(null);
          } else {
            setOwnLinkedPublicMember(null);
            setMissingPublicRecordForLink(true);
            setOwnMembershipError(getBengaliErrorMessage('not_found'));
            setOwnMembershipErrorKind('not_found');
          }
        } else {
          setOwnLinkedPublicMember(null);
        }
      } catch (err) {
        const category = classifyErrorCategory(err, {
          navigatorOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
        });
        if (category === 'permission' && fallbackCandidateMemberId && !ownUidMemberLink?.memberId) {
          setOwnMembershipError(getBengaliErrorMessage('missing_uid_mapping'));
          setOwnMembershipErrorKind('missing_uid_mapping');
        } else {
          setOwnMembershipError(getBengaliErrorMessage(category));
          setOwnMembershipErrorKind(mapBackendCategoryToVerificationKind(category));
        }
      }
    }
    setRetryEpoch((e) => e + 1);
    await retryConnectivityCheck();
  }, [retryConnectivityCheck, fallbackCandidateMemberId, ownUidMemberLink?.memberId]);

  const isBootstrapAdmin = Boolean(
    activeUid && authEmail === BOOTSTRAP_SUPER_ADMIN_EMAIL && authEmailVerified
  );

  const hasActiveAssignment = useMemo(
    () => isAdminAssignmentActive(ownAdminAssignment),
    [ownAdminAssignment]
  );

  const prelimEffectiveRole: UserRole = useMemo(() => {
    if (!activeUid) return 'pending';
    if (isBootstrapAdmin) return 'super_admin';
    if (ownLinkedPublicMember) {
      if (
        ownLinkedPublicMember.status === 'suspended' ||
        ownLinkedPublicMember.status === 'banned' ||
        ownLinkedPublicMember.status === 'expired'
      ) {
        return ownLinkedPublicMember.status;
      }
      if (ownLinkedPublicMember.status === 'approved') {
        if (ownAdminAssignment && hasActiveAssignment) {
          return ownAdminAssignment.adminRole;
        }
        return 'member';
      }
    }
    if (ownAdminAssignment && hasActiveAssignment) {
      return ownAdminAssignment.adminRole;
    }
    if (ownPrivateDoc?.status === 'approved') return 'member';
    if (
      ownPrivateDoc?.status === 'suspended' ||
      ownPrivateDoc?.status === 'banned' ||
      ownPrivateDoc?.status === 'expired' ||
      ownPrivateDoc?.status === 'rejected'
    ) {
      return ownPrivateDoc.status;
    }
    if (ownPrivateDoc?.role && !isAdminRole(ownPrivateDoc.role)) {
      return ownPrivateDoc.role;
    }
    if (ownUserAccount?.membershipStatus === 'pending') return 'pending';
    if (ownUserAccount?.membershipStatus === 'rejected') return 'rejected';
    return 'registered_user';
  }, [activeUid, isBootstrapAdmin, ownLinkedPublicMember, ownAdminAssignment, hasActiveAssignment, ownPrivateDoc, ownUserAccount]);

  const effectivePermissions: AdminPermissionKey[] = useMemo(() => {
    if (!activeUid) return [];
    if (isBootstrapAdmin) return [...ALL_ADMIN_PERMISSION_KEYS];
    if (ownAdminAssignment && hasActiveAssignment) {
      return resolveEffectivePermissions({
        entry: ownAdminAssignment,
        customRoles: customAdminRoles,
      });
    }
    return [];
  }, [activeUid, isBootstrapAdmin, ownAdminAssignment, hasActiveAssignment, customAdminRoles]);

  const hasPermission = useCallback(
    (perm: AdminPermissionKey) => hasAdminPermission(perm, effectivePermissions, prelimEffectiveRole),
    [effectivePermissions, prelimEffectiveRole]
  );

  const prelimIsAdmin = isAdminRole(prelimEffectiveRole);
  const prelimIsApprovedMember = useMemo(() => {
    if (!activeUid) return false;
    if (prelimIsAdmin) return true;
    if (ownLinkedPublicMember) {
      return ownLinkedPublicMember.status === 'approved';
    }
    return ownPrivateDoc?.status === 'approved';
  }, [activeUid, prelimIsAdmin, ownLinkedPublicMember, ownPrivateDoc]);

  const allAdminRoleDefinitions = useMemo(() => {
    const customOnly = customAdminRoles.filter(
      (c) => !PREDEFINED_ADMIN_ROLES.some((p) => p.id === c.id || p.slug === c.slug)
    );
    return [...PREDEFINED_ADMIN_ROLES, ...customOnly];
  }, [customAdminRoles]);

  const isRoleContextReady = authReady && (!activeUid || roleSettledForUid === activeUid);
  const canListAllMembers = canManageMembers(prelimEffectiveRole, effectivePermissions);
  const canCoordBlood = canCoordinateBlood(prelimEffectiveRole, effectivePermissions);
  const canManageFin = canManageFinances(prelimEffectiveRole, effectivePermissions);
  const canAccessEvents =
    hasPermission('events.create') || hasPermission('events.edit') || hasPermission('events.delete');
  const canManageNotices = hasPermission('notices.manage');
  const canManageGallery = hasPermission('gallery.manage');
  const canManageBanners = hasPermission('banner.manage') || hasPermission('gallery.manage');
  const canViewApps = hasPermission('applications.view') || hasPermission('applications.review');
  const canSeeProposals = hasPermission('events.edit') || hasPermission('events.create');
  const canSeeDonations =
    hasPermission('donations.view') || hasPermission('donations.verify') || hasPermission('reports.view');
  const canManageAssist = hasPermission('assistance.manage');
  const canManageExp = hasPermission('expenses.manage') || hasPermission('reports.view');
  const canAdminCards = canAdminManageIdCards(prelimEffectiveRole, effectivePermissions) || hasPermission('members.edit');

  // Demand-driven active module set for current route
  const activeModules = useMemo(() => {
    const routeSet = getRequiredModulesForRoute(location.pathname, {
      isSignedIn: Boolean(activeUid),
      isAdmin: prelimIsAdmin,
      isApprovedMember: prelimIsApprovedMember,
    });
    manualModules.forEach((m) => routeSet.add(m));
    return routeSet;
  }, [location.pathname, activeUid, prelimIsAdmin, prelimIsApprovedMember, manualModules]);

  const needSettings = activeModules.has('settings');
  const needMembers = activeModules.has('members');
  const needFullMembers =
    location.pathname.startsWith('/blood') ||
    location.pathname.startsWith('/about') ||
    location.pathname.startsWith('/admin') ||
    manualModules.has('members');
  const needDesignations = activeModules.has('designations');
  const needBlood = activeModules.has('blood_requests');
  const needEvents = activeModules.has('events');
  const needPayments = activeModules.has('payment_accounts');
  const needNotices = activeModules.has('announcements');
  const needGallery = activeModules.has('gallery');
  const needBanners = activeModules.has('homepage_banners');

  const settingsEpoch = moduleEpochs.settings || 0;
  const membersEpoch = moduleEpochs.members || 0;
  const designationsEpoch = moduleEpochs.designations || 0;
  const eventsEpoch = moduleEpochs.events || 0;
  const paymentsEpoch = moduleEpochs.payment_accounts || 0;
  const noticesEpoch = moduleEpochs.announcements || 0;
  const galleryEpoch = moduleEpochs.gallery || 0;
  const bannersEpoch = moduleEpochs.homepage_banners || 0;

  // 3A. Organization Settings (Instant cached hydration + silent once-per-session background revalidation)
  useEffect(() => {
    if (!needSettings) return;
    let active = true;
    const t0 = Date.now();
    const cached = cacheService.getFreshSessionData<SiteContactSettings>('settings');
    if (cached && settingsEpoch === 0 && retryEpoch === 0) {
      setFirestoreSettings(cached);
      setModLoading('settings', false);
      if (settingsRevalidatedOnMountRef.current) {
        return;
      }
      settingsRevalidatedOnMountRef.current = true;
    } else {
      setModLoading('settings', firestoreSettings === null);
      settingsRevalidatedOnMountRef.current = true;
    }

    fetchServerFirstDoc(
      doc(db, 'organization_settings', 'main'),
      `settings:main:${settingsEpoch}:${retryEpoch}`
    )
      .then((snap) => {
        if (!active) return;
        const resolved: SiteContactSettings = snap.exists()
          ? { ...defaultOrganizationSettings, ...(snap.data() as SiteContactSettings) }
          : defaultOrganizationSettings;
        setFirestoreSettings(resolved);
        cacheService.setModuleData('settings', resolved);
        logPerfTiming('fetch:settings', Date.now() - t0);
        recordModuleOk('settings', 'সংস্থার সেটিংস', t0);
      })
      .catch((error) => {
        if (!active) return;
        if (cached) {
          // Cached settings already displayed smoothly — avoid showing destructive banner on background sync error
          setModLoading('settings', false);
          return;
        }
        const cat = classifyErrorCategory(error);
        if (
          (isOfflineOrUnreachable || cat === 'offline') &&
          cat !== 'permission' &&
          cat !== 'auth_expired' &&
          cat !== 'quota_exceeded'
        ) {
          const offline = cacheService.getOfflineFallbackData<SiteContactSettings>('settings');
          if (offline) {
            setFirestoreSettings(offline.data);
            setModOffline('settings', true);
            setModLoading('settings', false);
            clearModuleError('settings');
            return;
          }
        }
        recordModuleErr('settings', 'সংস্থার সেটিংস', error, t0);
      });

    return () => {
      active = false;
    };
  }, [needSettings, settingsEpoch, retryEpoch, isOfflineOrUnreachable, clearModuleError, recordModuleOk, recordModuleErr, setModLoading, setModOffline]);

  // 3B. Approved Members Public Directory + getCountFromServer() (Starts IMMEDIATELY for public routes; upgrades only if full directory or admin scope needed)
  useEffect(() => {
    if (!needMembers) return;
    let active = true;
    const t0 = Date.now();
    const targetScope: 'home' | 'full' = needFullMembers || canListAllMembers ? 'full' : 'home';
    const cacheTag = canListAllMembers ? 'members_admin' : targetScope === 'home' ? 'members_home' : 'members_full';

    const cachedCount = cacheService.getCachedApprovedMembersCount();
    if (cachedCount !== null && membersEpoch === 0 && retryEpoch === 0) {
      setCountsSummary((prev) =>
        prev.approvedMembersCount === cachedCount ? prev : { ...prev, approvedMembersCount: cachedCount }
      );
    } else {
      const approvedCountQuery = query(collection(db, 'members_public'), where('status', '==', 'approved'));
      fetchCollectionCountSafe(approvedCountQuery, `count:members_approved:${membersEpoch}:${retryEpoch}`).then(
        (count) => {
          if (!active || count === null) return;
          cacheService.setCachedApprovedMembersCount(count);
          setCountsSummary((prev) => ({ ...prev, approvedMembersCount: count }));
        }
      );
    }

    // Check fresh public-ttl cache when no mutation invalidated it
    if (membersEpoch === 0 && retryEpoch === 0 && !canListAllMembers) {
      const cached = cacheService.getFreshSessionData<Member[]>('members');
      if (cached && (targetScope === 'home' || membersScopeLoadedRef.current === 'full')) {
        setFirestoreMembers(cached);
        setModLoading('members', false);
        clearModuleError('members');
        return;
      }
    }

    setModLoading('members', firestoreMembers === null || (targetScope === 'full' && membersScopeLoadedRef.current !== 'full'));

    const qMembers = canListAllMembers
      ? collection(db, 'members_public')
      : targetScope === 'home'
      ? query(collection(db, 'members_public'), where('status', '==', 'approved'), limit(20))
      : query(collection(db, 'members_public'), where('status', '==', 'approved'), limit(200));

    fetchServerFirstQuery(qMembers, `members:${cacheTag}:${membersEpoch}:${retryEpoch}`)
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map(mapMemberPublicDoc);
        list.sort((a, b) => (a.serialNo || 9999) - (b.serialNo || 9999));
        setFirestoreMembers(list);
        membersScopeLoadedRef.current = targetScope;
        if (!canListAllMembers) {
          cacheService.setModuleData('members', list);
        }
        logPerfTiming(`fetch:members:${targetScope}`, Date.now() - t0, { count: list.length });
        recordModuleOk('members', 'সদস্য ডিরেক্টরি', t0);
      })
      .catch((error) => {
        if (!active) return;
        const cat = classifyErrorCategory(error);
        if (
          (isOfflineOrUnreachable || cat === 'offline') &&
          cat !== 'permission' &&
          cat !== 'auth_expired' &&
          cat !== 'quota_exceeded'
        ) {
          const offline = cacheService.getOfflineFallbackData<Member[]>('members');
          if (offline) {
            setFirestoreMembers(offline.data);
            setModOffline('members', true);
            setModLoading('members', false);
            clearModuleError('members');
            return;
          }
        }
        recordModuleErr('members', 'সদস্য ডিরেক্টরি', error, t0);
      });

    return () => {
      active = false;
    };
  }, [
    needMembers,
    needFullMembers,
    canListAllMembers,
    membersEpoch,
    retryEpoch,
    isOfflineOrUnreachable,
    clearModuleError,
    recordModuleOk,
    recordModuleErr,
    setModLoading,
    setModOffline,
  ]);

  // 3C. Public Events (Starts IMMEDIATELY — `limit(20)` + `public-ttl`; real-time ONLY on /admin/events)
  useEffect(() => {
    if (!needEvents) return;
    let active = true;
    const t0 = Date.now();
    const isAdminEventsRoute = location.pathname.startsWith('/admin/events');

    if (!canAccessEvents && !isAdminEventsRoute && eventsEpoch === 0 && retryEpoch === 0) {
      const cached = cacheService.getFreshSessionData<EventProgram[]>('events');
      if (cached) {
        setFirestoreEvents(cached);
        setModLoading('events', false);
        return;
      }
    }

    setModLoading('events', firestoreEvents === null);
    const qEvents = canAccessEvents
      ? query(collection(db, 'events'), limit(100))
      : query(collection(db, 'events'), where('published', '==', true), limit(24));

    if (isAdminEventsRoute && canAccessEvents) {
      const release = cacheService.registerListener('events:admin');
      const unsub = onSnapshot(
        qEvents,
        (snap) => {
          cacheService.recordRead(Math.max(1, snap.size));
          const list = snap.docs.map((d) => ({ ...(d.data() as EventProgram), id: d.id }));
          list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          setFirestoreEvents(list);
          recordModuleOk('events', 'কার্যক্রম ও ইভেন্ট', t0);
        },
        (error) => recordModuleErr('events', 'কার্যক্রম ও ইভেন্ট', error, t0)
      );
      return () => {
        active = false;
        release();
        unsub();
      };
    }

    fetchServerFirstQuery(qEvents, `events:${canAccessEvents ? 'admin' : 'pub'}:${eventsEpoch}:${retryEpoch}`)
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => ({ ...(d.data() as EventProgram), id: d.id }));
        list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setFirestoreEvents(list);
        if (!canAccessEvents) {
          cacheService.setModuleData('events', list);
        }
        logPerfTiming('fetch:events', Date.now() - t0, { count: list.length });
        recordModuleOk('events', 'কার্যক্রম ও ইভেন্ট', t0);
      })
      .catch((error) => {
        if (!active) return;
        const cat = classifyErrorCategory(error);
        if (
          (isOfflineOrUnreachable || cat === 'offline') &&
          cat !== 'permission' &&
          cat !== 'auth_expired' &&
          cat !== 'quota_exceeded'
        ) {
          const offline = cacheService.getOfflineFallbackData<EventProgram[]>('events');
          if (offline) {
            setFirestoreEvents(offline.data);
            setModOffline('events', true);
            setModLoading('events', false);
            clearModuleError('events');
            return;
          }
        }
        recordModuleErr('events', 'কার্যক্রম ও ইভেন্ট', error, t0);
      });

    return () => {
      active = false;
    };
  }, [
    needEvents,
    canAccessEvents,
    location.pathname,
    eventsEpoch,
    retryEpoch,
    isOfflineOrUnreachable,
    clearModuleError,
    recordModuleOk,
    recordModuleErr,
    setModLoading,
    setModOffline,
  ]);

  // 3D. Announcements / Notices (Starts IMMEDIATELY — `limit(20)` + `public-ttl`)
  useEffect(() => {
    if (!needNotices) return;
    let active = true;
    const t0 = Date.now();

    if (!canManageNotices && !prelimIsApprovedMember && noticesEpoch === 0 && retryEpoch === 0) {
      const cached = cacheService.getFreshSessionData<AnnouncementItem[]>('announcements');
      if (cached) {
        setFirestoreNotices(cached);
        setModLoading('announcements', false);
        return;
      }
    }

    setModLoading('announcements', firestoreNotices === null);
    const qNotices = canManageNotices
      ? query(collection(db, 'announcements'), limit(60))
      : prelimIsApprovedMember
      ? query(collection(db, 'announcements'), where('published', '==', true), limit(40))
      : query(
          collection(db, 'announcements'),
          where('published', '==', true),
          where('audience', '==', 'public'),
          limit(20)
        );

    fetchServerFirstQuery(
      qNotices,
      `announcements:${canManageNotices ? 'adm' : prelimIsApprovedMember ? 'mem' : 'pub'}:${noticesEpoch}:${retryEpoch}`
    )
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            ...(data as AnnouncementItem),
            id: d.id,
            createdAt: formatTs(data.createdAt),
          };
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setFirestoreNotices(list);
        if (!canManageNotices && !prelimIsApprovedMember) {
          cacheService.setModuleData('announcements', list);
        }
        logPerfTiming('fetch:announcements', Date.now() - t0, { count: list.length });
        recordModuleOk('announcements', 'নোটিশ ও ঘোষণা', t0);
      })
      .catch((error) => {
        if (!active) return;
        const cat = classifyErrorCategory(error);
        if (
          (isOfflineOrUnreachable || cat === 'offline') &&
          cat !== 'permission' &&
          cat !== 'auth_expired' &&
          cat !== 'quota_exceeded'
        ) {
          const offline = cacheService.getOfflineFallbackData<AnnouncementItem[]>('announcements');
          if (offline) {
            setFirestoreNotices(offline.data);
            setModOffline('announcements', true);
            setModLoading('announcements', false);
            clearModuleError('announcements');
            return;
          }
        }
        recordModuleErr('announcements', 'নোটিশ ও ঘোষণা', error, t0);
      });

    return () => {
      active = false;
    };
  }, [
    needNotices,
    canManageNotices,
    prelimIsApprovedMember,
    noticesEpoch,
    retryEpoch,
    isOfflineOrUnreachable,
    clearModuleError,
    recordModuleOk,
    recordModuleErr,
    setModLoading,
    setModOffline,
  ]);

  // 3E. Blood Requests — TTL-cached fetch on Home (`/`), real-time ONLY on Blood/Dashboard/Admin routes!
  useEffect(() => {
    if (!needBlood) return;
    let active = true;
    const t0 = Date.now();
    const isHomeRoute = location.pathname === '/';

    if (isHomeRoute && !canCoordBlood) {
      if (retryEpoch === 0) {
        const cached = cacheService.getFreshSessionData<BloodRequest[]>('blood_requests');
        if (cached) {
          setFirestoreBlood(cached);
          setModLoading('blood_requests', false);
          clearModuleError('blood_requests');
          return;
        }
      }

      setModLoading('blood_requests', firestoreBlood === null);
      const qHomeBlood = query(
        collection(db, 'blood_requests'),
        where('status', 'in', [...PUBLIC_ACTIVE_BLOOD_STATUSES, 'fulfilled', 'completed']),
        limit(15)
      );

      fetchServerFirstQuery(qHomeBlood, `blood_requests:home:${retryEpoch}`)
        .then((snap) => {
          if (!active) return;
          const list = snap.docs.map((d) => ({ ...(d.data() as BloodRequest), id: d.id }));
          list.sort((a, b) => (b.postedAt || '').localeCompare(a.postedAt || ''));
          setFirestoreBlood(list);
          cacheService.setModuleData('blood_requests', list);
          recordModuleOk('blood_requests', 'রক্তদান আবেদন', t0);
        })
        .catch((error) => {
          if (!active) return;
          const cat = classifyErrorCategory(error);
          if (
            (isOfflineOrUnreachable || cat === 'offline') &&
            cat !== 'permission' &&
            cat !== 'auth_expired' &&
            cat !== 'quota_exceeded'
          ) {
            const offline = cacheService.getOfflineFallbackData<BloodRequest[]>('blood_requests');
            if (offline) {
              setFirestoreBlood(offline.data);
              setModOffline('blood_requests', true);
              setModLoading('blood_requests', false);
              clearModuleError('blood_requests');
              return;
            }
          }
          recordModuleErr('blood_requests', 'রক্তদান আবেদন', error, t0);
        });

      return () => {
        active = false;
      };
    }

    setModLoading('blood_requests', firestoreBlood === null);

    let publicBloodList: BloodRequest[] = [];
    let ownBloodList: BloodRequest[] = [];
    const mergeBloodLists = () => {
      const mergedMap = new Map<string, BloodRequest>();
      for (const req of publicBloodList) mergedMap.set(req.id, req);
      for (const req of ownBloodList) mergedMap.set(req.id, req);
      const merged = Array.from(mergedMap.values());
      merged.sort((a, b) => (b.postedAt || '').localeCompare(a.postedAt || ''));
      setFirestoreBlood(merged);
      if (!canCoordBlood) {
        cacheService.setModuleData('blood_requests', publicBloodList);
      }
    };

    const qPublicBlood = canCoordBlood
      ? query(collection(db, 'blood_requests'), limit(100))
      : query(
          collection(db, 'blood_requests'),
          where('status', 'in', [...PUBLIC_ACTIVE_BLOOD_STATUSES, 'fulfilled', 'completed']),
          limit(30)
        );

    const releasePublic = cacheService.registerListener('blood_requests:public');
    const unsubBloodPublic = onSnapshot(
      qPublicBlood,
      (snap) => {
        cacheService.recordRead(Math.max(1, snap.size));
        publicBloodList = snap.docs.map((d) => ({ ...(d.data() as BloodRequest), id: d.id }));
        mergeBloodLists();
        recordModuleOk('blood_requests', 'রক্তদান আবেদন', t0);
      },
      (error) => {
        const cat = classifyErrorCategory(error);
        if (
          (isOfflineOrUnreachable || cat === 'offline') &&
          cat !== 'permission' &&
          cat !== 'auth_expired' &&
          cat !== 'quota_exceeded'
        ) {
          const offline = cacheService.getOfflineFallbackData<BloodRequest[]>('blood_requests');
          if (offline) {
            setFirestoreBlood(offline.data);
            setModOffline('blood_requests', true);
            setModLoading('blood_requests', false);
            clearModuleError('blood_requests');
            return;
          }
        }
        recordModuleErr('blood_requests', 'রক্তদান আবেদন', error, t0);
      }
    );

    let unsubBloodOwn: (() => void) | undefined;
    let releaseOwn: (() => void) | undefined;
    if (!canCoordBlood && activeUid) {
      releaseOwn = cacheService.registerListener('blood_requests:own');
      const qOwnBlood = query(
        collection(db, 'blood_requests'),
        where('postedByUid', '==', activeUid),
        limit(30)
      );
      unsubBloodOwn = onSnapshot(
        qOwnBlood,
        (snap) => {
          cacheService.recordRead(Math.max(1, snap.size));
          ownBloodList = snap.docs.map((d) => ({ ...(d.data() as BloodRequest), id: d.id }));
          mergeBloodLists();
          recordModuleOk('blood_requests', 'রক্তদান আবেদন', t0);
        },
        (error) => recordModuleErr('blood_requests', 'ব্যক্তিগত রক্তদান আবেদন', error, t0)
      );
    }

    return () => {
      active = false;
      releasePublic();
      unsubBloodPublic();
      if (releaseOwn) releaseOwn();
      if (unsubBloodOwn) unsubBloodOwn();
    };
  }, [
    needBlood,
    canCoordBlood,
    activeUid,
    location.pathname,
    retryEpoch,
    isOfflineOrUnreachable,
    clearModuleError,
    recordModuleOk,
    recordModuleErr,
    setModLoading,
    setModOffline,
  ]);

  // 3F. Demand-Loaded Public Modules: Designations, Payment Accounts, Gallery (Fetched ONLY on routes needing them!)
  useEffect(() => {
    if (!needDesignations) return;
    let active = true;
    const t0 = Date.now();

    if (!canListAllMembers && designationsEpoch === 0 && retryEpoch === 0) {
      const cached = cacheService.getFreshSessionData<DesignationItem[]>('designations');
      if (cached) {
        setFirestoreDesignations(cached);
        setModLoading('designations', false);
        return;
      }
    }

    setModLoading('designations', firestoreDesignations === null);
    const qDesig = canListAllMembers
      ? collection(db, 'designations')
      : query(collection(db, 'designations'), where('isActive', '==', true));

    fetchServerFirstQuery(qDesig, `designations:${canListAllMembers ? 'all' : 'active'}:${designationsEpoch}:${retryEpoch}`)
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => ({ ...(d.data() as DesignationItem), id: d.id }));
        list.sort((a, b) => a.sortOrder - b.sortOrder);
        setFirestoreDesignations(list);
        if (!canListAllMembers) cacheService.setModuleData('designations', list);
        recordModuleOk('designations', 'পদবী তালিকা', t0);
      })
      .catch((error) => {
        if (!active) return;
        const cat = classifyErrorCategory(error);
        if (
          (isOfflineOrUnreachable || cat === 'offline') &&
          cat !== 'permission' &&
          cat !== 'auth_expired' &&
          cat !== 'quota_exceeded'
        ) {
          const offline = cacheService.getOfflineFallbackData<DesignationItem[]>('designations');
          if (offline) {
            setFirestoreDesignations(offline.data);
            setModOffline('designations', true);
            setModLoading('designations', false);
            clearModuleError('designations');
            return;
          }
        }
        recordModuleErr('designations', 'পদবী তালিকা', error, t0);
      });

    return () => {
      active = false;
    };
  }, [needDesignations, canListAllMembers, designationsEpoch, retryEpoch, isOfflineOrUnreachable, clearModuleError, recordModuleOk, recordModuleErr, setModLoading, setModOffline]);

  useEffect(() => {
    if (!needPayments) return;
    let active = true;
    const t0 = Date.now();

    if (!canManageFin && paymentsEpoch === 0 && retryEpoch === 0) {
      const cached = cacheService.getFreshSessionData<PaymentAccount[]>('payment_accounts');
      if (cached) {
        setFirestorePayments(cached);
        setModLoading('payment_accounts', false);
        clearModuleError('payment_accounts');
        return;
      }
    }

    setModLoading('payment_accounts', firestorePayments === null);
    const qPay = canManageFin
      ? collection(db, 'payment_accounts')
      : query(collection(db, 'payment_accounts'), where('isActive', '==', true));

    fetchServerFirstQuery(qPay, `payments:${canManageFin ? 'all' : 'active'}:${paymentsEpoch}:${retryEpoch}`)
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => ({ ...(d.data() as PaymentAccount), id: d.id }));
        setFirestorePayments(list);
        if (!canManageFin) cacheService.setModuleData('payment_accounts', list);
        recordModuleOk('payment_accounts', 'পেমেন্ট অ্যাকাউন্ট', t0);
      })
      .catch((error) => {
        if (!active) return;
        const cat = classifyErrorCategory(error);
        if (
          (isOfflineOrUnreachable || cat === 'offline') &&
          cat !== 'permission' &&
          cat !== 'auth_expired' &&
          cat !== 'quota_exceeded'
        ) {
          const offline = cacheService.getOfflineFallbackData<PaymentAccount[]>('payment_accounts');
          if (offline) {
            setFirestorePayments(offline.data);
            setModOffline('payment_accounts', true);
            setModLoading('payment_accounts', false);
            clearModuleError('payment_accounts');
            return;
          }
        }
        recordModuleErr('payment_accounts', 'পেমেন্ট অ্যাকাউন্ট', error, t0);
      });

    return () => {
      active = false;
    };
  }, [needPayments, canManageFin, paymentsEpoch, retryEpoch, isOfflineOrUnreachable, clearModuleError, recordModuleOk, recordModuleErr, setModLoading, setModOffline]);

  useEffect(() => {
    if (!needGallery) return;
    let active = true;
    const t0 = Date.now();
    const isHomeOnlyGallery = (location.pathname === '/' || location.pathname === '') && !canManageGallery;
    const targetScope: 'home' | 'full' = isHomeOnlyGallery ? 'home' : 'full';

    if (
      !canManageGallery &&
      galleryEpoch === 0 &&
      retryEpoch === 0 &&
      (targetScope === 'home' || galleryScopeLoadedRef.current === 'full')
    ) {
      const cached = cacheService.getFreshSessionData<GalleryItem[]>('gallery');
      if (cached) {
        setFirestoreGallery(cached.map((item) => normalizeGalleryItem(item)));
        setModLoading('gallery', false);
        clearModuleError('gallery');
        return;
      }
    }

    setModLoading(
      'gallery',
      firestoreGallery === null || (targetScope === 'full' && galleryScopeLoadedRef.current !== 'full')
    );
    const qGallery = canManageGallery
      ? query(collection(db, 'gallery'), limit(120))
      : targetScope === 'home'
      ? query(collection(db, 'gallery'), where('published', '==', true), limit(16))
      : query(collection(db, 'gallery'), where('published', '==', true), limit(40));

    fetchServerFirstQuery(
      qGallery,
      `gallery:${canManageGallery ? 'all' : targetScope}:${galleryEpoch}:${retryEpoch}`
    )
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => {
          const data = d.data();
          return normalizeGalleryItem({
            ...(data as GalleryItem),
            id: d.id,
            createdAt: formatTs(data.createdAt),
            updatedAt: formatTs(data.updatedAt),
          });
        });
        list.sort((a, b) => {
          const orderDiff = (a.displayOrder ?? 999) - (b.displayOrder ?? 999);
          if (orderDiff !== 0) return orderDiff;
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        });
        setFirestoreGallery(list);
        galleryScopeLoadedRef.current = targetScope;
        if (!canManageGallery) cacheService.setModuleData('gallery', list);
        logPerfTiming(`fetch:gallery:${targetScope}`, Date.now() - t0, { count: list.length });
        recordModuleOk('gallery', 'মিডিয়া গ্যালারি', t0);
      })
      .catch((error) => {
        if (!active) return;
        const cat = classifyErrorCategory(error);
        if (
          (isOfflineOrUnreachable || cat === 'offline') &&
          cat !== 'permission' &&
          cat !== 'auth_expired' &&
          cat !== 'quota_exceeded'
        ) {
          const offline = cacheService.getOfflineFallbackData<GalleryItem[]>('gallery');
          if (offline) {
            setFirestoreGallery(offline.data.map((item) => normalizeGalleryItem(item)));
            setModOffline('gallery', true);
            setModLoading('gallery', false);
            clearModuleError('gallery');
            return;
          }
        }
        recordModuleErr('gallery', 'মিডিয়া গ্যালারি', error, t0);
      });

    return () => {
      active = false;
    };
  }, [
    needGallery,
    canManageGallery,
    location.pathname,
    galleryEpoch,
    retryEpoch,
    isOfflineOrUnreachable,
    clearModuleError,
    recordModuleOk,
    recordModuleErr,
    setModLoading,
    setModOffline,
  ]);

  // 3G. Dynamic Homepage Banners (Fast bounded query with TTL cache)
  useEffect(() => {
    if (!needBanners) return;
    let active = true;
    const t0 = Date.now();
    const isAdminBannersRoute = location.pathname.startsWith('/admin/banners');

    if (!canManageBanners && !isAdminBannersRoute && bannersEpoch === 0 && retryEpoch === 0) {
      const cached = cacheService.getFreshSessionData<HomepageBanner[]>('homepage_banners');
      if (cached) {
        setFirestoreBanners(cached);
        setModLoading('homepage_banners', false);
        return;
      }
    }

    setModLoading('homepage_banners', firestoreBanners === null);
    const qBanners =
      canManageBanners && isAdminBannersRoute
        ? query(collection(db, 'homepageBanners'), limit(30))
        : query(collection(db, 'homepageBanners'), where('isActive', '==', true), limit(10));

    fetchServerFirstQuery(
      qBanners,
      `homepage_banners:${canManageBanners && isAdminBannersRoute ? 'all' : 'active'}:${bannersEpoch}:${retryEpoch}`
    )
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            ...(data as HomepageBanner),
            id: d.id,
            bannerId: String(data.bannerId || d.id),
            displayOrder: typeof data.displayOrder === 'number' ? data.displayOrder : 1,
            displayDuration: typeof data.displayDuration === 'number' ? data.displayDuration : 5,
            isActive: Boolean(data.isActive),
            objectFit: data.objectFit === 'contain' ? 'contain' : 'cover',
            objectPosition: (data.objectPosition as HomepageBanner['objectPosition']) || 'center',
            createdAt: formatTs(data.createdAt),
            updatedAt: formatTs(data.updatedAt),
          } as HomepageBanner;
        });
        list.sort((a, b) => (a.displayOrder || 999) - (b.displayOrder || 999));
        setFirestoreBanners(list);
        if (!canManageBanners || !isAdminBannersRoute) {
          cacheService.setModuleData('homepage_banners', list);
        }
        logPerfTiming('fetch:homepage_banners', Date.now() - t0, { count: list.length });
        recordModuleOk('homepage_banners', 'হোমপেজ ব্যানার', t0);
      })
      .catch((error) => {
        if (!active) return;
        const cat = classifyErrorCategory(error);
        if (
          (isOfflineOrUnreachable || cat === 'offline') &&
          cat !== 'permission' &&
          cat !== 'auth_expired' &&
          cat !== 'quota_exceeded'
        ) {
          const offline = cacheService.getOfflineFallbackData<HomepageBanner[]>('homepage_banners');
          if (offline) {
            setFirestoreBanners(offline.data);
            setModOffline('homepage_banners', true);
            setModLoading('homepage_banners', false);
            clearModuleError('homepage_banners');
            return;
          }
        }
        recordModuleErr('homepage_banners', 'হোমপেজ ব্যানার', error, t0);
      });

    return () => {
      active = false;
    };
  }, [
    needBanners,
    canManageBanners,
    location.pathname,
    bannersEpoch,
    retryEpoch,
    isOfflineOrUnreachable,
    clearModuleError,
    recordModuleOk,
    recordModuleErr,
    setModLoading,
    setModOffline,
  ]);

  // 4A. Core Signed-In Real-Time Listeners (ONLY Notifications + Read Receipts + Member Applications — lightweight!)
  useEffect(() => {
    if (!isRoleContextReady || !activeUid) return;
    const t0 = Date.now();
    const unsubs: (() => void)[] = [];
    const appsFallbackTimer = setTimeout(() => {
      setAppsSettledForUid(activeUid);
    }, 2200);

    const qApps =
      canViewApps && location.pathname.startsWith('/admin')
        ? query(collection(db, 'member_applications'), limit(120))
        : query(collection(db, 'member_applications'), where('applicantUid', '==', activeUid), limit(15));

    const releaseApps = cacheService.registerListener('member_applications');
    unsubs.push(
      releaseApps,
      onSnapshot(
        qApps,
        (snap) => {
          cacheService.recordRead(Math.max(1, snap.size));
          const list = snap.docs.map((d) => {
            const data = d.data();
            const resolvedCreatedAt =
              formatTs(data.createdAt) ||
              formatTs(data.updatedAt) ||
              (d.metadata.hasPendingWrites ? new Date().toISOString() : '');
            return {
              ...(data as MemberApplication),
              id: d.id,
              createdAt: resolvedCreatedAt,
              updatedAt: formatTs(data.updatedAt),
            };
          });
          list.sort((a, b) => (b.createdAt || '9999').localeCompare(a.createdAt || '9999'));
          setMemberApplications(list);
          setAppsSettledForUid(activeUid);
          clearTimeout(appsFallbackTimer);
          recordModuleOk('member_applications', 'সদস্যপদ আবেদন', t0);
        },
        (error) => {
          setAppsSettledForUid(activeUid);
          clearTimeout(appsFallbackTimer);
          recordModuleErr('member_applications', 'সদস্যপদ আবেদন', error, t0);
        }
      )
    );

    const notifRecipients = prelimIsAdmin
      ? [activeUid, 'all_members', 'admins']
      : [activeUid, 'all_members'];
    const qNotifs = query(
      collection(db, 'notifications'),
      where('recipientUid', 'in', notifRecipients),
      limit(50)
    );
    const releaseNotifs = cacheService.registerListener('notifications');
    unsubs.push(
      releaseNotifs,
      onSnapshot(
        qNotifs,
        (snap) => {
          cacheService.recordRead(Math.max(1, snap.size));
          const list = snap.docs.map((d) => {
            const data = d.data();
            const messageText = String(data.message || data.body || '');
            return {
              ...(data as NotificationItem),
              id: d.id,
              notificationId: String(data.notificationId || d.id),
              message: messageText,
              body: String(data.body || messageText),
              readAt: formatTs(data.readAt) || null,
              createdAt: formatTs(data.createdAt),
            };
          });
          setRawNotifications(list);
          recordModuleOk('notifications', 'বিজ্ঞপ্তি', t0);
        },
        (error) => recordModuleErr('notifications', 'বিজ্ঞপ্তি', error, t0)
      )
    );

    const qReadReceipts = query(
      collection(db, 'notification_reads'),
      where('uid', '==', activeUid),
      limit(100)
    );
    const releaseReceipts = cacheService.registerListener('notification_reads');
    unsubs.push(
      releaseReceipts,
      onSnapshot(
        qReadReceipts,
        (snap) => {
          cacheService.recordRead(Math.max(1, snap.size));
          const receiptMap: Record<string, string> = {};
          for (const d of snap.docs) {
            const data = d.data();
            if (typeof data.notifId === 'string' && data.notifId) {
              receiptMap[data.notifId] = formatTs(data.readAt) || new Date().toISOString();
            }
          }
          setNotificationReadReceipts(receiptMap);
        },
        (error) => console.warn('Notification receipts listener warning:', error.message)
      )
    );

    return () => {
      clearTimeout(appsFallbackTimer);
      unsubs.forEach((u) => u());
    };
  }, [
    isRoleContextReady,
    activeUid,
    canViewApps,
    prelimIsAdmin,
    location.pathname,
    retryEpoch,
    recordModuleOk,
    recordModuleErr,
  ]);

  // 4B. Demand-Loaded Private / Admin Modules (ONLY subscribed when active route requires them — unsubscribed on unmount!)
  const needEventProposals = activeModules.has('event_proposals');
  const needDonations = activeModules.has('donations');
  const needAssistance = activeModules.has('assistance_applications');
  const needAppActions = activeModules.has('application_actions');
  const needInternalNotes = activeModules.has('application_internal_notes');
  const needExpenses = activeModules.has('expenses');
  const needMessages = activeModules.has('messages');
  const needIdCards = activeModules.has('member_id_cards');
  const needDirPriv = activeModules.has('member_directory_private');
  const needAdminsList = activeModules.has('admins');
  const needAdminRoles = activeModules.has('admin_roles');
  const needPrivMap = activeModules.has('members_private');
  const needUsers = activeModules.has('users');
  const needAuditLogs = activeModules.has('audit_logs');

  useEffect(() => {
    if (!isRoleContextReady || !activeUid) return;
    const t0 = Date.now();
    const unsubs: (() => void)[] = [];

    if (needEventProposals) {
      const qProposals = canSeeProposals
        ? query(collection(db, 'event_proposals'), limit(100))
        : query(collection(db, 'event_proposals'), where('proposerUid', '==', activeUid), limit(30));
      unsubs.push(
        cacheService.registerListener('event_proposals'),
        onSnapshot(
          qProposals,
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const list = snap.docs.map((d) => {
              const data = d.data();
              return { ...(data as EventProposal), id: d.id, createdAt: formatTs(data.createdAt) };
            });
            list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setEventProposals(list);
            recordModuleOk('event_proposals', 'ইভেন্ট প্রস্তাব', t0);
          },
          (error) => recordModuleErr('event_proposals', 'ইভেন্ট প্রস্তাব', error, t0)
        )
      );
    }

    if (needDonations) {
      const isOverview = location.pathname === '/admin' || location.pathname === '/admin/';
      const qDonations = canSeeDonations
        ? query(collection(db, 'donations'), limit(isOverview ? 120 : 250))
        : query(collection(db, 'donations'), where('donorUid', '==', activeUid), limit(50));
      unsubs.push(
        cacheService.registerListener('donations'),
        onSnapshot(
          qDonations,
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const list = snap.docs.map((d) => {
              const data = d.data();
              return { ...(data as DonationRecord), id: d.id, createdAt: formatTs(data.createdAt) };
            });
            list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setDonations(list);
            if (!canSeeDonations) {
              cacheService.setModuleData('donations', list, activeUid);
            }
            recordModuleOk('donations', 'অনুদান রেকর্ড', t0);
          },
          (error) => recordModuleErr('donations', 'অনুদান রেকর্ড', error, t0)
        )
      );
    }

    if (needAssistance) {
      const qAssist = canManageAssist
        ? query(collection(db, 'assistance_applications'), limit(150))
        : query(collection(db, 'assistance_applications'), where('applicantUid', '==', activeUid), limit(30));
      unsubs.push(
        cacheService.registerListener('assistance_applications'),
        onSnapshot(
          qAssist,
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const list = snap.docs.map((d) => {
              const data = d.data();
              return { ...(data as AssistanceApplication), id: d.id, createdAt: formatTs(data.createdAt) };
            });
            list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setAssistanceApplications(list);
            recordModuleOk('assistance_applications', 'মানবিক সহায়তার আবেদন', t0);
          },
          (error) => recordModuleErr('assistance_applications', 'মানবিক সহায়তার আবেদন', error, t0)
        )
      );
    }

    if (needAppActions) {
      const qAppActions =
        canManageAssist || canCoordBlood
          ? query(collection(db, 'application_actions'), limit(250))
          : query(collection(db, 'application_actions'), where('applicantUid', '==', activeUid), limit(100));
      unsubs.push(
        cacheService.registerListener('application_actions'),
        onSnapshot(
          qAppActions,
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const list = snap.docs.map((d) => {
              const data = d.data();
              return {
                ...(data as ApplicationActionItem),
                id: d.id,
                createdAt: formatTs(data.createdAt) || new Date().toISOString(),
              };
            });
            list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            setApplicationActions(list);
            recordModuleOk('application_actions', 'আবেদন অ্যাকশন টাইমলাইন', t0);
          },
          (error) => recordModuleErr('application_actions', 'আবেদন অ্যাকশন টাইমলাইন', error, t0)
        )
      );
    }

    if (needInternalNotes && (canManageAssist || canCoordBlood)) {
      unsubs.push(
        cacheService.registerListener('application_internal_notes'),
        onSnapshot(
          query(collection(db, 'application_internal_notes'), limit(200)),
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const list = snap.docs.map((d) => {
              const data = d.data();
              return {
                ...(data as ApplicationInternalNoteItem),
                id: d.id,
                createdAt: formatTs(data.createdAt) || new Date().toISOString(),
              };
            });
            list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setApplicationInternalNotes(list);
            recordModuleOk('application_internal_notes', 'অ্যাডমিন অভ্যন্তরীণ নোট', t0);
          },
          (error) => recordModuleErr('application_internal_notes', 'অ্যাডমিন অভ্যন্তরীণ নোট', error, t0)
        )
      );
    }

    if (needExpenses && canManageExp) {
      unsubs.push(
        cacheService.registerListener('expenses'),
        onSnapshot(
          query(collection(db, 'expenses'), limit(150)),
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const list = snap.docs.map((d) => {
              const data = d.data();
              return { ...(data as ExpenseRecord), id: d.id, createdAt: formatTs(data.createdAt) };
            });
            list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setExpenses(list);
            recordModuleOk('expenses', 'ব্যয় ও তহবিল', t0);
          },
          (error) => recordModuleErr('expenses', 'ব্যয় ও তহবিল', error, t0)
        )
      );
    }

    if (needMessages && prelimIsApprovedMember) {
      const qChat = query(
        collection(db, 'messages'),
        where('moderatedHidden', '==', false),
        limit(100)
      );
      unsubs.push(
        cacheService.registerListener('messages'),
        onSnapshot(
          qChat,
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const list = snap.docs.map((d) => {
              const data = d.data();
              return {
                ...(data as ChatMessage),
                id: d.id,
                _sortTs: formatTs(data.createdAt) || String(data.timestamp || ''),
              };
            });
            list.sort((a, b) => a._sortTs.localeCompare(b._sortTs));
            setMessages(list);
            recordModuleOk('messages', 'সদস্যদের মেসেঞ্জার', t0);
          },
          (error) => recordModuleErr('messages', 'সদস্যদের মেসেঞ্জার', error, t0)
        )
      );
    }

    if (needIdCards) {
      if (canAdminCards && location.pathname.startsWith('/admin')) {
        unsubs.push(
          cacheService.registerListener('member_id_cards:admin'),
          onSnapshot(
            collection(db, 'member_id_cards'),
            (snap) => {
              cacheService.recordRead(Math.max(1, snap.size));
              const list = snap.docs.map((d) => {
                const data = d.data();
                return {
                  ...(data as MemberIdCardRecord),
                  id: d.id,
                  createdAt: formatTs(data.createdAt),
                  updatedAt: formatTs(data.updatedAt),
                };
              });
              setMemberIdCards(list);
              recordModuleOk('member_id_cards', 'ডিজিটাল আইডি কার্ড', t0);
            },
            (error) => recordModuleErr('member_id_cards', 'ডিজিটাল আইডি কার্ড', error, t0)
          )
        );
      } else if (prelimIsApprovedMember) {
        const qOwnCard = query(
          collection(db, 'member_id_cards'),
          where('uid', '==', activeUid),
          where('status', '==', 'active'),
          where('memberStatus', '==', 'approved'),
          limit(2)
        );
        unsubs.push(
          cacheService.registerListener('member_id_cards:own'),
          onSnapshot(
            qOwnCard,
            (snap) => {
              cacheService.recordRead(Math.max(1, snap.size));
              const list = snap.docs.map((d) => {
                const data = d.data();
                return {
                  ...(data as MemberIdCardRecord),
                  id: d.id,
                  createdAt: formatTs(data.createdAt),
                  updatedAt: formatTs(data.updatedAt),
                };
              });
              setMemberIdCards(list);
              recordModuleOk('member_id_cards', 'ডিজিটাল আইডি কার্ড', t0);
            },
            (error) => recordModuleErr('member_id_cards', 'ডিজিটাল আইডি কার্ড', error, t0)
          )
        );
      }
    }

    if (needDirPriv && (canListAllMembers || prelimIsAdmin)) {
      unsubs.push(
        cacheService.registerListener('member_directory_private'),
        onSnapshot(
          collection(db, 'member_directory_private'),
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const map: Record<string, MemberDirectoryPrivateRecord> = {};
            for (const d of snap.docs) {
              const data = d.data() as MemberDirectoryPrivateRecord;
              map[d.id] = {
                ...data,
                memberId: data.memberId || d.id,
                updatedAt: formatTs(data.updatedAt),
              };
            }
            setDirectoryPrivateMap(map);
          },
          (error) => console.warn('Directory private contact listener warning:', error.message)
        ),
        cacheService.registerListener('uid_member_links'),
        onSnapshot(
          collection(db, 'uid_member_links'),
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const map: Record<string, UidMemberLinkRecord> = {};
            for (const d of snap.docs) {
              const data = d.data() as UidMemberLinkRecord;
              map[d.id] = {
                ...data,
                uid: data.uid || d.id,
                updatedAt: formatTs(data.updatedAt),
              };
            }
            setUidMemberLinks(map);
          },
          (error) => console.warn('UID member links listener warning:', error.message)
        )
      );
    }

    if (prelimIsAdmin && needAdminsList) {
      unsubs.push(
        cacheService.registerListener('admins:all'),
        onSnapshot(
          collection(db, 'admins'),
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            setAdminRoles(snap.docs.map((d) => d.data() as AdminRoleEntry));
            recordModuleOk('admins', 'অ্যাডমিন দায়িত্ব তালিকা', t0);
          },
          (error) => recordModuleErr('admins', 'অ্যাডমিন দায়িত্ব তালিকা', error, t0)
        )
      );
    }

    if (prelimIsAdmin && needAdminRoles) {
      unsubs.push(
        cacheService.registerListener('admin_roles'),
        onSnapshot(
          collection(db, 'admin_roles'),
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            setCustomAdminRoles(snap.docs.map((d) => d.data() as AdminRoleDefinition));
          },
          (error) => console.warn('Custom admin roles listener warning:', error.message)
        )
      );
    }

    if (prelimIsAdmin && needPrivMap) {
      unsubs.push(
        cacheService.registerListener('members_private:all'),
        onSnapshot(
          collection(db, 'members_private'),
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const map: Record<string, Partial<Member>> = {};
            for (const d of snap.docs) {
              map[d.id] = d.data() as Partial<Member>;
            }
            setPrivateMembers(map);
          },
          (error) => recordModuleErr('members_private', 'ব্যক্তিগত সদস্য তথ্য', error, t0)
        )
      );
    }

    if (prelimIsAdmin && needUsers) {
      const isOverview = location.pathname === '/admin' || location.pathname === '/admin/';
      fetchCollectionCountSafe(collection(db, 'users'), `count:users:${retryEpoch}`, {
        cacheKey: 'registered_users_count',
        ttlMs: 300_000,
      }).then((count) => {
        if (count !== null) setCountsSummary((prev) => ({ ...prev, registeredUsersCount: count }));
      });
      unsubs.push(
        cacheService.registerListener('users:all'),
        onSnapshot(
          query(collection(db, 'users'), limit(isOverview ? 120 : 250)),
          (snap) => {
            cacheService.recordRead(Math.max(1, snap.size));
            const list: RegisteredUserAccount[] = snap.docs.map((d) => {
              const data = d.data() as RegisteredUserAccount;
              return {
                ...data,
                uid: data.uid || d.id,
                createdAt: formatTs(data.createdAt),
                updatedAt: formatTs(data.updatedAt),
              };
            });
            list.sort((a, b) =>
              (b.registeredAt || b.createdAt || '').localeCompare(a.registeredAt || a.createdAt || '')
            );
            setRegisteredUsers(list);
            recordModuleOk('users', 'নিবন্ধিত ব্যবহারকারী', t0);
          },
          (error) => recordModuleErr('users', 'নিবন্ধিত ব্যবহারকারী', error, t0)
        )
      );
    }

    if (prelimIsAdmin && needAuditLogs) {
      const isOverview = location.pathname === '/admin' || location.pathname === '/admin/';
      fetchCollectionCountSafe(collection(db, 'audit_logs'), `count:audit_logs:${retryEpoch}`, {
        cacheKey: 'audit_logs_count',
        ttlMs: 300_000,
      }).then((count) => {
        if (count !== null) setCountsSummary((prev) => ({ ...prev, auditLogsCount: count }));
      });
      if (isOverview) {
        unsubs.push(
          cacheService.registerListener('audit_logs:recent'),
          onSnapshot(
            query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(10)),
            (snap) => {
              cacheService.recordRead(Math.max(1, snap.size));
              const list = snap.docs.map((d) => {
                const data = d.data();
                return { ...(data as AuditLogItem), id: d.id, createdAt: formatTs(data.createdAt) };
              });
              setAuditLogs(list);
              recordModuleOk('audit_logs', 'অডিট লগ', t0);
            },
            (error) => recordModuleErr('audit_logs', 'অডিট লগ', error, t0)
          )
        );
      }
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [
    isRoleContextReady,
    activeUid,
    location.pathname,
    needEventProposals,
    needDonations,
    needAssistance,
    needAppActions,
    needInternalNotes,
    needExpenses,
    needMessages,
    needIdCards,
    needDirPriv,
    needAdminsList,
    needAdminRoles,
    needPrivMap,
    needUsers,
    needAuditLogs,
    canSeeProposals,
    canSeeDonations,
    canManageAssist,
    canCoordBlood,
    canManageExp,
    canAdminCards,
    canListAllMembers,
    prelimIsAdmin,
    prelimIsApprovedMember,
    retryEpoch,
    recordModuleOk,
    recordModuleErr,
  ]);

  // Strict Fresh-Data vs Empty-Seed vs Offline-Fallback Resolution (NEVER flash stale seedData while loading!)
  const isDbSeeded = firestoreMembers !== null && firestoreMembers.length > 0;

  const membersResolution = useMemo(
    () =>
      resolveFreshModuleData({
        serverData: firestoreMembers,
        offlineCacheData: null,
        isOfflineOrUnreachable,
        allowOfflineFallback: true,
        isLoading: Boolean(moduleLoading.members),
        seedFallbackData: initialMembers,
      }),
    [firestoreMembers, isOfflineOrUnreachable, moduleLoading.members]
  );

  const members = useMemo(
    () => (membersResolution.data ? membersResolution.data : []),
    [membersResolution.data]
  );

  const designations = useMemo(() => {
    const res = resolveFreshModuleData({
      serverData: firestoreDesignations,
      offlineCacheData: null,
      isOfflineOrUnreachable,
      allowOfflineFallback: true,
      isLoading: Boolean(moduleLoading.designations),
      seedFallbackData: initialDesignations,
    });
    return res.data || [];
  }, [firestoreDesignations, isOfflineOrUnreachable, moduleLoading.designations]);

  const bloodRequests = useMemo(() => {
    const res = resolveFreshModuleData({
      serverData: firestoreBlood,
      offlineCacheData: null,
      isOfflineOrUnreachable,
      allowOfflineFallback: true,
      isLoading: Boolean(moduleLoading.blood_requests),
      seedFallbackData: initialBloodRequests,
    });
    return res.data || [];
  }, [firestoreBlood, isOfflineOrUnreachable, moduleLoading.blood_requests]);

  const events = useMemo(() => {
    const res = resolveFreshModuleData({
      serverData: firestoreEvents,
      offlineCacheData: null,
      isOfflineOrUnreachable,
      allowOfflineFallback: true,
      isLoading: Boolean(moduleLoading.events),
      seedFallbackData: initialEvents,
    });
    return res.data || [];
  }, [firestoreEvents, isOfflineOrUnreachable, moduleLoading.events]);

  const paymentAccounts = useMemo(() => {
    const res = resolveFreshModuleData({
      serverData: firestorePayments,
      offlineCacheData: null,
      isOfflineOrUnreachable,
      allowOfflineFallback: true,
      isLoading: Boolean(moduleLoading.payment_accounts),
      seedFallbackData: initialPaymentAccounts,
    });
    return res.data || [];
  }, [firestorePayments, isOfflineOrUnreachable, moduleLoading.payment_accounts]);

  const announcements = useMemo(() => {
    const res = resolveFreshModuleData({
      serverData: firestoreNotices,
      offlineCacheData: null,
      isOfflineOrUnreachable,
      allowOfflineFallback: true,
      isLoading: Boolean(moduleLoading.announcements),
      seedFallbackData: initialAnnouncements,
    });
    return res.data || [];
  }, [firestoreNotices, isOfflineOrUnreachable, moduleLoading.announcements]);

  const galleryItems = useMemo(() => {
    const res = resolveFreshModuleData({
      serverData: firestoreGallery,
      offlineCacheData: null,
      isOfflineOrUnreachable,
      allowOfflineFallback: true,
      isLoading: Boolean(moduleLoading.gallery),
      seedFallbackData: initialGalleryItems,
    });
    return (res.data || []).map((item) => normalizeGalleryItem(item));
  }, [firestoreGallery, isOfflineOrUnreachable, moduleLoading.gallery]);

  const homepageBanners = useMemo(() => {
    const isAdminBannersRoute = location.pathname.startsWith('/admin/banners');
    const res = resolveFreshModuleData({
      serverData: firestoreBanners,
      offlineCacheData: null,
      isOfflineOrUnreachable,
      allowOfflineFallback: true,
      isLoading: Boolean(moduleLoading.homepage_banners),
      seedFallbackData: isAdminBannersRoute ? undefined : initialHomepageBanners,
    });
    return res.data || [];
  }, [firestoreBanners, isOfflineOrUnreachable, moduleLoading.homepage_banners, location.pathname]);

  const contactSettings = useMemo(
    () => firestoreSettings || INITIAL_SAFE_CONTACT_SETTINGS,
    [firestoreSettings]
  );

  const approvedMembersCount = useMemo(() => {
    if (countsSummary.approvedMembersCount !== null) return countsSummary.approvedMembersCount;
    return members.filter((m) => m.status === 'approved').length;
  }, [countsSummary.approvedMembersCount, members]);

  const isOfflineCachedData = useMemo(
    () => Object.values(moduleOfflineCached).some(Boolean),
    [moduleOfflineCached]
  );

  // Combined member list ensuring signed-in user's own targeted members_public record is ALWAYS included for membership resolution
  const membersForAuthResolution = useMemo(() => {
    if (!ownLinkedPublicMember) return members;
    if (members.some((m) => m.id === ownLinkedPublicMember.id)) return members;
    return [ownLinkedPublicMember, ...members];
  }, [members, ownLinkedPublicMember]);

  const membershipDataSettled = Boolean(
    !activeUid ||
      (roleSettledForUid === activeUid && appsSettledForUid === activeUid)
  );

  const membershipState: ResolvedMembershipState = useMemo(
    () =>
      resolveCentralMembershipState({
        authReady,
        membershipDataSettled,
        firebaseUser: firebaseUser
          ? {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              emailVerified: firebaseUser.emailVerified,
              displayName: firebaseUser.displayName,
              photoURL: firebaseUser.photoURL,
            }
          : null,
        isBootstrapAdmin,
        ownAdminAssignment,
        hasActiveAdminAssignment: hasActiveAssignment,
        ownPrivateDoc,
        ownUserAccount,
        ownUidMemberLink,
        ownLinkedPublicMember,
        members: membersForAuthResolution,
        memberApplications,
        membershipError: ownMembershipError,
        membershipErrorKind: ownMembershipErrorKind,
        missingPublicRecordForLink,
      }),
    [
      authReady,
      membershipDataSettled,
      firebaseUser,
      isBootstrapAdmin,
      ownAdminAssignment,
      hasActiveAssignment,
      ownPrivateDoc,
      ownUserAccount,
      ownUidMemberLink,
      ownLinkedPublicMember,
      membersForAuthResolution,
      memberApplications,
      ownMembershipError,
      ownMembershipErrorKind,
      missingPublicRecordForLink,
    ]
  );

  const effectiveRole = membershipState.effectiveRole;
  const isAdmin = membershipState.isAdmin;
  const isSuperAdmin = membershipState.isSuperAdmin;
  const isApprovedMember = membershipState.isApprovedMember;
  const membershipLoading = membershipState.loading;
  const centralMembershipStatus = membershipState.status;

  const effectiveRoleNameBn = useMemo(() => {
    if (ownAdminAssignment && hasActiveAssignment) {
      const roleNames = getAdminRoleDisplayList(ownAdminAssignment);
      if (roleNames.length > 0) return roleNames.join(' + ');
    }
    return membershipState.effectiveRoleNameBn || getRoleLabelBn(effectiveRole);
  }, [ownAdminAssignment, hasActiveAssignment, membershipState.effectiveRoleNameBn, effectiveRole]);

  const currentMemberProfile: Member | null = useMemo(() => {
    if (!firebaseUser) return null;
    const publicMatch = membershipState.linkedMember;
    if (publicMatch) {
      const resolvedName = (ownPrivateDoc?.name && ownPrivateDoc.name.trim()) || publicMatch.name;
      const resolvedPhoto =
        (ownPrivateDoc?.photo && ownPrivateDoc.photo.trim()) ||
        (publicMatch.photo && publicMatch.photo.trim()) ||
        firebaseUser.photoURL ||
        getDefaultAvatarDataUrl(resolvedName || 'স');
      const resolvedConsent =
        ownPrivateDoc?.bloodGroupConsent !== undefined
          ? Boolean(ownPrivateDoc.bloodGroupConsent)
          : publicMatch.bloodGroupConsent !== undefined
          ? Boolean(publicMatch.bloodGroupConsent)
          : true;

      const resolvedPhone = (
        ownPrivateDoc?.phoneNumber ||
        ownPrivateDoc?.phone ||
        publicMatch.phoneNumber ||
        publicMatch.phone ||
        ''
      ).trim();
      const resolvedPhoneConsent =
        ownPrivateDoc?.phoneVisibilityConsent !== undefined
          ? Boolean(ownPrivateDoc.phoneVisibilityConsent)
          : ownPrivateDoc?.publicContactConsent !== undefined
          ? Boolean(ownPrivateDoc.publicContactConsent)
          : publicMatch.phoneVisibilityConsent !== undefined
          ? Boolean(publicMatch.phoneVisibilityConsent)
          : Boolean(publicMatch.publicContactConsent);
      const resolvedPhoneApproved =
        publicMatch.phoneVisibilityApproved !== undefined
          ? Boolean(publicMatch.phoneVisibilityApproved)
          : Boolean(ownPrivateDoc?.phoneVisibilityApproved);
      const resolvedWhatsappConsent =
        ownPrivateDoc?.whatsappConsent !== undefined
          ? Boolean(ownPrivateDoc.whatsappConsent)
          : Boolean(publicMatch.whatsappConsent);
      const resolvedWhatsappEnabled =
        publicMatch.whatsappEnabled !== undefined
          ? Boolean(publicMatch.whatsappEnabled)
          : Boolean(ownPrivateDoc?.whatsappEnabled);

      return {
        ...publicMatch,
        ...ownPrivateDoc,
        id: publicMatch.id,
        uid: publicMatch.uid || firebaseUser.uid,
        name: resolvedName,
        phone: resolvedPhone,
        phoneNumber: resolvedPhone,
        publicPhone: publicMatch.publicPhone || '',
        publicContactConsent: resolvedPhoneConsent,
        phoneVisibilityConsent: resolvedPhoneConsent,
        phoneVisibilityApproved: resolvedPhoneApproved,
        phoneVisibilityStatus:
          publicMatch.phoneVisibilityStatus || ownPrivateDoc?.phoneVisibilityStatus,
        whatsappConsent: resolvedWhatsappConsent,
        whatsappEnabled: resolvedWhatsappEnabled,
        photo: resolvedPhoto,
        photoThumbUrl: ownPrivateDoc?.photoThumbUrl || publicMatch.photoThumbUrl || undefined,
        photoUpdatedAt: ownPrivateDoc?.photoUpdatedAt || publicMatch.photoUpdatedAt || '',
        bloodGroupConsent: resolvedConsent,
        presentAddress:
          ownPrivateDoc?.presentAddress ||
          ownPrivateDoc?.address ||
          publicMatch.presentAddress ||
          publicMatch.area ||
          '',
        permanentAddress: ownPrivateDoc?.permanentAddress || publicMatch.permanentAddress || '',
        role: effectiveRole,
        status: isBootstrapAdmin ? 'approved' : publicMatch.status,
        statusReason: membershipState.statusReason || publicMatch.statusReason,
        statusUpdatedAt: membershipState.statusUpdatedAt || publicMatch.statusUpdatedAt,
      };
    }

    const fallbackName =
      ownPrivateDoc?.name ||
      ownUserAccount?.displayName ||
      firebaseUser.displayName ||
      (isSuperAdmin ? 'মুন্না হোসেন' : 'নিবন্ধিত ব্যবহারকারী');

    const fallbackCode =
      ownPrivateDoc?.memberIdCode ||
      ownUserAccount?.memberIdCode ||
      (isSuperAdmin
        ? 'SAUDAS-2026-074'
        : centralMembershipStatus === 'pending_member'
        ? 'SAUDAS-PENDING'
        : 'SAUDAS-USER');

    const fallbackStatus: Member['status'] =
      isAdmin
        ? 'approved'
        : centralMembershipStatus === 'banned_member'
        ? 'banned'
        : centralMembershipStatus === 'suspended_member'
        ? 'suspended'
        : centralMembershipStatus === 'expired_member'
        ? 'expired'
        : centralMembershipStatus === 'rejected_member'
        ? 'rejected'
        : (ownPrivateDoc?.status as Member['status']) || 'pending';

    return {
      id: ownPrivateDoc?.memberId || firebaseUser.uid,
      uid: firebaseUser.uid,
      memberIdCode: fallbackCode,
      name: fallbackName,
      fatherName: ownPrivateDoc?.fatherName || '',
      motherName: ownPrivateDoc?.motherName || '',
      email: firebaseUser.email || ownPrivateDoc?.email || ownUserAccount?.email || '',
      phone: ownPrivateDoc?.phoneNumber || ownPrivateDoc?.phone || '',
      phoneNumber: ownPrivateDoc?.phoneNumber || ownPrivateDoc?.phone || '',
      designation:
        ownPrivateDoc?.designation ||
        (isSuperAdmin ? 'প্রধান সমন্বয়ক ও এডমিন' : isAdmin ? 'প্রশাসক' : 'নিবন্ধিত ব্যবহারকারী'),
      committeeType: isAdmin ? 'executive' : 'general',
      bloodGroup: ownPrivateDoc?.bloodGroup || 'O+',
      photo:
        (ownPrivateDoc?.photo && ownPrivateDoc.photo.trim()) ||
        ownUserAccount?.photoURL ||
        firebaseUser.photoURL ||
        getDefaultAvatarDataUrl(fallbackName),
      photoThumbUrl: ownPrivateDoc?.photoThumbUrl || undefined,
      photoUpdatedAt: ownPrivateDoc?.photoUpdatedAt || '',
      area: ownPrivateDoc?.area || 'যশোর',
      address: ownPrivateDoc?.address || 'মণিরামপুর, যশোর',
      presentAddress: ownPrivateDoc?.presentAddress || ownPrivateDoc?.address || ownPrivateDoc?.area || '',
      permanentAddress: ownPrivateDoc?.permanentAddress || '',
      profession: ownPrivateDoc?.profession || 'সমাজসেবক',
      dob: ownPrivateDoc?.dob || '',
      publicContactConsent: Boolean(
        ownPrivateDoc?.phoneVisibilityConsent ?? ownPrivateDoc?.publicContactConsent
      ),
      phoneVisibilityConsent: Boolean(
        ownPrivateDoc?.phoneVisibilityConsent ?? ownPrivateDoc?.publicContactConsent
      ),
      phoneVisibilityApproved: Boolean(ownPrivateDoc?.phoneVisibilityApproved),
      phoneVisibilityStatus: ownPrivateDoc?.phoneVisibilityStatus,
      whatsappConsent: Boolean(ownPrivateDoc?.whatsappConsent),
      whatsappEnabled: Boolean(ownPrivateDoc?.whatsappEnabled),
      bloodGroupConsent:
        ownPrivateDoc?.bloodGroupConsent !== undefined ? Boolean(ownPrivateDoc.bloodGroupConsent) : true,
      status: fallbackStatus,
      role: effectiveRole,
      joinedDate: ownPrivateDoc?.joinedDate || '2026-01-01',
      isAvailableForBlood: ownPrivateDoc?.isAvailableForBlood ?? true,
    };
  }, [
    firebaseUser,
    membershipState.linkedMember,
    ownPrivateDoc,
    ownUserAccount,
    effectiveRole,
    isAdmin,
    isSuperAdmin,
    centralMembershipStatus,
  ]);

  const ownIdCard: MemberIdCardRecord | null = useMemo(() => {
    if (!firebaseUser || !isApprovedMember) return null;
    return (
      memberIdCards.find(
        (c) =>
          (c.uid === firebaseUser.uid ||
            (currentMemberProfile?.id && c.memberId === currentMemberProfile.id)) &&
          c.status === 'active' &&
          c.memberStatus === 'approved'
      ) || null
    );
  }, [firebaseUser, isApprovedMember, memberIdCards, currentMemberProfile?.id]);

  const notifications = useMemo(
    () =>
      mergeNotificationsWithReadReceipts({
        notifications: rawNotifications,
        readReceipts: notificationReadReceipts,
        viewerUid: firebaseUser?.uid,
        viewerMemberIdCode: currentMemberProfile?.memberIdCode || ownPrivateDoc?.memberIdCode,
        isAdmin,
      }),
    [
      rawNotifications,
      notificationReadReceipts,
      firebaseUser?.uid,
      currentMemberProfile?.memberIdCode,
      ownPrivateDoc?.memberIdCode,
      isAdmin,
    ]
  );

  const unreadNotificationsCount = useMemo(
    () => countUnreadNotifications(notifications),
    [notifications]
  );

  const loadingData = Boolean(moduleLoading.members && firestoreMembers === null);

  const value: AppContextValue = useMemo(
    () => ({
      authReady,
      membershipLoading,
      centralMembershipStatus,
      membershipState,
      ownMembershipError,
      retryMembershipVerification,
      connectionState: connectivity.connectionState,
      backendErrorCategory: connectivity.backendErrorCategory,
      retryConnectivityCheck: connectivity.retryConnectivityCheck,
      connectivityDiagnostics: connectivity,
      moduleErrors,
      moduleLoading,
      moduleOfflineCached,
      isOfflineCachedData,
      clearModuleError,
      retryModuleData,
      ensureModulesLoaded,
      firebaseUser,
      effectiveRole,
      effectiveRoleNameBn,
      effectivePermissions,
      ownAdminAssignment,
      ownUserAccount,
      ownUidMemberLink,
      hasPermission,
      isAdmin,
      isSuperAdmin,
      isApprovedMember,
      currentMemberProfile,
      isDbSeeded,
      loadingData,
      approvedMembersCount,
      countsSummary,
      members,
      registeredUsers,
      privateMembers,
      directoryPrivateMap,
      uidMemberLinks,
      memberIdCards,
      ownIdCard,
      adminRoles,
      customAdminRoles,
      allAdminRoleDefinitions,
      memberApplications,
      designations,
      bloodRequests,
      events,
      eventProposals,
      paymentAccounts,
      donations,
      expenses,
      assistanceApplications,
      applicationActions,
      applicationInternalNotes,
      announcements,
      messages,
      notifications,
      galleryItems,
      homepageBanners,
      auditLogs,
      contactSettings,
      unreadNotificationsCount,
      toasts,
      addToast,
      removeToast,
    }),
    [
      authReady,
      membershipLoading,
      centralMembershipStatus,
      membershipState,
      ownMembershipError,
      retryMembershipVerification,
      connectivity,
      moduleErrors,
      moduleLoading,
      moduleOfflineCached,
      isOfflineCachedData,
      clearModuleError,
      retryModuleData,
      ensureModulesLoaded,
      firebaseUser,
      effectiveRole,
      effectiveRoleNameBn,
      effectivePermissions,
      ownAdminAssignment,
      ownUserAccount,
      ownUidMemberLink,
      hasPermission,
      isAdmin,
      isSuperAdmin,
      isApprovedMember,
      currentMemberProfile,
      isDbSeeded,
      loadingData,
      approvedMembersCount,
      countsSummary,
      members,
      registeredUsers,
      privateMembers,
      directoryPrivateMap,
      uidMemberLinks,
      memberIdCards,
      ownIdCard,
      adminRoles,
      customAdminRoles,
      allAdminRoleDefinitions,
      memberApplications,
      designations,
      bloodRequests,
      events,
      eventProposals,
      paymentAccounts,
      donations,
      expenses,
      assistanceApplications,
      applicationActions,
      applicationInternalNotes,
      announcements,
      messages,
      notifications,
      galleryItems,
      homepageBanners,
      auditLogs,
      contactSettings,
      unreadNotificationsCount,
      toasts,
      addToast,
      removeToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp অবশ্যই AppProvider-এর ভেতরে ব্যবহার করতে হবে।');
  return ctx;
}

// Keep unused reference tree-shakeable for diagnostics export
export { notifyMutationInvalidation };
