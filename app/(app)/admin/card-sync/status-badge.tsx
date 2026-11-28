import type { RunStatus } from "@/lib/catalog/queries";
import { RUN_STATUS_LABELS } from "./labels";

export default function StatusBadge({ status }: { status: RunStatus }) {
  return (
    <span className={`vdl-sync-status vdl-sync-status-${status}`}>
      {RUN_STATUS_LABELS[status]}
    </span>
  );
}