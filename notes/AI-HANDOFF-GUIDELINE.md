# Noodle — AI Model Handoff & Continuation Guideline

> **Purpose:** Use this document to onboard any AI coding assistant (Claude, GPT, Gemini, Cursor, etc.) in a brand-new chat so it can continue work on the Noodle Support + ERPNext integration without re-auditing the codebase or breaking completed invariants.

---

## 1. Quick-Start Copy-Paste Prompt (Paste into Any New Chat)

```text
You are continuing engineering work on the Noodle (BTB) delivery platform at:
/Users/alaaeallam/dev/enatega/Noodle

Before making any edits:
1. Read /Users/alaaeallam/dev/enatega/Noodle/notes/AI-HANDOFF-GUIDELINE.md completely.
2. Run `cd /Users/alaaeallam/dev/enatega/Noodle/apps/api && npm test` to confirm all existing Phase 0 + Phase 1 + Phase 2 + Phase 3 tests pass (25/25).
3. Summarize what is already completed (Phases 0, 1, 2 & 3), confirm our target task, and list any files you plan to inspect or modify.

Hard rules:
- apps/api uses CommonJS (require/module.exports) and ESLint standard style (no semicolons, single quotes, space-before-function-paren: never).
- Never replace Noodle's Node/GraphQL/MongoDB backend with ERPNext. Noodle is live operational truth; ERPNext is finance/back-office; Chatwoot + n8n is customer support.
- Always guard `order.user === null` (POS orders have no app User).
- Do not break existing GraphQL mutation signatures used by mobile/web clients.
- Add unit tests for every new module/route and keep `npm test` runnable offline without live MongoDB or Redis.

Current task: <DESCRIBE PHASE 4 OR SCALING TASK HERE>
```

---

## 2. Project Snapshot & Architecture Principles

- **Repository:** `/Users/alaaeallam/dev/enatega/Noodle` (Enatega-based multi-vendor food & grocery delivery monorepo).
- **Apps:**
  - `apps/api` — Node.js (CommonJS), Express 4, Apollo Server 5 (GraphQL + WebSocket subscriptions), Mongoose 6 (MongoDB), Bull (Redis).
  - `apps/app` — Customer mobile app (Expo / React Native).
  - `apps/rider` — Rider mobile app (Expo / React Native).
  - `apps/store` — Restaurant/store mobile app (Expo / React Native).
  - `apps/web` — Customer website (Next.js 15).
  - `apps/admin` — Admin & dispatch web dashboard (Next.js 15).

### Core Separation of Concerns
```text
Channels (WhatsApp, App, Web)
  └──▶ Chatwoot (Support Inbox & Agents)
         ├──▶ n8n (Bot flows, Arabic/Franco/Voice) ──▶ Noodle /support/* REST API
         └──▶ Noodle Admin Sidebar (/support/sidebar) ──▶ Noodle API + MongoDB (Live Truth)
                                                            └──▶ Bull (erp-sync) ──▶ ERPNext (Finance)
```

- **Noodle (MongoDB):** Live order status, GPS rider tracking, delivery zones, checkout, carts, rider/restaurant wallets.
- **Chatwoot:** Omnichannel support conversations (WhatsApp Cloud API, in-app widget, web widget).
- **n8n:** Conversational bot orchestration (intent detection, Arabic dialect & voice transcription, handoff to human teams).
- **ERPNext:** Finance & back-office system of record (Journal Entries, Payment Entries, supplier/employee ledgers, VAT reporting).

### Confirmed Business Decisions
1. **Business Model:** Multi-vendor marketplace (3rd-party restaurants). Noodle earns `marketplaceCommission` on `netItemsSubtotal` (after coupon discount) plus `deliveryFee`.
2. **Riders:** Salaried employees. `deliveryFee` is platform revenue (and a rider performance metric only); **only `tipping`** is credited to the rider's wallet.
3. **Production Payments:** Cash on Delivery (`COD`) + Egyptian payment gateway (**Paymob / Kashier** planned in Phase 4). Existing Stripe/PayPal routes are secured and retained.
4. **Tax & Compliance:** VAT is tracked separately in ERPNext (`VAT Payable`, never counted as platform profit). Egyptian ETA e-invoicing / e-receipts are deferred to Phase 4.

---

