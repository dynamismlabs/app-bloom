/**
 * Bloom's records and rules. Every read and write goes through here, and every
 * one checks two things: the row is this account's (`user_id`), and the
 * caller's connection was given its source (the name shortlist, or one
 * child). The person's own browser has no connection and sees everything.
 *
 * Writes are single statements or one atomic batch, so Bloom runs on the
 * core's D1-compatible database on Node and Cloudflare alike.
 */
import { allowedSources, existingOnRetry, requireSource, type Context } from "@app-builder/core";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { babyNames, children, entries, type BabyName, type Child, type Entry } from "../schema";
import { catalogFood, CUSTOM_CATEGORY } from "./catalog";
import { childSource, firstBirthday, foodKey, NAMES_SOURCE, type Gender, type Kind, type LogType, type NameStatus, type Reaction } from "./fields";

const NO_CHILD = "Choose a child from your Bloom profiles.";
const NO_ENTRY = "That journal entry isn't in Bloom.";
const NO_NAME = "That name isn't on the shortlist.";
const NO_NAMES = "This connection wasn't given the baby name shortlist.";

const conflict = (what: string) => new TRPCError({ code: "CONFLICT", message: `This ${what} changed since you read it. Read it again before saving.` });
/** The next updatedAt: now, and always later than the one it replaces. */
const tick = (expected: string) => new Date(Math.max(Date.now(), Date.parse(expected) + 1)).toISOString();
const now = () => new Date().toISOString();
/** The fields actually given: an update changes only those. */
const defined = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as Partial<T>;

/** The children this request may see, or null for all of them. */
export function visibleChildIds(ctx: Context): string[] | null {
  const allowed = allowedSources(ctx);
  return allowed && allowed.filter((source) => source.startsWith("child:")).map((source) => source.slice("child:".length));
}
/** A where-clause limiting a child id column to the children this request may see. */
export function visibleChildren(ctx: Context, column: SQLiteColumn): SQL | undefined {
  const ids = visibleChildIds(ctx);
  return ids ? inArray(column, ids) : undefined;
}
export const canSeeNames = (ctx: Context) => allowedSources(ctx)?.includes(NAMES_SOURCE) ?? true;
/** Adding or removing a child changes what Bloom is made of, so only a caller that sees all of it may. */
function requireEverything(ctx: Context, message: string) {
  if (ctx.connection && ctx.connection.sources !== null) throw new TRPCError({ code: "FORBIDDEN", message });
}

// Children

export async function listChildren(ctx: Context): Promise<Child[]> {
  return ctx.platform.db.select().from(children)
    .where(and(eq(children.userId, ctx.viewer.id), visibleChildren(ctx, children.id)))
    .orderBy(desc(children.createdAt), desc(children.id));
}

export async function getChild(ctx: Context, id: string): Promise<Child> {
  requireSource(ctx, childSource(id), NO_CHILD);
  const [child] = await ctx.platform.db.select().from(children).where(and(eq(children.id, id), eq(children.userId, ctx.viewer.id)));
  if (!child) throw new TRPCError({ code: "NOT_FOUND", message: NO_CHILD });
  return child;
}

export interface ChildFields { name: string; birthDate: string; dueDate: string; foodGoal: number; foodGoalDate: string; notes: string }

export async function saveChild(ctx: Context, input: ChildFields & { id: string }): Promise<Child> {
  requireEverything(ctx, "Only a connection that can see all of Bloom can add a child. Add them in Bloom itself.");
  const [existing] = await ctx.platform.db.select().from(children).where(eq(children.id, input.id));
  if (existing) return existingOnRetry(ctx, existing.userId === ctx.viewer.id ? existing : undefined, childSource(existing.id));
  const timestamp = now();
  await ctx.platform.db.insert(children).values({ ...input, userId: ctx.viewer.id, createdAt: timestamp, updatedAt: timestamp }).onConflictDoNothing();
  const [saved] = await ctx.platform.db.select().from(children).where(and(eq(children.id, input.id), eq(children.userId, ctx.viewer.id)));
  if (!saved) throw new TRPCError({ code: "CONFLICT", message: "Choose a new ID." });
  return saved;
}

export async function updateChild(ctx: Context, { id, expectedUpdatedAt, ...changes }: Partial<ChildFields> & { id: string; expectedUpdatedAt: string }): Promise<Child> {
  await getChild(ctx, id);
  const [updated] = await ctx.platform.db.update(children).set({ ...defined(changes), updatedAt: tick(expectedUpdatedAt) })
    .where(and(eq(children.id, id), eq(children.userId, ctx.viewer.id), eq(children.updatedAt, expectedUpdatedAt))).returning();
  if (!updated) throw conflict("profile");
  return updated;
}

