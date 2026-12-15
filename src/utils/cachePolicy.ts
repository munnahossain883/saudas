import { BackendErrorCategory } from './logic';

export type CachePolicyTier = 'server-first' | 'public-ttl' | 'user-scoped';

export type ManagedModuleKey =
  | 'settings'
  | 'members'
  | 'designations'
  | 'blood_requests'
  | 'events'
  | 'payment_accounts'
  | 'announcements'
  | 'gallery'
  | 'homepage_banners'
  | 'member_applications'
  | 'event_proposals'
  | 'donations'
  | 'assistance_applications'
  | 'application_actions'
  | 'application_internal_notes'
  | 'notifications'
  | 'expenses'
  | 'messages'
  | 'member_id_cards'
  | 'id_card_verifications'
  | 'admins'
  | 'admin_roles'
  | 'members_private'
  | 'member_directory_private'
  | 'uid_member_links'
  | 'users'
  | 'audit_logs';

export interface CachePolicyDefinition {
  tier: CachePolicyTier;
  ttlMs: number;
  allowOfflineFallback: boolean;
  persistPublicStorage: boolean;
}

export const DEFAULT_CURSOR_PAGE_SIZE = 20;

export const CACHE_POLICY_REGISTRY: Record<ManagedModuleKey, CachePolicyDefinition> = {
  // A. Frequently Updated / Critical Truth — ALWAYS verify server-first; offline fallback only when genuinely offline/unreachable
  blood_requests: {
    tier: 'server-first',
    ttlMs: 30_000,
    allowOfflineFallback: true,
    persistPublicStorage: true,
  },
  member_applications: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  assistance_applications: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  application_actions: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  application_internal_notes: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  notifications: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  admins: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  admin_roles: {
    tier: 'server-first',
    ttlMs: 60_000,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  member_id_cards: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  id_card_verifications: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  event_proposals: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  donations: {
    tier: 'user-scoped',
    ttlMs: 30_000,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  expenses: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  messages: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  members_private: {
    tier: 'user-scoped',
    ttlMs: 30_000,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  member_directory_private: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  uid_member_links: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  users: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },
  audit_logs: {
    tier: 'server-first',
    ttlMs: 0,
    allowOfflineFallback: false,
    persistPublicStorage: false,
  },

  // B. Infrequently Changed Public Data — TTL cache in memory + offline fallback ONLY when offline/unreachable
  settings: {
    tier: 'public-ttl',
    ttlMs: 5 * 60_000,
    allowOfflineFallback: true,
    persistPublicStorage: true,
  },
  members: {
    tier: 'public-ttl',
    ttlMs: 3 * 60_000,
    allowOfflineFallback: true,
    persistPublicStorage: true,
  },
  designations: {
    tier: 'public-ttl',
    ttlMs: 15 * 60_000,
    allowOfflineFallback: true,
    persistPublicStorage: true,
  },
  payment_accounts: {
    tier: 'public-ttl',
    ttlMs: 10 * 60_000,
    allowOfflineFallback: true,
    persistPublicStorage: true,
  },
  events: {
    tier: 'public-ttl',
    ttlMs: 3 * 60_000,
    allowOfflineFallback: true,
    persistPublicStorage: true,
  },
  announcements: {
    tier: 'public-ttl',
    ttlMs: 3 * 60_000,
    allowOfflineFallback: true,
    persistPublicStorage: true,
  },
  gallery: {
    tier: 'public-ttl',
    ttlMs: 5 * 60_000,
    allowOfflineFallback: true,
    persistPublicStorage: true,
  },
  homepage_banners: {
    tier: 'public-ttl',
    ttlMs: 3 * 60_000,
    allowOfflineFallback: true,
    persistPublicStorage: true,
  },
};

export type MutationEventType =
  | 'member_profile_update'
  | 'member_admin_update'
  | 'application_status_update'
  | 'admin_role_update'
  | 'notification_read'
  | 'event_update'
  | 'id_card_update'
  | 'donation_update'
  | 'expense_update'
  | 'blood_request_update'
  | 'assistance_update'
  | 'settings_update'
  | 'notice_update'
  | 'gallery_update'
  | 'banner_update'
  | 'payment_account_update'
  | 'designation_update'
  | 'full_seed';

export const MUTATION_INVALIDATION_MAP: Record<MutationEventType, ManagedModuleKey[]> = {
  member_profile_update: ['members', 'members_private', 'member_id_cards', 'id_card_verifications'],
  member_admin_update: [
    'members',
    'members_private',
    'member_directory_private',
    'uid_member_links',
    'member_id_cards',
    'id_card_verifications',
    'users',
    'audit_logs',
  ],
  application_status_update: [
    'member_applications',
    'members',
    'members_private',
    'users',
    'notifications',
    'audit_logs',
  ],
  admin_role_update: ['admins', 'admin_roles', 'notifications', 'audit_logs'],
  notification_read: ['notifications'],
  event_update: ['events', 'event_proposals', 'notifications', 'audit_logs'],
  id_card_update: ['member_id_cards', 'id_card_verifications', 'members', 'audit_logs'],
  donation_update: ['donations', 'notifications', 'audit_logs'],
  expense_update: ['expenses', 'audit_logs'],
  blood_request_update: ['blood_requests', 'application_actions', 'notifications', 'audit_logs'],
  assistance_update: [
    'assistance_applications',
    'application_actions',
    'application_internal_notes',
    'notifications',
    'audit_logs',
  ],
  settings_update: ['settings', 'audit_logs'],
  notice_update: ['announcements', 'notifications', 'audit_logs'],
  gallery_update: ['gallery', 'audit_logs'],
  banner_update: ['homepage_banners', 'audit_logs'],
  payment_account_update: ['payment_accounts', 'audit_logs'],
  designation_update: ['designations', 'members', 'audit_logs'],
  full_seed: [
    'settings',
    'members',
    'designations',
    'payment_accounts',
    'blood_requests',
    'events',
    'announcements',
    'gallery',
    'homepage_banners',
  ],
};

export function getInvalidationTargets(mutation: MutationEventType): ManagedModuleKey[] {
  return [...(MUTATION_INVALIDATION_MAP[mutation] || [])];
}

export interface ScopedCacheEnvelope<T> {
  key: string;
  uid: string | null;
  tier: CachePolicyTier;
  cachedAt: number;
  ttlMs: number;
  data: T;
}

export const PUBLIC_OFFLINE_STORAGE_PREFIX = 'saudas_pub_offline_v2_';
export const USER_SCOPED_STORAGE_PREFIX = 'saudas_usr_v2_';

const FORBIDDEN_STORAGE_KEYS = new Set([
  'password',
  'passcode',
  'pin',
  'secret',
  'apikey',
  'api_key',
  'privatekey',
  'private_key',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'idtoken',
  'id_token',
  'authtoken',
  'sessionsecret',
]);

export function sanitizeCachePayloadForStorage<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeCachePayloadForStorage(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_STORAGE_KEYS.has(k.toLowerCase())) {
        continue;
      }
      out[k] = sanitizeCachePayloadForStorage(v);
    }
    return out as T;
  }
  return value;
}

