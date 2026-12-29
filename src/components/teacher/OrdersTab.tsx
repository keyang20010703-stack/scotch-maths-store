import React, { useMemo, useState } from 'react';
import { Check, CheckCheck, PackageCheck, Search, X } from 'lucide-react';
import { api } from '../../api';
import type { OrderRecord, PublicSettings } from '../../types';
import { CoinBadge } from '../CoinBadge';
import { ItemArtwork } from '../ItemArtwork';
import { Modal } from '../Modal';
import { StatusBadge } from '../StatusBadge';
import { formatDateTime } from '../../utils/format';

interface OrdersTabProps {
  orders: OrderRecord[];
  selectedClassId: number | 'all';
  settings: PublicSettings;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error', text: string) => void;
}

type StatusFilter = 'pending' | 'approved' | 'delivered' | 'closed' | 'all';

export const OrdersTab: React.FC<OrdersTabProps> = ({
  orders,
  selectedClassId,
  settings,
  onRefresh,
  notify,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [search, setSearch] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  const [rejectTarget, setRejectTarget] = useState<OrderRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const classFiltered = useMemo(
    () => orders.filter((o) => (selectedClassId === 'all' ? true : o.class_id === selectedClassId)),
    [orders, selectedClassId]
  );

  const counts = useMemo(
    () => ({
      pending: classFiltered.filter((o) => o.status === 'pending').length,
      approved: classFiltered.filter((o) => o.status === 'approved').length,
      delivered: classFiltered.filter((o) => o.status === 'delivered').length,
      closed: classFiltered.filter((o) => o.status === 'rejected' || o.status === 'cancelled').length,
      all: classFiltered.length,
    }),
    [classFiltered]
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classFiltered.filter((o) => {
      if (statusFilter === 'pending' && o.status !== 'pending') return false;
      if (statusFilter === 'approved' && o.status !== 'approved') return false;
      if (statusFilter === 'delivered' && o.status !== 'delivered') return false;
      if (statusFilter === 'closed' && o.status !== 'rejected' && o.status !== 'cancelled') {
        return false;
      }
      if (q) {
        return (
          (o.student_name ?? '').toLowerCase().includes(q) ||
          (o.student_code ?? '').toLowerCase().includes(q) ||
          o.item_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [classFiltered, statusFilter, search]);

  const handleAction = async (
    order: OrderRecord,
    action: 'approve' | 'deliver' | 'approve_and_deliver'
  ) => {
    setBusyId(order.id);
    try {
      const note = (noteDrafts[order.id] ?? '').trim();
      await api.orderAction(order.id, action, note || undefined);
      notify(
        'success',
        action === 'approve'
          ? `Approved for ${order.student_name}`
          : `Delivered to ${order.student_name}`
      );
      setNoteDrafts((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      await api.orderAction(
        rejectTarget.id,
        'reject',
        rejectReason.trim() || 'Declined — refunded'
      );
      notify('success', `Declined & refunded ${rejectTarget.total_price} ${settings.currencySymbol}`);
      setRejectTarget(null);
      setRejectReason('');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Decline failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchDeliver = async () => {
    const approvedIds = filteredOrders.filter((o) => o.status === 'approved').map((o) => o.id);
    if (approvedIds.length === 0) return;
    setBatchBusy(true);
    try {
      const res = await api.batchDeliver(approvedIds, 'Delivered in class');
      notify('success', `Delivered ${res.deliveredCount} order(s)`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Batch failed.');
    } finally {
      setBatchBusy(false);
    }
  };

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Filter Bar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'pending' as const, label: 'Pending', count: counts.pending, hot: true },
            { id: 'approved' as const, label: 'To Deliver', count: counts.approved, hot: false },
            { id: 'delivered' as const, label: 'Delivered', count: counts.delivered, hot: false },
            { id: 'closed' as const, label: 'Closed', count: counts.closed, hot: false },
            { id: 'all' as const, label: 'All', count: counts.all, hot: false },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-50'
              }`}
            >
              {tab.label}
              <span
                className={`font-mono-num rounded-full px-1.5 text-[11px] ${
                  statusFilter === tab.id
                    ? 'bg-white/20 text-white'
                    : tab.hot && tab.count > 0
                      ? 'bg-[#9B1C2E] text-white'
                      : 'text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {statusFilter === 'approved' && counts.approved > 0 && (
            <button
              type="button"
              disabled={batchBusy}
              onClick={handleBatchDeliver}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Deliver All ({filteredOrders.length})
            </button>
          )}
          <div className="relative w-48">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="w-full rounded-full bg-white py-1.5 pr-3 pl-8 text-xs ring-1 ring-slate-200/80 placeholder:text-slate-400 focus:ring-slate-900 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl bg-white py-16 text-center ring-1 ring-slate-900/[0.06]">
          <PackageCheck className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-medium text-slate-400">No orders here</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredOrders.map((order) => {
            const isBusy = busyId === order.id;
            return (
              <div
                key={order.id}
                className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ring-1 ring-slate-900/[0.06]"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="flex items-start gap-3.5">
                    <ItemArtwork
                      imageUrl={order.item_image_url}
                      iconKey={order.item_icon_key}
                      accentColor={order.item_accent_color}
                      name={order.item_name}
                      compact
                      className="h-12 w-12 shrink-0 rounded-xl"
                    />
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {order.item_name}
                          {order.quantity > 1 && (
                            <span className="font-mono-num ml-1 text-slate-400">
                              ×{order.quantity}
                            </span>
                          )}
                        </h3>
                        <StatusBadge status={order.status} />
                        <CoinBadge
                          amount={order.total_price}
                          symbol={settings.currencySymbol}
                          size="sm"
                        />
                      </div>
                      <p className="text-xs text-slate-500">
                        <span className="font-medium text-slate-800">{order.student_name}</span> ·{' '}
                        {order.class_name} · {formatDateTime(order.created_at)}
                      </p>
                      {order.student_note && (
                        <p className="pt-1 text-xs text-amber-800">Note: “{order.student_note}”</p>
                      )}
                      {order.teacher_note && (
                        <p className="text-xs text-sky-700">Teacher: “{order.teacher_note}”</p>
                      )}
                    </div>
                  </div>

                  {(order.status === 'pending' || order.status === 'approved') && (
                    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                      <input
                        type="text"
                        value={noteDrafts[order.id] ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="Add note..."
                        className="w-40 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs ring-1 ring-slate-200 placeholder:text-slate-400 focus:bg-white focus:ring-slate-900 focus:outline-none"
                      />

                      {order.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(order, 'approve')}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(order, 'approve_and_deliver')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Deliver
                          </button>
                        </>
                      )}

                      {order.status === 'approved' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(order, 'deliver')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <PackageCheck className="h-3.5 w-3.5" />
                          Mark Delivered
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectTarget(order);
                          setRejectReason(noteDrafts[order.id] ?? '');
                        }}
                        className="rounded-lg p-1.5 text-slate-400 ring-1 ring-slate-200 transition hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-200"
                        title="Decline & Refund"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Decline Modal */}
      <Modal
        open={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title="Decline & Refund"
        subtitle={
          rejectTarget
            ? `Refund ${rejectTarget.total_price} ${settings.currencySymbol} to ${rejectTarget.student_name}`
            : undefined
        }
      >
        {rejectTarget && (
          <form onSubmit={handleConfirmReject} className="space-y-4">
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason (optional)..."
              className="w-full rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm ring-1 ring-slate-200 focus:bg-white focus:ring-rose-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rejectTarget.id}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Decline & Refund
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