/** Remove a child and every journal entry for them, all or nothing. */
export async function deleteChild(ctx: Context, { id, expectedUpdatedAt }: { id: string; expectedUpdatedAt: string }) {
  requireEverything(ctx, "Only a connection that can see all of Bloom can remove a child. Remove them in Bloom itself.");
  const child = await getChild(ctx, id);
  if (child.updatedAt !== expectedUpdatedAt) throw conflict("profile");
  const [{ count }] = await ctx.platform.db.select({ count: sql<number>`count(*)` }).from(entries).where(and(eq(entries.childId, id), eq(entries.userId, ctx.viewer.id)));
  // One batch is one transaction. The entries go only if the profile is still the one the person saw.
  const unchanged = sql`EXISTS (SELECT 1 FROM children WHERE id = ${id} AND user_id = ${ctx.viewer.id} AND updated_at = ${expectedUpdatedAt})`;
  await ctx.platform.db.batch([
    ctx.platform.db.delete(entries).where(and(eq(entries.childId, id), eq(entries.userId, ctx.viewer.id), unchanged)),
    ctx.platform.db.delete(children).where(and(eq(children.id, id), eq(children.userId, ctx.viewer.id), eq(children.updatedAt, expectedUpdatedAt))),
  ]);
  const [left] = await ctx.platform.db.select({ id: children.id }).from(children).where(eq(children.id, id));
  if (left) throw conflict("profile");
  return { id, deleted: true as const, entries: Number(count) };
}

// Baby names

export interface NameFields { name: string; gender: Gender; status: NameStatus; origin: string; meaning: string; notes: string }

export async function listNames(ctx: Context, filter: { status?: NameStatus; gender?: Gender; query?: string; ids?: string[]; limit: number }): Promise<BabyName[]> {
  requireSource(ctx, NAMES_SOURCE, NO_NAMES);
  const query = filter.query?.trim().toLocaleLowerCase("en-US");
  return ctx.platform.db.select().from(babyNames).where(and(
    eq(babyNames.userId, ctx.viewer.id),
    filter.status ? eq(babyNames.status, filter.status) : undefined,
    filter.gender ? eq(babyNames.gender, filter.gender) : undefined,
    filter.ids ? inArray(babyNames.id, filter.ids) : undefined,
    query ? sql`instr(lower(${babyNames.name} || ' ' || ${babyNames.origin} || ' ' || ${babyNames.meaning} || ' ' || ${babyNames.notes}), ${query}) > 0` : undefined,
  )).orderBy(desc(babyNames.createdAt), desc(babyNames.id)).limit(filter.limit);
}

export async function getName(ctx: Context, id: string): Promise<BabyName> {
  requireSource(ctx, NAMES_SOURCE, NO_NAMES);
  const [name] = await ctx.platform.db.select().from(babyNames).where(and(eq(babyNames.id, id), eq(babyNames.userId, ctx.viewer.id)));
  if (!name) throw new TRPCError({ code: "NOT_FOUND", message: NO_NAME });
  return name;
}

export async function saveName(ctx: Context, input: NameFields & { id: string }): Promise<BabyName> {
  requireSource(ctx, NAMES_SOURCE, NO_NAMES);
  const [existing] = await ctx.platform.db.select().from(babyNames).where(eq(babyNames.id, input.id));
  if (existing) return existingOnRetry(ctx, existing.userId === ctx.viewer.id ? existing : undefined, NAMES_SOURCE);
  const timestamp = now();
  await ctx.platform.db.insert(babyNames).values({ ...input, userId: ctx.viewer.id, createdAt: timestamp, updatedAt: timestamp }).onConflictDoNothing();
  const [saved] = await ctx.platform.db.select().from(babyNames).where(and(eq(babyNames.id, input.id), eq(babyNames.userId, ctx.viewer.id)));
  if (!saved) throw new TRPCError({ code: "CONFLICT", message: "Choose a new ID." });
  return saved;
}

export async function updateName(ctx: Context, { id, expectedUpdatedAt, ...changes }: Partial<NameFields> & { id: string; expectedUpdatedAt: string }): Promise<BabyName> {
  await getName(ctx, id);
  const [updated] = await ctx.platform.db.update(babyNames).set({ ...defined(changes), updatedAt: tick(expectedUpdatedAt) })
    .where(and(eq(babyNames.id, id), eq(babyNames.userId, ctx.viewer.id), eq(babyNames.updatedAt, expectedUpdatedAt))).returning();
  if (!updated) throw conflict("name");
  return updated;
}

