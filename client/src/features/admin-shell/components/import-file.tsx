"use client";

import { FileSpreadsheet } from "lucide-react";
import { useId } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useImportFile, type ImportOptions } from "../hooks/use-import-file";

type Props<Row> = ImportOptions<Row> & {
  columns: readonly string[];
  /** The API takes this many rows at once. */
  max: number;
  hint: string;
};

/** Many rows at once from a spreadsheet: checked first, then all saved or none. */
export function ImportFile<Row>({ columns, max, hint, ...options }: Props<Row>) {
  const state = useImportFile(options);
  const inputId = useId();
  const { noun } = options;
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(`${columns.join(",")}\n`)}`;
  return (
    <SectionCard
      icon={FileSpreadsheet}
      title={`Upload many ${noun}`}
      description={`One row each, up to ${String(max)}, saved from Excel or Google Sheets as CSV.`}
      aside={
        <Button asChild size="sm" variant="outline">
          <a href={template} download={`fairquote-${noun}.csv`}>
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
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {state.fileProblem && (
          <p role="alert" className="text-sm text-destructive">
            {state.fileProblem}
          </p>
        )}
        {state.fileName && <Result state={state} />}
      </div>
    </SectionCard>
  );
}

function Result({ state }: { state: ReturnType<typeof useImportFile> }) {
  const { noun, fileName, count, problems, checked, saved, working, canConfirm } = state;
  const all = `${String(count)} ${noun}`;
  if (working) return <p className="text-sm text-muted-foreground">Checking {fileName}…</p>;
  if (!checked) return null;
  if (saved) return <p className="text-sm text-success">Saved all {all}.</p>;
  if (problems.length === 0) {
    return (
      <div className="space-y-3 text-sm">
        <p>All {all} are fine. Nothing is saved yet.</p>
        <Button size="sm" onClick={state.save}>
          Save {all}
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm">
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
          They are right, save {all}
        </Button>
      ) : (
        <p className="text-muted-foreground">Fix the file, then choose it again.</p>
      )}
    </div>
  );
}
