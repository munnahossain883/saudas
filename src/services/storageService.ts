import { auth } from '../lib/firebase';
import {
  applyPhotoCacheBuster,
  optimizeImageToBlob,
  optimizePortraitThumbnailToBlob,
} from '../utils/imageUtils';
import {
  BackendErrorCategory,
  IMAGE_UPLOAD_PRESETS,
  ImageUploadFolder,
  isPersistentRemoteMediaUrl,
  isValidCloudflareR2MediaKey,
  MAX_LOGO_UPLOAD_BYTES,
  parseStorageUploadErrorDetails,
  StorageErrorCause,
} from '../utils/logic';
import {
  cloudflareR2StorageAdapter,
  R2AdapterError,
  R2UsageSnapshot,
  StorageAdapterHealthResult,
} from './storageAdapter';

export type { R2UsageSnapshot, StorageAdapterHealthResult };

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8MB default cap
const IMAGE_INACTIVITY_TIMEOUT_MS = 25_000;
const VIDEO_INACTIVITY_TIMEOUT_MS = 45_000;

export type ImageUploadStage =
  | 'validating'
  | 'optimizing'
  | 'uploading'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface ImageUploadProgress {
  percent: number;
  stage: ImageUploadStage;
  message: string;
  bytesTransferred?: number;
  totalBytes?: number;
}

export interface UploadedImageResult {
  downloadUrl: string;
  storagePath: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  usage?: R2UsageSnapshot;
}

export interface StorageBucketHealthResult {
  ok: boolean;
  bucket: string;
  endpoint?: string;
  statusCode: number | null;
  blocked?: boolean;
  warning?: boolean;
  maxPercent?: number;
  cause?: StorageErrorCause;
  messageBn: string;
}

export class StorageUploadError extends Error {
  readonly category: BackendErrorCategory;
  readonly causeKind: StorageErrorCause;
  readonly code: string;
  readonly userMessageBn: string;
  readonly serverResponse?: string;

  constructor(
    category: BackendErrorCategory,
    code: string,
    userMessageBn: string,
    causeKind: StorageErrorCause = 'unknown',
    serverResponse?: string
  ) {
    super(userMessageBn);
    this.name = 'StorageUploadError';
    this.category = category;
    this.causeKind = causeKind;
    this.code = code;
    this.userMessageBn = userMessageBn;
    this.serverResponse = serverResponse;
  }
}

export interface UploadController<T> {
  promise: Promise<T>;
  cancel: () => void;
}

function toStorageUploadError(error: unknown, isCancelled = false): StorageUploadError {
  if (error instanceof StorageUploadError) {
    return error;
  }
  const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  if (isCancelled) {
    return new StorageUploadError(
      'cancelled',
      'r2/canceled',
      'আপলোড প্রক্রিয়া বাতিল করা হয়েছে।',
      'cancelled'
    );
  }
  if (error instanceof R2AdapterError) {
    const parsed = parseStorageUploadErrorDetails(
      { code: error.code, status: error.status, message: error.message },
      navOnline
    );
    return new StorageUploadError(
      parsed.category,
      parsed.code,
      parsed.userMessageBn,
      parsed.cause,
      parsed.serverResponse
    );
  }
  const parsed = parseStorageUploadErrorDetails(error, navOnline);
  return new StorageUploadError(
    parsed.category,
    parsed.code,
    parsed.userMessageBn,
    parsed.cause,
    parsed.serverResponse
  );
}

export function resolveFolderMaxUploadBytes(folder: ImageUploadFolder, overrideMaxBytes?: number): number {
  if (typeof overrideMaxBytes === 'number' && Number.isFinite(overrideMaxBytes) && overrideMaxBytes > 0) {
    return overrideMaxBytes;
  }
  return folder === 'logos' ? MAX_LOGO_UPLOAD_BYTES : MAX_UPLOAD_BYTES;
}

