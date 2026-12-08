import type { FinException } from "./types";
import { inr, fmtDate } from "./format";

// Drafts the business can send as-is or edit. Plain text so it pastes into email or WhatsApp.
export function draftLetter(e: FinException, business: string): { subject: string; body: string } | null {
  switch (e.letter) {
    case "payment_reminder": {
      const inv = String(e.meta?.invoice ?? "");
      const late = Number(e.meta?.daysLate ?? 0);
      const interest = Number(e.meta?.msmeInterest ?? 0);
      const firm = interest > 0;
      return {
        subject: `Payment due: invoice ${inv} (${inr(e.impact)})`,
        body: [
          `Dear ${e.party} team,`,
          "",
          `Our records show ${inr(e.impact)} outstanding against invoice ${inv}${late > 0 ? `, now ${late} days past the due date` : ""}.`,
          firm
            ? `As a registered MSME supplier, payments to us are due within 45 days under the MSMED Act, 2006. Beyond that, interest at three times the RBI bank rate applies (about ${inr(interest)} to date), and under section 43B(h) of the Income Tax Act the expense is deductible for you only once it is paid.`
            : "We'd be grateful if you could process the payment at the earliest.",
          "",
          "If it has already been paid, please share the UTR so we can match it. If anything on the invoice needs correction, let us know and we'll resolve it right away.",
          "",
          "Regards,",
          business,
        ].join("\n"),
      };
    }
    case "gateway_dispute":
      return {
        subject: `Settlement query: ${e.title}`,
        body: [
          `Hello ${e.party} support,`,
          "",
          `We found the following discrepancy while reconciling our account (${fmtDate(e.date)}):`,
          "",
          e.detail,
          "",
          ...e.evidence.map((x) => `• ${x}`),
          "",
          "Please confirm the bank reference (UTR) for the payout, or credit the difference, and share your agreed fee schedule for our account.",
          "",
          "Regards,",
          business,
        ].join("\n"),
      };
    case "bank_dispute":
      return {
        subject: `Request for review/reversal: ${e.title}`,
        body: [
          "Dear Sir/Madam,",
          "",
          `We request a review of the following entries in our current account:`,
          "",
          ...e.evidence.map((x) => `• ${x}`),
          "",
          e.detail,
          "",
          "Kindly reverse the amount if it was debited in error and confirm in writing. If this is not resolved within 30 days we will escalate to the RBI Integrated Ombudsman Scheme.",
          "",
          "Regards,",
          business,
        ].join("\n"),
      };
    case "lender_query":
      return {
        subject: `Loan account query: ${e.title}`,
        body: [
          `Dear ${e.party} team,`,
          "",
          e.detail,
          "",
          ...e.evidence.map((x) => `• ${x}`),
          "",
          "Please share the current repayment schedule and a breakup of any charges levied, as set out in the Key Facts Statement.",
          "",
          "Regards,",
          business,
        ].join("\n"),
      };
    default:
      return null;
  }
}
