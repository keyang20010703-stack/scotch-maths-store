export interface PublicSettings {
  storeName: string;
  teacherName: string;
  currencyName: string;
  currencySymbol: string;
  showDemoHint: boolean;
}

export interface ClassGroup {
  id: number;
  name: string;
  year_level: string;
  term: string;
  class_code: string;
  archived: number;
  student_count?: number;
  total_balance?: number;
  pending_orders?: number;
}

export interface StudentSummary {
  id: number;
  class_id: number;
  class_name: string;
  student_code: string;
  name: string;
  balance: number;
  total_earned: number;
  active: number;
  pending_orders?: number;
}

export interface StoreItem {
  id: number;
  name: string;
  description: string;
  category: string;
  price: number;
  stock: number | null;
  image_url: string | null;
  icon_key: string;
  accent_color: string;
  featured: number;
  active: number;
  archived: number;
  order_count?: number;
}

export type OrderStatus = 'pending' | 'approved' | 'delivered' | 'rejected' | 'cancelled';

export interface OrderRecord {
  id: number;
  student_id: number;
  student_name?: string;
  student_code?: string;
  class_id?: number;
  class_name?: string;
  item_id: number;
  item_name: string;
  item_icon_key: string;
  item_accent_color: string;
  item_image_url: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  status: OrderStatus;
  student_note: string;
  teacher_note: string;
  created_at: string;
  reviewed_at: string | null;
  delivered_at: string | null;
}

export interface TransactionRecord {
  id: number;
  student_id: number;
  student_name?: string;
  student_code?: string;
  class_name?: string;
  amount: number;
  balance_after: number;
  type: 'award' | 'deduction' | 'purchase' | 'refund';
  reason: string;
  order_id: number | null;
  reversed: number;
  created_at: string;
}

export interface RewardPreset {
  id: number;
  label: string;
  amount: number;
  category: string;
  sort_order: number;
}

export interface AuthState {
  authenticated: boolean;
  role: 'teacher' | 'student' | null;
  student: StudentSummary | null;
  settings: PublicSettings;
}

export interface TeacherOverview {
  stats: {
    pendingOrders: number;
    approvedOrders: number;
    deliveredOrders: number;
    totalStudents: number;
    totalCoinsInCirculation: number;
    activeItems: number;
  };
  classes: ClassGroup[];
  students: StudentSummary[];
  items: StoreItem[];
  orders: OrderRecord[];
  presets: RewardPreset[];
  recentTransactions: TransactionRecord[];
  settings: PublicSettings;
}
