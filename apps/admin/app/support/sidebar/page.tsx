'use client';

import '../support.css';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  OrderEtaReceiptResponse,
  SupportCustomerResponse,
  SupportOrder,
  SupportTimelineResponse,
  cancelSupportOrder,
  createCompensationCoupon,
  fetchCustomerByPhone,
  fetchOrderByNumber,
  fetchOrderEtaReceipt,
  fetchOrderTimeline,
  refundSupportOrder,
  retryErpEvent,
} from '@/lib/services/supportApi';
import { getToken } from '@/lib/auth/token';

type SearchMode = 'phone' | 'order';

interface ChatwootContact {
  name?: string;
  phone_number?: string;
  email?: string;
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  ACCEPTED: 'bg-sky-100 text-sky-800 border-sky-200',
  ASSIGNED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  PICKED: 'bg-purple-100 text-purple-800 border-purple-200',
  DELIVERED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  COMPLETED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-rose-100 text-rose-800 border-rose-200',
};

const ERP_BADGE: Record<string, string> = {
  PENDING: 'bg-slate-100 text-slate-700',
  PROCESSING: 'bg-sky-100 text-sky-700',
  SYNCED: 'bg-emerald-100 text-emerald-700',
  FAILED: 'bg-amber-100 text-amber-800',
  DEAD_LETTER: 'bg-rose-100 text-rose-800',
};

