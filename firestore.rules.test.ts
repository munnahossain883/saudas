import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));

test('Firestore Rules - Eight Pillars & Blueprint Coverage', () => {
  // 1. Default deny catch-all at top
  assert.match(rulesContent, /match \/{document=\*\*}\s*\{\s*allow read, write: if false;/);

  // 2. Every blueprint path must have an explicit match block
  const blueprintPaths = Object.keys(blueprint.firestore);
  for (const colPath of blueprintPaths) {
    const baseCol = colPath.split('/')[1];
    assert.ok(
      rulesContent.includes(`match /${baseCol}/`),
      `Missing match block for blueprint collection: ${baseCol}`
    );
  }
});

test('Firestore Rules - Dirty Dozen Invariants Verification', () => {
  // #1 Self-role escalation in /admins/{uid} blocked for non-super-admins
  assert.match(rulesContent, /match \/admins\/\{uid\}[\s\S]*allow create: if isSuperAdmin\(\)/);

  // #2 Profile role spoofing blocked on self-create and self-update
  assert.match(
    rulesContent,
    /match \/members_private\/\{uid\}[\s\S]*incoming\(\)\.role == 'pending' && incoming\(\)\.status == 'pending'/
  );
  assert.match(
    rulesContent,
    /incoming\(\)\.role == existing\(\)\.role && incoming\(\)\.status == existing\(\)\.status/
  );

  // #3 Shadow field injection prevented via hasOnly() in validation blueprints
  assert.ok(rulesContent.includes('data.keys().hasAll('));
  assert.ok(rulesContent.includes('data.keys().hasOnly('));

  // #4 Unverified email admin spoof blocked by email_verified == true
  assert.match(
    rulesContent,
    /function isBootstrapSuperAdmin\(\) \{\s*return isVerifiedUser\(\) && request\.auth\.token\.email == 'munnahossain883@gmail\.com';/
  );

  // #5 & #6 PII and Donation scraping blocked (owner or admin only)
  assert.match(
    rulesContent,
    /match \/donations\/\{donationId\}[\s\S]*allow get: if isValidId\(donationId\) && \(\(isSignedIn\(\) && existing\(\)\.donorUid == request\.auth\.uid\) \|\| isFinanceAdmin\(\)\)/
  );

  // #7 Beneficiary assistance requests strictly private (owner or assistance.manage permission)
  assert.match(
    rulesContent,
    /match \/assistance_applications\/\{appId\}[\s\S]*allow get: if isValidId\(appId\) && \(\(isSignedIn\(\) && existing\(\)\.applicantUid == request\.auth\.uid\) \|\| canManageAssistance\(\)\)/
  );

  // #8 Pending blood requests hidden from public; members create only as pending
  assert.match(
    rulesContent,
    /match \/blood_requests\/\{requestId\}[\s\S]*incoming\(\)\.status == 'pending'/
  );

  // #9 Audit logs are strictly append-only (no update/delete even by super admin)
  assert.match(
    rulesContent,
    /match \/audit_logs\/\{logId\}[\s\S]*allow update, delete: if false;/
  );

  // #10 ID poisoning guarded by strict regex and size check
  assert.match(
    rulesContent,
    /function isValidId\(id\) \{\s*return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\);/
  );

  // #11 Chat restricted to approved active members (suspended/banned/pending blocked)
  assert.match(
    rulesContent,
    /match \/messages\/\{messageId\}[\s\S]*allow create: if isApprovedActiveMember\(\)/
  );

  // #12 Server timestamp integrity enforced
  assert.ok(rulesContent.includes('incoming().createdAt == request.time'));
  assert.ok(rulesContent.includes('incoming().createdAt == existing().createdAt'));

  // #13 Private Digital Member ID Cards restricted strictly to approved active owner or id_card/member admins
  assert.match(
    rulesContent,
    /match \/member_id_cards\/\{cardId\}[\s\S]*isApprovedActiveMember\(\)/
  );
  assert.match(
    rulesContent,
    /match \/member_id_cards\/\{cardId\}[\s\S]*allow create: if canManageIdCards\(\)/
  );
  assert.match(
    rulesContent,
    /match \/member_id_cards\/\{cardId\}[\s\S]*affectedKeys\(\)\.hasOnly\(\[[\s\S]*'fullName'[\s\S]*'publicContactConsent'[\s\S]*'phoneVisibilityConsent'[\s\S]*'phoneVisibilityApproved'[\s\S]*'whatsappConsent'[\s\S]*'whatsappEnabled'[\s\S]*'phone'[\s\S]*'updatedAt'[\s\S]*\]\)/
  );

  // #14 Consent-Safe Public QR Verification enforces single-doc get only (list false), consent+approval-gated phone & 5 states
  assert.match(
    rulesContent,
    /match \/id_card_verifications\/\{verificationToken\}[\s\S]*allow list: if false;/
  );
  assert.match(
    rulesContent,
    /function isValidIdCardVerification\(data\)[\s\S]*data\.publicPhone == '' \|\| \(hasPhoneVisibilityConsent\(data\) && isPhoneVisibilityApproved\(data\)[\s\S]*'valid', 'expired', 'suspended', 'revoked', 'invalid'/
  );
  assert.match(
    rulesContent,
    /match \/id_card_verifications\/\{verificationToken\}[\s\S]*affectedKeys\(\)\.hasOnly\(\[[\s\S]*'fullName'[\s\S]*'publicContactConsent'[\s\S]*'phoneVisibilityConsent'[\s\S]*'phoneVisibilityApproved'[\s\S]*'whatsappConsent'[\s\S]*'whatsappEnabled'[\s\S]*'publicPhone'[\s\S]*'updatedAt'[\s\S]*\]\)/
  );

  // #15 Applications accept requestedDesignation & committeeType and designation admins can delete designations
  assert.match(rulesContent, /function isValidMemberApplication\(data\)[\s\S]*requestedDesignation/);
  assert.match(rulesContent, /match \/designations\/\{designationId\}[\s\S]*allow delete: if canManageDesignations\(\)/);

  // #16 Advanced RBAC: Active admin doc check, array size guarding, custom roles Super Admin lock, and self-demotion/delete block
  assert.match(rulesContent, /function isActiveAdminDoc\(\)[\s\S]*adminDoc\(\)\.status == 'active'/);
  assert.match(rulesContent, /function isValidPermissionList\(arr\)[\s\S]*arr\.size\(\) <= 50/);
  assert.match(rulesContent, /match \/admin_roles\/\{roleId\}[\s\S]*allow create: if isSuperAdmin\(\)/);
  assert.match(rulesContent, /match \/admins\/\{uid\}[\s\S]*uid != request\.auth\.uid/);
  assert.match(rulesContent, /match \/payment_accounts\/\{accountId\}[\s\S]*allow create, update: if canManagePaymentAccounts\(\)/);

  // #17 Multi-role admin assignments, expanded blood tracking statuses & member cancel, and admin alert notifications
  assert.match(rulesContent, /function isValidAdminRole\(data\)[\s\S]*assignedRoles/);
  assert.match(rulesContent, /function isValidBloodRequest\(data\)[\s\S]*searching_donor[\s\S]*donor_found[\s\S]*cancelled/);
  assert.match(rulesContent, /match \/blood_requests\/\{requestId\}[\s\S]*incoming\(\)\.status == 'cancelled'/);
  assert.match(rulesContent, /match \/notifications\/\{notifId\}[\s\S]*incoming\(\)\.recipientUid == 'admins'/);

  // #18 Strict notification privacy: even admins cannot read another member's personal notification; readAt & isolated notification_reads enforced
  assert.match(rulesContent, /function isValidNotification\(data\)[\s\S]*recipientMemberId[\s\S]*readAt[\s\S]*relatedId/);
  assert.match(rulesContent, /match \/notifications\/\{notifId\}[\s\S]*affectedKeys\(\)\.hasOnly\(\['isRead', 'readAt'\]\)/);
  assert.match(rulesContent, /match \/notification_reads\/\{readId\}[\s\S]*incoming\(\)\.uid == request\.auth\.uid/);

  // #19 Google Sign-Up /users/{uid} non-escalation & deduplicated signup_{uid} notification
  assert.match(rulesContent, /function isValidUserAccount\(data\)[\s\S]*membershipStatus in \['not_a_member', 'pending', 'approved', 'rejected', 'suspended', 'banned', 'expired'\]/);
  assert.match(rulesContent, /match \/users\/\{uid\}[\s\S]*incoming\(\)\.accountRole == 'registered_user' && incoming\(\)\.accountStatus == 'active' && incoming\(\)\.membershipStatus == 'not_a_member'/);
  assert.match(rulesContent, /match \/notifications\/\{notifId\}[\s\S]*incoming\(\)\.type == 'user_signup' && notifId == \('signup_' \+ request\.auth\.uid\)/);

  // #20 1-to-1 Firebase UID <-> Member Record uniqueness enforced via /uid_member_links/{uid} & members_public getAfter/!existsAfter
  assert.match(rulesContent, /match \/uid_member_links\/\{uid\}[\s\S]*incoming\(\)\.memberId == existing\(\)\.memberId/);
  assert.match(rulesContent, /match \/members_public\/\{memberId\}[\s\S]*isValidAdminMemberPublicUidTransition\(memberId\)/);
  assert.match(rulesContent, /!existsAfter\(\/databases\/\$\(database\)\/documents\/uid_member_links\/\$\(existing\(\)\.uid\)\)/);

  // #21 Admin-only directory contact PII (/member_directory_private) isolated from public
  assert.match(rulesContent, /match \/member_directory_private\/\{memberId\}[\s\S]*allow get, list: if isMemberAdmin\(\)/);

  // #22 Safe verified email-claim auto-linking (non-admin list false; verified email + isUnique + empty linkedUid required)
  assert.match(rulesContent, /match \/member_email_claims\/\{emailKey\}[\s\S]*allow list: if isMemberAdmin\(\)/);
  assert.match(rulesContent, /isVerifiedEmailClaimLinkCreate\(uid, incoming\(\)\)/);
  assert.match(rulesContent, /existing\(\)\.isUnique == true[\s\S]*incoming\(\)\.linkedUid == request\.auth\.uid/);

  // #23 Signed-in registered_user & member blood/assistance access with owner-only timeline vs admin-only internal notes
  assert.match(
    rulesContent,
    /match \/blood_requests\/\{requestId\}[\s\S]*allow create: if isSignedIn\(\)/
  );
  assert.match(
    rulesContent,
    /match \/application_actions\/\{actionId\}[\s\S]*allow get: if isValidId\(actionId\) && \(\(isSignedIn\(\) && existing\(\)\.applicantUid == request\.auth\.uid\) \|\| canManageAssistance\(\) \|\| isBloodCoordinator\(\)\)/
  );
  assert.match(
    rulesContent,
    /match \/application_internal_notes\/\{noteId\}[\s\S]*allow get, list: if canManageAssistance\(\) \|\| isBloodCoordinator\(\)/
  );

  // #24 Event proposals strictly gated to approved active SAUDAS members & expanded statuses
  assert.match(
    rulesContent,
    /match \/event_proposals\/\{proposalId\}[\s\S]*allow create: if isApprovedActiveMember\(\)[\s\S]*incoming\(\)\.status in \['pending', 'pending_review'\]/
  );

  // #25 Dynamic Homepage Banners strictly gated to banner/gallery admins; public sees active only
  assert.match(
    rulesContent,
    /match \/homepageBanners\/\{bannerId\}[\s\S]*allow get: if isValidId\(bannerId\) && \(existing\(\)\.isActive == true \|\| canManageBanners\(\)\)[\s\S]*allow create: if canManageBanners\(\)/
  );
  assert.match(
    rulesContent,
    /function isValidHomepageBanner\(data\)[\s\S]*displayDuration is number[\s\S]*objectFit in \['cover', 'contain'\]/
  );

  // #26 Media Gallery enforces published & optional isPublished guard on public get + expanded media types
  assert.match(
    rulesContent,
    /match \/gallery\/\{itemId\}[\s\S]*existing\(\)\.published == true && \(!\('isPublished' in existing\(\)\) \|\| existing\(\)\.isPublished == true\)/
  );
  assert.match(
    rulesContent,
    /function isValidGalleryItem\(data\)[\s\S]*mediaType in \['image', 'video'\][\s\S]*eventId/
  );

  // #27 Phone visibility requires member consent + admin approval and blocks non-admin self-approval & unconsented WhatsApp
  assert.match(
    rulesContent,
    /function canExposePublicPhone\(data\)[\s\S]*data\.status == 'approved' && hasPhoneVisibilityConsent\(data\) && isPhoneVisibilityApproved\(data\)/
  );
  assert.match(
    rulesContent,
    /function isValidMemberPublic\(data\)[\s\S]*phoneVisibilityApproved[\s\S]*whatsappConsent[\s\S]*whatsappEnabled[\s\S]*data\.publicPhone == '' \|\| canExposePublicPhone\(data\)/
  );
  assert.match(
    rulesContent,
    /match \/members_public\/\{memberId\}[\s\S]*isPhoneVisibilityApproved\(existing\(\)\)/
  );
  assert.match(
    rulesContent,
    /match \/members_private\/\{uid\}[\s\S]*isPhoneVisibilityApproved\(existing\(\)\) && incoming\(\)\.phone == existing\(\)\.phone/
  );

  // #28 6-status member lifecycle (expired, statusReason, statusUpdatedAt, statusUpdatedByUid) & owner immutability
  assert.match(
    rulesContent,
    /function isValidMemberPublic\(data\)[\s\S]*data\.status in \['approved', 'suspended', 'banned', 'expired'\][\s\S]*statusReason[\s\S]*statusUpdatedAt[\s\S]*statusUpdatedByUid/
  );
  assert.match(
    rulesContent,
    /function isValidMemberPrivate\(data\)[\s\S]*data\.status in \['pending', 'under_review', 'approved', 'rejected', 'suspended', 'banned', 'expired'\][\s\S]*data\.role in \[[\s\S]*'expired'[\s\S]*\]/
  );
  assert.match(
    rulesContent,
    /match \/members_public\/\{memberId\}[\s\S]*incoming\(\)\.status == existing\(\)\.status/
  );
  assert.match(
    rulesContent,
    /match \/users\/\{uid\}[\s\S]*incoming\(\)\.accountRole == existing\(\)\.accountRole[\s\S]*incoming\(\)\.membershipStatus == existing\(\)\.membershipStatus/
  );

  // #29 Permanent Membership Verification Permission Fix: signed-in owner can get/list own members_public record via uid or uid_member_links without admin rights
  assert.match(
    rulesContent,
    /function hasUidMemberLink\(\)[\s\S]*exists\(\/databases\/\$\(database\)\/documents\/uid_member_links\/\$\(request\.auth\.uid\)\)/
  );
  assert.match(
    rulesContent,
    /function isApprovedActiveMember\(\)[\s\S]*hasUidMemberLink\(\)[\s\S]*members_public\/\$\(linkedPublicMemberId\(\)\)[\s\S]*\.data\.status == 'approved'/
  );
  assert.match(
    rulesContent,
    /match \/members_public\/\{memberId\}[\s\S]*allow get:[\s\S]*'uid' in existing\(\) && existing\(\)\.uid == request\.auth\.uid[\s\S]*hasUidMemberLink\(\) && linkedPublicMemberId\(\) == memberId/
  );
  assert.match(
    rulesContent,
    /match \/members_public\/\{memberId\}[\s\S]*allow list:[\s\S]*isSignedIn\(\) && resource\.data\.uid == request\.auth\.uid/
  );

  // #30 Media Separation extensions: optional imageUrl on announcements and logoUrl on organization_settings
  assert.match(
    rulesContent,
    /function isValidAnnouncement\(data\)[\s\S]*'imageUrl'[\s\S]*data\.imageUrl is string && data\.imageUrl\.size\(\) <= 150000/
  );
  assert.match(
    rulesContent,
    /function isValidOrganizationSetting\(data\)[\s\S]*'logoUrl'[\s\S]*data\.logoUrl is string && data\.logoUrl\.size\(\) <= 150000/
  );

  // #31 Social Media Links strictly enforce HTTPS (or empty) and authorized settings.manage permission
  assert.match(
    rulesContent,
    /function isValidHttpsOrEmptyUrl\(url\)[\s\S]*https:\/\//
  );
  assert.match(
    rulesContent,
    /function isValidOrganizationSetting\(data\)[\s\S]*isValidHttpsOrEmptyUrl\(data\.facebookUrl\)[\s\S]*isValidHttpsOrEmptyUrl\(data\.youtubeUrl\)/
  );
  assert.match(
    rulesContent,
    /match \/organization_settings\/\{docId\}[\s\S]*hasAdminPermission\('settings\.manage'\)/
  );

  // #32 Blood request optional documentUrl upload validation (string <= 150KB)
  assert.match(
    rulesContent,
    /function isValidBloodRequest\(data\)[\s\S]*'documentUrl'[\s\S]*data\.documentUrl is string && data\.documentUrl\.size\(\) <= 150000/
  );

  // #33 Logo version stamp (logoUpdatedAt) & portrait thumbnail sync (photoThumbUrl) across member/ID card docs
  assert.match(
    rulesContent,
    /function isValidOrganizationSetting\(data\)[\s\S]*'logoUpdatedAt'[\s\S]*data\.logoUpdatedAt is string && data\.logoUpdatedAt\.size\(\) <= 60/
  );
  assert.match(
    rulesContent,
    /function isValidMemberPublic\(data\)[\s\S]*'photoThumbUrl'[\s\S]*data\.photoThumbUrl is string && data\.photoThumbUrl\.size\(\) <= 150000/
  );
  assert.match(
    rulesContent,
    /function isValidMemberIdCard\(data\)[\s\S]*'photoThumbUrl'[\s\S]*data\.photoThumbUrl is string && data\.photoThumbUrl\.size\(\) <= 150000/
  );
  assert.match(
    rulesContent,
    /function isValidIdCardVerification\(data\)[\s\S]*'photoThumbUrl'[\s\S]*data\.photoThumbUrl is string && data\.photoThumbUrl\.size\(\) <= 150000/
  );
  assert.match(
    rulesContent,
    /match \/members_public\/\{memberId\}[\s\S]*affectedKeys\(\)\.hasOnly\([\s\S]*'photoThumbUrl'[\s\S]*'photoUpdatedAt'/
  );
  assert.match(
    rulesContent,
    /match \/member_id_cards\/\{cardId\}[\s\S]*affectedKeys\(\)\.hasOnly\([\s\S]*'photoThumbUrl'[\s\S]*'photoUpdatedAt'/
  );

  // #34 OrganizationSetting logoStoragePath allowlist & Storage rules verification
  assert.match(
    rulesContent,
    /function isValidOrganizationSetting\(data\)[\s\S]*'logoStoragePath'[\s\S]*data\.logoStoragePath is string && data\.logoStoragePath\.size\(\) <= 300/
  );
  // #35 OrganizationSetting logoFileType & logoSizeBytes allowlist for Cloudflare R2 metadata
  assert.match(
    rulesContent,
    /function isValidOrganizationSetting\(data\)[\s\S]*'logoFileType'[\s\S]*data\.logoFileType is string && data\.logoFileType\.size\(\) <= 60[\s\S]*'logoSizeBytes'[\s\S]*data\.logoSizeBytes is number/
  );
  assert.ok(
    blueprint.firestore['organization_settings/{docId}'] ||
      blueprint.firestore['/organization_settings/{docId}'],
    'Missing OrganizationSetting blueprint path'
  );
});

test('Cloudflare R2 Migration Security - Zero Firebase Storage SDK Imports & Worker RBAC Present', () => {
  const firebaseLib = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/firebase.ts'), 'utf8');
  const storageService = fs.readFileSync(path.resolve(process.cwd(), 'src/services/storageService.ts'), 'utf8');
  const storageAdapter = fs.readFileSync(path.resolve(process.cwd(), 'src/services/storageAdapter.ts'), 'utf8');

  assert.ok(!firebaseLib.includes('firebase/storage'), 'src/lib/firebase.ts must not import firebase/storage');
  assert.ok(!storageService.includes('firebase/storage'), 'src/services/storageService.ts must not import firebase/storage');
  assert.ok(storageAdapter.includes('Authorization: `Bearer ${idToken}`') || storageAdapter.includes("'Authorization', `Bearer ${idToken}`"));

  // Ensure no R2 secrets leak anywhere in frontend src/
  const allClientCode = `${firebaseLib}\n${storageService}\n${storageAdapter}`;
  assert.ok(!/R2_SECRET_ACCESS_KEY|CLOUDFLARE_API_TOKEN|R2_ACCESS_KEY_ID/i.test(allClientCode));

  // Verify standalone Cloudflare Worker files & RBAC/usage guard modules exist
  const workerIndex = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare-worker/src/index.ts'), 'utf8');
  const workerAuth = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare-worker/src/firebaseAuth.ts'), 'utf8');
  const workerRbac = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare-worker/src/rbac.ts'), 'utf8');
  const workerUsage = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare-worker/src/usageGuard.ts'), 'utf8');
  const wranglerToml = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare-worker/wrangler.toml'), 'utf8');

  assert.match(workerIndex, /verifyFirebaseIdToken/);
  assert.match(workerIndex, /authorizeAdminForFolder/);
  assert.match(workerIndex, /r2\/free-tier-limit-reached/);
  assert.match(workerAuth, /securetoken@system\.gserviceaccount\.com/);
  assert.match(workerRbac, /bootstrapSuperAdminEmail/);
  assert.match(workerUsage, /_system\/r2_usage_ledger\.json/);
  assert.match(wranglerToml, /bucket_name = "saudas-media-prod"/);
  assert.match(wranglerToml, /BOOTSTRAP_SUPER_ADMIN_EMAIL = "munnahossain883@gmail\.com"/);
});

