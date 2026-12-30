# RoadGuard Firestore Security Specification

## 1. Data Invariants
1. **No PII on Public Hazards**: `/hazards/{hazardId}` never stores emails, phone numbers, or vehicle numbers. Public reads return only hazard metadata and anonymized `reporterLabel`.
2. **Identity Integrity**: Every hazard's `reporterId` must equal `request.auth.uid` on creation and remain immutable on update.
3. **No Self-Assigned Roles**: Newly created `/users/{uid}` profiles must always have `role == 'user'`. Only an administrator can change `role`.
4. **Atomic Verification Counting**: Creating `/hazards/{hazardId}/verifications/{uid}` requires the parent hazard to exist, not be `fixed`, and atomically increment `verificationCount` by exactly `1` in the same batch (`getAfter()`).
5. **High-Confidence Threshold**: Non-admin community verification may only move `status` from `'pending'` to `'verified'` when `verificationCount >= 5`.
6. **Terminal State Locking**: Once a hazard reaches `status == 'fixed'`, non-admin users cannot edit, re-verify, or revert it.
7. **Server Timestamps Only**: `createdAt`, `updatedAt`, `joinedAt`, `confirmedAt` must match `request.time`.

## 2. Dirty Dozen Malicious Payloads
1. **Ghost Field Injection on Hazard Create**: `{ ..., isAdminApproved: true }` → rejected by `hasOnly(...)`.
2. **Identity Spoofing on Hazard Create**: `{ ..., reporterId: "other-uid" }` → rejected by `reporterId == request.auth.uid`.
3. **Self-Role Escalation on Profile Create**: `{ uid: me, role: "admin", ... }` → rejected by `incoming().role == 'user'`.
4. **Role Escalation on Profile Update**: `{ role: "admin" }` → rejected by `incoming().role == existing().role`.
5. **Premature Status Promotion**: Community verifier sets `status: "verified"` with `verificationCount: 2` → rejected (`verificationCount >= 5`).
6. **Verification Count Manipulation**: Updating `verificationCount` by `+10` → rejected (`== existing + 1`).
7. **Orphan Verification Receipt**: Creating `/hazards/nonexistent/verifications/{me}` without atomic parent increment → rejected by `exists()` + `getAfter()`.
8. **Modifying Fixed Hazard**: Non-admin edits or verifies a hazard with `status == 'fixed'` → rejected by terminal state lock.
9. **ID Poisoning**: Creating hazard doc ID with 200 characters or invalid symbols (`../evil`) → rejected by `isValidId()`.
10. **String Overflow**: Hazard `title` with 5,000 characters → rejected by `size() <= 120`.
11. **Unverified Admin Email Spoof**: Token has admin email with `email_verified: false` → rejected by `email_verified == true`.
12. **PII Scrape Attempt**: Non-admin calls `get` on `/users/{otherUid}/private/info` or `list` on `/users` → rejected.
