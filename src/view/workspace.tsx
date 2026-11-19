/**
 * Bloom's whole app: the shortlist, and each child's first foods, daily logs
 * and milestones. The November draft's screens, on the kit's client: the same
 * screen in the person's browser and inside an assistant's view, where it
 * reaches Bloom only through the host's tool calls.
 *
 * Every place has its own path, so `open_bloom`, host links and Open in
 * browser land on it: /names, /names/<id>, /children/<id>/<foods|logs|milestones>
 * and /entries/<id>.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { AskInChat, Button, Form, Modal, OpenInBrowser, PendingSaves, useAction, useAppClient } from "@app-builder/core/react";
import { catalog, categoryOrder, CUSTOM_CATEGORY } from "../bloom/catalog";
import {
  DEFAULT_FOOD_GOAL, genders, kindSection, listAction, localDate, logTypes, nameStatuses, reactions, saveAction, sectionKind, sections,
  type Kind, type Section,
} from "../bloom/fields";
import type { FoodProgress } from "../bloom/store";
import type { BabyName, Child, Entry } from "../schema";

const symbols: Record<Section, string> = { names: "✳", foods: "◒", logs: "≋", milestones: "✧" };
const titles: Record<Section, [string, string]> = {
  names: ["A name to grow into.", "Gather the names you love. Let the right one find its way."],
  foods: ["A world of first tastes.", "Every new flavor is a small adventure."],
  logs: ["Find your little rhythm.", "The feeds, naps and everyday details worth keeping."],
  milestones: ["The little things are big.", "First steps, new words and moments you want to remember."],
};
const addLabel: Record<Section, string> = { names: "Add a name", foods: "Log a food", logs: "Add a log", milestones: "Add a milestone" };
const singular: Record<Kind, string> = { food: "a first food", log: "a daily log", milestone: "a milestone" };
const UUID = "[0-9a-f-]{36}";

export const readableDate = (date: string) => new Date(date + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const label = <T extends Record<string, string>>(labels: T, key: string) => labels[key as keyof T] ?? key;
const message = (error: unknown) => error instanceof Error ? error.message : "Please try again.";

/** Where a path puts the person. */
export function placeOf(pathname: string): { section: Section; childId?: string; nameId?: string; entryId?: string } {
  let match = new RegExp(`^/names/(${UUID})$`).exec(pathname);
  if (match) return { section: "names", nameId: match[1] };
  match = new RegExp(`^/children/(${UUID})(?:/(foods|logs|milestones))?$`).exec(pathname);
  if (match) return { section: (match[2] as Section | undefined) ?? "logs", childId: match[1] };
  match = new RegExp(`^/entries/(${UUID})$`).exec(pathname);
  if (match) return { section: "logs", entryId: match[1] };
  const section = /^\/(foods|logs|milestones)\/?$/.exec(pathname)?.[1] as Section | undefined;
  return { section: section ?? "names" };
}

type Editing =
  | { type: "child"; record?: Child }
  | { type: "name"; record?: BabyName; draft?: Partial<BabyName> }
  | { type: Kind; record?: Entry; draft?: Partial<Entry> };

