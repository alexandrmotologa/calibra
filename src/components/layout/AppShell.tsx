"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RotateCcw, Settings } from "lucide-react";
import { useCalibra } from "@/lib/storage/store";
import { SettingsModal } from "./SettingsModal";
import { ToastViewport } from "../shared/ToastViewport";

const NAV_ITEMS = [
  { href: "/", label: "Calibration Desk" },
  { href: "/packets", label: "Evidence Packets" },
  { href: "/calibration", label: "Merit & Lock" },
  { href: "/frameworks", label: "Frameworks & CSV" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    storageMode,
    saving,
    syncError,
    resetDemoWorkspace,
    state,
    workspaceId,
    aiProvider,
    webhookUrl,
  } = useCalibra();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#09090B]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#3730A3] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>
      <header className="no-print sticky top-0 z-30 border-b border-[#E4E4E7] bg-white">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-2">
            <div className="flex items-center gap-4 min-w-0">
              <Link
                href="/"
                className="no-wrap-control font-display text-lg font-bold tracking-tight text-[#09090B]"
              >
                calibra
              </Link>
              <span className="hidden sm:inline-block h-4 w-px bg-[#E4E4E7]" aria-hidden="true" />
              <span className="hidden md:inline-block font-mono-num text-xs text-[#52525B] truncate">
                {state.cycleName}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`no-wrap-control border px-2.5 py-1 font-mono-num text-[11px] ${
                  syncError
                    ? "border-[#DC2626]/40 bg-[#FEF2F2] text-[#B91C1C]"
                    : "border-[#E4E4E7] bg-[#FAFAFA] text-[#52525B]"
                }`}
              >
                {syncError
                  ? "Sync failed"
                  : saving
                    ? "Syncing"
                    : storageMode === "supabase"
                      ? "Supabase"
                      : "Local"}
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="no-wrap-control inline-flex items-center gap-1.5 border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={() => void resetDemoWorkspace()}
                className="no-wrap-control inline-flex items-center gap-1.5 border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Cycle</span>
              </button>
            </div>
          </div>

          <nav
            aria-label="Primary sections"
            className="flex flex-wrap items-center gap-1.5 border-t border-[#E4E4E7] py-1.5"
          >
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`no-wrap-control px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#3730A3] text-white"
                      : "text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main id="main-content" className="flex-1 mx-auto w-full max-w-[1400px] min-w-0 px-4 sm:px-6 py-6">
        {children}
      </main>

      <SettingsModal
        key={`${workspaceId}-${aiProvider}-${webhookUrl}-${settingsOpen ? "1" : "0"}`}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <ToastViewport />
    </div>
  );
}
