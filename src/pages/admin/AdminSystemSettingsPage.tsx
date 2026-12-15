import React, { useEffect, useState } from 'react';
import { Database, Save, Settings } from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import {
  recordAuditLog,
  seedOfficialDatabase,
  updateOrganizationSettingsDoc,
} from '../../services/firestoreService';
import { toBengaliNumber, validateHttpsSocialUrl } from '../../utils/logic';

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
  const [saving, setSaving] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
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
    setSocialErrors({});
  }, [contactSettings]);

  if (!canManageSettings) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <Settings className="w-8 h-8 text-red-600 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900">অনুমোদিত এডমিনের জন্য সংরক্ষিত</h1>
        <p className="text-xs text-slate-600">সংস্থার মূল সেটিংস পরিবর্তনের অনুমতি আপনার নেই।</p>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadBusy) return;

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
      const cleanLogoUrl = logoUrl.trim();
      const logoChanged = cleanLogoUrl !== (contactSettings.logoUrl || '').trim();
      const nextLogoUpdatedAt = cleanLogoUrl
        ? logoChanged
          ? logoUpdatedAt || String(Date.now())
          : logoUpdatedAt || contactSettings.logoUpdatedAt || ''
        : '';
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
      };
      await updateOrganizationSettingsDoc(next);
      await recordAuditLog('UPDATE_ORGANIZATION_SETTINGS', 'organization_settings', 'main', undefined, next);
      addToast({ type: 'success', title: 'সংস্থার তথ্য সফলভাবে হালনাগাদ হয়েছে' });
    } catch (err) {
      addToast({ type: 'error', title: 'সংরক্ষণ ব্যর্থ', message: err instanceof Error ? err.message : '' });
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

        <ImageUploadField
          label="সংস্থার অফিশিয়াল লোগো"
          hint="হেডার, ফুটার, এডমিন প্যানেল ও ডিজিটাল আইডি কার্ডে সিঙ্ক হবে (সর্বোচ্চ ৫১২ পিক্সেল স্বয়ংক্রিয় অপ্টিমাইজেশন)"
          folder="logos"
          previewVariant="square"
          defaultFallbackUrl="/icon.svg"
          allowUrlInput
          value={logoUrl}
          onChange={(nextUrl) => {
            setLogoUrl(nextUrl);
            setLogoUpdatedAt(nextUrl.trim() ? String(Date.now()) : '');
          }}
          onBusyChange={setUploadBusy}
          disabled={saving}
        />

        <button
          type="submit"
          disabled={saving || uploadBusy}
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

