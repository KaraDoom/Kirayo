import type { Metadata, Viewport } from "next";
import { Epilogue } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const epilogue = Epilogue({ subsets: ["latin", "latin-ext"], display: "swap", variable: "--font-epilogue" });

export const metadata: Metadata = {
  title: { default: "Kirayo: podcast rooms and kitchen studios by the hour", template: "%s | Kirayo" },
  description: "Find podcast rooms and kitchen studios by the hour in Gurugram and South Delhi, and pay the host directly.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#fefdfb" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={epilogue.variable}>
      <body className="flex min-h-svh flex-col">
        <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