## 3. Completed Work — Phase 0 (Security, State Machine & Money Integrity)

All Phase 0 code is implemented and verified in `apps/api`:

| Area | Files Created / Modified | What It Guarantees |
|---|---|---|
| Server-side pricing | `helpers/orderPricing.js` | Ignores client-supplied `taxationAmount`, `deliveryCharges`, and `orderDate`. Computes `itemsSubtotal`, `discountAmount`, `netItemsSubtotal`, `deliveryCharges` (`pickup=0`, `fixed`, `perKM` min 1 km), `taxationAmount` on `(netItemsSubtotal + deliveryCharges)`, validated non-negative `tipping`, and `computeDeliveredEarnings`. |
| State machine & settlement | `helpers/orderState.js` | Enforces `ALLOWED_TRANSITIONS` and blocks exits from `TERMINAL_STATUSES` (`DELIVERED`, `CANCELLED`, `COMPLETED`). Records `statusHistory[]`. Atomic order numbering via `generateNextOrderId` (`$inc`). Idempotent `settleDeliveredOrder` guarded by unique `Earnings.orderId` (`11000` no-op). |
| Models & GraphQL | `models/order.js`, `models/earnings.js`, `models/stripe.js`, `models/paypal.js`, `graphql/schema/index.js`, `graphql/resolvers/merge.js` | Fixed per-document `orderDate` (`Date.now`) and `deliveryAddress.id` (`() => v4()`). Added `unique: true` on `Order.orderId` and `Earnings.orderId`. Added financial snapshot fields + `statusHistory` to `Order` type. Removed un-awaited `orderSchema.pre('save')` wallet hook. |
| Resolver security | `graphql/resolvers/order.js`, `restaurant.js`, `rider.js`, `dispatch.js`, `chat.js` | Role & ownership checks on `updateOrderStatus`, `updatePaymentStatus`, `getOrdersByDateRange`, `muteRing`, `acceptOrder`, `cancelOrder`, `orderPickedUp` (pickup-only), `markOrderReadyForPickup`, `updateOrderStatusRider`, `assignOrder` (atomic `findOneAndUpdate`), `dispatch.assignRider`, `chat`, and `sendChatMessage`. Added `AuditLog` entries and `order.user === null` guards for POS orders. |
| Payment routes | `routes/stripe.js`, `routes/paypal.js` | `/stripe/success` verifies `session.payment_status === 'paid'` with Stripe API; `/stripe/webhook` initializes Stripe before `constructEvent`; `/stripe/create-checkout-session` applies `discountAmount` via Stripe coupon; duplicate `orderId` (`11000`) handled idempotently. |
| Tests | `package.json`, `test/phase0.test.js` | `npm test` runs `node --test test/*.test.js`. 8 Phase 0 test suites pass offline. |

---

## 4. Completed Work — Phase 1 (Support API + Outbox + ERPNext Sync Queue)

All Phase 1 code is implemented and verified in `apps/api`:

### New & Updated Files
- `config.js` — Added `SUPPORT_API_TOKEN`, `ERPNEXT_SYNC_ENABLED`, `ERPNEXT_URL`, `ERPNEXT_API_KEY`, `ERPNEXT_API_SECRET`, `ERPNEXT_COMPANY`, `ERPNEXT_CURRENCY`, and `ERPNEXT_ACCOUNTS`.
- `models/integrationEvent.js` — Outbox collection (`idempotencyKey` unique, `eventType`, `entityType`, `entityId`, `orderId`, `payload`, `status`: `PENDING | PROCESSING | SYNCED | FAILED | DEAD_LETTER`, `attempts`, `lastError`, `externalDocType`, `externalDocName`, `syncedAt`).
- `helpers/erpClient.js` — `buildDeliveredOrderJournalEntry`, `buildPayoutPaymentEntry`, and `createErpClient` (checks `custom_noodle_ref` before `POST`).
- `queue/erpSync.js` — Lazy `ERP_SYNC_QUEUE` (only connects to Redis when `ERPNEXT_SYNC_ENABLED=true`), `recordIntegrationEvent`, `processIntegrationEvent` (`MAX_ATTEMPTS = 8` before `DEAD_LETTER`).
- `helpers/orderState.js` & `graphql/resolvers/withdrawRequest.js` — Emit `ORDER_DELIVERED` on settlement and `PAYOUT_TRANSFERRED` when a withdrawal becomes `TRANSFERRED`.
- `middleware/is-support-auth.js` — Constant-time `SUPPORT_API_TOKEN` auth (`SUPPORT_BOT`) + `ADMIN_ROLES` JWT fallback, plus `normalizePhoneVariants` for Egyptian (`+20`/`01...`) and Saudi (`+966`/`05...`) phone formats.
- `routes/support.js` & `app.js` — Mounted `/support/*` REST endpoints and allowed `X-Support-Agent` CORS header.
- `test/phase1.test.js` — 6 Phase 1 test suites pass offline.

