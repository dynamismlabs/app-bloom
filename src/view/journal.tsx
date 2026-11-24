/**
 * Daily logs and milestones: one card per child, as the hosted Bloom's trackers were, with the
 * child's entries newest first. EntryCard is shared with the first-food timeline.
 */
import React from "react";
import { logTypes, reactions, type Kind } from "../bloom/fields";
import type { Child, Entry } from "../schema";
import { dayLabel, label, reactionFaces, timeLabel } from "./format";
import { buttonClass, Card, cx, Empty, fieldClass, Hero, Icon, SearchField, type IconName } from "./ui";

const copy: Record<Exclude<Kind, "food">, { badge: string; icon: IconName; title: string; accent: string; subtitle: string; card: string; add: string; empty: string; emptyText: string }> = {
  log: {
    badge: "Daily Logs", icon: "clock", title: "Your Baby’s", accent: "Day",
    subtitle: "Naps, feeds, diapers and the everyday details, kept in one place.",
    card: "Daily Logs", add: "Add a log", empty: "No logs yet", emptyText: "Start with a nap, a feed or a diaper. An assistant can add them too.",
  },
  milestone: {
    badge: "Milestones", icon: "flag", title: "Every Little", accent: "Milestone",
    subtitle: "First smiles, first words, first steps: the moments you want to remember.",
    card: "Milestones", add: "Add a milestone", empty: "No milestones yet", emptyText: "Write down a first, with its date and what happened.",
  },
};

export function JournalSection({ kind, child, picker, hasChildren, loading, entries, total, filter, setFilter, query, setQuery, selected, onChoose, onEdit, onAddChild }: {
  kind: Kind; child?: Child; picker: React.ReactNode; hasChildren: boolean; loading: boolean; entries: Entry[]; total: number;
  filter: string; setFilter(value: string): void; query: string; setQuery(value: string): void;
  selected: string; onChoose(id: string): void; onEdit(record?: Entry): void; onAddChild(): void;
}) {
  const text = copy[kind === "food" ? "log" : kind];
  return <>
    <Hero badge={text.badge} icon={text.icon} tone="yellow" title={text.title} accent={text.accent} subtitle={text.subtitle} />
    <Card as="section" aria-label={text.card} className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
        <h2 className="font-title text-xl font-semibold">{text.card}</h2>
        {picker}
        {hasChildren && <button type="button" className={cx(buttonClass.primary, "sm:ml-auto")} onClick={() => onEdit()}><Icon name="plus" />{text.add}</button>}
      </div>
      {!hasChildren ? <NoChild onAddChild={onAddChild} />
        : <div className="p-4 md:p-6">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {kind === "log"
              ? <label className="sm:w-56"><span className="sr-only">Log type</span><select aria-label="Log type" className={fieldClass} value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="all">Every log</option>{Object.entries(logTypes).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
              </select></label>
              : <h3 className="text-lg font-medium">{child ? `${child.name}’s milestones` : "Milestones"}</h3>}
            <SearchField label="Search" placeholder="Search…" value={query} onChange={setQuery} className="sm:w-56" />
          </div>
          {loading && !entries.length ? <p className="loading" role="status">Opening the journal…</p>
            : entries.length ? <ul className="space-y-3">{entries.map((entry) => <li key={entry.id}>
              <EntryCard entry={entry} selected={selected === entry.id} onChoose={() => onChoose(entry.id)} onEdit={() => onEdit(entry)}
                leading={<span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon name={text.icon} className="h-5 w-5" /></span>} />
            </li>)}
              {total === 500 && <li className="notice">Showing the latest 500 entries. An assistant can read older dates with the journal tools.</li>}
            </ul>
            : <Empty icon={text.icon} title={query || filter !== "all" ? "Nothing matches" : text.empty} text={query || filter !== "all" ? "Try another word or type." : text.emptyText}>
              {!query && filter === "all" && <button type="button" className={buttonClass.primary} onClick={() => onEdit()}><Icon name="plus" />{text.add}</button>}
            </Empty>}
        </div>}
    </Card>
  </>;
}

export function NoChild({ onAddChild }: { onAddChild(): void }) {
  return <Empty icon="baby" title="Who’s growing with you?" text="Add a child to start their first foods, daily logs and milestones.">
    <button type="button" className={buttonClass.primary} onClick={onAddChild}><Icon name="plus" />Add a child</button>
  </Empty>;
}

/** One food, log or milestone, as the hosted Bloom's timeline cards: a picture or icon, the details, the day on the right. */
export function EntryCard({ entry, leading, selected, onChoose, onEdit }: { entry: Entry; leading: React.ReactNode; selected: boolean; onChoose(): void; onEdit(): void }) {
  return <article data-record={entry.id} className={cx("rounded-xl border bg-card p-4 shadow-sm transition-shadow", selected && "selected ring-2 ring-primary")}>
    <div className="flex items-start gap-4">
      {leading}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <button type="button" className="min-w-0 text-left" aria-pressed={selected} onClick={onChoose}>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <h4 className="break-words font-medium">{entry.title}</h4>
              {entry.kind === "food" && entry.reaction && <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", entry.reaction === "allergy" ? "bg-passed-soft text-passed" : "bg-muted text-muted-foreground")}>
                <span aria-hidden="true">{reactionFaces[entry.reaction]}</span>{label(reactions, entry.reaction)}
              </span>}
              {entry.kind === "log" && entry.logType && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{label(logTypes, entry.logType)}</span>}
            </div>
            {entry.amount && <p className="mb-1 text-sm text-muted-foreground">{entry.kind === "food" ? "Amount: " : ""}{entry.amount}</p>}
          </button>
          <div className="flex shrink-0 items-start gap-2">
            <div className="text-right">
              <div className="text-sm font-medium text-muted-foreground">{dayLabel(entry.date)}</div>
              {entry.time && <div className="text-xs text-muted-foreground">{timeLabel(entry.time)}</div>}
            </div>
            <button type="button" className={buttonClass.icon} aria-label={`Edit ${entry.title}`} onClick={onEdit}><Icon name="pencil" className="h-3.5 w-3.5" /></button>
          </div>
        </div>
        {entry.notes && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{entry.notes}</p>}
      </div>
    </div>
  </article>;
}
