import React, { useEffect, useState } from 'react';
import { Database, Save, Settings } from 'lucide-react';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import {
  recordAuditLog,
  seedOfficialDatabase,
  updateOrganizationSettingsDoc,
} from '../../services/firestoreService';
import { toBengaliNumber } from '../../utils/logic';

export const AdminSystemSettingsPage: React.FC = () => {
  const { contactSettings, isSuperAdmin, isDbSeeded, addToast } = useApp();

  const [orgNameBn, setOrgNameBn] = useState(contactSettings.orgNameBn);
  const [orgNameEn, setOrgNameEn] = useState(contactSettings.orgNameEn);
  const [centralOfficeAddress, setCentralOfficeAddress] = useState(contactSettings.centralOfficeAddress);
  const [hotlineNumber, setHotlineNumber] = useState(contactSettings.hotlineNumber);
  const [email, setEmail] = useState(contactSettings.email);
  const [headerNoticeText, setHeaderNoticeText] = useState(contactSettings.headerNoticeText);
  const [facebookUrl, setFacebookUrl] = useState(contactSettings.facebookUrl || '');
  const [youtubeUrl, setYoutubeUrl] = useState(contactSettings.youtubeUrl || '');
  const [logoUrl, setLogoUrl] = useState(contactSettings.logoUrl || '');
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
  }, [contactSettings]);

  if (!isSuperAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <Settings className="w-8 h-8 text-red-600 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900">শুধুমাত্র সুপার এডমিনের জন্য সংরক্ষিত</h1>
        <p className="text-xs text-slate-600">সংস্থার মূল সেটিংস শুধুমাত্র সুপার এডমিন পরিবর্তন করতে পারবেন।</p>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadBusy) return;
    setSaving(true);
    try {
      const next = {
        orgNameBn: orgNameBn.trim(),
        orgNameEn: orgNameEn.trim(),
        centralOfficeAddress: centralOfficeAddress.trim(),
        hotlineNumber: hotlineNumber.trim(),
        email: email.trim(),
        headerNoticeText: headerNoticeText.trim(),
        facebookUrl: facebookUrl.trim(),
        youtubeUrl: youtubeUrl.trim(),
        logoUrl: logoUrl.trim(),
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
          কেন্দ্রীয় কার্যালয়ের ঠিকানা, হটলাইন নম্বর, হেডার বার্তা এবং ডাটাবেজ পরিচালনা।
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">ফেসবুক পেজ লিংক</label>
            <input
              type="url"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
              placeholder="https://facebook.com/..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">ইউটিউব চ্যানেল লিংক</label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://youtube.com/..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        <ImageUploadField
          label="সংস্থার অফিশিয়াল লোগো"
          hint="হেডার, ফুটার ও এডমিন প্যানেলে প্রদর্শিত হবে (সর্বোচ্চ ৫১২ পিক্সেল স্বয়ংক্রিয় অপ্টিমাইজেশন)"
          folder="logos"
          previewVariant="square"
          defaultFallbackUrl="/icon.svg"
          allowUrlInput
          value={logoUrl}
          onChange={setLogoUrl}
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
    </div>
  );
};
