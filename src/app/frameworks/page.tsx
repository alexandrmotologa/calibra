"use client";

import React, { useState } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { useCalibra } from "@/lib/storage/store";
import {
  BiasCategory,
  BiasLexiconRule,
  CalibrationPolicy,
  COMPETENCY_NAMES,
  CompetencyLadder,
  RoleLevel,
} from "@/lib/storage/types";
import { buildMeritPayrollCsv } from "@/lib/domain/export-builder";
import { downloadTextFile } from "@/lib/utils/download";

function PolicyRulesForm({
  policy,
  onSave,
  onError,
}: {
  policy: CalibrationPolicy;
  onSave: (nextPolicy: CalibrationPolicy) => void;
  onError: (msg: string) => void;
}) {
  const [distDraft, setDistDraft] = useState<[number, number, number, number]>(
    policy.targetDistribution
  );
  const [zThreshold, setZThreshold] = useState<number>(policy.zScoreThreshold);
  const [minSample, setMinSample] = useState<number>(policy.minTeamSampleSize);
  const [minDensity, setMinDensity] = useState<number>(policy.minSpecificityDensity);

  const distSum = distDraft.reduce((acc, v) => acc + v, 0);
  const distValid = Math.abs(distSum - 100) < 0.05;

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!distValid) {
      onError("Target rating percentages must sum to 100%.");
      return;
    }
    onSave({
      ...policy,
      targetDistribution: distDraft,
      zScoreThreshold: zThreshold,
      minTeamSampleSize: minSample,
      minSpecificityDensity: minDensity,
    });
  };

  return (
    <form onSubmit={handleSavePolicy} className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {(["1 Below", "2 Meets", "3 Exceeds", "4 Redefines"] as const).map(
          (label, idx) => (
            <div key={label}>
              <label
                htmlFor={`dist-tier-${idx}`}
                className="block text-[11px] font-medium text-[#52525B]"
              >
                {label} (%)
              </label>
              <input
                id={`dist-tier-${idx}`}
                type="number"
                min={0}
                max={100}
                value={distDraft[idx]}
                onChange={(e) => {
                  const next = [...distDraft] as [number, number, number, number];
                  next[idx] = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  setDistDraft(next);
                }}
                className="mt-1 w-full border border-[#E4E4E7] bg-white px-2.5 py-1.5 font-mono-num text-sm text-[#09090B]"
              />
            </div>
          )
        )}
      </div>

      <div
        className={`font-mono-num text-xs ${
          distValid ? "text-[#047857]" : "text-[#DC2626]"
        }`}
      >
        Distribution sum: {distSum.toFixed(1)}% (must equal 100%)
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label
            htmlFor="policy-z-threshold"
            className="block text-[11px] font-medium text-[#52525B]"
          >
            Z-Score Skew |z|
          </label>
          <input
            id="policy-z-threshold"
            type="number"
            min={0.5}
            max={3.5}
            step={0.05}
            value={zThreshold}
            onChange={(e) => setZThreshold(Number(e.target.value) || 1.25)}
            className="mt-1 w-full border border-[#E4E4E7] bg-white px-2.5 py-1.5 font-mono-num text-sm text-[#09090B]"
          />
        </div>
        <div>
          <label
            htmlFor="policy-min-sample"
            className="block text-[11px] font-medium text-[#52525B]"
          >
            Min Team n
          </label>
          <input
            id="policy-min-sample"
            type="number"
            min={2}
            max={20}
            value={minSample}
            onChange={(e) => setMinSample(Number(e.target.value) || 3)}
            className="mt-1 w-full border border-[#E4E4E7] bg-white px-2.5 py-1.5 font-mono-num text-sm text-[#09090B]"
          />
        </div>
        <div>
          <label
            htmlFor="policy-min-density"
            className="block text-[11px] font-medium text-[#52525B]"
          >
            Min Specificity %
          </label>
          <input
            id="policy-min-density"
            type="number"
            min={30}
            max={100}
            value={minDensity}
            onChange={(e) => setMinDensity(Number(e.target.value) || 70)}
            className="mt-1 w-full border border-[#E4E4E7] bg-white px-2.5 py-1.5 font-mono-num text-sm text-[#09090B]"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={!distValid}
        className="no-wrap-control bg-[#3730A3] px-4 py-2 text-xs font-medium text-white hover:bg-[#312E81] disabled:bg-[#D4D4D8] disabled:text-[#71717A]"
      >
        Save Policy Rules
      </button>
    </form>
  );
}

