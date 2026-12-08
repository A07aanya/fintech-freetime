import {
  BankTxn, EngineResult, FinException, ForecastPoint, Invoice, Settings, SourceData, DEFAULT_SETTINGS,
} from "./types";

// ---------- small helpers ----------
const DAY = 86400000;
export const toDay = (iso: string) => Math.floor(Date.parse(iso + "T00:00:00Z") / DAY);
export const fromDay = (d: number) => new Date(d * DAY).toISOString().slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;
const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dt = (iso: string) => `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const mon = (ym: string) => `${MON[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

export function hashId(s: string): string {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822507);
  }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).slice(0, 12);
}

const STOP = new Set(["pvt", "ltd", "private", "limited", "llp", "the", "and", "co", "company", "enterprises", "traders", "india", "industries", "m/s", "ms"]);
export function nameTokens(name: string): string[] {
  return name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((t) => t.length >= 3 && !STOP.has(t));
}
const normNarr = (s: string) => s.toLowerCase().replace(/[0-9]/g, "").replace(/[^a-z]+/g, " ").trim();
const normRef = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function severityFor(impact: number, hi: number, med: number) {
  return impact >= hi ? "high" : impact >= med ? "medium" : "low";
}

// MSMED Act 2006 s.16: compound interest with monthly rests at 3x the RBI bank rate,
// from the day after the agreed date (capped at 45 days from acceptance).
export function msmeInterest(amount: number, daysLate: number, bankRatePct: number) {
  if (daysLate <= 0) return 0;
  const monthly = (bankRatePct * 3) / 100 / 12;
  return r2(amount * (Math.pow(1 + monthly, daysLate / 30.4375) - 1));
}

const CHARGE_RX = /(charge|chrg|chg|penal|bounce|return\s*fee|rtn\s*chg|min(imum)?\s*bal|amc|sms\s*alert|non[-\s]?maint|ecs\s*rtn|ach\s*rtn|nach\s*rtn|cheque\s*ret|inward\s*ret)/i;
const BOUNCE_RX = /(bounce|return|rtn|dishono)/i;
const EMI_RX = /(emi|nach|ach\s*d|ecs|loan|mandate)/i;

