import type { Metadata } from "next";
import { AnimatedBackdrop } from "@/components/AnimatedBackdrop";
import { StudioShell } from "@/components/StudioShell";
import { StudioProvider } from "@/context/StudioContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "AttentionAI Pro — 3D Multimodal Computer Vision Studio",
  description:
    "Multi-page Next.js + React Computer Vision Studio powered by MediaPipe, YOLOv8, TensorFlow Grad-CAM, and FastAPI WebSockets.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased selection:bg-sky-500/30 selection:text-sky-100">
        <AnimatedBackdrop />
        <StudioProvider>
          <StudioShell>{children}</StudioShell>
        </StudioProvider>
      </body>
    </html>
  );
}
