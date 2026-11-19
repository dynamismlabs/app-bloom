/**
 * Bloom's records and rules: the November draft's three tests, run through the
 * kit's action router, and what the port added (updates that change only what
 * they're given, removing a child, goal dates). All data is fictional.
 */
import { describe, expect, it } from "vitest";
import { users } from "@app-builder/core/schema";
import { application } from "../src/app";
import type { BabyName, Child, Entry } from "../src/schema";
import { call, contextFor, family, platform, restart, setup } from "./helpers";

const id = () => crypto.randomUUID();

describe("the four tools", () => {
  it("persist, retry a create as one record, refuse a stale update, and survive a restart", async () => {
    await setup();
    const child = await call<Child>("save_child", { id: id(), name: "Pip" });
    const name = await call<BabyName>("save_baby_name", { id: id(), name: "Rowan" });
    for (const [action, fields] of [
      ["save_food_log", { title: "Avocado", reaction: "liked" }],
      ["save_daily_log", { title: "Morning nap", logType: "sleep", amount: "45 minutes" }],
      ["save_milestone", { title: "First steps" }],
    ] as const) {
      const input = { id: id(), childId: child.id, date: "2026-08-04", ...fields };
      const first = await call<Entry>(action, input);
      expect(await call<Entry>(action, input)).toEqual(first);
    }
    expect(await call<Child>("save_child", { id: child.id, name: "Pip" })).toEqual(child);
    const favorite = await call<BabyName>("update_baby_name", { id: name.id, status: "favorite", expectedUpdatedAt: name.updatedAt });
    expect(favorite.status).toBe("favorite");
    await expect(call("update_baby_name", { id: name.id, status: "passed", expectedUpdatedAt: name.updatedAt })).rejects.toThrow(/changed since you read it/);
    await restart();
    for (const list of ["list_children", "list_baby_names", "list_food_logs", "list_daily_logs", "list_milestones"]) expect(await call<unknown[]>(list)).toHaveLength(1);
    expect((await call<BabyName[]>("list_baby_names"))[0].status).toBe("favorite");
    const exported = await application.exportData!(contextFor()) as { records: { entries: Entry[]; children: Child[]; babyNames: BabyName[] } };
    expect(exported.records.entries).toHaveLength(3);
    expect(exported.records.children).toHaveLength(1);
    expect(exported.records.babyNames).toHaveLength(1);
  });

  it("changes only the fields an update is given", async () => {
    await setup();
    const { rowan, pip, nap } = await family();
    const favorite = await call<BabyName>("update_baby_name", { id: rowan.id, expectedUpdatedAt: rowan.updatedAt, status: "favorite" });
    expect(favorite).toMatchObject({ status: "favorite", origin: "A tree", notes: "Easy to say.", gender: "unisex" });
    const renamed = await call<Child>("update_child", { id: pip.id, expectedUpdatedAt: pip.updatedAt, notes: "Loves the park." });
    expect(renamed).toMatchObject({ name: "Pip", birthDate: "2026-02-03", foodGoal: 100, notes: "Loves the park." });
    const corrected = await call<Entry>("update_journal_entry", { id: nap.id, expectedUpdatedAt: nap.updatedAt, amount: "50 minutes", logType: "sleep" });
    expect(corrected).toMatchObject({ title: "Morning nap", time: "09:30", amount: "50 minutes", logType: "sleep", childId: pip.id });
    expect(Date.parse(corrected.updatedAt)).toBeGreaterThan(Date.parse(nap.updatedAt));
  });

  it("reads and filters the journal: dates, words, reactions and log types", async () => {
    await setup();
    const { pip, avocado, nap } = await family();
    await call("save_food_log", { id: id(), childId: pip.id, title: "Peanut & Peanut Butter", date: "2026-08-10", reaction: "allergy", notes: "Red cheeks after a few minutes." });
    await call("save_daily_log", { id: id(), childId: pip.id, title: "Wet diaper", date: "2026-08-04", time: "11:00", logType: "diaper" });
    expect((await call<Entry[]>("list_food_logs", { childId: pip.id, reaction: "allergy" })).map((entry) => entry.title)).toEqual(["Peanut & Peanut Butter"]);
    expect((await call<Entry[]>("list_food_logs", { query: "cheeks" })).map((entry) => entry.title)).toEqual(["Peanut & Peanut Butter"]);
    expect((await call<Entry[]>("list_food_logs", { before: "2026-08-05" })).map((entry) => entry.id)).toEqual([avocado.id]);
    expect((await call<Entry[]>("list_daily_logs", { logType: "sleep" })).map((entry) => entry.id)).toEqual([nap.id]);
    // Newest first, and a later time on the same day first.
    expect((await call<Entry[]>("list_daily_logs", { after: "2026-08-04", before: "2026-08-04" })).map((entry) => entry.title)).toEqual(["Wet diaper", "Morning nap"]);
    expect(await call<Entry>("get_journal_entry", { id: nap.id })).toEqual(nap);
  });

  it("keeps another account out: no reading, attaching, changing or deleting", async () => {
    await setup();
    const child = await call<Child>("save_child", { id: id(), name: "Private child" });
    const entry = await call<Entry>("save_milestone", { id: id(), childId: child.id, title: "Private milestone", date: "2026-08-04" });
    const other = { id: "other", name: "Other", email: "other@example.test" };
    await platform().db.insert(users).values({ id: "other", name: "Other", email: "other@example.test", emailVerified: true });
    expect(await call("list_children", {}, undefined, other)).toEqual([]);
    expect(await call("list_milestones", {}, undefined, other)).toEqual([]);
    await expect(call("save_milestone", { id: id(), childId: child.id, title: "Not yours", date: "2026-08-04" }, undefined, other)).rejects.toThrow(/Choose a child/);
    await expect(call("save_child", { id: child.id, name: "Collision" }, undefined, other)).rejects.toThrow(/Choose a new ID/);
    await expect(call("get_journal_entry", { id: entry.id }, undefined, other)).rejects.toThrow(/isn't in Bloom/);
    await expect(call("update_journal_entry", { id: entry.id, title: "Changed", expectedUpdatedAt: entry.updatedAt }, undefined, other)).rejects.toThrow(/isn't in Bloom/);
    expect(await call("delete_journal_entry", { id: entry.id, expectedUpdatedAt: entry.updatedAt }, undefined, other)).toEqual({ id: entry.id, deleted: true });
    await expect(call("get_food_progress", { childId: child.id }, undefined, other)).rejects.toThrow(/Choose a child/);
    expect(await call<Entry>("get_journal_entry", { id: entry.id })).toEqual(entry);
  });
});

describe("first foods", () => {
  it("counts distinct foods by name, strictly checks dates, and recounts after a delete", async () => {
    await setup();
    const child = await call<Child>("save_child", { id: id(), name: "Pip" });
    const create = (title: string, date = "2026-08-04", reaction = "neutral") => call<Entry>("save_food_log", { id: id(), childId: child.id, title, date, reaction });
    const first = await create("Avocado", "2026-08-01", "disliked");
    await create(" AVOCADO ", "2026-08-03", "liked");
    const banana = await create("Banana");
    const progress = await call("get_food_progress", { childId: child.id });
    expect(progress.tried).toBe(2);
    expect(progress.foods.map((food: { name: string }) => food.name)).toEqual(["Banana", "Avocado"]);
    expect(progress.foods[1]).toMatchObject({ reaction: "liked", firstDate: "2026-08-01", lastDate: "2026-08-03", times: 2, category: "Fruit" });
    expect(first.foodKey).toBe("avocado");
    await expect(create("Pear", "2026-02-30")).rejects.toThrow(/real calendar date/);
    await expect(call("save_food_log", { id: id(), childId: child.id, title: "Pear", date: "2026-08-04", time: "25:00" })).rejects.toThrow(/24-hour time/);
    await call("delete_journal_entry", { id: banana.id, expectedUpdatedAt: banana.updatedAt });
    expect((await call("get_food_progress", { childId: child.id })).tried).toBe(1);
    expect((await call<{ name: string }[]>("search_foods", { query: "avocado" }))[0].name).toBe("Avocado");
    expect((await call<{ category: string }[]>("search_foods", { category: "Tree Nut", limit: 500 })).every((food) => food.category === "Tree Nut")).toBe(true);
  });

  it("files custom foods as Custom unless given a category, and keeps it on a rename", async () => {
    await setup();
    const child = await call<Child>("save_child", { id: id(), name: "Pip" });
    const lassi = await call<Entry>("save_food_log", { id: id(), childId: child.id, title: "Mango lassi", date: "2026-08-04", category: "Drink" });
    const mash = await call<Entry>("save_food_log", { id: id(), childId: child.id, title: "Grandma's mash", date: "2026-08-04" });
    expect([lassi.category, mash.category]).toEqual(["Drink", "Custom"]);
    expect((await call<Entry>("update_journal_entry", { id: lassi.id, expectedUpdatedAt: lassi.updatedAt, title: "Mango lassi (thin)" })).category).toBe("Drink");
    // Renaming to a catalog food takes the catalog's category.
    expect((await call<Entry>("update_journal_entry", { id: mash.id, expectedUpdatedAt: mash.updatedAt, title: "Sweet potato" })).category).toBe("Vegetable");
  });

  it("aims for the first birthday when no goal date is set, and lists observed allergies", async () => {
    await setup();
    const child = await call<Child>("save_child", { id: id(), name: "Pip", birthDate: "2028-02-29" });
    await call("save_food_log", { id: id(), childId: child.id, title: "Egg", date: "2028-09-01", reaction: "allergy" });
    await call("save_food_log", { id: id(), childId: child.id, title: "Egg", date: "2028-09-08", reaction: "neutral" });
    let progress = await call("get_food_progress", { childId: child.id });
    expect(progress).toMatchObject({ goal: 100, goalDate: "2029-02-28", goalDateFrom: "first birthday", reactions: { neutral: 1, allergy: 0 } });
    expect(progress.foods[0]).toMatchObject({ name: "Egg", reaction: "neutral", allergy: true });
    const updated = await call<Child>("update_child", { id: child.id, expectedUpdatedAt: child.updatedAt, foodGoal: 50, foodGoalDate: "2028-12-31" });
    progress = await call("get_food_progress", { childId: updated.id });
    expect(progress).toMatchObject({ goal: 50, goalDate: "2028-12-31", goalDateFrom: "profile" });
  });
});

describe("removing", () => {
  it("removes a child with all of their entries, only when the profile is the one the person saw", async () => {
    await setup();
    const { pip, sprout } = await family();
    await call("save_milestone", { id: id(), childId: sprout.id, title: "Hiccups", date: "2026-11-01" });
    const renamed = await call<Child>("update_child", { id: pip.id, expectedUpdatedAt: pip.updatedAt, name: "Pippa" });
    await expect(call("delete_child", { id: pip.id, expectedUpdatedAt: pip.updatedAt })).rejects.toThrow(/changed since you read it/);
    expect(await call<Entry[]>("list_food_logs", { childId: pip.id })).toHaveLength(1);
    expect(await call("delete_child", { id: pip.id, expectedUpdatedAt: renamed.updatedAt })).toEqual({ id: pip.id, deleted: true, entries: 3 });
    expect((await call<Child[]>("list_children")).map((child) => child.name)).toEqual(["Sprout"]);
    expect(await call<Entry[]>("list_milestones")).toHaveLength(1);
  });

  it("removes a name, and treats removing it again as done", async () => {
    await setup();
    const { rowan } = await family();
    expect(await call("delete_baby_name", { id: rowan.id, expectedUpdatedAt: rowan.updatedAt })).toEqual({ id: rowan.id, deleted: true });
    expect(await call("delete_baby_name", { id: rowan.id, expectedUpdatedAt: rowan.updatedAt })).toEqual({ id: rowan.id, deleted: true });
    expect((await call<BabyName[]>("list_baby_names")).map((name) => name.name)).toEqual(["Wren"]);
  });
});
