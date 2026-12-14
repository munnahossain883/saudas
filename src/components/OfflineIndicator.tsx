import React, { useState } from 'react';
import { Database, RefreshCw, ServerCrash, WifiOff, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { getBengaliErrorMessage } from '../utils/logic';

export const OfflineIndicator: React.FC = () => {
  const {
    connectionState,
    backendErrorCategory,
    retryConnectivityCheck,
    isOfflineCachedData,
    retryModuleData,
  } = useApp();
  const [retrying, setRetrying] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const showOfflineCacheBanner = isOfflineCachedData;
  const showConnectivityBanner =
    connectionState !== 'INITIALIZING' && connectionState !== 'ONLINE' && !dismissed;

  if (!showOfflineCacheBanner && !showConnectivityBanner) {
    return null;
  }

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await Promise.all([retryConnectivityCheck(), retryModuleData()]);
    } finally {
      setRetrying(false);
    }
  };

  if (connectionState === 'BACKEND_UNAVAILABLE' || (showOfflineCacheBanner && connectionState !== 'DEVICE_OFFLINE')) {
    const detailText = showOfflineCacheBanner
      ? 'অফলাইন / সংরক্ষিত ক্যাশ ডাটা প্রদর্শিত হচ্ছে — এটি সর্বশেষ লাইভ তথ্য নাও হতে পারে।'
      : backendErrorCategory === 'config'
      ? 'ডাটাবেস কনফিগারেশন যাচাই করা প্রয়োজন; তবে সাইটের সাধারণ তথ্য প্রদর্শিত হচ্ছে।'
      : backendErrorCategory === 'quota_exceeded'
      ? 'দৈনিক ডাটাবেজ রিড কোটা সীমা পূর্ণ হয়েছে; অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।'
      : getBengaliErrorMessage(backendErrorCategory);

    return (
      <div
        data-testid={showOfflineCacheBanner ? 'offline-cache-banner' : 'backend-unavailable-banner'}
        className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:right-auto sm:max-w-lg z-50 flex items-center justify-between gap-2.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg border border-amber-500/60 no-print"
        role="status"
      >
        <div className="flex items-center gap-2 min-w-0">
          {showOfflineCacheBanner ? (
            <Database className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <ServerCrash className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span className="leading-snug">{detailText}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${retrying ? 'animate-spin' : ''}`} />
            <span>{showOfflineCacheBanner ? 'লাইভ ডাটা যাচাই' : 'পুনরায় চেষ্টা'}</span>
          </button>
          {!showOfflineCacheBanner && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="বার্তা বন্ধ করুন"
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="device-offline-banner"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:right-auto sm:max-w-lg z-50 flex items-center justify-between gap-2.5 rounded-xl bg-amber-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg border border-amber-500 no-print"
      role="status"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-4 h-4 shrink-0" />
        <span className="leading-snug">
          {showOfflineCacheBanner
            ? 'অফলাইন / সংরক্ষিত ক্যাশ ডাটা প্রদর্শিত হচ্ছে — নেটওয়ার্ক ফিরলে লাইভ তথ্য সিঙ্ক হবে।'
            : getBengaliErrorMessage('offline')}
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleRetry}
          disabled={retrying}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-amber-900 text-[11px] font-bold cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3 h-3 ${retrying ? 'animate-spin' : ''}`} />
          <span>পুনরায় চেষ্টা</span>
        </button>
        {!showOfflineCacheBanner && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="বার্তা বন্ধ করুন"
            className="p-1 rounded-lg hover:bg-amber-700 text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

