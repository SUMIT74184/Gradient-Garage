/** Profile picture presets: anime-style tech personas in public/avatars/tech (drawn by scripts/avatars.py). The API accepts exactly these
 * (plus the retired animal set, so pictures chosen before still show). Keep in sync with AVATAR_PRESETS in
 * api/app/routers/auth.py. */
export const AVATARS = [
  { id: "terminal", label: "Terminal coder" },
  { id: "braces", label: "Developer" },
  { id: "git", label: "Open-source contributor" },
  { id: "neural", label: "ML engineer" },
  { id: "gpu", label: "Hardware hacker" },
  { id: "robot", label: "AI android" },
  { id: "devops", label: "DevOps engineer" },
  { id: "pipeline", label: "Release engineer" },
  { id: "shield", label: "Security engineer" },
  { id: "hacker", label: "Hooded hacker" },
  { id: "bug", label: "Bug hunter" },
  { id: "creator", label: "Creator" },
].map((a) => ({ ...a, url: `/avatars/tech/${a.id}.svg` }));
