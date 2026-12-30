import React, { useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { api } from '../../api';
import type { PublicSettings, RewardPreset } from '../../types';

interface SettingsTabProps {
  settings: PublicSettings;
  presets: RewardPreset[];
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error', text: string) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  presets,
  onRefresh,
  notify,
}) => {
  const [storeName, setStoreName] = useState(settings.storeName);
  const [teacherName, setTeacherName] = useState(settings.teacherName);
  const [currencyName, setCurrencyName] = useState(settings.currencyName);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [showDemoHint, setShowDemoHint] = useState(settings.showDemoHint);
  const [savingBrand, setSavingBrand] = useState(false);

  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const [newPresetLabel, setNewPresetLabel] = useState('');
  const [newPresetAmount, setNewPresetAmount] = useState('15');
  const [addingPreset, setAddingPreset] = useState(false);

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBrand(true);
    try {
      await api.updateSettings({
        storeName,
        teacherName,
        currencyName,
        currencySymbol,
        showDemoHint,
      });
      notify('success', 'Settings saved');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingBrand(false);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPass(true);
    try {
      await api.updateSettings({ currentPasscode, newPasscode });
      notify('success', 'Passcode updated');
      setCurrentPasscode('');
      setNewPasscode('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingPass(false);
    }
  };

  const handleAddPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetLabel.trim()) return;
    setAddingPreset(true);
    try {
      await api.createPreset({
        label: newPresetLabel.trim(),
        amount: Number(newPresetAmount) || 10,
        category: 'Academic',
      });
      setNewPresetLabel('');
      notify('success', 'Preset added');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Add failed.');
    } finally {
      setAddingPreset(false);
    }
  };

  const handleDeletePreset = async (id: number) => {
    try {
      await api.deletePreset(id);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12 animate-fade-up">
      {/* Left Column */}
      <div className="space-y-5 lg:col-span-6">
        <form
          onSubmit={handleSaveBrand}
          className="space-y-3.5 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]"
        >
          <h2 className="font-display text-sm font-bold text-slate-900">Store</h2>

          <div>
            <label className="mb-1 block text-xs text-slate-500">Store Name</label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:ring-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-500">Teacher / Dept</label>
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              className="w-full rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:ring-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="mb-1 block text-xs text-slate-500">Points Name</label>
              <input
                type="text"
                value={currencyName}
                onChange={(e) => setCurrencyName(e.target.value)}
                className="w-full rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Unit</label>
              <input
                type="text"
                maxLength={6}
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="w-full rounded-xl bg-slate-50 px-3 py-2 text-center text-sm font-bold ring-1 ring-slate-200 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={showDemoHint}
              onChange={(e) => setShowDemoHint(e.target.checked)}
              className="accent-[#9B1C2E]"
            />
            Show demo quick-login links on sign-in page
          </label>

          <button
            type="submit"
            disabled={savingBrand}
            className="rounded-xl bg-[#9B1C2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#821626] disabled:opacity-50"
          >
            {savingBrand ? 'Saving...' : 'Save'}
          </button>
        </form>

        <form
          onSubmit={handleChangePasscode}
          className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]"
        >
          <h2 className="font-display text-sm font-bold text-slate-900">Teacher Passcode</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="password"
              required
              value={currentPasscode}
              onChange={(e) => setCurrentPasscode(e.target.value)}
              placeholder="Current"
              className="rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={4}
              value={newPasscode}
              onChange={(e) => setNewPasscode(e.target.value)}
              placeholder="New passcode"
              className="rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingPass}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Update Passcode
          </button>
        </form>

        <div className="flex items-center justify-between rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
          <span className="font-display text-sm font-bold text-slate-900">Backup</span>
          <a
            href="/api/teacher/export"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-200/70"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </a>
        </div>
      </div>

      {/* Right Column: Presets */}
      <div className="lg:col-span-6">
        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
          <h2 className="font-display text-sm font-bold text-slate-900">Reward Presets</h2>

          <form onSubmit={handleAddPreset} className="mt-3 flex gap-2">
            <input
              type="text"
              required
              value={newPresetLabel}
              onChange={(e) => setNewPresetLabel(e.target.value)}
              placeholder="New preset label..."
              className="flex-1 rounded-xl bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200 focus:bg-white focus:outline-none"
            />
            <input
              type="number"
              required
              value={newPresetAmount}
              onChange={(e) => setNewPresetAmount(e.target.value)}
              className="font-mono-num w-16 rounded-xl bg-slate-50 px-2 py-2 text-center text-xs font-bold ring-1 ring-slate-200"
            />
            <button
              type="submit"
              disabled={addingPreset}
              className="inline-flex items-center gap-1 rounded-xl bg-[#9B1C2E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#821626]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <ul className="mt-3 divide-y divide-slate-100">
            {presets.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2.5 text-xs">
                <span className="font-medium text-slate-800">{p.label}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-bold text-amber-700">
                    +{p.amount} {settings.currencySymbol}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(p.id)}
                    className="rounded-md p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
