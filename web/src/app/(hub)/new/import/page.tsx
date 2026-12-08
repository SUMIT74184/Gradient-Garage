import type { Metadata } from "next";
import Link from "next/link";
import { Card, buttonClass } from "@/components/admin/ui";
import { ImportForm } from "@/components/repos/ImportForm";
import { NewRepoTabs } from "@/components/repos/NewRepoTabs";
import { UsernameForm } from "@/components/repos/NewRepoForm";
import { adminApi, requireUser } from "@/lib/auth";
import type { ImportJob } from "@/lib/repos-shared";

export const metadata: Metadata = { title: "Import a repository", robots: { index: false } };

export default async function ImportPage({ searchParams }: PageProps<"/new/import">) {
  const user = await requireUser();
  const sp = await searchParams;
  const initialUrl = typeof sp.url === "string" ? sp.url.slice(0, 500) : "";
  const suggestion = (user.name || user.email.split("@")[0])
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 39);
  const recent = user.emailVerified && user.username ? (await adminApi<{ items: ImportJob[] }>("/imports", { cache: "no-store" })).items : [];
  const running = recent.find((j) => j.status === "queued" || j.status === "running");

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-4">
        <NewRepoTabs active="import" />
        <div>
          <h1 className="display text-3xl text-fg">Import a repository</h1>
          <p className="mt-2 text-sm text-muted">Bring a repository from GitHub, GitLab or Hugging Face, with its full history.</p>
        </div>
      </header>

      {!user.emailVerified ? (
        <Card title="Confirm your email first">
          <p className="text-sm text-muted">Importing is open to members with a confirmed email address. Check your inbox, or send the email again from your account page.</p>
          <Link href="/account" className={`${buttonClass.secondary} mt-4`}>
            Go to your account
          </Link>
        </Card>
      ) : !user.username ? (
        <Card title="First, choose a username">
          <UsernameForm suggestion={suggestion} />
        </Card>
      ) : running ? (
        <Card title="An import is in progress">
          <p className="text-sm text-muted">
            <span className="font-mono text-fg">{running.sourceName}</span> is being imported. One import runs at a time.
          </p>
          <Link href={`/new/import/${running.id}`} className={`${buttonClass.primary} mt-4`}>
            See progress
          </Link>
        </Card>
      ) : (
        <ImportForm owner={user.username} initialUrl={initialUrl} />
      )}
    </div>
  );
}
