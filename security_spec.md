# Security Specification — SB Jewellers Baramatikar Staff Review Tracker

## Data Invariants
1. **Default Deny**: All unspecified Firestore paths deny read and write (`match /{document=**}`).
2. **Admin Identity**: Only the verified store owner email (`sbjewellersalandiho@gmail.com` with `email_verified == true`) can mutate `store_config`, create/update/delete `staff`, read/list/delete `reviews`, or create `manual`/`google_import` reviews.
3. **Public QR Review Submission (Create-Only)**: Unauthenticated customers scanning a staff member's QR code can ONLY create a document in `/reviews/{reviewId}` when:
   - `reviewId` matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars)
   - `staffId` references an **existing, active** `/staff/{staffId}` document
   - `staffName` matches the canonical `name` stored on `/staff/{staffId}`
   - `source == 'qr_scan'`
   - No `googleReviewId` shadow field is attached
   - `rating` is an integer between 1 and 5
   - `createdAt == request.time`
4. **No Public Review Scraping**: Unauthenticated users CANNOT `get`, `list`, `update`, or `delete` any review in `/reviews`.
5. **Strict Schema Enforcement**: Every write passes its `isValid[Entity]` helper with `keys().hasAll(...)`, `keys().hasOnly(...)`, type checks, and `.size()` caps.

## Dirty Dozen Adversarial Payloads
1. **Fake Admin Email (Unverified)**: `auth.token.email = "sbjewellersalandiho@gmail.com"`, `email_verified = false` writing `/store_config/main` → `PERMISSION_DENIED`.
2. **Guest Deleting Review**: Unauthenticated `DELETE /reviews/rev-1` → `PERMISSION_DENIED`.
3. **Guest Scraping Reviews**: Unauthenticated `LIST /reviews` → `PERMISSION_DENIED`.
4. **Orphan Staff Attribution**: Guest `CREATE /reviews/r1` with `staffId: "nonexistent"` → `PERMISSION_DENIED`.
5. **Staff Name Spoofing**: Guest `CREATE /reviews/r2` with real `staffId: "amit"` but `staffName: "Someone Else"` → `PERMISSION_DENIED`.
6. **Inactive Staff Review**: Guest `CREATE /reviews/r3` targeting `staffId` where `active == false` → `PERMISSION_DENIED`.
7. **Rating Out of Range**: Guest `CREATE /reviews/r4` with `rating: 6` or `rating: 0` or `rating: 4.5` → `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: Guest `CREATE /reviews/r5` with hardcoded past `createdAt` (`!= request.time`) → `PERMISSION_DENIED`.
9. **Shadow Field Injection**: Guest `CREATE /reviews/r6` adding `isVerified: true` → `PERMISSION_DENIED`.
10. **Source Forgery**: Guest `CREATE /reviews/r7` with `source: "google_import"` → `PERMISSION_DENIED`.
11. **Oversized Comment / ID Poisoning**: Guest `CREATE /reviews/<1500-char-id>` or `comment` with `500` chars → `PERMISSION_DENIED`.
12. **Guest Mutating Config or Staff**: Unauthenticated `CREATE /staff/hacker` or `UPDATE /store_config/main` → `PERMISSION_DENIED`.
