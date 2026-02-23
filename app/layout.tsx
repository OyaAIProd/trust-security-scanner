import React from "react"
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Trust - AI-Native Security for Indie Devs",
  description:
    "Free AI security scanner for indie developers. Detect vulnerabilities, exposed API keys, and privacy risks in your websites and GitHub repos in 30 seconds — with AI-powered fix suggestions.",
  generator: "Trust Security",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#00f3ff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "SoftwareApplication",
              name: "Trust Security",
              applicationCategory: "SecurityApplication",
              operatingSystem: "Web",
              offers: {
                "@type": "Offer",
                price: "0",
                priceCurrency: "USD",
              },
              description:
                "Free AI security scanner for indie developers. Detect vulnerabilities, exposed API keys, and privacy risks in your websites and GitHub repos.",
            }),
          }}
        />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
