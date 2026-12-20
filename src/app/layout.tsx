import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PathMapper",
  description:
    "Plan walking, running, and cycling routes by distance, time, or location.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      {/* suppressHydrationWarning: browser extensions (e.g. Grammarly) inject attributes on <body> */}
      <body className="min-h-full flex flex-col font-sans" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
