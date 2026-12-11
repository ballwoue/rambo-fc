import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rambo FC — Tactical Ledger & Portal Kas Tim",
  description:
    "Portal kas pemain, jadwal matchday, daftar skuad, dan transparansi keuangan Rambo FC.",
  icons: {
    icon: "/rambo-fc-logo.svg",
    shortcut: "/rambo-fc-logo.svg",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Mulish:wght@600;700;800&family=Instrument+Sans:wght@400;500;600;700&family=Spline+Sans+Mono:wght@500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col bg-light-surface text-light-on-surface font-body">
        {children}
      </body>
    </html>
  );
}
