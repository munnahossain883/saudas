import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  initialAnnouncements,
  initialBloodRequests,
  initialDesignations,
  initialEvents,
  initialGalleryItems,
  initialHomepageBanners,
  initialMembers,
  initialPaymentAccounts,
  defaultOrganizationSettings,
} from '../data/seedData';
import { auth, db, withRetry } from '../lib/firebase';
import { cacheService } from './cacheService';
import { fetchServerFirstDoc, notifyMutationInvalidation } from './dataLayer';
import {
  AdminAssignmentStatus,
  AdminPermissionKey,
  AdminRoleDefinition,
  AdminRoleEntry,
  AdminRoleType,
  AnnouncementItem,
  ApplicationActionItem,
  ApplicationInternalNoteItem,
  AssistanceApplication,
  BloodRequest,
  BloodRequestStatusHistoryItem,
  ChatMessage,
  DesignationItem,
  DonationRecord,
  EventProgram,
  EventProposal,
  EventProposalStatus,
  ExpenseRecord,
  GalleryItem,
  HomepageBanner,
  Member,
  MemberApplication,
  MemberDirectoryPrivateRecord,
  MemberEmailClaimRecord,
  MemberIdCardRecord,
  MembershipStatus,
  NotificationItem,
  PaymentAccount,
  PhoneVisibilityStatus,
  PublicIdCardVerification,
  RegisteredUserAccount,
  SiteContactSettings,
  UidMemberLinkRecord,
  UserRole,
} from '../types';
import { handleFirestoreError, OperationType } from '../utils/firestoreErrors';
import {
  buildAssistanceApplicationIdCode,
  buildBloodRequestIdCode,
  buildRegisteredUserCreatePayload,
  buildRegisteredUserReloginPatch,
  buildUserSignupAdminNotification,
  buildIdCardNumber,
  DEFAULT_BANNER_DURATION_SECONDS,
  detectMemberStatusInconsistencies,
  encodeEmailClaimKey,
  extractVerificationTokenFromInput,
  generateVerificationToken,
  getAssistanceCategoryLabelBn,
  getDeterministicSignupNotifId,
  getEventProposalStatusLabelBn,
  getExpectedCardStatusForMemberStatus,
  getExpectedMembershipStatusForMember,
  getStatusLabelBn,
  isAdminRole,
  isForbiddenBase64MediaUrl,
  isSafeBannerDestinationUrl,
  normalizeGalleryItem,
  resolveAuthProviderId,
  resolveIdCardVerificationValidityStatus,
  validateHttpsSocialUrl,
} from '../utils/logic';

export type { AdminRoleEntry };

const clamp = (val: unknown, max: number): string => {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
};

const assertCleanMediaUrl = (val: unknown, fieldLabelBn = 'ছবি'): string => {
  const clean = clamp(val, 150000);
  if (!clean) return '';
  if (isForbiddenBase64MediaUrl(clean)) {
    throw new Error(
      `${fieldLabelBn} সরাসরি Base64/লোকাল ফাইল হিসেবে ডাটাবেজে সংরক্ষণ করা যাবে না। অনুগ্রহ করে স্টোরেজে আপলোড সম্পন্ন করুন।`
    );
  }
  return clean;
};

/**
 * Append-only immutable audit log writer (admins cannot update or delete logs).
 */
export async function recordAuditLog(
  actionType: string,
  affectedCollection: string,
  affectedRecordId: string,
  previousValue?: unknown,
  newValue?: unknown
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const ref = doc(collection(db, 'audit_logs'));
    await setDoc(ref, {
      id: ref.id,
      adminUid: user.uid,
      adminEmail: clamp(user.email || 'admin@saudas.org', 200),
      actionType: clamp(actionType, 100),
      affectedCollection: clamp(affectedCollection, 100),
      affectedRecordId: clamp(affectedRecordId, 128),
      previousValue: previousValue !== undefined ? JSON.stringify(previousValue).slice(0, 2000) : '',
      newValue: newValue !== undefined ? JSON.stringify(newValue).slice(0, 2000) : '',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'audit_logs');
  }
}

/**
 * Bootstrap & seed initial official database records idempotently when empty (Super Admin action).
 */
