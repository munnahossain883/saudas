import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { toPng } from 'html-to-image';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Award,
  Calendar,
  Clock,
  Download,
  Droplet,
  ExternalLink,
  FileText,
  Globe,
  HeartHandshake,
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
  getCachedDataUrlSync,
  getDefaultAvatarDataUrl,
  hasImageUrlLoaded,
  markImageUrlLoaded,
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
  resolveIdCardContactLine,
  resolveIdCardDisplayExtras,
  resolveMemberPhotoAsset,
  resolveOrganizationLogoAsset,
  toBengaliNumber,
} from '../utils/logic';

export type IdCardInitialAction = 'preview' | 'download-pdf' | 'print-both' | 'print-front';

interface PrintableMemberCardModalProps {
  card: MemberIdCardRecord | null;
  initialAction?: IdCardInitialAction;
  onClose: () => void;
}

// Uniform Portrait CR80 Ratio (53.98 / 85.60 = 0.6306) applied identically to Front & Back
const PORTRAIT_CR80_CARD_STYLE: React.CSSProperties = {
  width: `${CR80_CARD_SPEC.screenPreviewWidthPx}px`,
  minWidth: `${CR80_CARD_SPEC.screenPreviewWidthPx}px`,
  maxWidth: `${CR80_CARD_SPEC.screenPreviewWidthPx}px`,
  height: `${CR80_CARD_SPEC.screenPreviewHeightPx}px`,
  minHeight: `${CR80_CARD_SPEC.screenPreviewHeightPx}px`,
  maxHeight: `${CR80_CARD_SPEC.screenPreviewHeightPx}px`,
  boxSizing: 'border-box',
};

