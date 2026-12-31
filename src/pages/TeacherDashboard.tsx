import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Coins,
  LogOut,
  Package,
  RefreshCw,
  Settings,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { api } from '../api';
import type { TeacherOverview } from '../types';
import { AwardTab } from '../components/teacher/AwardTab';
import { OrdersTab } from '../components/teacher/OrdersTab';
import { InventoryTab } from '../components/teacher/InventoryTab';
import { StudentsTab } from '../components/teacher/StudentsTab';
import { SettingsTab } from '../components/teacher/SettingsTab';
import { ThemeToggle } from '../components/ThemeToggle';

interface TeacherDashboardProps {
  onLogout: () => void;
  notify: (type: 'success' | 'error', text: string) => void;
}

type TeacherTab = 'orders' | 'award' | 'inventory' | 'students' | 'settings';

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ onLogout, notify }) => {
  const [data, setData] = useState<TeacherOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TeacherTab>('orders');
  const [selectedClassId, setSelectedClassId] = useState<number | 'all'>('all');

  const loadOverview = useCallback(async () => {
    try {
      const res = await api.teacherOverview();
      setData(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9]">
        <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  const { stats, classes, students, items, orders, presets, recentTransactions, settings } = data;

  const navItems = [
    {
      id: 'orders' as const,
      label: 'Orders',
      Icon: Package,
      badge: stats.pendingOrders > 0 ? stats.pendingOrders : null,
    },
    { id: 'award' as const, label: 'Award Points', Icon: Coins, badge: null },
    { id: 'inventory' as const, label: 'Rewards', Icon: ShoppingBag, badge: null },
    { id: 'students' as const, label: 'Classes & Students', Icon: Users, badge: null },
    { id: 'settings' as const, label: 'Settings', Icon: Settings, badge: null },
  ];

  return (
    <div className="min-h-screen bg-[#F6F7F9] pb-16">
      {/* Unified Slim Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Left: Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Award className="h-4 w-4" />
            </div>
            <div className="hidden sm:block">
              <span className="font-display text-sm font-bold text-slate-900">
                {settings.storeName}
              </span>
            </div>
          </div>

          {/* Center: Clean Segmented Tabs */}
          <nav className="hidden items-center gap-1 rounded-xl bg-slate-100 p-1 md:flex">
            {navItems.map(({ id, label, Icon, badge }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {badge !== null && (
                  <span className="font-mono-num rounded-full bg-[#9B1C2E] px-1.5 py-0.2 text-[10px] text-white">
                    {badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Right: Class Filter + Actions */}
          <div className="flex items-center gap-2">
            {(activeTab === 'orders' || activeTab === 'award' || activeTab === 'students') && (
              <select
                value={selectedClassId}
                onChange={(e) =>
                  setSelectedClassId(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                aria-label="Filter class"
                className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:ring-1 focus:ring-slate-900 focus:outline-none"
              >
                <option value="all">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <ThemeToggle />
            <button
              type="button"
              onClick={loadOverview}
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              title="Refresh"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 md:hidden">
          {navItems.map(({ id, label, badge }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeTab === id ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              {label}
              {badge !== null ? ` (${badge})` : ''}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5 sm:px-6">
        {/* Compact Single-Row Metrics Strip */}
        <div className="grid grid-cols-2 divide-x divide-slate-100 rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] ring-1 ring-slate-900/[0.06] sm:grid-cols-4">
          {[
            {
              label: 'Pending',
              value: String(stats.pendingOrders),
              accent: stats.pendingOrders > 0 ? 'text-[#9B1C2E]' : 'text-slate-900',
              tab: 'orders' as const,
            },
            {
              label: 'To Deliver',
              value: String(stats.approvedOrders),
              accent: 'text-sky-700',
              tab: 'orders' as const,
            },
            {
              label: `Total ${settings.currencyName}`,
              value: `${stats.totalCoinsInCirculation.toLocaleString()} ${settings.currencySymbol}`,
              accent: 'text-amber-700',
              tab: 'award' as const,
            },
            {
              label: 'Students',
              value: String(stats.totalStudents),
              accent: 'text-slate-900',
              tab: 'students' as const,
            },
          ].map((m) => (
            <button
              key={m.label}
              type="button"
              onClick={() => setActiveTab(m.tab)}
              className="flex items-center justify-between px-4 py-3 text-left transition first:rounded-l-2xl last:rounded-r-2xl hover:bg-slate-50/80"
            >
              <span className="text-xs font-medium text-slate-400">{m.label}</span>
              <span className={`font-display font-mono-num text-base font-bold ${m.accent}`}>
                {m.value}
              </span>
            </button>
          ))}
        </div>

        {/* Active Tab */}
        {activeTab === 'orders' && (
          <OrdersTab
            orders={orders}
            selectedClassId={selectedClassId}
            settings={settings}
            onRefresh={loadOverview}
            notify={notify}
          />
        )}

        {activeTab === 'award' && (
          <AwardTab
            classes={classes}
            students={students}
            presets={presets}
            recentTransactions={recentTransactions}
            selectedClassId={selectedClassId}
            settings={settings}
            onRefresh={loadOverview}
            notify={notify}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryTab
            items={items}
            settings={settings}
            onRefresh={loadOverview}
            notify={notify}
          />
        )}

        {activeTab === 'students' && (
          <StudentsTab
            classes={classes}
            students={students}
            selectedClassId={selectedClassId}
            onSelectClass={setSelectedClassId}
            settings={settings}
            onRefresh={loadOverview}
            notify={notify}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            settings={settings}
            presets={presets}
            onRefresh={loadOverview}
            notify={notify}
          />
        )}
      </main>
    </div>
  );
};
