import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SİSTEM İŞLETME PORTALI | Balıkesir",
  description: "Balıkesir Sistem İşletme Operasyon Takip Portalı",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
