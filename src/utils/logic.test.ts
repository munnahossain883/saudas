import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BloodRequest,
  DonationRecord,
  ExpenseRecord,
  GalleryItem,
  HomepageBanner,
  Member,
  MemberIdCardRecord,
} from '../types';
import {
  areCardFaceDimensionsValid,
  buildBloodRequestIdCode,
  buildIdCardNumber,
  buildIdCardPrintPageCss,
  buildPaginationItems,
  buildWhatsAppChatUrl,
  calculateFinancialSummary,
  canActivateAnotherBanner,
  canAdminManageIdCards,
  canCoordinateBlood,
  canManageContent,
  canManageFinances,
  canManageMembers,
  canMemberAccessOwnIdCard,
  computeA4SheetCardPlacements,
  computeTotalPages,
  consentFilteredBloodGroup,
  convertBengaliDigitsToEnglish,
  CR80_CARD_SPEC,
  DEFAULT_BANNER_DURATION_SECONDS,
  evaluateIdCardValidity,
  filterAndSortGalleryItems,
  filterBloodRequests,
  filterMemberBloodRequests,
  filterMembers,
  formatSecureQrVerifyUrl,
  formatTaka,
  generateCsvContent,
  generateVerificationToken,
  getAdminRoleDisplayList,
  getBannerObjectFitClass,
  getBannerObjectPositionClass,
  getGalleryCategoryLabelBn,
  getPhoneVisibilityStatusLabelBn,
  getSafeFooterSocialLinks,
  getStatusLabelBn,
  getVisibleMemberPhone,
  getVisibleVerificationWhatsAppUrl,
  isAdminRole,
  isBloodRequestExpired,
  isExternalDestinationUrl,
  isSafeBannerDestinationUrl,
  MAX_ACTIVE_HOMEPAGE_BANNERS,
  MEMBERS_PER_PAGE,
  mmToPdfPoints,
  normalizeGalleryItem,
  normalizePhone,
  normalizePhoneToInternational,
  paginateItems,
  parseSafeVideoSource,
  pdfPointsToMm,
  resolveActiveHomepageBanners,
  resolveConnectionState,
  resolveIdCardContactLine,
  resolveIdCardDisplayExtras,
  resolveMemberPhoneVisibilityStatus,
  sanitizePublicDonors,
  shouldResetPhoneApprovalOnPhoneChange,
  toBengaliNumber,
  validateHttpsSocialUrl,
} from './logic';
import { buildMemberIdCardPdf } from './idCardPdf';
import {
  buildUserScopedCacheKey,
  CACHE_POLICY_REGISTRY,
  getInvalidationTargets,
  getRequiredModulesForRoute,
  isValidUserScopedCacheEntry,
  mergeCursorPageItems,
  resolveFreshModuleData,
  sanitizeCachePayloadForStorage,
  shouldAllowAutoRetry,
  shouldPurgeUserCacheKey,
} from './cachePolicy';

test('toBengaliNumber and formatTaka format numbers properly', () => {
  assert.equal(toBengaliNumber(1234567890), '১২৩৪৫৬৭৮৯০');
  assert.equal(formatTaka(5000), '৳ ৫,০০০');
});

test('normalizePhone standardizes Bangladeshi phone numbers', () => {
  assert.equal(normalizePhone('+8801712345678'), '01712345678');
  assert.equal(normalizePhone('8801812-345678'), '01812345678');
  assert.equal(normalizePhone('০১৭১১-২২৩৩৪৪'), '01711223344');
});

test('RBAC role permission helpers enforce granular least privilege', () => {
  assert.equal(isAdminRole('super_admin'), true);
  assert.equal(isAdminRole('finance_admin'), true);
  assert.equal(isAdminRole('member'), false);
  assert.equal(isAdminRole('pending'), false);

  assert.equal(canManageFinances('finance_admin'), true);
  assert.equal(canManageFinances('content_admin'), false);

  assert.equal(canManageMembers('member_admin'), true);
  assert.equal(canManageMembers('finance_admin'), false);

  assert.equal(canManageContent('content_admin'), true);
  assert.equal(canCoordinateBlood('blood_coordinator'), true);
  assert.equal(canCoordinateBlood('member'), false);
});

test('PRIVACY: getVisibleMemberPhone strictly enforces status=approved + consent + admin approval', () => {
  assert.equal(
    getVisibleMemberPhone({
      status: 'approved',
      phone: '01711223344',
      publicContactConsent: false,
      phoneVisibilityApproved: true,
    }),
    ''
  );
  assert.equal(
    getVisibleMemberPhone({
      status: 'approved',
      phone: '01711223344',
      publicContactConsent: true,
      phoneVisibilityApproved: false,
    }),
    ''
  );
  assert.equal(
    getVisibleMemberPhone({
      status: 'suspended',
      phone: '01711223344',
      publicContactConsent: true,
      phoneVisibilityApproved: true,
    }),
    ''
  );
  assert.equal(
    getVisibleMemberPhone({
      status: 'approved',
      phone: '01711223344',
      publicContactConsent: true,
      phoneVisibilityApproved: true,
    }),
    '01711223344'
  );
});

test('FINANCIAL INVARIANT: calculateFinancialSummary counts strictly approved records only', () => {
  const donations: DonationRecord[] = [
    {
      id: 'd1',
      donorName: 'দাতা ১',
      phone: '01711000001',
      amount: 10000,
      paymentMethod: 'bKash',
      transactionId: 'TX1',
      senderAccountNumber: '01711000001',
      paymentDate: '2026-10-01',
      purpose: 'ত্রাণ',
      publicRecognitionConsent: false,
      status: 'approved',
      createdAt: '2026-10-01',
    },
    {
      id: 'd2',
      donorName: 'দাতা ২',
      phone: '01711000002',
      amount: 50000,
      paymentMethod: 'Nagad',
      transactionId: 'TX2',
      senderAccountNumber: '01711000002',
      paymentDate: '2026-10-02',
      purpose: 'শিক্ষা',
      publicRecognitionConsent: true,
      status: 'pending', // Must NOT count!
      createdAt: '2026-10-02',
    },
    {
      id: 'd3',
      donorName: 'দাতা ৩',
      phone: '01711000003',
      amount: 25000,
      paymentMethod: 'Bank',
      transactionId: 'TX3',
      senderAccountNumber: '01711000003',
      paymentDate: '2026-10-03',
      purpose: 'চিকিৎসা',
      publicRecognitionConsent: false,
      status: 'rejected', // Must NOT count!
      createdAt: '2026-10-03',
    },
  ];

  const expenses: ExpenseRecord[] = [
    {
      id: 'e1',
      title: 'কম্বল ক্রয়',
      category: 'ত্রাণ',
      amount: 4000,
      date: '2026-10-05',
      description: 'শীতবস্ত্র',
      createdByUid: 'u1',
      createdByName: 'অ্যাডমিন',
      approvalStatus: 'approved',
      createdAt: '2026-10-05',
    },
    {
      id: 'e2',
      title: 'অননুমোদিত ব্যয়',
      category: 'অন্যান্য',
      amount: 9000,
      date: '2026-10-06',
      description: 'অপেক্ষমাণ',
      createdByUid: 'u1',
      createdByName: 'অ্যাডমিন',
      approvalStatus: 'pending', // Must NOT count!
      createdAt: '2026-10-06',
    },
  ];

  const summary = calculateFinancialSummary(donations, expenses);
  assert.equal(summary.totalVerifiedDonations, 10000);
  assert.equal(summary.totalApprovedExpenses, 4000);
  assert.equal(summary.currentFundBalance, 6000);
  assert.equal(summary.pendingDonationsCount, 1);
  assert.equal(summary.approvedDonationsCount, 1);
});

test('PRIVACY: sanitizePublicDonors strips phone, transactionId, and unconsented records', () => {
  const donations: DonationRecord[] = [
    {
      id: 'd1',
      donorName: 'মো: রফিকুল ইসলাম',
      phone: '01711000111',
      amount: 5000,
      paymentMethod: 'bKash',
      transactionId: 'TRX99283848X',
      senderAccountNumber: '01711000111',
      paymentDate: '2026-10-25',
      purpose: 'সাধারণ তহবিল',
      publicRecognitionConsent: true,
      status: 'approved',
      createdAt: '2026-10-25',
    },
    {
      id: 'd2',
      donorName: 'গোপন দাতা',
      phone: '01822000222',
      amount: 10000,
      paymentMethod: 'Bank',
      transactionId: 'BANK-CHQ-1029',
      senderAccountNumber: '20501234',
      paymentDate: '2026-10-26',
      purpose: 'অনাথ শিশু',
      publicRecognitionConsent: false, // Must NOT appear
      status: 'approved',
      createdAt: '2026-10-26',
    },
  ];

  const sanitized = sanitizePublicDonors(donations);
  assert.equal(sanitized.length, 1);
  assert.equal('phone' in sanitized[0], false);
  assert.equal('transactionId' in sanitized[0], false);
  assert.equal(sanitized[0].donorName, 'মো: রফিকুল ইসলাম');
});

test('filterMembers blocks non-approved members and unconsented phone search', () => {
  const members: Member[] = [
    {
      id: 'm1',
      memberIdCode: 'SAUDAS-2026-001',
      name: 'মো: হুমায়ুন কবীর',
      phone: '01724120376',
      designation: 'সভাপতি',
      committeeType: 'executive',
      bloodGroup: 'O+',
      photo: '',
      area: 'রামপুর, যশোর',
      profession: 'সমাজসেবক',
      publicContactConsent: false,
      status: 'approved',
      role: 'member',
      joinedDate: '2026-01-01',
      isAvailableForBlood: true,
    },
    {
      id: 'm2',
      memberIdCode: 'SAUDAS-2026-002',
      name: 'স্থগিত সদস্য',
      phone: '01700000002',
      designation: 'সদস্য',
      committeeType: 'general',
      bloodGroup: 'B+',
      photo: '',
      area: 'শাহপুর',
      profession: 'ব্যবসা',
      publicContactConsent: true,
      status: 'suspended',
      role: 'suspended',
      joinedDate: '2026-01-01',
      isAvailableForBlood: false,
    },
  ];

  assert.equal(filterMembers(members, '', 'all').length, 1);
  // Searching private phone when publicContactConsent is false must NOT reveal user
  assert.equal(filterMembers(members, '01724120376', 'all').length, 0);
  // Searching by name or area works
  assert.equal(filterMembers(members, 'রামপুর', 'all').length, 1);
});

test('filterBloodRequests blocks pending/expired requests from public view', () => {
  const requests: BloodRequest[] = [
    {
      id: 'b1',
      patientName: 'রোগী ১',
      bloodGroup: 'O+',
      unitsNeeded: 2,
      hospital: 'যশোর জেনারেল',
      location: 'যশোর',
      contactPerson: 'তানভীর',
      contactPhone: '01711111111',
      urgency: 'critical',
      neededDate: '2026-12-20',
      expiresAt: '2099-12-31',
      reason: 'অপারেশন',
      postedBy: 'এডমিন',
      postedAt: '2026-10-26',
      status: 'approved',
    },
    {
      id: 'b2',
      patientName: 'অপেক্ষমাণ রোগী',
      bloodGroup: 'O+',
      unitsNeeded: 1,
      hospital: 'ঢাকা মেডিকেল',
      location: 'ঢাকা',
      contactPerson: 'করিম',
      contactPhone: '01811111111',
      urgency: 'high',
      neededDate: '2026-12-20',
      expiresAt: '2099-12-31',
      reason: 'চিকিৎসা',
      postedBy: 'সদস্য',
      postedAt: '2026-10-26',
      status: 'pending',
    },
    {
      id: 'b3',
      patientName: 'মেয়াদোত্তীর্ণ রোগী',
      bloodGroup: 'O+',
      unitsNeeded: 1,
      hospital: 'খুলনা মেডিকেল',
      location: 'খুলনা',
      contactPerson: 'রহিম',
      contactPhone: '01911111111',
      urgency: 'normal',
      neededDate: '2020-01-01',
      expiresAt: '2020-01-02',
      reason: 'থ্যালাসেমিয়া',
      postedBy: 'সদস্য',
      postedAt: '2020-01-01',
      status: 'approved',
    },
  ];

  assert.equal(isBloodRequestExpired(requests[2], '2026-11-22'), true);
  const publicVisible = filterBloodRequests(requests, 'O+', 'all');
  assert.equal(publicVisible.length, 1);
  assert.equal(publicVisible[0].id, 'b1');
});

test('paginateItems and generateCsvContent work reliably', () => {
  const arr = Array.from({ length: 25 }, (_, i) => i + 1);
  const page2 = paginateItems(arr, 2, 10);
  assert.equal(page2.totalPages, 3);
  assert.equal(page2.currentPage, 2);
  assert.deepEqual(page2.items, [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);

  const csv = generateCsvContent(['নাম', 'টাকা'], [['আব্দুল্লাহ, মো:', 500]]);
  assert.ok(csv.startsWith('\uFEFFনাম,টাকা\n'));
  assert.ok(csv.includes('"আব্দুল্লাহ, মো:",500'));
});

test('PRIVATE ID CARD ACCESS CONTROL: Enforces strict owner-only and approved-only access', () => {
  const activeOwnCard: MemberIdCardRecord = {
    id: 'mem_10',
    memberId: 'mem_10',
    uid: 'uid_member_a',
    memberIdCode: 'SAUDAS-2026-010',
    cardNumber: 'CARD-SAUDAS-2026-010-R01',
    fullName: 'আব্দুল করিম',
    designation: 'কার্যনির্বাহী সদস্য',
    bloodGroup: 'O+',
    bloodGroupConsent: true,
    photo: '',
    verificationToken: 'saudas_tk_0123456789abcdef0123456789abcdef',
    issueDate: '2026-01-01',
    expiryDate: '2099-12-31',
    status: 'active',
    memberStatus: 'approved',
    reissueCount: 0,
    issuedByUid: 'uid_admin',
  };

  // 1. Public visitor (not signed in) -> DENIED
  assert.equal(
    canMemberAccessOwnIdCard({
      isSignedIn: false,
      viewerUid: null,
      memberStatus: null,
      role: 'pending',
      card: activeOwnCard,
      nowIsoDate: '2026-11-22',
    }),
    false
  );

  // 2. Pending applicant -> DENIED
  assert.equal(
    canMemberAccessOwnIdCard({
      isSignedIn: true,
      viewerUid: 'uid_member_a',
      memberStatus: 'pending',
      role: 'pending',
      card: activeOwnCard,
      nowIsoDate: '2026-11-22',
    }),
    false
  );

  // 3. Approved logged-in member accessing OWN active card -> ALLOWED
  assert.equal(
    canMemberAccessOwnIdCard({
      isSignedIn: true,
      viewerUid: 'uid_member_a',
      memberStatus: 'approved',
      role: 'member',
      card: activeOwnCard,
      nowIsoDate: '2026-11-22',
    }),
    true
  );

  // 4. Approved logged-in member trying to access ANOTHER member's card -> DENIED
  assert.equal(
    canMemberAccessOwnIdCard({
      isSignedIn: true,
      viewerUid: 'uid_member_b',
      memberStatus: 'approved',
      role: 'member',
      card: activeOwnCard,
      nowIsoDate: '2026-11-22',
    }),
    false
  );

  // 5 & 6. Admin / Super Admin allowed for ID card management; non-member admins denied
  assert.equal(canAdminManageIdCards('super_admin'), true);
  assert.equal(canAdminManageIdCards('member_admin'), true);
  assert.equal(canAdminManageIdCards('finance_admin'), false);
  assert.equal(canAdminManageIdCards('member'), false);

  // 7. Suspended or Banned member trying to access own card -> DENIED
  assert.equal(
    canMemberAccessOwnIdCard({
      isSignedIn: true,
      viewerUid: 'uid_member_a',
      memberStatus: 'suspended',
      role: 'suspended',
      card: activeOwnCard,
      nowIsoDate: '2026-11-22',
    }),
    false
  );
  assert.equal(
    canMemberAccessOwnIdCard({
      isSignedIn: true,
      viewerUid: 'uid_member_a',
      memberStatus: 'approved',
      role: 'member',
      card: { ...activeOwnCard, status: 'revoked' },
      nowIsoDate: '2026-11-22',
    }),
    false
  );
  assert.equal(
    canMemberAccessOwnIdCard({
      isSignedIn: true,
      viewerUid: 'uid_member_a',
      memberStatus: 'approved',
      role: 'member',
      card: { ...activeOwnCard, expiryDate: '2020-01-01' },
      nowIsoDate: '2026-11-22',
    }),
    false
  );
});

test('ZERO-PII QR VERIFICATION & CONSENT: Enforces Safe URL, Revoked/Valid State, and Blood Group Consent', () => {
  // 8. Revoked / Invalid / Valid evaluation
  assert.equal(evaluateIdCardValidity(null, '2026-11-22'), 'invalid');
  assert.equal(
    evaluateIdCardValidity({ validityStatus: 'revoked', expiryDate: '2099-12-31' }, '2026-11-22'),
    'revoked'
  );
  assert.equal(
    evaluateIdCardValidity({ validityStatus: 'valid', expiryDate: '2020-01-01' }, '2026-11-22'),
    'expired'
  );
  assert.equal(
    evaluateIdCardValidity({ validityStatus: 'valid', expiryDate: '2099-12-31' }, '2026-11-22'),
    'valid'
  );

  // Zero-PII QR URL contains only token route
  const token = generateVerificationToken();
  assert.match(token, /^saudas_tk_[a-f0-9]{32}$/);
  const qrUrl = formatSecureQrVerifyUrl(token, 'https://saudas.org/');
  assert.equal(qrUrl, `https://saudas.org/verify-card/${token}`);
  assert.equal(qrUrl.includes('phone'), false);
  assert.equal(qrUrl.includes('blood'), false);
  assert.equal(qrUrl.includes('address'), false);

  // Blood group consent filter
  assert.equal(consentFilteredBloodGroup('O+', false), null);
  assert.equal(consentFilteredBloodGroup('O+', undefined), null);
  assert.equal(consentFilteredBloodGroup('O+', true), 'O+');

  // Card number builder
  assert.equal(buildIdCardNumber('SAUDAS-2026-010', 0), 'CARD-SAUDAS-2026-010-R01');
  assert.equal(buildIdCardNumber('SAUDAS-2026-010', 2), 'CARD-SAUDAS-2026-010-R03');
});

test('STARTUP CONNECTIVITY STATE MACHINE: Never triggers false DEVICE_OFFLINE on init, backend error, timeout, or expired auth', () => {
  // 1. Before initial check finishes -> INITIALIZING (never offline)
  assert.equal(
    resolveConnectionState({
      hasCheckedOnce: false,
      navigatorOnline: false,
      appShellReachable: false,
      backendHealthy: false,
    }),
    'INITIALIZING'
  );

  // 2. Working Wi-Fi / Mobile data + healthy backend -> ONLINE
  assert.equal(
    resolveConnectionState({
      hasCheckedOnce: true,
      navigatorOnline: true,
      appShellReachable: true,
      backendHealthy: true,
    }),
    'ONLINE'
  );

  // 3. Even if navigator.onLine wrongly reports false, reachable shell + backend keeps app ONLINE
  assert.equal(
    resolveConnectionState({
      hasCheckedOnce: true,
      navigatorOnline: false,
      appShellReachable: true,
      backendHealthy: true,
    }),
    'ONLINE'
  );

  // 4. Backend temporarily unavailable / timeout / config issue with active network -> BACKEND_UNAVAILABLE (NOT DEVICE_OFFLINE)
  assert.equal(
    resolveConnectionState({
      hasCheckedOnce: true,
      navigatorOnline: true,
      appShellReachable: true,
      backendHealthy: false,
      backendErrorCategory: 'timeout',
    }),
    'BACKEND_UNAVAILABLE'
  );
  assert.equal(
    resolveConnectionState({
      hasCheckedOnce: true,
      navigatorOnline: true,
      appShellReachable: true,
      backendHealthy: false,
      backendErrorCategory: 'server_error',
    }),
    'BACKEND_UNAVAILABLE'
  );

  // 5. Expired auth session / permission error -> keeps website ONLINE
  assert.equal(
    resolveConnectionState({
      hasCheckedOnce: true,
      navigatorOnline: true,
      appShellReachable: true,
      backendHealthy: false,
      backendErrorCategory: 'auth_expired',
    }),
    'ONLINE'
  );

  // 6. Genuine device offline (both shell ping fails AND device offline) -> DEVICE_OFFLINE
  assert.equal(
    resolveConnectionState({
      hasCheckedOnce: true,
      navigatorOnline: false,
      appShellReachable: false,
      backendHealthy: false,
      backendErrorCategory: 'offline',
    }),
    'DEVICE_OFFLINE'
  );
});

import { canDeleteDesignation, validateRegistrationForm } from './logic';

test('REGISTRATION VALIDATION: Enforces email/password match, phone, area/address, joinReason >= 5, and terms', () => {
  const badMismatch = validateRegistrationForm({
    isExistingAuthUser: false,
    fullName: 'আরিফুল ইসলাম',
    email: 'ariful@example.com',
    phone: '01711223344',
    password: 'password123',
    confirmPassword: 'password999',
    profession: 'শিক্ষক',
    areaAddress: 'মণিরামপুর, যশোর',
    joinReason: 'মানবতার সেবায় কাজ করতে চাই',
    agreedRules: true,
  });
  assert.equal(badMismatch.valid, false);

  const badShortReason = validateRegistrationForm({
    isExistingAuthUser: true,
    fullName: 'আরিফুল ইসলাম',
    email: '',
    phone: '০১৭১১-২২৩৩৪৪',
    password: '',
    confirmPassword: '',
    profession: 'শিক্ষক',
    areaAddress: 'যশোর',
    joinReason: 'সেবা',
    agreedRules: true,
  });
  assert.equal(badShortReason.valid, false);

  const good = validateRegistrationForm({
    isExistingAuthUser: false,
    fullName: 'আরিফুল ইসলাম',
    email: 'ariful@example.com',
    phone: '০১৭১১-২২৩৩৪৪',
    password: 'password123',
    confirmPassword: 'password123',
    profession: 'শিক্ষক',
    areaAddress: 'মণিরামপুর, যশোর',
    joinReason: 'সমাজের অসহায় মানুষের কল্যাণে কাজ করতে চাই।',
    agreedRules: true,
  });
  assert.equal(good.valid, true);
});

test('DESIGNATION DELETE GUARD: Blocks deletion when active members hold the designation', () => {
  const members = [
    { designation: 'সভাপতি', status: 'approved' as const },
    { designation: 'প্রচার সম্পাদক', status: 'suspended' as const },
    { designation: 'প্রাক্তন উপদেষ্টা', status: 'banned' as const },
  ];
  const blocked = canDeleteDesignation('সভাপতি', members);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.assignedCount, 1);

  const allowedUnused = canDeleteDesignation('দপ্তর সম্পাদক', members);
  assert.equal(allowedUnused.allowed, true);
  assert.equal(allowedUnused.assignedCount, 0);

  const allowedBannedOnly = canDeleteDesignation('প্রাক্তন উপদেষ্টা', members);
  assert.equal(allowedBannedOnly.allowed, true);
});

