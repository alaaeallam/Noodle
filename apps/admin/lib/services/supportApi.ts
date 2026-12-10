import { SERVER_URL } from '@/lib/config';
import { getToken } from '@/lib/auth/token';

export interface SupportOrder {
  _id: string;
  orderId: string;
  orderSource?: string;
  orderStatus: string;
  statusLabelEn: string;
  statusLabelAr: string;
  paymentMethod: string;
  paymentStatus: string;
  orderAmount: number;
  currency: string;
  isPickedUp: boolean;
  isReadyToPickUp: boolean;
  isLate: boolean;
  orderDate?: string;
  completionTime?: string | null;
  preparationTime?: string | null;
  acceptedAt?: string | null;
  assignedAt?: string | null;
  pickedAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  reason?: string | null;
  trackingUrl: string;
  restaurant?: {
    _id: string;
    name: string | null;
    phone: string | null;
  } | null;
  rider?: {
    _id: string;
    name: string | null;
    phone?: string | null;
  } | null;
  customerName?: string | null;
  customerPhone?: string | null;
  deliveryAddress?: {
    deliveryAddress?: string;
    details?: string;
    label?: string;
  } | null;
  proofOfDelivery?: {
    otpCode?: string | null;
    otpRequired?: boolean;
    verifiedAt?: string | null;
    photoUrl?: string | null;
  } | null;
  items?: Array<{
    title?: string;
    quantity?: number;
    variation?: { title?: string; price?: number };
  }>;
  redacted?: boolean;
}

export interface SupportCustomerResponse {
  found: boolean;
  customer: {
    _id: string;
    name: string;
    email: string;
    phone: string;
  } | null;
  activeOrders: SupportOrder[];
  recentOrders: SupportOrder[];
}

export interface SupportStatusHistoryItem {
  status: string;
  actorType?: string;
  actorId?: string | null;
  reason?: string | null;
  at: string;
}

export interface SupportFinancials {
  itemsSubtotal: number;
  discountAmount: number;
  netItemsSubtotal: number;
  deliveryCharges: number;
  taxRate: number;
  taxationAmount: number;
  tipping: number;
  orderAmount: number;
  currency: string;
}

export interface SupportErpEvent {
  _id: string;
  idempotencyKey: string;
  eventType: string;
  entityType: string;
  entityId: string;
  orderId?: string | null;
  status: 'PENDING' | 'PROCESSING' | 'SYNCED' | 'FAILED' | 'DEAD_LETTER';
  attempts: number;
  lastError?: string | null;
  externalDocType?: string | null;
  externalDocName?: string | null;
  syncedAt?: string | null;
  createdAt?: string;
}

export interface SupportTimelineResponse {
  order: SupportOrder;
  financials: SupportFinancials;
  statusHistory: SupportStatusHistoryItem[];
  erpEvents: SupportErpEvent[];
}

export interface SupportCancelResponse {
  cancelled: boolean;
  refundRequired: boolean;
  order: SupportOrder;
}

export interface SupportCouponResponse {
  orderId: string;
  coupon: {
    _id: string;
    title: string;
    discount: number;
  };
}

export interface SupportErpEventsResponse {
  events: SupportErpEvent[];
  counts: Record<string, number>;
}

export class SupportApiError extends Error {
  status: number;
  requiresHandoff?: boolean;

  constructor(message: string, status: number, requiresHandoff?: boolean) {
    super(message);
    this.name = 'SupportApiError';
    this.status = status;
    this.requiresHandoff = requiresHandoff;
  }
}

const resolveAuthToken = (tokenOverride?: string): string => {
  if (tokenOverride && tokenOverride.trim()) return tokenOverride.trim();
  return getToken() || '';
};

async function supportFetch<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string
): Promise<T> {
  const token = resolveAuthToken(tokenOverride);
  if (!token) {
    throw new SupportApiError(
      'Authentication required. Sign in to Noodle Admin or set a Support API token.',
      401
    );
  }

  const base = SERVER_URL.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${base}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SupportApiError(
      data?.error || data?.message || `Request failed (${res.status})`,
      res.status,
      data?.requiresHandoff
    );
  }
  return data as T;
}

export function fetchCustomerByPhone(phone: string, tokenOverride?: string) {
  return supportFetch<SupportCustomerResponse>(
    `/support/customers/by-phone?phone=${encodeURIComponent(phone)}`,
    {},
    tokenOverride
  );
}

export function fetchOrderByNumber(orderId: string, tokenOverride?: string) {
  return supportFetch<{ ownershipVerified: boolean; order: SupportOrder }>(
    `/support/orders/by-number/${encodeURIComponent(orderId)}`,
    {},
    tokenOverride
  );
}

