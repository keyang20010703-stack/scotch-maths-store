import {RewardArt} from './RewardArt';
import React from 'react';
import {
  Award,
  BookOpen,
  Bookmark,
  Calculator,
  Compass,
  Crown,
  Grid2x2,
  Music,
  Pencil,
  Sparkles,
  Star,
  Ticket,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';

export const ICON_OPTIONS = [
  { key: 'ticket', label: 'Pass', Icon: Ticket },
  { key: 'award', label: 'Badge', Icon: Award },
  { key: 'crown', label: 'Privilege', Icon: Crown },
  { key: 'sparkles', label: 'Boost', Icon: Sparkles },
  { key: 'pencil', label: 'Stationery', Icon: Pencil },
  { key: 'music', label: 'Music', Icon: Music },
  { key: 'users', label: 'Partner', Icon: Users },
  { key: 'grid', label: 'Notes', Icon: Grid2x2 },
  { key: 'bookmark', label: 'Bookmark', Icon: Bookmark },
  { key: 'compass', label: 'Geometry', Icon: Compass },
  { key: 'calculator', label: 'Calculator', Icon: Calculator },
  { key: 'trophy', label: 'Trophy', Icon: Trophy },
  { key: 'book', label: 'Study', Icon: BookOpen },
  { key: 'zap', label: 'Power-Up', Icon: Zap },
  { key: 'star', label: 'Star', Icon: Star },
] as const;

export const ACCENT_OPTIONS = [
  {
    key: 'cardinal',
    label: 'Cardinal',
    surface: '#FDF2F4',
    tint: '#FCE4E8',
    iconBg: '#FFFFFF',
    iconColor: '#9B1C2E',
    swatch: '#9B1C2E',
  },
  {
    key: 'navy',
    label: 'Indigo',
    surface: '#F1F5FD',
    tint: '#E1EAFA',
    iconBg: '#FFFFFF',
    iconColor: '#1E3A8A',
    swatch: '#1E3A8A',
  },
  {
    key: 'gold',
    label: 'Amber',
    surface: '#FEF9EC',
    tint: '#FDF0CE',
    iconBg: '#FFFFFF',
    iconColor: '#B45309',
    swatch: '#D97706',
  },
  {
    key: 'emerald',
    label: 'Emerald',
    surface: '#EEFBF4',
    tint: '#D8F5E5',
    iconBg: '#FFFFFF',
    iconColor: '#047857',
    swatch: '#059669',
  },
  {
    key: 'plum',
    label: 'Violet',
    surface: '#F6F2FE',
    tint: '#EAE0FC',
    iconBg: '#FFFFFF',
    iconColor: '#6D28D9',
    swatch: '#7C3AED',
  },
  {
    key: 'slate',
    label: 'Slate',
    surface: '#F3F4F6',
    tint: '#E5E7EB',
    iconBg: '#FFFFFF',
    iconColor: '#334155',
    swatch: '#475569',
  },
] as const;

interface ItemArtworkProps {
  imageUrl?: string | null;
  iconKey?: string;
  accentColor?: string;
  name: string;
  className?: string;
  compact?: boolean;
}

export const ItemArtwork: React.FC<ItemArtworkProps> = ({
  imageUrl,
  iconKey = 'star',
  accentColor = 'cardinal',
  name,
  className = '',
  compact = false,
}) => {
  if (imageUrl) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img src={imageUrl} alt={name} className="h-full w-full object-cover" loading="lazy" />
      </div>
    );
  }

  const iconObj = ICON_OPTIONS.find((i) => i.key === iconKey) ?? ICON_OPTIONS[ICON_OPTIONS.length - 1];
  const accentObj = ACCENT_OPTIONS.find((a) => a.key === accentColor) ?? ACCENT_OPTIONS[0];
  const Icon = iconObj.Icon;

  return (
    <div
      data-accent={accentObj.key}
      style={{
        background: `radial-gradient(circle at 75% 25%, ${accentObj.tint} 0%, ${accentObj.surface} 72%)`,
      }}
      className={`item-artwork-stage relative flex items-center justify-center overflow-hidden ${className}`}
    >
      {!compact && ['ticket','award','sparkles','music','users','grid','compass','crown','pencil','zap'].includes(iconKey) ?
        <RewardArt kind={iconKey} ink={accentObj.iconColor}/> : <div
        style={{ backgroundColor: accentObj.iconBg, color: accentObj.iconColor }}
        className={`item-artwork-badge relative flex items-center justify-center shadow-[0_4px_16px_-4px_rgba(15,23,42,0.1)] ring-1 ring-black/[0.04] transition-transform duration-200 group-hover:scale-105 ${
          compact ? 'h-9 w-9 rounded-xl' : 'h-14 w-14 rounded-2xl'
        }`}
      >
        <Icon className={compact ? 'h-4 w-4' : 'h-7 w-7'} strokeWidth={1.85} />
      </div>}
    </div>
  );
};
