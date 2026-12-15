import { getDownloadURL, ref, uploadBytesResumable, UploadTask } from 'firebase/storage';
import { auth, storage } from '../lib/firebase';
import {
  applyPhotoCacheBuster,
  optimizeImageToBlob,
  optimizePortraitThumbnailToBlob,
} from '../utils/imageUtils';
import {
  BackendErrorCategory,
  classifyErrorCategory,
  getUploadOrWriteErrorMessage,
  IMAGE_UPLOAD_PRESETS,
  ImageUploadFolder,
  isPersistentRemoteMediaUrl,
} from '../utils/logic';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8MB raw input cap (optimized via canvas.toBlob before upload)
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

export class StorageUploadError extends Error {
  readonly category: BackendErrorCategory;
  readonly code: string;
  readonly userMessageBn: string;

  constructor(category: BackendErrorCategory, code: string, userMessageBn: string) {
    super(userMessageBn);
    this.name = 'StorageUploadError';
    this.category = category;
    this.code = code;
    this.userMessageBn = userMessageBn;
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
      'storage/canceled',
      getUploadOrWriteErrorMessage({ code: 'storage/canceled' }, 'upload', navOnline)
    );
  }
  const category = classifyErrorCategory(error, { navigatorOnline: navOnline, isConfigured: true });
  const rawCode =
    typeof (error as { code?: unknown })?.code === 'string'
      ? String((error as { code?: string }).code)
      : `storage/${category}`;
  const messageBn = getUploadOrWriteErrorMessage(error, 'upload', navOnline);
  return new StorageUploadError(category, rawCode, messageBn);
}

export function validateImageFile(file: File): { valid: boolean; error?: string } {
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
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: 'ছবির আকার সর্বোচ্চ ৮ মেগাবাইট (8MB) হতে পারবে।',
    };
  }
  return { valid: true };
}

/**
 * Starts a real resumable Firebase Storage image upload (`canvas.toBlob` WebP/JPEG optimization
 * + `uploadBytesResumable`) with genuine progress callbacks, inactivity watchdog, cancel support,
 * and ZERO Base64 fallback.
 */
