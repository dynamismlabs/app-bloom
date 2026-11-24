/**
 * Baby names, as the hosted Bloom's name picker showed them: name cards with a thumbs up (a
 * favorite), a thumbs down (passed on) and a crown for the one chosen, a summary of where the list
 * stands, name ideas from the person's own model, and the year's popular names to add from.
 */
import React, { useMemo, useState } from "react";
import { Form, Modal, useAppClient } from "@app-builder/core/react";
import { genders, nameStatuses, type NameStatus } from "../bloom/fields";
import { popularity, popularLists, popularSource, popularYear, type PopularList, type PopularName } from "../bloom/popular-names";
import type { BabyName } from "../schema";
import { label, message } from "./format";
import { buttonClass, Card, cx, Empty, Hero, Icon, Progress, SearchField, Segments } from "./ui";

const listGender: Record<PopularList, BabyName["gender"]> = { girls: "girl", boys: "boy" };
const nameKey = (name: string) => name.normalize("NFKC").trim().toLocaleLowerCase("en-US");
const rankLine = (name: string) => popularity(name).map((item) => `#${item.rank.toLocaleString()} for ${item.list}`).join(" · ");

/** Change a name's status, and tell the assistant. */
function useStatus(onChanged: (text: string) => Promise<void>) {
  const client = useAppClient();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const set = async (name: BabyName, status: NameStatus) => {
    setBusy(name.id); setError("");
    try {
      await client.call("update_baby_name", { id: name.id, expectedUpdatedAt: name.updatedAt, status });
      await onChanged(`Marked ${name.name} as ${label(nameStatuses, status).toLowerCase()}.`);
    } catch (error) { setError(message(error)); } finally { setBusy(""); }
  };
  return { busy, error, set };
}

export function NamesSection({ names, loading, query, setQuery, filter, setFilter, ideas, setIdeas, selected, onChoose, onEdit, onChanged }: {
  names: BabyName[]; loading: boolean; query: string; setQuery(value: string): void; filter: string; setFilter(value: string): void;
  ideas: boolean; setIdeas(value: boolean): void; selected: string; onChoose(id: string): void;
  onEdit(record?: BabyName, draft?: Partial<BabyName>): void; onChanged(text: string): Promise<void>;
}) {
  const [popular, setPopular] = useState(false);
  const status = useStatus(onChanged);
  const visible = names.filter((name) => (filter === "all" || name.status === filter)
    && `${name.name} ${name.origin} ${name.meaning} ${name.notes}`.toLowerCase().includes(query.toLowerCase()));
  const chosen = names.filter((name) => name.status === "chosen");
  const count = (value: NameStatus) => names.filter((name) => name.status === value).length;
  const decided = names.length - count("considering");
  return <>
    <Hero badge="Baby Name Picker" icon="heart" tone="yellow" title="Find the Perfect" accent="Name"
      subtitle="Gather the names you love, see what’s popular this year, and choose the one that fits.">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" className={buttonClass.primary} onClick={() => onEdit()}><Icon name="plus" />Add a name</button>
        <button type="button" className={buttonClass.outline} aria-expanded={ideas} onClick={() => setIdeas(!ideas)}>{ideas ? "Hide name ideas" : "Get name ideas"}</button>
        <button type="button" className={buttonClass.outline} onClick={() => setPopular(true)}><Icon name="trending" />Popular names</button>
      </div>
    </Hero>
    {ideas && <NameIdeas names={names} onAdd={(idea) => onEdit(undefined, idea)} />}
    {chosen.length > 0 && <Card className="mb-6 border-winner/50 bg-winner-soft p-5">
      <h2 className="flex items-center gap-2 font-title text-lg font-semibold text-winner-foreground"><Icon name="crown" className="h-5 w-5" />{chosen.length > 1 ? "Names chosen" : "Name chosen"}</h2>
      <p className="mt-2 text-2xl font-semibold">{chosen.map((name) => name.name).join(" · ")}</p>
      <p className="mt-1 text-sm text-muted-foreground">Change it any time from the name’s card.</p>
    </Card>}
    <Card as="section" aria-label="Your shortlist" className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
        <h2 className="font-title text-xl font-semibold">Your Shortlist</h2>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Segments label="Name status" value={filter} onChange={setFilter} options={{ all: "All", favorite: "Favorites", considering: "Considering", chosen: "Chosen", passed: "Passed" }} />
          <SearchField label="Find a name" placeholder="Find a name…" value={query} onChange={setQuery} className="sm:w-48" />
        </div>
      </div>
      {names.length > 0 && <div className="grid grid-cols-2 items-center gap-4 border-b p-4 sm:grid-cols-[auto_1fr_auto]">
        <div className="text-center sm:pr-4 sm:text-left">
          <div className="font-title text-3xl font-bold text-primary">{names.length}</div>
          <div className="text-sm text-muted-foreground">{names.length === 1 ? "name" : "names"} on your list</div>
        </div>
        <div className="col-span-2 space-y-2 sm:col-span-1">
          <div className="flex justify-between text-sm"><span className="font-medium">Names decided</span><span className="text-muted-foreground">{decided} of {names.length}</span></div>
          <Progress value={decided} max={names.length} label="Names decided" />
        </div>
        <div className="col-span-2 flex justify-center gap-5 sm:col-span-1 sm:pl-4">
          <Tally icon="thumbsUp" tone="liked" value={count("favorite") + count("chosen")} text="Liked" />
          <Tally icon="thumbsDown" tone="passed" value={count("passed")} text="Passed" />
          <Tally value={count("considering")} text="Deciding" />
        </div>
      </div>}
      <div className="p-4 md:p-6">
        {status.error && <p className="error mb-4" role="alert">{status.error}</p>}
        {loading && !names.length ? <p className="loading" role="status">Opening your shortlist…</p>
          : visible.length ? <div className="grid gap-3 md:grid-cols-2">{visible.map((name) => <NameCard key={name.id} name={name} selected={selected === name.id} busy={status.busy === name.id}
            onChoose={() => onChoose(name.id)} onEdit={() => onEdit(name)} onStatus={(value) => void status.set(name, value)} />)}</div>
          : <Empty icon="heart" title={query || filter !== "all" ? "No names match" : "Your shortlist starts here"}
            text={query || filter !== "all" ? "Try another name or status." : "Add a name you love, browse this year’s popular names, or get a few ideas."}>
            {!query && filter === "all" && <button type="button" className={buttonClass.primary} onClick={() => onEdit()}><Icon name="plus" />Add a name</button>}
          </Empty>}
      </div>
    </Card>
    <Card as="section" aria-label="Explore popular names" className="mt-6 p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-title text-lg font-semibold">Explore Popular Names</h2>
          <p className="mt-1 text-sm text-muted-foreground">The 1,000 names most given to girls and to boys born in the U.S. in {popularYear}. Like one to add it to your shortlist.</p>
        </div>
        <button type="button" className={buttonClass.outline} onClick={() => setPopular(true)}><Icon name="trending" />View popular names</button>
      </div>
    </Card>
    {popular && <PopularNames names={names} onClose={() => setPopular(false)} onChanged={onChanged} />}
  </>;
}

