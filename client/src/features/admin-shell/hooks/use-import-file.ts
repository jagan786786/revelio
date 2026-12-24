"use client";

import { useState } from "react";

import type { ImportReport, ImportStep } from "@/services/fairquote";
import { useAdminMutation } from "./use-admin-mutation";

export type ParsedFile<Row> =
  | { ok: true; rows: Row[]; /** Line in the file, for messages. */ lines: number[] }
  | { ok: false; problem: string };

export type ImportOptions<Row> = {
  /** Several of them: "quotes", "cars". */
  noun: string;
  parse: (text: string) => ParsedFile<Row>;
  send: (rows: Row[], step: ImportStep) => Promise<ImportReport>;
  /** The lists that grow. */
  changes: readonly (readonly unknown[])[];
  onSaved?: () => void;
};

/** File → check (nothing saved) → save all of the rows, or none. */
export function useImportFile<Row>({ noun, parse, send, changes, onSaved }: ImportOptions<Row>) {
  const [batch, setBatch] = useState<{ rows: Row[]; lines: number[]; fileName: string } | null>(
    null,
  );
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);

  const request = useAdminMutation(
    ({ rows, step }: { rows: Row[]; step: ImportStep }) => send(rows, step),
    {
      success: ({ saved, rows }) => {
        if (saved) return `Saved ${String(rows.length)} ${noun}`;
        return rows.every((row) => row.ok)
          ? "Every row is fine. Nothing is saved yet."
          : "Some rows need a look. Nothing was saved.";
      },
      changes,
      onSuccess: (result) => {
        setReport(result);
        if (result.saved) onSaved?.();
      },
    },
  );
  const run = (step: ImportStep, rows = batch?.rows) => {
    if (rows) request.mutate({ rows, step });
  };

  const chooseFile = async (file: File) => {
    setReport(null);
    const result = parse(await file.text());
    setBatch(result.ok ? { rows: result.rows, lines: result.lines, fileName: file.name } : null);
    setFileProblem(result.ok ? null : result.problem);
    if (result.ok) run({ save: false, confirmUnusual: false }, result.rows);
  };

  const problems =
    report?.rows.flatMap((row, index) =>
      row.ok
        ? []
        : [
            {
              line: batch?.lines[index] ?? index + 2,
              problem: row.problem ?? "",
              unusual: row.unusual,
            },
          ],
    ) ?? [];
  return {
    noun,
    chooseFile,
    fileProblem,
    fileName: batch?.fileName ?? null,
    count: batch?.rows.length ?? 0,
    problems,
    checked: report !== null,
    saved: report?.saved ?? false,
    /** Only things that look wrong are left: the admin may say they are right. */
    canConfirm: problems.length > 0 && problems.every((problem) => problem.unusual),
    working: request.isPending,
    save: () => run({ save: true, confirmUnusual: false }),
    // Yes to exactly the warnings on screen: a row that is odd for another reason by now asks
    // again, and nothing of the file is saved meanwhile.
    saveAnyway: () =>
      run({
        save: true,
        confirmUnusual: true,
        approvals: report?.rows.map((row) => row.approval ?? null),
      }),
  };
}
