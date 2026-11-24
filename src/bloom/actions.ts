/**
 * Bloom's actions. Each is one tRPC procedure for the screens and one MCP tool
 * for assistants, with strict input and output. Reads and writes go through
 * store.ts, which applies the account and the connection's sources.
 *
 * Deleting is the person's own decision: those tools are view-only
 * (`visibility: ["app"]`), so the screens offer them and a host that follows
 * MCP Apps keeps them from its model. So is `get_food_pictures`, which only
 * the screens need.
 */
import { defineAction, type Action } from "@app-builder/core";
import { z } from "zod/v3";
import { catalog, categoryOrder, searchCatalog } from "./catalog";
import { DEFAULT_FOOD_GOAL, type Kind } from "./fields";
import { PICTURE_BATCH, foodPictures } from "./pictures";
import * as store from "./store";
import { suggestNamesAction } from "./suggest";

const id = z.string().uuid();
/** A real calendar date, YYYY-MM-DD: the person's local date, never converted between time zones. */
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-05-14.").refine((value) => {
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Use a real calendar date.");
const optionalDate = z.union([date, z.literal("")]);
const time = z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a 24-hour time like 07:30."), z.literal("")]);
const short = z.string().trim().max(240);
const note = z.string().max(12000);
const expectedUpdatedAt = z.string().datetime().describe("The record's updatedAt as you last read it. A record changed since then isn't overwritten.");
export const gender = z.enum(["girl", "boy", "unisex"]);
export const nameStatus = z.enum(["considering", "favorite", "passed", "chosen"]);
export const kind = z.enum(["food", "log", "milestone"]);
export const reaction = z.enum(["liked", "neutral", "disliked", "allergy"]);
export const logType = z.enum(["sleep", "nurse", "food", "diaper", "pumping", "medication", "temperature", "growth", "potty", "symptom"]);

const stamps = { id: z.string(), userId: z.string(), createdAt: z.string(), updatedAt: z.string() };
export const childSchema = z.object({ ...stamps, name: z.string(), birthDate: z.string(), dueDate: z.string(), foodGoal: z.number(), foodGoalDate: z.string(), notes: z.string() });
export const nameSchema = z.object({ ...stamps, name: z.string(), gender, status: nameStatus, origin: z.string(), meaning: z.string(), notes: z.string() });
export const entrySchema = z.object({
  ...stamps, childId: z.string(), kind, title: z.string(), date: z.string(), time: z.string(), notes: z.string(),
  foodKey: z.string(), category: z.string(), reaction: z.string(), amount: z.string(), logType: z.string(),
});
export const progressSchema = z.object({
  childId: z.string(), childName: z.string(), tried: z.number(), goal: z.number(), goalDate: z.string(),
  goalDateFrom: z.enum(["profile", "first birthday", ""]),
  foods: z.array(z.object({ name: z.string(), category: z.string(), reaction: z.string(), firstDate: z.string(), lastDate: z.string(), times: z.number(), allergy: z.boolean() })),
  reactions: z.object({ liked: z.number(), neutral: z.number(), disliked: z.number(), allergy: z.number() }),
});
const deleted = z.object({ id: z.string(), deleted: z.literal(true) });

const childFields = {
  name: short.min(1).describe("The child's name, or a placeholder such as Baby until they have one."),
  birthDate: optionalDate.describe("Birthday, YYYY-MM-DD, or empty."),
  dueDate: optionalDate.describe("Due date, YYYY-MM-DD, or empty."),
  foodGoal: z.number().int().min(1).max(2000).describe("How many different foods to aim for."),
  foodGoalDate: optionalDate.describe("When to reach the food goal, or empty for the first birthday."),
  notes: note,
};
const nameFields = {
  name: short.min(1),
  gender: gender.describe("Girl, boy or unisex, as the person thinks of the name."),
  status: nameStatus.describe("considering, favorite, passed, or chosen."),
  origin: short.describe("Where the name comes from, only as the person knows it."),
  meaning: z.string().max(1000).describe("What the name means, only as the person knows it."),
  notes: note,
};
const common = { audience: ["user", "agent"] as ("user" | "agent")[] };
const listInput = z.object({
  childId: id.optional().describe("One child's entries. Without it, every child this connection may see."),
  after: date.optional().describe("On or after this date."),
  before: date.optional().describe("On or before this date."),
  query: z.string().max(100).optional().describe("Words in the title, notes or amount."),
  limit: z.number().int().min(1).max(500).default(100),
});
const entryInput = {
  id: id.describe("A new UUID you choose. Send the same one again when retrying, and it's saved once."),
  childId: id, title: short.min(1), date: date.describe("The local date it happened, YYYY-MM-DD."),
  time: time.default("").describe("The local time, HH:MM in 24 hours, or empty."), notes: note.default(""),
};

