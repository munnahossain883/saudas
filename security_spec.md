# SAUDAS Firestore Security Specification & Verification Matrix

## 1. Data Invariants
1. **Admin Authority**: Administrative privileges cannot be self-assigned in client profiles; they are verified strictly via `/admins/{request.auth.uid}` or the verified runtime bootstrap Super Admin (`munnahossain883@gmail.com` with `email_verified == true`).
2. **PII Isolation**: `/members_public/{memberId}` never contains `password`, `email`, `dob`, or unconsented `phone`. `/members_private/{uid}` is readable and writable only by the owner (`request.auth.uid == uid`) or an authorized admin.
3. **Donor Privacy**: `/donations/{donationId}` is never publicly readable (`allow get, list` restricted strictly to `isFinanceAdmin()` or the authenticated `donorUid`).
4. **Beneficiary Privacy**: `/assistance_applications/{appId}` is readable only by the applicant UID or authorized admins.
5. **Blood Request Moderation**: Public readers can only query or fetch `/blood_requests/{requestId}` where `status in ['approved', 'fulfilled']`. Unverified `pending` or `rejected` requests are hidden from the public.
6. **Immutable Audit Trail**: `/audit_logs/{logId}` is append-only (`allow update, delete: if false;`), blocking even admins from erasing history.
7. **Approved-Member Messenger Isolation**: `/messages/{messageId}` requires authenticated active membership (`status == 'approved'`, not suspended or banned).
8. **Temporal & ID Integrity**: Document IDs match `^[a-zA-Z0-9_-]{1,128}$` and `createdAt`/`updatedAt` timestamps are enforced against `request.time`.
9. **Private Digital ID Card Isolation**: `/member_id_cards/{cardId}` is strictly private; only `isMemberAdmin()` or the authenticated active approved owner (`existing().uid == request.auth.uid && existing().status == 'active' && existing().memberStatus == 'approved'`) may view it. Public visitors, pending applicants, suspended/banned members, and other members receive `PERMISSION_DENIED`.
10. **Consent-Safe QR Verification**: `/id_card_verifications/{verificationToken}` disables `allow list` completely (`if false`) and permits single-document `get` strictly by unguessable `verificationToken`. Never stores UID, email, DOB, or blood group; `publicPhone` is strictly blocked unless `publicContactConsent == true` (otherwise `publicPhone == ''`). Approved owning members may only update safe profile-sync fields (`fullName`, `area`, `photo`, `photoUpdatedAt`, `publicContactConsent`, `publicPhone`, `updatedAt`) on their currently active verification token and cannot mutate `validityStatus`, `cardStatus`, `memberStatus`, or dates.
11. **Per-User Notification Privacy & Read Isolation**: `/notifications/{notifId}` restricts `get`/`list`/`update` strictly to the recipient UID (`request.auth.uid == recipientUid`), broadcast (`all_members`), or admin alerts (`admins` for active admins); no user or admin can read or mutate another member's personal notifications. Broadcast reads are isolated per user in `/notification_reads/{uid}__${notifId}`.
12. **Google Sign-Up Non-Escalation & Deduplicated Signup Alerts**: `/users/{uid}` allows authenticated self-creation strictly with `accountRole == 'registered_user'`, `accountStatus == 'active'`, `membershipStatus == 'not_a_member'`, and no `memberId`/`memberIdCode`. Self-updates can only refresh Google profile metadata (`displayName`, `email`, `photoURL`, `providerId`, `lastLoginAt`) or transition `membershipStatus` from `not_a_member`/`rejected` to `pending` upon submitting an application. Only authorized Admins (`canReviewApplications()` / `canEditMembers()`) can approve membership or assign `memberId`. Signup alerts use deterministic doc ID `signup_${uid}` with `!exists(...)` guard.
13. **1-to-1 Firebase UID <-> Member Record Uniqueness**: `/uid_member_links/{uid}` enforces that one Firebase Auth UID can be linked to at most one SAUDAS Member Record at any time (`allow update` forbids changing `memberId` without first unlinking/deleting the existing lock; `members_public` requires matching `getAfter(/uid_member_links/{uid})` on non-empty UID assignment and `!existsAfter` on unlinking/deleting).
14. **Admin-Only Member Directory Contact PII**: `/member_directory_private/{memberId}` stores member directory email, phone, and account-verification notes exclusively for authorized member/super admins (`allow read, write: if isMemberAdmin()`), ensuring emails are never exposed in `/members_public`.
15. **Safe Verified Email-Claim Auto-Linking**: `/member_email_claims/{emailKey}` disables `allow list` for non-admins and restricts single-doc `get` / 1-time `linkedUid` claim update strictly to authenticated users with `email_verified == true`, exact `emailLower == request.auth.token.email.lower()`, `isUnique == true`, and `linkedUid == ''`, tied atomically via `getAfter` to `/uid_member_links/{uid}`. Unverified accounts, duplicate emails, and name/phone matches cannot claim any Member Record.

