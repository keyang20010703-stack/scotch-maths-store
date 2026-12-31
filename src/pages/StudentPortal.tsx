import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Check,
  LogOut,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { api, type StudentDashboardResponse } from '../api';
import type { OrderRecord, StoreItem } from '../types';
import { CoinBadge } from '../components/CoinBadge';
import { ItemArtwork } from '../components/ItemArtwork';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { ThemeToggle } from '../components/ThemeToggle';
import { formatDateTime, formatRelativeTime } from '../utils/format';

interface StudentPortalProps {
  onLogout: () => void;
  notify: (type: 'success' | 'error', text: string) => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ onLogout, notify }) => {
  const [data, setData] = useState<StudentDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'shop' | 'orders' | 'history'>('shop');

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [wishes,setWishes]=useState<number[]>([]);
  const [wishOnly,setWishOnly]=useState(false);
  const [sortPrice,setSortPrice]=useState(false);
  function saveWishes(next:number[]){
    setWishes(next);
    try {localStorage.setItem('rewards.wishes.'+data!.student.id, JSON.stringify(next))} catch {notify('error','Your list is available for this visit only.')}
  }
  const [affordableOnly, setAffordableOnly] = useState(false);

  const [redeemItem, setRedeemItem] = useState<StoreItem | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [studentNote, setStudentNote] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.studentDashboard();
      setData(res);
      try{
        const ids=JSON.parse(localStorage.getItem('rewards.wishes.'+res.student.id) || '[]');
        if(Array.isArray(ids)) setWishes(ids.filter(id=>res.items.some(item=>item.id===id)));
      }catch{setWishes([])}
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load store.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const categories = useMemo(() => {
    if (!data) return ['All'];
    return ['All', ...Array.from(new Set(data.items.map((it) => it.category)))];
  }, [data]);

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.items.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (wishOnly && !wishes.includes(item.id)) return false;
      if (affordableOnly && (item.price > data.student.balance || item.stock === 0)) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    }).sort((a,b)=>sortPrice?a.price-b.price:0);
  }, [data, selectedCategory, searchQuery, affordableOnly,wishes,wishOnly,sortPrice]);

  const openRedeemModal = (item: StoreItem) => {
    setRedeemItem(item);
    setQuantity(1);
    setStudentNote('');
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemItem) return;
    setPlacingOrder(true);
    try {
      await api.placeOrder({
        itemId: redeemItem.id,
        quantity,
        studentNote,
      });
      notify('success', `Ordered ${redeemItem.name}`);
      saveWishes(wishes.filter(i=>i!==redeemItem.id));
      setRedeemItem(null);
      await loadDashboard();
      setActiveTab('orders');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Order failed.');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCancelOrder = async (order: OrderRecord) => {
    setCancellingId(order.id);
    try {
      await api.cancelOrder(order.id);
      notify('success', 'Order cancelled & refunded');
      await loadDashboard();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Cancel failed.');
    } finally {
      setCancellingId(null);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9]">
        <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  const { student, orders, transactions, settings } = data;
  const goal=data.items.find(i=>i.id===wishes[0]);
  const activeOrdersCount = orders.filter(
    (o) => o.status === 'pending' || o.status === 'approved'
  ).length;
  const maxQty = redeemItem
    ? Math.max(
        1,
        Math.min(
          5,
          redeemItem.stock ?? 5,
          redeemItem.price > 0 ? Math.floor(student.balance / redeemItem.price) : 5
        )
      )
    : 1;

  return (
    <div className="min-h-screen bg-[#F6F7F9] pb-16">
      {/* Slim Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#9B1C2E] text-white">
              <Award className="h-4 w-4" />
            </div>
            <span className="font-display text-sm font-bold text-slate-900 sm:text-base">
              {settings.storeName}
            </span>
          </div>

          {/* Center Tabs */}
          <nav className="hidden items-center gap-1 rounded-xl bg-slate-100 p-1 md:flex">
            {[
              { id: 'shop' as const, label: 'Shop', count: null },
              { id: 'orders' as const, label: 'Orders', count: activeOrdersCount || null },
              { id: 'history' as const, label: 'History', count: null },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeTab === t.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
                {t.count !== null && (
                  <span className="font-mono-num rounded-full bg-[#9B1C2E] px-1.5 py-0.2 text-[10px] text-white">
                    {t.count}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Right User + Balance */}
          <div className="flex items-center gap-2">
            <CoinBadge amount={student.balance} symbol={settings.currencySymbol} size="md" />
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-slate-900 leading-tight">{student.name}</p>
              <p className="text-[11px] text-slate-400">{student.class_name}</p>
            </div>
            <ThemeToggle />
            <button
              type="button"
              onClick={loadDashboard}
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

        {/* Mobile Tabs */}
        <div className="flex gap-1 border-t border-slate-100 px-4 py-2 md:hidden">
          {[
            { id: 'shop' as const, label: 'Shop' },
            { id: 'orders' as const, label: `Orders${activeOrdersCount ? ` (${activeOrdersCount})` : ''}` },
            { id: 'history' as const, label: 'History' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                activeTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {activeTab==='shop' && <div className="store-intro"><div><small>SCOTCH COLLEGE · MATHEMATICS</small><h1>Reward shop</h1></div>
          <div className="goal">{goal ? <><small>YOUR SAVING GOAL</small><strong>{goal.name}</strong>
          <progress value={Math.min(student.balance,goal.price)} max={Math.max(1,goal.price)}/>
          <span>{goal.stock===0?'Currently sold out':student.balance>=goal.price?'Ready to redeem':(goal.price-student.balance)+' '+settings.currencySymbol+' to go'} · <button onClick={()=>saveWishes(wishes.slice(1))}>Remove goal</button></span></>
          : <><small>YOUR SAVING GOAL</small><strong>What are you saving for?</strong><span>Tap a heart to start a wishlist on this device.</span></>}</div></div>}
        {/* Compact Balance Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white px-5 py-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-slate-900/[0.06]">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display font-mono-num text-3xl font-extrabold text-slate-900">
              {student.balance.toLocaleString()}
            </span>
            <span className="text-sm font-semibold text-amber-700">
              {settings.currencyName}
            </span>
          </div>
          <div className="flex items-center gap-6 text-xs">
            <div>
              <span className="text-slate-400">Earned</span>
              <p className="font-mono-num font-semibold text-slate-800">
                {student.total_earned.toLocaleString()} {settings.currencySymbol}
              </p>
            </div>
            <div className="h-6 w-px bg-slate-200" />
            <div>
              <span className="text-slate-400">Active Orders</span>
              <p className="font-mono-num font-semibold text-slate-800">{activeOrdersCount}</p>
            </div>
          </div>
        </div>

        {/* SHOP TAB */}
        {activeTab === 'shop' && (
          <section className="mt-5 space-y-5 animate-fade-up">
            <div className="flex gap-3 text-xs font-semibold text-slate-700">
              <button className="filter-link" aria-pressed={wishOnly} onClick={()=>setWishOnly(!wishOnly)}>♡ Wishlist ({wishes.length})</button>
              <button className="filter-link" aria-pressed={sortPrice} onClick={()=>setSortPrice(!sortPrice)}>Lowest price first</button>
            </div>
            <div className="flex flex-wrap justify-between gap-3 sm:items-center">
              <div className="flex flex-wrap items-center gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      selectedCategory === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAffordableOnly((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    affordableOnly
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-50'
                  }`}
                >
                  {affordableOnly && <Check className="h-3 w-3" />}
                  Affordable
                </button>
                <div className="relative min-w-0 flex-1 sm:w-52">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search..."
                    className="w-full rounded-full bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 ring-1 ring-slate-200/80 placeholder:text-slate-400 focus:ring-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Product Grid */}
            {filteredItems.length === 0 ? (
              <div className="rounded-2xl bg-white py-16 text-center ring-1 ring-slate-900/[0.06]">
                <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-500">No rewards found</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredItems.map((item) => {
                  const outOfStock = item.stock !== null && item.stock <= 0;
                  const canAfford = student.balance >= item.price;
                  const shortfall = Math.max(0, item.price - student.balance);
                  const pct =
                    item.price > 0 ? Math.min(100, Math.round((student.balance / item.price) * 100)) : 100;

                  return (
                    <article
                      key={item.id}
                      className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-slate-900/[0.06] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(15,23,42,0.12)]"
                    >
                      <div className="relative h-36">
                        <button className="favourite" aria-label={"Save "+item.name} aria-pressed={wishes.includes(item.id)} onClick={()=>saveWishes(wishes.includes(item.id)?wishes.filter(i=>i!==item.id):[item.id,...wishes])}>{wishes.includes(item.id)?"♥":"♡"}</button>
                        <ItemArtwork
                          imageUrl={item.image_url}
                          iconKey={item.icon_key}
                          accentColor={item.accent_color}
                          name={item.name}
                          className="h-full w-full"
                        />
                        {wishes.includes(item.id)&&item.id!==goal?.id && <button className="make-goal" onClick={()=>saveWishes([item.id,...wishes.filter(i=>i!==item.id)])}>Make goal</button>}
                        {item.stock !== null && (
                          <span
                            className={`absolute top-2.5 right-2.5 rounded-full px-2 py-0.5 text-[11px] font-medium backdrop-blur-xs ${
                              outOfStock
                                ? 'bg-rose-600 text-white'
                                : item.stock <= 3
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-white/85 text-slate-700'
                            }`}
                          >
                            {outOfStock ? 'Sold out' : `${item.stock} left`}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col p-4">
                        <h3 className="font-display text-[15px] font-bold text-slate-900 leading-snug">
                          {item.name}
                        </h3>
                        {item.description && (
                          <p className="mt-1 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-500">
                            {item.description}
                          </p>
                        )}

                        <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                          <CoinBadge
                            amount={item.price}
                            symbol={settings.currencySymbol}
                            size="sm"
                          />

                          {outOfStock ? (
                            <span className="text-xs font-medium text-slate-400">Sold out</span>
                          ) : canAfford ? (
                            <button
                              type="button"
                              onClick={() => openRedeemModal(item)}
                              className="rounded-lg bg-[#9B1C2E] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#821626]"
                            >
                              Redeem
                            </button>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-amber-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="font-mono-num text-[11px] font-medium text-slate-400">
                                −{shortfall} {settings.currencySymbol}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <section className="mt-5 space-y-3 animate-fade-up">
            {orders.length === 0 ? (
              <div className="rounded-2xl bg-white py-16 text-center ring-1 ring-slate-900/[0.06]">
                <Package className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-500">No orders yet</p><button className="mt-3 text-sm font-bold text-[#9B1C2E]" onClick={()=>setActiveTab("shop")}>Browse rewards →</button>
              </div>
            ) : (
              orders.map((order) => {
                const isClosed = order.status === 'rejected' || order.status === 'cancelled';
                const step =
                  order.status === 'delivered' ? 3 : order.status === 'approved' ? 2 : 1;

                return (
                  <div
                    key={order.id}
                    data-reward={order.status==='approved' && ['crown','ticket','zap','music','sparkles','users'].includes(order.item_icon_key)?'pass':'item'}
                    className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ring-1 ring-slate-900/[0.06]"
                  >
                    {order.status==='approved' && ['crown','ticket','zap','music','sparkles','users'].includes(order.item_icon_key) && <p className="ticket-title">CLASSROOM PASS · #{String(order.id).padStart(4,'0')} · Show your teacher to use this reward.</p>}
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <ItemArtwork
                          imageUrl={order.item_image_url}
                          iconKey={order.item_icon_key}
                          accentColor={order.item_accent_color}
                          name={order.item_name}
                          compact
                          className="h-12 w-12 shrink-0 rounded-xl"
                        />
                        <div>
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
                          </div>
                          <p className="mt-0.5 text-xs text-slate-400">
                            #{order.id} · {formatDateTime(order.created_at)}
                            {order.student_note && ` · "${order.student_note}"`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <CoinBadge
                          amount={order.total_price}
                          symbol={settings.currencySymbol}
                          size="sm"
                        />
                        {order.status === 'pending' && (
                          <button
                            type="button"
                            disabled={cancellingId === order.id}
                            onClick={() => handleCancelOrder(order)}
                            className="rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50 disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>

                    {order.teacher_note && (
                      <p className="mt-3 rounded-xl bg-sky-50/70 px-3 py-2 text-xs text-sky-900">
                        <span className="font-semibold">Teacher:</span> {order.teacher_note}
                      </p>
                    )}

                    {!isClosed && (
                      <div className="mt-3 flex items-center gap-6 border-t border-slate-100 pt-3 text-xs">
                        {['Placed', 'Approved', 'Delivered'].map((label, idx) => {
                          const done = step >= idx + 1;
                          return (
                            <div key={label} className="flex items-center gap-1.5">
                              <span
                                className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                                  done ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'
                                }`}
                              >
                                {done ? <Check className="h-2.5 w-2.5" /> : idx + 1}
                              </span>
                              <span className={done ? 'font-medium text-slate-800' : 'text-slate-400'}>
                                {label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* HISTORY TAB */}
        {activeTab === 'history' && (
          <section className="mt-5 animate-fade-up">
            <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/[0.06]">
              {transactions.length === 0 ? (
                <div className="py-14 text-center text-sm text-slate-400">No transactions yet</div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {transactions.map((tx) => {
                    const positive = tx.amount >= 0;
                    return (
                      <li
                        key={tx.id}
                        className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/60"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                              positive
                                ? 'bg-emerald-50 text-emerald-600'
                                : 'bg-rose-50 text-rose-600'
                            }`}
                          >
                            {positive ? (
                              <ArrowDownLeft className="h-4 w-4" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </span>
                          <div>
                            <p className="text-sm font-medium text-slate-900">{tx.reason}</p>
                            <p className="text-xs text-slate-400">
                              {formatRelativeTime(tx.created_at)}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <CoinBadge
                            amount={tx.amount}
                            symbol={settings.currencySymbol}
                            size="sm"
                            showSign
                            variant={positive ? 'positive' : 'negative'}
                          />
                          <p className="font-mono-num mt-0.5 text-[11px] text-slate-400">
                            {tx.balance_after.toLocaleString()} {settings.currencySymbol}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Redeem Modal */}
      <Modal
        open={redeemItem !== null}
        onClose={() => setRedeemItem(null)}
        title={redeemItem?.name ?? 'Redeem'}
      >
        {redeemItem && (
          <form onSubmit={handleConfirmOrder} className="space-y-4">
            <div className="flex items-center gap-3.5 rounded-xl bg-slate-50 p-3">
              <ItemArtwork
                imageUrl={redeemItem.image_url}
                iconKey={redeemItem.icon_key}
                accentColor={redeemItem.accent_color}
                name={redeemItem.name}
                compact
                className="h-14 w-14 shrink-0 rounded-xl"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900">{redeemItem.name}</p>
                <div className="mt-1">
                  <CoinBadge
                    amount={redeemItem.price}
                    symbol={settings.currencySymbol}
                    size="sm"
                  />
                </div>
              </div>
            </div>

            {maxQty > 1 && (
              <div className="flex items-center justify-between rounded-xl px-3.5 py-2.5 ring-1 ring-slate-200">
                <span className="text-xs font-semibold text-slate-600">Quantity</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="h-7 w-7 rounded-lg bg-slate-100 text-sm font-bold text-slate-700 hover:bg-slate-200"
                  >
                    −
                  </button>
                  <span className="font-mono-num w-6 text-center text-sm font-semibold">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="h-7 w-7 rounded-lg bg-slate-100 text-sm font-bold text-slate-700 hover:bg-slate-200"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <input
              type="text"
              value={studentNote}
              onChange={(e) => setStudentNote(e.target.value)}
              placeholder="Optional note (e.g. colour, lesson)..."
              className="w-full rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
            />

            <div className="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-xs text-slate-300">
              <span>Balance after order</span>
              <span className="font-mono-num text-sm font-bold text-white">
                {(student.balance - redeemItem.price * quantity).toLocaleString()}{' '}
                {settings.currencySymbol}
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRedeemItem(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={placingOrder}
                className="rounded-xl bg-[#9B1C2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#821626] disabled:opacity-50"
              >
                {placingOrder
                  ? 'Ordering...'
                  : `Redeem (${(redeemItem.price * quantity).toLocaleString()} ${settings.currencySymbol})`}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