export function fetchOrderTimeline(id: string, tokenOverride?: string) {
  return supportFetch<SupportTimelineResponse>(
    `/support/orders/${encodeURIComponent(id)}/timeline`,
    {},
    tokenOverride
  );
}

export function cancelSupportOrder(
  id: string,
  body: { reason?: string; allowAfterAccept?: boolean },
  tokenOverride?: string
) {
  return supportFetch<SupportCancelResponse>(
    `/support/orders/${encodeURIComponent(id)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    tokenOverride
  );
}

export function createCompensationCoupon(
  id: string,
  body: { discountPercent: number; reason?: string },
  tokenOverride?: string
) {
  return supportFetch<SupportCouponResponse>(
    `/support/orders/${encodeURIComponent(id)}/compensation-coupon`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    tokenOverride
  );
}

export function fetchErpEvents(
  params: { status?: string; orderId?: string; limit?: number } = {},
  tokenOverride?: string
) {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.orderId) query.set('orderId', params.orderId);
  if (params.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  return supportFetch<SupportErpEventsResponse>(
    `/support/erp/events${qs ? `?${qs}` : ''}`,
    {},
    tokenOverride
  );
}

export function retryErpEvent(id: string, tokenOverride?: string) {
  return supportFetch<{ retried: boolean; event: SupportErpEvent }>(
    `/support/erp/events/${encodeURIComponent(id)}/retry`,
    { method: 'POST' },
    tokenOverride
  );
}

export interface RiderCodBalanceItem {
  _id: string;
  name?: string | null;
  username?: string | null;
  phone?: string | null;
  codCashInHand: number;
  codCashLimit: number;
  overLimit: boolean;
  tipWalletBalance?: number;
}

export interface RiderCodBalancesResponse {
  count: number;
  totalCashInHand: number;
  riders: RiderCodBalanceItem[];
}

export interface CodLedgerEntry {
  _id: string;
  entryType: 'COLLECTED' | 'HANDOVER' | 'ADJUSTMENT' | string;
  amount: number;
  currency?: string;
  orderId?: string | null;
  reference?: string | null;
  note?: string | null;
  recordedBy?: {
    actorType?: string | null;
    actorId?: string | null;
  } | null;
  settledAt?: string | null;
  createdAt: string;
}

export interface RiderCodSummaryResponse {
  rider: {
    _id: string;
    name?: string | null;
    phone?: string | null;
    codCashInHand: number;
    codCashLimit: number;
    overLimit: boolean;
  };
  totals: {
    totalCollected: number;
    totalHandedOver: number;
    totalAdjustments: number;
    ledgerBalance: number;
  };
  entries: CodLedgerEntry[];
}

export interface OrderEtaReceiptResponse {
  orderId: string;
  etaEnabled?: boolean;
  etaStatus?: {
    uuid?: string | null;
    status?: string | null;
    submittedAt?: string | null;
    lastError?: string | null;
  } | null;
  validation: {
    ok: boolean;
    errors: string[];
  };
  receipt: Record<string, unknown>;
}

export function refundSupportOrder(
  id: string,
  payload: { amount?: number; reason?: string },
  tokenOverride?: string
) {
  return supportFetch<{
    ok: boolean;
    orderId: string;
    paymentStatus: string;
    refundId?: string | null;
  }>(
    `/support/orders/${encodeURIComponent(id)}/refund`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    tokenOverride
  );
}

export function fetchOrderEtaReceipt(id: string, tokenOverride?: string) {
  return supportFetch<OrderEtaReceiptResponse>(
    `/support/orders/${encodeURIComponent(id)}/eta-receipt`,
    {},
    tokenOverride
  );
}

export function fetchRiderCodBalances(tokenOverride?: string) {
  return supportFetch<RiderCodBalancesResponse>(
    '/support/riders/cod-balances',
    {},
    tokenOverride
  );
}

export function fetchRiderCodLedger(
  id: string,
  limit = 25,
  tokenOverride?: string
) {
  return supportFetch<RiderCodSummaryResponse>(
    `/support/riders/${encodeURIComponent(id)}/cod-ledger?limit=${limit}`,
    {},
    tokenOverride
  );
}

export function recordRiderCodHandover(
  id: string,
  payload: {
    amount: number;
    reference?: string;
    note?: string;
    allowOverpay?: boolean;
  },
  tokenOverride?: string
) {
  return supportFetch<{
    ok: boolean;
    alreadyRecorded?: boolean;
    codCashInHand: number;
    entry: CodLedgerEntry;
  }>(
    `/support/riders/${encodeURIComponent(id)}/cod-handover`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    tokenOverride
  );
}
