import React from 'react';
import type { OrderStatus } from '../types';

const CONFIG: Record<OrderStatus, { label: string; dot: string; classes: string }> = {
  pending: {
    label: 'Pending',
    dot: 'bg-amber-500',
    classes: 'bg-amber-50 text-amber-800 ring-amber-200/80',
  },
  approved: {
    label: 'Approved',
    dot: 'bg-sky-500',
    classes: 'bg-sky-50 text-sky-800 ring-sky-200/80',
  },
  delivered: {
    label: 'Delivered',
    dot: 'bg-emerald-500',
    classes: 'bg-emerald-50 text-emerald-800 ring-emerald-200/80',
  },
  rejected: {
    label: 'Declined',
    dot: 'bg-rose-500',
    classes: 'bg-rose-50 text-rose-700 ring-rose-200/80',
  },
  cancelled: {
    label: 'Cancelled',
    dot: 'bg-slate-400',
    classes: 'bg-slate-100 text-slate-600 ring-slate-200',
  },
};

export const StatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => {
  const { label, dot, classes } = CONFIG[status] ?? CONFIG.pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
};
