# Noodle — AI Model Handoff & Continuation Guideline

> **Purpose:** Use this document to onboard any AI coding assistant (Claude, GPT, Gemini, Cursor, etc.) in a brand-new chat so it can continue work on the Noodle Support + ERPNext integration without re-auditing the codebase or breaking completed invariants.

---

## 1. Quick-Start Copy-Paste Prompt (Paste into Any New Chat)

```text
You are continuing engineering work on the Noodle (BTB) delivery platform at:
/Users/alaaeallam/dev/enatega/Noodle

Before making any edits:
1. Read /Users/alaaeallam/dev/enatega/Noodle/notes/AI-HANDOFF-GUIDELINE.md completely.
2. Run `cd /Users/alaaeallam/dev/enatega/Noodle/apps/api && npm test` to confirm all existing Phase 0 + Phase 1 + Phase 2 + Phase 3 + Phase 4 + security tests pass (43/43).
3. Summarize what is already completed (Phases 0, 1, 2, 3 & 4), confirm our target task, and list any files you plan to inspect or modify.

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
3. **Production Payments:** Cash on Delivery (`COD`) + Egyptian **Paymob Unified Checkout & Refund API** (implemented & deployed in Phase 4 across API, Web, and Customer App — ready for live Paymob merchant keys via `PAYMOB_*` env vars). Existing Stripe/PayPal routes are secured and retained.
4. **Tax & Compliance:** VAT is tracked separately in ERPNext (`VAT Payable`, never counted as platform profit). Egyptian **ETA e-Receipt v1.2** payload builder, validator, and Admin preview are implemented & deployed in Phase 4 (ready for live ETA POS credentials via `ETA_*` env vars).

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
- `test/phase2.test.js` — 8 Phase 2 test suites pass offline (22/22 total across Phases 0–2).

### Chatwoot Dashboard App Sidebar (`apps/admin`)
- `apps/admin/lib/services/supportApi.ts` — Typed REST client for `/support/*`.
- `apps/admin/app/support/support.css` & `apps/admin/app/support/sidebar/page.tsx` — Mobile/iframe-friendly sidebar (`320–420px`) listening to Chatwoot `appContext` `postMessage` events, requesting `chatwoot-dashboard-app:fetch-info` on mount, using same-site Admin SSO (`getToken()` deferred to client mount) or optional `Token` box, displaying customer orders, EN/AR statuses, `LATE` flags, financial breakdown, `statusHistory`, ERPNext sync retry, order cancellation, and compensation coupon issuance.

### Web Chat Widget (`apps/web`, `077edb1`)
- `apps/web/lib/ui/useable-components/chatwoot-widget/index.tsx` — `ChatwootWidget` loads `${baseUrl}/packs/js/sdk.js` (`https://support.alaaeallam.com`, `BTB Web Support` inbox `#3`, public `websiteToken: wuG13WcpAa87r5EWziNZ4Fzu`), normalizes Egyptian/Saudi phones to E.164 (`normalizePhoneE164`), syncs `ar`/`en` locale & `rtl`/`ltr` bubble position, automatically identifies signed-in customers (`$chatwoot.setUser` + `$chatwoot.setCustomAttributes`), and calls `$chatwoot.reset()` on sign-out.
- `apps/web/app/(localized)/layout.tsx` — Mounts `<ChatwootWidget />` globally across localized routes.
- `apps/web/lib/ui/screen-components/protected/profile/get-help/main/index.tsx` — Bilingual **"Chat with Live Support" / "تحدث مع خدمة العملاء مباشرة"** CTA opening `$chatwoot?.toggle("open")`.
- `apps/web/next.config.mjs` — Permits `https://support.alaaeallam.com` in CSP `media-src`.

### Mobile In-App Live Support (`apps/app`, `621c63a`, `db04bab`, OTA Live)
- `apps/app/src/screens/SupportChat/SupportChat.js` — Full-screen Chatwoot `sdk.js` WebView (`baseUrl: 'https://foodapp.alaaeallam.com'`, `BTB Web Support` inbox `#3`) calling `window.$chatwoot.setUser` + `setCustomAttributes` (`noodle_user_id`, `noodle_phone`, `order_id`, `ios_app`/`android_app`) + `toggle('open')` on `chatwoot:ready`, with E.164 phone normalization and external link handling.
- `apps/app/src/screens/Help/Help.js`, `styles.js`, `routes/index.js`, `HeaderIcons.js`, `OrderDetail.js` — Added red **"Chat with Live Support"** button, replaced hardcoded US WhatsApp number with live BTB WhatsApp **`+201550095956`** (pre-filling `orderNo` when opened from Order Detail), and registered the `SupportChat` stack route. Published to iOS/Android via GitHub Actions `OTA Update App` (`#48548648364`, `#48551962669`).

### n8n Workflows & Local Stack
- `apps/api/integrations/n8n-chatwoot-whatsapp-bot.json` — Importable n8n workflow (`cc453f2`, `db04bab`, live `Version ba92e446` on `dqFtVc0Iz9ZcEu25`) handling Chatwoot `message_created` webhooks: pauses automatically when a human agent is assigned (`conversation.meta.assignee`), ignores Evolution API's `+123456` system contact, extracts phone numbers (`01...`, `+20...`, `05...`) and order IDs (`BTB-104`, `6GB7K-53`) directly from customer message text (`Lookup Customer in Noodle` routing between `/support/customers/by-phone` and `/support/orders/by-number/:orderId`), supports `lookup.order` and zero-order accounts, handles Arabic/English/Franco thanks & greetings naturally, hides ETA/tracking links on terminal orders (`DELIVERED`/`COMPLETED`/`CANCELLED`, showing `وقت التوصيل` on delivered orders), and escalates complaints/late orders to human agents with private summary notes.
- `apps/api/integrations/n8n-noodle-support-alerts.json` — Receives Noodle proactive/reconciliation alerts (`POST /webhook/noodle-support-alerts`), verifies `X-Noodle-Signature` (`HMAC-SHA256` with `SUPPORT_WEBHOOK_SECRET`), and creates `private: true` alert conversations in Chatwoot's dedicated `Noodle Ops Alerts` inbox.
- `apps/api/integrations/n8n-noodle-watchers-cron.json` — 3-minute `scheduleTrigger` calling `POST /support/watchers/run` (`{ includeStripe: false }`), enabling proactive watchers with zero Redis/Bull overhead when `SUPPORT_WATCHERS_ENABLED=false`.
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
- `test/phase3.test.js` — 5 Phase 3 test suites pass offline (`test/security.test.js` adds 9 security regression tests; 36/36 total pass across `npm test`).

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
| `POST /support/orders/:id/refund` | Refund paid order | Body `{ amount?, reason? }`. Executes automated Paymob (or Stripe) refund for `PAID` orders, updates `paymentStatus: 'REFUNDED'`, and records `REFUND_ISSUED` outbox event. |
| `GET /support/orders/:id/eta-receipt` | ETA e-Receipt v1.2 preview | Builds & validates Egyptian ETA v1.2 receipt JSON against order financials & `ETA_SELLER` config; returns `{ orderId, etaEnabled, etaStatus, validation, receipt }`. |
| `GET /support/riders/cod-balances` | List rider COD balances | Returns active riders with `codCashInHand`, `codCashLimit`, `overLimit`, `tipWalletBalance`, and aggregate `totalCashInHand`. |
| `GET /support/riders/:id/cod-ledger` | Rider COD settlement ledger | Returns rider summary, `totals` (`totalCollected`, `totalHandedOver`, `totalAdjustments`, `ledgerBalance`), and recent `CodLedger` entries (`?limit=`). |
| `POST /support/riders/:id/cod-handover` | Record rider cash deposit | Body `{ amount, reference?, note?, allowOverpay? }`. Idempotent by `reference`; reduces `rider.codCashInHand`, creates `HANDOVER` ledger entry, and writes `AuditLog`. |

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
- Phase 4 Egypt Localization: `PAYMOB_ENABLED` (`false`), `PAYMOB_BASE_URL` (`https://accept.paymob.com`), `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_HMAC_SECRET`, `PAYMOB_INTEGRATION_IDS`, `POD_OTP_REQUIRED` (`false` — set `true` to enforce 4-digit OTP on rider delivery), `ETA_ENABLED` (`false`), `ETA_ENV` (`preprod`), `ETA_CLIENT_ID`, `ETA_CLIENT_SECRET`, `ETA_POS_SERIAL` (`NOODLE-POS-001`), `ETA_POS_OS_VERSION` (`Linux`), `ETA_SELLER_RIN`, `ETA_SELLER_NAME`, `ETA_BRANCH_CODE`, `ETA_ACTIVITY_CODE`, `ETA_BRANCH_GOVERNATE`, `ETA_BRANCH_CITY`, `ETA_BRANCH_STREET`, `ETA_BRANCH_BUILDING`

---

## 4D. Completed Work — Phase 4 (Egypt Localization: Paymob, Rider COD Ledger, Proof of Delivery OTP & ETA e-Receipt)

All Phase 4 backend (`4db8b19`, `Deploy API (VPS)` `#48557026651` `success`) and client UI (`b5a03b2`, all 4 CI/OTA pipelines `success`) changes are implemented, verified, and deployed:

### Backend (`apps/api` — `test/phase4.test.js` adds 7 test suites; `43/43` pass offline)
- **Paymob Egypt (`models/paymob.js`, `helpers/paymobClient.js`, `routes/paymob.js`, `graphql/resolvers/order.js`, `app.js`):** Unified Checkout intention flow (`GET /paymob/create-checkout-session`, `POST /paymob/create-intention`), HMAC-SHA512 verified webhook (`POST /paymob/webhook`) & redirect callback (`GET /paymob/callback`), `REFUND_ISSUED` integration outbox event, and automated refund support via `POST /support/orders/:id/refund`.
- **Rider COD Cash-Settlement Ledger (`models/codLedger.js`, `models/rider.js`, `helpers/codLedger.js`, `helpers/orderState.js`):** Tracks `rider.codCashInHand`, `rider.codCashLimit` (default `5000` EGP), `overLimit` status, idempotent `COLLECTED` / `HANDOVER` / `ADJUSTMENT` ledger entries, and `/support/riders/*` endpoints.
- **Proof of Delivery OTP (`helpers/proofOfDelivery.js`, `models/order.js`, `graphql/schema/index.js`, `graphql/resolvers/rider.js`):** Generates a 4-digit handover OTP when an order transitions to `PICKED` and verifies `deliveryOtp` in `updateOrderStatusRider(id, status, deliveryOtp, deliveryPhotoUrl)` whenever `POD_OTP_REQUIRED=true` (defaults to `false` for zero-friction rollout).
- **Egypt ETA e-Receipt v1.2 (`helpers/etaReceipt.js`, `models/order.js`, `routes/support.js`):** Builds & validates Egyptian ETA v1.2 e-Receipt JSON from order financials and exposes `GET /support/orders/:id/eta-receipt`.

### Client UI (`b5a03b2` across Admin, Web, Customer App OTA & Rider App OTA)
- **Admin (`apps/admin`, `Deploy Admin (VPS)` `#48560259259`):**
  - `apps/admin/lib/services/supportApi.ts` & `apps/admin/app/support/sidebar/page.tsx` — Added Proof of Delivery OTP card, Paid Order Refund action panel, collapsible Egypt ETA e-Receipt (v1.2) JSON preview + copy, and `/support/cod` navigation link.
  - `apps/admin/app/support/cod/page.tsx` — New **Rider COD Cash-Settlement Ledger** dashboard live at `https://foodapp-admin.alaaeallam.com/support/cod` (`HTTP 200`): KPI summary cards, searchable rider cash-in-hand list (`OVER LIMIT` badge), idempotent handover recording form, and recent ledger entries table.
- **Web Storefront (`apps/web`, `Deploy Web (VPS)` `#48560259349`):**
  - `apps/web/lib/utils/constants/global.ts` & `checkout/index.tsx` — Added `PAYMOB` (`Paymob (Card / Meeza / Wallet)`) alongside `COD` regardless of `stripeDetailsSubmitted` and wired redirect to `/paymob/create-checkout-session?id=...&platform=web`.
  - `order-tracking/index.ts`, `order-tracking-detail.interface.ts`, & `tracking-status-card.tsx` — Added `proofOfDelivery { otpCode otpRequired verifiedAt }` and rendered the 4-digit **Delivery Handover OTP** card while `orderStatus === 'PICKED'`.
- **Customer Mobile App (`apps/app`, `OTA Update App` `#48560259464`):**
  - `apps/app/src/screens/Paymob/PaymobCheckout.js` & `routes/index.js` — Added WebView Paymob checkout screen (using already-installed `react-native-webview` — zero native rebuild required) handling `/paymob/callback` `success=true`/`false`.
  - `Payment.js`, `Checkout.js`, `apollo/queries.js`, & `OrderDetail.js` — Added `PAYMOB` checkout option (`Paymob (Card / Meeza / Wallet)`) and **Delivery Handover OTP** banner while `PICKED`.
- **Rider Mobile App (`apps/rider`, `OTA Update Rider` `#48560259324`):**
  - `order.mutation.ts`, `rider.query.ts`, & `order.interface.ts` — Added `proofOfDelivery { otpRequired verifiedAt }` (omitting `otpCode`) and optional `$deliveryOtp` / `$deliveryPhotoUrl` variables on `UPDATE_ORDER_STATUS_RIDER`.
  - `useDetail.tsx` & `order-details/index.tsx` — Re-enabled `FlashMessageComponent` error toasts and added conditional 4-digit `deliveryOtp` input + guard when `otpRequired && !verifiedAt`.

---

## 4E. Live Production Deployment & VPS Infrastructure (187.77.77.228)

- **Deploy Status:** Phases 0–4 & security hardening deployed to `main`: `82402cb` (API + Admin), `6b6b0db` (Admin sidebar), `b69d180` + `eb3c912` (auth & security hardening), `077edb1` (Web Chatwoot widget), `cc453f2` (n8n bot), `621c63a` + `db04bab` (`apps/app` Chatwoot SDK + WhatsApp `BTB` + n8n extraction), `4db8b19` (Phase 4 API `Deploy API (VPS)` `#48557026651`), and `b5a03b2` (Phase 4 UI across `Deploy Admin (VPS)` `#48560259259`, `Deploy Web (VPS)` `#48560259349`, `OTA Update App` `#48560259464`, and `OTA Update Rider` `#48560259324`). iOS Release apps (Customer, Store, Rider) built & installed on physical iPhone 13 Pro (`00008110-00021061222A401E`), and all chat-exposed production tokens rotated cleanly. Production MongoDB verified `0` duplicate and `0` null `orderId` records across `220` `orders` and `188` `earnings` prior to index rollout.
- **VPS Specs & Headroom (`187.77.77.228`):** 1 vCPU, 3.8 GiB RAM (`~1.0 GiB` available with Noodle + Chatwoot + n8n running), 6 GiB swap, 50 GiB disk (`~19 GiB` free).

| Service | URL & Host Location | Notes & Configuration |
|---|---|---|
| **Noodle API** | `https://foodapp-api.alaaeallam.com` · `/root/noodle/apps/api` (PM2 `noodle-api`) | `.env` configures rotated `SUPPORT_API_TOKEN`, `SUPPORT_WEBHOOK_URL=https://n8n.alaaeallam.com/webhook/noodle-support-alerts`, rotated `SUPPORT_WEBHOOK_SECRET`, `SUPPORT_WATCHERS_ENABLED=false` (no Redis configured on VPS; n8n runs watchers every 3m instead), `ERPNEXT_SYNC_ENABLED=false`. |
| **Noodle Web** | `https://foodapp.alaaeallam.com` · `/root/noodle/apps/web` (PM2 `noodle-web`) | Live customer storefront (`077edb1`, `b5a03b2`) with Paymob checkout option, `PICKED` Delivery Handover OTP card, embedded Chatwoot Web Chat widget (`BTB Web Support` inbox `#3`), automatic signed-in user sync, and Get Help live chat CTA. |
| **Noodle Admin** | `https://foodapp-admin.alaaeallam.com` · `/root/noodle/apps/admin` (PM2 `noodle-admin`) | Chatwoot Dashboard App sidebar (`/support/sidebar`) & Rider COD Settlement Ledger (`/support/cod`, verified `HTTP 200`) live (`b5a03b2`): Admin SSO, PoD OTP card, Paid Order Refund panel, ETA e-Receipt v1.2 preview, and COD handover ledger. |
| **Chatwoot v4.20.3** | `https://support.alaaeallam.com` · `/home/alaa/chatwoot` (`127.0.0.1:3005`) | `pgvector/pgvector:pg16`, `redis:7-alpine`, RAM-tuned (`WEB_CONCURRENCY=1`, `RAILS_MAX_THREADS=3`, `SIDEKIQ_CONCURRENCY=3`, `ENABLE_ACCOUNT_SIGNUP=false`). Nginx `/etc/nginx/sites-available/chatwoot` includes WebSocket headers + **`underscores_in_headers on;`** (required for `api_access_token`). Account `1` webhook points to `https://n8n.alaaeallam.com/webhook/chatwoot-noodle-bot` (`message_created`); Dashboard App `Noodle Order Context` points to `/support/sidebar`. **4 Inboxes:** `Noodle Support Test` (`id: 1`), `Noodle Ops Alerts` (`id: 2`, `Channel::Api`, `private: true` HMAC ops alerts), `BTB Web Support` (`id: 3`, Website channel, `websiteToken: wuG13WcpAa87r5EWziNZ4Fzu`, Pre-Chat Form / Channel Greeting / Auto-Assignment OFF), and `BTB WhatsApp Support` (`id: 4`, API channel wired to Evolution API `BTB`, collaborator `Alaa Allam`, Channel Greeting / Auto-Assignment OFF). |
| **Noodle Mobile Apps (`apps/app`, `apps/rider`)** | `u.expo.dev` (`production` channel, iOS & Android) | Live via Expo OTA (`b5a03b2`, Customer `#48560259464`, Rider `#48560259324`): Customer app includes `PaymobCheckout` WebView, PoD OTP banner, `SupportChat` (`BTB Web Support`), and BTB WhatsApp (`+20 155 009 5956`); Rider app includes conditional 4-digit `deliveryOtp` prompt & toast errors. |
| **n8n** | `https://n8n.alaaeallam.com` · `/home/alaa/n8n` (`n8n-n8n-1`, `n8n-postgres-1`) | Wired non-destructively via `/home/alaa/n8n/docker-compose.override.yml` (`N8N_BLOCK_ENV_ACCESS_IN_NODE: "false"`) and `/home/alaa/n8n/.env.noodle` (`0600`, updated with rotated tokens). **3 Published workflows:** (1) `Noodle — Chatwoot WhatsApp Support Bot` (`dqFtVc0Iz9ZcEu25`, live `Version ba92e446`: pauses on human assignment, ignores `+123456`, extracts phone/order IDs from message text, handles thanks/greetings, hides ETA on terminal orders), (2) `Noodle — Proactive Ops Alerts` (`K5a4vGGaebEq7B56`, verifies `HMAC-SHA256` & rejects unsigned payloads), (3) `Noodle — Proactive Watchers Scheduler (Every 3m)` (`RP085YnHLb3dc6Jj`, runs `POST /support/watchers/run` with zero Redis/Bull overhead). |
| **Evolution API v2.3.7** | `https://evolution.alaaeallam.com` · `/home/alaa/evolution-api` (`evoapicloud/evolution-api:latest`) | Personal `main` (`+201007777344`) untouched. Dedicated **`BTB`** WhatsApp support instance (`+20 155 009 5956`) connected and bridged to Chatwoot `BTB WhatsApp Support` (`id: 4`, `importContacts: false`, `importMessages: false`, `signMsg: false`, `ignoreJids: ["@g.us", "status@broadcast"]`). `.env` sets `CHATWOOT_ENABLED=true`, `CHATWOOT_MESSAGE_READ=false`, `CHATWOOT_MESSAGE_DELETE=false`, and empty `CHATWOOT_IMPORT_DATABASE_CONNECTION_URI=` (prevents DNS `EAI_AGAIN host` hang & Chatwoot `Net::ReadTimeout` false `Failed to send`). Verified live end-to-end (lookup, escalation with private note, two-way agent ↔ WhatsApp `✓✓`). |
| **ERPNext** | Verified locally (`http://localhost:8080`, company `BTB`, `EGP`, 7 accounts + 5 `custom_noodle_ref` fields via `npm run erp:setup -- --apply`) | **Host production ERPNext on a separate 4–8 GB VPS or Frappe Cloud** — do not co-locate on the 3.8 GiB VPS alongside Noodle, Chatwoot, and n8n. |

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

- **Phase 2 & Omnichannel Support Stack (DONE & LIVE across Web + Mobile + WhatsApp):**
  - ✅ Chatwoot Dashboard App sidebar in `apps/admin` (`/support/sidebar`), proactive watchers (`queue/supportWatchers.js`, `POST /support/watchers/run`), `supportNotifier.js`, and importable n8n workflow (`apps/api/integrations/n8n-chatwoot-whatsapp-bot.json`).
  - ✅ Live on `187.77.77.228` + Mobile OTA: Noodle API/Admin/Web (`82402cb`, `6b6b0db`, `eb3c912`, `077edb1`), Mobile `apps/app` OTA (`621c63a`, `db04bab`), Chatwoot v4.20.3 (`https://support.alaaeallam.com`, inboxes #1–#4), 3 published n8n workflows on `https://n8n.alaaeallam.com` (`dqFtVc0Iz9ZcEu25` `Version ba92e446`, `K5a4vGGaebEq7B56`, `RP085YnHLb3dc6Jj`), **Track 2a** live Web Chat widget (`foodapp.alaaeallam.com`, inbox `#3`), **Track 2b** live WhatsApp support via dedicated Evolution API instance `BTB` (`+20 155 009 5956`, inbox `#4`), and **Mobile In-App Live Support** (`SupportChat` + WhatsApp `BTB`).
- **Remaining Quick Polish / Pre-Scale Optional Items:**
  - Optionally enable Chatwoot HMAC identity validation (`computeChatwootIdentityHash`), flip `WS_AUTH_REQUIRED=true` once all mobile clients send WS auth tokens, and add automated off-server MongoDB/Postgres backups + App Store/TestFlight/Play Store release submissions.
- **Phase 3 — ERPNext Activation & Reconciliation (TOOLING DONE — Ready for Separate ERPNext Host):**
  - ✅ Provisioning helpers (`helpers/erpProvisioner.js`, `npm run erp:setup -- --check|--apply|--sync-parties`), `ReconciliationReport` model, `backfillMissingDeliveredEvents`, `reconcileDate` + nightly `0 2 * * *` Bull job, and ops endpoints (`/support/erp/reconciliation*`, `/support/erp/check-setup`). Verified locally against ERPNext (`BTB` / `EGP`).
  - *When deploying production ERPNext (separate 4–8 GB VPS or Frappe Cloud):* Run `npm run erp:setup -- --apply --sync-parties`, create any missing accounts reported, add `ERPNEXT_*` vars to `/root/noodle/apps/api/.env`, and set `ERPNEXT_SYNC_ENABLED=true`.
- **Phase 4 — Egypt Localization (DONE & DEPLOYED — Feature-Flagged, Ready for Live Credentials):**
  - ✅ Paymob Egypt Unified Checkout & Refund API (`routes/paymob.js`, `POST /support/orders/:id/refund`), Rider COD Cash-Settlement Ledger (`models/codLedger.js`, `/support/cod`), Proof of Delivery 4-digit OTP (`helpers/proofOfDelivery.js`), and Egyptian ETA e-Receipt v1.2 builder/validator (`helpers/etaReceipt.js`, `GET /support/orders/:id/eta-receipt`) — plus matching UI across `apps/admin`, `apps/web`, `apps/app` (OTA), and `apps/rider` (OTA).
  - *To activate on VPS:* Set live `PAYMOB_ENABLED=true`, `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_HMAC_SECRET`, `PAYMOB_INTEGRATION_IDS` in `/root/noodle/apps/api/.env`; set `POD_OTP_REQUIRED=true` when ready to require rider OTP confirmation; set `ETA_ENABLED=true` & `ETA_SELLER_*` / `ETA_CLIENT_*` when registering live ETA POS; restart `pm2 restart noodle-api --update-env`.
- **Scaling & Optional Production Polish (Remaining Next):**
  - Swap `helpers/pubsub.js` to Redis PubSub before scaling `> 1` API instance.

---

## 7. Hard Rules & Pitfalls for Any AI Model

1. **Test first & after edits:** Run `cd /Users/alaaeallam/dev/enatega/Noodle/apps/api && npm test` (must pass `43/43` offline; `test/phase1.test.js` and `test/phase3.test.js` isolate `ERPNEXT_URL` and `ERPNEXT_ACCOUNT_*` from local `.env`) and targeted `eslint` / `tsc --noEmit` on modified/new files. Do **not** run `next build` locally in `apps/web` (the root pnpm `@types/react@19` hoist conflicts and Next mutates `apps/web/package-lock.json`); let GitHub Actions `Deploy Web (VPS)` run the production build.
2. **Code style & Expo OTA safety:** `apps/api` and `apps/app` use ESLint `standard` (`space-before-function-paren: ["error", "never"]`, 2 spaces, single quotes, no semicolons). `apps/api` uses CommonJS (`require`/`module.exports`). Never add native Expo modules to `apps/app` or `apps/rider` without a native store build (keep changes JS-only for Expo OTA).
3. **Proof of Delivery OTP privacy:** Never request `proofOfDelivery.otpCode` in `apps/rider` GraphQL queries (`ORDER_FIELDS` / `RIDER_ORDERS`) — only customer apps (`apps/web`, `apps/app`) and Admin support receive the OTP code.
4. **Never connect to Redis/Mongo at import time:** Follow `queue/erpSync.js` (lazy initialization gated by feature flags) so tests and CLI checks never hang on sockets.
5. **Preserve GraphQL client compatibility:** Keep existing mutation/query arguments; add only optional arguments (e.g., `deliveryOtp`, `deliveryPhotoUrl`); compute financial numbers on the server.
6. **POS orders have `user: null`:** Always guard `if (order.user)` before calling `.toString()`, `User.findById`, `publishToUser`, or user notifications.
7. **Nginx underscores & Evolution API v2 safety:** Keep `underscores_in_headers on;` in `/etc/nginx/sites-available/chatwoot` so `api_access_token` is never stripped, and never attach personal Evolution API instance `main` directly to Chatwoot while auto-reply is active (dedicated `BTB` owns support). In `/home/alaa/evolution-api/.env`, keep `CHATWOOT_MESSAGE_READ=false`, `CHATWOOT_MESSAGE_DELETE=false`, and `CHATWOOT_IMPORT_DATABASE_CONNECTION_URI=` empty unless a real Chatwoot Postgres URL is wired (otherwise Evolution hangs on dummy host DNS `EAI_AGAIN host` and Chatwoot marks delivered replies `Failed to send` via `Net::ReadTimeout`). Keep **Auto-Assignment OFF** on Chatwoot customer inboxes `#3` and `#4` so new chats stay unassigned for the bot and pause cleanly once an agent assigns or replies.
8. **Do not commit sensitive/untracked files:** Ignore `.DS_Store`, `apps/.DS_Store`, `apps/web/package-lock.json`, `Noodle-Security-Assessment-2026-08-18.pdf`, `Noodle-Support-ERP-Handoff-Guide.pdf`, and verify `serviceAccountKey.json` / `.env` files before pushing.
