import type { ReactNode } from "react";

export const metadata = { title: "PERMIT — The Department of Illumination" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
