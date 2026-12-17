import {
  AdminPermissionKey,
  AdminRoleDefinition,
  AdminRoleEntry,
  AdminRoleType,
  ApplicationActionItem,
  AssistanceApplication,
  AssistanceCategory,
  BannerObjectFit,
  BannerObjectPosition,
  BloodGroup,
  BloodRequest,
  BloodRequestStatus,
  CentralMembershipStatus,
  DonationRecord,
  EventProgram,
  EventProposalStatus,
  ExpenseRecord,
  GalleryCategory,
  GalleryItem,
  GalleryMediaType,
  HomepageBanner,
  IdCardValidityStatus,
  Member,
  MemberApplication,
  MemberDirectoryPrivateRecord,
  MemberIdCardRecord,
  MemberIntegrityAuditRow,
  MemberRegistrationResolution,
  MemberRegistrationStatus,
  MembershipStatus,
  NotificationItem,
  PhoneVisibilityStatus,
  PublicDonorRecognition,
  PublicIdCardVerification,
  RegisteredUserAccount,
  ResolvedMembershipState,
  UidMemberLinkRecord,
  UnifiedApplicationRow,
  UserRole,
  VerificationErrorKind,
} from '../types';
import {
  applyPhotoCacheBuster,
  computeCenterSquareCropRect,
  getDefaultAvatarDataUrl,
  isTemporaryLocalUrl,
} from './imageUtils';
export { computeCenterSquareCropRect };

export type ConnectionState =
  | 'INITIALIZING'
  | 'ONLINE'
  | 'BACKEND_UNAVAILABLE'
  | 'DEVICE_OFFLINE';

export type BackendErrorCategory =
  | 'none'
  | 'offline'
  | 'timeout'
  | 'server_error'
  | 'auth_expired'
  | 'unauthenticated'
  | 'permission'
  | 'not_found'
  | 'quota_exceeded'
  | 'config'
  | 'storage_upload'
  | 'write_failure'
  | 'cancelled'
  | 'unknown';

export type ModuleErrorKind =
  | 'network'
  | 'database_temporary'
  | 'auth'
  | 'unauthenticated'
  | 'permission'
  | 'not_found'
  | 'missing_uid_mapping'
  | 'quota'
  | 'storage_upload'
  | 'write_failure'
  | 'cancelled'
  | 'empty'
  | 'general';

export const BENGALI_ERROR_MESSAGES: Record<ModuleErrorKind, string> = {
  network: 'ইন্টারনেট সংযোগে সমস্যা হচ্ছে। আপনার সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
  database_temporary: 'সার্ভার থেকে তথ্য আনতে সাময়িক সমস্যা হচ্ছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
  auth: 'আপনার লগইন সেশন শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।',
  unauthenticated: 'সদস্যপদ তথ্য দেখতে অনুগ্রহ করে প্রথমে লগইন করুন।',
  permission: 'এই তথ্য দেখার অনুমতি আপনার নেই।',
  not_found: 'সংশ্লিষ্ট সদস্য রেকর্ডটি ডাটাবেজে পাওয়া যায়নি।',
  missing_uid_mapping:
    'এই লগইন অ্যাকাউন্টের সাথে সদস্য রেকর্ডের UID সংযোগ সম্পূর্ণ নয়। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন।',
  quota: 'দৈনিক ডাটাবেজ রিড কোটা সীমা পূর্ণ হয়েছে। কোটা রিসেট হলে অথবা আপগ্রেড করার পর পুনরায় চেষ্টা করুন।',
  storage_upload: 'ছবি ক্লাউড স্টোরেজে আপলোড করা যায়নি। অনুগ্রহ করে সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
  write_failure: 'ডাটাবেজে তথ্য সংরক্ষণ করা যায়নি। অনুগ্রহ করে পুনরায় সংরক্ষণ করুন।',
  cancelled: 'আপলোড প্রক্রিয়া বাতিল করা হয়েছে।',
  empty: 'এখনো কোনো তথ্য পাওয়া যায়নি।',
  general: 'সার্ভারে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে পরে আবার চেষ্টা করুন।',
};

export function mapBackendCategoryToModuleKind(category: BackendErrorCategory): ModuleErrorKind {
  switch (category) {
    case 'offline':
      return 'network';
    case 'timeout':
    case 'server_error':
      return 'database_temporary';
    case 'auth_expired':
      return 'auth';
    case 'unauthenticated':
      return 'unauthenticated';
    case 'permission':
      return 'permission';
    case 'not_found':
      return 'not_found';
    case 'quota_exceeded':
      return 'quota';
    case 'storage_upload':
      return 'storage_upload';
    case 'write_failure':
      return 'write_failure';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'general';
  }
}

export function mapBackendCategoryToVerificationKind(
  category: BackendErrorCategory
): VerificationErrorKind {
  switch (category) {
    case 'offline':
      return 'network';
    case 'timeout':
    case 'server_error':
      return 'database_temporary';
    case 'auth_expired':
      return 'auth';
    case 'unauthenticated':
      return 'unauthenticated';
    case 'permission':
      return 'permission';
    case 'not_found':
      return 'not_found';
    case 'quota_exceeded':
      return 'quota';
    default:
      return 'general';
  }
}

export function isRetryableVerificationError(kind?: VerificationErrorKind | null): boolean {
  return kind === 'network' || kind === 'database_temporary' || kind === 'general';
}

export function getBengaliErrorMessage(
  category: BackendErrorCategory | 'empty' | 'missing_uid_mapping'
): string {
  if (category === 'empty') {
    return BENGALI_ERROR_MESSAGES.empty;
  }
  if (category === 'missing_uid_mapping') {
    return BENGALI_ERROR_MESSAGES.missing_uid_mapping;
  }
  return BENGALI_ERROR_MESSAGES[mapBackendCategoryToModuleKind(category)];
}

export function classifyErrorCategory(
  error: unknown,
  options: { navigatorOnline?: boolean; isConfigured?: boolean } = {}
): BackendErrorCategory {
  const { navigatorOnline = true, isConfigured = true } = options;
  if (!isConfigured) return 'config';

  const errObj = error as {
    message?: unknown;
    code?: unknown;
    status?: unknown;
    status_?: unknown;
    serverResponse?: unknown;
    customData?: { serverResponse?: unknown };
  } | null;

  const rawMsg =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : String(error || '');
  const serverResp =
    typeof errObj?.customData?.serverResponse === 'string'
      ? errObj.customData.serverResponse
      : typeof errObj?.serverResponse === 'string'
      ? errObj.serverResponse
      : '';
  const httpStatus = Number(errObj?.status ?? errObj?.status_);
  const msg = `${rawMsg} ${serverResp}`.toLowerCase();
  const code = (typeof errObj?.code === 'string' ? errObj.code : '').toLowerCase();

  if (code.includes('storage/canceled') || code === 'cancelled' || msg.includes('upload cancelled') || msg.includes('বাতিল করা হয়েছে')) {
    return 'cancelled';
  }
  if (
    code.includes('resource-exhausted') ||
    code.includes('storage/quota-exceeded') ||
    code.includes('r2/free-tier-limit-reached') ||
    httpStatus === 402 ||
    httpStatus === 429 ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded') ||
    msg.includes('free daily read units') ||
    msg.includes('free tier')
  ) {
    return 'quota_exceeded';
  }
  if (
    code.includes('permission-denied') ||
    code.includes('storage/unauthorized') ||
    code.includes('r2/unauthorized') ||
    code.includes('r2/forbidden-origin') ||
    httpStatus === 403 ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('user does not have permission') ||
    msg.includes('permission denied')
  ) {
    return 'permission';
  }
  if (
    code.includes('storage/bucket-not-found') ||
    code.includes('not-found') ||
    code.includes('storage/object-not-found') ||
    httpStatus === 404 ||
    msg.includes('specified bucket does not exist') ||
    msg.includes('bucket does not exist') ||
    msg.includes('no document to update') ||
    msg.includes('document not found') ||
    (code.startsWith('storage/') && (msg.includes('"code": 404') || msg.includes('"code":404') || msg.includes('"message": "not found."') || msg.includes('"message":"not found."')))
  ) {
    return 'not_found';
  }
  if (
    code.includes('token-expired') ||
    code.includes('user-token-expired') ||
    code.includes('id-token-expired') ||
    code.includes('storage/unauthenticated') ||
    code.includes('r2/token-expired') ||
    msg.includes('session expired') ||
    msg.includes('token expired') ||
    msg.includes('user is not authenticated')
  ) {
    return 'auth_expired';
  }
  if (code.includes('unauthenticated') || code.includes('r2/unauthenticated') || httpStatus === 401) {
    return 'unauthenticated';
  }
  if (
    code.includes('deadline-exceeded') ||
    code.includes('storage/retry-limit-exceeded') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('aborted')
  ) {
    return 'timeout';
  }
  if (!navigatorOnline && (code.includes('unavailable') || msg.includes('offline') || msg.includes('network'))) {
    return 'offline';
  }
  if (
    code.includes('unavailable') ||
    msg.includes('failed to get document because the client is offline') ||
    msg.includes('the client is offline') ||
    msg.includes('networkerror') ||
    msg.includes('failed to fetch') ||
    msg.includes('cors') ||
    msg.includes('net::err_')
  ) {
    return navigatorOnline ? 'server_error' : 'offline';
  }
  if (code.startsWith('storage/') || msg.includes('storage')) {
    return 'storage_upload';
  }
  if (msg.includes('write') || msg.includes('save failed') || msg.includes('firestore')) {
    return 'write_failure';
  }
  return 'server_error';
}

export function shouldRetryBackendRequest(
  category: BackendErrorCategory,
  attempt: number,
  maxRetries = 2
): boolean {
  if (attempt >= maxRetries) return false;
  return category === 'timeout' || category === 'server_error' || category === 'offline';
}

export function computeRetryDelayMs(attempt: number, baseDelayMs = 1000): number {
  const safeAttempt = Math.max(0, attempt);
  return Math.min(8000, baseDelayMs * Math.pow(2, safeAttempt));
}

/**
 * Pure connectivity state resolver:
 * Never classifies backend/server errors, timeouts, quota limits, auth expirations, or missing configs
 * as DEVICE_OFFLINE when the app shell / device network is reachable.
 */
export function resolveConnectionState(params: {
  hasCheckedOnce: boolean;
  navigatorOnline: boolean;
  appShellReachable: boolean;
  backendHealthy: boolean;
  backendErrorCategory?: BackendErrorCategory;
}): ConnectionState {
  const {
    hasCheckedOnce,
    navigatorOnline,
    appShellReachable,
    backendHealthy,
    backendErrorCategory = 'none',
  } = params;

  if (!hasCheckedOnce) {
    return 'INITIALIZING';
  }

  // Genuine device offline ONLY when both app shell ping failed AND device reports offline
  // (or network ping completely unreachable without a server HTTP response)
  if (!appShellReachable && !navigatorOnline) {
    return 'DEVICE_OFFLINE';
  }

  if (!appShellReachable && backendErrorCategory === 'offline') {
    return 'DEVICE_OFFLINE';
  }

  if (!backendHealthy) {
    // Expired session or expected auth/permission errors keep app ONLINE (handled per-module)
    if (backendErrorCategory === 'auth_expired' || backendErrorCategory === 'permission') {
      return 'ONLINE';
    }
    return 'BACKEND_UNAVAILABLE';
  }

  return 'ONLINE';
}

export const ADMIN_PERMISSIONS_CATALOG: {
  key: AdminPermissionKey;
  labelBn: string;
  moduleBn: string;
  descriptionBn: string;
}[] = [
  { key: 'members.view', labelBn: 'সদস্য তালিকা দেখা', moduleBn: 'সদস্য ও আবেদন', descriptionBn: 'অনুমোদিত ও স্থগিত সদস্যদের তালিকা এবং প্রোফাইল দেখার অধিকার।' },
  { key: 'members.edit', labelBn: 'সদস্য তথ্য ও ছবি সম্পাদনা', moduleBn: 'সদস্য ও আবেদন', descriptionBn: 'সদস্যদের তথ্য, ছবি, অবস্থা এবং রেকর্ড আপডেট করা।' },
  { key: 'designations.manage', labelBn: 'পদবি ব্যবস্থাপনা', moduleBn: 'সদস্য ও আবেদন', descriptionBn: 'কমিটির পদবি তৈরি, সম্পাদনা ও বিন্যাস করা।' },
  { key: 'applications.view', labelBn: 'সদস্যপদ আবেদন দেখা', moduleBn: 'সদস্য ও আবেদন', descriptionBn: 'অপেক্ষমাণ ও পর্যালোচনাধীন সদস্যপদ আবেদন তালিকা দেখা।' },
  { key: 'applications.review', labelBn: 'সদস্যপদ আবেদন অনুমোদন ও প্রত্যাখ্যান', moduleBn: 'সদস্য ও আবেদন', descriptionBn: 'আবেদন যাচাই করে সদস্যপদ অনুমোদন বা প্রত্যাখ্যান করা।' },
  { key: 'id_cards.view', labelBn: 'ডিজিটাল আইডি কার্ড দেখা', moduleBn: 'আইডি কার্ড', descriptionBn: 'সদস্যদের ডিজিটাল আইডি কার্ড প্রিভিউ ও যাচাই তথ্য দেখা।' },
  { key: 'id_cards.manage', labelBn: 'আইডি কার্ড ইস্যু, স্থগিত, বাতিল ও প্রিন্ট', moduleBn: 'আইডি কার্ড', descriptionBn: 'কার্ড ইস্যু, পুনঃইস্যু, স্থগিত, বাতিল এবং PDF/প্রিন্ট পরিচালনা।' },
  { key: 'donations.view', labelBn: 'অনুদান রেকর্ড দেখা', moduleBn: 'অর্থ ও অনুদান', descriptionBn: 'অনুদানের তালিকা এবং ট্রানজ্যাকশন তথ্য দেখা।' },
  { key: 'donations.verify', labelBn: 'অনুদান যাচাই ও অনুমোদন', moduleBn: 'অর্থ ও অনুদান', descriptionBn: 'অনুদান যাচাই, অনুমোদন বা প্রত্যাখ্যান করা।' },
  { key: 'expenses.manage', labelBn: 'ব্যয় ও তহবিল ব্যবস্থাপনা', moduleBn: 'অর্থ ও অনুদান', descriptionBn: 'ব্যয়ের হিসাব লিপিবদ্ধ ও অনুমোদন পরিচালনা করা।' },
  { key: 'payment_accounts.manage', labelBn: 'অফিসিয়াল পেমেন্ট অ্যাকাউন্ট পরিচালনা', moduleBn: 'অর্থ ও অনুদান', descriptionBn: 'বিকাশ, নগদ, রকেট ও ব্যাংক হিসাব যুক্ত বা পরিবর্তন করা।' },
  { key: 'reports.view', labelBn: 'আর্থিক ও কার্যক্রম রিপোর্ট দেখা', moduleBn: 'অর্থ ও অনুদান', descriptionBn: 'আর্থিক সারসংক্ষেপ এবং CSV রিপোর্ট ডাউনলোড করা।' },
  { key: 'blood.manage', labelBn: 'রক্তদান অনুরোধ ও ক্যাম্পেইন পরিচালনা', moduleBn: 'রক্তদান', descriptionBn: 'জরুরি রক্তের আবেদন অনুমোদন, সম্পন্ন বা বাতিল করা।' },
  { key: 'events.create', labelBn: 'ইভেন্ট ও কর্মসূচি তৈরি', moduleBn: 'ইভেন্ট ও প্রচার', descriptionBn: 'নতুন কর্মসূচি বা ইভেন্ট প্রকাশ করা।' },
  { key: 'events.edit', labelBn: 'ইভেন্ট সম্পাদনা ও প্রস্তাব অনুমোদন', moduleBn: 'ইভেন্ট ও প্রচার', descriptionBn: 'সদস্যদের ইভেন্ট প্রস্তাব অনুমোদন ও ইভেন্ট আপডেট করা।' },
  { key: 'events.delete', labelBn: 'ইভেন্ট মুছে ফেলা', moduleBn: 'ইভেন্ট ও প্রচার', descriptionBn: 'প্রকাশিত ইভেন্ট তালিকা থেকে অপসারণ করা।' },
  { key: 'notices.manage', labelBn: 'নোটিশ ও ঘোষণা পরিচালনা', moduleBn: 'ইভেন্ট ও প্রচার', descriptionBn: 'পাবলিক ও সদস্যদের নোটিশ তৈরি ও প্রকাশ করা।' },
  { key: 'gallery.manage', labelBn: 'মিডিয়া গ্যালারি পরিচালনা', moduleBn: 'ইভেন্ট ও প্রচার', descriptionBn: 'ছবি ও ভিডিও গ্যালারি আইটেম যুক্ত ও প্রকাশ করা।' },
  { key: 'banner.manage', labelBn: 'হোমপেজ ব্যানার ব্যবস্থাপনা', moduleBn: 'ইভেন্ট ও প্রচার', descriptionBn: 'হোমপেজের ডায়নামিক ব্যানার স্লাইডার ছবি ও তথ্য পরিচালনা।' },
  { key: 'messenger.moderate', labelBn: 'মেসেঞ্জার মডারেশন', moduleBn: 'যোগাযোগ', descriptionBn: 'কমিউনিটি মেসেঞ্জারে রিপোর্টকৃত বার্তা নিয়ন্ত্রণ বা আড়াল করা।' },
  { key: 'assistance.manage', labelBn: 'মানবিক সহায়তার আবেদন পরিচালনা', moduleBn: 'সহায়তা ও নীতি', descriptionBn: 'সহায়তার আবেদন পর্যালোচনা ও অনুমোদন করা।' },
  { key: 'audit_logs.view', labelBn: 'অপরিবর্তনীয় অডিট লগ দেখা', moduleBn: 'প্রশাসন', descriptionBn: 'অ্যাডমিন কার্যক্রমের অডিট ইতিহাস দেখা।' },
  { key: 'roles.manage', labelBn: 'অ্যাডমিন দায়িত্ব ও অনুমতি ব্যবস্থাপনা', moduleBn: 'প্রশাসন', descriptionBn: 'সদস্যদের অ্যাডমিন দায়িত্ব প্রদান, পরিবর্তন, স্থগিত বা বাতিল করা।' },
  { key: 'settings.manage', labelBn: 'সংস্থা ও সিস্টেম সেটিংস', moduleBn: 'প্রশাসন', descriptionBn: 'সংস্থার মূল তথ্য, হটলাইন ও সিস্টেম সেটিংস পরিবর্তন করা।' },
];

export const ALL_ADMIN_PERMISSION_KEYS: AdminPermissionKey[] = ADMIN_PERMISSIONS_CATALOG.map((p) => p.key);

export const PREDEFINED_ADMIN_ROLES: AdminRoleDefinition[] = [
  {
    id: 'role_super_admin',
    slug: 'super_admin',
    nameBn: 'সুপার অ্যাডমিন',
    nameEn: 'Super Admin',
    descriptionBn: 'সংস্থার সকল মডিউল, অর্থ, সদস্য, অ্যাডমিন রোল ও সিস্টেম সেটিংসের পূর্ণ অধিকার।',
    defaultPermissions: ALL_ADMIN_PERMISSION_KEYS,
    isSystem: true,
    isActive: true,
  },
  {
    id: 'role_administrator',
    slug: 'administrator',
    nameBn: 'প্রশাসক',
    nameEn: 'Administrator',
    descriptionBn: 'রোল ও সিস্টেম সেটিংস ব্যতীত প্রায় সকল দৈনন্দিন প্রশাসনিক কার্যক্রম পরিচালনার অধিকার।',
    defaultPermissions: [
      'members.view',
      'members.edit',
      'designations.manage',
      'applications.view',
      'applications.review',
      'id_cards.view',
      'id_cards.manage',
      'donations.view',
      'donations.verify',
      'expenses.manage',
      'blood.manage',
      'events.create',
      'events.edit',
      'events.delete',
      'notices.manage',
      'gallery.manage',
      'banner.manage',
      'messenger.moderate',
      'assistance.manage',
      'reports.view',
      'audit_logs.view',
    ],
    isSystem: true,
    isActive: true,
  },
  {
    id: 'role_member_admin',
    slug: 'member_admin',
    nameBn: 'সদস্য ব্যবস্থাপনা অ্যাডমিন',
    nameEn: 'Member Management Admin',
    descriptionBn: 'সদস্য তালিকা, পদবি ব্যবস্থাপনা, সদস্যপদ আবেদন পর্যালোচনা ও আইডি কার্ড প্রদর্শনের অধিকার।',
    defaultPermissions: [
      'members.view',
      'members.edit',
      'designations.manage',
      'applications.view',
      'applications.review',
      'id_cards.view',
    ],
    isSystem: true,
    isActive: true,
  },
  {
    id: 'role_finance_admin',
    slug: 'finance_admin',
    nameBn: 'অর্থ ও অনুদান ব্যবস্থাপনা অ্যাডমিন',
    nameEn: 'Finance & Donation Admin',
    descriptionBn: 'অনুদান যাচাই, ব্যয় ও তহবিল ব্যবস্থাপনা এবং আর্থিক রিপোর্ট দেখার অধিকার।',
    defaultPermissions: ['donations.view', 'donations.verify', 'expenses.manage', 'reports.view'],
    isSystem: true,
    isActive: true,
  },
  {
    id: 'role_blood_coordinator',
    slug: 'blood_coordinator',
    nameBn: 'রক্তদান কর্মসূচি অ্যাডমিন',
    nameEn: 'Blood Program Admin',
    descriptionBn: 'জরুরি রক্তদান অনুরোধ অনুমোদন, সম্পন্ন ও রক্তদান ক্যাম্পেইন পরিচালনার অধিকার।',
    defaultPermissions: ['blood.manage', 'events.create'],
    isSystem: true,
    isActive: true,
  },
  {
    id: 'role_content_admin',
    slug: 'content_admin',
    nameBn: 'ইভেন্ট ও কর্মসূচি অ্যাডমিন',
    nameEn: 'Event & Program Admin',
    descriptionBn: 'ইভেন্ট তৈরি, সম্পাদনা, মুছে ফেলা, প্রস্তাব অনুমোদন ও গ্যালারি পরিচালনার অধিকার।',
    defaultPermissions: ['events.create', 'events.edit', 'events.delete', 'gallery.manage', 'banner.manage'],
    isSystem: true,
    isActive: true,
  },
  {
    id: 'role_communication_admin',
    slug: 'communication_admin',
    nameBn: 'যোগাযোগ ও প্রচার অ্যাডমিন',
    nameEn: 'Communication & Publicity Admin',
    descriptionBn: 'অফিসিয়াল নোটিশ, ঘোষণা, প্রচার ইভেন্ট এবং মিডিয়া গ্যালারি পরিচালনার অধিকার।',
    defaultPermissions: ['notices.manage', 'events.create', 'gallery.manage', 'banner.manage'],
    isSystem: true,
    isActive: true,
  },
  {
    id: 'role_messenger_moderator',
    slug: 'messenger_moderator',
    nameBn: 'মেসেঞ্জার মডারেটর',
    nameEn: 'Messenger Moderator',
    descriptionBn: 'কমিউনিটি মেসেঞ্জার চ্যানেল মডারেশন ও সদস্য বিজ্ঞপ্তি পরিচালনার অধিকার।',
    defaultPermissions: ['messenger.moderate', 'notices.manage'],
    isSystem: true,
    isActive: true,
  },
  {
    id: 'role_id_card_admin',
    slug: 'id_card_admin',
    nameBn: 'আইডি কার্ড ব্যবস্থাপনা অ্যাডমিন',
    nameEn: 'ID Card Management Admin',
    descriptionBn: 'ডিজিটাল আইডি কার্ড ইস্যু, পুনঃইস্যু, স্থগিত, বাতিল, প্রিন্ট ও PDF ডাউনলোডের অধিকার।',
    defaultPermissions: ['id_cards.view', 'id_cards.manage', 'members.view'],
    isSystem: true,
    isActive: true,
  },
  {
    id: 'role_application_review_admin',
    slug: 'application_review_admin',
    nameBn: 'আবেদন যাচাই অ্যাডমিন',
    nameEn: 'Application Review Admin',
    descriptionBn: 'নতুন সদস্যপদ আবেদন পর্যালোচনা, অনুমোদন ও প্রত্যাখ্যান করার অধিকার।',
    defaultPermissions: ['applications.view', 'applications.review'],
    isSystem: true,
    isActive: true,
  },
];

