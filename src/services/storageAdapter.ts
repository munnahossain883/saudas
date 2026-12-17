import { auth, firebaseInitStatus } from '../lib/firebase';
import {
  ImageUploadFolder,
  isValidCloudflareR2MediaKey,
  resolveR2WorkerBaseUrl,
} from '../utils/logic';

export type MediaUploadTargetFolder = ImageUploadFolder | 'gallery_videos';

export interface R2UsageSnapshot {
  monthKey: string;
  totalBytesStored: number;
  objectCount: number;
  classACount: number;
  classBCount: number;
  maxSafeStorageBytes: number;
  maxSafeClassA: number;
  maxSafeClassB: number;
  storagePercent: number;
  classAPercent: number;
  classBPercent: number;
  maxPercent: number;
  warnThresholdPercent: number;
  warning: boolean;
  blocked: boolean;
  blockReasonBn?: string;
  updatedAt?: string;
}

export interface StorageAdapterUploadResult {
  downloadUrl: string;
  storagePath: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  usage?: R2UsageSnapshot;
}

export interface StorageAdapterHealthResult {
  ok: boolean;
  provider: 'cloudflare_r2';
  endpoint: string;
  statusCode: number | null;
  blocked?: boolean;
  warning?: boolean;
  maxPercent?: number;
  messageBn: string;
}

export interface StorageAdapterUploadParams {
  blob: Blob;
  fileName: string;
  folder: MediaUploadTargetFolder;
  onByteProgress?: (loaded: number, total: number) => void;
  onXhrCreated?: (abortFn: () => void) => void;
  inactivityTimeoutMs?: number;
}

export interface MediaStorageAdapter {
  readonly provider: 'cloudflare_r2';
  isConfigured(): boolean;
  getBaseUrl(): string;
  checkHealth(timeoutMs?: number): Promise<StorageAdapterHealthResult>;
  getUsage(timeoutMs?: number): Promise<R2UsageSnapshot | null>;
  uploadMedia(params: StorageAdapterUploadParams): Promise<StorageAdapterUploadResult>;
  deleteMedia(storagePath: string): Promise<{ deleted: boolean; usage?: R2UsageSnapshot }>;
}

export class R2AdapterError extends Error {
  readonly code: string;
  readonly status: number | null;
  readonly usage?: R2UsageSnapshot;

  constructor(code: string, message: string, status: number | null = null, usage?: R2UsageSnapshot) {
    super(message);
    this.name = 'R2AdapterError';
    this.code = code;
    this.status = status;
    this.usage = usage;
  }
}

async function getFreshFirebaseIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new R2AdapterError(
      'r2/unauthenticated',
      'ছবি আপলোড বা পরিবর্তনের জন্য অনুমোদিত Firebase অ্যাকাউন্টে লগইন থাকতে হবে।',
      401
    );
  }
  try {
    return await user.getIdToken();
  } catch {
    throw new R2AdapterError(
      'r2/token-expired',
      'আপনার Firebase লগইন টোকেন নবায়ন করা যায়নি। অনুগ্রহ করে পুনরায় লগইন করুন।',
      401
    );
  }
}

function getWorkerBaseUrl(): string {
  const fromInit = resolveR2WorkerBaseUrl(firebaseInitStatus.mediaWorkerUrl);
  if (fromInit) return fromInit;
  const fromEnv = resolveR2WorkerBaseUrl(
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_R2_WORKER_URL
      : ''
  );
  return fromEnv;
}