function Tally({ icon, tone, value, text }: { icon?: "thumbsUp" | "thumbsDown"; tone?: "liked" | "passed"; value: number; text: string }) {
  return <div className="text-center">
    <div className={cx("mx-auto flex h-8 w-8 items-center justify-center rounded-full", tone === "liked" ? "bg-liked-soft text-liked" : tone === "passed" ? "bg-passed-soft text-passed" : "bg-muted text-muted-foreground")}>
      <Icon name={icon ?? "heart"} />
    </div>
    <div className="mt-1 text-lg font-semibold leading-tight">{value}</div>
    <div className="text-xs text-muted-foreground">{text}</div>
  </div>;
}

function NameCard({ name, selected, busy, onChoose, onEdit, onStatus }: { name: BabyName; selected: boolean; busy: boolean; onChoose(): void; onEdit(): void; onStatus(status: NameStatus): void }) {
  const liked = name.status === "favorite" || name.status === "chosen";
  const ranks = rankLine(name.name);
  return <article data-record={name.id} className={cx("relative rounded-xl border bg-card p-4 shadow-sm transition-all",
    name.status === "favorite" && "bg-liked-soft ring-2 ring-liked", name.status === "chosen" && "bg-winner-soft ring-2 ring-winner",
    name.status === "passed" && "opacity-75", selected && "selected outline-2 outline-offset-4 outline-foreground")}>
    <div className="mb-3 flex items-start justify-between gap-3">
      <button type="button" className="flex min-w-0 items-center gap-2 text-left" aria-pressed={selected} onClick={onChoose}>
        <h3 className="truncate text-lg font-semibold">{name.name}</h3>
        {name.status === "favorite" && <Icon name="heart" className="h-4 w-4 fill-liked text-liked" />}
        {name.status === "chosen" && <Icon name="crown" className="h-4 w-4 fill-winner text-winner" />}
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {liked && <button type="button" disabled={busy} aria-pressed={name.status === "chosen"} aria-label={name.status === "chosen" ? `Unchoose ${name.name}` : `Choose ${name.name}`}
          onClick={() => onStatus(name.status === "chosen" ? "favorite" : "chosen")}
          className={cx(buttonClass.small, "border-winner text-winner-foreground", name.status === "chosen" && "bg-winner text-white hover:bg-winner/90")}>
          <Icon name="crown" className="h-3 w-3" />{name.status === "chosen" ? "Chosen" : "Choose"}
        </button>}
        <button type="button" disabled={busy} aria-pressed={liked} aria-label={`Favorite ${name.name}`} onClick={() => onStatus(liked ? "considering" : "favorite")}
          className={cx(buttonClass.icon, liked ? "border-liked bg-liked text-white hover:bg-liked/90" : "hover:border-liked hover:text-liked")}><Icon name="thumbsUp" className="h-3.5 w-3.5" /></button>
        <button type="button" disabled={busy} aria-pressed={name.status === "passed"} aria-label={`Pass on ${name.name}`} onClick={() => onStatus(name.status === "passed" ? "considering" : "passed")}
          className={cx(buttonClass.icon, name.status === "passed" ? "border-passed bg-passed text-white hover:bg-passed/90" : "hover:border-passed hover:text-passed")}><Icon name="thumbsDown" className="h-3.5 w-3.5" /></button>
        <button type="button" aria-label={`Edit ${name.name}`} onClick={onEdit} className={buttonClass.icon}><Icon name="pencil" className="h-3.5 w-3.5" /></button>
      </div>
    </div>
    <div className="space-y-1.5 text-sm text-muted-foreground">
      <p><span className="font-medium text-foreground/80">Gender:</span> {genders[name.gender]} · <span className="font-medium text-foreground/80">Status:</span> {nameStatuses[name.status]}</p>
      {name.meaning && <p><span className="font-medium text-foreground/80">Meaning:</span> {name.meaning}</p>}
      {name.origin && <p><span className="font-medium text-foreground/80">Origin:</span> {name.origin}</p>}
      {ranks && <p><span className="font-medium text-foreground/80">Popularity:</span> {ranks} in {popularYear}</p>}
      {name.notes && <p className="whitespace-pre-wrap break-words">{name.notes}</p>}
    </div>
  </article>;
}

