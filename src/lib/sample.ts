import { toDay, fromDay } from "./engine";
import type { BankTxn, GstRecord, Invoice, LoanEmi, Settlement, SourceData } from "./types";

// A fictional Pune packaging manufacturer with ~4 months of realistic data,
// seeded with known problems so every detector has something to find.
// All names are invented.

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SAMPLE_BUSINESS = "Shreeyash Corrugated Boxes, Chakan";

const CUSTOMERS = [
  "Kulkarni Auto Components Pvt Ltd", "Deccan Pharma Packaging", "Sahyadri Foods LLP", "Mehta Distributors",
  "Patil Engineering Works", "Nashik Agro Exports", "Orbit Retail Pvt Ltd", "Joshi Electricals",
];

export function generateSample(endDate?: string): SourceData {
  const R = rng(20261208);
  const end = toDay(endDate || new Date().toISOString().slice(0, 10));
  const start = end - 120;
  const rnd = (a: number, b: number) => Math.round(a + R() * (b - a));
  const bank: BankTxn[] = [];
  let bid = 0;
  const push = (day: number, narration: string, debit: number, credit: number, ref?: string) =>
    bank.push({ id: "b" + ++bid, date: fromDay(day), narration, debit, credit, ref });
  const utr = () => "N" + Math.floor(R() * 1e12).toString().padStart(12, "0");

  // ---- invoices + customer payments
  const invoices: Invoice[] = [];
  let n = 1041;
  for (let d = start + 2; d < end - 3; d += rnd(2, 4)) {
    const cust = CUSTOMERS[Math.floor(R() * CUSTOMERS.length)];
    const taxable = rnd(18, 260) * 1000;
    const gst = Math.round(taxable * 0.18);
    invoices.push({
      id: "i" + n, number: `SCB/26-27/${n}`, customer: cust, issueDate: fromDay(d), dueDate: fromDay(d + 30),
      amount: taxable + gst, taxable, gst,
    });
    n++;
  }
  const special = { tds: 3, odd: 6, overdue: [1, 4, 8, 11], skipLate: 13 };
  invoices.forEach((inv, i) => {
    const due = toDay(inv.dueDate);
    const up = inv.customer.toUpperCase().slice(0, 22);
    if (special.overdue.includes(i)) return; // never paid
    if (due + 5 > end && i > special.skipLate) return; // not yet due/paid
    const payDay = Math.min(end - 1, due - rnd(0, 6) + (R() < 0.3 ? rnd(5, 25) : 0));
    if (i === special.tds) {
      push(payDay, `NEFT/CR/${utr()}/${up}`, 0, inv.amount - Math.round(inv.taxable! * 0.02));
      return;
    }
    if (i === special.odd) {
      push(payDay, `RTGS/CR/${utr()}/${up}/${inv.number}`, 0, inv.amount - 11850);
      return;
    }
    const mention = R() < 0.6 ? `/${inv.number}` : "";
    push(payDay, `NEFT/CR/${utr()}/${up}${mention}`, 0, inv.amount);
  });

  // ---- gateway settlements (retail orders through the website)
  const settlements: Settlement[] = [];
  let sid = 1;
  const missing = new Set<number>();
  for (let d = start + 1; d < end - 1; d += rnd(1, 2)) {
    for (const method of ["UPI", "card"]) {
      const gross = rnd(method === "UPI" ? 6 : 4, method === "UPI" ? 40 : 30) * 1000 + rnd(0, 999);
      const month = fromDay(d).slice(0, 7);
      const overMonth = fromDay(end - 50).slice(0, 7);
      const rate = method === "UPI" ? 0 : month === overMonth ? 2.36 : 2;
      const fee = Math.round(gross * rate) / 100;
      const tax = Math.round(fee * 18) / 100;
      const net = Math.round((gross - fee - tax) * 100) / 100;
      const id = "SETL" + (100200 + sid++);
      const u = "PGU" + Math.floor(R() * 1e10);
      settlements.push({ id, date: fromDay(d), utr: u, provider: "PayGate", method, gross, fee, tax, net });
      const drop = (sid === 17 || sid === 58 || sid === 91);
      if (drop) { missing.add(sid); continue; }
      push(d + (R() < 0.8 ? 1 : 2), `NEFT/CR/${u}/PAYGATE SETTLEMENT`, 0, net);
    }
  }

  // ---- loans
  const loans: LoanEmi[] = [];
  let firstEmi = start - (start % 30) + 35;
  let k = 0;
  for (let d = firstEmi; d < end + 60; d += 30) {
    loans.push({ id: "L" + ++k, lender: "Pragati Capital", dueDate: fromDay(d), amount: 38500 });
    if (d > end) continue;
    if (k === 2) { push(d + 1, "ACH RTN CHG PRAGATI CAPITAL", 590, 0); continue; } // missed EMI + bounce charge
    if (k === 3) { push(d, "ACH D/PRAGATI CAPITAL EMI/LN884213", 39850, 0); continue; } // amount changed
    push(d, "ACH D/PRAGATI CAPITAL EMI/LN884213", 38500, 0);
  }

  // ---- operating costs
  for (let d = start; d < end; d += 30) {
    push(d + 1, "NEFT/DR/RENT/OMKAR ESTATES", 85000, 0);
    push(d + 2, "SALARY BULK UPLOAD", 412000, 0);
    push(d + 6, "MSEDCL ELECTRICITY BILL", rnd(38, 52) * 1000, 0);
    push(d + 19, "GST CHALLAN CPIN", rnd(60, 95) * 1000, 0);
    push(d + 28, "SMS ALERT CHARGES", 59, 0);
  }
  for (let d = start + 3; d < end; d += rnd(4, 8)) {
    const sup = R() < 0.5 ? "KRAFT PAPER MILLS" : "SAI ADHESIVES";
    push(d, `NEFT/DR/${utr()}/${sup}`, rnd(40, 140) * 1000, 0);
  }
  // duplicate debits
  const dupDay = end - 40;
  push(dupDay, "UPI/DR/412233/RAJ TRANSPORT/Payment", 18400, 0, "UPI412233");
  push(dupDay + 1, "UPI/DR/412233/RAJ TRANSPORT/Payment", 18400, 0, "UPI412233");
  push(end - 72, "NEFT/DR/INV2219/KRAFT PAPER MILLS", 96300, 0);
  push(end - 71, "NEFT/DR/INV2219/KRAFT PAPER MILLS", 96300, 0);
  push(end - 20, "RTGS/DR/BHS CORRUGATOR LINE ADVANCE", 2400000, 0);
  // unexplained credits
  push(end - 33, "IMPS/CR/RAHUL SHINDE", 0, 45000);
  push(end - 12, "CASH DEPOSIT CHAKAN BR", 0, 120000);

  // ---- balances
  bank.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  let bal = 1100000;
  bank.forEach((t, i) => { t.id = "b" + (i + 1); bal += t.credit - t.debit; t.balance = Math.round(bal * 100) / 100; });

  // ---- GSTR-1 for months fully filed (all but the current one)
  const curMonth = fromDay(end).slice(0, 7);
  const gst: GstRecord[] = [];
  invoices.forEach((inv, i) => {
    if (inv.issueDate.slice(0, 7) === curMonth) return;
    if (i === 5) return; // left out of the return
    const total = i === 9 ? inv.amount + 9000 : inv.amount;
    const tax = i === 9 ? inv.gst! + 1373 : inv.gst!;
    gst.push({ id: "g" + i, invoiceNumber: inv.number, date: inv.issueDate, gstin: "27AAB" + (1000 + i) + "C1Z5", taxable: total - tax, tax, total });
  });
  const extraDay = fromDay(start + 20);
  gst.push({ id: "gx", invoiceNumber: "SCB/26-27/0999", date: extraDay, gstin: "27AACFJ2231Q1Z2", taxable: 50000, tax: 9000, total: 59000 });

  return { bank, settlements, invoices, gst, loans };
}
