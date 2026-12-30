import type {
  AuthState,
  ClassGroup,
  OrderRecord,
  PublicSettings,
  RewardPreset,
  StoreItem,
  StudentSummary,
  TeacherOverview,
  TransactionRecord,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: options?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  });
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error(`Unexpected response from server (${res.status}).`);
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface BootstrapResponse extends AuthState {}

export interface ClassLookupResponse {
  classGroup: {
    id: number;
    name: string;
    year_level: string;
    term: string;
    class_code: string;
  };
  students: Array<{
    id: number;
    class_id: number;
    student_code: string;
    name: string;
  }>;
}

export interface StudentDashboardResponse {
  student: StudentSummary;
  items: StoreItem[];
  orders: OrderRecord[];
  transactions: TransactionRecord[];
  settings: PublicSettings;
}

export const api = {
  bootstrap: () => request<BootstrapResponse>('/api/bootstrap'),

  lookupClass: (code: string) =>
    request<ClassLookupResponse>(`/api/classes/lookup?code=${encodeURIComponent(code.trim())}`),

  studentLogin: (payload: { studentId?: number; studentCode?: string; pin: string }) =>
    request<AuthState>('/api/auth/student-login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  teacherLogin: (passcode: string) =>
    request<AuthState>('/api/auth/teacher-login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Student
  studentDashboard: () => request<StudentDashboardResponse>('/api/student/dashboard'),

  placeOrder: (payload: { itemId: number; quantity: number; studentNote: string }) =>
    request<{ order: OrderRecord; balance: number }>('/api/student/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cancelOrder: (orderId: number) =>
    request<{ ok: boolean; balance: number }>(`/api/student/orders/${orderId}/cancel`, {
      method: 'POST',
    }),

  // Teacher
  teacherOverview: () => request<TeacherOverview>('/api/teacher/overview'),

  awardCoins: (payload: { studentIds: number[]; amount: number; reason: string }) =>
    request<{ updated: Array<{ studentId: number; name: string; applied: number; balance: number }>; count: number }>(
      '/api/teacher/award',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  reverseTransaction: (txId: number) =>
    request<{ ok: boolean }>(`/api/teacher/transactions/${txId}/reverse`, { method: 'POST' }),

  orderAction: (
    orderId: number,
    action: 'approve' | 'deliver' | 'approve_and_deliver' | 'reject',
    teacherNote?: string
  ) =>
    request<{ order: OrderRecord }>(`/api/teacher/orders/${orderId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, teacherNote }),
    }),

  batchDeliver: (orderIds: number[], teacherNote?: string) =>
    request<{ deliveredCount: number }>('/api/teacher/orders/batch-deliver', {
      method: 'POST',
      body: JSON.stringify({ orderIds, teacherNote }),
    }),

  uploadImage: (file: File) => {
    const form = new FormData();
    form.append('image', file);
    return request<{ imageUrl: string }>('/api/teacher/upload-image', {
      method: 'POST',
      body: form,
    });
  },

  createItem: (payload: Partial<StoreItem>) =>
    request<{ item: StoreItem }>('/api/teacher/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateItem: (itemId: number, payload: Partial<StoreItem>) =>
    request<{ item: StoreItem }>(`/api/teacher/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteItem: (itemId: number) =>
    request<{ ok: boolean }>(`/api/teacher/items/${itemId}`, { method: 'DELETE' }),

  createClass: (payload: { name: string; yearLevel: string; term: string; classCode?: string }) =>
    request<{ classGroup: ClassGroup }>('/api/teacher/classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateClass: (
    classId: number,
    payload: { name?: string; yearLevel?: string; term?: string; classCode?: string }
  ) =>
    request<{ classGroup: ClassGroup }>(`/api/teacher/classes/${classId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteClass: (classId: number) =>
    request<{ ok: boolean }>(`/api/teacher/classes/${classId}`, { method: 'DELETE' }),

  createStudent: (payload: {
    classId: number;
    name: string;
    studentCode?: string;
    pin?: string;
    startingBalance?: number;
  }) =>
    request<{ student: StudentSummary; issuedPin: string }>('/api/teacher/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  bulkImportStudents: (payload: { classId: number; rosterText: string; startingBalance?: number }) =>
    request<{ created: Array<{ id: number; name: string; studentCode: string; pin: string }>; count: number }>(
      '/api/teacher/students/bulk',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateStudent: (
    studentId: number,
    payload: {
      name?: string;
      classId?: number;
      studentCode?: string;
      resetPin?: boolean;
      newPin?: string;
    }
  ) =>
    request<{ student: StudentSummary; issuedPin: string | null }>(`/api/teacher/students/${studentId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  studentHistory: (studentId: number) =>
    request<{ student: StudentSummary; transactions: TransactionRecord[]; orders: OrderRecord[] }>(
      `/api/teacher/students/${studentId}/history`
    ),

  deleteStudent: (studentId: number) =>
    request<{ ok: boolean }>(`/api/teacher/students/${studentId}`, { method: 'DELETE' }),

  updateSettings: (payload: Partial<PublicSettings> & { currentPasscode?: string; newPasscode?: string }) =>
    request<{ settings: PublicSettings }>('/api/teacher/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createPreset: (payload: { label: string; amount: number; category: string }) =>
    request<{ preset: RewardPreset }>('/api/teacher/presets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePreset: (presetId: number, payload: { label?: string; amount?: number; category?: string }) =>
    request<{ preset: RewardPreset }>(`/api/teacher/presets/${presetId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deletePreset: (presetId: number) =>
    request<{ ok: boolean }>(`/api/teacher/presets/${presetId}`, { method: 'DELETE' }),
};