export function validateImageFile(
  file: File,
  maxUploadBytes = MAX_UPLOAD_BYTES
): { valid: boolean; error?: string } {
  const mimeOk = file.type ? ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase()) : false;
  const extOk = ALLOWED_EXTENSIONS.test(file.name || '');

  if (!mimeOk && !extOk) {
    return {
      valid: false,
      error: 'অনুগ্রহ করে শুধুমাত্র JPG, JPEG, PNG অথবা WebP ফরম্যাটের ছবি আপলোড করুন।',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'নির্বাচিত ফাইলটি খালি বা ত্রুটিপূর্ণ। অনুগ্রহ করে সঠিক ছবি নির্বাচন করুন।',
    };
  }
  if (file.size > maxUploadBytes) {
    const maxMb = Math.max(1, Math.round((maxUploadBytes / (1024 * 1024)) * 10) / 10);
    return {
      valid: false,
      error:
        maxMb === 5
          ? 'ছবির আকার সর্বোচ্চ ৫ মেগাবাইট (5MB) হতে পারবে।'
          : maxMb === 8
          ? 'ছবির আকার সর্বোচ্চ ৮ মেগাবাইট (8MB) হতে পারবে।'
          : `ছবির আকার সর্বোচ্চ ${maxMb}MB হতে পারবে।`,
    };
  }
  return { valid: true };
}

/**
 * Probes Cloudflare R2 Worker & Bucket health without mutating any data or requiring paid plans.
 */
export async function checkStorageBucketHealth(timeoutMs = 7000): Promise<StorageBucketHealthResult> {
  const res = await cloudflareR2StorageAdapter.checkHealth(timeoutMs);
  return {
    ok: res.ok,
    bucket: res.endpoint || 'saudas-media-prod',
    endpoint: res.endpoint,
    statusCode: res.statusCode,
    blocked: res.blocked,
    warning: res.warning,
    maxPercent: res.maxPercent,
    cause: res.ok
      ? undefined
      : !res.endpoint
      ? 'unconfigured'
      : res.blocked
      ? 'quota_exceeded'
      : 'cors_or_network',
    messageBn: res.messageBn,
  };
}

export async function fetchR2UsageStatus(timeoutMs = 7000): Promise<R2UsageSnapshot | null> {
  return cloudflareR2StorageAdapter.getUsage(timeoutMs);
}

/**
 * Safely deletes an old unused R2 media object AFTER Firestore has confirmed saving the replacement URL.
 * Never deletes non-R2 external/legacy URLs or paths, and never throws to avoid interrupting saved UI flows.
 */
export async function deleteReplacedMediaKey(
  oldStoragePath?: string | null
): Promise<{ deleted: boolean; usage?: R2UsageSnapshot }> {
  const cleanKey = (oldStoragePath || '').trim().replace(/^\/+/, '');
  if (!cleanKey || !isValidCloudflareR2MediaKey(cleanKey) || !cloudflareR2StorageAdapter.isConfigured()) {
    return { deleted: false };
  }
  try {
    return await cloudflareR2StorageAdapter.deleteMedia(cleanKey);
  } catch {
    return { deleted: false };
  }
}

/**
 * Uploads optimized images (`canvas.toBlob` WebP/PNG/JPEG) through Cloudflare R2 Storage Adapter
 * authenticated by Firebase Auth ID Token, with live upload percentage progress, cancel support,
 * inactivity watchdog, and zero Firebase Cloud Storage SDK dependency.
 */
