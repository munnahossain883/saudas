import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Lock, RefreshCw, ShieldAlert, WifiOff } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ModuleDataKey } from '../contexts/AppContext';

interface ModuleErrorAlertProps {
  moduleKey: ModuleDataKey;
  title?: string;
  compact?: boolean;
}

export const ModuleErrorAlert: React.FC<ModuleErrorAlertProps> = ({
  moduleKey,
  title,
  compact = false,
}) => {
  const { moduleErrors, retryModuleData, addToast } = useApp();
  const [retrying, setRetrying] = useState(false);

  const err = moduleErrors[moduleKey];
  if (!err) return null;

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await retryModuleData(moduleKey);
      addToast({ type: 'info', title: 'তথ্য পুনরায় লোড করা হচ্ছে...' });
    } finally {
      setRetrying(false);
    }
  };

  const isAuth = err.category === 'auth_expired';
  const isPermission = err.category === 'permission';
  const isOffline = err.category === 'offline';

  const Icon = isPermission
    ? ShieldAlert
    : isAuth
    ? Lock
    : isOffline
    ? WifiOff
    : AlertCircle;

  const boxStyle = isPermission
    ? 'bg-red-50 border-red-200 text-red-900'
    : 'bg-amber-50 border-amber-200 text-amber-950';

  return (
    <div
      role="alert"
      data-testid={`module-error-${moduleKey}`}
      className={`border rounded-2xl ${compact ? 'p-3.5' : 'p-4 sm:p-5'} flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${boxStyle}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${isPermission ? 'text-red-600' : 'text-amber-700'}`} />
        <div className="min-w-0 space-y-0.5">
          {title && <p className="text-xs font-bold">{title}</p>}
          <p className="text-xs leading-relaxed">{err.messageBn}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isAuth ? (
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            <span>পুনরায় লগইন করুন</span>
          </Link>
        ) : !isPermission && err.category !== 'not_found' && err.category !== 'quota_exceeded' ? (
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
            <span>আবার চেষ্টা করুন</span>
          </button>
        ) : null}
      </div>
    </div>
  );
};