/** Name ideas from the person's own model, through Ri (suggest_baby_names). Nothing is saved until they add one. */
function NameIdeas({ names, onAdd }: { names: BabyName[]; onAdd(idea: Partial<BabyName>): void }) {
  const client = useAppClient();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ status: string; message: string; names: { name: string; gender: BabyName["gender"]; why: string }[] } | null>(null);
  const [error, setError] = useState("");
  const saved = new Set(names.map((name) => nameKey(name.name)));
  return <Card as="section" aria-label="Name ideas" className="mx-auto mb-6 max-w-2xl p-5 sm:p-6">
    <h2 className="text-center font-title text-2xl font-semibold">Get Started</h2>
    <p className="mb-5 mt-1 text-center text-muted-foreground">Tell your model about your baby and what you’re looking for in a name.</p>
    <Form onSubmit={async (form) => {
      setBusy(true); setError("");
      try { setResult(await client.call("suggest_baby_names", { wishes: String(form.get("wishes") ?? ""), gender: String(form.get("gender") ?? "any"), siblings: form.get("siblings") === "on" })); }
      catch (error) { setError(message(error)); } finally { setBusy(false); }
    }}>
      <label>What kind of names are you looking for?<textarea name="wishes" rows={3} maxLength={1000} placeholder="Traditional or modern, short and soft, a nod to a grandparent, easy to spell…" /></label>
      <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />Optional for better suggestions<span className="h-px flex-1 bg-border" /></div>
      <label className="sm:max-w-[50%]">Name gender<select name="gender" defaultValue="any"><option value="any">Any</option>{Object.entries(genders).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
      <label className="choice"><input type="checkbox" name="siblings" defaultChecked /> Consider other children’s names</label>
      <p className="hint">Ideas come from your own model through Ri. Bloom keeps only the names you add.</p>
      <button type="submit" className={cx(buttonClass.primary, "w-full")} disabled={busy}><Icon name="heart" />{busy ? "Finding names…" : "Start finding names"}</button>
    </Form>
    {error && <p className="error mt-4" role="alert">{error}</p>}
    {result && <p className={cx("mt-4", result.status === "ok" ? "notice" : "error")} role="status">{result.message}</p>}
    {!!result?.names.length && <ul className="mt-4 grid gap-3 sm:grid-cols-2">{result.names.map((idea) => <li key={idea.name} className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{idea.name}</h3>
        {saved.has(nameKey(idea.name)) ? <span className="text-xs text-muted-foreground">On your list</span>
          : <button type="button" className={buttonClass.small} onClick={() => onAdd({ name: idea.name, gender: idea.gender, notes: `Idea from my model: ${idea.why}` })}><Icon name="plus" className="h-3 w-3" />Add…</button>}
      </div>
      <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground/80">{genders[idea.gender]}.</span> {idea.why}</p>
    </li>)}</ul>}
  </Card>;
}