export function createResumableImageUpload(options: {
  file: File;
  folder: ImageUploadFolder;
  maxDimension?: number;
  quality?: number;
  targetMaxBytes?: number;
  maxFileSizeBytes?: number;
  onProgress?: (progress: ImageUploadProgress) => void;
  onThumbnailUrl?: (thumbUrl: string) => void;
  onUploadComplete?: (result: UploadedImageResult) => void;
}): UploadController<string> {
  const {
    file,
    folder,
    maxDimension,
    quality,
    targetMaxBytes,
    maxFileSizeBytes,
    onProgress,
    onThumbnailUrl,
    onUploadComplete,
  } = options;
  const preset = IMAGE_UPLOAD_PRESETS[folder] || IMAGE_UPLOAD_PRESETS.gallery;
  const effectiveMaxBytes = resolveFolderMaxUploadBytes(folder, maxFileSizeBytes);

  let cancelled = false;
  let abortMain: (() => void) | null = null;
  let abortThumb: (() => void) | null = null;
  let rejectFn: ((err: StorageUploadError) => void) | null = null;

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    onProgress?.({
      percent: 0,
      stage: 'cancelled',
      message: 'আপলোড প্রক্রিয়া বাতিল করা হয়েছে।',
    });
    if (abortMain || abortThumb) {
      try {
        abortMain?.();
      } catch {
        // Ignore abort errors
      }
      try {
        abortThumb?.();
      } catch {
        // Ignore abort errors
      }
    } else if (rejectFn) {
      rejectFn(toStorageUploadError(null, true));
    }
  };

  const promise = new Promise<string>((resolve, reject) => {
    rejectFn = (err) => reject(err);

    (async () => {
      let resolvedPath = '';
      try {
        onProgress?.({
          percent: 5,
          stage: 'validating',
          message: 'ছবির ফরম্যাট ও আকার যাচাই হচ্ছে...',
        });

        if (!cloudflareR2StorageAdapter.isConfigured()) {
          throw new StorageUploadError(
            'config',
            'r2/unconfigured',
            'Cloudflare R2 Upload Worker URL (VITE_R2_WORKER_URL) এখনো সেট করা হয়নি। পরিবেশ সেটিংসে Worker URL যুক্ত করুন।',
            'unconfigured'
          );
        }

        if (!auth.currentUser) {
          throw new StorageUploadError(
            'unauthenticated',
            'r2/unauthenticated',
            'ছবি আপলোড করতে অনুমোদিত এডমিন অ্যাকাউন্টে লগইন থাকতে হবে।',
            'unauthenticated'
          );
        }

        const check = validateImageFile(file, effectiveMaxBytes);
        if (!check.valid) {
          throw new StorageUploadError(
            'storage_upload',
            'r2/invalid-file',
            check.error || 'অবৈধ ছবি ফাইল।',
            'invalid_file'
          );
        }

        if (cancelled) {
          throw toStorageUploadError(null, true);
        }

        onProgress?.({
          percent: 12,
          stage: 'optimizing',
          message: 'ছবি দ্রুত আপলোডের জন্য অপটিমাইজ হচ্ছে...',
        });

        const optimized = await optimizeImageToBlob(
          file,
          maxDimension ?? preset.maxDimension,
          quality ?? preset.quality,
          targetMaxBytes ?? preset.targetMaxBytes,
          folder === 'logos'
        );

        if (cancelled) {
          throw toStorageUploadError(null, true);
        }

        const uidPrefix = auth.currentUser?.uid ? `${auth.currentUser.uid}_` : '';
        const baseName =
          file.name
            .replace(/\.[^.]+$/, '')
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .slice(0, 50) || 'photo';
        const uploadVersion = String(Date.now());
        const fileName = `${uidPrefix}${uploadVersion}_${baseName}.${optimized.extension}`;
        resolvedPath = `${folder}/${fileName}`;

        onProgress?.({
          percent: 20,
          stage: 'uploading',
          message: 'Cloudflare R2 স্টোরেজে আপলোড শুরু হচ্ছে...',
          bytesTransferred: 0,
          totalBytes: optimized.sizeBytes,
        });

        const uploadThumbnailPromise =
          folder === 'profiles' && onThumbnailUrl
            ? (async () => {
                try {
                  const thumb = await optimizePortraitThumbnailToBlob(file, 192, 0.82, 35 * 1024);
                  if (cancelled) return;
                  const thumbFileName = `${uidPrefix}${uploadVersion}_thumb_${baseName}.${thumb.extension}`;
                  const thumbRes = await cloudflareR2StorageAdapter.uploadMedia({
                    blob: thumb.blob,
                    fileName: thumbFileName,
                    folder: 'profiles',
                    inactivityTimeoutMs: IMAGE_INACTIVITY_TIMEOUT_MS,
                    onXhrCreated: (abortFn) => {
                      abortThumb = abortFn;
                    },
                  });
                  abortThumb = null;
                  if (cancelled) return;
                  const thumbUrl = applyPhotoCacheBuster(thumbRes.downloadUrl, uploadVersion);
                  if (isPersistentRemoteMediaUrl(thumbUrl)) {
                    onThumbnailUrl(thumbUrl);
                  }
                } catch {
                  abortThumb = null;
                  // Thumbnail generation/upload is best-effort and must never fail primary upload
                }
              })()
            : Promise.resolve();

        const adapterResult = await cloudflareR2StorageAdapter.uploadMedia({
          blob: optimized.blob,
          fileName,
          folder,
          inactivityTimeoutMs: IMAGE_INACTIVITY_TIMEOUT_MS,
          onXhrCreated: (abortFn) => {
            abortMain = abortFn;
          },
          onByteProgress: (loaded, total) => {
            if (total > 0) {
              const pct = 20 + Math.round((loaded / total) * 75);
              onProgress?.({
                percent: Math.min(95, pct),
                stage: 'uploading',
                message: 'Cloudflare R2 স্টোরেজে আপলোড হচ্ছে...',
                bytesTransferred: loaded,
                totalBytes: total,
              });
            }
          },
        });
        abortMain = null;
        resolvedPath = adapterResult.storagePath;

        if (cancelled) {
          throw toStorageUploadError(null, true);
        }

        const finalUrl = applyPhotoCacheBuster(adapterResult.downloadUrl, uploadVersion);
        if (!isPersistentRemoteMediaUrl(finalUrl)) {
          throw new StorageUploadError(
            'storage_upload',
            'storage/invalid-url',
            'স্টোরেজ থেকে বৈধ ছবির লিংক পাওয়া যায়নি।',
            'invalid_url'
          );
        }

        await uploadThumbnailPromise;

        const uploadMeta: UploadedImageResult = {
          downloadUrl: finalUrl,
          storagePath: adapterResult.storagePath,
          fileName: adapterResult.fileName,
          contentType: adapterResult.contentType || optimized.contentType,
          sizeBytes: adapterResult.sizeBytes || optimized.sizeBytes,
          uploadedAt: uploadVersion,
          usage: adapterResult.usage,
        };
        onUploadComplete?.(uploadMeta);

        onProgress?.({
          percent: 100,
          stage: 'completed',
          message: 'আপনার ছবি সফলভাবে আপলোড হয়েছে।',
          bytesTransferred: uploadMeta.sizeBytes,
          totalBytes: uploadMeta.sizeBytes,
        });
        resolve(finalUrl);
      } catch (err) {
        abortMain = null;
        abortThumb = null;
        const mapped = toStorageUploadError(err, cancelled);
        if (!cancelled) {
          console.error('[SAUDAS:R2UploadError]', {
            folder,
            storagePath: resolvedPath,
            workerUrl: cloudflareR2StorageAdapter.getBaseUrl(),
            code: mapped.code,
            cause: mapped.causeKind,
          });
        }
        onProgress?.({
          percent: 0,
          stage: cancelled ? 'cancelled' : 'error',
          message: mapped.userMessageBn,
        });
        reject(mapped);
      }
    })();
  });

  return { promise, cancel };
}

