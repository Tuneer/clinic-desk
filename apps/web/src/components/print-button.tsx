"use client";

import { IconPrinter } from "@/components/icons";

export function PrintButton({ label = "Print / PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn-secondary">
      <IconPrinter className="size-3.5" />
      {label}
    </button>
  );
}
