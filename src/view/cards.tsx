/**
 * The cards Bloom's `show_*` tools draw in a chat, in the app's look on the host's background. A
 * card is a snapshot of what the model asked for: it updates its own rows after the person changes
 * one, and opens the whole app at a record.
 */
import React, { useEffect, useState } from "react";
import { ViewCard, useAppClient } from "@app-builder/core/react";
import { genders, logTypes, nameStatuses, reactions } from "../bloom/fields";
import { popularity, popularYear } from "../bloom/popular-names";
import type { FoodProgress } from "../bloom/store";
import type { BabyName, Child, Entry } from "../schema";
import { FoodPicture } from "./food-picture";
import { dayLabel, label, reactionFaces, readableDate, timeLabel } from "./format";
import { cx, Icon, Progress } from "./ui";

const row = "flex items-center gap-3 border-b py-2.5 last:border-b-0";

function OpenButton({ path, title }: { path: string; title: string }) {
  const client = useAppClient();
  if (!client.view?.canFullscreen) return null;
  return <button type="button" className="text-button shrink-0 !text-xs" aria-label={`Open ${title}`} onClick={() => void client.openFullscreen(path).catch(() => {})}>Open</button>;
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
    {items.length ? <ul>{items.map((name) => {
      const rank = popularity(name.name)[0];
      return <li key={name.id} className={cx(row, busy === name.id && "opacity-60")}>
        <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", name.status === "chosen" ? "bg-winner-soft text-winner" : name.status === "favorite" ? "bg-liked-soft text-liked" : name.status === "passed" ? "bg-passed-soft text-passed" : "bg-muted text-muted-foreground")} aria-hidden="true">
          <Icon name={name.status === "chosen" ? "crown" : name.status === "passed" ? "thumbsDown" : name.status === "favorite" ? "thumbsUp" : "heart"} className="h-3.5 w-3.5" />
        </span>
        <button type="button" className="flex min-w-0 flex-1 flex-col text-left" onClick={() => client.select({ id: name.id, title: name.name })}>
          <strong className="truncate font-semibold">{name.name}</strong>
          <span className="truncate text-xs text-muted-foreground">{[genders[name.gender], name.meaning, rank && `#${rank.rank} for ${rank.list} in ${popularYear}`].filter(Boolean).join(" · ")}</span>
        </button>
        <OpenButton path={`/names/${name.id}`} title={name.name} />
        <select aria-label={`Status of ${name.name}`} className="h-8 shrink-0 rounded-md border border-input bg-transparent px-2 text-xs shadow-sm" value={name.status} disabled={busy === name.id} onChange={async (event) => {
          setBusy(name.id); setError("");
          try {
            const updated = await client.call<BabyName>("update_baby_name", { id: name.id, expectedUpdatedAt: name.updatedAt, status: event.target.value });
            setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
            client.didChange(`Marked ${updated.name} as ${nameStatuses[updated.status].toLowerCase()}`);
          } catch (error) { setError((error as Error).message); } finally { setBusy(""); }
        }}>{Object.entries(nameStatuses).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>
      </li>;
    })}</ul> : <p className="view-empty">No names match.</p>}
  </ViewCard>;
}

/** show_bloom_journal: foods, logs and milestones, newest first. */
export function JournalCard({ data }: { data: { title: string; entries: (Entry & { childName: string })[]; more: boolean } }) {
  const client = useAppClient();
  useEffect(() => () => client.select(null), [client.select]);
  return <ViewCard title={data.title} count={data.entries.length ? `${data.entries.length}${data.more ? "+" : ""}` : undefined} footer={data.more ? "More in Bloom." : undefined}>
    {data.entries.length ? <ul>{data.entries.map((entry) => <li key={entry.id} className={row}>
      {entry.kind === "food" ? <FoodPicture name={entry.title} round className="h-9 w-9" />
        : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon name={entry.kind === "log" ? "clock" : "flag"} className="h-4 w-4" /></span>}
      <button type="button" className="flex min-w-0 flex-1 flex-col text-left" onClick={() => client.select({ id: entry.id, title: entry.title })}>
        <strong className="truncate font-medium">{entry.title}{entry.kind === "food" && entry.reaction && <span className="ml-1.5" aria-hidden="true">{reactionFaces[entry.reaction]}</span>}</strong>
        <span className="truncate text-xs text-muted-foreground">{[dayLabel(entry.date) + (entry.time ? ` · ${timeLabel(entry.time)}` : ""), entry.childName,
          entry.kind === "log" ? label(logTypes, entry.logType) : entry.kind === "food" ? label(reactions, entry.reaction) : "Milestone", entry.amount].filter(Boolean).join(" · ")}</span>
      </button>
      <OpenButton path={`/entries/${entry.id}`} title={entry.title} />
    </li>)}</ul> : <p className="view-empty">No entries match.</p>}
  </ViewCard>;
}

/** show_food_progress: distinct foods against the goal, with the latest foods' pictures. */
export function FoodProgressCard({ data }: { data: { title: string; child: Child; progress: FoodProgress } }) {
  const { progress, child } = data;
  const recent = progress.foods.slice(0, 8);
  return <ViewCard title={data.title} footer={<OpenButton path={`/children/${child.id}/foods`} title={`${child.name}'s first foods`} />}>
    <div className="grid gap-2">
      <p className="text-sm"><strong className="font-title text-2xl font-bold">{progress.tried}</strong> of {progress.goal} foods{progress.goalDate ? ` before ${readableDate(progress.goalDate)}` : ""}</p>
      <Progress value={progress.tried} max={Math.max(progress.goal, progress.tried)} label="Foods tried" />
      <p className="text-xs text-muted-foreground">{(Object.keys(reactions) as (keyof typeof reactions)[]).filter((key) => progress.reactions[key]).map((key) => `${reactionFaces[key]} ${progress.reactions[key]} ${reactions[key].toLowerCase()}`).join(" · ") || "Nothing logged yet."}</p>
    </div>
    {recent.length > 0 && <ul>{recent.map((food) => <li key={food.name} className={row}>
      <FoodPicture name={food.name} round className="h-9 w-9" />
      <span className="flex min-w-0 flex-1 flex-col">
        <strong className="truncate font-medium">{food.name}</strong>
        <span className="truncate text-xs text-muted-foreground">{[food.category, `${reactionFaces[food.reaction] ?? ""} ${label(reactions, food.reaction)}`.trim(), `first ${readableDate(food.firstDate)}`].filter(Boolean).join(" · ")}</span>
      </span>
    </li>)}</ul>}
  </ViewCard>;
}
