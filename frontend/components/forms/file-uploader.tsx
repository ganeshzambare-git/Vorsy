"use client";

import * as React from "react";
import { FileUp, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface FileUploaderProps {
  accept?: string;
  maxSizeBytes?: number;
  files: File[];
  onFilesChange: (files: File[]) => void;
  disabled?: boolean;
}

export function FileUploader({
  accept = ".pdf,.png,.jpg,.jpeg,.webp",
  maxSizeBytes = 10 * 1024 * 1024,
  files,
  onFilesChange,
  disabled = false,
}: FileUploaderProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const handleSelect = (incoming: FileList | null) => {
    if (!incoming) return;
    setError(null);
    const accepted: File[] = [];
    for (const file of Array.from(incoming)) {
      if (file.size > maxSizeBytes) {
        setError(`${file.name} exceeds the ${Math.round(maxSizeBytes / (1024 * 1024))} MB limit.`);
        continue;
      }
      accepted.push(file);
    }
    if (accepted.length) {
      onFilesChange([...files, ...accepted]);
    }
  };

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-brand-surface/50 p-6 text-center",
          disabled && "opacity-60",
        )}
      >
        <FileUp className="mb-2 h-6 w-6 text-brand-teal" aria-hidden="true" />
        <p className="text-sm font-medium text-brand-primary">
          Upload project briefs, portfolios, or milestone deliverables
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Accepted: {accept} · Max {Math.round(maxSizeBytes / (1024 * 1024))} MB · Malware scanned
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          disabled={disabled}
          onChange={(e) => handleSelect(e.target.files)}
          className="sr-only"
          aria-label="Choose files to upload"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="mt-3"
        >
          Select Files
        </Button>
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}

      {files.length > 0 ? (
        <ul className="space-y-1.5">
          {files.map((file, idx) => (
            <li
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between rounded-md border border-border glass-panel-3d px-3 py-2 text-xs"
            >
              <span className="truncate font-mono text-brand-primary">
                {file.name} ({Math.ceil(file.size / 1024)} KB)
              </span>
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() => onFilesChange(files.filter((_, i) => i !== idx))}
                className="rounded p-1 text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
