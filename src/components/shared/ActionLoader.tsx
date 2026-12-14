"use client";

import React from "react";
import { Loader2 } from "lucide-react";

export function ActionLoader({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-[#3730A3] no-wrap-control">
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
