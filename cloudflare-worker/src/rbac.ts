import { VerifiedFirebaseToken } from './firebaseAuth';

export type MediaFolder =
  | 'logos'
  | 'profiles'
  | 'banners'
  | 'events'
  | 'gallery'
  | 'gallery_videos'
  | 'notices'
  | 'receipts'
  | 'assistance'
  | 'chat';

export const ALLOWED_MEDIA_FOLDERS = new Set<MediaFolder>([
  'logos',
  'profiles',
  'banners',
  'events',
  'gallery',
  'gallery_videos',
  'notices',
  'receipts',
  'assistance',
  'chat',
]);

const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  super_admin: ['*'],
  administrator: [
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
  member_admin: [
    'members.view',
    'members.edit',
    'designations.manage',
    'applications.view',
    'applications.review',
    'id_cards.view',
    'id_cards.manage',
  ],
  finance_admin: ['donations.view', 'donations.verify', 'expenses.manage', 'reports.view'],
  blood_coordinator: ['blood.manage', 'events.create'],
  content_admin: ['events.create', 'events.edit', 'events.delete', 'gallery.manage', 'banner.manage'],
  communication_admin: ['notices.manage', 'events.create', 'gallery.manage', 'banner.manage'],
  messenger_moderator: ['messenger.moderate', 'notices.manage'],
  id_card_admin: ['id_cards.view', 'id_cards.manage', 'members.view'],
  application_review_admin: ['applications.view', 'applications.review'],
};

const FOLDER_REQUIRED_PERMISSIONS: Record<MediaFolder, string[]> = {
  logos: ['settings.manage'],
  banners: ['banner.manage', 'gallery.manage'],
  events: ['events.create', 'events.edit'],
  gallery: ['gallery.manage'],
  gallery_videos: ['gallery.manage'],
  notices: ['notices.manage'],
  receipts: ['expenses.manage', 'donations.verify'],
  profiles: ['members.edit', 'applications.review', 'id_cards.manage'],
  assistance: ['assistance.manage', 'blood.manage'],
  chat: ['messenger.moderate'],
};

interface FirestoreValue {
  stringValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
  integerValue?: string;
  doubleValue?: number;
  arrayValue?: { values?: FirestoreValue[] };
}

interface FirestoreDocResponse {
  fields?: Record<string, FirestoreValue>;
}

function getStringField(fields: Record<string, FirestoreValue>, key: string): string {
  const val = fields[key]?.stringValue;
  return typeof val === 'string' ? val.trim() : '';
}

function getStringArrayField(fields: Record<string, FirestoreValue>, key: string): string[] {
  const values = fields[key]?.arrayValue?.values;
  if (!Array.isArray(values)) return [];
  return values
    .map((v) => (typeof v.stringValue === 'string' ? v.stringValue.trim() : ''))
    .filter(Boolean);
}

function getTimestampMs(fields: Record<string, FirestoreValue>, key: string): number | null {
  const ts = fields[key]?.timestampValue;
  if (!ts) return null;
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : null;
}

export interface AdminAuthorizationResult {
  authorized: boolean;
  isSuperAdmin: boolean;
  adminRole: string;
  permissions: string[];
  reason?: string;
}

async function fetchFirestoreDocument(
  projectId: string,
  databaseId: string,
  docPath: string,
  idToken: string
): Promise<FirestoreDocResponse | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/${docPath}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (res.status === 404 || res.status === 403) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`Firestore RBAC lookup failed (${res.status})`);
  }
  return (await res.json()) as FirestoreDocResponse;
}

