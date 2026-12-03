/**
 * Bloom's whole app: the shortlist, and each child's first foods, daily logs and milestones, in the
 * hosted Bloom's look (a sidebar, a page that opens with a badge and a Poppins title, then one card).
 * The same screen runs in the person's browser and inside an assistant's view, where it reaches
 * Bloom only through the host's tool calls.
 *
 * Every place has its own path, so `open_bloom`, host links and Open in browser land on it: /names,
 * /names/<id>, /children/<id>/<foods|logs|milestones> and /entries/<id>.
 */
import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { AskInChat, Form, Modal, OpenInBrowser, PendingSaves, useAction, useAppClient } from "@app-builder/core/react";
import { catalog } from "../bloom/catalog";
import {
  DEFAULT_FOOD_GOAL, genders, kindSection, listAction, localDate, logTypes, nameStatuses, reactions, saveAction, sectionKind, sections,
  type Kind, type Section,
} from "../bloom/fields";
import type { FoodProgress } from "../bloom/store";
import type { BabyName, Child, Entry } from "../schema";
import { label, message } from "./format";
import { FoodsSection } from "./foods";
import { HomeSection } from "./home";
import { JournalSection } from "./journal";
import { NamesSection } from "./names";
import { buttonClass, cx, fieldClass, Icon, Logo, type IconName } from "./ui";

const sectionIcons: Record<Section, IconName> = { names: "heart", foods: "apple", logs: "clock", milestones: "flag" };
const singular: Record<Kind, string> = { food: "a food", log: "a daily log", milestone: "a milestone" };
const UUID = "[0-9a-f-]{36}";
// The child picked last, kept in this browser so a reload or the next visit opens on them. Only a
// convenience: when storage is blocked (a private window, some embeds) Bloom starts on its default.
const CHILD_KEY = "bloom-child";
function savedChild(): string { try { return localStorage.getItem(CHILD_KEY) ?? ""; } catch { return ""; } }
function saveChild(id: string) { try { localStorage.setItem(CHILD_KEY, id); } catch { /* storage blocked */ } }

export { readableDate } from "./format";

/** Where a path puts the person. `/`, `/home` and any path Bloom doesn't know are home. */
export function placeOf(pathname: string): { section: Section; home?: boolean; childId?: string; nameId?: string; entryId?: string } {
  let match = new RegExp(`^/names/(${UUID})$`).exec(pathname);
  if (match) return { section: "names", nameId: match[1] };
  match = new RegExp(`^/children/(${UUID})(?:/(foods|logs|milestones))?$`).exec(pathname);
  if (match) return { section: (match[2] as Section | undefined) ?? "logs", childId: match[1] };
  match = new RegExp(`^/entries/(${UUID})$`).exec(pathname);
  if (match) return { section: "logs", entryId: match[1] };
  const section = /^\/(names|foods|logs|milestones)\/?$/.exec(pathname)?.[1] as Section | undefined;
  return section ? { section } : { section: "names", home: true };
}

