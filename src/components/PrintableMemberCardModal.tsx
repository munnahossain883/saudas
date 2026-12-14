import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { toPng } from 'html-to-image';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Award,
  Download,
  Droplet,
  ExternalLink,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  Printer,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { MemberIdCardRecord } from '../types';
import { buildMemberIdCardPdf } from '../utils/idCardPdf';
import {
  applyPhotoCacheBuster,
  getDefaultAvatarDataUrl,
  preloadImageAsDataUrl,
} from '../utils/imageUtils';
import {
  buildIdCardPrintPageCss,
  canAdminManageIdCards,
  canMemberAccessOwnIdCard,
  consentFilteredBloodGroup,
  CR80_CARD_SPEC,
  formatBengaliDate,
  formatSecureQrVerifyUrl,
  getOrganizationLeadership,
  IdCardPrintPaperMode,
  toBengaliNumber,
} from '../utils/logic';

export type IdCardInitialAction = 'preview' | 'download-pdf' | 'print-both' | 'print-front';

interface PrintableMemberCardModalProps {
  card: MemberIdCardRecord | null;
  initialAction?: IdCardInitialAction;
  onClose: () => void;
}

const CR80_CARD_STYLE: React.CSSProperties = {
  width: `${CR80_CARD_SPEC.widthMm.toFixed(2)}mm`,
  minWidth: `${CR80_CARD_SPEC.widthMm.toFixed(2)}mm`,
  maxWidth: `${CR80_CARD_SPEC.widthMm.toFixed(2)}mm`,
  height: `${CR80_CARD_SPEC.heightMm.toFixed(2)}mm`,
  minHeight: `${CR80_CARD_SPEC.heightMm.toFixed(2)}mm`,
  maxHeight: `${CR80_CARD_SPEC.heightMm.toFixed(2)}mm`,
  borderRadius: `${CR80_CARD_SPEC.cornerRadiusMm.toFixed(2)}mm`,
  boxSizing: 'border-box',
};

const SaudasOfficialSeal: React.FC<{ sizeClass?: string }> = ({ sizeClass = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 120 120"
    className={`${sizeClass} select-none pointer-events-none`}
    aria-label="সাউদাস অফিসিয়াল সিল"
  >
    <circle cx="60" cy="60" r="54" fill="none" stroke="#1e3a8a" strokeWidth="3" strokeDasharray="4 2" />
    <circle cx="60" cy="60" r="46" fill="#ecfdf5" fillOpacity="0.92" stroke="#047857" strokeWidth="2" />
    <circle cx="60" cy="60" r="31" fill="none" stroke="#1d4ed8" strokeWidth="1.2" strokeOpacity="0.45" />
    <text x="60" y="29" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#1e3a8a">
      সামাজিক উন্নয়ন সংস্থা
    </text>
    <text x="60" y="57" textAnchor="middle" fontSize="14" fontWeight="900" fill="#065f46">
      SAUDAS
    </text>
    <text x="60" y="72" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#1d4ed8">
      অফিসিয়াল সিল
    </text>
    <text x="60" y="96" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#064e3b">
      মণিরামপুর • যশোর
    </text>
  </svg>
);

async function ensureImagesAndFontsReady(container: HTMLElement | null): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness warning
    }
  }
  if (!container) return;

  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 2000);
        })
    )
  );
  await new Promise((r) => setTimeout(r, 60));
}

interface CardFaceRenderProps {
  card: MemberIdCardRecord;
  resolvedPhoto: string;
  resolvedLogo: string;
  qrDataUrl: string;
  consentedBloodGroup: string | null;
  presidentName: string;
  secretaryName: string;
  officeAddress: string;
  hotlineNumber: string;
  email: string;
  onEnlargeQr?: () => void;
}

