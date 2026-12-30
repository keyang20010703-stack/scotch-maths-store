import React from 'react';

interface CoinBadgeProps {
  amount: number;
  symbol: string;
  size?: 'sm' | 'md' | 'lg';
  showSign?: boolean;
  variant?: 'gold' | 'positive' | 'negative' | 'dark';
}

export const CoinBadge: React.FC<CoinBadgeProps> = ({
  amount,
  symbol,
  size = 'md',
  showSign = false,
  variant = 'gold',
}) => {
  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-sm px-2.5 py-1 gap-1',
    lg: 'text-base px-3 py-1.5 gap-1.5',
  }[size];

  const variantClasses = {
    gold: 'bg-amber-50/90 text-amber-900 ring-1 ring-inset ring-amber-200/80',
    positive: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80',
    negative: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/80',
    dark: 'bg-white/10 text-amber-200 ring-1 ring-inset ring-white/15',
  }[variant];

  const formatted = showSign
    ? `${amount >= 0 ? '+' : '−'}${Math.abs(amount).toLocaleString()}`
    : amount.toLocaleString();

  const isPrefix = symbol === '$' || symbol === '£' || symbol === '€';

  return (
    <span
      className={`inline-flex items-center rounded-full font-mono-num font-semibold ${sizeClasses} ${variantClasses}`}
    >
      {isPrefix ? (
        <>
          <span className="font-bold opacity-80">{symbol}</span>
          <span>{formatted}</span>
        </>
      ) : (
        <>
          <span>{formatted}</span>
          <span className="text-[0.85em] font-medium opacity-75">{symbol}</span>
        </>
      )}
    </span>
  );
};
