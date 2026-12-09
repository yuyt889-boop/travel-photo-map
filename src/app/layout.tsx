import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "roamnotes — 思い出を、地図に。",
  description: "心に残る場所を写真と一緒に残す、あなただけの旅の記録。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