export async function authorizeAdminForFolder(params: {
  user: VerifiedFirebaseToken;
  idToken: string;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  bootstrapSuperAdminEmail: string;
  folder: MediaFolder | null; // null checks general active admin access (e.g. /api/media/usage)
}): Promise<AdminAuthorizationResult> {
  const { user, idToken, firebaseProjectId, firestoreDatabaseId, bootstrapSuperAdminEmail, folder } = params;

  const normalizedBootstrapEmail = bootstrapSuperAdminEmail.trim().toLowerCase();
  if (user.emailVerified && normalizedBootstrapEmail && user.email === normalizedBootstrapEmail) {
    return {
      authorized: true,
      isSuperAdmin: true,
      adminRole: 'super_admin',
      permissions: ['*'],
    };
  }

  // Also check custom Firebase Auth claims if configured
  if (user.claims.admin === true || user.claims.role === 'super_admin') {
    return {
      authorized: true,
      isSuperAdmin: user.claims.role === 'super_admin',
      adminRole: typeof user.claims.role === 'string' ? user.claims.role : 'super_admin',
      permissions: ['*'],
    };
  }

  const adminDoc = await fetchFirestoreDocument(
    firebaseProjectId,
    firestoreDatabaseId,
    `admins/${encodeURIComponent(user.uid)}`,
    idToken
  );

  if (!adminDoc?.fields) {
    return {
      authorized: false,
      isSuperAdmin: false,
      adminRole: '',
      permissions: [],
      reason: 'আপনার অ্যাকাউন্টে অনুমোদিত এডমিন দায়িত্ব পাওয়া যায়নি।',
    };
  }

  const fields = adminDoc.fields;
  const status = getStringField(fields, 'status') || 'active';
  if (status !== 'active') {
    return {
      authorized: false,
      isSuperAdmin: false,
      adminRole: '',
      permissions: [],
      reason: 'আপনার প্রশাসনিক দায়িত্ব বর্তমানে সক্রিয় নয়।',
    };
  }

  const nowMs = Date.now();
  const startMs = getTimestampMs(fields, 'startAtTs');
  const expiresMs = getTimestampMs(fields, 'expiresAtTs');
  if (startMs !== null && nowMs < startMs) {
    return {
      authorized: false,
      isSuperAdmin: false,
      adminRole: '',
      permissions: [],
      reason: 'আপনার প্রশাসনিক দায়িত্বের কার্যকর সময় এখনো শুরু হয়নি।',
    };
  }
  if (expiresMs !== null && nowMs > expiresMs) {
    return {
      authorized: false,
      isSuperAdmin: false,
      adminRole: '',
      permissions: [],
      reason: 'আপনার প্রশাসনিক দায়িত্বের মেয়াদ শেষ হয়ে গেছে।',
    };
  }

  const adminRole = getStringField(fields, 'adminRole');
  const assignedRoles = getStringArrayField(fields, 'assignedRoles');
  const explicitPermissions = getStringArrayField(fields, 'permissions');

  if (adminRole === 'super_admin' || assignedRoles.includes('role_super_admin')) {
    return {
      authorized: true,
      isSuperAdmin: true,
      adminRole: 'super_admin',
      permissions: ['*'],
    };
  }

  const effectivePerms = new Set<string>(explicitPermissions);
  for (const fallbackPerm of ROLE_DEFAULT_PERMISSIONS[adminRole] || []) {
    effectivePerms.add(fallbackPerm);
  }

  // Merge custom admin_roles/{roleId} permissions if assignedRoles has custom entries
  for (const roleId of assignedRoles.slice(0, 8)) {
    const roleDoc = await fetchFirestoreDocument(
      firebaseProjectId,
      firestoreDatabaseId,
      `admin_roles/${encodeURIComponent(roleId)}`,
      idToken
    );
    if (roleDoc?.fields) {
      const roleSlug = getStringField(roleDoc.fields, 'slug');
      if (roleSlug === 'super_admin') {
        return {
          authorized: true,
          isSuperAdmin: true,
          adminRole: 'super_admin',
          permissions: ['*'],
        };
      }
      for (const perm of getStringArrayField(roleDoc.fields, 'defaultPermissions')) {
        effectivePerms.add(perm);
      }
    }
  }

  if (!folder) {
    return {
      authorized: true,
      isSuperAdmin: false,
      adminRole,
      permissions: Array.from(effectivePerms),
    };
  }

  const requiredPerms = FOLDER_REQUIRED_PERMISSIONS[folder] || [];
  const hasMatch =
    effectivePerms.has('*') || requiredPerms.some((perm) => effectivePerms.has(perm));

  if (!hasMatch) {
    return {
      authorized: false,
      isSuperAdmin: false,
      adminRole,
      permissions: Array.from(effectivePerms),
      reason: `"${folder}" ফোল্ডারে ফাইল আপলোড বা পরিবর্তনের অনুমতি আপনার নেই।`,
    };
  }

  return {
    authorized: true,
    isSuperAdmin: false,
    adminRole,
    permissions: Array.from(effectivePerms),
  };
}
