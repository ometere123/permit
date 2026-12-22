"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { setSound, soundOn } from "./sound";

/** Re-reads a browser preference when the page changes or it is edited. */
const subscribe = (changed: () => void) => {
  window.addEventListener("storage", changed);
  window.addEventListener("permit:preference", changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener("permit:preference", changed);
  };
};

/** The signboard over every counter. */
export function Signboard() {
  const path = usePathname();
  const desk = useSyncExternalStore(subscribe, () => window.localStorage.getItem("permit:desk"), () => null);
  const sound = useSyncExternalStore(subscribe, soundOn, () => false);

  const link = (href: string, label: string, match: string) => (
    <Link href={href} aria-current={path.startsWith(match) ? "page" : undefined}>
      {label}
    </Link>
  );

  return (
    <header className="signboard">
      <Link href="/" className="wordmark">
        <span className="crest" aria-hidden="true">
          <svg viewBox="0 0 40 40">
            <path d="M12 2h16l10 10v16L28 38H12L2 28V12Z" />
            <path d="M20 9c-5 0-8.500 3.800-8.500 8.500 0 3.700 2.500 5.500 3.800 8h9.400c1.300-2.500 3.800-4.300 3.800-8C28.500 12.800 25 9 20 9Zm-4.500 19h9M17 31.500h6" />
          </svg>
        </span>
        <span>
          <strong>PERMIT</strong>
          <small>Department of Illumination</small>
        </span>
      </Link>
      <nav aria-label="Department">
        {desk ? link(`/desk/${desk}`, "My desk", "/desk") : null}
        {desk ? link(`/control/${desk}`, "Stress desk", "/control") : null}
        {link("/exhibits", "Exhibits", "/exhibits")}
        {link("/guide", "Guide", "/guide")}
        <button
          type="button"
          className="sound"
          aria-pressed={sound}
          onClick={() => setSound(!sound)}
        >
          Stamp sound {sound ? "on" : "off"}
        </button>
      </nav>
    </header>
  );
}
