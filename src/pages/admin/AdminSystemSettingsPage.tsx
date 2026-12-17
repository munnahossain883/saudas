import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDrive,
  RefreshCw,
  Save,
  Settings,
} from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import { firebaseInitStatus } from '../../lib/firebase';
import {
  recordAuditLog,
  seedOfficialDatabase,
  updateOrganizationSettingsDoc,
} from '../../services/firestoreService';
import {
  checkStorageBucketHealth,
  deleteReplacedMediaKey,
  fetchR2UsageStatus,
  R2UsageSnapshot,
  StorageBucketHealthResult,
} from '../../services/storageService';
import {
  getUploadOrWriteErrorMessage,
  isValidCloudflareR2MediaKey,
  MAX_LOGO_UPLOAD_BYTES,
  StorageErrorCause,
  toBengaliNumber,
  validateHttpsSocialUrl,
} from '../../utils/logic';

function formatBytesReadableBn(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '০ KB';
  if (bytes < 1024 * 1024) {
    return `${toBengaliNumber(Math.max(1, Math.round(bytes / 1024)))} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${toBengaliNumber(Math.round((bytes / (1024 * 1024)) * 10) / 10)} MB`;
  }
  return `${toBengaliNumber(Math.round((bytes / (1024 * 1024 * 1024)) * 100) / 100)} GB`;
}

