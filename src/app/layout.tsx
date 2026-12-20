import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SkillPulse — Technical Proof-of-Work Verification",
  description:
    "Randomized practical coding challenges, zero-storage local attention cues, code replay timeline, and voice AI concept defense.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