/** The year's most given names, as the hosted Bloom's Popular names: like one to add it as a favorite, or pass on it. */
function PopularNames({ names, onClose, onChanged }: { names: BabyName[]; onClose(): void; onChanged(text: string): Promise<void> }) {
  const client = useAppClient();
  const [list, setList] = useState<PopularList>("girls");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(100);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const byName = useMemo(() => new Map(names.map((name) => [nameKey(name.name), name])), [names]);
  const words = query.trim().toLocaleLowerCase("en-US");
  const items = popularLists[list].filter((item) => !words || item.name.toLocaleLowerCase("en-US").startsWith(words));
  const vote = async (item: PopularName, status: "favorite" | "passed") => {
    const existing = byName.get(nameKey(item.name));
    setBusy(item.name); setError("");
    try {
      if (existing) {
        const next = existing.status === status || (status === "favorite" && existing.status === "chosen") ? "considering" : status;
        await client.call("update_baby_name", { id: existing.id, expectedUpdatedAt: existing.updatedAt, status: next });
        await onChanged(`Marked ${existing.name} as ${label(nameStatuses, next).toLowerCase()}.`);
      } else {
        await client.save("save_baby_name", { id: crypto.randomUUID(), name: item.name, gender: listGender[item.list], status, origin: "", meaning: "", notes: "" });
        await onChanged(status === "favorite" ? `Added ${item.name} to your favorites.` : `Passed on ${item.name}.`);
      }
    } catch (error) { setError(message(error)); } finally { setBusy(""); }
  };
  return <Modal open onOpenChange={(open) => { if (!open) onClose(); }} title={`Popular names in ${popularYear}`}>
    <div className="grid gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Segments label="List" value={list} onChange={(value) => { setList(value as PopularList); setShown(100); }} options={{ girls: "Girls", boys: "Boys" }} />
        <SearchField label="Find a popular name" placeholder="Starts with…" value={query} onChange={(value) => { setQuery(value); setShown(100); }} className="flex-1" />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="grid max-h-[55vh] gap-2 overflow-auto pr-1" aria-label={`Popular ${list}’ names`}>
        {items.slice(0, shown).map((item) => {
          const saved = byName.get(nameKey(item.name));
          const liked = saved?.status === "favorite" || saved?.status === "chosen";
          return <li key={item.name} className={cx("flex items-center justify-between gap-3 rounded-xl border p-3", liked && "bg-liked-soft ring-2 ring-liked", saved?.status === "passed" && "opacity-70")}>
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">{item.rank}</span>
              <div className="min-w-0">
                <div className="flex items-center gap-2"><span className="truncate font-semibold">{item.name}</span>{liked && <Icon name="heart" className="h-4 w-4 fill-liked text-liked" />}</div>
                <p className="text-sm text-muted-foreground">{item.count.toLocaleString()} named in {popularYear}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" disabled={busy === item.name} aria-pressed={liked} aria-label={`Favorite ${item.name}`} onClick={() => void vote(item, "favorite")}
                className={cx(buttonClass.icon, liked ? "border-liked bg-liked text-white" : "hover:border-liked hover:text-liked")}><Icon name="thumbsUp" className="h-3.5 w-3.5" /></button>
              <button type="button" disabled={busy === item.name} aria-pressed={saved?.status === "passed"} aria-label={`Pass on ${item.name}`} onClick={() => void vote(item, "passed")}
                className={cx(buttonClass.icon, saved?.status === "passed" ? "border-passed bg-passed text-white" : "hover:border-passed hover:text-passed")}><Icon name="thumbsDown" className="h-3.5 w-3.5" /></button>
            </div>
          </li>;
        })}
        {!items.length && <li className="py-6 text-center text-sm text-muted-foreground">No name in the top 1,000 starts that way.</li>}
      </ul>
      {items.length > shown && <button type="button" className={buttonClass.outline} onClick={() => setShown(shown + 100)}>Show more</button>}
      <p className="hint">{popularSource}, {popularYear}.</p>
    </div>
  </Modal>;
}
