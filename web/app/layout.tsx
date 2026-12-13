import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SignBridge — Two-Way BISINDO Communication",
  description:
    "Accessible two-way conversation between a Deaf BISINDO signer and a hearing speaker on one laptop.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" translate="no" className={plusJakarta.variable} suppressHydrationWarning>
      <body className="font-[family-name:var(--font-jakarta),system-ui,sans-serif] min-h-screen antialiased selection:bg-blue-600 selection:text-white dark:selection:bg-yellow-300 dark:selection:text-slate-950">
        {children}
      </body>
    </html>
  );
}
