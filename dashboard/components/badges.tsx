import {
  CheckCircle2,
  XCircle,
  Loader2,
  CircleHelp,
  Eye,
  Sparkles,
  Wrench,
  Braces,
  Database,
  GitBranch,
  Repeat,
  Equal,
  TrendingUp,
  TrendingDown,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ── Status badge (icon + text → never color-only) ───────────────────────────

const STATUS: Record<
  string,
  { icon: LucideIcon; cls: string; spin?: boolean }
> = {
  success: { icon: CheckCircle2, cls: "bg-success/12 text-success border-success/25" },
  error: { icon: XCircle, cls: "bg-error/12 text-error border-error/25" },
  // Server-side branch (B14): LLM steps re-ran, tools and agent code did not, so
  // it can show what the model would say but cannot prove a fix. Not green.
  preview: { icon: Eye, cls: "bg-primary-soft/30 text-primary border-primary/30" },
  running: {
    icon: Loader2,
    cls: "bg-warning/12 text-warning border-warning/25",
    spin: true,
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: string | null;
  className?: string;
}) {
  const s = STATUS[status ?? ""] ?? {
    icon: CircleHelp,
    cls: "bg-surface-2 text-muted border-line",
  };
  const Icon = s.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium capitalize",
        s.cls,
        className,
      )}
    >
      <Icon className={cn("size-3.5", s.spin && "animate-spin")} />
      {status ?? "unknown"}
    </span>
  );
}

// ── Span-type badge ─────────────────────────────────────────────────────────

const TYPE: Record<string, { icon: LucideIcon; label: string; cls: string }> = {
  llm: { icon: Sparkles, label: "llm", cls: "bg-llm/12 text-llm border-llm/25" },
  tool: { icon: Wrench, label: "tool", cls: "bg-tool/12 text-tool border-tool/25" },
  function: { icon: Braces, label: "fn", cls: "bg-fn/10 text-fn border-fn/20" },
  retrieval: {
    icon: Database,
    label: "ret",
    cls: "bg-retrieval/12 text-retrieval border-retrieval/25",
  },
};

export function TypeBadge({
  type,
  className,
}: {
  type: string;
  className?: string;
}) {
  const t = TYPE[type] ?? {
    icon: Braces,
    label: type,
    cls: "bg-surface-2 text-muted border-line",
  };
  const Icon = t.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-mono font-semibold shrink-0",
        t.cls,
        className,
      )}
    >
      <Icon className="size-3" />
      {t.label}
    </span>
  );
}

// ── Lineage badges ──────────────────────────────────────────────────────────

export function BranchBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-primary-strong/30 bg-primary-soft/30 px-2 py-0.5 text-xs font-medium text-primary",
        className,
      )}
    >
      <GitBranch className="size-3.5" />
      branch
    </span>
  );
}

export function ReplayBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent",
        className,
      )}
    >
      <Repeat className="size-3.5" />
      replay
    </span>
  );
}

// ── Judge verdict (v2.2 suites) ─────────────────────────────────────────────

const VERDICT: Record<string, { icon: LucideIcon; cls: string; title: string }> = {
  equivalent: {
    icon: Equal,
    cls: "bg-success/12 text-success border-success/25",
    title: "The new prompt produced an equivalent output — no regression.",
  },
  improved: {
    icon: TrendingUp,
    cls: "bg-accent/12 text-accent border-accent/25",
    title: "The judge rated the new output better than the original.",
  },
  regressed: {
    icon: TrendingDown,
    cls: "bg-error/12 text-error border-error/25",
    title: "The new output is worse than the original — this blocks the PR.",
  },
  errored: {
    icon: XCircle,
    cls: "bg-surface-2 text-muted border-line",
    title: "This trace failed to replay, so it could not be judged.",
  },
};

export function VerdictBadge({
  verdict,
  className,
}: {
  verdict: string;
  className?: string;
}) {
  const v = VERDICT[verdict] ?? {
    icon: CircleHelp,
    cls: "bg-surface-2 text-muted border-line",
    title: verdict,
  };
  const Icon = v.icon;
  return (
    <span
      title={v.title}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium",
        v.cls,
        className,
      )}
    >
      <Icon className="size-3.5" />
      {verdict}
    </span>
  );
}

// ── Replay-engine markers on a span ─────────────────────────────────────────

export function MarkerBadges({
  meta,
}: {
  meta: Record<string, unknown> | null | undefined;
}) {
  if (!meta) return null;
  const badges: { label: string; cls: string; title: string }[] = [];
  if (meta.branch_point === true)
    badges.push({
      label: "branch point",
      cls: "bg-primary-soft/40 text-primary border-primary-strong/30",
      title: "The span you edited — the branch starts here.",
    });
  if (meta.dry_run === true)
    badges.push({
      label: "dry-run",
      cls: "bg-surface-2 text-faint border-line",
      title: "Write skipped during replay — output shows what would have happened.",
    });
  if (meta.replay === "stored_passthrough")
    badges.push({
      label: "passthrough",
      cls: "bg-surface-2 text-faint border-line",
      title: "Stored output reused — the server can't re-run this tool live.",
    });
  // The completion did not end cleanly. An empty output field alone cannot tell
  // a refusal from a truncation, and on a reasoning model "length" usually means
  // the hidden reasoning pass spent the whole max_tokens budget.
  if (meta.finish_reason === "length") {
    const chars = meta.reasoning_chars as number | undefined;
    badges.push({
      label: meta.empty_answer === true ? "no answer — truncated" : "truncated",
      cls: "bg-warning-dim/40 text-warning border-warning/30",
      title:
        (meta.empty_answer === true
          ? "The model returned nothing and stopped at max_tokens. "
          : "The answer was cut off at max_tokens. ") +
        (chars
          ? `${chars.toLocaleString()} characters went to the reasoning pass, which is paid from the same budget — raise max_tokens or lower reasoning_effort.`
          : "Raise max_tokens for this call."),
    });
  } else if (meta.empty_answer === true) {
    badges.push({
      label: "no answer",
      cls: "bg-warning-dim/40 text-warning border-warning/30",
      title: `The model returned no content (finish_reason: ${String(meta.finish_reason)}).`,
    });
  }
  // B13: the recorded model was retired by the provider, so the replay ran on a
  // different one. Never let the diff imply the original model produced this.
  const swap = meta.model_substituted as { from?: string; to?: string } | undefined;
  if (swap?.to)
    badges.push({
      label: "model swapped",
      cls: "bg-warning-dim/40 text-warning border-warning/30",
      title: `${swap.from ?? "the original model"} is no longer available — this span ran on ${swap.to} instead.`,
    });
  if (badges.length === 0) return null;
  return (
    <>
      {badges.map((b) => (
        <span
          key={b.label}
          title={b.title}
          className={cn(
            "inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium shrink-0",
            b.cls,
          )}
        >
          {b.label}
        </span>
      ))}
    </>
  );
}
