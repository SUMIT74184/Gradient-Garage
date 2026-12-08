import { notFound, redirect } from "next/navigation";
import { FileEditor } from "@/components/repos/FileEditor";
import { getBlob, getRepo, repoUrl, specOf } from "@/lib/repos";

export default async function EditFilePage({ params }: PageProps<"/[username]/[repo]/edit/[...spec]">) {
  const { username: owner, repo: name, spec } = await params;
  const repo = await getRepo(owner, name);
  if (!repo.viewer?.canWrite || repo.empty) notFound();
  const blob = await getBlob(owner, name, specOf(spec));
  const view = repoUrl(repo.fullName, "blob", blob.ref, blob.path);
  // Only text files on a branch can be edited here
  if (blob.type !== "file" || blob.refKind !== "branch" || blob.binary || blob.truncated) redirect(view);
  return (
    <FileEditor
      owner={repo.owner.username}
      name={repo.name}
      branch={blob.ref}
      mode="update"
      initialPath={blob.path}
      initialContent={blob.text ?? ""}
      head={blob.sha}
      cancelHref={view}
    />
  );
}
