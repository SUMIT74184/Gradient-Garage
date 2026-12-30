import LabAdmin from "@/components/admin/LabAdmin";
import { PageHeader } from "@/components/admin/ui";
import { adminApi } from "@/lib/auth";
import { getRuns } from "@/lib/lab";
import type { BlindPairRow, Rerun } from "@/lib/lab-types";

export const metadata = { title: "The Lab" };

type Queue = { items: Rerun[]; counts: Partial<Record<Rerun["status"], number>> };

export default async function LabAdminPage() {
  const [pending, accepted, pairs, runs] = await Promise.all([
    adminApi<Queue>("/admin/lab/reproductions?status=pending"),
    adminApi<Queue>("/admin/lab/reproductions?status=accepted"),
    adminApi<BlindPairRow[]>("/admin/lab/pairs"),
    getRuns(),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Organise" title="The Lab" description="Check re-run scores before they count, manage blind-test pairs, and tidy up training runs." />
      <LabAdmin pending={pending.items} accepted={accepted.items} pairs={pairs} runs={runs} />
    </div>
  );
}