export const cloudflareR2StorageAdapter: MediaStorageAdapter = {
  provider: 'cloudflare_r2',

  getBaseUrl() {
    return getWorkerBaseUrl();
  },

  isConfigured() {
    return Boolean(getWorkerBaseUrl());
  },

  async checkHealth(timeoutMs = 7000): Promise<StorageAdapterHealthResult> {
    const baseUrl = getWorkerBaseUrl();
    if (!baseUrl) {
      return {
        ok: false,
        provider: 'cloudflare_r2',
        endpoint: '',
        statusCode: null,
        messageBn:
          'Cloudflare R2 Upload Worker URL (VITE_R2_WORKER_URL) কনফিগার করা নেই। Cloudflare Worker ডিপ্লয় করে পরিবেশ ভ্যারিয়েবলে URL সেট করুন।',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(`${baseUrl}/api/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        bucketBound?: boolean;
        blocked?: boolean;
        warning?: boolean;
        maxPercent?: number;
        messageBn?: string;
      };
      if (res.ok && json.ok && json.bucketBound) {
        return {
          ok: true,
          provider: 'cloudflare_r2',
          endpoint: baseUrl,
          statusCode: res.status,
          blocked: Boolean(json.blocked),
          warning: Boolean(json.warning),
          maxPercent: typeof json.maxPercent === 'number' ? json.maxPercent : undefined,
          messageBn: json.messageBn || 'Cloudflare R2 মিডিয়া সার্ভার ও বাকেট সক্রিয় রয়েছে।',
        };
      }
      return {
        ok: false,
        provider: 'cloudflare_r2',
        endpoint: baseUrl,
        statusCode: res.status,
        blocked: Boolean(json.blocked),
        warning: Boolean(json.warning),
        maxPercent: typeof json.maxPercent === 'number' ? json.maxPercent : undefined,
        messageBn:
          json.messageBn ||
          `Cloudflare R2 সার্ভার থেকে ত্রুটি পাওয়া গেছে (HTTP ${res.status})। Worker ও R2 Binding যাচাই করুন।`,
      };
    } catch (err) {
      const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        provider: 'cloudflare_r2',
        endpoint: baseUrl,
        statusCode: null,
        messageBn: !navOnline
          ? 'ইন্টারনেট সংযোগ বিচ্ছিন্ন থাকায় Cloudflare R2 সার্ভার যাচাই করা যায়নি।'
          : isAbort
          ? 'Cloudflare R2 সার্ভার যাচাই করতে সময় বেশি লেগেছে।'
          : 'Cloudflare R2 মিডিয়া Worker-এ সংযোগ করা যায়নি। Worker URL ও CORS সেটিংস যাচাই করুন।',
      };
    } finally {
      clearTimeout(timer);
    }
  },

  async getUsage(timeoutMs = 7000): Promise<R2UsageSnapshot | null> {
    const baseUrl = getWorkerBaseUrl();
    if (!baseUrl || !auth.currentUser) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const idToken = await getFreshFirebaseIdToken();
      const res = await fetch(`${baseUrl}/api/media/usage`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { ok?: boolean; usage?: R2UsageSnapshot };
      return json.ok && json.usage ? json.usage : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  },

  async uploadMedia(params: StorageAdapterUploadParams): Promise<StorageAdapterUploadResult> {
    const {
      blob,
      fileName,
      folder,
      onByteProgress,
      onXhrCreated,
      inactivityTimeoutMs = 25_000,
    } = params;

    const baseUrl = getWorkerBaseUrl();
    if (!baseUrl) {
      throw new R2AdapterError(
        'r2/unconfigured',
        'Cloudflare R2 Upload Worker URL (VITE_R2_WORKER_URL) এখনো সেট করা হয়নি।',
        null
      );
    }

    const idToken = await getFreshFirebaseIdToken();
    const formData = new FormData();
    formData.append('folder', folder);
    formData.append('file', blob, fileName);

    return new Promise<StorageAdapterUploadResult>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let settled = false;
      let stallTimer: ReturnType<typeof setTimeout> | null = null;

      const clearWatchdog = () => {
        if (stallTimer) {
          clearTimeout(stallTimer);
          stallTimer = null;
        }
      };

      const resetWatchdog = () => {
        clearWatchdog();
        stallTimer = setTimeout(() => {
          if (settled) return;
          settled = true;
          try {
            xhr.abort();
          } catch {
            // Ignore abort failure
          }
          reject(
            new R2AdapterError(
              'r2/timeout',
              'আপলোড সময়সীমা অতিক্রম করেছে। নেটওয়ার্ক স্থিতিশীল করে আবার চেষ্টা করুন।',
              408
            )
          );
        }, inactivityTimeoutMs);
      };

      onXhrCreated?.(() => {
        if (settled) return;
        settled = true;
        clearWatchdog();
        try {
          xhr.abort();
        } catch {
          // Ignore abort failure
        }
        reject(new R2AdapterError('r2/canceled', 'আপলোড প্রক্রিয়া বাতিল করা হয়েছে।', 0));
      });

      resetWatchdog();

      xhr.upload.onprogress = (ev) => {
        resetWatchdog();
        if (ev.lengthComputable && ev.total > 0) {
          onByteProgress?.(ev.loaded, ev.total);
        }
      };

      xhr.onerror = () => {
        clearWatchdog();
        if (settled) return;
        settled = true;
        reject(
          new R2AdapterError(
            'r2/worker-unreachable',
            'Cloudflare R2 মিডিয়া সার্ভারের সাথে নেটওয়ার্ক বা CORS সংযোগ ব্যর্থ হয়েছে।',
            0
          )
        );
      };

      xhr.onabort = () => {
        clearWatchdog();
        if (settled) return;
        settled = true;
        reject(new R2AdapterError('r2/canceled', 'আপলোড প্রক্রিয়া বাতিল করা হয়েছে।', 0));
      };

      xhr.onload = () => {
        clearWatchdog();
        if (settled) return;
        settled = true;

        let parsed: {
          ok?: boolean;
          code?: string;
          messageBn?: string;
          downloadUrl?: string;
          storagePath?: string;
          fileName?: string;
          contentType?: string;
          sizeBytes?: number;
          uploadedAt?: string;
          usage?: R2UsageSnapshot;
        } = {};
        try {
          parsed = JSON.parse(xhr.responseText || '{}');
        } catch {
          parsed = {};
        }

        if (xhr.status >= 200 && xhr.status < 300 && parsed.ok && parsed.downloadUrl && parsed.storagePath) {
          resolve({
            downloadUrl: parsed.downloadUrl,
            storagePath: parsed.storagePath,
            fileName: parsed.fileName || fileName,
            contentType: parsed.contentType || blob.type || 'image/webp',
            sizeBytes: Number(parsed.sizeBytes || blob.size),
            uploadedAt: parsed.uploadedAt || new Date().toISOString(),
            usage: parsed.usage,
          });
          return;
        }

        const code =
          parsed.code ||
          (xhr.status === 401
            ? 'r2/unauthenticated'
            : xhr.status === 403
            ? 'r2/unauthorized'
            : xhr.status === 413
            ? 'r2/file-too-large'
            : xhr.status === 429
            ? 'r2/free-tier-limit-reached'
            : `r2/http-${xhr.status || 'error'}`);

        reject(
          new R2AdapterError(
            code,
            parsed.messageBn || 'Cloudflare R2-তে ছবি আপলোড সম্পন্ন হয়নি।',
            xhr.status || null,
            parsed.usage
          )
        );
      };

      xhr.open('POST', `${baseUrl}/api/media/upload`, true);
      xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
      xhr.send(formData);
    });
  },

  async deleteMedia(storagePath: string): Promise<{ deleted: boolean; usage?: R2UsageSnapshot }> {
    const baseUrl = getWorkerBaseUrl();
    if (!baseUrl || !isValidCloudflareR2MediaKey(storagePath)) {
      return { deleted: false };
    }
    const idToken = await getFreshFirebaseIdToken();
    const res = await fetch(`${baseUrl}/api/media/delete`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ storagePath: storagePath.trim().replace(/^\/+/, '') }),
    });
    if (!res.ok) {
      return { deleted: false };
    }
    const json = (await res.json().catch(() => ({}))) as {
      deleted?: boolean;
      usage?: R2UsageSnapshot;
    };
    return { deleted: Boolean(json.deleted), usage: json.usage };
  },
};