export type Editing =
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
  // With no choice yet, a child who's born, since a baby on the way has no foods or logs.
  const childId = [place.childId, opened.data?.childId, rememberedChild].find((id) => id && profiles.some((child) => child.id === id))
    ?? (profiles.find((item) => item.birthDate) ?? profiles[0])?.id ?? "";
  const child = profiles.find((item) => item.id === childId);
  const section: Section = place.entryId && opened.data ? kindSection[opened.data.kind] : place.section;
  const kind = section === "names" ? null : sectionKind[section];
  const journal = useAction<Entry[]>(kind ? listAction[kind] : "list_milestones", { childId, limit: 500 }, { enabled: !!kind && !!childId });
  const home = !!place.home;
  const progress = useAction<FoodProgress>("get_food_progress", { childId }, { enabled: (section === "foods" || home) && !!childId });
  // Home shows where each part stands: the latest log and milestone.
  const latestLog = useAction<Entry[]>("list_daily_logs", { childId, limit: 1 }, { enabled: home && !!childId });
  const latestMilestone = useAction<Entry[]>("list_milestones", { childId, limit: 1 }, { enabled: home && !!childId });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [foodView, setFoodView] = useState<"timeline" | "track">("timeline");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [selected, setSelected] = useState("");
  const [notice, setNotice] = useState("");
  const [ideas, setIdeas] = useState(false);

  useEffect(() => { const saved = savedChild(); if (saved) setRememberedChild(saved); }, []);
  useEffect(() => { if (place.childId) { setRememberedChild(place.childId); saveChild(place.childId); } }, [place.childId]);
  useEffect(() => { if (opened.data) { setRememberedChild(opened.data.childId); saveChild(opened.data.childId); } }, [opened.data]);
  // A path to a record selects it; leaving a section clears the selection.
  useEffect(() => { setSelected(place.nameId ?? place.entryId ?? ""); }, [place.nameId, place.entryId]);
  useEffect(() => { setQuery(""); setFilter("all"); setFoodView("timeline"); setIdeas(false); }, [section]);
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
  const here = home ? "/" : selected ? (section === "names" ? `/names/${selected}` : `/entries/${selected}`) : sectionPath(section);
  useEffect(() => client.setSection({
    title: home ? "Home" : section === "names" ? sections.names : `${child ? child.name + ": " : ""}${sections[section]}`,
    path: here,
    filters: {
      ...(filter !== "all" ? { [section === "names" ? "Status" : section === "foods" ? "Reaction" : "Type"]: label({ ...nameStatuses, ...reactions, ...logTypes }, filter) } : {}),
      ...(query ? { Search: query } : {}),
      ...(section === "foods" && foodView === "track" ? { View: "Track food" } : {}),
    },
  }), [client.setSection, home, section, child?.name, here, filter, query, foodView]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = async () => { await Promise.all([children.refresh(), names.refresh(), journal.refresh(), progress.refresh(), latestLog.refresh(), latestMilestone.refresh(), place.entryId ? opened.refresh() : undefined]); };
  const changed = async (text: string) => { setNotice(text); client.didChange(text); await refresh(); };
  const choose = (id: string) => {
    if (selected === id) { setSelected(""); navigate(sectionPath(section), { replace: true }); return; }
    setSelected(id);
    navigate(section === "names" ? `/names/${id}` : `/entries/${id}`, { replace: true });
  };
  const go = (next: Section) => { setSelected(""); setNotice(""); navigate(sectionPath(next)); };
  const goHome = () => { setSelected(""); setNotice(""); navigate("/"); };
  const pickChild = (id: string) => { setRememberedChild(id); saveChild(id); setSelected(""); if (section !== "names" && !home) navigate(sectionPath(section, id)); };

  const entries = (journal.data ?? []).filter((entry) => (filter === "all" || entry.reaction === filter || entry.logType === filter)
    && `${entry.title} ${entry.notes} ${entry.amount} ${label(logTypes, entry.logType)}`.toLowerCase().includes(query.toLowerCase()));
  const errors = [children.error, section === "names" ? names.error : journal.error, section === "foods" ? progress.error : "", place.entryId ? opened.error : ""].filter(Boolean);
  const csv = () => {
    const cell = (value: string) => /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    return ["Date,Time,Title,Type,Reaction,Amount,Notes", ...entries.map((entry) => [entry.date, entry.time, entry.title, entry.kind === "log" ? label(logTypes, entry.logType) : entry.kind === "food" ? entry.category : "Milestone", label(reactions, entry.reaction), entry.amount, entry.notes].map(cell).join(","))].join("\n");
  };
  const picker = profiles.length > 0 && <label className="w-full sm:w-48">
    <span className="sr-only">Child</span>
    <select id="child-select" className={fieldClass} value={childId} onChange={(event) => pickChild(event.target.value)}>
      {profiles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
  </label>;
  const shared = { child, picker, selected, onChoose: choose, onAddChild: () => setEditing({ type: "child" }), onEditChild: () => child && setEditing({ type: "child", record: child }), onChanged: changed };

  return <div className="flex min-h-dvh flex-col bg-background text-foreground md:flex-row">
    <aside className="flex shrink-0 flex-col gap-5 border-b border-sidebar-border bg-sidebar p-3 text-sidebar-foreground md:sticky md:top-0 md:h-dvh md:w-60 md:gap-6 md:border-b-0 md:border-r md:p-4">
      <Link to="/" className="flex items-center px-2 pt-1 text-foreground" aria-label="Bloom"><Logo className="h-6 w-auto" /></Link>
      <nav aria-label="Bloom" className="grid grid-cols-5 gap-1 md:grid-cols-1">
        {([["home", "home", "Home"], ...(Object.keys(sections) as Section[]).map((key) => [key, sectionIcons[key], sections[key]])] as [Section | "home", IconName, string][]).map(([key, icon, text]) => {
          const current = key === "home" ? home : !home && section === key;
          return <button key={key} type="button" aria-current={current ? "page" : undefined} onClick={() => key === "home" ? goHome() : go(key)}
            className={cx("flex flex-col items-center gap-1 rounded-md px-1 py-2 text-xs font-medium transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:flex-row md:gap-2.5 md:px-2 md:text-sm",
              current && "bg-sidebar-accent text-sidebar-accent-foreground")}>
            <Icon name={icon} className="h-4 w-4" />{text}
          </button>;
        })}
      </nav>
      <div className="flex flex-wrap items-center gap-1 md:block md:space-y-1">
        <p className="hidden px-2 pb-1 text-xs font-medium text-muted-foreground md:block">Your family</p>
        {profiles.map((item) => <button key={item.id} type="button" onClick={() => pickChild(item.id)} aria-pressed={item.id === childId}
          className={cx("flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-sidebar-accent md:w-full", item.id === childId && (section !== "names" || home) && "font-medium text-sidebar-accent-foreground")}>
          <Icon name="baby" className="h-4 w-4 text-muted-foreground" /><span className="truncate">{item.name}</span>
        </button>)}
        {child && <button type="button" className="hidden w-full rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground md:block" onClick={() => setEditing({ type: "child", record: child })}>Edit {child.name}’s profile</button>}
        <button type="button" className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground md:w-full" onClick={() => setEditing({ type: "child" })}>
          <Icon name="plus" className="h-4 w-4" />Add a child
        </button>
      </div>
      <p className="mt-auto hidden px-2 text-xs text-muted-foreground md:block">{client.embedded ? "Your family’s baby journal." : client.localOwner ? "Kept on this computer." : "Your private family journal."}</p>
    </aside>
    <main className="min-w-0 flex-1">
      <header className="flex h-14 items-center justify-between gap-3 border-b px-4 md:px-6">
        <span className="truncate text-sm font-medium">{home ? "Home" : sections[section]}</span>
        <span className="flex items-center gap-1">
          {client.embedded && <OpenInBrowser className={buttonClass.ghost} />}
          <Link className={buttonClass.ghost} to="/settings">Settings</Link>
        </span>
      </header>
      <div className="mx-auto w-full max-w-5xl px-4 pb-10 pt-8 md:px-8">
        <PendingSaves />
        {notice && <p className="mb-4 rounded-md border border-primary/40 bg-primary/10 px-3 py-2 text-sm" role="status">{notice}</p>}
        {errors.map((text, index) => <p className="error mb-4" role="alert" key={index}>{text} <button type="button" className="text-button" onClick={() => void refresh()}>Try again</button></p>)}
        {home
          ? <HomeSection child={child} hasChildren={profiles.length > 0} picker={profiles.length > 1 ? picker : null} names={names.data} progress={progress.data}
            latestLog={latestLog.data?.[0]} latestMilestone={latestMilestone.data?.[0]} onOpen={go} onAddChild={() => setEditing({ type: "child" })} />
          : section === "names"
          ? <NamesSection names={names.data ?? []} loading={names.loading} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} ideas={ideas} setIdeas={setIdeas}
            selected={selected} onChoose={choose} onEdit={(record, draft) => setEditing({ type: "name", record, draft })} onChanged={changed} />
          : section === "foods"
            ? <FoodsSection {...shared} hasChildren={profiles.length > 0} loading={journal.loading || children.loading} entries={entries} total={journal.data?.length ?? 0} progress={progress.data}
              view={foodView} setView={setFoodView} filter={filter} setFilter={setFilter} query={query} setQuery={setQuery}
              onEdit={(record, draft) => setEditing({ type: "food", record, draft })} />
            : <JournalSection {...shared} kind={sectionKind[section]} hasChildren={profiles.length > 0} loading={journal.loading || children.loading} entries={entries} total={journal.data?.length ?? 0}
              filter={filter} setFilter={setFilter} query={query} setQuery={setQuery} onEdit={(record) => setEditing({ type: record?.kind ?? sectionKind[section], record })} />}
        <footer className="mt-10 flex flex-col gap-3 border-t pt-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2"><Logo className="h-3.5 w-auto text-foreground" /><span>Small moments, all in one place.</span></span>
          <span className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {section === "names" && !home && <AskInChat question="Help me find more baby names that fit my shortlist in Bloom.">Ask for name ideas in the chat</AskInChat>}
            {section === "foods" && child && <AskInChat question={`Which first foods could ${child.name} try next, from what's in Bloom?`}>Ask what to try next</AskInChat>}
            {section === "logs" && child && <AskInChat question={`Recap ${child.name}'s day in Bloom.`}>Ask for a recap</AskInChat>}
            {kind && entries.length > 0 && client.can.download && <button type="button" className="text-button" onClick={async () => {
              try { if (!await client.download({ name: `bloom-${section}.csv`, mimeType: "text/csv", text: csv() })) setNotice("The file wasn’t saved here. You can download it from Bloom in your browser."); }
              catch (error) { setNotice(message(error)); }
            }}>Download as CSV</button>}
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
          <label>Shortlist<select name="status" defaultValue={editing.record?.status ?? (draft as Partial<BabyName> | undefined)?.status ?? "considering"}>{Object.entries(nameStatuses).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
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
        {editing.type !== "milestone" && <label>{editing.type === "food" ? "Amount" : "Amount or measurement"}<input name="amount" maxLength={240} defaultValue={editing.record?.amount} placeholder={editing.type === "food" ? "e.g., 1/2 cup, 3 pieces, small portion" : "Optional, with its unit: 45 minutes, 120 ml"} /></label>}
      </>}
      <label>Notes<textarea name="notes" rows={3} maxLength={12000} defaultValue={editing.record?.notes ?? (editing.type === "name" ? draft?.notes : "")} placeholder="A little detail to remember…" /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="form-actions">
        {record && (confirming
          ? <span className="confirm-delete">{editing.type === "child" ? `Remove ${(record as Child).name} and everything recorded for them?` : "Remove it for good?"}
            <button type="button" className="danger" disabled={busy} onClick={() => void remove()}>Remove</button>
            <button type="button" className="text-button" onClick={() => setConfirming(false)}>Keep it</button></span>
          : <button type="button" className="danger" disabled={busy} onClick={() => setConfirming(true)}>{editing.type === "child" ? "Remove child" : editing.type === "name" ? "Remove name" : "Delete entry"}</button>)}
        <button type="button" className={buttonClass.outline} disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className={buttonClass.primary} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </Form>
  </Modal>;
}