export const ADMIN_ROLES: AdminRoleType[] = [
  'super_admin',
  'administrator',
  'member_admin',
  'finance_admin',
  'blood_coordinator',
  'content_admin',
  'communication_admin',
  'messenger_moderator',
  'id_card_admin',
  'application_review_admin',
];

export function isAdminRole(role?: UserRole | null): boolean {
  if (!role) return false;
  return (ADMIN_ROLES as string[]).includes(role) || role === 'custom_admin';
}

export function getPermissionLabelBn(key: AdminPermissionKey): string {
  return ADMIN_PERMISSIONS_CATALOG.find((p) => p.key === key)?.labelBn || key;
}

export function isAdminAssignmentActive(
  entry?: Pick<AdminRoleEntry, 'status' | 'startAt' | 'expiresAt'> | null,
  nowIsoDate?: string
): boolean {
  if (!entry) return false;
  const status = entry.status || 'active';
  if (status !== 'active') return false;
  const today = nowIsoDate || new Date().toISOString().slice(0, 10);
  if (entry.startAt && entry.startAt.trim() && entry.startAt.trim() > today) {
    return false;
  }
  if (entry.expiresAt && entry.expiresAt.trim() && entry.expiresAt.trim() < today) {
    return false;
  }
  return true;
}

export function getAdminAssignmentStatusLabel(
  entry: Pick<AdminRoleEntry, 'status' | 'startAt' | 'expiresAt'>,
  nowIsoDate?: string
): { code: 'active' | 'scheduled' | 'expired' | 'suspended' | 'revoked'; labelBn: string } {
  const raw = entry.status || 'active';
  if (raw === 'revoked') return { code: 'revoked', labelBn: 'বাতিলকৃত' };
  if (raw === 'suspended') return { code: 'suspended', labelBn: 'সাময়িক স্থগিত' };
  const today = nowIsoDate || new Date().toISOString().slice(0, 10);
  if (entry.startAt && entry.startAt.trim() && entry.startAt.trim() > today) {
    return { code: 'scheduled', labelBn: 'নির্ধারিত (আসন্ন)' };
  }
  if (entry.expiresAt && entry.expiresAt.trim() && entry.expiresAt.trim() < today) {
    return { code: 'expired', labelBn: 'মেয়াদোত্তীর্ণ' };
  }
  return { code: 'active', labelBn: 'সক্রিয়' };
}

export function resolveRoleDefaultPermissions(
  role?: UserRole | string | null,
  customRoles: AdminRoleDefinition[] = [],
  roleId?: string
): AdminPermissionKey[] {
  if (!role && !roleId) return [];
  if (roleId) {
    const customMatch = customRoles.find((r) => r.id === roleId || r.slug === roleId);
    if (customMatch) return [...customMatch.defaultPermissions];
  }
  if (role) {
    const predefined = PREDEFINED_ADMIN_ROLES.find((r) => r.slug === role || r.id === role);
    if (predefined) return [...predefined.defaultPermissions];
    const customBySlug = customRoles.find((r) => r.slug === role);
    if (customBySlug) return [...customBySlug.defaultPermissions];
  }
  return [];
}

export function getAdminRoleDisplayList(entry?: AdminRoleEntry | null): string[] {
  if (!entry) return [];
  if (Array.isArray(entry.assignedRoles) && entry.assignedRoles.length > 0) {
    const names = entry.assignedRoles
      .map((r) => (r.roleNameBn || '').trim() || getRoleLabelBn(r.roleSlug))
      .filter(Boolean);
    if (names.length > 0) {
      return Array.from(new Set(names));
    }
  }
  return [getRoleLabelBn(entry.adminRole, entry.roleNameBn)];
}

export function resolveEffectivePermissions(params: {
  role?: UserRole | null;
  entry?: AdminRoleEntry | null;
  customRoles?: AdminRoleDefinition[];
  isBootstrapSuperAdmin?: boolean;
  nowIsoDate?: string;
}): AdminPermissionKey[] {
  const { role, entry, customRoles = [], isBootstrapSuperAdmin, nowIsoDate } = params;
  if (isBootstrapSuperAdmin) {
    return [...ALL_ADMIN_PERMISSION_KEYS];
  }
  if (entry) {
    if (!isAdminAssignmentActive(entry, nowIsoDate)) {
      return [];
    }
    if (
      entry.adminRole === 'super_admin' ||
      entry.assignedRoles?.some((r) => r.roleSlug === 'super_admin')
    ) {
      return [...ALL_ADMIN_PERMISSION_KEYS];
    }
    let base: AdminPermissionKey[] = [];
    if (Array.isArray(entry.permissions) && entry.permissions.length > 0) {
      base = entry.permissions;
    } else if (Array.isArray(entry.assignedRoles) && entry.assignedRoles.length > 0) {
      const merged = new Set<AdminPermissionKey>();
      for (const ref of entry.assignedRoles) {
        for (const p of resolveRoleDefaultPermissions(ref.roleSlug, customRoles, ref.roleId)) {
          merged.add(p);
        }
      }
      base = Array.from(merged);
    } else {
      base = resolveRoleDefaultPermissions(entry.adminRole, customRoles, entry.roleId);
    }
    const set = new Set<AdminPermissionKey>(base);
    if (Array.isArray(entry.customGrantedPermissions)) {
      for (const perm of entry.customGrantedPermissions) set.add(perm);
    }
    if (Array.isArray(entry.revokedPermissions)) {
      for (const perm of entry.revokedPermissions) set.delete(perm);
    }
    return Array.from(set);
  }
  if (role && isAdminRole(role)) {
    return resolveRoleDefaultPermissions(role, customRoles);
  }
  return [];
}

export function hasAdminPermission(
  perm: AdminPermissionKey,
  permissions?: ReadonlyArray<AdminPermissionKey> | ReadonlySet<AdminPermissionKey> | null,
  role?: UserRole | null
): boolean {
  if (permissions) {
    if (Array.isArray(permissions)) {
      return permissions.includes(perm);
    }
    if (permissions instanceof Set) {
      return permissions.has(perm);
    }
  }
  if (!role || !isAdminRole(role)) return false;
  return resolveRoleDefaultPermissions(role).includes(perm);
}

export function canManageFinances(
  role?: UserRole | null,
  permissions?: ReadonlyArray<AdminPermissionKey> | ReadonlySet<AdminPermissionKey> | null
): boolean {
  if (permissions) {
    return (
      hasAdminPermission('donations.view', permissions) ||
      hasAdminPermission('donations.verify', permissions) ||
      hasAdminPermission('expenses.manage', permissions) ||
      hasAdminPermission('payment_accounts.manage', permissions) ||
      hasAdminPermission('reports.view', permissions)
    );
  }
  return role === 'super_admin' || role === 'administrator' || role === 'finance_admin';
}

export function canManageMembers(
  role?: UserRole | null,
  permissions?: ReadonlyArray<AdminPermissionKey> | ReadonlySet<AdminPermissionKey> | null
): boolean {
  if (permissions) {
    return (
      hasAdminPermission('members.view', permissions) ||
      hasAdminPermission('members.edit', permissions) ||
      hasAdminPermission('designations.manage', permissions) ||
      hasAdminPermission('applications.view', permissions) ||
      hasAdminPermission('applications.review', permissions) ||
      hasAdminPermission('id_cards.view', permissions) ||
      hasAdminPermission('id_cards.manage', permissions)
    );
  }
  return (
    role === 'super_admin' ||
    role === 'administrator' ||
    role === 'member_admin' ||
    role === 'id_card_admin' ||
    role === 'application_review_admin'
  );
}

export function canManageContent(
  role?: UserRole | null,
  permissions?: ReadonlyArray<AdminPermissionKey> | ReadonlySet<AdminPermissionKey> | null
): boolean {
  if (permissions) {
    return (
      hasAdminPermission('events.create', permissions) ||
      hasAdminPermission('events.edit', permissions) ||
      hasAdminPermission('events.delete', permissions) ||
      hasAdminPermission('notices.manage', permissions) ||
      hasAdminPermission('gallery.manage', permissions) ||
      hasAdminPermission('banner.manage', permissions)
    );
  }
  return (
    role === 'super_admin' ||
    role === 'administrator' ||
    role === 'content_admin' ||
    role === 'communication_admin'
  );
}

export function canCoordinateBlood(
  role?: UserRole | null,
  permissions?: ReadonlyArray<AdminPermissionKey> | ReadonlySet<AdminPermissionKey> | null
): boolean {
  if (permissions) {
    return hasAdminPermission('blood.manage', permissions);
  }
  return role === 'super_admin' || role === 'administrator' || role === 'blood_coordinator';
}

export function isEligibleForAdminAssignment(
  member: Pick<Member, 'status' | 'uid'>
): { eligible: boolean; hasLinkedAccount: boolean; reason?: string } {
  if (member.status !== 'approved') {
    const label = getStatusLabelBn(member.status);
    return {
      eligible: false,
      hasLinkedAccount: Boolean(member.uid && member.uid.trim()),
      reason: `সদস্যের অবস্থা "${label}" — শুধুমাত্র অনুমোদিত ও সক্রিয় সদস্যকে প্রশাসনিক দায়িত্ব দেওয়া যাবে।`,
    };
  }
  if (!member.uid || !member.uid.trim()) {
    return {
      eligible: false,
      hasLinkedAccount: false,
      reason: 'সদস্য অনুমোদিত, তবে এখনো নিবন্ধিত পোর্টাল অ্যাকাউন্ট (UID) সংযুক্ত নয়। সাইন-আপ/লিংক সম্পন্ন হলে দায়িত্ব দেওয়া যাবে।',
    };
  }
  return { eligible: true, hasLinkedAccount: true };
}

export function getRoleLabelBn(role: UserRole, customRoleNameBn?: string): string {
  if (customRoleNameBn && customRoleNameBn.trim()) {
    return customRoleNameBn.trim();
  }
  const predefined = PREDEFINED_ADMIN_ROLES.find((r) => r.slug === role);
  if (predefined) return predefined.nameBn;
  const labels: Record<string, string> = {
    custom_admin: 'কাস্টম অ্যাডমিন',
    member: 'অনুমোদিত সদস্য',
    registered_user: 'নিবন্ধিত ব্যবহারকারী',
    pending: 'আবেদন প্রক্রিয়াধীন',
    rejected: 'প্রত্যাখ্যাত',
    suspended: 'সাময়িক স্থগিত',
    banned: 'নিষিদ্ধ',
    expired: 'মেয়াদোত্তীর্ণ',
  };
  return labels[role] || 'নিবন্ধিত ব্যবহারকারী';
}

export function getStatusLabelBn(status: string): string {
  const map: Record<string, string> = {
    active: 'সক্রিয়',
    not_a_member: 'সদস্য নন',
    pending: 'অপেক্ষমাণ',
    pending_review: 'পর্যালোচনা অপেক্ষমাণ',
    under_review: 'পর্যালোচনাধীন',
    submitted: 'জমা হয়েছে',
    approved: 'অনুমোদিত',
    approved_scheduled: 'অনুমোদিত ও নির্ধারিত',
    searching_donor: 'রক্তদাতা খোঁজা হচ্ছে',
    donor_found: 'রক্তদাতা পাওয়া গেছে',
    rejected: 'প্রত্যাখ্যাত',
    suspended: 'সাময়িক স্থগিত',
    revoked: 'বাতিলকৃত',
    cancelled: 'বাতিলকৃত',
    banned: 'নিষিদ্ধ',
    fulfilled: 'সম্পন্ন',
    expired: 'মেয়াদোত্তীর্ণ',
    refunded: 'ফেরতকৃত',
    provided: 'সহায়তা প্রদান সম্পন্ন',
    upcoming: 'আসন্ন',
    completed: 'সম্পন্ন',
  };
  return map[status] || status;
}

/**
 * Convert English digits to Bengali digits
 */
export function toBengaliNumber(num: number | string): string {
  if (num === undefined || num === null) return '';
  const str = String(num);
  const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return str.replace(/[0-9]/g, (w) => bengaliDigits[+w]);
}

/**
 * Format currency in BDT Bengali style (e.g., ৳ ৫,০০০)
 */
export function formatTaka(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = safe.toLocaleString('en-IN');
  return `৳ ${toBengaliNumber(formatted)}`;
}

/**
 * Convert numbers to Bengali words (কথায়) for formal certificates
 */
export function numberToBengaliWords(num: number): string {
  if (!num || isNaN(num)) return 'শূন্য টাকা';
  if (num === 500) return 'পাঁচশত টাকা মাত্র';
  if (num === 1000) return 'এক হাজার টাকা মাত্র';
  if (num === 1500) return 'এক হাজার পাঁচশত টাকা মাত্র';
  if (num === 2000) return 'দুই হাজার টাকা মাত্র';
  if (num === 2500) return 'দুই হাজার পাঁচশত টাকা মাত্র';
  if (num === 3000) return 'তিন হাজার টাকা মাত্র';
  if (num === 5000) return 'পাঁচ হাজার টাকা মাত্র';
  if (num === 10000) return 'দশ হাজার টাকা মাত্র';
  if (num === 15000) return 'পনেরো হাজার টাকা মাত্র';
  if (num === 20000) return 'বিশ হাজার টাকা মাত্র';
  if (num === 25000) return 'পঁচিশ হাজার টাকা মাত্র';
  if (num === 50000) return 'পঞ্চাশ হাজার টাকা মাত্র';
  if (num === 100000) return 'এক লক্ষ টাকা মাত্র';
  return `${toBengaliNumber(num.toLocaleString('en-IN'))} টাকা মাত্র`;
}

/**
 * Convert Bengali digits (০-৯) to English digits (0-9).
 */
export function convertBengaliDigitsToEnglish(input: string): string {
  if (!input) return '';
  const bnToEnMap: Record<string, string> = {
    '০': '0',
    '১': '1',
    '২': '2',
    '৩': '3',
    '৪': '4',
    '৫': '5',
    '৬': '6',
    '৭': '7',
    '৮': '8',
    '৯': '9',
  };
  return input.replace(/[০-৯]/g, (d) => bnToEnMap[d] || d);
}

/**
 * Normalize phone number by converting Bengali digits to English digits
 * and stripping spaces, dashes, +88 prefix
 */
export function normalizePhone(phone: string): string {
  if (!phone) return '';
  const str = convertBengaliDigitsToEnglish(phone);
  let cleaned = str.replace(/[^0-9+]/g, '');
  if (cleaned.startsWith('+880')) {
    cleaned = '0' + cleaned.slice(4);
  } else if (cleaned.startsWith('880')) {
    cleaned = '0' + cleaned.slice(3);
  }
  return cleaned;
}

/**
 * Normalize Bangladesh or international phone numbers into E.164 format (+8801XXXXXXXXX).
 * Handles 01XXXXXXXXX, 8801XXXXXXXXX, +8801XXXXXXXXX, spaces, dashes, and Bengali numerals.
 */
export function normalizePhoneToInternational(rawPhone: string): string {
  if (!rawPhone) return '';
  const english = convertBengaliDigitsToEnglish(rawPhone).trim();
  const digitsOnly = english.replace(/[^0-9]/g, '');
  if (!digitsOnly) return '';

  // Standard Bangladesh local 11-digit mobile number starting with 01 (013..019)
  if (digitsOnly.length === 11 && digitsOnly.startsWith('01')) {
    return `+880${digitsOnly.slice(1)}`;
  }
  // Bangladesh 10-digit missing leading 0 (1XXXXXXXXX)
  if (digitsOnly.length === 10 && digitsOnly.startsWith('1')) {
    return `+880${digitsOnly}`;
  }
  // Bangladesh 8801XXXXXXXXX (13 digits)
  if (digitsOnly.length === 13 && digitsOnly.startsWith('8801')) {
    return `+${digitsOnly}`;
  }
  // Double-prefixed or stray 88001...
  if (digitsOnly.length === 14 && digitsOnly.startsWith('88001')) {
    return `+880${digitsOnly.slice(4)}`;
  }
  // Generic valid international phone (10-15 digits)
  if (digitsOnly.length >= 10 && digitsOnly.length <= 15) {
    return `+${digitsOnly}`;
  }
  return '';
}

/**
 * Build safe WhatsApp click-to-chat URL (https://wa.me/8801XXXXXXXXX).
 * Returns empty string if phone cannot be normalized cleanly.
 */
export function buildWhatsAppChatUrl(rawPhone: string): string {
  const intl = normalizePhoneToInternational(rawPhone);
  if (!intl) return '';
  const digits = intl.replace(/^\+/, '');
  if (digits.length < 10) return '';
  return `https://wa.me/${digits}`;
}

export function resolveEffectiveMemberPhone(
  member?: Partial<Pick<Member, 'phone' | 'phoneNumber' | 'publicPhone'>> | null
): string {
  if (!member) return '';
  return (member.phoneNumber || member.publicPhone || member.phone || '').trim();
}

export function shouldResetPhoneApprovalOnPhoneChange(
  prevPhone?: string | null,
  nextPhone?: string | null
): boolean {
  const prevNorm = normalizePhone(prevPhone || '');
  const nextNorm = normalizePhone(nextPhone || '');
  return prevNorm !== nextNorm;
}

export function getPhoneVisibilityStatusLabelBn(status: PhoneVisibilityStatus): string {
  switch (status) {
    case 'approved':
      return 'অনুমোদিত (দৃশ্যমান)';
    case 'pending_review':
      return 'অ্যাডমিন অনুমোদন অপেক্ষমাণ';
    case 'consent_missing':
      return 'সদস্যের সম্মতি নেই';
    case 'revoked':
      return 'বাতিল / প্রত্যাহারকৃত';
    case 'hidden':
    default:
      return 'লুকানো';
  }
}

export interface ResolvedMemberPhoneVisibility {
  status: PhoneVisibilityStatus;
  labelBn: string;
  consent: boolean;
  approved: boolean;
  whatsappConsent: boolean;
  whatsappEnabled: boolean;
  canShowPhone: boolean;
  canShowWhatsapp: boolean;
  visiblePhone: string;
  whatsappUrl: string;
}

/**
 * Strictly enforce the 3-condition visibility policy:
 * 1. Member status === 'approved'
 * 2. Member explicitly consented (phoneVisibilityConsent === true)
 * 3. Admin explicitly approved (phoneVisibilityApproved === true)
 *
 * WhatsApp button additionally requires:
 * 4. whatsappConsent === true
 * 5. whatsappEnabled === true
 */
export function resolveMemberPhoneVisibilityStatus(
  member?: Partial<Member> | null
): ResolvedMemberPhoneVisibility {
  const consent =
    member?.phoneVisibilityConsent !== undefined
      ? Boolean(member.phoneVisibilityConsent)
      : Boolean(member?.publicContactConsent);
  const approved = member?.phoneVisibilityApproved === true;
  const whatsappConsent = Boolean(member?.whatsappConsent);
  const whatsappEnabled = Boolean(member?.whatsappEnabled);
  const isApprovedMember = member?.status === 'approved';
  const rawPhone = resolveEffectiveMemberPhone(member);

  let status: PhoneVisibilityStatus = 'hidden';
  if (!isApprovedMember) {
    status = 'hidden';
  } else if (!consent) {
    status = 'consent_missing';
  } else if (approved) {
    status = 'approved';
  } else if (member?.phoneVisibilityStatus === 'revoked') {
    status = 'revoked';
  } else {
    status = 'pending_review';
  }

  const canShowPhone = Boolean(isApprovedMember && consent && approved && rawPhone);
  const visiblePhone = canShowPhone ? rawPhone : '';
  const whatsappUrl =
    canShowPhone && whatsappConsent && whatsappEnabled ? buildWhatsAppChatUrl(visiblePhone) : '';
  const canShowWhatsapp = Boolean(whatsappUrl);

  return {
    status,
    labelBn: getPhoneVisibilityStatusLabelBn(status),
    consent,
    approved,
    whatsappConsent,
    whatsappEnabled,
    canShowPhone,
    canShowWhatsapp,
    visiblePhone,
    whatsappUrl,
  };
}

/**
 * Return public-safe phone ONLY when Member is approved, consented, and Admin-approved.
 */
export function getVisibleMemberPhone(member: Partial<Member>): string {
  return resolveMemberPhoneVisibilityStatus(member).visiblePhone;
}

/**
 * Format relative or Bengali date
 */
