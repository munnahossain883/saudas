import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  createResumableImageUpload,
  ImageUploadProgress,
  StorageUploadError,
  UploadController,
  UploadedImageResult,
} from '../services/storageService';
import {
  getUploadOrWriteErrorMessage,
  ImageUploadFolder,
  isForbiddenBase64MediaUrl,
  isPersistentRemoteMediaUrl,
  StorageErrorCause,
  toBengaliNumber,
} from '../utils/logic';

export interface ImageUploadFieldProps {
  label?: string;
  hint?: string;
  folder: ImageUploadFolder;
  value: string;
  onChange: (url: string) => void;
  /** Optional callback receiving lightweight center-cropped portrait thumbnail URL for profile uploads. */
  onThumbnailChange?: (thumbUrl: string) => void;
  /** Optional callback receiving Firebase Storage path & metadata after upload completes. */
  onUploadResult?: (meta: UploadedImageResult) => void;
  /** Optional DB persistence hook invoked right after Storage upload finishes. If it fails, uploaded URL is preserved for 1-click DB retry. */
  onPersistUrl?: (url: string, thumbUrl?: string) => Promise<void>;
  /** Notifies parent form while upload or DB persist is in flight so premature submits are blocked. */
  onBusyChange?: (busy: boolean) => void;
  /** Optional callback notifying parent of upload error cause/code for advanced guidance UI. */
  onUploadError?: (info: { code: string; cause: StorageErrorCause; message: string } | null) => void;
  previewVariant?: 'avatar' | 'banner' | 'card' | 'square';
  maxDimension?: number;
  maxFileSizeBytes?: number;
  disabled?: boolean;
  allowUrlInput?: boolean;
  compact?: boolean;
  required?: boolean;
  defaultFallbackUrl?: string;
  buttonLabel?: string;
}

