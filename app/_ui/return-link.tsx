"use client";

import Link from "next/link";
import { useDesk } from "./use-desk";

/** For a citizen who has been here before. */
export function ReturnLink() {
  const desk = useDesk();
  if (!desk) return null;
  return (
    <p>
      <Link href={`/desk/${desk}`}>Return to your desk</Link>: your lamp and cases are where you left them.
    </p>
  );
}