---

## 4B. Completed Work — Phase 2 (Proactive Watchers, Chatwoot Sidebar & n8n Bot)

All Phase 2 code is implemented and verified across `apps/api` and `apps/admin`:

### Backend Watchers & Notifier (`apps/api`)
- `config.js` — Added `SUPPORT_WATCHERS_ENABLED`, `SUPPORT_WEBHOOK_URL`, `SUPPORT_WEBHOOK_SECRET`, `CHATWOOT_HMAC_SECRET`, `RESTAURANT_TIMEOUT_WARN_MIN` (5), `RESTAURANT_TIMEOUT_CANCEL_MIN` (10), `NO_RIDER_ALERT_MIN` (15), `LATE_DELIVERY_GRACE_MIN` (10), and `STRIPE_ORPHAN_MIN` (5).
- `models/order.js` — Added `supportAlerts` (`pendingWarnedAt`, `noRiderAlertedAt`, `lateAlertedAt`) to prevent duplicate proactive alerts.
- `helpers/supportNotifier.js` — `computeChatwootIdentityHash` (HMAC-SHA256 for widget identity) and `emitSupportAlert` (signed `X-Noodle-Signature` webhook alerts).
- `queue/supportWatchers.js` & `app.js` — Lazy `SUPPORT_WATCHERS_QUEUE` (gated by `SUPPORT_WATCHERS_ENABLED=true`) + 4 sweeps: `sweepPendingRestaurantTimeouts`, `sweepUnassignedOrders`, `sweepLateDeliveries`, and `sweepStripeOrphans` (reusing exported helpers on `routes/stripe.js`).
- `routes/support.js` — Added `POST /support/watchers/run` to run sweeps on demand via n8n/admin.
- `test/phase2.test.js` — 6 Phase 2 test suites pass offline (20/20 total across Phases 0–2).

### Chatwoot Dashboard App Sidebar (`apps/admin`)
- `apps/admin/lib/services/supportApi.ts` — Typed REST client for `/support/*`.
- `apps/admin/app/support/support.css` & `apps/admin/app/support/sidebar/page.tsx` — Mobile/iframe-friendly sidebar (`320–420px`) listening to Chatwoot `appContext` `postMessage` events, displaying customer orders, EN/AR statuses, `LATE` flags, financial breakdown, `statusHistory`, ERPNext sync retry, order cancellation, and compensation coupon issuance.

### n8n WhatsApp Bot Workflow & Local Stack
- `apps/api/integrations/n8n-chatwoot-whatsapp-bot.json` — Importable n8n workflow handling Chatwoot `message_created` webhooks, optional voice-note transcription, `/support/customers/by-phone` lookup, Egyptian Arabic replies, and automatic agent handoff with private summary notes.
- `apps/api/integrations/docker-compose.support-erp.yml` — Local Docker Compose template for Chatwoot (`web` + `worker` + `postgres` + `redis`) and `n8n` wired to `host.docker.internal:8001`.

---

## 4C. Completed Work — Phase 3 (ERPNext Provisioning, Nightly Reconciliation & Ops Endpoints)

All Phase 3 code is implemented and verified in `apps/api`:

