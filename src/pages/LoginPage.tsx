import React, { useMemo, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Search } from 'lucide-react';
import { api, type BootstrapResponse } from '../api';
import type { AuthState } from '../types';

interface LoginPageProps {
  bootstrap: BootstrapResponse;
  onSuccess: (auth: AuthState) => void;
  notify: (type: 'success' | 'error', text: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ bootstrap, onSuccess, notify }) => {
  const settings = bootstrap.settings;
  const classes = bootstrap.classes ?? [];
  const roster = bootstrap.roster ?? [];

  const [mode, setMode] = useState<'student' | 'teacher'>('student');
  const [lookupMode, setLookupMode] = useState<'picker' | 'code'>('picker');
  const [selectedClassId, setSelectedClassId] = useState<number>(classes[0]?.id ?? 0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [studentCode, setStudentCode] = useState('');
  const [pin, setPin] = useState('');

  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roster.filter((s) => {
      if (!q && selectedClassId && s.class_id !== selectedClassId) return false;
      if (q) {
        return (
          s.name.toLowerCase().includes(q) ||
          s.student_code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [roster, selectedClassId, searchQuery]);

  const selectedStudent = useMemo(
    () => roster.find((s) => s.id === selectedStudentId) ?? null,
    [roster, selectedStudentId]
  );

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (lookupMode === 'picker' && !selectedStudentId) {
      setErrorMsg('Select your name first.');
      return;
    }
    if (lookupMode === 'code' && !studentCode.trim()) {
      setErrorMsg('Enter your student code.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setErrorMsg('Enter your 4-digit PIN.');
      return;
    }

    setSubmitting(true);
    try {
      const auth = await api.studentLogin(
        lookupMode === 'picker'
          ? { studentId: selectedStudentId!, pin }
          : { studentCode: studentCode.trim(), pin }
      );
      onSuccess(auth);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!passcode.trim()) {
      setErrorMsg('Enter passcode.');
      return;
    }
    setSubmitting(true);
    try {
      const auth = await api.teacherLogin(passcode.trim());
      onSuccess(auth);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid passcode.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickDemo = async (who: 'student' | 'teacher') => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (who === 'student') {
        const target = roster.find((s) => s.student_code === 'SC701') ?? roster[0];
        if (!target) return;
        const auth = await api.studentLogin({ studentId: target.id, pin: '1234' });
        notify('success', `Signed in as ${target.name}`);
        onSuccess(auth);
      } else {
        const auth = await api.teacherLogin('scotch2026');
        onSuccess(auth);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="subtle-dots flex min-h-screen flex-col items-center justify-center bg-[#F6F7F9] px-4 py-10">
      <div className="w-full max-w-[440px] animate-fade-up">
        {/* Compact Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#9B1C2E] text-xl font-bold text-white shadow-[0_8px_20px_-6px_rgba(155,28,46,0.45)]">
            {settings.currencySymbol}
          </div>
          <h1 className="font-display mt-3.5 text-xl font-bold text-slate-900">
            {settings.storeName}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-slate-500">{settings.teacherName}</p>
        </div>

        {/* Main Card */}
        <div className="rounded-2xl bg-white p-6 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.1)] ring-1 ring-slate-900/[0.06]">
          {/* Segmented Role Switch */}
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            {(['student', 'teacher'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setErrorMsg(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold capitalize transition ${
                  mode === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {mode === 'student' ? (
            <form onSubmit={handleStudentSubmit} className="mt-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  {lookupMode === 'picker' ? 'Select your name' : 'Student code'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLookupMode(lookupMode === 'picker' ? 'code' : 'picker');
                    setErrorMsg(null);
                  }}
                  className="text-xs font-medium text-[#9B1C2E] hover:underline"
                >
                  {lookupMode === 'picker' ? 'Use code' : 'Class list'}
                </button>
              </div>

              {lookupMode === 'picker' ? (
                <div className="space-y-3">
                  {/* Class Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {classes.map((cls) => (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => {
                          setSelectedClassId(cls.id);
                          setSearchQuery('');
                        }}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          selectedClassId === cls.id && !searchQuery
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        {cls.name}
                      </button>
                    ))}
                  </div>

                  {/* Search */}
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name or code..."
                      className="w-full rounded-xl bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 ring-1 ring-slate-200/80 placeholder:text-slate-400 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
                    />
                  </div>

                  {/* Name Grid */}
                  <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                    {filteredRoster.length === 0 ? (
                      <p className="col-span-2 py-6 text-center text-xs text-slate-400">
                        No students found
                      </p>
                    ) : (
                      filteredRoster.map((student) => {
                        const active = selectedStudentId === student.id;
                        return (
                          <button
                            key={student.id}
                            type="button"
                            onClick={() => {
                              setSelectedStudentId(student.id);
                              setErrorMsg(null);
                            }}
                            className={`flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                              active
                                ? 'bg-[#9B1C2E] font-semibold text-white shadow-xs'
                                : 'bg-slate-50 font-medium text-slate-700 ring-1 ring-inset ring-slate-200/70 hover:bg-slate-100'
                            }`}
                          >
                            <span className="truncate">{student.name}</span>
                            <span
                              className={`font-mono-num ml-1.5 shrink-0 text-[10px] ${
                                active ? 'text-rose-100' : 'text-slate-400'
                              }`}
                            >
                              {student.student_code}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <input
                  type="text"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value.toUpperCase())}
                  placeholder="SC701"
                  className="font-mono-num w-full rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm font-semibold uppercase ring-1 ring-slate-200 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
                />
              )}

              {/* PIN + Submit */}
              <div className="border-t border-slate-100 pt-4">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-500">4-digit PIN</span>
                  {selectedStudent && lookupMode === 'picker' && (
                    <span className="font-semibold text-slate-800">{selectedStudent.name}</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="font-mono-num w-28 rounded-xl bg-slate-50 px-3 py-2.5 text-center text-base font-bold tracking-[0.4em] text-slate-900 ring-1 ring-slate-200 focus:bg-white focus:ring-[#9B1C2E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#9B1C2E] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#821626] disabled:opacity-50"
                  >
                    {submitting ? 'Signing in...' : 'Sign In'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {errorMsg && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
                  {errorMsg}
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={handleTeacherSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">
                  Teacher passcode
                </label>
                <div className="relative">
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter passcode"
                    className="w-full rounded-xl bg-slate-50 py-2.5 pr-10 pl-3.5 text-sm text-slate-900 ring-1 ring-slate-200 focus:bg-white focus:ring-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>

        {/* Subtle Demo Quick Links */}
        {settings.showDemoHint && (
          <div className="mt-4 flex items-center justify-center gap-3 text-xs text-slate-400">
            <span>Demo:</span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => quickDemo('student')}
              className="font-medium text-slate-600 underline-offset-2 hover:text-[#9B1C2E] hover:underline"
            >
              Student (1234)
            </button>
            <span>·</span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => quickDemo('teacher')}
              className="font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
            >
              Teacher (scotch2026)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
