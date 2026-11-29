import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KYR — Know your rights, in your own voice",
  description:
    "Speak your legal problem in Hindi, Marathi, Tamil, Bengali or English. Information only, not legal advice. Free legal aid: NALSA 15100.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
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
          href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;500;600;700&family=Source+Serif+4:wght@500;600;700&display=swap"
        />
      </head>
      <body className="min-h-screen bg-[#FBFAF7] text-[#1B1A17] antialiased selection:bg-[#E8EDF9]">
        {children}
      </body>
    </html>
  );
}