import {
  ADMIN_PERMISSIONS_CATALOG,
  getAdminAssignmentStatusLabel,
  hasAdminPermission,
  isAdminAssignmentActive,
  isEligibleForAdminAssignment,
  PREDEFINED_ADMIN_ROLES,
  resolveEffectivePermissions,
} from './logic';

test('ADVANCED RBAC: 10 predefined roles and strict least-privilege defaults', () => {
  assert.equal(PREDEFINED_ADMIN_ROLES.length, 10);

  // Finance Admin has donations/expenses/reports, NOT members or payment_accounts by default
  const financePerms = resolveEffectivePermissions({ role: 'finance_admin' });
  assert.equal(hasAdminPermission('donations.verify', financePerms), true);
  assert.equal(hasAdminPermission('expenses.manage', financePerms), true);
  assert.equal(hasAdminPermission('reports.view', financePerms), true);
  assert.equal(hasAdminPermission('members.edit', financePerms), false);
  assert.equal(hasAdminPermission('payment_accounts.manage', financePerms), false);
  assert.equal(hasAdminPermission('roles.manage', financePerms), false);

  // Blood Coordinator
  const bloodPerms = resolveEffectivePermissions({ role: 'blood_coordinator' });
  assert.equal(hasAdminPermission('blood.manage', bloodPerms), true);
  assert.equal(hasAdminPermission('events.create', bloodPerms), true);
  assert.equal(hasAdminPermission('events.delete', bloodPerms), false);

  // Messenger Moderator
  const modPerms = resolveEffectivePermissions({ role: 'messenger_moderator' });
  assert.equal(hasAdminPermission('messenger.moderate', modPerms), true);
  assert.equal(hasAdminPermission('notices.manage', modPerms), true);
  assert.equal(hasAdminPermission('donations.verify', modPerms), false);

  // ID Card Admin
  const idAdminPerms = resolveEffectivePermissions({ role: 'id_card_admin' });
  assert.equal(hasAdminPermission('id_cards.manage', idAdminPerms), true);
  assert.equal(hasAdminPermission('id_cards.view', idAdminPerms), true);
  assert.equal(hasAdminPermission('members.view', idAdminPerms), true);
  assert.equal(hasAdminPermission('applications.review', idAdminPerms), false);

  // Super Admin has all catalog permissions
  const superPerms = resolveEffectivePermissions({ role: 'super_admin' });
  assert.equal(superPerms.length, ADMIN_PERMISSIONS_CATALOG.length);
});

test('ADVANCED RBAC: Member eligibility blocks pending, suspended, banned, and UID-less members', () => {
  assert.equal(isEligibleForAdminAssignment({ status: 'approved', uid: 'uid_123' }).eligible, true);
  assert.equal(isEligibleForAdminAssignment({ status: 'approved', uid: '' }).eligible, false);
  assert.equal(isEligibleForAdminAssignment({ status: 'pending', uid: 'uid_123' }).eligible, false);
  assert.equal(isEligibleForAdminAssignment({ status: 'suspended', uid: 'uid_123' }).eligible, false);
  assert.equal(isEligibleForAdminAssignment({ status: 'banned', uid: 'uid_123' }).eligible, false);
  assert.equal(isEligibleForAdminAssignment({ status: 'rejected', uid: 'uid_123' }).eligible, false);
});

test('ADVANCED RBAC: Custom permission overrides, date windows, suspension, and instant revocation', () => {
  const customEntry = {
    uid: 'uid_member_1',
    email: 'member1@saudas.org',
    adminRole: 'finance_admin' as const,
    permissions: ['donations.view', 'donations.verify', 'expenses.manage', 'reports.view'] as any,
    customGrantedPermissions: ['payment_accounts.manage'] as any,
    revokedPermissions: ['expenses.manage'] as any,
    status: 'active' as const,
    startAt: '2026-01-01',
    expiresAt: '2026-12-31',
  };

  // Active inside schedule window -> custom grants apply and revoked defaults removed
  assert.equal(isAdminAssignmentActive(customEntry, '2026-11-23'), true);
  const resolved = resolveEffectivePermissions({ entry: customEntry, nowIsoDate: '2026-11-23' });
  assert.equal(hasAdminPermission('donations.verify', resolved), true);
  assert.equal(hasAdminPermission('payment_accounts.manage', resolved), true);
  assert.equal(hasAdminPermission('expenses.manage', resolved), false);
  assert.equal(hasAdminPermission('members.view', resolved), false);

  // Before startAt -> inactive (scheduled), returns zero permissions
  assert.equal(isAdminAssignmentActive(customEntry, '2025-12-31'), false);
  assert.equal(getAdminAssignmentStatusLabel(customEntry, '2025-12-31').code, 'scheduled');
  assert.deepEqual(resolveEffectivePermissions({ entry: customEntry, nowIsoDate: '2025-12-31' }), []);

  // After expiresAt -> inactive (expired), returns zero permissions
  assert.equal(isAdminAssignmentActive(customEntry, '2027-01-01'), false);
  assert.equal(getAdminAssignmentStatusLabel(customEntry, '2027-01-01').code, 'expired');
  assert.deepEqual(resolveEffectivePermissions({ entry: customEntry, nowIsoDate: '2027-01-01' }), []);

  // Suspended -> zero admin permissions
  const suspendedEntry = { ...customEntry, status: 'suspended' as const };
  assert.equal(isAdminAssignmentActive(suspendedEntry, '2026-11-23'), false);
  assert.equal(getAdminAssignmentStatusLabel(suspendedEntry, '2026-11-23').code, 'suspended');
  assert.deepEqual(resolveEffectivePermissions({ entry: suspendedEntry, nowIsoDate: '2026-11-23' }), []);

  // Revoked -> zero admin permissions, while member card access as approved member remains valid
  const revokedEntry = { ...customEntry, status: 'revoked' as const };
  assert.deepEqual(resolveEffectivePermissions({ entry: revokedEntry, nowIsoDate: '2026-11-23' }), []);
  assert.equal(
    canMemberAccessOwnIdCard({
      isSignedIn: true,
      viewerUid: 'uid_member_1',
      memberStatus: 'approved',
      role: 'member',
      card: {
        uid: 'uid_member_1',
        status: 'active',
        memberStatus: 'approved',
        expiryDate: '2027-12-31',
      },
      nowIsoDate: '2026-11-23',
    }),
    true
  );
});


test('MULTI-ROLE RBAC & DISPLAY: Merges multiple assigned roles cleanly and lists role names in Bengali', () => {
  const multiEntry = {
    uid: 'uid_multi_1',
    email: 'multi@saudas.org',
    adminRole: 'finance_admin' as const,
    assignedRoles: [
      { roleId: 'role_finance_admin', roleSlug: 'finance_admin' as const, roleNameBn: 'অর্থ ও অনুদান ব্যবস্থাপনা অ্যাডমিন' },
      { roleId: 'role_blood_coordinator', roleSlug: 'blood_coordinator' as const, roleNameBn: 'রক্তদান কর্মসূচি অ্যাডমিন' },
    ],
    status: 'active' as const,
  };
  const perms = resolveEffectivePermissions({ entry: multiEntry, nowIsoDate: '2026-11-23' });
  assert.equal(hasAdminPermission('donations.verify', perms), true);
  assert.equal(hasAdminPermission('blood.manage', perms), true);
  assert.equal(hasAdminPermission('events.create', perms), true);
  assert.equal(hasAdminPermission('roles.manage', perms), false);

  const names = getAdminRoleDisplayList(multiEntry);
  assert.deepEqual(names, ['অর্থ ও অনুদান ব্যবস্থাপনা অ্যাডমিন', 'রক্তদান কর্মসূচি অ্যাডমিন']);
});

test('BLOOD REQUEST TRACKING: Supports 8 Bengali statuses, ID code generation, public filter, and 5 member filter tabs', () => {
  assert.equal(getStatusLabelBn('searching_donor'), 'রক্তদাতা খোঁজা হচ্ছে');
  assert.equal(getStatusLabelBn('donor_found'), 'রক্তদাতা পাওয়া গেছে');
  assert.equal(getStatusLabelBn('cancelled'), 'বাতিলকৃত');
  assert.equal(getStatusLabelBn('completed'), 'সম্পন্ন');
  assert.equal(getStatusLabelBn('under_review'), 'পর্যালোচনাধীন');

  const code = buildBloodRequestIdCode('2026-11-23T00:00:00.000Z', '482910');
  assert.equal(code, 'BLD-2026-482910');

  const baseReq = {
    patientName: 'রহিম মিয়া',
    bloodGroup: 'O+' as const,
    unitsNeeded: 2,
    hospital: 'যশোর জেনারেল হাসপাতাল',
    location: 'যশোর',
    contactPerson: 'করিম',
    contactPhone: '01700000000',
    urgency: 'high' as const,
    neededDate: '2026-11-25',
    expiresAt: '2029-12-31',
    reason: 'অপারেশন',
    postedBy: 'করিম',
    postedAt: '2026-11-23',
  };

  const sampleRequests: BloodRequest[] = [
    { ...baseReq, id: 'r1', requestIdCode: 'BLD-2026-100001', postedByUid: 'u1', status: 'pending' },
    { ...baseReq, id: 'r2', requestIdCode: 'BLD-2026-100002', postedByUid: 'u1', status: 'under_review' },
    { ...baseReq, id: 'r3', requestIdCode: 'BLD-2026-100003', postedByUid: 'u1', status: 'approved' },
    { ...baseReq, id: 'r4', requestIdCode: 'BLD-2026-100004', postedByUid: 'u1', status: 'searching_donor' },
    { ...baseReq, id: 'r5', requestIdCode: 'BLD-2026-100005', postedByUid: 'u1', status: 'donor_found' },
    { ...baseReq, id: 'r6', requestIdCode: 'BLD-2026-100006', postedByUid: 'u1', status: 'completed' },
    { ...baseReq, id: 'r7', requestIdCode: 'BLD-2026-100007', postedByUid: 'u1', status: 'cancelled' },
    { ...baseReq, id: 'r8', requestIdCode: 'BLD-2026-100008', postedByUid: 'u2', status: 'rejected' },
  ];

  // Public filter exposes approved, searching_donor, donor_found only
  const publicFeed = filterBloodRequests(sampleRequests, 'all', 'all', '');
  assert.deepEqual(publicFeed.map((r) => r.id), ['r3', 'r4', 'r5']);

  // Member 5 filter tabs for u1
  assert.equal(filterMemberBloodRequests(sampleRequests, 'u1', 'all').length, 7);
  assert.deepEqual(filterMemberBloodRequests(sampleRequests, 'u1', 'pending').map((r) => r.id), ['r1', 'r2']);
  assert.deepEqual(filterMemberBloodRequests(sampleRequests, 'u1', 'approved').map((r) => r.id), ['r3', 'r4', 'r5']);
  assert.deepEqual(filterMemberBloodRequests(sampleRequests, 'u1', 'completed').map((r) => r.id), ['r6']);
  assert.deepEqual(filterMemberBloodRequests(sampleRequests, 'u1', 'cancelled').map((r) => r.id), ['r7']);
});

import {
  classifyErrorCategory,
  computeRetryDelayMs,
  getBengaliErrorMessage,
  shouldRetryBackendRequest,
} from './logic';

test('BACKEND ERROR CLASSIFICATION, BENGALI MESSAGES & SMART RETRY GUARD', () => {
  // 1. Quota exhausted detection
  assert.equal(
    classifyErrorCategory({
      code: 'resource-exhausted',
      message: "Quota exceeded for quota metric 'Free daily read units per project (free tier database)'",
    }),
    'quota_exceeded'
  );
  assert.equal(
    getBengaliErrorMessage('quota_exceeded').includes('দৈনিক ডাটাবেজ রিড কোটা সীমা'),
    true
  );

  // 2. Permission / Auth expired / Timeout / Offline / Config
  assert.equal(classifyErrorCategory({ code: 'permission-denied' }), 'permission');
  assert.equal(classifyErrorCategory({ code: 'unauthenticated', message: 'token expired' }), 'auth_expired');
  assert.equal(classifyErrorCategory(new Error('timeout waiting for response')), 'timeout');
  // When device is online, a transient network/fetch failure stays server_error (never false offline)
  assert.equal(classifyErrorCategory(new Error('Failed to fetch'), { navigatorOnline: true }), 'server_error');
  // When device actually has navigatorOnline=false, network error classifies as offline
  assert.equal(classifyErrorCategory(new Error('Failed to fetch because network offline'), { navigatorOnline: false }), 'offline');
  assert.equal(
    getBengaliErrorMessage('offline'),
    'ইন্টারনেট সংযোগে সমস্যা হচ্ছে। আপনার সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
  );
  assert.equal(
    getBengaliErrorMessage('server_error'),
    'সার্ভার থেকে তথ্য আনতে সাময়িক সমস্যা হচ্ছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
  );
  assert.equal(
    getBengaliErrorMessage('auth_expired'),
    'আপনার লগইন সেশন শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।'
  );
  assert.equal(
    getBengaliErrorMessage('permission'),
    'এই তথ্য দেখার অনুমতি আপনার নেই।'
  );
  assert.equal(
    getBengaliErrorMessage('empty'),
    'এখনো কোনো তথ্য পাওয়া যায়নি।'
  );

  // 3. Smart Retry Policy: Never retries quota_exceeded, permission, auth_expired, config
  assert.equal(shouldRetryBackendRequest('quota_exceeded', 0, 3), false);
  assert.equal(shouldRetryBackendRequest('permission', 0, 3), false);
  assert.equal(shouldRetryBackendRequest('auth_expired', 0, 3), false);
  assert.equal(shouldRetryBackendRequest('config', 0, 3), false);
  assert.equal(shouldRetryBackendRequest('timeout', 0, 2), true);
  assert.equal(shouldRetryBackendRequest('timeout', 2, 2), false);
  assert.equal(shouldRetryBackendRequest('server_error', 1, 2), true);

  // 4. Exponential backoff with 8000ms cap
  assert.equal(computeRetryDelayMs(0, 1000), 1000);
  assert.equal(computeRetryDelayMs(1, 1000), 2000);
  assert.equal(computeRetryDelayMs(4, 1000), 8000);

  // 5. Quota exceeded resolves to BACKEND_UNAVAILABLE, NEVER false DEVICE_OFFLINE
  assert.equal(
    resolveConnectionState({
      hasCheckedOnce: true,
      navigatorOnline: true,
      appShellReachable: true,
      backendHealthy: false,
      backendErrorCategory: 'quota_exceeded',
    }),
    'BACKEND_UNAVAILABLE'
  );
});

import {
  countUnreadNotifications,
  getAdminRoleShortSummary,
  mergeNotificationsWithReadReceipts,
  partitionNotifications,
  resolveNotificationRecipientMemberId,
  resolveNotificationTargetRoute,
} from './logic';
import { NotificationItem } from '../types';

test('NOTIFICATION CENTER: Member isolation, per-user broadcast read receipts, unread count, and route resolution', () => {
  const members = [
    { uid: 'uid_a', memberIdCode: 'SAUDAS-2026-010' },
    { uid: 'uid_b', memberIdCode: 'SAUDAS-2026-020' },
  ];
  assert.equal(resolveNotificationRecipientMemberId(members, 'uid_a'), 'SAUDAS-2026-010');
  assert.equal(resolveNotificationRecipientMemberId(members, 'admins'), '');

  const raw: NotificationItem[] = [
    {
      id: 'n1',
      recipientUid: 'uid_a',
      recipientMemberId: 'SAUDAS-2026-010',
      type: 'admin_role',
      title: 'অ্যাডমিন দায়িত্ব',
      message: 'আপনাকে সদস্য ব্যবস্থাপনা অ্যাডমিন করা হয়েছে',
      body: 'আপনাকে সদস্য ব্যবস্থাপনা অ্যাডমিন করা হয়েছে',
      relatedId: 'uid_a',
      link: '/admin',
      isRead: false,
      readAt: null,
      createdAt: '2026-11-24T10:00:00Z',
    },
    {
      id: 'n2',
      recipientUid: 'uid_b',
      recipientMemberId: 'SAUDAS-2026-020',
      type: 'membership',
      title: 'অন্যের গোপন বিজ্ঞপ্তি',
      message: 'এটি কেবল B-এর জন্য',
      body: 'এটি কেবল B-এর জন্য',
      isRead: false,
      createdAt: '2026-11-24T09:00:00Z',
    },
    {
      id: 'n3',
      recipientUid: 'all_members',
      type: 'announcement',
      title: 'সাংগঠনিক ঘোষণা',
      message: 'আগামী শুক্রবার সাধারণ সভা',
      body: 'আগামী শুক্রবার সাধারণ সভা',
      isRead: true,
      createdAt: '2026-11-24T08:00:00Z',
    },
    {
      id: 'n4',
      recipientUid: 'admins',
      type: 'admin_alert',
      title: 'নতুন রক্তের আবেদন',
      message: 'জরুরি O+ রক্ত প্রয়োজন',
      body: 'জরুরি O+ রক্ত প্রয়োজন',
      isRead: false,
      createdAt: '2026-11-24T11:00:00Z',
    },
  ];

  // Member A (non-admin) with no read receipts sees n1 (unread) + n3 (unread broadcast), NEVER n2 or n4
  const memberAView = mergeNotificationsWithReadReceipts({
    notifications: raw,
    readReceipts: {},
    viewerUid: 'uid_a',
    viewerMemberIdCode: 'SAUDAS-2026-010',
    isAdmin: false,
  });
  assert.deepEqual(
    memberAView.map((n) => n.id),
    ['n1', 'n3']
  );
  assert.equal(countUnreadNotifications(memberAView), 2);

  // Member A reads broadcast n3 -> Member A has 1 unread, Member B STILL sees n3 as unread!
  const memberAAfterReadN3 = mergeNotificationsWithReadReceipts({
    notifications: raw,
    readReceipts: { n3: '2026-11-24T12:00:00Z' },
    viewerUid: 'uid_a',
    viewerMemberIdCode: 'SAUDAS-2026-010',
    isAdmin: false,
  });
  assert.equal(countUnreadNotifications(memberAAfterReadN3), 1);

  const memberBView = mergeNotificationsWithReadReceipts({
    notifications: raw,
    readReceipts: {},
    viewerUid: 'uid_b',
    viewerMemberIdCode: 'SAUDAS-2026-020',
    isAdmin: false,
  });
  assert.deepEqual(
    memberBView.map((n) => n.id),
    ['n2', 'n3']
  );
  assert.equal(countUnreadNotifications(memberBView), 2);

  // When all notifications read -> unread count strictly equals 0
  const allReadView = mergeNotificationsWithReadReceipts({
    notifications: [{ ...raw[0], isRead: true, readAt: '2026-11-24T12:05:00Z' }, raw[2]],
    readReceipts: { n3: '2026-11-24T12:00:00Z' },
    viewerUid: 'uid_a',
    viewerMemberIdCode: 'SAUDAS-2026-010',
    isAdmin: false,
  });
  assert.equal(countUnreadNotifications(allReadView), 0);
  const partitioned = partitionNotifications(allReadView);
  assert.equal(partitioned.unread.length, 0);
  assert.equal(partitioned.read.length, 2);

  assert.equal(resolveNotificationTargetRoute({ type: 'event', relatedId: 'evt_1' }), '/events/evt_1');
  assert.equal(resolveNotificationTargetRoute({ type: 'admin_role', link: '/admin' }), '/admin');

  const summary = getAdminRoleShortSummary({
    uid: 'u1',
    email: 'a@b.com',
    adminRole: 'finance_admin',
  });
  assert.ok(summary.length > 5);
});