export function buildUserScopedCacheKey(uid: string, moduleKey: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeMod = moduleKey.replace(/[^a-zA-Z0-9_-]/g, '');
  return `${USER_SCOPED_STORAGE_PREFIX}${safeUid}__${safeMod}`;
}

export function buildPublicOfflineCacheKey(moduleKey: string): string {
  const safeMod = moduleKey.replace(/[^a-zA-Z0-9_-]/g, '');
  return `${PUBLIC_OFFLINE_STORAGE_PREFIX}${safeMod}`;
}

export function isCacheEntryFresh(cachedAt: number, ttlMs: number, nowMs = Date.now()): boolean {
  if (!Number.isFinite(cachedAt) || ttlMs <= 0) return false;
  return nowMs - cachedAt < ttlMs;
}

export function isValidUserScopedCacheEntry<T>(
  entry: ScopedCacheEnvelope<T> | null | undefined,
  activeUid: string | null,
  nowMs = Date.now()
): entry is ScopedCacheEnvelope<T> {
  if (!entry || !activeUid) return false;
  if (entry.uid !== activeUid) return false;
  if (entry.tier === 'server-first' && entry.ttlMs <= 0) return false;
  return isCacheEntryFresh(entry.cachedAt, entry.ttlMs, nowMs);
}

export function shouldPurgeUserCacheKey(storageKey: string, targetUid?: string): boolean {
  if (!storageKey.startsWith(USER_SCOPED_STORAGE_PREFIX)) return false;
  if (!targetUid) return true;
  const safeUid = targetUid.replace(/[^a-zA-Z0-9_-]/g, '');
  return storageKey.startsWith(`${USER_SCOPED_STORAGE_PREFIX}${safeUid}__`);
}

export interface FreshDataResolutionInput<T> {
  serverData: T | null;
  offlineCacheData: T | null;
  offlineCachedAt?: number | null;
  isOfflineOrUnreachable: boolean;
  allowOfflineFallback: boolean;
  isLoading: boolean;
  seedFallbackData?: T | null;
}

