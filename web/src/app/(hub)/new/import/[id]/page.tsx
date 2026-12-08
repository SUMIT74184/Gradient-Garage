import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ImportProgress } from "@/components/repos/ImportProgress";
import { ApiError } from "@/lib/api";
import { adminApi, requireUser } from "@/lib/auth";
import type { ImportJob } from "@/lib/repos-shared";

export const metadata: Metadata = { title: "Importing…", robots: { index: false } };

export default async function ImportStatusPage({ params }: PageProps<"/new/import/[id]">) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let job: ImportJob;
  try {
    job = await adminApi<ImportJob>(`/imports/${id}`, { cache: "no-store" });
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) notFound();
    throw e;
  }
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-brand">Import</p>
        <h1 className="display mt-1 text-3xl text-fg">{job.name}</h1>
      </header>
      <ImportProgress initial={job} />
    </div>
  );
}
