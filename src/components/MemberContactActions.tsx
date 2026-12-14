import React from 'react';
import { Phone } from 'lucide-react';
import { Member } from '../types';
import { resolveMemberPhoneVisibilityStatus, toBengaliNumber } from '../utils/logic';

interface MemberContactActionsProps {
  member?: Partial<Member>;
  visiblePhone?: string;
  whatsappUrl?: string;
  compact?: boolean;
  showCallButtonLabel?: boolean;
  className?: string;
}

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .16 5.33.16 11.9c0 2.1.55 4.15 1.59 5.96L0 24l6.31-1.65a11.86 11.86 0 0 0 5.75 1.47h.01c6.57 0 11.9-5.33 11.9-11.9 0-3.18-1.24-6.17-3.45-8.44ZM12.07 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.87 9.87 0 0 1-1.52-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 6.99c0 5.45-4.44 9.9-9.89 9.9Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
  </svg>
);

export { WhatsAppIcon };

export const MemberContactActions: React.FC<MemberContactActionsProps> = ({
  member,
  visiblePhone: explicitPhone,
  whatsappUrl: explicitWhatsappUrl,
  compact = false,
  showCallButtonLabel = false,
  className = '',
}) => {
  const resolved = member ? resolveMemberPhoneVisibilityStatus(member) : null;
  const phone = (explicitPhone !== undefined ? explicitPhone : resolved?.visiblePhone || '').trim();
  const waUrl = (
    explicitWhatsappUrl !== undefined ? explicitWhatsappUrl : resolved?.whatsappUrl || ''
  ).trim();

  if (!phone) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 min-w-0 ${className}`}>
      <a
        href={`tel:${phone.replace(/[^0-9+]/g, '')}`}
        className={`inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:text-emerald-800 hover:underline tabular-nums whitespace-nowrap transition-colors ${
          compact
            ? 'text-xs'
            : 'px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs no-underline'
        }`}
      >
        <Phone className="w-3.5 h-3.5 shrink-0" />
        <span>
          {showCallButtonLabel ? `কল: ${toBengaliNumber(phone)}` : toBengaliNumber(phone)}
        </span>
      </a>

      {waUrl && (
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`WhatsApp-এ যোগাযোগ করুন (${phone})`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0 shadow-xs transition-colors"
        >
          <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
          <span>WhatsApp</span>
        </a>
      )}
    </div>
  );
};
