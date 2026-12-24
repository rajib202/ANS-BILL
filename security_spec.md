# Security Specification — Assam Net Solutions Bill Generator

## Data Invariants
1. Every document lives strictly under `/users/{uid}/...` and belongs exclusively to the authenticated, email-verified user whose `uid` matches both the path segment and `data.ownerId`.
2. Users cannot read, list, create, update, or delete any document under another user's `{uid}` namespace.
3. All document IDs (`uid`, `docId`, `assetId`, `billId`) must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars).
4. `ownerId` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. No shadow/ghost keys may be injected on create (`hasAll` + `hasOnly`) or update (`affectedKeys().hasOnly(...)`).
6. Business profile `terms` is bounded to `<= 8` items; `bills.items` is bounded to `<= 100` items; `signature.dataUrl` is capped at `<= 100000` bytes and must begin with `data:image/(png|jpeg|webp);base64,`.
7. `nextBillNumber` must be an integer `>= 1 && <= 99999999` and can be incremented atomically during a bill save batch.

## The Dirty Dozen Adversarial Payloads
1. Cross-user read: User B requests `GET /users/userA/bills/bill1` -> `PERMISSION_DENIED`.
2. Cross-user list: User B requests `LIST /users/userA/bills` -> `PERMISSION_DENIED`.
3. Spoofed ownerId: User A writes `/users/userA/bills/b1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. Shadow field injection: User A creates a bill containing `"isAdmin": true` -> `PERMISSION_DENIED`.
5. Unverified email write: User A (`email_verified: false`) writes `/users/userA/bills/b1` -> `PERMISSION_DENIED`.
6. Oversized billNumber: `billNumber` string length `500` -> `PERMISSION_DENIED`.
7. Poisoned ID path: `billId` containing `$bad..id!` -> `PERMISSION_DENIED`.
8. Unbounded items array: `items` list with `101` elements -> `PERMISSION_DENIED`.
9. Forged timestamp: `createdAt` set to a client past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. Immutable ownerId tamper on update: changing `ownerId` on an existing bill -> `PERMISSION_DENIED`.
11. Signature MIME injection: `dataUrl` set to `"data:text/html;base64,PHNjcmlwdD4="` -> `PERMISSION_DENIED`.
12. Negative/out-of-range GST rate: `gstRate: 150` or `grandTotal: -50` -> `PERMISSION_DENIED`.
