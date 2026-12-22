"use client";

import { useSyncExternalStore } from "react";

const subscribe = (changed: () => void) => {
  window.addEventListener("permit:preference", changed);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener("permit:preference", changed);
    window.removeEventListener("storage", changed);
  };
};

/** The desk this browser opened last, if it has one. Null while rendering on the server. */
export const useDesk = () => useSyncExternalStore(subscribe, () => window.localStorage.getItem("permit:desk"), () => null);