import {
  buildGoogleSignupAdminNotification,
  buildGoogleUserCreatePayload,
  buildGoogleUserReloginPatch,
  filterRegisteredUsers,
  getDeterministicSignupNotifId,
  getRoleLabelBn,
  hasApprovedMembershipAccess,
  isGoogleAuthUser,
} from './logic';

test('GOOGLE SIGN-UP TRACKING: Never auto-grants member/admin role, builds deterministic notification ID, and filters registered users', () => {
  // 1. Provider detection
  assert.equal(isGoogleAuthUser([{ providerId: 'google.com' }], 'firebase'), true);
  assert.equal(isGoogleAuthUser([{ providerId: 'password' }], 'password'), false);

  // 2. First Google sign-up payload MUST default to registered_user / active / not_a_member
  const newUserPayload = buildGoogleUserCreatePayload(
    {
      uid: 'google_uid_101',
      displayName: 'রাহুল আহমেদ',
      email: 'rahul@gmail.com',
      photoURL: 'https://lh3.googleusercontent.com/a/photo.jpg',
      providerData: [{ providerId: 'google.com' }],
    },
    '2026-11-24T05:00:00.000Z'
  );
  assert.equal(newUserPayload.uid, 'google_uid_101');
  assert.equal(newUserPayload.accountRole, 'registered_user');
  assert.equal(newUserPayload.accountStatus, 'active');
  assert.equal(newUserPayload.membershipStatus, 'not_a_member');
  assert.equal(newUserPayload.providerId, 'google.com');
  assert.equal(newUserPayload.registeredAt, '2026-11-24T05:00:00.000Z');
  assert.equal(getRoleLabelBn('registered_user'), 'নিবন্ধিত ব্যবহারকারী');
  assert.equal(getStatusLabelBn('not_a_member'), 'সদস্য নন');

  // 3. Subsequent Google login patch updates profile + lastLoginAt ONLY (never alters role/membershipStatus/registeredAt)
  const reloginPatch = buildGoogleUserReloginPatch(
    {
      displayName: 'রাহুল আহমেদ (আপডেট)',
      email: 'rahul@gmail.com',
      photoURL: 'https://lh3.googleusercontent.com/a/photo2.jpg',
      providerData: [{ providerId: 'google.com' }],
    },
    '2026-11-24T06:00:00.000Z'
  );
  assert.equal('accountRole' in reloginPatch, false);
  assert.equal('membershipStatus' in reloginPatch, false);
  assert.equal('registeredAt' in reloginPatch, false);
  assert.equal(reloginPatch.lastLoginAt, '2026-11-24T06:00:00.000Z');

  // 4. Deterministic signup notification ID prevents duplicate notifications for same UID
  const notifId = getDeterministicSignupNotifId('google_uid_101');
  assert.equal(notifId, 'signup_google_uid_101');
  const notif = buildGoogleSignupAdminNotification({
    uid: 'google_uid_101',
    displayName: 'রাহুল আহমেদ',
    email: 'rahul@gmail.com',
    photoURL: 'https://lh3.googleusercontent.com/a/photo.jpg',
    registeredAt: '2026-11-24T05:00:00.000Z',
  });
  assert.equal(notif.id, notifId);
  assert.equal(notif.recipientUid, 'admins');
  assert.equal(notif.type, 'user_signup');
  assert.equal(notif.actorEmail, 'rahul@gmail.com');
  assert.equal(resolveNotificationTargetRoute({ type: 'user_signup' }), '/admin/registered-users');

  // 5. Member-only features MUST deny registered_user / not_a_member / pending / rejected
  assert.equal(
    hasApprovedMembershipAccess({
      role: 'registered_user',
      membershipStatus: 'not_a_member',
      memberStatus: null,
    }),
    false
  );
  assert.equal(
    canMemberAccessOwnIdCard({
      isSignedIn: true,
      viewerUid: 'google_uid_101',
      memberStatus: 'approved',
      role: 'registered_user',
      card: {
        uid: 'google_uid_101',
        status: 'active',
        memberStatus: 'approved',
        expiryDate: '2099-12-31',
      },
      nowIsoDate: '2026-11-24',
    }),
    false
  );
  assert.equal(
    hasApprovedMembershipAccess({
      role: 'member',
      membershipStatus: 'approved',
      memberStatus: 'approved',
    }),
    true
  );

  // 6. Registered users search & membership status filter
  const usersList = [
    newUserPayload,
    {
      ...newUserPayload,
      uid: 'google_uid_102',
      displayName: 'সালমা খাতুন',
      email: 'salma@gmail.com',
      accountRole: 'member' as const,
      membershipStatus: 'approved' as const,
      memberIdCode: 'SAUDAS-2026-075',
      registeredAt: '2026-11-24T04:00:00.000Z',
    },
  ];
  assert.equal(filterRegisteredUsers(usersList, '', 'all').length, 2);
  assert.equal(filterRegisteredUsers(usersList, '', 'not_a_member').length, 1);
  assert.equal(filterRegisteredUsers(usersList, 'salma', 'approved')[0].uid, 'google_uid_102');
});

import {
  canLinkUserToMember,
  encodeEmailClaimKey,
  filterMembersWithRegistrationStatus,
  findSafeAutoMatchMemberForGoogleUser,
  getCentralMembershipStatusLabelBn,
  getMemberRegistrationStatusLabelBn,
  resolveCentralMembershipState,
  resolveCrossReferencedRegisteredUsers,
  resolveMemberRegistrationMap,
} from './logic';
import type { MemberDirectoryPrivateRecord, RegisteredUserAccount } from '../types';

const makeMember = (overrides: Partial<Member> = {}): Member => ({
  id: 'mem_10',
  serialNo: 10,
  memberIdCode: 'SAUDAS-2026-010',
  name: 'করিম উদ্দিন',
  designation: 'সাধারণ সদস্য',
  committeeType: 'general',
  bloodGroup: 'O+',
  photo: '',
  area: 'যশোর',
  profession: 'শিক্ষক',
  publicContactConsent: false,
  status: 'approved',
  role: 'member',
  joinedDate: '2026-01-01',
  isAvailableForBlood: true,
  ...overrides,
});

const makeUserAcc = (overrides: Partial<RegisteredUserAccount> = {}): RegisteredUserAccount => ({
  uid: 'uid_user_1',
  displayName: 'করিম উদ্দিন',
  email: 'karim@example.com',
  photoURL: 'https://example.com/p.jpg',
  providerId: 'google.com',
  accountRole: 'registered_user',
  accountStatus: 'active',
  membershipStatus: 'not_a_member',
  registeredAt: '2026-11-24T05:00:00.000Z',
  lastLoginAt: '2026-11-24T05:00:00.000Z',
  ...overrides,
});

test('CENTRAL MEMBERSHIP RESOLVER: Loading gate prevents premature non-member status & authoritative Member Record overrides stale users flag', () => {
  // 1. Loading gate: while snapshots are settling, loading=true and NEVER resolves as registered_user
  const loadingState = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: false,
    firebaseUser: { uid: 'uid_user_1', email: 'karim@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ membershipStatus: 'not_a_member' }),
    members: [],
    memberApplications: [],
  });
  assert.equal(loadingState.loading, true);
  assert.notEqual(loadingState.status, 'registered_user');

  // 2. Contradiction fix: stale users doc says not_a_member, but linked members_public doc is approved -> MUST resolve approved_member
  const resolvedApproved = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_user_1', email: 'karim@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ membershipStatus: 'not_a_member' }),
    members: [makeMember({ id: 'mem_10', uid: 'uid_user_1', status: 'approved' })],
    memberApplications: [],
  });
  assert.equal(resolvedApproved.loading, false);
  assert.equal(resolvedApproved.status, 'approved_member');
  assert.equal(resolvedApproved.isApprovedMember, true);
  assert.equal(resolvedApproved.effectiveRole, 'member');
  assert.equal(resolvedApproved.linkedMember?.id, 'mem_10');

  // 3. Pending application -> pending_member
  const resolvedPending = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_user_2', email: 'p@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: { uid: 'uid_user_2', status: 'pending', role: 'pending' },
    ownUserAccount: makeUserAcc({ uid: 'uid_user_2', membershipStatus: 'pending' }),
    members: [],
    memberApplications: [
      {
        id: 'app_1',
        applicantUid: 'uid_user_2',
        fullName: 'অপেক্ষমাণ আবেদনকারী',
        photo: '',
        phone: '01700000000',
        address: 'যশোর',
        area: 'যশোর',
        bloodGroup: 'A+',
        profession: 'ছাত্র',
        joinReason: 'মানবসেবায় অংশ নিতে চাই',
        agreedRules: true,
        status: 'pending',
        createdAt: '2026-11-24T05:10:00.000Z',
      },
    ],
  });
  assert.equal(resolvedPending.status, 'pending_member');
  assert.equal(resolvedPending.isApprovedMember, false);

  // 4. Suspended member -> suspended_member
  const resolvedSuspended = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_user_3', email: 's@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ uid: 'uid_user_3', membershipStatus: 'approved' }),
    members: [makeMember({ id: 'mem_11', uid: 'uid_user_3', status: 'suspended' })],
    memberApplications: [],
  });
  assert.equal(resolvedSuspended.status, 'suspended_member');
  assert.equal(resolvedSuspended.isApprovedMember, false);

  // 5. Rejected applicant -> rejected_member
  const resolvedRejected = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_user_4', email: 'r@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: { uid: 'uid_user_4', status: 'rejected', role: 'rejected' },
    ownUserAccount: makeUserAcc({ uid: 'uid_user_4', membershipStatus: 'rejected' }),
    members: [],
    memberApplications: [],
  });
  assert.equal(resolvedRejected.status, 'rejected_member');
  assert.equal(resolvedRejected.isApprovedMember, false);

  // 6. Plain registered Google user without member link or application -> registered_user
  const resolvedRegistered = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_user_5', email: 'g@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ uid: 'uid_user_5', membershipStatus: 'not_a_member' }),
    members: [],
    memberApplications: [],
  });
  assert.equal(resolvedRegistered.status, 'registered_user');
  assert.equal(getCentralMembershipStatusLabelBn(resolvedRegistered.status), 'নিবন্ধিত ব্যবহারকারী (সদস্য নন)');
});

test('SAFE GOOGLE AUTO-MATCH: Strict emailVerified + unique unlinked match ONLY; rejects duplicates, unverified, name/phone', () => {
  const m1 = makeMember({ id: 'mem_1', memberIdCode: 'SAUDAS-2026-001', name: 'রহিম', phone: '01711111111' });
  const m2 = makeMember({ id: 'mem_2', memberIdCode: 'SAUDAS-2026-002', name: 'সেলিম', phone: '01822222222' });
  const dirPriv: Record<string, MemberDirectoryPrivateRecord> = {
    mem_1: { memberId: 'mem_1', memberIdCode: 'SAUDAS-2026-001', email: 'Rahim@Example.com', emailLower: 'rahim@example.com' },
    mem_2: { memberId: 'mem_2', memberIdCode: 'SAUDAS-2026-002', email: 'dup@example.com', emailLower: 'dup@example.com' },
  };

  // Unverified email MUST fail
  assert.deepEqual(
    findSafeAutoMatchMemberForGoogleUser({
      email: 'rahim@example.com',
      emailVerified: false,
      members: [m1, m2],
      directoryPrivateMap: dirPriv,
    }),
    { matched: false, reason: 'unverified_email' }
  );

  // Verified unique case-insensitive email MUST succeed
  const ok = findSafeAutoMatchMemberForGoogleUser({
    email: 'RAHIM@example.com',
    emailVerified: true,
    uid: 'uid_rahim',
    members: [m1, m2],
    directoryPrivateMap: dirPriv,
  });
  assert.equal(ok.matched, true);
  if (ok.matched) assert.equal(ok.member.id, 'mem_1');

  // Duplicate emails MUST NEVER auto-link
  const m3 = makeMember({ id: 'mem_3', memberIdCode: 'SAUDAS-2026-003' });
  const dupDir = {
    ...dirPriv,
    mem_3: { memberId: 'mem_3', memberIdCode: 'SAUDAS-2026-003', email: 'dup@example.com', emailLower: 'dup@example.com' },
  };
  assert.deepEqual(
    findSafeAutoMatchMemberForGoogleUser({
      email: 'dup@example.com',
      emailVerified: true,
      members: [m1, m2, m3],
      directoryPrivateMap: dupDir,
    }),
    { matched: false, reason: 'duplicate_email' }
  );

  // Name/phone similarity without matching email MUST NOT match
  assert.deepEqual(
    findSafeAutoMatchMemberForGoogleUser({
      email: 'other@example.com',
      emailVerified: true,
      members: [m1, m2],
      directoryPrivateMap: dirPriv,
    }),
    { matched: false, reason: 'not_found' }
  );

  // Deterministic email key generation
  const k1 = encodeEmailClaimKey('Test@Example.COM ');
  const k2 = encodeEmailClaimKey('test@example.com');
  assert.equal(k1, k2);
  assert.match(k1, /^[a-zA-Z0-9_-]{1,128}$/);
});

test('ADMIN LINKING & REGISTRATION STATUS: Enforces 1 UID <-> 1 Member, preserves unlinked org members, detects conflicts & cross-references users', () => {
  const unlinkedExisting = makeMember({ id: 'mem_74_unlinked', memberIdCode: 'SAUDAS-2026-005', uid: undefined });
  const linkedOk = makeMember({ id: 'mem_linked', memberIdCode: 'SAUDAS-2026-006', uid: 'uid_ok' });
  const conflictA = makeMember({ id: 'mem_ca', memberIdCode: 'SAUDAS-2026-007', uid: 'uid_dup' });
  const conflictB = makeMember({ id: 'mem_cb', memberIdCode: 'SAUDAS-2026-008', uid: 'uid_dup' });
  const needsVerifyMember = makeMember({ id: 'mem_nv', memberIdCode: 'SAUDAS-2026-009', uid: undefined });

  const users: RegisteredUserAccount[] = [
    makeUserAcc({
      uid: 'uid_ok',
      displayName: 'সঠিক সদস্য',
      email: 'ok@example.com',
      accountRole: 'member',
      membershipStatus: 'approved',
      memberId: 'mem_linked',
      memberIdCode: 'SAUDAS-2026-006',
    }),
    makeUserAcc({
      uid: 'uid_dup',
      displayName: 'ডুপ্লিকেট অ্যাকাউন্ট',
      email: 'dup_user@example.com',
      accountRole: 'registered_user',
      membershipStatus: 'not_a_member',
    }),
    makeUserAcc({
      uid: 'uid_nv',
      displayName: 'যাচাই অপেক্ষমাণ',
      email: 'nv@example.com',
    }),
  ];

  const dirPriv: Record<string, MemberDirectoryPrivateRecord> = {
    mem_nv: { memberId: 'mem_nv', memberIdCode: 'SAUDAS-2026-009', email: 'nv@example.com', emailLower: 'nv@example.com' },
  };

  const regMap = resolveMemberRegistrationMap({
    members: [unlinkedExisting, linkedOk, conflictA, conflictB, needsVerifyMember],
    registeredUsers: users,
    privateMembers: { uid_ok: { uid: 'uid_ok', status: 'approved' } },
    directoryPrivateMap: dirPriv,
  });

  // Unlinked existing member stays approved org member with unregistered status ("রেজিস্ট্রেশন করেনি")
  assert.equal(unlinkedExisting.status, 'approved');
  assert.equal(regMap[unlinkedExisting.id].registrationStatus, 'unregistered');
  assert.equal(getMemberRegistrationStatusLabelBn('unregistered'), 'রেজিস্ট্রেশন করেনি');

  // Linked member shows linked ("অ্যাকাউন্ট সংযুক্ত") with email
  assert.equal(regMap[linkedOk.id].registrationStatus, 'linked');
  assert.equal(regMap[linkedOk.id].linkedUser?.email, 'ok@example.com');

  // Duplicate UID shows link_conflict ("অ্যাকাউন্ট সংযোগে সমস্যা")
  assert.equal(regMap[conflictA.id].registrationStatus, 'link_conflict');
  assert.equal(regMap[conflictB.id].registrationStatus, 'link_conflict');

  // Matching registered user without UID link shows needs_verification ("অ্যাকাউন্ট যাচাই প্রয়োজন")
  assert.equal(regMap[needsVerifyMember.id].registrationStatus, 'needs_verification');

  // 1 UID <-> 1 Member guard prevents linking uid_ok to unlinkedExisting
  const linkGuard = canLinkUserToMember({
    uid: 'uid_ok',
    targetMemberId: unlinkedExisting.id,
    members: [unlinkedExisting, linkedOk],
  });
  assert.equal(linkGuard.allowed, false);
  assert.equal(linkGuard.conflictingMember?.id, linkedOk.id);

  // Registration status filter
  assert.equal(
    filterMembersWithRegistrationStatus({
      members: [unlinkedExisting, linkedOk, conflictA, conflictB, needsVerifyMember],
      registrationMap: regMap,
      search: '',
      statusFilter: 'all',
      registrationFilter: 'unregistered',
    }).length,
    1
  );

  // Cross-reference registered users corrects stale membershipStatus when linked to approved member
  const crossRef = resolveCrossReferencedRegisteredUsers(users, [linkedOk, conflictA]);
  const dupCross = crossRef.find((u) => u.uid === 'uid_dup');
  assert.equal(dupCross?.effectiveMembershipStatus, 'approved');
  assert.equal(dupCross?.hasSyncMismatch, true);
});

import {
  buildAssistanceApplicationIdCode,
  buildUnifiedMyApplications,
  canUserProposeEvent,
  canUserSubmitAssistance,
  canUserSubmitBloodRequest,
  filterVisibleActionsForApplicant,
  getAssistanceCategoryLabelBn,
  getEventProposalStatusLabelBn,
  partitionHomepageEvents,
} from './logic';
import type { ApplicationActionItem, AssistanceApplication, EventProgram } from '../types';

