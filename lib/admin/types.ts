/**
 * Admin agent tool contract. Pure types (no runtime code, no server imports),
 * shared by the server steps (lib/workflows/steps/admin-steps.ts) and the
 * admin chat UI (components/chat/admin/*).
 *
 * Money in `*Display` fields is already formatted; plain numbers are integer
 * cents. Customer e-mail addresses are never part of these shapes: the model
 * does not need them to answer operations questions.
 */
import type {
  BashToolInput,
  GetInventoryStockToolInput,
  GetReturnsHistoryToolInput,
  GetSalesAnalyticsToolInput,
  GetSupportTicketsToolInput,
  SaveMemoryToolInput,
} from "@/lib/admin/schemas";
import type {
  GetAllCategoriesData,
  SearchProductsData,
  ToolResult,
} from "@/lib/shop/types";

export type { ToolResult };

/** Fields shared by every dataset tool. */
export interface DatasetInfo {
  /** Sandbox path of the JSON file with ALL fetched rows, or null if it could not be saved. */
  file: string | null;
  /** Rows fetched from the store. */
  total: number;
  /** Rows included in `rows` (a preview). */
  shown: number;
  /** True when `rows` holds fewer rows than were fetched. */
  truncated: boolean;
  /** True when the store may have more rows than the requested limit. */
  maybeCapped: boolean;
  limit: number | null;
}

export interface DateWindow {
  from: string;
  to: string;
}

export interface TicketRow {
  id: string;
  subject: string;
  status: string;
  priority: string;
  category: string;
  assignee: string | null;
  relatedOrderId: string | null;
  relatedReturnId: string | null;
  createdAt: string;
  messagePreview: string;
}

export interface TicketsData extends DatasetInfo {
  rows: TicketRow[];
  window: DateWindow;
}

export interface ReturnRow {
  id: string;
  orderId: string;
  status: string;
  decision: string | null;
  reason: string;
  items: { productId: string; quantity: number }[];
  refundAmount: number | null;
  refundDisplay: string | null;
  orderStatus: string | null;
  orderTotalDisplay: string | null;
  createdAt: string;
  processedAt: string | null;
}

export interface ReturnsData extends DatasetInfo {
  rows: ReturnRow[];
  window: DateWindow;
}

export interface StockRow {
  productId: string;
  name: string;
  category: string;
  stock: number;
  inStock: boolean;
  lowStock: boolean;
  updatedAt: string;
}

export interface StockData extends DatasetInfo {
  rows: StockRow[];
  page: number;
  totalPages: number;
  totalMatching: number;
  hasNextPage: boolean;
}

export interface SalesRow {
  productId: string;
  name: string;
  category: string;
  unitsSold: number;
  ordersCount: number;
  revenue: number;
  revenueDisplay: string;
}

export interface SalesData extends DatasetInfo {
  rows: SalesRow[];
  window: DateWindow;
  days: number;
  currency: string;
  totals: {
    unitsSold: number;
    ordersCount: number;
    revenue: number;
    revenueDisplay: string;
  };
}

export interface BashData {
  stdout: string;
  stderr: string;
  exitCode: number;
  /** True when stdout or stderr was cut to keep the chat readable. */
  truncated: boolean;
}

export interface SaveMemoryInput {
  note: string;
  kind: "preference" | "correction" | "business_context";
}

export interface SaveMemoryData {
  status: "saved" | "duplicate";
  note: string;
}

/** Tool inputs and outputs, used to type `UIMessage` on the client. */
export type AdminUITools = {
  getSupportTickets: {
    input: GetSupportTicketsToolInput;
    output: ToolResult<TicketsData>;
  };
  getReturnsHistory: {
    input: GetReturnsHistoryToolInput;
    output: ToolResult<ReturnsData>;
  };
  getInventoryStock: {
    input: GetInventoryStockToolInput;
    output: ToolResult<StockData>;
  };
  getSalesAnalytics: {
    input: GetSalesAnalyticsToolInput;
    output: ToolResult<SalesData>;
  };
  searchProducts: {
    input: { query?: string; category?: string; page?: number; limit?: number };
    output: ToolResult<SearchProductsData>;
  };
  getAllCategories: {
    input: Record<string, never>;
    output: ToolResult<GetAllCategoriesData>;
  };
  bash: { input: BashToolInput; output: ToolResult<BashData> };
  saveMemory: {
    input: SaveMemoryToolInput;
    output: ToolResult<SaveMemoryData>;
  };
};

/** What the application (not the model) hands the agent at the start of a conversation. */
export interface AdminContext {
  /** Today's date (UTC, YYYY-MM-DD), so "yesterday" and "last week" resolve correctly. */
  today: string;
  memory:
    | { status: "ok"; text: string }
    | { status: "empty" }
    | { status: "unavailable" };
}
