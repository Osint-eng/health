# Arogya Voice Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. Every document under `/users/{userId}` can only be read, created, or updated by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`, with no cross-user `list` queries allowed (`allow list: if false`).
2. A `/users/{userId}/savedRecords/{recordId}` record cannot exist unless the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
3. Identity fields (`uid`, `ownerUid`, `recordId`) and `createdAt` are immutable after creation; timestamps MUST equal `request.time`.
4. All string fields are strictly bounded with `.size()` and regex checks (`^[a-zA-Z0-9_\-]+$` on IDs), and shadow/extra keys are rejected by `hasAll` / `hasOnly` and `affectedKeys().hasOnly(...)`.
5. Terminal state locking: once `status` on a `SavedRecordDoc` becomes `'archived'`, no further updates are permitted.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Unauthenticated client reading `/users/user_1` or writing `/users/user_1/savedRecords/rec_1`.
2. **Unverified email write**: Authenticated user with `email_verified: false` creating `/users/uid1`.
3. **Cross-user profile read (PII leak)**: User `uid2` attempting `get` on `/users/uid1`.
4. **Collection scraping (`list /users`)**: Authenticated user calling `getDocs(collection(db, 'users'))`.
5. **Identity spoofing (`uid` mismatch)**: User `uid2` creating `/users/uid2` with `{ uid: 'uid1' }` or `/users/uid1/savedRecords/r1`.
6. **Subcollection `ownerUid` spoofing**: User `uid1` creating `/users/uid1/savedRecords/r1` with `{ ownerUid: 'uid2' }`.
7. **Shadow field injection**: User `uid1` sending `{ ..., isAdmin: true, role: 'admin' }` on create or update.
8. **Invalid path ID poisoning**: Creating `/users/uid1/savedRecords/bad..id$$$` failing `isValidId(recordId)`.
9. **Denial-of-Wallet oversized string**: Creating a `SavedRecordDoc` with a 10,000-char `summary` (> 4000 maxLength).
10. **Client-forged timestamp**: Creating or updating a record with `createdAt` or `updatedAt` != `request.time`.
11. **Immortal field mutation**: Updating `createdAt`, `recordId`, or `ownerUid` on an existing `SavedRecordDoc`.
12. **Post-terminal update**: Updating `title` or `summary` on a `SavedRecordDoc` whose `existing().status == 'archived'`.