test('HUMANITARIAN & BLOOD WORKFLOW: Registered users & members allowed; Event proposals strictly approved members only; Strict owner isolation', () => {
  // 1. Access control matrix
  assert.equal(canUserSubmitAssistance(false), false);
  assert.equal(canUserSubmitAssistance(true), true);
  assert.equal(canUserSubmitBloodRequest(false), false);
  assert.equal(canUserSubmitBloodRequest(true), true);

  assert.equal(canUserProposeEvent({ isSignedIn: false, isApprovedMember: false }), false);
  assert.equal(canUserProposeEvent({ isSignedIn: true, isApprovedMember: false }), false);
  assert.equal(canUserProposeEvent({ isSignedIn: true, isApprovedMember: true }), true);

  // 2. Permanent Help Application ID & Category labels
  assert.equal(buildAssistanceApplicationIdCode('2026-11-25', '123456'), 'HLP-2026-123456');
  assert.equal(getAssistanceCategoryLabelBn('other'), 'অন্যান্য মানবিক সহায়তা');
  assert.equal(getEventProposalStatusLabelBn('pending_review'), 'পর্যালোচনা অপেক্ষমাণ');
  assert.equal(getEventProposalStatusLabelBn('approved_scheduled'), 'অনুমোদিত ও আসন্ন');

  // 3. Unified "My Applications" strictly isolates viewerUid and orders newest first with sequential serial numbers
  const apps: AssistanceApplication[] = [
    {
      id: 'app_1',
      applicationId: 'HLP-2026-100001',
      applicantUid: 'user_1',
      applicantName: 'রফিক ইসলাম',
      contactPhone: '01711111111',
      address: 'যশোর',
      category: 'medical',
      description: 'চিকিৎসা সহায়তা প্রয়োজন',
      status: 'under_review',
      reviewerNotes: 'কাগজপত্র যাচাই চলছে',
      createdAt: '2026-11-24T10:00:00Z',
    },
    {
      id: 'app_other',
      applicationId: 'HLP-2026-999999',
      applicantUid: 'user_2',
      applicantName: 'অন্য ব্যবহারকারী',
      contactPhone: '01722222222',
      address: 'ঢাকা',
      category: 'food',
      description: 'অন্য ব্যক্তির গোপনীয় আবেদন',
      status: 'submitted',
      createdAt: '2026-11-25T12:00:00Z',
    },
  ];

  const reqs: BloodRequest[] = [
    {
      id: 'bld_1',
      requestIdCode: 'BLD-2026-200001',
      applicationId: 'BLD-2026-200001',
      patientName: 'করিম সাহেব',
      bloodGroup: 'A+',
      unitsNeeded: 2,
      hospital: 'যশোর সদর হাসপাতাল',
      location: 'যশোর',
      contactPerson: 'রফিক',
      contactPhone: '01711111111',
      urgency: 'critical',
      neededDate: '2026-11-25',
      reason: 'অপারেশন',
      postedByUid: 'user_1',
      postedBy: 'রফিক ইসলাম',
      postedAt: '2026-11-25T08:00:00Z',
      status: 'searching_donor',
      adminRemarks: 'রক্তদাতা খোঁজা হচ্ছে',
    },
    {
      id: 'bld_other',
      requestIdCode: 'BLD-2026-999998',
      patientName: 'গোপন রোগী',
      bloodGroup: 'B+',
      unitsNeeded: 1,
      hospital: 'ঢাকা',
      location: 'ঢাকা',
      contactPerson: 'B',
      contactPhone: '01733333333',
      urgency: 'normal',
      neededDate: '2026-11-25',
      reason: 'চিকিৎসা',
      postedByUid: 'user_2',
      postedBy: 'B',
      postedAt: '2026-11-25T15:00:00Z',
      status: 'pending',
    },
  ];

  const unifiedAll = buildUnifiedMyApplications({
    assistanceApplications: apps,
    bloodRequests: reqs,
    viewerUid: 'user_1',
    filterType: 'all',
  });
  assert.equal(unifiedAll.length, 2);
  // Newest first (bld_1 2026-11-25 before app_1 2026-11-24)
  assert.equal(unifiedAll[0].id, 'bld_1');
  assert.equal(unifiedAll[0].serialNumber, 1);
  assert.equal(unifiedAll[0].applicationId, 'BLD-2026-200001');
  assert.equal(unifiedAll[1].id, 'app_1');
  assert.equal(unifiedAll[1].serialNumber, 2);
  assert.equal(unifiedAll[1].applicationId, 'HLP-2026-100001');
  assert.equal(unifiedAll.some((r) => r.id === 'app_other' || r.id === 'bld_other'), false);

  assert.equal(
    buildUnifiedMyApplications({
      assistanceApplications: apps,
      bloodRequests: reqs,
      viewerUid: 'user_1',
      filterType: 'humanitarian',
    }).length,
    1
  );
  assert.equal(
    buildUnifiedMyApplications({
      assistanceApplications: apps,
      bloodRequests: reqs,
      viewerUid: null,
      filterType: 'all',
    }).length,
    0
  );

  // 4. Action timeline filtering ensures chronological order & owner isolation
  const actions: ApplicationActionItem[] = [
    {
      id: 'act_2',
      applicationDocId: 'app_1',
      applicationId: 'HLP-2026-100001',
      applicationType: 'humanitarian',
      applicantUid: 'user_1',
      status: 'under_review',
      actionTitle: 'অ্যাডমিন আবেদনটি পর্যালোচনা করেছেন',
      publicComment: 'যাচাই চলছে',
      actorUid: 'admin_1',
      actorName: 'সুপার অ্যাডমিন',
      actorType: 'admin',
      createdAt: '2026-11-24T12:00:00Z',
    },
    {
      id: 'act_1',
      applicationDocId: 'app_1',
      applicationId: 'HLP-2026-100001',
      applicationType: 'humanitarian',
      applicantUid: 'user_1',
      status: 'submitted',
      actionTitle: 'আবেদন জমা হয়েছে',
      actorUid: 'user_1',
      actorName: 'রফিক',
      actorType: 'applicant',
      createdAt: '2026-11-24T10:00:00Z',
    },
    {
      id: 'act_other',
      applicationDocId: 'app_other',
      applicationId: 'HLP-2026-999999',
      applicationType: 'humanitarian',
      applicantUid: 'user_2',
      status: 'submitted',
      actionTitle: 'অন্যের ধাপ',
      actorUid: 'user_2',
      actorName: 'B',
      actorType: 'applicant',
      createdAt: '2026-11-25T10:00:00Z',
    },
  ];
  const timeline = filterVisibleActionsForApplicant(actions, 'user_1', 'app_1');
  assert.deepEqual(
    timeline.map((t) => t.id),
    ['act_1', 'act_2']
  );

  // 5. Homepage events strictly partition published=true into upcoming vs completed
  const events: EventProgram[] = [
    {
      id: 'e1',
      title: 'আসন্ন শীতবস্ত্র',
      description: 'বিস্তারিত',
      date: '2026-12-10',
      time: 'সকাল ১০টা',
      location: 'যশোর',
      category: 'relief',
      bannerImage: '',
      organizer: 'সাউদাস',
      status: 'upcoming',
      published: true,
      postedBy: 'অ্যাডমিন',
    },
    {
      id: 'e2',
      title: 'সম্পন্ন ক্যাম্প',
      description: 'বিস্তারিত',
      date: '2026-10-05',
      time: 'সকাল ৯টা',
      location: 'মনিরামপুর',
      category: 'medical',
      bannerImage: '',
      organizer: 'সাউদাস',
      status: 'completed',
      published: true,
      postedBy: 'অ্যাডমিন',
    },
    {
      id: 'e3',
      title: 'অপ্রকাশিত প্রস্তাব',
      description: 'বিস্তারিত',
      date: '2026-12-15',
      time: 'বিকাল ৩টা',
      location: 'যশোর',
      category: 'education',
      bannerImage: '',
      organizer: 'অ্যাডমিন',
      status: 'upcoming',
      published: false,
      postedBy: 'অ্যাডমিন',
    },
  ];
  const partitioned = partitionHomepageEvents(events);
  assert.deepEqual(
    partitioned.upcoming.map((e) => e.id),
    ['e1']
  );
  assert.deepEqual(
    partitioned.completed.map((e) => e.id),
    ['e2']
  );

  // 6. Notification route resolution links assistance & blood_request notifications directly to details view
  assert.equal(
    resolveNotificationTargetRoute({ type: 'assistance', relatedId: 'app_1' }),
    '/my-applications/humanitarian/app_1'
  );
  assert.equal(
    resolveNotificationTargetRoute({ type: 'blood_request', relatedId: 'bld_1' }),
    '/my-applications/blood/bld_1'
  );
});

import {
  buildSyncedIdCardPatch,
  extractVerificationTokenFromInput,
  getVisibleVerificationPhone,
  resolveIdCardVerificationValidityStatus,
} from './logic';

test('QR ID CARD VERIFICATION SYSTEM: Enforces 5 states, consent-gated phone, URL/query extraction, and live sync patch', () => {
  // 1. Valid & Active
  assert.equal(
    evaluateIdCardValidity(
      {
        validityStatus: 'valid',
        cardStatus: 'active',
        memberStatus: 'approved',
        expiryDate: '2099-12-31',
      },
      '2026-11-25'
    ),
    'valid'
  );

  // 2. Expired (via date OR explicit card/validity status)
  assert.equal(
    evaluateIdCardValidity(
      {
        validityStatus: 'valid',
        cardStatus: 'active',
        memberStatus: 'approved',
        expiryDate: '2025-12-31',
      },
      '2026-11-25'
    ),
    'expired'
  );
  assert.equal(
    evaluateIdCardValidity(
      {
        validityStatus: 'expired',
        cardStatus: 'expired',
        memberStatus: 'approved',
        expiryDate: '2099-12-31',
      },
      '2026-11-25'
    ),
    'expired'
  );

  // 3. Suspended (member suspended OR card suspended)
  assert.equal(
    evaluateIdCardValidity(
      {
        validityStatus: 'valid',
        cardStatus: 'suspended',
        memberStatus: 'approved',
        expiryDate: '2099-12-31',
      },
      '2026-11-25'
    ),
    'suspended'
  );
  assert.equal(
    evaluateIdCardValidity(
      {
        validityStatus: 'suspended',
        cardStatus: 'active',
        memberStatus: 'suspended',
        expiryDate: '2099-12-31',
      },
      '2026-11-25'
    ),
    'suspended'
  );

  // 4. Revoked (card revoked, member banned, or reissued old token marked revoked)
  assert.equal(
    evaluateIdCardValidity(
      {
        validityStatus: 'revoked',
        cardStatus: 'revoked',
        memberStatus: 'approved',
        expiryDate: '2099-12-31',
      },
      '2026-11-25'
    ),
    'revoked'
  );
  assert.equal(
    evaluateIdCardValidity(
      {
        validityStatus: 'valid',
        cardStatus: 'active',
        memberStatus: 'banned',
        expiryDate: '2099-12-31',
      },
      '2026-11-25'
    ),
    'revoked'
  );

  // 5. Invalid (null, malformed, tampered status)
  assert.equal(evaluateIdCardValidity(null, '2026-11-25'), 'invalid');
  assert.equal(
    evaluateIdCardValidity(
      {
        validityStatus: 'invalid',
        expiryDate: '2099-12-31',
      },
      '2026-11-25'
    ),
    'invalid'
  );

  // 6. Server-side validity derivation helper
  assert.equal(
    resolveIdCardVerificationValidityStatus({
      cardStatus: 'active',
      memberStatus: 'approved',
      expiryDate: '2099-12-31',
      nowIsoDate: '2026-11-25',
    }),
    'valid'
  );
  assert.equal(
    resolveIdCardVerificationValidityStatus({
      cardStatus: 'active',
      memberStatus: 'suspended',
      expiryDate: '2099-12-31',
      nowIsoDate: '2026-11-25',
    }),
    'suspended'
  );
  assert.equal(
    resolveIdCardVerificationValidityStatus({
      cardStatus: 'revoked',
      memberStatus: 'approved',
      expiryDate: '2099-12-31',
      nowIsoDate: '2026-11-25',
    }),
    'revoked'
  );
  assert.equal(
    resolveIdCardVerificationValidityStatus({
      cardStatus: 'active',
      memberStatus: 'approved',
      expiryDate: '2025-01-01',
      nowIsoDate: '2026-11-25',
    }),
    'expired'
  );

  // 7. Strict 3-condition phone visibility & WhatsApp gate for verification cards
  assert.equal(
    getVisibleVerificationPhone({
      publicContactConsent: false,
      phoneVisibilityApproved: true,
      publicPhone: '01711111111',
    }),
    ''
  );
  assert.equal(
    getVisibleVerificationPhone({
      publicContactConsent: true,
      phoneVisibilityApproved: false,
      publicPhone: '01711111111',
    }),
    ''
  );
  assert.equal(
    getVisibleVerificationPhone({
      publicContactConsent: true,
      phoneVisibilityApproved: true,
      publicPhone: ' 01711111111 ',
    }),
    '01711111111'
  );
  assert.equal(
    getVisibleVerificationWhatsAppUrl({
      publicContactConsent: true,
      phoneVisibilityApproved: true,
      whatsappConsent: false,
      whatsappEnabled: true,
      publicPhone: '01711111111',
    }),
    ''
  );
  assert.equal(
    getVisibleVerificationWhatsAppUrl({
      publicContactConsent: true,
      phoneVisibilityApproved: true,
      whatsappConsent: true,
      whatsappEnabled: true,
      publicPhone: '01711111111',
    }),
    'https://wa.me/8801711111111'
  );

  // 8. QR token extractor handles raw token, path URL, and query param URL
  const tk = 'saudas_tk_0123456789abcdef0123456789abcdef';
  assert.equal(extractVerificationTokenFromInput(tk), tk);
  assert.equal(extractVerificationTokenFromInput(`https://saudas.org/verify-card/${tk}`), tk);
  assert.equal(extractVerificationTokenFromInput(`https://saudas.org/verify-card?token=${tk}`), tk);
  assert.equal(extractVerificationTokenFromInput(`/verify-card/${tk}?source=qr`), tk);

  // 9. Live sync helper propagates photo + consent + admin phone approval + WhatsApp + area
  const syncedPatch = buildSyncedIdCardPatch({
    member: {
      name: 'নতুন নাম',
      designation: 'সম্পাদক',
      area: 'ঝিকরগাছা, যশোর',
      phone: '01712345678',
      publicContactConsent: true,
      phoneVisibilityConsent: true,
      phoneVisibilityApproved: true,
      whatsappConsent: true,
      whatsappEnabled: true,
      photo: 'https://cdn.example.com/avatar.jpg',
    },
    photoUpdatedAt: '1700000001',
  });
  assert.equal(syncedPatch.fullName, 'নতুন নাম');
  assert.equal(syncedPatch.designation, 'সম্পাদক');
  assert.equal(syncedPatch.area, 'ঝিকরগাছা, যশোর');
  assert.equal(syncedPatch.publicContactConsent, true);
  assert.equal(syncedPatch.phoneVisibilityApproved, true);
  assert.equal(syncedPatch.whatsappEnabled, true);
  assert.equal(syncedPatch.photoUpdatedAt, '1700000001');
});

test('3-tier cache policy classifies server-first, public-ttl, and user-scoped collections accurately', () => {
  assert.equal(CACHE_POLICY_REGISTRY.blood_requests.tier, 'server-first');
  assert.equal(CACHE_POLICY_REGISTRY.notifications.tier, 'server-first');
  assert.equal(CACHE_POLICY_REGISTRY.audit_logs.tier, 'server-first');

  assert.equal(CACHE_POLICY_REGISTRY.members.tier, 'public-ttl');
  assert.equal(CACHE_POLICY_REGISTRY.events.tier, 'public-ttl');
  assert.equal(CACHE_POLICY_REGISTRY.settings.tier, 'public-ttl');

  assert.equal(CACHE_POLICY_REGISTRY.donations.tier, 'user-scoped');
  assert.equal(CACHE_POLICY_REGISTRY.members_private.tier, 'user-scoped');
});

test('resolveFreshModuleData prevents stale cache or hardcoded seed flash during loading', () => {
  const seedFallback = [{ id: 'seed-1' }];
  const offlineCached = [{ id: 'old-cache-1' }];

  // While loading online: MUST return mode='loading' and data=null even if cache/seed exist
  const loadingState = resolveFreshModuleData({
    serverData: null,
    offlineCacheData: offlineCached,
    offlineCachedAt: 1000,
    isOfflineOrUnreachable: false,
    allowOfflineFallback: true,
    isLoading: true,
    seedFallbackData: seedFallback,
  });
  assert.equal(loadingState.mode, 'loading');
  assert.equal(loadingState.data, null);
  assert.equal(loadingState.isOfflineCached, false);

  // Live server data arrives: ALWAYS wins and marks isOfflineCached=false
  const liveState = resolveFreshModuleData({
    serverData: [{ id: 'live-1' }],
    offlineCacheData: offlineCached,
    offlineCachedAt: 1000,
    isOfflineOrUnreachable: false,
    allowOfflineFallback: true,
    isLoading: false,
    seedFallbackData: seedFallback,
  });
  assert.equal(liveState.mode, 'live');
  assert.deepEqual(liveState.data, [{ id: 'live-1' }]);
  assert.equal(liveState.isOfflineCached, false);

  // Genuinely offline/unreachable + allowed offline fallback: surfaces offline cache with flag
  const offlineState = resolveFreshModuleData({
    serverData: null,
    offlineCacheData: offlineCached,
    offlineCachedAt: 123456,
    isOfflineOrUnreachable: true,
    allowOfflineFallback: true,
    isLoading: false,
    seedFallbackData: seedFallback,
  });
  assert.equal(offlineState.mode, 'offline_cache');
  assert.deepEqual(offlineState.data, offlineCached);
  assert.equal(offlineState.isOfflineCached, true);
  assert.equal(offlineState.cachedAt, 123456);

  // Live empty collection falls back cleanly to seedFallbackData
  const emptySeedState = resolveFreshModuleData({
    serverData: [],
    offlineCacheData: null,
    isOfflineOrUnreachable: false,
    allowOfflineFallback: true,
    isLoading: false,
    seedFallbackData: seedFallback,
  });
  assert.equal(emptySeedState.mode, 'empty_seed');
  assert.deepEqual(emptySeedState.data, seedFallback);
});

test('user-scoped cache enforces UID isolation, TTL expiry, and logout key purging', () => {
  const now = 1_700_000_000_000;
  const userAKey = buildUserScopedCacheKey('uid_A', 'donations');
  assert.equal(userAKey.startsWith('saudas_usr_v2_'), true);

  const validForA = {
    key: userAKey,
    uid: 'uid_A',
    tier: 'user-scoped' as const,
    cachedAt: now - 5_000,
    ttlMs: 30_000,
    data: [{ id: 'd1' }],
  };

  assert.equal(isValidUserScopedCacheEntry(validForA, 'uid_A', now), true);
  assert.equal(isValidUserScopedCacheEntry(validForA, 'uid_B', now), false);
  assert.equal(isValidUserScopedCacheEntry(validForA, null, now), false);
  assert.equal(isValidUserScopedCacheEntry(validForA, 'uid_A', now + 60_000), false);

  assert.equal(shouldPurgeUserCacheKey(userAKey), true);
  assert.equal(shouldPurgeUserCacheKey(userAKey, 'uid_A'), true);
  assert.equal(shouldPurgeUserCacheKey(userAKey, 'uid_B'), false);
  assert.equal(shouldPurgeUserCacheKey('saudas_pub_offline_v2_settings'), false);
});

test('sanitizeCachePayloadForStorage strips secrets, tokens, and passwords recursively', () => {
  const dirty = {
    name: 'রহিম',
    password: 'secret-password',
    accessToken: 'abc.def.ghi',
    nested: {
      idToken: 'tok-123',
      apiKey: 'AIzaTest',
      phone: '01711111111',
    },
    items: [{ secret: 'x', title: 'ইভেন্ট' }],
  };
  const clean = sanitizeCachePayloadForStorage(dirty) as Record<string, unknown>;
  assert.equal(clean.name, 'রহিম');
  assert.equal('password' in clean, false);
  assert.equal('accessToken' in clean, false);
  const nested = clean.nested as Record<string, unknown>;
  assert.equal('idToken' in nested, false);
  assert.equal('apiKey' in nested, false);
  assert.equal(nested.phone, '01711111111');
  const items = clean.items as Array<Record<string, unknown>>;
  assert.equal('secret' in items[0], false);
  assert.equal(items[0].title, 'ইভেন্ট');
});

