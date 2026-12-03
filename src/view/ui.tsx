/**
 * Small pieces the screens share, in the hosted Bloom's look (shadcn/ui on Tailwind: stone neutrals,
 * a yellow primary, Poppins headings over Inter). The theme's colors are in src/styles.css, so the
 * same classes work light and dark, in the browser and inside a host.
 */
import React from "react";

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

/** shadcn's button looks, as classes, for plain buttons and links. */
export const buttonClass = {
  primary: "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50",
  outline: "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-input bg-background px-4 text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50",
  ghost: "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50",
  small: "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-input bg-background px-3 text-xs font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50",
  icon: "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-input bg-background shadow-sm transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50",
};
export const fieldClass = "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring";

export function Card({ as: Tag = "div", className, children, ...rest }: React.HTMLAttributes<HTMLElement> & { as?: "section" | "article" | "div" }) {
  return <Tag className={cx("rounded-xl border bg-card text-card-foreground shadow-sm", className)} {...rest}>{children}</Tag>;
}

/** The hosted Bloom's segmented filter (shadcn Tabs). */
export function Segments({ label, value, options, onChange, className }: { label: string; value: string; options: Record<string, React.ReactNode>; onChange(value: string): void; className?: string }) {
  return <div role="group" aria-label={label} className={cx("inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-muted p-1 text-muted-foreground", className)}>
    {Object.entries(options).map(([key, text]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
      className={cx("inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors", value === key ? "bg-background text-foreground shadow-sm" : "hover:text-foreground")}>{text}</button>)}
  </div>;
}

export function SearchField({ label, value, onChange, placeholder, className }: { label: string; value: string; onChange(value: string): void; placeholder: string; className?: string }) {
  return <label className={cx("relative block", className)}>
    <span className="sr-only">{label}</span>
    <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    <input type="search" className={cx(fieldClass, "pl-9")} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
  </label>;
}

export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-3 w-full overflow-hidden rounded-full bg-primary/20">
    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
  </div>;
}

/** A section's heading, as the hosted Bloom's pages open: a badge, a Poppins title with its last words in yellow, a line under it. */
export function Hero({ badge, icon, tone, title, accent, subtitle, children }: {
  badge?: string; icon: IconName; tone: "green" | "yellow"; title: string; accent: string; subtitle: string; children?: React.ReactNode;
}) {
  return <div className="flex flex-col items-center gap-4 pb-8 pt-2 text-center">
    {badge && <span className={cx("inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold", tone === "green" ? "bg-badge-green text-badge-green-foreground" : "bg-badge-yellow text-badge-yellow-foreground")}>
      <Icon name={icon} className="h-4 w-4" />{badge}
    </span>}
    <h1 className="font-title text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{title} <span className="text-primary">{accent}</span></h1>
    <p className="max-w-xl text-base text-muted-foreground">{subtitle}</p>
    {children}
  </div>;
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: React.ReactNode }) {
  return <div className="flex flex-col items-center px-6 py-14 text-center">
    <Icon name={icon} className="mb-4 h-12 w-12 text-muted-foreground" />
    <h2 className="mb-2 text-lg font-medium">{title}</h2>
    <p className="mb-5 max-w-sm text-muted-foreground">{text}</p>
    {children}
  </div>;
}

const paths = {
  home: <path d="M4 11 12 4.5 20 11v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1Z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5 9.5 17 19 7.5" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></>,
  heart: <path d="M12 20s-7.5-4.4-7.5-10.1A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.3C19.5 15.6 12 20 12 20Z" />,
  apple: <><path d="M12 7.2c-1.6-1.1-3.7-1.3-5.2-.2-2.4 1.7-2.6 5.6-1 9.2 1.3 2.9 3.6 4.8 6.2 3.8 2.6 1 4.9-.9 6.2-3.8 1.6-3.6 1.4-7.5-1-9.2-1.5-1.1-3.6-.9-5.2.2Z" /><path d="M12 7.2c0-2 .9-3.6 2.8-4.2" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></>,
  flag: <path d="M5 21V4h11.5l-2.2 4 2.2 4H5" />,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  thumbsUp: <path d="M7.5 10.5v9.5H4.5v-9.5h3Zm0 0 3.8-7.5c1.5 0 2.6 1 2.6 2.5V9h4.6a2 2 0 0 1 2 2.4l-1.3 6.9a2 2 0 0 1-2 1.7H7.5" />,
  thumbsDown: <path d="M7.5 13.5V4H4.5v9.5h3Zm0 0 3.8 7.5c1.5 0 2.6-1 2.6-2.5V15h4.6a2 2 0 0 0 2-2.4l-1.3-6.9a2 2 0 0 0-2-1.7H7.5" />,
  crown: <path d="M4 19h16M5 16 4 7l4.6 3.6L12 5l3.4 5.6L20 7l-1 9H5Z" />,
  trending: <path d="m3 17 6-6 4 4 8-8M15 7h6v6" />,
  pencil: <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4" />,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14a6.5 6.5 0 0 1 3 6" /></>,
  bowl: <><path d="M3.5 12h17a8.5 8.5 0 0 1-17 0Z" /><path d="M8 12a4 4 0 0 1 8 0" /></>,
  download: <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14" />,
  baby: <><circle cx="12" cy="8.5" r="4.5" /><path d="M4.5 21a7.5 7.5 0 0 1 15 0M10.5 9h.01M13.5 9h.01" /></>,
};
export type IconName = keyof typeof paths;

