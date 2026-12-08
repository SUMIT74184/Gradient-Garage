"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { useMember } from "@/components/MemberProvider";
import { saveProfile } from "@/app/profile-actions";
import { formatCompact, formatDate } from "@/lib/format";
import type { ProfileEdit, SocialLink, UserProfile } from "@/lib/profile-types";
import Avatar from "./Avatar";
import { AVATARS } from "@/lib/avatars";
import FollowButton from "./FollowButton";
import { BuildingIcon, CalendarIcon, ClockIcon, LinkIcon, MailIcon, PeopleIcon, PinIcon, SocialIcon, shortUrl } from "./icons";

const subscribeMinute = (cb: () => void) => {
  const t = setInterval(cb, 15_000);
  return () => clearInterval(t);
};

function LocalTime({ zone }: { zone: string }) {
  // Client clock only (null on the server): the server's time and zone aren't the visitor's
  const minute = useSyncExternalStore(subscribeMinute, () => Math.floor(Date.now() / 60_000), () => null);
  if (minute === null) return null;
  const now = new Date(minute * 60_000);
  let time: string;
  let offset = "";
  try {
    time = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone });
    const theirs = new Date(now.toLocaleString("en-US", { timeZone: zone }));
    const mine = new Date(now.toLocaleString("en-US"));
    const diff = Math.round((theirs.getTime() - mine.getTime()) / 3_600_000);
    if (diff > 0) offset = ` (${diff}h ahead)`;
    else if (diff < 0) offset = ` (${-diff}h behind)`;
  } catch {
    return null;
  }
  return (
    <>
      {time}
      <span className="text-muted">{offset}</span>
    </>
  );
}

function Row({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-2 text-sm text-soft">
      <span className="shrink-0 text-muted">{icon}</span>
      <span className="min-w-0 truncate">{children}</span>
    </li>
  );
}

const linkCls = "hover:text-brand-hover hover:underline";

