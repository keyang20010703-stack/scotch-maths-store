import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../api';
import type {
  ClassGroup,
  PublicSettings,
  RewardPreset,
  StudentSummary,
  TransactionRecord,
} from '../../types';
import { CoinBadge } from '../CoinBadge';
import { Modal } from '../Modal';
import { formatRelativeTime } from '../../utils/format';

interface AwardTabProps {
  classes: ClassGroup[];
  students: StudentSummary[];
  presets: RewardPreset[];
  recentTransactions: TransactionRecord[];
  selectedClassId: number | 'all';
  settings: PublicSettings;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error', text: string) => void;
}

export const AwardTab: React.FC<AwardTabProps> = ({
  classes,
  students,
  presets,
  recentTransactions,
  selectedClassId,
  settings,
  onRefresh,
  notify,
}) => {
  const [classroom,setClassroom]=useState(false);
  React.useEffect(()=>{
    setSelectedIds([]);setSearch('');setLastAward(null);
  },[selectedClassId]);
  const [quick,setQuick]=useState(0);
  const [lastAward,setLastAward]=useState<{id:number;after:number;reason:string}|null>(null);
  const [search, setSearch] = useState('');
  const [sortByClass, setSortByClass] = useState(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [mode, setMode] = useState<'award' | 'deduct'>('award');
  const [amount, setAmount] = useState<string>('15');
  const [reason, setReason] = useState<string>('Homework Excellence');
  const [submitting, setSubmitting] = useState(false);
  const [reversingId, setReversingId] = useState<number | null>(null);

  // Edit Awards Modal state
  const [editAwardsOpen, setEditAwardsOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newAmount, setNewAmount] = useState('15');
  const [editingPresetId, setEditingPresetId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);

  const visibleStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (selectedClassId !== 'all' && s.class_id !== selectedClassId) return false;
      if (q) {
        return (
          s.name.toLowerCase().includes(q) ||
          s.student_code.toLowerCase().includes(q) ||
          s.class_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, selectedClassId, search]);

  const groupedByClass = useMemo(() => {
    const map = new Map<number, { cls: ClassGroup | undefined; students: StudentSummary[] }>();
    for (const s of visibleStudents) {
      if (!map.has(s.class_id)) {
        map.set(s.class_id, {
          cls: classes.find((c) => c.id === s.class_id),
          students: [],
        });
      }
      map.get(s.class_id)!.students.push(s);
    }
    return Array.from(map.entries()).map(([classId, group]) => ({
      classId,
      className: group.cls?.name ?? group.students[0]?.class_name ?? 'Class',
      classCode: group.cls?.class_code ?? '',
      students: group.students,
    }));
  }, [visibleStudents, classes]);

  const selectedStudents = useMemo(
    () => students.filter((s) => selectedIds.includes(s.id)),
    [students, selectedIds]
  );

  const toggleStudent = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleClassSelection = (classStudents: StudentSummary[]) => {
    const ids = classStudents.map((s) => s.id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleStudents.map((s) => s.id)])));
  };

  const applyPreset = (preset: RewardPreset) => {
    setMode(preset.amount >= 0 ? 'award' : 'deduct');
    setAmount(String(Math.abs(preset.amount)));
    setReason(preset.label);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.abs(Math.trunc(Number(amount)));
    if (selectedIds.length === 0) {
      notify('error', 'Select at least one student or class.');
      return;
    }
    if (!num || !reason.trim()) {
      notify('error', 'Enter points and reason.');
      return;
    }

    if (selectedStudents.length!==selectedIds.length || selectedStudents.some(st=>selectedClassId!=='all' && st.class_id!==selectedClassId)) {
      setSelectedIds([]);notify('error','The class list changed. Select the students again.');return;
    }
    if (new Set(selectedStudents.map(st=>st.class_id)).size>1 && !window.confirm('Apply this change across multiple classes?'))return;
    const signedAmount = mode === 'award' ? num : -num;
    setSubmitting(true);
    try {
      const res = await api.awardCoins({
        studentIds: selectedIds,
        amount: signedAmount,
        reason: reason.trim(),
      });
      notify(
        'success',
        `${mode === 'award' ? '+' : '−'}${num} ${settings.currencySymbol} to ${res.count} student${res.count === 1 ? '' : 's'}`
      );
      setSelectedIds([]);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReverse = async (tx: TransactionRecord) => {
    setReversingId(tx.id);
    try {
      await api.reverseTransaction(tx.id);
      notify('success', `Reversed for ${tx.student_name}`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Undo failed.');
    } finally {
      setReversingId(null);
    }
  };

  // Preset CRUD directly inside Award tab
  const handleAddPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setSavingPreset(true);
    try {
      await api.createPreset({
        label: newLabel.trim(),
        amount: Number(newAmount) || 10,
        category: 'Academic',
      });
      setNewLabel('');
      setNewAmount('15');
      notify('success', 'Award added');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to add award.');
    } finally {
      setSavingPreset(false);
    }
  };

  const startEditPreset = (p: RewardPreset) => {
    setEditingPresetId(p.id);
    setEditLabel(p.label);
    setEditAmount(String(p.amount));
  };

  const handleSavePresetEdit = async (presetId: number) => {
    if (!editLabel.trim()) return;
    setSavingPreset(true);
    try {
      await api.updatePreset(presetId, {
        label: editLabel.trim(),
        amount: Number(editAmount) || 10,
      });
      setEditingPresetId(null);
      notify('success', 'Award updated');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingPreset(false);
    }
  };

  const handleDeletePreset = async (presetId: number) => {
    try {
      await api.deletePreset(presetId);
      notify('success', 'Award removed');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const parsedNum = Math.abs(Math.trunc(Number(amount) || 0));

  const renderStudentButton = (student: StudentSummary) => {
    const selected = selectedIds.includes(student.id);
    return (
      <button
        key={student.id}
        type="button"
        onClick={() => toggleStudent(student.id)}
        className={`flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition ${
          selected
            ? 'bg-[#9B1C2E]/[0.06] ring-1.5 ring-[#9B1C2E]'
            : 'bg-slate-50/70 ring-1 ring-slate-200/70 hover:bg-slate-100/80'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
              selected
                ? 'bg-[#9B1C2E] text-white'
                : 'bg-white ring-1 ring-slate-300 text-transparent'
            }`}
          >
            <Check className="h-3 w-3" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">{student.name}</p>
            <p className="truncate text-[11px] text-slate-400">
              {student.student_code}
              {!sortByClass && ` · ${student.class_name}`}
            </p>
          </div>
        </div>
        <CoinBadge amount={student.balance} symbol={settings.currencySymbol} size="sm" />
      </button>
    );
  };

  const actions = [{amount:1,label:'Participation'},{amount:2,label:'Clear reasoning'},{amount:3,label:'Helping others'},{amount:5,label:'Outstanding effort'}];
  const latest=recentTransactions.find(tx=>lastAward && tx.id>lastAward.after && tx.student_id===lastAward.id && tx.reason===lastAward.reason && !tx.reversed && tx.type==='award');
  if(classroom)return <section className="quick-awards">
    <div className="flex justify-between items-center flex-wrap gap-3">
      <h2>Classroom mode</h2>
      <button onClick={()=>setClassroom(false)}>Exit classroom mode</button>
    </div>
    <p>Choose an award, then tap a student once to give points. Balances are hidden.</p>
    <div className="flex gap-2 flex-wrap my-5">{actions.map((act,i)=><button key={i} aria-pressed={quick===i} onClick={()=>setQuick(i)}>+{act.amount} {act.label}</button>)}</div>
    {selectedClassId==='all'? <p>Choose one class from the class menu to start.</p>:
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{visibleStudents.map(st=><button key={st.id} disabled={submitting || !!reversingId} onClick={async()=>{
      const action=actions[quick];setSubmitting(true);
      try{
        await api.awardCoins({studentIds:[st.id],amount:action.amount,reason:action.label});
        setLastAward({id:st.id,reason:action.label,after:Math.max(0,...recentTransactions.map(t=>t.id))});
        notify('success',st.name+' +'+action.amount+' '+settings.currencySymbol);await onRefresh();
      }catch{notify('error','Could not confirm the award. Check history before retrying.')}finally{setSubmitting(false)}
    }}>{st.name}</button>)}</div>}
    {latest&&<button className="mt-5" disabled={!!reversingId||submitting} onClick={()=>handleReverse(latest)}>Undo last award · {latest.student_name} +{latest.amount}</button>}
  </section>;
  return (
    <div className="grid gap-5 lg:grid-cols-12 animate-fade-up">
      <button className="rounded-xl bg-slate-900 px-4 py-3 text-white font-semibold text-sm lg:col-span-12" onClick={()=>{setSearch('');setSelectedIds([]);setClassroom(true)}}>Classroom mode · Quick awards without balances →</button>
      {/* Left: Student Picker + Recent */}
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search students..."
                className="w-full rounded-xl bg-slate-50 py-2 pr-3 pl-9 text-xs ring-1 ring-slate-200/80 placeholder:text-slate-400 focus:bg-white focus:ring-slate-900 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSortByClass((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  sortByClass
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Sort by Class
              </button>
              <button
                type="button"
                onClick={selectAllVisible}
                className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200/70"
              >
                Select all ({visibleStudents.length})
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {sortByClass ? (
            <div className="mt-4 space-y-5">
              {groupedByClass.map((group) => {
                const allInClassSelected =
                  group.students.length > 0 &&
                  group.students.every((s) => selectedIds.includes(s.id));
                const selectedInClass = group.students.filter((s) =>
                  selectedIds.includes(s.id)
                ).length;

                return (
                  <div key={group.classId} className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-xs font-bold text-slate-900">
                          {group.className}
                        </span>
                        {group.classCode && (
                          <span className="font-mono-num rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                            {group.classCode}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {selectedInClass > 0
                            ? `${selectedInClass}/${group.students.length} selected`
                            : `${group.students.length}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleClassSelection(group.students)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          allInClassSelected
                            ? 'bg-[#9B1C2E] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {allInClassSelected ? 'Deselect Class' : 'Select Class'}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {group.students.map(renderStudentButton)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {visibleStudents.map(renderStudentButton)}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]">
          <h3 className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
            Recent Activity
          </h3>
          <ul className="mt-3 divide-y divide-slate-100">
            {recentTransactions.slice(0, 10).map((tx) => {
              const positive = tx.amount >= 0;
              const canUndo =
                (tx.type === 'award' || tx.type === 'deduction') && tx.reversed === 0;
              return (
                <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800">
                      {tx.student_name}{' '}
                      <span className="font-normal text-slate-400">· {tx.reason}</span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatRelativeTime(tx.created_at)}
                      {tx.reversed === 1 && ' · Reversed'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CoinBadge
                      amount={tx.amount}
                      symbol={settings.currencySymbol}
                      size="sm"
                      showSign
                      variant={positive ? 'positive' : 'negative'}
                    />
                    {canUndo && (
                      <button
                        type="button"
                        disabled={reversingId === tx.id}
                        onClick={() => handleReverse(tx)}
                        title="Undo"
                        className="rounded-md p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Right: Award Panel */}
      <div className="lg:col-span-5">
        <form
          onSubmit={handleSubmit}
          className="sticky top-20 space-y-4 rounded-2xl bg-white p-5 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.06]"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-slate-900">
              {selectedIds.length} Selected
            </h2>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode('award')}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  mode === 'award' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
                }`}
              >
                Award
              </button>
              <button
                type="button"
                onClick={() => setMode('deduct')}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  mode === 'deduct' ? 'bg-white text-rose-600 shadow-xs' : 'text-slate-500'
                }`}
              >
                Deduct
              </button>
            </div>
          </div>

          {selectedStudents.length > 0 && (
            <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
              {selectedStudents.map((s) => (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-white"
                >
                  {s.name}
                  <button type="button" onClick={() => toggleStudent(s.id)}>
                    <X className="h-3 w-3 opacity-70 hover:opacity-100" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Presets Header + Edit Awards Button */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                Quick Awards
              </span>
              <button
                type="button"
                onClick={() => setEditAwardsOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-200"
              >
                <Edit3 className="h-3 w-3" />
                Edit Awards
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {presets.map((preset) => {
                const active =
                  reason === preset.label && Number(amount) === Math.abs(preset.amount);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'bg-[#9B1C2E]/[0.07] font-semibold text-[#9B1C2E] ring-1 ring-[#9B1C2E]'
                        : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200/70 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{preset.label}</span>
                    <span className="font-mono-num shrink-0 font-bold text-amber-700">
                      +{preset.amount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Amount */}
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={5000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-mono-num w-20 rounded-xl bg-slate-50 px-3 py-2 text-center text-sm font-bold text-slate-900 ring-1 ring-slate-200 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
            />
            <div className="flex flex-wrap gap-1">
              {[5, 10, 15, 25, 50].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmount(String(v))}
                  className={`font-mono-num rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                    Number(amount) === v
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* Reason */}
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason..."
            className="w-full rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 ring-1 ring-slate-200 placeholder:text-slate-400 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
          />

          <button
            type="submit"
            disabled={submitting || selectedIds.length === 0 || parsedNum <= 0}
            className={`w-full rounded-xl py-2.5 text-sm font-semibold text-white transition disabled:opacity-40 ${
              mode === 'award'
                ? 'bg-[#9B1C2E] hover:bg-[#821626]'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {submitting
              ? 'Saving...'
              : `${mode === 'award' ? 'Award +' : 'Deduct −'}${parsedNum} ${settings.currencySymbol}${selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}`}
          </button>
        </form>
      </div>

      {/* Edit / Add Quick Awards Modal */}
      <Modal
        open={editAwardsOpen}
        onClose={() => {
          setEditAwardsOpen(false);
          setEditingPresetId(null);
        }}
        title="Edit Quick Awards"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <form onSubmit={handleAddPreset} className="flex gap-2">
            <input
              type="text"
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="New award name (e.g. Fast Finisher)"
              className="flex-1 rounded-xl bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
            />
            <input
              type="number"
              required
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              className="font-mono-num w-16 rounded-xl bg-slate-50 px-2 py-2 text-center text-xs font-bold ring-1 ring-slate-200"
            />
            <button
              type="submit"
              disabled={savingPreset}
              className="inline-flex items-center gap-1 rounded-xl bg-[#9B1C2E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#821626]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200/70">
            {presets.map((p) => {
              const isEditing = editingPresetId === p.id;
              return (
                <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                  {isEditing ? (
                    <>
                      <input
                        type="text"
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        className="flex-1 rounded-lg bg-slate-50 px-2 py-1 text-xs ring-1 ring-slate-300"
                      />
                      <input
                        type="number"
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        className="font-mono-num w-14 rounded-lg bg-slate-50 px-2 py-1 text-center text-xs font-bold ring-1 ring-slate-300"
                      />
                      <button
                        type="button"
                        disabled={savingPreset}
                        onClick={() => handleSavePresetEdit(p.id)}
                        className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                        title="Save"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPresetId(null)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="font-medium text-slate-800">{p.label}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-num font-bold text-amber-700">
                          +{p.amount} {settings.currencySymbol}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditPreset(p)}
                          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                          title="Edit"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(p.id)}
                          className="rounded-md p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </Modal>
    </div>
  );
};
