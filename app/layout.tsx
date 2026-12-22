import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/instrument-sans";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Signboard } from "./_ui/chrome";

export const metadata: Metadata = {
  title: { default: "PERMIT — switching off one light bulb, properly", template: "%s — PERMIT" },
  description:
    "A fictional government department that switches off one virtual light bulb through twelve genuine Inngest procedures.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f2e9d5" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to the counter
        </a>
        <Signboard />
        <main id="main">{children}</main>
        <footer className="footer">
          <p>All lamps are virtual. No department here is real.</p>
          <p>
            <a href="https://github.com/ometere123/permit">Source</a>
            <span aria-hidden="true"> · </span>
            Runs on Inngest, Vercel and Cloudflare free tiers.
          </p>
        </footer>
      </body>
    </html>
  );
}