export function Workspace() {
  const client = useAppClient();
  const navigate = useNavigate();
  const location = useLocation();
  const place = placeOf(location.pathname);
  const children = useAction<Child[]>("list_children");
  const names = useAction<BabyName[]>("list_baby_names", { limit: 500 });
  const opened = useAction<Entry>("get_journal_entry", { id: place.entryId ?? "" }, { enabled: !!place.entryId });
  const [rememberedChild, setRememberedChild] = useState("");
  const profiles = children.data ?? [];
  const childId = [place.childId, opened.data?.childId, rememberedChild].find((id) => id && profiles.some((child) => child.id === id)) ?? profiles[0]?.id ?? "";
  const child = profiles.find((item) => item.id === childId);
  const section: Section = place.entryId && opened.data ? kindSection[opened.data.kind] : place.section;
  const kind = section === "names" ? null : sectionKind[section];
  const journal = useAction<Entry[]>(kind ? listAction[kind] : "list_milestones", { childId, limit: 500 }, { enabled: !!kind && !!childId });
  const progress = useAction<FoodProgress>("get_food_progress", { childId }, { enabled: section === "foods" && !!childId });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [foodView, setFoodView] = useState<"journal" | "catalog">("journal");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [selected, setSelected] = useState("");
  const [notice, setNotice] = useState("");
  const [ideas, setIdeas] = useState(false);

  useEffect(() => { if (place.childId) setRememberedChild(place.childId); }, [place.childId]);
  useEffect(() => { if (opened.data) setRememberedChild(opened.data.childId); }, [opened.data]);
  // A path to a record selects it; leaving a section clears the selection.
  useEffect(() => { setSelected(place.nameId ?? place.entryId ?? ""); }, [place.nameId, place.entryId]);
  useEffect(() => { setQuery(""); setFilter("all"); setFoodView("journal"); setIdeas(false); }, [section]);
  useEffect(() => () => client.select(null), [client.select]);
  const selectedRecord = section === "names" ? names.data?.find((name) => name.id === selected) : journal.data?.find((entry) => entry.id === selected) ?? (opened.data?.id === selected ? opened.data : undefined);
  useEffect(() => {
    client.select(selectedRecord ? { id: selectedRecord.id, title: "name" in selectedRecord ? selectedRecord.name : selectedRecord.title } : null);
  }, [client.select, selectedRecord?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Scroll a record opened by its path into view.
  const scrolled = useRef("");
  useEffect(() => {
    if (!selected || scrolled.current === selected) return;
    const element = document.querySelector(`[data-record="${selected}"]`);
    if (element) { scrolled.current = selected; element.scrollIntoView?.({ block: "center" }); }
  });

  const sectionPath = (next: Section, id = childId) => next === "names" ? "/names" : id ? `/children/${id}/${next}` : `/${next}`;
  const here = selected ? (section === "names" ? `/names/${selected}` : `/entries/${selected}`) : sectionPath(section);
  useEffect(() => client.setSection({
    title: section === "names" ? sections.names : `${child ? child.name + ": " : ""}${sections[section]}`,
    path: here,
    filters: {
      ...(filter !== "all" ? { [section === "names" ? "Status" : section === "foods" ? "Reaction" : "Type"]: label({ ...nameStatuses, ...reactions, ...logTypes }, filter) } : {}),
      ...(query ? { Search: query } : {}),
      ...(section === "foods" && foodView === "catalog" ? { View: "Catalog" } : {}),
    },
  }), [client.setSection, section, child?.name, here, filter, query, foodView]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = async () => { await Promise.all([children.refresh(), names.refresh(), journal.refresh(), progress.refresh(), place.entryId ? opened.refresh() : undefined]); };
  const changed = async (text: string) => { setNotice(text); client.didChange(text); await refresh(); };
  const choose = (id: string) => {
    if (selected === id) { setSelected(""); navigate(sectionPath(section), { replace: true }); return; }
    setSelected(id);
    navigate(section === "names" ? `/names/${id}` : `/entries/${id}`, { replace: true });
  };
  const go = (next: Section) => { setSelected(""); setNotice(""); navigate(sectionPath(next)); };

  const visibleNames = (names.data ?? []).filter((name) => (filter === "all" || name.status === filter)
    && `${name.name} ${name.origin} ${name.meaning} ${name.notes}`.toLowerCase().includes(query.toLowerCase()));
  const entries = (journal.data ?? []).filter((entry) => (filter === "all" || entry.reaction === filter || entry.logType === filter)
    && `${entry.title} ${entry.notes} ${entry.amount} ${label(logTypes, entry.logType)}`.toLowerCase().includes(query.toLowerCase()));
  const loading = section === "names" ? names.loading : kind && childId ? journal.loading : children.loading;
  const errors = [children.error, section === "names" ? names.error : journal.error, section === "foods" ? progress.error : "", place.entryId ? opened.error : ""].filter(Boolean);
  const csv = () => {
    const cell = (value: string) => /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    return ["Date,Time,Title,Type,Reaction,Amount,Notes", ...entries.map((entry) => [entry.date, entry.time, entry.title, entry.kind === "log" ? label(logTypes, entry.logType) : entry.kind === "food" ? entry.category : "Milestone", label(reactions, entry.reaction), entry.amount, entry.notes].map(cell).join(","))].join("\n");
  };

  return <div className="bloom-shell">
    <aside className="sidebar">
      <Link to="/names" className="brand"><span className="bloom-mark" aria-hidden="true">✳</span><span>bloom<small>room to grow</small></span></Link>
      <p className="nav-label">YOUR LITTLE WORLD</p>
      <nav aria-label="Bloom">
        {(Object.keys(sections) as Section[]).map((key) => <button key={key} className={section === key ? "nav-item active" : "nav-item"} aria-current={section === key ? "page" : undefined} onClick={() => go(key)}>
          <span aria-hidden="true">{symbols[key]}</span>{sections[key]}
        </button>)}
      </nav>
      <div className="family-box">
        <p className="nav-label">YOUR FAMILY</p>
        {profiles.length ? <>
          <label className="sr-only" htmlFor="child-select">Child</label>
          <select id="child-select" value={childId} onChange={(event) => { setRememberedChild(event.target.value); setSelected(""); if (section !== "names") navigate(sectionPath(section, event.target.value)); }}>
            {profiles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          {child && <button className="text-button" onClick={() => setEditing({ type: "child", record: child })}>Edit profile and goals</button>}
        </> : <p>A little space for each child.</p>}
        <button className="text-button" onClick={() => setEditing({ type: "child" })}>＋ Add a child</button>
      </div>
      <div className="sidebar-foot"><span>One day at a time.</span></div>
    </aside>
    <main className="main-content">
      <header className="topbar">
        <span>{sections[section]}</span>
        <span className="header-links">
          {client.embedded && <OpenInBrowser className="text-button" />}
          <Link className="text-button" to="/settings">Settings</Link>
          {!client.embedded && <span className="private-label">{client.localOwner ? "Kept on this computer" : "Your private family journal"}</span>}
        </span>
      </header>
      <div className="page-body">
        <div className="hero">
          <div>
            <p className="eyebrow">{section === "names" ? "DREAMING OF WHAT'S NEXT" : child ? `GROWING WITH ${child.name.toUpperCase()}` : "THE EVERYDAY MAGIC"}</p>
            <h1>{titles[section][0]}</h1>
            <p className="subtitle">{titles[section][1]}</p>
          </div>
          <div className="hero-actions">
            <Button className="primary" onClick={() => setEditing(section === "names" ? { type: "name" } : profiles.length ? { type: sectionKind[section] } : { type: "child" })}>＋ {addLabel[section]}</Button>
            {section === "names" && <button className="text-button" onClick={() => setIdeas((open) => !open)}>{ideas ? "Hide name ideas" : "Get name ideas"}</button>}
          </div>
        </div>
        <PendingSaves />
        {section === "names" && <div className="stats">
          <div><strong>{names.data?.filter((name) => name.status !== "passed").length ?? 0}</strong><span>names to dream on</span></div>
          <div><strong>{names.data?.filter((name) => name.status === "favorite").length ?? 0}</strong><span>close to your heart</span></div>
          <div className="stat-note">A little list.<br />A whole lot of possibility.</div>
        </div>}
        {section === "names" && ideas && <NameIdeas onAdd={(idea) => setEditing({ type: "name", draft: idea })} />}
        {section === "foods" && child && progress.data && <ProgressPanel progress={progress.data} />}
        {section === "foods" && child && <div className="view-switch" role="tablist" aria-label="First foods">
          <button role="tab" aria-selected={foodView === "journal"} className={foodView === "journal" ? "tab active" : "tab"} onClick={() => setFoodView("journal")}>Tried</button>
          <button role="tab" aria-selected={foodView === "catalog"} className={foodView === "catalog" ? "tab active" : "tab"} onClick={() => setFoodView("catalog")}>Food catalog</button>
        </div>}
        {!(section === "foods" && foodView === "catalog") && <div className="toolbar">
          {section === "names"
            ? <Tabs label="Name status" value={filter} onChange={setFilter} options={{ all: "All names", favorite: "Favorites", considering: "Considering", chosen: "Chosen", passed: "Passed" }} />
            : section === "foods" ? <Tabs label="Reaction" value={filter} onChange={setFilter} options={{ all: "All foods", ...reactions }} />
            : section === "logs" ? <select aria-label="Log type" className="filter-select" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">Every log</option>{Object.entries(logTypes).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>
            : <p className="journal-label">{child ? `${child.name}’s milestones` : "Family journal"}</p>}
          <input type="search" aria-label="Search" placeholder={section === "names" ? "Find a name…" : "Search the journal…"} value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>}
        {notice && <p className="notice" role="status">{notice}</p>}
        {errors.map((text, index) => <p className="error" role="alert" key={index}>{text} <button className="text-button" onClick={() => void refresh()}>Try again</button></p>)}
        {section === "foods" && foodView === "catalog" && child
          ? <Catalog progress={progress.data} onLog={(name) => setEditing({ type: "food", draft: { title: name } })} />
          : loading ? <p className="loading" role="status">Opening your little world…</p>
          : section === "names" ? (visibleNames.length
            ? <div className="name-grid">{visibleNames.map((name, index) => <NameCard key={name.id} name={name} tint={index % 4} selected={selected === name.id}
              onChoose={() => choose(name.id)} onEdit={() => setEditing({ type: "name", record: name })} onChanged={changed} />)}</div>
            : <Empty title={query || filter !== "all" ? "No names match." : "Your shortlist starts with a spark."}
              text={query || filter !== "all" ? "Try another name, origin or status." : "Add a name you love, or get a few ideas to start."} />)
          : !profiles.length ? <Empty title="Who’s growing with you?" text="Add a child profile to start their first foods, daily logs and milestones." />
          : entries.length ? <div className="timeline">{entries.map((entry) => <article key={entry.id} data-record={entry.id} className={selected === entry.id ? "journal-card selected" : "journal-card"}>
              <span className="event-symbol" aria-hidden="true">{symbols[section]}</span>
              <div className="event-body">
                <button className="record-select" aria-pressed={selected === entry.id} onClick={() => choose(entry.id)}>
                  <span className="entry-date">{readableDate(entry.date)}{entry.time && ` · ${entry.time}`}</span>
                  <h2>{entry.title}</h2>
                </button>
                <div className="entry-meta">
                  {entry.logType && <span className="pill">{label(logTypes, entry.logType)}</span>}
                  {entry.kind === "food" && entry.category && <span className="pill">{entry.category}</span>}
                  {entry.reaction && <span className={`pill reaction-${entry.reaction}`}>{label(reactions, entry.reaction)}</span>}
                  {entry.amount && <span>{entry.amount}</span>}
                </div>
                {entry.notes && <p className="record-note">{entry.notes}</p>}
              </div>
              <button className="text-button" aria-label={`Edit ${entry.title}`} onClick={() => setEditing({ type: entry.kind, record: entry })}>Edit ↗</button>
            </article>)}
            {(journal.data?.length ?? 0) === 500 && <p className="notice">Showing the latest 500 entries. An assistant can read older dates with the journal tools.</p>}
          </div>
          : <Empty title={query || filter !== "all" ? "No moments match." : "Make room for a first."} text={query || filter !== "all" ? "Try another word or filter." : "This journal is ready for its first little moment."} />}
        <footer className="page-footer">
          <span>Small moments. A beautiful story.</span>
          <span className="footer-actions">
            {section === "names" && <AskInChat question="Help me find more baby names that fit my shortlist in Bloom.">Ask for name ideas in the chat</AskInChat>}
            {section === "foods" && child && <AskInChat question={`Which first foods could ${child.name} try next, from what's in Bloom?`}>Ask what to try next</AskInChat>}
            {section === "logs" && child && <AskInChat question={`Recap ${child.name}'s day in Bloom.`}>Ask for a recap</AskInChat>}
            {kind && entries.length > 0 && client.can.download && <button type="button" className="text-button" onClick={async () => {
              try { if (!await client.download({ name: `bloom-${section}.csv`, mimeType: "text/csv", text: csv() })) setNotice("The file wasn’t saved here. You can download it from Bloom in your browser."); }
              catch (error) { setNotice(message(error)); }
            }}>Download as CSV</button>}
            <span>✳ bloom</span>
          </span>
        </footer>
      </div>
    </main>
    {editing && <Editor editing={editing} profiles={profiles} childId={childId} onClose={() => setEditing(null)} onSaved={async (text, removed) => {
      setEditing(null);
      if (removed) { setSelected(""); navigate(sectionPath(section, removed === childId ? "" : childId), { replace: true }); }
      await changed(text);
    }} />}
  </div>;
}

function Tabs({ label: name, value, options, onChange }: { label: string; value: string; options: Record<string, string>; onChange(value: string): void }) {
  return <div className="filter-tabs" role="group" aria-label={name}>{Object.entries(options).map(([key, text]) =>
    <button key={key} className={value === key ? "tab active" : "tab"} aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>)}</div>;
}

function Empty({ title, text }: { title: string; text: string }) {
  return <div className="empty-state"><span aria-hidden="true">✳</span><h2>{title}</h2><p>{text}</p></div>;
}

function NameCard({ name, tint, selected, onChoose, onEdit, onChanged }: { name: BabyName; tint: number; selected: boolean; onChoose(): void; onEdit(): void; onChanged(text: string): Promise<void> }) {
  const client = useAppClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const setStatus = async (status: string) => {
    setBusy(true); setError("");
    try {
      await client.call("update_baby_name", { id: name.id, expectedUpdatedAt: name.updatedAt, status });
      await onChanged(`Marked ${name.name} as ${label(nameStatuses, status).toLowerCase()}.`);
    } catch (error) { setError(message(error)); } finally { setBusy(false); }
  };
  return <article className={`name-card tint-${tint}${selected ? " selected" : ""}`} data-record={name.id}>
    <div className="card-top">
      <span className="pill">{genders[name.gender]}</span>
      <button className="heart" aria-label={`Favorite ${name.name}`} aria-pressed={name.status === "favorite"} disabled={busy}
        onClick={() => void setStatus(name.status === "favorite" ? "considering" : "favorite")}>{name.status === "favorite" ? "♥" : "♡"}</button>
    </div>
    <button className="name-select" onClick={onChoose} aria-pressed={selected}>
      <h2>{name.name}</h2>
      {name.origin && <p className="name-origin">{name.origin}</p>}
      {name.meaning && <p>{name.meaning}</p>}
      {name.notes && <p className="record-note">{name.notes}</p>}
    </button>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="card-bottom">
      <select aria-label={`Status of ${name.name}`} className={`status status-${name.status}`} value={name.status} disabled={busy} onChange={(event) => void setStatus(event.target.value)}>
        {Object.entries(nameStatuses).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
      <button className="text-button" aria-label={`Edit ${name.name}`} onClick={onEdit}>Edit ↗</button>
    </div>
  </article>;
}

/** Name ideas from the person's own model, through Ri (suggest_baby_names). Nothing is saved until they add one. */
function NameIdeas({ onAdd }: { onAdd(idea: Partial<BabyName>): void }) {
  const client = useAppClient();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ status: string; message: string; names: { name: string; gender: BabyName["gender"]; why: string }[] } | null>(null);
  const [error, setError] = useState("");
  return <section className="name-ideas" aria-label="Name ideas">
    <Form onSubmit={async (form) => {
      setBusy(true); setError("");
      try { setResult(await client.call("suggest_baby_names", { wishes: String(form.get("wishes") ?? ""), gender: String(form.get("gender") ?? "any"), siblings: form.get("siblings") === "on" })); }
      catch (error) { setError(message(error)); } finally { setBusy(false); }
    }}>
      <label>What are you looking for?<textarea name="wishes" rows={2} maxLength={1000} placeholder="Short and soft, a nod to a grandparent, easy to spell…" /></label>
      <div className="form-grid">
        <label>Gender<select name="gender" defaultValue="any"><option value="any">Any</option>{Object.entries(genders).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
        <label className="choice"><input type="checkbox" name="siblings" defaultChecked /> Go with my other children’s names</label>
      </div>
      <p className="hint">Ideas come from your own model through Ri. Bloom keeps only the names you add.</p>
      <Button className="primary" disabled={busy}>{busy ? "Thinking…" : "Get ideas"}</Button>
    </Form>
    {error && <p className="error" role="alert">{error}</p>}
    {result && <p className={result.status === "ok" ? "notice" : "error"} role="status">{result.message}</p>}
    {!!result?.names.length && <ul className="idea-list">{result.names.map((idea) => <li key={idea.name}>
      <div><strong>{idea.name}</strong> <span className="pill">{genders[idea.gender]}</span><p>{idea.why}</p></div>
      <button className="text-button" onClick={() => onAdd({ name: idea.name, gender: idea.gender, notes: `Idea from my model: ${idea.why}` })}>Add…</button>
    </li>)}</ul>}
  </section>;
}

function ProgressPanel({ progress }: { progress: FoodProgress }) {
  return <div className="food-progress">
    <div>
      <p className="eyebrow">NEW FLAVORS, LITTLE BY LITTLE</p>
      <h2>{progress.tried}<span> / {progress.goal} foods</span></h2>
      <p>{progress.goalDate ? `Aiming for ${readableDate(progress.goalDate)}${progress.goalDateFrom === "first birthday" ? ", the first birthday" : ""}.` : "Every taste counts. Add a birthday or a goal date to their profile."}</p>
      {progress.reactions.allergy > 0 && <p className="allergy-note">{progress.reactions.allergy} marked as an allergy or sensitivity: {progress.foods.filter((food) => food.allergy).map((food) => food.name).join(", ")}.</p>}
    </div>
    <progress value={progress.tried} max={Math.max(progress.goal, progress.tried)} aria-label="Foods tried">{progress.tried} of {progress.goal}</progress>
  </div>;
}

/** The catalog by category, with what this child has tried. */
function Catalog({ progress, onLog }: { progress?: FoodProgress; onLog(name: string): void }) {
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const tried = useMemo(() => new Map((progress?.foods ?? []).map((food) => [food.name.toLocaleLowerCase("en-US"), food])), [progress]);
  const custom = (progress?.foods ?? []).filter((food) => food.category === CUSTOM_CATEGORY || !catalog.some((item) => item.name.toLocaleLowerCase("en-US") === food.name.toLocaleLowerCase("en-US")));
  const words = query.toLocaleLowerCase("en-US").split(/\s+/).filter(Boolean);
  const shown = catalog.filter((food) => (!category || food.category === category) && words.every((word) => food.name.toLocaleLowerCase("en-US").includes(word)));
  const count = (name: string) => catalog.filter((food) => food.category === name && tried.has(food.name.toLocaleLowerCase("en-US"))).length;
  return <section className="catalog" aria-label="Food catalog">
    <div className="toolbar">
      <select aria-label="Category" className="filter-select" value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">Every category ({catalog.length})</option>
        {categoryOrder.map((name) => <option key={name} value={name}>{name} ({count(name)} of {catalog.filter((food) => food.category === name).length} tried)</option>)}
      </select>
      <input type="search" aria-label="Find a food" placeholder="Find a food…" value={query} onChange={(event) => setQuery(event.target.value)} />
    </div>
    <p className="hint">Names only: no feeding or medical guidance. A food that isn’t here can be logged by its own name.</p>
    <ul className="catalog-grid">{shown.map((food) => {
      const had = tried.get(food.name.toLocaleLowerCase("en-US"));
      return <li key={food.slug} className={had ? "tried" : ""}>
        <span><strong>{food.name}</strong><small>{food.category}{had ? ` · ${label(reactions, had.reaction)}${had.times > 1 ? ` · ${had.times} times` : ""}` : ""}</small></span>
        <button className="text-button" aria-label={`Log ${food.name}`} onClick={() => onLog(food.name)}>{had ? "Log again" : "Log"}</button>
      </li>;
    })}</ul>
    {!shown.length && <p className="loading">No food in the catalog matches. Log it by its own name with Log a food.</p>}
    {!!custom.length && !category && !query && <p className="hint">Your own foods: {custom.map((food) => food.name).join(", ")}.</p>}
  </section>;
}

function Editor({ editing, profiles, childId, onClose, onSaved }: { editing: Editing; profiles: Child[]; childId: string; onClose(): void; onSaved(text: string, removed?: string): Promise<void> }) {
  const client = useAppClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const record = editing.record;
  const what = editing.type === "child" ? "a child" : editing.type === "name" ? "a baby name" : singular[editing.type];
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(""); try { await work(); } catch (error) { setError(message(error)); } finally { setBusy(false); } };
  const text = (form: FormData, key: string) => String(form.get(key) ?? "");
  const submit = (form: FormData) => run(async () => {
    if (editing.type === "child") {
      const fields = { name: text(form, "name"), birthDate: text(form, "birthDate"), dueDate: text(form, "dueDate"), foodGoal: Number(text(form, "foodGoal") || DEFAULT_FOOD_GOAL), foodGoalDate: text(form, "foodGoalDate"), notes: text(form, "notes") };
      if (editing.record) await client.call("update_child", { id: editing.record.id, expectedUpdatedAt: editing.record.updatedAt, ...fields });
      else await client.save("save_child", { id: crypto.randomUUID(), ...fields });
      return onSaved(`${editing.record ? "Updated" : "Added"} ${fields.name}.`);
    }
    if (editing.type === "name") {
      const fields = { name: text(form, "name"), gender: text(form, "gender"), status: text(form, "status"), origin: text(form, "origin"), meaning: text(form, "meaning"), notes: text(form, "notes") };
      if (editing.record) await client.call("update_baby_name", { id: editing.record.id, expectedUpdatedAt: editing.record.updatedAt, ...fields });
      else await client.save("save_baby_name", { id: crypto.randomUUID(), ...fields });
      return onSaved(`${editing.record ? "Updated" : "Saved"} ${fields.name}.`);
    }
    const kind = editing.type;
    const fields = {
      title: text(form, "title"), date: text(form, "date"), time: text(form, "time"), notes: text(form, "notes"),
      ...(kind !== "milestone" ? { amount: text(form, "amount") } : {}),
      ...(kind === "food" ? { reaction: text(form, "reaction") } : {}),
      ...(kind === "log" ? { logType: text(form, "logType") } : {}),
    };
    if (editing.record) await client.call("update_journal_entry", { id: editing.record.id, expectedUpdatedAt: editing.record.updatedAt, ...fields });
    else await client.save(saveAction[kind], { id: crypto.randomUUID(), childId: text(form, "childId"), ...fields });
    return onSaved(`${editing.record ? "Updated" : "Saved"} ${fields.title}.`);
  });
  const remove = () => run(async () => {
    if (!record) return;
    if (editing.type === "child") {
      const result = await client.call<{ entries: number }>("delete_child", { id: record.id, expectedUpdatedAt: record.updatedAt });
      return onSaved(`Removed ${(record as Child).name} and ${result.entries} ${result.entries === 1 ? "entry" : "entries"}.`, record.id);
    }
    if (editing.type === "name") {
      await client.call("delete_baby_name", { id: record.id, expectedUpdatedAt: record.updatedAt });
      return onSaved(`Removed ${(record as BabyName).name} from the shortlist.`, record.id);
    }
    await client.call("delete_journal_entry", { id: record.id, expectedUpdatedAt: record.updatedAt });
    return onSaved(`Removed ${(record as Entry).title}.`, record.id);
  });
  const draft = editing.type !== "child" ? editing.draft : undefined;
  return <Modal open onOpenChange={(open) => { if (!open && !busy) onClose(); }} title={`${record ? "Edit" : "Add"} ${what}`}>
    <Form onSubmit={submit}>
      {editing.type === "child" ? <>
        <label>Name<input name="name" required autoFocus maxLength={240} defaultValue={editing.record?.name} placeholder="Their name, or ‘Baby’ for now" /></label>
        <div className="form-grid">
          <label>Birthday<input name="birthDate" type="date" defaultValue={editing.record?.birthDate} /></label>
          <label>Due date<input name="dueDate" type="date" defaultValue={editing.record?.dueDate} /></label>
          <label>Foods to try<input name="foodGoal" type="number" required min={1} max={2000} defaultValue={editing.record?.foodGoal ?? DEFAULT_FOOD_GOAL} /></label>
          <label>Goal date<input name="foodGoalDate" type="date" defaultValue={editing.record?.foodGoalDate} /></label>
        </div>
        <p className="hint">Without a goal date, the goal is the first birthday.</p>
      </> : editing.type === "name" ? <>
        <label>Name<input name="name" required autoFocus maxLength={240} defaultValue={editing.record?.name ?? (draft as Partial<BabyName> | undefined)?.name} /></label>
        <div className="form-grid">
          <label>Gender<select name="gender" defaultValue={editing.record?.gender ?? (draft as Partial<BabyName> | undefined)?.gender ?? "unisex"}>{Object.entries(genders).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
          <label>Shortlist<select name="status" defaultValue={editing.record?.status ?? "considering"}>{Object.entries(nameStatuses).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
        </div>
        <label>Origin<input name="origin" maxLength={240} defaultValue={editing.record?.origin} placeholder="Optional, as you know it" /></label>
        <label>Meaning<input name="meaning" maxLength={1000} defaultValue={editing.record?.meaning} placeholder="Optional, as you know it" /></label>
      </> : <>
        <label>Child<select name="childId" required defaultValue={editing.record?.childId ?? childId} disabled={!!editing.record}>{profiles.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        {editing.type === "log" && <label>Log type<select name="logType" defaultValue={editing.record?.logType || "sleep"}>{Object.entries(logTypes).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>}
        <label>{editing.type === "food" ? "Food" : "What happened?"}<input name="title" list={editing.type === "food" ? "bloom-foods" : undefined} required autoFocus maxLength={240}
          defaultValue={editing.record?.title ?? (draft as Partial<Entry> | undefined)?.title}
          placeholder={editing.type === "food" ? "Choose a food, or add your own" : editing.type === "log" ? "Morning nap" : "Those very first steps"} /></label>
        {editing.type === "food" && <datalist id="bloom-foods">{catalog.map((food) => <option key={food.slug} value={food.name}>{food.category}</option>)}</datalist>}
        <div className="form-grid">
          <label>Date<input type="date" name="date" required defaultValue={editing.record?.date ?? localDate()} /></label>
          <label>Time<input type="time" name="time" defaultValue={editing.record?.time} /></label>
        </div>
        {editing.type === "food" && <label>Reaction<select name="reaction" defaultValue={editing.record?.reaction || "neutral"}>{Object.entries(reactions).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>}
        {editing.type !== "milestone" && <label>{editing.type === "food" ? "Amount" : "Amount or measurement"}<input name="amount" maxLength={240} defaultValue={editing.record?.amount} placeholder={editing.type === "food" ? "A few spoonfuls" : "Optional, with its unit: 45 minutes, 120 ml"} /></label>}
      </>}
      <label>Notes<textarea name="notes" rows={3} maxLength={12000} defaultValue={editing.record?.notes ?? (editing.type === "name" ? draft?.notes : "")} placeholder="A little detail to remember…" /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="form-actions">
        {record && (confirming
          ? <span className="confirm-delete">{editing.type === "child" ? `Remove ${(record as Child).name} and everything recorded for them?` : "Remove it for good?"}
            <button type="button" className="danger" disabled={busy} onClick={() => void remove()}>Remove</button>
            <button type="button" className="text-button" onClick={() => setConfirming(false)}>Keep it</button></span>
          : <button type="button" className="danger" disabled={busy} onClick={() => setConfirming(true)}>{editing.type === "child" ? "Remove child" : editing.type === "name" ? "Remove name" : "Delete entry"}</button>)}
        <button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <Button className="primary" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
      </div>
    </Form>
  </Modal>;
}
