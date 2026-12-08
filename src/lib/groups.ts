import type { ExceptionType } from "./types";

export const GROUPS: { key: string; label: string; blurb: string; types: ExceptionType[] }[] = [
  { key: "recover", label: "Recoverable now", blurb: "Money already lost that a query or dispute can bring back", types: ["missing_settlement", "duplicate_debit", "fee_overcharge", "bank_charges", "short_payment", "emi_mismatch"] },
  { key: "collect", label: "To collect", blurb: "Overdue invoices from customers", types: ["overdue_invoice"] },
  { key: "comply", label: "GST exposure", blurb: "Tax at risk from return and book mismatches", types: ["gst_not_filed", "gst_mismatch", "gst_not_in_books"] },
  { key: "watch", label: "Needs a look", blurb: "Unexplained money, missed EMIs and cash risk", types: ["unidentified_credit", "missed_emi", "cash_shortfall"] },
];
