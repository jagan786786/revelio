"use client";

import { useState } from "react";

import { useAdminMutation } from "@/features/admin-shell";
import { adminKeys, adminTools, type ImportReport } from "@/services/fairquote";
import { quotesFromCsv, type CsvResult } from "../lib/csv";

type Batch = Extract<CsvResult, { ok: true }> & { fileName: string };
type Step = { save: boolean; confirmUnusual: boolean };

/** File → check (nothing saved) → save all of them, or none. */
export function useImportQuotes() {
  const [batch, setBatch] = useState<Batch | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);

  const send = useAdminMutation(
    ({ quotes, ...step }: Step & { quotes: Batch["quotes"] }) =>
      adminTools().importQuotes(quotes, step),
    {
      success: ({ saved, rows }) => {
        if (saved) return `Saved ${String(rows.length)} quotes`;
        return rows.every((row) => row.ok)
          ? "Every row is fine. Nothing is saved yet."
          : "Some rows need fixing. Nothing was saved.";
      },
      changes: [adminKeys.quotes],
      onSuccess: setReport,
    },
  );

  const run = (step: Step, quotes = batch?.quotes) => {
    if (quotes) send.mutate({ quotes, ...step });
  };

  const chooseFile = async (file: File) => {
    setReport(null);
    const result = quotesFromCsv(await file.text());
    setBatch(result.ok ? { ...result, fileName: file.name } : null);
    setFileProblem(result.ok ? null : result.problem);
    if (result.ok) run({ save: false, confirmUnusual: false }, result.quotes);
  };

  const problems = report?.rows.flatMap((row, index) =>
    row.ok
      ? []
      : [
          {
            line: batch?.lines[index] ?? index + 2,
            problem: row.problem ?? "",
            unusual: row.unusual,
          },
        ],
  );
  return {
    chooseFile,
    fileProblem,
    fileName: batch?.fileName ?? null,
    count: batch?.quotes.length ?? 0,
    problems: problems ?? [],
    checked: report !== null,
    saved: report?.saved ?? false,
    /** Only amounts that look wrong are left: the admin may say they are right. */
    canConfirm: problems !== undefined && problems.length > 0 && problems.every((p) => p.unusual),
    working: send.isPending,
    save: () => run({ save: true, confirmUnusual: false }),
    saveAnyway: () => run({ save: true, confirmUnusual: true }),
  };
}