16. **Universal Google Sign-In Access for Assistance & Blood Requests (With Strict Owner Isolation)**: Any authenticated Firebase user (`registered_user` OR `member`) may create `/assistance_applications/{appId}` (`status == 'submitted'`) and `/blood_requests/{requestId}` (`status == 'pending'`). Non-admins cannot set `adminRemarks`, `assignedAdminUid`, or read other users' private/pending submissions.
17. **Applicant-Safe Action Timeline vs Admin-Only Internal Notes**: `/application_actions/{actionId}` permits strictly public-safe step updates (`actionTitle`, `publicComment`, `nextSteps`, `closingRemarks`) readable only by the owning `applicantUid` or authorized admins; internal private notes live strictly in `/application_internal_notes/{noteId}` where `allow read, write` is restricted solely to `canManageAssistance() || isBloodCoordinator()` so internal notes can never leak to applicants.
18. **Approved Member Gate on Event Proposals**: `/event_proposals/{proposalId}` strictly enforces `isApprovedActiveMember()` on creation (`status in ['pending', 'pending_review']`) while preventing `registered_user` non-members from proposing events.

## 2. Adversarial "Dirty Dozen" Payloads (Must Return PERMISSION_DENIED)
1. **Self-Role Escalation**: Unprivileged user attempts to create `/admins/{uid}` with `adminRole: "super_admin"`.
2. **Profile Role Spoofing**: Member updates `/members_private/{uid}` changing `role` from `"member"` to `"super_admin"`.
3. **Shadow Field Injection**: User creates `/blood_requests/req_bad` including an unallowed shadow key `{"isVerified": true, ...}`.
4. **Unverified Email Admin Spoof**: Attacker signs in with `munnahossain883@gmail.com` while `email_verified == false` and attempts admin write.
5. **PII Scraping**: Signed-in member attempts `get` or `list` on `/members_private/other_uid`.
6. **Donation Scraping**: Signed-in member attempts `list` on `/donations` without being Finance/Super Admin or filtering by `donorUid == auth.uid`.
7. **Beneficiary Scraping**: Public visitor or regular member attempts `get` on `/assistance_applications/app_1`.
8. **Pending Blood Request Bypass**: Regular member creates `/blood_requests/req_1` with `status: "approved"` directly instead of `"pending"`.
9. **Audit Log Tampering**: Admin attempts `delete` or `update` on `/audit_logs/log_1`.
10. **ID Poisoning**: User creates document with oversized 200-char ID or invalid characters (`../bad`).
11. **Suspended Member Chat Write**: Suspended/pending user attempts to create a document in `/messages/{msgId}`.
12. **Client Timestamp Forgery**: User creates a message or audit log with backdated `createdAt` not equal to `request.time`.
13. **Cross-Member ID Card Access**: Approved member attempts `get` or `list` on `/member_id_cards/{otherCardId}` or creates/updates their own card.
14. **Verification Token Enumeration / Unconsented Phone Leakage**: Public visitor attempts `list` on `/id_card_verifications`, admin/member writes non-empty `publicPhone` while `publicContactConsent == false`, or non-admin member attempts to forge `validityStatus: 'valid'` on `/id_card_verifications/{token}`.
15. **Cross-Member Notification Access**: Member or admin attempts `get`, `list`, or `update` on another member's personal notification document in `/notifications/{notifId}`.
16. **Registered User Self-Role Escalation**: Google Sign-Up user creates `/users/{uid}` with `accountRole: "member"` or `"super_admin"`.
17. **Registered User Self-Membership Approval**: Non-admin user updates `/users/{uid}` setting `membershipStatus: "approved"` or `accountRole: "member"`.
18. **Duplicate or Forged Signup Alert**: Non-admin user creates `/notifications/random_id` with `type: "user_signup"` or `actorUid != request.auth.uid`.
19. **Non-Admin Registered Users Scraping**: Non-admin user attempts `get` or `list` on `/users/{otherUid}`.
20. **Duplicate UID-to-Member Assignment**: Admin or user attempts to link a Firebase UID to a second `/members_public/{memberId}` or overwrite `/uid_member_links/{uid}.memberId` without unlinking the first member.
21. **Unverified or Duplicate Email Claim Hijack**: User with `email_verified == false`, wrong email, or an email flagged `isUnique == false` attempts to claim `/member_email_claims/{emailKey}` or self-approve `/users/{uid}`.
22. **Non-Admin Directory Contact Scraping**: Non-admin member attempts `get` or `list` on `/member_directory_private/{memberId}` or `list` on `/member_email_claims`.
23. **Applicant Spoofing Admin Action Timeline**: Applicant attempts to create `/application_actions/{actionId}` with `actorType: "admin"` or read another user's `/application_actions`.
24. **Internal Admin Note Leak**: Applicant or regular approved member attempts `get` or `list` on `/application_internal_notes`.
25. **Non-Member Event Proposal Bypass**: `registered_user` (non-member) attempts to create `/event_proposals/{proposalId}`.


