# Security Specification — 4-Firm Business Billing Suite

## Data Invariants
1. Access is restricted strictly at both the Auth Gate and Firestore Security Rules layers to verified (`email_verified == true`) Google accounts in the 4-account allowlist (`assamnetsolutions@gmail.com`, `rajibhussaindbr@gmail.com`, `aquapets.dbr@gmail.com`, `prokritsolutions@gmail.com`).
2. All firm records are strictly partitioned under `/workspaces/{workspaceId}/...` where `workspaceId` must be one of `['primary', 'aqua-pets', 'dcg', 'prokrit']`.
3. Every single-document ID (`billId`, `receiptId`, `cardId`, `customerId`, `presetId`, `ownerId`) must pass `isValidId()` (`^[a-zA-Z0-9_-]+$`, `1..128` chars).
4. `ownerId`, `workspaceId`, `createdByEmail`, and `createdAt` are immutable once valid; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. No shadow/ghost fields may be added on create (`hasAll` + `hasOnly`) or update (`affectedKeys().hasOnly(...)`).
6. Bounded sizes are enforced on all strings, arrays (`terms <= 8`, `items <= 100`, `services <= 6`), numbers, and base64 image data URLs (`<= 95000` bytes).
7. Every `allow list` query enforces `resource.data.workspaceId == workspaceId` so cross-workspace scraping is rejected by the rules.

## Adversarial Payloads Denied (`PERMISSION_DENIED`)
1. Unauthenticated read or write on any `/workspaces/{workspaceId}/...` path -> `PERMISSION_DENIED`.
2. Non-allowlisted Google account accessing `/workspaces/dcg/bills/...` -> `PERMISSION_DENIED`.
3. Allowlisted email with `email_verified: false` writing `/workspaces/dcg/settings/profile` -> `PERMISSION_DENIED`.
4. Unknown `workspaceId` (e.g., `/workspaces/other/bills/b1`) -> `PERMISSION_DENIED`.
5. Spoofed `ownerId` (`ownerId != request.auth.uid`) on document creation -> `PERMISSION_DENIED`.
6. Shadow field injection (e.g., `"isAdmin": true`) on create or update -> `PERMISSION_DENIED`.
7. Oversized `billNumber` or `customerName` string -> `PERMISSION_DENIED`.
8. Poisoned document ID containing `/` or `$` -> `PERMISSION_DENIED`.
9. Unbounded `items` array (`101` elements) -> `PERMISSION_DENIED`.
10. Client-forged `createdAt` or `updatedAt` timestamp (`!= request.time`) -> `PERMISSION_DENIED`.
11. Signature or card image MIME injection (e.g., `data:text/html;base64,...`) -> `PERMISSION_DENIED`.
12. Negative `grandTotal` or out-of-range `gstRate` (`> 100`) -> `PERMISSION_DENIED`.
