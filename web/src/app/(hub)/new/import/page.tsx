import type { Metadata } from "next";
import Link from "next/link";
import { Card, buttonClass } from "@/components/admin/ui";
import { ImportForm } from "@/components/repos/ImportForm";
import { NewRepoTabs } from "@/components/repos/NewRepoTabs";
import { UsernameForm } from "@/components/repos/NewRepoForm";
import { adminApi, requireUser } from "@/lib/auth";
import type { Connections, ImportJob } from "@/lib/repos-shared";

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
  const ready = user.emailVerified && !!user.username;
  const [recent, connections] = ready
    ? await Promise.all([
        adminApi<{ items: ImportJob[] }>("/imports", { cache: "no-store" }).then((r) => r.items),
        adminApi<Connections>("/connections", { cache: "no-store" }),
      ])
    : [[], { enabled: false, privateTokens: false, providers: [] } satisfies Connections];
  const running = recent.find((j) => j.status === "queued" || j.status === "running");
  const connected = typeof sp.connected === "string" ? connections.providers.find((p) => p.provider === sp.connected && p.connection) : undefined;
  const connectError = typeof sp.connectError === "string" ? sp.connectError.slice(0, 300) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-4">
        <NewRepoTabs active="import" />
        <div>
          <h1 className="display text-3xl text-fg">Import a repository</h1>
          <p className="mt-2 text-sm text-muted">Bring a repository from GitHub, GitLab or Hugging Face, with its full history.</p>
        </div>
      </header>

      {connected && (
        <p role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">
          {connected.label} is connected as <span className="font-mono">{connected.connection?.login}</span>. Pick a repository below.
        </p>
      )}
      {connectError && (
        <p role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-300">
          {connectError}
        </p>
      )}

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
        <ImportForm owner={user.username!} initialUrl={initialUrl} connections={connections} isOwner={user.role === "owner"} />
      )}
    </div>
  );
}
