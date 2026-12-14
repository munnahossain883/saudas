import React, { useRef, useState } from 'react';
import { DonationRecord } from '../types';
import { formatTaka, numberToBengaliWords, toBengaliNumber, getOrganizationLeadership } from '../utils/logic';
import { useApp } from '../contexts/AppContext';
import {
  X,
  Printer,
  Download,
  Sparkles,
  CheckCircle2,
  Clock,
  Heart,
} from 'lucide-react';

interface GratitudeCardModalProps {
  donation: DonationRecord | null;
  onClose: () => void;
}

export const GratitudeCardModal: React.FC<GratitudeCardModalProps> = ({
  donation,
  onClose,
}) => {
  const { members } = useApp();
  const { president: currentPresident, secretary: currentSecretary } = getOrganizationLeadership(members);
  const certRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);

  if (!donation) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    if (!certRef.current) return;
    setIsExporting(true);

    try {
      const el = certRef.current;
      const width = el.offsetWidth || 640;
      const height = el.offsetHeight || 440;

      const canvas = document.createElement('canvas');
      const scale = 2;
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.scale(scale, scale);
        // Creamy background
        ctx.fillStyle = '#fcfdfa';
        ctx.fillRect(0, 0, width, height);

        // Green border
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#065f46';
        ctx.strokeRect(10, 10, width - 20, height - 20);

        // Gold inner border
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#d97706';
        ctx.strokeRect(16, 16, width - 32, height - 32);

        // Top heading
        ctx.fillStyle = '#065f46';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('সামাজিক উন্নয়ন দাতব্য সংস্থা - সাউদাস', width / 2, 48);

        ctx.fillStyle = '#b45309';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText('কৃতজ্ঞতা ও সম্মাননা পত্র', width / 2, 75);

        ctx.fillStyle = '#475569';
        ctx.font = '12px sans-serif';
        ctx.fillText('মানবতার সেবায় আপনার অনন্য অবদান চিরস্মরণীয়', width / 2, 98);

        // Recipient Name
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 24px sans-serif';
        const displayName = donation.isAnonymous ? 'নাম প্রকাশে অনিচ্ছুক দাতা' : (donation.donorName || 'শুভাকাঙ্ক্ষী দাতা');
        ctx.fillText(displayName, width / 2, 160);

        // Text
        ctx.fillStyle = '#334155';
        ctx.font = '13px sans-serif';
        ctx.fillText(
          `সাউদাস-এর তহবিলে মোট ${formatTaka(donation.amount)} (${numberToBengaliWords(donation.amount)}) অনুদান প্রদানের জন্য`,
          width / 2,
          195
        );
        ctx.fillText(
          'আমরা আপনাকে আন্তরিক কৃতজ্ঞতা ও অন্তরের অন্তস্তল থেকে সম্মাননা জানাচ্ছি।',
          width / 2,
          218
        );

        // Details box
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(40, 240, width - 80, 50);
        ctx.fillStyle = '#475569';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`খাত: ${donation.purpose}`, 55, 260);
        ctx.fillText(`তারিখ: ${donation.paymentDate}`, 55, 278);
        ctx.textAlign = 'right';
        ctx.fillText(`পেমেন্ট মাধ্যম: ${donation.paymentMethod}`, width - 55, 260);
        ctx.fillText(`রেফারেন্স: SAUDAS-${donation.id.slice(0, 6).toUpperCase()}`, width - 55, 278);

        // Signatures (Dynamic from live database)
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(currentPresident.name, 130, height - 55);
        ctx.font = '10px sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.fillText('বর্তমান সভাপতি, সাউদাস', 130, height - 40);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(currentSecretary.name, width - 130, height - 55);
        ctx.font = '10px sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.fillText('বর্তমান সাধারণ সম্পাদক, সাউদাস', width - 130, height - 40);

        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `SAUDAS_Gratitude_${(donation.donorName || 'Donor').replace(/\s+/g, '_')}.png`;
        link.href = dataUrl;
        link.click();
      }
    } catch {
      window.print();
    } finally {
      setIsExporting(false);
    }
  };

  const certificateRefId = `SAUDAS-DON-${donation.id.slice(0, 6).toUpperCase()}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-xs overflow-y-auto print-modal-backdrop">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 animate-in zoom-in-95 my-8 print-modal-box">
        {/* Modal Controls (Hidden in Print) */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white no-print">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-sm sm:text-base">
              কৃতজ্ঞতা ও সম্মাননা কার্ড (Certificate of Honor)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-all cursor-pointer"
            aria-label="সম্মাননা কার্ড বন্ধ করুন"
            title="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Certificate Display Container */}
        <div className="p-4 sm:p-8 bg-slate-100 flex items-center justify-center overflow-x-auto">
          <div
            ref={certRef}
            className="printable-card-target w-full max-w-xl bg-[#fffdfa] rounded-2xl p-6 sm:p-10 border-4 border-emerald-800 shadow-xl relative text-slate-800 space-y-6"
            style={{
              backgroundImage: 'radial-gradient(circle at center, rgba(16, 185, 129, 0.03) 0%, rgba(255, 255, 255, 0) 70%)',
            }}
          >
            {/* Inner Decorative Golden Border */}
            <div className="absolute inset-2 border-2 border-amber-500/50 rounded-xl pointer-events-none" />

            {/* Corner Decorative Accents */}
            <div className="absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-amber-600 rounded-tl-sm pointer-events-none" />
            <div className="absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-amber-600 rounded-tr-sm pointer-events-none" />
            <div className="absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-amber-600 rounded-bl-sm pointer-events-none" />
            <div className="absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-amber-600 rounded-br-sm pointer-events-none" />

            {/* Certificate Header */}
            <div className="text-center space-y-1.5 relative">
              <div className="flex items-center justify-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-full bg-emerald-700 text-amber-300 flex items-center justify-center font-black text-sm shadow-sm">
                  সা
                </div>
                <div>
                  <h2 className="text-base sm:text-xl font-black text-emerald-900 tracking-wide">
                    সামাজিক উন্নয়ন দাতব্য সংস্থা - সাউদাস
                  </h2>
                  <p className="text-[10px] text-slate-500 font-medium">
                    Social Welfare Charity Organization (SAUDAS)
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-xs font-black shadow-xs">
                <Heart className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                <span>কৃতজ্ঞতা ও সম্মাননা পত্র</span>
                <Heart className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              </div>

              <p className="text-[11px] text-emerald-700 italic font-medium pt-1">
                "নিশ্চয়ই যারা গোপনে ও প্রকাশ্যে মানবকল্যাণে দান করে, তাদের জন্য রয়েছে মহাপুরস্কার।"
              </p>
            </div>

            {/* Donor Recognition Text */}
            <div className="text-center space-y-3 py-2">
              <p className="text-xs text-slate-600">
                মানবতার কল্যাণে অনন্য অবদান ও সহায়তার স্বীকৃতিস্বরূপ
              </p>

              {/* Donor Name Highlight */}
              <div className="text-xl sm:text-2xl font-black text-emerald-950 underline decoration-amber-400 decoration-2 underline-offset-8">
                {donation.isAnonymous ? 'নাম প্রকাশে অনিচ্ছুক দাতা (পরিচয় গোপন)' : (donation.donorName || 'শুভাকাঙ্ক্ষী দাতা')}
              </div>

              <p className="text-xs sm:text-sm text-slate-700 max-w-lg mx-auto leading-relaxed pt-2">
                সাউদাস-এর কল্যাণ তহবিলে{' '}
                <strong className="text-emerald-800 text-base font-black font-mono">
                  {formatTaka(donation.amount)}
                </strong>{' '}
                ({numberToBengaliWords(donation.amount)}) অনুদান প্রদানের মাধ্যমে অসহায় মানুষের মুখে হাসি ফোটানোর জন্য আপনাকে সাউদাস পরিবারের পক্ষ থেকে এই সম্মাননা স্মারক প্রদান করা হলো।
              </p>
            </div>

            {/* Donation Meta Info Card */}
            <div className="bg-slate-50/80 rounded-xl p-3 sm:p-4 border border-slate-200 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4 text-center">
              <div>
                <span className="text-[10px] text-slate-500 block">অনুদানের খাত</span>
                <strong className="text-slate-800 font-bold truncate block">
                  {donation.purpose}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">তারিখ</span>
                <strong className="text-slate-800 font-bold block">
                  {toBengaliNumber(donation.paymentDate)}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">পেমেন্ট মাধ্যম</span>
                <strong className="text-slate-800 font-bold block">
                  {donation.paymentMethod}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">যাচাইকৃত রেফারেন্স</span>
                <strong className="text-emerald-700 font-bold font-mono block">
                  {certificateRefId}
                </strong>
              </div>
            </div>

            {/* Status Indicator */}
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-center">
              {donation.status === 'approved' ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>কেন্দ্রীয় এডমিন কর্তৃক সফলভাবে যাচাইকৃত ও অনুমোদিত</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                  <Clock className="w-3.5 h-3.5" />
                  <span>অনুদান প্রক্রিয়াধীন ও পর্যালোচনায় রয়েছে</span>
                </span>
              )}
            </div>

            {/* Official Signatures & Seal (Dynamic Leadership) */}
            <div className="pt-4 border-t border-slate-200 flex items-end justify-between px-2">
              {/* President */}
              <div className="text-center">
                <div className="font-serif italic font-bold text-slate-800 text-sm border-b border-slate-400 pb-0.5 px-3">
                  {currentPresident.name}
                </div>
                <div className="text-[10px] text-slate-500 font-semibold mt-1">
                  বর্তমান সভাপতি, সাউদাস
                </div>
              </div>

              {/* Official Seal */}
              <div className="w-16 h-16 rounded-full border-2 border-emerald-700 p-1 flex flex-col items-center justify-center text-center rotate-[-6deg] bg-emerald-50/60 shadow-xs">
                <span className="text-[9px] font-black text-emerald-900 leading-tight">সাউদাস</span>
                <span className="text-[8px] text-amber-700 font-bold">অনুমোদিত</span>
                <span className="text-[7px] text-slate-500">কেন্দ্রীয় কার্যালয়</span>
              </div>

              {/* General Secretary */}
              <div className="text-center">
                <div className="font-serif italic font-bold text-slate-800 text-sm border-b border-slate-400 pb-0.5 px-3">
                  {currentSecretary.name}
                </div>
                <div className="text-[10px] text-slate-500 font-semibold mt-1">
                  বর্তমান সাধারণ সম্পাদক, সাউদাস
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Action Buttons (Hidden during Print) */}
        <div className="p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-end gap-3 no-print">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-bold transition-all cursor-pointer"
          >
            বন্ধ করুন
          </button>

          <button
            onClick={handleDownload}
            disabled={isExporting}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>{isExporting ? 'তৈরি হচ্ছে...' : 'কার্ড ডাউনলোড'}</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>প্রিন্ট করুন</span>
          </button>
        </div>
      </div>
    </div>
  );
};
