/**
 * First foods, as the hosted Bloom's Solid Food Tracker: a child's goal progress and food timeline,
 * and Track food, which picks foods from the catalog's pictures (or by their own name), then records
 * the meal's date and time and each food's amount, reaction and notes at once.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Form, useAppClient } from "@app-builder/core/react";
import { catalog, categoryOrder, catalogFood } from "../bloom/catalog";
import { foodKey, localDate, reactions } from "../bloom/fields";
import type { FoodProgress } from "../bloom/store";
import type { Child, Entry } from "../schema";
import { FoodPicture } from "./food-picture";
import { label, message, reactionFaces, readableDate } from "./format";
import { EntryCard, NoChild } from "./journal";
import { buttonClass, Card, cx, Empty, fieldClass, Hero, Icon, Progress, SearchField, Segments } from "./ui";

interface Picked { name: string; slug?: string }

export function FoodsSection({ child, picker, hasChildren, loading, entries, total, progress, view, setView, filter, setFilter, query, setQuery, selected, onChoose, onEdit, onAddChild, onEditChild, onChanged }: {
  child?: Child; picker: React.ReactNode; hasChildren: boolean; loading: boolean; entries: Entry[]; total: number; progress?: FoodProgress;
  view: "timeline" | "track"; setView(view: "timeline" | "track"): void; filter: string; setFilter(value: string): void; query: string; setQuery(value: string): void;
  selected: string; onChoose(id: string): void; onEdit(record?: Entry, draft?: Partial<Entry>): void; onAddChild(): void; onEditChild(): void; onChanged(text: string): Promise<void>;
}) {
  return <>
    <Hero badge="Solid Food Tracker" icon="apple" tone="green" title="Baby Solid Food" accent="Tracker"
      subtitle="Track your baby’s first tastes, see what they love, and count each new food toward their goal." />
    <Card as="section" aria-label="Solid Food Tracker" className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
        <h2 className="font-title text-xl font-semibold">Solid Food Tracker</h2>
        {picker}
        {hasChildren && (view === "timeline"
          ? <button type="button" className={cx(buttonClass.primary, "sm:ml-auto")} onClick={() => setView("track")}><Icon name="plus" />Track food</button>
          : <button type="button" className={cx(buttonClass.outline, "sm:ml-auto")} onClick={() => setView("timeline")}><Icon name="calendar" />See timeline</button>)}
      </div>
      {!hasChildren ? <NoChild onAddChild={onAddChild} />
        : view === "track" && child ? <TrackFood child={child} progress={progress} onCustom={(name) => onEdit(undefined, { title: name })} onDone={async (text) => { setView("timeline"); await onChanged(text); }} />
        : <>
          {progress && <GoalProgress progress={progress} onEditGoal={onEditChild} />}
          <div className="p-4 md:p-6">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <h3 className="text-lg font-medium">Food Timeline</h3>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Segments label="Reaction" value={filter} onChange={setFilter} options={{ all: "All", ...Object.fromEntries(Object.entries(reactions).map(([key, text]) => [key, key === "allergy" ? "Allergy" : text])) }} />
                <SearchField label="Search" placeholder="Search foods…" value={query} onChange={setQuery} className="sm:w-48" />
              </div>
            </div>
            {loading && !entries.length ? <p className="loading" role="status">Opening the timeline…</p>
              : entries.length ? <ul className="space-y-3">{entries.map((entry) => <li key={entry.id}>
                <EntryCard entry={entry} selected={selected === entry.id} onChoose={() => onChoose(entry.id)} onEdit={() => onEdit(entry)}
                  leading={<FoodPicture name={entry.title} round className="h-12 w-12 border-2 border-background" />} />
              </li>)}
                {total === 500 && <li className="notice">Showing the latest 500 foods. An assistant can read older dates with the journal tools.</li>}
              </ul>
              : <Empty icon="apple" title={query || filter !== "all" ? "No foods match" : "No food entries yet"}
                text={query || filter !== "all" ? "Try another word or reaction." : `Start tracking ${child?.name ?? "your child"}’s meals and snacks.`}>
                {!query && filter === "all" && <button type="button" className={buttonClass.primary} onClick={() => setView("track")}><Icon name="plus" />Add first entry</button>}
              </Empty>}
          </div>
        </>}
    </Card>
  </>;
}

function GoalProgress({ progress, onEditGoal }: { progress: FoodProgress; onEditGoal(): void }) {
  const allergies = progress.foods.filter((food) => food.allergy);
  return <div className="goal-progress border-b p-4 md:p-6">
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex flex-col gap-1 text-lg font-medium leading-none sm:flex-row sm:items-end sm:gap-2">
        <span>Goal Progress</span>
        <span className="goal-count text-xs font-semibold text-muted-foreground">
          {progress.tried} of {progress.goal} foods{progress.goalDate ? ` before ${readableDate(progress.goalDate)}${progress.goalDateFrom === "first birthday" ? ", the first birthday" : ""}` : ""}
        </span>
      </h3>
      <button type="button" className={buttonClass.small} onClick={onEditGoal}>Edit goal</button>
    </div>
    <Progress value={progress.tried} max={Math.max(progress.goal, progress.tried)} label="Foods tried" />
    {!progress.goalDate && <p className="mt-2 text-xs text-muted-foreground">Add a birthday or a goal date to the profile to aim for a date.</p>}
    {allergies.length > 0 && <p className="mt-3 text-sm text-passed">{reactionFaces.allergy} Marked as an allergy or sensitivity: {allergies.map((food) => food.name).join(", ")}.</p>}
  </div>;
}

/** Choose foods from the catalog (several at once, as the hosted Bloom did), then record them. */
function TrackFood({ child, progress, onCustom, onDone }: { child: Child; progress?: FoodProgress; onCustom(name: string): void; onDone(text: string): Promise<void> }) {
  const [picked, setPicked] = useState<Picked[]>([]);
  const [step, setStep] = useState<"choose" | "details">("choose");
  const [ids, setIds] = useState<string[]>([]);
  const top = useRef<HTMLDivElement>(null);
  // A new step starts at the card's top, as the hosted Bloom's did.
  useEffect(() => {
    const card = top.current?.closest("section");
    if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView?.({ block: "start" });
  }, [step]);
  return <div ref={top}>{step === "choose"
    ? <ChooseFoods progress={progress} picked={picked} setPicked={setPicked} onCustom={onCustom}
      onNext={() => { setIds(picked.map(() => crypto.randomUUID())); setStep("details"); }} />
    : <FoodDetails child={child} picked={picked} ids={ids} onBack={() => setStep("choose")} onSaved={onDone} />}</div>;
}