// ---------- engine ----------
export function analyze(data: SourceData, settingsIn?: Partial<Settings>): EngineResult {
  const s: Settings = { ...DEFAULT_SETTINGS, ...settingsIn, feeRates: { ...DEFAULT_SETTINGS.feeRates, ...(settingsIn?.feeRates || {}) } };
  const bank = [...data.bank].sort((a, b) => a.date.localeCompare(b.date));
  const ex: FinException[] = [];

  const lastBank = bank.length ? bank[bank.length - 1].date : undefined;
  const allDates = [
    lastBank,
    ...data.invoices.map((i) => i.issueDate),
    ...data.settlements.map((x) => x.date),
  ].filter(Boolean) as string[];
  const asOf = s.asOfDate || lastBank || (allDates.length ? allDates.sort().at(-1)! : new Date().toISOString().slice(0, 10));
  const today = toDay(asOf);

  const used = new Set<string>(); // bank txn ids explained by something
  const credits = bank.filter((t) => t.credit > 0);
  const debits = bank.filter((t) => t.debit > 0);

  // 1. Settlements ↔ bank credits
  let settlementsMatched = 0;
  const settlementsSorted = [...data.settlements].sort((a, b) => a.date.localeCompare(b.date));
  for (const st of settlementsSorted) {
    const sd = toDay(st.date);
    let hit: BankTxn | undefined;
    if (st.utr) {
      const u = normRef(st.utr);
      hit = credits.find((c) => !used.has(c.id) && u.length >= 6 && (normRef(c.narration).includes(u) || normRef(c.ref || "") === u));
    }
    if (!hit) {
      const cands = credits.filter((c) => !used.has(c.id) && Math.abs(c.credit - st.net) <= 1 && Math.abs(toDay(c.date) - sd) <= s.settlementWindowDays);
      cands.sort((a, b) => Math.abs(toDay(a.date) - sd) - Math.abs(toDay(b.date) - sd));
      hit = cands[0];
    }
    if (hit) {
      used.add(hit.id);
      settlementsMatched++;
      continue;
    }
    // Only flag once the window has passed; otherwise it may still be in transit.
    if (today - sd > s.settlementWindowDays && bank.length && sd <= toDay(lastBank!)) {
      ex.push({
        id: hashId("ms|" + st.id + st.date + st.net),
        type: "missing_settlement",
        title: `${st.provider} payout of ${inr(st.net)} never reached the bank`,
        detail: `${st.provider} reports a ${st.method} settlement on ${dt(st.date)}${st.utr ? ` (UTR ${st.utr})` : ""}, but no matching credit appears in the bank statement within ${days(s.settlementWindowDays)}.`,
        impact: st.net,
        date: st.date,
        severity: severityFor(st.net, 25000, 5000),
        party: st.provider,
        evidence: [`Settlement ${st.id}: gross ${inr(st.gross)}, fee ${inr(st.fee + st.tax)}, net ${inr(st.net)}`, `No bank credit of ${inr(st.net)} between ${fromDay(sd - s.settlementWindowDays)} and ${fromDay(sd + s.settlementWindowDays)}`],
        action: `Raise a settlement query with ${st.provider} quoting the settlement ID${st.utr ? " and UTR" : ""}; ask for the bank reference it was paid to.`,
        letter: "gateway_dispute",
        meta: { settlementId: st.id, utr: st.utr || "" },
      });
    }
  }

  // 2. Fee overcharges (grouped by provider + method + month)
  const feeGroups = new Map<string, { provider: string; method: string; month: string; excess: number; n: number; gross: number; fee: number; expected: number }>();
  for (const st of data.settlements) {
    const rate = s.feeRates[st.method.toLowerCase()] ?? s.feeRates.default ?? 2;
    const expected = (st.gross * rate) / 100;
    const actual = st.fee; // GST on fee is legitimate if the base fee is right
    const allowed = expected * (1 + s.feeTolerancePct / 100) + 1;
    if (actual > allowed) {
      const month = st.date.slice(0, 7);
      const k = `${st.provider}|${st.method}|${month}`;
      const g = feeGroups.get(k) || { provider: st.provider, method: st.method, month, excess: 0, n: 0, gross: 0, fee: 0, expected: 0 };
      const excessWithTax = (actual - expected) * (actual > 0 ? (actual + st.tax) / actual : 1);
      g.excess += excessWithTax; g.n++; g.gross += st.gross; g.fee += actual; g.expected += expected;
      feeGroups.set(k, g);
    }
  }
  for (const g of feeGroups.values()) {
    const effRate = g.gross ? (g.fee / g.gross) * 100 : 0;
    const agreed = s.feeRates[g.method.toLowerCase()] ?? s.feeRates.default;
    ex.push({
      id: hashId("fee|" + g.provider + g.method + g.month),
      type: "fee_overcharge",
      title: `${g.provider} charged ${effRate.toFixed(2)}% on ${g.method} in ${mon(g.month)} (agreed ${agreed}%)`,
      detail: `${g.n} settlement${g.n > 1 ? "s" : ""} carried fees above your agreed rate. Excess including GST on the fee: ${inr(g.excess)}.`,
      impact: r2(g.excess),
      date: g.month + "-28",
      severity: severityFor(g.excess, 10000, 1500),
      party: g.provider,
      evidence: [`Gross volume ${inr(g.gross)}`, `Fees charged ${inr(g.fee)} vs expected ${inr(g.expected)}`],
      action: `Send ${g.provider} the fee reconciliation for ${mon(g.month)} and request a refund of the excess; confirm your MDR in writing.`,
      letter: "gateway_dispute",
      meta: { month: g.month, method: g.method },
    });
  }

  // 3. EMIs
  const lastBankDay = lastBank ? toDay(lastBank) : today;
  for (const emi of data.loans) {
    const dd = toDay(emi.dueDate);
    if (dd > lastBankDay) continue;
    const lenderTok = nameTokens(emi.lender);
    const near = debits.filter((d) => !used.has(d.id) && Math.abs(toDay(d.date) - dd) <= 5);
    const lenderHit = (d: BankTxn) => lenderTok.some((t) => d.narration.toLowerCase().includes(t)) || EMI_RX.test(d.narration);
    let hit = near.find((d) => Math.abs(d.debit - emi.amount) <= 1 && lenderHit(d));
    if (!hit) hit = near.find((d) => Math.abs(d.debit - emi.amount) <= 1);
    if (hit) { used.add(hit.id); continue; }
    const diffHit = near.find((d) => lenderTok.some((t) => d.narration.toLowerCase().includes(t)) && EMI_RX.test(d.narration) && !CHARGE_RX.test(d.narration));
    if (diffHit) {
      used.add(diffHit.id);
      const diff = r2(diffHit.debit - emi.amount);
      ex.push({
        id: hashId("emim|" + emi.id + emi.dueDate),
        type: "emi_mismatch",
        title: `${emi.lender} debited ${inr(diffHit.debit)} against an EMI of ${inr(emi.amount)}`,
        detail: `The ${dt(emi.dueDate)} instalment was collected at a different amount (${diff > 0 ? "+" : ""}${inr(diff)}). This can mean a rate reset, an unannounced charge or an error.`,
        impact: Math.abs(diff),
        date: diffHit.date,
        severity: severityFor(Math.abs(diff), 5000, 500),
        party: emi.lender,
        evidence: [`Schedule: ${inr(emi.amount)} due ${emi.dueDate}`, `Bank: ${diffHit.narration} — ${inr(diffHit.debit)} on ${diffHit.date}`],
        action: `Ask ${emi.lender} for the revised repayment schedule and the reason for the change; RBI's Key Facts Statement rules require charges to be disclosed upfront.`,
        letter: "lender_query",
      });
    } else {
      ex.push({
        id: hashId("emix|" + emi.id + emi.dueDate),
        type: "missed_emi",
        title: `${emi.lender} EMI of ${inr(emi.amount)} due ${dt(emi.dueDate)} was not debited`,
        detail: `No matching debit within 5 days of the due date. A missed EMI usually triggers bounce charges, penal charges and a credit-bureau report.`,
        impact: emi.amount,
        date: emi.dueDate,
        severity: "high",
        party: emi.lender,
        evidence: [`Schedule: ${inr(emi.amount)} due ${emi.dueDate}`, `No debit of that amount between ${fromDay(dd - 5)} and ${fromDay(dd + 5)}`],
        action: `Check the mandate status with your bank and pay ${emi.lender} directly before it reaches the bureau.`,
        letter: "lender_query",
      });
    }
  }

  // 4. Bank charges & bounces (grouped by month); mark them used
  const chargeGroups = new Map<string, { month: string; total: number; items: BankTxn[]; bounce: boolean }>();
  for (const d of debits) {
    if (used.has(d.id) || !CHARGE_RX.test(d.narration) || d.debit > 25000) continue;
    used.add(d.id);
    const month = d.date.slice(0, 7);
    const g = chargeGroups.get(month) || { month, total: 0, items: [], bounce: false };
    g.total += d.debit; g.items.push(d); g.bounce ||= BOUNCE_RX.test(d.narration);
    chargeGroups.set(month, g);
  }
  for (const g of chargeGroups.values()) {
    ex.push({
      id: hashId("chg|" + g.month),
      type: "bank_charges",
      title: `${inr(g.total)} in bank charges in ${mon(g.month)}${g.bounce ? ", including a bounce" : ""}`,
      detail: `${g.items.length} charge${g.items.length > 1 ? "s" : ""} were debited. Charges caused by a bank-side failure can be reversed on request.`,
      impact: r2(g.total),
      date: g.items.at(-1)!.date,
      severity: g.bounce ? "medium" : severityFor(g.total, 5000, 1000),
      party: "Bank",
      evidence: g.items.slice(0, 6).map((i) => `${i.date} · ${i.narration} · ${inr(i.debit)}`),
      action: "Ask your relationship manager to reverse avoidable charges; check whether minimum-balance or bounce charges stem from a timing issue.",
      letter: "bank_dispute",
    });
  }

  // 5. Duplicate debits
  const seenDup = new Set<string>();
  for (let i = 0; i < debits.length; i++) {
    const a = debits[i];
    if (a.debit < 100 || seenDup.has(a.id)) continue;
    for (let j = i + 1; j < debits.length; j++) {
      const b = debits[j];
      if (toDay(b.date) - toDay(a.date) > 2) break;
      if (seenDup.has(b.id) || b.debit !== a.debit) continue;
      const sameNarr = normNarr(a.narration) === normNarr(b.narration);
      const sameRef = a.ref && b.ref && a.ref === b.ref;
      if (sameNarr || sameRef) {
        seenDup.add(a.id); seenDup.add(b.id); used.add(b.id);
        ex.push({
          id: hashId("dup|" + a.id + b.id),
          type: "duplicate_debit",
          title: `${inr(b.debit)} debited twice: ${a.narration.slice(0, 48)}`,
          detail: `Two identical debits within ${days(toDay(b.date) - toDay(a.date))}${sameRef ? " with the same reference" : ""}. If only one payment was intended, one is recoverable.`,
          impact: b.debit,
          date: b.date,
          severity: severityFor(b.debit, 20000, 3000),
          party: a.narration.split(/[\/\-]/)[1]?.trim() || "Bank",
          evidence: [`${a.date} · ${a.narration} · ${inr(a.debit)}`, `${b.date} · ${b.narration} · ${inr(b.debit)}`],
          action: "Confirm with the payee whether both were received. If not intended, raise a dispute with your bank; for UPI, use the UPI dispute flow within the app.",
          letter: "bank_dispute",
        });
        break;
      }
    }
  }

  // 6. Invoices ↔ credits
  const invoices = [...data.invoices].sort((a, b) => a.issueDate.localeCompare(b.issueDate));
  const paid = new Map<string, { amount: number; txns: BankTxn[] }>();
  const addPay = (inv: Invoice, t: BankTxn) => {
    const p = paid.get(inv.id) || { amount: 0, txns: [] };
    p.amount += t.credit; p.txns.push(t); paid.set(inv.id, p); used.add(t.id);
  };
  const freeCredits = () => credits.filter((c) => !used.has(c.id));
  // pass a: invoice number appears in narration
  for (const inv of invoices) {
    const num = normRef(inv.number);
    if (num.length < 3) continue;
    for (const c of freeCredits()) {
      if (toDay(c.date) < toDay(inv.issueDate)) continue;
      if (normRef(c.narration + " " + (c.ref || "")).includes(num)) addPay(inv, c);
    }
  }
  // pass b: customer name + amount (exact or a plausible TDS short-pay)
  const out = (inv: Invoice) => inv.amount - (paid.get(inv.id)?.amount || 0);
  for (const inv of invoices) {
    if (out(inv) <= 1) continue;
    const toks = nameTokens(inv.customer);
    if (!toks.length) continue;
    const cands = freeCredits().filter((c) => toDay(c.date) >= toDay(inv.issueDate) && toks.some((t) => c.narration.toLowerCase().includes(t)));
    const exact = cands.find((c) => Math.abs(c.credit - out(inv)) <= 1);
    if (exact) { addPay(inv, exact); continue; }
    const partial = cands.find((c) => c.credit < out(inv) && c.credit >= out(inv) * 0.85);
    if (partial) addPay(inv, partial);
  }
  // pass c: unique exact amount, no name
  for (const inv of invoices) {
    if (paid.has(inv.id)) continue;
    const cands = freeCredits().filter((c) => toDay(c.date) >= toDay(inv.issueDate) && Math.abs(c.credit - inv.amount) <= 1);
    const sameAmtInvoices = invoices.filter((i) => !paid.has(i.id) && Math.abs(i.amount - inv.amount) <= 1);
    if (cands.length === 1 && sameAmtInvoices.length === 1) addPay(inv, cands[0]);
  }

  let invoicesPaid = 0, receivablesOpen = 0, receivablesOverdue = 0;
  const openInvoices: { inv: Invoice; outstanding: number; daysLate: number }[] = [];
  for (const inv of invoices) {
    const p = paid.get(inv.id);
    const outstanding = r2(inv.amount - (p?.amount || 0));
    const daysLate = today - toDay(inv.dueDate);
    if (p && outstanding > 1) {
      // short payment
      const base = inv.taxable ?? inv.amount / 1.18;
      const tdsGuess = [1, 2, 10].find((pct) => Math.abs(outstanding - (base * pct) / 100) <= Math.max(2, base * 0.002));
      ex.push({
        id: hashId("short|" + inv.id),
        type: "short_payment",
        title: `${inv.customer} short-paid invoice ${inv.number} by ${inr(outstanding)}`,
        detail: tdsGuess
          ? `The shortfall equals ${tdsGuess}% of the taxable value, which looks like TDS. Make sure it appears in your Form 26AS so you can claim it.`
          : `Received ${inr(p.amount)} against ${inr(inv.amount)}. No obvious TDS pattern; ask for a remittance advice.`,
        impact: outstanding,
        date: p.txns.at(-1)!.date,
        severity: tdsGuess ? "low" : severityFor(outstanding, 20000, 3000),
        party: inv.customer,
        evidence: [`Invoice ${inv.number}: ${inr(inv.amount)} issued ${inv.issueDate}`, ...p.txns.map((t) => `${t.date} · ${t.narration} · ${inr(t.credit)}`)],
        action: tdsGuess ? "Check Form 26AS / AIS for the TDS credit and ask the customer for the TDS certificate (Form 16A)." : "Request a remittance advice and a debit note if they deducted something; otherwise send a reminder for the balance.",
        letter: tdsGuess ? undefined : "payment_reminder",
        meta: { invoice: inv.number, outstanding, tdsPct: tdsGuess || 0 },
      });
      invoicesPaid++;
      continue;
    }
    if (p) { invoicesPaid++; continue; }
    receivablesOpen += outstanding;
    openInvoices.push({ inv, outstanding, daysLate });
    if (daysLate > 0) {
      receivablesOverdue += outstanding;
      const msmeLate = today - toDay(inv.issueDate) - s.msmePaymentDays;
      const interest = msmeInterest(outstanding, Math.max(0, msmeLate), s.bankRatePct);
      ex.push({
        id: hashId("od|" + inv.id),
        type: "overdue_invoice",
        title: `${inv.customer} owes ${inr(outstanding)} on ${inv.number}, ${days(daysLate)} overdue`,
        detail: msmeLate > 0
          ? `Past the ${s.msmePaymentDays}-day MSME limit by ${days(msmeLate)}. Under the MSMED Act you can claim interest at three times the RBI bank rate (about ${inr(interest)} so far), and the buyer can't deduct this expense under Income Tax section 43B(h) until they pay.`
          : `Due ${dt(inv.dueDate)}. Still within the ${s.msmePaymentDays}-day MSME window.`,
        impact: outstanding,
        date: inv.dueDate,
        severity: daysLate > 60 || outstanding >= 100000 ? "high" : daysLate > 15 ? "medium" : "low",
        party: inv.customer,
        evidence: [`Invoice ${inv.number} for ${inr(inv.amount)} issued ${inv.issueDate}, due ${inv.dueDate}`, `No matching receipt found in the bank statement`],
        action: msmeLate > 0 ? "Send a firm reminder citing the MSMED Act and 43B(h); if unpaid, file on the MSME Samadhaan portal." : "Send a friendly reminder with the invoice attached and a payment link.",
        letter: "payment_reminder",
        meta: { invoice: inv.number, daysLate, msmeInterest: interest, issueDate: inv.issueDate },
      });
    }
  }

  // 7. Unidentified credits (unexplained money in)
  for (const c of credits) {
    if (used.has(c.id) || c.credit < 1000) continue;
    if (/(interest|int\.?\s*cr|refund|reversal|rev\b|sweep|fd\s|self|own a\/c|loan\s*disb)/i.test(c.narration)) continue;
    ex.push({
      id: hashId("uc|" + c.id),
      type: "unidentified_credit",
      title: `${inr(c.credit)} received with no matching invoice or settlement`,
      detail: `“${c.narration}” on ${c.date}. Either an invoice is missing from your books, the payer quoted no reference, or it's an advance. Unbooked sales also mean unreported GST.`,
      impact: c.credit,
      date: c.date,
      severity: severityFor(c.credit, 100000, 15000) === "high" ? "medium" : "low",
      evidence: [`${c.date} · ${c.narration} · ${inr(c.credit)}`],
      action: "Identify the payer, then book it against the right invoice or record it as an advance.",
    });
  }

  // 8. GST reconciliation (books vs GSTR-1)
  if (data.gst.length) {
    const gstByNo = new Map(data.gst.map((g) => [normRef(g.invoiceNumber), g]));
    const booksByNo = new Set(invoices.map((i) => normRef(i.number)));
    const gstMonths = new Set(data.gst.map((g) => g.date.slice(0, 7)));
    for (const inv of invoices) {
      const g = gstByNo.get(normRef(inv.number));
      if (!g) {
        if (!gstMonths.has(inv.issueDate.slice(0, 7))) continue; // period not filed/uploaded yet
        const tax = inv.gst ?? r2(inv.amount - inv.amount / 1.18);
        ex.push({
          id: hashId("gnf|" + inv.id),
          type: "gst_not_filed",
          title: `Invoice ${inv.number} (${inr(inv.amount)}) is missing from GSTR-1`,
          detail: `Your customer can't claim input tax credit on it, which is a common reason buyers hold payment. You also carry ${inr(tax)} of unreported output tax.`,
          impact: tax,
          date: inv.issueDate,
          severity: severityFor(tax, 20000, 3000),
          party: inv.customer,
          evidence: [`Books: ${inv.number}, ${inv.customer}, ${inr(inv.amount)}, ${inv.issueDate}`, `No GSTR-1 entry for ${inv.issueDate.slice(0, 7)}`],
          action: "Add it in the next GSTR-1 (or amend via GSTR-1A) and tell the customer when it will reflect in their GSTR-2B.",
        });
        continue;
      }
      const bookTax = inv.gst ?? r2(inv.amount - (inv.taxable ?? inv.amount / 1.18));
      const diffTotal = r2(g.total - inv.amount);
      const diffTax = r2(g.tax - bookTax);
      if (Math.abs(diffTotal) > 1 || Math.abs(diffTax) > 1) {
        ex.push({
          id: hashId("gmm|" + inv.id),
          type: "gst_mismatch",
          title: `GSTR-1 and books disagree on ${inv.number}`,
          detail: `Total differs by ${inr(diffTotal)} and tax by ${inr(diffTax)}. Mismatches create notices and ITC disputes with the buyer.`,
          impact: Math.max(Math.abs(diffTax), Math.abs(diffTotal) * 0.18),
          date: inv.issueDate,
          severity: severityFor(Math.abs(diffTax), 10000, 1000),
          party: inv.customer,
          evidence: [`Books: total ${inr(inv.amount)}, tax ${inr(bookTax)}`, `GSTR-1: total ${inr(g.total)}, tax ${inr(g.tax)}`],
          action: "Correct the figure in the next return via amendment and keep the corrected invoice on file.",
        });
      }
    }
    for (const g of data.gst) {
      if (booksByNo.has(normRef(g.invoiceNumber))) continue;
      ex.push({
        id: hashId("gnb|" + g.id),
        type: "gst_not_in_books",
        title: `GSTR-1 has ${g.invoiceNumber} (${inr(g.total)}) but your books don't`,
        detail: "Either the invoice wasn't recorded in accounting, or the return has a wrong or duplicate entry. You're paying tax on it either way.",
        impact: g.tax,
        date: g.date,
        severity: severityFor(g.tax, 20000, 3000),
        evidence: [`GSTR-1: ${g.invoiceNumber}, ${g.gstin || "no GSTIN"}, total ${inr(g.total)}, tax ${inr(g.tax)}`],
        action: "Find the invoice. If it's genuine, book it and chase the payment; if it's an error, amend the return.",
      });
    }
  }

  // 9. Cash forecast
  const lastWithBal = [...bank].reverse().find((t) => typeof t.balance === "number" && !Number.isNaN(t.balance));
  const openingBalance = lastWithBal?.balance ?? r2(bank.reduce((a, t) => a + t.credit - t.debit, 0));
  const windowStart = today - 90;
  const recentDebits = debits.filter((d) => toDay(d.date) > windowStart);
  const emiDebitIds = new Set<string>();
  for (const emi of data.loans) {
    const m = recentDebits.find((d) => Math.abs(d.debit - emi.amount) <= 1 && Math.abs(toDay(d.date) - toDay(emi.dueDate)) <= 5);
    if (m) emiDebitIds.add(m.id);
  }
  const spanDays = Math.max(30, Math.min(90, bank.length ? today - toDay(bank[0].date) : 30));
  // Leave out one-off capital items (asset purchases, advances, FD bookings) so they don't distort the run-rate.
  const ONE_OFF = /(advance|capex|machine|fd\s*book|fixed\s*dep|to\s*fd|own\s*a\/c|self\s*trf|sweep)/i;
  const burnTxns = recentDebits.filter((d) => !emiDebitIds.has(d.id) && !ONE_OFF.test(d.narration));
  const burn = burnTxns.reduce((a, d) => a + d.debit, 0);
  const dailyBurn = burn / spanDays;
  // Gateway inflows continue at recent run-rate.
  const recentSettle = data.settlements.filter((x) => toDay(x.date) > windowStart).reduce((a, x) => a + x.net, 0);
  const dailyGateway = recentSettle / spanDays;
  const expectedIn = new Map<number, number>();
  for (const o of openInvoices) {
    const late = o.daysLate;
    const p = late <= 0 ? 0.85 : late <= 30 ? 0.6 : late <= 90 ? 0.35 : 0.1;
    const when = late <= 0 ? toDay(o.inv.dueDate) + 7 : today + 14 + Math.min(late, 30);
    expectedIn.set(when, (expectedIn.get(when) || 0) + o.outstanding * p);
  }
  const expectedOut = new Map<number, number>();
  for (const emi of data.loans) {
    const d = toDay(emi.dueDate);
    if (d > today) expectedOut.set(d, (expectedOut.get(d) || 0) + emi.amount);
  }
  const forecast: ForecastPoint[] = [];
  let bal = openingBalance;
  let firstBreach: { date: string; balance: number } | undefined;
  let minPoint = { date: asOf, balance: bal };
  for (let d = today + 1; d <= today + 60; d++) {
    const inflow = (expectedIn.get(d) || 0) + dailyGateway;
    const outflow = (expectedOut.get(d) || 0) + dailyBurn;
    bal = bal + inflow - outflow;
    forecast.push({ date: fromDay(d), balance: r2(bal), inflow: r2(inflow), outflow: r2(outflow) });
    if (bal < minPoint.balance) minPoint = { date: fromDay(d), balance: bal };
    if (!firstBreach && bal < s.cashBuffer) firstBreach = { date: fromDay(d), balance: bal };
  }
  if (bank.length && firstBreach) {
    const gap = r2(s.cashBuffer - minPoint.balance);
    ex.push({
      id: hashId("cash|" + firstBreach.date.slice(0, 7)),
      type: "cash_shortfall",
      title: minPoint.balance < 0
        ? `Projected to run out of cash around ${dt(minPoint.date)}`
        : `Balance projected to dip below your ${inr(s.cashBuffer)} buffer on ${dt(firstBreach.date)}`,
      detail: `Projection uses your current balance (${inr(openingBalance)}), recent spending (${inr(dailyBurn * 30)} a month), gateway run-rate, scheduled EMIs and the likely collection of open invoices. Lowest point: ${inr(minPoint.balance)} on ${dt(minPoint.date)}.`,
      impact: Math.max(gap, 0),
      date: firstBreach.date,
      severity: minPoint.balance < 0 ? "high" : "medium",
      evidence: [`Overdue receivables: ${inr(receivablesOverdue)}`, `Upcoming EMIs in 60 days: ${inr([...expectedOut.values()].reduce((a, b) => a + b, 0))}`],
      action: "Chase the largest overdue invoices first, consider TReDS invoice discounting for big-buyer receivables, and reschedule non-critical payments.",
    });
  }

  ex.sort((a, b) => b.impact - a.impact);
  return {
    asOf,
    exceptions: ex.map((e) => ({ ...e, impact: r2(e.impact) })),
    forecast,
    stats: {
      bankTxns: bank.length,
      settlementsMatched,
      settlementsTotal: data.settlements.length,
      invoicesPaid,
      invoicesTotal: invoices.length,
      receivablesOpen: r2(receivablesOpen),
      receivablesOverdue: r2(receivablesOverdue),
      openingBalance: r2(openingBalance),
      monthlyBurn: r2(dailyBurn * 30),
    },
  };
}
