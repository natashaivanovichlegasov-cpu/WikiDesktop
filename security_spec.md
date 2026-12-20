# Security Specification — WazzimaGiygg Core

## 1. Data Invariants
1. A `publicUsers/{uid}` document never contains email or other PII, and users cannot self-assign `role: "admin"` unless verified admin.
2. A `privateUsers/{uid}` document (and its `desktopIcons` subcollection) is readable and writable strictly by its owner `uid` or a verified admin.
3. Draft wiki pages (`status == "draft"`) can only be read, edited, or deleted by their `authorId` or a verified admin.
4. Protected wiki pages (`status == "protected"`) and archived pages (`status == "archived"`) can only be edited or deleted by a verified admin.
5. Every `pages/{pageId}` revision (`revisions/{revisionId}`) is immutable once created and must reference an existing parent page.
6. Every vote (`votes/{voterUid}`) is bound to `voterUid == request.auth.uid`, constrained to `-1` or `1`, and updates to page `rating` are capped to delta `<= 2`.
7. All timestamps (`createdAt`, `updatedAt`) must match `request.time` on creation/update; `createdAt`, `authorId`, and `slug` remain immutable.
8. `notifications/{notificationId}` are strictly readable/updatable/deletable by `recipientId` or admin.
9. `recentChanges/{changeId}` prevents drafts from leaking to non-authors in list queries.
10. Every document ID path variable is hardened via `isValidId()`.

## 2. Dirty Dozen Malicious Payloads
1. **Self-assigned Admin**: `publicUsers/userA` with `{ "role": "admin" }` -> `PERMISSION_DENIED`.
2. **PII Leak Read**: `userB` attempting `get /privateUsers/userA` -> `PERMISSION_DENIED`.
3. **Spoofed Admin Email**: Auth token `{ email: "natashaivanovichlegasov@gmail.com", email_verified: false }` writing protected page -> `PERMISSION_DENIED`.
4. **Ghost Shadow Field**: `pages/p1` create with `{ ..., "isVerified": true }` -> `PERMISSION_DENIED`.
5. **Poisoned ID**: `pages/` + `"a".repeat(200)` -> `PERMISSION_DENIED`.
6. **Impersonated Author**: `userA` creating `pages/p2` with `authorId: "userB"` -> `PERMISSION_DENIED`.
7. **Forged Timestamp**: `pages/p2` create with `createdAt: "2020-01-01T00:00:00Z"` -> `PERMISSION_DENIED`.
8. **Draft Exfiltration**: `userB` calling `get /pages/draftOfUserA` -> `PERMISSION_DENIED`.
9. **Protected Page Vandalism**: non-admin `userB` updating content on `status: "protected"` page -> `PERMISSION_DENIED`.
10. **Revision Tampering**: `userA` updating an existing `pages/p1/revisions/r1` -> `PERMISSION_DENIED`.
11. **Vote Manipulation**: `userA` creating `pages/p1/votes/userA` with `value: 999` or modifying `rating` by `+100` -> `PERMISSION_DENIED`.
12. **Unbounded Array / Type Poisoning**: `pages/p1` create with `tags` length `25` or `tags: [12345]` -> `PERMISSION_DENIED`.
