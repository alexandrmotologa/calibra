"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { useEscapeClose } from "@/lib/hooks/useEscapeClose";
import { useCalibra } from "@/lib/storage/store";

export function SettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { aiApiKey, aiProvider, webhookUrl, setAiConfig, workspaceId, storageMode } =
    useCalibra();

  const [provider, setProvider] = useState(aiProvider);
  const [apiKey, setApiKey] = useState(aiApiKey);
  const [hookUrl, setHookUrl] = useState(webhookUrl);

  useEscapeClose(open, onClose);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setAiConfig({ provider, apiKey: apiKey.trim(), webhookUrl: hookUrl.trim() });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg border border-[#E4E4E7] bg-white p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
          <h2 id="settings-modal-title" className="text-lg font-semibold text-[#09090B]">
            Workspace Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="no-wrap-control border border-[#E4E4E7] p-1.5 text-[#52525B] hover:text-[#09090B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div className="border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs font-mono-num text-[#52525B] flex flex-wrap justify-between gap-2">
            <span>Workspace: {workspaceId}</span>
            <span>Persistence: {storageMode}</span>
          </div>

          <div>
            <label
              htmlFor="settings-ai-provider"
              className="block text-xs font-medium text-[#09090B]"
            >
              Evidence Compiler Engine
            </label>
            <select
              id="settings-ai-provider"
              value={provider}
              onChange={(e) =>
                setProvider(
                  e.target.value as
                    | "auto"
                    | "gemini"
                    | "openai"
                    | "anthropic"
                    | "deterministic"
                )
              }
              className="mt-1.5 w-full border border-[#E4E4E7] bg-white px-3 py-2 text-sm text-[#09090B]"
            >
              <option value="auto">Auto (Server Key or BYOK, Deterministic Fallback)</option>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="deterministic">Deterministic NLP Only (Offline)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-ai-key"
              className="block text-xs font-medium text-[#09090B]"
            >
              Optional BYOK API Key (stored in browser localStorage)
            </label>
            <input
              id="settings-ai-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIza... or sk-..."
              className="mt-1.5 w-full border border-[#E4E4E7] bg-white px-3 py-2 font-mono-num text-sm text-[#09090B]"
            />
          </div>

          <div>
            <label
              htmlFor="settings-webhook-url"
              className="block text-xs font-medium text-[#09090B]"
            >
              Committee Outbox Webhook URL (HTTPS public endpoint)
            </label>
            <input
              id="settings-webhook-url"
              type="url"
              value={hookUrl}
              onChange={(e) => setHookUrl(e.target.value)}
              placeholder="https://hooks.slack.com/services/..."
              className="mt-1.5 w-full border border-[#E4E4E7] bg-white px-3 py-2 font-mono-num text-sm text-[#09090B]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E4E4E7] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="no-wrap-control border border-[#E4E4E7] bg-white px-3.5 py-2 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="no-wrap-control bg-[#3730A3] px-4 py-2 text-xs font-medium text-white hover:bg-[#312E81]"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
