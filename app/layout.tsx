import type { Metadata } from "next";
import { Suspense } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hemoflow | Blood Supply Chain Management",
  description:
    "Clinical blood supply chain coordination connecting individuals, hospitals, blood banks, and platform administrators.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
              Loading Hemoflow...
            </div>
          }
        >
          <ClerkProvider>{children}</ClerkProvider>
        </Suspense>
      </body>
    </html>
  );
}
