/** Small line icons for profile pages. */
import type { SocialLink } from "@/lib/profile-types";

type P = { className?: string };
const base = (className = "size-4") => ({
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className,
  "aria-hidden": true,
});

export const PeopleIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2" />
  </svg>
);
export const BuildingIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 10h4a1 1 0 0 1 1 1v10M2 21h20M8 8h3M8 12h3M8 16h3" />
  </svg>
);
export const PinIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </svg>
);
export const ClockIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
export const LinkIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
export const MailIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3.5 6 8.5 7 8.5-7" />
  </svg>
);
export const StarIcon = ({ className, filled }: P & { filled?: boolean }) => (
  <svg {...base(className)} fill={filled ? "currentColor" : "none"}>
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
  </svg>
);
export const RepoIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M5 19.5V5a2 2 0 0 1 2-2h12v14H7a2 2 0 0 0-2 2.5Zm0 0A2 2 0 0 0 7 21h12M9 7h6" />
  </svg>
);
export const BookIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M3 5.5C5.5 4 8.5 4 12 6c3.5-2 6.5-2 9-.5V19c-2.5-1.5-5.5-1.5-9 .5-3.5-2-6.5-2-9-.5zM12 6v13.5" />
  </svg>
);
export const CalendarIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </svg>
);
export const PencilIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
  </svg>
);
export const LockIcon = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="5" y="10" width="14" height="11" rx="2" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </svg>
);

export function SocialIcon({ kind, className = "size-4" }: { kind: SocialLink["kind"]; className?: string }) {
  const f = { viewBox: "0 0 24 24", fill: "currentColor", className, "aria-hidden": true };
  switch (kind) {
    case "x":
      return (
        <svg {...f}>
          <path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.3L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8zM16.7 19.2h1.7L7.4 4.7H5.6z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg {...f}>
          <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.06c.53-1 1.83-2.06 3.76-2.06 4.02 0 4.76 2.65 4.76 6.08V21h-4v-5.2c0-1.24-.02-2.84-1.73-2.84-1.73 0-2 1.35-2 2.75V21h-4z" />
        </svg>
      );
    case "github":
      return (
        <svg {...f}>
          <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
        </svg>
      );
    case "huggingface":
      return <span className={`${className} inline-grid place-items-center text-[13px] leading-none`} aria-hidden="true">🤗</span>;
    case "mastodon":
      return (
        <svg {...f}>
          <path d="M21.3 13.9c-.3 1.6-2.8 3.3-5.6 3.6-1.5.2-2.9.3-4.5.3-2.5-.1-4.5-.6-4.5-.6v.7c.4 2.6 2.6 2.8 4.8 2.8 2.1.1 4-.5 4-.5l.1 1.9s-1.5.8-4.1 1c-1.4.1-3.2 0-5.3-.6C1.6 21.3.9 17 .8 12.7V9.2c0-4.4 2.9-5.7 2.9-5.7C5.2 2.8 7.7 2.5 10.3 2.5h.1c2.6 0 5.1.3 6.6 1 0 0 2.9 1.3 2.9 5.7 0 0 0 3.2-.4 5.4h1.8ZM17.3 8.6c0-1.1-.3-2-.8-2.6-.6-.7-1.4-1-2.4-1-1.1 0-2 .4-2.5 1.3l-.5.9-.6-.9C10 5.4 9.2 5 8 5c-1 0-1.8.3-2.4 1-.5.6-.8 1.5-.8 2.6v5.4H7V8.8c0-1.1.5-1.7 1.4-1.7 1 0 1.6.7 1.6 2v2.9h2.1V9.1c0-1.3.5-2 1.6-2 .9 0 1.4.6 1.4 1.7V14h2.1z" />
        </svg>
      );
    default:
      return <LinkIcon className={className} />;
  }
}

/** "x.com/example" from "https://x.com/example/" */
export const shortUrl = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");
