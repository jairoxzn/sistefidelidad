import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "LoyaltyHub · Fidelización de clientes para tu negocio", template: "%s · LoyaltyHub" },
  description: "Programas de puntos, visitas y recompensas con tarjeta digital y QR para cualquier negocio.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F5F5F7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={inter.variable} data-scroll-behavior="smooth">
      <body className="font-sans">
        {children}
        <Toaster richColors position="top-center" toastOptions={{ style: { borderRadius: 16 } }} />
      </body>
    </html>
  );
}