type FieldPhase =
  | 'idle'
  | 'uploading'
  | 'saving_db'
  | 'success'
  | 'upload_error'
  | 'db_error'
  | 'cancelled';

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  label,
  hint,
  folder,
  value,
  onChange,
  onThumbnailChange,
  onUploadResult,
  onPersistUrl,
  onBusyChange,
  onUploadError,
  previewVariant = 'card',
  maxDimension,
  maxFileSizeBytes,
  disabled = false,
  allowUrlInput = false,
  compact = false,
  required = false,
  defaultFallbackUrl = '',
  buttonLabel = 'ছবি নির্বাচন ও আপলোড করুন',
}) => {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const controllerRef = useRef<UploadController<string> | null>(null);
  const lastFileRef = useRef<File | null>(null);
  const lastSuccessSignatureRef = useRef<string>('');
  const uploadLockRef = useRef(false);
  const localObjectUrlRef = useRef<string | null>(null);

  const [phase, setPhase] = useState<FieldPhase>('idle');
  const [progress, setProgress] = useState<ImageUploadProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [errorCode, setErrorCode] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string>('');
  const [uploadedPendingUrl, setUploadedPendingUrl] = useState<string>('');
  const [uploadedPendingThumbUrl, setUploadedPendingThumbUrl] = useState<string>('');
  const [urlDraft, setUrlDraft] = useState<string>('');

  const isBusy = phase === 'uploading' || phase === 'saving_db';

  useEffect(() => {
    onBusyChange?.(isBusy);
  }, [isBusy, onBusyChange]);

  const revokeLocalPreview = () => {
    if (localObjectUrlRef.current) {
      try {
        URL.revokeObjectURL(localObjectUrlRef.current);
      } catch {
        // Ignore cleanup failure
      }
      localObjectUrlRef.current = null;
    }
    setLocalPreviewUrl('');
  };

  useEffect(() => {
    return () => {
      if (controllerRef.current) {
        controllerRef.current.cancel();
        controllerRef.current = null;
      }
      if (localObjectUrlRef.current) {
        try {
          URL.revokeObjectURL(localObjectUrlRef.current);
        } catch {
          // Ignore
        }
        localObjectUrlRef.current = null;
      }
    };
  }, []);

  const persistUploadedUrl = async (url: string, thumbUrl?: string) => {
    if (!onPersistUrl) {
      setUploadedPendingUrl('');
      setUploadedPendingThumbUrl('');
      setPhase('success');
      setStatusNotice('আপনার ছবি সফলভাবে আপলোড হয়েছে।');
      revokeLocalPreview();
      return;
    }

    setPhase('saving_db');
    setProgress({
      percent: 98,
      stage: 'uploading',
      message: 'ডাটাবেজে স্থায়ীভাবে সংরক্ষণ করা হচ্ছে...',
    });

    try {
      await onPersistUrl(url, thumbUrl);
      setUploadedPendingUrl('');
      setUploadedPendingThumbUrl('');
      setErrorMsg('');
      setErrorCode('');
      setPhase('success');
      setStatusNotice('আপনার ছবি সফলভাবে আপলোড ও সংরক্ষণ হয়েছে।');
      setProgress({
        percent: 100,
        stage: 'completed',
        message: 'আপনার ছবি সফলভাবে আপলোড ও সংরক্ষণ হয়েছে।',
      });
      revokeLocalPreview();
    } catch (err) {
      const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setUploadedPendingUrl(url);
      if (thumbUrl) setUploadedPendingThumbUrl(thumbUrl);
      setPhase('db_error');
      setErrorMsg(getUploadOrWriteErrorMessage(err, 'save', navOnline));
    }
  };

  const startUploadForFile = async (file: File) => {
    if (uploadLockRef.current || disabled) return;

    const fileSignature = `${file.name}:${file.size}:${file.lastModified}`;
    if (
      phase === 'success' &&
      value &&
      isPersistentRemoteMediaUrl(value) &&
      lastSuccessSignatureRef.current === fileSignature
    ) {
      setErrorMsg('');
      setErrorCode('');
      setStatusNotice('এই ছবিটি ইতিমধ্যেই সফলভাবে আপলোড করা হয়েছে।');
      return;
    }

    uploadLockRef.current = true;
    lastFileRef.current = file;
    setErrorMsg('');
    setErrorCode('');
    setStatusNotice('');
    setUploadedPendingUrl('');
    onUploadError?.(null);

    // Show instant local preview via Object URL while uploading (never overwrites saved `value` unless upload succeeds)
    revokeLocalPreview();
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const objUrl = URL.createObjectURL(file);
      localObjectUrlRef.current = objUrl;
      setLocalPreviewUrl(objUrl);
    }

    setPhase('uploading');
    setProgress({
      percent: 5,
      stage: 'validating',
      message: 'ছবি প্রস্তুত করা হচ্ছে...',
    });

    let uploadedThumbUrl = '';
    const controller = createResumableImageUpload({
      file,
      folder,
      maxDimension,
      maxFileSizeBytes,
      onProgress: (p) => {
        setProgress(p);
      },
      onThumbnailUrl: (thumbUrl) => {
        uploadedThumbUrl = thumbUrl;
        onThumbnailChange?.(thumbUrl);
      },
      onUploadComplete: (meta) => {
        onUploadResult?.(meta);
      },
    });
    controllerRef.current = controller;

    try {
      const remoteUrl = await controller.promise;
      controllerRef.current = null;
      lastSuccessSignatureRef.current = fileSignature;
      onChange(remoteUrl);
      uploadLockRef.current = false;
      await persistUploadedUrl(remoteUrl, uploadedThumbUrl || undefined);
    } catch (err) {
      controllerRef.current = null;
      uploadLockRef.current = false;
      // Restore previous logo preview immediately on cancel OR failure
      revokeLocalPreview();

      const isCancelled =
        err instanceof StorageUploadError && err.category === 'cancelled';
      if (isCancelled) {
        setPhase('cancelled');
        setErrorMsg('আপলোড প্রক্রিয়া বাতিল করা হয়েছে।');
        setErrorCode('r2/canceled');
        return;
      }

      const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      const msg =
        err instanceof StorageUploadError
          ? err.userMessageBn
          : getUploadOrWriteErrorMessage(err, 'upload', navOnline);
      const code = err instanceof StorageUploadError ? err.code : 'r2/unknown';
      const cause = err instanceof StorageUploadError ? err.causeKind : 'unknown';

      setPhase('upload_error');
      setErrorMsg(msg);
      setErrorCode(code);
      onUploadError?.({ code, cause, message: msg });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void startUploadForFile(file);
  };

  const handleCancel = () => {
    if (controllerRef.current) {
      controllerRef.current.cancel();
    }
  };

  const handleRetryUpload = () => {
    if (lastFileRef.current) {
      void startUploadForFile(lastFileRef.current);
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleRetryDbSave = () => {
    const targetUrl = uploadedPendingUrl || value;
    if (targetUrl && isPersistentRemoteMediaUrl(targetUrl)) {
      void persistUploadedUrl(targetUrl, uploadedPendingThumbUrl || undefined);
    }
  };

  const handleClear = () => {
    if (isBusy) return;
    revokeLocalPreview();
    lastFileRef.current = null;
    lastSuccessSignatureRef.current = '';
    setUploadedPendingUrl('');
    setUploadedPendingThumbUrl('');
    setPhase('idle');
    setProgress(null);
    setErrorMsg('');
    setErrorCode('');
    setStatusNotice('');
    onUploadError?.(null);
    onChange('');
    onThumbnailChange?.('');
  };

  const handleApplyExternalUrl = () => {
    const clean = urlDraft.trim();
    if (!clean) return;
    if (isForbiddenBase64MediaUrl(clean) || !isPersistentRemoteMediaUrl(clean)) {
      setErrorMsg('দয়া করে বৈধ https:// ছবির লিংক দিন (Base64 বা অস্থায়ী লিংক গ্রহণযোগ্য নয়)।');
      return;
    }
    setErrorMsg('');
    setErrorCode('');
    setStatusNotice('বৈধ বাহ্যিক HTTPS ছবির লিংক যুক্ত করা হয়েছে।');
    lastSuccessSignatureRef.current = '';
    onUploadError?.(null);
    onChange(clean);
    setUrlDraft('');
    if (onPersistUrl) {
      void persistUploadedUrl(clean);
    } else {
      setPhase('success');
    }
  };

  const displayPreview =
    localPreviewUrl ||
    (value && value.trim() ? value : '') ||
    defaultFallbackUrl;

  const pct = Math.max(0, Math.min(100, progress?.percent ?? 0));

  const previewFrameClass =
    previewVariant === 'avatar'
      ? 'w-20 h-20 rounded-2xl object-cover border-2 border-emerald-200 bg-slate-100 shrink-0'
      : previewVariant === 'square'
      ? 'w-20 h-20 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0'
      : previewVariant === 'banner'
      ? 'w-full h-36 sm:h-40 rounded-2xl object-cover border border-slate-200 bg-slate-100'
      : 'w-full h-32 rounded-xl object-cover border border-slate-200 bg-slate-100';

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      {label && (
        <label htmlFor={inputId} className="block text-sm font-bold text-slate-700">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}

      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        disabled={disabled || isBusy}
        className="hidden"
      />

      <div
        className={`rounded-2xl border border-slate-200 bg-slate-50/70 ${
          compact ? 'p-2.5' : 'p-3.5'
        } space-y-3`}
      >
        {/* Preview + Action Row */}
        <div
          className={
            previewVariant === 'banner' || previewVariant === 'card'
              ? 'space-y-3'
              : 'flex items-center gap-3.5'
          }
        >
          {displayPreview ? (
            <div className="relative group">
              <img
                src={displayPreview}
                alt={label || 'ছবির প্রিভিউ'}
                className={previewFrameClass}
              />
              {isBusy && (
                <div className="absolute inset-0 bg-slate-900/45 rounded-xl flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-white animate-spin" />
                </div>
              )}
            </div>
          ) : (
            <div
              className={
                previewVariant === 'avatar' || previewVariant === 'square'
                  ? 'w-20 h-20 rounded-2xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 shrink-0'
                  : 'w-full h-28 rounded-xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 gap-1'
              }
            >
              <ImageIcon className="w-6 h-6" />
              <span className="text-[11px] font-medium">কোনো ছবি নির্বাচিত হয়নি</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 flex-1">
            <button
              type="button"
              disabled={disabled || isBusy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
            >
              {isBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>{value ? 'নতুন ছবি পরিবর্তন করুন' : buttonLabel}</span>
            </button>

            {value && !isBusy && !required && (
              <button
                type="button"
                disabled={disabled}
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:text-red-600 hover:border-red-200 text-slate-600 text-xs font-bold transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>মুছুন</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Upload Progress Bar */}
        {(phase === 'uploading' || phase === 'saving_db') && (
          <div
            data-testid="image-upload-progress"
            className="rounded-xl border border-emerald-200 bg-white p-3 space-y-2 shadow-2xs"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 shrink-0" />
                {progress?.message || 'আপলোড হচ্ছে...'}
              </span>
              <span
                data-testid="image-upload-percent"
                className="font-extrabold text-emerald-700 tabular-nums shrink-0"
              >
                {toBengaliNumber(pct)}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
            {phase === 'uploading' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>বাতিল করুন</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Confirmed Success State (Only after real Storage upload + optional DB save completes) */}
        {phase === 'success' && (
          <div
            role="status"
            data-testid="image-upload-success"
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {statusNotice ||
                (onPersistUrl
                  ? 'আপনার ছবি সফলভাবে আপলোড ও সংরক্ষণ হয়েছে।'
                  : 'আপনার ছবি সফলভাবে আপলোড হয়েছে।')}
            </span>
          </div>
        )}

        {/* Upload Error + Retry Upload */}
        {(phase === 'upload_error' || phase === 'cancelled') && errorMsg && (
          <div
            role="alert"
            data-testid="image-upload-error"
            className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-2"
          >
            <div className="space-y-1">
              <p className="text-xs font-bold text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </p>
              <div className="pl-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-red-600">
                {errorCode && (
                  <span className="font-mono bg-red-100/80 px-1.5 py-0.5 rounded">
                    ত্রুটি কোড: {errorCode}
                  </span>
                )}
                {value && <span>পূর্বের সংরক্ষিত ছবিটি অপরিবর্তিত রয়েছে।</span>}
              </div>
            </div>
            <button
              type="button"
              onClick={handleRetryUpload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>পুনরায় আপলোড করুন</span>
            </button>
          </div>
        )}

        {/* Two-Phase Recovery: Storage OK, Firestore Write Failed -> 1-Click DB Retry */}
        {phase === 'db_error' && errorMsg && (
          <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-2">
            <p className="text-xs font-bold text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{errorMsg}</span>
            </p>
            <button
              type="button"
              onClick={handleRetryDbSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>ডাটাবেজে পুনরায় সংরক্ষণ করুন</span>
            </button>
          </div>
        )}

        {/* Optional Remote URL Paste Field */}
        {allowUrlInput && !isBusy && (
          <div className="pt-1 border-t border-slate-200/80 flex items-center gap-2">
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="অথবা বৈধ https:// ছবির লিংক দিন..."
              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="button"
              disabled={!urlDraft.trim()}
              onClick={handleApplyExternalUrl}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              ব্যবহার করুন
            </button>
          </div>
        )}
      </div>

      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
};
