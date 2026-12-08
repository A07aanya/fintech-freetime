// Core data model. Dates are ISO strings (YYYY-MM-DD). Amounts are rupees.

export type SourceKind = "bank" | "settlements" | "invoices" | "gst" | "loans";

export interface BankTxn {
  id: string;
  date: string;
  narration: string;
  ref?: string;
  debit: number;
  credit: number;
  balance?: number;
}

export interface Settlement {
  id: string;
  date: string; // date the provider says it paid out
  utr?: string;
  provider: string;
  method: string; // UPI, card, netbanking, wallet…
  gross: number;
  fee: number;
  tax: number; // GST charged on the fee
  net: number;
}

export interface Invoice {
  id: string;
  number: string;
  customer: string;
  issueDate: string;
  dueDate: string;
  amount: number; // invoice total incl. GST
  taxable?: number;
  gst?: number;
  customerGstin?: string;
}

export interface GstRecord {
  id: string;
  invoiceNumber: string;
  date: string;
  gstin?: string;
  taxable: number;
  tax: number;
  total: number;
}

export interface LoanEmi {
  id: string;
  lender: string;
  dueDate: string;
  amount: number;
}

export interface SourceData {
  bank: BankTxn[];
  settlements: Settlement[];
  invoices: Invoice[];
  gst: GstRecord[];
  loans: LoanEmi[];
}

export interface Settings {
  feeRates: Record<string, number>; // percent of gross, by method (lower-case key); "default" fallback
  feeTolerancePct: number; // allowed relative excess over expected fee
  settlementWindowDays: number;
  msmePaymentDays: number; // MSMED Act / Sec 43B(h) ceiling
  bankRatePct: number; // RBI bank rate, used for MSMED Act sec 16 interest
  cashBuffer: number; // minimum comfortable balance
  asOfDate?: string; // defaults to the latest bank date
}

export const DEFAULT_SETTINGS: Settings = {
  feeRates: { upi: 0, card: 2, "credit card": 2, "debit card": 0.9, netbanking: 1.9, wallet: 1.9, default: 2 },
  feeTolerancePct: 5,
  settlementWindowDays: 3,
  msmePaymentDays: 45,
  bankRatePct: 5.5,
  cashBuffer: 50000,
};

export type ExceptionType =
  | "missing_settlement"
  | "duplicate_debit"
  | "overdue_invoice"
  | "short_payment"
  | "fee_overcharge"
  | "unidentified_credit"
  | "bank_charges"
  | "missed_emi"
  | "emi_mismatch"
  | "gst_not_filed"
  | "gst_mismatch"
  | "gst_not_in_books"
  | "cash_shortfall";

export type Severity = "high" | "medium" | "low";
export type ExceptionStatus = "open" | "in_progress" | "resolved" | "ignored";

export interface FinException {
  id: string;
  type: ExceptionType;
  title: string;
  detail: string;
  impact: number; // rupees at stake
  date: string;
  severity: Severity;
  party?: string;
  evidence: string[];
  action: string;
  letter?: "payment_reminder" | "bank_dispute" | "gateway_dispute" | "lender_query";
  meta?: Record<string, string | number>;
}

export interface ExceptionState {
  status: ExceptionStatus;
  note?: string;
  updatedAt: string;
}

export interface ForecastPoint {
  date: string;
  balance: number;
  inflow: number;
  outflow: number;
}

export interface EngineResult {
  asOf: string;
  exceptions: FinException[];
  forecast: ForecastPoint[];
  stats: {
    bankTxns: number;
    settlementsMatched: number;
    settlementsTotal: number;
    invoicesPaid: number;
    invoicesTotal: number;
    receivablesOpen: number;
    receivablesOverdue: number;
    openingBalance: number;
    monthlyBurn: number;
  };
}

export const TYPE_LABEL: Record<ExceptionType, string> = {
  missing_settlement: "Missing settlement",
  duplicate_debit: "Duplicate debit",
  overdue_invoice: "Overdue invoice",
  short_payment: "Short payment",
  fee_overcharge: "Fee overcharge",
  unidentified_credit: "Unidentified credit",
  bank_charges: "Bank charges",
  missed_emi: "Missed EMI",
  emi_mismatch: "EMI amount mismatch",
  gst_not_filed: "Invoice missing from GSTR-1",
  gst_mismatch: "GST value mismatch",
  gst_not_in_books: "GSTR-1 entry not in books",
  cash_shortfall: "Cash shortfall ahead",
};
