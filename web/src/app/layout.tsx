import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Plus_Jakarta_Sans } from "next/font/google";
import { StudioShell } from "@/components/StudioShell";
import { StudioProvider } from "@/context/StudioContext";
import "./globals.css";

const sans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const display = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  adjustFontFallback: false,
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://attention-ai-pro.onrender.com";
const DESCRIPTION =
  "Free AI attention, gaze, head pose and fatigue analysis from a selfie or live camera. Your pictures are never saved.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "AttentionAI Pro",
  description: DESCRIPTION,
  applicationName: "AttentionAI Pro",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
    apple: "/icon-192.png",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "AttentionAI Pro",
    title: "AttentionAI Pro — how focused are you?",
    description: DESCRIPTION,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "AttentionAI Pro" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AttentionAI Pro — how focused are you?",
    description: DESCRIPTION,
    images: ["/og.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4f6fb",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <body>
        <StudioProvider>
          <StudioShell>{children}</StudioShell>
        </StudioProvider>
      </body>
    </html>
  );
}