/**
 * Convenience wrapper for sequential callers using `createResumableImageUpload`.
 */
export async function processAndUploadImage(
  file: File,
  folder: ImageUploadFolder,
  maxDimension?: number,
  onProgress?: (progress: ImageUploadProgress) => void
): Promise<string> {
  const { promise } = createResumableImageUpload({
    file,
    folder,
    maxDimension,
    onProgress,
  });
  return promise;
}

const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ALLOWED_VIDEO_EXTENSIONS = /\.(mp4|webm|mov)$/i;
const MAX_VIDEO_UPLOAD_BYTES = 25 * 1024 * 1024; // 25MB

export function validateVideoFile(file: File): { valid: boolean; error?: string } {
  const mimeOk = file.type ? ALLOWED_VIDEO_TYPES.has(file.type.toLowerCase()) : false;
  const extOk = ALLOWED_VIDEO_EXTENSIONS.test(file.name || '');

  if (!mimeOk && !extOk) {
    return {
      valid: false,
      error: 'অনুগ্রহ করে MP4 অথবা WebM ফরম্যাটের ভিডিও আপলোড করুন।',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'নির্বাচিত ভিডিও ফাইলটি খালি বা ত্রুটিপূর্ণ।',
    };
  }
  if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
    return {
      valid: false,
      error: 'ভিডিওর আকার সর্বোচ্চ ২৫ মেগাবাইট (25MB) হতে পারবে। বড় ভিডিওর জন্য YouTube লিংক ব্যবহার করুন।',
    };
  }
  return { valid: true };
}

