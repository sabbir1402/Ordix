# FlexiLedger OMS — Security Specification & Invariants

## 1. Data Invariants
1. **Identity Integrity**: Every user profile `uid` must match `request.auth.uid`. Non-admin users may only register with `roleKey: 'pending'` and can never modify `roleKey`, `isActive`, or `businessIds`.
2. **PII Isolation**: User email and phone reside strictly inside `/user_profiles/{uid}/private/info` and are readable only by the owning user or verified Super Admin.
3. **Immutable Audit Trail**: `/audit_logs/{logId}` is strictly append-only. No role—including Super Admin—may update or delete audit records.
4. **Payment & Ledger Consistency**: Creating a payment under `/orders/{orderId}/payments/{paymentId}` requires a positive amount (`> 0`), a valid payment method (`cash`, `bkash`, `nagad`, `bank_transfer`), and an atomic update (`getAfter`) to the parent order's `paidAmount`, `dueAmount`, and `paymentStatus`.
5. **Operator Data Boundary**: Designers and Press Operators can only list and inspect orders and job assignments explicitly assigned to their `uid`, and may only update `workflowStage`, `proofStatus`, `designFileUrl`, `notes`, and `updatedAt` (never payment or pricing fields).
6. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`.

## 2. Adversarial Test Matrix ("Dirty Dozen")
1. **Self-Assigned Admin**: Non-admin creates `/user_profiles/{uid}` with `roleKey: 'super_admin'` -> **DENIED**.
2. **Role Escalation Update**: Sales employee updates own profile to `roleKey: 'super_admin'` -> **DENIED**.
3. **Shadow Field Injection**: Attacker adds `isVerified: true` to an order payload -> **DENIED** (`hasOnly`).
4. **Audit Log Tampering**: Admin attempts `update` or `delete` on `/audit_logs/{logId}` -> **DENIED**.
5. **Negative Payment Injection**: Accountant creates payment with `amount: -500` -> **DENIED**.
6. **Orphan Payment**: Payment created for a non-existent `orderId` -> **DENIED** (`exists`).
7. **Unverified Admin Email Spoof**: Caller presents admin email with `email_verified: false` -> **DENIED**.
8. **Operator Financial Mutation**: Press Operator tries to alter `totalAmount` or `paidAmount` on assigned order -> **DENIED** (`affectedKeys().hasOnly`).
9. **Auditor Write Attempt**: Auditor tries to create an order or record a payment -> **DENIED**.
10. **ID Poisoning**: Document created with 200-char ID or invalid characters -> **DENIED** (`isValidId`).
11. **PII Cross-Read**: Employee reads another user's `/user_profiles/{otherUid}/private/info` -> **DENIED**.
12. **Client Timestamp Forgery**: Order created with backdated `createdAt` not matching `request.time` -> **DENIED**.