- `helpers/erpClient.js` — Extended with `listResource` and `listJournalEntriesByDate` for live ERPNext schema & ledger checks.
- `helpers/erpProvisioner.js` — Idempotent `checkCustomFields`, `ensureCustomFields` (`custom_noodle_ref` on `Journal Entry`, `Payment Entry`, `Sales Invoice`, `Supplier`, `Employee`), `verifyRequiredAccounts` (matches company-suffixed accounts like `Creditors - NDL`), `syncRestaurantsToSuppliers`, and `syncRidersToEmployees`.
- `scripts/setup-erpnext.js` & `package.json` (`npm run erp:setup`) — CLI supporting `--check`, `--apply`, and `--sync-parties`.
- `models/reconciliationReport.js` & `helpers/erpReconciliation.js` — Daily `ReconciliationReport` collection, `backfillMissingDeliveredEvents`, and `reconcileDate` (detects `MISSING_OUTBOX_EVENT`, `UNSYNCED_EVENT`, `MISSING_IN_ERPNEXT`, `AMOUNT_MISMATCH`, and emits `ERP_RECONCILIATION_MISMATCH` alert).
- `queue/erpSync.js` — Registers `NIGHTLY_RECONCILIATION` (`0 2 * * *` cron) inside lazy `getErpSyncQueue()`.
- `routes/support.js` — Added `GET /support/erp/reconciliation`, `POST /support/erp/reconciliation/run`, and `POST /support/erp/check-setup`.
- `test/phase3.test.js` — 5 Phase 3 test suites pass offline (25/25 total across Phases 0–3).

### Support REST API Reference (`/support/*`)
Auth: `Authorization: Bearer <SUPPORT_API_TOKEN>` (for n8n/Chatwoot bot) OR `Authorization: Bearer <ADMIN_JWT>`.

| Endpoint | Purpose | Key Behavior |
|---|---|---|
| `GET /support/customers/by-phone?phone=...` | Lookup customer & orders | Matches `User.phone` and POS `Order.customerPhone` across EG/KSA phone variants. Returns active + recent orders with `isLate`, `trackingUrl`, and Arabic/English labels. |
| `GET /support/orders/by-number/:orderId?phone=...` | Lookup by order code (e.g. `BTB-104`) | For `SUPPORT_BOT`, redacts `deliveryAddress`, `items`, `rider.phone`, `customerName`, `customerPhone` unless `?phone=` matches the owner. |
| `GET /support/orders/:id/timeline` | Full order audit view | Returns order, financial snapshot (`itemsSubtotal`, `discountAmount`, `netItemsSubtotal`, `deliveryCharges`, `taxRate`, `taxationAmount`, `tipping`, `orderAmount`), `statusHistory`, and `erpEvents`. |
| `POST /support/orders/:id/cancel` | Cancel order | Body `{ reason, allowAfterAccept }`. Returns `409` `{ requiresHandoff: true }` if status is past `PENDING` and `allowAfterAccept` is false. Emits `ORDER_CANCELLED_PAID` if `paymentStatus === 'PAID'`. Records `AuditLog`. |
| `POST /support/orders/:id/compensation-coupon` | Issue apology coupon | Body `{ discountPercent, reason }` (`1–50%`). Creates global coupon `COMP-<orderId>-XXXX` and logs `AuditLog`. |
| `GET /support/erp/events` | Monitor ERPNext outbox | Filters `?status=&orderId=&limit=`; returns events + status counts. |
| `POST /support/erp/events/:id/retry` | Retry failed ERP sync | Rejects `SYNCED` (`409`); resets `FAILED`/`DEAD_LETTER` to `PENDING` and re-enqueues if `ERPNEXT_SYNC_ENABLED=true`. |
| `GET /support/erp/reconciliation` | List daily reconciliation reports | Returns recent `ReconciliationReport` docs (`?limit=`, default 14, max 60). |
| `POST /support/erp/reconciliation/run` | Run reconciliation on demand | Body `{ date, backfillMissing }`. Validates `YYYY-MM-DD`, optionally backfills missing outbox events, compares Noodle vs ERPNext, and logs `AuditLog`. |
| `POST /support/erp/check-setup` | Verify ERPNext setup | Checks `custom_noodle_ref` fields + required Chart of Accounts in ERPNext (`503` if `ERPNEXT_URL` unset). |
| `POST /support/watchers/run` | Trigger support sweeps | Body `{ includeStripe }`. Runs restaurant timeout, unassigned order, late delivery, and optional Stripe orphan sweeps on demand; logs `AuditLog`. |

