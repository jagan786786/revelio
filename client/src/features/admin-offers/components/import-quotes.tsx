"use client";

import { FileSpreadsheet } from "lucide-react";
import { useId } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useImportQuotes } from "../hooks/use-import-quotes";
import { CSV_TEMPLATE } from "../lib/csv";

const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(CSV_TEMPLATE)}`;

/** Many quotes at once from a spreadsheet: checked first, then all saved or none. */
export function ImportQuotes() {
  const state = useImportQuotes();
  const inputId = useId();
  return (
    <SectionCard
      icon={FileSpreadsheet}
      title="Upload many quotes"
      description="One row per quote, up to 100, saved from Excel or Google Sheets as CSV."
      aside={
        <Button asChild size="sm" variant="outline">
          <a href={templateHref} download="fairquote-quotes.csv">
            Get the template
          </a>
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="max-w-md space-y-1.5">
          <label htmlFor={inputId} className="text-sm font-medium">
            CSV file
          </label>
          <Input
            id={inputId}
            type="file"
            accept=".csv,text/csv"
            disabled={state.working}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = ""; // so the same file can be chosen again after fixing it
              if (file) void state.chooseFile(file);
            }}
          />
          <p className="text-xs text-muted-foreground">
            Amounts in rupees. Showroom and car ids are on the Showrooms and cars page.
          </p>
        </div>
        {state.fileProblem && (
          <p role="alert" className="text-sm text-destructive">
            {state.fileProblem}
          </p>
        )}
        {state.fileName && <ImportResult state={state} />}
      </div>
    </SectionCard>
  );
}

function ImportResult({ state }: { state: ReturnType<typeof useImportQuotes> }) {
  const { fileName, count, problems, checked, saved, working, canConfirm } = state;
  if (working) return <p className="text-sm text-muted-foreground">Checking {fileName}…</p>;
  if (!checked) return null;
  if (saved) return <p className="text-sm text-success">Saved all {count} quotes.</p>;
  return (
    <div className="space-y-3 text-sm">
      {problems.length === 0 ? (
        <>
          <p>All {count} quotes are fine. Nothing is saved yet.</p>
          <Button size="sm" onClick={state.save}>
            Save {count} quotes
          </Button>
        </>
      ) : (
        <>
          <p>
            {problems.length} of {count} rows need a look. Nothing was saved.
          </p>
          <ul className="space-y-1.5">
            {problems.map(({ line, problem }) => (
              <li key={line}>
                <span className="font-medium">Line {line}:</span> {problem}
              </li>
            ))}
          </ul>
          {canConfirm ? (
            <Button size="sm" variant="outline" onClick={state.saveAnyway}>
              The amounts are right, save {count} quotes
            </Button>
          ) : (
            <p className="text-muted-foreground">Fix the file, then choose it again.</p>
          )}
        </>
      )}
    </div>
  );
}
