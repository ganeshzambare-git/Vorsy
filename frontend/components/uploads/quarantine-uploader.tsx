"use client";

import * as React from "react";
import { Download, FileText, Loader2, ShieldAlert, Trash2 } from "lucide-react";

import { FileUploader } from "@/components/forms/file-uploader";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import type { AttachmentSummaryResponse } from "@/types/marketplace";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_BYTES = 15 * 1024 * 1024;

async function computeFileSha256(file: File): Promise<string | null> {
  if (typeof crypto === "undefined" || !crypto.subtle || typeof file.arrayBuffer !== "function") {
    return null;
  }
  try {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

export interface QuarantineUploaderProps {
  entityType: "project" | "portfolio" | "milestone_submission" | "dispute";
  entityId: string | null;
  attachments: AttachmentSummaryResponse[];
  onAttachmentsChange: (next: AttachmentSummaryResponse[]) => void;
  disabled?: boolean;
  label?: string;
}

export function QuarantineUploader({
  entityType,
  entityId,
  attachments,
  onAttachmentsChange,
  disabled = false,
  label = "Allowed: JPG, PNG, WebP (max 10 MB) or PDF (max 15 MB). Uploaded to private quarantine for ClamAV scan.",
}: QuarantineUploaderProps) {
  const { toast } = useToast();
  const [stagedFiles, setStagedFiles] = React.useState<File[]>([]);
  const [uploadingCount, setUploadingCount] = React.useState(0);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const attachmentsRef = React.useRef(attachments);
  React.useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  // Poll attachments still in pending/scanning state until terminal scan status arrives.
  React.useEffect(() => {
    const activeIds = attachments
      .filter((att) => att.scan_status === "pending" || att.scan_status === "scanning")
      .map((att) => att.id);
    if (activeIds.length === 0) return;

    const timer = setInterval(async () => {
      try {
        const updates = await Promise.all(
          activeIds.map(async (id) => {
            try {
              return await marketplaceApi.getUploadStatus(id);
            } catch {
              return null;
            }
          }),
        );
        const byId = new Map(
          updates
            .filter((item): item is NonNullable<typeof item> => item !== null)
            .map((item) => [item.id, item]),
        );
        if (byId.size > 0) {
          onAttachmentsChange(
            attachmentsRef.current.map((existing) => {
              const updated = byId.get(existing.id);
              if (!updated) return existing;
              return {
                id: updated.id,
                original_filename: updated.original_filename,
                mime_type: updated.mime_type,
                size_bytes: updated.size_bytes,
                scan_status: updated.scan_status,
                is_downloadable: updated.is_downloadable,
                width: updated.width,
                height: updated.height,
                scanned_at: updated.scanned_at,
              };
            }),
          );
        }
      } catch {
        // Keep polling quietly on transient hiccups.
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [attachments, onAttachmentsChange]);

  const handleUploadFiles = async (selected: File[]) => {
    if (selected.length === 0) {
      setStagedFiles([]);
      return;
    }
    setUploadError(null);
    const newlyUploaded: AttachmentSummaryResponse[] = [];

    for (const file of selected) {
      const mimeType = file.type as "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        setUploadError(`${file.name}: Unsupported file type. Use JPG, PNG, WebP, or PDF.`);
        continue;
      }
      const limit = mimeType === "application/pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
      if (file.size > limit) {
        setUploadError(
          `${file.name}: File exceeds ${mimeType === "application/pdf" ? "15 MB" : "10 MB"} limit.`,
        );
        continue;
      }

      setUploadingCount((c) => c + 1);
      try {
        const presign = await marketplaceApi.presignUpload({
          entity_type: entityType,
          ...(entityId ? { entity_id: entityId } : {}),
          filename: file.name,
          mime_type: mimeType,
          size_bytes: file.size,
        });
        await marketplaceApi.uploadBytesToPresignedUrl(presign, file);
        const sha256 = await computeFileSha256(file);
        const statusRes = await marketplaceApi.completeUpload(presign.upload_id, sha256);
        newlyUploaded.push({
          id: statusRes.id,
          original_filename: statusRes.original_filename,
          mime_type: statusRes.mime_type,
          size_bytes: statusRes.size_bytes,
          scan_status: statusRes.scan_status,
          is_downloadable: statusRes.is_downloadable,
          width: statusRes.width,
          height: statusRes.height,
          scanned_at: statusRes.scanned_at,
        });
        toast({
          title: "File uploaded to quarantine",
          description: `${file.name} is queued for malware scanning.`,
          variant: "success",
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upload failed.";
        setUploadError(msg);
        toast({ title: "Upload failed", description: msg, variant: "destructive" });
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }

    setStagedFiles([]);
    if (newlyUploaded.length > 0) {
      onAttachmentsChange([...attachmentsRef.current, ...newlyUploaded]);
    }
  };

  const handleDownload = async (att: AttachmentSummaryResponse) => {
    try {
      const res = await marketplaceApi.getUploadDownload(att.id);
      window.open(res.download_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "File is not available for download.";
      toast({ title: "Download blocked", description: msg, variant: "destructive" });
    }
  };

  const handleRemove = async (att: AttachmentSummaryResponse) => {
    try {
      await marketplaceApi.deleteUpload(att.id);
      onAttachmentsChange(attachmentsRef.current.filter((item) => item.id !== att.id));
      toast({ title: "Attachment removed", description: att.original_filename });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to delete attachment.";
      toast({ title: "Remove failed", description: msg, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <FileUploader
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        maxSizeBytes={MAX_PDF_BYTES}
        files={stagedFiles}
        disabled={disabled || uploadingCount > 0}
        onFilesChange={(next) => void handleUploadFiles(next)}
      />

      {uploadingCount > 0 ? (
        <div className="flex items-center gap-2 text-xs text-brand-teal">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Transferring bytes to private quarantine bucket...</span>
        </div>
      ) : null}

      {uploadError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{uploadError}</span>
        </div>
      ) : null}

      {attachments.length > 0 ? (
        <ul className="space-y-2" aria-label="Uploaded attachments">
          {attachments.map((att) => {
            const canDownload = att.scan_status === "clean" && att.is_downloadable;
            return (
              <li
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border glass-panel-3d px-3 py-2.5 text-sm"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-brand-primary">{att.original_filename}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {att.mime_type} · {Math.max(1, Math.ceil(att.size_bytes / 1024))} KB
                      {att.width && att.height ? ` · ${att.width}×${att.height}px` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <StatusBadge status={att.scan_status} />
                  {canDownload ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleDownload(att)}
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </Button>
                  ) : null}
                  {!disabled ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${att.original_filename}`}
                      onClick={() => void handleRemove(att)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