export async function deleteName(ctx: Context, { id, expectedUpdatedAt }: { id: string; expectedUpdatedAt: string }) {
  requireSource(ctx, NAMES_SOURCE, NO_NAMES);
  const [name] = await ctx.platform.db.select().from(babyNames).where(and(eq(babyNames.id, id), eq(babyNames.userId, ctx.viewer.id)));
  if (!name) return { id, deleted: true as const };
  if (name.updatedAt !== expectedUpdatedAt) throw conflict("name");
  await ctx.platform.db.delete(babyNames).where(and(eq(babyNames.id, id), eq(babyNames.userId, ctx.viewer.id), eq(babyNames.updatedAt, expectedUpdatedAt)));
  return { id, deleted: true as const };
}

// Journal entries: first foods, daily logs and milestones

export interface EntryFilter {
  kind?: Kind; childId?: string; ids?: string[]; after?: string; before?: string;
  query?: string; reaction?: Reaction; logType?: LogType; limit: number;
}

export async function listEntries(ctx: Context, filter: EntryFilter): Promise<Entry[]> {
  if (filter.childId) await getChild(ctx, filter.childId);
  const query = filter.query?.trim().toLocaleLowerCase("en-US");
  return ctx.platform.db.select().from(entries).where(and(
    eq(entries.userId, ctx.viewer.id),
    filter.childId ? eq(entries.childId, filter.childId) : visibleChildren(ctx, entries.childId),
    filter.kind ? eq(entries.kind, filter.kind) : undefined,
    filter.ids ? inArray(entries.id, filter.ids) : undefined,
    filter.after ? gte(entries.date, filter.after) : undefined,
    filter.before ? lte(entries.date, filter.before) : undefined,
    filter.reaction ? eq(entries.reaction, filter.reaction) : undefined,
    filter.logType ? eq(entries.logType, filter.logType) : undefined,
    query ? sql`instr(lower(${entries.title} || ' ' || ${entries.notes} || ' ' || ${entries.amount}), ${query}) > 0` : undefined,
  )).orderBy(desc(entries.date), desc(entries.time), desc(entries.createdAt), desc(entries.id)).limit(filter.limit);
}

export async function getEntry(ctx: Context, id: string): Promise<Entry> {
  const [entry] = await ctx.platform.db.select().from(entries).where(and(eq(entries.id, id), eq(entries.userId, ctx.viewer.id), visibleChildren(ctx, entries.childId)));
  if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: NO_ENTRY });
  return entry;
}

export interface EntryFields {
  childId: string; title: string; date: string; time: string; notes: string;
  amount: string; reaction: Reaction | ""; logType: LogType | ""; category: string;
}

/** What a food's title means for counting and its category: the catalog's, or the one given, or Custom. */
function foodColumns(kind: Kind, title: string, category: string) {
  if (kind !== "food") return { foodKey: "", category: "" };
  return { foodKey: foodKey(title), category: catalogFood(title)?.category ?? (category.trim() || CUSTOM_CATEGORY) };
}

export async function saveEntry(ctx: Context, kind: Kind, input: EntryFields & { id: string }): Promise<Entry> {
  await getChild(ctx, input.childId);
  const [existing] = await ctx.platform.db.select().from(entries).where(eq(entries.id, input.id));
  if (existing) return existingOnRetry(ctx, existing.userId === ctx.viewer.id && existing.kind === kind ? existing : undefined, childSource(existing.childId));
  const timestamp = now();
  await ctx.platform.db.insert(entries).values({
    ...input, kind, ...foodColumns(kind, input.title, input.category),
    reaction: kind === "food" ? input.reaction : "", logType: kind === "log" ? input.logType : "",
    userId: ctx.viewer.id, createdAt: timestamp, updatedAt: timestamp,
  }).onConflictDoNothing();
  const [saved] = await ctx.platform.db.select().from(entries).where(and(eq(entries.id, input.id), eq(entries.userId, ctx.viewer.id), eq(entries.kind, kind)));
  if (!saved) throw new TRPCError({ code: "CONFLICT", message: "Choose a new ID." });
  return saved;
}

export interface EntryChanges {
  id: string; expectedUpdatedAt: string;
  title?: string; date?: string; time?: string; notes?: string; amount?: string; reaction?: Reaction; logType?: LogType;
}