test('targeted invalidation and retry guard protect quota and ensure cache consistency', () => {
  const memberTargets = getInvalidationTargets('member_admin_update');
  assert.equal(memberTargets.includes('members'), true);
  assert.equal(memberTargets.includes('member_id_cards'), true);
  assert.equal(memberTargets.includes('users'), true);

  const bloodTargets = getInvalidationTargets('blood_request_update');
  assert.equal(bloodTargets.includes('blood_requests'), true);
  assert.equal(bloodTargets.includes('notifications'), true);

  assert.equal(shouldAllowAutoRetry('quota_exceeded', 0), false);
  assert.equal(shouldAllowAutoRetry('permission', 0), false);
  assert.equal(shouldAllowAutoRetry('auth_expired', 0), false);
  assert.equal(shouldAllowAutoRetry('config', 0), false);
  assert.equal(shouldAllowAutoRetry('offline', 0), true);
  assert.equal(shouldAllowAutoRetry('server_error', 0), true);
  assert.equal(shouldAllowAutoRetry('timeout', 1), true);
  assert.equal(shouldAllowAutoRetry('timeout', 2, 2), false);
});

test('mergeCursorPageItems deduplicates cursor pages and getRequiredModulesForRoute scopes listeners', () => {
  const page1 = [
    { id: 'm1', name: 'A' },
    { id: 'm2', name: 'B' },
  ];
  const page2 = [
    { id: 'm2', name: 'B-updated' },
    { id: 'm3', name: 'C' },
  ];
  const merged = mergeCursorPageItems(page1, page2, true);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['m1', 'm2', 'm3']
  );
  const replaced = mergeCursorPageItems(page1, page2, false);
  assert.deepEqual(
    replaced.map((m) => m.id),
    ['m2', 'm3']
  );

  const homeMods = getRequiredModulesForRoute('/', {
    isSignedIn: false,
    isAdmin: false,
    isApprovedMember: false,
  });
  assert.equal(homeMods.has('settings'), true);
  assert.equal(homeMods.has('blood_requests'), true);
  assert.equal(homeMods.has('events'), true);
  assert.equal(homeMods.has('announcements'), true);
  assert.equal(homeMods.has('members'), true);
  assert.equal(homeMods.has('messages'), false);
  assert.equal(homeMods.has('audit_logs'), false);
  assert.equal(homeMods.has('donations'), false);
  assert.equal(homeMods.has('gallery'), true);
  assert.equal(homeMods.has('homepage_banners'), true);
  assert.equal(homeMods.has('payment_accounts'), false);

  const adminBannerMods = getRequiredModulesForRoute('/admin/banners', {
    isSignedIn: true,
    isAdmin: true,
    isApprovedMember: true,
  });
  assert.equal(adminBannerMods.has('homepage_banners'), true);

  const messengerMods = getRequiredModulesForRoute('/messenger', {
    isSignedIn: true,
    isAdmin: false,
    isApprovedMember: true,
  });
  assert.equal(messengerMods.has('messages'), true);

  const auditMods = getRequiredModulesForRoute('/admin/audit-logs', {
    isSignedIn: true,
    isAdmin: true,
    isApprovedMember: true,
  });
  assert.equal(auditMods.has('audit_logs'), true);
});

test('homepage banner slider helpers enforce max 4 active banners, sorting, safe URLs, and object fit/position', () => {
  assert.equal(MAX_ACTIVE_HOMEPAGE_BANNERS, 4);
  assert.equal(DEFAULT_BANNER_DURATION_SECONDS, 5);

  const banners: HomepageBanner[] = [
    {
      id: 'b5',
      title: '৫ম সক্রিয়',
      imageUrl: 'https://example.com/5.webp',
      displayOrder: 5,
      isActive: true,
      displayDuration: 5,
      objectFit: 'cover',
      objectPosition: 'center',
      createdAt: '2026-11-05T00:00:00Z',
    },
    {
      id: 'b_inactive',
      title: 'নিষ্ক্রিয়',
      imageUrl: 'https://example.com/off.webp',
      displayOrder: 0,
      isActive: false,
      displayDuration: 5,
      objectFit: 'cover',
      objectPosition: 'center',
      createdAt: '2026-11-06T00:00:00Z',
    },
    {
      id: 'b_empty_img',
      title: 'ছবি নেই',
      imageUrl: '   ',
      displayOrder: 1,
      isActive: true,
      displayDuration: 5,
      objectFit: 'cover',
      objectPosition: 'center',
      createdAt: '2026-11-06T00:00:00Z',
    },
    {
      id: 'b2_old',
      title: '২য় পুরনো',
      imageUrl: 'https://example.com/2a.webp',
      displayOrder: 2,
      isActive: true,
      displayDuration: 5,
      objectFit: 'cover',
      objectPosition: 'center',
      createdAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'b2_new',
      title: '২য় নতুন',
      imageUrl: 'https://example.com/2b.webp',
      displayOrder: 2,
      isActive: true,
      displayDuration: 6,
      objectFit: 'cover',
      objectPosition: 'center',
      createdAt: '2026-11-04T00:00:00Z',
    },
    {
      id: 'b1',
      title: '১ম',
      imageUrl: 'https://example.com/1.webp',
      displayOrder: 1,
      isActive: true,
      displayDuration: 5,
      objectFit: 'cover',
      objectPosition: 'center',
      createdAt: '2026-11-02T00:00:00Z',
    },
    {
      id: 'b3',
      title: '৩য়',
      imageUrl: 'https://example.com/3.webp',
      displayOrder: 3,
      isActive: true,
      displayDuration: 5,
      objectFit: 'cover',
      objectPosition: 'center',
      createdAt: '2026-11-03T00:00:00Z',
    },
  ];

  const active = resolveActiveHomepageBanners(banners);
  assert.deepEqual(
    active.map((b) => b.id),
    ['b1', 'b2_new', 'b2_old', 'b3']
  );

  // Max 4 active gate
  const blocked = canActivateAnotherBanner(banners, null);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.activeCount, 6);

  // Editing an already-active banner with only 4 total active should be allowed
  const fourOnly = banners.filter((b) => ['b1', 'b2_new', 'b2_old', 'b3', 'b_inactive'].includes(b.id));
  assert.equal(canActivateAnotherBanner(fourOnly, 'b1').allowed, true);
  assert.equal(canActivateAnotherBanner(fourOnly, 'b_inactive').allowed, false);

  // Destination URL safety
  assert.equal(isSafeBannerDestinationUrl(''), true);
  assert.equal(isSafeBannerDestinationUrl('/donate'), true);
  assert.equal(isSafeBannerDestinationUrl('https://saudas.org/events'), true);
  assert.equal(isSafeBannerDestinationUrl('http://localhost:3000/blood'), true);
  assert.equal(isSafeBannerDestinationUrl('//evil.example.com'), false);
  assert.equal(isSafeBannerDestinationUrl('javascript:alert(1)'), false);
  assert.equal(isSafeBannerDestinationUrl('data:text/html,<script>'), false);

  assert.equal(isExternalDestinationUrl('https://saudas.org'), true);
  assert.equal(isExternalDestinationUrl('/donate'), false);

  // Object fit & position classes
  assert.equal(getBannerObjectFitClass('contain'), 'object-contain');
  assert.equal(getBannerObjectFitClass('cover'), 'object-cover');
  assert.equal(getBannerObjectFitClass(undefined), 'object-cover');
  assert.equal(getBannerObjectPositionClass('top'), 'object-top');
  assert.equal(getBannerObjectPositionClass('bottom_right'), 'object-right-bottom');
  assert.equal(getBannerObjectPositionClass('center'), 'object-center');
});

test('media gallery helpers parse safe videos, normalize legacy records, and filter/sort accurately', () => {
  const ytWatch = parseSafeVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(ytWatch.kind, 'youtube');
  assert.equal(ytWatch.youtubeId, 'dQw4w9WgXcQ');
  assert.equal(ytWatch.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');

  const ytShort = parseSafeVideoSource('https://youtu.be/abc123XYZ_-');
  assert.equal(ytShort.kind, 'youtube');
  assert.equal(ytShort.youtubeId, 'abc123XYZ_-');

  const ytShorts = parseSafeVideoSource('https://m.youtube.com/shorts/xyz789_abc');
  assert.equal(ytShorts.kind, 'youtube');
  assert.equal(ytShorts.youtubeId, 'xyz789_abc');

  const mp4 = parseSafeVideoSource('https://cdn.example.com/events/clip.mp4?v=1');
  assert.equal(mp4.kind, 'direct_video');
  assert.equal(mp4.srcUrl, 'https://cdn.example.com/events/clip.mp4?v=1');

  const fbStorage = parseSafeVideoSource(
    'https://firebasestorage.googleapis.com/v0/b/demo/o/gallery_videos%2Fclip?alt=media'
  );
  assert.equal(fbStorage.kind, 'direct_video');

  assert.equal(parseSafeVideoSource('javascript:alert(1)').kind, 'invalid');
  assert.equal(parseSafeVideoSource('ftp://example.com/clip.mp4').kind, 'invalid');
  assert.equal(parseSafeVideoSource('https://example.com/not-a-video.html').kind, 'invalid');

  assert.equal(getGalleryCategoryLabelBn('blood_camp'), 'রক্তদান');
  assert.equal(getGalleryCategoryLabelBn('unknown_cat'), 'কার্যক্রম');

  const items: GalleryItem[] = [
    {
      id: 'g_unpub',
      title: 'অপ্রকাশিত ছবি',
      caption: 'অপ্রকাশিত',
      imageUrl: 'https://example.com/a.jpg',
      category: 'event',
      eventDate: '2026-11-01',
      hasBeneficiaryConsent: true,
      published: false,
      createdAt: '2026-11-01',
    },
    {
      id: 'g_noconsent',
      title: 'সম্মতি নেই',
      caption: 'সম্মতি নেই',
      imageUrl: 'https://example.com/b.jpg',
      category: 'humanitarian',
      eventDate: '2026-11-02',
      hasBeneficiaryConsent: false,
      published: true,
      createdAt: '2026-11-02',
    },
    {
      id: 'g_relief',
      title: 'জরুরি ত্রাণ ছবি',
      caption: 'শীতার্তদের পাশে',
      imageUrl: 'https://example.com/c.jpg',
      category: 'relief',
      eventId: 'evt_1',
      eventDate: '2026-11-03',
      displayOrder: 2,
      isFeatured: false,
      hasBeneficiaryConsent: true,
      published: true,
      createdAt: '2026-11-03',
    },
    {
      id: 'g_yt',
      title: 'ডকুমেন্টারি ভিডিও',
      caption: 'কার্যক্রমের ভিডিও',
      imageUrl: '',
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      category: 'humanitarian',
      eventId: 'evt_1',
      eventDate: '2026-11-04',
      displayOrder: 5,
      isFeatured: true,
      hasBeneficiaryConsent: true,
      published: true,
      isPublished: true,
      createdAt: '2026-11-04',
    },
    {
      id: 'g_blood',
      title: 'রক্তদান ক্যাম্প',
      caption: 'রক্তদান',
      imageUrl: 'https://example.com/d.jpg',
      category: 'blood_camp',
      eventId: 'evt_2',
      eventDate: '2026-11-05',
      displayOrder: 1,
      isFeatured: false,
      hasBeneficiaryConsent: true,
      published: true,
      createdAt: '2026-11-05',
    },
  ];

  const normalizedYt = normalizeGalleryItem(items[3]);
  assert.equal(normalizedYt.mediaType, 'video');
  assert.equal(normalizedYt.thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  const publicAll = filterAndSortGalleryItems(items, { featuredFirst: true });
  assert.deepEqual(
    publicAll.map((i) => i.id),
    ['g_yt', 'g_blood', 'g_relief']
  );

  const humanitarianOnly = filterAndSortGalleryItems(items, {
    category: 'humanitarian',
    featuredFirst: true,
  });
  assert.deepEqual(
    humanitarianOnly.map((i) => i.id),
    ['g_yt', 'g_relief']
  );

  const evt1Images = filterAndSortGalleryItems(items, {
    eventId: 'evt_1',
    mediaType: 'image',
  });
  assert.deepEqual(
    evt1Images.map((i) => i.id),
    ['g_relief']
  );

  const adminWithUnpub = filterAndSortGalleryItems(items, {
    includeUnpublished: true,
    limitCount: 2,
  });
  assert.equal(adminWithUnpub.length, 2);
});

test('PHONE VISIBILITY & WHATSAPP NORMALIZATION: enforces 3-layer gate, E.164 normalization, and phone-change reset', () => {
  // 1. Bengali digits & BD/international normalization
  assert.equal(convertBengaliDigitsToEnglish('০১৭১১-২২৩৩৪৪'), '01711-223344');
  assert.equal(normalizePhoneToInternational('01712-345678'), '+8801712345678');
  assert.equal(normalizePhoneToInternational('8801811223344'), '+8801811223344');
  assert.equal(normalizePhoneToInternational('+880 1911 223 344'), '+8801911223344');
  assert.equal(normalizePhoneToInternational('০১৭২৪-১২০৩৭৬'), '+8801724120376');
  assert.equal(normalizePhoneToInternational('12345'), '');

  assert.equal(buildWhatsAppChatUrl('01724-120376'), 'https://wa.me/8801724120376');
  assert.equal(buildWhatsAppChatUrl('০১৭২৪১২০৩৭৬'), 'https://wa.me/8801724120376');
  assert.equal(buildWhatsAppChatUrl('invalid'), '');

  // 2. Member suspended/banned -> strictly hidden
  const suspended = resolveMemberPhoneVisibilityStatus({
    status: 'suspended',
    phoneNumber: '01711223344',
    phoneVisibilityConsent: true,
    phoneVisibilityApproved: true,
    whatsappConsent: true,
    whatsappEnabled: true,
  });
  assert.equal(suspended.canShowPhone, false);
  assert.equal(suspended.canShowWhatsapp, false);
  assert.equal(suspended.visiblePhone, '');
  assert.equal(suspended.whatsappUrl, '');

  // 3. Consent missing -> strictly hidden even if admin flag is somehow true
  const noConsent = resolveMemberPhoneVisibilityStatus({
    status: 'approved',
    phoneNumber: '01711223344',
    phoneVisibilityConsent: false,
    phoneVisibilityApproved: true,
    whatsappConsent: true,
    whatsappEnabled: true,
  });
  assert.equal(noConsent.status, 'consent_missing');
  assert.equal(noConsent.canShowPhone, false);
  assert.equal(noConsent.canShowWhatsapp, false);

  // 4. Consent given without admin approval -> pending_review & hidden
  const pendingApproval = resolveMemberPhoneVisibilityStatus({
    status: 'approved',
    phoneNumber: '01711223344',
    phoneVisibilityConsent: true,
    phoneVisibilityApproved: false,
    whatsappConsent: true,
    whatsappEnabled: true,
  });
  assert.equal(pendingApproval.status, 'pending_review');
  assert.equal(pendingApproval.canShowPhone, false);
  assert.equal(pendingApproval.canShowWhatsapp, false);
  assert.equal(getPhoneVisibilityStatusLabelBn(pendingApproval.status), 'অ্যাডমিন অনুমোদন অপেক্ষমাণ');

  // 5. Phone approved, WhatsApp consent false or WhatsApp disabled -> phone shown, WhatsApp hidden
  const phoneOnly = resolveMemberPhoneVisibilityStatus({
    status: 'approved',
    phoneNumber: '01711223344',
    phoneVisibilityConsent: true,
    phoneVisibilityApproved: true,
    whatsappConsent: true,
    whatsappEnabled: false,
  });
  assert.equal(phoneOnly.status, 'approved');
  assert.equal(phoneOnly.canShowPhone, true);
  assert.equal(phoneOnly.visiblePhone, '01711223344');
  assert.equal(phoneOnly.canShowWhatsapp, false);
  assert.equal(phoneOnly.whatsappUrl, '');

  // 6. All 3 phone gates + WhatsApp consent + WhatsApp enabled -> phone + wa.me link returned
  const fullContact = resolveMemberPhoneVisibilityStatus({
    status: 'approved',
    phoneNumber: '01711-223344',
    phoneVisibilityConsent: true,
    phoneVisibilityApproved: true,
    whatsappConsent: true,
    whatsappEnabled: true,
  });
  assert.equal(fullContact.canShowPhone, true);
  assert.equal(fullContact.canShowWhatsapp, true);
  assert.equal(fullContact.whatsappUrl, 'https://wa.me/8801711223344');

  // 7. Phone-change detection resets approval when digits change, ignores spacing/format changes
  assert.equal(shouldResetPhoneApprovalOnPhoneChange('01711-223344', '+8801711223344'), false);
  assert.equal(shouldResetPhoneApprovalOnPhoneChange('01711223344', '01799887766'), true);
});

import {
  detectMemberStatusInconsistencies,
  getExpectedCardStatusForMemberStatus,
  getExpectedMembershipStatusForMember,
} from './logic';

test('MEMBER STATUS SYNCHRONIZATION & FALSE SUSPENSION FIX: authoritative members_public overrides stale private/users docs across 6-status lifecycle', () => {
  // 1. False suspension bug fix: members_public is approved, while stale members_private=suspended & users.accountStatus=suspended -> MUST resolve approved_member
  const falseSuspensionCleared = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_member_1', email: 'member1@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: {
      uid: 'uid_member_1',
      status: 'suspended',
      role: 'suspended',
      statusReason: 'পুরোনো স্থগিত নোট',
    },
    ownUserAccount: makeUserAcc({
      uid: 'uid_member_1',
      accountStatus: 'suspended',
      membershipStatus: 'suspended',
      accountRole: 'suspended',
    }),
    members: [makeMember({ id: 'mem_auth_1', uid: 'uid_member_1', status: 'approved', role: 'member' })],
    memberApplications: [],
  });
  assert.equal(falseSuspensionCleared.status, 'approved_member');
  assert.equal(falseSuspensionCleared.isApprovedMember, true);
  assert.equal(falseSuspensionCleared.effectiveRole, 'member');
  assert.equal(falseSuspensionCleared.linkedMember?.id, 'mem_auth_1');
  assert.equal(falseSuspensionCleared.statusReason, undefined);

  // 2. Admin suspends with reason -> suspended_member with reason, loses approved access and admin privileges
  const suspendedWithAdminDoc = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_member_2', email: 'm2@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: {
      uid: 'uid_member_2',
      email: 'm2@example.com',
      adminRole: 'content_admin',
      status: 'active',
    },
    hasActiveAdminAssignment: true,
    ownPrivateDoc: { uid: 'uid_member_2', status: 'suspended', role: 'suspended' },
    ownUserAccount: makeUserAcc({ uid: 'uid_member_2', membershipStatus: 'suspended' }),
    members: [
      makeMember({
        id: 'mem_2',
        uid: 'uid_member_2',
        status: 'suspended',
        statusReason: 'শৃঙ্খলা ভঙ্গের কারণে ৭ দিন স্থগিত',
        statusUpdatedAt: '2026-11-27T01:00:00.000Z',
      }),
    ],
    memberApplications: [],
  });
  assert.equal(suspendedWithAdminDoc.status, 'suspended_member');
  assert.equal(suspendedWithAdminDoc.isApprovedMember, false);
  assert.equal(suspendedWithAdminDoc.isAdmin, false);
  assert.equal(suspendedWithAdminDoc.effectiveRole, 'suspended');
  assert.equal(suspendedWithAdminDoc.statusReason, 'শৃঙ্খলা ভঙ্গের কারণে ৭ দিন স্থগিত');

  // 3. Admin lifts suspension (approved) -> restores approved_member & active admin role and clears reason
  const liftedSuspension = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_member_2', email: 'm2@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: {
      uid: 'uid_member_2',
      email: 'm2@example.com',
      adminRole: 'content_admin',
      status: 'active',
    },
    hasActiveAdminAssignment: true,
    ownPrivateDoc: { uid: 'uid_member_2', status: 'approved', role: 'content_admin' },
    ownUserAccount: makeUserAcc({ uid: 'uid_member_2', membershipStatus: 'approved', accountRole: 'content_admin' }),
    members: [
      makeMember({
        id: 'mem_2',
        uid: 'uid_member_2',
        status: 'approved',
        statusReason: '',
        statusUpdatedAt: '2026-11-27T02:00:00.000Z',
      }),
    ],
    memberApplications: [],
  });
  assert.equal(liftedSuspension.status, 'approved_member');
  assert.equal(liftedSuspension.isApprovedMember, true);
  assert.equal(liftedSuspension.isAdmin, true);
  assert.equal(liftedSuspension.effectiveRole, 'content_admin');
  assert.equal(liftedSuspension.statusReason, undefined);

  // 4. Admin bans member -> banned_member
  const banned = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_member_3', email: 'm3@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ uid: 'uid_member_3' }),
    members: [
      makeMember({
        id: 'mem_3',
        uid: 'uid_member_3',
        status: 'banned',
        statusReason: 'স্থায়ীভাবে সদস্যপদ বাতিল',
      }),
    ],
    memberApplications: [],
  });
  assert.equal(banned.status, 'banned_member');
  assert.equal(banned.effectiveRole, 'banned');
  assert.equal(banned.isApprovedMember, false);
  assert.equal(banned.statusReason, 'স্থায়ীভাবে সদস্যপদ বাতিল');
  assert.equal(getCentralMembershipStatusLabelBn('banned_member'), 'নিষিদ্ধ সদস্য');

  // 5. Admin marks member expired -> expired_member & ID card validity becomes expired
  const expired = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_member_4', email: 'm4@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ uid: 'uid_member_4' }),
    members: [
      makeMember({
        id: 'mem_4',
        uid: 'uid_member_4',
        status: 'expired',
        statusReason: 'বার্ষিক নবায়ন মেয়াদ শেষ',
      }),
    ],
    memberApplications: [],
  });
  assert.equal(expired.status, 'expired_member');
  assert.equal(expired.effectiveRole, 'expired');
  assert.equal(expired.isApprovedMember, false);
  assert.equal(getRoleLabelBn('expired'), 'মেয়াদোত্তীর্ণ');
  assert.equal(
    evaluateIdCardValidity({
      validityStatus: 'valid',
      cardStatus: 'active',
      memberStatus: 'expired',
      expiryDate: '2099-12-31',
    }),
    'expired'
  );
  assert.equal(getExpectedCardStatusForMemberStatus('expired'), 'expired');
  assert.equal(getExpectedCardStatusForMemberStatus('suspended'), 'suspended');
  assert.equal(getExpectedCardStatusForMemberStatus('banned'), 'revoked');
  assert.equal(getExpectedCardStatusForMemberStatus('approved'), 'active');

  // 6. Pending & Rejected application states preserve admin rejection reason
  const rejectedApp = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_rej', email: 'rej@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ uid: 'uid_rej', membershipStatus: 'rejected' }),
    members: [],
    memberApplications: [
      {
        id: 'app_rej',
        applicantUid: 'uid_rej',
        fullName: 'বাতিল আবেদনকারী',
        photo: '',
        phone: '01700000001',
        address: 'যশোর',
        area: 'যশোর',
        bloodGroup: 'B+',
        profession: 'ব্যবসা',
        joinReason: 'সদস্য হতে চাই',
        agreedRules: true,
        status: 'rejected',
        reviewNotes: 'তথ্য অসম্পূর্ণ ছিল',
        createdAt: '2026-11-26T00:00:00Z',
      },
    ],
  });
  assert.equal(rejectedApp.status, 'rejected_member');
  assert.equal(rejectedApp.statusReason, 'তথ্য অসম্পূর্ণ ছিল');

  // 7. Strict UID isolation & UID conflict detection
  const isolatedB = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_B', email: 'b@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ uid: 'uid_B' }),
    members: [makeMember({ id: 'mem_A', uid: 'uid_A', status: 'suspended', statusReason: 'Only A' })],
    memberApplications: [],
  });
  assert.equal(isolatedB.status, 'registered_user');
  assert.equal(isolatedB.linkedMember, null);

  const conflictState = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_dup', email: 'dup@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ uid: 'uid_dup' }),
    members: [
      makeMember({ id: 'mem_d1', uid: 'uid_dup', status: 'approved' }),
      makeMember({ id: 'mem_d2', uid: 'uid_dup', status: 'suspended' }),
    ],
    memberApplications: [],
  });
  assert.equal(conflictState.hasUidConflict, true);
  assert.equal(conflictState.status, 'approved_member');

  // 8. Firestore/Network error safety: never falsely returns suspended_member or banned_member
  const networkErrorState = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    membershipError: 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে',
    firebaseUser: { uid: 'uid_err', email: 'err@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: null,
    members: [],
    memberApplications: [],
  });
  assert.equal(networkErrorState.status, 'registered_user');
  assert.equal(networkErrorState.verificationError, 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে');
  assert.equal(networkErrorState.isApprovedMember, false);

  // 9. Detect member status inconsistencies across members_public, members_private, users, and member_id_cards
  const memMismatched = makeMember({
    id: 'mem_sync_1',
    uid: 'uid_sync_1',
    memberIdCode: 'SAUDAS-2026-088',
    status: 'approved',
  });
  const inconsistencies = detectMemberStatusInconsistencies({
    members: [memMismatched],
    privateMembers: {
      uid_sync_1: {
        uid: 'uid_sync_1',
        status: 'suspended',
        role: 'suspended',
      },
    },
    registeredUsers: [
      makeUserAcc({
        uid: 'uid_sync_1',
        accountStatus: 'suspended',
        membershipStatus: 'suspended',
        accountRole: 'suspended',
        memberId: 'mem_sync_1',
      }),
    ],
    memberIdCards: [
      {
        id: 'card_1',
        cardNumber: 'ID-2026-088',
        memberId: 'mem_sync_1',
        memberIdCode: 'SAUDAS-2026-088',
        uid: 'uid_sync_1',
        fullName: 'সদস্য',
        designation: 'সাধারণ সদস্য',
        bloodGroup: 'O+',
        bloodGroupConsent: true,
        area: 'যশোর',
        phone: '01711111111',
        photo: '',
        joinedDate: '2026-01-01',
        issueDate: '2026-01-01',
        expiryDate: '2099-12-31',
        status: 'suspended',
        memberStatus: 'suspended',
        verificationToken: 'saudas_tk_0123456789abcdef0123456789abcdef',
        reissueCount: 0,
        issuedByUid: 'admin_1',
        createdAt: '2026-01-01',
      },
    ],
  });
  assert.equal(inconsistencies.length, 1);
  assert.equal(inconsistencies[0].authoritativeStatus, 'approved');
  assert.equal(inconsistencies[0].privateStatus, 'suspended');
  assert.equal(inconsistencies[0].userMembershipStatus, 'suspended');
  assert.equal(inconsistencies[0].userAccountStatus, 'suspended');
  assert.equal(inconsistencies[0].cardStatus, 'suspended');
  assert.equal(inconsistencies[0].cardMemberStatus, 'suspended');
  assert.ok(inconsistencies[0].reasonsBn.length >= 4);
  assert.equal(getExpectedMembershipStatusForMember('expired'), 'expired');

  // 10. resolveCrossReferencedRegisteredUsers honors expired/suspended/banned from linkedMember
  const crossExpired = resolveCrossReferencedRegisteredUsers(
    [makeUserAcc({ uid: 'uid_member_4', membershipStatus: 'approved' })],
    [makeMember({ id: 'mem_4', uid: 'uid_member_4', status: 'expired' })]
  );
  assert.equal(crossExpired[0].effectiveMembershipStatus, 'expired');
  assert.equal(crossExpired[0].hasSyncMismatch, true);
});

