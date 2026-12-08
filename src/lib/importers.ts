// Turn arbitrary CSV exports (bank statements, gateway settlement reports, Tally/Zoho/Vyapar
// invoice registers, GSTR-1 downloads, loan schedules) into the app's normalized rows.
import type { BankTxn, GstRecord, Invoice, LoanEmi, Settlement, SourceKind } from "./types";

type Row = Record<string, string>;

export interface FieldSpec { key: string; label: string; required: boolean; synonyms: string[] }

export const FIELDS: Record<SourceKind, FieldSpec[]> = {
  bank: [
    { key: "date", label: "Date", required: true, synonyms: ["date", "txn date", "transaction date", "value date", "tran date", "posting date", "value dt", "txn dt"] },
    { key: "narration", label: "Narration", required: true, synonyms: ["narration", "description", "particulars", "remarks", "details", "transaction details", "transaction remarks"] },
    { key: "ref", label: "Reference", required: false, synonyms: ["ref", "reference", "chq/ref no", "chq / ref no.", "ref no", "cheque no", "utr", "chq no", "reference no"] },
    { key: "debit", label: "Debit / withdrawal", required: false, synonyms: ["debit", "withdrawal", "withdrawal amt", "withdrawal amount", "dr", "debit amount", "withdrawals"] },
    { key: "credit", label: "Credit / deposit", required: false, synonyms: ["credit", "deposit", "deposit amt", "deposit amount", "cr", "credit amount", "deposits"] },
    { key: "amount", label: "Amount (signed or with Dr/Cr)", required: false, synonyms: ["amount", "txn amount", "transaction amount", "amt"] },
    { key: "drcr", label: "Dr/Cr indicator", required: false, synonyms: ["dr/cr", "cr/dr", "type", "debit/credit", "txn type"] },
    { key: "balance", label: "Balance", required: false, synonyms: ["balance", "closing balance", "running balance", "available balance", "bal"] },
  ],
  settlements: [
    { key: "date", label: "Settlement date", required: true, synonyms: ["settled at", "settlement date", "settled on", "payout date", "date", "settled_at", "settlement_date"] },
    { key: "id", label: "Settlement ID", required: false, synonyms: ["settlement id", "settlement_id", "payout id", "id", "setl id"] },
    { key: "utr", label: "UTR / bank reference", required: false, synonyms: ["utr", "settlement utr", "bank reference", "settlement_utr", "rrn"] },
    { key: "provider", label: "Provider", required: false, synonyms: ["provider", "gateway", "pg", "aggregator"] },
    { key: "method", label: "Payment method", required: false, synonyms: ["method", "payment method", "mode", "payment mode", "instrument", "payment_method"] },
    { key: "gross", label: "Gross amount", required: true, synonyms: ["gross", "amount", "gross amount", "transaction amount", "order amount", "credit"] },
    { key: "fee", label: "Fee", required: false, synonyms: ["fee", "fees", "mdr", "commission", "pg fee", "charges"] },
    { key: "tax", label: "GST on fee", required: false, synonyms: ["tax", "gst", "service tax", "gst on fee", "tax on fee"] },
    { key: "net", label: "Net settled", required: false, synonyms: ["net", "net amount", "settled amount", "amount settled", "settlement amount", "payout amount", "net settlement"] },
  ],
  invoices: [
    { key: "number", label: "Invoice number", required: true, synonyms: ["invoice no", "invoice number", "voucher no", "voucher no.", "inv no", "bill no", "invoice#", "invoice", "number", "invoice_number"] },
    { key: "customer", label: "Customer", required: true, synonyms: ["customer", "party", "party name", "customer name", "buyer", "client", "particulars", "ledger"] },
    { key: "issueDate", label: "Invoice date", required: true, synonyms: ["date", "invoice date", "bill date", "voucher date", "inv date", "issue date"] },
    { key: "dueDate", label: "Due date", required: false, synonyms: ["due date", "due", "due on", "payment due"] },
    { key: "amount", label: "Invoice total", required: true, synonyms: ["total", "amount", "invoice amount", "grand total", "invoice value", "gross total", "bill amount", "total amount"] },
    { key: "taxable", label: "Taxable value", required: false, synonyms: ["taxable", "taxable value", "taxable amount", "subtotal", "sub total", "net amount"] },
    { key: "gst", label: "GST amount", required: false, synonyms: ["gst", "tax", "total tax", "tax amount", "gst amount", "igst+cgst+sgst"] },
    { key: "customerGstin", label: "Customer GSTIN", required: false, synonyms: ["gstin", "customer gstin", "gstin/uin", "party gstin", "buyer gstin"] },
  ],
  gst: [
    { key: "invoiceNumber", label: "Invoice number", required: true, synonyms: ["invoice number", "invoice no", "inum", "document number", "invoice no."] },
    { key: "date", label: "Invoice date", required: true, synonyms: ["invoice date", "date", "idt", "document date"] },
    { key: "gstin", label: "Recipient GSTIN", required: false, synonyms: ["gstin/uin of recipient", "gstin", "ctin", "recipient gstin"] },
    { key: "taxable", label: "Taxable value", required: false, synonyms: ["taxable value", "txval", "taxable"] },
    { key: "tax", label: "Total tax", required: false, synonyms: ["tax", "total tax", "tax amount"] },
    { key: "igst", label: "IGST", required: false, synonyms: ["igst", "integrated tax", "iamt"] },
    { key: "cgst", label: "CGST", required: false, synonyms: ["cgst", "central tax", "camt"] },
    { key: "sgst", label: "SGST", required: false, synonyms: ["sgst", "state/ut tax", "state tax", "samt"] },
    { key: "total", label: "Invoice value", required: false, synonyms: ["invoice value", "val", "total", "invoice total"] },
  ],
  loans: [
    { key: "lender", label: "Lender", required: true, synonyms: ["lender", "bank", "nbfc", "loan from", "financier"] },
    { key: "dueDate", label: "Due date", required: true, synonyms: ["due date", "emi date", "date", "installment date", "instalment date"] },
    { key: "amount", label: "EMI amount", required: true, synonyms: ["emi", "amount", "emi amount", "installment", "instalment", "installment amount"] },
  ],
};