export function formatBengaliDate(isoOrDateStr: string): string {
  if (!isoOrDateStr) return '';
  const date = new Date(isoOrDateStr);
  if (isNaN(date.getTime())) return isoOrDateStr;

  const monthsBn = [
    'জানুয়ারি',
    'ফেব্রুয়ারি',
    'মার্চ',
    'এপ্রিল',
    'মে',
    'জুন',
    'জুলাই',
    'আগস্ট',
    'সেপ্টেম্বর',
    'অক্টোবর',
    'নভেম্বর',
    'ডিসেম্বর',
  ];

  const day = toBengaliNumber(date.getDate());
  const month = monthsBn[date.getMonth()];
  const year = toBengaliNumber(date.getFullYear());

  return `${day} ${month}, ${year}`;
}

/**
 * STRICT FINANCIAL INVARIANT:
 * Totals are calculated strictly from verified/approved records only.
 * Pending, rejected, or refunded records are NEVER counted in financial balances.
 */
export function calculateFinancialSummary(
  donations: DonationRecord[],
  expenses: ExpenseRecord[]
): {
  totalVerifiedDonations: number;
  totalApprovedExpenses: number;
  currentFundBalance: number;
  pendingDonationsCount: number;
  approvedDonationsCount: number;
} {
  const approvedDonations = donations.filter((d) => d.status === 'approved');
  const pendingDonationsCount = donations.filter((d) => d.status === 'pending').length;
  const approvedExpenses = expenses.filter((e) => e.approvalStatus === 'approved');

  const totalVerifiedDonations = approvedDonations.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );
  const totalApprovedExpenses = approvedExpenses.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );

  return {
    totalVerifiedDonations,
    totalApprovedExpenses,
    currentFundBalance: totalVerifiedDonations - totalApprovedExpenses,
    pendingDonationsCount,
    approvedDonationsCount: approvedDonations.length,
  };
}

/**
 * CRITICAL PRIVACY REQUIREMENT:
 * Sanitize donation records for any consent-approved acknowledgment.
 * Strips phone number, transaction ID, senderAccountNumber, notes, and internal status.
 */
export function sanitizePublicDonors(records: DonationRecord[]): PublicDonorRecognition[] {
  return records
    .filter((r) => r.status === 'approved' && r.publicRecognitionConsent === true)
    .map((record) => ({
      id: record.id,
      donorName: record.isAnonymous
        ? 'নাম প্রকাশে অনিচ্ছুক দাতা'
        : record.donorName || 'শুভাকাঙ্ক্ষী দাতা',
      amount: Number(record.amount) || 0,
      date: record.paymentDate,
      isAnonymous: record.isAnonymous,
    }));
}

/**
 * Filter approved members for public directory
 */
export function filterMembers(
  members: Member[],
  query: string,
  filterType: 'all' | 'executive' | 'general' | 'advisory' | 'blood_donor',
  bloodGroupFilter?: string,
  areaFilter?: string
): Member[] {
  const q = query.trim().toLowerCase();
  const areaQ = (areaFilter || '').trim().toLowerCase();

  return members.filter((member) => {
    // Only approved active members appear in public directory
    if (member.status !== 'approved') return false;

    if (filterType === 'executive' && member.committeeType !== 'executive') return false;
    if (filterType === 'general' && member.committeeType !== 'general') return false;
    if (filterType === 'advisory' && member.committeeType !== 'advisory') return false;
    if (filterType === 'blood_donor' && !member.isAvailableForBlood) return false;

    if (bloodGroupFilter && bloodGroupFilter !== 'all' && member.bloodGroup !== bloodGroupFilter) {
      return false;
    }

    if (areaQ && areaQ !== 'all' && !(member.area || '').toLowerCase().includes(areaQ)) {
      return false;
    }

    if (q) {
      const matchName = member.name.toLowerCase().includes(q);
      const matchDesignation = member.designation.toLowerCase().includes(q);
      const matchArea = (member.area || '').toLowerCase().includes(q);
      const matchProfession = (member.profession || '').toLowerCase().includes(q);
      const matchCode = (member.memberIdCode || '').toLowerCase().includes(q);
      // Match phone only if member opted into public contact consent
      const visiblePhone = getVisibleMemberPhone(member);
      const matchPhone = visiblePhone ? visiblePhone.includes(q) : false;
      return matchName || matchDesignation || matchArea || matchProfession || matchCode || matchPhone;
    }

    return true;
  });
}

/**
 * Determine whether a blood request is expired based on status or expiresAt date
 */
export function isBloodRequestExpired(req: BloodRequest, nowIsoDate?: string): boolean {
  if (req.status === 'expired') return true;
  if (!req.expiresAt) return false;
  const today = nowIsoDate || new Date().toISOString().slice(0, 10);
  return req.expiresAt < today;
}

export const PUBLIC_ACTIVE_BLOOD_STATUSES: BloodRequestStatus[] = [
  'approved',
  'searching_donor',
  'donor_found',
];

export type MemberBloodRequestFilterTab = 'all' | 'pending' | 'approved' | 'completed' | 'cancelled';

export function buildBloodRequestIdCode(dateIso?: string, suffix?: string): string {
  const year = (dateIso || new Date().toISOString()).slice(0, 4);
  const rand =
    suffix ||
    Math.floor(100000 + Math.random() * 900000)
      .toString()
      .slice(0, 6);
  return `BLD-${year}-${rand}`;
}

export function filterMemberBloodRequests(
  requests: BloodRequest[],
  uid?: string | null,
  tab: MemberBloodRequestFilterTab = 'all'
): BloodRequest[] {
  if (!uid) return [];
  const own = requests.filter((req) => req.postedByUid === uid);
  return own.filter((req) => {
    if (tab === 'all') return true;
    if (tab === 'pending') {
      return req.status === 'pending' || req.status === 'under_review';
    }
    if (tab === 'approved') {
      return (
        req.status === 'approved' ||
        req.status === 'searching_donor' ||
        req.status === 'donor_found'
      );
    }
    if (tab === 'completed') {
      return req.status === 'completed' || req.status === 'fulfilled';
    }
    if (tab === 'cancelled') {
      return (
        req.status === 'cancelled' || req.status === 'rejected' || req.status === 'expired'
      );
    }
    return true;
  });
}

/**
 * Filter public blood donation requests (strictly active approved/searching/donor_found & non-expired unless specified)
 */
export function filterBloodRequests(
  requests: BloodRequest[],
  selectedGroup: BloodGroup | 'all',
  urgencyFilter: 'all' | 'critical' | 'high' | 'normal',
  searchQuery = '',
  includeAllStatuses = false
): BloodRequest[] {
  const q = searchQuery.trim().toLowerCase();

  return requests.filter((req) => {
    if (!includeAllStatuses) {
      if (!(PUBLIC_ACTIVE_BLOOD_STATUSES as string[]).includes(req.status)) return false;
      if (isBloodRequestExpired(req)) return false;
    }
    if (selectedGroup !== 'all' && req.bloodGroup !== selectedGroup) {
      return false;
    }
    if (urgencyFilter !== 'all' && req.urgency !== urgencyFilter) {
      return false;
    }
    if (q) {
      const matchPatient = req.isAnonymized ? false : req.patientName.toLowerCase().includes(q);
      const matchHospital = req.hospital.toLowerCase().includes(q);
      const matchLocation = req.location.toLowerCase().includes(q);
      const matchContact = req.contactPerson.toLowerCase().includes(q);
      const matchCode = (req.requestIdCode || req.id || '').toLowerCase().includes(q);
      return matchPatient || matchHospital || matchLocation || matchContact || matchCode;
    }
    return true;
  });
}

/**
 * Pagination helper
 */
export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number
): { items: T[]; totalPages: number; currentPage: number; totalItems: number } {
  const totalItems = items.length;
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    totalPages,
    currentPage,
    totalItems,
  };
}

/**
 * Generate RFC 4180 CSV string with UTF-8 BOM for Bengali Excel compatibility
 */
export function generateCsvContent(headers: string[], rows: (string | number)[][]): string {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headerLine = headers.map(escapeCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCell).join(','));
  return '\uFEFF' + [headerLine, ...dataLines].join('\n');
}

/**
 * Strict Authorization Check: Can a member view/download/print an ID card as owner?
 * Denies visitors, pending applicants, suspended/banned members, other members, and revoked/expired cards.
 */
export function canMemberAccessOwnIdCard(params: {
  isSignedIn: boolean;
  viewerUid?: string | null;
  memberStatus?: Member['status'] | null;
  role?: UserRole | null;
  card?: Pick<MemberIdCardRecord, 'uid' | 'status' | 'memberStatus' | 'expiryDate'> | null;
  nowIsoDate?: string;
}): boolean {
  const { isSignedIn, viewerUid, memberStatus, role, card, nowIsoDate } = params;
  if (!isSignedIn || !viewerUid) return false;
  if (memberStatus !== 'approved') return false;
  if (
    role === 'registered_user' ||
    role === 'pending' ||
    role === 'rejected' ||
    role === 'suspended' ||
    role === 'banned' ||
    role === 'expired'
  ) {
    return false;
  }
  if (!card) return false;
  if (!card.uid || card.uid !== viewerUid) return false;
  if (card.status !== 'active' || card.memberStatus !== 'approved') return false;
  const today = nowIsoDate || new Date().toISOString().slice(0, 10);
  if (card.expiryDate && card.expiryDate < today) return false;
  return true;
}

/**
 * Strict Authorization Check: Can an admin manage/view/issue/revoke member digital ID cards?
 */
export function canAdminManageIdCards(
  role?: UserRole | null,
  permissions?: ReadonlyArray<AdminPermissionKey> | ReadonlySet<AdminPermissionKey> | null
): boolean {
  if (permissions) {
    return (
      hasAdminPermission('id_cards.manage', permissions) ||
      hasAdminPermission('id_cards.view', permissions)
    );
  }
  return (
    role === 'super_admin' ||
    role === 'administrator' ||
    role === 'member_admin' ||
    role === 'id_card_admin'
  );
}

/**
 * Evaluate public QR verification state (Valid & Active / Expired / Suspended / Revoked / Invalid).
 */
export function evaluateIdCardValidity(
  verification:
    | Pick<
        PublicIdCardVerification,
        'validityStatus' | 'cardStatus' | 'memberStatus' | 'expiryDate'
      >
    | null
    | undefined,
  nowIsoDate?: string
): IdCardValidityStatus {
  if (!verification) return 'invalid';

  if (
    verification.cardStatus === 'revoked' ||
    verification.validityStatus === 'revoked' ||
    verification.memberStatus === 'banned'
  ) {
    return 'revoked';
  }

  if (
    verification.cardStatus === 'suspended' ||
    verification.validityStatus === 'suspended' ||
    verification.memberStatus === 'suspended'
  ) {
    return 'suspended';
  }

  const today = nowIsoDate || new Date().toISOString().slice(0, 10);
  if (
    verification.cardStatus === 'expired' ||
    verification.validityStatus === 'expired' ||
    verification.memberStatus === 'expired' ||
    (Boolean(verification.expiryDate) && verification.expiryDate < today)
  ) {
    return 'expired';
  }

  if (
    verification.validityStatus === 'valid' &&
    (!verification.cardStatus || verification.cardStatus === 'active') &&
    (!verification.memberStatus || verification.memberStatus === 'approved')
  ) {
    return 'valid';
  }

  return 'invalid';
}

/**
 * Derive authoritative verification status from card + member status + expiry date.
 */
export function resolveIdCardVerificationValidityStatus(params: {
  cardStatus: MemberIdCardRecord['status'];
  memberStatus: MemberIdCardRecord['memberStatus'];
  expiryDate?: string;
  nowIsoDate?: string;
}): IdCardValidityStatus {
  const { cardStatus, memberStatus, expiryDate, nowIsoDate } = params;
  if (cardStatus === 'revoked' || memberStatus === 'banned') return 'revoked';
  if (cardStatus === 'suspended' || memberStatus === 'suspended') return 'suspended';
  const today = nowIsoDate || new Date().toISOString().slice(0, 10);
  if (cardStatus === 'expired' || memberStatus === 'expired' || (expiryDate && expiryDate < today)) {
    return 'expired';
  }
  if (cardStatus === 'active' && memberStatus === 'approved') return 'valid';
  return 'invalid';
}

/**
 * Strictly enforce explicit member consent + admin approval before returning phone number on QR Verification Page.
 */
export function getVisibleVerificationPhone(
  verification?: Pick<
    PublicIdCardVerification,
    | 'publicContactConsent'
    | 'phoneVisibilityConsent'
    | 'phoneVisibilityApproved'
    | 'publicPhone'
    | 'memberStatus'
  > | null
): string {
  if (!verification) return '';
  if (verification.memberStatus && verification.memberStatus !== 'approved') return '';
  const hasConsent =
    verification.phoneVisibilityConsent !== undefined
      ? verification.phoneVisibilityConsent === true
      : verification.publicContactConsent === true;
  if (!hasConsent) return '';
  if (verification.phoneVisibilityApproved !== true) return '';
  return (verification.publicPhone || '').trim();
}

export function getVisibleVerificationWhatsAppUrl(
  verification?: Pick<
    PublicIdCardVerification,
    | 'publicContactConsent'
    | 'phoneVisibilityConsent'
    | 'phoneVisibilityApproved'
    | 'whatsappConsent'
    | 'whatsappEnabled'
    | 'publicPhone'
    | 'memberStatus'
  > | null
): string {
  if (!verification) return '';
  const visiblePhone = getVisibleVerificationPhone(verification);
  if (!visiblePhone) return '';
  if (verification.whatsappConsent !== true || verification.whatsappEnabled !== true) return '';
  return buildWhatsAppChatUrl(visiblePhone);
}

/**
 * Extract clean verification token from raw token, /verify-card/:token URL, or ?token= query URL.
 */