export function Icon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={cx("shrink-0", className)} aria-hidden="true">{paths[name]}</svg>;
}

/** The hosted Bloom's logo: its yellow mark and the wordmark in the text color. */
export function Logo({ className }: { className?: string }) {
  return <svg viewBox="0 0 1517 405" fill="none" role="img" aria-label="Bloom" className={className}>
    <path fill="#FACC15" d="M289 145.147C289 80.3684 236.355 27.6646 171.648 27.6646H66.9322L32.0103 3.61505C25.7109 -0.726887 17.599 -1.18998 10.8496 2.40119C4.10024 5.99236 -0.0618004 12.9746 0.000694034 20.6324L0.975492 145.147C0.975492 165.956 6.41262 185.513 15.9368 202.481C6.41262 219.435 0.975492 238.968 0.975492 259.752L0.000694034 384.366C-0.0618004 392.024 4.10024 399.006 10.8496 402.598C13.8744 404.199 17.1616 405 20.4363 405C24.486 405 28.5231 403.786 32.0103 401.384L66.9322 377.334H171.648C236.355 377.334 289 324.63 289 259.852C289 239.03 283.563 219.473 274.039 202.506C283.563 185.538 289 165.968 289 145.16V145.147ZM27.2357 145.034L26.3483 31.5936L53.5459 50.3252C56.9706 52.6776 60.9703 53.9289 65.1324 53.9289H171.66C221.893 53.9289 262.765 94.8457 262.765 145.135C262.765 156.959 260.478 168.246 256.378 178.619C235.005 156.283 204.932 142.357 171.673 142.357H118.353C85.0931 142.357 55.0207 156.283 33.6476 178.594C29.5355 168.196 27.2482 156.884 27.2482 145.022L27.2357 145.034ZM242.417 202.493C225.706 223.127 200.195 236.34 171.648 236.34H118.328C89.7926 236.34 64.2824 223.127 47.5714 202.481C64.2824 181.86 89.7926 168.646 118.328 168.646H171.648C200.195 168.646 225.693 181.86 242.417 202.493ZM262.752 259.852C262.752 310.141 221.881 351.057 171.648 351.057H65.1199C60.9703 351.057 56.9581 352.309 53.5334 354.661L26.3233 373.405L27.2108 259.864C27.2108 248.04 29.4981 236.753 33.5977 226.38C54.9708 248.715 85.043 262.642 118.303 262.642H171.623C204.882 262.642 234.955 248.715 256.328 226.38C260.44 236.753 262.715 248.052 262.715 259.864L262.752 259.852Z" />
    <path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M1444.26 140.71C1413.76 140.71 1387.94 156.408 1378.56 181.515C1366.83 156.403 1342.97 140.71 1313.63 140.71C1287.82 140.71 1266.7 153.662 1256.53 173.666V145.417H1217.81V348.288H1256.53V221.542C1256.53 193.68 1276.87 174.454 1305.81 174.454C1331.23 174.454 1348.83 195.255 1348.83 225.075V348.293H1386.77V221.542C1386.77 193.68 1407.11 174.454 1436.05 174.454C1461.47 174.454 1479.07 195.255 1479.07 225.075V348.293H1517V219.193C1517 173.28 1486.5 140.71 1444.26 140.71ZM1066.85 319.251C1029.7 319.251 998.8 286.295 998.8 246.659C998.8 207.42 1029.7 174.454 1066.85 174.454C1103.22 174.454 1134.12 207.42 1134.12 246.659C1134.12 286.29 1103.22 319.251 1066.85 319.251ZM1066.85 353C1124.34 353 1172.84 304.341 1172.84 246.659C1172.84 188.977 1124.34 140.71 1066.85 140.71C1008.97 140.71 960.081 188.977 960.081 246.659C960.086 304.341 1008.97 353 1066.85 353ZM819.676 319.251C782.523 319.251 751.627 286.295 751.627 246.659C751.627 207.42 782.523 174.454 819.676 174.454C856.049 174.454 886.945 207.42 886.945 246.659C886.945 286.29 856.049 319.251 819.676 319.251ZM819.676 353C877.172 353 925.664 304.341 925.664 246.659C925.664 188.977 877.172 140.71 819.676 140.71C761.796 140.71 712.908 188.977 712.908 246.659C712.908 304.341 761.796 353 819.676 353ZM629.213 348.288H667.542V74H629.213V348.288ZM405.504 313.364V224.679H489.594C519.705 224.679 540.827 243.126 540.827 269.022C540.827 294.922 519.705 313.364 489.594 313.364H405.504ZM405.504 190.935V113.631H483.722C510.707 113.631 529.868 130.111 529.868 152.478C529.868 174.846 510.707 190.935 483.722 190.935H405.504ZM366 348.288H498.582C546.689 348.288 581.106 318.077 581.106 274.908C581.106 245.084 563.115 220.754 531.829 205.448C556.077 191.718 570.158 174.058 570.158 145.809C570.158 106.57 538.476 78.7074 493.505 78.7074H366.005V348.288H366Z" />
  </svg>;
}
