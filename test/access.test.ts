/**
 * What each connection may see: the consent screen limits a connection to the
 * name shortlist and to single children, and to reading only. Every read,
 * view, record, retry and count applies it. Checked over MCP with a real
 * connection token and through the action router. All data is fictional.
 */
import { describe, expect, it } from "vitest";
import { application } from "../src/app";
import type { Child, Entry } from "../src/schema";
import { call, connect, contextFor, family, setup, tool } from "./helpers";

const id = () => crypto.randomUUID();

describe("sources on the consent screen", () => {
  it("offers the shortlist and each child, and drops a removed child", async () => {
    await setup();
    const { pip, sprout } = await family();
    const offered = await application.sources!.list(contextFor());
    // The shortlist first, then every child (newest first; two made in the same millisecond may come either way).
    expect(offered[0]).toMatchObject({ id: "names", name: "Baby name shortlist" });
    expect(offered.slice(1).map((source) => [source.id, source.name]).sort()).toEqual([[`child:${pip.id}`, "Pip"], [`child:${sprout.id}`, "Sprout"]].sort());
    await call("delete_child", { id: sprout.id, expectedUpdatedAt: sprout.updatedAt });
    expect((await application.sources!.list(contextFor())).map((source) => source.id)).toEqual(["names", `child:${pip.id}`]);
  });
});