export function createResumableVideoUpload(options: {
  file: File;
  onProgress?: (progress: ImageUploadProgress) => void;
}): UploadController<string> {
  const { file, onProgress } = options;
  let cancelled = false;
  let abortFn: (() => void) | null = null;
  let rejectFn: ((err: StorageUploadError) => void) | null = null;

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    onProgress?.({
      percent: 0,
      stage: 'cancelled',
      message: 'ভিডিও আপলোড বাতিল করা হয়েছে।',
    });
    if (abortFn) {
      try {
        abortFn();
      } catch {
        // Ignore abort error
      }
    } else if (rejectFn) {
      rejectFn(toStorageUploadError(null, true));
    }
  };

  const promise = new Promise<string>((resolve, reject) => {
    rejectFn = (err) => reject(err);

    (async () => {
      try {
        onProgress?.({
          percent: 8,
          stage: 'validating',
          message: 'ভিডিও ফরম্যাট ও আকার যাচাই হচ্ছে...',
        });

        if (!cloudflareR2StorageAdapter.isConfigured()) {
          throw new StorageUploadError(
            'config',
            'r2/unconfigured',
            'Cloudflare R2 Upload Worker URL (VITE_R2_WORKER_URL) এখনো সেট করা হয়নি।',
            'unconfigured'
          );
        }

        if (!auth.currentUser) {
          throw new StorageUploadError(
            'unauthenticated',
            'r2/unauthenticated',
            'ভিডিও আপলোড করতে অনুমোদিত এডমিন অ্যাকাউন্টে লগইন থাকতে হবে।',
            'unauthenticated'
          );
        }

        const check = validateVideoFile(file);
        if (!check.valid) {
          throw new StorageUploadError(
            'storage_upload',
            'r2/invalid-file',
            check.error || 'অবৈধ ভিডিও ফাইল।',
            'invalid_file'
          );
        }
        if (cancelled) {
          throw toStorageUploadError(null, true);
        }

        const uidPrefix = auth.currentUser?.uid ? `${auth.currentUser.uid}_` : '';
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60) || 'video.mp4';
        const uploadVersion = String(Date.now());

        onProgress?.({
          percent: 15,
          stage: 'uploading',
          message: 'ভিডিও Cloudflare R2 স্টোরেজে আপলোড হচ্ছে...',
          bytesTransferred: 0,
          totalBytes: file.size,
        });

        const adapterResult = await cloudflareR2StorageAdapter.uploadMedia({
          blob: file,
          fileName: `${uidPrefix}${uploadVersion}_${cleanName}`,
          folder: 'gallery_videos',
          inactivityTimeoutMs: VIDEO_INACTIVITY_TIMEOUT_MS,
          onXhrCreated: (fn) => {
            abortFn = fn;
          },
          onByteProgress: (loaded, total) => {
            if (total > 0) {
              const pct = 15 + Math.round((loaded / total) * 80);
              onProgress?.({
                percent: Math.min(95, pct),
                stage: 'uploading',
                message: 'ভিডিও Cloudflare R2 স্টোরেজে আপলোড হচ্ছে...',
                bytesTransferred: loaded,
                totalBytes: total,
              });
            }
          },
        });
        abortFn = null;

        onProgress?.({
          percent: 100,
          stage: 'completed',
          message: 'ভিডিও সফলভাবে আপলোড হয়েছে',
          bytesTransferred: file.size,
          totalBytes: file.size,
        });
        resolve(adapterResult.downloadUrl);
      } catch (err) {
        abortFn = null;
        const mapped = toStorageUploadError(err, cancelled);
        onProgress?.({
          percent: 0,
          stage: cancelled ? 'cancelled' : 'error',
          message: mapped.userMessageBn,
        });
        reject(mapped);
      }
    })();
  });

  return { promise, cancel };
}

export async function processAndUploadVideo(
  file: File,
  onProgress?: (progress: ImageUploadProgress) => void
): Promise<string> {
  const { promise } = createResumableVideoUpload({ file, onProgress });
  return promise;
}