export const SOURCE_INFO: Record<SourceKind, { title: string; hint: string }> = {
  bank: { title: "Bank statement", hint: "CSV from net banking. Any Indian bank's format works; the columns are matched for you." },
  settlements: { title: "Gateway & UPI settlements", hint: "Settlement or payout report from your payment gateway or UPI provider." },
  invoices: { title: "Sales invoices", hint: "Sales register from Tally, Zoho Books, Vyapar or a spreadsheet." },
  gst: { title: "GSTR-1 (B2B)", hint: "The B2B invoice list from your filed GSTR-1, exported as CSV." },
  loans: { title: "Loan EMI schedule", hint: "Repayment schedule for each loan: lender, due date, EMI." },
};

const clean = (s: string) => s.toLowerCase().replace(/[_\s.]+/g, " ").replace(/[()₹]/g, "").trim();

export function autoMap(kind: SourceKind, headers: string[]): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  const taken = new Set<string>();
  for (const f of FIELDS[kind]) {
    const exact = headers.find((h) => !taken.has(h) && f.synonyms.includes(clean(h)));
    const loose = exact || headers.find((h) => !taken.has(h) && f.synonyms.some((syn) => syn.length > 3 && clean(h).includes(syn)));
    if (loose) { out[f.key] = loose; taken.add(loose); }
  }
  return out;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n: number) => String(n).padStart(2, "0");

