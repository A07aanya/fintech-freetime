import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MoneyOS — find the money your business is losing",
  description: "Reconciles your bank, UPI and gateway settlements, invoices, GST and loan EMIs, and shows every rupee that doesn't add up.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700&family=Spectral:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