export const IdCardFrontFace = React.forwardRef<HTMLDivElement, CardFaceRenderProps>(
  (
    {
      card,
      resolvedPhoto,
      resolvedLogo,
      qrDataUrl,
      consentedBloodGroup,
      onEnlargeQr,
    },
    ref
  ) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const isSuspended = card.status === 'suspended' || card.memberStatus === 'suspended';
    const isRevoked = card.status === 'revoked' || card.memberStatus === 'banned';
    const isExpired =
      !isSuspended &&
      !isRevoked &&
      (card.status === 'expired' || (Boolean(card.expiryDate) && card.expiryDate < todayIso));
    const isInactive = isSuspended || isRevoked || isExpired;

    const displayUnifiedAddress = (card.area || card.presentAddress || '').trim();
    const displayPhone = (card.phone || '').trim();

    return (
      <div
        ref={ref}
        data-testid="id-card-front"
        style={CR80_CARD_STYLE}
        className="printable-card-target bg-white shadow-lg border-[1.5px] border-emerald-700 overflow-hidden relative text-slate-800 flex flex-col justify-between shrink-0 select-none"
      >
        {isInactive && (
          <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center">
            <span
              className={`px-3 py-1 rounded-lg border-2 font-black text-xs -rotate-12 bg-white/90 ${
                isSuspended
                  ? 'border-amber-600 text-amber-700'
                  : isExpired
                  ? 'border-orange-600 text-orange-700'
                  : 'border-red-600 text-red-600'
              }`}
            >
              {isSuspended
                ? 'সাময়িক স্থগিত / SUSPENDED'
                : isExpired
                ? 'মেয়াদোত্তীর্ণ / EXPIRED'
                : 'বাতিলকৃত / REVOKED'}
            </span>
          </div>
        )}

        {/* Front Header (Matched 36px height with Back Header) */}
        <div
          className="h-[36px] shrink-0 text-white px-2.5 border-b-[1.5px] border-blue-400 flex items-center justify-between gap-2"
          style={{
            background: 'linear-gradient(135deg, #065f46 0%, #047857 52%, #1e3a8a 100%)',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <img
              src={resolvedLogo}
              alt="সাউদাস লোগো"
              className="w-[24px] h-[24px] rounded-md bg-white p-[1.5px] border border-blue-200/70 shrink-0 object-contain"
            />
            <div className="min-w-0 text-left">
              <h2 className="text-[8.8px] font-black text-white leading-[1.15] truncate">
                সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস
              </h2>
              <p className="text-[5.7px] font-bold tracking-[0.06em] text-blue-100 uppercase leading-tight truncate">
                SOCIAL DEVELOPMENT AID ORGANIZATION – SAUDAS
              </p>
            </div>
          </div>

          <div
            className={`shrink-0 px-1.5 py-[2px] rounded text-[6.5px] font-extrabold border flex items-center gap-0.5 ${
              isSuspended
                ? 'bg-amber-500/20 border-amber-300 text-amber-100'
                : isExpired
                ? 'bg-orange-500/20 border-orange-300 text-orange-100'
                : isRevoked
                ? 'bg-red-500/25 border-red-300 text-red-100'
                : 'bg-emerald-400/20 border-emerald-200/60 text-emerald-50'
            }`}
          >
            <ShieldCheck className="w-[8px] h-[8px] shrink-0" />
            <span>
              {isSuspended
                ? 'স্থগিত'
                : isExpired
                ? 'মেয়াদোত্তীর্ণ'
                : isRevoked
                ? 'বাতিল'
                : 'সক্রিয় সদস্য'}
            </span>
          </div>
        </div>

        {/* Front Body (Landscape 3-Column CR80 Layout) */}
        <div className="flex-1 min-h-0 px-2.5 py-[6px] flex items-center gap-2 bg-gradient-to-br from-white via-emerald-50/20 to-blue-50/30">
          {/* Left Rail: Member Photo + ID Badge */}
          <div className="w-[62px] shrink-0 flex flex-col items-center justify-center">
            <div className="relative">
              <img
                src={resolvedPhoto}
                alt={card.fullName}
                className="w-[56px] h-[68px] rounded-md object-cover border-[1.5px] border-emerald-700 shadow-xs bg-slate-100"
              />
              {consentedBloodGroup && (
                <span
                  data-testid="card-blood-group-badge"
                  className="absolute -bottom-1 -right-1 px-1 py-[1px] rounded bg-red-600 text-white text-[6.5px] font-black shadow-xs flex items-center gap-[1px] border border-white leading-none"
                >
                  <Droplet className="w-[6px] h-[6px] fill-white" />
                  <span>{consentedBloodGroup}</span>
                </span>
              )}
            </div>
            <div className="mt-1.5 text-center w-full">
              <p className="text-[6px] uppercase tracking-wider font-bold text-slate-400 leading-none">
                MEMBER ID
              </p>
              <p className="font-mono text-[7.8px] font-black text-emerald-900 leading-tight mt-[1px] truncate">
                {card.memberIdCode}
              </p>
            </div>
          </div>

          {/* Center Column: Primary Identity & Contact Metadata */}
          <div className="flex-1 min-w-0 flex flex-col justify-center gap-1.5 text-left">
            <div>
              <h3 className="text-[11px] font-black text-slate-900 leading-[1.15] truncate">
                {card.fullName}
              </h3>
              <p className="inline-block mt-[2px] px-1.5 py-[1px] rounded bg-blue-50 text-blue-900 text-[7.5px] font-bold border border-blue-200 leading-tight truncate max-w-full">
                {card.designation}
              </p>
            </div>

            <div className="bg-white/95 border border-slate-200/80 rounded-md px-2 py-1 space-y-[2.5px] text-[7.4px] leading-[1.3] shadow-2xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-slate-500 shrink-0">কার্ড নং:</span>
                <span className="font-mono font-bold text-slate-900 truncate">{card.cardNumber}</span>
              </div>

              {displayPhone && (
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-500 shrink-0">মোবাইল:</span>
                  <span className="font-mono font-bold text-slate-900 truncate">
                    {toBengaliNumber(displayPhone)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-1">
                <span className="text-slate-500 shrink-0">রক্তের গ্রুপ:</span>
                {consentedBloodGroup ? (
                  <span className="font-bold text-red-700">{consentedBloodGroup}</span>
                ) : (
                  <span className="text-slate-400">সম্মতি সংরক্ষিত</span>
                )}
              </div>

              {displayUnifiedAddress && (
                <div className="flex items-start justify-between gap-1">
                  <span className="text-slate-500 shrink-0">ঠিকানা:</span>
                  <span className="font-semibold text-slate-800 text-right line-clamp-2">
                    {displayUnifiedAddress}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Rail: Clickable QR Code & Verification Tag */}
          <div className="w-[60px] shrink-0 flex flex-col items-center justify-center gap-1.5">
            <div
              role={onEnlargeQr ? 'button' : undefined}
              tabIndex={onEnlargeQr ? 0 : undefined}
              onClick={onEnlargeQr}
              onKeyDown={(e) => {
                if (onEnlargeQr && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onEnlargeQr();
                }
              }}
              className={`w-[56px] h-[56px] bg-white rounded-md p-[3px] border-[1.25px] border-slate-800 flex items-center justify-center shadow-2xs ${
                onEnlargeQr ? 'cursor-pointer hover:border-blue-600 transition' : ''
              }`}
              aria-label={onEnlargeQr ? 'যাচাইকরণ কিউআর কোড বড় করে দেখুন' : undefined}
              title={onEnlargeQr ? 'কিউআর কোড বড় করে দেখুন' : undefined}
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="ভেরিফিকেশন কিউআর কোড"
                  className="w-full h-full object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              ) : (
                <QrCode className="w-5 h-5 text-emerald-700" />
              )}
            </div>

            <div className="text-center leading-tight">
              <p className="text-[6.5px] font-black text-blue-950 flex items-center justify-center gap-[2px]">
                <QrCode className="w-[7.5px] h-[7.5px] text-emerald-700 shrink-0" />
                <span>স্ক্যান যাচাই</span>
              </p>
              <p className="text-[5.7px] text-slate-500 mt-[1px]">
                অফিসিয়াল পোর্টাল
              </p>
            </div>
          </div>
        </div>

        {/* Front Footer (Matched 19px height with Back Footer) */}
        <div
          className="h-[19px] shrink-0 text-white px-2.5 flex items-center justify-between text-[6.7px] border-t border-blue-400"
          style={{ background: 'linear-gradient(90deg, #065f46 0%, #1e3a8a 100%)' }}
        >
          <span className="text-emerald-100 font-semibold">
            ইস্যু: <strong className="text-white">{formatBengaliDate(card.issueDate)}</strong>
          </span>
          <span className="text-blue-200 text-[6px] font-bold tracking-wider uppercase hidden sm:inline">
            DIGITAL MEMBER ID
          </span>
          <span className="text-blue-100 font-semibold">
            মেয়াদ: <strong className="text-white">{formatBengaliDate(card.expiryDate)}</strong>
          </span>
        </div>
      </div>
    );
  }
);
IdCardFrontFace.displayName = 'IdCardFrontFace';

export const IdCardBackFace = React.forwardRef<HTMLDivElement, CardFaceRenderProps>(
  (
    {
      card,
      resolvedLogo,
      presidentName,
      secretaryName,
      officeAddress,
      hotlineNumber,
      email,
    },
    ref
  ) => (
    <div
      ref={ref}
      data-testid="id-card-back"
      style={CR80_CARD_STYLE}
      className="printable-card-target bg-white shadow-lg border-[1.5px] border-blue-800 overflow-hidden relative text-slate-800 flex flex-col justify-between shrink-0 select-none"
    >
      {/* Back Header (Matched 36px height with Front Header) */}
      <div
        className="h-[36px] shrink-0 text-white px-2.5 border-b-[1.5px] border-emerald-400 flex items-center justify-between gap-2"
        style={{ background: 'linear-gradient(135deg, #1e3a8a 0%, #047857 100%)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <img
            src={resolvedLogo}
            alt="সাউদাস লোগো"
            className="w-[24px] h-[24px] rounded-md bg-white p-[1.5px] border border-emerald-200/70 shrink-0 object-contain"
          />
          <div className="min-w-0 text-left">
            <p className="text-[8.8px] font-black text-white leading-[1.15] truncate">
              সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস
            </p>
            <p className="text-[5.7px] font-bold tracking-[0.06em] text-blue-100 uppercase leading-tight truncate">
              SOCIAL DEVELOPMENT AID ORGANIZATION – SAUDAS
            </p>
          </div>
        </div>

        <span className="shrink-0 px-1.5 py-[2px] rounded bg-white/15 border border-white/25 text-[6.3px] font-mono font-bold text-white">
          {card.memberIdCode}
        </span>
      </div>

      {/* Back Body (Structured Organization, Verification, Emergency & Authorization) */}
      <div className="flex-1 min-h-0 px-2.5 py-[4.5px] flex flex-col justify-between bg-gradient-to-br from-white via-blue-50/20 to-emerald-50/25">
        {/* Top Two Info Panels */}
        <div className="grid grid-cols-12 gap-1.5 text-left">
          {/* Organization Info + Verification & Rules (7 cols) */}
          <div className="col-span-7 space-y-1">
            <div className="bg-blue-50/75 border border-blue-200/80 rounded-md px-1.5 py-1 text-[6.6px] leading-[1.28] text-slate-700">
              <p className="font-bold text-blue-950">সংস্থা পরিচিতি ও যাচাই তথ্য:</p>
              <p>
                সাউদাস একটি অলাভজনক সামাজিক উন্নয়ন, স্বেচ্ছায় রক্তদান ও মানবকল্যাণমূলক সংগঠন। সামনের QR স্ক্যান করে সদস্যপদের বৈধতা যাচাই করুন।
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-md px-1.5 py-1 text-[6.4px] leading-[1.25] text-slate-700">
              <p className="font-bold text-slate-900">গুরুত্বপূর্ণ নির্দেশনা:</p>
              <p>
                কার্ডটি হস্তান্তরযোগ্য নয়; স্থগিত/বাতিল হলে অকার্যকর গণ্য হবে। পাওয়া গেলে দপ্তরে জমা দিন।
              </p>
            </div>
          </div>

          {/* Emergency Contact (5 cols) */}
          <div className="col-span-5 bg-amber-50/70 border border-amber-200/90 rounded-md px-1.5 py-1 text-[6.5px] leading-[1.3] flex flex-col justify-between">
            <div className="space-y-[2.5px]">
              <p className="font-bold text-red-800 flex items-center gap-0.5 text-[6.7px]">
                <AlertTriangle className="w-[8px] h-[8px] shrink-0" />
                <span>জরুরি যোগাযোগ ও দপ্তর</span>
              </p>
              <p className="text-slate-900 flex items-center gap-1 font-bold">
                <Phone className="w-[7.5px] h-[7.5px] text-blue-800 shrink-0" />
                <span className="font-mono truncate">{toBengaliNumber(hotlineNumber)}</span>
              </p>
              <p className="text-slate-700 flex items-center gap-1">
                <Mail className="w-[7.5px] h-[7.5px] text-emerald-700 shrink-0" />
                <span className="truncate">{email}</span>
              </p>
              <p className="text-slate-700 flex items-start gap-1">
                <MapPin className="w-[7.5px] h-[7.5px] text-emerald-700 shrink-0 mt-[1px]" />
                <span className="line-clamp-2">{officeAddress}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Authorized Signatures & Official SVG Seal */}
        <div className="pt-1 border-t border-slate-200 flex items-end justify-between gap-2">
          <div className="flex-1 grid grid-cols-2 gap-2.5 text-center">
            <div>
              <p className="font-serif italic text-blue-900 font-bold text-[7.6px] leading-none truncate">
                {presidentName}
              </p>
              <div className="border-t border-dashed border-slate-400 pt-[2px] mt-[2px]">
                <p className="font-bold text-[6.6px] text-slate-900 leading-tight truncate">
                  {presidentName}
                </p>
                <p className="text-[6px] text-emerald-800 font-bold leading-none">সভাপতি</p>
              </div>
            </div>
            <div>
              <p className="font-serif italic text-blue-900 font-bold text-[7.6px] leading-none truncate">
                {secretaryName}
              </p>
              <div className="border-t border-dashed border-slate-400 pt-[2px] mt-[2px]">
                <p className="font-bold text-[6.6px] text-slate-900 leading-tight truncate">
                  {secretaryName}
                </p>
                <p className="text-[6px] text-emerald-800 font-bold leading-none">সাধারণ সম্পাদক</p>
              </div>
            </div>
          </div>
          <div className="shrink-0 -mb-[2px]">
            <SaudasOfficialSeal sizeClass="w-8 h-8" />
          </div>
        </div>
      </div>

      {/* Back Footer (Matched 19px height with Front Footer) */}
      <div
        className="h-[19px] shrink-0 text-white px-2.5 flex items-center justify-between text-[6.7px] border-t border-emerald-400"
        style={{ background: 'linear-gradient(90deg, #1e3a8a 0%, #065f46 100%)' }}
      >
        <span className="font-mono font-bold tracking-wide text-white">
          {card.cardNumber}
        </span>
        <span className="text-blue-100 text-[6.2px] font-semibold">
          অনুমোদিত সদস্য পরিচয়পত্র • {formatBengaliDate(card.expiryDate)} পর্যন্ত বৈধ
        </span>
      </div>
    </div>
  )
);
IdCardBackFace.displayName = 'IdCardBackFace';

export const PrintableMemberCardModal: React.FC<PrintableMemberCardModalProps> = ({
  card,
  initialAction = 'preview',
  onClose,
}) => {
  const {
    firebaseUser,
    effectiveRole,
    effectivePermissions,
    currentMemberProfile,
    contactSettings,
    members,
    addToast,
  } = useApp();

  const [viewSide, setViewSide] = useState<'both' | 'front' | 'back'>('both');
  const [paperMode, setPaperMode] = useState<IdCardPrintPaperMode>('cr80');
  const [isExporting, setIsExporting] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [resolvedPhoto, setResolvedPhoto] = useState('');
  const [resolvedLogo, setResolvedLogo] = useState('/icon.svg');
  const [assetsReady, setAssetsReady] = useState(false);
  const [showEnlargeQrModal, setShowEnlargeQrModal] = useState(false);

  // Refs point strictly to the exact 85.60mm x 53.98mm CR80 Front and Back card DOM elements
  const frontExportRef = useRef<HTMLDivElement>(null);
  const backExportRef = useRef<HTMLDivElement>(null);
  const initialActionFiredRef = useRef(false);

  const isAuthorizedAdmin = canAdminManageIdCards(effectiveRole, effectivePermissions);
  const isAuthorizedOwner = canMemberAccessOwnIdCard({
    isSignedIn: Boolean(firebaseUser),
    viewerUid: firebaseUser?.uid,
    memberStatus: currentMemberProfile?.status,
    role: effectiveRole,
    card,
  });
  const isAuthorized = Boolean(card && (isAuthorizedAdmin || isAuthorizedOwner));

  // Isolate CR80/A4 print CSS & dynamic @page rule on document while modal is open
  useEffect(() => {
    if (!card || !isAuthorized) return;

    document.body.classList.add('printing-id-card');
    if (paperMode === 'a4') {
      document.body.classList.add('print-paper-a4');
    } else {
      document.body.classList.remove('print-paper-a4');
    }

    let styleEl = document.getElementById('saudas-id-card-page-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'saudas-id-card-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = buildIdCardPrintPageCss(paperMode);

    const handleAfterPrint = () => {
      document.body.classList.remove('print-front-only');
    };
    window.addEventListener('afterprint', handleAfterPrint);

    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-id-card', 'print-front-only', 'print-paper-a4');
      const existing = document.getElementById('saudas-id-card-page-style');
      if (existing) existing.remove();
    };
  }, [card, isAuthorized, paperMode]);

  // Preload QR, Photo (with cache-busting & safe fallback), and Org Logo as Data URLs
  useEffect(() => {
    if (!card || !isAuthorized) {
      setQrDataUrl('');
      setResolvedPhoto('');
      setAssetsReady(false);
      return;
    }

    let cancelled = false;
    setAssetsReady(false);
    initialActionFiredRef.current = false;

    const verifyOrigin =
      typeof window !== 'undefined' ? window.location.origin : 'https://saudas.org';
    const verifyUrl = formatSecureQrVerifyUrl(card.verificationToken, verifyOrigin);
    const bustedPhoto = applyPhotoCacheBuster(card.photo, card.photoUpdatedAt);
    const logoSource = (contactSettings.logoUrl || '').trim() || '/icon.svg';

    Promise.all([
      QRCode.toDataURL(verifyUrl, {
        width: 512,
        margin: 2,
        color: { dark: '#000000', light: '#ffffff' },
        errorCorrectionLevel: 'M',
      }),
      preloadImageAsDataUrl(bustedPhoto, card.fullName),
      preloadImageAsDataUrl(logoSource, 'S'),
    ])
      .then(([qr, safePhoto, safeLogo]) => {
        if (cancelled) return;
        setQrDataUrl(qr);
        setResolvedPhoto(safePhoto || getDefaultAvatarDataUrl(card.fullName));
        setResolvedLogo(safeLogo || '/icon.svg');
        setAssetsReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setResolvedPhoto(getDefaultAvatarDataUrl(card.fullName));
        setAssetsReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [card, isAuthorized, contactSettings.logoUrl]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const isExpiredCard = Boolean(
    card && (card.status === 'expired' || (Boolean(card.expiryDate) && card.expiryDate < todayIso))
  );
  const isRevoked = Boolean(
    card && (card.status !== 'active' || card.memberStatus !== 'approved' || isExpiredCard)
  );

  const handlePrint = useCallback(
    async (mode: 'both' | 'front') => {
      if (!card || (isRevoked && !isAuthorizedAdmin)) return;
      if (mode === 'front') {
        document.body.classList.add('print-front-only');
      } else {
        document.body.classList.remove('print-front-only');
      }
      await ensureImagesAndFontsReady(frontExportRef.current);
      if (mode === 'both') {
        await ensureImagesAndFontsReady(backExportRef.current);
      }
      setTimeout(() => {
        window.print();
      }, 90);
    },
    [card, isRevoked, isAuthorizedAdmin]
  );

  const handleDownloadPdf = useCallback(
    async (targetPaperMode?: IdCardPrintPaperMode) => {
      const modeToExport = targetPaperMode || paperMode;
      if (!card || (isRevoked && !isAuthorizedAdmin)) return;
      if (!frontExportRef.current || !backExportRef.current) return;

      setIsExporting(true);
      try {
        await ensureImagesAndFontsReady(frontExportRef.current);
        await ensureImagesAndFontsReady(backExportRef.current);

        const frontPng = await toPng(frontExportRef.current, {
          pixelRatio: 4,
          cacheBust: true,
          backgroundColor: '#ffffff',
        });
        const backPng = await toPng(backExportRef.current, {
          pixelRatio: 4,
          cacheBust: true,
          backgroundColor: '#ffffff',
        });

        const pdf = buildMemberIdCardPdf({
          frontPngDataUrl: frontPng,
          backPngDataUrl: backPng,
          memberIdCode: card.memberIdCode,
          cardNumber: card.cardNumber,
          paperMode: modeToExport,
        });

        const filename =
          modeToExport === 'a4'
            ? `SAUDAS_ID_Card_${card.memberIdCode}_A4_Sheet.pdf`
            : `SAUDAS_ID_Card_${card.memberIdCode}_CR80.pdf`;

        pdf.save(filename);
        addToast({
          type: 'success',
          title:
            modeToExport === 'a4'
              ? 'A4 কাটিং শিট PDF ডাউনলোড সম্পন্ন হয়েছে'
              : 'CR80 আইডি কার্ড PDF ডাউনলোড সম্পন্ন হয়েছে',
          message:
            modeToExport === 'a4'
              ? 'সঠিক ৮৫.৬০ × ৫৩.৯৮ মিমি মাপে কাটিং গাইডসহ ১ পৃষ্ঠার A4 PDF সংরক্ষিত হয়েছে।'
              : 'পৃষ্ঠা-১ (সামনের দিক) ও পৃষ্ঠা-২ (পেছনের দিক) হিসেবে স্ট্যান্ডার্ড CR80 PDF সংরক্ষিত হয়েছে।',
        });
      } catch (err) {
        console.error('PDF generation failed:', err);
        addToast({
          type: 'error',
          title: 'PDF তৈরি করতে সমস্যা হয়েছে',
          message: 'অনুগ্রহ করে পুনরায় চেষ্টা করুন অথবা প্রিন্ট অপশন থেকে "Save as PDF" ব্যবহার করুন।',
        });
      } finally {
        setIsExporting(false);
      }
    },
    [card, isRevoked, isAuthorizedAdmin, paperMode, addToast]
  );

  // Execute requested initial action automatically once preloaded assets are ready
  useEffect(() => {
    if (!assetsReady || !isAuthorized || !card || initialActionFiredRef.current) return;
    if (initialAction === 'preview') return;
    initialActionFiredRef.current = true;

    const timer = setTimeout(() => {
      if (initialAction === 'download-pdf') {
        void handleDownloadPdf();
      } else if (initialAction === 'print-both') {
        void handlePrint('both');
      } else if (initialAction === 'print-front') {
        void handlePrint('front');
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [assetsReady, isAuthorized, card, initialAction, handleDownloadPdf, handlePrint]);

  if (!card) return null;

  if (!isAuthorized) {
    return createPortal(
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-xs">
        <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-7 text-center space-y-4 border border-slate-200">
          <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 mx-auto flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">ডিজিটাল আইডি কার্ড প্রবেশাধিকার সংরক্ষিত</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            এই ডিজিটাল সদস্য পরিচয়পত্রটি দেখার বা ডাউনলোড করার অনুমতি আপনার নেই। শুধুমাত্র অনুমোদিত সক্রিয় সদস্য নিজের কার্ড এবং নির্ধারিত এডমিন সকল কার্ড পরিচালনা করতে পারবেন।
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      </div>,
      document.body
    );
  }

  const { president: currentPresident, secretary: currentSecretary } =
    getOrganizationLeadership(members);
  const consentedBloodGroup = consentFilteredBloodGroup(card.bloodGroup, card.bloodGroupConsent);

  const faceProps: CardFaceRenderProps = {
    card,
    resolvedPhoto: resolvedPhoto || getDefaultAvatarDataUrl(card.fullName),
    resolvedLogo,
    qrDataUrl,
    consentedBloodGroup,
    presidentName: currentPresident.name,
    secretaryName: currentSecretary.name,
    officeAddress: contactSettings.centralOfficeAddress,
    hotlineNumber: contactSettings.hotlineNumber,
    email: contactSettings.email,
    onEnlargeQr: () => setShowEnlargeQrModal(true),
  };

  const renderCutGuideWrapper = (label: string, children: React.ReactNode) => {
    if (paperMode !== 'a4') {
      return children;
    }
    return (
      <div className="relative p-2.5 border border-dashed border-slate-400 rounded-lg bg-white/80">
        <p className="a4-only-guide text-[10px] font-bold text-slate-600 text-center mb-1.5">
          {label} • ৮৫.৬০ মিমি × ৫৩.৯৮ মিমি (দাগ বরাবর কাটুন)
        </p>
        {/* Subtle Corner Crop Marks */}
        <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-slate-800" />
        <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-slate-800" />
        <span className="pointer-events-none absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-slate-800" />
        <span className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-slate-800" />
        {children}
      </div>
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/80 backdrop-blur-xs print-modal-backdrop">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200 print-modal-box print:max-h-none print:overflow-visible">
        {/* Top Modal Controls (Sticky) */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3 bg-slate-900 text-white no-print">
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-bold text-xs sm:text-sm truncate">
                অফিসিয়াল ডিজিটাল সদস্য আইডি কার্ড (CR80 স্ট্যান্ডার্ড)
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                ৮৫.৬০ × ৫৩.৯৮ মিমি (১.৫৮৬ অনুপাত) • কার্ড নং: {card.cardNumber}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Paper Output Mode Selector */}
            <div className="inline-flex rounded-xl bg-slate-800 p-1 text-[11px] font-bold">
              <button
                type="button"
                data-testid="paper-mode-cr80-btn"
                onClick={() => setPaperMode('cr80')}
                className={`px-2 py-1 rounded-lg cursor-pointer transition ${
                  paperMode === 'cr80'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                CR80 (PVC)
              </button>
              <button
                type="button"
                data-testid="paper-mode-a4-btn"
                onClick={() => setPaperMode('a4')}
                className={`px-2 py-1 rounded-lg cursor-pointer transition ${
                  paperMode === 'a4'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                A4 কাটিং শিট
              </button>
            </div>

            {/* Side Preview Selector */}
            <div className="inline-flex rounded-xl bg-slate-800 p-1 text-[11px] font-bold">
              {[
                { key: 'both', label: 'দুই পাশ' },
                { key: 'front', label: 'সামনের দিক' },
                { key: 'back', label: 'পেছনের দিক' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setViewSide(tab.key as typeof viewSide)}
                  className={`px-2 py-1 rounded-lg cursor-pointer transition ${
                    viewSide === tab.key
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
              aria-label="আইডি কার্ড মডাল বন্ধ করুন"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Warning Banner if Suspended / Expired / Revoked */}
        {isRevoked && (
          <div className="shrink-0 bg-red-50 border-b border-red-200 px-4 sm:px-5 py-2.5 text-xs text-red-800 flex items-center gap-2 no-print">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              সতর্কতা: এই কার্ডটি বর্তমানে{' '}
              <strong>
                {card.status === 'suspended' || card.memberStatus === 'suspended'
                  ? 'সাময়িক স্থগিত'
                  : isExpiredCard
                  ? 'মেয়াদোত্তীর্ণ'
                  : 'নিষ্ক্রিয় / বাতিলকৃত'}
              </strong>{' '}
              অবস্থায় রয়েছে। {card.revokedReason ? `কারণ: ${card.revokedReason}` : ''}
            </span>
          </div>
        )}

        {/* Two-Sided CR80 Card Stage */}
        <div className="flex-1 overflow-y-auto overflow-x-auto overscroll-contain p-4 sm:p-6 bg-slate-100/90 printable-card-sheet">
          {paperMode === 'a4' && (
            <div className="a4-only-guide text-center mb-3">
              <p className="text-xs font-bold text-slate-800">
                SAUDAS ডিজিটাল সদস্য আইডি কার্ড — A4 প্রিন্ট ও কাটিং শিট
              </p>
              <p className="text-[11px] text-slate-500">
                প্রিন্ট সেটিংসে Scale: 100% Actual Size নির্বাচন করুন (Fit to Page বন্ধ রাখুন)
              </p>
            </div>
          )}

          <div
            className={`printable-cards-grid grid gap-6 items-start justify-center justify-items-center min-h-min ${
              paperMode === 'a4'
                ? 'grid-cols-1'
                : viewSide === 'both'
                ? 'grid-cols-1 md:grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {/* Front Side Container */}
            <div
              className={`printable-front-page flex-col items-center ${
                viewSide === 'back' ? 'hidden print:flex' : 'flex'
              }`}
            >
              <span className="no-print text-[11px] font-bold text-slate-600 mb-2">
                সামনের দিক (Front Side) • ৮৫.৬০ × ৫৩.৯৮ মিমি
              </span>
              {renderCutGuideWrapper(
                'সামনের দিক (Front Side)',
                <IdCardFrontFace ref={frontExportRef} {...faceProps} />
              )}
            </div>

            {/* Back Side Container */}
            <div
              className={`printable-back-page flex-col items-center ${
                viewSide === 'front' ? 'hidden print:flex' : 'flex'
              }`}
            >
              <span className="no-print text-[11px] font-bold text-slate-600 mb-2">
                পেছনের দিক (Back Side) • ৮৫.৬০ × ৫৩.৯৮ মিমি
              </span>
              {renderCutGuideWrapper(
                'পেছনের দিক (Back Side)',
                <IdCardBackFace ref={backExportRef} {...faceProps} onEnlargeQr={undefined} />
              )}
            </div>
          </div>
        </div>

        {/* Bottom Action Bar (Sticky) */}
        <div className="shrink-0 p-3 sm:p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="text-[11px] text-slate-600 space-y-0.5 leading-snug">
            <p className="font-semibold text-slate-800">
              {paperMode === 'cr80'
                ? 'CR80 PDF: পৃষ্ঠা-১ (শুধু সামনের দিক) ও পৃষ্ঠা-২ (শুধু পেছনের দিক), ঠিক ৮৫.৬০×৫৩.৯৮ মিমি।'
                : 'A4 শিট: ১ পৃষ্ঠায় সঠিক ৮৫.৬০×৫৩.৯৮ মিমি মাপে উভয় পাশ ও কাটিং গাইড থাকবে।'}
            </p>
            <p className="text-slate-500">
              প্রিন্ট গাইড: Scale 100% (Actual Size) ব্যবহার করুন · উভয় পাশ প্রিন্টে Duplex &ldquo;Flip on Short Edge&rdquo; নির্বাচন করুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
            >
              বন্ধ করুন
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadPdf(paperMode)}
              disabled={isExporting || !assetsReady || (isRevoked && !isAuthorizedAdmin)}
              data-testid="download-id-card-pdf-btn"
              className="px-3.5 py-2 rounded-xl bg-blue-800 hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-300" />
              <span>
                {isExporting
                  ? 'PDF তৈরি হচ্ছে...'
                  : paperMode === 'a4'
                  ? 'A4 শিট PDF ডাউনলোড'
                  : 'CR80 PDF ডাউনলোড'}
              </span>
            </button>

            {paperMode === 'cr80' && (
              <button
                type="button"
                onClick={() => void handleDownloadPdf('a4')}
                disabled={isExporting || !assetsReady || (isRevoked && !isAuthorizedAdmin)}
                data-testid="download-id-card-a4-pdf-btn"
                className="px-3 py-2 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-blue-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>A4 কাটিং PDF</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handlePrint('front')}
              disabled={!assetsReady || (isRevoked && !isAuthorizedAdmin)}
              className="px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>শুধু সামনের দিক</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePrint('both')}
              disabled={!assetsReady || (isRevoked && !isAuthorizedAdmin)}
              data-testid="print-id-card-both-btn"
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>প্রিন্ট করুন (দুই পাশ)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Enlarged QR Modal */}
      {showEnlargeQrModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/85 backdrop-blur-xs no-print">
          <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-6 text-center space-y-4 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                <QrCode className="w-5 h-5 text-emerald-600" />
                <span>সুরক্ষিত ভেরিফিকেশন কিউআর</span>
              </div>
              <button
                type="button"
                onClick={() => setShowEnlargeQrModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="বড় কিউআর কোড বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="w-60 h-60 mx-auto bg-white p-3 rounded-2xl border-2 border-slate-900 flex items-center justify-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="ভেরিফিকেশন কিউআর কোড"
                  className="w-full h-full object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
              )}
            </div>
            <div className="text-xs text-slate-600 bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-left space-y-1">
              <p className="font-bold text-emerald-950">গোপনীয়তা-সুরক্ষিত স্ক্যান আউটপুট:</p>
              <p>
                এই QR কোডে কেবল এনক্রিপ্টেড যাচাইকরণ টোকেন থাকে। স্ক্যান করলে অফিসিয়াল যাচাইকরণ পেজে সদস্য ({card.memberIdCode})-এর নাম, ছবি, পদবী, সম্মতি-প্রাপ্ত ফোন ও কার্ডের বৈধতা প্রদর্শিত হবে।
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <Link
                to={`/verify-card/${encodeURIComponent(card.verificationToken)}`}
                onClick={onClose}
                className="flex-1 min-h-[42px] py-2.5 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>যাচাই পেজ খুলুন</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowEnlargeQrModal(false)}
                className="flex-1 min-h-[42px] py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
