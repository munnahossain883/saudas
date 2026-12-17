export type AdminRoleType =
  | 'super_admin'
  | 'administrator'
  | 'member_admin'
  | 'finance_admin'
  | 'blood_coordinator'
  | 'content_admin'
  | 'communication_admin'
  | 'messenger_moderator'
  | 'id_card_admin'
  | 'application_review_admin'
  | 'custom_admin';

export type AdminPermissionKey =
  | 'members.view'
  | 'members.edit'
  | 'designations.manage'
  | 'applications.view'
  | 'applications.review'
  | 'id_cards.view'
  | 'id_cards.manage'
  | 'donations.view'
  | 'donations.verify'
  | 'expenses.manage'
  | 'payment_accounts.manage'
  | 'blood.manage'
  | 'events.create'
  | 'events.edit'
  | 'events.delete'
  | 'notices.manage'
  | 'gallery.manage'
  | 'banner.manage'
  | 'messenger.moderate'
  | 'assistance.manage'
  | 'reports.view'
  | 'audit_logs.view'
  | 'roles.manage'
  | 'settings.manage';

export type AdminAssignmentStatus = 'active' | 'suspended' | 'revoked';

export interface AdminRoleDefinition {
  id: string;
  slug: string;
  nameBn: string;
  nameEn?: string;
  descriptionBn: string;
  defaultPermissions: AdminPermissionKey[];
  isSystem: boolean;
  isActive: boolean;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminAssignedRoleRef {
  roleId: string;
  roleSlug: AdminRoleType;
  roleNameBn: string;
}

export interface AdminRoleEntry {
  uid: string;
  memberId?: string;
  memberIdCode?: string;
  email: string;
  name?: string;
  phone?: string;
  photo?: string;
  designation?: string;
  adminRole: AdminRoleType;
  roleId?: string;
  roleNameBn?: string;
  assignedRoles?: AdminAssignedRoleRef[];
  permissions?: AdminPermissionKey[];
  customGrantedPermissions?: AdminPermissionKey[];
  revokedPermissions?: AdminPermissionKey[];
  status?: AdminAssignmentStatus;
  startAt?: string;
  expiresAt?: string;
  grantedBy?: string;
  grantedByName?: string;
  assignedAt?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type UserRole =
  | AdminRoleType
  | 'member'
  | 'registered_user'
  | 'pending'
  | 'rejected'
  | 'suspended'
  | 'banned'
  | 'expired';

export type AccountStatus = 'active' | 'suspended' | 'banned';
export type MembershipStatus =
  | 'not_a_member'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'banned'
  | 'expired';

export type CentralMembershipStatus =
  | 'registered_user'
  | 'pending_member'
  | 'approved_member'
  | 'suspended_member'
  | 'banned_member'
  | 'rejected_member'
  | 'expired_member';

export type MemberRegistrationStatus =
  | 'unregistered'
  | 'linked'
  | 'needs_verification'
  | 'link_conflict';

export type VerificationErrorKind =
  | 'permission'
  | 'auth'
  | 'unauthenticated'
  | 'not_found'
  | 'missing_uid_mapping'
  | 'network'
  | 'database_temporary'
  | 'quota'
  | 'general';

export interface ResolvedMembershipState {
  loading: boolean;
  isSignedIn: boolean;
  status: CentralMembershipStatus;
  statusLabelBn: string;
  effectiveRole: UserRole;
  effectiveRoleNameBn: string;
  isApprovedMember: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  linkedMember: Member | null;
  linkedUserAccount: RegisteredUserAccount | null;
  latestApplication: MemberApplication | null;
  hasUidConflict: boolean;
  conflictReason?: string;
  statusReason?: string;
  statusUpdatedAt?: string;
  verificationStatus?: 'loading' | 'verified' | 'error' | 'unlinked';
  verificationError?: string | null;
  verificationErrorKind?: VerificationErrorKind | null;
  isMissingUidMapping?: boolean;
  retryableVerificationError?: boolean;
}

export interface MemberIntegrityAuditRow {
  memberId: string;
  memberIdCode: string;
  memberName: string;
  firebaseUid: string;
  hasFirebaseUid: boolean;
  membershipStatus: Member['status'];
  membershipStatusLabelBn: string;
  approvalStatusLabelBn: string;
  digitalIdStatus: 'active' | 'inactive' | 'missing' | 'desynced';
  digitalIdLabelBn: string;
  accountMappingStatus:
    | 'valid'
    | 'missing_uid'
    | 'missing_link_doc'
    | 'uid_conflict'
    | 'unregistered';
  accountMappingLabelBn: string;
  verificationStatus: 'verified' | 'issue';
  verificationLabelBn: string;
  issuesBn: string[];
}

export interface UidMemberLinkRecord {
  uid: string;
  memberId: string;
  memberIdCode: string;
  updatedAt?: string;
}

export interface MemberDirectoryPrivateRecord {
  memberId: string;
  memberIdCode: string;
  email?: string;
  emailLower?: string;
  phone?: string;
  phoneNumber?: string;
  needsVerification?: boolean;
  verificationNote?: string;
  updatedAt?: string;
}

export interface MemberEmailClaimRecord {
  emailKey: string;
  emailLower: string;
  memberId: string;
  memberIdCode: string;
  isUnique: boolean;
  linkedUid: string;
  updatedAt?: string;
}

export interface MemberRegistrationResolution {
  memberId: string;
  registrationStatus: MemberRegistrationStatus;
  registrationLabelBn: string;
  linkedUid: string;
  linkedUser: {
    uid: string;
    displayName: string;
    email: string;
    photoURL: string;
  } | null;
  contactEmail: string;
  hasConflict: boolean;
  conflictMessage?: string;
  needsVerification: boolean;
  verificationReason?: string;
}

export interface RegisteredUserAccount {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  providerId: string;
  accountRole: UserRole;
  accountStatus: AccountStatus;
  membershipStatus: MembershipStatus;
  memberId?: string;
  memberIdCode?: string;
  registeredAt: string;
  lastLoginAt: string;
  createdAt?: string;
  updatedAt?: string;
}

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'O+' | 'O-' | 'AB+' | 'AB-';

export type PhoneVisibilityStatus =
  | 'approved'
  | 'pending_review'
  | 'consent_missing'
  | 'revoked'
  | 'hidden';

export interface Member {
  id: string;
  uid?: string;
  memberId?: string;
  serialNo?: number;
  memberIdCode: string;
  name: string;
  fatherName?: string;
  motherName?: string;
  phone?: string; // Strictly masked in public directory unless approved + consented
  phoneNumber?: string; // Normalized alias kept synchronized with phone
  publicPhone?: string; // Public directory projection only when approved + consented
  email?: string;
  designation: string;
  committeeType: 'executive' | 'general' | 'advisory';
  bloodGroup: BloodGroup;
  photo: string;
  photoThumbUrl?: string;
  photoUpdatedAt?: string;
  address?: string;
  presentAddress?: string;
  permanentAddress?: string;
  area: string;
  profession: string;
  dob?: string;
  joinReason?: string;
  publicContactConsent: boolean;
  phoneVisibilityConsent?: boolean;
  phoneVisibilityApproved?: boolean;
  phoneVisibilityStatus?: PhoneVisibilityStatus;
  whatsappConsent?: boolean;
  whatsappEnabled?: boolean;
  bloodGroupConsent?: boolean;
  isFeatured?: boolean;
  status: 'approved' | 'pending' | 'under_review' | 'rejected' | 'suspended' | 'banned' | 'expired';
  statusReason?: string;
  statusUpdatedAt?: string;
  statusUpdatedByUid?: string;
  role: UserRole;
  joinedDate: string;
  isAvailableForBlood: boolean;
}

export interface MemberApplication {
  id: string;
  applicantUid?: string;
  fullName: string;
  fatherName?: string;
  motherName?: string;
  photo: string;
  phone: string;
  email?: string;
  address: string;
  presentAddress?: string;
  permanentAddress?: string;
  area: string;
  bloodGroup: BloodGroup;
  bloodGroupConsent?: boolean;
  profession: string;
  dob?: string;
  joinReason: string;
  requestedDesignation?: string;
  committeeType?: 'executive' | 'general' | 'advisory';
  agreedRules: boolean;
  status: 'pending' | 'under_review' | 'approved' | 'rejected';
  assignedMemberId?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DesignationItem {
  id: string;
  title: string;
  committeeType: 'executive' | 'general' | 'advisory';
  sortOrder: number;
  isActive: boolean;
}

export type BloodRequestStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'searching_donor'
  | 'donor_found'
  | 'completed'
  | 'fulfilled'
  | 'cancelled'
  | 'rejected'
  | 'expired';

export interface BloodRequestStatusHistoryItem {
  status: BloodRequestStatus;
  labelBn: string;
  note?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt: string;
}

export interface BloodRequest {
  id: string;
  requestIdCode?: string;
  applicationId?: string;
  applicationType?: 'blood';
  applicantType?: 'member' | 'registered_user';
  applicantMemberId?: string;
  patientName: string;
  isAnonymized?: boolean;
  bloodGroup: BloodGroup;
  unitsNeeded: number;
  hospital: string;
  hospitalAddress?: string;
  location: string;
  contactPerson: string;
  contactPhone: string;
  urgency: 'critical' | 'high' | 'normal';
  neededDate: string;
  neededTime?: string;
  patientCondition?: string;
  expiresAt?: string;
  reason: string;
  documentUrl?: string;
  postedByUid?: string;
  postedBy: string;
  postedAt: string;
  status: BloodRequestStatus;
  adminRemarks?: string;
  nextSteps?: string;
  closingRemarks?: string;
  assignedAdminUid?: string;
  assignedAdminName?: string;
  lastActionAt?: string;
  statusHistory?: BloodRequestStatusHistoryItem[];
}

export type EventCategory =
  | 'blood_camp'
  | 'food_distribution'
  | 'medical'
  | 'education'
  | 'relief'
  | 'community';

export type EventProposalStatus =
  | 'pending'
  | 'pending_review'
  | 'approved'
  | 'approved_scheduled'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export interface EventProgram {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  category: EventCategory;
  bannerImage: string;
  galleryImages?: string[];
  organizer: string;
  registrationDetails?: string;
  budget?: string;
  linkedProposalId?: string;
  proposalStatus?: EventProposalStatus;
  status: 'upcoming' | 'completed';
  published: boolean;
  postedBy: string;
  postedByUid?: string;
  createdAt?: string;
}

export interface EventProposal {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  category: EventCategory;
  bannerImage: string;
  organizer: string;
  budget?: string;
  registrationDetails?: string;
  proposerUid: string;
  proposerName: string;
  proposerMemberId?: string;
  status: EventProposalStatus;
  adminNotes?: string;
  linkedEventId?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PaymentAccount {
  id: string;
  type: 'bkash' | 'nagad' | 'rocket' | 'bank';
  name: string;
  accountNumber: string;
  accountHolder?: string;
  branch?: string;
  instructions: string;
  isActive: boolean;
}

export type DonationStatus = 'pending' | 'approved' | 'rejected' | 'refunded';

export interface DonationRecord {
  id: string;
  donorUid?: string;
  donorName: string;
  phone: string;
  amount: number;
  paymentMethod: string;
  transactionId: string;
  senderAccountNumber: string;
  paymentDate: string;
  purpose: string;
  notes?: string;
  publicRecognitionConsent: boolean;
  isAnonymous?: boolean;
  status: DonationStatus;
  createdAt: string;
}

export interface PublicDonorRecognition {
  id: string;
  donorName: string;
  amount: number;
  date: string;
  isAnonymous?: boolean;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount: number;
  date: string;
  description: string;
  receiptUrl?: string;
  createdByUid: string;
  createdByName: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export type AssistanceCategory =
  | 'medical'
  | 'food'
  | 'financial'
  | 'education'
  | 'emergency_relief'
  | 'other';

export type AssistanceStatus =
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'provided'
  | 'cancelled';

export interface AssistanceApplication {
  id: string;
  applicationId?: string;
  applicationType?: 'humanitarian';
  applicantType?: 'member' | 'registered_user';
  applicantMemberId?: string;
  applicantUid?: string;
  applicantName: string;
  contactPhone: string;
  address: string;
  area?: string;
  emergencyContact?: string;
  supportDetails?: string;
  submittedDate?: string;
  category: AssistanceCategory;
  description: string;
  documentUrl?: string;
  requestedAmount?: number;
  status: AssistanceStatus;
  reviewerNotes?: string;
  nextSteps?: string;
  closingRemarks?: string;
  assignedAdminUid?: string;
  assignedAdminName?: string;
  lastActionAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ApplicationActionItem {
  id: string;
  applicationDocId: string;
  applicationId: string;
  applicationType: 'humanitarian' | 'blood';
  applicantUid: string;
  status: string;
  actionTitle: string;
  publicComment?: string;
  nextSteps?: string;
  closingRemarks?: string;
  actorUid: string;
  actorName: string;
  actorType: 'admin' | 'applicant';
  createdAt: string;
}

export interface ApplicationInternalNoteItem {
  id: string;
  applicationDocId: string;
  applicationId: string;
  applicationType: 'humanitarian' | 'blood';
  note: string;
  authorUid: string;
  authorName: string;
  createdAt: string;
}

export interface UnifiedApplicationRow {
  id: string;
  applicationId: string;
  applicationType: 'humanitarian' | 'blood';
  typeLabelBn: string;
  title: string;
  subtitle: string;
  status: string;
  statusLabelBn: string;
  createdAt: string;
  latestComment: string;
  lastActionAt?: string;
  serialNumber: number;
  assistanceRecord?: AssistanceApplication;
  bloodRecord?: BloodRequest;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  priority: 'normal' | 'urgent';
  audience: 'public' | 'members';
  published: boolean;
  imageUrl?: string;
  authorName: string;
  authorUid?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  senderName: string;
  senderDesignation: string;
  senderAvatar: string;
  content: string;
  imageUrl?: string;
  timestamp: string;
  category: 'general' | 'blood_urgent' | 'announcement';
  reported?: boolean;
  moderatedHidden?: boolean;
}

export interface NotificationItem {
  id: string;
  notificationId?: string;
  recipientUid: string; // 'all_members', 'admins', or specific uid
  recipientMemberId?: string; // e.g., 'SAUDAS-2026-010'
  type:
    | 'blood_request'
    | 'assistance'
    | 'announcement'
    | 'event'
    | 'membership'
    | 'notice'
    | 'messenger'
    | 'donation'
    | 'admin_alert'
    | 'admin_role'
    | 'user_signup';
  title: string;
  message?: string;
  body: string;
  relatedId?: string;
  link?: string;
  actorUid?: string;
  actorName?: string;
  actorEmail?: string;
  actorPhotoUrl?: string;
  registeredAt?: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export type GalleryCategory =
  | 'activity'
  | 'humanitarian'
  | 'blood_camp'
  | 'education_medical'
  | 'awareness'
  | 'event'
  | 'relief'
  | 'video';

export type GalleryMediaType = 'image' | 'video';

export interface GalleryItem {
  id: string;
  mediaId?: string;
  title: string;
  caption: string;
  description?: string;
  category: GalleryCategory;
  mediaType?: GalleryMediaType;
  imageUrl: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  videoUrl?: string;
  eventId?: string;
  eventName?: string;
  eventDate?: string;
  displayOrder?: number;
  isFeatured?: boolean;
  hasBeneficiaryConsent: boolean;
  published: boolean;
  isPublished?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type BannerObjectFit = 'cover' | 'contain';
export type BannerObjectPosition =
  | 'center'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top_left'
  | 'top_right'
  | 'bottom_left'
  | 'bottom_right';

export interface HomepageBanner {
  id: string;
  bannerId?: string;
  imageUrl: string;
  title?: string;
  subtitle?: string;
  buttonText?: string;
  destinationUrl?: string;
  displayOrder: number;
  displayDuration: number; // in seconds (default 5)
  isActive: boolean;
  objectFit: BannerObjectFit;
  objectPosition: BannerObjectPosition;
  createdAt: string;
  updatedAt?: string;
}

export interface AuditLogItem {
  id: string;
  adminUid: string;
  adminEmail: string;
  actionType: string;
  affectedCollection: string;
  affectedRecordId: string;
  previousValue?: string;
  newValue?: string;
  createdAt: string;
}

export interface SiteContactSettings {
  orgNameBn: string;
  orgNameEn: string;
  centralOfficeAddress: string;
  hotlineNumber: string;
  email: string;
  headerNoticeText: string;
  logoUrl?: string;
  logoUpdatedAt?: string;
  logoStoragePath?: string;
  logoFileType?: string;
  logoSizeBytes?: number;
  facebookUrl?: string;
  youtubeUrl?: string;
}

export type IdCardStatus = 'active' | 'suspended' | 'revoked' | 'expired';
export type IdCardValidityStatus = 'valid' | 'expired' | 'suspended' | 'revoked' | 'invalid';

export interface MemberIdCardRecord {
  id: string;
  memberId: string;
  uid: string;
  memberIdCode: string;
  cardNumber: string;
  fullName: string;
  fatherName?: string;
  motherName?: string;
  designation: string;
  area?: string;
  presentAddress?: string;
  permanentAddress?: string;
  dob?: string;
  joinedDate?: string;
  isAvailableForBlood?: boolean;
  bloodGroup: BloodGroup;
  bloodGroupConsent: boolean;
  publicContactConsent?: boolean;
  phoneVisibilityConsent?: boolean;
  phoneVisibilityApproved?: boolean;
  phoneVisibilityStatus?: PhoneVisibilityStatus;
  whatsappConsent?: boolean;
  whatsappEnabled?: boolean;
  photo: string;
  photoThumbUrl?: string;
  photoUpdatedAt?: string;
  phone?: string;
  phoneNumber?: string;
  verificationToken: string;
  issueDate: string;
  issueTime?: string;
  expiryDate: string;
  status: IdCardStatus;
  memberStatus: 'approved' | 'suspended' | 'banned' | 'expired';
  reissueCount: number;
  issuedByUid: string;
  revokedReason?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicIdCardVerification {
  token: string;
  cardId: string;
  cardNumber?: string;
  memberIdCode: string;
  orgName: string;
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
  publicPhone?: string;
  memberStatus?: 'approved' | 'suspended' | 'banned' | 'expired';
  cardStatus?: IdCardStatus;
  validityStatus: IdCardValidityStatus;
  revokedReason?: string;
  issueDate: string;
  expiryDate: string;
  updatedAt?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}