export function extractVerificationTokenFromInput(rawInput: string): string {
  const cleaned = (rawInput || '').trim();
  if (!cleaned) return '';
  try {
    if (/^https?:\/\//i.test(cleaned) || cleaned.startsWith('/')) {
      const parsed = new URL(cleaned, 'https://saudas.org');
      const queryToken = parsed.searchParams.get('token');
      if (queryToken && queryToken.trim()) {
        return decodeURIComponent(queryToken.trim());
      }
      if (parsed.pathname.includes('/verify-card/')) {
        const segment = parsed.pathname.split('/verify-card/').pop()?.split('/')[0] || '';
        return decodeURIComponent(segment.trim());
      }
    }
  } catch {
    // Fallback to string extraction below
  }
  if (cleaned.includes('token=')) {
    const afterParam = cleaned.split('token=').pop()?.split(/[&#]/)[0] || '';
    if (afterParam.trim()) return decodeURIComponent(afterParam.trim());
  }
  if (cleaned.includes('/verify-card/')) {
    const part = cleaned.split('/verify-card/').pop()?.split(/[?#]/)[0] || '';
    return part.trim();
  }
  return cleaned;
}

/**
 * Format secure zero-PII verification URL for Digital ID Card QR Code.
 * Encodes ONLY the verification route with unguessable token (never phone, address, DOB, or blood group).
 */
export function formatSecureQrVerifyUrl(verificationToken: string, origin = 'https://saudas.org'): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/verify-card/${encodeURIComponent(verificationToken.trim())}`;
}

/**
 * Strictly enforce explicit member consent before rendering blood group on ID Card.
 */
export function consentFilteredBloodGroup(
  bloodGroup: BloodGroup,
  bloodGroupConsent?: boolean
): BloodGroup | null {
  return bloodGroupConsent === true ? bloodGroup : null;
}

/**
 * Build deterministic official ID Card number with reissue suffix.
 */
export function buildIdCardNumber(memberIdCode: string, reissueCount = 0): string {
  const safeCode = (memberIdCode || 'SAUDAS-2026').replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
  return `CARD-${safeCode}-R${String(Math.max(0, reissueCount) + 1).padStart(2, '0')}`;
}

/**
 * Generate cryptographically strong URL-safe verification token (^[a-zA-Z0-9_-]{24,}$).
 */
export function generateVerificationToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `saudas_tk_${hex}`;
}

/**
 * Dynamically resolves Current President, Current General Secretary, and Current Treasurer
 * from live approved members database in real-time (without sensitive fields).
 */
export function getOrganizationLeadership(members: Member[]) {
  const president =
    members.find(
      (m) =>
        m.status === 'approved' &&
        (m.designation.trim() === 'সভাপতি' ||
          m.designation === 'প্রতিষ্ঠাতা ও সভাপতি' ||
          (m.designation.includes('সভাপতি') &&
            !m.designation.includes('সহ-সভাপতি') &&
            !m.designation.includes('সহ সভাপতি') &&
            !m.designation.includes('সহ-') &&
            !m.designation.includes('উপদেষ্টা')))
    ) ||
    ({
      id: 'mem_1',
      serialNo: 1,
      memberIdCode: 'SAUDAS-2026-001',
      name: 'মো: হুমায়ুন কবীর',
      designation: 'সভাপতি',
      area: 'রামপুর, যশোর',
      photo: getDefaultAvatarDataUrl('মো: হুমায়ুন কবীর'),
      bloodGroup: 'O+',
      profession: 'সমাজসেবক ও সংগঠক',
      committeeType: 'executive',
      publicContactConsent: true,
      phoneVisibilityConsent: true,
      phoneVisibilityApproved: true,
      phoneVisibilityStatus: 'approved',
      phone: '01724-120376',
      phoneNumber: '01724-120376',
      role: 'member',
      status: 'approved',
      joinedDate: '2026-01-01',
      isAvailableForBlood: true,
    } as Member);

  const secretary =
    members.find(
      (m) =>
        m.status === 'approved' &&
        (m.designation.trim() === 'সাধারণ সম্পাদক' ||
          (m.designation.includes('সাধারণ সম্পাদক') &&
            !m.designation.includes('যুগ্ম') &&
            !m.designation.includes('সহ-') &&
            !m.designation.includes('সহ ')))
    ) ||
    ({
      id: 'mem_12',
      serialNo: 12,
      memberIdCode: 'SAUDAS-2026-012',
      name: 'মো: ফিরোজ আহমেদ',
      designation: 'সাধারণ সম্পাদক',
      area: 'শাহপুর, যশোর',
      photo: getDefaultAvatarDataUrl('মো: ফিরোজ আহমেদ'),
      bloodGroup: 'A+',
      profession: 'সমাজসেবক ও সংগঠক',
      committeeType: 'executive',
      publicContactConsent: true,
      phoneVisibilityConsent: true,
      phoneVisibilityApproved: true,
      phoneVisibilityStatus: 'approved',
      phone: '01611-254580',
      phoneNumber: '01611-254580',
      role: 'member',
      status: 'approved',
      joinedDate: '2026-01-01',
      isAvailableForBlood: true,
    } as Member);

  const treasurer =
    members.find(
      (m) =>
        m.status === 'approved' &&
        (m.designation.trim() === 'কোষাধ্যক্ষ' ||
          (m.designation.includes('কোষাধ্যক্ষ') && !m.designation.includes('সহ-')))
    ) ||
    ({
      id: 'mem_26',
      serialNo: 26,
      memberIdCode: 'SAUDAS-2026-026',
      name: 'মো: আবু সাঈদ',
      designation: 'কোষাধ্যক্ষ',
      area: 'রামপুর, যশোর',
      photo: getDefaultAvatarDataUrl('মো: আবু সাঈদ'),
      bloodGroup: 'B+',
      profession: 'সমাজসেবক ও সংগঠক',
      committeeType: 'executive',
      publicContactConsent: true,
      phoneVisibilityConsent: true,
      phoneVisibilityApproved: true,
      phoneVisibilityStatus: 'approved',
      phone: '01797-315660',
      phoneNumber: '01797-315660',
      role: 'member',
      status: 'approved',
      joinedDate: '2026-01-01',
      isAvailableForBlood: true,
    } as Member);

  return { president, secretary, treasurer };
}

/**
 * Pure helper: Resolves the matching public member record for a signed-in user by uid, memberId, or email/super-admin fallback.
 */
export function resolveLinkedPublicMember(
  members: Member[],
  params: {
    uid?: string | null;
    memberId?: string | null;
    memberIdCode?: string | null;
    email?: string | null;
    isSuperAdmin?: boolean;
  }
): Member | null {
  const { uid, memberId, memberIdCode, email, isSuperAdmin } = params;
  if (uid) {
    const byUid = members.find((m) => m.uid === uid);
    if (byUid) return byUid;
  }
  if (memberId) {
    const byId = members.find((m) => m.id === memberId);
    if (byId) return byId;
  }
  if (memberIdCode) {
    const byCode = members.find((m) => m.memberIdCode === memberIdCode);
    if (byCode) return byCode;
  }
  if (email && email.trim()) {
    const cleanEmail = email.trim().toLowerCase();
    const byEmail = members.find(
      (m) => m.status === 'approved' && (m.email || '').trim().toLowerCase() === cleanEmail
    );
    if (byEmail) return byEmail;
  }
  if (isSuperAdmin) {
    const adminMember = members.find(
      (m) => m.memberIdCode === 'SAUDAS-2026-074' || m.id === 'mem_74'
    );
    if (adminMember) return adminMember;
  }
  return null;
}

/**
 * Pure helper: Computes synchronized Digital ID Card payload fields whenever member profile/photo changes.
 * Ensures single source of truth without inventing fake values for missing optional fields.
 */
export function buildSyncedIdCardPatch(params: {
  member: Partial<Member>;
  photoUpdatedAt?: string;
}): Record<string, string | boolean> {
  const { member, photoUpdatedAt } = params;
  const patch: Record<string, string | boolean> = {};
  if (member.name !== undefined) patch.fullName = member.name.trim();
  if (member.designation !== undefined) patch.designation = member.designation.trim();
  if (member.area !== undefined) patch.area = member.area.trim();
  if (member.bloodGroup !== undefined) patch.bloodGroup = member.bloodGroup;
  if (member.bloodGroupConsent !== undefined) {
    patch.bloodGroupConsent = Boolean(member.bloodGroupConsent);
  }
  if (member.publicContactConsent !== undefined) {
    patch.publicContactConsent = Boolean(member.publicContactConsent);
  }
  if (member.phoneVisibilityConsent !== undefined) {
    patch.phoneVisibilityConsent = Boolean(member.phoneVisibilityConsent);
    patch.publicContactConsent = Boolean(member.phoneVisibilityConsent);
  }
  if (member.phoneVisibilityApproved !== undefined) {
    patch.phoneVisibilityApproved = Boolean(member.phoneVisibilityApproved);
  }
  if (member.phoneVisibilityStatus !== undefined) {
    patch.phoneVisibilityStatus = member.phoneVisibilityStatus;
  }
  if (member.whatsappConsent !== undefined) {
    patch.whatsappConsent = Boolean(member.whatsappConsent);
  }
  if (member.whatsappEnabled !== undefined) {
    patch.whatsappEnabled = Boolean(member.whatsappEnabled);
  }
  if (member.photo !== undefined) patch.photo = member.photo.trim();
  if (member.photoThumbUrl !== undefined) patch.photoThumbUrl = member.photoThumbUrl.trim();
  if (photoUpdatedAt !== undefined) patch.photoUpdatedAt = photoUpdatedAt;
  const resolvedPhone = (member.phoneNumber ?? member.phone)?.trim();
  if (resolvedPhone !== undefined) {
    patch.phone = resolvedPhone;
    patch.phoneNumber = resolvedPhone;
  }
  if (member.fatherName !== undefined) patch.fatherName = member.fatherName.trim();
  if (member.motherName !== undefined) patch.motherName = member.motherName.trim();
  if (member.presentAddress !== undefined) patch.presentAddress = member.presentAddress.trim();
  if (member.permanentAddress !== undefined) {
    patch.permanentAddress = member.permanentAddress.trim();
  }
  if (member.dob !== undefined) patch.dob = member.dob.trim();
  if (member.joinedDate !== undefined) patch.joinedDate = member.joinedDate.trim();
  return patch;
}

/**
 * Pure validator for SAUDAS membership registration & email sign-up form.
 */
export function validateRegistrationForm(input: {
  isExistingAuthUser: boolean;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  profession: string;
  areaAddress: string;
  joinReason: string;
  agreedRules: boolean;
}): { valid: boolean; error?: string } {
  if (!input.fullName || input.fullName.trim().length < 2) {
    return { valid: false, error: 'অনুগ্রহ করে আপনার পূর্ণ নাম (অন্তত ২ অক্ষর) লিখুন।' };
  }
  if (!input.isExistingAuthUser) {
    const emailTrim = (input.email || '').trim();
    if (!emailTrim || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      return { valid: false, error: 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।' };
    }
    if (!input.password || input.password.length < 6) {
      return { valid: false, error: 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।' };
    }
    if (input.password !== input.confirmPassword) {
      return { valid: false, error: 'পাসওয়ার্ড এবং পাসওয়ার্ড নিশ্চিতকরণ মিলছে না।' };
    }
  }
  const normalizedPhone = normalizePhone(input.phone || '');
  if (normalizedPhone.length < 6) {
    return { valid: false, error: 'অনুগ্রহ করে একটি সঠিক মোবাইল নম্বর লিখুন।' };
  }
  if (!input.profession || !input.profession.trim()) {
    return { valid: false, error: 'অনুগ্রহ করে আপনার পেশা উল্লেখ করুন।' };
  }
  if (!input.areaAddress || input.areaAddress.trim().length < 2) {
    return { valid: false, error: 'অনুগ্রহ করে আপনার এলাকা / ঠিকানা লিখুন।' };
  }
  if (!input.joinReason || input.joinReason.trim().length < 5) {
    return {
      valid: false,
      error: 'সংস্থায় যোগদানের কারণ অন্তত ৫ অক্ষরে সংক্ষেপে লিখুন।',
    };
  }
  if (!input.agreedRules) {
    return {
      valid: false,
      error: 'আবেদন জমা দেওয়ার আগে সংস্থার নিয়ম ও শর্তাবলিতে সম্মতি দিন।',
    };
  }
  return { valid: true };
}

/**
 * Pure guard: Blocks deleting a designation if any active/approved/suspended member currently uses it.
 */
export function canDeleteDesignation(
  designationTitle: string,
  members: Pick<Member, 'designation' | 'status'>[]
): { allowed: boolean; assignedCount: number; reason?: string } {
  const cleanTitle = designationTitle.trim().toLowerCase();
  if (!cleanTitle) {
    return { allowed: false, assignedCount: 0, reason: 'পদবীর নাম পাওয়া যায়নি।' };
  }
  const assignedCount = members.filter(
    (m) =>
      m.status !== 'rejected' &&
      m.status !== 'banned' &&
      (m.designation || '').trim().toLowerCase() === cleanTitle
  ).length;
  if (assignedCount > 0) {
    return {
      allowed: false,
      assignedCount,
      reason: `এই পদবীটি বর্তমানে ${toBengaliNumber(assignedCount)} জন সক্রিয় সদস্য ব্যবহার করছেন, তাই মুছে ফেলা যাবে না।`,
    };
  }
  return { allowed: true, assignedCount: 0 };
}

/**
 * Resolve recipientMemberId (SAUDAS-YYYY-NNN) from member directory by UID when not explicitly supplied.
 */
export function resolveNotificationRecipientMemberId(
  members: Pick<Member, 'uid' | 'memberIdCode'>[],
  uid?: string | null,
  explicitMemberId?: string | null
): string {
  if (explicitMemberId && explicitMemberId.trim()) return explicitMemberId.trim();
  if (!uid || uid === 'all_members' || uid === 'admins') return '';
  const match = members.find((m) => m.uid === uid);
  return (match?.memberIdCode || '').trim();
}

/**
 * Pure helper: Merges notifications with per-user read receipts so reading broadcast notifications
 * never affects other members' read status and strict owner scoping is enforced.
 */
export function mergeNotificationsWithReadReceipts(params: {
  notifications: NotificationItem[];
  readReceipts: Record<string, string>;
  viewerUid?: string | null;
  viewerMemberIdCode?: string | null;
  isAdmin: boolean;
}): NotificationItem[] {
  const { notifications, readReceipts, viewerUid, viewerMemberIdCode, isAdmin } = params;
  if (!viewerUid) return [];

  const cleanMemberId = (viewerMemberIdCode || '').trim();
  const deduped = new Map<string, NotificationItem>();

  for (const item of notifications) {
    const isPersonalUid = item.recipientUid === viewerUid;
    const isPersonalMemberId =
      Boolean(cleanMemberId) &&
      Boolean(item.recipientMemberId) &&
      item.recipientMemberId === cleanMemberId &&
      item.recipientUid !== 'all_members' &&
      item.recipientUid !== 'admins';
    const isAllMembers = item.recipientUid === 'all_members';
    const isAdminAlert = isAdmin && item.recipientUid === 'admins';

    if (!isPersonalUid && !isPersonalMemberId && !isAllMembers && !isAdminAlert) {
      continue;
    }

    const isSharedBroadcast = isAllMembers || isAdminAlert;
    const receiptReadAt = readReceipts[item.id] || null;
    const effectiveIsRead = isSharedBroadcast ? Boolean(receiptReadAt) : Boolean(item.isRead);
    const effectiveReadAt = isSharedBroadcast ? receiptReadAt : item.readAt || null;
    const textMessage = (item.message || item.body || '').trim();

    deduped.set(item.id, {
      ...item,
      notificationId: item.notificationId || item.id,
      message: textMessage,
      body: item.body || textMessage,
      isRead: effectiveIsRead,
      readAt: effectiveReadAt,
    });
  }

  return Array.from(deduped.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

export function countUnreadNotifications(notifications: Pick<NotificationItem, 'isRead'>[]): number {
  return notifications.filter((n) => !n.isRead).length;
}

export function partitionNotifications(notifications: NotificationItem[]): {
  unread: NotificationItem[];
  read: NotificationItem[];
} {
  const unread: NotificationItem[] = [];
  const read: NotificationItem[] = [];
  for (const item of notifications) {
    if (item.isRead) read.push(item);
    else unread.push(item);
  }
  return { unread, read };
}

export function resolveNotificationTargetRoute(
  notif: Pick<NotificationItem, 'link' | 'type' | 'relatedId'>
): string {
  if (notif.link && notif.link.trim()) return notif.link.trim();
  switch (notif.type) {
    case 'blood_request':
      return notif.relatedId ? `/my-applications/blood/${notif.relatedId}` : '/blood';
    case 'assistance':
      return notif.relatedId ? `/my-applications/humanitarian/${notif.relatedId}` : '/dashboard';
    case 'admin_role':
      return '/admin';
    case 'membership':
      return '/dashboard';
    case 'donation':
      return '/donate';
    case 'event':
      return notif.relatedId ? `/events/${notif.relatedId}` : '/events';
    case 'announcement':
    case 'notice':
      return '/notices';
    case 'messenger':
      return '/messenger';
    case 'admin_alert':
      return '/admin';
    case 'user_signup':
      return '/admin/registered-users';
    default:
      return '/notifications';
  }
}

export function getAdminRoleShortSummary(
  entry: AdminRoleEntry,
  allDefs: AdminRoleDefinition[] = PREDEFINED_ADMIN_ROLES
): string {
  const slugs = new Set<string>(
    entry.assignedRoles?.map((r) => r.roleSlug) || [entry.adminRole]
  );
  const roleIds = new Set<string>(
    entry.assignedRoles?.map((r) => r.roleId) || (entry.roleId ? [entry.roleId] : [])
  );
  const matched = allDefs.filter((d) => roleIds.has(d.id) || slugs.has(d.slug));
  if (matched.length === 1) {
    return matched[0].descriptionBn;
  }
  if (matched.length > 1) {
    return `${matched.map((d) => d.nameBn).join(', ')} সমন্বিত দায়িত্ব`;
  }
  return 'নির্ধারিত প্রশাসনিক মডিউল পরিচালনা';
}

export function resolveAuthProviderId(
  providerData?: ReadonlyArray<{ providerId?: string | null }> | null,
  providerId?: string | null
): string {
  if (providerId === 'google.com' || providerData?.some((p) => p.providerId === 'google.com')) {
    return 'google.com';
  }
  if (providerId === 'password' || providerData?.some((p) => p.providerId === 'password')) {
    return 'password';
  }
  const first = providerData?.[0]?.providerId || providerId || 'password';
  return String(first).slice(0, 80) || 'password';
}

export function isGoogleAuthUser(
  providerData?: ReadonlyArray<{ providerId?: string | null }> | null,
  providerId?: string | null
): boolean {
  if (providerId === 'google.com') return true;
  return Boolean(providerData?.some((p) => p.providerId === 'google.com'));
}

export function buildRegisteredUserCreatePayload(
  user: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
    providerData?: ReadonlyArray<{ providerId?: string | null }> | null;
    providerId?: string | null;
  },
  nowIso: string
): RegisteredUserAccount {
  const resolvedProvider = resolveAuthProviderId(user.providerData, user.providerId);
  const defaultName =
    resolvedProvider === 'google.com' ? 'Google ব্যবহারকারী' : 'নিবন্ধিত ব্যবহারকারী';
  const displayName = (user.displayName || '').trim().slice(0, 150) || defaultName;
  const email = (user.email || '').trim().slice(0, 200);
  const photoURL = (user.photoURL || '').trim().slice(0, 2000);

  return {
    uid: user.uid.trim().slice(0, 128),
    displayName,
    email,
    photoURL,
    providerId: resolvedProvider,
    accountRole: 'registered_user',
    accountStatus: 'active',
    membershipStatus: 'not_a_member',
    registeredAt: nowIso.slice(0, 50),
    lastLoginAt: nowIso.slice(0, 50),
  };
}

export function buildRegisteredUserReloginPatch(
  user: {
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
    providerData?: ReadonlyArray<{ providerId?: string | null }> | null;
    providerId?: string | null;
  },
  nowIso: string
): {
  displayName: string;
  email: string;
  photoURL: string;
  providerId: string;
  lastLoginAt: string;
} {
  const resolvedProvider = resolveAuthProviderId(user.providerData, user.providerId);
  const defaultName =
    resolvedProvider === 'google.com' ? 'Google ব্যবহারকারী' : 'নিবন্ধিত ব্যবহারকারী';
  return {
    displayName: (user.displayName || '').trim().slice(0, 150) || defaultName,
    email: (user.email || '').trim().slice(0, 200),
    photoURL: (user.photoURL || '').trim().slice(0, 2000),
    providerId: resolvedProvider,
    lastLoginAt: nowIso.slice(0, 50),
  };
}

export const buildGoogleUserCreatePayload = buildRegisteredUserCreatePayload;
export const buildGoogleUserReloginPatch = buildRegisteredUserReloginPatch;

export function getDeterministicSignupNotifId(uid: string): string {
  return `signup_${uid.trim().slice(0, 110)}`;
}

export function buildUserSignupAdminNotification(params: {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  registeredAt: string;
  providerId?: string;
}) {
  const notifId = getDeterministicSignupNotifId(params.uid);
  const cleanName = (params.displayName || '').trim().slice(0, 120) || 'নতুন ব্যবহারকারী';
  const cleanEmail = (params.email || '').trim().slice(0, 180);
  const cleanPhoto = (params.photoURL || '').trim().slice(0, 2000);
  const cleanTime = (params.registeredAt || '').trim().slice(0, 50);
  const isGoogle = !params.providerId || params.providerId === 'google.com';
  const viaLabel = isGoogle ? 'Google অ্যাকাউন্ট' : 'ইমেইল ও পাসওয়ার্ড';
  const message = cleanEmail
    ? `${cleanName} (${cleanEmail}) ${viaLabel} দিয়ে সাউদাস পোর্টালে নিবন্ধন করেছেন। এখনো সদস্যপদ আবেদন করেননি।`
    : `${cleanName} ${viaLabel} দিয়ে সাউদাস পোর্টালে নিবন্ধন করেছেন। এখনো সদস্যপদ আবেদন করেননি।`;

  return {
    id: notifId,
    notificationId: notifId,
    recipientUid: 'admins',
    recipientMemberId: '',
    type: 'user_signup' as const,
    title: isGoogle
      ? 'নতুন ব্যবহারকারী Google দিয়ে সাইন আপ করেছেন'
      : 'নতুন ব্যবহারকারী পোর্টালে নিবন্ধন করেছেন',
    message: message.slice(0, 1000),
    body: message.slice(0, 1000),
    relatedId: params.uid.trim().slice(0, 128),
    link: '/admin/registered-users',
    actorUid: params.uid.trim().slice(0, 128),
    actorName: cleanName.slice(0, 150),
    actorEmail: cleanEmail.slice(0, 200),
    actorPhotoUrl: cleanPhoto,
    registeredAt: cleanTime,
  };
}

export const buildGoogleSignupAdminNotification = buildUserSignupAdminNotification;

export function hasApprovedMembershipAccess(params: {
  role?: UserRole | null;
  membershipStatus?: MembershipStatus | null;
  memberStatus?: Member['status'] | null;
}): boolean {
  const { role, membershipStatus, memberStatus } = params;
  if (isAdminRole(role)) return true;
  if (
    role === 'registered_user' ||
    role === 'pending' ||
    role === 'rejected' ||
    role === 'suspended' ||
    role === 'banned' ||
    role === 'expired'
  ) {
    return false;
  }
  if (
    membershipStatus === 'not_a_member' ||
    membershipStatus === 'pending' ||
    membershipStatus === 'rejected' ||
    membershipStatus === 'suspended' ||
    membershipStatus === 'banned' ||
    membershipStatus === 'expired'
  ) {
    return false;
  }
  return role === 'member' && memberStatus === 'approved';
}

export function getExpectedMembershipStatusForMember(
  memberStatus?: Member['status'] | string | null
): MembershipStatus {
  switch (memberStatus) {
    case 'approved':
      return 'approved';
    case 'suspended':
      return 'suspended';
    case 'banned':
      return 'banned';
    case 'expired':
      return 'expired';
    case 'pending':
    case 'under_review':
      return 'pending';
    case 'rejected':
      return 'rejected';
    default:
      return 'not_a_member';
  }
}

export function getExpectedCardStatusForMemberStatus(
  memberStatus?: Member['status'] | string | null
): MemberIdCardRecord['status'] {
  switch (memberStatus) {
    case 'suspended':
      return 'suspended';
    case 'banned':
      return 'revoked';
    case 'expired':
      return 'expired';
    default:
      return 'active';
  }
}

export function filterRegisteredUsers<T extends RegisteredUserAccount & { effectiveMembershipStatus?: MembershipStatus }>(
  users: T[],
  searchQuery: string,
  membershipFilter: 'all' | MembershipStatus = 'all'
): T[] {
  const q = searchQuery.trim().toLowerCase();
  return users
    .filter((u) => {
      const effectiveStatus = u.effectiveMembershipStatus ?? u.membershipStatus;
      if (membershipFilter !== 'all' && effectiveStatus !== membershipFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.uid || '').toLowerCase().includes(q) ||
        (u.memberIdCode || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (b.registeredAt || b.createdAt || '').localeCompare(a.registeredAt || a.createdAt || ''));
}

export function getCentralMembershipStatusLabelBn(status: CentralMembershipStatus): string {
  switch (status) {
    case 'approved_member':
      return 'অনুমোদিত সদস্য';
    case 'pending_member':
      return 'সদস্যপদ আবেদন অপেক্ষমাণ';
    case 'suspended_member':
      return 'সাময়িক স্থগিত সদস্য';
    case 'banned_member':
      return 'নিষিদ্ধ সদস্য';
    case 'expired_member':
      return 'মেয়াদোত্তীর্ণ সদস্যপদ';
    case 'rejected_member':
      return 'আবেদন প্রত্যাখ্যাত';
    case 'registered_user':
    default:
      return 'নিবন্ধিত ব্যবহারকারী (সদস্য নন)';
  }
}

export function getMemberRegistrationStatusLabelBn(status: MemberRegistrationStatus): string {
  switch (status) {
    case 'linked':
      return 'অ্যাকাউন্ট সংযুক্ত';
    case 'needs_verification':
      return 'অ্যাকাউন্ট যাচাই প্রয়োজন';
    case 'link_conflict':
      return 'অ্যাকাউন্ট সংযোগে সমস্যা';
    case 'unregistered':
    default:
      return 'রেজিস্ট্রেশন করেনি';
  }
}

/**
 * Deterministic Firestore-safe doc ID key for normalized lowercase emails (matches ^[a-zA-Z0-9_-]{1,128}$).
 */
export function encodeEmailClaimKey(email: string): string {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return '';
  const bytes = new TextEncoder().encode(clean);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (hex.length <= 120) {
    return `em_${hex}`;
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= bytes[bytes.length - 1 - i];
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `emh_${h1.toString(16).padStart(8, '0')}_${h2.toString(16).padStart(8, '0')}_${bytes.length}`;
}

/**
 * Single Authoritative Central Membership Resolver.
 * Priority:
 *  1. Loading gate: never returns a final membership decision while auth or Firestore snapshots are settling.
 *  2. Verified failure guard: if verification failed due to network/Firestore error without data, exposes verificationError
 *     and NEVER guesses 'suspended_member' or 'banned_member'.
 *  3. Authoritative Member Record (`members_public` linked strictly by Firebase Auth UID or non-conflicting memberId/code).
 *     `linkedMember.status` ALWAYS overrides stale `members_private.status` or `users.accountStatus` / `users.membershipStatus`.
 *  4. Explicit 6-status lifecycle (`approved`, `pending`, `suspended`, `banned`, `rejected`, `expired`).
 *  5. Firebase Auth account active/disabled (`users.accountStatus`) is NEVER conflated with membership status.
 */
export function resolveCentralMembershipState(params: {
  authReady: boolean;
  membershipDataSettled: boolean;
  firebaseUser: {
    uid: string;
    email?: string | null;
    emailVerified?: boolean;
    displayName?: string | null;
    photoURL?: string | null;
  } | null;
  isBootstrapAdmin: boolean;
  ownAdminAssignment: AdminRoleEntry | null;
  hasActiveAdminAssignment: boolean;
  ownPrivateDoc: Partial<Member> | null;
  ownUserAccount: RegisteredUserAccount | null;
  ownUidMemberLink?: UidMemberLinkRecord | null;
  ownLinkedPublicMember?: Member | null;
  members: Member[];
  memberApplications: MemberApplication[];
  membershipError?: string | null;
  membershipErrorKind?: VerificationErrorKind | null;
  missingPublicRecordForLink?: boolean;
}): ResolvedMembershipState {
  const {
    authReady,
    membershipDataSettled,
    firebaseUser,
    isBootstrapAdmin,
    ownAdminAssignment,
    hasActiveAdminAssignment,
    ownPrivateDoc,
    ownUserAccount,
    ownUidMemberLink = null,
    ownLinkedPublicMember = null,
    members,
    memberApplications,
    membershipError = null,
    membershipErrorKind = null,
    missingPublicRecordForLink = false,
  } = params;

  const isAdmin = Boolean(
    firebaseUser && (isBootstrapAdmin || (ownAdminAssignment && hasActiveAdminAssignment))
  );
  const isSuperAdmin = Boolean(
    firebaseUser &&
      (isBootstrapAdmin || (isAdmin && ownAdminAssignment?.adminRole === 'super_admin'))
  );

  if (!authReady) {
    return {
      loading: true,
      isSignedIn: false,
      status: 'pending_member',
      statusLabelBn: 'তথ্য যাচাই করা হচ্ছে...',
      effectiveRole: 'pending',
      effectiveRoleNameBn: 'যাচাই চলছে...',
      isApprovedMember: false,
      isAdmin: false,
      isSuperAdmin: false,
      linkedMember: null,
      linkedUserAccount: null,
      latestApplication: null,
      hasUidConflict: false,
      verificationStatus: 'loading',
      verificationError: null,
      verificationErrorKind: null,
      isMissingUidMapping: false,
      retryableVerificationError: false,
    };
  }

  if (!firebaseUser) {
    return {
      loading: false,
      isSignedIn: false,
      status: 'registered_user',
      statusLabelBn: 'অতিথি ব্যবহারকারী',
      effectiveRole: 'pending',
      effectiveRoleNameBn: getRoleLabelBn('pending'),
      isApprovedMember: false,
      isAdmin: false,
      isSuperAdmin: false,
      linkedMember: null,
      linkedUserAccount: null,
      latestApplication: null,
      hasUidConflict: false,
      verificationStatus: 'unlinked',
      verificationError: null,
      verificationErrorKind: null,
      isMissingUidMapping: false,
      retryableVerificationError: false,
    };
  }

  if (!membershipDataSettled) {
    return {
      loading: true,
      isSignedIn: true,
      status: 'pending_member',
      statusLabelBn: 'সদস্যপদ তথ্য যাচাই হচ্ছে...',
      effectiveRole: isBootstrapAdmin
        ? 'super_admin'
        : isAdmin && ownAdminAssignment
        ? ownAdminAssignment.adminRole
        : 'pending',
      effectiveRoleNameBn: 'যাচাই চলছে...',
      isApprovedMember: isAdmin,
      isAdmin,
      isSuperAdmin,
      linkedMember: null,
      linkedUserAccount: ownUserAccount,
      latestApplication: null,
      hasUidConflict: false,
      verificationStatus: 'loading',
      verificationError: null,
      verificationErrorKind: null,
      isMissingUidMapping: false,
      retryableVerificationError: false,
    };
  }

  const uid = firebaseUser.uid;
  const mergedMembersMap = new Map<string, Member>();
  for (const m of members) {
    mergedMembersMap.set(m.id, m);
  }
  if (ownLinkedPublicMember) {
    mergedMembersMap.set(ownLinkedPublicMember.id, ownLinkedPublicMember);
  }
  const combinedMembers = Array.from(mergedMembersMap.values());

  const uidMatches = combinedMembers.filter((m) => Boolean(m.uid && m.uid.trim() === uid));
  const hasUidConflict = uidMatches.length > 1;

  let linkedMember: Member | null =
    ownLinkedPublicMember &&
    (!ownLinkedPublicMember.uid ||
      ownLinkedPublicMember.uid.trim() === uid ||
      ownUidMemberLink?.memberId === ownLinkedPublicMember.id)
      ? ownLinkedPublicMember
      : uidMatches.find((m) => m.status === 'approved') || uidMatches[0] || null;

  if (!linkedMember && ownUidMemberLink?.memberId) {
    const candidate = combinedMembers.find(
      (m) =>
        m.id === ownUidMemberLink.memberId ||
        (ownUidMemberLink.memberIdCode && m.memberIdCode === ownUidMemberLink.memberIdCode)
    );
    if (candidate && (!candidate.uid || candidate.uid.trim() === uid)) {
      linkedMember = candidate;
    }
  }

  if (!linkedMember && (ownPrivateDoc?.memberId || ownPrivateDoc?.memberIdCode)) {
    const candidate = combinedMembers.find(
      (m) =>
        (ownPrivateDoc.memberId && m.id === ownPrivateDoc.memberId) ||
        (ownPrivateDoc.memberIdCode && m.memberIdCode === ownPrivateDoc.memberIdCode)
    );
    if (candidate && (!candidate.uid || candidate.uid.trim() === uid)) {
      linkedMember = candidate;
    }
  }

  if (!linkedMember && (ownUserAccount?.memberId || ownUserAccount?.memberIdCode)) {
    const candidate = combinedMembers.find(
      (m) =>
        (ownUserAccount.memberId && m.id === ownUserAccount.memberId) ||
        (ownUserAccount.memberIdCode && m.memberIdCode === ownUserAccount.memberIdCode)
    );
    if (candidate && (!candidate.uid || candidate.uid.trim() === uid)) {
      linkedMember = candidate;
    }
  }

  if (
    !linkedMember &&
    ownAdminAssignment &&
    hasActiveAdminAssignment &&
    (ownAdminAssignment.memberId || ownAdminAssignment.memberIdCode)
  ) {
    const candidate = combinedMembers.find(
      (m) =>
        (ownAdminAssignment.memberId && m.id === ownAdminAssignment.memberId) ||
        (ownAdminAssignment.memberIdCode && m.memberIdCode === ownAdminAssignment.memberIdCode)
    );
    if (candidate && (!candidate.uid || candidate.uid.trim() === uid)) {
      linkedMember = candidate;
    }
  }

  if (!linkedMember && isBootstrapAdmin) {
    linkedMember =
      combinedMembers.find((m) => m.memberIdCode === 'SAUDAS-2026-074' || m.id === 'mem_74') || null;
  }

  const ownApps = memberApplications
    .filter((a) => a.applicantUid === uid)
    .slice()
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const latestApplication = ownApps[0] || null;

  const hasKnownMemberClaim = Boolean(
    ownUidMemberLink?.memberId ||
      (ownPrivateDoc?.memberId && ownPrivateDoc.memberId.trim()) ||
      (ownUserAccount?.memberId && ownUserAccount.memberId.trim())
  );
  const missingUidOnLinkedPublic = Boolean(
    linkedMember &&
      !isBootstrapAdmin &&
      (!linkedMember.uid || linkedMember.uid.trim() !== uid)
  );

  if (
    !linkedMember &&
    !isAdmin &&
    (missingPublicRecordForLink ||
      (membershipError && ((!ownPrivateDoc && !latestApplication) || hasKnownMemberClaim)))
  ) {
    const resolvedKind: VerificationErrorKind = missingPublicRecordForLink
      ? 'not_found'
      : membershipErrorKind === 'permission' && hasKnownMemberClaim && !ownUidMemberLink?.memberId
      ? 'missing_uid_mapping'
      : membershipErrorKind || 'general';
    const resolvedMessage = missingPublicRecordForLink
      ? BENGALI_ERROR_MESSAGES.not_found
      : resolvedKind === 'missing_uid_mapping'
      ? BENGALI_ERROR_MESSAGES.missing_uid_mapping
      : membershipError || BENGALI_ERROR_MESSAGES[resolvedKind];
    return {
      loading: false,
      isSignedIn: true,
      status: 'registered_user',
      statusLabelBn: 'সদস্যপদ যাচাই করা যায়নি',
      effectiveRole: 'registered_user',
      effectiveRoleNameBn: 'যাচাই অসম্পূর্ণ',
      isApprovedMember: false,
      isAdmin: false,
      isSuperAdmin: false,
      linkedMember: null,
      linkedUserAccount: ownUserAccount,
      latestApplication,
      hasUidConflict: false,
      verificationStatus: 'error',
      verificationError: resolvedMessage,
      verificationErrorKind: resolvedKind,
      isMissingUidMapping: resolvedKind === 'missing_uid_mapping',
      retryableVerificationError: isRetryableVerificationError(resolvedKind),
    };
  }

  // Authoritative membership status resolution:
  // When a `members_public` record is linked, its `status` is ALWAYS authoritative over stale `members_private.status`
  // or `users.accountStatus` / `users.membershipStatus`.
  const authoritativeRawStatus = linkedMember
    ? linkedMember.status
    : ownPrivateDoc?.status ||
      (latestApplication?.status === 'pending' || latestApplication?.status === 'under_review'
        ? 'pending'
        : latestApplication?.status === 'rejected'
        ? 'rejected'
        : ownUserAccount?.membershipStatus && ownUserAccount.membershipStatus !== 'not_a_member'
        ? ownUserAccount.membershipStatus
        : undefined);

  const isBanned = !isBootstrapAdmin && authoritativeRawStatus === 'banned';
  const isSuspended = !isBootstrapAdmin && authoritativeRawStatus === 'suspended';
  const isExpired = !isBootstrapAdmin && authoritativeRawStatus === 'expired';
  const isRestrictedMembership = isBanned || isSuspended || isExpired;

  let status: CentralMembershipStatus;
  if (isBanned) {
    status = 'banned_member';
  } else if (isSuspended) {
    status = 'suspended_member';
  } else if (isExpired) {
    status = 'expired_member';
  } else if (isAdmin || authoritativeRawStatus === 'approved') {
    status = 'approved_member';
  } else if (
    authoritativeRawStatus === 'pending' ||
    authoritativeRawStatus === 'under_review' ||
    latestApplication?.status === 'pending' ||
    latestApplication?.status === 'under_review' ||
    (!linkedMember && ownUserAccount?.membershipStatus === 'pending')
  ) {
    status = 'pending_member';
  } else if (
    authoritativeRawStatus === 'rejected' ||
    latestApplication?.status === 'rejected' ||
    (!linkedMember && ownUserAccount?.membershipStatus === 'rejected')
  ) {
    status = 'rejected_member';
  } else {
    status = 'registered_user';
  }

  let effectiveRole: UserRole;
  if (isBootstrapAdmin) {
    effectiveRole = 'super_admin';
  } else if (ownAdminAssignment && hasActiveAdminAssignment && !isRestrictedMembership) {
    effectiveRole = ownAdminAssignment.adminRole;
  } else if (status === 'approved_member') {
    effectiveRole = 'member';
  } else if (status === 'banned_member') {
    effectiveRole = 'banned';
  } else if (status === 'suspended_member') {
    effectiveRole = 'suspended';
  } else if (status === 'expired_member') {
    effectiveRole = 'expired';
  } else if (status === 'pending_member') {
    effectiveRole = 'pending';
  } else if (status === 'rejected_member') {
    effectiveRole = 'rejected';
  } else {
    effectiveRole = 'registered_user';
  }

  let effectiveRoleNameBn = getRoleLabelBn(effectiveRole);
  if (ownAdminAssignment && hasActiveAdminAssignment && !isRestrictedMembership) {
    const roleNames = getAdminRoleDisplayList(ownAdminAssignment);
    if (roleNames.length > 0) effectiveRoleNameBn = roleNames.join(' + ');
  }

  const rawReason =
    status === 'approved_member'
      ? ''
      : linkedMember?.statusReason ||
        (ownPrivateDoc?.status === authoritativeRawStatus ? ownPrivateDoc?.statusReason : '') ||
        (status === 'rejected_member' ? latestApplication?.reviewNotes || '' : '');
  const statusReason = rawReason && rawReason.trim() ? rawReason.trim() : undefined;
  const statusUpdatedAt =
    linkedMember?.statusUpdatedAt ||
    (ownPrivateDoc?.status === authoritativeRawStatus ? ownPrivateDoc?.statusUpdatedAt : undefined);

  const unresolvedError = membershipError && !linkedMember ? membershipError : null;
  const unresolvedErrorKind: VerificationErrorKind | null = unresolvedError
    ? membershipErrorKind || 'general'
    : null;

  return {
    loading: false,
    isSignedIn: true,
    status,
    statusLabelBn: getCentralMembershipStatusLabelBn(status),
    effectiveRole,
    effectiveRoleNameBn,
    isApprovedMember: status === 'approved_member',
    isAdmin: isAdmin && !isRestrictedMembership,
    isSuperAdmin,
    linkedMember,
    linkedUserAccount: ownUserAccount,
    latestApplication,
    hasUidConflict,
    conflictReason: hasUidConflict
      ? 'এই লগইন অ্যাকাউন্টটি একাধিক সদস্য রেকর্ডের সাথে সংযুক্ত অবস্থায় পাওয়া গেছে। এডমিনকে জানান।'
      : undefined,
    statusReason,
    statusUpdatedAt,
    verificationStatus: unresolvedError
      ? 'error'
      : linkedMember || isAdmin
      ? 'verified'
      : 'unlinked',
    verificationError: unresolvedError,
    verificationErrorKind: unresolvedErrorKind,
    isMissingUidMapping: missingUidOnLinkedPublic || unresolvedErrorKind === 'missing_uid_mapping',
    retryableVerificationError: isRetryableVerificationError(unresolvedErrorKind),
  };
}

/**
 * Resolves Registration Status & account-link diagnostics for every member in Admin Member Management.
 * Guarantees unlinked existing SAUDAS members retain their org membership and show "রেজিস্ট্রেশন করেনি".
 */
export function resolveMemberRegistrationMap(params: {
  members: Member[];
  registeredUsers: RegisteredUserAccount[];
  privateMembers: Record<string, Partial<Member>>;
  directoryPrivateMap?: Record<string, MemberDirectoryPrivateRecord>;
}): Record<string, MemberRegistrationResolution> {
  const { members, registeredUsers, privateMembers, directoryPrivateMap = {} } = params;

  const userByUid = new Map<string, RegisteredUserAccount>();
  for (const u of registeredUsers) {
    if (u.uid) userByUid.set(u.uid, u);
  }

  const uidCountMap = new Map<string, Member[]>();
  const emailToMembers = new Map<string, Member[]>();

  for (const m of members) {
    const uid = (m.uid || '').trim();
    if (uid) {
      const list = uidCountMap.get(uid) || [];
      list.push(m);
      uidCountMap.set(uid, list);
    }

    const dirPriv = directoryPrivateMap[m.id];
    const priv = uid ? privateMembers[uid] : undefined;
    const rawEmail = (
      dirPriv?.email ||
      priv?.email ||
      m.email ||
      (uid ? userByUid.get(uid)?.email : '') ||
      ''
    )
      .trim()
      .toLowerCase();
    if (rawEmail) {
      const list = emailToMembers.get(rawEmail) || [];
      list.push(m);
      emailToMembers.set(rawEmail, list);
    }
  }

  const result: Record<string, MemberRegistrationResolution> = {};

  for (const m of members) {
    const uid = (m.uid || '').trim();
    const dirPriv = directoryPrivateMap[m.id];
    const priv = uid ? privateMembers[uid] : undefined;
    const userAcc = uid ? userByUid.get(uid) : undefined;
    const contactEmail = (dirPriv?.email || userAcc?.email || priv?.email || m.email || '').trim();
    const cleanEmail = contactEmail.toLowerCase();

    if (uid) {
      const sameUidMembers = uidCountMap.get(uid) || [];
      const hasDuplicateUid = sameUidMembers.length > 1;
      const hasKnownAccount = Boolean(userAcc || priv);
      const hasUserTableMismatch =
        Boolean(userAcc) &&
        ((m.status === 'approved' && userAcc!.membershipStatus !== 'approved') ||
          Boolean(userAcc!.memberId && userAcc!.memberId !== m.id));
      const hasUnknownUid = registeredUsers.length > 0 && !hasKnownAccount;

      const linkedUser = userAcc
        ? {
            uid,
            displayName: userAcc.displayName || priv?.name || m.name,
            email: userAcc.email || contactEmail,
            photoURL: userAcc.photoURL || priv?.photo || m.photo || '',
          }
        : priv
        ? {
            uid,
            displayName: priv.name || m.name,
            email: priv.email || contactEmail,
            photoURL: priv.photo || m.photo || '',
          }
        : {
            uid,
            displayName: m.name,
            email: contactEmail,
            photoURL: m.photo || '',
          };

      if (hasDuplicateUid || hasUserTableMismatch || hasUnknownUid) {
        const reasons: string[] = [];
        if (hasDuplicateUid) {
          reasons.push(
            `একই লগইন UID ${toBengaliNumber(sameUidMembers.length)}টি সদস্য রেকর্ডে সংযুক্ত রয়েছে`
          );
        }
        if (hasUserTableMismatch) {
          reasons.push('users অ্যাকাউন্টের সদস্যপদ স্ট্যাটাস অসামঞ্জস্যপূর্ণ');
        }
        if (hasUnknownUid) {
          reasons.push('সংযুক্ত UID-এর কোনো সক্রিয় পোর্টাল অ্যাকাউন্ট পাওয়া যায়নি');
        }
        result[m.id] = {
          memberId: m.id,
          registrationStatus: 'link_conflict',
          registrationLabelBn: getMemberRegistrationStatusLabelBn('link_conflict'),
          linkedUid: uid,
          linkedUser,
          contactEmail,
          hasConflict: true,
          conflictMessage: reasons.join(' • '),
          needsVerification: false,
        };
      } else {
        result[m.id] = {
          memberId: m.id,
          registrationStatus: 'linked',
          registrationLabelBn: getMemberRegistrationStatusLabelBn('linked'),
          linkedUid: uid,
          linkedUser,
          contactEmail,
          hasConflict: false,
          needsVerification: false,
        };
      }
      continue;
    }

    // Unlinked member
    const emailMatches = cleanEmail ? emailToMembers.get(cleanEmail) || [] : [];
    const matchingRegisteredUser = cleanEmail
      ? registeredUsers.find((u) => (u.email || '').trim().toLowerCase() === cleanEmail)
      : undefined;

    let needsVerification = Boolean(dirPriv?.needsVerification);
    let verificationReason = dirPriv?.verificationNote || '';

    if (cleanEmail && emailMatches.length > 1) {
      needsVerification = true;
      verificationReason = 'একই ইমেইল একাধিক সদস্য রেকর্ডে পাওয়া গেছে — ম্যানুয়াল যাচাই প্রয়োজন';
    } else if (matchingRegisteredUser) {
      needsVerification = true;
      verificationReason =
        'এই ইমেইলের বিপরীতে একটি নিবন্ধিত অ্যাকাউন্ট রয়েছে — যাচাই করে সংযোগ করুন';
    }

    const registrationStatus: MemberRegistrationStatus = needsVerification
      ? 'needs_verification'
      : 'unregistered';

    result[m.id] = {
      memberId: m.id,
      registrationStatus,
      registrationLabelBn: getMemberRegistrationStatusLabelBn(registrationStatus),
      linkedUid: '',
      linkedUser: null,
      contactEmail,
      hasConflict: false,
      needsVerification,
      verificationReason: verificationReason || undefined,
    };
  }

  return result;
}

/**
 * Strict safe Google Sign-In auto-match check.
 * Auto-matches ONLY if emailVerified === true, case-insensitive exact email matches
 * strictly 1 unique unlinked member record, and zero duplicate/conflict emails exist.
 * NEVER matches by name or phone number.
 */
export function findSafeAutoMatchMemberForGoogleUser(params: {
  email?: string | null;
  emailVerified?: boolean;
  uid?: string | null;
  members: Member[];
  directoryPrivateMap?: Record<string, MemberDirectoryPrivateRecord>;
}):
  | { matched: true; member: Member }
  | {
      matched: false;
      reason: 'unverified_email' | 'missing_email' | 'duplicate_email' | 'already_linked' | 'not_found';
    } {
  const { email, emailVerified, uid, members, directoryPrivateMap = {} } = params;
  if (!emailVerified) {
    return { matched: false, reason: 'unverified_email' };
  }
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) {
    return { matched: false, reason: 'missing_email' };
  }

  const allEmailMatches = members.filter((m) => {
    const dirEmail = (
      directoryPrivateMap[m.id]?.emailLower ||
      directoryPrivateMap[m.id]?.email ||
      m.email ||
      ''
    )
      .trim()
      .toLowerCase();
    return Boolean(dirEmail) && dirEmail === cleanEmail;
  });

  if (allEmailMatches.length === 0) {
    return { matched: false, reason: 'not_found' };
  }
  if (allEmailMatches.length > 1) {
    return { matched: false, reason: 'duplicate_email' };
  }

  const candidate = allEmailMatches[0];
  if (candidate.uid && candidate.uid.trim() && candidate.uid.trim() !== (uid || '').trim()) {
    return { matched: false, reason: 'already_linked' };
  }
  return { matched: true, member: candidate };
}

/**
 * Validates whether a Registered User UID can be linked to targetMemberId without violating 1 UID <-> 1 Member.
 */
export function canLinkUserToMember(params: {
  uid: string;
  targetMemberId: string;
  members: Member[];
}): { allowed: boolean; conflictingMember?: Member } {
  const cleanUid = params.uid.trim();
  if (!cleanUid) return { allowed: false };
  const conflict = membersFindUidConflict(params.members, cleanUid, params.targetMemberId);
  if (conflict) {
    return { allowed: false, conflictingMember: conflict };
  }
  return { allowed: true };
}

function membersFindUidConflict(
  members: Member[],
  uid: string,
  targetMemberId: string
): Member | undefined {
  return members.find((m) => m.id !== targetMemberId && (m.uid || '').trim() === uid);
}

/**
 * Filters members in Admin Member Management by status, registration status, and query.
 */
export function filterMembersWithRegistrationStatus(params: {
  members: Member[];
  registrationMap: Record<string, MemberRegistrationResolution>;
  search: string;
  statusFilter: string;
  registrationFilter: 'all' | MemberRegistrationStatus;
}): Member[] {
  const { members, registrationMap, search, statusFilter, registrationFilter } = params;
  const q = search.trim().toLowerCase();
  return members.filter((m) => {
    if (statusFilter !== 'all' && m.status !== statusFilter) return false;
    const reg = registrationMap[m.id];
    if (registrationFilter !== 'all' && reg?.registrationStatus !== registrationFilter) {
      return false;
    }
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.designation.toLowerCase().includes(q) ||
      m.memberIdCode.toLowerCase().includes(q) ||
      m.area.toLowerCase().includes(q) ||
      (reg?.linkedUser?.email || '').toLowerCase().includes(q) ||
      (reg?.linkedUser?.displayName || '').toLowerCase().includes(q) ||
      (reg?.contactEmail || '').toLowerCase().includes(q)
    );
  });
}

export interface CrossReferencedRegisteredUser extends RegisteredUserAccount {
  effectiveMembershipStatus: MembershipStatus;
  effectiveAccountRole: UserRole;
  linkedMember: Member | null;
  hasSyncMismatch: boolean;
}

/**
 * Ensures Registered Users view cross-references actual `members` records so linked approved members
 * NEVER render with stale `not_a_member` status.
 */
export function resolveCrossReferencedRegisteredUsers(
  users: RegisteredUserAccount[],
  members: Member[],
  privateMembers: Record<string, Partial<Member>> = {}
): CrossReferencedRegisteredUser[] {
  return users.map((u) => {
    const byUid = members.find((m) => (m.uid || '').trim() === u.uid);
    const byId =
      !byUid && (u.memberId || u.memberIdCode)
        ? members.find(
            (m) =>
              ((u.memberId && m.id === u.memberId) ||
                (u.memberIdCode && m.memberIdCode === u.memberIdCode)) &&
              (!m.uid || m.uid === u.uid)
          )
        : undefined;
    const linkedMember = byUid || byId || null;
    const priv = privateMembers[u.uid];

    let effectiveMembershipStatus: MembershipStatus = u.membershipStatus;
    let effectiveAccountRole: UserRole = u.accountRole;

    if (linkedMember) {
      effectiveMembershipStatus = getExpectedMembershipStatusForMember(linkedMember.status);
      if (linkedMember.status === 'approved') {
        if (!isAdminRole(effectiveAccountRole)) {
          effectiveAccountRole = 'member';
        }
      } else if (
        linkedMember.status === 'suspended' ||
        linkedMember.status === 'banned' ||
        linkedMember.status === 'expired' ||
        linkedMember.status === 'rejected'
      ) {
        effectiveAccountRole = linkedMember.status;
      } else if (linkedMember.status === 'pending' || linkedMember.status === 'under_review') {
        effectiveAccountRole = 'pending';
      }
    } else if (priv?.status === 'approved') {
      effectiveMembershipStatus = 'approved';
      if (!isAdminRole(effectiveAccountRole)) {
        effectiveAccountRole = 'member';
      }
    }

    const expectedStatus = linkedMember
      ? getExpectedMembershipStatusForMember(linkedMember.status)
      : u.membershipStatus;
    const hasSyncMismatch = Boolean(
      linkedMember &&
        (u.membershipStatus !== expectedStatus ||
          u.accountStatus !== 'active' ||
          u.memberId !== linkedMember.id ||
          u.memberIdCode !== linkedMember.memberIdCode ||
          (priv && priv.status !== linkedMember.status))
    );

    return {
      ...u,
      memberId: linkedMember?.id || u.memberId,
      memberIdCode: linkedMember?.memberIdCode || u.memberIdCode,
      effectiveMembershipStatus,
      effectiveAccountRole,
      linkedMember,
      hasSyncMismatch,
    };
  });
}

export interface MemberStatusInconsistency {
  memberId: string;
  memberIdCode: string;
  memberName: string;
  uid: string;
  authoritativeStatus: Member['status'];
  privateStatus?: Member['status'] | string;
  userMembershipStatus?: MembershipStatus | string;
  userAccountStatus?: string;
  cardStatus?: MemberIdCardRecord['status'] | string;
  cardMemberStatus?: MemberIdCardRecord['memberStatus'] | string;
  reasonsBn: string[];
}

/**
 * Pure detector identifying stale/conflicting status values across `members_private`, `users`, and `member_id_cards`
 * compared against the single source of truth `members_public`.
 */
export function detectMemberStatusInconsistencies(params: {
  members: Member[];
  privateMembers: Record<string, Partial<Member>>;
  registeredUsers: RegisteredUserAccount[];
  memberIdCards: MemberIdCardRecord[];
  uidMemberLinks?: Record<string, UidMemberLinkRecord>;
}): MemberStatusInconsistency[] {
  const { members, privateMembers, registeredUsers, memberIdCards, uidMemberLinks } = params;
  const checkUidLinks = Boolean(uidMemberLinks);
  const userByUid = new Map<string, RegisteredUserAccount>();
  const userByMemberId = new Map<string, RegisteredUserAccount>();
  for (const u of registeredUsers) {
    if (u.uid) userByUid.set(u.uid.trim(), u);
    if (u.memberId) userByMemberId.set(u.memberId.trim(), u);
  }
  const cardByMemberId = new Map<string, MemberIdCardRecord>();
  for (const c of memberIdCards) {
    cardByMemberId.set(c.memberId || c.id, c);
  }
  const uidCount = new Map<string, number>();
  for (const m of members) {
    const clean = (m.uid || '').trim();
    if (clean) uidCount.set(clean, (uidCount.get(clean) || 0) + 1);
  }

  const inconsistencies: MemberStatusInconsistency[] = [];

  for (const m of members) {
    const uid = (m.uid || '').trim();
    const priv = uid ? privateMembers[uid] : undefined;
    const userAcc = uid ? userByUid.get(uid) : userByMemberId.get(m.id);
    const card = cardByMemberId.get(m.id);
    const uidLink = uid && uidMemberLinks ? uidMemberLinks[uid] : undefined;
    const expectedMembership = getExpectedMembershipStatusForMember(m.status);
    const expectedCardStatus = getExpectedCardStatusForMemberStatus(m.status);
    const reasonsBn: string[] = [];

    if (!uid && (userAcc?.uid || (card?.uid && card.uid.trim()))) {
      reasonsBn.push(
        `members_public রেকর্ডে Firebase UID অনুপস্থিত (সংযুক্ত UID: "${(userAcc?.uid || card?.uid || '').trim()}")`
      );
    }
    if (uid && (uidCount.get(uid) || 0) > 1) {
      reasonsBn.push(`একই Firebase UID (${uid}) একাধিক সদস্য রেকর্ডে পাওয়া গেছে`);
    }
    if (uid && checkUidLinks) {
      if (!uidLink) {
        reasonsBn.push('uid_member_links ম্যাপিং ডকুমেন্ট অনুপস্থিত');
      } else if (uidLink.memberId !== m.id) {
        reasonsBn.push(
          `uid_member_links অন্য সদস্য (${uidLink.memberId}) নির্দেশ করছে (সঠিক: ${m.id})`
        );
      }
    }
    if (uid && priv && priv.status !== m.status) {
      reasonsBn.push(
        `members_private স্ট্যাটাস "${getStatusLabelBn(String(priv.status || ''))}" (সঠিক: "${getStatusLabelBn(m.status)}")`
      );
    }
    if (uid && userAcc) {
      if (userAcc.membershipStatus !== expectedMembership) {
        reasonsBn.push(
          `users সদস্যপদ "${getStatusLabelBn(userAcc.membershipStatus)}" (সঠিক: "${getStatusLabelBn(expectedMembership)}")`
        );
      }
      if (userAcc.accountStatus !== 'active') {
        reasonsBn.push(
          `users.accountStatus "${userAcc.accountStatus}" হয়ে আছে (সঠিক: "active")`
        );
      }
      if (userAcc.memberId !== m.id || userAcc.memberIdCode !== m.memberIdCode) {
        reasonsBn.push('users অ্যাকাউন্টের Member ID তথ্য অসামঞ্জস্যপূর্ণ');
      }
    }
    if (card) {
      if (card.memberStatus !== m.status) {
        reasonsBn.push(
          `আইডি কার্ডের সদস্য স্ট্যাটাস "${getStatusLabelBn(card.memberStatus)}" (সঠিক: "${getStatusLabelBn(m.status)}")`
        );
      } else if (m.status === 'approved' && card.status !== 'active' && card.status !== expectedCardStatus) {
        // Leave manually expired/revoked card only if card wasn't suspended due to member suspension
        if (card.status === 'suspended' && card.memberStatus !== 'approved') {
          reasonsBn.push('আইডি কার্ডের স্ট্যাটাস সদস্য স্ট্যাটাসের সাথে সামঞ্জস্যপূর্ণ নয়');
        }
      } else if (m.status !== 'approved' && card.status !== expectedCardStatus) {
        reasonsBn.push(
          `আইডি কার্ডের স্ট্যাটাস "${getStatusLabelBn(card.status)}" (সঠিক: "${getStatusLabelBn(expectedCardStatus)}")`
        );
      }
      if (uid && card.uid && card.uid.trim() !== uid) {
        reasonsBn.push('আইডি কার্ডের UID ও সদস্য রেকর্ডের UID মিলছে না');
      }
    }

    if (reasonsBn.length > 0) {
      inconsistencies.push({
        memberId: m.id,
        memberIdCode: m.memberIdCode,
        memberName: m.name,
        uid: uid || (userAcc?.uid || card?.uid || '').trim(),
        authoritativeStatus: m.status,
        privateStatus: priv?.status,
        userMembershipStatus: userAcc?.membershipStatus,
        userAccountStatus: userAcc?.accountStatus,
        cardStatus: card?.status,
        cardMemberStatus: card?.memberStatus,
        reasonsBn,
      });
    }
  }

  return inconsistencies;
}

/**
 * Computes the complete 7-point data integrity summary for every member in Admin Member Management:
 * Member ID, Firebase UID, Membership Status, Approval Status, Digital ID Status, Account Mapping Status, Verification Status.
 */
export function computeMemberIntegrityAudit(params: {
  members: Member[];
  privateMembers: Record<string, Partial<Member>>;
  registeredUsers: RegisteredUserAccount[];
  memberIdCards: MemberIdCardRecord[];
  uidMemberLinks?: Record<string, UidMemberLinkRecord>;
}): Record<string, MemberIntegrityAuditRow> {
  const { members, privateMembers, registeredUsers, memberIdCards, uidMemberLinks = {} } = params;
  const inconsistencies = detectMemberStatusInconsistencies({
    members,
    privateMembers,
    registeredUsers,
    memberIdCards,
    uidMemberLinks,
  });
  const incByMember = new Map(inconsistencies.map((item) => [item.memberId, item]));
  const cardByMember = new Map(memberIdCards.map((c) => [c.memberId || c.id, c]));
  const userByMember = new Map<string, RegisteredUserAccount>();
  for (const u of registeredUsers) {
    if (u.memberId) userByMember.set(u.memberId.trim(), u);
  }
  const uidCounts = new Map<string, number>();
  for (const m of members) {
    const clean = (m.uid || '').trim();
    if (clean) uidCounts.set(clean, (uidCounts.get(clean) || 0) + 1);
  }

  const out: Record<string, MemberIntegrityAuditRow> = {};

  for (const m of members) {
    const uid = (m.uid || '').trim();
    const card = cardByMember.get(m.id);
    const inc = incByMember.get(m.id);
    const uidLink = uid ? uidMemberLinks[uid] : undefined;
    const issuesBn: string[] = inc ? [...inc.reasonsBn] : [];

    let digitalIdStatus: MemberIntegrityAuditRow['digitalIdStatus'] = 'missing';
    let digitalIdLabelBn = 'ইস্যু হয়নি';
    if (card) {
      if (card.memberStatus !== m.status || (m.status !== 'approved' && card.status !== getExpectedCardStatusForMemberStatus(m.status))) {
        digitalIdStatus = 'desynced';
        digitalIdLabelBn = 'সিঙ্ক অসামঞ্জস্য';
      } else if (card.status === 'active' && m.status === 'approved') {
        digitalIdStatus = 'active';
        digitalIdLabelBn = 'বৈধ ও সক্রিয়';
      } else {
        digitalIdStatus = 'inactive';
        digitalIdLabelBn = getStatusLabelBn(card.status);
      }
    }

    let accountMappingStatus: MemberIntegrityAuditRow['accountMappingStatus'] = 'unregistered';
    let accountMappingLabelBn = 'রেজিস্ট্রেশন করেনি';
    if (uid) {
      if ((uidCounts.get(uid) || 0) > 1 || (uidLink && uidLink.memberId !== m.id)) {
        accountMappingStatus = 'uid_conflict';
        accountMappingLabelBn = 'UID দ্বন্দ্ব / ত্রুটি';
      } else if (!uidLink) {
        accountMappingStatus = 'missing_link_doc';
        accountMappingLabelBn = 'UID লিংক ডক অনুপস্থিত';
      } else {
        accountMappingStatus = 'valid';
        accountMappingLabelBn = 'সঠিক UID সংযোগ';
      }
    } else if (m.status === 'approved' && (userByMember.has(m.id) || (card?.uid && card.uid.trim()))) {
      accountMappingStatus = 'missing_uid';
      accountMappingLabelBn = 'অনুমোদিত কিন্তু UID অনুপস্থিত';
    } else if (m.status === 'approved') {
      accountMappingStatus = 'unregistered';
      accountMappingLabelBn = 'লগইন UID যুক্ত নেই';
    }

    const hasIssue =
      issuesBn.length > 0 ||
      accountMappingStatus === 'missing_uid' ||
      accountMappingStatus === 'missing_link_doc' ||
      accountMappingStatus === 'uid_conflict';

    out[m.id] = {
      memberId: m.id,
      memberIdCode: m.memberIdCode,
      memberName: m.name,
      firebaseUid: uid,
      hasFirebaseUid: Boolean(uid),
      membershipStatus: m.status,
      membershipStatusLabelBn: getStatusLabelBn(m.status),
      approvalStatusLabelBn: m.status === 'approved' ? 'অনুমোদিত' : getStatusLabelBn(m.status),
      digitalIdStatus,
      digitalIdLabelBn,
      accountMappingStatus,
      accountMappingLabelBn,
      verificationStatus: hasIssue ? 'issue' : 'verified',
      verificationLabelBn: hasIssue ? 'যাচাই / সিঙ্ক প্রয়োজন' : 'সম্পূর্ণ যাচাইকৃত',
      issuesBn,
    };
  }

  return out;
}

/**
 * Generates permanent Human-Readable Assistance Application ID (`HLP-YYYY-XXXXXX`).
 */
export function buildAssistanceApplicationIdCode(dateIso?: string, suffix?: string): string {
  const year = (dateIso || new Date().toISOString()).slice(0, 4);
  const rand =
    suffix ||
    Math.floor(100000 + Math.random() * 900000)
      .toString()
      .slice(0, 6);
  return `HLP-${year}-${rand}`;
}

export function getAssistanceCategoryLabelBn(category: AssistanceCategory | string): string {
  const labels: Record<string, string> = {
    medical: 'চিকিৎসা সহায়তা',
    financial: 'আর্থিক সহায়তা',
    education: 'শিক্ষা বৃত্তি ও উপকরণ',
    food: 'খাদ্য সহায়তা',
    emergency_relief: 'জরুরি ত্রাণ ও দুর্যোগ',
    other: 'অন্যান্য মানবিক সহায়তা',
  };
  return labels[category] || category;
}

export function canUserSubmitAssistance(isSignedIn: boolean): boolean {
  return Boolean(isSignedIn);
}

export function canUserSubmitBloodRequest(isSignedIn: boolean): boolean {
  return Boolean(isSignedIn);
}

export function canUserProposeEvent(params: {
  isSignedIn: boolean;
  isApprovedMember: boolean;
}): boolean {
  return Boolean(params.isSignedIn && params.isApprovedMember);
}

export function getEventProposalStatusLabelBn(status: EventProposalStatus | string): string {
  const map: Record<string, string> = {
    pending: 'পর্যালোচনা অপেক্ষমাণ',
    pending_review: 'পর্যালোচনা অপেক্ষমাণ',
    approved: 'অনুমোদিত ও আসন্ন',
    approved_scheduled: 'অনুমোদিত ও আসন্ন',
    completed: 'সম্পন্ন',
    rejected: 'প্রত্যাখ্যাত',
    cancelled: 'বাতিলকৃত',
  };
  return map[status] || getStatusLabelBn(status);
}

export function getEventProposalStatusBadgeClass(status: EventProposalStatus | string): string {
  switch (status) {
    case 'approved':
    case 'approved_scheduled':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'completed':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'rejected':
    case 'cancelled':
      return 'bg-red-100 text-red-700 border-red-200';
    case 'pending':
    case 'pending_review':
    default:
      return 'bg-amber-100 text-amber-800 border-amber-200';
  }
}

/**
 * Strictly filters Homepage / Public Events into published-only Upcoming & Completed arrays.
 * Never exposes unpublished, pending_review, rejected, or cancelled items.
 */
export function partitionHomepageEvents(events: EventProgram[]): {
  upcoming: EventProgram[];
  completed: EventProgram[];
} {
  const publishedOnly = events.filter((e) => e.published === true);
  const upcoming = publishedOnly
    .filter((e) => e.status === 'upcoming')
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const completed = publishedOnly
    .filter((e) => e.status === 'completed')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return { upcoming, completed };
}

/**
 * Strictly builds unified "My Applications" rows scoped exclusively to viewerUid,
 * combining Humanitarian Assistance + Blood Requests newest-first with display Serial Numbers.
 */
export function buildUnifiedMyApplications(params: {
  assistanceApplications: AssistanceApplication[];
  bloodRequests: BloodRequest[];
  viewerUid?: string | null;
  filterType?: 'all' | 'humanitarian' | 'blood';
  actions?: ApplicationActionItem[];
}): UnifiedApplicationRow[] {
  const {
    assistanceApplications,
    bloodRequests,
    viewerUid,
    filterType = 'all',
    actions = [],
  } = params;
  if (!viewerUid) return [];

  const latestActionByDoc = new Map<string, ApplicationActionItem>();
  for (const act of actions) {
    if (act.applicantUid !== viewerUid) continue;
    const prev = latestActionByDoc.get(act.applicationDocId);
    if (!prev || (act.createdAt || '') >= (prev.createdAt || '')) {
      latestActionByDoc.set(act.applicationDocId, act);
    }
  }

  const rows: Omit<UnifiedApplicationRow, 'serialNumber'>[] = [];

  if (filterType === 'all' || filterType === 'humanitarian') {
    for (const app of assistanceApplications) {
      if (app.applicantUid !== viewerUid) continue;
      const latestAct = latestActionByDoc.get(app.id);
      const appId = app.applicationId || `HLP-${(app.createdAt || '').slice(0, 4) || '2026'}-${app.id.slice(-6).toUpperCase()}`;
      const comment =
        latestAct?.publicComment ||
        latestAct?.actionTitle ||
        app.closingRemarks ||
        app.reviewerNotes ||
        app.nextSteps ||
        'আবেদনটি পর্যালোচনা তালিকায় রয়েছে';
      rows.push({
        id: app.id,
        applicationId: appId,
        applicationType: 'humanitarian',
        typeLabelBn: 'মানবিক সহায়তা',
        title: `${getAssistanceCategoryLabelBn(app.category)} — ${app.applicantName}`,
        subtitle: app.area || app.address,
        status: app.status,
        statusLabelBn: getStatusLabelBn(app.status),
        createdAt: app.createdAt || app.submittedDate || '',
        latestComment: comment,
        lastActionAt: app.lastActionAt || latestAct?.createdAt,
        assistanceRecord: app,
      });
    }
  }

  if (filterType === 'all' || filterType === 'blood') {
    for (const req of bloodRequests) {
      if (req.postedByUid !== viewerUid) continue;
      const latestAct = latestActionByDoc.get(req.id);
      const appId =
        req.applicationId ||
        req.requestIdCode ||
        `BLD-${(req.postedAt || '').slice(0, 4) || '2026'}-${req.id.slice(-6).toUpperCase()}`;
      const comment =
        latestAct?.publicComment ||
        latestAct?.actionTitle ||
        req.closingRemarks ||
        req.adminRemarks ||
        req.nextSteps ||
        'সমন্বয়কের পর্যালোচনায় রয়েছে';
      rows.push({
        id: req.id,
        applicationId: appId,
        applicationType: 'blood',
        typeLabelBn: 'রক্তের আবেদন',
        title: `${req.bloodGroup} রক্ত (${toBengaliNumber(req.unitsNeeded)} ব্যাগ) — ${req.patientName}`,
        subtitle: `${req.hospital}${req.location ? `, ${req.location}` : ''}`,
        status: req.status,
        statusLabelBn: getStatusLabelBn(req.status),
        createdAt: req.postedAt || req.neededDate || '',
        latestComment: comment,
        lastActionAt: req.lastActionAt || latestAct?.createdAt,
        bloodRecord: req,
      });
    }
  }

  rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return rows.map((row, idx) => ({
    ...row,
    serialNumber: idx + 1,
  }));
}

/**
 * Strictly filters applicant-visible action steps in chronological ascending order.
 */
export function filterVisibleActionsForApplicant(
  actions: ApplicationActionItem[],
  viewerUid?: string | null,
  applicationDocId?: string
): ApplicationActionItem[] {
  if (!viewerUid) return [];
  return actions
    .filter(
      (a) =>
        a.applicantUid === viewerUid &&
        (!applicationDocId || a.applicationDocId === applicationDocId)
    )
    .slice()
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}

// ---------------------------------------------------------------------------
// Homepage Dynamic Banner Slider & Event Media Gallery Pure Domain Logic
// ---------------------------------------------------------------------------

export const MAX_ACTIVE_HOMEPAGE_BANNERS = 4;
export const DEFAULT_BANNER_DURATION_SECONDS = 5;

export function isSafeBannerDestinationUrl(url?: string | null): boolean {
  const clean = (url || '').trim();
  if (!clean) return true; // optional
  if (clean.startsWith('/') && !clean.startsWith('//')) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isExternalDestinationUrl(url?: string | null): boolean {
  const clean = (url || '').trim();
  return /^https?:\/\//i.test(clean);
}

export function getBannerObjectFitClass(fit?: BannerObjectFit): string {
  return fit === 'contain' ? 'object-contain' : 'object-cover';
}

export function getBannerObjectPositionClass(pos?: BannerObjectPosition): string {
  switch (pos) {
    case 'top':
      return 'object-top';
    case 'bottom':
      return 'object-bottom';
    case 'left':
      return 'object-left';
    case 'right':
      return 'object-right';
    case 'top_left':
      return 'object-left-top';
    case 'top_right':
      return 'object-right-top';
    case 'bottom_left':
      return 'object-left-bottom';
    case 'bottom_right':
      return 'object-right-bottom';
    case 'center':
    default:
      return 'object-center';
  }
}

export function resolveActiveHomepageBanners(
  banners: HomepageBanner[],
  maxActive = MAX_ACTIVE_HOMEPAGE_BANNERS
): HomepageBanner[] {
  return banners
    .filter((b) => Boolean(b && b.isActive && b.imageUrl && b.imageUrl.trim()))
    .slice()
    .sort((a, b) => {
      const orderDiff = (Number(a.displayOrder) || 999) - (Number(b.displayOrder) || 999);
      if (orderDiff !== 0) return orderDiff;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    })
    .slice(0, maxActive);
}

export function canActivateAnotherBanner(
  banners: HomepageBanner[],
  editingBannerId?: string | null,
  maxActive = MAX_ACTIVE_HOMEPAGE_BANNERS
): { allowed: boolean; activeCount: number; messageBn?: string } {
  const activeOthers = banners.filter(
    (b) => b.isActive && b.id !== editingBannerId
  );
  if (activeOthers.length >= maxActive) {
    return {
      allowed: false,
      activeCount: activeOthers.length,
      messageBn: `হোমপেজে একসঙ্গে সর্বোচ্চ ${toBengaliNumber(maxActive)}টি সক্রিয় ব্যানার রাখা যাবে। নতুন সক্রিয় ব্যানার যোগ করতে আগে একটি ব্যানার নিষ্ক্রিয় বা মুছে ফেলুন।`,
    };
  }
  return { allowed: true, activeCount: activeOthers.length };
}

export interface ParsedVideoSource {
  kind: 'youtube' | 'direct_video' | 'invalid';
  embedUrl?: string;
  srcUrl?: string;
  youtubeId?: string;
  thumbnailUrl?: string;
}

export function parseSafeVideoSource(rawUrl?: string | null): ParsedVideoSource {
  const clean = (rawUrl || '').trim();
  if (!clean) return { kind: 'invalid' };

  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { kind: 'invalid' };
    }
    const host = parsed.hostname.toLowerCase();
    let ytId = '';

    if (host === 'youtu.be' || host === 'www.youtu.be') {
      ytId = parsed.pathname.replace(/^\//, '').split('/')[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host === 'www.youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        ytId = parsed.searchParams.get('v') || '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        ytId = parsed.pathname.split('/')[2] || '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        ytId = parsed.pathname.split('/')[2] || '';
      }
    }

    if (ytId && /^[a-zA-Z0-9_-]{6,20}$/.test(ytId)) {
      return {
        kind: 'youtube',
        youtubeId: ytId,
        embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`,
        thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      };
    }

    // Direct video URL (MP4 / WebM / Firebase Storage)
    if (
      /\.(mp4|webm|mov)(\?.*)?$/i.test(clean) ||
      host.includes('firebasestorage.googleapis.com') ||
      host.includes('storage.googleapis.com')
    ) {
      return {
        kind: 'direct_video',
        srcUrl: clean,
      };
    }
  } catch {
    return { kind: 'invalid' };
  }

  return { kind: 'invalid' };
}

