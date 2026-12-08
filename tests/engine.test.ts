import { describe, it, expect } from "vitest";
import { analyze, msmeInterest } from "../src/lib/engine";
import { generateSample } from "../src/lib/sample";

const data = generateSample("2026-11-30");
const res = analyze(data);
const of = (t: string) => res.exceptions.filter((e) => e.type === t);

describe("engine on sample business", () => {
  it("summary", () => {
    const counts: Record<string, number> = {};
    res.exceptions.forEach((e) => (counts[e.type] = (counts[e.type] || 0) + 1));
    console.log(counts, res.stats, res.exceptions.slice(0, 8).map((e) => `${e.type} ${e.impact} ${e.title}`));
  });
  it("finds the 3 dropped settlements", () => expect(of("missing_settlement").length).toBe(3));
  it("finds both duplicate debits", () => expect(of("duplicate_debit").length).toBe(2));
  it("finds the missed EMI and the mismatch", () => {
    expect(of("missed_emi").length).toBe(1);
    expect(of("emi_mismatch").length).toBe(1);
  });
  it("flags card fee overcharge month", () => expect(of("fee_overcharge").length).toBe(1));
  it("finds overdue invoices", () => expect(of("overdue_invoice").length).toBeGreaterThanOrEqual(4));
  it("finds short payments incl. TDS", () => {
    const s = of("short_payment");
    expect(s.length).toBe(2);
    expect(s.some((e) => Number(e.meta?.tdsPct) === 2)).toBe(true);
  });
  it("finds GST issues", () => {
    expect(of("gst_not_filed").length).toBe(1);
    expect(of("gst_mismatch").length).toBe(1);
    expect(of("gst_not_in_books").length).toBe(1);
  });
  it("flags unexplained credits", () => expect(of("unidentified_credit").length).toBe(2));
  it("has a 60-day forecast", () => expect(res.forecast.length).toBe(60));
  it("ids are stable", () => expect(analyze(data).exceptions.map((e) => e.id)).toEqual(res.exceptions.map((e) => e.id)));
});

describe("msme interest", () => {
  it("is ~3x bank rate compounded monthly", () => {
    const i = msmeInterest(100000, 365, 5.5);
    expect(i).toBeGreaterThan(17700);
    expect(i).toBeLessThan(18000);
  });
});