export function createResumableImageUpload(options: {
  file: File;
  folder: ImageUploadFolder;
  maxDimension?: number;
  quality?: number;
  targetMaxBytes?: number;
  onProgress?: (progress: ImageUploadProgress) => void;
  onThumbnailUrl?: (thumbUrl: string) => void;
}): UploadController<string> {
  const { file, folder, maxDimension, quality, targetMaxBytes, onProgress, onThumbnailUrl } = options;
  const preset = IMAGE_UPLOAD_PRESETS[folder] || IMAGE_UPLOAD_PRESETS.gallery;

  let cancelled = false;
  let activeTask: UploadTask | null = null;
  let rejectFn: ((err: StorageUploadError) => void) | null = null;

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    onProgress?.({
      percent: 0,
      stage: 'cancelled',
      message: 'আপলোড প্রক্রিয়া বাতিল করা হয়েছে।',
    });
    if (activeTask) {
      try {
        activeTask.cancel();
      } catch {
        // Ignore cancel errors on finished task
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
          percent: 5,
          stage: 'validating',
          message: 'ছবির ফরম্যাট ও আকার যাচাই হচ্ছে...',
        });

        const check = validateImageFile(file);
        if (!check.valid) {
          throw new StorageUploadError('storage_upload', 'storage/invalid-file', check.error || 'অবৈধ ছবি ফাইল।');
        }

        if (cancelled) {
          throw toStorageUploadError(null, true);
        }

        onProgress?.({
          percent: 12,
          stage: 'optimizing',
          message: 'ছবি দ্রুত আপলোডের জন্য WebP/কমপ্যাক্ট ফরম্যাটে অপটিমাইজ হচ্ছে...',
        });

        const optimized = await optimizeImageToBlob(
          file,
          maxDimension ?? preset.maxDimension,
          quality ?? preset.quality,
          targetMaxBytes ?? preset.targetMaxBytes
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
        const storagePath = `${folder}/${uidPrefix}${uploadVersion}_${baseName}.${optimized.extension}`;
        const storageRef = ref(storage, storagePath);

        onProgress?.({
          percent: 18,
          stage: 'uploading',
          message: 'ক্লাউড স্টোরেজে আপলোড শুরু হচ্ছে...',
          bytesTransferred: 0,
          totalBytes: optimized.sizeBytes,
        });

        const uploadThumbnailPromise =
          folder === 'profiles'
            ? (async () => {
                try {
                  const thumb = await optimizePortraitThumbnailToBlob(file, 192, 0.82, 35 * 1024);
                  if (cancelled) return;
                  const thumbPath = `${folder}/${uidPrefix}${uploadVersion}_thumb_${baseName}.${thumb.extension}`;
                  const thumbRef = ref(storage, thumbPath);
                  const thumbSnap = await uploadBytesResumable(thumbRef, thumb.blob, {
                    contentType: thumb.contentType,
                    cacheControl: 'public, max-age=86400',
                  });
                  if (cancelled) return;
                  const rawThumbUrl = await getDownloadURL(thumbSnap.ref);
                  const thumbUrl = applyPhotoCacheBuster(rawThumbUrl, uploadVersion);
                  if (isPersistentRemoteMediaUrl(thumbUrl)) {
                    onThumbnailUrl?.(thumbUrl);
                  }
                } catch {
                  // Thumbnail generation/upload is best-effort and must never fail primary upload
                }
              })()
            : Promise.resolve();

        const downloadUrl = await new Promise<string>((innerResolve, innerReject) => {
          const uploadTask = uploadBytesResumable(storageRef, optimized.blob, {
            contentType: optimized.contentType,
            cacheControl: 'public, max-age=86400',
          });
          activeTask = uploadTask;

          let lastBytes = -1;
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
              try {
                uploadTask.cancel();
              } catch {
                // Ignore
              }
              innerReject(
                new StorageUploadError(
                  'timeout',
                  'storage/retry-limit-exceeded',
                  'আপলোড সংযোগ দীর্ঘক্ষণ থেমে আছে। নেটওয়ার্ক যাচাই করে আবার চেষ্টা করুন।'
                )
              );
            }, IMAGE_INACTIVITY_TIMEOUT_MS);
          };

          resetWatchdog();

          uploadTask.on(
            'state_changed',
            (snapshot) => {
              if (snapshot.bytesTransferred !== lastBytes) {
                lastBytes = snapshot.bytesTransferred;
                resetWatchdog();
              }
              if (snapshot.totalBytes > 0) {
                const pct = 18 + Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 77);
                onProgress?.({
                  percent: Math.min(95, pct),
                  stage: 'uploading',
                  message: 'ক্লাউড স্টোরেজে আপলোড হচ্ছে...',
                  bytesTransferred: snapshot.bytesTransferred,
                  totalBytes: snapshot.totalBytes,
                });
              }
            },
            (error) => {
              clearWatchdog();
              activeTask = null;
              innerReject(toStorageUploadError(error, cancelled));
            },
            async () => {
              clearWatchdog();
              activeTask = null;
              if (cancelled) {
                innerReject(toStorageUploadError(null, true));
                return;
              }
              try {
                const rawUrl = await getDownloadURL(uploadTask.snapshot.ref);
                const finalUrl = applyPhotoCacheBuster(rawUrl, uploadVersion);
                if (!isPersistentRemoteMediaUrl(finalUrl)) {
                  throw new StorageUploadError(
                    'storage_upload',
                    'storage/invalid-url',
                    'স্টোরেজ থেকে বৈধ ছবির লিংক পাওয়া যায়নি।'
                  );
                }
                innerResolve(finalUrl);
              } catch (err) {
                innerReject(toStorageUploadError(err, cancelled));
              }
            }
          );
        });

        await uploadThumbnailPromise;

        onProgress?.({
          percent: 100,
          stage: 'completed',
          message: 'আপনার ছবি সফলভাবে আপলোড হয়েছে',
          bytesTransferred: optimized.sizeBytes,
          totalBytes: optimized.sizeBytes,
        });
        resolve(downloadUrl);
      } catch (err) {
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
  let activeTask: UploadTask | null = null;
  let rejectFn: ((err: StorageUploadError) => void) | null = null;

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    onProgress?.({
      percent: 0,
      stage: 'cancelled',
      message: 'ভিডিও আপলোড বাতিল করা হয়েছে।',
    });
    if (activeTask) {
      try {
        activeTask.cancel();
      } catch {
        // Ignore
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
        const check = validateVideoFile(file);
        if (!check.valid) {
          throw new StorageUploadError('storage_upload', 'storage/invalid-video', check.error || 'অবৈধ ভিডিও ফাইল।');
        }
        if (cancelled) {
          throw toStorageUploadError(null, true);
        }

        const uidPrefix = auth.currentUser?.uid ? `${auth.currentUser.uid}_` : '';
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60) || 'video.mp4';
        const uploadVersion = String(Date.now());
        const storagePath = `gallery_videos/${uidPrefix}${uploadVersion}_${cleanName}`;
        const storageRef = ref(storage, storagePath);

        onProgress?.({
          percent: 15,
          stage: 'uploading',
          message: 'ভিডিও ক্লাউড স্টোরেজে আপলোড হচ্ছে...',
          bytesTransferred: 0,
          totalBytes: file.size,
        });

        const downloadUrl = await new Promise<string>((innerResolve, innerReject) => {
          const uploadTask = uploadBytesResumable(storageRef, file, {
            contentType: file.type || 'video/mp4',
            cacheControl: 'public, max-age=86400',
          });
          activeTask = uploadTask;

          let lastBytes = -1;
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
              try {
                uploadTask.cancel();
              } catch {
                // Ignore
              }
              innerReject(
                new StorageUploadError(
                  'timeout',
                  'storage/retry-limit-exceeded',
                  'ভিডিও আপলোড দীর্ঘক্ষণ থেমে আছে। বড় ভিডিওর ক্ষেত্রে YouTube লিংক ব্যবহার করুন।'
                )
              );
            }, VIDEO_INACTIVITY_TIMEOUT_MS);
          };

          resetWatchdog();

          uploadTask.on(
            'state_changed',
            (snapshot) => {
              if (snapshot.bytesTransferred !== lastBytes) {
                lastBytes = snapshot.bytesTransferred;
                resetWatchdog();
              }
              if (snapshot.totalBytes > 0) {
                const pct = 15 + Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 80);
                onProgress?.({
                  percent: Math.min(95, pct),
                  stage: 'uploading',
                  message: 'ভিডিও ক্লাউড স্টোরেজে আপলোড হচ্ছে...',
                  bytesTransferred: snapshot.bytesTransferred,
                  totalBytes: snapshot.totalBytes,
                });
              }
            },
            (error) => {
              clearWatchdog();
              activeTask = null;
              innerReject(toStorageUploadError(error, cancelled));
            },
            async () => {
              clearWatchdog();
              activeTask = null;
              if (cancelled) {
                innerReject(toStorageUploadError(null, true));
                return;
              }
              try {
                const url = await getDownloadURL(uploadTask.snapshot.ref);
                innerResolve(url);
              } catch (err) {
                innerReject(toStorageUploadError(err, cancelled));
              }
            }
          );
        });

        onProgress?.({
          percent: 100,
          stage: 'completed',
          message: 'ভিডিও সফলভাবে আপলোড হয়েছে',
          bytesTransferred: file.size,
          totalBytes: file.size,
        });
        resolve(downloadUrl);
      } catch (err) {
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