export const GALLERY_CATEGORY_OPTIONS: { value: GalleryCategory; labelBn: string }[] = [
  { value: 'activity', labelBn: 'কার্যক্রম' },
  { value: 'humanitarian', labelBn: 'মানবিক সহায়তা' },
  { value: 'blood_camp', labelBn: 'রক্তদান' },
  { value: 'education_medical', labelBn: 'শিক্ষা ও চিকিৎসা' },
  { value: 'awareness', labelBn: 'সচেতনতা' },
  { value: 'event', labelBn: 'ইভেন্ট' },
  { value: 'relief', labelBn: 'জরুরি ত্রাণ' },
  { value: 'video', labelBn: 'ভিডিও' },
];

export function getGalleryCategoryLabelBn(category?: string): string {
  const found = GALLERY_CATEGORY_OPTIONS.find((c) => c.value === category);
  if (found) return found.labelBn;
  return 'কার্যক্রম';
}

export function normalizeGalleryItem(raw: GalleryItem): GalleryItem {
  const parsedVid = parseSafeVideoSource(raw.videoUrl || (raw.mediaType === 'video' ? raw.mediaUrl : ''));
  const resolvedMediaType: GalleryMediaType =
    raw.mediaType === 'video' || raw.category === 'video' || parsedVid.kind !== 'invalid'
      ? 'video'
      : 'image';

  const resolvedThumb =
    (raw.thumbnailUrl || '').trim() ||
    (raw.imageUrl || '').trim() ||
    parsedVid.thumbnailUrl ||
    '';

  const resolvedMediaUrl =
    resolvedMediaType === 'video'
      ? (raw.videoUrl || raw.mediaUrl || '').trim()
      : (raw.mediaUrl || raw.imageUrl || '').trim();

  const resolvedPublished =
    raw.isPublished !== undefined ? Boolean(raw.isPublished && raw.published) : Boolean(raw.published);

  return {
    ...raw,
    mediaId: raw.mediaId || raw.id,
    description: (raw.description || raw.caption || '').trim(),
    caption: (raw.caption || raw.description || '').trim(),
    mediaType: resolvedMediaType,
    imageUrl: (raw.imageUrl || resolvedThumb || '').trim(),
    mediaUrl: resolvedMediaUrl,
    thumbnailUrl: resolvedThumb,
    videoUrl: (raw.videoUrl || (resolvedMediaType === 'video' ? resolvedMediaUrl : '')).trim(),
    displayOrder: typeof raw.displayOrder === 'number' ? raw.displayOrder : 999,
    isFeatured: Boolean(raw.isFeatured),
    published: resolvedPublished,
    isPublished: resolvedPublished,
  };
}

