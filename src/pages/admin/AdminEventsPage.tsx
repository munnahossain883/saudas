import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { resolveMediaUrl, SAUDAS_MEDIA } from '../../assets/media';
import { ImageUploadField } from '../../components/ImageUploadField';
import { useApp } from '../../contexts/AppContext';
import {
  deleteEventDoc,
  recordAuditLog,
  saveAndTransitionEventProposalDoc,
  upsertEventDoc,
} from '../../services/firestoreService';
import { EventCategory, EventProgram, EventProposal, EventProposalStatus } from '../../types';
import {
  formatBengaliDate,
  getEventProposalStatusBadgeClass,
  getEventProposalStatusLabelBn,
  getStatusLabelBn,
  toBengaliNumber,
} from '../../utils/logic';

const CATEGORY_OPTIONS: { value: EventCategory; label: string }[] = [
  { value: 'community', label: 'সামাজিক উন্নয়ন' },
  { value: 'blood_camp', label: 'রক্তদান ক্যাম্প' },
  { value: 'food_distribution', label: 'খাদ্য ও শীতবস্ত্র' },
  { value: 'medical', label: 'চিকিৎসা সহায়তা' },
  { value: 'education', label: 'শিক্ষা কার্যক্রম' },
  { value: 'relief', label: 'জরুরি ত্রাণ' },
];

const PROPOSAL_STATUS_OPTIONS: { value: EventProposalStatus; label: string }[] = [
  { value: 'pending_review', label: 'পর্যালোচনা অপেক্ষমাণ' },
  { value: 'approved_scheduled', label: 'অনুমোদিত ও আসন্ন (হোমপেজে প্রকাশিত হবে)' },
  { value: 'completed', label: 'সম্পন্ন (সম্পন্ন কর্মসূচিতে প্রকাশিত হবে)' },
  { value: 'rejected', label: 'প্রত্যাখ্যাত' },
  { value: 'cancelled', label: 'বাতিলকৃত' },
];

