"use client";

import * as React from "react";
import { FileText, FileUp, RefreshCw, ShieldCheck, X } from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { validateServiceFile, type StagedServiceFile } from "@/lib/validation/services";
import { cn } from "@/lib/utils";

export interface ServiceMultiFileUploadProps {
  id: string;
  allowPdf: boolean;
  files: StagedServiceFile[];
  onFilesChange: (next: StagedServiceFile[]) => void;
  onRetryFile?: (localId: string) => void;
  error?: string;
  helperText: string;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}

export function ServiceMultiFileUpload({
  id,
  allowPdf,
  files,
  onFilesChange,
  onRetryFile,
  error,
  helperText,
}: ServiceMultiFileUploadProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [selectionError, setSelectionError] = React.useState<string | null>(null);
  const objectUrlsRef = React.useRef<string[]>([]);

  React.useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const accept = allowPdf
    ? ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
    : ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

  const handleSelect = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setSelectionError(null);
    const nextItems: StagedServiceFile[] = [];
    const errors: string[] = [];

    for (const file of Array.from(incoming)) {
      const validationMsg = validateServiceFile(file, { allowPdf });
      if (validationMsg) {
        errors.push(validationMsg);
        continue;
      }
      const isImage = file.type.startsWith("image/");
      let previewUrl: string | null = null;
      if (isImage && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
        previewUrl = URL.createObjectURL(file);
        objectUrlsRef.current.push(previewUrl);
      }
      nextItems.push({
        localId: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl,
        status: "ready",
        uploadId: null,
        scanStatus: null,
        errorMessage: null,
      });
    }

    if (errors.length > 0) {
      setSelectionError(errors[0] ?? "Invalid file selection.");
    }
    if (nextItems.length > 0) {
      onFilesChange([...files, ...nextItems]);
    }
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const handleRemove = (localId: string) => {
    const target = files.find((item) => item.localId === localId);
    if (target?.previewUrl && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(target.previewUrl);
    }
    onFilesChange(files.filter((item) => item.localId !== localId));
  };

  const activeError = selectionError || error;

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border-2 border-dashed bg-brand-surface/70 p-6 text-center transition-colors",
          activeError ? "border-destructive" : "border-outline-variant",
        )}
      >
        <FileUp className="mb-2 h-6 w-6 text-brand-teal" aria-hidden="true" />
        <p className="text-sm font-semibold text-brand-primary">
          Select multiple reference files or technical documents
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{helperText}</p>
        <input
          ref={inputRef}
          id={id}
          type="file"
          multiple
          accept={accept}
          aria-label="Choose project files"
          onChange={(e) => handleSelect(e.target.files)}
          className="sr-only"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          className="mt-3"
        >
          Choose Files
        </Button>
      </div>

      {activeError ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {activeError}
        </p>
      ) : null}

      {files.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {files.map((item) => (
            <li
              key={item.localId}
              className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant glass-panel-3d p-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                {item.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-12 w-12 shrink-0 rounded-lg border border-outline-variant object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-primary">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold text-brand-primary">
                    {item.file.name}
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {formatFileSize(item.file.size)} · {item.file.type}
                  </p>
                  {item.errorMessage ? (
                    <p className="mt-0.5 text-[11px] font-medium text-destructive">
                      {item.errorMessage}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {item.status === "clean" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-unlocked px-2 py-0.5 text-[11px] font-semibold text-brand-teal">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Clean
                  </span>
                ) : item.status === "uploading" || item.status === "quarantined" ? (
                  <StatusBadge status={item.scanStatus ?? "pending"} />
                ) : null}

                {(item.status === "error" || item.status === "failed") && onRetryFile ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Retry upload for ${item.file.name}`}
                    onClick={() => onRetryFile(item.localId)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                ) : null}

                <button
                  type="button"
                  aria-label={`Remove ${item.file.name}`}
                  onClick={() => handleRemove(item.localId)}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-brand-surface hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