const SaudasOfficialSeal: React.FC<{ sizeClass?: string }> = ({ sizeClass = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 120 120"
    className={`${sizeClass} select-none pointer-events-none`}
    aria-label="সাউদাস অফিসিয়াল সিল"
  >
    <circle cx="60" cy="60" r="54" fill="none" stroke="#1e3a8a" strokeWidth="2.5" strokeDasharray="4 2" />
    <circle cx="60" cy="60" r="46" fill="#ecfdf5" fillOpacity="0.9" stroke="#047857" strokeWidth="1.5" />
    <circle cx="60" cy="60" r="32" fill="none" stroke="#1d4ed8" strokeWidth="1" strokeOpacity="0.45" />
    <text x="60" y="29" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#1e3a8a">
      সামাজিক উন্নয়ন সংস্থা
    </text>
    <text x="60" y="57" textAnchor="middle" fontSize="13" fontWeight="900" fill="#065f46">
      SAUDAS
    </text>
    <text x="60" y="71" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#1d4ed8">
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
  joinedDate?: string | null;
  bloodDonorAvailable?: boolean | null;
  websiteHost?: string | null;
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
      joinedDate,
      bloodDonorAvailable,
      websiteHost,
      presidentName,
      secretaryName,
      hotlineNumber,
      email,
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
    const resolvedJoinedDate =
      joinedDate !== undefined ? (joinedDate || '').trim() || null : (card.joinedDate || '').trim() || null;
    const resolvedBloodDonor =
      bloodDonorAvailable !== undefined
        ? bloodDonorAvailable
        : typeof card.isAvailableForBlood === 'boolean'
        ? card.isAvailableForBlood
        : null;
    const displayIssueTime = (card.issueTime || '').trim();
    const displayHotline = (hotlineNumber || '').trim();
    const displayEmail = (email || '').trim();
    const displayWebsiteHost = (websiteHost || '').trim() || null;

    return (
      <div
        ref={ref}
        data-testid="id-card-front"
        style={PORTRAIT_CR80_CARD_STYLE}
        className="printable-card-target bg-white rounded-2xl shadow-xl border-2 border-emerald-700 overflow-hidden relative text-slate-800 flex flex-col justify-between shrink-0 select-none"
      >
        {isInactive && (
          <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center">
            <span
              className={`px-4 py-1.5 rounded-xl border-4 font-black text-base -rotate-12 bg-white/85 ${
                isSuspended
                  ? 'border-amber-600/85 text-amber-700'
                  : isExpired
                  ? 'border-orange-600/85 text-orange-700'
                  : 'border-red-600/85 text-red-600'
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

        {/* Dark Navy Top Lanyard Slot Border (Matched height with Back) */}
        <div className="bg-slate-900 h-[18px] shrink-0 flex items-center justify-center">
          <div className="w-12 h-1.5 rounded-full bg-slate-700 border border-slate-600" />
        </div>

        {/* Header: Emerald Green & Navy Gradient (Matched height with Back) */}
        <div
          className="text-white px-3 py-2 border-b-2 border-blue-400 shrink-0"
          style={{
            background: 'linear-gradient(135deg, #065f46 0%, #047857 52%, #1e3a8a 100%)',
          }}
        >
          <div className="flex items-center gap-2">
            <img
              src={resolvedLogo}
              alt="সাউদাস লোগো"
              onLoad={() => markImageUrlLoaded(resolvedLogo)}
              onError={(e) => {
                if (e.currentTarget.src !== `${window.location.origin}/icon.svg` && !resolvedLogo.endsWith('/icon.svg')) {
                  e.currentTarget.src = '/icon.svg';
                }
              }}
              className={`w-9 h-9 rounded-xl bg-white p-0.5 border border-blue-200/60 shrink-0 object-contain ${
                !hasImageUrlLoaded(resolvedLogo) ? 'animate-pulse' : ''
              }`}
            />
            <div className="min-w-0 text-left">
              <h2 className="text-[11px] font-black text-white leading-tight truncate">
                সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস
              </h2>
              <p className="text-[7px] font-bold tracking-wider text-blue-100 uppercase leading-tight mt-0.5 truncate">
                SOCIAL DEVELOPMENT AID ORGANIZATION – SAUDAS
              </p>
              <p className="text-[8.5px] text-emerald-200 font-semibold mt-0.5 leading-none">
                অফিসিয়াল ডিজিটাল সদস্য পরিচয়পত্র
              </p>
            </div>
          </div>
        </div>

        {/* Member ID & Status Strip (Matched height with Back) */}
        <div className="bg-gradient-to-r from-emerald-50 via-white to-blue-50 px-3 py-1 flex items-center justify-between text-[9.5px] font-bold border-b border-emerald-200 shrink-0">
          <span className="font-mono text-blue-950">{card.memberIdCode}</span>
          <span
            className={`flex items-center gap-1 ${
              isSuspended
                ? 'text-amber-700'
                : isExpired
                ? 'text-orange-700'
                : isRevoked
                ? 'text-red-700'
                : 'text-emerald-700'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            <span>
              {isSuspended
                ? 'সাময়িক স্থগিত'
                : isExpired
                ? 'মেয়াদোত্তীর্ণ'
                : isRevoked
                ? 'বাতিলকৃত'
                : 'সক্রিয় সদস্য ✓'}
            </span>
          </span>
        </div>

        {/* Main Identity Body */}
        <div className="px-3 py-1.5 flex flex-col items-center text-center flex-1 min-h-0 relative overflow-hidden">
          {/* Subtle Background Gradient & SAUDAS Logo Watermark */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-50/15 to-blue-50/40 pointer-events-none"
          />
          <img
            src={resolvedLogo}
            alt=""
            aria-hidden="true"
            className="absolute bottom-[46px] left-1/2 -translate-x-1/2 w-24 h-24 object-contain opacity-[0.07] pointer-events-none select-none"
          />

          <div className="relative z-10 w-full flex flex-col items-center flex-1 min-h-0">
            {/* Centered Member Photo & Blood Group Badge */}
            <div className="relative mb-1 shrink-0">
              <img
                src={resolvedPhoto}
                alt={card.fullName}
                onLoad={() => markImageUrlLoaded(resolvedPhoto)}
                onError={(e) => {
                  const fallback = getDefaultAvatarDataUrl(card.fullName);
                  if (e.currentTarget.src !== fallback) {
                    e.currentTarget.src = fallback;
                  }
                }}
                className={`w-[60px] h-[60px] rounded-2xl object-cover border-[2.5px] border-emerald-700 shadow-sm bg-slate-100 ${
                  !hasImageUrlLoaded(resolvedPhoto) ? 'animate-pulse bg-slate-200' : ''
                }`}
              />
              {consentedBloodGroup && (
                <span
                  data-testid="card-blood-group-badge"
                  className="absolute -bottom-1 -right-2 px-1.5 py-0.5 rounded-md bg-red-600 text-white text-[9px] font-black shadow-xs flex items-center gap-0.5 border border-white leading-none"
                >
                  <Droplet className="w-2.5 h-2.5 fill-white" />
                  <span>{consentedBloodGroup}</span>
                </span>
              )}
            </div>

            <h3 className="text-[12.5px] font-black text-slate-900 leading-tight truncate max-w-full">
              {card.fullName}
            </h3>
            <span className="mt-0.5 px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-900 text-[9px] font-bold border border-blue-200 truncate max-w-full leading-tight">
              {card.designation}
            </span>

            {/* Rounded Personal Details Information Card */}
            <div className="w-full mt-1 bg-slate-50/92 rounded-xl px-2.5 py-1 border border-slate-200 text-left space-y-[2px] text-[8.2px] leading-[1.24]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 shrink-0">কার্ড নং:</span>
                <span className="font-mono font-bold text-slate-900 truncate">{card.cardNumber}</span>
              </div>

              {displayUnifiedAddress && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 shrink-0">এলাকা / ঠিকানা:</span>
                  <span className="font-semibold text-slate-800 text-right truncate">
                    {displayUnifiedAddress}
                  </span>
                </div>
              )}

              {displayPhone && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 shrink-0">মোবাইল:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {toBengaliNumber(displayPhone)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 shrink-0">রক্তের গ্রুপ:</span>
                {consentedBloodGroup ? (
                  <span className="font-bold text-red-700">{consentedBloodGroup}</span>
                ) : (
                  <span className="text-slate-400">সম্মতি সংরক্ষিত</span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 flex items-center gap-1 shrink-0">
                  <Calendar className="w-2.5 h-2.5 text-emerald-700" />
                  ইস্যু তারিখ ও সময়:
                </span>
                <span className="font-semibold text-slate-800 text-right truncate">
                  {formatBengaliDate(card.issueDate)}
                  {displayIssueTime ? (
                    <span className="inline-flex items-center gap-0.5 ml-1 text-blue-800">
                      <Clock className="w-2 h-2" />
                      {toBengaliNumber(displayIssueTime)}
                    </span>
                  ) : null}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 shrink-0">মেয়াদোত্তীর্ণ:</span>
                <span className="font-bold text-emerald-800">{formatBengaliDate(card.expiryDate)}</span>
              </div>
            </div>

            {/* Enlarged QR Code (~24% larger inner QR + quiet zone) & Digital Verification */}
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
              className={`w-full mt-1.5 px-2 py-1.5 rounded-xl bg-gradient-to-r from-emerald-50/95 via-white to-blue-50/95 border border-emerald-300 flex items-center gap-2.5 text-left ${
                onEnlargeQr ? 'cursor-pointer hover:border-blue-400 transition' : ''
              }`}
              aria-label={onEnlargeQr ? 'যাচাইকরণ কিউআর কোড বড় করে দেখুন' : undefined}
            >
              <div
                data-testid="id-card-qr-box"
                className="w-14 h-14 bg-white rounded-xl p-[3px] border-[1.5px] border-slate-800 shadow-2xs shrink-0 flex items-center justify-center"
              >
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="সুরক্ষিত ভেরিফিকেশন কিউআর কোড"
                    data-testid="id-card-qr-image"
                    className="w-full h-full object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                ) : (
                  <QrCode className="w-6 h-6 text-emerald-700" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[9px] font-black text-blue-950 flex items-center gap-1">
                  <QrCode className="w-3 h-3 text-emerald-700 shrink-0" />
                  <span>সুরক্ষিত কিউআর যাচাই</span>
                </p>
                <p className="text-[7.4px] text-slate-600 leading-[1.28]">
                  স্ক্যান করে অফিসিয়াল পোর্টালে সদস্যের পরিচয়, পদবী, ছবি ও কার্ডের বর্তমান বৈধতা যাচাই করুন।
                </p>
              </div>
            </div>

            {/* Joining Date & Blood Donor Availability Strip (Rendered strictly from real data only) */}
            {(resolvedJoinedDate || resolvedBloodDonor !== null) && (
              <div
                data-testid="card-extras-strip"
                className={`w-full mt-1 grid gap-1.5 ${
                  resolvedJoinedDate && resolvedBloodDonor !== null ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {resolvedJoinedDate && (
                  <div
                    data-testid="card-joined-date-badge"
                    className="rounded-lg bg-blue-50/90 border border-blue-200/85 px-2 py-[3px] flex items-center justify-center gap-1 text-[7.4px] font-bold text-blue-950 leading-[1.3] min-w-0"
                  >
                    <Calendar className="w-2.5 h-2.5 text-blue-700 shrink-0" />
                    <span className="truncate">যোগদান: {formatBengaliDate(resolvedJoinedDate)}</span>
                  </div>
                )}

                {resolvedBloodDonor !== null && (
                  <div
                    data-testid="card-blood-donor-badge"
                    className={`rounded-lg border px-2 py-[3px] flex items-center justify-center gap-1 text-[7.4px] font-bold leading-[1.3] min-w-0 ${
                      resolvedBloodDonor
                        ? 'bg-red-50/90 border-red-200/90 text-red-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <Droplet
                      className={`w-2.5 h-2.5 shrink-0 ${
                        resolvedBloodDonor ? 'text-red-600 fill-red-500/80' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">
                      {resolvedBloodDonor ? 'রক্তদাতা: সক্রিয়' : 'রক্তদাতা: অনাগ্রহী'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Member Pledge Box (সদস্য অঙ্গীকার বক্স) */}
            <div
              data-testid="card-member-pledge-box"
              className="w-full mt-1 px-2.5 py-1 rounded-xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50/90 via-white/95 to-blue-50/90 text-center"
            >
              <p className="text-[7px] font-extrabold tracking-wide text-emerald-700 flex items-center justify-center gap-1 leading-[1.3]">
                <HeartHandshake className="w-2.5 h-2.5 text-emerald-700 shrink-0" />
                <span>সদস্য অঙ্গীকার</span>
              </p>
              <p className="text-[7.8px] font-bold text-blue-950 leading-[1.32]">
                “মানবতার সেবায়, মানুষের কল্যাণে আমরা অঙ্গীকারবদ্ধ।”
              </p>
            </div>

            {/* Compact Official Contact / Website Line */}
            {(displayWebsiteHost || displayEmail || displayHotline) && (
              <div
                data-testid="card-contact-line"
                className="w-full mt-1 flex items-center justify-center gap-2.5 text-[7px] font-semibold text-slate-600 leading-[1.3] truncate"
              >
                {displayWebsiteHost ? (
                  <span className="inline-flex items-center gap-0.5 text-blue-900 truncate">
                    <Globe className="w-2.5 h-2.5 text-emerald-700 shrink-0" />
                    <span className="truncate">{displayWebsiteHost}</span>
                  </span>
                ) : displayEmail ? (
                  <span className="inline-flex items-center gap-0.5 text-blue-900 truncate">
                    <Mail className="w-2.5 h-2.5 text-emerald-700 shrink-0" />
                    <span className="truncate">{displayEmail}</span>
                  </span>
                ) : null}
                {displayHotline && (
                  <span className="inline-flex items-center gap-0.5 text-slate-700 shrink-0">
                    <Phone className="w-2.5 h-2.5 text-blue-700 shrink-0" />
                    <span>{toBengaliNumber(displayHotline)}</span>
                  </span>
                )}
              </div>
            )}

            {/* Authorized Signatures & Official Seal (Pinned neatly at bottom) */}
            <div className="w-full mt-auto pt-1 border-t border-slate-200 flex items-end justify-between gap-1.5">
              <div className="flex-1 grid grid-cols-2 gap-1.5 text-center">
                <div>
                  <p className="font-serif italic text-blue-900 font-bold text-[8.2px] leading-none truncate">
                    {presidentName}
                  </p>
                  <div className="border-t border-dashed border-slate-400 pt-0.5 mt-0.5">
                    <p className="font-bold text-[7.3px] text-slate-900 leading-tight truncate">
                      {presidentName}
                    </p>
                    <p className="text-[6.6px] text-emerald-800 font-bold leading-none">সভাপতি</p>
                  </div>
                </div>
                <div>
                  <p className="font-serif italic text-blue-900 font-bold text-[8.2px] leading-none truncate">
                    {secretaryName}
                  </p>
                  <div className="border-t border-dashed border-slate-400 pt-0.5 mt-0.5">
                    <p className="font-bold text-[7.3px] text-slate-900 leading-tight truncate">
                      {secretaryName}
                    </p>
                    <p className="text-[6.6px] text-emerald-800 font-bold leading-none">সাধারণ সম্পাদক</p>
                  </div>
                </div>
              </div>
              <div className="shrink-0">
                <SaudasOfficialSeal sizeClass="w-9 h-9" />
              </div>
            </div>
          </div>
        </div>

        {/* Green-Blue Gradient Footer (Matched height with Back) */}
        <div
          className="text-white px-3 h-[30px] shrink-0 flex flex-col items-center justify-center text-center text-[7.5px] leading-tight border-t border-blue-400"
          style={{ background: 'linear-gradient(90deg, #065f46 0%, #1e3a8a 100%)' }}
        >
          <p className="font-bold text-white">সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস</p>
          <p className="text-blue-100 text-[6.8px]">ব্যক্তিগত পরিচয়পত্র • অননুমোদিত প্রকাশ ও অপব্যবহার নিষিদ্ধ</p>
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
      websiteHost,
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
      style={PORTRAIT_CR80_CARD_STYLE}
      className="printable-card-target bg-white rounded-2xl shadow-xl border-2 border-blue-800 overflow-hidden relative text-slate-800 flex flex-col justify-between shrink-0 select-none"
    >
      {/* Dark Navy Top Lanyard Slot Border (Matched height with Front) */}
      <div className="bg-slate-900 h-[18px] shrink-0 flex items-center justify-center">
        <div className="w-12 h-1.5 rounded-full bg-slate-700 border border-slate-600" />
      </div>

      {/* Back Header: Emerald Green & Navy Gradient (Matched height with Front) */}
      <div
        className="text-white px-3 py-2 border-b-2 border-emerald-400 shrink-0"
        style={{ background: 'linear-gradient(135deg, #1e3a8a 0%, #047857 52%, #065f46 100%)' }}
      >
        <div className="flex items-center gap-2">
          <img
            src={resolvedLogo}
            alt="সাউদাস লোগো"
            onLoad={() => markImageUrlLoaded(resolvedLogo)}
            onError={(e) => {
              if (e.currentTarget.src !== `${window.location.origin}/icon.svg` && !resolvedLogo.endsWith('/icon.svg')) {
                e.currentTarget.src = '/icon.svg';
              }
            }}
            className={`w-9 h-9 rounded-xl bg-white p-0.5 border border-emerald-200/60 shrink-0 object-contain ${
              !hasImageUrlLoaded(resolvedLogo) ? 'animate-pulse' : ''
            }`}
          />
          <div className="text-left min-w-0">
            <p className="text-[11px] font-black text-white leading-tight truncate">
              সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস
            </p>
            <p className="text-[7px] font-bold tracking-wider text-blue-100 uppercase leading-tight mt-0.5 truncate">
              SOCIAL DEVELOPMENT AID ORGANIZATION – SAUDAS
            </p>
            <p className="text-[8.5px] text-emerald-200 font-semibold mt-0.5 leading-none">
              সদস্যপদ তথ্য, বিধিমালা ও জরুরি যোগাযোগ
            </p>
          </div>
        </div>
      </div>

      {/* Member ID & Card Number Strip (Matched height with Front) */}
      <div className="bg-gradient-to-r from-blue-50 via-white to-emerald-50 px-3 py-1 flex items-center justify-between text-[9.5px] font-bold border-b border-blue-200 shrink-0">
        <span className="font-mono text-blue-950">{card.memberIdCode}</span>
        <span className="font-mono text-emerald-800">{card.cardNumber}</span>
      </div>

      {/* Back Content Body */}
      <div className="px-3 py-1.5 text-left flex-1 min-h-0 flex flex-col relative overflow-hidden">
        {/* Subtle Background Gradient & SAUDAS Logo Watermark */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-transparent via-blue-50/15 to-emerald-50/40 pointer-events-none"
        />
        <img
          src={resolvedLogo}
          alt=""
          aria-hidden="true"
          className="absolute bottom-[46px] left-1/2 -translate-x-1/2 w-24 h-24 object-contain opacity-[0.065] pointer-events-none select-none"
        />

        <div className="relative z-10 w-full flex-1 min-h-0 flex flex-col justify-between gap-1.5">
          {/* SAUDAS Organization Information */}
          <div className="bg-blue-50/80 border border-blue-200 rounded-xl px-2.5 py-1.5 text-[8px] text-slate-700 leading-[1.32]">
            <p className="font-bold text-blue-950 mb-0.5">সংস্থা পরিচিতি:</p>
            <p>
              সাউদাস একটি অলাভজনক সামাজিক উন্নয়ন ও মানবকল্যাণমূলক স্বেচ্ছাসেবী সংগঠন, যা স্বেচ্ছায় রক্তদান, দারিদ্র্য বিমোচন, শিক্ষা ও জরুরি চিকিৎসা সহায়তায় নিয়োজিত।
            </p>
          </div>

          {/* Emergency Contact & Central Office */}
          <div className="bg-slate-50/95 border border-slate-200 rounded-xl px-2.5 py-1.5 space-y-[2.5px] text-[8px] leading-[1.32]">
            <p className="font-bold text-emerald-900">কেন্দ্রীয় কার্যালয় ও জরুরি যোগাযোগ:</p>
            <p className="text-slate-700 flex items-start gap-1.5">
              <MapPin className="w-3 h-3 text-emerald-700 shrink-0 mt-0.5" />
              <span className="line-clamp-2">{officeAddress}</span>
            </p>
            {hotlineNumber && (
              <p className="text-slate-800 flex items-center gap-1.5 font-semibold">
                <Phone className="w-3 h-3 text-blue-800 shrink-0" />
                <span>জরুরি হটলাইন: {toBengaliNumber(hotlineNumber)}</span>
              </p>
            )}
            <p className="text-slate-700 flex items-center gap-1.5">
              <Mail className="w-3 h-3 text-emerald-700 shrink-0" />
              <span className="truncate">{email}</span>
            </p>
            {websiteHost && (
              <p className="text-blue-900 flex items-center gap-1.5 font-semibold">
                <Globe className="w-3 h-3 text-emerald-700 shrink-0" />
                <span className="truncate">পোর্টাল: {websiteHost}</span>
              </p>
            )}
          </div>

          {/* Membership Verification Instructions */}
          <div className="bg-emerald-50/90 border border-emerald-200 rounded-xl px-2.5 py-1.5 text-[8px] leading-[1.32] space-y-0.5">
            <p className="font-bold text-emerald-950">সদস্যপদ ও কার্ড যাচাই নির্দেশনা:</p>
            <p className="text-emerald-900 font-medium">
              ইস্যু: {formatBengaliDate(card.issueDate)} • মেয়াদোত্তীর্ণ: {formatBengaliDate(card.expiryDate)}
            </p>
            <p className="text-slate-600">
              সামনের QR কোড স্ক্যান করে অফিসিয়াল পোর্টালে কার্ডের রিয়েল-টাইম বৈধতা (সক্রিয় / স্থগিত / মেয়াদোত্তীর্ণ / বাতিল) যাচাই করুন।
            </p>
          </div>

          {/* Member Rights, Responsibilities & Important Rules */}
          <div className="bg-amber-50/90 border border-amber-200 rounded-xl px-2.5 py-1.5 space-y-[2.5px] text-[7.8px] leading-[1.3] text-slate-700">
            <p className="font-bold text-red-800 flex items-center gap-1 text-[8px]">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>সদস্যের দায়িত্ব ও গুরুত্বপূর্ণ শর্তাবলি:</span>
            </p>
            <ul className="list-disc pl-3.5 space-y-[1.5px]">
              <li>এই পরিচয়পত্র কেবল নির্ধারিত সদস্যের জন্য প্রযোজ্য এবং হস্তান্তরযোগ্য নয়।</li>
              <li>সদস্যপদ স্থগিত বা বাতিল হলে কার্ডটি তাৎক্ষণিকভাবে অকার্যকর গণ্য হবে।</li>
              <li>
                কার্ড হারিয়ে গেলে অবিলম্বে কেন্দ্রীয় দপ্তর
                {hotlineNumber ? ` (${toBengaliNumber(hotlineNumber)})` : ''}-এ জানান।
              </li>
            </ul>
          </div>

          {/* Member Pledge Affirmation Box on Back Side */}
          <div className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200/90 bg-gradient-to-r from-blue-50/90 via-white/95 to-emerald-50/90 text-center">
            <p className="text-[7.8px] font-bold text-emerald-950 leading-[1.32]">
              “মানবতার সেবায়, মানুষের কল্যাণে আমরা অঙ্গীকারবদ্ধ।”
            </p>
          </div>

          {/* Authorized Signatures & Official Seal (Matched bottom alignment with Front) */}
          <div className="w-full pt-1 border-t border-slate-200 flex items-end justify-between gap-1.5">
            <div className="flex-1 grid grid-cols-2 gap-1.5 text-center">
              <div>
                <p className="font-serif italic text-blue-900 font-bold text-[8.2px] leading-none truncate">
                  {presidentName}
                </p>
                <div className="border-t border-dashed border-slate-400 pt-0.5 mt-0.5">
                  <p className="font-bold text-[7.3px] text-slate-900 leading-tight truncate">
                    {presidentName}
                  </p>
                  <p className="text-[6.6px] text-emerald-800 font-bold leading-none">সভাপতি</p>
                </div>
              </div>
              <div>
                <p className="font-serif italic text-blue-900 font-bold text-[8.2px] leading-none truncate">
                  {secretaryName}
                </p>
                <div className="border-t border-dashed border-slate-400 pt-0.5 mt-0.5">
                  <p className="font-bold text-[7.3px] text-slate-900 leading-tight truncate">
                    {secretaryName}
                  </p>
                  <p className="text-[6.6px] text-emerald-800 font-bold leading-none">সাধারণ সম্পাদক</p>
                </div>
              </div>
            </div>
            <div className="shrink-0">
              <SaudasOfficialSeal sizeClass="w-9 h-9" />
            </div>
          </div>
        </div>
      </div>

      {/* Back Green-Blue Gradient Footer (Matched height with Front) */}
      <div
        className="text-white px-3 h-[30px] shrink-0 flex flex-col items-center justify-center text-center text-[7.5px] leading-tight border-t border-emerald-400"
        style={{ background: 'linear-gradient(90deg, #1e3a8a 0%, #065f46 100%)' }}
      >
        <p className="font-mono font-bold text-[9px] tracking-wider text-white">{card.cardNumber}</p>
        <p className="text-blue-100 text-[6.8px]">SAUDAS Official Verified Member Identity Card</p>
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

  const cardId = card?.id || '';
  const cardPhoto = card?.photo || '';
  const cardPhotoThumb = card?.photoThumbUrl || '';
  const cardPhotoUpdatedAt = card?.photoUpdatedAt || '';
  const cardVerificationToken = card?.verificationToken || '';
  const cardFullName = card?.fullName || '';
  const orgLogoUrl = contactSettings.logoUrl || '';
  const orgLogoUpdatedAt = contactSettings.logoUpdatedAt || '';

  const initialLogoAsset = resolveOrganizationLogoAsset({
    logoUrl: orgLogoUrl,
    logoUpdatedAt: orgLogoUpdatedAt,
  });
  const initialPhotoAsset = resolveMemberPhotoAsset(
    {
      photo: cardPhoto,
      photoThumbUrl: cardPhotoThumb,
      photoUpdatedAt: cardPhotoUpdatedAt,
    },
    true
  );

  const [viewSide, setViewSide] = useState<'both' | 'front' | 'back'>('both');
  const [paperMode, setPaperMode] = useState<IdCardPrintPaperMode>('cr80');
  const [isExporting, setIsExporting] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [resolvedPhoto, setResolvedPhoto] = useState<string>(
    () =>
      getCachedDataUrlSync(initialPhotoAsset.src) ||
      initialPhotoAsset.src ||
      getDefaultAvatarDataUrl(cardFullName || 'স')
  );
  const [resolvedLogo, setResolvedLogo] = useState<string>(
    () => getCachedDataUrlSync(initialLogoAsset.primarySrc) || initialLogoAsset.primarySrc
  );
  const [assetsReady, setAssetsReady] = useState(false);
  const [showEnlargeQrModal, setShowEnlargeQrModal] = useState(false);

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
    if (!cardId || !isAuthorized) return;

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
  }, [cardId, isAuthorized, paperMode]);

  // Synchronously render cached/versioned assets immediately while warming DataURLs & QR for PDF/Print
  useEffect(() => {
    if (!cardId || !isAuthorized) {
      setQrDataUrl('');
      setAssetsReady(false);
      return;
    }

    let cancelled = false;
    initialActionFiredRef.current = false;

    const logoAsset = resolveOrganizationLogoAsset({
      logoUrl: orgLogoUrl,
      logoUpdatedAt: orgLogoUpdatedAt,
    });
    const photoAsset = resolveMemberPhotoAsset(
      {
        photo: cardPhoto,
        photoThumbUrl: cardPhotoThumb,
        photoUpdatedAt: cardPhotoUpdatedAt,
      },
      true
    );

    const immediatePhoto =
      getCachedDataUrlSync(photoAsset.src) ||
      photoAsset.src ||
      getDefaultAvatarDataUrl(cardFullName || 'স');
    const immediateLogo =
      getCachedDataUrlSync(logoAsset.primarySrc) || logoAsset.primarySrc;

    setResolvedPhoto(immediatePhoto);
    setResolvedLogo(immediateLogo);

    const verifyOrigin =
      typeof window !== 'undefined' ? window.location.origin : 'https://saudas.org';
    const verifyUrl = formatSecureQrVerifyUrl(cardVerificationToken, verifyOrigin);

    QRCode.toDataURL(verifyUrl, {
      width: 512,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((qr) => {
        if (!cancelled) {
          setQrDataUrl(qr);
          setAssetsReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAssetsReady(true);
        }
      });

    Promise.all([
      preloadImageAsDataUrl(photoAsset.src, cardFullName || 'স', {
        version: photoAsset.version,
        preferOriginalOnCorsFailure: true,
      }),
      preloadImageAsDataUrl(logoAsset.primarySrc, 'SAUDAS', {
        version: logoAsset.version,
        fallbackSrc: logoAsset.fallbackSrc,
        preferOriginalOnCorsFailure: true,
      }),
    ])
      .then(([safePhoto, safeLogo]) => {
        if (cancelled) return;
        setResolvedPhoto(safePhoto || getDefaultAvatarDataUrl(cardFullName || 'স'));
        setResolvedLogo(safeLogo || logoAsset.fallbackSrc);
      })
      .catch(() => {
        // Keep immediate rendered URLs intact on transient preload errors
      });

    return () => {
      cancelled = true;
    };
  }, [
    cardId,
    cardPhoto,
    cardPhotoThumb,
    cardPhotoUpdatedAt,
    cardVerificationToken,
    cardFullName,
    orgLogoUrl,
    orgLogoUpdatedAt,
    isAuthorized,
  ]);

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
          cacheBust: false,
          backgroundColor: '#ffffff',
        });
        const backPng = await toPng(backExportRef.current, {
          pixelRatio: 4,
          cacheBust: false,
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
              ? 'সঠিক ৫৩.৯৮ × ৮৫.৬০ মিমি Portrait মাপে কাটিং গাইডসহ ১ পৃষ্ঠার A4 PDF সংরক্ষিত হয়েছে।'
              : 'পৃষ্ঠা-১ (সামনের দিক) ও পৃষ্ঠা-২ (পেছনের দিক) হিসেবে স্ট্যান্ডার্ড ৫৩.৯৮ × ৮৫.৬০ মিমি PDF সংরক্ষিত হয়েছে।',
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
  const displayExtras = resolveIdCardDisplayExtras(card, members, currentMemberProfile);
  const contactLine = resolveIdCardContactLine({
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    email: contactSettings.email,
    hotlineNumber: contactSettings.hotlineNumber,
  });

  const faceProps: CardFaceRenderProps = {
    card,
    resolvedPhoto: resolvedPhoto || getDefaultAvatarDataUrl(card.fullName),
    resolvedLogo,
    qrDataUrl,
    consentedBloodGroup,
    joinedDate: displayExtras.joinedDate,
    bloodDonorAvailable: displayExtras.bloodDonorAvailable,
    websiteHost: contactLine.websiteHost,
    presidentName: currentPresident.name,
    secretaryName: currentSecretary.name,
    officeAddress: contactSettings.centralOfficeAddress,
    hotlineNumber: contactLine.hotlineNumber || '',
    email: contactLine.email || '',
    onEnlargeQr: () => setShowEnlargeQrModal(true),
  };

  const renderCardSlot = (label: string, children: React.ReactNode) => {
    if (paperMode !== 'a4') {
      return <div className="id-card-print-slot">{children}</div>;
    }
    return (
      <div className="relative p-2.5 border border-dashed border-slate-400 rounded-xl bg-white/85">
        <p className="a4-only-guide text-[10px] font-bold text-slate-700 text-center mb-1.5">
          {label} • ৫৩.৯৮ × ৮৫.৬০ মিমি (দাগ বরাবর কাটুন)
        </p>
        <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-slate-800" />
        <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-slate-800" />
        <span className="pointer-events-none absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-slate-800" />
        <span className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-slate-800" />
        <div className="id-card-print-slot">{children}</div>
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
                অফিসিয়াল ডিজিটাল সদস্য আইডি কার্ড (দুই পাশ • Portrait CR80)
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                ৫৩.৯৮ × ৮৫.৬০ মিমি (অনুপাত ০.৬৩০৬) • কার্ড নং: {card.cardNumber}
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

        {/* Two-Sided Portrait CR80 Card Stage */}
        <div className="flex-1 overflow-y-auto overflow-x-auto overscroll-contain p-3 sm:p-6 bg-slate-100/90 printable-card-sheet">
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
              viewSide === 'both' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {/* Front Side Container */}
            <div
              className={`printable-front-page flex-col items-center ${
                viewSide === 'back' ? 'hidden print:flex' : 'flex'
              }`}
            >
              <span className="no-print text-[11px] font-bold text-slate-600 mb-2">
                সামনের দিক (Front Side) • ৫৩.৯৮ × ৮৫.৬০ মিমি
              </span>
              {renderCardSlot(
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
                পেছনের দিক (Back Side) • ৫৩.৯৮ × ৮৫.৬০ মিমি
              </span>
              {renderCardSlot(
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
                ? 'CR80 PDF: পৃষ্ঠা-১ (শুধু সামনের দিক) ও পৃষ্ঠা-২ (শুধু পেছনের দিক), ঠিক ৫৩.৯৮ × ৮৫.৬০ মিমি Portrait।'
                : 'A4 শিট: ১ পৃষ্ঠায় সঠিক ৫৩.৯৮ × ৮৫.৬০ মিমি মাপে উভয় পাশ ও কাটিং গাইড থাকবে।'}
            </p>
            <p className="text-slate-500">
              প্রিন্ট গাইড: Scale 100% (Actual Size) ব্যবহার করুন · উভয় পাশ প্রিন্টে Duplex &ldquo;Flip on Long Edge&rdquo; নির্বাচন করুন।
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