export interface GalleryFilterOptions {
  category?: string;
  mediaType?: 'all' | 'image' | 'video';
  eventId?: string;
  includeUnpublished?: boolean;
  featuredFirst?: boolean;
  limitCount?: number;
}

export function filterAndSortGalleryItems(
  items: GalleryItem[],
  options: GalleryFilterOptions = {}
): GalleryItem[] {
  const {
    category = 'all',
    mediaType = 'all',
    eventId,
    includeUnpublished = false,
    featuredFirst = false,
    limitCount,
  } = options;

  const normalized = items.map(normalizeGalleryItem).filter((item) => {
    if (!includeUnpublished) {
      if (!item.published || !item.hasBeneficiaryConsent) return false;
    }
    if (eventId && item.eventId !== eventId) {
      return false;
    }
    if (mediaType !== 'all' && item.mediaType !== mediaType) {
      return false;
    }
    if (category && category !== 'all') {
      if (category === 'humanitarian') {
        if (item.category !== 'humanitarian' && item.category !== 'relief') return false;
      } else if (item.category !== category) {
        return false;
      }
    }
    return true;
  });

  normalized.sort((a, b) => {
    if (featuredFirst) {
      const fDiff = Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
      if (fDiff !== 0) return fDiff;
    }
    const orderDiff = (a.displayOrder ?? 999) - (b.displayOrder ?? 999);
    if (orderDiff !== 0) return orderDiff;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  return typeof limitCount === 'number' && limitCount > 0
    ? normalized.slice(0, limitCount)
    : normalized;
}

// ---------------------------------------------------------------------------
// Media Separation, Storage Upload Presets & Error Handling Helpers
// ---------------------------------------------------------------------------

export type ImageUploadFolder =
  | 'profiles'
  | 'logos'
  | 'banners'
  | 'events'
  | 'gallery'
  | 'notices'
  | 'receipts'
  | 'assistance'
  | 'chat';

export interface ImageUploadPreset {
  folder: ImageUploadFolder;
  maxDimension: number;
  quality: number;
  targetMaxBytes: number;
  labelBn: string;
}

export const IMAGE_UPLOAD_PRESETS: Record<ImageUploadFolder, ImageUploadPreset> = {
  profiles: {
    folder: 'profiles',
    maxDimension: 480,
    quality: 0.85,
    targetMaxBytes: 250 * 1024,
    labelBn: 'প্রোফাইল ছবি',
  },
  logos: {
    folder: 'logos',
    maxDimension: 480,
    quality: 0.88,
    targetMaxBytes: 200 * 1024,
    labelBn: 'প্রতিষ্ঠানের লোগো',
  },
  banners: {
    folder: 'banners',
    maxDimension: 1280,
    quality: 0.84,
    targetMaxBytes: 650 * 1024,
    labelBn: 'হোমপেজ ব্যানার',
  },
  events: {
    folder: 'events',
    maxDimension: 960,
    quality: 0.84,
    targetMaxBytes: 450 * 1024,
    labelBn: 'ইভেন্ট ছবি',
  },
  gallery: {
    folder: 'gallery',
    maxDimension: 1024,
    quality: 0.84,
    targetMaxBytes: 500 * 1024,
    labelBn: 'গ্যালারি মিডিয়া',
  },
  notices: {
    folder: 'notices',
    maxDimension: 960,
    quality: 0.84,
    targetMaxBytes: 400 * 1024,
    labelBn: 'নোটিশ সংযুক্ত ছবি',
  },
  receipts: {
    folder: 'receipts',
    maxDimension: 1024,
    quality: 0.84,
    targetMaxBytes: 450 * 1024,
    labelBn: 'রশিদ / ভাউচার',
  },
  assistance: {
    folder: 'assistance',
    maxDimension: 1024,
    quality: 0.84,
    targetMaxBytes: 450 * 1024,
    labelBn: 'সহায়তার নথি/ছবি',
  },
  chat: {
    folder: 'chat',
    maxDimension: 800,
    quality: 0.82,
    targetMaxBytes: 350 * 1024,
    labelBn: 'মেসেঞ্জার ছবি',
  },
};

export function isPersistentRemoteMediaUrl(url?: string | null): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('blob:') || lower.startsWith('file:')) {
    return false;
  }
  return /^https?:\/\/[^\s]+$/i.test(trimmed);
}

