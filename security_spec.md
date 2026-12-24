# Security Specification — WazzimaGiygg Core

## 1. Data Invariants
1. `publicUsers/{uid}` never stores email/PII, blocks self-assigned `admin`, prevents blocked/banned users from retaining elevated roles, and restricts bureaucrats and promoted admins from modifying `admin` accounts or granting `admin`.
2. `privateUsers/{uid}` (and `desktopIcons`) is strictly isolated to `uid` or authorized governance staff; `email` is bound to `request.auth.token.email` on creation and immutable on update.
3. Draft wiki pages (`status == "draft"`) can only be read, edited, or deleted by their `authorId` or root/marker `admin`.
4. Protected (`status == "protected"`) and archived (`status == "archived"`) pages cannot be edited or deleted by regular editors.
5. `pages/{pageId}/revisions/{revisionId}` is immutable, gated by parent page permissions (`getAfter`), and enforces `revisionNumber == parent.revisionCount`.
6. `pages/{pageId}/votes/{voterUid}` is restricted to published/protected pages and `voterUid == request.auth.uid`; updates to `pages/{pageId}.rating` must match the exact atomic delta of the caller's vote document (`get`/`getAfter`), preserving `updatedAt`.
7. `pages/{pageId}.viewsCount` increments preserve `updatedAt` so page views never falsely mark verified articles as modified.
8. `notifications/{notificationId}` creation requires `isActiveEditor()`, `actorId == request.auth.uid`, validated `pageId`, and (for cross-user notices) an existing recipient in `publicUsers` plus either staff role or an existing/created wiki page reference.
9. `recentChanges/{changeId}` creation verifies the parent `pageId` exists (`exists`/`existsAfter`), enforces valid `pageSlug`, and blocks pre-setting `patrolled`/`patrolledBy`/`patrolledAt`.
10. `seedMeta/{docId}` restricts `extensions`, `bots`, and `templates` bootstrap markers to admins/bureaucrats.
11. `userAuditLogs/{logId}` verifies `actorRole` matches the caller's actual database role.
12. All URL fields (`photoURL`, `authorPhoto`, `infoboxBanner`) reject `javascript:` / `data:` schemes at the rules layer, and `wikiImages` enforces `sizeBytes >= payloadJson.size()`.

## 2. Dirty Dozen Malicious Payloads
1. **Bureaucrat Privilege Escalation**: `bureaucrat` updating `publicUsers/userA` with `{ role: "admin" }` or demoting an `admin` -> `PERMISSION_DENIED`.
2. **Email Spoofing in `privateUsers`**: `userA` updating `privateUsers/userA.email` to founder's email -> `PERMISSION_DENIED`.
3. **Spoofed / Spam Notification**: banned user or editor creating `notifications/n1` targeting `userB` with `actorId: "admin"` or `pageId: ""` -> `PERMISSION_DENIED`.
4. **Fake Revision Injection**: editor creating `pages/protectedPage/revisions/rev-99` -> `PERMISSION_DENIED`.
5. **Infinite Vote Inflation**: user with existing vote updating `pages/p1.rating` by `+2` without mutating `votes/{uid}` -> `PERMISSION_DENIED`.
6. **Vote on Draft**: user creating `pages/draftPage/votes/{uid}` -> `PERMISSION_DENIED`.
7. **Orphaned Recent Change**: editor creating `recentChanges/rc1` pointing to non-existent `pageId` or with `patrolled: true` -> `PERMISSION_DENIED`.
8. **System Seed Lockout**: non-admin editor creating `seedMeta/extensions` -> `PERMISSION_DENIED`.
9. **Audit Role Forgery**: `bureaucrat` creating `userAuditLogs/l1` with `actorRole: "admin"` -> `PERMISSION_DENIED`.
10. **Dangerous URL Scheme**: user setting `photoURL: "javascript:alert(1)"` or `infoboxBanner: "data:text/html,..."` -> `PERMISSION_DENIED`.
11. **Blocked Account Retaining Admin Role**: update setting `{ status: "banned", role: "bureaucrat" }` -> `PERMISSION_DENIED`.
12. **Poisoned ID / Shadow Field**: `pages/` + `"a".repeat(200)` or `{ ..., isVerified: true }` -> `PERMISSION_DENIED`.
