export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_EVIDENCE_CHARS = 25_000;

export interface ParsedEvidenceEntry {
  date: string;
  sourceLabel: string;
  author: string;
  quote: string;
}

export interface IntakeParseResult {
  format: "csv" | "json" | "text";
  entries: ParsedEvidenceEntry[];
  normalizedEvidenceText: string;
  truncated: boolean;
}

function parseRfc4180Csv(raw: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\r" && next === "\n") {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function formatEntriesAsText(entries: ParsedEvidenceEntry[]): string {
  return entries
    .map(
      (e) =>
        `[${e.date || "2026-Q4"}] [${e.sourceLabel || "LOG"}] (${e.author || "Peer"}) ${e.quote}`
    )
    .join("\n");
}

function truncateEvidence(raw: string): { text: string; truncated: boolean } {
  if (raw.length <= MAX_EVIDENCE_CHARS) {
    return { text: raw, truncated: false };
  }
  return {
    text: raw.slice(0, MAX_EVIDENCE_CHARS),
    truncated: true,
  };
}

export function parseEvidenceUpload(params: {
  fileName: string;
  content: string;
  byteLength?: number;
}): IntakeParseResult {
  const { fileName, content, byteLength } = params;
  if (typeof byteLength === "number" && byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("Upload exceeds the 4 MB maximum file size.");
  }
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error("Uploaded file is empty.");
  }

  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith(".json") || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : typeof parsed === "object" && parsed !== null && Array.isArray((parsed as { entries?: unknown[] }).entries)
          ? (parsed as { entries: unknown[] }).entries
          : [];
      const entries: ParsedEvidenceEntry[] = list
        .map((item) => {
          if (typeof item !== "object" || item === null) return null;
          const rec = item as Record<string, unknown>;
          const quote = String(rec.quote ?? rec.note ?? rec.text ?? rec.summary ?? "").trim();
          if (!quote) return null;
          return {
            date: String(rec.date ?? rec.timestamp ?? "2026-10-01").slice(0, 32),
            sourceLabel: String(rec.source ?? rec.sourceLabel ?? rec.ticket ?? "PEER-360").slice(0, 48),
            author: String(rec.author ?? rec.reviewer ?? "Peer").slice(0, 64),
            quote,
          };
        })
        .filter((x): x is ParsedEvidenceEntry => x !== null);

      const formatted = entries.length > 0 ? formatEntriesAsText(entries) : trimmed;
      const { text, truncated } = truncateEvidence(formatted);
      return { format: "json", entries, normalizedEvidenceText: text, truncated };
    } catch {
      // Fall through to plain text if invalid JSON
    }
  }

  if (lowerName.endsWith(".csv")) {
    const rows = parseRfc4180Csv(trimmed);
    if (rows.length >= 2) {
      const headers = rows[0].map((h) => h.toLowerCase());
      const dateIdx = headers.findIndex((h) => h.includes("date") || h.includes("quarter"));
      const sourceIdx = headers.findIndex((h) => h.includes("source") || h.includes("ticket") || h.includes("id"));
      const authorIdx = headers.findIndex((h) => h.includes("author") || h.includes("peer") || h.includes("reviewer"));
      const quoteIdx = headers.findIndex(
        (h) => h.includes("quote") || h.includes("note") || h.includes("evidence") || h.includes("text") || h.includes("feedback")
      );

      const entries: ParsedEvidenceEntry[] = rows.slice(1).map((row) => ({
        date: (dateIdx >= 0 ? row[dateIdx] : "") || "2026-10-01",
        sourceLabel: (sourceIdx >= 0 ? row[sourceIdx] : "") || "DELIVERY-CSV",
        author: (authorIdx >= 0 ? row[authorIdx] : "") || "Contributor",
        quote: (quoteIdx >= 0 ? row[quoteIdx] : row.join(" | ")).trim(),
      })).filter((e) => e.quote.length > 0);

      const formatted = entries.length > 0 ? formatEntriesAsText(entries) : trimmed;
      const { text, truncated } = truncateEvidence(formatted);
      return { format: "csv", entries, normalizedEvidenceText: text, truncated };
    }
  }

  // Plain TXT / MD
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 12);

  const entries: ParsedEvidenceEntry[] = lines.map((line) => {
    const dateMatch = line.match(/\b(20\d{2}-\d{2}-\d{2}|Q[1-4]\s*20\d{2})\b/i);
    const idMatch = line.match(/\b((?:PR|INC|JIRA|ENG|PEER)-\d+|PEER-360)\b/i);
    return {
      date: dateMatch?.[1] ?? "2026-10-01",
      sourceLabel: idMatch?.[1] ?? "LOG-NOTE",
      author: "Cycle Source",
      quote: line,
    };
  });

  const { text, truncated } = truncateEvidence(trimmed);
  return { format: "text", entries, normalizedEvidenceText: text, truncated };
}
