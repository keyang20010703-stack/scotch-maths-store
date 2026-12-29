export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

export interface AuthSession {
  token: string;
  role: 'teacher' | 'student';
  studentId: number | null;
}

export interface PublicSettings {
  storeName: string;
  teacherName: string;
  currencyName: string;
  currencySymbol: string;
  showDemoHint: boolean;
}