export interface FreshDataResolutionResult<T> {
  mode: 'live' | 'loading' | 'offline_cache' | 'empty_seed';
  data: T | null;
  isOfflineCached: boolean;
  cachedAt: number | null;
}

/**
 * Guarantees stale cache or hardcoded seed data NEVER flashes while server verification is in flight.
 * Offline cache is activated strictly when the client is genuinely offline or backend is unreachable.
 */
export function resolveFreshModuleData<T>(
  input: FreshDataResolutionInput<T>
): FreshDataResolutionResult<T> {
  if (input.serverData !== null) {
    const isArrayEmpty = Array.isArray(input.serverData) && input.serverData.length === 0;
    if (isArrayEmpty && input.seedFallbackData !== undefined && input.seedFallbackData !== null) {
      return {
        mode: 'empty_seed',
        data: input.seedFallbackData,
        isOfflineCached: false,
        cachedAt: null,
      };
    }
    return {
      mode: 'live',
      data: input.serverData,
      isOfflineCached: false,
      cachedAt: null,
    };
  }

  if (
    input.isOfflineOrUnreachable &&
    input.allowOfflineFallback &&
    input.offlineCacheData !== null
  ) {
    return {
      mode: 'offline_cache',
      data: input.offlineCacheData,
      isOfflineCached: true,
      cachedAt: input.offlineCachedAt ?? null,
    };
  }

  if (input.isLoading) {
    return {
      mode: 'loading',
      data: null,
      isOfflineCached: false,
      cachedAt: null,
    };
  }

  if (input.seedFallbackData !== undefined && input.seedFallbackData !== null) {
    return {
      mode: 'empty_seed',
      data: input.seedFallbackData,
      isOfflineCached: false,
      cachedAt: null,
    };
  }

  return {
    mode: 'loading',
    data: null,
    isOfflineCached: false,
    cachedAt: null,
  };
}

export function shouldAllowAutoRetry(category: BackendErrorCategory, attempt: number, maxRetries = 2): boolean {
  if (attempt >= maxRetries) return false;
  // Never auto-retry quota exhaustion, permission denied, config errors, not-found, unauthenticated, or expired auth
  if (
    category === 'quota_exceeded' ||
    category === 'permission' ||
    category === 'auth_expired' ||
    category === 'unauthenticated' ||
    category === 'not_found' ||
    category === 'config'
  ) {
    return false;
  }
  return category === 'offline' || category === 'timeout' || category === 'server_error' || category === 'unknown';
}

export function mergeCursorPageItems<T extends { id: string }>(
  existing: T[],
  incoming: T[],
  append: boolean
): T[] {
  if (!append) return incoming;
  const seen = new Set<string>(existing.map((item) => item.id));
  const next = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      next.push(item);
    }
  }
  return next;
}

/**
 * Route-level demand-driven module activation registry.
 * Prevents opening 22 simultaneous Firestore listeners across unrelated routes.
 */
