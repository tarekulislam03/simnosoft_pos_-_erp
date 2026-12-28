export type ScreenKey =
  | "bill"
  | "stock"
  | "sales"
  | "customers"
  | "staff"
  | "settings"
  | "help";

export interface LicenseStatus {
  status: "active" | "expired" | "unactivated" | "invalid" | "clock_tampered";
  machine_id: string;
  shop: string | null;
  features: string[];
  expires: string | null;
  last_opened_date: string | null;
  error: string | null;
}

export type PaymentMode = "cash" | "upi" | "card" | "credit";

export interface ShopSettings {
  shop_name: string;
  address: string;
  phone: string;
  gstin: string;
  state_code: string;
}

export interface ProductRow {
  id: string;
  brand: string;
  name: string;
  shade_code: string;
  pack_size: string;
  selling_price: number; // paise incl. GST
  purchase_price: number; // paise
  gst_percent: number;
  hsn_code: string;
  reorder_level: number;
  current_stock: number;
  is_low_stock: boolean;
}

export interface SaveProductInput {
  id: string | null;
  brand: string;
  name: string;
  shade_code: string;
  pack_size: string;
  selling_price: number;
  purchase_price: number;
  gst_percent: number;
  hsn_code: string;
  reorder_level: number;
  opening_stock: number | null;
}

export interface SaleItemDetail {
  id: string;
  product_id: string | null;
  brand: string;
  product_name: string;
  shade_code: string;
  pack_size: string;
  base: string;
  hsn_code: string;
  qty: number;
  rate_paise: number;
  gst_percent: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  line_total_paise: number;
}

export interface SaleDetail {
  id: string;
  bill_no: string;
  customer_name: string;
  customer_phone: string;
  customer_gstin: string;
  customer_state_code: string;
  subtotal_paise: number;
  discount_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  round_off_paise: number;
  total_paise: number;
  payment_mode: PaymentMode;
  status: "completed" | "cancelled";
  created_at: string;
  cancelled_at: string | null;
  items: SaleItemDetail[];
}

export interface SaleListRow {
  id: string;
  bill_no: string;
  customer_name: string;
  customer_phone: string;
  total_paise: number;
  payment_mode: PaymentMode;
  status: "completed" | "cancelled";
  created_at: string;
}

export interface SalesListResponse {
  today_total_paise: number;
  today_count: number;
  month_total_paise: number;
  month_count: number;
  month_udhar_paise: number;
  month_customers_count: number;
  total_count: number;
  sales: SaleListRow[];
}

export type ProfitLossPeriod = "daily" | "monthly" | "yearly";

export interface ProfitLossRow {
  period: string;
  bills_count: number;
  sales_paise: number;
  cost_paise: number;
  discount_paise: number;
  profit_paise: number;
}

export interface ProfitLossReportResponse {
  period: ProfitLossPeriod;
  total_bills: number;
  total_sales_paise: number;
  total_cost_paise: number;
  total_discount_paise: number;
  total_profit_paise: number;
  rows: ProfitLossRow[];
}

export interface ProductsPageResponse {
  items: ProductRow[];
  total_count: number;
  total_skus: number;
  total_units: number;
  total_stock_value_paise: number;
  low_stock_count: number;
}

export interface CustomersPageResponse {
  items: CustomerSummary[];
  total_count: number;
  total_customers: number;
  total_receivable_paise: number;
  udhar_customers_count: number;
}

export interface StaffMonthlyPageResponse {
  items: StaffMonthlySummary[];
  total_count: number;
  staff_count: number;
  total_salary_paise: number;
  total_absent_days: number;
  total_absent_deduction_paise: number;
  total_withdrawn_paise: number;
  total_remaining_paise: number;
}

export interface BackupFileInfo {
  name: string;
  path: string;
  size_bytes: number;
}

export interface StaffMonthlySummary {
  id: string;
  name: string;
  phone: string;
  monthly_salary_paise: number;
  carry_forward_advance_paise: number;
  absent_days: number;
  absent_deduction_paise: number;
  withdrawn_paise: number;
  remaining_paise: number;
  withdrawal_count: number;
  absence_count: number;
}

export interface SaveStaffInput {
  id: string | null;
  name: string;
  phone: string;
  monthly_salary_paise: number;
}

export interface StaffWithdrawalRow {
  id: string;
  staff_id: string;
  amount_paise: number;
  withdrawal_date: string;
  note: string;
  created_at: string;
}

export interface StaffAbsenceRow {
  id: string;
  staff_id: string;
  absence_date: string;
  days: number;
  deduction_paise: number;
  note: string;
  created_at: string;
}

export interface StaffIndividualReport {
  staff: StaffMonthlySummary;
  month: string;
  total_withdrawals: number;
  withdrawals: StaffWithdrawalRow[];
  total_absences: number;
  absences: StaffAbsenceRow[];
}

export interface AddWithdrawalInput {
  staff_id: string;
  amount_paise: number;
  withdrawal_date: string;
  note: string;
}

export interface AddAbsenceInput {
  staff_id: string;
  absence_date: string;
  days: number;
  deduction_paise: number;
  note: string;
}

export interface CustomerSummary {
  id: string;
  name: string;
  phone: string;
  gstin: string;
  state_code: string;
  note: string;
  total_udhar_paise: number;
  total_paid_paise: number;
  balance_paise: number;
  entry_count: number;
}

export interface SaveCustomerInput {
  id: string | null;
  name: string;
  phone: string;
  gstin: string;
  state_code: string;
  note: string;
}

export interface CustomerLedgerRow {
  id: string;
  customer_id: string;
  entry_type: "udhar" | "payment";
  amount_paise: number;
  sale_id: string | null;
  bill_no: string;
  entry_date: string;
  note: string;
  created_at: string;
}

export interface CustomerDetailReport {
  customer: CustomerSummary;
  total_entries: number;
  entries: CustomerLedgerRow[];
}

export interface AddCustomerLedgerInput {
  customer_id: string;
  entry_type: "udhar" | "payment";
  amount_paise: number;
  entry_date: string;
  note: string;
}

export interface StoreUser {
  id: string;
  store_name: string;
  username: string;
}

export interface AuthResponse {
  token: string;
  user: StoreUser;
}