### ERPNext Accounting Mapping
- **`ORDER_DELIVERED` → `Journal Entry`** (`custom_noodle_ref = order_delivered:<orderMongoId>`):
  - **Debit:** `COD Cash Clearing` (for `COD`) or `Card Payment Clearing` (for online) = `orderAmount`.
  - **Credit:** `Creditors` (`Supplier`, restaurant) = `storeEarnings.totalEarnings` (`netItemsSubtotal - commission`).
  - **Credit:** `Marketplace Commission Income` = `platformEarnings.marketplaceCommission`.
  - **Credit:** `Delivery Fee Income` = `platformEarnings.deliveryCommission`.
  - **Credit:** `VAT Payable` = `platformEarnings.tax`.
  - **Credit:** `Rider Tips Payable` = `riderEarnings.tip`.
- **`PAYOUT_TRANSFERRED` → `Payment Entry`** (`custom_noodle_ref = payout_transferred:<withdrawRequestId>`):
  - **STORE:** `Supplier` payout from `Bank Account` to `Creditors`.
  - **RIDER:** `Employee` payout from `Bank Account` to `Rider Tips Payable`.

### Environment Variables (`apps/api/.env`)
- `JWT_SECRET` (required for JWT auth)
- `SUPPORT_API_TOKEN` (required before enabling `/support/*` for bots)
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` (required for Bull queues)
- `ERPNEXT_SYNC_ENABLED=false` (set `true` only once ERPNext is configured)
- `ERPNEXT_URL`, `ERPNEXT_API_KEY`, `ERPNEXT_API_SECRET`, `ERPNEXT_COMPANY`, `ERPNEXT_CURRENCY`
- Optional account name overrides: `ERPNEXT_ACCOUNT_COD_CLEARING`, `ERPNEXT_ACCOUNT_CARD_CLEARING`, `ERPNEXT_ACCOUNT_RESTAURANT_PAYABLE`, `ERPNEXT_ACCOUNT_COMMISSION_INCOME`, `ERPNEXT_ACCOUNT_DELIVERY_INCOME`, `ERPNEXT_ACCOUNT_VAT_PAYABLE`, `ERPNEXT_ACCOUNT_TIPS_PAYABLE`, `ERPNEXT_ACCOUNT_BANK`
- Phase 2 Support Watchers & Chatwoot: `SUPPORT_WATCHERS_ENABLED=false` (set `true` to enable Bull repeating jobs), `SUPPORT_WEBHOOK_URL`, `SUPPORT_WEBHOOK_SECRET`, `CHATWOOT_HMAC_SECRET`, `RESTAURANT_TIMEOUT_WARN_MIN` (`5`), `RESTAURANT_TIMEOUT_CANCEL_MIN` (`10`), `NO_RIDER_ALERT_MIN` (`15`), `LATE_DELIVERY_GRACE_MIN` (`10`), `STRIPE_ORPHAN_MIN` (`5`)

---

## 5. Customer Support Reference ("Where's My Order?" & Scenarios)

### 4-Layer Resolution Model
1. **Proactive:** Push notifications + WhatsApp utility templates on key transitions (`ACCEPTED`, `PICKED`, **delayed**, `DELIVERED`).
2. **Self-Service:** Live tracking screen (`/order/:id/tracking`) + "Help with this order" button opening chat with `orderId`.
3. **Bot (Chatwoot + n8n):** Identifies customer by WhatsApp phone → calls `GET /support/customers/by-phone` → replies in Egyptian Arabic / Gulf Arabic / Franco-Arabic / English (transcribe voice notes first). **Facts must come strictly from the API; never invent ETAs.**
4. **Human Agent:** Auto-handoff on late orders, complaints, post-accept cancellations (`requiresHandoff: true`), refunds, anger, or 2 failed bot turns, with a private note summarizing the order.

### Status Labels (`routes/support.js`)
| Status | English | Egyptian Arabic |
|---|---|---|
| `PENDING` | Waiting for restaurant confirmation | المطعم استلم الطلب وبانتظار التأكيد |
| `ACCEPTED` | Being prepared at the restaurant | المطعم بيجهز طلبك دلوقتي |
| `ASSIGNED` | Rider assigned and heading to restaurant | تم تعيين المندوب وفي طريقه للمطعم |
| `PICKED` | Out for delivery | الطلب في الطريق إليك |
| `DELIVERED` | Delivered | تم توصيل الطلب |
| `CANCELLED` | Cancelled | تم إلغاء الطلب |

### Key Exception Scenarios to Handle in Phase 2–4
- **Pre-checkout:** Out-of-zone (`deliveryBounds`), closed restaurant, coupon reason, paid card session with no Order (needs orphan reconciliation job).
- **PENDING timeout:** Restaurant hasn't accepted in 5 min → re-ring / alert dispatcher → auto-cancel at 10 min + refund + notify.
- **No rider:** Ready (`isReadyToPickUp`) with no `rider` after X min → alert dispatcher + proactive delay message.
- **On the way (`ASSIGNED`/`PICKED`):** Past `completionTime` → proactive apology + agent handoff; "Delivered but not received" → high-priority escalation (proof-of-delivery OTP/photo planned).
- **Post-delivery:** Missing/wrong/damaged items → bot collects photo → agent issues compensation coupon (`POST /support/orders/:id/compensation-coupon`) or refund.
- **POS orders:** `order.user` is `null`; always match via `customerPhone`.

---

## 6. Remaining Roadmap (What to Build Next)

- **Phase 2 — Support UI, Automation & Proactive Jobs (DONE):**
  - ✅ Chatwoot Dashboard App sidebar in `apps/admin` (`/support/sidebar`), proactive Bull/on-demand watchers (`queue/supportWatchers.js`, `POST /support/watchers/run`), `supportNotifier.js` (`computeChatwootIdentityHash` + signed webhook alerts), and importable n8n workflow (`apps/api/integrations/n8n-chatwoot-whatsapp-bot.json`).
  - *Optional scaling/app tasks:* Mount Chatwoot widget in `apps/app` & `apps/web` using `computeChatwootIdentityHash`, and replace in-memory `PubSub` (`helpers/pubsub.js`) with Redis PubSub before running >1 API instance.
- **Phase 3 — ERPNext Activation & Reconciliation (DONE — tooling & jobs ready):**
  - ✅ Provisioning helpers (`helpers/erpProvisioner.js`, `npm run erp:setup -- --check|--apply|--sync-parties`), `ReconciliationReport` model, `backfillMissingDeliveredEvents`, `reconcileDate` + nightly `0 2 * * *` Bull job, ops endpoints (`/support/erp/reconciliation*`, `/support/erp/check-setup`), and local Docker Compose template.
  - *When deploying to live ERPNext:* Run `npm run erp:setup -- --apply --sync-parties`, create any missing accounts reported, then set `ERPNEXT_SYNC_ENABLED=true`.
- **Phase 4 — Egypt Localization & Scale (Recommended Next):**
  - Integrate **Paymob / Kashier** payment & automated refund APIs (handle `ORDER_CANCELLED_PAID`).
  - Add rider COD cash-in-hand ledger (`cashCollected` vs handed over).
  - Add proof-of-delivery (OTP/photo) and Egyptian **ETA e-invoice / e-receipt** sync.
  - Mount Chatwoot widget in `apps/app` & `apps/web` (`computeChatwootIdentityHash`) and swap `helpers/pubsub.js` to Redis PubSub before scaling >1 API instance.

---

## 7. Hard Rules & Pitfalls for Any AI Model

1. **Test first & after edits:** Run `cd /Users/alaaeallam/dev/enatega/Noodle/apps/api && npm test` (must pass 25/25 offline) and `npx eslint` on edited/new files.
2. **Code style:** `apps/api` is CommonJS (`require`/`module.exports`), `standard` ESLint (`space-before-function-paren: ["error", "never"]`, 2 spaces, single quotes, no semicolons).
3. **Never connect to Redis/Mongo at import time:** Follow `queue/erpSync.js` (lazy initialization gated by feature flags) so tests and CLI checks never hang on sockets.
4. **Preserve GraphQL client compatibility:** Keep existing mutation/query arguments; compute financial numbers on the server.
5. **POS orders have `user: null`:** Always guard `if (order.user)` before calling `.toString()`, `User.findById`, `publishToUser`, or user notifications.
6. **Production index cleanup:** Clean up any legacy duplicate `orderId` documents in `orders` and `earnings` MongoDB collections before running unique index creation in production.
7. **Do not commit sensitive/untracked files:** Ignore `.DS_Store`, `Noodle-Security-Assessment-2026-08-18.pdf`, and verify `serviceAccountKey.json` / `.env` files before pushing.