export function parseDate(v: string | undefined): string | null {
  if (!v) return null;
  const s = v.trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2,4})/); // Indian order: dd/mm/yyyy
  if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return `${y}-${pad(+m[2])}-${pad(+m[1])}`; }
  m = s.match(/^(\d{1,2})[-/. ]([a-z]{3,4})[a-z]*[-/., ]+(\d{2,4})/i);
  if (m && MONTHS[m[2].toLowerCase()]) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return `${y}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(+m[1])}`; }
  m = s.match(/^([a-z]{3,4})[a-z]*[ -](\d{1,2}),?[ -](\d{4})/i);
  if (m && MONTHS[m[1].toLowerCase()]) return `${m[3]}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(+m[2])}`;
  return null;
}

export function parseAmount(v: string | undefined): number {
  if (v == null) return 0;
  let s = String(v).trim();
  if (!s || s === "-") return 0;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /\bdr\b/i.test(s);
  s = s.replace(/[^0-9.]/g, "");
  const n = parseFloat(s);
  if (Number.isNaN(n)) return 0;
  return neg ? -n : n;
}

let seq = 0;
const rid = (p: string, parts: (string | number | undefined)[]) => {
  const raw = parts.join("|");
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) h = Math.imul(h ^ raw.charCodeAt(i), 16777619);
  return p + (h >>> 0).toString(36) + (seq++).toString(36);
};

export interface NormalizeResult<T> { rows: T[]; skipped: number; errors: string[] }

export function normalize(kind: SourceKind, raw: Row[], map: Record<string, string | undefined>, opts?: { provider?: string }): NormalizeResult<unknown> {
  seq = 0;
  const g = (r: Row, k: string) => (map[k] ? r[map[k]!] : undefined);
  const rows: unknown[] = [];
  const errors: string[] = [];
  let skipped = 0;
  const missing = FIELDS[kind].filter((f) => f.required && !map[f.key]).map((f) => f.label);
  if (kind === "bank" && !map.debit && !map.credit && !map.amount) missing.push("Debit/Credit or Amount");
  if (missing.length) return { rows: [], skipped: raw.length, errors: [`Pick a column for: ${missing.join(", ")}`] };

  raw.forEach((r, i) => {
    const bad = (why: string) => { skipped++; if (errors.length < 5) errors.push(`Row ${i + 2}: ${why}`); };
    if (kind === "bank") {
      const date = parseDate(g(r, "date"));
      if (!date) return bad("unreadable date");
      let debit = Math.abs(parseAmount(g(r, "debit")));
      let credit = Math.abs(parseAmount(g(r, "credit")));
      if (!map.debit && !map.credit) {
        const a = parseAmount(g(r, "amount"));
        const ind = (g(r, "drcr") || "").toLowerCase();
        const isDr = ind ? ind.trim().startsWith("d") : a < 0;
        if (isDr) debit = Math.abs(a); else credit = Math.abs(a);
      }
      if (!debit && !credit) return bad("no amount");
      const bal = g(r, "balance");
      const t: BankTxn = { id: "", date, narration: (g(r, "narration") || "").trim(), ref: g(r, "ref")?.trim() || undefined, debit, credit, balance: bal ? parseAmount(bal) : undefined };
      t.id = rid("b", [t.date, t.narration, t.debit, t.credit, t.ref, t.balance]);
      rows.push(t);
    } else if (kind === "settlements") {
      const date = parseDate(g(r, "date"));
      const gross = Math.abs(parseAmount(g(r, "gross")));
      if (!date || !gross) return bad("missing date or amount");
      const fee = Math.abs(parseAmount(g(r, "fee")));
      const tax = Math.abs(parseAmount(g(r, "tax")));
      const netRaw = g(r, "net");
      const net = netRaw ? Math.abs(parseAmount(netRaw)) : Math.round((gross - fee - tax) * 100) / 100;
      const t: Settlement = {
        id: g(r, "id")?.trim() || "", date, utr: g(r, "utr")?.trim() || undefined,
        provider: g(r, "provider")?.trim() || opts?.provider || "Gateway", method: (g(r, "method") || "unknown").trim(), gross, fee, tax, net,
      };
      if (!t.id) t.id = rid("s", [t.date, t.gross, t.net, t.utr]);
      rows.push(t);
    } else if (kind === "invoices") {
      const issueDate = parseDate(g(r, "issueDate"));
      const amount = Math.abs(parseAmount(g(r, "amount")));
      const number = (g(r, "number") || "").trim();
      if (!issueDate || !amount || !number) return bad("missing number, date or amount");
      const due = parseDate(g(r, "dueDate"));
      const dueDate = due || new Date(Date.parse(issueDate) + 30 * 86400000).toISOString().slice(0, 10);
      const taxable = map.taxable ? Math.abs(parseAmount(g(r, "taxable"))) || undefined : undefined;
      const gst = map.gst ? Math.abs(parseAmount(g(r, "gst"))) || undefined : taxable ? Math.round((amount - taxable) * 100) / 100 : undefined;
      const t: Invoice = { id: rid("i", [number, issueDate]), number, customer: (g(r, "customer") || "Unknown").trim(), issueDate, dueDate, amount, taxable, gst, customerGstin: g(r, "customerGstin")?.trim() || undefined };
      rows.push(t);
    } else if (kind === "gst") {
      const date = parseDate(g(r, "date"));
      const invoiceNumber = (g(r, "invoiceNumber") || "").trim();
      if (!date || !invoiceNumber) return bad("missing invoice number or date");
      const taxable = Math.abs(parseAmount(g(r, "taxable")));
      const tax = map.tax ? Math.abs(parseAmount(g(r, "tax"))) : Math.abs(parseAmount(g(r, "igst"))) + Math.abs(parseAmount(g(r, "cgst"))) + Math.abs(parseAmount(g(r, "sgst")));
      const total = map.total ? Math.abs(parseAmount(g(r, "total"))) : taxable + tax;
      const t: GstRecord = { id: rid("g", [invoiceNumber, date]), invoiceNumber, date, gstin: g(r, "gstin")?.trim() || undefined, taxable: taxable || total - tax, tax, total };
      rows.push(t);
    } else {
      const dueDate = parseDate(g(r, "dueDate"));
      const amount = Math.abs(parseAmount(g(r, "amount")));
      if (!dueDate || !amount) return bad("missing due date or amount");
      const t: LoanEmi = { id: rid("l", [g(r, "lender"), dueDate, amount]), lender: (g(r, "lender") || "Lender").trim(), dueDate, amount };
      rows.push(t);
    }
  });
  return { rows, skipped, errors };
}