const plural: Record<Kind, string> = { food: "food_logs", log: "daily_logs", milestone: "milestones" };
const singular: Record<Kind, string> = { food: "food_log", log: "daily_log", milestone: "milestone" };
const listCopy: Record<Kind, { title: string; description: string }> = {
  food: { title: "First foods", description: "List the foods a child has tried, newest first, with the amount, the observed reaction and notes. Filter by child, dates, words or reaction. To count distinct foods against the goal, use get_food_progress." },
  log: { title: "Daily logs", description: "List daily logs (sleep, nursing, feeding, diapers, pumping, medication, temperature, growth, potty and symptoms), newest first. Filter by child, dates, words or log type." },
  milestone: { title: "Milestones", description: "List milestones, newest first: first steps, first words and other moments the person wrote down. Filter by child, dates or words." },
};
const saveCopy: Record<Kind, { title: string; description: string }> = {
  food: { title: "Log a food", description: "Record a food a child tried. The title is the food's name (a catalog name from search_foods when there is one, or any custom food). The reaction is what the person observed, never a diagnosis. The amount is free text, such as \"a few spoonfuls\"." },
  log: { title: "Add a daily log", description: "Record a daily log, such as a nap, a feed, a diaper or a temperature. Put the measurement with its unit in amount, such as \"45 minutes\" or \"120 ml\". Record what the person says, without medical interpretation." },
  milestone: { title: "Add a milestone", description: "Record a milestone the person wants to remember, with its date and notes." },
};

const saveInput: Record<Kind, z.AnyZodObject> = {
  food: z.object({
    ...entryInput, reaction: reaction.default("neutral").describe("liked, neutral, disliked or allergy (an observed allergy or sensitivity)."),
    amount: short.default(""), category: short.default("").describe("For a food that isn't in the catalog: its category, or empty for Custom."),
  }),
  log: z.object({ ...entryInput, logType: logType.describe("What kind of log this is."), amount: short.default("").describe("The measurement with its unit, or empty.") }),
  milestone: z.object(entryInput),
};

function journalActions(entryKind: Kind): Action[] {
  return [
    defineAction({
      name: `list_${plural[entryKind]}`, ...listCopy[entryKind],
      input: entryKind === "food" ? listInput.extend({ reaction: reaction.optional() }) : entryKind === "log" ? listInput.extend({ logType: logType.optional() }) : listInput,
      output: z.array(entrySchema), ...common, effect: "read", retry: "safe",
      handler: (ctx, input) => store.listEntries(ctx, { ...input, kind: entryKind }),
    }),
    defineAction({
      name: `save_${singular[entryKind]}`, ...saveCopy[entryKind],
      input: saveInput[entryKind],
      output: entrySchema, ...common, effect: "write", retry: "safe",
      handler: (ctx, input) => store.saveEntry(ctx, entryKind, { amount: "", reaction: "", logType: "", category: "", ...input } as store.EntryFields & { id: string }),
    }),
  ];
}