export default function ProfileSidebar({ profile, sample }: { profile: UserProfile; sample: boolean }) {
  const [editing, setEditing] = useState(false);
  const [followers, setFollowers] = useState(profile.followers);
  const p = profile;

  return (
    <aside className="w-full md:w-[256px] md:shrink-0 lg:w-[296px]">
      <div className="flex items-center gap-4 md:block">
        <div className="relative w-fit md:w-[176px] lg:w-[200px]">
          <Avatar username={p.username} name={p.name} url={p.avatarUrl} size={200} fluid className="hidden md:inline-grid" />
          <Avatar username={p.username} name={p.name} url={p.avatarUrl} size={88} className="md:hidden" />
          {p.status && (
            <span
              title={p.status.text}
              className="absolute bottom-2 right-2 grid size-9 place-items-center rounded-full border border-line-strong bg-surface-2 text-base shadow md:bottom-[12%] md:right-[6%]"
            >
              {p.status.emoji}
            </span>
          )}
        </div>
        <div className="min-w-0 md:mt-4">
          {p.name && <h1 className="display truncate text-[22px] leading-tight text-fg">{p.name}</h1>}
          <p className={`truncate text-base font-light text-muted ${p.name ? "" : "display text-[22px] text-fg"}`}>
            {p.username}
            {p.pronouns && <span className="text-sm"> · {p.pronouns}</span>}
          </p>
          {p.badge === "team" && (
            <span className="mt-1.5 inline-block rounded-full border border-brand/40 bg-brand/10 px-2 py-px text-[11px] font-medium text-brand-hover">Team</span>
          )}
        </div>
      </div>

      {p.status && (
        <p className="mt-4 flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-soft">
          <span>{p.status.emoji}</span>
          <span className="min-w-0 flex-1 truncate">{p.status.text}</span>
          {p.status.busy && <span className="rounded-full bg-gold-400/15 px-2 text-[11px] text-gold-300">Busy</span>}
        </p>
      )}

      {editing ? (
        <EditProfile profile={p} sample={sample} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="mt-4">
            {p.isSelf ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="w-full rounded-lg border border-line-strong bg-surface-2 px-4 py-1.5 text-sm font-medium text-fg transition hover:bg-fg/10"
              >
                Edit profile
              </button>
            ) : (
              p.canFollow && <FollowButton
                username={p.username}
                initial={!!p.isFollowing}
                sample={sample}
                className="w-full [&>button]:w-full"
                onChange={(f) => setFollowers((n) => n + (f ? 1 : -1))}
              />
            )}
          </div>

          {p.bio && <p className="mt-3 text-sm leading-normal text-fg/90">{p.bio}</p>}

          {p.canFollow && <p className="mt-4 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
            <PeopleIcon className="size-4" />
            <Link href={`/${p.username}?tab=followers`} className={linkCls}>
              <strong className="text-fg">{formatCompact(followers)}</strong> followers
            </Link>
            ·
            <Link href={`/${p.username}?tab=following`} className={linkCls}>
              <strong className="text-fg">{formatCompact(p.following)}</strong> following
            </Link>
          </p>}

          <ul className="mt-4 space-y-2">
            {p.company && (
              <Row icon={<BuildingIcon />}>
                {p.company.startsWith("@") ? <span className="font-medium text-fg">{p.company}</span> : p.company}
              </Row>
            )}
            {p.location && <Row icon={<PinIcon />}>{p.location}</Row>}
            {p.timezone && (
              <Row icon={<ClockIcon />}>
                <LocalTime zone={p.timezone} />
              </Row>
            )}
            {p.publicEmail && (
              <Row icon={<MailIcon />}>
                <a href={`mailto:${p.publicEmail}`} className={linkCls}>
                  {p.publicEmail}
                </a>
              </Row>
            )}
            {p.website && (
              <Row icon={<LinkIcon />}>
                <a href={p.website} rel="noopener nofollow ugc me" target="_blank" className={linkCls}>
                  {shortUrl(p.website)}
                </a>
              </Row>
            )}
            {p.socials.map((s) => (
              <Row key={s.url} icon={<SocialIcon kind={s.kind} />}>
                <a href={s.url} rel="noopener nofollow ugc me" target="_blank" className={linkCls}>
                  {shortUrl(s.url)}
                </a>
              </Row>
            ))}
            <Row icon={<CalendarIcon />}>Joined {formatDate(p.joinedAt)}</Row>
          </ul>
        </>
      )}

      {p.achievements.length > 0 && (
        <section className="mt-6 border-t border-line pt-4">
          <h2 className="text-sm font-semibold text-fg">Achievements</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {p.achievements.map((a) => (
              <li key={a.id} className="group relative">
                <span
                  tabIndex={0}
                  aria-label={`${a.name}${a.tier ? ` ×${a.tier}` : ""}: ${a.description}`}
                  className="grid size-12 place-items-center rounded-full border border-line-strong bg-gradient-to-br from-surface-2 to-ink text-xl outline-none transition hover:scale-105 focus-visible:border-brand"
                >
                  {a.emoji}
                </span>
                {a.tier && (
                  <span className="absolute -bottom-1 -right-1 rounded-full border border-ink bg-gold-400 px-1.5 text-[10px] font-semibold text-ink">×{a.tier}</span>
                )}
                <span
                  role="tooltip"
                  className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-44 -translate-x-1/2 rounded-md border border-line-strong bg-surface-2 px-2 py-1.5 text-center text-xs text-fg shadow-lg group-focus-within:block group-hover:block"
                >
                  <strong className="block">{a.name}</strong>
                  <span className="text-muted">{a.description}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}

// ---------- inline editor, as on GitHub ----------

const guessKind = (url: string): SocialLink["kind"] =>
  /(^|\.)x\.com|twitter\.com/.test(url)
    ? "x"
    : /linkedin\.com/.test(url)
      ? "linkedin"
      : /huggingface\.co/.test(url)
        ? "huggingface"
        : /github\.com/.test(url)
          ? "github"
          : /mastodon|@/.test(url)
            ? "mastodon"
            : "other";

const input = "w-full rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-brand/60";

function EditProfile({ profile, sample, onDone }: { profile: UserProfile; sample: boolean; onDone: () => void }) {
  const { updateProfile } = useMember();
  const [form, setForm] = useState<ProfileEdit>({
    avatarUrl: profile.avatarUrl,
    name: profile.name,
    bio: profile.bio,
    pronouns: profile.pronouns ?? "",
    company: profile.company ?? "",
    location: profile.location ?? "",
    website: profile.website ?? "",
    publicEmail: profile.publicEmail ?? "",
    timezone: profile.timezone ?? "",
    socials: [...profile.socials, ...Array(Math.max(0, 4 - profile.socials.length)).fill({ kind: "other", url: "" })].slice(0, 4),
    readme: profile.readme ?? "",
    status: profile.status ?? { emoji: "", text: "" },
  });
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const set = <K extends keyof ProfileEdit>(k: K, v: ProfileEdit[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const socials = form.socials.filter((s) => s.url.trim()).map((s) => ({ kind: guessKind(s.url), url: s.url.trim() }));
    const status = form.status?.text?.trim() ? { ...form.status, emoji: form.status.emoji || "💬" } : null;
    if (sample) {
      setError("These are sample profiles, so changes can't be saved.");
      return;
    }
    start(async () => {
      const res = await saveProfile({ ...form, socials, status });
      if (res.ok) {
        updateProfile(form.name.trim(), form.avatarUrl);
        onDone();
      }
      else setError(res.error === "signed-out" ? "You were signed out. Log in again to save." : res.error);
    });
  };

  const label = "mb-1 block text-xs font-medium text-soft";
  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      <fieldset>
        <legend className={label}>Profile picture</legend>
        <div className="grid grid-cols-4 gap-2">
          {AVATARS.map(({ url, label: name }) => (
            <label key={url} className="relative cursor-pointer" title={name}>
              <input type="radio" name="avatar" value={url} checked={form.avatarUrl === url}
                onChange={() => set("avatarUrl", url)} className="peer sr-only" aria-label={name} />
              {/* eslint-disable-next-line @next/next/no-img-element -- local avatar presets */}
              <img src={url} alt="" className="aspect-square w-full rounded-full border-2 border-transparent object-cover transition hover:scale-105 peer-checked:border-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand" />
            </label>
          ))}
        </div>
        <button type="button" onClick={() => set("avatarUrl", null)} className="mt-2 text-xs text-soft underline underline-offset-2 hover:text-brand-hover">Use initials</button>
      </fieldset>
      <div>
        <label className={label} htmlFor="pf-name">Name</label>
        <input id="pf-name" className={input} value={form.name} maxLength={200} onChange={(e) => set("name", e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="pf-bio">Bio</label>
        <textarea id="pf-bio" className={`${input} min-h-20`} value={form.bio} maxLength={160} placeholder="Add a bio" onChange={(e) => set("bio", e.target.value)} />
        <p className="mt-0.5 text-end text-[11px] text-muted">{form.bio.length}/160</p>
      </div>
      <div>
        <label className={label} htmlFor="pf-pronouns">Pronouns</label>
        <input id="pf-pronouns" className={input} value={form.pronouns ?? ""} placeholder="they/them" maxLength={40} onChange={(e) => set("pronouns", e.target.value)} />
      </div>
      <div className="flex gap-2">
        <input aria-label="Status emoji" className={`${input} w-14 text-center`} value={form.status?.emoji ?? ""} placeholder="💬" maxLength={4} onChange={(e) => set("status", { ...form.status!, emoji: e.target.value })} />
        <input aria-label="Status" className={input} value={form.status?.text ?? ""} placeholder="What's happening?" maxLength={80} onChange={(e) => set("status", { ...form.status!, text: e.target.value })} />
      </div>
      {(
        [
          ["company", "Company", <BuildingIcon key="i" />, "@org or company"],
          ["location", "Location", <PinIcon key="i" />, "City, country"],
          ["timezone", "Time zone", <ClockIcon key="i" />, "e.g. Asia/Kolkata"],
          ["publicEmail", "Public email", <MailIcon key="i" />, "Shown to everyone"],
          ["website", "Website", <LinkIcon key="i" />, "https://"],
        ] as const
      ).map(([k, l, icon, ph]) => (
        <label key={k} className="flex items-center gap-2">
          <span className="shrink-0 text-muted" title={l}>{icon}</span>
          <span className="sr-only">{l}</span>
          <input className={input} value={(form[k] as string) ?? ""} placeholder={ph} onChange={(e) => set(k, e.target.value)} />
        </label>
      ))}
      <fieldset className="space-y-2">
        <legend className={label}>Social accounts</legend>
        {form.socials.map((s, i) => (
          <label key={i} className="flex items-center gap-2">
            <span className="shrink-0 text-muted">
              <SocialIcon kind={s.url ? guessKind(s.url) : "other"} />
            </span>
            <span className="sr-only">Social link {i + 1}</span>
            <input
              className={input}
              value={s.url}
              placeholder="Link to social profile"
              onChange={(e) => set("socials", form.socials.map((x, j) => (j === i ? { kind: guessKind(e.target.value), url: e.target.value } : x)))}
            />
          </label>
        ))}
      </fieldset>
      <div>
        <label className={label} htmlFor="pf-readme">Profile README (Markdown)</label>
        <textarea id="pf-readme" className={`${input} min-h-32 font-mono text-xs`} value={form.readme ?? ""} placeholder="### Hi there 👋" onChange={(e) => set("readme", e.target.value)} />
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs text-red-200">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="rounded-lg bg-brand px-4 py-1.5 text-sm font-medium text-brand-fg hover:bg-brand-hover disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onDone} className="rounded-lg border border-line px-4 py-1.5 text-sm text-soft hover:bg-fg/5">
          Cancel
        </button>
      </div>
    </form>
  );
}
