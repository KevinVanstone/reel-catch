import type { Metadata } from "next";
import "./globals.scss";

export const metadata: Metadata = {
  title: "Reel Catch Fishing Journal",
  description: "A local-first fishing journal for tides, bite windows, catches, notes, and photos.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
