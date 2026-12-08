import type { Metadata } from "next";
import { NewRepoForm } from "@/components/repos/NewRepoForm";
import { NewRepoTabs } from "@/components/repos/NewRepoTabs";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "New repository", robots: { index: false } };

export default async function NewRepoPage() {
  const user = await requireUser();
  const suggestion = (user.name || user.email.split("@")[0])
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 39);
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-4">
        <NewRepoTabs active="create" />
        <div>
          <h1 className="display text-3xl text-fg">Create a repository</h1>
          <p className="mt-2 text-sm text-muted">Host the source of a model, a dataset or any project. Push with git or upload in the browser.</p>
        </div>
      </header>
      <NewRepoForm username={user.username ?? null} suggestion={suggestion} />
    </div>
  );
}
