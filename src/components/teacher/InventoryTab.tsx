import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../api';
import type { PublicSettings, StoreItem } from '../../types';
import { ACCENT_OPTIONS, ICON_OPTIONS, ItemArtwork } from '../ItemArtwork';
import { Modal } from '../Modal';

interface InventoryTabProps {
  items: StoreItem[];
  settings: PublicSettings;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error', text: string) => void;
}

const DEFAULT_CATEGORIES = [
  'Homework Passes',
  'Class Privileges',
  'Academic Boost',
  'Stationery & Gear',
  'Classroom Perks',
];

interface ItemFormState {
  id: number | null;
  name: string;
  description: string;
  category: string;
  price: string;
  unlimitedStock: boolean;
  stock: string;
  image_url: string | null;
  icon_key: string;
  accent_color: string;
  featured: boolean;
  active: boolean;
}

const EMPTY_FORM: ItemFormState = {
  id: null,
  name: '',
  description: '',
  category: 'Class Privileges',
  price: '25',
  unlimitedStock: false,
  stock: '10',
  image_url: null,
  icon_key: 'star',
  accent_color: 'cardinal',
  featured: false,
  active: true,
};

export const InventoryTab: React.FC<InventoryTabProps> = ({
  items,
  settings,
  onRefresh,
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ItemFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({});
  const [inlineBusyId, setInlineBusyId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    items.forEach((i) => set.add(i.category));
    return ['All', ...Array.from(set)];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, categoryFilter, search]);

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (item: StoreItem) => {
    setForm({
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      price: String(item.price),
      unlimitedStock: item.stock === null,
      stock: item.stock === null ? '10' : String(item.stock),
      image_url: item.image_url,
      icon_key: item.icon_key,
      accent_color: item.accent_color,
      featured: item.featured === 1,
      active: item.active === 1,
    });
    setModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { imageUrl } = await api.uploadImage(file);
      setForm((prev) => ({ ...prev, image_url: imageUrl }));
      notify('success', 'Image uploaded');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const payload: Partial<StoreItem> = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category.trim() || 'Class Privileges',
      price: Math.max(0, Math.trunc(Number(form.price) || 0)),
      stock: form.unlimitedStock ? null : Math.max(0, Math.trunc(Number(form.stock) || 0)),
      image_url: form.image_url,
      icon_key: form.icon_key,
      accent_color: form.accent_color,
      featured: form.featured ? 1 : 0,
      active: form.active ? 1 : 0,
    };

    setSaving(true);
    try {
      if (form.id) {
        await api.updateItem(form.id, payload);
        notify('success', `Saved "${payload.name}"`);
      } else {
        await api.createItem(payload);
        notify('success', `Added "${payload.name}"`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPriceSave = async (item: StoreItem) => {
    const raw = priceDrafts[item.id];
    if (raw === undefined) return;
    const nextPrice = Math.max(0, Math.trunc(Number(raw)));
    setInlineBusyId(item.id);
    try {
      await api.updateItem(item.id, { price: nextPrice });
      notify('success', `Price → ${nextPrice} ${settings.currencySymbol}`);
      setPriceDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setInlineBusyId(null);
    }
  };

  const handleQuickStockSave = async (item: StoreItem) => {
    const raw = stockDrafts[item.id];
    if (raw === undefined) return;
    const nextStock = raw.trim() === '' ? null : Math.max(0, Math.trunc(Number(raw)));
    setInlineBusyId(item.id);
    try {
      await api.updateItem(item.id, { stock: nextStock });
      notify('success', `Stock → ${nextStock === null ? '∞' : nextStock}`);
      setStockDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setInlineBusyId(null);
    }
  };

  const toggleActive = async (item: StoreItem) => {
    setInlineBusyId(item.id);
    try {
      await api.updateItem(item.id, { active: item.active === 1 ? 0 : 1 });
      notify('success', item.active === 1 ? 'Hidden' : 'Published');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setInlineBusyId(null);
    }
  };

  const handleDelete = async (item: StoreItem) => {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    setInlineBusyId(item.id);
    try {
      await api.deleteItem(item.id);
      notify('success', `Deleted "${item.name}"`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setInlineBusyId(null);
    }
  };

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                categoryFilter === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-44">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="w-full rounded-full bg-white py-1.5 pr-3 pl-8 text-xs ring-1 ring-slate-200/80 placeholder:text-slate-400 focus:ring-slate-900 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#9B1C2E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#821626]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Reward
          </button>
        </div>
      </div>

      {/* Items List */}
      <div className="grid gap-3 md:grid-cols-2">
        {filteredItems.map((item) => {
          const priceVal = priceDrafts[item.id] ?? String(item.price);
          const priceChanged =
            priceDrafts[item.id] !== undefined && Number(priceDrafts[item.id]) !== item.price;

          const stockVal =
            stockDrafts[item.id] ?? (item.stock === null ? '' : String(item.stock));
          const stockChanged =
            stockDrafts[item.id] !== undefined &&
            ((item.stock === null && stockDrafts[item.id].trim() !== '') ||
              (item.stock !== null && stockDrafts[item.id] !== String(item.stock)));

          return (
            <div
              key={item.id}
              className={`flex flex-col justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] ${
                item.active === 0 ? 'opacity-60' : ''
              }`}
            >
              <div className="flex items-center gap-3.5">
                <ItemArtwork
                  imageUrl={item.image_url}
                  iconKey={item.icon_key}
                  accentColor={item.accent_color}
                  name={item.name}
                  compact
                  className="h-14 w-14 shrink-0 rounded-xl"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-semibold text-slate-900">{item.name}</h3>
                    {item.active === 0 && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    {item.category} · {item.order_count ?? 0} redeemed
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2">
                  {/* Inline Price */}
                  <div className="flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 ring-1 ring-slate-200/80">
                    <span className="text-[11px] font-semibold text-amber-700">
                      {settings.currencySymbol}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={priceVal}
                      onChange={(e) =>
                        setPriceDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleQuickPriceSave(item);
                      }}
                      className="font-mono-num w-12 bg-transparent text-xs font-bold text-slate-900 focus:outline-none"
                    />
                    {priceChanged && (
                      <button
                        type="button"
                        disabled={inlineBusyId === item.id}
                        onClick={() => handleQuickPriceSave(item)}
                        className="rounded bg-emerald-600 p-0.5 text-white"
                        title="Save price"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {/* Inline Stock */}
                  <div className="flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 ring-1 ring-slate-200/80">
                    <span className="text-[11px] text-slate-400">Qty</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="∞"
                      value={stockVal}
                      onChange={(e) =>
                        setStockDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleQuickStockSave(item);
                      }}
                      className="font-mono-num w-10 bg-transparent text-center text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
                    />
                    {stockChanged && (
                      <button
                        type="button"
                        disabled={inlineBusyId === item.id}
                        onClick={() => handleQuickStockSave(item)}
                        className="rounded bg-emerald-600 p-0.5 text-white"
                        title="Save stock"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={inlineBusyId === item.id}
                    onClick={() => toggleActive(item)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                    title={item.active === 1 ? 'Hide' : 'Show'}
                  >
                    {item.active === 1 ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                    title="Edit Reward"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={inlineBusyId === item.id}
                    onClick={() => handleDelete(item)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Reward Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Reward' : 'New Reward'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveModal} className="space-y-4">
          <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-3">
            <ItemArtwork
              imageUrl={form.image_url}
              iconKey={form.icon_key}
              accentColor={form.accent_color}
              name={form.name || 'Preview'}
              className="h-20 w-24 shrink-0 rounded-xl"
            />
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  {uploading ? 'Uploading...' : 'Upload Photo'}
                </button>
                {form.image_url && (
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, image_url: null }))}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-rose-600 hover:bg-rose-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reset
                  </button>
                )}
              </div>

              {!form.image_url && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {ACCENT_OPTIONS.map((a) => (
                    <button
                      key={a.key}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, accent_color: a.key }))}
                      className={`h-5 w-5 rounded-full transition ${
                        form.accent_color === a.key ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                      }`}
                      style={{ backgroundColor: a.swatch }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {!form.image_url && (
            <div className="flex flex-wrap gap-1">
              {ICON_OPTIONS.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, icon_key: key }))}
                  title={label}
                  className={`rounded-lg p-1.5 ${
                    form.icon_key === key
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-500">Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Homework Pass"
                className="w-full rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Category</label>
              <input
                type="text"
                list="cat-list"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="w-full rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
              />
              <datalist id="cat-list">
                {DEFAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                Price ({settings.currencySymbol})
              </label>
              <input
                type="number"
                min={0}
                required
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                className="font-mono-num w-full rounded-xl bg-slate-50 px-3 py-2 text-sm font-bold ring-1 ring-slate-200 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-500">Description</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Short note for students..."
                className="w-full rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200/80">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.unlimitedStock}
                  onChange={(e) => setForm((f) => ({ ...f, unlimitedStock: e.target.checked }))}
                  className="accent-[#9B1C2E]"
                />
                Unlimited stock
              </label>
              {!form.unlimitedStock && (
                <input
                  type="number"
                  min={0}
                  value={form.stock}
                  onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                  className="font-mono-num w-14 rounded-lg bg-white px-2 py-1 text-center text-xs font-bold ring-1 ring-slate-200"
                />
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 ring-1 ring-slate-200/80">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                className="accent-[#9B1C2E]"
              />
              Visible in store
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#9B1C2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#821626] disabled:opacity-50"
            >
              {saving ? 'Saving...' : form.id ? 'Save' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