export default function FrameworksAndExportsPage() {
  const {
    state,
    hydrated,
    meritSummary,
    updatePolicy,
    updateLadders,
    updateBiasLexicon,
    pushToast,
  } = useCalibra();

  const [selectedLevel, setSelectedLevel] = useState<RoleLevel>("L5");
  const [newPhrase, setNewPhrase] = useState("");
  const [newCategory, setNewCategory] = useState<BiasCategory>("TRAIT_LABEL");
  const [newHint, setNewHint] = useState("");

  const activeLadder =
    state.ladders.find((l) => l.level === selectedLevel) ?? state.ladders[0];

  const handleUpdateLadderExpectation = (
    comp: (typeof COMPETENCY_NAMES)[number],
    value: string
  ) => {
    const nextLadders: CompetencyLadder[] = state.ladders.map((l) =>
      l.level === activeLadder.level
        ? {
            ...l,
            expectations: {
              ...l.expectations,
              [comp]: value,
            },
          }
        : l
    );
    updateLadders(nextLadders);
  };

  const handleAddLexiconRule = (e: React.FormEvent) => {
    e.preventDefault();
    const phrase = newPhrase.trim();
    if (phrase.length < 2) {
      pushToast("error", "Enter a phrase of at least 2 characters.");
      return;
    }
    const rule: BiasLexiconRule = {
      id: `lex-${Date.now()}`,
      phrase,
      category: newCategory,
      severity: "high",
      requiresDateOrIncident: newCategory === "ABSOLUTE_GENERALIZATION",
      replacementHint:
        newHint.trim() || "Replace with a dated delivery log or 360 peer quote.",
    };
    updateBiasLexicon([rule, ...state.biasLexicon]);
    setNewPhrase("");
    setNewHint("");
  };

  const handleExportPayrollCsv = () => {
    const csv = buildMeritPayrollCsv({
      cycleName: state.cycleName,
      employees: state.employees,
      managers: state.managers,
      merit: meritSummary,
    });
    downloadTextFile(
      "calibra-merit-payroll-export.csv",
      csv,
      "text/csv;charset=utf-8"
    );
    pushToast(
      "success",
      `Exported ${meritSummary.allocations.length} payroll rows with CSV formula escaping.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & RFC-4180 Payroll Export Bar */}
      <section className="border border-[#E4E4E7] bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#09090B]">
            Competency Ladders, Bias Lexicon &amp; CSV Export
          </h1>
        </div>
        <button
          type="button"
          onClick={handleExportPayrollCsv}
          className="no-wrap-control inline-flex items-center gap-1.5 bg-[#3730A3] px-4 py-2 text-xs font-medium text-white hover:bg-[#312E81]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Export Merit Payroll CSV</span>
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Target Distribution & Gate Policy */}
        <section className="lg:col-span-5 border border-[#E4E4E7] bg-white p-4 sm:p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#09090B] border-b border-[#E4E4E7] pb-2.5">
            Calibration Distribution &amp; Gate Rules
          </h2>
          <PolicyRulesForm
            key={`${hydrated ? "1" : "0"}-${state.policy.targetDistribution.join("-")}-${state.policy.zScoreThreshold}-${state.policy.minTeamSampleSize}-${state.policy.minSpecificityDensity}`}
            policy={state.policy}
            onSave={(nextPolicy) => {
              updatePolicy(
                nextPolicy,
                "Saved calibration distribution targets and gate thresholds."
              );
              pushToast("success", "Calibration policy updated.");
            }}
            onError={(msg) => pushToast("error", msg)}
          />
        </section>

        {/* Competency Ladders (L3 -> L6) */}
        <section className="lg:col-span-7 border border-[#E4E4E7] bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] pb-2.5">
            <h2 className="text-base font-semibold text-[#09090B]">
              Role Competency Ladders
            </h2>
            <div className="flex items-center gap-1">
              {state.ladders.map((ladder) => (
                <button
                  key={ladder.level}
                  type="button"
                  onClick={() => setSelectedLevel(ladder.level)}
                  className={`no-wrap-control border px-2.5 py-1 font-mono-num text-xs font-medium ${
                    selectedLevel === ladder.level
                      ? "border-[#3730A3] bg-[#3730A3] text-white"
                      : "border-[#E4E4E7] bg-white text-[#09090B] hover:bg-[#F4F4F5]"
                  }`}
                >
                  {ladder.level}
                </button>
              ))}
            </div>
          </div>

          {activeLadder && (
            <div className="space-y-3">
              <div className="text-xs font-mono-num text-[#52525B]">
                {activeLadder.level} · {activeLadder.title}
              </div>
              {COMPETENCY_NAMES.map((comp) => (
                <div key={comp}>
                  <label
                    htmlFor={`ladder-${activeLadder.level}-${comp}`}
                    className="block text-xs font-medium text-[#09090B]"
                  >
                    {comp}
                  </label>
                  <input
                    id={`ladder-${activeLadder.level}-${comp}`}
                    type="text"
                    value={activeLadder.expectations[comp]}
                    onChange={(e) => handleUpdateLadderExpectation(comp, e.target.value)}
                    className="mt-1 w-full border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1.5 text-sm text-[#09090B]"
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bias Lexicon Manager */}
      <section className="border border-[#E4E4E7] bg-white p-4 sm:p-5 space-y-4 min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] pb-2.5">
          <h2 className="text-base font-semibold text-[#09090B]">
            Deterministic Anti-Bias Lexicon ({state.biasLexicon.length} rules)
          </h2>
        </div>

        <form onSubmit={handleAddLexiconRule} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label htmlFor="lex-phrase" className="block text-xs font-medium text-[#52525B]">
              Flagged Phrase
            </label>
            <input
              id="lex-phrase"
              type="text"
              value={newPhrase}
              onChange={(e) => setNewPhrase(e.target.value)}
              placeholder="e.g. difficult to work with"
              className="mt-1 w-full border border-[#E4E4E7] bg-white px-3 py-1.5 text-sm text-[#09090B]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="lex-category" className="block text-xs font-medium text-[#52525B]">
              Category
            </label>
            <select
              id="lex-category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as BiasCategory)}
              className="mt-1 w-full border border-[#E4E4E7] bg-white px-3 py-1.5 text-sm text-[#09090B]"
            >
              <option value="TRAIT_LABEL">TRAIT_LABEL</option>
              <option value="ABSOLUTE_GENERALIZATION">ABSOLUTE_GENERALIZATION</option>
              <option value="VAGUENESS_PHRASE">VAGUENESS_PHRASE</option>
            </select>
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="lex-hint" className="block text-xs font-medium text-[#52525B]">
              Observable Rewrite Prompt
            </label>
            <input
              id="lex-hint"
              type="text"
              value={newHint}
              onChange={(e) => setNewHint(e.target.value)}
              placeholder="Cite dated PR or 360 alignment example."
              className="mt-1 w-full border border-[#E4E4E7] bg-white px-3 py-1.5 text-sm text-[#09090B]"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="no-wrap-control w-full inline-flex items-center justify-center gap-1.5 bg-[#3730A3] px-3 py-2 text-xs font-medium text-white hover:bg-[#312E81]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Rule</span>
            </button>
          </div>
        </form>

        <div className="overflow-x-auto border-t border-[#E4E4E7]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[#52525B]">
                <th className="py-2 px-3">Phrase</th>
                <th className="py-2 px-3">Category</th>
                <th className="py-2 px-3">Incident Exemption</th>
                <th className="py-2 px-3">Rewrite Guidance</th>
                <th className="py-2 px-3 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {state.biasLexicon.map((rule) => (
                <tr key={rule.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-2 px-3 font-mono-num font-medium text-[#DC2626]">
                    {rule.phrase}
                  </td>
                  <td className="py-2 px-3 font-mono-num text-[#52525B]">
                    {rule.category}
                  </td>
                  <td className="py-2 px-3 font-mono-num text-[#52525B]">
                    {rule.requiresDateOrIncident ? "Yes (ID/date)" : "No"}
                  </td>
                  <td className="py-2 px-3 text-[#27272A]">{rule.replacementHint}</td>
                  <td className="py-2 px-3 text-right">
                    <button
                      type="button"
                      aria-label={`Remove ${rule.phrase}`}
                      onClick={() =>
                        updateBiasLexicon(
                          state.biasLexicon.filter((r) => r.id !== rule.id)
                        )
                      }
                      className="no-wrap-control border border-[#E4E4E7] p-1 text-[#71717A] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