export async function seedOfficialDatabase(): Promise<{ seededCount: number }> {
  let seededCount = 0;
  try {
    // 1. Organization settings (seed only when missing so custom logo/branding is never overwritten)
    const existingSettingsSnap = await withRetry(() => getDoc(doc(db, 'organization_settings', 'main')));
    if (!existingSettingsSnap.exists()) {
      await setDoc(doc(db, 'organization_settings', 'main'), {
        ...defaultOrganizationSettings,
        updatedAt: serverTimestamp(),
      });
      seededCount += 1;
    }

    // 2. Designations
    const existingDesig = await withRetry(() => getDocs(collection(db, 'designations')));
    if (existingDesig.empty) {
      const batch = writeBatch(db);
      for (const d of initialDesignations) {
        batch.set(doc(db, 'designations', d.id), d);
        seededCount += 1;
      }
      await batch.commit();
    }

    // 3. Payment accounts
    const existingPay = await withRetry(() => getDocs(collection(db, 'payment_accounts')));
    if (existingPay.empty) {
      const batch = writeBatch(db);
      for (const p of initialPaymentAccounts) {
        batch.set(doc(db, 'payment_accounts', p.id), {
          ...p,
          updatedAt: serverTimestamp(),
        });
        seededCount += 1;
      }
      await batch.commit();
    }

    // 4. Official 74 members public cards
    const existingMembers = await withRetry(() => getDocs(collection(db, 'members_public')));
    if (existingMembers.empty) {
      const batch = writeBatch(db);
      for (const m of initialMembers) {
        const publicDoc: Record<string, unknown> = {
          id: m.id,
          serialNo: m.serialNo || 0,
          memberIdCode: m.memberIdCode,
          name: clamp(m.name, 150),
          designation: clamp(m.designation, 120),
          committeeType: m.committeeType,
          area: clamp(m.area, 200),
          bloodGroup: m.bloodGroup,
          profession: clamp(m.profession, 150),
          photo: clamp(m.photo, 150000),
          publicContactConsent: Boolean(m.publicContactConsent),
          publicPhone: m.publicContactConsent ? clamp(m.phone || '', 30) : '',
          isAvailableForBlood: Boolean(m.isAvailableForBlood),
          isFeatured: Boolean(m.isFeatured),
          status: 'approved',
          joinedDate: clamp(m.joinedDate, 30),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'members_public', m.id), publicDoc);
        seededCount += 1;
      }
      await batch.commit();
    }

    // 5. Blood Requests
    const existingBlood = await withRetry(() => getDocs(collection(db, 'blood_requests')));
    if (existingBlood.empty) {
      const batch = writeBatch(db);
      const uid = auth.currentUser?.uid || 'system';
      for (const b of initialBloodRequests) {
        batch.set(doc(db, 'blood_requests', b.id), {
          ...b,
          postedByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededCount += 1;
      }
      await batch.commit();
    }

    // 6. Events
    const existingEvents = await withRetry(() => getDocs(collection(db, 'events')));
    if (existingEvents.empty) {
      const batch = writeBatch(db);
      const uid = auth.currentUser?.uid || 'system';
      for (const e of initialEvents) {
        batch.set(doc(db, 'events', e.id), {
          ...e,
          postedByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededCount += 1;
      }
      await batch.commit();
    }

    // 7. Announcements
    const existingNotices = await withRetry(() => getDocs(collection(db, 'announcements')));
    if (existingNotices.empty) {
      const batch = writeBatch(db);
      const uid = auth.currentUser?.uid || 'system';
      for (const n of initialAnnouncements) {
        batch.set(doc(db, 'announcements', n.id), {
          ...n,
          authorUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededCount += 1;
      }
      await batch.commit();
    }

    // 8. Gallery
    const existingGallery = await withRetry(() => getDocs(collection(db, 'gallery')));
    if (existingGallery.empty) {
      const batch = writeBatch(db);
      for (const g of initialGalleryItems) {
        batch.set(doc(db, 'gallery', g.id), {
          ...g,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededCount += 1;
      }
      await batch.commit();
    }

    // 9. Homepage Banners
    const existingBanners = await withRetry(() => getDocs(collection(db, 'homepageBanners')));
    if (existingBanners.empty) {
      const batch = writeBatch(db);
      for (const b of initialHomepageBanners) {
        batch.set(doc(db, 'homepageBanners', b.id), {
          ...b,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededCount += 1;
      }
      await batch.commit();
    }

    await recordAuditLog('SEED_OFFICIAL_DATABASE', 'system', 'initial_seed', undefined, { seededCount });
    cacheService.recordWrite(seededCount);
    notifyMutationInvalidation('full_seed');
    return { seededCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedOfficialDatabase');
  }
}

/**
 * Members Public & Private CRUD
 */
function resolvePublicContactState(input: {
  status?: Member['status'] | string;
  phone?: string;
  phoneNumber?: string;
  publicContactConsent?: boolean;
  phoneVisibilityConsent?: boolean;
  phoneVisibilityApproved?: boolean;
  phoneVisibilityStatus?: PhoneVisibilityStatus;
  whatsappConsent?: boolean;
  whatsappEnabled?: boolean;
}) {
  const rawPhone = clamp((input.phoneNumber ?? input.phone ?? '').trim(), 30);
  const consent =
    input.phoneVisibilityConsent !== undefined
      ? Boolean(input.phoneVisibilityConsent)
      : Boolean(input.publicContactConsent);
  const approved = input.phoneVisibilityApproved === true;
  const isApprovedMember = input.status === undefined || input.status === 'approved';
  const whatsappConsent = Boolean(input.whatsappConsent);
  const whatsappEnabled = Boolean(
    input.whatsappEnabled && whatsappConsent && consent && approved && isApprovedMember
  );
  let phoneVisibilityStatus: PhoneVisibilityStatus = 'hidden';
  if (!isApprovedMember) {
    phoneVisibilityStatus = 'hidden';
  } else if (!consent) {
    phoneVisibilityStatus = 'consent_missing';
  } else if (approved) {
    phoneVisibilityStatus = 'approved';
  } else if (input.phoneVisibilityStatus === 'revoked') {
    phoneVisibilityStatus = 'revoked';
  } else {
    phoneVisibilityStatus = 'pending_review';
  }
  const canExpose = isApprovedMember && consent && approved && Boolean(rawPhone);
  return {
    rawPhone,
    consent,
    approved,
    phoneVisibilityStatus,
    whatsappConsent,
    whatsappEnabled,
    publicPhone: canExpose ? rawPhone : '',
  };
}

export async function createOrUpdateMemberPublic(member: Member, isNew: boolean): Promise<void> {
  const path = `members_public/${member.id}`;
  try {
    const publicStatus: 'approved' | 'suspended' | 'banned' | 'expired' =
      member.status === 'suspended' || member.status === 'banned' || member.status === 'expired'
        ? member.status
        : 'approved';
    const contactState = resolvePublicContactState({
      status: publicStatus,
      phone: member.phone,
      phoneNumber: member.phoneNumber,
      publicContactConsent: member.publicContactConsent,
      phoneVisibilityConsent: member.phoneVisibilityConsent,
      phoneVisibilityApproved: member.phoneVisibilityApproved,
      phoneVisibilityStatus: member.phoneVisibilityStatus,
      whatsappConsent: member.whatsappConsent,
      whatsappEnabled: member.whatsappEnabled,
    });
    const nowIso = new Date().toISOString();
    const payload: Record<string, unknown> = {
      id: clamp(member.id, 128),
      memberIdCode: clamp(member.memberIdCode, 40),
      name: clamp(member.name, 150),
      designation: clamp(member.designation, 120),
      committeeType: member.committeeType,
      area: clamp(member.area || 'যশোর', 200),
      bloodGroup: member.bloodGroup,
      profession: clamp(member.profession || 'সমাজসেবক', 150),
      photo: assertCleanMediaUrl(member.photo, 'সদস্যের ছবি'),
      ...(member.photoThumbUrl !== undefined
        ? { photoThumbUrl: assertCleanMediaUrl(member.photoThumbUrl, 'সদস্যের থাম্বনেইল') }
        : {}),
      photoUpdatedAt: clamp(member.photoUpdatedAt || String(Date.now()), 60),
      publicContactConsent: contactState.consent,
      phoneVisibilityConsent: contactState.consent,
      phoneVisibilityApproved: contactState.approved,
      phoneVisibilityStatus: contactState.phoneVisibilityStatus,
      whatsappConsent: contactState.whatsappConsent,
      whatsappEnabled: contactState.whatsappEnabled,
      bloodGroupConsent: member.bloodGroupConsent !== undefined ? Boolean(member.bloodGroupConsent) : true,
      publicPhone: contactState.publicPhone,
      isAvailableForBlood: Boolean(member.isAvailableForBlood),
      isFeatured: Boolean(member.isFeatured),
      status: publicStatus,
      statusReason: publicStatus === 'approved' ? '' : clamp(member.statusReason || '', 300),
      statusUpdatedAt: clamp(member.statusUpdatedAt || nowIso, 50),
      statusUpdatedByUid: clamp(member.statusUpdatedByUid || auth.currentUser?.uid || '', 128),
      joinedDate: clamp(member.joinedDate || new Date().toISOString().slice(0, 10), 30),
      updatedAt: serverTimestamp(),
    };
    if (member.uid) payload.uid = clamp(member.uid, 128);
    if (typeof member.serialNo === 'number') payload.serialNo = member.serialNo;

    if (isNew) {
      payload.createdAt = serverTimestamp();
      if (member.uid) {
        const cleanUid = clamp(member.uid, 128);
        const batch = writeBatch(db);
        batch.set(doc(db, 'members_public', member.id), payload);
        batch.set(doc(db, 'uid_member_links', cleanUid), {
          uid: cleanUid,
          memberId: clamp(member.id, 128),
          memberIdCode: clamp(member.memberIdCode, 40),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await setDoc(doc(db, 'members_public', member.id), payload);
      }
    } else {
      await updateDoc(doc(db, 'members_public', member.id), payload);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('member_admin_update');
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateOwnMemberPublicProfile(
  memberId: string,
  updates: {
    name?: string;
    bloodGroup?: Member['bloodGroup'];
    photo?: string;
    photoThumbUrl?: string;
    photoUpdatedAt?: string;
    area?: string;
    profession?: string;
    publicContactConsent?: boolean;
    phoneVisibilityConsent?: boolean;
    phoneVisibilityApproved?: boolean;
    phoneVisibilityStatus?: PhoneVisibilityStatus;
    whatsappConsent?: boolean;
    whatsappEnabled?: boolean;
    bloodGroupConsent?: boolean;
    publicPhone?: string;
    isAvailableForBlood?: boolean;
  }
): Promise<void> {
  const path = `members_public/${memberId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.name !== undefined) payload.name = clamp(updates.name, 150);
    if (updates.bloodGroup !== undefined) payload.bloodGroup = updates.bloodGroup;
    if (updates.photo !== undefined) {
      payload.photo = assertCleanMediaUrl(updates.photo, 'প্রোফাইল ছবি');
      if (updates.photoThumbUrl !== undefined) {
        payload.photoThumbUrl = assertCleanMediaUrl(updates.photoThumbUrl, 'প্রোফাইল থাম্বনেইল');
      }
      payload.photoUpdatedAt = clamp(updates.photoUpdatedAt || String(Date.now()), 60);
    }
    if (updates.area !== undefined) payload.area = clamp(updates.area, 200);
    if (updates.profession !== undefined) payload.profession = clamp(updates.profession, 150);

    if (
      updates.phoneVisibilityConsent !== undefined ||
      updates.publicContactConsent !== undefined ||
      updates.phoneVisibilityApproved !== undefined ||
      updates.whatsappConsent !== undefined ||
      updates.whatsappEnabled !== undefined ||
      updates.publicPhone !== undefined
    ) {
      const contactState = resolvePublicContactState({
        status: 'approved',
        phone: updates.publicPhone,
        publicContactConsent: updates.publicContactConsent,
        phoneVisibilityConsent: updates.phoneVisibilityConsent,
        phoneVisibilityApproved: updates.phoneVisibilityApproved,
        phoneVisibilityStatus: updates.phoneVisibilityStatus,
        whatsappConsent: updates.whatsappConsent,
        whatsappEnabled: updates.whatsappEnabled,
      });
      payload.publicContactConsent = contactState.consent;
      payload.phoneVisibilityConsent = contactState.consent;
      payload.phoneVisibilityApproved = contactState.approved;
      payload.phoneVisibilityStatus = contactState.phoneVisibilityStatus;
      payload.whatsappConsent = contactState.whatsappConsent;
      payload.whatsappEnabled = contactState.whatsappEnabled;
      payload.publicPhone = contactState.publicPhone;
    }

    if (updates.bloodGroupConsent !== undefined) payload.bloodGroupConsent = Boolean(updates.bloodGroupConsent);
    if (updates.isAvailableForBlood !== undefined) payload.isAvailableForBlood = updates.isAvailableForBlood;
    await updateDoc(doc(db, 'members_public', memberId), payload);
    cacheService.recordWrite(1);
    notifyMutationInvalidation('member_profile_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertOwnMemberPrivate(
  uid: string,
  data: {
    memberId?: string;
    memberIdCode?: string;
    name: string;
    fatherName?: string;
    motherName?: string;
    email?: string;
    phone: string;
    phoneNumber?: string;
    address: string;
    presentAddress?: string;
    permanentAddress?: string;
    area: string;
    dob?: string;
    bloodGroup: Member['bloodGroup'];
    profession: string;
    photo?: string;
    photoThumbUrl?: string;
    photoUpdatedAt?: string;
    publicContactConsent: boolean;
    phoneVisibilityConsent?: boolean;
    phoneVisibilityApproved?: boolean;
    phoneVisibilityStatus?: PhoneVisibilityStatus;
    whatsappConsent?: boolean;
    whatsappEnabled?: boolean;
    bloodGroupConsent?: boolean;
    isAvailableForBlood: boolean;
    isNew?: boolean;
    designation?: string;
    role?: Member['role'];
    status?: Member['status'];
  }
): Promise<void> {
  const path = `members_private/${uid}`;
  try {
    const cleanPhone = clamp((data.phoneNumber ?? data.phone ?? '').trim(), 30);
    const consent =
      data.phoneVisibilityConsent !== undefined
        ? Boolean(data.phoneVisibilityConsent)
        : Boolean(data.publicContactConsent);
    const approved = Boolean(data.phoneVisibilityApproved);
    const whatsappConsent = Boolean(data.whatsappConsent);
    const whatsappEnabled = Boolean(data.whatsappEnabled && whatsappConsent && consent && approved);
    const resolvedVisStatus: PhoneVisibilityStatus =
      data.phoneVisibilityStatus ||
      (!consent ? 'consent_missing' : approved ? 'approved' : 'pending_review');

    if (data.isNew) {
      const payload: Record<string, unknown> = {
        uid,
        name: clamp(data.name, 150),
        fatherName: clamp(data.fatherName || '', 150),
        motherName: clamp(data.motherName || '', 150),
        email: clamp(data.email || '', 200),
        phone: cleanPhone,
        phoneNumber: cleanPhone,
        address: clamp(data.address, 300),
        presentAddress: clamp(data.presentAddress || data.address, 300),
        permanentAddress: clamp(data.permanentAddress || '', 300),
        area: clamp(data.area, 150),
        dob: clamp(data.dob || '', 30),
        bloodGroup: data.bloodGroup,
        profession: clamp(data.profession, 150),
        designation: clamp(data.designation || 'আবেদনকারী', 120),
        photo: assertCleanMediaUrl(data.photo, 'প্রোফাইল ছবি'),
        ...(data.photoThumbUrl !== undefined
          ? { photoThumbUrl: assertCleanMediaUrl(data.photoThumbUrl, 'প্রোফাইল থাম্বনেইল') }
          : {}),
        photoUpdatedAt: clamp(data.photoUpdatedAt || String(Date.now()), 60),
        role: data.role || 'pending',
        status: data.status || 'pending',
        publicContactConsent: consent,
        phoneVisibilityConsent: consent,
        phoneVisibilityApproved: false,
        phoneVisibilityStatus: consent ? 'pending_review' : 'consent_missing',
        whatsappConsent,
        whatsappEnabled: false,
        bloodGroupConsent: data.bloodGroupConsent !== undefined ? Boolean(data.bloodGroupConsent) : true,
        isAvailableForBlood: Boolean(data.isAvailableForBlood),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (data.memberId) payload.memberId = clamp(data.memberId, 128);
      if (data.memberIdCode) payload.memberIdCode = clamp(data.memberIdCode, 40);
      await setDoc(doc(db, 'members_private', uid), payload);
    } else {
      const payload: Record<string, unknown> = {
        name: clamp(data.name, 150),
        fatherName: clamp(data.fatherName || '', 150),
        motherName: clamp(data.motherName || '', 150),
        phone: cleanPhone,
        phoneNumber: cleanPhone,
        address: clamp(data.address, 300),
        presentAddress: clamp(data.presentAddress || data.address, 300),
        permanentAddress: clamp(data.permanentAddress || '', 300),
        area: clamp(data.area, 150),
        dob: clamp(data.dob || '', 30),
        bloodGroup: data.bloodGroup,
        profession: clamp(data.profession, 150),
        publicContactConsent: consent,
        phoneVisibilityConsent: consent,
        phoneVisibilityApproved: approved,
        phoneVisibilityStatus: resolvedVisStatus,
        whatsappConsent,
        whatsappEnabled,
        bloodGroupConsent: data.bloodGroupConsent !== undefined ? Boolean(data.bloodGroupConsent) : true,
        isAvailableForBlood: Boolean(data.isAvailableForBlood),
        updatedAt: serverTimestamp(),
      };
      if (data.photo !== undefined) {
        payload.photo = assertCleanMediaUrl(data.photo, 'প্রোফাইল ছবি');
        if (data.photoThumbUrl !== undefined) {
          payload.photoThumbUrl = assertCleanMediaUrl(data.photoThumbUrl, 'প্রোফাইল থাম্বনেইল');
        }
        payload.photoUpdatedAt = clamp(data.photoUpdatedAt || String(Date.now()), 60);
      }
      await updateDoc(doc(db, 'members_private', uid), payload);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('member_profile_update');
  } catch (error) {
    handleFirestoreError(error, data.isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function adminSetMemberPrivateStatus(
  uid: string,
  updates: {
    status: Member['status'];
    role: Member['role'];
    memberId?: string;
    memberIdCode?: string;
    designation?: string;
    name?: string;
    fatherName?: string;
    motherName?: string;
    phone?: string;
    phoneNumber?: string;
    email?: string;
    area?: string;
    address?: string;
    presentAddress?: string;
    permanentAddress?: string;
    dob?: string;
    bloodGroup?: Member['bloodGroup'];
    profession?: string;
    photo?: string;
    photoThumbUrl?: string;
    photoUpdatedAt?: string;
    publicContactConsent?: boolean;
    phoneVisibilityConsent?: boolean;
    phoneVisibilityApproved?: boolean;
    phoneVisibilityStatus?: PhoneVisibilityStatus;
    whatsappConsent?: boolean;
    whatsappEnabled?: boolean;
    bloodGroupConsent?: boolean;
    isAvailableForBlood?: boolean;
    statusReason?: string;
    statusUpdatedAt?: string;
    statusUpdatedByUid?: string;
  },
  isNew = false
): Promise<void> {
  const path = `members_private/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      uid,
      status: updates.status,
      role: updates.role,
      updatedAt: serverTimestamp(),
    };
    if (updates.status === 'approved') {
      payload.statusReason = '';
    } else if (updates.statusReason !== undefined) {
      payload.statusReason = clamp(updates.statusReason, 300);
    }
    if (updates.statusUpdatedAt !== undefined) {
      payload.statusUpdatedAt = clamp(updates.statusUpdatedAt, 50);
    }
    if (updates.statusUpdatedByUid !== undefined) {
      payload.statusUpdatedByUid = clamp(updates.statusUpdatedByUid, 128);
    }
    if (updates.memberId) payload.memberId = clamp(updates.memberId, 128);
    if (updates.memberIdCode) payload.memberIdCode = clamp(updates.memberIdCode, 40);
    if (updates.designation) payload.designation = clamp(updates.designation, 120);
    if (updates.name) payload.name = clamp(updates.name, 150);
    if (updates.fatherName !== undefined) payload.fatherName = clamp(updates.fatherName, 150);
    if (updates.motherName !== undefined) payload.motherName = clamp(updates.motherName, 150);
    const resolvedPhone = updates.phoneNumber ?? updates.phone;
    if (resolvedPhone !== undefined) {
      payload.phone = clamp(resolvedPhone, 30);
      payload.phoneNumber = clamp(resolvedPhone, 30);
    }
    if (updates.email) payload.email = clamp(updates.email, 200);
    if (updates.area) payload.area = clamp(updates.area, 150);
    if (updates.address !== undefined) payload.address = clamp(updates.address, 300);
    if (updates.presentAddress !== undefined) payload.presentAddress = clamp(updates.presentAddress, 300);
    if (updates.permanentAddress !== undefined) payload.permanentAddress = clamp(updates.permanentAddress, 300);
    if (updates.dob !== undefined) payload.dob = clamp(updates.dob, 30);
    if (updates.bloodGroup) payload.bloodGroup = updates.bloodGroup;
    if (updates.profession) payload.profession = clamp(updates.profession, 150);
    if (updates.photo !== undefined) {
      payload.photo = assertCleanMediaUrl(updates.photo, 'প্রোফাইল ছবি');
      if (updates.photoThumbUrl !== undefined) {
        payload.photoThumbUrl = assertCleanMediaUrl(updates.photoThumbUrl, 'প্রোফাইল থাম্বনেইল');
      }
      payload.photoUpdatedAt = clamp(updates.photoUpdatedAt || String(Date.now()), 60);
    }
    const hasVisibilityUpdate =
      updates.publicContactConsent !== undefined ||
      updates.phoneVisibilityConsent !== undefined ||
      updates.phoneVisibilityApproved !== undefined ||
      updates.phoneVisibilityStatus !== undefined ||
      updates.whatsappConsent !== undefined ||
      updates.whatsappEnabled !== undefined;
    if (hasVisibilityUpdate) {
      const contactState = resolvePublicContactState({
        status: updates.status,
        phone: resolvedPhone,
        publicContactConsent: updates.publicContactConsent,
        phoneVisibilityConsent: updates.phoneVisibilityConsent,
        phoneVisibilityApproved: updates.phoneVisibilityApproved,
        phoneVisibilityStatus: updates.phoneVisibilityStatus,
        whatsappConsent: updates.whatsappConsent,
        whatsappEnabled: updates.whatsappEnabled,
      });
      payload.publicContactConsent = contactState.consent;
      payload.phoneVisibilityConsent = contactState.consent;
      payload.phoneVisibilityApproved = contactState.approved;
      payload.phoneVisibilityStatus = contactState.phoneVisibilityStatus;
      payload.whatsappConsent = contactState.whatsappConsent;
      payload.whatsappEnabled = contactState.whatsappEnabled;
    }
    if (updates.bloodGroupConsent !== undefined) {
      payload.bloodGroupConsent = Boolean(updates.bloodGroupConsent);
    }
    if (updates.isAvailableForBlood !== undefined) {
      payload.isAvailableForBlood = Boolean(updates.isAvailableForBlood);
    }

    if (isNew) {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'members_private', uid), payload);
    } else {
      await updateDoc(doc(db, 'members_private', uid), payload);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('member_admin_update');
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function submitMemberApplication(
  data: Omit<MemberApplication, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  try {
    const ref = doc(collection(db, 'member_applications'));
    const unifiedAddress = clamp(data.address || data.area || '', 300);
    const payload: Record<string, unknown> = {
      id: ref.id,
      applicantUid: clamp(data.applicantUid || auth.currentUser?.uid || '', 128),
      fullName: clamp(data.fullName, 150),
      photo: assertCleanMediaUrl(data.photo, 'আবেদনকারীর ছবি'),
      phone: clamp(data.phone, 30),
      email: clamp(data.email || '', 200),
      address: unifiedAddress,
      area: clamp(data.area || unifiedAddress, 150),
      bloodGroup: data.bloodGroup,
      bloodGroupConsent: data.bloodGroupConsent !== undefined ? Boolean(data.bloodGroupConsent) : true,
      profession: clamp(data.profession, 150),
      dob: clamp(data.dob || '', 30),
      joinReason: clamp(data.joinReason, 1000),
      requestedDesignation: clamp(data.requestedDesignation || 'সাধারণ সদস্য', 120),
      committeeType: data.committeeType || 'general',
      agreedRules: true,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    cacheService.recordWrite(1);
    notifyMutationInvalidation('application_status_update');
    try {
      await createNotificationDoc({
        recipientUid: 'admins',
        type: 'membership',
        title: 'নতুন সদস্যপদ আবেদন জমা হয়েছে',
        message: `${clamp(data.fullName, 80)} (${data.bloodGroup}) সদস্যপদের জন্য আবেদন করেছেন।`,
        relatedId: ref.id,
        link: '/admin/applications',
      });
    } catch (notifErr) {
      console.warn('Admin membership notification skipped:', notifErr);
    }
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'member_applications');
  }
}

export async function updateMemberApplicationDetails(
  appId: string,
  updates: {
    fullName: string;
    phone: string;
    email?: string;
    area: string;
    address: string;
    bloodGroup: Member['bloodGroup'];
    profession: string;
    requestedDesignation?: string;
    committeeType?: Member['committeeType'];
    joinReason: string;
    reviewNotes?: string;
  }
): Promise<void> {
  const path = `member_applications/${appId}`;
  try {
    const unifiedAddress = clamp(updates.address || updates.area, 300);
    await updateDoc(doc(db, 'member_applications', appId), {
      fullName: clamp(updates.fullName, 150),
      phone: clamp(updates.phone, 30),
      email: clamp(updates.email || '', 200),
      area: clamp(updates.area || unifiedAddress, 150),
      address: unifiedAddress,
      bloodGroup: updates.bloodGroup,
      profession: clamp(updates.profession, 150),
      requestedDesignation: clamp(updates.requestedDesignation || 'সাধারণ সদস্য', 120),
      committeeType: updates.committeeType || 'general',
      joinReason: clamp(updates.joinReason, 1000),
      reviewNotes: clamp(updates.reviewNotes || '', 500),
      updatedAt: serverTimestamp(),
    });
    cacheService.recordWrite(1);
    notifyMutationInvalidation('application_status_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMemberApplicationStatus(
  appId: string,
  status: MemberApplication['status'],
  assignedMemberId?: string,
  reviewNotes?: string
): Promise<void> {
  const path = `member_applications/${appId}`;
  try {
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (assignedMemberId) payload.assignedMemberId = clamp(assignedMemberId, 40);
    if (reviewNotes !== undefined) payload.reviewNotes = clamp(reviewNotes, 500);
    await updateDoc(doc(db, 'member_applications', appId), payload);
    cacheService.recordWrite(1);
    notifyMutationInvalidation('application_status_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Blood Requests
 */
export async function createBloodRequestDoc(
  data: Omit<BloodRequest, 'id' | 'postedAt'>,
  statusOverride?: BloodRequest['status']
): Promise<string> {
  try {
    const ref = doc(collection(db, 'blood_requests'));
    const nextStatus = statusOverride || data.status || 'pending';
    const requestIdCode = clamp(data.requestIdCode || data.applicationId || buildBloodRequestIdCode(), 40);
    const postedByUid = clamp(data.postedByUid || auth.currentUser?.uid || '', 128);
    const nowIso = new Date().toISOString();
    const initialHistory: BloodRequestStatusHistoryItem[] =
      Array.isArray(data.statusHistory) && data.statusHistory.length > 0
        ? data.statusHistory
        : [
            {
              status: nextStatus,
              labelBn: getStatusLabelBn(nextStatus),
              note: 'জরুরি রক্তের আবেদন জমা দেওয়া হয়েছে।',
              updatedByUid: postedByUid,
              updatedByName: clamp(data.postedBy, 120),
              updatedAt: nowIso,
            },
          ];

    const payload: Record<string, unknown> = {
      id: ref.id,
      requestIdCode,
      applicationId: requestIdCode,
      applicationType: 'blood',
      applicantType: data.applicantType === 'member' ? 'member' : 'registered_user',
      applicantMemberId: clamp(data.applicantMemberId || '', 60),
      patientName: clamp(data.patientName, 150),
      isAnonymized: Boolean(data.isAnonymized),
      bloodGroup: data.bloodGroup,
      unitsNeeded: Math.min(20, Math.max(1, Number(data.unitsNeeded) || 1)),
      hospital: clamp(data.hospital, 200),
      hospitalAddress: clamp(data.hospitalAddress || '', 300),
      location: clamp(data.location, 200),
      neededDate: clamp(data.neededDate, 30),
      neededTime: clamp(data.neededTime || '', 40),
      patientCondition: clamp(data.patientCondition || '', 500),
      expiresAt: clamp(data.expiresAt || data.neededDate, 30),
      contactPerson: clamp(data.contactPerson, 120),
      contactPhone: clamp(data.contactPhone, 30),
      urgency: data.urgency,
      reason: clamp(data.reason || '', 500),
      ...(data.documentUrl ? { documentUrl: clamp(data.documentUrl, 150000) } : {}),
      status: nextStatus,
      adminRemarks: clamp(data.adminRemarks || '', 500),
      statusHistory: initialHistory,
      postedByUid,
      postedBy: clamp(data.postedBy, 150),
      postedAt: nowIso.slice(0, 10),
      lastActionAt: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);

    try {
      const actRef = doc(collection(db, 'application_actions'));
      await setDoc(actRef, {
        id: actRef.id,
        applicationDocId: ref.id,
        applicationId: requestIdCode,
        applicationType: 'blood',
        applicantUid: postedByUid,
        status: nextStatus,
        actionTitle: 'রক্তের আবেদন জমা হয়েছে',
        publicComment: `রোগী: ${clamp(data.patientName, 80)} • ${data.bloodGroup} (${Math.min(20, Math.max(1, Number(data.unitsNeeded) || 1))} ব্যাগ) — ${clamp(data.hospital, 80)}`,
        actorUid: postedByUid,
        actorName: clamp(data.postedBy || data.contactPerson || 'আবেদনকারী', 150),
        actorType: 'applicant',
        createdAt: serverTimestamp(),
      });
    } catch (actErr) {
      console.warn('Initial blood application action skipped:', actErr);
    }

    try {
      await createNotificationDoc({
        recipientUid: 'admins',
        type: 'blood_request',
        title: `নতুন রক্তের আবেদন (${data.bloodGroup})`,
        message: `${requestIdCode} • ${clamp(data.patientName, 60)} (${Math.min(20, Math.max(1, Number(data.unitsNeeded) || 1))} ব্যাগ) — ${clamp(data.hospital, 80)}`,
        relatedId: ref.id,
        link: '/admin/requests?tab=blood',
      });
    } catch (notifErr) {
      console.warn('Admin blood notification skipped:', notifErr);
    }

    cacheService.recordWrite(1);
    notifyMutationInvalidation('blood_request_update');
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'blood_requests');
  }
}

export async function updateBloodRequestStatusDoc(
  requestId: string,
  status: BloodRequest['status'],
  options?: {
    adminRemarks?: string;
    updatedByUid?: string;
    updatedByName?: string;
    previousHistory?: BloodRequestStatusHistoryItem[];
    postedByUid?: string;
    requestIdCode?: string;
    bloodGroup?: string;
    patientName?: string;
    hospital?: string;
    location?: string;
    note?: string;
  }
): Promise<void> {
  const path = `blood_requests/${requestId}`;
  try {
    const nowIso = new Date().toISOString();
    const prev = Array.isArray(options?.previousHistory) ? options.previousHistory : [];
    const nextEntry: BloodRequestStatusHistoryItem = {
      status,
      labelBn: getStatusLabelBn(status),
      note: clamp(options?.note || options?.adminRemarks || `অবস্থা পরিবর্তন: ${getStatusLabelBn(status)}`, 300),
      updatedByUid: clamp(options?.updatedByUid || auth.currentUser?.uid || '', 128),
      updatedByName: clamp(options?.updatedByName || auth.currentUser?.displayName || 'প্রশাসক', 120),
      updatedAt: nowIso,
    };
    const nextHistory = [...prev, nextEntry].slice(-50);

    const payload: Record<string, unknown> = {
      status,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    };
    if (options?.adminRemarks !== undefined) {
      payload.adminRemarks = clamp(options.adminRemarks, 500);
    }

    await updateDoc(doc(db, 'blood_requests', requestId), payload);

    const currentUid = auth.currentUser?.uid;
    if (options?.postedByUid && options.postedByUid !== currentUid) {
      try {
        await createNotificationDoc({
          recipientUid: options.postedByUid,
          type: 'blood_request',
          title: `রক্তের আবেদন আপডেট: ${getStatusLabelBn(status)}`,
          message: `আবেদন ${options.requestIdCode || requestId} (${options.bloodGroup || ''}) — ${getStatusLabelBn(status)}${options.adminRemarks ? ` | নোট: ${clamp(options.adminRemarks, 180)}` : ''}`,
          relatedId: requestId,
          link: `/my-applications/blood/${requestId}`,
        });
      } catch (notifErr) {
        console.warn('Member blood notification skipped:', notifErr);
      }
    }

    if (status === 'approved' || status === 'searching_donor') {
      try {
        await createNotificationDoc({
          recipientUid: 'all_members',
          type: 'blood_request',
          title: `জরুরি রক্তের প্রয়োজন (${options?.bloodGroup || ''})`,
          message: `${clamp(options?.hospital || '', 80)} (${clamp(options?.location || '', 60)}) — ${getStatusLabelBn(status)}। অনুগ্রহ করে রক্তদানে এগিয়ে আসুন।`,
          relatedId: requestId,
          link: '/blood',
        });
      } catch (notifErr) {
        console.warn('Broadcast blood notification skipped:', notifErr);
      }
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('blood_request_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBloodRequestDoc(requestId: string): Promise<void> {
  const path = `blood_requests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'blood_requests', requestId));
    cacheService.recordWrite(1);
    notifyMutationInvalidation('blood_request_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Events & Proposals
 */
export async function upsertEventDoc(event: EventProgram, isNew: boolean): Promise<void> {
  const path = `events/${event.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: clamp(event.id, 128),
      title: clamp(event.title, 200),
      description: clamp(event.description, 4000),
      date: clamp(event.date, 30),
      time: clamp(event.time || '', 80),
      location: clamp(event.location, 200),
      category: event.category,
      bannerImage: assertCleanMediaUrl(event.bannerImage, 'ইভেন্ট ব্যানার'),
      galleryImages: (event.galleryImages || []).slice(0, 10).map((u) => assertCleanMediaUrl(u, 'ইভেন্ট গ্যালারি ছবি')),
      organizer: clamp(event.organizer || 'সাউদাস', 150),
      registrationDetails: clamp(event.registrationDetails || '', 500),
      budget: clamp(event.budget || '', 120),
      status: event.status,
      published: Boolean(event.published),
      postedBy: clamp(event.postedBy || 'সাউদাস এডমিন', 150),
      postedByUid: clamp(event.postedByUid || auth.currentUser?.uid || 'system', 128),
      updatedAt: serverTimestamp(),
    };
    if (event.linkedProposalId) payload.linkedProposalId = clamp(event.linkedProposalId, 128);
    if (event.proposalStatus) payload.proposalStatus = event.proposalStatus;
    if (isNew) {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'events', event.id), payload);
    } else {
      await updateDoc(doc(db, 'events', event.id), payload);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('event_update');
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteEventDoc(eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'events', eventId));
    cacheService.recordWrite(1);
    notifyMutationInvalidation('event_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}`);
  }
}

export async function createEventProposalDoc(
  data: Omit<EventProposal, 'id' | 'status' | 'createdAt'>
): Promise<string> {
  try {
    const ref = doc(collection(db, 'event_proposals'));
    const payload: Record<string, unknown> = {
      id: ref.id,
      title: clamp(data.title, 200),
      description: clamp(data.description, 4000),
      date: clamp(data.date, 30),
      time: clamp(data.time || '', 80),
      location: clamp(data.location, 200),
      category: data.category,
      bannerImage: assertCleanMediaUrl(data.bannerImage, 'প্রস্তাবিত ইভেন্টের ব্যানার'),
      organizer: clamp(data.organizer || data.proposerName, 150),
      budget: clamp(data.budget || '', 120),
      registrationDetails: clamp(data.registrationDetails || '', 500),
      proposerUid: clamp(data.proposerUid, 128),
      proposerName: clamp(data.proposerName, 150),
      proposerMemberId: clamp(data.proposerMemberId || '', 60),
      status: 'pending_review',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    cacheService.recordWrite(1);
    notifyMutationInvalidation('event_update');

    try {
      await createNotificationDoc({
        recipientUid: 'admins',
        type: 'event',
        title: 'নতুন কর্মসূচি / ইভেন্ট প্রস্তাবনা জমা হয়েছে',
        message: `${clamp(data.proposerName, 80)}${data.proposerMemberId ? ` (${clamp(data.proposerMemberId, 30)})` : ''} — "${clamp(data.title, 90)}"`,
        relatedId: ref.id,
        link: '/admin/events',
      });
    } catch (notifErr) {
      console.warn('Admin event proposal notification skipped:', notifErr);
    }

    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'event_proposals');
  }
}

export async function updateEventProposalStatusDoc(
  proposalId: string,
  status: EventProposal['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'event_proposals', proposalId), {
      status,
      updatedAt: serverTimestamp(),
    });
    cacheService.recordWrite(1);
    notifyMutationInvalidation('event_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `event_proposals/${proposalId}`);
  }
}

export async function saveAndTransitionEventProposalDoc(params: {
  proposal: EventProposal;
  updates: {
    title: string;
    description: string;
    date: string;
    time: string;
    location: string;
    category: EventProposal['category'];
    budget?: string;
    bannerImage?: string;
    organizer?: string;
    registrationDetails?: string;
    adminNotes?: string;
    status: EventProposalStatus;
  };
  reviewerUid?: string;
  reviewerName?: string;
}): Promise<{ linkedEventId?: string }> {
  const { proposal, updates, reviewerUid, reviewerName } = params;
  const actorUid = clamp(reviewerUid || auth.currentUser?.uid || 'admin', 128);
  const actorName = clamp(reviewerName || auth.currentUser?.displayName || 'প্রশাসক', 150);
  const nextStatus = updates.status;

  try {
    let linkedEventId = proposal.linkedEventId || '';
    const shouldPublishEvent =
      nextStatus === 'approved_scheduled' || nextStatus === 'approved' || nextStatus === 'completed';
    const nextEventStatus: EventProgram['status'] = nextStatus === 'completed' ? 'completed' : 'upcoming';

    if (shouldPublishEvent) {
      const eventDocId = linkedEventId || `evt_${proposal.id}`;
      const existingEventSnap = linkedEventId
        ? await getDoc(doc(db, 'events', linkedEventId)).catch(() => null)
        : null;
      const isNewEvent = !existingEventSnap || !existingEventSnap.exists();

      const eventPayload: Record<string, unknown> = {
        id: eventDocId,
        title: clamp(updates.title, 200),
        description: clamp(updates.description, 4000),
        date: clamp(updates.date, 30),
        time: clamp(updates.time || '', 80),
        location: clamp(updates.location, 200),
        category: updates.category,
        bannerImage: assertCleanMediaUrl(updates.bannerImage || proposal.bannerImage, 'ইভেন্ট ব্যানার'),
        organizer: clamp(updates.organizer || proposal.organizer || 'সাউদাস', 150),
        registrationDetails: clamp(updates.registrationDetails || proposal.registrationDetails || '', 500),
        budget: clamp(updates.budget || '', 120),
        linkedProposalId: proposal.id,
        proposalStatus: nextStatus,
        status: nextEventStatus,
        published: true,
        postedBy: clamp(proposal.proposerName || actorName, 150),
        postedByUid: clamp(proposal.proposerUid || actorUid, 128),
        updatedAt: serverTimestamp(),
      };

      if (isNewEvent) {
        eventPayload.galleryImages = [];
        eventPayload.createdAt = serverTimestamp();
        await setDoc(doc(db, 'events', eventDocId), eventPayload);
      } else {
        await updateDoc(doc(db, 'events', eventDocId), eventPayload);
      }
      linkedEventId = eventDocId;
    } else if (linkedEventId) {
      const existingEventSnap = await getDoc(doc(db, 'events', linkedEventId)).catch(() => null);
      if (existingEventSnap?.exists()) {
        await updateDoc(doc(db, 'events', linkedEventId), {
          published: false,
          proposalStatus: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const propPatch: Record<string, unknown> = {
      title: clamp(updates.title, 200),
      description: clamp(updates.description, 4000),
      date: clamp(updates.date, 30),
      time: clamp(updates.time || '', 80),
      location: clamp(updates.location, 200),
      category: updates.category,
      budget: clamp(updates.budget || '', 120),
      bannerImage: assertCleanMediaUrl(updates.bannerImage, 'প্রস্তাবনার ব্যানার'),
      organizer: clamp(updates.organizer || proposal.organizer || 'সাউদাস', 150),
      registrationDetails: clamp(updates.registrationDetails || '', 500),
      adminNotes: clamp(updates.adminNotes || '', 500),
      status: nextStatus,
      reviewedByUid: actorUid,
      reviewedByName: actorName,
      updatedAt: serverTimestamp(),
    };
    if (linkedEventId) {
      propPatch.linkedEventId = linkedEventId;
    }

    await updateDoc(doc(db, 'event_proposals', proposal.id), propPatch);

    if (proposal.proposerUid) {
      try {
        await createNotificationDoc({
          recipientUid: proposal.proposerUid,
          recipientMemberId: proposal.proposerMemberId || '',
          type: 'event',
          title: `কর্মসূচি প্রস্তাবনা আপডেট: ${getEventProposalStatusLabelBn(nextStatus)}`,
          message: `"${clamp(updates.title, 80)}" — ${getEventProposalStatusLabelBn(nextStatus)}${updates.adminNotes ? ` | মন্তব্য: ${clamp(updates.adminNotes, 180)}` : ''}`,
          relatedId: linkedEventId || proposal.id,
          link: linkedEventId && shouldPublishEvent ? `/events/${linkedEventId}` : '/propose-event',
        });
      } catch (notifErr) {
        console.warn('Proposer notification skipped:', notifErr);
      }
    }

    await recordAuditLog(
      'REVIEW_OR_UPDATE_EVENT_PROPOSAL',
      'event_proposals',
      proposal.id,
      { status: proposal.status, linkedEventId: proposal.linkedEventId || '' },
      { status: nextStatus, linkedEventId }
    );
    cacheService.recordWrite(1);
    notifyMutationInvalidation('event_update');

    return { linkedEventId: linkedEventId || undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `event_proposals/${proposal.id}`);
  }
}

/**
 * Payment Accounts, Donations, Expenses
 */
export async function upsertPaymentAccountDoc(account: PaymentAccount): Promise<void> {
  const path = `payment_accounts/${account.id}`;
  try {
    await setDoc(doc(db, 'payment_accounts', account.id), {
      id: clamp(account.id, 128),
      type: account.type,
      name: clamp(account.name, 150),
      accountNumber: clamp(account.accountNumber, 60),
      accountHolder: clamp(account.accountHolder || '', 150),
      branch: clamp(account.branch || '', 150),
      instructions: clamp(account.instructions || '', 500),
      isActive: Boolean(account.isActive),
      updatedAt: serverTimestamp(),
    });
    cacheService.recordWrite(1);
    notifyMutationInvalidation('payment_account_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePaymentAccountDoc(accountId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'payment_accounts', accountId));
    cacheService.recordWrite(1);
    notifyMutationInvalidation('payment_account_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `payment_accounts/${accountId}`);
  }
}

export async function createDonationDoc(
  data: Omit<DonationRecord, 'id' | 'status' | 'createdAt'>
): Promise<string> {
  try {
    const ref = doc(collection(db, 'donations'));
    await setDoc(ref, {
      id: ref.id,
      donorUid: clamp(data.donorUid || auth.currentUser?.uid || '', 128),
      donorName: clamp(data.donorName, 150),
      phone: clamp(data.phone, 30),
      amount: Math.max(10, Math.min(100000000, Number(data.amount) || 0)),
      paymentMethod: clamp(data.paymentMethod, 60),
      transactionId: clamp(data.transactionId, 120),
      senderAccountNumber: clamp(data.senderAccountNumber, 60),
      paymentDate: clamp(data.paymentDate, 30),
      purpose: clamp(data.purpose, 200),
      notes: clamp(data.notes || '', 500),
      publicRecognitionConsent: Boolean(data.publicRecognitionConsent),
      isAnonymous: Boolean(data.isAnonymous),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      await createNotificationDoc({
        recipientUid: 'admins',
        type: 'donation',
        title: 'নতুন অনুদান যাচাইয়ের জন্য জমা হয়েছে',
        message: `${clamp(data.donorName, 80)} — ৳${Math.max(10, Number(data.amount) || 0)} (${clamp(data.paymentMethod, 30)})`,
        relatedId: ref.id,
        link: '/admin/donations',
      });
    } catch (notifErr) {
      console.warn('Admin donation notification skipped:', notifErr);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('donation_update');
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'donations');
  }
}

export async function updateDonationStatusDoc(
  donationId: string,
  status: DonationRecord['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'donations', donationId), {
      status,
      updatedAt: serverTimestamp(),
    });
    cacheService.recordWrite(1);
    notifyMutationInvalidation('donation_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `donations/${donationId}`);
  }
}

export async function createExpenseDoc(
  data: Omit<ExpenseRecord, 'id' | 'createdAt'>
): Promise<string> {
  try {
    const ref = doc(collection(db, 'expenses'));
    await setDoc(ref, {
      id: ref.id,
      title: clamp(data.title, 200),
      category: clamp(data.category, 100),
      amount: Math.max(1, Math.min(100000000, Number(data.amount) || 0)),
      date: clamp(data.date, 30),
      description: clamp(data.description || '', 1000),
      receiptUrl: assertCleanMediaUrl(data.receiptUrl, 'ব্যয়ের রশিদ'),
      createdByUid: clamp(data.createdByUid || auth.currentUser?.uid || '', 128),
      createdByName: clamp(data.createdByName, 150),
      approvalStatus: data.approvalStatus || 'approved',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    cacheService.recordWrite(1);
    notifyMutationInvalidation('expense_update');
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'expenses');
  }
}

export async function updateExpenseStatusDoc(
  expenseId: string,
  approvalStatus: ExpenseRecord['approvalStatus']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'expenses', expenseId), {
      approvalStatus,
      updatedAt: serverTimestamp(),
    });
    cacheService.recordWrite(1);
    notifyMutationInvalidation('expense_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenses/${expenseId}`);
  }
}

/**
 * Assistance Applications & Unified Action Timeline / Internal Notes
 */
export async function createAssistanceApplicationDoc(
  data: Omit<AssistanceApplication, 'id' | 'status' | 'createdAt'>
): Promise<{ id: string; applicationId: string }> {
  try {
    const ref = doc(collection(db, 'assistance_applications'));
    const applicationId = clamp(data.applicationId || buildAssistanceApplicationIdCode(), 40);
    const applicantUid = clamp(data.applicantUid || auth.currentUser?.uid || '', 128);
    const nowIso = new Date().toISOString();
    const submittedDate = clamp(data.submittedDate || nowIso.slice(0, 10), 30);

    await setDoc(ref, {
      id: ref.id,
      applicationId,
      applicationType: 'humanitarian',
      applicantType: data.applicantType === 'member' ? 'member' : 'registered_user',
      applicantMemberId: clamp(data.applicantMemberId || '', 60),
      applicantUid,
      applicantName: clamp(data.applicantName, 150),
      contactPhone: clamp(data.contactPhone, 30),
      address: clamp(data.address, 300),
      area: clamp(data.area || data.address, 150),
      emergencyContact: clamp(data.emergencyContact || '', 150),
      supportDetails: clamp(data.supportDetails || '', 500),
      submittedDate,
      category: data.category,
      description: clamp(data.description, 2000),
      documentUrl: assertCleanMediaUrl(data.documentUrl, 'সহায়তার নথি/ছবি'),
      requestedAmount: Math.max(0, Number(data.requestedAmount) || 0),
      status: 'submitted',
      reviewerNotes: '',
      lastActionAt: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      const actRef = doc(collection(db, 'application_actions'));
      await setDoc(actRef, {
        id: actRef.id,
        applicationDocId: ref.id,
        applicationId,
        applicationType: 'humanitarian',
        applicantUid,
        status: 'submitted',
        actionTitle: 'আবেদন জমা হয়েছে',
        publicComment: `আপনার ${getAssistanceCategoryLabelBn(data.category)} আবেদনটি সফলভাবে জমা হয়েছে এবং পর্যালোচনা তালিকায় যুক্ত হয়েছে।`,
        actorUid: applicantUid,
        actorName: clamp(data.applicantName, 150),
        actorType: 'applicant',
        createdAt: serverTimestamp(),
      });
    } catch (actErr) {
      console.warn('Initial assistance action skipped:', actErr);
    }

    try {
      await createNotificationDoc({
        recipientUid: 'admins',
        type: 'assistance',
        title: `নতুন মানবিক সহায়তার আবেদন (${getAssistanceCategoryLabelBn(data.category)})`,
        message: `${applicationId} • ${clamp(data.applicantName, 70)} (${clamp(data.area || data.address, 60)})`,
        relatedId: ref.id,
        link: '/admin/requests?tab=humanitarian',
      });
    } catch (notifErr) {
      console.warn('Admin assistance notification skipped:', notifErr);
    }

    cacheService.recordWrite(1);
    notifyMutationInvalidation('assistance_update');
    return { id: ref.id, applicationId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'assistance_applications');
  }
}

export async function updateAssistanceStatusDoc(
  appId: string,
  status: AssistanceApplication['status'],
  reviewerNotes?: string
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (reviewerNotes !== undefined) {
      payload.reviewerNotes = clamp(reviewerNotes, 500);
    }
    await updateDoc(doc(db, 'assistance_applications', appId), payload);
    cacheService.recordWrite(1);
    notifyMutationInvalidation('assistance_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `assistance_applications/${appId}`);
  }
}

export async function recordApplicationActionAndUpdateStatusDoc(params: {
  applicationType: 'humanitarian' | 'blood';
  docId: string;
  applicationId: string;
  applicantUid: string;
  applicantMemberId?: string;
  status: AssistanceApplication['status'] | BloodRequest['status'];
  actionTitle: string;
  publicComment?: string;
  nextSteps?: string;
  closingRemarks?: string;
  internalNote?: string;
  assignedAdminUid?: string;
  assignedAdminName?: string;
  previousBloodHistory?: BloodRequestStatusHistoryItem[];
  bloodMeta?: {
    bloodGroup?: string;
    hospital?: string;
    location?: string;
    patientName?: string;
  };
}): Promise<void> {
  const {
    applicationType,
    docId,
    applicationId,
    applicantUid,
    applicantMemberId,
    status,
    actionTitle,
    publicComment,
    nextSteps,
    closingRemarks,
    internalNote,
    assignedAdminUid,
    assignedAdminName,
    previousBloodHistory,
    bloodMeta,
  } = params;

  const actorUid = clamp(auth.currentUser?.uid || 'admin', 128);
  const actorName = clamp(auth.currentUser?.displayName || 'সাউদাস প্রশাসক', 150);
  const nowIso = new Date().toISOString();
  const cleanPublicComment = clamp(publicComment || '', 1000);
  const cleanNextSteps = clamp(nextSteps || '', 500);
  const cleanClosingRemarks = clamp(closingRemarks || '', 500);
  const cleanTitle = clamp(actionTitle || `অবস্থা পরিবর্তন: ${getStatusLabelBn(status)}`, 200);
  const collectionName = applicationType === 'humanitarian' ? 'assistance_applications' : 'blood_requests';

  try {
    if (applicationType === 'humanitarian') {
      const appPatch: Record<string, unknown> = {
        status,
        lastActionAt: nowIso,
        updatedAt: serverTimestamp(),
      };
      if (publicComment !== undefined) appPatch.reviewerNotes = clamp(cleanPublicComment, 500);
      if (nextSteps !== undefined) appPatch.nextSteps = cleanNextSteps;
      if (closingRemarks !== undefined) appPatch.closingRemarks = cleanClosingRemarks;
      if (assignedAdminUid !== undefined) appPatch.assignedAdminUid = clamp(assignedAdminUid, 128);
      if (assignedAdminName !== undefined) appPatch.assignedAdminName = clamp(assignedAdminName, 150);
      await updateDoc(doc(db, 'assistance_applications', docId), appPatch);
    } else {
      const prev = Array.isArray(previousBloodHistory) ? previousBloodHistory : [];
      const historyEntry: BloodRequestStatusHistoryItem = {
        status: status as BloodRequest['status'],
        labelBn: getStatusLabelBn(status),
        note: clamp(cleanPublicComment || cleanTitle, 300),
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAt: nowIso,
      };
      const bloodPatch: Record<string, unknown> = {
        status,
        statusHistory: [...prev, historyEntry].slice(-50),
        lastActionAt: nowIso,
        updatedAt: serverTimestamp(),
      };
      if (publicComment !== undefined) bloodPatch.adminRemarks = clamp(cleanPublicComment, 500);
      if (nextSteps !== undefined) bloodPatch.nextSteps = cleanNextSteps;
      if (closingRemarks !== undefined) bloodPatch.closingRemarks = cleanClosingRemarks;
      if (assignedAdminUid !== undefined) bloodPatch.assignedAdminUid = clamp(assignedAdminUid, 128);
      if (assignedAdminName !== undefined) bloodPatch.assignedAdminName = clamp(assignedAdminName, 150);
      await updateDoc(doc(db, 'blood_requests', docId), bloodPatch);
    }

    // Public-to-applicant timeline action (strictly zero internalNote leakage)
    const actionRef = doc(collection(db, 'application_actions'));
    await setDoc(actionRef, {
      id: actionRef.id,
      applicationDocId: clamp(docId, 128),
      applicationId: clamp(applicationId, 40),
      applicationType,
      applicantUid: clamp(applicantUid || 'unknown', 128),
      status: clamp(status, 40),
      actionTitle: cleanTitle,
      publicComment: cleanPublicComment,
      nextSteps: cleanNextSteps,
      closingRemarks: cleanClosingRemarks,
      actorUid,
      actorName,
      actorType: 'admin',
      createdAt: serverTimestamp(),
    });

    // Optional Admin-Only Private Internal Note (strictly isolated collection)
    const cleanInternal = clamp(internalNote || '', 1500);
    if (cleanInternal) {
      const noteRef = doc(collection(db, 'application_internal_notes'));
      await setDoc(noteRef, {
        id: noteRef.id,
        applicationDocId: clamp(docId, 128),
        applicationId: clamp(applicationId, 40),
        applicationType,
        note: cleanInternal,
        authorUid: actorUid,
        authorName: actorName,
        createdAt: serverTimestamp(),
      });
    }

    // Applicant notification
    if (applicantUid) {
      try {
        await createNotificationDoc({
          recipientUid: applicantUid,
          recipientMemberId: applicantMemberId || '',
          type: applicationType === 'blood' ? 'blood_request' : 'assistance',
          title:
            applicationType === 'blood'
              ? `রক্তের আবেদন (${applicationId}): ${getStatusLabelBn(status)}`
              : `মানবিক সহায়তার আবেদন (${applicationId}): ${getStatusLabelBn(status)}`,
          message: `${cleanTitle}${cleanPublicComment ? ` — ${clamp(cleanPublicComment, 220)}` : ''}`,
          relatedId: docId,
          link: `/my-applications/${applicationType}/${docId}`,
        });
      } catch (notifErr) {
        console.warn('Applicant action notification skipped:', notifErr);
      }
    }

    if (applicationType === 'blood' && (status === 'approved' || status === 'searching_donor')) {
      try {
        await createNotificationDoc({
          recipientUid: 'all_members',
          type: 'blood_request',
          title: `জরুরি রক্তের প্রয়োজন (${bloodMeta?.bloodGroup || ''})`,
          message: `${clamp(bloodMeta?.hospital || '', 80)} (${clamp(bloodMeta?.location || '', 60)}) — ${getStatusLabelBn(status)}। অনুগ্রহ করে রক্তদানে এগিয়ে আসুন।`,
          relatedId: docId,
          link: '/blood',
        });
      } catch (notifErr) {
        console.warn('Broadcast blood notification skipped:', notifErr);
      }
    }

    await recordAuditLog(
      'RECORD_APPLICATION_ACTION',
      collectionName,
      docId,
      undefined,
      { applicationId, status, actionTitle: cleanTitle, assignedAdminUid: assignedAdminUid || '' }
    );
    cacheService.recordWrite(1);
    notifyMutationInvalidation(applicationType === 'blood' ? 'blood_request_update' : 'assistance_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${docId}`);
  }
}

/**
 * Announcements, Chat Messages, Notifications, Gallery, Designations, Settings, Admin Roles
 */
export async function upsertAnnouncementDoc(
  item: AnnouncementItem,
  isNew: boolean
): Promise<void> {
  const path = `announcements/${item.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: clamp(item.id, 128),
      title: clamp(item.title, 200),
      content: clamp(item.content, 3000),
      priority: item.priority,
      audience: item.audience,
      published: Boolean(item.published),
      imageUrl: assertCleanMediaUrl(item.imageUrl, 'নোটিশের ছবি'),
      authorName: clamp(item.authorName, 150),
      authorUid: clamp(item.authorUid || auth.currentUser?.uid || '', 128),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'announcements', item.id), payload);
    } else {
      await updateDoc(doc(db, 'announcements', item.id), payload);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('notice_update');
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncementDoc(noticeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', noticeId));
    cacheService.recordWrite(1);
    notifyMutationInvalidation('notice_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${noticeId}`);
  }
}

export async function sendChatMessageDoc(
  msg: Omit<ChatMessage, 'id' | 'timestamp'>
): Promise<string> {
  try {
    const ref = doc(collection(db, 'messages'));
    await setDoc(ref, {
      id: ref.id,
      conversationId: clamp(msg.conversationId || 'saudas_general', 128),
      senderUid: clamp(msg.senderUid, 128),
      senderName: clamp(msg.senderName, 150),
      senderDesignation: clamp(msg.senderDesignation, 120),
      senderAvatar: assertCleanMediaUrl(msg.senderAvatar, 'প্রেরকের ছবি'),
      content: clamp(msg.content, 2000),
      imageUrl: assertCleanMediaUrl(msg.imageUrl, 'মেসেঞ্জার ছবি'),
      category: msg.category,
      timestamp: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }),
      reported: false,
      moderatedHidden: false,
      createdAt: serverTimestamp(),
    });
    cacheService.recordWrite(1);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'messages');
  }
}

export async function reportOrModerateMessageDoc(
  messageId: string,
  updates: { reported?: boolean; moderatedHidden?: boolean }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'messages', messageId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `messages/${messageId}`);
  }
}

export async function createNotificationDoc(
  notif: Omit<NotificationItem, 'id' | 'createdAt' | 'isRead' | 'body' | 'readAt'> & {
    body?: string;
    message?: string;
    customId?: string;
  }
): Promise<string> {
  try {
    const ref = notif.customId
      ? doc(db, 'notifications', clamp(notif.customId, 128))
      : doc(collection(db, 'notifications'));
    const textMessage = clamp(notif.message || notif.body || notif.title, 1000);
    const payload: Record<string, unknown> = {
      id: ref.id,
      notificationId: ref.id,
      recipientUid: clamp(notif.recipientUid, 128),
      recipientMemberId: clamp(notif.recipientMemberId || '', 60),
      type: notif.type,
      title: clamp(notif.title, 200),
      message: textMessage,
      body: textMessage,
      relatedId: clamp(notif.relatedId || '', 128),
      link: clamp(notif.link || '', 200),
      isRead: false,
      readAt: null,
      createdAt: serverTimestamp(),
    };
    if (notif.actorUid) payload.actorUid = clamp(notif.actorUid, 128);
    if (notif.actorName) payload.actorName = clamp(notif.actorName, 150);
    if (notif.actorEmail !== undefined) payload.actorEmail = clamp(notif.actorEmail, 200);
    if (notif.actorPhotoUrl !== undefined) payload.actorPhotoUrl = clamp(notif.actorPhotoUrl, 2000);
    if (notif.registeredAt) payload.registeredAt = clamp(notif.registeredAt, 50);

    await setDoc(ref, payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

/**
 * Unified Registered User Tracking & Deduplicated First-Time Admin Notification.
 * Works for BOTH Google and Email/Password users; NEVER stores passwords or auto-grants member/admin roles.
 */
export async function ensureRegisteredUserAccountDoc(
  user: User
): Promise<{ isNewUser: boolean; autoLinkedMemberId?: string }> {
  if (!user?.uid) return { isNewUser: false };

  const userRef = doc(db, 'users', user.uid);
  const nowIso = new Date().toISOString();
  let isNewUser = false;

  try {
    const existingSnap = await withRetry(() => getDoc(userRef));
    if (!existingSnap.exists()) {
      isNewUser = true;
      const payload = buildRegisteredUserCreatePayload(user, nowIso);
      await setDoc(userRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Deterministic notification ID `signup_${uid}` guarantees zero duplicate alerts
      const notifId = getDeterministicSignupNotifId(user.uid);
      const notifRef = doc(db, 'notifications', notifId);
      try {
        const existingNotif = await getDoc(notifRef).catch(() => null);
        if (!existingNotif || !existingNotif.exists()) {
          const notifPayload = buildUserSignupAdminNotification({
            uid: payload.uid,
            displayName: payload.displayName,
            email: payload.email,
            photoURL: payload.photoURL,
            registeredAt: payload.registeredAt,
            providerId: resolveAuthProviderId(user.providerData, user.providerId),
          });
          await setDoc(notifRef, {
            ...notifPayload,
            isRead: false,
            readAt: null,
            createdAt: serverTimestamp(),
          });
        }
      } catch (notifErr) {
        console.warn('User sign-up admin notification skipped/deduplicated:', notifErr);
      }
    } else {
      // Returning user: sync profile & lastLoginAt WITHOUT touching role or membershipStatus
      const patch = buildRegisteredUserReloginPatch(user, nowIso);
      await updateDoc(userRef, {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    }

    // Safe Verified Email-Claim Auto-Match: ONLY when emailVerified === true AND unique unlinked claim exists
    let autoLinkedMemberId: string | undefined;
    if (user.emailVerified === true && user.email) {
      const emailKey = encodeEmailClaimKey(user.email);
      const emailLower = user.email.trim().toLowerCase();
      if (emailKey && emailLower) {
        try {
          const existingLinkSnap = await getDoc(doc(db, 'uid_member_links', user.uid)).catch(() => null);
          if (!existingLinkSnap || !existingLinkSnap.exists()) {
            const claimSnap = await getDoc(doc(db, 'member_email_claims', emailKey)).catch(() => null);
            if (claimSnap && claimSnap.exists()) {
              const claim = claimSnap.data() as MemberEmailClaimRecord;
              if (
                claim.isUnique === true &&
                (!claim.linkedUid || claim.linkedUid === '') &&
                claim.emailLower === emailLower &&
                claim.memberId &&
                claim.memberIdCode
              ) {
                const memSnap = await getDoc(doc(db, 'members_public', claim.memberId)).catch(() => null);
                const privSnap = await getDoc(doc(db, 'members_private', user.uid)).catch(() => null);
                const memData = memSnap?.exists() ? (memSnap.data() as Member) : null;
                if (memData && (!memData.uid || memData.uid === '')) {
                  const batch = writeBatch(db);
                  batch.update(doc(db, 'member_email_claims', emailKey), {
                    linkedUid: user.uid,
                    updatedAt: serverTimestamp(),
                  });
                  batch.set(doc(db, 'uid_member_links', user.uid), {
                    uid: user.uid,
                    memberId: claim.memberId,
                    memberIdCode: claim.memberIdCode,
                    claimEmailKey: emailKey,
                    updatedAt: serverTimestamp(),
                  });
                  batch.update(doc(db, 'members_public', claim.memberId), {
                    uid: user.uid,
                    updatedAt: serverTimestamp(),
                  });
                  if (privSnap && privSnap.exists()) {
                    batch.update(doc(db, 'members_private', user.uid), {
                      memberId: claim.memberId,
                      memberIdCode: claim.memberIdCode,
                      role: 'member',
                      status: 'approved',
                      updatedAt: serverTimestamp(),
                    });
                  } else {
                    batch.set(doc(db, 'members_private', user.uid), {
                      uid: user.uid,
                      memberId: claim.memberId,
                      memberIdCode: claim.memberIdCode,
                      name: clamp(memData.name || user.displayName || 'সদস্য', 150),
                      email: clamp(emailLower, 200),
                      phone: clamp(
                        (memData as Member & { publicPhone?: string }).publicPhone ||
                          memData.phone ||
                          '01700000000',
                        30
                      ),
                      area: clamp(memData.area || 'যশোর', 150),
                      address: clamp(memData.area || 'যশোর', 300),
                      presentAddress: clamp(memData.area || 'যশোর', 300),
                      bloodGroup: memData.bloodGroup || 'O+',
                      profession: clamp(memData.profession || 'সমাজসেবক', 150),
                      designation: clamp(memData.designation || 'সাধারণ সদস্য', 120),
                      photo: clamp(memData.photo || user.photoURL || '', 150000),
                      ...(memData.photoThumbUrl ? { photoThumbUrl: clamp(memData.photoThumbUrl, 150000) } : {}),
                      photoUpdatedAt: clamp(memData.photoUpdatedAt || String(Date.now()), 60),
                      role: 'member',
                      status: 'approved',
                      publicContactConsent: Boolean(memData.publicContactConsent),
                      bloodGroupConsent: memData.bloodGroupConsent !== undefined ? Boolean(memData.bloodGroupConsent) : true,
                      isAvailableForBlood: Boolean(memData.isAvailableForBlood),
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    });
                  }
                  batch.update(userRef, {
                    accountRole: 'member',
                    membershipStatus: 'approved',
                    memberId: claim.memberId,
                    memberIdCode: claim.memberIdCode,
                    updatedAt: serverTimestamp(),
                  });
                  await batch.commit();
                  autoLinkedMemberId = claim.memberId;
                }
              }
            }
          }
        } catch (autoMatchErr) {
          console.warn('Verified email auto-claim skipped safely:', autoMatchErr);
        }
      }
    }

    return { isNewUser, autoLinkedMemberId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export const trackGoogleUserSignUp = ensureRegisteredUserAccountDoc;

export async function syncOwnUserMembershipPending(uid: string): Promise<void> {
  if (!uid) return;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await withRetry(() => getDoc(userRef));
    if (!snap.exists()) return;
    const data = snap.data() as RegisteredUserAccount;
    if (data.membershipStatus === 'not_a_member' || data.membershipStatus === 'rejected') {
      await updateDoc(userRef, {
        membershipStatus: 'pending',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('User membershipStatus pending sync warning:', error);
  }
}

export async function adminSyncRegisteredUserMembership(
  uid: string,
  updates: {
    accountRole: UserRole;
    membershipStatus: MembershipStatus;
    memberId?: string;
    memberIdCode?: string;
  }
): Promise<void> {
  if (!uid) return;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await withRetry(() => getDoc(userRef));
    if (!snap.exists()) return;
    const payload: Record<string, unknown> = {
      accountRole: updates.accountRole,
      membershipStatus: updates.membershipStatus,
      updatedAt: serverTimestamp(),
    };
    if (updates.memberId) payload.memberId = clamp(updates.memberId, 128);
    if (updates.memberIdCode) payload.memberIdCode = clamp(updates.memberIdCode, 40);
    await updateDoc(userRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function sendMembershipInviteNotification(
  user: RegisteredUserAccount
): Promise<string> {
  const notifId = await createNotificationDoc({
    recipientUid: user.uid,
    recipientMemberId: user.memberIdCode || '',
    type: 'membership',
    title: 'সাউদাস সদস্যপদের জন্য আবেদন করুন',
    message:
      'আপনার সাউদাস পোর্টাল অ্যাকাউন্ট সক্রিয় রয়েছে। আনুষ্ঠানিক সদস্যপদ ও ডিজিটাল আইডি কার্ড পেতে সদস্যপদ আবেদন ফরম পূরণ করুন।',
    relatedId: user.uid,
    link: '/register',
  });
  await recordAuditLog(
    'SEND_MEMBERSHIP_INVITATION',
    'users',
    user.uid,
    { membershipStatus: user.membershipStatus },
    { invitedEmail: user.email, invitedName: user.displayName }
  );
  return notifId;
}

export async function markNotificationReadDoc(
  notifOrId: Pick<NotificationItem, 'id' | 'recipientUid'> | string,
  viewerUid?: string
): Promise<void> {
  const notifId = typeof notifOrId === 'string' ? notifOrId : notifOrId.id;
  const recipientUid = typeof notifOrId === 'string' ? viewerUid || '' : notifOrId.recipientUid;
  const activeUid = viewerUid || auth.currentUser?.uid || '';

  try {
    if (!recipientUid || recipientUid === activeUid) {
      await updateDoc(doc(db, 'notifications', notifId), {
        isRead: true,
        readAt: serverTimestamp(),
      });
    } else if (activeUid) {
      const readId = `${activeUid}__${notifId}`;
      await setDoc(doc(db, 'notification_reads', readId), {
        id: readId,
        uid: clamp(activeUid, 128),
        notifId: clamp(notifId, 128),
        readAt: serverTimestamp(),
      });
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('notification_read');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsReadDoc(
  notifs: Array<Pick<NotificationItem, 'id' | 'recipientUid'>>,
  viewerUid?: string
): Promise<void> {
  if (!notifs.length) return;
  const activeUid = viewerUid || auth.currentUser?.uid || '';
  if (!activeUid) return;
  try {
    const batch = writeBatch(db);
    for (const item of notifs.slice(0, 100)) {
      if (item.recipientUid === activeUid) {
        batch.update(doc(db, 'notifications', item.id), {
          isRead: true,
          readAt: serverTimestamp(),
        });
      } else {
        const readId = `${activeUid}__${item.id}`;
        batch.set(doc(db, 'notification_reads', readId), {
          id: readId,
          uid: clamp(activeUid, 128),
          notifId: clamp(item.id, 128),
          readAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    cacheService.recordWrite(notifs.length);
    notifyMutationInvalidation('notification_read');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications/batch_read');
  }
}

export async function upsertGalleryItemDoc(item: GalleryItem, isNew: boolean): Promise<void> {
  const path = `gallery/${item.id}`;
  try {
    const normalized = normalizeGalleryItem(item);
    const isPub = Boolean(item.published && (item.isPublished !== undefined ? item.isPublished : true));
    const resolvedImage = assertCleanMediaUrl(
      normalized.thumbnailUrl || normalized.imageUrl || item.imageUrl,
      'গ্যালারি ছবি'
    );
    const resolvedMediaUrl = assertCleanMediaUrl(
      normalized.mediaUrl ||
        (normalized.mediaType === 'video' ? normalized.videoUrl || '' : resolvedImage),
      'গ্যালারি মিডিয়া'
    );

    const payload: Record<string, unknown> = {
      id: clamp(item.id, 128),
      mediaId: clamp(normalized.mediaId || item.id, 128),
      title: clamp(item.title, 200),
      caption: clamp(item.caption || item.description || item.title, 500),
      description: clamp(item.description || item.caption || '', 1500),
      category: item.category,
      mediaType: normalized.mediaType || 'image',
      imageUrl: resolvedImage,
      mediaUrl: resolvedMediaUrl,
      thumbnailUrl: assertCleanMediaUrl(normalized.thumbnailUrl || resolvedImage, 'ভিডিও থাম্বনেইল'),
      videoUrl: clamp(normalized.videoUrl || '', 1000),
      eventId: clamp(item.eventId || '', 128),
      eventName: clamp(item.eventName || '', 200),
      eventDate: clamp(item.eventDate || '', 30),
      displayOrder:
        typeof item.displayOrder === 'number' && Number.isFinite(item.displayOrder)
          ? Math.max(1, Math.min(9999, Math.round(item.displayOrder)))
          : 999,
      isFeatured: Boolean(item.isFeatured),
      hasBeneficiaryConsent: Boolean(item.hasBeneficiaryConsent),
      published: isPub,
      isPublished: isPub,
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'gallery', item.id), payload);
    } else {
      await updateDoc(doc(db, 'gallery', item.id), payload);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('gallery_update');
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteGalleryItemDoc(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'gallery', itemId));
    cacheService.recordWrite(1);
    notifyMutationInvalidation('gallery_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `gallery/${itemId}`);
  }
}

export async function upsertHomepageBannerDoc(
  banner: HomepageBanner,
  isNew: boolean
): Promise<void> {
  const path = `homepageBanners/${banner.id}`;
  const cleanDest = clamp(banner.destinationUrl || '', 500);
  if (!isSafeBannerDestinationUrl(cleanDest)) {
    throw new Error('অবৈধ গন্তব্য লিংক দেওয়া হয়েছে।');
  }
  try {
    const durationNum = Number(banner.displayDuration);
    const safeDuration =
      Number.isFinite(durationNum) && durationNum >= 2 && durationNum <= 30
        ? Math.round(durationNum)
        : DEFAULT_BANNER_DURATION_SECONDS;
    const orderNum = Number(banner.displayOrder);
    const safeOrder =
      Number.isFinite(orderNum) && orderNum >= 1 && orderNum <= 999
        ? Math.round(orderNum)
        : 1;

    const payload: Record<string, unknown> = {
      id: clamp(banner.id, 128),
      bannerId: clamp(banner.bannerId || banner.id, 128),
      imageUrl: assertCleanMediaUrl(banner.imageUrl, 'ব্যানারের ছবি'),
      title: clamp(banner.title || '', 200),
      subtitle: clamp(banner.subtitle || '', 500),
      buttonText: clamp(banner.buttonText || '', 80),
      destinationUrl: cleanDest,
      displayOrder: safeOrder,
      displayDuration: safeDuration,
      isActive: Boolean(banner.isActive),
      objectFit: banner.objectFit === 'contain' ? 'contain' : 'cover',
      objectPosition: banner.objectPosition || 'center',
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'homepageBanners', banner.id), payload);
    } else {
      await updateDoc(doc(db, 'homepageBanners', banner.id), payload);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('banner_update');
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteHomepageBannerDoc(bannerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'homepageBanners', bannerId));
    cacheService.recordWrite(1);
    notifyMutationInvalidation('banner_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `homepageBanners/${bannerId}`);
  }
}

export async function reorderHomepageBannersBatch(
  updates: Array<{ id: string; displayOrder: number }>
): Promise<void> {
  if (updates.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const u of updates) {
      batch.update(doc(db, 'homepageBanners', u.id), {
        displayOrder: Math.max(1, Math.min(999, Math.round(u.displayOrder))),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    cacheService.recordWrite(updates.length);
    notifyMutationInvalidation('banner_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'homepageBanners/reorder');
  }
}

export async function seedDefaultHomepageBannersBatch(
  banners: HomepageBanner[]
): Promise<void> {
  if (banners.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const b of banners) {
      const cleanDest = clamp(b.destinationUrl || '', 500);
      const durationNum = Number(b.displayDuration);
      const safeDuration =
        Number.isFinite(durationNum) && durationNum >= 2 && durationNum <= 30
          ? Math.round(durationNum)
          : DEFAULT_BANNER_DURATION_SECONDS;
      const orderNum = Number(b.displayOrder);
      const safeOrder =
        Number.isFinite(orderNum) && orderNum >= 1 && orderNum <= 999
          ? Math.round(orderNum)
          : 1;
      batch.set(doc(db, 'homepageBanners', b.id), {
        id: clamp(b.id, 128),
        bannerId: clamp(b.bannerId || b.id, 128),
        imageUrl: assertCleanMediaUrl(b.imageUrl, 'ব্যানারের ছবি'),
        title: clamp(b.title || '', 200),
        subtitle: clamp(b.subtitle || '', 500),
        buttonText: clamp(b.buttonText || '', 80),
        destinationUrl: isSafeBannerDestinationUrl(cleanDest) ? cleanDest : '',
        displayOrder: safeOrder,
        displayDuration: safeDuration,
        isActive: Boolean(b.isActive),
        objectFit: b.objectFit === 'contain' ? 'contain' : 'cover',
        objectPosition: b.objectPosition || 'center',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    cacheService.recordWrite(banners.length);
    notifyMutationInvalidation('banner_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'homepageBanners/seedDefaults');
  }
}

export async function upsertDesignationDoc(item: DesignationItem): Promise<void> {
  try {
    await setDoc(doc(db, 'designations', item.id), {
      id: clamp(item.id, 128),
      title: clamp(item.title, 120),
      committeeType: item.committeeType,
      sortOrder: Number(item.sortOrder) || 99,
      isActive: Boolean(item.isActive),
    });
    cacheService.recordWrite(1);
    notifyMutationInvalidation('designation_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `designations/${item.id}`);
  }
}

export async function deleteDesignationDoc(designationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'designations', designationId));
    cacheService.recordWrite(1);
    notifyMutationInvalidation('designation_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `designations/${designationId}`);
  }
}

export async function saveDesignationAndSyncMembers(params: {
  item: DesignationItem;
  previousTitle?: string;
  members: Member[];
  idCards: MemberIdCardRecord[];
}): Promise<number> {
  const { item, previousTitle, members, idCards } = params;
  await upsertDesignationDoc(item);

  const cleanPrev = (previousTitle || '').trim();
  const cleanNext = item.title.trim();
  let updatedCount = 0;

  if (cleanPrev && cleanPrev !== cleanNext) {
    const batch = writeBatch(db);
    const affectedMembers = members.filter((m) => (m.designation || '').trim() === cleanPrev);
    for (const m of affectedMembers) {
      batch.update(doc(db, 'members_public', m.id), {
        designation: clamp(cleanNext, 120),
        updatedAt: serverTimestamp(),
      });
      if (m.uid) {
        batch.update(doc(db, 'members_private', m.uid), {
          designation: clamp(cleanNext, 120),
          updatedAt: serverTimestamp(),
        });
      }
      updatedCount += 1;
    }

    const affectedCards = idCards.filter((c) => (c.designation || '').trim() === cleanPrev);
    for (const c of affectedCards) {
      batch.update(doc(db, 'member_id_cards', c.id), {
        designation: clamp(cleanNext, 120),
        updatedAt: serverTimestamp(),
      });
    }

    if (affectedMembers.length > 0 || affectedCards.length > 0) {
      await batch.commit();
      cacheService.recordWrite(affectedMembers.length + affectedCards.length);
      notifyMutationInvalidation('designation_update');
    }
  }

  return updatedCount;
}

export async function updateOrganizationSettingsDoc(settings: SiteContactSettings): Promise<void> {
  try {
    const fbCheck = validateHttpsSocialUrl(settings.facebookUrl, 'ফেসবুক পেজ লিংক');
    if (!fbCheck.valid) {
      throw new Error(fbCheck.error || 'অবৈধ ফেসবুক URL।');
    }
    const ytCheck = validateHttpsSocialUrl(settings.youtubeUrl, 'ইউটিউব চ্যানেল লিংক');
    if (!ytCheck.valid) {
      throw new Error(ytCheck.error || 'অবৈধ ইউটিউব URL।');
    }

    const cleanLogoUrl = assertCleanMediaUrl(settings.logoUrl, 'প্রতিষ্ঠানের লোগো');
    const payload: Record<string, unknown> = {
      orgNameBn: clamp(settings.orgNameBn, 200),
      orgNameEn: clamp(settings.orgNameEn || 'SAUDAS', 200),
      centralOfficeAddress: clamp(settings.centralOfficeAddress, 300),
      hotlineNumber: clamp(settings.hotlineNumber, 40),
      email: clamp(settings.email, 150),
      headerNoticeText: clamp(settings.headerNoticeText || '', 300),
      logoUrl: cleanLogoUrl,
      logoUpdatedAt: clamp(settings.logoUpdatedAt || '', 60),
      facebookUrl: clamp(fbCheck.normalizedUrl, 300),
      youtubeUrl: clamp(ytCheck.normalizedUrl, 300),
      updatedAt: serverTimestamp(),
    };
    if (settings.logoStoragePath !== undefined) {
      payload.logoStoragePath = cleanLogoUrl ? clamp(settings.logoStoragePath, 300) : '';
    }
    if (settings.logoFileType !== undefined) {
      payload.logoFileType = cleanLogoUrl ? clamp(settings.logoFileType, 60) : '';
    }
    if (settings.logoSizeBytes !== undefined) {
      payload.logoSizeBytes = cleanLogoUrl
        ? Math.max(0, Math.min(26_214_400, Math.round(Number(settings.logoSizeBytes) || 0)))
        : 0;
    }

    await setDoc(doc(db, 'organization_settings', 'main'), payload, { merge: true });
    cacheService.recordWrite(1);
    notifyMutationInvalidation('settings_update');
  } catch (error) {
    if (error instanceof Error && (error.message.includes('HTTPS') || error.message.includes('URL'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, 'organization_settings/main');
  }
}

function parseIsoDateBoundaryTs(isoDate: string | undefined, endOfDay: boolean): Timestamp | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) return null;
  const parsed = new Date(`${isoDate.trim()}T${endOfDay ? '23:59:59.999Z' : '00:00:00.000Z'}`);
  if (Number.isNaN(parsed.getTime())) return null;
  return Timestamp.fromDate(parsed);
}

function sanitizePermissionKeys(arr?: AdminPermissionKey[]): AdminPermissionKey[] {
  if (!Array.isArray(arr)) return [];
  return Array.from(new Set(arr.map((k) => clamp(k, 80) as AdminPermissionKey).filter(Boolean))).slice(0, 50);
}

export async function assignAdminRoleDoc(entry: AdminRoleEntry): Promise<void> {
  const path = `admins/${entry.uid}`;
  try {
    const ref = doc(db, 'admins', entry.uid);
    const existingSnap = await withRetry(() => getDoc(ref));
    const nowIso = new Date().toISOString();
    const status: AdminAssignmentStatus = entry.status || 'active';

    const sanitizedAssignedRoles = Array.isArray(entry.assignedRoles)
      ? entry.assignedRoles
          .slice(0, 15)
          .map((r) => ({
            roleId: clamp(r.roleId, 128),
            roleSlug: r.roleSlug,
            roleNameBn: clamp(r.roleNameBn, 150),
          }))
          .filter((r) => Boolean(r.roleId && r.roleNameBn))
      : [];

    const payload: Record<string, unknown> = {
      uid: clamp(entry.uid, 128),
      memberId: clamp(entry.memberId || '', 128),
      memberIdCode: clamp(entry.memberIdCode || '', 40),
      email: clamp(entry.email, 200),
      name: clamp(entry.name || '', 150),
      phone: clamp(entry.phone || '', 30),
      photo: clamp(entry.photo || '', 150000),
      designation: clamp(entry.designation || '', 120),
      adminRole: entry.adminRole,
      roleId: clamp(entry.roleId || '', 128),
      roleNameBn: clamp(entry.roleNameBn || '', 150),
      assignedRoles: sanitizedAssignedRoles,
      permissions: sanitizePermissionKeys(entry.permissions),
      customGrantedPermissions: sanitizePermissionKeys(entry.customGrantedPermissions),
      revokedPermissions: sanitizePermissionKeys(entry.revokedPermissions),
      status,
      startAt: clamp(entry.startAt || '', 30),
      expiresAt: clamp(entry.expiresAt || '', 30),
      grantedBy: clamp(entry.grantedBy || auth.currentUser?.uid || '', 128),
      grantedByName: clamp(entry.grantedByName || auth.currentUser?.displayName || auth.currentUser?.email || 'সুপার অ্যাডমিন', 150),
      assignedAt: clamp(entry.assignedAt || nowIso, 40),
      notes: clamp(entry.notes || '', 500),
      updatedAt: serverTimestamp(),
    };

    const startTs = parseIsoDateBoundaryTs(entry.startAt, false);
    const expiresTs = parseIsoDateBoundaryTs(entry.expiresAt, true);
    if (startTs) payload.startAtTs = startTs;
    if (expiresTs) payload.expiresAtTs = expiresTs;

    if (existingSnap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: existingSnap.data().createdAt || serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    // Best-effort sync to members_private/{uid} preserving approved member status
    try {
      const privRef = doc(db, 'members_private', entry.uid);
      const privSnap = await withRetry(() => getDoc(privRef));
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          role: status === 'active' ? entry.adminRole : 'member',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (syncErr) {
      console.warn('Admin role private sync warning:', syncErr);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('admin_role_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAdminAssignmentStatusDoc(
  uid: string,
  nextStatus: AdminAssignmentStatus,
  adminRoleForReactivate?: AdminRoleType
): Promise<void> {
  const path = `admins/${uid}`;
  try {
    const ref = doc(db, 'admins', uid);
    await updateDoc(ref, {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    try {
      const privRef = doc(db, 'members_private', uid);
      const privSnap = await withRetry(() => getDoc(privRef));
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          role: nextStatus === 'active' && adminRoleForReactivate ? adminRoleForReactivate : 'member',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (syncErr) {
      console.warn('Admin status private sync warning:', syncErr);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('admin_role_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeAdminRoleDoc(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
    try {
      const privRef = doc(db, 'members_private', uid);
      const privSnap = await withRetry(() => getDoc(privRef));
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          role: 'member',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (syncErr) {
      console.warn('Admin revoke private sync warning:', syncErr);
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('admin_role_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCustomAdminRoleDoc(roleDef: AdminRoleDefinition): Promise<void> {
  const cleanId = clamp(roleDef.id, 128);
  const path = `admin_roles/${cleanId}`;
  try {
    await setDoc(doc(db, 'admin_roles', cleanId), {
      id: cleanId,
      slug: clamp(roleDef.slug, 80),
      nameBn: clamp(roleDef.nameBn, 150),
      nameEn: clamp(roleDef.nameEn || '', 150),
      descriptionBn: clamp(roleDef.descriptionBn || '', 500),
      defaultPermissions: sanitizePermissionKeys(roleDef.defaultPermissions),
      isSystem: Boolean(roleDef.isSystem),
      isActive: roleDef.isActive !== false,
      createdBy: clamp(roleDef.createdBy || auth.currentUser?.uid || '', 128),
      createdAt: roleDef.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    cacheService.recordWrite(1);
    notifyMutationInvalidation('admin_role_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomAdminRoleDoc(roleId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admin_roles', roleId));
    cacheService.recordWrite(1);
    notifyMutationInvalidation('admin_role_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admin_roles/${roleId}`);
  }
}

/**
 * Private Digital Member ID Cards Lifecycle & Zero-PII Public Verification
 */
const buildPublicVerificationDocPayload = (params: {
  token: string;
  cardId: string;
  cardNumber?: string;
  memberIdCode: string;
  fullName?: string;
  designation?: string;
  area?: string;
  photo?: string;
  photoThumbUrl?: string;
  photoUpdatedAt?: string;
  publicContactConsent?: boolean;
  phoneVisibilityConsent?: boolean;
  phoneVisibilityApproved?: boolean;
  phoneVisibilityStatus?: PhoneVisibilityStatus;
  whatsappConsent?: boolean;
  whatsappEnabled?: boolean;
  phone?: string;
  memberStatus?: MemberIdCardRecord['memberStatus'];
  cardStatus: MemberIdCardRecord['status'];
  revokedReason?: string;
  issueDate: string;
  expiryDate: string;
}): Record<string, unknown> => {
  const memberStatus: MemberIdCardRecord['memberStatus'] =
    params.memberStatus === 'suspended' ||
    params.memberStatus === 'banned' ||
    params.memberStatus === 'expired'
      ? params.memberStatus
      : 'approved';
  const contactState = resolvePublicContactState({
    status: memberStatus,
    phone: params.phone,
    publicContactConsent: params.publicContactConsent,
    phoneVisibilityConsent: params.phoneVisibilityConsent,
    phoneVisibilityApproved: params.phoneVisibilityApproved,
    phoneVisibilityStatus: params.phoneVisibilityStatus,
    whatsappConsent: params.whatsappConsent,
    whatsappEnabled: params.whatsappEnabled,
  });
  const validityStatus = resolveIdCardVerificationValidityStatus({
    cardStatus: params.cardStatus,
    memberStatus,
    expiryDate: params.expiryDate,
  });

  return {
    token: clamp(params.token, 128),
    cardId: clamp(params.cardId, 128),
    cardNumber: clamp(params.cardNumber || '', 60),
    memberIdCode: clamp(params.memberIdCode, 40),
    orgName: 'সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস',
    fullName: clamp(params.fullName || '', 150),
    designation: clamp(params.designation || '', 120),
    area: clamp(params.area || '', 200),
    photo: clamp(params.photo || '', 150000),
    photoThumbUrl: clamp(params.photoThumbUrl || '', 150000),
    photoUpdatedAt: clamp(params.photoUpdatedAt || '', 60),
    publicContactConsent: contactState.consent,
    phoneVisibilityConsent: contactState.consent,
    phoneVisibilityApproved: contactState.approved,
    phoneVisibilityStatus: contactState.phoneVisibilityStatus,
    whatsappConsent: contactState.whatsappConsent,
    whatsappEnabled: contactState.whatsappEnabled,
    publicPhone: contactState.publicPhone,
    memberStatus,
    cardStatus: params.cardStatus,
    validityStatus,
    revokedReason: clamp(params.revokedReason || '', 300),
    issueDate: clamp(params.issueDate, 30),
    expiryDate: clamp(params.expiryDate, 30),
    updatedAt: serverTimestamp(),
  };
};

export async function generateOrReissueIdCardDoc(params: {
  member: Member;
  existingCard?: MemberIdCardRecord | null;
  privatePhone?: string;
  issueDate?: string;
  issueTime?: string;
  expiryDate?: string;
}): Promise<MemberIdCardRecord> {
  const { member, existingCard, privatePhone } = params;
  const user = auth.currentUser;
  if (!user) throw new Error('প্রশাসনিক সাইন-ইন প্রয়োজন।');
  if (member.status !== 'approved') {
    throw new Error('শুধুমাত্র অনুমোদিত সদস্যের জন্য ডিজিটাল আইডি কার্ড ইস্যু করা যাবে।');
  }

  const cardId = clamp(member.id, 128);
  const now = new Date();
  const nowDate = params.issueDate || now.toISOString().slice(0, 10);
  const nowTime =
    params.issueTime ||
    now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const nextYearDate =
    params.expiryDate ||
    new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10);
  const reissueCount = existingCard ? (existingCard.reissueCount || 0) + 1 : 0;
  const newToken = generateVerificationToken();
  const cardNumber = buildIdCardNumber(member.memberIdCode, reissueCount);
  const photoStamp = member.photoUpdatedAt || String(Date.now());
  const contactState = resolvePublicContactState({
    status: member.status,
    phone: privatePhone || member.phoneNumber || member.phone || '',
    publicContactConsent: member.publicContactConsent,
    phoneVisibilityConsent: member.phoneVisibilityConsent,
    phoneVisibilityApproved: member.phoneVisibilityApproved,
    phoneVisibilityStatus: member.phoneVisibilityStatus,
    whatsappConsent: member.whatsappConsent,
    whatsappEnabled: member.whatsappEnabled,
  });
  const resolvedPhone = contactState.rawPhone;
  const resolvedConsent = contactState.consent;

  try {
    const batch = writeBatch(db);

    // 1. Invalidate previous verification token atomically if reissuing
    if (existingCard?.verificationToken && existingCard.verificationToken !== newToken) {
      batch.set(
        doc(db, 'id_card_verifications', existingCard.verificationToken),
        buildPublicVerificationDocPayload({
          token: existingCard.verificationToken,
          cardId,
          cardNumber: existingCard.cardNumber || cardNumber,
          memberIdCode: member.memberIdCode,
          fullName: existingCard.fullName || member.name,
          designation: existingCard.designation || member.designation,
          area: existingCard.area || member.area || 'যশোর',
          photo: existingCard.photo || member.photo || '',
          photoThumbUrl: existingCard.photoThumbUrl || member.photoThumbUrl || '',
          photoUpdatedAt: existingCard.photoUpdatedAt || photoStamp,
          publicContactConsent: false,
          phoneVisibilityConsent: false,
          phoneVisibilityApproved: false,
          phoneVisibilityStatus: 'revoked',
          whatsappConsent: false,
          whatsappEnabled: false,
          phone: '',
          memberStatus: 'approved',
          cardStatus: 'revoked',
          revokedReason: 'নতুন কার্ড পুনঃইস্যু করায় পূর্বের টোকেন বাতিল করা হয়েছে',
          issueDate: existingCard.issueDate || nowDate,
          expiryDate: existingCard.expiryDate || nextYearDate,
        })
      );
    }

    // 2. Write new consent-safe verification document
    batch.set(
      doc(db, 'id_card_verifications', newToken),
      buildPublicVerificationDocPayload({
        token: newToken,
        cardId,
        cardNumber,
        memberIdCode: member.memberIdCode,
        fullName: member.name,
        designation: member.designation,
        area: member.area || 'যশোর',
        photo: member.photo || '',
        photoThumbUrl: member.photoThumbUrl || '',
        photoUpdatedAt: photoStamp,
        publicContactConsent: resolvedConsent,
        phoneVisibilityConsent: contactState.consent,
        phoneVisibilityApproved: contactState.approved,
        phoneVisibilityStatus: contactState.phoneVisibilityStatus,
        whatsappConsent: contactState.whatsappConsent,
        whatsappEnabled: contactState.whatsappEnabled,
        phone: resolvedPhone,
        memberStatus: 'approved',
        cardStatus: 'active',
        revokedReason: '',
        issueDate: nowDate,
        expiryDate: nextYearDate,
      })
    );

    // 3. Write/update private ID card record with real DB fields only
    const cardPayload: Record<string, unknown> = {
      id: cardId,
      memberId: cardId,
      uid: clamp(member.uid || '', 128),
      memberIdCode: clamp(member.memberIdCode, 40),
      cardNumber: clamp(cardNumber, 60),
      fullName: clamp(member.name, 150),
      fatherName: clamp(member.fatherName || '', 150),
      motherName: clamp(member.motherName || '', 150),
      designation: clamp(member.designation, 120),
      area: clamp(member.area || 'যশোর', 200),
      presentAddress: clamp(member.presentAddress || member.address || member.area || '', 300),
      permanentAddress: clamp(member.permanentAddress || '', 300),
      dob: clamp(member.dob || '', 30),
      joinedDate: clamp(member.joinedDate || nowDate, 30),
      bloodGroup: member.bloodGroup,
      bloodGroupConsent: member.bloodGroupConsent !== undefined ? Boolean(member.bloodGroupConsent) : true,
      publicContactConsent: resolvedConsent,
      phoneVisibilityConsent: contactState.consent,
      phoneVisibilityApproved: contactState.approved,
      phoneVisibilityStatus: contactState.phoneVisibilityStatus,
      whatsappConsent: contactState.whatsappConsent,
      whatsappEnabled: contactState.whatsappEnabled,
      photo: clamp(member.photo || '', 150000),
      photoThumbUrl: clamp(member.photoThumbUrl || '', 150000),
      photoUpdatedAt: clamp(photoStamp, 60),
      phone: resolvedPhone,
      phoneNumber: resolvedPhone,
      verificationToken: newToken,
      issueDate: clamp(nowDate, 30),
      issueTime: clamp(nowTime, 30),
      expiryDate: clamp(nextYearDate, 30),
      status: 'active',
      memberStatus: 'approved',
      reissueCount,
      issuedByUid: user.uid,
      revokedReason: '',
      updatedAt: serverTimestamp(),
    };

    if (!existingCard) {
      cardPayload.createdAt = serverTimestamp();
      batch.set(doc(db, 'member_id_cards', cardId), cardPayload);
    } else {
      batch.update(doc(db, 'member_id_cards', cardId), cardPayload);
    }

    await batch.commit();

    if (member.uid) {
      await createNotificationDoc({
        recipientUid: member.uid,
        recipientMemberId: member.memberIdCode,
        type: 'membership',
        title: existingCard ? 'আপনার ডিজিটাল আইডি কার্ড পুনরায় ইস্যু হয়েছে' : 'আপনার ডিজিটাল আইডি কার্ড প্রস্তুত হয়েছে',
        message: `কার্ড নম্বর ${cardNumber} সক্রিয় করা হয়েছে। সদস্য ড্যাশবোর্ডের "আমার ডিজিটাল আইডি কার্ড" অংশ থেকে দেখুন।`,
        relatedId: cardId,
        link: '/dashboard',
      });
    }

    await recordAuditLog(
      existingCard ? 'REISSUE_ID_CARD' : 'ISSUE_ID_CARD',
      'member_id_cards',
      cardId,
      existingCard ? { cardNumber: existingCard.cardNumber, status: existingCard.status } : undefined,
      { cardNumber, status: 'active', reissueCount }
    );

    return {
      id: cardId,
      memberId: cardId,
      uid: member.uid || '',
      memberIdCode: member.memberIdCode,
      cardNumber,
      fullName: member.name,
      fatherName: member.fatherName || '',
      motherName: member.motherName || '',
      designation: member.designation,
      area: member.area,
      presentAddress: member.presentAddress || member.address || member.area || '',
      permanentAddress: member.permanentAddress || '',
      dob: member.dob || '',
      joinedDate: member.joinedDate || nowDate,
      bloodGroup: member.bloodGroup,
      bloodGroupConsent: member.bloodGroupConsent !== undefined ? Boolean(member.bloodGroupConsent) : true,
      publicContactConsent: resolvedConsent,
      photo: member.photo,
      photoThumbUrl: member.photoThumbUrl || undefined,
      photoUpdatedAt: photoStamp,
      phone: resolvedPhone,
      verificationToken: newToken,
      issueDate: nowDate,
      issueTime: nowTime,
      expiryDate: nextYearDate,
      status: 'active',
      memberStatus: 'approved',
      reissueCount,
      issuedByUid: user.uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `member_id_cards/${cardId}`);
  }
}

export async function setIdCardStatusDoc(
  card: MemberIdCardRecord,
  nextStatus: 'active' | 'suspended' | 'revoked' | 'expired',
  reason = ''
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const defaultReason =
      nextStatus === 'suspended'
        ? 'প্রশাসনিক কারণে সাময়িক স্থগিত করা হয়েছে'
        : nextStatus === 'revoked'
        ? 'প্রশাসনিক সিদ্ধান্তে বাতিল করা হয়েছে'
        : nextStatus === 'expired'
        ? 'আইডি কার্ডের নির্ধারিত মেয়াদ শেষ হয়েছে'
        : '';
    const finalReason = nextStatus === 'active' ? '' : clamp(reason || defaultReason, 300);

    batch.update(doc(db, 'member_id_cards', card.id), {
      status: nextStatus,
      revokedReason: finalReason,
      updatedAt: serverTimestamp(),
    });

    if (card.verificationToken) {
      batch.set(
        doc(db, 'id_card_verifications', card.verificationToken),
        buildPublicVerificationDocPayload({
          token: card.verificationToken,
          cardId: card.id,
          cardNumber: card.cardNumber,
          memberIdCode: card.memberIdCode,
          fullName: card.fullName,
          designation: card.designation,
          area: card.area || 'যশোর',
          photo: card.photo || '',
          photoThumbUrl: card.photoThumbUrl || '',
          photoUpdatedAt: card.photoUpdatedAt || '',
          publicContactConsent: card.publicContactConsent,
          phoneVisibilityConsent: card.phoneVisibilityConsent,
          phoneVisibilityApproved: card.phoneVisibilityApproved,
          phoneVisibilityStatus: card.phoneVisibilityStatus,
          whatsappConsent: card.whatsappConsent,
          whatsappEnabled: card.whatsappEnabled,
          phone: card.phone || '',
          memberStatus: card.memberStatus || 'approved',
          cardStatus: nextStatus,
          revokedReason: finalReason,
          issueDate: card.issueDate,
          expiryDate: card.expiryDate,
        })
      );
    }

    await batch.commit();

    if (card.uid) {
      await createNotificationDoc({
        recipientUid: card.uid,
        recipientMemberId: card.memberIdCode,
        type: 'membership',
        title:
          nextStatus === 'active'
            ? 'আপনার ডিজিটাল আইডি কার্ড পুনরায় সক্রিয় হয়েছে'
            : nextStatus === 'suspended'
            ? 'আপনার ডিজিটাল আইডি কার্ড সাময়িক স্থগিত করা হয়েছে'
            : nextStatus === 'expired'
            ? 'আপনার ডিজিটাল আইডি কার্ডের মেয়াদ শেষ হয়েছে'
            : 'আপনার ডিজিটাল আইডি কার্ড বাতিল করা হয়েছে',
        message: finalReason || `কার্ড নম্বর ${card.cardNumber} এখন সক্রিয় ও বৈধ।`,
        relatedId: card.id,
        link: '/dashboard',
      });
    }

    await recordAuditLog(
      `SET_ID_CARD_${nextStatus.toUpperCase()}`,
      'member_id_cards',
      card.id,
      { status: card.status, cardNumber: card.cardNumber },
      { status: nextStatus, revokedReason: finalReason }
    );
    cacheService.recordWrite(1);
    notifyMutationInvalidation('id_card_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `member_id_cards/${card.id}`);
  }
}

export async function revokeIdCardDoc(
  card: MemberIdCardRecord,
  reason = 'প্রশাসনিক সিদ্ধান্তে নিষ্ক্রিয় করা হয়েছে'
): Promise<void> {
  return setIdCardStatusDoc(card, 'revoked', reason);
}

export async function syncMemberStatusToIdCard(
  memberId: string,
  nextStatus: 'approved' | 'suspended' | 'banned' | 'expired',
  reason = ''
): Promise<void> {
  try {
    const snap = await withRetry(() => getDoc(doc(db, 'member_id_cards', memberId)));
    if (!snap.exists()) return;
    const card = snap.data() as MemberIdCardRecord;
    const batch = writeBatch(db);
    const nextCardStatus: MemberIdCardRecord['status'] = getExpectedCardStatusForMemberStatus(nextStatus);
    const defaultReason =
      nextStatus === 'suspended'
        ? 'সদস্যপদ সাময়িকভাবে স্থগিত করা হয়েছে'
        : nextStatus === 'banned'
        ? 'সদস্যপদ বাতিল বা নিষিদ্ধ করা হয়েছে'
        : nextStatus === 'expired'
        ? 'সদস্যপদের মেয়াদ উত্তীর্ণ হয়েছে'
        : '';
    const nextReason = nextStatus === 'approved' ? '' : clamp(reason || defaultReason, 300);

    batch.update(doc(db, 'member_id_cards', memberId), {
      memberStatus: nextStatus,
      status: nextCardStatus,
      revokedReason: nextReason,
      updatedAt: serverTimestamp(),
    });
    if (card.verificationToken) {
      batch.set(
        doc(db, 'id_card_verifications', card.verificationToken),
        buildPublicVerificationDocPayload({
          token: card.verificationToken,
          cardId: memberId,
          cardNumber: card.cardNumber,
          memberIdCode: card.memberIdCode,
          fullName: card.fullName,
          designation: card.designation,
          area: card.area || 'যশোর',
          photo: card.photo || '',
          photoThumbUrl: card.photoThumbUrl || '',
          photoUpdatedAt: card.photoUpdatedAt || '',
          publicContactConsent: card.publicContactConsent,
          phoneVisibilityConsent: card.phoneVisibilityConsent,
          phoneVisibilityApproved: card.phoneVisibilityApproved,
          phoneVisibilityStatus: card.phoneVisibilityStatus,
          whatsappConsent: card.whatsappConsent,
          whatsappEnabled: card.whatsappEnabled,
          phone: card.phone || '',
          memberStatus: nextStatus,
          cardStatus: nextCardStatus,
          revokedReason: nextReason,
          issueDate: card.issueDate,
          expiryDate: card.expiryDate,
        })
      );
    }
    await batch.commit();
    cacheService.recordWrite(1);
    notifyMutationInvalidation('id_card_update');
  } catch (error) {
    console.warn('ID card status sync skipped:', error);
  }
}

export async function syncOwnProfileToIdCard(
  memberId: string,
  updates: {
    fullName?: string;
    fatherName?: string;
    motherName?: string;
    area?: string;
    presentAddress?: string;
    permanentAddress?: string;
    dob?: string;
    bloodGroup?: Member['bloodGroup'];
    bloodGroupConsent?: boolean;
    publicContactConsent?: boolean;
    phoneVisibilityConsent?: boolean;
    phoneVisibilityApproved?: boolean;
    phoneVisibilityStatus?: PhoneVisibilityStatus;
    whatsappConsent?: boolean;
    whatsappEnabled?: boolean;
    phone?: string;
    phoneNumber?: string;
    photo?: string;
    photoThumbUrl?: string;
    photoUpdatedAt?: string;
  }
): Promise<void> {
  const path = `member_id_cards/${memberId}`;
  try {
    const snap = await withRetry(() => getDoc(doc(db, 'member_id_cards', memberId)));
    if (!snap.exists()) return;
    const data = snap.data() as MemberIdCardRecord;
    if (data.status !== 'active' || data.memberStatus !== 'approved') return;

    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const resolvedName =
      updates.fullName !== undefined && updates.fullName.trim()
        ? clamp(updates.fullName, 150)
        : clamp(data.fullName, 150);
    const resolvedArea =
      updates.area !== undefined && updates.area.trim()
        ? clamp(updates.area, 200)
        : clamp(data.area || 'যশোর', 200);
    const resolvedPhoto =
      updates.photo !== undefined
        ? assertCleanMediaUrl(updates.photo, 'আইডি কার্ডের ছবি')
        : clamp(data.photo || '', 150000);
    const resolvedPhotoStamp =
      updates.photo !== undefined
        ? clamp(updates.photoUpdatedAt || String(Date.now()), 60)
        : clamp(data.photoUpdatedAt || '', 60);

    const contactState = resolvePublicContactState({
      status: 'approved',
      phone: updates.phoneNumber ?? updates.phone ?? data.phoneNumber ?? data.phone ?? '',
      publicContactConsent: updates.publicContactConsent ?? data.publicContactConsent,
      phoneVisibilityConsent: updates.phoneVisibilityConsent ?? data.phoneVisibilityConsent,
      phoneVisibilityApproved:
        updates.phoneVisibilityApproved !== undefined
          ? updates.phoneVisibilityApproved
          : data.phoneVisibilityApproved,
      phoneVisibilityStatus: updates.phoneVisibilityStatus ?? data.phoneVisibilityStatus,
      whatsappConsent: updates.whatsappConsent ?? data.whatsappConsent,
      whatsappEnabled: updates.whatsappEnabled ?? data.whatsappEnabled,
    });

    if (updates.fullName !== undefined && updates.fullName.trim()) {
      payload.fullName = resolvedName;
    }
    if (updates.fatherName !== undefined) payload.fatherName = clamp(updates.fatherName, 150);
    if (updates.motherName !== undefined) payload.motherName = clamp(updates.motherName, 150);
    if (updates.area !== undefined && updates.area.trim()) payload.area = resolvedArea;
    if (updates.presentAddress !== undefined) {
      payload.presentAddress = clamp(updates.presentAddress, 300);
    }
    if (updates.permanentAddress !== undefined) {
      payload.permanentAddress = clamp(updates.permanentAddress, 300);
    }
    if (updates.dob !== undefined) payload.dob = clamp(updates.dob, 30);
    if (updates.bloodGroup !== undefined) payload.bloodGroup = updates.bloodGroup;
    if (updates.bloodGroupConsent !== undefined) {
      payload.bloodGroupConsent = Boolean(updates.bloodGroupConsent);
    }
    payload.publicContactConsent = contactState.consent;
    payload.phoneVisibilityConsent = contactState.consent;
    payload.phoneVisibilityApproved = contactState.approved;
    payload.phoneVisibilityStatus = contactState.phoneVisibilityStatus;
    payload.whatsappConsent = contactState.whatsappConsent;
    payload.whatsappEnabled = contactState.whatsappEnabled;
    if (updates.phone !== undefined || updates.phoneNumber !== undefined) {
      payload.phone = contactState.rawPhone;
      payload.phoneNumber = contactState.rawPhone;
    }
    const resolvedPhotoThumb =
      updates.photoThumbUrl !== undefined
        ? assertCleanMediaUrl(updates.photoThumbUrl, 'আইডি কার্ডের থাম্বনেইল')
        : clamp(data.photoThumbUrl || '', 150000);
    if (updates.photo !== undefined) {
      payload.photo = resolvedPhoto;
      if (updates.photoThumbUrl !== undefined) {
        payload.photoThumbUrl = resolvedPhotoThumb;
      }
      payload.photoUpdatedAt = resolvedPhotoStamp;
    }

    await updateDoc(doc(db, 'member_id_cards', memberId), payload);

    if (data.verificationToken) {
      try {
        const verRef = doc(db, 'id_card_verifications', data.verificationToken);
        const verSnap = await getDoc(verRef);
        if (verSnap.exists() && verSnap.data()?.validityStatus === 'valid') {
          await updateDoc(verRef, {
            fullName: resolvedName,
            area: resolvedArea,
            photo: resolvedPhoto,
            photoThumbUrl: resolvedPhotoThumb,
            photoUpdatedAt: resolvedPhotoStamp,
            publicContactConsent: contactState.consent,
            phoneVisibilityConsent: contactState.consent,
            phoneVisibilityApproved: contactState.approved,
            phoneVisibilityStatus: contactState.phoneVisibilityStatus,
            whatsappConsent: contactState.whatsappConsent,
            whatsappEnabled: contactState.whatsappEnabled,
            publicPhone: contactState.publicPhone,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (verErr) {
        console.warn('Public verification profile sync skipped:', verErr);
      }
    }
    cacheService.recordWrite(1);
    notifyMutationInvalidation('id_card_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncAdminMemberToIdCard(
  member: Member,
  dateOverrides?: { issueDate?: string; expiryDate?: string }
): Promise<void> {
  const path = `member_id_cards/${member.id}`;
  try {
    const snap = await withRetry(() => getDoc(doc(db, 'member_id_cards', member.id)));
    if (!snap.exists()) return;
    const existing = snap.data() as MemberIdCardRecord;

    const photoStamp = clamp(member.photoUpdatedAt || existing.photoUpdatedAt || String(Date.now()), 60);
    const resolvedMemberStatus: MemberIdCardRecord['memberStatus'] =
      member.status === 'suspended' || member.status === 'banned' ? member.status : 'approved';
    const contactState = resolvePublicContactState({
      status: resolvedMemberStatus,
      phone: member.phoneNumber ?? member.phone ?? existing.phoneNumber ?? existing.phone ?? '',
      publicContactConsent: member.publicContactConsent ?? existing.publicContactConsent,
      phoneVisibilityConsent: member.phoneVisibilityConsent ?? existing.phoneVisibilityConsent,
      phoneVisibilityApproved:
        member.phoneVisibilityApproved !== undefined
          ? member.phoneVisibilityApproved
          : existing.phoneVisibilityApproved,
      phoneVisibilityStatus: member.phoneVisibilityStatus ?? existing.phoneVisibilityStatus,
      whatsappConsent:
        member.whatsappConsent !== undefined ? member.whatsappConsent : existing.whatsappConsent,
      whatsappEnabled:
        member.whatsappEnabled !== undefined ? member.whatsappEnabled : existing.whatsappEnabled,
    });
    const resolvedArea = clamp(member.area || existing.area || 'যশোর', 200);
    const resolvedPhoto =
      member.photo !== undefined
        ? assertCleanMediaUrl(member.photo, 'আইডি কার্ডের ছবি')
        : clamp(existing.photo || '', 150000);
    const nextIssueDate = clamp(dateOverrides?.issueDate || existing.issueDate || '', 30);
    const nextExpiryDate = clamp(dateOverrides?.expiryDate || existing.expiryDate || '', 30);
    const todayIso = new Date().toISOString().slice(0, 10);

    let resolvedCardStatus: MemberIdCardRecord['status'] = existing.status;
    if (dateOverrides?.expiryDate) {
      if (existing.status !== 'revoked' && existing.status !== 'suspended') {
        resolvedCardStatus = nextExpiryDate < todayIso ? 'expired' : 'active';
      }
    }

    const payload: Record<string, unknown> = {
      memberIdCode: clamp(member.memberIdCode, 40),
      fullName: clamp(member.name, 150),
      designation: clamp(member.designation, 120),
      area: resolvedArea,
      presentAddress: clamp(member.presentAddress || member.area || existing.presentAddress || 'যশোর', 300),
      bloodGroup: member.bloodGroup,
      publicContactConsent: contactState.consent,
      phoneVisibilityConsent: contactState.consent,
      phoneVisibilityApproved: contactState.approved,
      phoneVisibilityStatus: contactState.phoneVisibilityStatus,
      whatsappConsent: contactState.whatsappConsent,
      whatsappEnabled: contactState.whatsappEnabled,
      photo: resolvedPhoto,
      ...(member.photoThumbUrl !== undefined
        ? { photoThumbUrl: assertCleanMediaUrl(member.photoThumbUrl, 'আইডি কার্ডের থাম্বনেইল') }
        : existing.photoThumbUrl
        ? { photoThumbUrl: clamp(existing.photoThumbUrl, 150000) }
        : {}),
      photoUpdatedAt: photoStamp,
      status: resolvedCardStatus,
      memberStatus: resolvedMemberStatus,
      issueDate: nextIssueDate,
      expiryDate: nextExpiryDate,
      updatedAt: serverTimestamp(),
    };
    if (member.uid) payload.uid = clamp(member.uid, 128);
    if (member.dob !== undefined) payload.dob = clamp(member.dob, 30);
    if (member.joinedDate !== undefined) payload.joinedDate = clamp(member.joinedDate, 30);
    if (member.phone !== undefined || member.phoneNumber !== undefined) {
      payload.phone = contactState.rawPhone;
      payload.phoneNumber = contactState.rawPhone;
    }
    if (member.bloodGroupConsent !== undefined) {
      payload.bloodGroupConsent = Boolean(member.bloodGroupConsent);
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'member_id_cards', member.id), payload);

    if (existing.verificationToken) {
      batch.set(
        doc(db, 'id_card_verifications', existing.verificationToken),
        buildPublicVerificationDocPayload({
          token: existing.verificationToken,
          cardId: member.id,
          cardNumber: existing.cardNumber,
          memberIdCode: member.memberIdCode,
          fullName: member.name,
          designation: member.designation,
          area: resolvedArea,
          photo: resolvedPhoto,
          photoThumbUrl:
            member.photoThumbUrl !== undefined
              ? assertCleanMediaUrl(member.photoThumbUrl, 'আইডি কার্ডের থাম্বনেইল')
              : existing.photoThumbUrl || '',
          photoUpdatedAt: photoStamp,
          publicContactConsent: contactState.consent,
          phoneVisibilityConsent: contactState.consent,
          phoneVisibilityApproved: contactState.approved,
          phoneVisibilityStatus: contactState.phoneVisibilityStatus,
          whatsappConsent: contactState.whatsappConsent,
          whatsappEnabled: contactState.whatsappEnabled,
          phone: contactState.rawPhone,
          memberStatus: resolvedMemberStatus,
          cardStatus: resolvedCardStatus,
          revokedReason: existing.revokedReason || '',
          issueDate: nextIssueDate,
          expiryDate: nextExpiryDate,
        })
      );
    }

    await batch.commit();
    cacheService.recordWrite(1);
    notifyMutationInvalidation('id_card_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPublicCardVerification(
  token: string
): Promise<PublicIdCardVerification | null> {
  const clean = extractVerificationTokenFromInput(token);
  if (!/^[a-zA-Z0-9_-]{12,128}$/.test(clean)) return null;
  const path = `id_card_verifications/${clean}`;
  try {
    const docRef = doc(db, 'id_card_verifications', clean);
    const snap = await fetchServerFirstDoc(docRef, `id_card_verify:${clean}`);
    if (!snap.exists()) return null;
    const d = snap.data();

    const cardId = String(d.cardId || '');
    let fullName = typeof d.fullName === 'string' ? d.fullName : '';
    let designation = typeof d.designation === 'string' ? d.designation : '';
    let area = typeof d.area === 'string' ? d.area : '';
    let photo = typeof d.photo === 'string' ? d.photo : '';
    let photoThumbUrl = typeof d.photoThumbUrl === 'string' ? d.photoThumbUrl : '';
    let photoUpdatedAt = typeof d.photoUpdatedAt === 'string' ? d.photoUpdatedAt : '';
    let phoneVisibilityConsent =
      typeof d.phoneVisibilityConsent === 'boolean'
        ? d.phoneVisibilityConsent
        : typeof d.publicContactConsent === 'boolean'
        ? d.publicContactConsent
        : false;
    let phoneVisibilityApproved = d.phoneVisibilityApproved === true;
    let whatsappConsent = Boolean(d.whatsappConsent);
    let whatsappEnabled = Boolean(d.whatsappEnabled);
    let memberStatus = d.memberStatus as PublicIdCardVerification['memberStatus'];
    let publicPhone =
      phoneVisibilityConsent && phoneVisibilityApproved && typeof d.publicPhone === 'string'
        ? d.publicPhone
        : '';

    // Graceful legacy backfill when scanning pre-existing verification tokens created before profile sync
    if (!fullName && cardId) {
      try {
        const pubSnap = await getDoc(doc(db, 'members_public', cardId));
        if (pubSnap.exists()) {
          const pub = pubSnap.data();
          fullName = String(pub.name || '');
          designation = designation || String(pub.designation || '');
          area = area || String(pub.area || '');
          photo = photo || String(pub.photo || '');
          photoThumbUrl = photoThumbUrl || String(pub.photoThumbUrl || '');
          photoUpdatedAt = photoUpdatedAt || String(pub.photoUpdatedAt || '');
          phoneVisibilityConsent =
            typeof pub.phoneVisibilityConsent === 'boolean'
              ? pub.phoneVisibilityConsent
              : Boolean(pub.publicContactConsent);
          phoneVisibilityApproved = pub.phoneVisibilityApproved === true;
          whatsappConsent = Boolean(pub.whatsappConsent);
          whatsappEnabled = Boolean(pub.whatsappEnabled);
          publicPhone =
            phoneVisibilityConsent && phoneVisibilityApproved ? String(pub.publicPhone || '') : '';
          memberStatus = memberStatus || (pub.status as PublicIdCardVerification['memberStatus']);
        }
      } catch {
        // Legacy doc may point to a non-approved member (members_public unreadable publicly); ignore silently
      }
    }

    return {
      token: String(d.token || clean),
      cardId,
      cardNumber: typeof d.cardNumber === 'string' ? d.cardNumber : undefined,
      memberIdCode: String(d.memberIdCode || ''),
      orgName: String(d.orgName || 'সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস'),
      fullName: fullName || undefined,
      designation: designation || undefined,
      area: area || undefined,
      photo: photo || undefined,
      photoThumbUrl: photoThumbUrl || undefined,
      photoUpdatedAt: photoUpdatedAt || undefined,
      publicContactConsent: phoneVisibilityConsent,
      phoneVisibilityConsent,
      phoneVisibilityApproved,
      phoneVisibilityStatus: d.phoneVisibilityStatus as PhoneVisibilityStatus | undefined,
      whatsappConsent,
      whatsappEnabled,
      publicPhone: phoneVisibilityConsent && phoneVisibilityApproved ? publicPhone : '',
      memberStatus,
      cardStatus: d.cardStatus as PublicIdCardVerification['cardStatus'],
      validityStatus: (d.validityStatus as PublicIdCardVerification['validityStatus']) || 'invalid',
      revokedReason: typeof d.revokedReason === 'string' ? d.revokedReason : undefined,
      issueDate: String(d.issueDate || ''),
      expiryDate: String(d.expiryDate || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Admin-Only Member Directory Private Contact + Safe Email Claim Management
 */
export async function upsertMemberDirectoryContactAndClaim(params: {
  memberId: string;
  memberIdCode: string;
  email?: string;
  previousEmail?: string;
  phone?: string;
  phoneNumber?: string;
  linkedUid?: string;
  needsVerification?: boolean;
  verificationNote?: string;
  allDirectoryContacts?: Record<string, MemberDirectoryPrivateRecord>;
}): Promise<void> {
  const {
    memberId,
    memberIdCode,
    email = '',
    previousEmail = '',
    phone = '',
    phoneNumber,
    linkedUid = '',
    needsVerification = false,
    verificationNote = '',
    allDirectoryContacts = {},
  } = params;

  const cleanMemberId = clamp(memberId, 128);
  const cleanCode = clamp(memberIdCode, 40);
  const cleanEmail = clamp(email, 200);
  const cleanPhone = clamp((phoneNumber ?? phone ?? '').trim(), 30);
  const emailLower = cleanEmail.toLowerCase();
  const prevEmailLower = clamp(previousEmail, 200).toLowerCase();
  const path = `member_directory_private/${cleanMemberId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'member_directory_private', cleanMemberId), {
      memberId: cleanMemberId,
      memberIdCode: cleanCode,
      email: cleanEmail,
      emailLower,
      phone: cleanPhone,
      phoneNumber: cleanPhone,
      needsVerification: Boolean(needsVerification),
      verificationNote: clamp(verificationNote, 500),
      updatedAt: serverTimestamp(),
    });

    // Update new email claim if present
    if (emailLower) {
      const emailKey = encodeEmailClaimKey(emailLower);
      const otherHolders = Object.values(allDirectoryContacts).filter(
        (c) => c.memberId !== cleanMemberId && (c.emailLower || c.email || '').trim().toLowerCase() === emailLower
      );
      const isUnique = otherHolders.length === 0;
      batch.set(doc(db, 'member_email_claims', emailKey), {
        emailKey,
        emailLower,
        memberId: cleanMemberId,
        memberIdCode: cleanCode,
        isUnique,
        linkedUid: clamp(linkedUid, 128),
        updatedAt: serverTimestamp(),
      });
    }

    // Cleanup or re-evaluate previous email claim if changed
    if (prevEmailLower && prevEmailLower !== emailLower) {
      const oldKey = encodeEmailClaimKey(prevEmailLower);
      const remainingHolders = Object.values(allDirectoryContacts).filter(
        (c) => c.memberId !== cleanMemberId && (c.emailLower || c.email || '').trim().toLowerCase() === prevEmailLower
      );
      if (remainingHolders.length === 1) {
        const sole = remainingHolders[0];
        batch.set(doc(db, 'member_email_claims', oldKey), {
          emailKey: oldKey,
          emailLower: prevEmailLower,
          memberId: clamp(sole.memberId, 128),
          memberIdCode: clamp(sole.memberIdCode || cleanCode, 40),
          isUnique: true,
          linkedUid: '',
          updatedAt: serverTimestamp(),
        });
      } else if (remainingHolders.length === 0) {
        const oldClaimSnap = await getDoc(doc(db, 'member_email_claims', oldKey)).catch(() => null);
        if (oldClaimSnap?.exists() && (oldClaimSnap.data() as MemberEmailClaimRecord).memberId === cleanMemberId) {
          batch.delete(doc(db, 'member_email_claims', oldKey));
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Atomic 1-to-1 Admin Account Linking: Connects 1 Registered User UID <-> 1 Member Record
 * Preserves all Member details (id, memberIdCode, photo, designation, area, status) and existing Admin roles.
 */
export async function adminLinkMemberToUserAccount(params: {
  member: Member;
  userAccount: RegisteredUserAccount;
  targetPhone?: string;
  contactEmail?: string;
  isRepair?: boolean;
}): Promise<void> {
  const { member, userAccount, targetPhone, contactEmail, isRepair = false } = params;
  const targetUid = clamp(userAccount.uid, 128);
  const memberId = clamp(member.id, 128);
  if (!memberId || !targetUid) {
    throw new Error('সদস্য এবং নিবন্ধিত ব্যবহারকারী নির্বাচন করা আবশ্যক।');
  }

  const path = `members_public/${memberId}`;
  try {
    // 1. Enforce 1 Firebase UID <-> max 1 Member Record
    const linkSnap = await withRetry(() => getDoc(doc(db, 'uid_member_links', targetUid)));
    if (linkSnap.exists()) {
      const linkData = linkSnap.data() as UidMemberLinkRecord;
      if (linkData.memberId && linkData.memberId !== memberId) {
        throw new Error('এই লগইন অ্যাকাউন্টটি ইতিমধ্যেই অন্য একটি সদস্য রেকর্ডের সাথে সংযুক্ত রয়েছে। প্রথমে আগের সংযোগ বিচ্ছিন্ন করুন।');
      }
    }

    const oldUid = clamp(member.uid || '', 128);
    const replacingUid = Boolean(oldUid && oldUid !== targetUid);

    const [
      targetPrivSnap,
      targetUserSnap,
      targetAdminSnap,
      idCardSnap,
      oldPrivSnap,
      oldUserSnap,
    ] = await Promise.all([
      withRetry(() => getDoc(doc(db, 'members_private', targetUid))),
      withRetry(() => getDoc(doc(db, 'users', targetUid))),
      getDoc(doc(db, 'admins', targetUid)).catch(() => null),
      withRetry(() => getDoc(doc(db, 'member_id_cards', memberId))),
      replacingUid ? getDoc(doc(db, 'members_private', oldUid)).catch(() => null) : Promise.resolve(null),
      replacingUid ? getDoc(doc(db, 'users', oldUid)).catch(() => null) : Promise.resolve(null),
    ]);

    // Preserve active admin role if target user is already an admin
    const adminData = targetAdminSnap?.exists() ? (targetAdminSnap.data() as AdminRoleEntry) : null;
    const existingAccountRole = targetUserSnap.exists() ? (targetUserSnap.data() as RegisteredUserAccount).accountRole : userAccount.accountRole;
    const preservedAdminRole =
      adminData && (!adminData.status || adminData.status === 'active')
        ? adminData.adminRole
        : isAdminRole(existingAccountRole)
        ? existingAccountRole
        : undefined;

    const resolvedPrivRole: UserRole = preservedAdminRole
      ? preservedAdminRole
      : member.status === 'approved'
      ? 'member'
      : member.status === 'under_review'
      ? 'pending'
      : member.status;
    const resolvedPrivStatus: Member['status'] =
      member.status === 'suspended' || member.status === 'banned' || member.status === 'expired'
        ? member.status
        : 'approved';
    const resolvedExpectedMembership = getExpectedMembershipStatusForMember(resolvedPrivStatus);
    const resolvedEmail = clamp(contactEmail || userAccount.email || '', 200);
    const resolvedPhone = clamp(targetPhone || member.phone || (targetPrivSnap.exists() ? String(targetPrivSnap.data().phone || '') : '') || '', 30);

    const batch = writeBatch(db);

    // Clear previous UID link if switching accounts on this member
    if (replacingUid) {
      batch.delete(doc(db, 'uid_member_links', oldUid));
      if (oldPrivSnap?.exists()) {
        batch.update(doc(db, 'members_private', oldUid), {
          memberId: '',
          memberIdCode: '',
          role: 'pending',
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
      }
      if (oldUserSnap?.exists()) {
        batch.update(doc(db, 'users', oldUid), {
          accountRole: 'registered_user',
          membershipStatus: 'not_a_member',
          memberId: '',
          memberIdCode: '',
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Set 1-to-1 link lock
    batch.set(doc(db, 'uid_member_links', targetUid), {
      uid: targetUid,
      memberId,
      memberIdCode: clamp(member.memberIdCode, 40),
      updatedAt: serverTimestamp(),
    });

    // Update members_public UID only (preserve all existing member fields)
    batch.update(doc(db, 'members_public', memberId), {
      uid: targetUid,
      updatedAt: serverTimestamp(),
    });

    const resolvedConsent =
      member.phoneVisibilityConsent !== undefined
        ? Boolean(member.phoneVisibilityConsent)
        : Boolean(member.publicContactConsent);
    const resolvedApproved = Boolean(member.phoneVisibilityApproved && resolvedConsent);
    const resolvedWhatsappConsent = Boolean(member.whatsappConsent);
    const resolvedWhatsappEnabled = Boolean(
      member.whatsappEnabled && resolvedWhatsappConsent && resolvedApproved
    );
    const resolvedVisibilityStatus: PhoneVisibilityStatus =
      member.phoneVisibilityStatus ||
      (!resolvedConsent ? 'consent_missing' : resolvedApproved ? 'approved' : 'pending_review');

    // Sync members_private/{targetUid}
    const existingPriv = targetPrivSnap.exists() ? targetPrivSnap.data() : null;
    const privPayload: Record<string, unknown> = {
      uid: targetUid,
      memberId,
      memberIdCode: clamp(member.memberIdCode, 40),
      name: clamp(member.name || userAccount.displayName, 150),
      fatherName: clamp(member.fatherName || String(existingPriv?.fatherName || ''), 150),
      motherName: clamp(member.motherName || String(existingPriv?.motherName || ''), 150),
      email: resolvedEmail,
      phone: resolvedPhone,
      phoneNumber: resolvedPhone,
      address: clamp(member.presentAddress || member.address || member.area || String(existingPriv?.address || ''), 300),
      presentAddress: clamp(member.presentAddress || member.area || String(existingPriv?.presentAddress || ''), 300),
      permanentAddress: clamp(member.permanentAddress || String(existingPriv?.permanentAddress || ''), 300),
      area: clamp(member.area || 'যশোর', 150),
      dob: clamp(member.dob || String(existingPriv?.dob || ''), 30),
      bloodGroup: member.bloodGroup || 'O+',
      profession: clamp(member.profession || 'সমাজসেবক', 150),
      designation: clamp(member.designation || 'সাধারণ সদস্য', 120),
      photo: clamp(member.photo || String(existingPriv?.photo || userAccount.photoURL || ''), 150000),
      ...(member.photoThumbUrl
        ? { photoThumbUrl: clamp(member.photoThumbUrl, 150000) }
        : existingPriv?.photoThumbUrl
        ? { photoThumbUrl: clamp(String(existingPriv.photoThumbUrl), 150000) }
        : {}),
      photoUpdatedAt: clamp(member.photoUpdatedAt || String(Date.now()), 60),
      role: resolvedPrivRole,
      status: resolvedPrivStatus,
      publicContactConsent: resolvedConsent,
      phoneVisibilityConsent: resolvedConsent,
      phoneVisibilityApproved: resolvedApproved,
      phoneVisibilityStatus: resolvedVisibilityStatus,
      whatsappConsent: resolvedWhatsappConsent,
      whatsappEnabled: resolvedWhatsappEnabled,
      bloodGroupConsent: member.bloodGroupConsent !== undefined ? Boolean(member.bloodGroupConsent) : true,
      isAvailableForBlood: Boolean(member.isAvailableForBlood),
      updatedAt: serverTimestamp(),
    };
    if (!existingPriv) {
      privPayload.createdAt = serverTimestamp();
      batch.set(doc(db, 'members_private', targetUid), privPayload);
    } else {
      batch.update(doc(db, 'members_private', targetUid), privPayload);
    }

    // Sync users/{targetUid}
    const nowIso = new Date().toISOString();
    if (!targetUserSnap.exists()) {
      batch.set(doc(db, 'users', targetUid), {
        uid: targetUid,
        displayName: clamp(userAccount.displayName || member.name, 150),
        email: resolvedEmail,
        photoURL: clamp(userAccount.photoURL || '', 2000),
        providerId: clamp(userAccount.providerId || 'google.com', 80),
        accountRole: resolvedPrivRole,
        accountStatus: 'active',
        membershipStatus: resolvedExpectedMembership,
        memberId,
        memberIdCode: clamp(member.memberIdCode, 40),
        registeredAt: clamp(userAccount.registeredAt || nowIso, 50),
        lastLoginAt: clamp(userAccount.lastLoginAt || nowIso, 50),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'users', targetUid), {
        accountRole: resolvedPrivRole,
        accountStatus: 'active',
        membershipStatus: resolvedExpectedMembership,
        memberId,
        memberIdCode: clamp(member.memberIdCode, 40),
        updatedAt: serverTimestamp(),
      });
    }

    // Sync existing Digital ID Card UID
    if (idCardSnap.exists()) {
      batch.update(doc(db, 'member_id_cards', memberId), {
        uid: targetUid,
        updatedAt: serverTimestamp(),
      });
    }

    // Sync admin-private directory contact + mark email claim linked
    if (resolvedEmail) {
      const emailLower = resolvedEmail.toLowerCase();
      const emailKey = encodeEmailClaimKey(emailLower);
      batch.set(doc(db, 'member_directory_private', memberId), {
        memberId,
        memberIdCode: clamp(member.memberIdCode, 40),
        email: resolvedEmail,
        emailLower,
        phone: resolvedPhone,
        phoneNumber: resolvedPhone,
        needsVerification: false,
        verificationNote: '',
        updatedAt: serverTimestamp(),
      });
      const claimSnap = await getDoc(doc(db, 'member_email_claims', emailKey)).catch(() => null);
      if (claimSnap?.exists() && (claimSnap.data() as MemberEmailClaimRecord).memberId === memberId) {
        batch.update(doc(db, 'member_email_claims', emailKey), {
          linkedUid: targetUid,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      batch.set(doc(db, 'member_directory_private', memberId), {
        memberId,
        memberIdCode: clamp(member.memberIdCode, 40),
        phone: resolvedPhone,
        phoneNumber: resolvedPhone,
        needsVerification: false,
        verificationNote: '',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    await recordAuditLog(
      isRepair ? 'REPAIR_MEMBER_ACCOUNT_SYNC' : 'LINK_MEMBER_ACCOUNT',
      'members_public',
      memberId,
      { previousUid: oldUid || '' },
      { linkedUid: targetUid, email: resolvedEmail, memberIdCode: member.memberIdCode }
    );
    cacheService.recordWrite(1);
    notifyMutationInvalidation('member_admin_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomic Safe Unlink: Disconnects a Firebase UID from a Member Record without deleting any member data.
 */
export async function adminUnlinkMemberAccount(params: {
  member: Member;
  contactEmail?: string;
}): Promise<void> {
  const { member, contactEmail } = params;
  const memberId = clamp(member.id, 128);
  const oldUid = clamp(member.uid || '', 128);
  if (!memberId || !oldUid) return;

  const path = `members_public/${memberId}`;
  try {
    const [privSnap, userSnap, idCardSnap] = await Promise.all([
      getDoc(doc(db, 'members_private', oldUid)).catch(() => null),
      getDoc(doc(db, 'users', oldUid)).catch(() => null),
      getDoc(doc(db, 'member_id_cards', memberId)).catch(() => null),
    ]);

    const batch = writeBatch(db);
    batch.update(doc(db, 'members_public', memberId), {
      uid: '',
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'uid_member_links', oldUid));

    if (privSnap?.exists()) {
      batch.update(doc(db, 'members_private', oldUid), {
        memberId: '',
        memberIdCode: '',
        role: 'pending',
        status: 'pending',
        statusReason: '',
        updatedAt: serverTimestamp(),
      });
    }
    if (userSnap?.exists()) {
      batch.update(doc(db, 'users', oldUid), {
        accountRole: 'registered_user',
        accountStatus: 'active',
        membershipStatus: 'not_a_member',
        memberId: '',
        memberIdCode: '',
        updatedAt: serverTimestamp(),
      });
    }
    if (idCardSnap?.exists()) {
      batch.update(doc(db, 'member_id_cards', memberId), {
        uid: '',
        updatedAt: serverTimestamp(),
      });
    }

    const emailCandidate = clamp(
      contactEmail || (userSnap?.exists() ? String(userSnap.data().email || '') : ''),
      200
    ).toLowerCase();
    if (emailCandidate) {
      const emailKey = encodeEmailClaimKey(emailCandidate);
      const claimSnap = await getDoc(doc(db, 'member_email_claims', emailKey)).catch(() => null);
      if (claimSnap?.exists() && (claimSnap.data() as MemberEmailClaimRecord).memberId === memberId) {
        batch.update(doc(db, 'member_email_claims', emailKey), {
          linkedUid: '',
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.set(
      doc(db, 'member_directory_private', memberId),
      {
        memberId,
        memberIdCode: clamp(member.memberIdCode, 40),
        needsVerification: false,
        verificationNote: '',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    await batch.commit();

    await recordAuditLog(
      'UNLINK_MEMBER_ACCOUNT',
      'members_public',
      memberId,
      { previousUid: oldUid, memberIdCode: member.memberIdCode },
      { linkedUid: '', preservedMemberRecord: true }
    );
    cacheService.recordWrite(1);
    notifyMutationInvalidation('member_admin_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomic 6-Status Member Lifecycle Sync across `members_public`, `members_private`, `users`,
 * `member_id_cards`, and `id_card_verifications`. Preserves active admin roles and never overwrites
 * `users.accountStatus` with membership restrictions.
 */
export async function adminUpdateMemberLifecycleStatus(params: {
  member: Member;
  nextStatus: 'approved' | 'suspended' | 'banned' | 'expired';
  reason?: string;
}): Promise<void> {
  const { member, nextStatus, reason = '' } = params;
  const memberId = clamp(member.id, 128);
  if (!memberId) throw new Error('সদস্য আইডি পাওয়া যায়নি।');

  const actorUid = clamp(auth.currentUser?.uid || '', 128);
  const nowIso = new Date().toISOString();
  const cleanReason = nextStatus === 'approved' ? '' : clamp(reason, 300);
  const path = `members_public/${memberId}`;

  try {
    const cleanUid = clamp(member.uid || '', 128);
    const [privSnap, userSnap, adminSnap, cardSnap] = await Promise.all([
      cleanUid ? getDoc(doc(db, 'members_private', cleanUid)).catch(() => null) : Promise.resolve(null),
      cleanUid ? getDoc(doc(db, 'users', cleanUid)).catch(() => null) : Promise.resolve(null),
      cleanUid ? getDoc(doc(db, 'admins', cleanUid)).catch(() => null) : Promise.resolve(null),
      getDoc(doc(db, 'member_id_cards', memberId)).catch(() => null),
    ]);

    const adminData = adminSnap?.exists() ? (adminSnap.data() as AdminRoleEntry) : null;
    const preservedAdminRole =
      adminData && (!adminData.status || adminData.status === 'active')
        ? adminData.adminRole
        : undefined;

    const resolvedRole: UserRole =
      nextStatus === 'approved'
        ? preservedAdminRole || 'member'
        : nextStatus;

    const contactState = resolvePublicContactState({
      status: nextStatus,
      phone: member.phoneNumber || member.phone || (privSnap?.exists() ? String(privSnap.data().phone || '') : ''),
      publicContactConsent: member.publicContactConsent,
      phoneVisibilityConsent: member.phoneVisibilityConsent,
      phoneVisibilityApproved: member.phoneVisibilityApproved,
      phoneVisibilityStatus: member.phoneVisibilityStatus,
      whatsappConsent: member.whatsappConsent,
      whatsappEnabled: member.whatsappEnabled,
    });

    const batch = writeBatch(db);
    let writeCount = 1;

    batch.update(doc(db, 'members_public', memberId), {
      status: nextStatus,
      statusReason: cleanReason,
      statusUpdatedAt: nowIso,
      statusUpdatedByUid: actorUid,
      phoneVisibilityStatus: contactState.phoneVisibilityStatus,
      whatsappEnabled: contactState.whatsappEnabled,
      publicPhone: contactState.publicPhone,
      updatedAt: serverTimestamp(),
    });

    if (cleanUid && privSnap?.exists()) {
      batch.update(doc(db, 'members_private', cleanUid), {
        status: nextStatus,
        role: resolvedRole,
        statusReason: cleanReason,
        statusUpdatedAt: nowIso,
        statusUpdatedByUid: actorUid,
        phoneVisibilityStatus: contactState.phoneVisibilityStatus,
        whatsappEnabled: contactState.whatsappEnabled,
        updatedAt: serverTimestamp(),
      });
      writeCount += 1;
    }

    if (cleanUid && userSnap?.exists()) {
      batch.update(doc(db, 'users', cleanUid), {
        accountStatus: 'active',
        accountRole: resolvedRole,
        membershipStatus: getExpectedMembershipStatusForMember(nextStatus),
        memberId,
        memberIdCode: clamp(member.memberIdCode, 40),
        updatedAt: serverTimestamp(),
      });
      writeCount += 1;
    }

    if (cardSnap?.exists()) {
      const card = cardSnap.data() as MemberIdCardRecord;
      const nextCardStatus = getExpectedCardStatusForMemberStatus(nextStatus);
      const defaultCardReason =
        nextStatus === 'suspended'
          ? 'সদস্যপদ সাময়িকভাবে স্থগিত করা হয়েছে'
          : nextStatus === 'banned'
          ? 'সদস্যপদ বাতিল বা নিষিদ্ধ করা হয়েছে'
          : nextStatus === 'expired'
          ? 'সদস্যপদের মেয়াদ উত্তীর্ণ হয়েছে'
          : '';
      const cardReason = nextStatus === 'approved' ? '' : clamp(cleanReason || defaultCardReason, 300);

      batch.update(doc(db, 'member_id_cards', memberId), {
        memberStatus: nextStatus,
        status: nextCardStatus,
        revokedReason: cardReason,
        updatedAt: serverTimestamp(),
      });
      writeCount += 1;

      if (card.verificationToken) {
        batch.set(
          doc(db, 'id_card_verifications', card.verificationToken),
          buildPublicVerificationDocPayload({
            token: card.verificationToken,
            cardId: memberId,
            cardNumber: card.cardNumber,
            memberIdCode: card.memberIdCode,
            fullName: card.fullName,
            designation: card.designation,
            area: card.area || 'যশোর',
            photo: card.photo || '',
            photoThumbUrl: card.photoThumbUrl || '',
            photoUpdatedAt: card.photoUpdatedAt || '',
            publicContactConsent: card.publicContactConsent,
            phoneVisibilityConsent: card.phoneVisibilityConsent,
            phoneVisibilityApproved: card.phoneVisibilityApproved,
            phoneVisibilityStatus: card.phoneVisibilityStatus,
            whatsappConsent: card.whatsappConsent,
            whatsappEnabled: card.whatsappEnabled,
            phone: card.phone || '',
            memberStatus: nextStatus,
            cardStatus: nextCardStatus,
            revokedReason: cardReason,
            issueDate: card.issueDate,
            expiryDate: card.expiryDate,
          })
        );
        writeCount += 1;
      }
    }

    await batch.commit();

    if (cleanUid) {
      const titleMap: Record<'approved' | 'suspended' | 'banned' | 'expired', string> = {
        approved: 'আপনার সাউদাস সদস্যপদ সক্রিয় / অনুমোদিত হয়েছে',
        suspended: 'আপনার সাউদাস সদস্যপদ সাময়িক স্থগিত করা হয়েছে',
        banned: 'আপনার সাউদাস সদস্যপদ স্থায়ীভাবে বাতিল / নিষিদ্ধ করা হয়েছে',
        expired: 'আপনার সাউদাস সদস্যপদের মেয়াদ উত্তীর্ণ হয়েছে',
      };
      const defaultMsgMap: Record<'approved' | 'suspended' | 'banned' | 'expired', string> = {
        approved: 'আপনার সদস্যপদ পুনরায় অনুমোদিত ও সক্রিয় অবস্থায় রয়েছে। এখন সকল সদস্য সুবিধা ব্যবহার করতে পারবেন।',
        suspended: 'প্রশাসনিক সিদ্ধান্তে আপনার সদস্যপদ সাময়িকভাবে স্থগিত করা হয়েছে। বিস্তারিত জানতে সংস্থার সাথে যোগাযোগ করুন।',
        banned: 'প্রশাসনিক সিদ্ধান্তে আপনার সদস্যপদ বাতিল বা নিষিদ্ধ করা হয়েছে।',
        expired: 'আপনার সদস্যপদের মেয়াদ শেষ হয়েছে। নবায়নের জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।',
      };
      await createNotificationDoc({
        recipientUid: cleanUid,
        recipientMemberId: member.memberIdCode,
        type: 'membership',
        title: titleMap[nextStatus],
        message: cleanReason ? `${defaultMsgMap[nextStatus]} কারণ: ${cleanReason}` : defaultMsgMap[nextStatus],
        relatedId: memberId,
        link: '/dashboard',
      }).catch(() => {});
    }

    await recordAuditLog(
      'UPDATE_MEMBER_STATUS',
      'members_public',
      memberId,
      { status: member.status, statusReason: member.statusReason || '' },
      { status: nextStatus, statusReason: cleanReason, uid: cleanUid }
    );
    cacheService.recordWrite(writeCount);
    notifyMutationInvalidation('member_admin_update');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Safe Data Reconciliation: creates an immutable audit snapshot backup first, then repairs stale
 * `members_private`, `users`, `member_id_cards`, and `id_card_verifications` records to match `members_public`
 * without ever deleting records or altering UID links, Member IDs, or photos.
 */
export async function adminReconcileMemberStatusInconsistencies(params: {
  members: Member[];
  privateMembers: Record<string, Partial<Member>>;
  registeredUsers: RegisteredUserAccount[];
  memberIdCards: MemberIdCardRecord[];
  uidMemberLinks?: Record<string, UidMemberLinkRecord>;
  adminsList?: AdminRoleEntry[];
}): Promise<{ reconciledCount: number; details: string[] }> {
  const {
    members,
    privateMembers,
    registeredUsers,
    memberIdCards,
    uidMemberLinks,
    adminsList = [],
  } = params;
  const inconsistencies = detectMemberStatusInconsistencies({
    members,
    privateMembers,
    registeredUsers,
    memberIdCards,
    uidMemberLinks,
  });

  if (inconsistencies.length === 0) {
    return { reconciledCount: 0, details: [] };
  }

  const nowIso = new Date().toISOString();
  const actorUid = clamp(auth.currentUser?.uid || '', 128);

  // 1. Mandatory Audit Snapshot Backup BEFORE applying any write
  await recordAuditLog(
    'RECONCILE_MEMBER_STATUS_SNAPSHOT',
    'members_public',
    'status_reconciliation',
    {
      detectedCount: inconsistencies.length,
      snapshotTimestamp: nowIso,
      records: inconsistencies.slice(0, 25).map((item) => ({
        memberId: item.memberId,
        memberIdCode: item.memberIdCode,
        uid: item.uid,
        authoritativeStatus: item.authoritativeStatus,
        privateStatus: item.privateStatus || '',
        userMembershipStatus: item.userMembershipStatus || '',
        userAccountStatus: item.userAccountStatus || '',
        cardStatus: item.cardStatus || '',
      })),
    },
    { snapshotSaved: true }
  );

  const memberById = new Map(members.map((m) => [m.id, m]));
  const cardByMemberId = new Map(memberIdCards.map((c) => [c.memberId || c.id, c]));
  const uidCount = new Map<string, number>();
  for (const m of members) {
    const clean = (m.uid || '').trim();
    if (clean) uidCount.set(clean, (uidCount.get(clean) || 0) + 1);
  }
  const activeAdminByUid = new Map<string, AdminRoleEntry>();
  for (const a of adminsList) {
    if (a.uid && (!a.status || a.status === 'active')) {
      activeAdminByUid.set(a.uid.trim(), a);
    }
  }

  let batch = writeBatch(db);
  let opCount = 0;
  const details: string[] = [];

  const commitIfFull = async () => {
    if (opCount >= 380) {
      await batch.commit();
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  for (const item of inconsistencies) {
    const member = memberById.get(item.memberId);
    if (!member) continue;
    const rawMemberUid = (member.uid || '').trim();
    const candidateUid = (item.uid || '').trim();
    const canSafeBackfillUid =
      !rawMemberUid &&
      Boolean(candidateUid) &&
      (uidCount.get(candidateUid) || 0) === 0 &&
      (!uidMemberLinks?.[candidateUid] || uidMemberLinks[candidateUid].memberId === member.id);
    const uid = rawMemberUid || (canSafeBackfillUid ? candidateUid : '');

    const authStatus = member.status;
    const activeAdmin = uid ? activeAdminByUid.get(uid) : undefined;
    const expectedRole: UserRole =
      authStatus === 'approved'
        ? activeAdmin?.adminRole || 'member'
        : authStatus === 'under_review'
        ? 'pending'
        : authStatus;
    const expectedMembership = getExpectedMembershipStatusForMember(authStatus);
    const expectedCardStatus = getExpectedCardStatusForMemberStatus(authStatus);

    // Ensure uid_member_links/{uid} exists cleanly BEFORE/WITH members_public UID backfill
    if (uid && uidMemberLinks && !uidMemberLinks[uid] && (uidCount.get(uid) || 0) <= 1) {
      batch.set(doc(db, 'uid_member_links', uid), {
        uid,
        memberId: member.id,
        memberIdCode: clamp(member.memberIdCode, 40),
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
      await commitIfFull();
    }

    if (canSafeBackfillUid && uid) {
      batch.update(doc(db, 'members_public', member.id), {
        uid,
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
      await commitIfFull();
    }

    if (uid && privateMembers[uid]) {
      const priv = privateMembers[uid];
      if (priv.status !== authStatus || priv.memberId !== member.id) {
        batch.update(doc(db, 'members_private', uid), {
          memberId: member.id,
          memberIdCode: clamp(member.memberIdCode, 40),
          status: authStatus,
          role: expectedRole,
          statusReason: authStatus === 'approved' ? '' : clamp(member.statusReason || '', 300),
          statusUpdatedAt: nowIso,
          statusUpdatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
        opCount += 1;
        await commitIfFull();
      }
    }

    if (uid && item.userMembershipStatus !== undefined) {
      batch.update(doc(db, 'users', uid), {
        accountStatus: 'active',
        accountRole: expectedRole,
        membershipStatus: expectedMembership,
        memberId: member.id,
        memberIdCode: clamp(member.memberIdCode, 40),
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
      await commitIfFull();
    }

    const card = cardByMemberId.get(member.id);
    const cardNeedsUidSync = Boolean(uid && card && card.uid !== uid);
    if (
      card &&
      (card.memberStatus !== authStatus ||
        (authStatus !== 'approved' && card.status !== expectedCardStatus) ||
        cardNeedsUidSync)
    ) {
      const cardReason =
        authStatus === 'approved'
          ? ''
          : clamp(member.statusReason || card.revokedReason || 'সদস্যপদ স্ট্যাটাসের সাথে সমন্বয় করা হয়েছে', 300);
      batch.update(doc(db, 'member_id_cards', card.id), {
        ...(uid ? { uid } : {}),
        memberStatus: authStatus === 'pending' || authStatus === 'under_review' || authStatus === 'rejected' ? 'approved' : authStatus,
        status: authStatus === 'approved' ? 'active' : expectedCardStatus,
        revokedReason: cardReason,
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
      if (card.verificationToken) {
        batch.set(
          doc(db, 'id_card_verifications', card.verificationToken),
          buildPublicVerificationDocPayload({
            token: card.verificationToken,
            cardId: card.id,
            cardNumber: card.cardNumber,
            memberIdCode: card.memberIdCode,
            fullName: card.fullName,
            designation: card.designation,
            area: card.area || 'যশোর',
            photo: card.photo || '',
            photoThumbUrl: card.photoThumbUrl || '',
            photoUpdatedAt: card.photoUpdatedAt || '',
            publicContactConsent: card.publicContactConsent,
            phoneVisibilityConsent: card.phoneVisibilityConsent,
            phoneVisibilityApproved: card.phoneVisibilityApproved,
            phoneVisibilityStatus: card.phoneVisibilityStatus,
            whatsappConsent: card.whatsappConsent,
            whatsappEnabled: card.whatsappEnabled,
            phone: card.phone || '',
            memberStatus:
              authStatus === 'suspended' || authStatus === 'banned' || authStatus === 'expired'
                ? authStatus
                : 'approved',
            cardStatus: authStatus === 'approved' ? 'active' : expectedCardStatus,
            revokedReason: cardReason,
            issueDate: card.issueDate,
            expiryDate: card.expiryDate,
          })
        );
        opCount += 1;
      }
      await commitIfFull();
    }

    details.push(`${member.name} (${member.memberIdCode}) -> ${getStatusLabelBn(authStatus)}`);
  }

  if (opCount > 0) {
    await batch.commit();
  }

  await recordAuditLog(
    'RECONCILE_MEMBER_STATUS_COMPLETED',
    'members_public',
    'status_reconciliation',
    undefined,
    { reconciledCount: inconsistencies.length, details: details.slice(0, 25) }
  );
  cacheService.recordWrite(inconsistencies.length);
  notifyMutationInvalidation('member_admin_update');

  return { reconciledCount: inconsistencies.length, details };
}

