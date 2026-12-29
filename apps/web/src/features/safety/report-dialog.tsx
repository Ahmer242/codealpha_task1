"use client";

import { useState, type FormEvent } from "react";
import { LIMITS, type ReportDto, type ReportTargetType } from "@circle/shared";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import { TextArea } from "@/components/ui/field";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
}

export function ReportDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  targetLabel,
}: ReportDialogProps) {
  const { showToast } = useToast();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setError("Please describe why you are reporting this.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await apiRequest<ReportDto>("/reports", {
        method: "POST",
        body: {
          targetType,
          targetId,
          reason: trimmed,
        },
      });
      setReason("");
      onOpenChange(false);
      showToast({ message: "Thanks for your report.", variant: "success" });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Couldn't submit report. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError(null);
        }
        onOpenChange(next);
      }}
      title={`Report ${targetType.toLowerCase()}`}
      description={`Tell us what is wrong with ${targetLabel}.`}
    >
      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="flex flex-col gap-4"
      >
        <TextArea
          label="Reason"
          rows={4}
          maxLength={LIMITS.REPORT_REASON_MAX}
          currentLength={reason.length}
          placeholder="Spam, harassment, impersonation, or other issue..."
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
          }}
        />
        {error ? (
          <p role="alert" className="text-[14px] leading-5 text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={submitting}>
            Submit report
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
