import { verifyFirebaseIdToken } from './firebaseAuth';
import { ALLOWED_MEDIA_FOLDERS, authorizeAdminForFolder, MediaFolder } from './rbac';
import { buildUsageSnapshot, readUsageLedger, writeUsageLedger } from './usageGuard';

export interface Env {
  SAUDAS_MEDIA_BUCKET: R2Bucket;
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
  BOOTSTRAP_SUPER_ADMIN_EMAIL: string;
  ALLOWED_ORIGINS: string;
  ALLOW_AI_STUDIO_PREVIEW_ORIGINS?: string;
  R2_PUBLIC_BASE_URL?: string;
  FREE_TIER_MAX_STORAGE_BYTES?: string;
  FREE_TIER_MAX_CLASS_A?: string;
  FREE_TIER_MAX_CLASS_B?: string;
  FREE_TIER_WARN_PERCENT?: string;
}

const DEFAULT_MAX_SAFE_BYTES = 9_126_805_504; // 8.5 GiB (strictly under 10 GB R2 Free limit)
const DEFAULT_MAX_CLASS_A = 850_000; // Strictly under 1,000,000 monthly free Class A ops
const DEFAULT_MAX_CLASS_B = 8_500_000; // Strictly under 10,000,000 monthly free Class B ops
const DEFAULT_WARN_PERCENT = 75;

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

function getCaps(env: Env) {
  return {
    maxSafeStorageBytes: Number(env.FREE_TIER_MAX_STORAGE_BYTES || DEFAULT_MAX_SAFE_BYTES) || DEFAULT_MAX_SAFE_BYTES,
    maxSafeClassA: Number(env.FREE_TIER_MAX_CLASS_A || DEFAULT_MAX_CLASS_A) || DEFAULT_MAX_CLASS_A,
    maxSafeClassB: Number(env.FREE_TIER_MAX_CLASS_B || DEFAULT_MAX_CLASS_B) || DEFAULT_MAX_CLASS_B,
    warnThresholdPercent: Number(env.FREE_TIER_WARN_PERCENT || DEFAULT_WARN_PERCENT) || DEFAULT_WARN_PERCENT,
  };
}

function isOriginAllowed(origin: string | null, env: Env): string | null {
  if (!origin) return null;
  const trimmed = origin.trim().replace(/\/+$/, '');
  const allowlist = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (allowlist.includes(trimmed)) {
    return trimmed;
  }

  if (
    env.ALLOW_AI_STUDIO_PREVIEW_ORIGINS === 'true' &&
    /^https:\/\/ais-(dev|pre)-[a-z0-9-]+-[a-z0-9.-]+\.run\.app$/i.test(trimmed)
  ) {
    return trimmed;
  }

  return null;
}

function corsHeaders(allowedOrigin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

function jsonResponse(
  data: Record<string, unknown>,
  status: number,
  allowedOrigin: string | null
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(allowedOrigin),
    },
  });
}

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function sanitizeBaseName(name: string): string {
  return (
    name
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 50) || 'media'
  );
}

function detectExtensionAndValidateMagic(
  bytes: Uint8Array,
  declaredMime: string,
  folder: MediaFolder
): { valid: boolean; ext: string; normalizedMime: string; errorBn?: string } {
  const mime = declaredMime.toLowerCase().trim();

  if (folder === 'gallery_videos') {
    if (!ALLOWED_VIDEO_MIMES.has(mime)) {
      return {
        valid: false,
        ext: '',
        normalizedMime: '',
        errorBn: 'অনুগ্রহ করে MP4 অথবা WebM ফরম্যাটের ভিডিও আপলোড করুন।',
      };
    }
    const isWebm =
      bytes.length >= 4 &&
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3;
    const isMp4OrMov =
      bytes.length >= 8 &&
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70;

    if (!isWebm && !isMp4OrMov) {
      return {
        valid: false,
        ext: '',
        normalizedMime: '',
        errorBn: 'ভিডিও ফাইলের হেডার অবৈধ বা ক্ষতিগ্রস্ত।',
      };
    }
    return {
      valid: true,
      ext: isWebm ? 'webm' : 'mp4',
      normalizedMime: isWebm ? 'video/webm' : 'video/mp4',
    };
  }

  if (!ALLOWED_IMAGE_MIMES.has(mime)) {
    return {
      valid: false,
      ext: '',
      normalizedMime: '',
      errorBn: 'অনুগ্রহ করে শুধুমাত্র JPG, JPEG, PNG অথবা WebP ফরম্যাটের ছবি আপলোড করুন।',
    };
  }

  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;

  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  if (!isPng && !isJpeg && !isWebp) {
    return {
      valid: false,
      ext: '',
      normalizedMime: '',
      errorBn: 'আপলোডকৃত ফাইলের অভ্যন্তরীণ ইমেজ ফরম্যাট সঠিক নয় (সঠিক PNG/JPG/WebP প্রয়োজন)।',
    };
  }

  return {
    valid: true,
    ext: isPng ? 'png' : isWebp ? 'webp' : 'jpg',
    normalizedMime: isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg',
  };
}

