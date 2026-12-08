"use client";
import { isCodeTarget, type CodeTarget } from "@studioflow/core";
import { create } from "zustand";

const KEY = "sf-code-target";

/** Output language chosen in the code view; also the default of the export dialog. */
export const useCodeTarget = create<{ target: CodeTarget; setTarget(t: CodeTarget): void }>()((set) => ({
  target: "react-tailwind",
  setTarget(target) {
    try { localStorage.setItem(KEY, target); } catch { /* private mode */ }
    set({ target });
  },
}));

export function loadCodeTarget() {
  try {
    const v = localStorage.getItem(KEY);
    if (isCodeTarget(v)) useCodeTarget.setState({ target: v });
  } catch { /* private mode */ }
}
