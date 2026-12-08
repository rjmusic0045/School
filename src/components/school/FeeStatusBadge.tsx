import { Badge, type BadgeTone } from "@/components/ui";

export type FeeStatus = "paid" | "partial" | "unpaid" | "not_set";

const MAP: Record<FeeStatus, { tone: BadgeTone; label: string }> = {
  paid: { tone: "green", label: "Fully paid" },
  partial: { tone: "amber", label: "Partly paid" },
  unpaid: { tone: "red", label: "Not paid" },
  not_set: { tone: "slate", label: "Fee not set" },
};

export function FeeStatusBadge({ status }: { status: FeeStatus }) {
  return (
    <Badge tone={MAP[status].tone} dot>
      {MAP[status].label}
    </Badge>
  );
}
