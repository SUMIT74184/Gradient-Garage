"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setFollow } from "@/app/profile-actions";
import { useMember } from "@/components/MemberProvider";

/**
 * Follow / Unfollow, optimistic. Signed-out visitors are sent to log in. With sample data
 * there's nothing to save, so it only flips locally.
 */
export default function FollowButton({
  username,
  initial,
  sample,
  onChange,
  className = "",
}: {
  username: string;
  initial: boolean;
  sample?: boolean;
  onChange?: (following: boolean) => void;
  className?: string;
}) {
  const { user } = useMember();
  const router = useRouter();
  const [following, setFollowing] = useState(initial);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (user && user.username === username) return null;

  const toggle = () => {
    if (user === null) return router.push(`/login?next=${encodeURIComponent(`/${username}`)}`);
    const next = !following;
    setFollowing(next);
    onChange?.(next);
    setError("");
    if (sample) return;
    start(async () => {
      const res = await setFollow(username, next);
      if (res.ok) return;
      setFollowing(!next);
      onChange?.(!next);
      if (res.error === "signed-out") router.push(`/login?next=${encodeURIComponent(`/${username}`)}`);
      else setError(res.error);
    });
  };

  return (
    <span className={`inline-flex flex-col ${className}`}>
      <button
        type="button"
        onClick={toggle}
        disabled={pending || user === undefined}
        aria-pressed={following}
        className={`rounded-lg border px-4 py-1.5 text-sm font-medium transition disabled:opacity-60 ${
          following
            ? "border-line-strong bg-surface-2 text-fg hover:border-red-400/50 hover:text-red-300"
            : "border-brand/40 bg-brand text-brand-fg hover:bg-brand-hover"
        }`}
      >
        {following ? "Unfollow" : "Follow"}
      </button>
      {error && <span role="alert" className="mt-1 text-xs text-red-300">{error}</span>}
    </span>
  );
}
