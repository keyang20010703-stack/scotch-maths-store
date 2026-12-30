import React, { useMemo, useState } from 'react';
import {
  Copy,
  Edit3,
  FolderPlus,
  History,
  KeyRound,
  Search,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { api } from '../../api';
import type {
  ClassGroup,
  OrderRecord,
  PublicSettings,
  StudentSummary,
  TransactionRecord,
} from '../../types';
import { CoinBadge } from '../CoinBadge';
import { Modal } from '../Modal';
import { StatusBadge } from '../StatusBadge';
import { formatDateTime } from '../../utils/format';

interface StudentsTabProps {
  classes: ClassGroup[];
  students: StudentSummary[];
  selectedClassId: number | 'all';
  onSelectClass: (id: number | 'all') => void;
  settings: PublicSettings;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error', text: string) => void;
}

export const StudentsTab: React.FC<StudentsTabProps> = ({
  classes,
  students,
  selectedClassId,
  onSelectClass,
  settings,
  onRefresh,
  notify,
}) => {
  const [search, setSearch] = useState('');

  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassGroup | null>(null);
  const [className, setClassName] = useState('');
  const [classCode, setClassCode] = useState('');
  const [yearLevel, setYearLevel] = useState('Year 7');
  const [term, setTerm] = useState('Term 1, 2026');

  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentSummary | null>(null);
  const [stName, setStName] = useState('');
  const [stClassId, setStClassId] = useState<number>(classes[0]?.id ?? 0);
  const [stCode, setStCode] = useState('');
  const [stPin, setStPin] = useState('');
  const [stStartingBalance, setStStartingBalance] = useState('0');

  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkClassId, setBulkClassId] = useState<number>(classes[0]?.id ?? 0);
  const [bulkText, setBulkText] = useState('');
  const [bulkBalance, setBulkBalance] = useState('20');
  const [importedCredentials, setImportedCredentials] = useState<
    Array<{ name: string; studentCode: string; pin: string }>
  >([]);

  const [pinTarget, setPinTarget] = useState<StudentSummary | null>(null);
  const [customPin, setCustomPin] = useState('');
  const [issuedPinInfo, setIssuedPinInfo] = useState<{
    name: string;
    code: string;
    pin: string;
  } | null>(null);

  const [historyData, setHistoryData] = useState<{
    student: StudentSummary;
    transactions: TransactionRecord[];
    orders: OrderRecord[];
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const visibleStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (selectedClassId !== 'all' && s.class_id !== selectedClassId) return false;
      if (q) {
        return (
          s.name.toLowerCase().includes(q) ||
          s.student_code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, selectedClassId, search]);

  const openCreateClass = () => {
    setEditingClass(null);
    setClassName('');
    setClassCode('');
    setYearLevel('Year 7');
    setTerm('Term 1, 2026');
    setClassModalOpen(true);
  };

  const openEditClass = (cls: ClassGroup) => {
    setEditingClass(cls);
    setClassName(cls.name);
    setClassCode(cls.class_code || '');
    setYearLevel(cls.year_level);
    setTerm(cls.term);
    setClassModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingClass) {
        await api.updateClass(editingClass.id, {
          name: className,
          yearLevel,
          term,
          classCode: classCode || undefined,
        });
        notify('success', 'Class updated');
      } else {
        await api.createClass({
          name: className,
          yearLevel,
          term,
          classCode: classCode || undefined,
        });
        notify('success', 'Class created');
      }
      setClassModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveClass = async (cls: ClassGroup) => {
    if (!window.confirm(`Archive "${cls.name}"?`)) return;
    try {
      await api.deleteClass(cls.id);
      notify('success', 'Class archived');
      if (selectedClassId === cls.id) onSelectClass('all');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Archive failed.');
    }
  };

  const openAddStudent = () => {
    setEditingStudent(null);
    setStName('');
    setStClassId(selectedClassId !== 'all' ? selectedClassId : classes[0]?.id ?? 0);
    setStCode('');
    setStPin('');
    setStStartingBalance('0');
    setStudentModalOpen(true);
  };

  const openEditStudent = (s: StudentSummary) => {
    setEditingStudent(s);
    setStName(s.name);
    setStClassId(s.class_id);
    setStCode(s.student_code);
    setStPin('');
    setStudentModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingStudent) {
        await api.updateStudent(editingStudent.id, {
          name: stName,
          classId: stClassId,
          studentCode: stCode,
        });
        notify('success', `Updated ${stName}`);
      } else {
        const res = await api.createStudent({
          classId: stClassId,
          name: stName,
          studentCode: stCode || undefined,
          pin: stPin || undefined,
          startingBalance: Number(stStartingBalance) || 0,
        });
        setIssuedPinInfo({
          name: res.student.name,
          code: res.student.student_code,
          pin: res.issuedPin,
        });
      }
      setStudentModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.bulkImportStudents({
        classId: bulkClassId,
        rosterText: bulkText,
        startingBalance: Number(bulkBalance) || 0,
      });
      setImportedCredentials(res.created);
      setBulkText('');
      notify('success', `Imported ${res.count} student(s)`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinTarget) return;
    setSaving(true);
    try {
      const res = await api.updateStudent(pinTarget.id, {
        resetPin: true,
        newPin: customPin.trim() || undefined,
      });
      if (res.issuedPin) {
        setIssuedPinInfo({
          name: pinTarget.name,
          code: pinTarget.student_code,
          pin: res.issuedPin,
        });
      }
      setPinTarget(null);
      setCustomPin('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async (student: StudentSummary) => {
    try {
      const res = await api.studentHistory(student.id);
      setHistoryData(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Load failed.');
    }
  };

  const handleRemoveStudent = async (student: StudentSummary) => {
    if (!window.confirm(`Remove ${student.name}?`)) return;
    try {
      await api.deleteStudent(student.id);
      notify('success', `Removed ${student.name}`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Remove failed.');
    }
  };

  const copyCredentials = () => {
    const lines = [
      'Name,Code,PIN',
      ...importedCredentials.map((c) => `${c.name},${c.studentCode},${c.pin}`),
    ].join('\n');
    navigator.clipboard.writeText(lines);
    notify('success', 'Copied CSV');
  };

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Compact Class Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onSelectClass('all')}
          className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
            selectedClassId === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-50'
          }`}
        >
          All ({students.length})
        </button>

        {classes.map((cls) => {
          const active = selectedClassId === cls.id;
          return (
            <div
              key={cls.id}
              className={`inline-flex items-center gap-1 rounded-full py-1 pr-1.5 pl-3 text-xs font-medium ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200/80'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectClass(cls.id)}
                className="inline-flex items-center gap-1.5"
              >
                <span>{cls.name}</span>
                <span
                  className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {cls.class_code}
                </span>
                <span className="opacity-60">({cls.student_count ?? 0})</span>
              </button>
              <button
                type="button"
                onClick={() => openEditClass(cls)}
                className="rounded-full p-1 opacity-50 hover:opacity-100"
                title="Edit class"
              >
                <Edit3 className="h-3 w-3" />
              </button>
              {(cls.student_count ?? 0) === 0 && (
                <button
                  type="button"
                  onClick={() => handleArchiveClass(cls)}
                  className="rounded-full p-1 opacity-50 hover:text-rose-400 hover:opacity-100"
                  title="Archive class"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={openCreateClass}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-slate-500 ring-1 ring-dashed ring-slate-300 hover:bg-white hover:text-slate-900"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          New Class
        </button>
      </div>

      {/* Table Card */}
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="relative w-52">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search students..."
              className="w-full rounded-full bg-slate-50 py-1.5 pr-3 pl-8 text-xs ring-1 ring-slate-200/80 placeholder:text-slate-400 focus:bg-white focus:ring-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBulkClassId(selectedClassId !== 'all' ? selectedClassId : classes[0]?.id ?? 0);
                setImportedCredentials([]);
                setBulkModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </button>
            <button
              type="button"
              onClick={openAddStudent}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#9B1C2E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#821626]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Student
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400 uppercase">
                <th className="px-5 py-3">Student</th>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3">Balance</th>
                <th className="px-4 py-3">Earned</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleStudents.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 text-sm font-medium text-slate-900">{s.name}</td>
                  <td className="font-mono-num px-4 py-3 font-medium text-slate-500">
                    {s.student_code}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{s.class_name}</td>
                  <td className="px-4 py-3">
                    <CoinBadge amount={s.balance} symbol={settings.currencySymbol} size="sm" />
                  </td>
                  <td className="font-mono-num px-4 py-3 text-slate-400">
                    {s.total_earned.toLocaleString()} {settings.currencySymbol}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openHistory(s)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                        title="History"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPinTarget(s);
                          setCustomPin('');
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                        title="Reset PIN"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditStudent(s)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                        title="Edit"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveStudent(s)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Issued PIN Modal */}
      <Modal
        open={issuedPinInfo !== null}
        onClose={() => setIssuedPinInfo(null)}
        title="Student Credentials"
      >
        {issuedPinInfo && (
          <div className="space-y-4 text-center">
            <p className="text-sm font-semibold text-slate-900">{issuedPinInfo.name}</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/80">
                <p className="text-[11px] text-slate-400">Code</p>
                <p className="font-mono-num mt-0.5 text-lg font-bold text-slate-900">
                  {issuedPinInfo.code}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/80">
                <p className="text-[11px] text-slate-400">PIN</p>
                <p className="font-mono-num mt-0.5 text-lg font-bold text-[#9B1C2E]">
                  {issuedPinInfo.pin}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIssuedPinInfo(null)}
              className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white"
            >
              Done
            </button>
          </div>
        )}
      </Modal>

      {/* Class Modal */}
      <Modal
        open={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        title={editingClass ? 'Edit Class' : 'New Class'}
      >
        <form onSubmit={handleSaveClass} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-500">Class Name</label>
            <input
              type="text"
              required
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="e.g. Year 10 Maths (10M1)"
              className="w-full rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm ring-1 ring-slate-200 focus:bg-white focus:ring-slate-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              Class Join Code (students enter this to see only their class)
            </label>
            <input
              type="text"
              value={classCode}
              onChange={(e) =>
                setClassCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16))
              }
              placeholder="e.g. 10M1 (auto-generated if blank)"
              className="font-mono-num w-full rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm font-bold uppercase ring-1 ring-slate-200 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={yearLevel}
              onChange={(e) => setYearLevel(e.target.value)}
              placeholder="Year 10"
              className="w-full rounded-xl bg-slate-50 px-3.5 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Term 1, 2026"
              className="w-full rounded-xl bg-slate-50 px-3.5 py-2 text-sm ring-1 ring-slate-200 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setClassModalOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#9B1C2E] px-4 py-2 text-xs font-semibold text-white"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Student Modal */}
      <Modal
        open={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        title={editingStudent ? 'Edit Student' : 'Add Student'}
      >
        <form onSubmit={handleSaveStudent} className="space-y-3">
          <input
            type="text"
            required
            value={stName}
            onChange={(e) => setStName(e.target.value)}
            placeholder="Student name"
            className="w-full rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm ring-1 ring-slate-200 focus:bg-white focus:outline-none"
          />
          <select
            value={stClassId}
            onChange={(e) => setStClassId(Number(e.target.value))}
            className="w-full rounded-xl bg-slate-50 px-3 py-2.5 text-sm ring-1 ring-slate-200"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={stCode}
              onChange={(e) => setStCode(e.target.value.toUpperCase())}
              placeholder="Code (auto)"
              className="font-mono-num rounded-xl bg-slate-50 px-3 py-2 text-sm uppercase ring-1 ring-slate-200"
            />
            {!editingStudent && (
              <input
                type="text"
                maxLength={4}
                value={stPin}
                onChange={(e) => setStPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="PIN (auto)"
                className="font-mono-num rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200"
              />
            )}
          </div>
          {!editingStudent && (
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 ring-1 ring-slate-200/80">
              <span className="text-xs text-slate-500">Starting {settings.currencySymbol}</span>
              <input
                type="number"
                min={0}
                value={stStartingBalance}
                onChange={(e) => setStStartingBalance(e.target.value)}
                className="font-mono-num w-20 rounded-lg bg-white px-2 py-1 text-right text-sm font-bold ring-1 ring-slate-200"
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStudentModalOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#9B1C2E] px-4 py-2 text-xs font-semibold text-white"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Import Modal */}
      <Modal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="Bulk Import"
        maxWidthClass="max-w-lg"
      >
        {importedCredentials.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-700">
                Created {importedCredentials.length} accounts
              </span>
              <button
                type="button"
                onClick={copyCredentials}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy CSV
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto rounded-xl ring-1 ring-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Code</th>
                    <th className="px-3 py-2">PIN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importedCredentials.map((c) => (
                    <tr key={c.studentCode}>
                      <td className="px-3 py-2 font-medium">{c.name}</td>
                      <td className="font-mono-num px-3 py-2">{c.studentCode}</td>
                      <td className="font-mono-num px-3 py-2 font-bold text-[#9B1C2E]">{c.pin}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <form onSubmit={handleBulkImport} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={bulkClassId}
                onChange={(e) => setBulkClassId(Number(e.target.value))}
                className="rounded-xl bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                value={bulkBalance}
                onChange={(e) => setBulkBalance(e.target.value)}
                placeholder={`Starting ${settings.currencySymbol}`}
                className="font-mono-num rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold ring-1 ring-slate-200"
              />
            </div>
            <textarea
              rows={5}
              required
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'One name per line:\nCharlie Mitchell\nMarcus Li'}
              className="w-full rounded-xl bg-slate-50 p-3 text-xs ring-1 ring-slate-200 focus:bg-white focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#9B1C2E] px-4 py-2 text-xs font-semibold text-white"
              >
                Import
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reset PIN Modal */}
      <Modal
        open={pinTarget !== null}
        onClose={() => setPinTarget(null)}
        title={`Reset PIN · ${pinTarget?.name ?? ''}`}
      >
        <form onSubmit={handleResetPin} className="space-y-3">
          <input
            type="text"
            maxLength={4}
            value={customPin}
            onChange={(e) => setCustomPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="4-digit PIN (or leave blank for random)"
            className="font-mono-num w-full rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm font-bold ring-1 ring-slate-200 focus:bg-white focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPinTarget(null)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
            >
              Reset PIN
            </button>
          </div>
        </form>
      </Modal>

      {/* Student History Modal */}
      <Modal
        open={historyData !== null}
        onClose={() => setHistoryData(null)}
        title={historyData?.student.name ?? 'History'}
        subtitle={historyData ? `${historyData.student.student_code} · ${historyData.student.class_name}` : undefined}
        maxWidthClass="max-w-lg"
      >
        {historyData && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
              <span className="text-xs text-slate-500">Current Balance</span>
              <CoinBadge
                amount={historyData.student.balance}
                symbol={settings.currencySymbol}
                size="md"
              />
            </div>

            {historyData.orders.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Orders</p>
                {historyData.orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-xl bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-800">
                      {o.item_name} ×{o.quantity}
                    </span>
                    <StatusBadge status={o.status} />
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-slate-400 uppercase">Transactions</p>
              <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl ring-1 ring-slate-200/70">
                {historyData.transactions.map((t) => (
                  <div key={t.id} className="flex items-center justify-between px-3 py-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-800">{t.reason}</p>
                      <p className="text-[11px] text-slate-400">{formatDateTime(t.created_at)}</p>
                    </div>
                    <CoinBadge
                      amount={t.amount}
                      symbol={settings.currencySymbol}
                      size="sm"
                      showSign
                      variant={t.amount >= 0 ? 'positive' : 'negative'}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