export function isForbiddenBase64MediaUrl(url?: string | null): boolean {
  const trimmed = (url || '').trim().toLowerCase();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/svg+xml')) return false;
  return trimmed.startsWith('data:image/') || trimmed.startsWith('blob:') || trimmed.startsWith('file:');
}

export const MAX_LOGO_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB strict limit for logos

export type StorageErrorCause =
  | 'bucket_not_found'
  | 'unauthorized'
  | 'unauthenticated'
  | 'cors_or_network'
  | 'offline'
  | 'quota_exceeded'
  | 'timeout'
  | 'cancelled'
  | 'invalid_file'
  | 'invalid_url'
  | 'unconfigured'
  | 'unknown';

export interface ParsedStorageErrorDetails {
  category: BackendErrorCategory;
  cause: StorageErrorCause;
  code: string;
  serverResponse?: string;
  userMessageBn: string;
}

export function normalizeStorageBucketName(bucket?: string | null): string {
  return (bucket || '').trim().replace(/^gs:\/\//i, '').replace(/\/+$/, '');
}

export function resolveR2WorkerBaseUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (!isHttps && !isLocalHttp) return '';
    return `${parsed.origin}${parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return '';
  }
}

export function isValidCloudflareR2MediaKey(key?: string | null): boolean {
  const clean = (key || '').trim().replace(/^\/+/, '');
  if (!clean || clean.includes('..') || clean.startsWith('_system/')) return false;
  return /^(logos|profiles|banners|events|gallery|gallery_videos|notices|receipts|assistance|chat)\/[a-zA-Z0-9._-]{4,180}$/.test(
    clean
  );
}

export function parseStorageUploadErrorDetails(
  error: unknown,
  navigatorOnline = true
): ParsedStorageErrorDetails {
  const errObj = error as {
    code?: unknown;
    message?: unknown;
    status?: unknown;
    status_?: unknown;
    serverResponse?: unknown;
    customData?: { serverResponse?: unknown };
  } | null;

  const httpStatus = Number(errObj?.status ?? errObj?.status_);
  const rawCode = typeof errObj?.code === 'string' && errObj.code.trim() ? errObj.code.trim() : '';
  const serverResponseRaw =
    typeof errObj?.customData?.serverResponse === 'string'
      ? errObj.customData.serverResponse
      : typeof errObj?.serverResponse === 'string'
      ? errObj.serverResponse
      : '';
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : String(error || '');
  const combined = `${rawCode} ${rawMessage} ${serverResponseRaw}`.toLowerCase();
  const category = classifyErrorCategory(error, { navigatorOnline, isConfigured: true });

  if (category === 'cancelled' || rawCode.toLowerCase() === 'storage/canceled' || rawCode.toLowerCase() === 'r2/canceled') {
    return {
      category: 'cancelled',
      cause: 'cancelled',
      code: rawCode || 'r2/canceled',
      userMessageBn: 'আপলোড প্রক্রিয়া বাতিল করা হয়েছে।',
    };
  }

  if (
    rawCode === 'storage/invalid-file' ||
    rawCode === 'storage/invalid-video' ||
    rawCode === 'r2/invalid-file' ||
    rawCode === 'r2/file-too-large' ||
    httpStatus === 413
  ) {
    return {
      category: 'storage_upload',
      cause: 'invalid_file',
      code: rawCode || 'r2/invalid-file',
      userMessageBn: rawMessage || 'নির্বাচিত ফাইলটি সঠিক নয়।',
    };
  }

  if (rawCode === 'storage/invalid-url') {
    return {
      category: 'storage_upload',
      cause: 'invalid_url',
      code: rawCode,
      userMessageBn: rawMessage || 'স্টোরেজ থেকে বৈধ ছবির লিংক পাওয়া যায়নি।',
    };
  }

  if (rawCode === 'storage/unconfigured' || rawCode === 'r2/unconfigured') {
    return {
      category: 'config',
      cause: 'unconfigured',
      code: rawCode,
      userMessageBn:
        rawCode === 'r2/unconfigured'
          ? 'Cloudflare R2 Upload Worker URL (VITE_R2_WORKER_URL) এখনো সেট করা হয়নি। পরিবেশ সেটিংসে Worker URL যুক্ত করুন।'
          : 'ফায়ারবেস স্টোরেজ বাকেট কনফিগার করা নেই। firebase-applet-config.json-এ storageBucket যুক্ত করুন।',
    };
  }

  if (
    rawCode.toLowerCase() === 'storage/bucket-not-found' ||
    category === 'not_found' ||
    httpStatus === 404 ||
    combined.includes('specified bucket does not exist') ||
    combined.includes('bucket does not exist') ||
    combined.includes('bucket-not-found') ||
    combined.includes('"code": 404') ||
    combined.includes('"code":404') ||
    combined.includes('"message": "not found."') ||
    combined.includes('"message":"not found."')
  ) {
    return {
      category: 'not_found',
      cause: 'bucket_not_found',
      code:
        rawCode && rawCode !== 'storage/unknown'
          ? rawCode
          : 'storage/bucket-not-found',
      serverResponse: serverResponseRaw ? serverResponseRaw.slice(0, 300) : undefined,
      userMessageBn:
        'Firebase Cloud Storage বাকেট এখনো তৈরি বা সক্রিয় করা হয়নি (404 Bucket Not Found)। Firebase Console → Storage → Get started থেকে Storage চালু করুন।',
    };
  }

  if (
    category === 'permission' ||
    rawCode.toLowerCase() === 'storage/unauthorized' ||
    rawCode.toLowerCase() === 'r2/unauthorized' ||
    rawCode.toLowerCase() === 'r2/forbidden-origin'
  ) {
    return {
      category: 'permission',
      cause: 'unauthorized',
      code: rawCode || 'r2/unauthorized',
      serverResponse: serverResponseRaw ? serverResponseRaw.slice(0, 300) : undefined,
      userMessageBn:
        rawCode === 'r2/forbidden-origin'
          ? 'এই ডোমেইন থেকে Cloudflare Worker-এ আপলোডের অনুমতি নেই (ALLOWED_ORIGINS যাচাই করুন)।'
          : rawCode.startsWith('r2/')
          ? rawMessage || 'ক্লাউড স্টোরেজে ছবি আপলোড বা পরিবর্তনের অনুমতি পাওয়া যায়নি। অনুমোদিত সুপার এডমিন বা দায়িত্বপ্রাপ্ত এডমিন অ্যাকাউন্ট ব্যবহার করুন।'
          : 'ক্লাউড স্টোরেজে লোগো বা ছবি আপলোড করার অনুমতি পাওয়া যায়নি (Storage Rules অনুমতি দেয়নি)। অনুমোদিত এডমিন অ্যাকাউন্ট ব্যবহার করুন এবং storage.rules ডিপ্লয় আছে কি না যাচাই করুন।',
    };
  }

  if (
    category === 'auth_expired' ||
    category === 'unauthenticated' ||
    rawCode.toLowerCase() === 'storage/unauthenticated' ||
    rawCode.toLowerCase() === 'r2/unauthenticated' ||
    rawCode.toLowerCase() === 'r2/token-expired'
  ) {
    return {
      category: 'unauthenticated',
      cause: 'unauthenticated',
      code: rawCode || 'r2/unauthenticated',
      userMessageBn:
        'আপনার Firebase লগইন সেশন পাওয়া যায়নি বা মেয়াদোত্তীর্ণ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করে আপলোড করুন।',
    };
  }

  if (category === 'offline' || !navigatorOnline) {
    return {
      category: 'offline',
      cause: 'offline',
      code: rawCode || 'r2/offline',
      userMessageBn: 'ইন্টারনেট সংযোগ বিচ্ছিন্ন রয়েছে। সংযোগ পুনরায় চালু হলে আবার চেষ্টা করুন।',
    };
  }

  if (
    category === 'quota_exceeded' ||
    rawCode.toLowerCase() === 'storage/quota-exceeded' ||
    rawCode.toLowerCase() === 'r2/free-tier-limit-reached' ||
    httpStatus === 429
  ) {
    return {
      category: 'quota_exceeded',
      cause: 'quota_exceeded',
      code: rawCode || 'r2/free-tier-limit-reached',
      userMessageBn:
        rawCode.startsWith('r2/') && rawMessage
          ? rawMessage
          : 'Cloudflare R2 ফ্রি-টিয়ার সীমা পূর্ণ হওয়ায় অপ্রত্যাশিত খরচ এড়াতে আপলোড বন্ধ রাখা হয়েছে। পুরোনো অপ্রয়োজনীয় ফাইল মুছে পুনরায় চেষ্টা করুন।',
    };
  }

  if (category === 'timeout' || rawCode.toLowerCase() === 'storage/retry-limit-exceeded' || rawCode.toLowerCase() === 'r2/timeout') {
    return {
      category: 'timeout',
      cause: 'timeout',
      code: rawCode || 'r2/timeout',
      userMessageBn: 'আপলোড সময়সীমা অতিক্রম করেছে। নেটওয়ার্ক স্থিতিশীল করে আবার চেষ্টা করুন।',
    };
  }

  if (
    category === 'server_error' ||
    rawCode.toLowerCase() === 'r2/worker-unreachable' ||
    combined.includes('cors') ||
    combined.includes('network') ||
    combined.includes('failed to fetch') ||
    combined.includes('xmlhttprequest')
  ) {
    return {
      category: 'server_error',
      cause: 'cors_or_network',
      code: rawCode || 'r2/worker-unreachable',
      serverResponse: serverResponseRaw ? serverResponseRaw.slice(0, 300) : undefined,
      userMessageBn:
        'Cloudflare R2 মিডিয়া সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে (নেটওয়ার্ক বা CORS সমস্যা)। ইন্টারনেট সংযোগ ও Worker ডিপ্লয়মেন্ট যাচাই করুন।',
    };
  }

  return {
    category: category || 'storage_upload',
    cause: 'unknown',
    code: rawCode || `r2/${category || 'unknown'}`,
    serverResponse: serverResponseRaw ? serverResponseRaw.slice(0, 300) : undefined,
    userMessageBn:
      'ছবি Cloudflare R2 স্টোরেজে আপলোড করা যায়নি। Worker URL ও আপনার এডমিন অনুমতি যাচাই করে আবার চেষ্টা করুন।',
  };
}

export function getUploadOrWriteErrorMessage(
  error: unknown,
  phase: 'upload' | 'save',
  navigatorOnline = true
): string {
  if (phase === 'upload') {
    return parseStorageUploadErrorDetails(error, navigatorOnline).userMessageBn;
  }

  const category = classifyErrorCategory(error, { navigatorOnline, isConfigured: true });
  switch (category) {
    case 'cancelled':
      return 'আপলোড প্রক্রিয়া বাতিল করা হয়েছে।';
    case 'offline':
      return 'ইন্টারনেট সংযোগ বিচ্ছিন্ন রয়েছে। সংযোগ পুনরায় চালু হলে আবার চেষ্টা করুন।';
    case 'timeout':
      return 'ডাটাবেজ সংযোগ ধীর হওয়ায় সংরক্ষণ করতে সময় বেশি লেগেছে। আবার চেষ্টা করুন।';
    case 'quota_exceeded':
      return 'ডাটাবেজের দৈনিক সীমা পূর্ণ হয়েছে।';
    case 'permission':
      return 'ডাটাবেজে এই তথ্য সংরক্ষণ করার অনুমতি নেই।';
    case 'auth_expired':
    case 'unauthenticated':
      return 'আপনার লগইন সেশন মেয়াদোত্তীর্ণ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।';
    case 'not_found':
      return 'লক্ষ্যবস্তু ডকুমেন্টটি ডাটাবেজে পাওয়া যায়নি।';
    default:
      return 'ছবিটি আপলোড হলেও ডাটাবেজে সংরক্ষণ করা যায়নি। নিচের বাটনে ক্লিক করে পুনরায় সংরক্ষণ করুন।';
  }
}

// ---------------------------------------------------------------------------
// CR80 Standard PVC ID Card Dimensions (Portrait 53.98 x 85.60 mm), Print @page & A4 Sheet Logic
// ---------------------------------------------------------------------------

export type IdCardPrintPaperMode = 'cr80' | 'a4';

export const CR80_CARD_SPEC = {
  widthMm: 53.98,
  heightMm: 85.6,
  aspectRatio: Number((53.98 / 85.6).toFixed(4)), // 0.6306
  cornerRadiusMm: 3.18,
  orientation: 'portrait' as const,
  a4WidthMm: 210,
  a4HeightMm: 297,
  screenPreviewWidthPx: 336,
  screenPreviewHeightPx: Number((336 / (53.98 / 85.6)).toFixed(2)), // 532.82 px (exact 0.6306 ratio)
  printCssScale: 0.6071, // Maps 336px -> 53.98mm (204.02px at 96dpi) for browser print
};

export function mmToPdfPoints(mm: number): number {
  return Number(((mm * 72) / 25.4).toFixed(4));
}

export function pdfPointsToMm(points: number): number {
  return Number(((points * 25.4) / 72).toFixed(2));
}

export function buildIdCardPrintPageCss(paperMode: IdCardPrintPaperMode): string {
  if (paperMode === 'a4') {
    return `@media print { @page { size: A4 portrait; margin: 12mm !important; } }`;
  }
  return `@media print { @page { size: ${CR80_CARD_SPEC.widthMm.toFixed(2)}mm ${CR80_CARD_SPEC.heightMm.toFixed(2)}mm; margin: 0 !important; } }`;
}

export interface A4CardPlacement {
  frontXMm: number;
  backXMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  cropMarkLenMm: number;
}

export function computeA4SheetCardPlacements(): A4CardPlacement {
  const widthMm = CR80_CARD_SPEC.widthMm;
  const heightMm = CR80_CARD_SPEC.heightMm;
  const gapMm = 18;
  const totalWidthMm = widthMm * 2 + gapMm; // 125.96 mm
  const frontXMm = Number(((CR80_CARD_SPEC.a4WidthMm - totalWidthMm) / 2).toFixed(2)); // 42.02 mm
  const backXMm = Number((frontXMm + widthMm + gapMm).toFixed(2)); // 114.00 mm
  return {
    frontXMm,
    backXMm,
    yMm: 52,
    widthMm,
    heightMm,
    cropMarkLenMm: 4,
  };
}

export function areCardFaceDimensionsValid(
  front: { width: number; height: number },
  back: { width: number; height: number },
  tolerancePx = 1
): {
  equalDimensions: boolean;
  frontMatchesCr80Ratio: boolean;
  backMatchesCr80Ratio: boolean;
  frontRatio: number;
  backRatio: number;
} {
  const frontRatio = front.height > 0 ? Number((front.width / front.height).toFixed(4)) : 0;
  const backRatio = back.height > 0 ? Number((back.width / back.height).toFixed(4)) : 0;
  const equalDimensions =
    front.width > 0 &&
    front.height > 0 &&
    Math.abs(front.width - back.width) <= tolerancePx &&
    Math.abs(front.height - back.height) <= tolerancePx;
  const frontMatchesCr80Ratio = Math.abs(frontRatio - CR80_CARD_SPEC.aspectRatio) <= 0.02;
  const backMatchesCr80Ratio = Math.abs(backRatio - CR80_CARD_SPEC.aspectRatio) <= 0.02;

  return {
    equalDimensions,
    frontMatchesCr80Ratio,
    backMatchesCr80Ratio,
    frontRatio,
    backRatio,
  };
}

export interface IdCardDisplayExtras {
  joinedDate: string | null;
  bloodDonorAvailable: boolean | null;
}

/**
 * Resolves optional Joining Date & Blood Donor Availability for Digital ID Card rendering.
 * Strictly returns null when a field is absent/unset on both card & matching member record
 * so no placeholder or fabricated data is ever rendered.
 */
export function resolveIdCardDisplayExtras(
  card: Pick<
    MemberIdCardRecord,
    'memberId' | 'uid' | 'memberIdCode' | 'joinedDate' | 'isAvailableForBlood'
  >,
  members: ReadonlyArray<
    Pick<Member, 'id' | 'uid' | 'memberIdCode' | 'joinedDate' | 'isAvailableForBlood'>
  > = [],
  currentMemberProfile?: Pick<
    Member,
    'id' | 'uid' | 'memberIdCode' | 'joinedDate' | 'isAvailableForBlood'
  > | null
): IdCardDisplayExtras {
  const matchPredicate = (
    m: Pick<Member, 'id' | 'uid' | 'memberIdCode' | 'joinedDate' | 'isAvailableForBlood'>
  ) =>
    Boolean(
      (card.memberId && m.id === card.memberId) ||
        (card.uid && m.uid && m.uid === card.uid) ||
        (card.memberIdCode && m.memberIdCode === card.memberIdCode)
    );

  const matchedMember =
    (currentMemberProfile && matchPredicate(currentMemberProfile) ? currentMemberProfile : null) ||
    members.find(matchPredicate) ||
    null;

  const rawJoined = (card.joinedDate || matchedMember?.joinedDate || '').trim();
  const joinedDate = rawJoined.length > 0 ? rawJoined : null;

  let bloodDonorAvailable: boolean | null = null;
  if (typeof card.isAvailableForBlood === 'boolean') {
    bloodDonorAvailable = card.isAvailableForBlood;
  } else if (matchedMember && typeof matchedMember.isAvailableForBlood === 'boolean') {
    bloodDonorAvailable = matchedMember.isAvailableForBlood;
  }

  return { joinedDate, bloodDonorAvailable };
}

export interface IdCardContactLine {
  websiteHost: string | null;
  email: string | null;
  hotlineNumber: string | null;
}

/**
 * Resolves compact website/contact info for the ID card from live origin & organization settings.
 * Omits localhost/loopback hostnames so official printed/PDF cards never show local dev addresses.
 */
export function resolveIdCardContactLine(params: {
  origin?: string | null;
  email?: string | null;
  hotlineNumber?: string | null;
}): IdCardContactLine {
  let websiteHost: string | null = null;
  const rawOrigin = (params.origin || '').trim();
  if (rawOrigin) {
    try {
      const parsed = new URL(rawOrigin);
      const host = parsed.hostname.toLowerCase();
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        host &&
        host !== 'localhost' &&
        host !== '127.0.0.1' &&
        host.includes('.')
      ) {
        websiteHost = parsed.host;
      }
    } catch {
      websiteHost = null;
    }
  }

  const email = (params.email || '').trim() || null;
  const hotlineNumber = (params.hotlineNumber || '').trim() || null;
  return { websiteHost, email, hotlineNumber };
}

// ---------------------------------------------------------------------------
// Member Directory Pagination & Strict HTTPS Social Link Helpers
// ---------------------------------------------------------------------------

export const MEMBERS_PER_PAGE = 20;

export function computeTotalPages(totalItems: number, pageSize = MEMBERS_PER_PAGE): number {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const safeTotal = Math.max(0, Math.floor(totalItems));
  return Math.max(1, Math.ceil(safeTotal / safeSize));
}

export function buildPaginationItems(
  currentPage: number,
  totalPages: number
): (number | 'ellipsis')[] {
  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage)), safeTotal);

  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, idx) => idx + 1);
  }

  const anchors = new Set<number>([1, safeTotal]);
  for (let p = safeCurrent - 1; p <= safeCurrent + 1; p += 1) {
    if (p >= 1 && p <= safeTotal) anchors.add(p);
  }

  const sorted = Array.from(anchors).sort((a, b) => a - b);
  const result: (number | 'ellipsis')[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const page = sorted[i];
    const prev = i > 0 ? sorted[i - 1] : null;
    if (prev !== null) {
      const gap = page - prev;
      if (gap === 2) {
        result.push(prev + 1);
      } else if (gap > 2) {
        result.push('ellipsis');
      }
    }
    result.push(page);
  }

  return result;
}

export function validateHttpsSocialUrl(
  rawUrl?: string | null,
  labelBn = 'সোশ্যাল মিডিয়া লিংক'
): { valid: boolean; normalizedUrl: string; error?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: '' };
  }
  if (trimmed.length > 300) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: `${labelBn} সর্বোচ্চ ৩০০ অক্ষরের মধ্যে হতে হবে।`,
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: `${labelBn}-এ কোনো ফাঁকা স্থান (space) থাকা যাবে না।`,
    };
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' || !host || !host.includes('.') || host === 'localhost') {
      return {
        valid: false,
        normalizedUrl: trimmed,
        error: `${labelBn} অবশ্যই বৈধ HTTPS URL (যেমন: https://...) হতে হবে।`,
      };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: `${labelBn} অবশ্যই বৈধ HTTPS URL (যেমন: https://...) হতে হবে।`,
    };
  }
}