describe("a connection limited to one child", () => {
  it("sees only that child's profile and journal, and nothing of the shortlist", async () => {
    await setup();
    const { pip, sprout, avocado } = await family();
    const hidden = await call<Entry>("save_milestone", { id: id(), childId: sprout.id, title: "A kick", date: "2026-11-02" });
    const token = await connect({ sources: [`child:${pip.id}`] });
    expect((await tool<Child[]>(token, "list_children")).ok && (await tool<Child[]>(token, "list_children") as { value: Child[] }).value.map((child) => child.name)).toEqual(["Pip"]);
    const milestones = await tool<Entry[]>(token, "list_milestones");
    expect(milestones.ok && milestones.value.map((entry) => entry.title)).toEqual(["First steps"]);
    expect(await tool(token, "list_milestones", { childId: sprout.id })).toEqual({ ok: false, error: expect.stringMatching(/Choose a child/) });
    expect(await tool(token, "get_journal_entry", { id: hidden.id })).toEqual({ ok: false, error: expect.stringMatching(/isn't in Bloom/) });
    expect(await tool(token, "get_food_progress", { childId: sprout.id })).toEqual({ ok: false, error: expect.stringMatching(/Choose a child/) });
    expect(await tool(token, "list_baby_names")).toEqual({ ok: false, error: expect.stringMatching(/wasn't given the baby name shortlist/) });
    expect(await tool(token, "save_baby_name", { id: id(), name: "Juniper" })).toEqual({ ok: false, error: expect.stringMatching(/wasn't given the baby name shortlist/) });
    expect(await tool(token, "save_child", { id: id(), name: "Another" })).toEqual({ ok: false, error: expect.stringMatching(/Only a connection that can see all of Bloom/) });
    // It may still write where it may read.
    const saved = await tool<Entry>(token, "save_food_log", { id: id(), childId: pip.id, title: "Banana", date: "2026-08-06" });
    expect(saved.ok).toBe(true);
    expect(await tool(token, "save_food_log", { id: id(), childId: sprout.id, title: "Banana", date: "2026-08-06" })).toEqual({ ok: false, error: expect.stringMatching(/Choose a child/) });
    // A retry with an id that belongs to the hidden child learns nothing about it.
    expect(await tool(token, "save_milestone", { id: hidden.id, childId: pip.id, title: "Guess", date: "2026-08-06" })).toEqual({ ok: false, error: "Choose a new ID." });
    // Its own retry returns its record.
    expect(await tool(token, "save_food_log", { id: avocado.id, childId: pip.id, title: "Avocado", date: "2026-08-04" })).toMatchObject({ ok: true, value: { id: avocado.id } });
  });

  it("applies the same limit to cards, the @ menu and record reads", async () => {
    await setup();
    const { pip, sprout, rowan, steps } = await family();
    const hidden = await call<Entry>("save_milestone", { id: id(), childId: sprout.id, title: "First kick", date: "2026-11-02" });
    const token = await connect({ sources: [`child:${pip.id}`] });
    const journal = await tool<{ view: string; data: { entries: Entry[] } }>(token, "show_bloom_journal", { kind: "milestone" });
    expect(journal.ok && journal.value.data.entries.map((entry) => entry.title)).toEqual(["First steps"]);
    expect(await tool(token, "show_baby_names")).toMatchObject({ ok: false });
    expect(await tool(token, "show_food_progress", { childId: sprout.id })).toMatchObject({ ok: false });
    const progress = await tool<{ data: { child: Child } }>(token, "show_food_progress");
    expect(progress.ok && progress.value.data.child.name).toBe("Pip");
    const found = await tool<unknown>(token, "search_mentions", { query: "first" });
    expect(JSON.stringify(found)).toContain(steps.id);
    expect(JSON.stringify(found)).not.toContain(hidden.id);
    const records = application.records!;
    const limited = contextFor({ sources: [`child:${pip.id}`], write: true });
    expect(await records.read(limited, `/entries/${hidden.id}`)).toBeNull();
    expect(await records.read(limited, `/children/${sprout.id}`)).toBeNull();
    expect(await records.read(limited, `/names/${rowan.id}`)).toBeNull();
    expect((await records.read(limited, `/entries/${steps.id}`))?.text).toContain("Across the kitchen.");
    expect((await records.search(limited, "")).map((link) => link.path)).not.toContain(`/children/${sprout.id}`);
    const exported = await application.exportData!(limited) as { records: { children: Child[]; babyNames: unknown[]; entries: Entry[] } };
    expect(exported.records.children.map((child) => child.name)).toEqual(["Pip"]);
    expect(exported.records.babyNames).toEqual([]);
    expect(exported.records.entries.some((entry) => entry.childId === sprout.id)).toBe(false);
  });

  it("can't remove a child, even one it sees", async () => {
    await setup();
    const { pip } = await family();
    const limited = { sources: [`child:${pip.id}`], write: true };
    await expect(call("delete_child", { id: pip.id, expectedUpdatedAt: pip.updatedAt }, limited)).rejects.toThrow(/Only a connection that can see all of Bloom/);
    expect(await call<Child[]>("list_children")).toHaveLength(2);
  });
});

describe("a connection limited to the shortlist", () => {
  it("sees names and no children", async () => {
    await setup();
    await family();
    const token = await connect({ sources: ["names"] });
    expect(await tool(token, "list_children")).toEqual({ ok: true, value: [] });
    expect(await tool(token, "list_daily_logs")).toEqual({ ok: true, value: [] });
    const names = await tool<{ name: string }[]>(token, "list_baby_names");
    expect(names.ok && names.value.map((name) => name.name).sort()).toEqual(["Rowan", "Wren"]);
  });
});

describe("a read-only connection", () => {
  it("reads everything and changes nothing", async () => {
    await setup();
    const { pip, rowan } = await family();
    const token = await connect({ write: false });
    expect((await tool<Child[]>(token, "list_children")).ok).toBe(true);
    for (const [name, args] of [
      ["save_food_log", { id: id(), childId: pip.id, title: "Pear", date: "2026-08-06" }],
      ["update_baby_name", { id: rowan.id, expectedUpdatedAt: rowan.updatedAt, status: "chosen" }],
      ["update_child", { id: pip.id, expectedUpdatedAt: pip.updatedAt, notes: "x" }],
    ] as const) expect(await tool(token, name, args)).toMatchObject({ ok: false });
    expect((await call<{ name: string; status: string }[]>("list_baby_names")).find((name) => name.name === "Rowan")?.status).toBe("considering");
  });
});
