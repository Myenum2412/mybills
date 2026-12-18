import { statusLabel } from "@/lib/format";
import type { BillStatus } from "@/lib/types";

export default function StatusBadge({ status }: { status: BillStatus }) {
  return (
    <span className={`badge badge-${status}`}>
      <span className="badge-dot" aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}
