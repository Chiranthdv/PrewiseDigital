import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Request Workflow",
  description: "Create, submit, review and manage requests with enforced workflow rules.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
