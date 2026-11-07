"use client";

import { FileCheck2, FileUp, LockKeyhole, Upload } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";

import { InfoNote } from "@/components/shared/info-note";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ProcessingSteps } from "./processing-steps";

const ACCEPTED_TYPES = "image/*,.pdf,application/pdf";

type QuoteUploadProps = {
  processing: boolean;
  onFile: (file: File) => void;
  onUseSample: () => void;
};

export function QuoteUpload({ processing, onFile, onUseSample }: QuoteUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !processing) onFile(file);
  };

  return (
    <section className="mx-auto max-w-3xl">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "rounded-2xl border-2 border-dashed bg-card px-5 py-12 text-center transition-colors sm:px-10 sm:py-16",
          dragging ? "border-primary bg-accent/40" : "border-primary/30",
        )}
      >
        {processing ? (
          <ProcessingSteps />
        ) : (
          <>
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-accent text-primary">
              <FileUp className="size-7" aria-hidden />
            </span>
            <h2 className="mt-5 text-xl font-bold">Drop your dealer quote here</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
              A proforma photo or PDF. We’ll pull out each line so you can check it before we
              compare.
            </p>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_TYPES}
              className="sr-only"
              aria-label="Choose a dealer quote photo or PDF"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onFile(file);
                event.target.value = "";
              }}
            />
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Button size="lg" className="h-11" onClick={() => inputRef.current?.click()}>
                <Upload />
                Choose a photo or PDF
              </Button>
              <Button size="lg" variant="outline" className="h-11" onClick={onUseSample}>
                <FileCheck2 />
                Try a sample quote
              </Button>
            </div>
          </>
        )}
      </div>
      <InfoNote icon={LockKeyhole} tone="success" className="mt-4">
        Your name and phone number are hidden during review. In this demo, files are never sent to a
        dealer or stored.
      </InfoNote>
    </section>
  );
}