export function getRequiredModulesForRoute(
  pathname: string,
  options: { isSignedIn: boolean; isAdmin: boolean; isApprovedMember: boolean }
): Set<ManagedModuleKey> {
  const mods = new Set<ManagedModuleKey>();
  const path = (pathname || '/').toLowerCase();

  // Settings needed in shell header/footer across public & portal pages
  mods.add('settings');

  // Signed-in global essentials (lightweight: own notifications & auth-member status)
  if (options.isSignedIn) {
    mods.add('notifications');
    mods.add('member_applications');
  }

  if (path === '/' || path === '') {
    mods.add('blood_requests');
    mods.add('events');
    mods.add('announcements');
    mods.add('members');
    mods.add('homepage_banners');
    mods.add('gallery');
    return mods;
  }

  if (path.startsWith('/members')) {
    mods.add('members');
    mods.add('designations');
  } else if (path.startsWith('/about') || path.startsWith('/mission')) {
    mods.add('members');
  } else if (path.startsWith('/blood') || path.startsWith('/submit-blood-request')) {
    mods.add('blood_requests');
    mods.add('members');
    if (options.isSignedIn) {
      mods.add('application_actions');
    }
  } else if (path.startsWith('/events')) {
    mods.add('events');
    mods.add('gallery');
  } else if (path.startsWith('/notices')) {
    mods.add('announcements');
  } else if (path.startsWith('/gallery')) {
    mods.add('gallery');
    mods.add('events');
  } else if (path.startsWith('/donate')) {
    mods.add('payment_accounts');
    if (options.isSignedIn) {
      mods.add('donations');
      mods.add('members');
    }
  } else if (path.startsWith('/register') || path.startsWith('/profile')) {
    mods.add('designations');
    mods.add('members');
  } else if (path.startsWith('/application-status')) {
    mods.add('members');
    if (options.isSignedIn) {
      mods.add('assistance_applications');
      mods.add('blood_requests');
      mods.add('application_actions');
    }
  } else if (path.startsWith('/dashboard')) {
    mods.add('members');
    if (options.isSignedIn) {
      mods.add('donations');
      mods.add('assistance_applications');
      mods.add('blood_requests');
      mods.add('application_actions');
      mods.add('event_proposals');
      if (options.isApprovedMember) {
        mods.add('member_id_cards');
      }
    }
  } else if (path.startsWith('/id-card')) {
    mods.add('members');
    if (options.isApprovedMember) {
      mods.add('member_id_cards');
    }
  } else if (path.startsWith('/assistance')) {
    if (options.isSignedIn) {
      mods.add('assistance_applications');
      mods.add('application_actions');
    }
  } else if (path.startsWith('/propose-event')) {
    if (options.isSignedIn) {
      mods.add('event_proposals');
    }
  } else if (path.startsWith('/my-applications')) {
    if (options.isSignedIn) {
      mods.add('assistance_applications');
      mods.add('blood_requests');
      mods.add('application_actions');
    }
  } else if (path.startsWith('/messenger')) {
    if (options.isApprovedMember) {
      mods.add('messages');
      mods.add('members');
    }
  } else if (path.startsWith('/admin')) {
    mods.add('admins');
    mods.add('admin_roles');
    if (path === '/admin' || path === '/admin/') {
      // Admin Overview loads scoped essentials without blasting all 22 collections
      mods.add('members');
      mods.add('donations');
      mods.add('expenses');
      mods.add('events');
      mods.add('blood_requests');
      mods.add('assistance_applications');
      mods.add('users');
      mods.add('audit_logs');
    } else if (path.startsWith('/admin/members')) {
      mods.add('members');
      mods.add('designations');
      mods.add('members_private');
      mods.add('member_directory_private');
      mods.add('uid_member_links');
      mods.add('member_id_cards');
      mods.add('users');
    } else if (path.startsWith('/admin/designations')) {
      mods.add('designations');
      mods.add('members');
      mods.add('member_id_cards');
    } else if (path.startsWith('/admin/id-cards')) {
      mods.add('members');
      mods.add('members_private');
      mods.add('member_directory_private');
      mods.add('member_id_cards');
    } else if (path.startsWith('/admin/applications')) {
      mods.add('members');
      mods.add('designations');
      mods.add('users');
      mods.add('members_private');
    } else if (path.startsWith('/admin/registered-users')) {
      mods.add('members');
      mods.add('users');
      mods.add('members_private');
    } else if (path.startsWith('/admin/donations')) {
      mods.add('donations');
      mods.add('expenses');
      mods.add('members');
    } else if (path.startsWith('/admin/expenses')) {
      mods.add('donations');
      mods.add('expenses');
    } else if (path.startsWith('/admin/payments')) {
      mods.add('payment_accounts');
    } else if (path.startsWith('/admin/blood')) {
      mods.add('blood_requests');
      mods.add('members');
      mods.add('application_actions');
      mods.add('application_internal_notes');
    } else if (path.startsWith('/admin/events')) {
      mods.add('events');
      mods.add('event_proposals');
      mods.add('members');
      mods.add('gallery');
    } else if (path.startsWith('/admin/notices')) {
      mods.add('announcements');
    } else if (path.startsWith('/admin/gallery')) {
      mods.add('gallery');
      mods.add('events');
    } else if (path.startsWith('/admin/banners')) {
      mods.add('homepage_banners');
    } else if (path.startsWith('/admin/assistance')) {
      mods.add('assistance_applications');
      mods.add('members');
      mods.add('application_actions');
      mods.add('application_internal_notes');
    } else if (path.startsWith('/admin/requests')) {
      mods.add('assistance_applications');
      mods.add('blood_requests');
      mods.add('members');
      mods.add('application_actions');
      mods.add('application_internal_notes');
    } else if (path.startsWith('/admin/reports')) {
      mods.add('members');
      mods.add('donations');
      mods.add('expenses');
      mods.add('events');
      mods.add('blood_requests');
    } else if (path.startsWith('/admin/roles')) {
      mods.add('members');
      mods.add('members_private');
      mods.add('member_directory_private');
      mods.add('users');
    } else if (path.startsWith('/admin/audit-logs')) {
      mods.add('audit_logs');
    }
  }

  return mods;
}