function ChooseFoods({ progress, picked, setPicked, onCustom, onNext }: { progress?: FoodProgress; picked: Picked[]; setPicked(picked: Picked[]): void; onCustom(name: string): void; onNext(): void }) {
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState<string | null>(null);
  const tried = useMemo(() => new Map((progress?.foods ?? []).map((food) => [foodKey(food.name), food])), [progress]);
  const words = query.toLocaleLowerCase("en-US").split(/\s+/).filter(Boolean);
  const shown = catalog.filter((food) => (!category || food.category === category) && words.every((word) => food.name.toLocaleLowerCase("en-US").includes(word)));
  const count = (name: string) => catalog.filter((food) => food.category === name && tried.has(foodKey(food.name))).length;
  const has = (name: string) => picked.some((item) => foodKey(item.name) === foodKey(name));
  const toggle = (item: Picked) => setPicked(has(item.name) ? picked.filter((other) => foodKey(other.name) !== foodKey(item.name)) : [...picked, item]);
  const ownFoods = (progress?.foods ?? []).filter((food) => !catalogFood(food.name));
  return <div>
    <div className="space-y-5 p-4 md:p-6">
      {picked.length > 0 && <div>
        <p className="mb-2 text-sm font-medium text-muted-foreground">Selected ({picked.length})</p>
        <ul className="flex flex-wrap gap-2">{picked.map((item) => <li key={item.name} className="inline-flex items-center gap-2 rounded-full bg-primary/15 py-1 pl-1 pr-2 text-sm font-medium">
          <FoodPicture name={item.name} slug={item.slug} round className="h-6 w-6" />{item.name}
          <button type="button" aria-label={`Remove ${item.name}`} className="rounded-full p-0.5 hover:bg-primary/20" onClick={() => toggle(item)}><Icon name="x" className="h-3.5 w-3.5" /></button>
        </li>)}</ul>
      </div>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchField label="Search foods" placeholder="Search foods…" value={query} onChange={setQuery} className="flex-1" />
        <label className="sm:w-64"><span className="sr-only">Category</span>
          <select aria-label="Category" className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories ({catalog.length})</option>
            {categoryOrder.map((name) => <option key={name} value={name}>{name} ({count(name)} of {catalog.filter((food) => food.category === name).length} tried)</option>)}
          </select>
        </label>
      </div>
      <div>
        <h3 className="mb-3 text-sm font-medium text-muted-foreground">Food Database</h3>
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">{shown.map((food) => {
          const had = tried.get(foodKey(food.name));
          const on = has(food.name);
          return <li key={food.slug}>
            <button type="button" data-food={food.slug} data-tried={had ? had.reaction || "yes" : undefined} aria-pressed={on} aria-label={food.name}
              title={had ? `Tried${had.times > 1 ? ` ${had.times} times` : ""}, ${label(reactions, had.reaction).toLowerCase()}` : undefined}
              onClick={() => toggle({ name: food.name, slug: food.slug })}
              className={cx("relative flex h-full w-full flex-col items-center rounded-lg border-2 p-3 text-center transition-colors", on ? "border-primary bg-primary/5" : "border-border hover:border-primary/50")}>
              {on && <span className="absolute -right-1 -top-1 rounded-full bg-primary p-1 text-primary-foreground"><Icon name="check" className="h-3 w-3" /></span>}
              <FoodPicture name={food.name} slug={food.slug} className="mx-auto mb-2 h-12 w-12" />
              <span className="text-sm font-medium leading-tight">{food.name}</span>
              {had && <span className="mt-1 text-xs text-muted-foreground"><span aria-hidden="true">{reactionFaces[had.reaction] ?? "✓"}</span> {label(reactions, had.reaction)}</span>}
            </button>
          </li>;
        })}</ul>
        {!shown.length && <p className="py-6 text-center text-sm text-muted-foreground">No food in the catalog matches. Add it as your own below.</p>}
      </div>
      {custom === null
        ? <button type="button" className="flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed border-muted-foreground/30 p-6 text-center transition-colors hover:border-primary/50" onClick={() => setCustom(query)}>
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon name="plus" className="h-7 w-7" /></span>
          <span className="text-lg font-semibold text-primary">Add custom food</span>
          <span className="text-sm text-muted-foreground">Can’t find it? Add a food by its own name.</span>
        </button>
        : <Form className="rounded-xl border-2 border-dashed border-primary/50 p-4" onSubmit={(form) => {
          const name = String(form.get("custom") ?? "").trim();
          if (!name) return;
          const known = catalogFood(name);
          if (!has(name)) setPicked([...picked, known ? { name: known.name, slug: known.slug } : { name }]);
          setCustom(null);
        }}>
          <label>Custom food<input name="custom" required autoFocus maxLength={240} defaultValue={custom} placeholder="Grandma’s soup" /></label>
          <div className="form-actions">
            <button type="button" className={buttonClass.outline} onClick={() => setCustom(null)}>Cancel</button>
            <button type="submit" className={buttonClass.primary}><Icon name="plus" />Add to selected</button>
          </div>
        </Form>}
      {ownFoods.length > 0 && !category && !query && <p className="hint">Your own foods so far: {ownFoods.map((food) => food.name).join(", ")}. <button type="button" className="text-button" onClick={() => onCustom("")}>Log one on its own…</button></p>}
    </div>
    <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t bg-background/95 p-4 backdrop-blur">
      <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
        {picked.length > 0 && <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{picked.length}</span>}
        <span className="truncate">{picked.length ? picked.map((item) => item.name).join(", ") : "Choose the foods they tried."}</span>
      </span>
      <button type="button" className={buttonClass.primary} disabled={!picked.length} onClick={onNext}>Next</button>
    </div>
  </div>;
}

