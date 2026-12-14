"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { useCalibra } from "@/lib/storage/store";

export function ToastViewport() {
  const { toasts, dismissToast } = useCalibra();
  const [hoverPaused, setHoverPaused] = useState(false);

  if (toasts.length === 0) return null;

  return (
    <div
      className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      aria-live="polite"
      data-paused={hoverPaused ? "true" : "false"}
    >
      {toasts.map((toast) => {
        const toneClasses =
          toast.tone === "error"
            ? "border-[#DC2626] bg-white text-[#991B1B]"
            : toast.tone === "success"
              ? "border-[#3730A3] bg-white text-[#09090B]"
              : "border-[#E4E4E7] bg-white text-[#09090B]";
        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start justify-between gap-3 border px-3.5 py-2.5 text-sm shadow-sm ${toneClasses}`}
          >
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="no-wrap-control p-0.5 text-[#71717A] hover:text-[#09090B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