/** Change only the fields given. An entry's child and kind never change. */
export async function updateEntry(ctx: Context, { id, expectedUpdatedAt, reaction, logType, ...changes }: EntryChanges): Promise<Entry> {
  const current = await getEntry(ctx, id);
  const title = changes.title ?? current.title;
  const [updated] = await ctx.platform.db.update(entries).set({
    // A catalog food's category comes from the catalog. A custom food keeps the one it was given.
    ...defined(changes), ...foodColumns(current.kind, title, catalogFood(current.title) ? "" : current.category),
    ...(current.kind === "food" && reaction ? { reaction } : {}),
    ...(current.kind === "log" && logType ? { logType } : {}),
    updatedAt: tick(expectedUpdatedAt),
  }).where(and(eq(entries.id, id), eq(entries.userId, ctx.viewer.id), eq(entries.updatedAt, expectedUpdatedAt))).returning();
  if (!updated) throw conflict("entry");
  return updated;
}

export async function deleteEntry(ctx: Context, { id, expectedUpdatedAt }: { id: string; expectedUpdatedAt: string }) {
  const [entry] = await ctx.platform.db.select().from(entries).where(and(eq(entries.id, id), eq(entries.userId, ctx.viewer.id), visibleChildren(ctx, entries.childId)));
  if (!entry) return { id, deleted: true as const };
  if (entry.updatedAt !== expectedUpdatedAt) throw conflict("entry");
  await ctx.platform.db.delete(entries).where(and(eq(entries.id, id), eq(entries.userId, ctx.viewer.id), eq(entries.updatedAt, expectedUpdatedAt)));
  return { id, deleted: true as const };
}

// First-food progress

export interface TriedFood {
  name: string; category: string; reaction: string; firstDate: string; lastDate: string; times: number; allergy: boolean;
}
export interface FoodProgress {
  childId: string; childName: string; tried: number; goal: number;
  /** The goal date: the profile's own, else the first birthday when the birthday is known, else "". */
  goalDate: string; goalDateFrom: "profile" | "first birthday" | "";
  /** Each distinct food, most recently first tried first. `reaction` is the latest one recorded. */
  foods: TriedFood[];
  /** By the latest reaction to each food. */
  reactions: Record<Reaction, number>;
}

export async function foodProgress(ctx: Context, childId: string): Promise<FoodProgress> {
  const child = await getChild(ctx, childId);
  const rows = await ctx.platform.db.select({ key: entries.foodKey, title: entries.title, category: entries.category, reaction: entries.reaction, date: entries.date })
    .from(entries).where(and(eq(entries.userId, ctx.viewer.id), eq(entries.childId, childId), eq(entries.kind, "food")))
    .orderBy(asc(entries.date), asc(entries.time), asc(entries.createdAt), asc(entries.id));
  const foods = new Map<string, TriedFood>();
  for (const row of rows) {
    const food = foods.get(row.key);
    if (!food) foods.set(row.key, { name: row.title, category: row.category, reaction: row.reaction, firstDate: row.date, lastDate: row.date, times: 1, allergy: row.reaction === "allergy" });
    else Object.assign(food, { reaction: row.reaction || food.reaction, lastDate: row.date, times: food.times + 1, allergy: food.allergy || row.reaction === "allergy" });
  }
  const tried = [...foods.values()].reverse();
  const reactions: Record<Reaction, number> = { liked: 0, neutral: 0, disliked: 0, allergy: 0 };
  for (const food of tried) if (food.reaction in reactions) reactions[food.reaction as Reaction]++;
  const birthdayGoal = child.foodGoalDate ? "" : firstBirthday(child.birthDate);
  return {
    childId, childName: child.name, tried: tried.length, goal: child.foodGoal,
    goalDate: child.foodGoalDate || birthdayGoal, goalDateFrom: child.foodGoalDate ? "profile" : birthdayGoal ? "first birthday" : "",
    foods: tried, reactions,
  };
}

/** Everything this request may see, for the core's "Download my data". */
export async function exportRecords(ctx: Context) {
  return {
    children: await listChildren(ctx),
    babyNames: canSeeNames(ctx) ? await ctx.platform.db.select().from(babyNames).where(eq(babyNames.userId, ctx.viewer.id)).orderBy(asc(babyNames.createdAt)) : [],
    entries: await ctx.platform.db.select().from(entries).where(and(eq(entries.userId, ctx.viewer.id), visibleChildren(ctx, entries.childId)))
      .orderBy(asc(entries.date), asc(entries.time), asc(entries.createdAt)),
  };
}
