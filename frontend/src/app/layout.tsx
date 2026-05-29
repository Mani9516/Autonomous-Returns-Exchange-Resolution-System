import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ARES – Autonomous Returns & Exchange Resolution System",
  description:
    "Enterprise-grade AI-powered returns resolution platform with multi-agent orchestration, real-time processing, and BPMN workflow automation.",
  keywords: ["returns", "AI", "automation", "exchange", "multi-agent"],
  icons: {
    icon: [{ url: "/brand-logo.svg", type: "image/svg+xml" }],
    apple: "/brand-logo.svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body>
        {/* Ambient background orbs */}
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
        {children}
      </body>
    </html>
  );
}
