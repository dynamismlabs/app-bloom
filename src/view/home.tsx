/**
 * Bloom's home: every part of Bloom on one page, each with what it's for and where it stands, so
 * the person sees what's here before choosing. It's where Bloom opens (`/`). The sidebar still
 * leads to each part, but on a narrow window or inside an assistant's view it's easy to miss.
 */
import React from "react";
import { sections, type Section } from "../bloom/fields";
import type { FoodProgress } from "../bloom/store";
import type { BabyName, Child, Entry } from "../schema";
import { dayLabel } from "./format";
import { NoChild } from "./journal";
import { Card, cx, Hero, Icon, Progress, type IconName } from "./ui";

const tools: { section: Section; icon: IconName; text: string; forChild: boolean }[] = [
  { section: "names", icon: "heart", text: "Keep a shortlist, mark favorites, browse the year's popular names and ask for ideas.", forChild: false },
  { section: "foods", icon: "apple", text: "Track the foods your baby tries and how they liked them, toward your goal.", forChild: true },
  { section: "logs", icon: "clock", text: "Note sleep, feeds, diapers and the rest of each day.", forChild: true },
  { section: "milestones", icon: "flag", text: "Write down each first, with its date and what happened.", forChild: true },
];

export function HomeSection({ child, hasChildren, picker, names, progress, latestLog, latestMilestone, onOpen, onAddChild }: {
  child?: Child; hasChildren: boolean; picker: React.ReactNode; names?: BabyName[]; progress?: FoodProgress;
  latestLog?: Entry; latestMilestone?: Entry; onOpen(section: Section): void; onAddChild(): void;
}) {
  const favorites = names?.filter((name) => name.status === "favorite" || name.status === "chosen").length ?? 0;
  const summary: Record<Section, React.ReactNode> = {
    names: names === undefined ? null : names.length ? `${names.length} ${names.length === 1 ? "name" : "names"} on the shortlist${favorites ? `, ${favorites} ${favorites === 1 ? "favorite" : "favorites"}` : ""}` : "No names yet",
    foods: !child ? null : progress ? <span className="block space-y-2">
      <span className="block">{progress.tried} of {progress.goal} foods tried</span>
      <Progress value={progress.tried} max={progress.goal} label={`${child.name}'s first foods`} />
    </span> : null,
    logs: !child ? null : latestLog ? `Last: ${latestLog.title} · ${dayLabel(latestLog.date)}` : "Nothing logged yet",
    milestones: !child ? null : latestMilestone ? `Latest: ${latestMilestone.title} · ${dayLabel(latestMilestone.date)}` : "No milestones yet",
  };
  return <>
    {/* No badge: the menu and the top bar already say Home. */}
    <Hero icon="home" tone="yellow" title="Welcome to" accent="Bloom"
      subtitle="Baby names, first foods, daily rhythms and milestones. Choose where to start.">
      {hasChildren && picker && <div className="w-full max-w-xs">{picker}</div>}
    </Hero>
    {!hasChildren && <Card as="section" aria-label="Your family" className="mb-6"><NoChild onAddChild={onAddChild} /></Card>}
    <ul aria-label="Everything in Bloom" className="grid gap-4 sm:grid-cols-2">
      {tools.map((tool) => {
        const waiting = tool.forChild && !hasChildren;
        return <li key={tool.section}>
          <button type="button" onClick={() => onOpen(tool.section)}
            className={cx("flex h-full w-full flex-col gap-3 rounded-xl border bg-card p-5 text-left text-card-foreground shadow-sm transition-colors hover:border-primary hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}>
            <span className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-badge-yellow text-badge-yellow-foreground"><Icon name={tool.icon} className="h-5 w-5" /></span>
              <span className="font-title text-lg font-semibold">{sections[tool.section]}</span>
            </span>
            <span className="text-sm text-muted-foreground">{tool.text}</span>
            <span className="mt-auto text-sm">{waiting ? <span className="text-muted-foreground">Add a child to start</span> : summary[tool.section]}</span>
            <span className="flex items-center gap-1 text-sm font-medium text-badge-yellow-foreground">Open {sections[tool.section].toLowerCase()}<span aria-hidden>→</span></span>
          </button>
        </li>;
      })}
    </ul>
  </>;
}