function isValidMediaStorageKey(key: string): { valid: boolean; folder?: MediaFolder } {
  const clean = key.trim().replace(/^\/+/, '');
  if (!clean || clean.includes('..') || clean.startsWith('_system/')) {
    return { valid: false };
  }
  const parts = clean.split('/');
  if (parts.length !== 2) {
    return { valid: false };
  }
  const [folderRaw, fileName] = parts;
  if (!ALLOWED_MEDIA_FOLDERS.has(folderRaw as MediaFolder)) {
    return { valid: false };
  }
  if (!/^[a-zA-Z0-9._-]{4,180}$/.test(fileName)) {
    return { valid: false };
  }
  return { valid: true, folder: folderRaw as MediaFolder };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const allowedOrigin = isOriginAllowed(origin, env);

    // 1. Strict Preflight CORS for API routes
    if (request.method === 'OPTIONS') {
      if (origin && !allowedOrigin) {
        return new Response('Forbidden Origin', { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: corsHeaders(allowedOrigin),
      });
    }

    // Reject cross-origin API calls from untrusted origins
    if (url.pathname.startsWith('/api/') && origin && !allowedOrigin) {
      return jsonResponse(
        {
          ok: false,
          code: 'r2/forbidden-origin',
          messageBn: 'অননুমোদিত ডোমেইন থেকে API অনুরোধ গ্রহণযোগ্য নয়।',
        },
        403,
        null
      );
    }

    // 2. Public Read Endpoint: GET/HEAD /media/<folder>/<fileName>
    if (url.pathname.startsWith('/media/') && (request.method === 'GET' || request.method === 'HEAD')) {
      const storageKey = decodeURIComponent(url.pathname.slice('/media/'.length));
      const keyCheck = isValidMediaStorageKey(storageKey);
      if (!keyCheck.valid) {
        return new Response('Not Found', { status: 404 });
      }

      const object = await env.SAUDAS_MEDIA_BUCKET.get(storageKey);
      if (!object) {
        return new Response('Not Found', { status: 404 });
      }

      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set('etag', object.httpEtag);
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
      headers.set('X-Content-Type-Options', 'nosniff');

      return new Response(request.method === 'HEAD' ? null : object.body, {
        status: 200,
        headers,
      });
    }

    const caps = getCaps(env);

    // 3. Health Check Endpoint: GET /api/health
    if (url.pathname === '/api/health' && request.method === 'GET') {
      const ledger = await readUsageLedger(env.SAUDAS_MEDIA_BUCKET);
      const usage = buildUsageSnapshot(ledger, caps);
      return jsonResponse(
        {
          ok: !usage.blocked,
          provider: 'cloudflare_r2',
          bucketBound: Boolean(env.SAUDAS_MEDIA_BUCKET),
          blocked: usage.blocked,
          warning: usage.warning,
          maxPercent: usage.maxPercent,
          messageBn: usage.blocked
            ? usage.blockReasonBn
            : 'Cloudflare R2 মিডিয়া সার্ভার ও বাকেট সক্রিয় রয়েছে।',
        },
        200,
        allowedOrigin
      );
    }

    // All remaining /api/media/* routes require valid Firebase Auth ID Token
    const idToken = extractBearerToken(request);
    if (!idToken) {
      return jsonResponse(
        {
          ok: false,
          code: 'r2/unauthenticated',
          messageBn: 'আপলোড বা পরিবর্তনের জন্য অনুমোদিত Firebase লগইন টোকেন প্রয়োজন।',
        },
        401,
        allowedOrigin
      );
    }

    let verifiedUser;
    try {
      verifiedUser = await verifyFirebaseIdToken(idToken, env.FIREBASE_PROJECT_ID);
    } catch (err) {
      const errCode = err instanceof Error ? err.message : 'auth/invalid-token';
      return jsonResponse(
        {
          ok: false,
          code: errCode === 'auth/token-expired' ? 'r2/token-expired' : 'r2/unauthenticated',
          messageBn:
            errCode === 'auth/token-expired'
              ? 'আপনার লগইন সেশন মেয়াদোত্তীর্ণ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।'
              : 'আপনার পরিচয় টোকেন যাচাই করা যায়নি।',
        },
        401,
        allowedOrigin
      );
    }

    // 4. Admin R2 Usage Endpoint: GET /api/media/usage
    if (url.pathname === '/api/media/usage' && request.method === 'GET') {
      const authz = await authorizeAdminForFolder({
        user: verifiedUser,
        idToken,
        firebaseProjectId: env.FIREBASE_PROJECT_ID,
        firestoreDatabaseId: env.FIRESTORE_DATABASE_ID,
        bootstrapSuperAdminEmail: env.BOOTSTRAP_SUPER_ADMIN_EMAIL,
        folder: null,
      });
      if (!authz.authorized) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/unauthorized',
            messageBn: authz.reason || 'ব্যবহারের তথ্য দেখার অনুমতি আপনার নেই।',
          },
          403,
          allowedOrigin
        );
      }

      const ledger = await readUsageLedger(env.SAUDAS_MEDIA_BUCKET);
      const usage = buildUsageSnapshot(ledger, caps);
      return jsonResponse({ ok: true, usage }, 200, allowedOrigin);
    }

    // 5. Protected Media Upload Endpoint: POST /api/media/upload
    if (url.pathname === '/api/media/upload' && request.method === 'POST') {
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/invalid-payload',
            messageBn: 'ফাইল আপলোড ফরম্যাট সঠিক নয় (multipart/form-data প্রয়োজন)।',
          },
          400,
          allowedOrigin
        );
      }

      const folderRaw = String(formData.get('folder') || '').trim() as MediaFolder;
      if (!ALLOWED_MEDIA_FOLDERS.has(folderRaw)) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/invalid-folder',
            messageBn: 'অননুমোদিত মিডিয়া ফোল্ডার নির্বাচিত হয়েছে।',
          },
          400,
          allowedOrigin
        );
      }

      // Enforce Admin + Folder Permission RBAC
      const authz = await authorizeAdminForFolder({
        user: verifiedUser,
        idToken,
        firebaseProjectId: env.FIREBASE_PROJECT_ID,
        firestoreDatabaseId: env.FIRESTORE_DATABASE_ID,
        bootstrapSuperAdminEmail: env.BOOTSTRAP_SUPER_ADMIN_EMAIL,
        folder: folderRaw,
      });

      if (!authz.authorized) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/unauthorized',
            messageBn:
              authz.reason ||
              'শুধুমাত্র অনুমোদিত সুপার এডমিন ও দায়িত্বপ্রাপ্ত এডমিন ছবি আপলোড করতে পারবেন।',
          },
          403,
          allowedOrigin
        );
      }

      // Enforce Cloudflare R2 Free-Tier Safety Caps BEFORE accepting upload
      const ledger = await readUsageLedger(env.SAUDAS_MEDIA_BUCKET);
      const preCheck = buildUsageSnapshot(ledger, caps);
      if (preCheck.blocked) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/free-tier-limit-reached',
            messageBn:
              preCheck.blockReasonBn ||
              'Cloudflare R2 ফ্রি সীমা অতিক্রম করায় নতুন আপলোড বন্ধ রাখা হয়েছে।',
            usage: preCheck,
          },
          429,
          allowedOrigin
        );
      }

      const fileField = formData.get('file');
      if (!fileField || !(fileField instanceof File)) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/invalid-file',
            messageBn: 'আপলোড করার জন্য কোনো বৈধ ফাইল পাওয়া যায়নি।',
          },
          400,
          allowedOrigin
        );
      }

      const maxBytes =
        folderRaw === 'logos'
          ? MAX_LOGO_BYTES
          : folderRaw === 'gallery_videos'
          ? MAX_VIDEO_BYTES
          : MAX_IMAGE_BYTES;

      if (fileField.size <= 0 || fileField.size > maxBytes) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/file-too-large',
            messageBn:
              folderRaw === 'logos'
                ? 'লোগোর আকার সর্বোচ্চ ৫ মেগাবাইট (5MB) হতে পারবে।'
                : folderRaw === 'gallery_videos'
                ? 'ভিডিওর আকার সর্বোচ্চ ২৫ মেগাবাইট হতে পারবে।'
                : 'ছবির আকার সর্বোচ্চ ৮ মেগাবাইট হতে পারবে।',
          },
          413,
          allowedOrigin
        );
      }

      if (ledger.totalBytesStored + fileField.size > caps.maxSafeStorageBytes) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/free-tier-limit-reached',
            messageBn:
              'এই ফাইলটি আপলোড করলে Cloudflare R2 ফ্রি স্টোরেজ নিরাপত্তা সীমা অতিক্রম করবে। পুরোনো ফাইল মুছে আবার চেষ্টা করুন।',
            usage: preCheck,
          },
          429,
          allowedOrigin
        );
      }

      const arrayBuffer = await fileField.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      const magic = detectExtensionAndValidateMagic(bytes, fileField.type || '', folderRaw);
      if (!magic.valid) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/invalid-file',
            messageBn: magic.errorBn || 'ফাইলের ধরন অনুমোদিত নয়।',
          },
          400,
          allowedOrigin
        );
      }

      const uploadedAt = new Date().toISOString();
      const uniqueSuffix = crypto.randomUUID().split('-')[0];
      const baseName = sanitizeBaseName(fileField.name || 'media');
      const fileName = `${Date.now()}_${uniqueSuffix}_${baseName}.${magic.ext}`;
      const storagePath = `${folderRaw}/${fileName}`;

      await env.SAUDAS_MEDIA_BUCKET.put(storagePath, bytes, {
        httpMetadata: {
          contentType: magic.normalizedMime,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata: {
          uploadedByUid: verifiedUser.uid,
          folder: folderRaw,
          originalName: (fileField.name || '').slice(0, 120),
          uploadedAt,
        },
      });

      const updatedLedger = {
        ...ledger,
        totalBytesStored: ledger.totalBytesStored + bytes.byteLength,
        objectCount: ledger.objectCount + 1,
        classACount: ledger.classACount + 2, // object put + ledger update
      };
      await writeUsageLedger(env.SAUDAS_MEDIA_BUCKET, updatedLedger);
      const usage = buildUsageSnapshot(updatedLedger, caps);

      const publicBase = (env.R2_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
      const downloadUrl = publicBase
        ? `${publicBase}/${storagePath}`
        : `${url.origin}/media/${storagePath}`;

      return jsonResponse(
        {
          ok: true,
          downloadUrl,
          storagePath,
          fileName,
          contentType: magic.normalizedMime,
          sizeBytes: bytes.byteLength,
          uploadedAt,
          usage,
        },
        200,
        allowedOrigin
      );
    }

    // 6. Protected Media Delete Endpoint: DELETE /api/media/delete
    if (url.pathname === '/api/media/delete' && request.method === 'DELETE') {
      let body: { storagePath?: string } = {};
      try {
        body = (await request.json()) as { storagePath?: string };
      } catch {
        // Fallback to query parameter
      }
      const requestedKey = String(body.storagePath || url.searchParams.get('key') || '').trim();
      const keyCheck = isValidMediaStorageKey(requestedKey);
      if (!keyCheck.valid || !keyCheck.folder) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/invalid-key',
            messageBn: 'মুছে ফেলার জন্য বৈধ R2 স্টোরেজ কী পাওয়া যায়নি।',
          },
          400,
          allowedOrigin
        );
      }

      const authz = await authorizeAdminForFolder({
        user: verifiedUser,
        idToken,
        firebaseProjectId: env.FIREBASE_PROJECT_ID,
        firestoreDatabaseId: env.FIRESTORE_DATABASE_ID,
        bootstrapSuperAdminEmail: env.BOOTSTRAP_SUPER_ADMIN_EMAIL,
        folder: keyCheck.folder,
      });
      if (!authz.authorized) {
        return jsonResponse(
          {
            ok: false,
            code: 'r2/unauthorized',
            messageBn: authz.reason || 'পুরোনো ফাইল মুছে ফেলার অনুমতি আপনার নেই।',
          },
          403,
          allowedOrigin
        );
      }

      const cleanKey = requestedKey.replace(/^\/+/, '');
      const headObj = await env.SAUDAS_MEDIA_BUCKET.head(cleanKey);
      if (!headObj) {
        return jsonResponse(
          {
            ok: true,
            deleted: false,
            storagePath: cleanKey,
            messageBn: 'ফাইলটি R2-এ ইতোমধ্যেই অনুপস্থিত।',
          },
          200,
          allowedOrigin
        );
      }

      await env.SAUDAS_MEDIA_BUCKET.delete(cleanKey);
      const ledger = await readUsageLedger(env.SAUDAS_MEDIA_BUCKET);
      const updatedLedger = {
        ...ledger,
        totalBytesStored: Math.max(0, ledger.totalBytesStored - headObj.size),
        objectCount: Math.max(0, ledger.objectCount - 1),
        classACount: ledger.classACount + 1,
      };
      await writeUsageLedger(env.SAUDAS_MEDIA_BUCKET, updatedLedger);

      return jsonResponse(
        {
          ok: true,
          deleted: true,
          storagePath: cleanKey,
          freedBytes: headObj.size,
          usage: buildUsageSnapshot(updatedLedger, caps),
        },
        200,
        allowedOrigin
      );
    }

    return jsonResponse(
      {
        ok: false,
        code: 'r2/not-found',
        messageBn: 'অনুরোধকৃত এন্ডপয়েন্টটি পাওয়া যায়নি।',
      },
      404,
      allowedOrigin
    );
  },
};