import {
  computeMemberIntegrityAudit,
  isRetryableVerificationError,
  mapBackendCategoryToVerificationKind,
} from './logic';

test('MEMBERSHIP VERIFICATION PERMISSION FIX: Error classification, retry eligibility, uid_member_links resolution, and 7-field admin integrity audit', () => {
  // 1. Error classification distinguishes not-found and bare unauthenticated from expired token
  assert.equal(classifyErrorCategory({ code: 'not-found' }), 'not_found');
  assert.equal(classifyErrorCategory({ code: 'unauthenticated' }), 'unauthenticated');
  assert.equal(classifyErrorCategory({ code: 'unauthenticated', message: 'token expired' }), 'auth_expired');

  assert.equal(mapBackendCategoryToVerificationKind('permission'), 'permission');
  assert.equal(mapBackendCategoryToVerificationKind('not_found'), 'not_found');
  assert.equal(mapBackendCategoryToVerificationKind('unauthenticated'), 'unauthenticated');
  assert.equal(mapBackendCategoryToVerificationKind('auth_expired'), 'auth');
  assert.equal(mapBackendCategoryToVerificationKind('offline'), 'network');
  assert.equal(mapBackendCategoryToVerificationKind('timeout'), 'database_temporary');

  // Retry eligibility: ONLY transient network / database_temporary / general allow retry
  assert.equal(isRetryableVerificationError('network'), true);
  assert.equal(isRetryableVerificationError('database_temporary'), true);
  assert.equal(isRetryableVerificationError('general'), true);
  assert.equal(isRetryableVerificationError('permission'), false);
  assert.equal(isRetryableVerificationError('auth'), false);
  assert.equal(isRetryableVerificationError('unauthenticated'), false);
  assert.equal(isRetryableVerificationError('not_found'), false);
  assert.equal(isRetryableVerificationError('missing_uid_mapping'), false);
  assert.equal(isRetryableVerificationError('quota'), false);

  assert.equal(shouldAllowAutoRetry('not_found', 0, 2), false);
  assert.equal(shouldAllowAutoRetry('unauthenticated', 0, 2), false);
  assert.equal(shouldAllowAutoRetry('permission', 0, 2), false);
  assert.equal(shouldAllowAutoRetry('server_error', 0, 2), true);

  // 2. Direct uid_member_links + ownLinkedPublicMember verifies member cleanly even when public directory snapshot hasn't returned them
  const directLinkedResolved = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    firebaseUser: { uid: 'uid_direct', email: 'direct@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: { uid: 'uid_direct', status: 'suspended', role: 'suspended', memberId: 'mem_direct' },
    ownUserAccount: makeUserAcc({ uid: 'uid_direct', membershipStatus: 'approved', memberId: 'mem_direct' }),
    ownUidMemberLink: {
      uid: 'uid_direct',
      memberId: 'mem_direct',
      memberIdCode: 'SAUDAS-2026-099',
      updatedAt: '2026-11-28T00:00:00Z',
    },
    ownLinkedPublicMember: makeMember({
      id: 'mem_direct',
      memberIdCode: 'SAUDAS-2026-099',
      uid: 'uid_direct',
      status: 'approved',
    }),
    members: [],
    memberApplications: [],
  });
  assert.equal(directLinkedResolved.verificationStatus, 'verified');
  assert.equal(directLinkedResolved.status, 'approved_member');
  assert.equal(directLinkedResolved.isApprovedMember, true);
  assert.equal(directLinkedResolved.verificationError, null);
  assert.equal(directLinkedResolved.linkedMember?.id, 'mem_direct');

  // 3. Approved member with known claim (users/private) + permission error & missing uid_member_links surfaces missing_uid_mapping cleanly (no false suspension, no retry loop)
  const missingUidMappingState = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    membershipError: 'এই তথ্য দেখার অনুমতি আপনার নেই।',
    membershipErrorKind: 'permission',
    firebaseUser: { uid: 'uid_orphan', email: 'orphan@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: { uid: 'uid_orphan', memberId: 'mem_orphan', status: 'approved', role: 'member' },
    ownUserAccount: makeUserAcc({ uid: 'uid_orphan', memberId: 'mem_orphan', membershipStatus: 'approved' }),
    ownUidMemberLink: null,
    ownLinkedPublicMember: null,
    members: [],
    memberApplications: [],
  });
  assert.equal(missingUidMappingState.verificationStatus, 'error');
  assert.equal(missingUidMappingState.verificationErrorKind, 'missing_uid_mapping');
  assert.equal(missingUidMappingState.isMissingUidMapping, true);
  assert.equal(missingUidMappingState.retryableVerificationError, false);
  assert.notEqual(missingUidMappingState.status, 'suspended_member');
  assert.notEqual(missingUidMappingState.status, 'banned_member');

  // 4. Direct memberId document lookup returns missing record -> explicit not_found
  const notFoundState = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    missingPublicRecordForLink: true,
    firebaseUser: { uid: 'uid_nf', email: 'nf@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ uid: 'uid_nf', memberId: 'mem_deleted' }),
    ownUidMemberLink: {
      uid: 'uid_nf',
      memberId: 'mem_deleted',
      memberIdCode: 'SAUDAS-2026-999',
      updatedAt: '2026-11-28T00:00:00Z',
    },
    ownLinkedPublicMember: null,
    members: [],
    memberApplications: [],
  });
  assert.equal(notFoundState.verificationStatus, 'error');
  assert.equal(notFoundState.verificationErrorKind, 'not_found');
  assert.equal(notFoundState.retryableVerificationError, false);

  // 5. Network failure sets retryableVerificationError = true
  const networkVerificationFailure = resolveCentralMembershipState({
    authReady: true,
    membershipDataSettled: true,
    membershipError: 'ইন্টারনেট সংযোগে সমস্যা হচ্ছে।',
    membershipErrorKind: 'network',
    firebaseUser: { uid: 'uid_net', email: 'net@example.com', emailVerified: true },
    isBootstrapAdmin: false,
    ownAdminAssignment: null,
    hasActiveAdminAssignment: false,
    ownPrivateDoc: null,
    ownUserAccount: makeUserAcc({ uid: 'uid_net' }),
    members: [],
    memberApplications: [],
  });
  assert.equal(networkVerificationFailure.verificationStatus, 'error');
  assert.equal(networkVerificationFailure.verificationErrorKind, 'network');
  assert.equal(networkVerificationFailure.retryableVerificationError, true);

  // 6. Admin 7-field data integrity audit detects approved member missing members_public.uid or missing uid_member_links
  const memVerified = makeMember({
    id: 'mem_v',
    uid: 'uid_v',
    memberIdCode: 'SAUDAS-2026-011',
    status: 'approved',
  });
  const memMissingPublicUid = makeMember({
    id: 'mem_muid',
    uid: undefined,
    memberIdCode: 'SAUDAS-2026-012',
    status: 'approved',
  });
  const memMissingLinkDoc = makeMember({
    id: 'mem_mlink',
    uid: 'uid_mlink',
    memberIdCode: 'SAUDAS-2026-013',
    status: 'approved',
  });

  const auditMap = computeMemberIntegrityAudit({
    members: [memVerified, memMissingPublicUid, memMissingLinkDoc],
    privateMembers: {
      uid_v: { uid: 'uid_v', status: 'approved', memberId: 'mem_v' },
      uid_mlink: { uid: 'uid_mlink', status: 'approved', memberId: 'mem_mlink' },
    },
    registeredUsers: [
      makeUserAcc({ uid: 'uid_v', memberId: 'mem_v', memberIdCode: 'SAUDAS-2026-011', membershipStatus: 'approved' }),
      makeUserAcc({ uid: 'uid_muid', memberId: 'mem_muid', memberIdCode: 'SAUDAS-2026-012', membershipStatus: 'approved' }),
      makeUserAcc({ uid: 'uid_mlink', memberId: 'mem_mlink', memberIdCode: 'SAUDAS-2026-013', membershipStatus: 'approved' }),
    ],
    memberIdCards: [
      {
        id: 'mem_v',
        cardNumber: 'CARD-011',
        memberId: 'mem_v',
        memberIdCode: 'SAUDAS-2026-011',
        uid: 'uid_v',
        fullName: 'সদস্য V',
        designation: 'সদস্য',
        bloodGroup: 'O+',
        bloodGroupConsent: true,
        area: 'যশোর',
        phone: '01711000001',
        photo: '',
        joinedDate: '2026-01-01',
        issueDate: '2026-01-01',
        expiryDate: '2099-12-31',
        status: 'active',
        memberStatus: 'approved',
        verificationToken: 'saudas_tk_aaaaaaaaaaaaaaaaaaaaaaaa',
        reissueCount: 0,
        issuedByUid: 'admin',
        createdAt: '2026-01-01',
      },
      {
        id: 'mem_muid',
        cardNumber: 'CARD-012',
        memberId: 'mem_muid',
        memberIdCode: 'SAUDAS-2026-012',
        uid: 'uid_muid',
        fullName: 'সদস্য MUID',
        designation: 'সদস্য',
        bloodGroup: 'A+',
        bloodGroupConsent: true,
        area: 'যশোর',
        phone: '01711000002',
        photo: '',
        joinedDate: '2026-01-01',
        issueDate: '2026-01-01',
        expiryDate: '2099-12-31',
        status: 'active',
        memberStatus: 'approved',
        verificationToken: 'saudas_tk_bbbbbbbbbbbbbbbbbbbbbbbb',
        reissueCount: 0,
        issuedByUid: 'admin',
        createdAt: '2026-01-01',
      },
    ],
    uidMemberLinks: {
      uid_v: {
        uid: 'uid_v',
        memberId: 'mem_v',
        memberIdCode: 'SAUDAS-2026-011',
        updatedAt: '2026-11-28T00:00:00Z',
      },
    },
  });

  // Verified row checks all 7 fields
  assert.equal(auditMap.mem_v.memberIdCode, 'SAUDAS-2026-011');
  assert.equal(auditMap.mem_v.hasFirebaseUid, true);
  assert.equal(auditMap.mem_v.membershipStatus, 'approved');
  assert.equal(auditMap.mem_v.approvalStatusLabelBn, 'অনুমোদিত');
  assert.equal(auditMap.mem_v.digitalIdStatus, 'active');
  assert.equal(auditMap.mem_v.accountMappingStatus, 'valid');
  assert.equal(auditMap.mem_v.verificationStatus, 'verified');

  // Approved member with card/user UID but missing members_public.uid flagged
  assert.equal(auditMap.mem_muid.hasFirebaseUid, false);
  assert.equal(auditMap.mem_muid.accountMappingStatus, 'missing_uid');
  assert.equal(auditMap.mem_muid.verificationStatus, 'issue');

  // Approved member missing uid_member_links document flagged
  assert.equal(auditMap.mem_mlink.accountMappingStatus, 'missing_link_doc');
  assert.equal(auditMap.mem_mlink.verificationStatus, 'issue');
});

import {
  getUploadOrWriteErrorMessage,
  IMAGE_UPLOAD_PRESETS,
  isForbiddenBase64MediaUrl,
  isPersistentRemoteMediaUrl,
} from './logic';
import { cacheService } from '../services/cacheService';

test('MEDIA SEPARATION & UPLOAD PRESETS: Blocks Base64 images while allowing HTTPS and safe SVG placeholders', () => {
  // 1. Upload preset dimension & compression budgets
  assert.ok(IMAGE_UPLOAD_PRESETS.profiles.maxDimension <= 600);
  assert.ok(IMAGE_UPLOAD_PRESETS.logos.maxDimension <= 600);
  assert.ok(IMAGE_UPLOAD_PRESETS.banners.maxDimension >= 1200);
  assert.ok(IMAGE_UPLOAD_PRESETS.events.maxDimension >= 900);
  assert.ok(IMAGE_UPLOAD_PRESETS.gallery.maxDimension >= 900);

  // 2. Persistent remote media URL check
  assert.equal(isPersistentRemoteMediaUrl('https://firebasestorage.googleapis.com/v0/b/saudas/o/profiles%2F1.webp'), true);
  assert.equal(isPersistentRemoteMediaUrl('http://localhost:3000/icon.svg'), true);
  assert.equal(isPersistentRemoteMediaUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), false);
  assert.equal(isPersistentRemoteMediaUrl('blob:http://localhost:3000/1234-5678'), false);
  assert.equal(isPersistentRemoteMediaUrl('file:///tmp/photo.jpg'), false);
  assert.equal(isPersistentRemoteMediaUrl(''), false);

  // 3. Forbidden Base64 raster media URL guard (permits safe data:image/svg+xml avatar fallback)
  assert.equal(isForbiddenBase64MediaUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isForbiddenBase64MediaUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(isForbiddenBase64MediaUrl('data:image/webp;base64,UklGRh4='), true);
  assert.equal(isForbiddenBase64MediaUrl('blob:https://saudas.org/abc'), true);
  assert.equal(isForbiddenBase64MediaUrl('data:image/svg+xml;utf8,<svg></svg>'), false);
  assert.equal(isForbiddenBase64MediaUrl('https://cdn.example.com/photo.webp'), false);

  // 4. Upload / Write error classification & Bengali messages
  assert.equal(classifyErrorCategory({ code: 'storage/canceled', message: 'Upload cancelled by user' }), 'cancelled');
  assert.equal(classifyErrorCategory({ code: 'storage/unauthorized', message: 'permission denied' }), 'permission');
  assert.equal(classifyErrorCategory({ message: 'WRITE_FAILURE: failed to save doc' }), 'write_failure');
  assert.equal(classifyErrorCategory({ message: 'STORAGE_UPLOAD: storage failure' }), 'storage_upload');
  assert.equal(shouldAllowAutoRetry('cancelled', 0, 3), false);

  const cancelledMsg = getUploadOrWriteErrorMessage({ code: 'storage/canceled' }, 'upload', true);
  assert.ok(cancelledMsg.includes('বাতিল'));
  const offlineMsg = getUploadOrWriteErrorMessage(new Error('network offline'), 'upload', false);
  assert.ok(offlineMsg.includes('ইন্টারনেট'));
  const dbSaveFailMsg = getUploadOrWriteErrorMessage(new Error('unknown write failure'), 'save', true);
  assert.ok(dbSaveFailMsg.includes('ডাটাবেজে'));
});