function FoodDetails({ child, picked, ids, onBack, onSaved }: { child: Child; picked: Picked[]; ids: string[]; onBack(): void; onSaved(text: string): Promise<void> }) {
  const client = useAppClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Set<string>>(new Set());
  const now = new Date();
  return <Form onSubmit={async (form) => {
    setBusy(true); setError("");
    const text = (key: string) => String(form.get(key) ?? "");
    try {
      // Each food is its own entry with an id chosen up front, so trying again after a failure saves each once.
      for (const [index, food] of picked.entries()) {
        if (done.has(ids[index])) continue;
        await client.save("save_food_log", {
          id: ids[index], childId: child.id, title: food.name, date: text("date"), time: text("time"),
          reaction: text(`reaction-${index}`), amount: text(`amount-${index}`), notes: text(`notes-${index}`),
        });
        setDone((current) => new Set(current).add(ids[index]));
      }
      await onSaved(picked.length === 1 ? `Saved ${picked[0].name}.` : `Saved ${picked.length} foods: ${picked.map((food) => food.name).join(", ")}.`);
    } catch (error) { setError(message(error)); } finally { setBusy(false); }
  }} className="!block">
    <div className="space-y-8 p-4 md:p-6">
      <section>
        <h3 className="mb-3 flex items-center gap-2 font-medium"><Icon name="apple" className="h-5 w-5" />Meal details for {child.name}</h3>
        <div className="form-grid">
          <label>Date<input type="date" name="date" required defaultValue={localDate()} /></label>
          <label>Time<input type="time" name="time" defaultValue={`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`} /></label>
        </div>
      </section>
      <section>
        <h3 className="mb-4 text-lg font-medium">Food details</h3>
        <ul className="space-y-6">{picked.map((food, index) => <li key={food.name} className="flex gap-4 border-b pb-6 last:border-0 last:pb-0">
          <FoodPicture name={food.name} slug={food.slug} className="h-12 w-12" />
          <div className="grid min-w-0 flex-1 gap-3">
            <h4 className="font-medium">{food.name}</h4>
            <label>Amount (optional)<input name={`amount-${index}`} aria-label={`Amount for ${food.name}`} maxLength={240} placeholder="e.g., 1/2 cup, 3 pieces, small portion" /></label>
            <label>Reaction<select name={`reaction-${index}`} aria-label={`Reaction for ${food.name}`} defaultValue="neutral">
              {Object.entries(reactions).map(([key, text]) => <option key={key} value={key}>{reactionFaces[key]} {text}</option>)}
            </select></label>
            <label>Notes (optional)<textarea name={`notes-${index}`} aria-label={`Notes for ${food.name}`} rows={2} maxLength={12000} placeholder="How it went, how it was served…" /></label>
          </div>
        </li>)}</ul>
      </section>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
    <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t bg-background/95 p-4 backdrop-blur">
      <button type="button" className={buttonClass.outline} disabled={busy} onClick={onBack}>Back</button>
      <button type="submit" className={buttonClass.primary} disabled={busy}>{busy ? "Saving…" : "Save entry"}</button>
    </div>
  </Form>;
}
