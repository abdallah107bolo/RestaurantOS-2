// Thin fetch wrapper that automatically attaches JWT and unwraps JSON.
import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "";
const TOKEN_KEY = "inv.token.v1";

export const tokenStore = {
  async get(): Promise<string | null> {
    return await storage.secureGet<string>(TOKEN_KEY, "");
  },
  async set(token: string) {
    await storage.secureSet(TOKEN_KEY, token);
  },
  async clear() {
    await storage.secureRemove(TOKEN_KEY);
  },
};

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const token = await tokenStore.get();
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? data.detail : null;
    const message = data && typeof data === "object" && "message" in data ? data.message : null;
    const msg = detail || message || text || `Request failed (${res.status})`;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  if (text && data === null) {
    throw new Error("Invalid server response");
  }
  return data as T;
}

export const api = {
  get: <T>(p: string) => request<T>("GET", p),
  post: <T>(p: string, b?: unknown) => request<T>("POST", p, b),
  patch: <T>(p: string, b?: unknown) => request<T>("PATCH", p, b),
  del: <T>(p: string) => request<T>("DELETE", p),
};

// ---- types ----
export type Role = "owner" | "manager" | "staff";

export interface User {
  id: string;
  restaurant_id: string;
  email: string;
  full_name: string;
  role: Role;
  branch_id: string | null;
}

export interface Restaurant {
  id: string;
  name: string;
  currency: string;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  phone?: string | null;
  cover_image_url?: string | null;
  timezone?: string;
  operating_schedule?: OperatingSchedule;
  special_operating_days?: SpecialOperatingDay[];
  operating_status?: BranchOperatingStatus;
  item_count?: number;
  total_value?: number;
  low_stock_count?: number;
  manager_name?: string | null;
  staff_count?: number;
  last_activity_at?: string | null;
}

export type Weekday = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";

export interface OperatingDay {
  open: boolean;
  opens_at: string;
  closes_at: string;
}

export type OperatingSchedule = Record<Weekday, OperatingDay>;

export interface SpecialOperatingDay {
  id?: string;
  date: string;
  label?: string | null;
  open: boolean;
  opens_at?: string | null;
  closes_at?: string | null;
}

export interface BranchOperatingStatus {
  status: "open_now" | "closed" | "opens_soon" | "closing_soon";
  label: string;
  open_now: boolean;
  opens_at?: string | null;
  closes_at?: string | null;
  today: string;
  timezone: string;
  is_special_day: boolean;
  special_label?: string | null;
}

export interface Category { id: string; name: string; color?: string }

export interface Item {
  id: string;
  name: string;
  branch_id: string;
  category_id: string | null;
  unit: string;
  cost_price: number;
  selling_price: number;
  supplier: string | null;
  reorder_level: number;
  opening_stock: number;
  current_stock: number;
  stock_value: number;
  low_stock: boolean;
  archived?: boolean;
  image_url?: string | null;
  notes?: string | null;
}

export interface StaffItem {
  id: string;
  name: string;
  branch_id: string;
  branch_name?: string | null;
  unit: string;
  current_stock: number;
  low_stock: boolean;
  reorder_level: number;
}

export type StaffSubmissionType = "stock_request" | "stock_count" | "sold_used" | "waste_report";

export interface StaffSubmission {
  id: string;
  branch_id: string;
  item_id: string;
  item_name: string;
  unit: string;
  type: StaffSubmissionType;
  quantity: number;
  system_quantity: number;
  reason?: string | null;
  note?: string | null;
  status: "pending" | "approved" | "rejected";
  submitted_by: string;
  submitted_by_name: string;
  review_action?: "approve" | "reject" | null;
  review_note?: string | null;
  reviewed_by?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  movement_id?: string | null;
  movement_type?: MovementType | null;
  movement_quantity?: number | null;
  created_at: string;
  updated_at: string;
}

export type MovementType =
  | "opening" | "received" | "transferred_in" | "transferred_out"
  | "used" | "damaged" | "wasted" | "closing" | "adjustment";

export interface Movement {
  id: string;
  item_id: string;
  item_name: string;
  type: MovementType;
  quantity: number;
  note?: string | null;
  user_name: string;
  branch_id: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  user_name: string;
  action: string;
  target_type: string;
  target_id: string;
  branch_id: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface DashboardSummary {
  total_inventory_value: number;
  total_items: number;
  low_stock_count: number;
  today_movements_count: number;
  low_stock_items: {
    id: string; name: string; unit: string; current_stock: number;
    reorder_level: number; branch_id: string; image_url?: string | null;
  }[];
  recent_activity: AuditLog[];
  branch_summary: {
    id: string; name: string; code: string; cover_image_url?: string | null;
    total_value: number; item_count: number; low_stock_count: number;
    manager_name?: string | null; staff_count?: number; last_activity_at?: string | null;
  }[];
  wastage_summary: {
    total_quantity: number;
    total_cost: number;
    top_items: { item_id: string; item_name: string; type: string; quantity: number }[];
  };
  fast_moving: { item_id: string; name: string; total: number }[];
  slow_moving: { item_id: string; name: string; total: number }[];
  trend_7d: { date: string; in: number; out: number }[];
  branch_performance: {
    branch_id: string; name: string; value: number; movements_7d: number; low_stock: number;
  }[];
  weekly_change_pct: number | null;
  last_updated: string;
}