test('CACHE SERVICE TTL COLD-START HYDRATION & MEMBER COUNT INVALIDATION', () => {
  const prevWindow = (globalThis as any).window;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevSessionStorage = (globalThis as any).sessionStorage;

  const store = new Map<string, string>();
  const mockStorage = {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(k: string) {
      return store.has(k) ? store.get(k)! : null;
    },
    setItem(k: string, v: string) {
      store.set(k, v);
    },
    removeItem(k: string) {
      store.delete(k);
    },
    clear() {
      store.clear();
    },
  };

  (globalThis as any).window = {};
  (globalThis as any).localStorage = mockStorage;
  (globalThis as any).sessionStorage = mockStorage;

  try {
    cacheService.clearAllPublicOfflineCaches();

    // Cold start hydration of fresh public-ttl cache stored in localStorage
    const sampleBanners = [{ id: 'b1', title: 'ব্যানার ১', imageUrl: 'https://example.com/b1.webp', isActive: true, displayOrder: 1 }];
    cacheService.setModuleData('homepage_banners', sampleBanners);
    // Simulate new tab/reload clearing in-memory cache while preserving localStorage
    (cacheService as any).memoryPublicCache.clear();

    const hydrated = cacheService.getFreshSessionData<typeof sampleBanners>('homepage_banners');
    assert.ok(Array.isArray(hydrated));
    assert.equal(hydrated?.[0]?.id, 'b1');

    // Approved members count caching & invalidation when members module invalidates
    cacheService.setCachedApprovedMembersCount(74);
    assert.equal(cacheService.getCachedApprovedMembersCount(), 74);

    cacheService.invalidateModules(['members']);
    assert.equal(cacheService.getCachedApprovedMembersCount(), null);
  } finally {
    cacheService.clearAllPublicOfflineCaches();
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
    if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prevLocalStorage;
    if (prevSessionStorage === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = prevSessionStorage;
  }
});

test('CR80 Portrait standard dimensions, Print @page CSS, A4 cutting placements & face dimension validation', () => {
  assert.equal(CR80_CARD_SPEC.widthMm, 53.98);
  assert.equal(CR80_CARD_SPEC.heightMm, 85.6);
  assert.equal(CR80_CARD_SPEC.aspectRatio, 0.6306);
  assert.equal(CR80_CARD_SPEC.cornerRadiusMm, 3.18);
  assert.equal(CR80_CARD_SPEC.orientation, 'portrait');

  // mm <-> pt exact PDF coordinate conversions
  assert.equal(Math.round(mmToPdfPoints(53.98) * 100) / 100, 153.01);
  assert.equal(Math.round(mmToPdfPoints(85.6) * 100) / 100, 242.65);
  assert.equal(pdfPointsToMm(mmToPdfPoints(53.98)), 53.98);
  assert.equal(pdfPointsToMm(mmToPdfPoints(85.6)), 85.6);

  // @page print CSS strings
  const cr80Css = buildIdCardPrintPageCss('cr80');
  assert.match(cr80Css, /@page\s*\{\s*size:\s*53\.98mm 85\.60mm;\s*margin:\s*0 !important;/);

  const a4Css = buildIdCardPrintPageCss('a4');
  assert.match(a4Css, /@page\s*\{\s*size:\s*A4 portrait;\s*margin:\s*12mm !important;/);

  // A4 placement symmetry & exact CR80 Portrait card size
  const placement = computeA4SheetCardPlacements();
  assert.equal(placement.widthMm, 53.98);
  assert.equal(placement.heightMm, 85.6);
  assert.equal(placement.frontXMm, 42.02);
  assert.equal(placement.backXMm, 114);
  assert.ok(placement.backXMm > placement.frontXMm + placement.widthMm);

  // Equal face check (336px x 532.82px screen preview, aspect ratio 0.6306)
  const validCheck = areCardFaceDimensionsValid(
    { width: 336, height: 532.82 },
    { width: 336, height: 532.82 }
  );
  assert.equal(validCheck.equalDimensions, true);
  assert.equal(validCheck.frontMatchesCr80Ratio, true);
  assert.equal(validCheck.backMatchesCr80Ratio, true);

  // Mismatched Front vs Back must fail equality check
  const invalidCheck = areCardFaceDimensionsValid(
    { width: 336, height: 532.82 },
    { width: 336, height: 580 }
  );
  assert.equal(invalidCheck.equalDimensions, false);
});

test('buildMemberIdCardPdf outputs strictly 2 Portrait CR80 pages (53.98 x 85.60 mm, 0 blank pages) or 1 A4 cutting sheet', () => {
  const sample1x1Png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  // 1. Standard CR80 mode -> strictly 2 Portrait pages at 53.98 x 85.60 mm
  const cr80Pdf = buildMemberIdCardPdf({
    frontPngDataUrl: sample1x1Png,
    backPngDataUrl: sample1x1Png,
    memberIdCode: 'SD-101',
    cardNumber: 'SAU-2026-0101',
    paperMode: 'cr80',
  });

  assert.equal(cr80Pdf.getNumberOfPages(), 2);
  cr80Pdf.setPage(1);
  assert.equal(Number(cr80Pdf.internal.pageSize.getWidth().toFixed(2)), 53.98);
  assert.equal(Number(cr80Pdf.internal.pageSize.getHeight().toFixed(2)), 85.6);
  cr80Pdf.setPage(2);
  assert.equal(Number(cr80Pdf.internal.pageSize.getWidth().toFixed(2)), 53.98);
  assert.equal(Number(cr80Pdf.internal.pageSize.getHeight().toFixed(2)), 85.6);

  const cr80Raw = cr80Pdf.output();
  const pageMatches = cr80Raw.match(/\/Type\s*\/Page\b/g) || [];
  assert.equal(pageMatches.length, 2);
  const mediaBoxes = [...cr80Raw.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)];
  assert.equal(mediaBoxes.length, 2);
  for (const box of mediaBoxes) {
    assert.equal(pdfPointsToMm(Number(box[1])), 53.98);
    assert.equal(pdfPointsToMm(Number(box[2])), 85.6);
  }

  // 2. A4 Cutting Sheet fallback -> strictly 1 page A4 portrait (210 x 297 mm)
  const a4Pdf = buildMemberIdCardPdf({
    frontPngDataUrl: sample1x1Png,
    backPngDataUrl: sample1x1Png,
    memberIdCode: 'SD-101',
    cardNumber: 'SAU-2026-0101',
    paperMode: 'a4',
  });
  assert.equal(a4Pdf.getNumberOfPages(), 1);
  assert.equal(Math.round(a4Pdf.internal.pageSize.getWidth()), 210);
  assert.equal(Math.round(a4Pdf.internal.pageSize.getHeight()), 297);
  const a4Raw = a4Pdf.output();
  const a4MediaBoxes = [...a4Raw.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)];
  assert.equal(a4MediaBoxes.length, 1);
  assert.equal(Math.round(pdfPointsToMm(Number(a4MediaBoxes[0][1]))), 210);
  assert.equal(Math.round(pdfPointsToMm(Number(a4MediaBoxes[0][2]))), 297);
  assert.match(a4Raw, /\/I0\s+\d+\s+0\s+R/);
  assert.match(a4Raw, /\/I1\s+\d+\s+0\s+R/);
});

test('Member Directory Pagination: total pages (20 per page) and numbered page items calculation', () => {
  assert.equal(MEMBERS_PER_PAGE, 20);
  assert.equal(computeTotalPages(0, 20), 1);
  assert.equal(computeTotalPages(20, 20), 1);
  assert.equal(computeTotalPages(21, 20), 2);
  assert.equal(computeTotalPages(74, 20), 4);
  assert.equal(computeTotalPages(75, 20), 4);
  assert.equal(computeTotalPages(100, 20), 5);

  // <= 7 pages renders all page numbers sequentially without gaps
  assert.deepEqual(buildPaginationItems(1, 4), [1, 2, 3, 4]);
  assert.deepEqual(buildPaginationItems(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(buildPaginationItems(4, 7), [1, 2, 3, 4, 5, 6, 7]);

  // > 7 pages collapses gaps cleanly without replacing single missing page with ellipsis
  assert.deepEqual(buildPaginationItems(1, 10), [1, 2, 'ellipsis', 10]);
  assert.deepEqual(buildPaginationItems(3, 10), [1, 2, 3, 4, 'ellipsis', 10]);
  assert.deepEqual(buildPaginationItems(5, 10), [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
  assert.deepEqual(buildPaginationItems(10, 10), [1, 'ellipsis', 9, 10]);
});

test('Social Media HTTPS URL Validation & Conditional Footer Social Resolution', () => {
  // Valid HTTPS URLs accepted
  const fbOk = validateHttpsSocialUrl('https://www.facebook.com/saudas.org', 'ফেসবুক পেজ লিংক');
  assert.equal(fbOk.valid, true);
  assert.equal(fbOk.normalizedUrl, 'https://www.facebook.com/saudas.org');

  const ytOk = validateHttpsSocialUrl('https://youtube.com/@saudas', 'ইউটিউব চ্যানেল লিংক');
  assert.equal(ytOk.valid, true);
  assert.equal(ytOk.normalizedUrl, 'https://youtube.com/@saudas');

  // Empty URL allowed (admin clearing link hides icon in footer)
  const emptyOk = validateHttpsSocialUrl('   ', 'ফেসবুক পেজ লিংক');
  assert.equal(emptyOk.valid, true);
  assert.equal(emptyOk.normalizedUrl, '');

  // Insecure HTTP, javascript:, localhost, malformed URLs rejected
  assert.equal(validateHttpsSocialUrl('http://facebook.com/saudas', 'ফেসবুক').valid, false);
  assert.equal(validateHttpsSocialUrl('javascript:alert(1)', 'ফেসবুক').valid, false);
  assert.equal(validateHttpsSocialUrl('facebook.com/saudas', 'ফেসবুক').valid, false);
  assert.equal(validateHttpsSocialUrl('https://localhost/test', 'ফেসবুক').valid, false);
  assert.equal(validateHttpsSocialUrl('https://fb.com/my page', 'ফেসবুক').valid, false);

  // Footer conditional visibility
  assert.deepEqual(
    getSafeFooterSocialLinks({ facebookUrl: '', youtubeUrl: 'https://youtube.com/@saudas' }),
    { facebookUrl: null, youtubeUrl: 'https://youtube.com/@saudas' }
  );
  assert.deepEqual(
    getSafeFooterSocialLinks({ facebookUrl: 'http://insecure.com', youtubeUrl: '' }),
    { facebookUrl: null, youtubeUrl: null }
  );
  assert.deepEqual(
    getSafeFooterSocialLinks({
      facebookUrl: 'https://facebook.com/saudas',
      youtubeUrl: 'https://youtube.com/@saudas',
    }),
    {
      facebookUrl: 'https://facebook.com/saudas',
      youtubeUrl: 'https://youtube.com/@saudas',
    }
  );
});

test('ID Card Extra Display Fields & Contact Line strictly use real data with zero fake fallbacks', () => {
  // 1. Both joinedDate & isAvailableForBlood directly on card
  assert.deepEqual(
    resolveIdCardDisplayExtras({
      memberId: 'mem_1',
      uid: 'uid_1',
      memberIdCode: 'SAUDAS-2026-001',
      joinedDate: '2026-02-15',
      isAvailableForBlood: true,
    }),
    { joinedDate: '2026-02-15', bloodDonorAvailable: true }
  );

  // 2. Fallback read-only lookup from matching member profile (including explicit false willingness)
  assert.deepEqual(
    resolveIdCardDisplayExtras(
      {
        memberId: 'mem_2',
        uid: 'uid_2',
        memberIdCode: 'SAUDAS-2026-002',
        joinedDate: '',
      },
      [
        {
          id: 'mem_2',
          uid: 'uid_2',
          memberIdCode: 'SAUDAS-2026-002',
          joinedDate: '2025-11-10',
          isAvailableForBlood: false,
        },
      ]
    ),
    { joinedDate: '2025-11-10', bloodDonorAvailable: false }
  );

  // 3. Strictly returns null (never fake/placeholder values) when absent on both card and member record
  assert.deepEqual(
    resolveIdCardDisplayExtras(
      {
        memberId: 'mem_missing',
        uid: 'uid_missing',
        memberIdCode: 'SAUDAS-2026-999',
        joinedDate: '   ',
      },
      []
    ),
    { joinedDate: null, bloodDonorAvailable: null }
  );

  // 4. Contact/website resolution ignores localhost & preserves public domain + real org contact settings
  assert.deepEqual(
    resolveIdCardContactLine({
      origin: 'http://localhost:3000',
      email: 'contact@saudas-org.org',
      hotlineNumber: '01724-120376',
    }),
    {
      websiteHost: null,
      email: 'contact@saudas-org.org',
      hotlineNumber: '01724-120376',
    }
  );
  assert.deepEqual(
    resolveIdCardContactLine({
      origin: 'https://portal.saudas.org/id-card',
      email: 'contact@saudas-org.org',
      hotlineNumber: '01724-120376',
    }),
    {
      websiteHost: 'portal.saudas.org',
      email: 'contact@saudas-org.org',
      hotlineNumber: '01724-120376',
    }
  );
});

import {
  buildRegisteredUserCreatePayload,
  buildRegisteredUserReloginPatch,
  buildUserSignupAdminNotification,
  resolveAuthProviderId,
} from './logic';
import { buildOrganizationJsonLd, resolveRouteSeoMetadata } from './seo';

test('UNIFIED AUTH PAYLOADS: Email/Password and Google users produce sanitized /users docs without passwords', () => {
  assert.equal(resolveAuthProviderId([{ providerId: 'password' }], undefined), 'password');
  assert.equal(resolveAuthProviderId([{ providerId: 'google.com' }], 'password'), 'google.com');

  const emailCreate = buildRegisteredUserCreatePayload(
    {
      uid: 'uid_email_1',
      displayName: 'রফিকুল ইসলাম',
      email: 'rafiq@example.com',
      photoURL: '',
      providerData: [{ providerId: 'password' }],
    },
    '2026-12-15T10:00:00Z'
  );
  assert.equal(emailCreate.uid, 'uid_email_1');
  assert.equal(emailCreate.providerId, 'password');
  assert.equal(emailCreate.accountRole, 'registered_user');
  assert.equal(emailCreate.accountStatus, 'active');
  assert.equal(emailCreate.membershipStatus, 'not_a_member');
  assert.equal('password' in emailCreate, false);

  const googleCreate = buildRegisteredUserCreatePayload(
    {
      uid: 'uid_google_1',
      displayName: '',
      email: 'google@example.com',
      photoURL: 'https://lh3.googleusercontent.com/a/photo.jpg',
      providerId: 'google.com',
    },
    '2026-12-15T10:05:00Z'
  );
  assert.equal(googleCreate.providerId, 'google.com');
  assert.equal(googleCreate.displayName, 'Google ব্যবহারকারী');
  assert.equal(googleCreate.membershipStatus, 'not_a_member');

  const reloginPatch = buildRegisteredUserReloginPatch(
    {
      displayName: 'নতুন নাম',
      email: 'rafiq@example.com',
      photoURL: '',
      providerId: 'password',
    },
    '2026-12-15T11:00:00Z'
  );
  assert.equal(reloginPatch.providerId, 'password');
  assert.equal(reloginPatch.lastLoginAt, '2026-12-15T11:00:00Z');
  assert.equal('accountRole' in reloginPatch, false);

  const emailNotif = buildUserSignupAdminNotification({
    uid: 'uid_email_1',
    displayName: 'রফিকুল ইসলাম',
    email: 'rafiq@example.com',
    photoURL: '',
    registeredAt: '2026-12-15T10:00:00Z',
    providerId: 'password',
  });
  assert.equal(emailNotif.recipientUid, 'admins');
  assert.ok(emailNotif.message.includes('ইমেইল ও পাসওয়ার্ড'));
});

test('DYNAMIC SEO & ADMIN KPI POLICY: Public routes indexable, private/admin routes noindex, NGO JSON-LD valid, /admin loads events', () => {
  const homeSeo = resolveRouteSeoMetadata('/');
  assert.equal(homeSeo.robots, 'index, follow');

  const membersSeo = resolveRouteSeoMetadata('/members/');
  assert.equal(membersSeo.robots, 'index, follow');
  assert.ok(membersSeo.title.includes('সদস্য ডিরেক্টরি'));

  const adminSeo = resolveRouteSeoMetadata('/admin/members');
  assert.equal(adminSeo.robots, 'noindex, nofollow');

  const dashboardSeo = resolveRouteSeoMetadata('/dashboard');
  assert.equal(dashboardSeo.robots, 'noindex, nofollow');

  const jsonLd = buildOrganizationJsonLd({
    origin: 'https://saudas.ai.studio/',
    hotlineNumber: '01724120376',
    email: 'contact@saudas.org',
    address: 'যশোর, বাংলাদেশ',
    facebookUrl: 'https://facebook.com/saudas',
    youtubeUrl: 'javascript:alert(1)',
  });
  assert.equal(jsonLd['@type'], 'NGO');
  assert.equal(jsonLd.url, 'https://saudas.ai.studio');
  assert.deepEqual(jsonLd.sameAs, ['https://facebook.com/saudas']);

  const adminOverviewMods = getRequiredModulesForRoute('/admin', {
    isSignedIn: true,
    isAdmin: true,
    isApprovedMember: true,
  });
  assert.equal(adminOverviewMods.has('events'), true);
  assert.equal(adminOverviewMods.has('members'), true);
  assert.equal(adminOverviewMods.has('donations'), true);
  assert.equal(adminOverviewMods.has('blood_requests'), true);
});

import {
  computeCenterSquareCropRect,
  resolveMemberPhotoAsset,
  resolveOrganizationLogoAsset,
} from './logic';
import {
  clearImageAssetCache,
  getCachedDataUrlSync,
  hasImageUrlLoaded,
  markImageUrlLoaded,
  preloadImageAsDataUrl,
  setCachedDataUrlSync,
} from './imageUtils';
import { buildPublicOfflineCacheKey } from './cachePolicy';

test('ID CARD LOGO & PHOTO ASSET RESOLUTION: Single source of truth for OrgLogo and MemberAvatar thumbnails', () => {
  const customHttps = resolveOrganizationLogoAsset({
    logoUrl: 'https://firebasestorage.googleapis.com/v0/b/saudas/o/logos%2Fofficial.png?alt=media',
    logoUpdatedAt: '1765000000',
  });
  assert.equal(customHttps.isCustom, true);
  assert.equal(customHttps.fallbackSrc, '/icon.svg');
  assert.ok(customHttps.primarySrc.includes('v=1765000000'));

  const dataLogo = resolveOrganizationLogoAsset({
    logoUrl: 'data:image/png;base64,AAAA',
    logoUpdatedAt: '1765000001',
  });
  assert.equal(dataLogo.isCustom, true);
  assert.equal(dataLogo.primarySrc, 'data:image/png;base64,AAAA');

  const blobFallback = resolveOrganizationLogoAsset({
    logoUrl: 'blob:https://saudas.ai.studio/abc-123',
    logoUpdatedAt: '999',
  });
  assert.equal(blobFallback.isCustom, false);
  assert.equal(blobFallback.primarySrc, '/icon.svg');

  const emptyLogo = resolveOrganizationLogoAsset(undefined);
  assert.equal(emptyLogo.isCustom, false);
  assert.equal(emptyLogo.primarySrc, '/icon.svg');

  const memberThumb = resolveMemberPhotoAsset(
    {
      photo: 'https://cdn.example.com/members/full.jpg',
      photoThumbUrl: 'https://cdn.example.com/members/thumb_192.webp',
      photoUpdatedAt: '42',
    },
    true
  );
  assert.ok(memberThumb.src.includes('thumb_192.webp'));
  assert.ok(memberThumb.src.includes('v=42'));

  const memberFullCard = resolveMemberPhotoAsset(
    {
      photo: 'https://cdn.example.com/members/full.jpg',
      photoThumbUrl: 'https://cdn.example.com/members/thumb_192.webp',
      photoUpdatedAt: '42',
    },
    false
  );
  assert.ok(memberFullCard.src.includes('full.jpg'));
  assert.ok(memberFullCard.src.includes('v=42'));

  const memberBlobFallback = resolveMemberPhotoAsset(
    {
      photo: 'blob:http://localhost:3000/temp',
      photoThumbUrl: 'blob:http://localhost:3000/temp-thumb',
    },
    true
  );
  assert.equal(memberBlobFallback.src, '');
});

test('PORTRAIT CROP & ID CARD SYNC PATCH: Top-biased center square crop and photoThumbUrl propagation', () => {
  const portrait = computeCenterSquareCropRect(600, 900);
  assert.equal(portrait.size, 600);
  assert.equal(portrait.sx, 0);
  assert.equal(portrait.sy, 60);

  const landscape = computeCenterSquareCropRect(1200, 800);
  assert.equal(landscape.size, 800);
  assert.equal(landscape.sx, 200);
  assert.equal(landscape.sy, 0);

  const square = computeCenterSquareCropRect(400, 400);
  assert.deepEqual(square, { sx: 0, sy: 0, size: 400 });

  const patch = buildSyncedIdCardPatch({
    member: {
      id: 'mem_01',
      serialNo: 1,
      memberIdCode: 'SAUDAS-2026-001',
      name: 'তানভীর আহমেদ',
      designation: 'সাধারণ সম্পাদক',
      committeeType: 'executive',
      bloodGroup: 'A+',
      area: 'যশোর',
      profession: 'শিক্ষক',
      photo: 'https://cdn.example.com/full.webp',
      photoThumbUrl: 'https://cdn.example.com/thumb.webp',
      photoUpdatedAt: '1765111222',
      publicContactConsent: true,
      phoneVisibilityConsent: true,
      phoneVisibilityApproved: true,
      whatsappConsent: true,
      whatsappEnabled: true,
      bloodGroupConsent: true,
      status: 'approved',
      role: 'member',
      joinedDate: '2026-01-01',
      isAvailableForBlood: true,
    },
    photoUpdatedAt: '1765111222',
  });
  assert.equal(patch.photo, 'https://cdn.example.com/full.webp');
  assert.equal(patch.photoThumbUrl, 'https://cdn.example.com/thumb.webp');
  assert.equal(patch.photoUpdatedAt, '1765111222');
});

test('IMAGE PRELOAD CACHE & CACHE SERVICE: Stable asset cache reuse, logo fallbackSrc, and settings invalidation', async () => {
  clearImageAssetCache();

  const emptyLogoData = await preloadImageAsDataUrl('', 'SAUDAS', { fallbackSrc: '/icon.svg' });
  assert.equal(emptyLogoData, '/icon.svg');

  const cachedUrl = 'https://cdn.example.com/logo.png?v=555';
  const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
  setCachedDataUrlSync(cachedUrl, dataUrl);
  assert.equal(getCachedDataUrlSync(cachedUrl), dataUrl);
  assert.equal(hasImageUrlLoaded(cachedUrl), true);

  const preloaded = await preloadImageAsDataUrl(
    'https://cdn.example.com/logo.png',
    'SAUDAS',
    { version: '555', fallbackSrc: '/icon.svg' }
  );
  assert.equal(preloaded, dataUrl);

  markImageUrlLoaded('https://cdn.example.com/thumb.webp');
  assert.equal(hasImageUrlLoaded('https://cdn.example.com/thumb.webp'), true);
  clearImageAssetCache();
  assert.equal(hasImageUrlLoaded('https://cdn.example.com/thumb.webp'), false);

  const settingsCacheKey = buildPublicOfflineCacheKey('settings');
  const store = new Map<string, string>([
    [settingsCacheKey, '{"data":{"logoUrl":"old.png"}}'],
  ]);
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevLocalStorage = (globalThis as { localStorage?: unknown }).localStorage;
  const fakeStorage = {
    get length() {
      return store.size;
    },
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
  Object.defineProperty(globalThis, 'window', { value: {}, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage, configurable: true });

  const invalidatedKeys: string[] = [];
  const unsubscribe = cacheService.subscribeCacheInvalidation((keys) => {
    invalidatedKeys.push(...keys);
  });

  try {
    cacheService.invalidateModules(['settings']);
    assert.equal(store.has(settingsCacheKey), false);
    assert.deepEqual(invalidatedKeys, ['settings']);
  } finally {
    unsubscribe();
    Object.defineProperty(globalThis, 'window', { value: prevWindow, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: prevLocalStorage, configurable: true });
  }
});

import {
  buildEmailVerificationActionCodeSettings,
  buildPasswordResetActionCodeSettings,
  classifyActionCodeError,
  evaluatePasswordStrength,
  extractAuthErrorCode,
  mapAuthErrorCodeToBengali,
  parseAuthActionParams,
  resolveSafeContinuePath,
} from './logic';

test('FIREBASE AUTH ERROR MAPPING: Distinguishes every SDK & Identity Toolkit error in clear Bengali', () => {
  assert.equal(extractAuthErrorCode({ code: 'auth/operation-not-allowed' }), 'auth/operation-not-allowed');
  assert.equal(extractAuthErrorCode(new Error('PASSWORD_LOGIN_DISABLED')), 'auth/operation-not-allowed');
  assert.equal(extractAuthErrorCode(new Error('EXPIRED_OOB_CODE')), 'auth/expired-action-code');
  assert.equal(extractAuthErrorCode(new Error('INVALID_OOB_CODE')), 'auth/invalid-action-code');
  assert.equal(extractAuthErrorCode(new Error('USER_DISABLED')), 'auth/user-disabled');
  assert.equal(extractAuthErrorCode(new Error('INVALID_LOGIN_CREDENTIALS')), 'auth/invalid-credential');
  assert.equal(extractAuthErrorCode(new Error('TOO_MANY_ATTEMPTS_TRY_LATER')), 'auth/too-many-requests');

  // Distinct Bengali error messages (user-not-found vs wrong-password vs invalid-credential vs disabled vs operation-not-allowed)
  const msgNotFound = mapAuthErrorCodeToBengali('auth/user-not-found');
  const msgWrongPass = mapAuthErrorCodeToBengali('auth/wrong-password');
  const msgInvalidCred = mapAuthErrorCodeToBengali('auth/invalid-credential');
  const msgDisabled = mapAuthErrorCodeToBengali('auth/user-disabled');
  const msgOpNotAllowed = mapAuthErrorCodeToBengali('auth/operation-not-allowed');
  const msgExpiredCode = mapAuthErrorCodeToBengali('auth/expired-action-code');
  const msgInvalidCode = mapAuthErrorCodeToBengali('auth/invalid-action-code');

  assert.notEqual(msgNotFound, msgWrongPass);
  assert.notEqual(msgWrongPass, msgDisabled);
  assert.ok(msgNotFound.includes('খুঁজে পাওয়া যায়নি'));
  assert.ok(msgWrongPass.includes('পাসওয়ার্ডটি সঠিক নয়'));
  assert.ok(msgInvalidCred.includes('ইমেইল অথবা পাসওয়ার্ড সঠিক নয়'));
  assert.ok(msgDisabled.includes('নিষ্ক্রিয়'));
  assert.ok(msgOpNotAllowed.includes('Email/Password'));
  assert.ok(msgExpiredCode.includes('মেয়াদ শেষ'));
  assert.ok(msgInvalidCode.includes('ইতোমধ্যেই ব্যবহার'));

  assert.equal(classifyActionCodeError('auth/expired-action-code'), 'expired');
  assert.equal(classifyActionCodeError('auth/invalid-action-code'), 'used_or_invalid');
  assert.equal(classifyActionCodeError('auth/user-disabled'), 'disabled');
  assert.equal(classifyActionCodeError('auth/operation-not-allowed'), 'provider_disabled');
  assert.equal(classifyActionCodeError('auth/too-many-requests'), 'too_many_requests');
  assert.equal(classifyActionCodeError('auth/network-request-failed'), 'network');
});

test('PASSWORD RESET ACTION PARAMS, SETTINGS & OPEN-REDIRECT GUARD: Validates continueUrl, parses hash/query, and scores passwords', () => {
  // 1. ActionCodeSettings
  const prodSettings = buildPasswordResetActionCodeSettings('https://saudas.online');
  assert.equal(prodSettings.url, 'https://saudas.online/login?passwordReset=success');
  assert.equal(prodSettings.handleCodeInApp, false);

  const localSettings = buildPasswordResetActionCodeSettings('http://localhost:3000');
  assert.equal(localSettings.url, 'http://localhost:3000/login?passwordReset=success');

  const verifySettings = buildEmailVerificationActionCodeSettings('https://saudas.online');
  assert.equal(verifySettings.url, 'https://saudas.online/application-status?emailVerified=1');

  // Unsafe origin falls back to canonical saudas.online
  const unsafeFallback = buildPasswordResetActionCodeSettings('javascript:alert(1)');
  assert.equal(unsafeFallback.url, 'https://saudas.online/login?passwordReset=success');

  // 2. Query + hash parsing (all 5 Firebase action parameters)
  const parsedQuery = parseAuthActionParams(
    '?mode=resetPassword&oobCode=ABC_123&apiKey=AIzaTestKey99&continueUrl=https%3A%2F%2Fsaudas.online%2Flogin%3FpasswordReset%3Dsuccess&lang=bn'
  );
  assert.equal(parsedQuery.mode, 'resetPassword');
  assert.equal(parsedQuery.oobCode, 'ABC_123');
  assert.equal(parsedQuery.apiKey, 'AIzaTestKey99');
  assert.equal(parsedQuery.continueUrl, 'https://saudas.online/login?passwordReset=success');
  assert.equal(parsedQuery.lang, 'bn');

  const parsedHash = parseAuthActionParams('', '#/reset-password?mode=verifyEmail&oobCode=XYZ_999&lang=en');
  assert.equal(parsedHash.mode, 'verifyEmail');
  assert.equal(parsedHash.oobCode, 'XYZ_999');
  assert.equal(parsedHash.lang, 'en');

  assert.equal(resolveRouteSeoMetadata('/auth/action').robots, 'noindex, nofollow');
  assert.equal(resolveRouteSeoMetadata('/auth/action/callback').robots, 'noindex, nofollow');
  assert.equal(resolveRouteSeoMetadata('/__/auth/action').robots, 'noindex, nofollow');
  assert.equal(resolveRouteSeoMetadata('/reset-password').robots, 'noindex, nofollow');

  // 3. Open-redirect protection on continueUrl
  assert.equal(
    resolveSafeContinuePath('https://saudas.online/login?passwordReset=success', 'https://saudas.online'),
    '/login?passwordReset=success'
  );
  assert.equal(
    resolveSafeContinuePath('http://localhost:3000/dashboard', 'http://localhost:3000'),
    '/dashboard'
  );
  assert.equal(resolveSafeContinuePath('https://evil.example.com/phish', 'https://saudas.online'), null);
  assert.equal(resolveSafeContinuePath('//evil.example.com/phish', 'https://saudas.online'), null);
  assert.equal(resolveSafeContinuePath('javascript:alert(1)', 'https://saudas.online'), null);

  // 4. Password strength evaluation
  assert.equal(evaluatePasswordStrength('').score, 0);
  assert.equal(evaluatePasswordStrength('12345').isValidForSubmit, false);
  assert.equal(evaluatePasswordStrength('12345').score, 1);
  assert.equal(evaluatePasswordStrength('abcdef').isValidForSubmit, true);
  assert.equal(evaluatePasswordStrength('abcdef').score, 2);
  assert.equal(evaluatePasswordStrength('saudas2026').score, 3);
  assert.equal(evaluatePasswordStrength('Saudas@2026!').score, 4);
});

import {
  isValidCloudflareR2MediaKey,
  MAX_LOGO_UPLOAD_BYTES,
  normalizeStorageBucketName,
  parseStorageUploadErrorDetails,
  resolveR2WorkerBaseUrl,
} from './logic';
import { resolveSiteFaviconHref } from './seo';

test('STORAGE UPLOAD ERROR DIAGNOSTICS: Detects 404 bucket-not-found, R2 free-tier limits, auth, offline & CORS without masking root causes', () => {
  assert.equal(MAX_LOGO_UPLOAD_BYTES, 5 * 1024 * 1024);
  assert.equal(
    normalizeStorageBucketName('gs://graphite-aquifer-b5v9p.firebasestorage.app/'),
    'graphite-aquifer-b5v9p.firebasestorage.app'
  );

  // 1. Firebase Storage SDK HTTP 404 serverResponse (even when outer code is storage/unknown)
  const bucketMissingFromServerResp = parseStorageUploadErrorDetails({
    code: 'storage/unknown',
    message: 'Firebase Storage: An unknown error occurred, please check the error payload for server response.',
    customData: {
      serverResponse: '{\n  "error": {\n    "code": 404,\n    "message": "Not Found."\n  }\n}',
    },
  });
  assert.equal(bucketMissingFromServerResp.cause, 'bucket_not_found');
  assert.equal(bucketMissingFromServerResp.code, 'storage/bucket-not-found');
  assert.ok(bucketMissingFromServerResp.userMessageBn.includes('404 Bucket Not Found'));
  assert.ok(bucketMissingFromServerResp.userMessageBn.includes('Storage → Get started'));

  // 1b. Firebase Storage SDK with numeric HTTP status 404 even when serverResponse is suppressed
  const bucketMissingFromStatusOnly = parseStorageUploadErrorDetails({
    code: 'storage/unknown',
    status: 404,
    message: 'Firebase Storage: An unknown error occurred.',
  });
  assert.equal(bucketMissingFromStatusOnly.cause, 'bucket_not_found');
  assert.equal(bucketMissingFromStatusOnly.code, 'storage/bucket-not-found');

  // 2. Explicit bucket-not-found code or Cloud Storage API message
  const explicitBucketNotFound = parseStorageUploadErrorDetails({
    code: 'storage/bucket-not-found',
    message: 'The specified bucket does not exist.',
  });
  assert.equal(explicitBucketNotFound.cause, 'bucket_not_found');
  assert.equal(explicitBucketNotFound.code, 'storage/bucket-not-found');
  assert.ok(
    getUploadOrWriteErrorMessage({ code: 'storage/bucket-not-found' }, 'upload').includes('404 Bucket Not Found')
  );

  // 3. Unauthorized (Storage Rules / R2 Worker RBAC rejected write)
  const unauthorized = parseStorageUploadErrorDetails({
    code: 'storage/unauthorized',
    message: 'User does not have permission to access object.',
  });
  assert.equal(unauthorized.cause, 'unauthorized');
  assert.equal(unauthorized.code, 'storage/unauthorized');
  assert.ok(unauthorized.userMessageBn.includes('Storage Rules'));

  const r2Unauthz = parseStorageUploadErrorDetails({
    code: 'r2/unauthorized',
    status: 403,
    message: 'শুধুমাত্র সুপার এডমিন লোগো আপলোড করতে পারবেন।',
  });
  assert.equal(r2Unauthz.cause, 'unauthorized');
  assert.equal(r2Unauthz.category, 'permission');

  // 4. Unauthenticated session & R2 Token Expired
  const unauth = parseStorageUploadErrorDetails({ code: 'storage/unauthenticated' });
  assert.equal(unauth.cause, 'unauthenticated');
  assert.equal(parseStorageUploadErrorDetails({ code: 'r2/unauthenticated', status: 401 }).cause, 'unauthenticated');
  assert.equal(parseStorageUploadErrorDetails({ code: 'r2/token-expired', status: 401 }).cause, 'unauthenticated');

  // 5. Cloudflare R2 Free-Tier Limit, Unconfigured, Invalid File, Forbidden Origin & Network
  assert.equal(parseStorageUploadErrorDetails({ code: 'r2/free-tier-limit-reached', status: 429 }).cause, 'quota_exceeded');
  assert.equal(parseStorageUploadErrorDetails({ status: 429 }).cause, 'quota_exceeded');
  assert.equal(parseStorageUploadErrorDetails({ code: 'r2/unconfigured' }).cause, 'unconfigured');
  assert.equal(parseStorageUploadErrorDetails({ code: 'r2/file-too-large', status: 413 }).cause, 'invalid_file');
  assert.equal(parseStorageUploadErrorDetails({ code: 'r2/forbidden-origin', status: 403 }).cause, 'unauthorized');
  assert.equal(parseStorageUploadErrorDetails({ code: 'r2/worker-unreachable' }).cause, 'cors_or_network');

  // 6. Offline & Cancelled & Timeout & CORS
  assert.equal(parseStorageUploadErrorDetails(new Error('anything'), false).cause, 'offline');
  assert.equal(parseStorageUploadErrorDetails({ code: 'r2/canceled' }).cause, 'cancelled');
  assert.equal(parseStorageUploadErrorDetails({ code: 'storage/retry-limit-exceeded' }).cause, 'timeout');
  assert.equal(
    parseStorageUploadErrorDetails({ code: 'storage/unknown', message: 'Network Error CORS preflight failed' }).cause,
    'cors_or_network'
  );
  assert.equal(parseStorageUploadErrorDetails({ code: 'storage/unconfigured' }).cause, 'unconfigured');

  // 7. R2 Worker URL & Key allowlist helpers
  assert.equal(
    resolveR2WorkerBaseUrl('https://saudas-media-worker.example.workers.dev/'),
    'https://saudas-media-worker.example.workers.dev'
  );
  assert.equal(resolveR2WorkerBaseUrl('http://localhost:8787/'), 'http://localhost:8787');
  assert.equal(resolveR2WorkerBaseUrl('http://evil.example.com'), '');
  assert.equal(resolveR2WorkerBaseUrl('javascript:alert(1)'), '');

  assert.equal(isValidCloudflareR2MediaKey('logos/1700000000_abcd_logo.png'), true);
  assert.equal(isValidCloudflareR2MediaKey('/profiles/user1_photo.webp'), true);
  assert.equal(isValidCloudflareR2MediaKey('_system/r2_usage_ledger.json'), false);
  assert.equal(isValidCloudflareR2MediaKey('../secret/key.png'), false);
  assert.equal(isValidCloudflareR2MediaKey('unknown/file.png'), false);
});

test('DYNAMIC LOGO FAVICON & JSON-LD SYNC: Syncs updated Storage logoUrl + logoUpdatedAt and falls back cleanly on blank/blob URLs', () => {
  const defaultFavicon = resolveSiteFaviconHref({});
  assert.equal(defaultFavicon.isCustom, false);
  assert.equal(defaultFavicon.faviconHref, '/icon.svg');
  assert.equal(defaultFavicon.appleTouchIconHref, '/apple-touch-icon.png');

  // Temporary blob URLs never leak to favicon or JSON-LD
  const blobFavicon = resolveSiteFaviconHref({
    logoUrl: 'blob:http://localhost:3000/1234-5678',
    logoUpdatedAt: '2026-12-16T20:00:00.000Z',
  });
  assert.equal(blobFavicon.isCustom, false);
  assert.equal(blobFavicon.faviconHref, '/icon.svg');

  // Remote Storage URL gets versioned cache-buster
  const remoteLogoUrl =
    'https://firebasestorage.googleapis.com/v0/b/graphite-aquifer-b5v9p.firebasestorage.app/o/logos%2Flogo.webp?alt=media&token=abc';
  const customFavicon = resolveSiteFaviconHref({
    logoUrl: remoteLogoUrl,
    logoUpdatedAt: '2026-12-16T20:10:00.000Z',
  });
  assert.equal(customFavicon.isCustom, true);
  assert.ok(customFavicon.faviconHref.startsWith(remoteLogoUrl));
  assert.ok(customFavicon.faviconHref.includes('v='));
  assert.equal(customFavicon.appleTouchIconHref, customFavicon.faviconHref);

  const jsonLdWithLogo = buildOrganizationJsonLd({
    origin: 'https://saudas.online',
    logoUrl: remoteLogoUrl,
    logoUpdatedAt: '2026-12-16T20:10:00.000Z',
  });
  assert.equal(jsonLdWithLogo.logo, customFavicon.faviconHref);

  const jsonLdDefault = buildOrganizationJsonLd({ origin: 'https://saudas.online' });
  assert.equal(jsonLdDefault.logo, 'https://saudas.online/icon.svg');
});


