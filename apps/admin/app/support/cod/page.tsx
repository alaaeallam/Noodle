'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  RiderCodBalanceItem,
  RiderCodBalancesResponse,
  RiderCodSummaryResponse,
  fetchRiderCodBalances,
  fetchRiderCodLedger,
  recordRiderCodHandover,
} from '@/lib/services/supportApi';
import { getToken } from '@/lib/auth/token';

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function SupportCodLedgerPage() {
  const [tokenOverride, setTokenOverride] = useState('');
  const [mounted, setMounted] = useState(false);
  const [hasAdminSession, setHasAdminSession] = useState(false);
  const [showTokenBox, setShowTokenBox] = useState(false);

  const [balances, setBalances] = useState<RiderCodBalancesResponse | null>(null);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [riderFilter, setRiderFilter] = useState('');

  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const [ledger, setLedger] = useState<RiderCodSummaryResponse | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const [handoverAmount, setHandoverAmount] = useState('');
  const [handoverRef, setHandoverRef] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [allowOverpay, setAllowOverpay] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadLedger = useCallback(
    async (riderId: string, tokenArg?: string) => {
      setSelectedRiderId(riderId);
      setLoadingLedger(true);
      setError(null);
      try {
        const res = await fetchRiderCodLedger(riderId, 30, tokenArg ?? tokenOverride);
        setLedger(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load rider COD ledger');
      } finally {
        setLoadingLedger(false);
      }
    },
    [tokenOverride]
  );

  const loadBalances = useCallback(
    async (tokenArg?: string, keepSelectedId?: string | null) => {
      setLoadingBalances(true);
      setError(null);
      try {
        const res = await fetchRiderCodBalances(tokenArg ?? tokenOverride);
        setBalances(res);
        const targetId =
          keepSelectedId && res.riders.some(r => r._id === keepSelectedId)
            ? keepSelectedId
            : res.riders[0]?._id;
        if (targetId) {
          await loadLedger(targetId, tokenArg ?? tokenOverride);
        } else {
          setSelectedRiderId(null);
          setLedger(null);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load rider COD balances');
      } finally {
        setLoadingBalances(false);
      }
    },
    [loadLedger, tokenOverride]
  );

  useEffect(() => {
    setMounted(true);
    const adminJwt = getToken();
    setHasAdminSession(Boolean(adminJwt));

    const saved =
      typeof window !== 'undefined'
        ? window.sessionStorage.getItem('noodle.support.token') || ''
        : '';
    if (saved) setTokenOverride(saved);

    if (adminJwt || saved) {
      loadBalances(saved || undefined);
    }
  }, [loadBalances]);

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

  const handleRecordHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRiderId) return;
    const parsedAmount = Number(handoverAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Handover amount must be greater than 0.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await recordRiderCodHandover(
        selectedRiderId,
        {
          amount: parsedAmount,
          reference: handoverRef.trim() || undefined,
          note: handoverNote.trim() || undefined,
          allowOverpay,
        },
        tokenOverride
      );
      setNotice(
        res.alreadyRecorded
          ? `Reference already recorded. Current cash in hand: ${res.codCashInHand.toFixed(2)} EGP.`
          : `Recorded handover of ${parsedAmount.toFixed(2)} EGP. New cash in hand: ${res.codCashInHand.toFixed(2)} EGP.`
      );
      setHandoverAmount('');
      setHandoverRef('');
      setHandoverNote('');
      setAllowOverpay(false);
      await loadBalances(tokenOverride, selectedRiderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record COD handover');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredRiders = useMemo<RiderCodBalanceItem[]>(() => {
    const list = balances?.riders || [];
    const q = riderFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      r =>
        (r.name || '').toLowerCase().includes(q) ||
        (r.username || '').toLowerCase().includes(q) ||
        (r.phone || '').toLowerCase().includes(q)
    );
  }, [balances, riderFilter]);

  const overLimitCount = useMemo(
    () => (balances?.riders || []).filter(r => r.overLimit).length,
    [balances]
  );

  const hasToken = Boolean(tokenOverride.trim() || hasAdminSession);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-4 md:p-6 text-xs">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Top Bar */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Rider COD Cash-Settlement Ledger
            </h1>
            <p className="text-xs text-slate-500">
              Track rider cash-in-hand balances, credit limits &amp; record bank/cashier handovers
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/support/sidebar"
              className="px-3 py-1.5 rounded border border-slate-200 font-medium text-slate-700 hover:bg-slate-100"
            >
              Support Sidebar
            </Link>
            <button
              type="button"
              disabled={loadingBalances}
              onClick={() => loadBalances(tokenOverride, selectedRiderId)}
              className="px-3 py-1.5 rounded bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {loadingBalances ? 'Refreshing...' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={() => setShowTokenBox(s => !s)}
              className="px-3 py-1.5 rounded border border-slate-200 font-medium text-slate-600 hover:bg-slate-100"
            >
              {showTokenBox ? 'Hide Token' : 'Token'}
            </button>
          </div>
        </div>

        {showTokenBox && (
          <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm">
            <label className="block text-[11px] text-slate-600 mb-1">
              Support API / Admin Bearer Token (optional if logged into Admin)
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={tokenOverride}
                onChange={e => handleTokenChange(e.target.value)}
                placeholder="Paste SUPPORT_API_TOKEN or Admin JWT"
                className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-slate-50"
              />
              <button
                type="button"
                onClick={() => loadBalances(tokenOverride, selectedRiderId)}
                className="px-3 py-1.5 rounded bg-slate-900 text-white font-semibold"
              >
                Load
              </button>
            </div>
          </div>
        )}

        {mounted && !hasToken && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3 text-xs">
            No Admin session detected. Sign in to Noodle Admin or click{' '}
            <strong>Token</strong> above to authenticate.
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3 text-xs">
            {error}
          </div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3 text-xs">
            {notice}
          </div>
        )}

        {/* KPI Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm">
            <div className="text-[11px] text-slate-500 uppercase font-semibold">
              Tracked Riders
            </div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">
              {balances?.count ?? 0}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm">
            <div className="text-[11px] text-slate-500 uppercase font-semibold">
              Total Cash In Hand
            </div>
            <div className="text-xl font-bold text-slate-900 mt-0.5 font-mono">
              {(balances?.totalCashInHand ?? 0).toFixed(2)} EGP
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm">
            <div className="text-[11px] text-slate-500 uppercase font-semibold">
              Riders Over Limit
            </div>
            <div
              className={`text-xl font-bold mt-0.5 ${
                overLimitCount > 0 ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {overLimitCount}
            </div>
          </div>
        </div>

        {/* Main Split View */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Riders List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-3 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">
                Riders ({filteredRiders.length})
              </div>
              <input
                type="text"
                value={riderFilter}
                onChange={e => setRiderFilter(e.target.value)}
                placeholder="Filter name / phone..."
                className="w-44 px-2 py-1 border border-slate-300 rounded text-xs"
              />
            </div>

            {loadingBalances && !balances ? (
              <div className="py-6 text-center text-slate-400">Loading riders...</div>
            ) : filteredRiders.length === 0 ? (
              <div className="py-6 text-center text-slate-400">No riders found.</div>
            ) : (
              <div className="space-y-1.5 max-h-[600px] overflow-auto pr-1">
                {filteredRiders.map(r => {
                  const isSelected = selectedRiderId === r._id;
                  return (
                    <button
                      key={r._id}
                      type="button"
                      onClick={() => loadLedger(r._id)}
                      className={`w-full text-left border rounded-md p-2.5 transition ${
                        isSelected
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 truncate">
                          {r.name || r.username || r._id}
                        </div>
                        {r.overLimit && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold shrink-0">
                            OVER LIMIT
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {r.phone || r.username || 'No phone'}
                      </div>
                      <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-slate-100 text-[11px]">
                        <span>
                          Cash:{' '}
                          <strong className="font-mono text-slate-900">
                            {r.codCashInHand.toFixed(2)}
                          </strong>{' '}
                          / {r.codCashLimit.toFixed(0)} EGP
                        </span>
                        {(r.tipWalletBalance ?? 0) > 0 && (
                          <span className="text-emerald-700 font-mono">
                            Tips: {(r.tipWalletBalance ?? 0).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Selected Rider Handover + Ledger */}
          <div className="lg:col-span-7 space-y-4">
            {loadingLedger && !ledger ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">
                Loading rider ledger...
              </div>
            ) : !ledger ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-400">
                Select a rider on the left to inspect COD ledger and record handovers.
              </div>
            ) : (
              <>
                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        {ledger.rider.name || ledger.rider._id}
                      </h2>
                      <div className="text-[11px] text-slate-500">
                        {ledger.rider.phone || 'No phone'} · Limit{' '}
                        {ledger.rider.codCashLimit.toFixed(2)} EGP
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">Cash In Hand</div>
                      <div
                        className={`text-base font-bold font-mono ${
                          ledger.rider.overLimit ? 'text-rose-600' : 'text-slate-900'
                        }`}
                      >
                        {ledger.rider.codCashInHand.toFixed(2)} EGP
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="bg-slate-50 rounded p-2 border border-slate-100">
                      <div className="text-slate-500">Collected</div>
                      <div className="font-mono font-bold text-slate-900">
                        {ledger.totals.totalCollected.toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded p-2 border border-slate-100">
                      <div className="text-slate-500">Handed Over</div>
                      <div className="font-mono font-bold text-emerald-700">
                        {ledger.totals.totalHandedOver.toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded p-2 border border-slate-100">
                      <div className="text-slate-500">Adjustments</div>
                      <div className="font-mono font-bold text-slate-900">
                        {ledger.totals.totalAdjustments.toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded p-2 border border-slate-100">
                      <div className="text-slate-500">Ledger Balance</div>
                      <div className="font-mono font-bold text-slate-900">
                        {ledger.totals.ledgerBalance.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {/* Handover Form */}
                  <form
                    onSubmit={handleRecordHandover}
                    className="bg-slate-50 border border-slate-200 rounded p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="font-semibold text-slate-900">
                        Record Cash Handover
                      </div>
                      {ledger.rider.codCashInHand > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setHandoverAmount(ledger.rider.codCashInHand.toFixed(2))
                          }
                          className="text-blue-700 underline text-[11px] font-medium"
                        >
                          Fill Full Balance ({ledger.rider.codCashInHand.toFixed(2)})
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min={0.01}
                        required
                        value={handoverAmount}
                        onChange={e => setHandoverAmount(e.target.value)}
                        placeholder="Amount received (EGP)"
                        className="px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                      />
                      <input
                        type="text"
                        value={handoverRef}
                        onChange={e => setHandoverRef(e.target.value)}
                        placeholder="Receipt / Reference (idempotent)"
                        className="px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      value={handoverNote}
                      onChange={e => setHandoverNote(e.target.value)}
                      placeholder="Optional note (e.g. Shift end cashier deposit)"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                    />
                    <div className="flex items-center justify-between pt-1">
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowOverpay}
                          onChange={e => setAllowOverpay(e.target.checked)}
                        />
                        Allow overpay above current cash-in-hand
                      </label>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-4 py-1.5 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {submitting ? 'Recording...' : 'Record Handover'}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Entries Table */}
                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm space-y-2">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Recent Ledger Entries ({ledger.entries.length})
                  </div>
                  {ledger.entries.length === 0 ? (
                    <div className="py-4 text-center text-slate-400">
                      No COD ledger entries recorded yet for this rider.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-1.5 pr-2">Date</th>
                            <th className="py-1.5 pr-2">Type</th>
                            <th className="py-1.5 pr-2 text-right">Amount</th>
                            <th className="py-1.5 pr-2">Order</th>
                            <th className="py-1.5 pr-2">Ref / Note</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ledger.entries.map(entry => {
                            const badgeCls =
                              entry.entryType === 'HANDOVER'
                                ? 'bg-emerald-100 text-emerald-800'
                                : entry.entryType === 'COLLECTED'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700';
                            return (
                              <tr
                                key={entry._id}
                                className="border-b border-slate-100 last:border-b-0"
                              >
                                <td className="py-1.5 pr-2 whitespace-nowrap text-slate-600">
                                  {formatDate(entry.createdAt)}
                                </td>
                                <td className="py-1.5 pr-2">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${badgeCls}`}
                                  >
                                    {entry.entryType}
                                  </span>
                                </td>
                                <td className="py-1.5 pr-2 text-right font-mono font-semibold">
                                  {entry.amount.toFixed(2)}
                                </td>
                                <td className="py-1.5 pr-2 font-mono text-slate-600">
                                  {entry.orderId || '—'}
                                </td>
                                <td className="py-1.5 pr-2 text-slate-600">
                                  {[entry.reference, entry.note]
                                    .filter(Boolean)
                                    .join(' · ') || '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