export const actions: Action[] = [
  defineAction({
    name: "list_children", title: "Your children", description: "List the child profiles this connection may see, with birthdays, due dates and first-food goals. Every journal tool takes a childId from here.",
    input: z.object({}), output: z.array(childSchema), ...common, effect: "read", retry: "safe",
    handler: (ctx) => store.listChildren(ctx),
  }),
  defineAction({
    name: "save_child", title: "Add a child", description: "Add a child profile. Ask for what the person wants recorded; only the name is needed.",
    input: z.object({
      id: entryInput.id, ...childFields,
      birthDate: childFields.birthDate.default(""), dueDate: childFields.dueDate.default(""),
      foodGoal: childFields.foodGoal.default(DEFAULT_FOOD_GOAL), foodGoalDate: childFields.foodGoalDate.default(""), notes: note.default(""),
    }),
    output: childSchema, ...common, effect: "write", retry: "safe",
    handler: (ctx, input) => store.saveChild(ctx, input),
  }),
  defineAction({
    name: "update_child", title: "Change a child's profile", description: "Change a child's name, dates, food goal or notes. Only the fields you send change.",
    input: z.object({ id, expectedUpdatedAt, ...z.object(childFields).partial().shape }),
    output: childSchema, ...common, effect: "write", retry: "unsafe",
    handler: (ctx, input) => store.updateChild(ctx, input),
  }),
  defineAction({
    name: "delete_child", title: "Remove a child", description: "Remove a child's profile and every food, log and milestone recorded for them.",
    input: z.object({ id, expectedUpdatedAt }), output: deleted.extend({ entries: z.number() }), ...common, effect: "delete", retry: "safe", visibility: ["app"],
    handler: (ctx, input) => store.deleteChild(ctx, input),
  }),
  defineAction({
    name: "list_baby_names", title: "Baby name shortlist", description: "Read the baby name shortlist, newest first: each name's gender, status (considering, favorite, passed, chosen), origin, meaning and notes as the person recorded them.",
    input: z.object({
      status: nameStatus.optional(), gender: gender.optional(),
      query: z.string().max(100).optional().describe("Words in the name, origin, meaning or notes."),
      limit: z.number().int().min(1).max(500).default(200),
    }),
    output: z.array(nameSchema), ...common, effect: "read", retry: "safe",
    handler: (ctx, input) => store.listNames(ctx, input),
  }),
  defineAction({
    name: "save_baby_name", title: "Add a baby name", description: "Add a name the person wants on the shortlist. Fill origin and meaning only with what the person said or confirmed.",
    input: z.object({
      id: entryInput.id, ...nameFields,
      gender: nameFields.gender.default("unisex"), status: nameFields.status.default("considering"),
      origin: nameFields.origin.default(""), meaning: nameFields.meaning.default(""), notes: note.default(""),
    }),
    output: nameSchema, ...common, effect: "write", retry: "safe",
    handler: (ctx, input) => store.saveName(ctx, input),
  }),
  defineAction({
    name: "update_baby_name", title: "Change a baby name", description: "Favorite, pass on or choose a name, or correct it. Only the fields you send change.",
    input: z.object({ id, expectedUpdatedAt, ...z.object(nameFields).partial().shape }),
    output: nameSchema, ...common, effect: "write", retry: "unsafe",
    handler: (ctx, input) => store.updateName(ctx, input),
  }),
  defineAction({
    name: "delete_baby_name", title: "Remove a baby name", description: "Take a name off the shortlist for good.",
    input: z.object({ id, expectedUpdatedAt }), output: deleted, ...common, effect: "delete", retry: "safe", visibility: ["app"],
    handler: (ctx, input) => store.deleteName(ctx, input),
  }),
  suggestNamesAction,
  defineAction({
    name: "search_foods", title: "Food catalog", description: `Search Bloom's catalog of ${catalog.length} foods by name or category. It holds names and categories only, no feeding or medical guidance. Any other food can be logged by name.`,
    input: z.object({
      query: z.string().max(100).default(""),
      category: z.enum(categoryOrder as [string, ...string[]]).optional(),
      limit: z.number().int().min(1).max(500).default(50),
    }),
    output: z.array(z.object({ name: z.string(), category: z.string(), slug: z.string() })), ...common, effect: "read", retry: "safe",
    handler: async (_ctx, input) => searchCatalog(input.query, input.category).slice(0, input.limit),
  }),
  defineAction({
    name: "get_food_pictures", title: "Food pictures",
    description: "Pictures of catalog foods by slug, as WebP data URLs, for Bloom's own screens. A slug without a picture is left out.",
    input: z.object({ slugs: z.array(z.string().max(80)).min(1).max(PICTURE_BATCH) }),
    output: z.object({ pictures: z.record(z.string()) }), ...common, effect: "read", retry: "safe", visibility: ["app"],
    handler: async (_ctx, input) => ({ pictures: foodPictures(input.slugs) }),
  }),
  defineAction({
    name: "get_food_progress", title: "First-food progress", description: "Count the distinct foods a child has tried across their whole history, against their goal and goal date, with each food's latest reaction. It counts, it doesn't advise.",
    input: z.object({ childId: id }), output: progressSchema, ...common, effect: "read", retry: "safe",
    handler: (ctx, input) => store.foodProgress(ctx, input.childId),
  }),
  ...journalActions("food"),
  ...journalActions("log"),
  ...journalActions("milestone"),
  defineAction({
    name: "get_journal_entry", title: "A journal entry", description: "Read one food, daily log or milestone by its id.",
    input: z.object({ id }), output: entrySchema, ...common, effect: "read", retry: "safe",
    handler: (ctx, input) => store.getEntry(ctx, input.id),
  }),
  defineAction({
    name: "update_journal_entry", title: "Correct a journal entry", description: "Correct a food, daily log or milestone. Only the fields you send change. Its child and kind stay as they are.",
    input: z.object({
      id, expectedUpdatedAt, title: short.min(1).optional(), date: date.optional(), time: time.optional(), notes: note.optional(), amount: short.optional(),
      reaction: reaction.optional().describe("Foods only."), logType: logType.optional().describe("Daily logs only."),
    }),
    output: entrySchema, ...common, effect: "write", retry: "unsafe",
    handler: (ctx, input) => store.updateEntry(ctx, input),
  }),
  defineAction({
    name: "delete_journal_entry", title: "Remove a journal entry", description: "Remove a food, daily log or milestone recorded by mistake.",
    input: z.object({ id, expectedUpdatedAt }), output: deleted, ...common, effect: "delete", retry: "safe", visibility: ["app"],
    handler: (ctx, input) => store.deleteEntry(ctx, input),
  }),
];