export function getSafeFooterSocialLinks(settings: {
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
}): { facebookUrl: string | null; youtubeUrl: string | null } {
  const fb = validateHttpsSocialUrl(settings.facebookUrl, 'ফেসবুক পেজ লিংক');
  const yt = validateHttpsSocialUrl(settings.youtubeUrl, 'ইউটিউব চ্যানেল লিংক');
  return {
    facebookUrl: fb.valid && fb.normalizedUrl ? fb.normalizedUrl : null,
    youtubeUrl: yt.valid && yt.normalizedUrl ? yt.normalizedUrl : null,
  };
}

/**
 * Pure single-source-of-truth resolver for the organization logo.
 * Never returns temporary blob:/file: URLs and applies a stable version stamp (logoUpdatedAt).
 */
export function resolveOrganizationLogoAsset(
  settings?: { logoUrl?: string | null; logoUpdatedAt?: string | null } | null,
  fallbackLogo = '/icon.svg'
): { primarySrc: string; fallbackSrc: string; version: string; isCustom: boolean } {
  const rawUrl = (settings?.logoUrl || '').trim();
  const version = (settings?.logoUpdatedAt || '').trim();
  if (!rawUrl || isTemporaryLocalUrl(rawUrl)) {
    return {
      primarySrc: fallbackLogo,
      fallbackSrc: fallbackLogo,
      version: '',
      isCustom: false,
    };
  }
  const primarySrc = rawUrl.startsWith('data:image/')
    ? rawUrl
    : applyPhotoCacheBuster(rawUrl, version) || rawUrl;
  return {
    primarySrc,
    fallbackSrc: fallbackLogo,
    version,
    isCustom: true,
  };
}

/**
 * Pure single-source-of-truth resolver for member photos and lightweight thumbnails.
 * Uses stable photoUpdatedAt stamps so browser & memory caches hit across views without flickering.
 */
export function resolveMemberPhotoAsset(
  source?: {
    photo?: string | null;
    photoThumbUrl?: string | null;
    photoUpdatedAt?: string | null;
  } | null,
  preferThumbnail = true
): { src: string; fullSrc: string; thumbSrc: string; version: string } {
  const version = (source?.photoUpdatedAt || '').trim();
  const rawFull = (source?.photo || '').trim();
  const rawThumb = (source?.photoThumbUrl || '').trim();
  const fullSrc = rawFull && !isTemporaryLocalUrl(rawFull)
    ? applyPhotoCacheBuster(rawFull, version) || rawFull
    : '';
  const thumbSrc = rawThumb && !isTemporaryLocalUrl(rawThumb)
    ? applyPhotoCacheBuster(rawThumb, version) || rawThumb
    : '';
  const src = preferThumbnail ? thumbSrc || fullSrc : fullSrc || thumbSrc;
  return { src, fullSrc, thumbSrc, version };
}

// ---------------------------------------------------------------------------
// Firebase Authentication, Password Reset & Action Code Helpers
// ---------------------------------------------------------------------------

export type ActionCodeErrorKind =
  | 'expired'
  | 'used_or_invalid'
  | 'disabled'
  | 'provider_disabled'
  | 'too_many_requests'
  | 'network'
  | 'generic';

export interface ParsedAuthActionParams {
  mode: string;
  oobCode: string;
  continueUrl: string;
  lang: string;
  apiKey: string;
}

export interface PasswordStrengthEvaluation {
  score: 0 | 1 | 2 | 3 | 4;
  labelBn: string;
  barColorClass: string;
  textColorClass: string;
  hasMinLength: boolean;
  hasRecommendedLength: boolean;
  hasLetter: boolean;
  hasDigit: boolean;
  hasSymbol: boolean;
  isValidForSubmit: boolean;
}

const DEFAULT_SAUDAS_AUTH_ORIGIN = 'https://saudas.online';

const TRUSTED_SAUDAS_HOSTS = new Set<string>([
  'saudas.online',
  'www.saudas.online',
  'saudas.ai.studio',
  'graphite-aquifer-b5v9p.firebaseapp.com',
  'graphite-aquifer-b5v9p.web.app',
  'localhost',
  '127.0.0.1',
]);

/**
 * Normalizes both Firebase Web SDK error codes (`auth/invalid-credential`)
 * and Identity Toolkit REST error strings (`PASSWORD_LOGIN_DISABLED`, `EXPIRED_OOB_CODE`, etc.).
 */
export function extractAuthErrorCode(error: unknown): string {
  if (!error) return '';
  const rawCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const rawMsg =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : typeof error === 'string'
      ? error
      : '';

  const combined = `${rawCode} ${rawMsg}`.trim();
  if (rawCode.startsWith('auth/')) {
    return rawCode.toLowerCase();
  }

  const upper = combined.toUpperCase();
  if (upper.includes('PASSWORD_LOGIN_DISABLED') || upper.includes('OPERATION_NOT_ALLOWED')) {
    return 'auth/operation-not-allowed';
  }
  if (upper.includes('EMAIL_NOT_FOUND') || upper.includes('USER_NOT_FOUND')) {
    return 'auth/user-not-found';
  }
  if (upper.includes('INVALID_PASSWORD') || upper.includes('WRONG_PASSWORD')) {
    return 'auth/wrong-password';
  }
  if (upper.includes('INVALID_LOGIN_CREDENTIALS') || upper.includes('INVALID_CREDENTIAL')) {
    return 'auth/invalid-credential';
  }
  if (upper.includes('USER_DISABLED')) {
    return 'auth/user-disabled';
  }
  if (upper.includes('EXPIRED_OOB_CODE') || upper.includes('EXPIRED_ACTION_CODE')) {
    return 'auth/expired-action-code';
  }
  if (upper.includes('INVALID_OOB_CODE') || upper.includes('INVALID_ACTION_CODE')) {
    return 'auth/invalid-action-code';
  }
  if (upper.includes('EMAIL_EXISTS') || upper.includes('EMAIL_ALREADY_IN_USE')) {
    return 'auth/email-already-in-use';
  }
  if (upper.includes('WEAK_PASSWORD')) {
    return 'auth/weak-password';
  }
  if (upper.includes('INVALID_EMAIL')) {
    return 'auth/invalid-email';
  }
  if (upper.includes('TOO_MANY_ATTEMPTS_TRY_LATER') || upper.includes('TOO_MANY_REQUESTS')) {
    return 'auth/too-many-requests';
  }
  if (upper.includes('UNAUTHORIZED_CONTINUE_URI') || upper.includes('UNAUTHORIZED_DOMAIN')) {
    return 'auth/unauthorized-continue-uri';
  }
  if (upper.includes('INVALID_CONTINUE_URI')) {
    return 'auth/invalid-continue-uri';
  }
  if (upper.includes('NETWORK_REQUEST_FAILED') || upper.includes('FAILED TO FETCH')) {
    return 'auth/network-request-failed';
  }
  return rawCode.toLowerCase();
}

/**
 * Distinct, user-friendly Bengali error messages for every Firebase Authentication error case.
 */
export function mapAuthErrorCodeToBengali(code: string, fallbackMessage?: string): string {
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google সাইন-ইন পপআপটি বন্ধ করা হয়েছে। লগইন করতে অনুগ্রহ করে আবার চেষ্টা করুন।';
    case 'auth/popup-blocked':
      return 'ব্রাউজার পপআপ ব্লক করেছে। অনুগ্রহ করে পপআপ অনুমতি দিন অথবা রিডাইরেক্ট সাইন-ইন সম্পন্ন করুন।';
    case 'auth/cancelled-popup-request':
      return 'পূর্ববর্তী সাইন-ইন অনুরোধটি বাতিল হয়েছে। অনুগ্রহ করে একবার ক্লিক করে আবার চেষ্টা করুন।';
    case 'auth/user-not-found':
      return 'এই ইমেইল ঠিকানায় কোনো অ্যাকাউন্ট খুঁজে পাওয়া যায়নি। নতুন অ্যাকাউন্ট তৈরি করতে রেজিস্টার করুন।';
    case 'auth/wrong-password':
      return 'পাসওয়ার্ডটি সঠিক নয়। সঠিক পাসওয়ার্ড দিন অথবা "পাসওয়ার্ড ভুলে গেছেন?" থেকে রিসেট করুন।';
    case 'auth/invalid-credential':
      return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে তথ্য যাচাই করে পুনরায় চেষ্টা করুন অথবা পাসওয়ার্ড রিসেট করুন।';
    case 'auth/user-disabled':
      return 'এই অ্যাকাউন্টটি সাময়িকভাবে নিষ্ক্রিয় করা হয়েছে। সহায়তার জন্য SAUDAS অ্যাডমিনের সাথে যোগাযোগ করুন।';
    case 'auth/email-already-in-use':
      return 'এই ইমেইল ঠিকানাটি দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট তৈরি করা হয়েছে। অনুগ্রহ করে লগইন করুন।';
    case 'auth/account-exists-with-different-credential':
      return 'এই ইমেইল দিয়ে পূর্বে ইমেইল ও পাসওয়ার্ড অ্যাকাউন্ট তৈরি করা হয়েছে। ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করলে Google অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে সংযুক্ত হয়ে যাবে।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ডটি অত্যন্ত দুর্বল। অন্তত ৬ অক্ষরের শক্তিশালী পাসওয়ার্ড দিন।';
    case 'auth/missing-password':
      return 'অনুগ্রহ করে আপনার পাসওয়ার্ড লিখুন।';
    case 'auth/invalid-email':
      return 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।';
    case 'auth/operation-not-allowed':
      return 'Firebase Authentication-এ ইমেইল ও পাসওয়ার্ড লগইন পদ্ধতিটি বর্তমানে সক্রিয় নেই। অ্যাডমিনকে Firebase Console > Authentication > Sign-in method থেকে Email/Password চালু করতে হবে। আপাতত নিচে Google দিয়ে সাইন-ইন ব্যবহার করতে পারেন।';
    case 'auth/too-many-requests':
      return 'অতিরিক্ত বার চেষ্টার কারণে সাময়িকভাবে অনুরোধ স্থগিত রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন অথবা পাসওয়ার্ড রিসেট করুন।';
    case 'auth/network-request-failed':
      return 'ইন্টারনেট সংযোগ বিচ্ছিন্ন রয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
    case 'auth/expired-action-code':
      return 'এই পাসওয়ার্ড রিসেট লিংকটির মেয়াদ শেষ হয়ে গেছে। অনুগ্রহ করে নিচ থেকে নতুন রিসেট ইমেইল পাঠান।';
    case 'auth/invalid-action-code':
      return 'এই পাসওয়ার্ড রিসেট লিংকটি ইতোমধ্যেই ব্যবহার করা হয়েছে অথবা অকার্যকর হয়ে গেছে। অনুগ্রহ করে নতুন রিসেট ইমেইল পাঠান।';
    case 'auth/requires-recent-login':
      return 'নিরাপত্তার স্বার্থে অনুগ্রহ করে পুনরায় লগইন করে আবার চেষ্টা করুন।';
    case 'auth/unauthorized-continue-uri':
    case 'auth/invalid-continue-uri':
      return 'রিডাইরেক্ট ডোমেইনটি অনুমোদিত নয়। অনুগ্রহ করে মূল ডোমেইন থেকে আবার চেষ্টা করুন।';
    default:
      return fallbackMessage && fallbackMessage.trim()
        ? fallbackMessage
        : 'অথেনটিকেশন প্রক্রিয়ায় একটি অপ্রত্যাশিত ত্রুটি হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।';
  }
}

export function classifyActionCodeError(code: string): ActionCodeErrorKind {
  switch (code) {
    case 'auth/expired-action-code':
      return 'expired';
    case 'auth/invalid-action-code':
      return 'used_or_invalid';
    case 'auth/user-disabled':
      return 'disabled';
    case 'auth/operation-not-allowed':
      return 'provider_disabled';
    case 'auth/too-many-requests':
      return 'too_many_requests';
    case 'auth/network-request-failed':
      return 'network';
    default:
      return 'generic';
  }
}

export function resolveSafeAuthOrigin(rawOrigin?: string | null): string {
  const trimmed = (rawOrigin || '').trim();
  if (!trimmed) return DEFAULT_SAUDAS_AUTH_ORIGIN;
  try {
    const parsed = new URL(trimmed);
    const isHttpLocal = parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol === 'https:' || isHttpLocal) {
      return parsed.origin;
    }
  } catch {
    // Fallback below
  }
  return DEFAULT_SAUDAS_AUTH_ORIGIN;
}

export function buildPasswordResetActionCodeSettings(origin?: string | null): {
  url: string;
  handleCodeInApp: boolean;
} {
  const safeOrigin = resolveSafeAuthOrigin(origin);
  return {
    url: `${safeOrigin}/login?passwordReset=success`,
    handleCodeInApp: false,
  };
}

export function buildEmailVerificationActionCodeSettings(origin?: string | null): {
  url: string;
  handleCodeInApp: boolean;
} {
  const safeOrigin = resolveSafeAuthOrigin(origin);
  return {
    url: `${safeOrigin}/application-status?emailVerified=1`,
    handleCodeInApp: false,
  };
}

/**
 * Extracts Firebase action query parameters (`mode`, `oobCode`, `continueUrl`, `lang`)
 * cleanly from search params (or hash query string fallback if redirected).
 */
export function parseAuthActionParams(search = '', hash = ''): ParsedAuthActionParams {
  const readParams = (raw: string): URLSearchParams => {
    const cleaned = (raw || '').trim();
    if (!cleaned) return new URLSearchParams();
    const qIdx = cleaned.indexOf('?');
    if (qIdx >= 0) {
      return new URLSearchParams(cleaned.slice(qIdx + 1));
    }
    return new URLSearchParams(cleaned.replace(/^[?#]/, ''));
  };

  const searchParams = readParams(search);
  const hashParams = readParams(hash);

  const pick = (key: string): string =>
    (searchParams.get(key) || hashParams.get(key) || '').trim();

  return {
    mode: pick('mode'),
    oobCode: pick('oobCode'),
    continueUrl: pick('continueUrl'),
    lang: pick('lang') || 'bn',
    apiKey: pick('apiKey'),
  };
}

/**
 * Prevents open-redirect vulnerabilities on Firebase `continueUrl` query parameters.
 * Returns a safe local path (e.g. `/login?passwordReset=success`) or `null` if untrusted.
 */
export function resolveSafeContinuePath(
  continueUrl?: string | null,
  currentOrigin?: string | null
): string | null {
  const raw = (continueUrl || '').trim();
  if (!raw) return null;

  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }

  try {
    const parsed = new URL(raw);
    const isHttpLocal =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isHttpLocal) {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    let currentHost = '';
    if (currentOrigin) {
      try {
        currentHost = new URL(currentOrigin).hostname.toLowerCase();
      } catch {
        currentHost = '';
      }
    }

    const isAllowed =
      (currentHost && host === currentHost) ||
      TRUSTED_SAUDAS_HOSTS.has(host) ||
      host.endsWith('.run.app');

    if (!isAllowed) {
      return null;
    }

    return `${parsed.pathname || '/'}${parsed.search || ''}${parsed.hash || ''}`;
  } catch {
    return null;
  }
}

/**
 * Evaluates password strength for real-time Bengali feedback on Password Reset & Registration forms.
 * Firebase minimum requirement is 6 characters; recommended is 8+ with letters & digits/symbols.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthEvaluation {
  const value = password || '';
  const hasMinLength = value.length >= 6;
  const hasRecommendedLength = value.length >= 8;
  const hasLetter = /[A-Za-z]/.test(value);
  const hasDigit = /[0-9]/.test(value);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(value);

  if (!value) {
    return {
      score: 0,
      labelBn: 'পাসওয়ার্ড লিখুন',
      barColorClass: 'bg-slate-200',
      textColorClass: 'text-slate-500',
      hasMinLength: false,
      hasRecommendedLength: false,
      hasLetter: false,
      hasDigit: false,
      hasSymbol: false,
      isValidForSubmit: false,
    };
  }

  if (!hasMinLength) {
    return {
      score: 1,
      labelBn: 'অত্যন্ত দুর্বল (কমপক্ষে ৬ অক্ষর প্রয়োজন)',
      barColorClass: 'bg-red-500',
      textColorClass: 'text-red-700',
      hasMinLength: false,
      hasRecommendedLength: false,
      hasLetter,
      hasDigit,
      hasSymbol,
      isValidForSubmit: false,
    };
  }

  let points = 1;
  if (hasRecommendedLength) points += 1;
  if (hasLetter && hasDigit) points += 1;
  if (hasSymbol || (hasRecommendedLength && /[A-Z]/.test(value) && /[a-z]/.test(value))) {
    points += 1;
  }

  const clampedScore = Math.min(4, Math.max(2, points)) as 2 | 3 | 4;
  if (clampedScore === 2) {
    return {
      score: 2,
      labelBn: 'মোটামুটি (অক্ষর ও সংখ্যা মিশ্রিত করলে আরও নিরাপদ হবে)',
      barColorClass: 'bg-amber-500',
      textColorClass: 'text-amber-700',
      hasMinLength,
      hasRecommendedLength,
      hasLetter,
      hasDigit,
      hasSymbol,
      isValidForSubmit: true,
    };
  }
  if (clampedScore === 3) {
    return {
      score: 3,
      labelBn: 'ভালো (নিরাপদ পাসওয়ার্ড)',
      barColorClass: 'bg-emerald-500',
      textColorClass: 'text-emerald-700',
      hasMinLength,
      hasRecommendedLength,
      hasLetter,
      hasDigit,
      hasSymbol,
      isValidForSubmit: true,
    };
  }
  return {
    score: 4,
    labelBn: 'অত্যন্ত শক্তিশালী',
    barColorClass: 'bg-emerald-700',
    textColorClass: 'text-emerald-800',
    hasMinLength,
    hasRecommendedLength,
    hasLetter,
    hasDigit,
    hasSymbol,
    isValidForSubmit: true,
  };
}

