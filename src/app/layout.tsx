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
        {process.env.SMS_PROVIDER === "private-test" && (
          <aside aria-label="Test site" className="container-page bg-warn-soft py-2 text-sm font-semibold text-warn-ink">
            Test site. Nothing here is real, so don&apos;t enter real details.
          </aside>
        )}
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