// Header-less sample CSVs users can download to see the expected shape.
export const TEMPLATES: Record<SourceKind, string> = {
  bank: "Date,Narration,Chq/Ref No,Withdrawal Amt,Deposit Amt,Closing Balance\n03/11/2026,NEFT/CR/N123456789/KULKARNI AUTO/INV-1041,,,59000,485000\n04/11/2026,NEFT/DR/RENT/OMKAR ESTATES,,85000,,400000\n",
  settlements: "Settlement ID,Settled At,UTR,Method,Gross,Fee,Tax,Net Amount\nSETL1001,2026-11-03,PGU88211,UPI,25000,0,0,25000\nSETL1002,2026-11-03,PGU88212,card,18000,360,64.8,17575.2\n",
  invoices: "Invoice No,Date,Party Name,Due Date,Taxable Value,GST,Total\nINV-1041,01/10/2026,Kulkarni Auto Components,31/10/2026,50000,9000,59000\n",
  gst: "Invoice Number,Invoice Date,GSTIN/UIN of Recipient,Taxable Value,Integrated Tax,Central Tax,State/UT Tax,Invoice Value\nINV-1041,01-10-2026,27AABCK1234C1Z5,50000,0,4500,4500,59000\n",
  loans: "Lender,EMI Date,EMI Amount\nPragati Capital,05/12/2026,38500\nPragati Capital,05/01/2027,38500\n",
};
