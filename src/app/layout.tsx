import type { Metadata, Viewport } from "next";
import { LanguageProvider } from "@/components/LanguageProvider";
import PwaShell from "@/components/PwaShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "KYR: Know Your Right",
  description:
    "Voice-first legal information assistant for India. Speak in Hindi, Marathi, Tamil, Bengali or English. Information only, not legal advice. Free legal aid: NALSA 15100.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
  },
  openGraph: {
    title: "KYR: Know Your Right",
    description:
      "Voice-first legal information assistant for India. Understand your rights and find free legal aid (NALSA 15100).",
    type: "website",
    locale: "en_IN",
    siteName: "KYR: Know Your Right",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1F3A8A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Sans+Tamil:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__kyrInstallPrompt=null;window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__kyrInstallPrompt=e;window.dispatchEvent(new Event("kyr-install-available"));});window.addEventListener("appinstalled",function(){window.__kyrInstallPrompt=null;});`,
          }}
        />
      </head>
      <body className="min-h-full bg-[#FAFAF9] text-[#0F172A] antialiased selection:bg-[#EEF2FF]">
        <LanguageProvider>
          {children}
          <PwaShell />
        </LanguageProvider>
      </body>
    </html>
  );
}