export const AdminEventsPage: React.FC = () => {
  const {
    firebaseUser,
    currentMemberProfile,
    events,
    eventProposals,
    hasPermission,
    isSuperAdmin,
    addToast,
  } = useApp();

  const canCreateEvent = isSuperAdmin || hasPermission('events.create');
  const canEditEvent = isSuperAdmin || hasPermission('events.edit');
  const canDeleteEvent = isSuperAdmin || hasPermission('events.delete');

  // Create Direct Event State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('community');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('সকাল ১০:০০ ঘটিকা');
  const [location, setLocation] = useState('');
  const [budget, setBudget] = useState('');
  const [registrationDetails, setRegistrationDetails] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<EventProgram['status']>('upcoming');
  const [bannerImage, setBannerImage] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  // Proposal Review & Edit Modal State
  const [editingProposal, setEditingProposal] = useState<EventProposal | null>(null);
  const [propForm, setPropForm] = useState({
    title: '',
    category: 'community' as EventCategory,
    date: '',
    time: '',
    location: '',
    budget: '',
    organizer: '',
    registrationDetails: '',
    description: '',
    bannerImage: '',
    adminNotes: '',
    status: 'pending_review' as EventProposalStatus,
  });
  const [propUploadBusy, setPropUploadBusy] = useState(false);
  const [savingProposal, setSavingProposal] = useState(false);

  // Existing Event Edit Modal State
  const [editingEvent, setEditingEvent] = useState<EventProgram | null>(null);
  const [evtForm, setEvtForm] = useState({
    title: '',
    category: 'community' as EventCategory,
    date: '',
    time: '',
    location: '',
    budget: '',
    organizer: '',
    registrationDetails: '',
    description: '',
    bannerImage: '',
    status: 'upcoming' as EventProgram['status'],
    published: true,
  });
  const [evtUploadBusy, setEvtUploadBusy] = useState(false);
  const [savingEventEdit, setSavingEventEdit] = useState(false);

  const sortedProposals = useMemo(
    () =>
      eventProposals
        .slice()
        .sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || '')),
    [eventProposals]
  );

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadBusy || !title.trim() || !location.trim() || !description.trim()) return;
    setSaving(true);
    try {
      const id = `evt_${Date.now()}`;
      const evt: EventProgram = {
        id,
        title: title.trim(),
        description: description.trim(),
        date,
        time: time.trim(),
        location: location.trim(),
        category,
        bannerImage: bannerImage || SAUDAS_MEDIA.heroHumanitarian,
        organizer: 'সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস',
        budget: budget.trim(),
        registrationDetails: registrationDetails.trim(),
        status,
        published: true,
        postedBy: currentMemberProfile?.name || 'তথ্য ও ইভেন্ট এডমিন',
        postedByUid: firebaseUser?.uid,
      };
      await upsertEventDoc(evt, true);
      await recordAuditLog('CREATE_EVENT', 'events', id, undefined, { title: evt.title });
      addToast({ type: 'success', title: 'নতুন ইভেন্ট প্রকাশিত হয়েছে' });
      setTitle('');
      setLocation('');
      setBudget('');
      setRegistrationDetails('');
      setDescription('');
      setBannerImage('');
    } catch (err) {
      addToast({
        type: 'error',
        title: 'সংরক্ষণ ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSaving(false);
    }
  };

  const openProposalModal = (prop: EventProposal) => {
    setEditingProposal(prop);
    const normalizedStatus: EventProposalStatus =
      prop.status === 'pending'
        ? 'pending_review'
        : prop.status === 'approved'
        ? 'approved_scheduled'
        : prop.status;
    setPropForm({
      title: prop.title,
      category: prop.category,
      date: prop.date,
      time: prop.time || '',
      location: prop.location,
      budget: prop.budget || '',
      organizer: prop.organizer || prop.proposerName,
      registrationDetails: prop.registrationDetails || '',
      description: prop.description,
      bannerImage: prop.bannerImage || '',
      adminNotes: prop.adminNotes || '',
      status: normalizedStatus,
    });
  };

  const handleSaveProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProposal || savingProposal || propUploadBusy) return;
    setSavingProposal(true);
    try {
      await saveAndTransitionEventProposalDoc({
        proposal: editingProposal,
        updates: {
          title: propForm.title.trim(),
          category: propForm.category,
          date: propForm.date,
          time: propForm.time.trim(),
          location: propForm.location.trim(),
          budget: propForm.budget.trim(),
          organizer: propForm.organizer.trim(),
          registrationDetails: propForm.registrationDetails.trim(),
          description: propForm.description.trim(),
          bannerImage: propForm.bannerImage || SAUDAS_MEDIA.heroHumanitarian,
          adminNotes: propForm.adminNotes.trim(),
          status: propForm.status,
        },
        reviewerUid: firebaseUser?.uid,
        reviewerName:
          currentMemberProfile?.name || firebaseUser?.displayName || firebaseUser?.email || 'প্রশাসক',
      });
      addToast({
        type: 'success',
        title: `প্রস্তাবনা সংরক্ষিত হয়েছে (${getEventProposalStatusLabelBn(propForm.status)})`,
      });
      setEditingProposal(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'প্রস্তাবনা আপডেট ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSavingProposal(false);
    }
  };

  const openEventEditModal = (evt: EventProgram) => {
    setEditingEvent(evt);
    setEvtForm({
      title: evt.title,
      category: evt.category,
      date: evt.date,
      time: evt.time || '',
      location: evt.location,
      budget: evt.budget || '',
      organizer: evt.organizer || 'সাউদাস',
      registrationDetails: evt.registrationDetails || '',
      description: evt.description,
      bannerImage: evt.bannerImage || '',
      status: evt.status,
      published: Boolean(evt.published),
    });
  };

  const handleSaveEventEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent || savingEventEdit || evtUploadBusy) return;
    setSavingEventEdit(true);
    try {
      const updated: EventProgram = {
        ...editingEvent,
        title: evtForm.title.trim(),
        category: evtForm.category,
        date: evtForm.date,
        time: evtForm.time.trim(),
        location: evtForm.location.trim(),
        budget: evtForm.budget.trim(),
        organizer: evtForm.organizer.trim(),
        registrationDetails: evtForm.registrationDetails.trim(),
        description: evtForm.description.trim(),
        bannerImage: evtForm.bannerImage || SAUDAS_MEDIA.heroHumanitarian,
        status: evtForm.status,
        published: evtForm.published,
      };
      await upsertEventDoc(updated, false);
      await recordAuditLog(
        'UPDATE_EVENT',
        'events',
        editingEvent.id,
        { status: editingEvent.status, published: editingEvent.published },
        { status: updated.status, published: updated.published, title: updated.title }
      );
      addToast({ type: 'success', title: 'ইভেন্টের তথ্য হালনাগাদ হয়েছে' });
      setEditingEvent(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'ইভেন্ট আপডেট ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSavingEventEdit(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    try {
      await deleteEventDoc(id);
      await recordAuditLog('DELETE_EVENT', 'events', id);
      addToast({ type: 'info', title: 'ইভেন্ট মুছে ফেলা হয়েছে' });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'মুছে ফেলা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ইভেন্ট ও সদস্য প্রস্তাবনা ব্যবস্থাপনা</h1>
        <p className="text-xs text-slate-500">
          সদস্যদের প্রস্তাবনা পর্যালোচনা ও সম্পাদনা করে অনুমোদন করুন, এবং হোমপেজে আসন্ন ও সম্পন্ন কর্মসূচি প্রকাশ করুন।
        </p>
      </div>

      {/* Create Event Form */}
      {canCreateEvent && (
        <form onSubmit={handleCreateEvent} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-700" />
            <span>নতুন কর্মসূচি / ইভেন্ট প্রকাশ করুন</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ইভেন্টের শিরোনাম *"
              className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EventCategory)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="text"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="সময়"
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="স্থান *"
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as EventProgram['status'])}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="upcoming">আসন্ন কর্মসূচি</option>
              <option value="completed">সম্পন্ন হয়েছে</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="সম্ভাব্য বাজেট (ঐচ্ছিক, যেমন: ৫০,০০০ টাকা)"
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="text"
              value={registrationDetails}
              onChange={(e) => setRegistrationDetails(e.target.value)}
              placeholder="অংশগ্রহণ বা নিবন্ধন নির্দেশনা (ঐচ্ছিক)"
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="কর্মসূচির বিস্তারিত বিবরণ লিখুন..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
          />

          <ImageUploadField
            label="কর্মসূচির ব্যানার ছবি (ঐচ্ছিক)"
            hint="সর্বোচ্চ ১,৪০০ পিক্সেল — সরাসরি ক্লাউড স্টোরেজে আপলোড হবে"
            folder="events"
            previewVariant="banner"
            allowUrlInput
            value={bannerImage}
            onChange={setBannerImage}
            onBusyChange={setUploadBusy}
            disabled={saving}
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || uploadBusy}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {uploadBusy ? 'ছবি আপলোড হচ্ছে...' : saving ? 'প্রকাশ হচ্ছে...' : 'ইভেন্ট প্রকাশ করুন'}
            </button>
          </div>
        </form>
      )}

      {/* Member Event Proposals */}
      {sortedProposals.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">
            সদস্যদের পাঠানো ইভেন্ট প্রস্তাবনা ({toBengaliNumber(sortedProposals.length)})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedProposals.map((prop) => (
              <div
                key={prop.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900">{prop.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {prop.proposerName}
                          {prop.proposerMemberId ? ` (${prop.proposerMemberId})` : ''}
                        </span>
                        <span>• {formatBengaliDate(prop.date)}</span>
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-bold shrink-0 whitespace-nowrap ${getEventProposalStatusBadgeClass(
                        prop.status
                      )}`}
                    >
                      {getEventProposalStatusLabelBn(prop.status)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2">{prop.description}</p>

                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {prop.location}
                    </span>
                    {prop.budget && <span>বাজেট: {prop.budget}</span>}
                  </div>
                </div>

                {canEditEvent && (
                  <div className="flex justify-end pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openProposalModal(prop)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
                    >
                      <Eye className="w-3.5 h-3.5 text-emerald-400" />
                      <span>পর্যালোচনা, সম্পাদনা ও অনুমোদন</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Existing Events */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          সকল ইভেন্ট তালিকা ({toBengaliNumber(events.length)})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.map((evt) => (
            <div
              key={evt.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="relative h-36 bg-slate-100">
                  <img
                    src={resolveMediaUrl(evt.bannerImage, evt.category)}
                    alt={evt.title}
                    className="w-full h-full object-cover"
                  />
                  <span
                    className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                      evt.published ? 'bg-emerald-700 text-white' : 'bg-slate-900/80 text-white'
                    }`}
                  >
                    {evt.published ? 'প্রকাশিত' : 'অপ্রকাশিত'}
                  </span>
                </div>
                <div className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatBengaliDate(evt.date)}
                    </span>
                    <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                      {getStatusLabelBn(evt.status)}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{evt.title}</h3>
                  <p className="text-xs text-slate-600 line-clamp-2">{evt.description}</p>
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 truncate">{evt.location}</span>
                <div className="flex items-center gap-1 shrink-0">
                  {canEditEvent && (
                    <button
                      type="button"
                      onClick={() => openEventEditModal(evt)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>সম্পাদনা</span>
                    </button>
                  )}
                  {canDeleteEvent && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteEvent(evt.id)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Proposal Review & Edit Modal */}
      {editingProposal && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-emerald-700">
                  প্রস্তাবক: {editingProposal.proposerName}
                  {editingProposal.proposerMemberId ? ` (${editingProposal.proposerMemberId})` : ''}
                </p>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  ইভেন্ট প্রস্তাবনা পর্যালোচনা ও সম্পাদনা
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingProposal(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProposal} className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">শিরোনাম *</label>
                  <input
                    type="text"
                    required
                    value={propForm.title}
                    onChange={(e) => setPropForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">বিভাগ</label>
                  <select
                    value={propForm.category}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, category: e.target.value as EventCategory }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">তারিখ *</label>
                  <input
                    type="date"
                    required
                    value={propForm.date}
                    onChange={(e) => setPropForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">সময়</label>
                  <input
                    type="text"
                    value={propForm.time}
                    onChange={(e) => setPropForm((p) => ({ ...p, time: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">সম্ভাব্য বাজেট</label>
                  <input
                    type="text"
                    value={propForm.budget}
                    onChange={(e) => setPropForm((p) => ({ ...p, budget: e.target.value }))}
                    placeholder="যেমন: ৫০,০০০ টাকা"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">স্থান *</label>
                  <input
                    type="text"
                    required
                    value={propForm.location}
                    onChange={(e) => setPropForm((p) => ({ ...p, location: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">আয়োজক</label>
                  <input
                    type="text"
                    value={propForm.organizer}
                    onChange={(e) => setPropForm((p) => ({ ...p, organizer: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  অংশগ্রহণ ও নিবন্ধন নির্দেশনা
                </label>
                <input
                  type="text"
                  value={propForm.registrationDetails}
                  onChange={(e) =>
                    setPropForm((p) => ({ ...p, registrationDetails: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">বিস্তারিত বিবরণ *</label>
                <textarea
                  rows={3}
                  required
                  value={propForm.description}
                  onChange={(e) => setPropForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <ImageUploadField
                label="ব্যানার ছবি (ঐচ্ছিক)"
                folder="events"
                previewVariant="banner"
                allowUrlInput
                value={propForm.bannerImage}
                onChange={(url) => setPropForm((p) => ({ ...p, bannerImage: url }))}
                onBusyChange={setPropUploadBusy}
                disabled={savingProposal}
              />

              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                    প্রস্তাবনার সিদ্ধান্ত ও অবস্থা *
                  </label>
                  <select
                    value={propForm.status}
                    onChange={(e) =>
                      setPropForm((p) => ({
                        ...p,
                        status: e.target.value as EventProposalStatus,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs font-bold"
                  >
                    {PROPOSAL_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    অ্যাডমিনের মন্তব্য (প্রস্তাবক সদস্যকে জানানো হবে)
                  </label>
                  <textarea
                    rows={2}
                    value={propForm.adminNotes}
                    onChange={(e) => setPropForm((p) => ({ ...p, adminNotes: e.target.value }))}
                    placeholder="যেমন: প্রস্তাবনাটি অনুমোদন করে আগামী শুক্রবারের জন্য নির্ধারণ করা হয়েছে।"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProposal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingProposal || propUploadBusy}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {propUploadBusy
                      ? 'ছবি আপলোড হচ্ছে...'
                      : savingProposal
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'সংরক্ষণ ও প্রকাশ হালনাগাদ'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Existing Event Edit Modal */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">কর্মসূচি / ইভেন্ট সম্পাদনা</h2>
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEventEdit} className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">শিরোনাম *</label>
                  <input
                    type="text"
                    required
                    value={evtForm.title}
                    onChange={(e) => setEvtForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">বিভাগ</label>
                  <select
                    value={evtForm.category}
                    onChange={(e) =>
                      setEvtForm((p) => ({ ...p, category: e.target.value as EventCategory }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">তারিখ *</label>
                  <input
                    type="date"
                    required
                    value={evtForm.date}
                    onChange={(e) => setEvtForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">সময়</label>
                  <input
                    type="text"
                    value={evtForm.time}
                    onChange={(e) => setEvtForm((p) => ({ ...p, time: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">অবস্থা</label>
                  <select
                    value={evtForm.status}
                    onChange={(e) =>
                      setEvtForm((p) => ({
                        ...p,
                        status: e.target.value as EventProgram['status'],
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                  >
                    <option value="upcoming">আসন্ন কর্মসূচি</option>
                    <option value="completed">সম্পন্ন কর্মসূচি</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">সম্ভাব্য বাজেট</label>
                  <input
                    type="text"
                    value={evtForm.budget}
                    onChange={(e) => setEvtForm((p) => ({ ...p, budget: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">স্থান *</label>
                  <input
                    type="text"
                    required
                    value={evtForm.location}
                    onChange={(e) => setEvtForm((p) => ({ ...p, location: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">আয়োজক</label>
                  <input
                    type="text"
                    value={evtForm.organizer}
                    onChange={(e) => setEvtForm((p) => ({ ...p, organizer: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  অংশগ্রহণ ও নিবন্ধন নির্দেশনা
                </label>
                <input
                  type="text"
                  value={evtForm.registrationDetails}
                  onChange={(e) =>
                    setEvtForm((p) => ({ ...p, registrationDetails: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">বিস্তারিত বিবরণ *</label>
                <textarea
                  rows={3}
                  required
                  value={evtForm.description}
                  onChange={(e) => setEvtForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <ImageUploadField
                label="ব্যানার ছবি পরিবর্তন"
                folder="events"
                previewVariant="banner"
                allowUrlInput
                value={evtForm.bannerImage}
                onChange={(url) => setEvtForm((p) => ({ ...p, bannerImage: url }))}
                onBusyChange={setEvtUploadBusy}
                disabled={savingEventEdit}
              />

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={evtForm.published}
                  onChange={(e) => setEvtForm((p) => ({ ...p, published: e.target.checked }))}
                  className="w-4 h-4 rounded accent-emerald-700"
                />
                <span>পাবলিক ওয়েবসাইট ও হোমপেজে প্রকাশ করুন</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingEventEdit || evtUploadBusy}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {evtUploadBusy ? 'ছবি আপলোড হচ্ছে...' : savingEventEdit ? 'আপডেট হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
