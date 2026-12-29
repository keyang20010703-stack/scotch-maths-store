import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api, type BootstrapResponse } from './api';
import type { AuthState } from './types';
import { LoginPage } from './pages/LoginPage';
import { StudentPortal } from './pages/StudentPortal';
import { TeacherDashboard } from './pages/TeacherDashboard';
import { ToastContainer, type ToastMessage } from './components/Toast';

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await api.bootstrap();
      setBootstrap(res);
      setAuth({
        authenticated: res.authenticated,
        role: res.role,
        student: res.student,
        settings: res.settings,
      });
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Cannot reach store server.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore logout error
    }
    notify('success', 'Signed out.');
    await loadBootstrap();
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9]">
        <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <>
      {auth?.authenticated && auth.role === 'teacher' ? (
        <TeacherDashboard onLogout={handleLogout} notify={notify} />
      ) : auth?.authenticated && auth.role === 'student' ? (
        <StudentPortal onLogout={handleLogout} notify={notify} />
      ) : bootstrap ? (
        <LoginPage
          bootstrap={bootstrap}
          onSuccess={(nextAuth) => setAuth(nextAuth)}
          notify={notify}
        />
      ) : (
        <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9] p-6 text-center">
          <div className="rounded-2xl bg-white p-6 shadow-xs ring-1 ring-slate-900/[0.06]">
            <p className="text-sm font-semibold text-slate-900">Server offline</p>
            <button
              type="button"
              onClick={loadBootstrap}
              className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