export const AdminSystemSettingsPage: React.FC = () => {
  const { contactSettings, isSuperAdmin, hasPermission, isDbSeeded, addToast } = useApp();
  const canManageSettings = isSuperAdmin || hasPermission('settings.manage');

  const [orgNameBn, setOrgNameBn] = useState(contactSettings.orgNameBn);
  const [orgNameEn, setOrgNameEn] = useState(contactSettings.orgNameEn);
  const [centralOfficeAddress, setCentralOfficeAddress] = useState(contactSettings.centralOfficeAddress);
  const [hotlineNumber, setHotlineNumber] = useState(contactSettings.hotlineNumber);
  const [email, setEmail] = useState(contactSettings.email);
  const [headerNoticeText, setHeaderNoticeText] = useState(contactSettings.headerNoticeText);
  const [facebookUrl, setFacebookUrl] = useState(contactSettings.facebookUrl || '');
  const [youtubeUrl, setYoutubeUrl] = useState(contactSettings.youtubeUrl || '');
  const [socialErrors, setSocialErrors] = useState<{ facebookUrl?: string; youtubeUrl?: string }>({});
  const [logoUrl, setLogoUrl] = useState(contactSettings.logoUrl || '');
  const [logoUpdatedAt, setLogoUpdatedAt] = useState(contactSettings.logoUpdatedAt || '');
  const [logoStoragePath, setLogoStoragePath] = useState(contactSettings.logoStoragePath || '');
  const [logoFileType, setLogoFileType] = useState(contactSettings.logoFileType || '');
  const [logoSizeBytes, setLogoSizeBytes] = useState<number>(contactSettings.logoSizeBytes || 0);
  const [saving, setSaving] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');
  const [uploadErrorInfo, setUploadErrorInfo] = useState<{
    code: string;
    cause: StorageErrorCause;
    message: string;
  } | null>(null);
  const [checkingBucket, setCheckingBucket] = useState(false);
  const [bucketHealth, setBucketHealth] = useState<StorageBucketHealthResult | null>(null);
  const [r2Usage, setR2Usage] = useState<R2UsageSnapshot | null>(null);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    setOrgNameBn(contactSettings.orgNameBn);
    setOrgNameEn(contactSettings.orgNameEn);
    setCentralOfficeAddress(contactSettings.centralOfficeAddress);
    setHotlineNumber(contactSettings.hotlineNumber);
    setEmail(contactSettings.email);
    setHeaderNoticeText(contactSettings.headerNoticeText);
    setFacebookUrl(contactSettings.facebookUrl || '');
    setYoutubeUrl(contactSettings.youtubeUrl || '');
    setLogoUrl(contactSettings.logoUrl || '');
    setLogoUpdatedAt(contactSettings.logoUpdatedAt || '');
    setLogoStoragePath(contactSettings.logoStoragePath || '');
    setLogoFileType(contactSettings.logoFileType || '');
    setLogoSizeBytes(contactSettings.logoSizeBytes || 0);
    setSocialErrors({});
  }, [contactSettings]);

  useEffect(() => {
    if (!canManageSettings || !firebaseInitStatus.mediaWorkerConfigured) return;
    let active = true;
    void fetchR2UsageStatus().then((usage) => {
      if (active && usage) {
        setR2Usage(usage);
      }
    });
    return () => {
      active = false;
    };
  }, [canManageSettings]);

  if (!canManageSettings) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <Settings className="w-8 h-8 text-red-600 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900">অনুমোদিত এডমিনের জন্য সংরক্ষিত</h1>
        <p className="text-xs text-slate-600">সংস্থার মূল সেটিংস পরিবর্তনের অনুমতি আপনার নেই।</p>
      </div>
    );
  }

  const hasUnsavedLogoChange = logoUrl.trim() !== (contactSettings.logoUrl || '').trim();

  const handleCheckStorageBucket = async () => {
    setCheckingBucket(true);
    try {
      const [result, usage] = await Promise.all([
        checkStorageBucketHealth(),
        fetchR2UsageStatus(),
      ]);
      setBucketHealth(result);
      if (usage) {
        setR2Usage(usage);
      }
    } finally {
      setCheckingBucket(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadBusy) return;
    setSaveFeedback('');

    const fbCheck = validateHttpsSocialUrl(facebookUrl, 'ফেসবুক পেজ লিংক');
    const ytCheck = validateHttpsSocialUrl(youtubeUrl, 'ইউটিউব চ্যানেল লিংক');
    if (!fbCheck.valid || !ytCheck.valid) {
      setSocialErrors({
        facebookUrl: fbCheck.valid ? undefined : fbCheck.error,
        youtubeUrl: ytCheck.valid ? undefined : ytCheck.error,
      });
      addToast({
        type: 'error',
        title: 'অবৈধ সোশ্যাল মিডিয়া URL',
        message: fbCheck.error || ytCheck.error || 'কেবলমাত্র বৈধ HTTPS URL অনুমোদিত।',
      });
      return;
    }

    setSocialErrors({});
    setSaving(true);
    try {
      const previousLogoStoragePath = (contactSettings.logoStoragePath || '').trim();
      const cleanLogoUrl = logoUrl.trim();
      const logoChanged = cleanLogoUrl !== (contactSettings.logoUrl || '').trim();
      const nextLogoUpdatedAt = cleanLogoUrl
        ? logoChanged
          ? logoUpdatedAt || String(Date.now())
          : logoUpdatedAt || contactSettings.logoUpdatedAt || ''
        : '';
      const nextLogoStoragePath = cleanLogoUrl ? logoStoragePath.trim() : '';

      const next = {
        orgNameBn: orgNameBn.trim(),
        orgNameEn: orgNameEn.trim(),
        centralOfficeAddress: centralOfficeAddress.trim(),
        hotlineNumber: hotlineNumber.trim(),
        email: email.trim(),
        headerNoticeText: headerNoticeText.trim(),
        facebookUrl: fbCheck.normalizedUrl,
        youtubeUrl: ytCheck.normalizedUrl,
        logoUrl: cleanLogoUrl,
        logoUpdatedAt: nextLogoUpdatedAt,
        ...(logoStoragePath.trim() || !cleanLogoUrl ? { logoStoragePath: nextLogoStoragePath } : {}),
        ...(cleanLogoUrl && logoFileType.trim() ? { logoFileType: logoFileType.trim() } : !cleanLogoUrl ? { logoFileType: '' } : {}),
        ...(cleanLogoUrl && logoSizeBytes > 0 ? { logoSizeBytes } : !cleanLogoUrl ? { logoSizeBytes: 0 } : {}),
      };
      await updateOrganizationSettingsDoc(next);
      await recordAuditLog('UPDATE_ORGANIZATION_SETTINGS', 'organization_settings', 'main', undefined, next);

      // Safe R2 cleanup ONLY AFTER Firestore has durably saved the replacement logo URL
      if (
        previousLogoStoragePath &&
        previousLogoStoragePath !== nextLogoStoragePath &&
        isValidCloudflareR2MediaKey(previousLogoStoragePath)
      ) {
        const cleanupRes = await deleteReplacedMediaKey(previousLogoStoragePath);
        if (cleanupRes.usage) {
          setR2Usage(cleanupRes.usage);
        }
      }

      const successTitle = logoChanged
        ? 'প্রতিষ্ঠানের লোগো সফলভাবে পরিবর্তন ও সংরক্ষণ করা হয়েছে।'
        : 'সংস্থার তথ্য সফলভাবে হালনাগাদ হয়েছে';
      setSaveFeedback(successTitle);
      addToast({ type: 'success', title: successTitle });
    } catch (err) {
      const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      const msg =
        err instanceof Error && (err.message.includes('HTTPS') || err.message.includes('URL'))
          ? err.message
          : getUploadOrWriteErrorMessage(err, 'save', navOnline);
      addToast({ type: 'error', title: 'সংরক্ষণ ব্যর্থ', message: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const { seededCount } = await seedOfficialDatabase();
      addToast({
        type: 'success',
        title: 'ডাটাবেজ সিডিং সম্পন্ন হয়েছে',
        message: `মোট ${toBengaliNumber(seededCount)}টি অফিসিয়াল রেকর্ড সিঙ্ক হয়েছে।`,
      });
    } catch (err) {
      addToast({ type: 'error', title: 'সিডিং ব্যর্থ', message: err instanceof Error ? err.message : '' });
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">সংস্থা ও সিস্টেম সেটিংস</h1>
        <p className="text-xs text-slate-500">
          কেন্দ্রীয় কার্যালয়ের ঠিকানা, হটলাইন নম্বর, সোশ্যাল মিডিয়া লিংক, হেডার বার্তা এবং ডাটাবেজ পরিচালনা।
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">সংস্থার বাংলা নাম *</label>
            <input
              type="text"
              required
              value={orgNameBn}
              onChange={(e) => setOrgNameBn(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">সংস্থার ইংরেজি নাম *</label>
            <input
              type="text"
              required
              value={orgNameEn}
              onChange={(e) => setOrgNameEn(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">জরুরি হটলাইন নম্বর *</label>
            <input
              type="text"
              required
              value={hotlineNumber}
              onChange={(e) => setHotlineNumber(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">অফিসিয়াল ইমেইল *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">কেন্দ্রীয় কার্যালয়ের ঠিকানা *</label>
          <input
            type="text"
            required
            value={centralOfficeAddress}
            onChange={(e) => setCentralOfficeAddress(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">হোমপেজ ও হেডার পরিচিতি বার্তা</label>
          <textarea
            rows={2}
            value={headerNoticeText}
            onChange={(e) => setHeaderNoticeText(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-facebook-url" className="block text-xs font-bold text-slate-700 mb-1.5">
                ফেসবুক পেজ URL (Facebook Page URL)
              </label>
              <input
                id="settings-facebook-url"
                type="text"
                inputMode="url"
                value={facebookUrl}
                onChange={(e) => {
                  setFacebookUrl(e.target.value);
                  if (socialErrors.facebookUrl) {
                    setSocialErrors((prev) => ({ ...prev, facebookUrl: undefined }));
                  }
                }}
                placeholder="https://www.facebook.com/saudas"
                className={`w-full px-3.5 py-2 rounded-xl border text-sm ${
                  socialErrors.facebookUrl ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                }`}
              />
              {socialErrors.facebookUrl && (
                <p className="text-[11px] text-red-600 mt-1 font-medium">{socialErrors.facebookUrl}</p>
              )}
            </div>
            <div>
              <label htmlFor="settings-youtube-url" className="block text-xs font-bold text-slate-700 mb-1.5">
                ইউটিউব চ্যানেল URL (YouTube Channel URL)
              </label>
              <input
                id="settings-youtube-url"
                type="text"
                inputMode="url"
                value={youtubeUrl}
                onChange={(e) => {
                  setYoutubeUrl(e.target.value);
                  if (socialErrors.youtubeUrl) {
                    setSocialErrors((prev) => ({ ...prev, youtubeUrl: undefined }));
                  }
                }}
                placeholder="https://www.youtube.com/@saudas"
                className={`w-full px-3.5 py-2 rounded-xl border text-sm ${
                  socialErrors.youtubeUrl ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                }`}
              />
              {socialErrors.youtubeUrl && (
                <p className="text-[11px] text-red-600 mt-1 font-medium">{socialErrors.youtubeUrl}</p>
              )}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            কেবলমাত্র বৈধ HTTPS লিংক (https://...) অনুমোদিত। কোনো URL খালি রাখলে ফুটারে সেই আইকন প্রদর্শিত হবে না।
          </p>
        </div>

        <div className="space-y-3">
          <ImageUploadField
            label="সংস্থার অফিশিয়াল লোগো"
            hint="JPG, JPEG, PNG বা WebP (সর্বোচ্চ ৫ মেগাবাইট)। হেডার, ফুটার, এডমিন, লগইন, নিবন্ধন, ফ্যাভিকন ও ডিজিটাল আইডি কার্ডে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।"
            folder="logos"
            previewVariant="square"
            maxFileSizeBytes={MAX_LOGO_UPLOAD_BYTES}
            defaultFallbackUrl="/icon.svg"
            allowUrlInput
            value={logoUrl}
            onChange={(nextUrl) => {
              setLogoUrl(nextUrl);
              setLogoUpdatedAt(nextUrl.trim() ? String(Date.now()) : '');
              if (!nextUrl.trim()) {
                setLogoStoragePath('');
                setLogoFileType('');
                setLogoSizeBytes(0);
              }
              setSaveFeedback('');
            }}
            onUploadResult={(meta) => {
              setLogoStoragePath(meta.storagePath);
              setLogoUpdatedAt(meta.uploadedAt);
              setLogoFileType(meta.contentType);
              setLogoSizeBytes(meta.sizeBytes);
              if (meta.usage) {
                setR2Usage(meta.usage);
              }
              setUploadErrorInfo(null);
            }}
            onUploadError={(info) => {
              setUploadErrorInfo(info);
            }}
            onBusyChange={setUploadBusy}
            disabled={saving}
          />

          {hasUnsavedLogoChange && !uploadBusy && (
            <div
              role="status"
              data-testid="logo-pending-save-banner"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                নতুন লোগো প্রস্তুত রয়েছে। ওয়েবসাইট ও ডিজিটাল আইডি কার্ডে স্থায়ীভাবে কার্যকর করতে নিচের{' '}
                <strong>“সেটিংস সংরক্ষণ করুন”</strong> বাটনে ক্লিক করুন।
              </span>
            </div>
          )}

          {(!firebaseInitStatus.mediaWorkerConfigured || uploadErrorInfo?.cause === 'unconfigured') && (
            <div
              data-testid="r2-worker-unconfigured-guide"
              className="rounded-xl border border-amber-300 bg-amber-50/90 p-3.5 space-y-2 text-xs text-amber-950"
            >
              <p className="font-bold flex items-center gap-1.5 text-amber-900">
                <HardDrive className="w-4 h-4 shrink-0" />
                <span>Cloudflare R2 Upload Worker URL (VITE_R2_WORKER_URL) কনফিগার করা হয়নি</span>
              </p>
              <ol className="list-decimal pl-5 space-y-1 text-amber-900 leading-relaxed">
                <li>
                  Cloudflare Dashboard (Free Tier) → <strong>R2 Object Storage</strong>-এ গিয়ে{' '}
                  <strong>saudas-media-prod</strong> নামে বাকেট তৈরি করুন।
                </li>
                <li>
                  প্রজেক্টের <code>cloudflare-worker/</code> ডিরেক্টরি থেকে <code>npx wrangler deploy</code> চালিয়ে{' '}
                  <strong>saudas-media-worker</strong> ডিপ্লয় করুন।
                </li>
                <li>
                  প্রাপ্ত Worker URL-টি ওয়েবসাইটের এনভায়রনমেন্ট ভ্যারিয়েবলে{' '}
                  <code>VITE_R2_WORKER_URL</code> হিসেবে যুক্ত করুন (Firebase Spark Free Plan সম্পূর্ণ অপরিবর্তিত থাকবে)।
                </li>
              </ol>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>মিডিয়া স্টোরেজ: Cloudflare R2 (Spark Free Plan নিরাপদ)</span>
                </p>
                <p className="text-[11px] text-slate-500 font-mono truncate">
                  Worker: {firebaseInitStatus.mediaWorkerUrl || 'VITE_R2_WORKER_URL সেট করা নেই'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCheckStorageBucket}
                disabled={checkingBucket}
                data-testid="check-storage-bucket-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${checkingBucket ? 'animate-spin' : ''}`} />
                <span>{checkingBucket ? 'যাচাই হচ্ছে...' : 'R2 কানেকশন ও ফ্রি সীমা যাচাই করুন'}</span>
              </button>
            </div>

            {r2Usage && (
              <div data-testid="r2-free-tier-usage" className="pt-2 border-t border-slate-200/80 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-slate-700 font-semibold">
                      <span>ফ্রি স্টোরেজ ব্যবহার ({r2Usage.monthKey})</span>
                      <span className="tabular-nums">
                        {formatBytesReadableBn(r2Usage.totalBytesStored)} /{' '}
                        {formatBytesReadableBn(r2Usage.maxSafeStorageBytes)} ({toBengaliNumber(r2Usage.storagePercent)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          r2Usage.blocked
                            ? 'bg-red-600'
                            : r2Usage.warning
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, r2Usage.storagePercent))}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-slate-700 font-semibold">
                      <span>মাসিক আপলোড অপারেশন (Class A)</span>
                      <span className="tabular-nums">
                        {toBengaliNumber(r2Usage.classACount)} / {toBengaliNumber(r2Usage.maxSafeClassA)} (
                        {toBengaliNumber(r2Usage.classAPercent)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          r2Usage.blocked
                            ? 'bg-red-600'
                            : r2Usage.warning
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, r2Usage.classAPercent))}%` }}
                      />
                    </div>
                  </div>
                </div>

                {r2Usage.blocked && (
                  <p className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                    {r2Usage.blockReasonBn ||
                      'Cloudflare R2 ফ্রি-টিয়ার নিরাপত্তা সীমা পূর্ণ হওয়ায় অপ্রত্যাশিত খরচ এড়াতে আপলোড সাময়িকভাবে বন্ধ রয়েছে।'}
                  </p>
                )}

                {!r2Usage.blocked && r2Usage.warning && (
                  <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    সতর্কতা: Cloudflare R2 ফ্রি-টিয়ারের {toBengaliNumber(r2Usage.maxPercent)}% ব্যবহৃত হয়েছে। পুরোনো অপ্রয়োজনীয় ফাইল মুছে ফেলার পরামর্শ দেওয়া হচ্ছে।
                  </p>
                )}
              </div>
            )}
          </div>

          {bucketHealth && (
            <div
              data-testid="storage-bucket-health-result"
              className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                bucketHealth.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {bucketHealth.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <span>{bucketHealth.messageBn}</span>
            </div>
          )}
        </div>

        {saveFeedback && (
          <div
            role="status"
            data-testid="settings-save-success-banner"
            className="flex items-center gap-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{saveFeedback}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving || uploadBusy}
          data-testid="save-organization-settings-btn"
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{uploadBusy ? 'লোগো আপলোড হচ্ছে...' : saving ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সংরক্ষণ করুন'}</span>
        </button>
      </form>

      {/* Database Seeding Utility */}
      {isSuperAdmin && (
        <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-bold flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-400" />
              <span>অফিসিয়াল প্রাথমিক ডাটাবেজ সিডিং</span>
            </p>
            <p className="text-xs text-slate-300">
              বর্তমান অবস্থা: {isDbSeeded ? 'Firestore ডাটাবেজে সদস্য ও তথ্য সক্রিয় রয়েছে।' : 'ডাটাবেজ এখনো সিড করা হয়নি।'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
          >
            {seeding ? 'প্রসেসিং...' : 'ডাটাবেজ সিড / যাচাই করুন'}
          </button>
        </div>
      )}
    </div>
  );
};

