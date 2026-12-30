import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { headers } from "next/headers";
import type * as React from "react";

import { CameraScene, OrbitController } from "@/components/3d";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";

import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "VORKSY — Multi-Service Freelancing Marketplace",
    template: "%s | VORKSY",
  },
  description:
    "Verified multi-service freelancing marketplace with milestone escrow, controlled contact visibility, and role-based workflows.",
  icons: {
    shortcut: "/favicon.ico",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headerStore = await headers();
  const nonce = headerStore.get("x-nonce") ?? undefined;

  return (
    <html
      lang="en"
      data-csp-nonce={nonce ? "active" : "none"}
      className={`${plusJakarta.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-spatial-navy font-sans text-spatial-text antialiased">
        <OrbitController>
          <CameraScene />
          <TooltipProvider>
            {children}
            <Toaster />
          </TooltipProvider>
        </OrbitController>
      </body>
    </html>
  );
}
