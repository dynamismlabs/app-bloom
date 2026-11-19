/**
 * The cards Bloom's `show_*` tools draw in a chat. A card is a snapshot of
 * what the model asked for: it updates its own rows after the person changes
 * one, and opens the whole app at a record.
 */
import React, { useEffect, useState } from "react";
import { ViewCard, useAppClient } from "@app-builder/core/react";
import { genders, logTypes, nameStatuses, reactions } from "../bloom/fields";
import type { FoodProgress } from "../bloom/store";
import type { BabyName, Child, Entry } from "../schema";
import { readableDate } from "./workspace";

const label = <T extends Record<string, string>>(labels: T, key: string) => labels[key as keyof T] ?? key;

function OpenButton({ path, title }: { path: string; title: string }) {
  const client = useAppClient();
  if (!client.view?.canFullscreen) return null;
  return <button type="button" className="text-button view-row-open" aria-label={`Open ${title}`} onClick={() => void client.openFullscreen(path).catch(() => {})}>Open</button>;
}

/** show_baby_names: names whose status can change in place. */
export function NamesCard({ data }: { data: { title: string; names: BabyName[]; more: boolean } }) {
  const client = useAppClient();
  const [items, setItems] = useState(data.names);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { setItems(data.names); }, [data.names]);
  useEffect(() => () => client.select(null), [client.select]);
  return <ViewCard title={data.title} count={items.length ? `${items.length}${data.more ? "+" : ""}` : undefined} footer={data.more ? "More on the shortlist in Bloom." : undefined}>
    {error && <p role="alert" className="error">{error}</p>}
    {items.length ? <ul className="view-list">{items.map((name) => <li key={name.id} className={busy === name.id ? "view-row busy" : "view-row"}>
      <span className={`view-mark status-${name.status}`} aria-hidden="true">{name.status === "favorite" ? "♥" : name.status === "chosen" ? "✳" : "♡"}</span>
      <button type="button" className="view-row-body" onClick={() => client.select({ id: name.id, title: name.name })}>
        <strong>{name.name}</strong><span>{[genders[name.gender], name.origin, name.meaning].filter(Boolean).join(" · ")}</span>
      </button>
      <OpenButton path={`/names/${name.id}`} title={name.name} />
      <select aria-label={`Status of ${name.name}`} value={name.status} disabled={busy === name.id} onChange={async (event) => {
        setBusy(name.id); setError("");
        try {
          const updated = await client.call<BabyName>("update_baby_name", { id: name.id, expectedUpdatedAt: name.updatedAt, status: event.target.value });
          setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
          client.didChange(`Marked ${updated.name} as ${nameStatuses[updated.status].toLowerCase()}`);
        } catch (error) { setError((error as Error).message); } finally { setBusy(""); }
      }}>{Object.entries(nameStatuses).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>
    </li>)}</ul> : <p className="view-empty">No names match.</p>}
  </ViewCard>;
}

/** show_bloom_journal: foods, logs and milestones, newest first. */
export function JournalCard({ data }: { data: { title: string; entries: (Entry & { childName: string })[]; more: boolean } }) {
  const client = useAppClient();
  useEffect(() => () => client.select(null), [client.select]);
  return <ViewCard title={data.title} count={data.entries.length ? `${data.entries.length}${data.more ? "+" : ""}` : undefined} footer={data.more ? "More in Bloom." : undefined}>
    {data.entries.length ? <ul className="view-list">{data.entries.map((entry) => <li key={entry.id} className="view-row">
      <button type="button" className="view-row-body" onClick={() => client.select({ id: entry.id, title: entry.title })}>
        <strong>{entry.title}</strong>
        <span>{[readableDate(entry.date) + (entry.time ? ` · ${entry.time}` : ""), entry.childName,
          entry.kind === "log" ? label(logTypes, entry.logType) : entry.kind === "food" ? label(reactions, entry.reaction) : "Milestone", entry.amount].filter(Boolean).join(" · ")}</span>
      </button>
      <OpenButton path={`/entries/${entry.id}`} title={entry.title} />
    </li>)}</ul> : <p className="view-empty">No entries match.</p>}
  </ViewCard>;
}

/** show_food_progress: distinct foods against the goal. */
export function FoodProgressCard({ data }: { data: { title: string; child: Child; progress: FoodProgress } }) {
  const { progress, child } = data;
  const recent = progress.foods.slice(0, 8);
  return <ViewCard title={data.title} footer={<OpenButton path={`/children/${child.id}/foods`} title={`${child.name}'s first foods`} />}>
    <div className="view-progress">
      <p><strong>{progress.tried}</strong> of {progress.goal} foods{progress.goalDate ? ` by ${readableDate(progress.goalDate)}` : ""}</p>
      <progress value={progress.tried} max={Math.max(progress.goal, progress.tried)} aria-label="Foods tried" />
      <p className="view-reactions">{(Object.keys(reactions) as (keyof typeof reactions)[]).filter((key) => progress.reactions[key]).map((key) => `${progress.reactions[key]} ${reactions[key].toLowerCase()}`).join(" · ") || "Nothing logged yet."}</p>
    </div>
    {recent.length > 0 && <ul className="view-list">{recent.map((food) => <li key={food.name} className="view-row">
      <span className="view-row-body"><strong>{food.name}</strong><span>{[food.category, label(reactions, food.reaction), `first ${readableDate(food.firstDate)}`].filter(Boolean).join(" · ")}</span></span>
    </li>)}</ul>}
  </ViewCard>;
}