const formatDate = (val?: string | null) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function SupportSidebarPage() {
  const [mode, setMode] = useState<SearchMode>('phone');
  const [query, setQuery] = useState('');
  const [tokenOverride, setTokenOverride] = useState('');
  const [showTokenBox, setShowTokenBox] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [hasAdminSession, setHasAdminSession] = useState(false);

  const [chatwootContact, setChatwootContact] = useState<ChatwootContact | null>(null);
  const [customerData, setCustomerData] = useState<SupportCustomerResponse | null>(null);
  const [selectedTimeline, setSelectedTimeline] = useState<SupportTimelineResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [cancelReason, setCancelReason] = useState('');
  const [couponPercent, setCouponPercent] = useState(15);
  const [couponReason, setCouponReason] = useState('');
  const [issuedCoupon, setIssuedCoupon] = useState<string | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [etaReceipt, setEtaReceipt] = useState<OrderEtaReceiptResponse | null>(null);
  const [etaLoading, setEtaLoading] = useState(false);
  const [showEtaJson, setShowEtaJson] = useState(false);

  const loadTimeline = useCallback(
    async (orderIdOrMongoId: string, tokenArg?: string) => {
      setTimelineLoading(true);
      setEtaReceipt(null);
      setShowEtaJson(false);
      try {
        const tl = await fetchOrderTimeline(
          orderIdOrMongoId,
          tokenArg ?? tokenOverride
        );
        setSelectedTimeline(tl);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load timeline');
      } finally {
        setTimelineLoading(false);
      }
    },
    [tokenOverride]
  );

  const runSearch = useCallback(
    async (searchMode: SearchMode, value: string, tokenArg?: string) => {
      const trimmed = value.trim();
      if (!trimmed) return;
      setLoading(true);
      setError(null);
      setNotice(null);
      setIssuedCoupon(null);

      try {
        if (searchMode === 'phone') {
          const data = await fetchCustomerByPhone(trimmed, tokenArg ?? tokenOverride);
          setCustomerData(data);
          const firstOrder = data.activeOrders[0] || data.recentOrders[0];
          if (firstOrder) {
            await loadTimeline(firstOrder._id, tokenArg ?? tokenOverride);
          } else {
            setSelectedTimeline(null);
          }
        } else {
          const res = await fetchOrderByNumber(trimmed, tokenArg ?? tokenOverride);
          setCustomerData({
            found: true,
            customer: res.order.customerName
              ? {
                  _id: res.order._id,
                  name: res.order.customerName,
                  email: '',
                  phone: res.order.customerPhone || '',
                }
              : null,
            activeOrders: ['PENDING', 'ACCEPTED', 'ASSIGNED', 'PICKED'].includes(
              res.order.orderStatus
            )
              ? [res.order]
              : [],
            recentOrders: [res.order],
          });
          await loadTimeline(res.order._id, tokenArg ?? tokenOverride);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Lookup failed');
        setCustomerData(null);
        setSelectedTimeline(null);
      } finally {
        setLoading(false);
      }
    },
    [loadTimeline, tokenOverride]
  );

  // Restore saved token override & URL query params on mount
  useEffect(() => {
    setMounted(true);
    setHasAdminSession(Boolean(getToken()));
    const saved =
      typeof window !== 'undefined'
        ? window.sessionStorage.getItem('noodle.support.token') || ''
        : '';
    if (saved) setTokenOverride(saved);

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlPhone = params.get('phone');
      const urlOrder = params.get('orderId');
      if (urlPhone) {
        setMode('phone');
        setQuery(urlPhone);
        runSearch('phone', urlPhone, saved);
      } else if (urlOrder) {
        setMode('order');
        setQuery(urlOrder);
        runSearch('order', urlOrder, saved);
      }
    }
  }, [runSearch]);

  // Listen for Chatwoot Dashboard App postMessage appContext events
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      let payload: any = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;
      if (payload.event !== 'appContext' && !payload.data?.contact) return;

      const contact: ChatwootContact | undefined =
        payload.data?.contact || payload.contact;
      if (!contact) return;

      setChatwootContact(contact);
      if (contact.phone_number) {
        setMode('phone');
        setQuery(contact.phone_number);
        const storedToken =
          typeof window !== 'undefined'
            ? window.sessionStorage.getItem('noodle.support.token') || ''
            : '';
        runSearch('phone', contact.phone_number, tokenOverride || storedToken);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [runSearch, tokenOverride]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage('chatwoot-dashboard-app:fetch-info', '*');
    }
  }, []);

  const handleTokenChange = (val: string) => {
    setTokenOverride(val);
    if (typeof window !== 'undefined') {
      if (val.trim()) {
        window.sessionStorage.setItem('noodle.support.token', val.trim());
      } else {
        window.sessionStorage.removeItem('noodle.support.token');
      }
    }
  };

  const handleCancelOrder = async () => {
    if (!selectedTimeline) return;
    setActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await cancelSupportOrder(
        selectedTimeline.order._id,
        {
          reason: cancelReason.trim() || 'Cancelled by support agent',
          allowAfterAccept: true,
        },
        tokenOverride
      );
      setNotice(
        res.refundRequired
          ? `Order ${res.order.orderId} cancelled. Paid order flagged for refund.`
          : `Order ${res.order.orderId} cancelled.`
      );
      setCancelReason('');
      await loadTimeline(selectedTimeline.order._id);
      if (query) await runSearch(mode, query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel order');
    } finally {
      setActionLoading(false);
    }
  };

  const handleIssueCoupon = async () => {
    if (!selectedTimeline) return;
    setActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await createCompensationCoupon(
        selectedTimeline.order._id,
        {
          discountPercent: couponPercent,
          reason: couponReason.trim() || 'Support compensation',
        },
        tokenOverride
      );
      setIssuedCoupon(res.coupon.title);
      setCouponReason('');
      setNotice(`Issued ${res.coupon.discount}% coupon: ${res.coupon.title}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create coupon');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRetryErp = async (eventId: string) => {
    if (!selectedTimeline) return;
    setActionLoading(true);
    setError(null);
    try {
      await retryErpEvent(eventId, tokenOverride);
      setNotice('ERP sync event reset to PENDING.');
      await loadTimeline(selectedTimeline.order._id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retry ERP event');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRefundOrder = async () => {
    if (!selectedTimeline) return;
    const parsedAmount = refundAmount.trim() ? Number(refundAmount.trim()) : undefined;
    if (parsedAmount !== undefined && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      setError('Refund amount must be a positive number.');
      return;
    }
    setActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await refundSupportOrder(
        selectedTimeline.order._id,
        {
          ...(parsedAmount !== undefined ? { amount: parsedAmount } : {}),
          reason: refundReason.trim() || 'Refunded by support agent',
        },
        tokenOverride
      );
      setNotice(
        `Refund processed for ${res.orderId} (${res.paymentStatus}${res.refundId ? ` · Ref: ${res.refundId}` : ''}).`
      );
      setRefundAmount('');
      setRefundReason('');
      await loadTimeline(selectedTimeline.order._id);
      if (query) await runSearch(mode, query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refund order');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleEtaReceipt = async () => {
    if (!selectedTimeline) return;
    if (etaReceipt) {
      setShowEtaJson(s => !s);
      return;
    }
    setEtaLoading(true);
    setError(null);
    try {
      const res = await fetchOrderEtaReceipt(
        selectedTimeline.order._id,
        tokenOverride
      );
      setEtaReceipt(res);
      setShowEtaJson(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load ETA e-Receipt preview'
      );
    } finally {
      setEtaLoading(false);
    }
  };

  const hasToken = Boolean(tokenOverride.trim() || hasAdminSession);
  const allOrders: SupportOrder[] = customerData
    ? [
        ...customerData.activeOrders,
        ...customerData.recentOrders.filter(
          r => !customerData.activeOrders.some(a => a._id === r._id)
        ),
      ]
    : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-3 text-xs">
      <div className="max-w-md mx-auto space-y-3">
        {/* Header & Search */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-sm font-bold text-slate-900">
                Noodle Support Sidebar
              </h1>
              <p className="text-[11px] text-slate-500">
                Live order lookup, Chatwoot actions &amp; ERP sync
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Link
                href="/support/cod"
                className="px-2 py-1 rounded border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                COD Ledger
              </Link>
              <button
                type="button"
                onClick={() => setShowTokenBox(s => !s)}
                className="px-2 py-1 rounded border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
              >
                {showTokenBox ? 'Hide Token' : 'Token'}
              </button>
            </div>
          </div>

          {showTokenBox && (
            <div className="pt-1">
              <label className="block text-[11px] text-slate-600 mb-1">
                Support API / Admin Bearer Token (optional if logged into Admin)
              </label>
              <input
                type="password"
                value={tokenOverride}
                onChange={e => handleTokenChange(e.target.value)}
                placeholder="Paste SUPPORT_API_TOKEN or Admin JWT"
                className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs bg-slate-50"
              />
            </div>
          )}

          {mounted && !hasToken && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded p-2 text-[11px]">
              No Admin session detected. Sign in to Noodle Admin or click{' '}
              <strong>Token</strong> above to authenticate.
            </div>
          )}

          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setMode('phone')}
              className={`flex-1 py-1 rounded text-[11px] font-medium border ${
                mode === 'phone'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              Phone
            </button>
            <button
              type="button"
              onClick={() => setMode('order')}
              className={`flex-1 py-1 rounded text-[11px] font-medium border ${
                mode === 'order'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              Order #
            </button>
          </div>

          <form
            onSubmit={e => {
              e.preventDefault();
              runSearch(mode, query);
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={
                mode === 'phone' ? '+201012345678 or 010...' : 'BTB-104'
              }
              className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="px-3 py-1.5 rounded bg-red-600 text-white font-semibold disabled:opacity-50 hover:bg-red-700"
            >
              {loading ? '...' : 'Search'}
            </button>
          </form>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-2.5 text-xs">
            {error}
          </div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-2.5 text-xs">
            {notice}
          </div>
        )}

        {/* Customer Info */}
        {(customerData?.customer || chatwootContact) && (
          <div className="bg-white border border-slate-200 rounded-lg p-2.5 shadow-sm">
            <div className="text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Customer
            </div>
            <div className="font-semibold text-slate-900">
              {customerData?.customer?.name || chatwootContact?.name || 'Guest'}
            </div>
            <div className="text-slate-600">
              {customerData?.customer?.phone || chatwootContact?.phone_number || '—'}
              {customerData?.customer?.email
                ? ` • ${customerData.customer.email}`
                : ''}
            </div>
          </div>
        )}

        {customerData && allOrders.length === 0 && !loading && (
          <div className="bg-white border border-slate-200 rounded-lg p-3 text-center text-slate-500">
            No orders found for this lookup.
          </div>
        )}

        {/* Orders List */}
        {allOrders.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-500 uppercase px-0.5">
              Orders ({allOrders.length})
            </div>
            {allOrders.map(ord => {
              const isSelected = selectedTimeline?.order._id === ord._id;
              const badgeClass =
                STATUS_BADGE[ord.orderStatus] ||
                'bg-slate-100 text-slate-800 border-slate-200';
              return (
                <div
                  key={ord._id}
                  className={`bg-white border rounded-lg p-2.5 shadow-sm space-y-1.5 ${
                    isSelected
                      ? 'border-slate-900 ring-1 ring-slate-900'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {ord.orderId}
                    </span>
                    <div className="flex items-center gap-1">
                      {ord.isLate && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                          LATE
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${badgeClass}`}
                      >
                        {ord.orderStatus}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {ord.statusLabelEn}
                    <div className="text-right font-medium text-slate-700" dir="rtl">
                      {ord.statusLabelAr}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 pt-0.5">
                    <span>
                      {ord.orderAmount} {ord.currency} • {ord.paymentMethod} (
                      {ord.paymentStatus})
                    </span>
                    <span>{ord.restaurant?.name || 'Restaurant'}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <div className="text-[11px] text-slate-600">
                      {ord.rider ? (
                        <>
                          Rider: <strong>{ord.rider.name || 'Assigned'}</strong>
                          {ord.rider.phone && (
                            <>
                              {' '}
                              <a
                                href={`tel:${ord.rider.phone}`}
                                className="text-blue-600 underline"
                              >
                                {ord.rider.phone}
                              </a>
                            </>
                          )}
                        </>
                      ) : (
                        <span>No rider assigned</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => loadTimeline(ord._id)}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-medium text-slate-800"
                    >
                      {isSelected ? 'Selected' : 'Inspect'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Selected Order Timeline + Actions */}
        {timelineLoading && (
          <div className="bg-white border border-slate-200 rounded-lg p-3 text-center text-slate-500">
            Loading order details...
          </div>
        )}

        {selectedTimeline && !timelineLoading && (
          <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="font-bold text-slate-900">
                Order {selectedTimeline.order.orderId} Details
              </div>
              <a
                href={selectedTimeline.order.trackingUrl}
                target="_blank"
                rel="noreferrer"
                className="text-blue-600 underline text-[11px]"
              >
                Tracking Link
              </a>
            </div>

            {selectedTimeline.order.deliveryAddress?.deliveryAddress && (
              <div className="text-[11px] text-slate-600">
                <strong>Address:</strong>{' '}
                {selectedTimeline.order.deliveryAddress.deliveryAddress}
              </div>
            )}

            {selectedTimeline.order.proofOfDelivery &&
              (selectedTimeline.order.proofOfDelivery.otpCode ||
                selectedTimeline.order.proofOfDelivery.verifiedAt) && (
                <div className="bg-indigo-50 border border-indigo-200 rounded p-2 text-[11px] flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-indigo-950">
                      Proof of Delivery OTP
                    </div>
                    <div className="text-indigo-700">
                      {selectedTimeline.order.proofOfDelivery.verifiedAt
                        ? `Verified ${formatDate(selectedTimeline.order.proofOfDelivery.verifiedAt)}`
                        : selectedTimeline.order.proofOfDelivery.otpRequired
                          ? 'Required on delivery handover'
                          : 'Optional handover code'}
                    </div>
                  </div>
                  {selectedTimeline.order.proofOfDelivery.otpCode && (
                    <span className="font-mono text-sm font-bold tracking-widest bg-white border border-indigo-200 text-indigo-900 px-2 py-0.5 rounded">
                      {selectedTimeline.order.proofOfDelivery.otpCode}
                    </span>
                  )}
                </div>
              )}

            {/* Financials */}
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Financials ({selectedTimeline.financials.currency})
              </div>
              <div className="grid grid-cols-2 gap-1 bg-slate-50 p-2 rounded border border-slate-100 text-[11px]">
                <div>Items Subtotal:</div>
                <div className="text-right font-mono">
                  {selectedTimeline.financials.itemsSubtotal}
                </div>
                <div>Discount:</div>
                <div className="text-right font-mono">
                  -{selectedTimeline.financials.discountAmount}
                </div>
                <div>Delivery Fee:</div>
                <div className="text-right font-mono">
                  {selectedTimeline.financials.deliveryCharges}
                </div>
                <div>Tax ({selectedTimeline.financials.taxRate}%):</div>
                <div className="text-right font-mono">
                  {selectedTimeline.financials.taxationAmount}
                </div>
                <div>Tip:</div>
                <div className="text-right font-mono">
                  {selectedTimeline.financials.tipping}
                </div>
                <div className="font-bold border-t border-slate-200 pt-1">
                  Total:
                </div>
                <div className="text-right font-mono font-bold border-t border-slate-200 pt-1">
                  {selectedTimeline.financials.orderAmount}
                </div>
              </div>
            </div>

            {/* Status History */}
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Status Timeline
              </div>
              {selectedTimeline.statusHistory.length === 0 ? (
                <div className="text-[11px] text-slate-400">
                  No history entries recorded.
                </div>
              ) : (
                <ul className="space-y-1">
                  {selectedTimeline.statusHistory.map((h, idx) => (
                    <li
                      key={`${h.status}-${idx}`}
                      className="flex items-start justify-between bg-slate-50 px-2 py-1 rounded text-[11px]"
                    >
                      <div>
                        <span className="font-semibold">{h.status}</span>{' '}
                        <span className="text-slate-500">
                          ({h.actorType || 'SYSTEM'})
                        </span>
                        {h.reason && (
                          <div className="text-slate-600">{h.reason}</div>
                        )}
                      </div>
                      <span className="text-slate-500 shrink-0 ml-2">
                        {formatDate(h.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* ERPNext Sync Status */}
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase mb-1">
                ERPNext Sync Events
              </div>
              {selectedTimeline.erpEvents.length === 0 ? (
                <div className="text-[11px] text-slate-400">
                  No ERPNext events yet (created on delivery/paid cancel).
                </div>
              ) : (
                <div className="space-y-1.5">
                  {selectedTimeline.erpEvents.map(evt => (
                    <div
                      key={evt._id}
                      className="border border-slate-200 rounded p-2 text-[11px] space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{evt.eventType}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            ERP_BADGE[evt.status] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {evt.status}
                        </span>
                      </div>
                      {evt.externalDocName && (
                        <div className="text-emerald-700 font-mono">
                          {evt.externalDocType}: {evt.externalDocName}
                        </div>
                      )}
                      {evt.lastError && (
                        <div className="text-rose-700 break-words">
                          Error: {evt.lastError}
                        </div>
                      )}
                      {(evt.status === 'FAILED' || evt.status === 'DEAD_LETTER') && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleRetryErp(evt._id)}
                          className="px-2 py-1 rounded bg-amber-500 text-white font-semibold hover:bg-amber-600 disabled:opacity-50"
                        >
                          Retry ERP Sync
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Egypt ETA e-Receipt v1.2 Preview */}
            <div className="border-t border-slate-100 pt-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">
                  Egypt ETA e-Receipt (v1.2)
                </div>
                <button
                  type="button"
                  disabled={etaLoading}
                  onClick={handleToggleEtaReceipt}
                  className="px-2 py-1 rounded border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  {etaLoading
                    ? 'Loading...'
                    : showEtaJson
                      ? 'Hide Preview'
                      : 'Preview JSON'}
                </button>
              </div>
              {showEtaJson && etaReceipt && (
                <div className="bg-slate-50 border border-slate-200 rounded p-2 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        etaReceipt.validation.ok
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {etaReceipt.validation.ok ? 'VALID' : 'INVALID'}
                      {etaReceipt.etaStatus?.status
                        ? ` · ${etaReceipt.etaStatus.status}`
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        navigator.clipboard?.writeText(
                          JSON.stringify(etaReceipt.receipt, null, 2)
                        )
                      }
                      className="text-blue-700 underline font-medium"
                    >
                      Copy JSON
                    </button>
                  </div>
                  {!etaReceipt.validation.ok &&
                    etaReceipt.validation.errors.length > 0 && (
                      <ul className="list-disc pl-4 text-rose-700">
                        {etaReceipt.validation.errors.map((errMsg, idx) => (
                          <li key={idx}>{errMsg}</li>
                        ))}
                      </ul>
                    )}
                  <pre className="max-h-48 overflow-auto bg-slate-900 text-slate-100 p-2 rounded text-[10px] leading-relaxed">
                    {JSON.stringify(etaReceipt.receipt, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Agent Actions */}
            <div className="border-t border-slate-200 pt-2.5 space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">
                Agent Actions
              </div>

              {!['DELIVERED', 'CANCELLED', 'COMPLETED'].includes(
                selectedTimeline.order.orderStatus
              ) && (
                <div className="space-y-1.5 bg-rose-50/60 border border-rose-200 rounded p-2">
                  <div className="font-semibold text-rose-900">Cancel Order</div>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={e => setCancelReason(e.target.value)}
                    placeholder="Cancellation reason (e.g. customer requested)"
                    className="w-full px-2 py-1 border border-rose-200 rounded bg-white text-xs"
                  />
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleCancelOrder}
                    className="w-full py-1.5 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
                  >
                    {actionLoading ? 'Working...' : 'Confirm Cancel Order'}
                  </button>
                </div>
              )}

              {selectedTimeline.order.paymentStatus === 'PAID' && (
                <div className="space-y-1.5 bg-amber-50/70 border border-amber-200 rounded p-2">
                  <div className="font-semibold text-amber-950">
                    Refund Paid Order ({selectedTimeline.order.paymentMethod || 'PAID'})
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      step="0.01"
                      value={refundAmount}
                      onChange={e => setRefundAmount(e.target.value)}
                      placeholder={`Full (${selectedTimeline.financials.orderAmount} ${selectedTimeline.financials.currency})`}
                      className="w-32 px-2 py-1 border border-amber-200 rounded bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={refundReason}
                      onChange={e => setRefundReason(e.target.value)}
                      placeholder="Refund reason"
                      className="flex-1 px-2 py-1 border border-amber-200 rounded bg-white text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleRefundOrder}
                    className="w-full py-1.5 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
                  >
                    {actionLoading ? 'Working...' : 'Issue Refund'}
                  </button>
                </div>
              )}

              <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded p-2">
                <div className="font-semibold text-slate-900">
                  Issue Compensation Coupon
                </div>
                <div className="flex gap-1">
                  {[10, 15, 20].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setCouponPercent(pct)}
                      className={`flex-1 py-1 rounded border font-medium ${
                        couponPercent === pct
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={couponPercent}
                    onChange={e => setCouponPercent(Number(e.target.value))}
                    className="w-14 px-1.5 py-1 border border-slate-300 rounded text-center bg-white"
                  />
                </div>
                <input
                  type="text"
                  value={couponReason}
                  onChange={e => setCouponReason(e.target.value)}
                  placeholder="Reason (e.g. Late delivery)"
                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                />
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleIssueCoupon}
                  className="w-full py-1.5 rounded bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-50"
                >
                  Issue {couponPercent}% Coupon
                </button>
                {issuedCoupon && (
                  <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                    <span className="font-mono font-bold text-emerald-900">
                      {issuedCoupon}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        navigator.clipboard?.writeText(issuedCoupon)
                      }
                      className="text-emerald-800 underline font-medium"
                    >
                      Copy
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
