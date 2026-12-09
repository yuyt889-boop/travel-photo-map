import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "roamnotes — A map of memories",
  description: "A private travel journal for the places that stay with you.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
