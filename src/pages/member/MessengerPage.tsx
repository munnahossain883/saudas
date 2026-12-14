import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  EyeOff,
  Flag,
  ImagePlus,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { ImageUploadField } from '../../components/ImageUploadField';
import { MemberAvatar } from '../../components/MemberAvatar';
import { MembershipVerificationErrorCard } from '../../components/MembershipVerificationErrorCard';
import { useApp } from '../../contexts/AppContext';
import {
  reportOrModerateMessageDoc,
  sendChatMessageDoc,
} from '../../services/firestoreService';
import { ChatMessage } from '../../types';

const CHANNELS: { key: ChatMessage['category']; label: string }[] = [
  { key: 'general', label: 'সাধারণ আলোচনা' },
  { key: 'blood_urgent', label: 'জরুরি রক্তদান সমন্বয়' },
  { key: 'announcement', label: 'সদস্য ঘোষণা' },
];

export const MessengerPage: React.FC = () => {
  const {
    authReady,
    membershipLoading,
    centralMembershipStatus,
    membershipState,
    retryMembershipVerification,
    firebaseUser,
    isApprovedMember,
    hasPermission,
    isSuperAdmin,
    currentMemberProfile,
    messages,
    addToast,
  } = useApp();

  const canModerateMessages = isSuperAdmin || hasPermission('messenger.moderate');

  const [category, setCategory] = useState<ChatMessage['category']>('general');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const visibleMessages = useMemo(
    () => messages.filter((m) => m.category === category && !m.moderatedHidden),
    [messages, category]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, category]);

  if (!authReady || (firebaseUser && membershipLoading)) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">সদস্যপদ তথ্য যাচাই করা হচ্ছে...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-emerald-700 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">সদস্য মেসেঞ্জার সংরক্ষিত</h1>
          <p className="text-sm text-slate-600">
            কমিউনিটি মেসেঞ্জারে অংশ নিতে আপনার অনুমোদিত সদস্য অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।
          </p>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold"
          >
            সাইন ইন করুন
          </Link>
        </div>
      </div>
    );
  }

  if (membershipState.verificationError) {
    return (
      <MembershipVerificationErrorCard
        membershipState={membershipState}
        onRetry={retryMembershipVerification}
      />
    );
  }

  if (!isApprovedMember) {
    const isUnapplied = centralMembershipStatus === 'registered_user';
    const isRestricted =
      centralMembershipStatus === 'suspended_member' ||
      centralMembershipStatus === 'banned_member' ||
      centralMembershipStatus === 'expired_member';
    const statusLabel = membershipState.statusLabelBn;
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">শুধুমাত্র অনুমোদিত সদস্যদের জন্য</h1>
          <p className="text-sm text-slate-600">
            আপনার অ্যাকাউন্টের বর্তমান অবস্থা: <strong>{statusLabel}</strong>। অনুমোদন সম্পন্ন হলে আপনি মেসেঞ্জারে যুক্ত হতে পারবেন।
          </p>
          {membershipState.statusReason && (
            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2">
              কারণ: {membershipState.statusReason}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              to="/dashboard"
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
            >
              ড্যাশবোর্ডে ফিরুন
            </Link>
            {isRestricted ? (
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                যোগাযোগ করুন
              </Link>
            ) : isUnapplied ? (
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                সদস্যপদ আবেদন করুন
              </Link>
            ) : (
              <Link
                to="/application-status"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                আবেদনের অবস্থা দেখুন
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || uploadBusy || (!content.trim() && !imageUrl)) return;
    setSending(true);
    try {
      await sendChatMessageDoc({
        conversationId: `saudas_${category}`,
        senderUid: firebaseUser.uid,
        senderName: currentMemberProfile?.name || firebaseUser.displayName || 'সদস্য',
        senderDesignation: currentMemberProfile?.designation || 'সদস্য',
        senderAvatar: currentMemberProfile?.photo || '',
        content: content.trim() || 'ছবি পাঠানো হয়েছে',
        imageUrl: imageUrl || undefined,
        category,
      });
      setContent('');
      setImageUrl('');
      setAttachOpen(false);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'বার্তা পাঠানো যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSending(false);
    }
  };

  const handleReport = async (msgId: string) => {
    try {
      await reportOrModerateMessageDoc(msgId, { reported: true });
      addToast({ type: 'info', title: 'বার্তাটি এডমিনের নিকট রিপোর্ট করা হয়েছে' });
    } catch {
      addToast({ type: 'error', title: 'রিপোর্ট করা যায়নি' });
    }
  };

  const handleModerateHide = async (msgId: string) => {
    try {
      await reportOrModerateMessageDoc(msgId, { moderatedHidden: true });
      addToast({ type: 'success', title: 'বার্তাটি চ্যাট থেকে আড়াল করা হয়েছে' });
    } catch {
      addToast({ type: 'error', title: 'মডারেশন ব্যর্থ হয়েছে' });
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-4">
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden flex flex-col h-[76vh] min-h-[520px]">
        {/* Header & Channel Tabs */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">সাউদাস সদস্য কমিউনিটি মেসেঞ্জার</h1>
            <p className="text-xs text-slate-500">অনুমোদিত সদস্যদের রিয়েল-টাইম সমন্বয় চ্যানেল</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CHANNELS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(c.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  category === c.key ? 'bg-emerald-700 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/40">
          {visibleMessages.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="এই চ্যানেলে এখনো কোনো বার্তা নেই"
              description="প্রথম বার্তা পাঠিয়ে সদস্যদের সাথে আলোচনা শুরু করুন।"
            />
          ) : (
            visibleMessages.map((msg) => {
              const isMine = msg.senderUid === firebaseUser.uid;
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isMine ? 'flex-row-reverse' : ''}`}
                >
                  <MemberAvatar
                    src={msg.senderAvatar || currentMemberProfile?.photo}
                    name={msg.senderName}
                    className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                  />
                  <div className={`max-w-[78%] space-y-1 ${isMine ? 'items-end flex flex-col' : ''}`}>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 px-1">
                      <strong className="text-slate-800">{msg.senderName}</strong>
                      <span>({msg.senderDesignation})</span>
                      <span>• {msg.timestamp}</span>
                    </div>

                    <div
                      className={`rounded-2xl px-4 py-2.5 text-sm space-y-2 ${
                        isMine
                          ? 'bg-emerald-700 text-white rounded-tr-sm'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                      }`}
                    >
                      {msg.imageUrl && (
                        <img
                          src={msg.imageUrl}
                          alt="সংযুক্ত ছবি"
                          className="max-w-xs rounded-xl border border-black/10"
                        />
                      )}
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    </div>

                    <div className="flex items-center gap-2 px-1">
                      {msg.reported && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
                          <AlertTriangle className="w-3 h-3" />
                          রিপোর্টকৃত
                        </span>
                      )}
                      {!isMine && !msg.reported && (
                        <button
                          type="button"
                          onClick={() => handleReport(msg.id)}
                          className="text-[11px] text-slate-400 hover:text-amber-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Flag className="w-3 h-3" />
                          <span>রিপোর্ট</span>
                        </button>
                      )}
                      {canModerateMessages && (
                        <button
                          type="button"
                          onClick={() => handleModerateHide(msg.id)}
                          className="text-[11px] text-red-500 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <EyeOff className="w-3 h-3" />
                          <span>আড়াল করুন</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <form onSubmit={handleSend} className="p-3 sm:p-4 border-t border-slate-200 bg-white space-y-2.5">
          {(attachOpen || Boolean(imageUrl) || uploadBusy) && (
            <ImageUploadField
              folder="chat"
              previewVariant="square"
              compact
              buttonLabel="চ্যাটের ছবি নির্বাচন করুন"
              value={imageUrl}
              onChange={setImageUrl}
              onBusyChange={setUploadBusy}
              disabled={sending}
            />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAttachOpen((v) => !v)}
              aria-expanded={attachOpen}
              disabled={sending || uploadBusy}
              className={`p-2.5 rounded-xl border transition cursor-pointer shrink-0 ${
                attachOpen || imageUrl
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 hover:bg-slate-50 text-slate-600'
              }`}
              title="ছবি সংযুক্ত করুন"
            >
              <ImagePlus className="w-5 h-5" />
            </button>

            <input
              type="text"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="আপনার বার্তা লিখুন..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />

            <button
              type="submit"
              disabled={sending || uploadBusy || (!content.trim() && !imageUrl)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold cursor-pointer transition shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{uploadBusy ? 'আপলোড...' : 'পাঠান'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
