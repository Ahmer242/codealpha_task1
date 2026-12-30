"use client";

import { Flag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { CommentDto } from "@circle/shared";
import { Avatar } from "@/components/ui/avatar";
import { ReportDialog } from "@/features/safety/report-dialog";
import { formatRelativeTime } from "@/lib/format-time";

export interface CommentItemProps {
  comment: CommentDto;
  isLast: boolean;
  viewerId?: string;
  deleting?: boolean;
  onDelete: (commentId: string) => void;
}

export function CommentItem({
  comment,
  isLast,
  viewerId,
  deleting = false,
  onDelete,
}: CommentItemProps) {
  const [reportOpen, setReportOpen] = useState(false);
  const canReport = Boolean(viewerId && viewerId !== comment.author.id);

  return (
    <div className="flex gap-2.5 px-3 py-3 sm:gap-3 sm:px-4">
      <div className="flex shrink-0 flex-col items-center">
        <Link href={`/u/${comment.author.username}`} className="shrink-0 rounded-full">
          <Avatar src={comment.author.avatarUrl} name={comment.author.displayName} size={32} />
        </Link>
        {!isLast ? <div aria-hidden="true" className="mt-2 w-0.5 flex-1 bg-border" /> : null}
      </div>

      <div className="min-w-0 flex-1 pb-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-[15px] leading-5">
            <Link
              href={`/u/${comment.author.username}`}
              className="truncate font-semibold text-text hover:underline"
            >
              {comment.author.displayName}
            </Link>
            <Link
              href={`/u/${comment.author.username}`}
              className="truncate text-[14px] text-text-muted hover:underline"
            >
              @{comment.author.username}
            </Link>
            <span aria-hidden="true" className="text-[14px] text-text-muted">
              ·
            </span>
            <time dateTime={comment.createdAt} className="text-[14px] text-text-muted">
              {formatRelativeTime(comment.createdAt)}
            </time>
          </div>

          <div className="flex items-center gap-1">
            {canReport ? (
              <button
                type="button"
                aria-label="Report comment"
                onClick={() => {
                  setReportOpen(true);
                }}
                className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-bg hover:text-text"
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
            {comment.canDelete ? (
              <button
                type="button"
                disabled={deleting}
                aria-label="Delete comment"
                onClick={() => {
                  onDelete(comment.id);
                }}
                className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-bg hover:text-danger disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <p className="mt-1 break-words [overflow-wrap:anywhere] whitespace-pre-wrap text-[17px] leading-[26px] text-text">
          {comment.content}
        </p>
      </div>

      {canReport ? (
        <ReportDialog
          open={reportOpen}
          onOpenChange={setReportOpen}
          targetType="COMMENT"
          targetId={comment.id}
          targetLabel={`@${comment.author.username}'s comment`}
        />
      ) : null}
    </div>
  );
}
