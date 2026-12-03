/**
 * Render tools: the model reads with the list and get actions, and calls these
 * when the person should see records. Each returns a sentence for the model and
 * the data its card in src/screens.tsx draws. `open_bloom` is the core's.
 */
import { defineView, type Context, type View } from "@app-builder/core";
import { z } from "zod/v3";
import { childSchema, date, entrySchema, gender, kind, nameSchema, nameStatus, progressSchema } from "./actions";
import { kinds, nameStatuses, reactions, logTypes, type Kind } from "./fields";
import * as store from "./store";
import type { Entry } from "../schema";

const ids = z.array(z.string().uuid()).max(50);
const heading = z.string().max(80).optional().describe("A short heading for the card.");
const limit = z.number().int().min(1).max(50).default(12).describe("Without ids: how many to show, newest first.");
/** Keep the order the model asked for. */
const inOrder = <T extends { id: string }>(rows: T[], order?: string[]) => order?.length ? [...rows].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) : rows;

export function entryLine(entry: Entry) {
  const detail = entry.kind === "food" ? reactions[entry.reaction as keyof typeof reactions] : entry.kind === "log" ? logTypes[entry.logType as keyof typeof logTypes] : "";
  return `${entry.date}${entry.time ? " " + entry.time : ""} ${entry.title}${detail ? ` (${detail.toLowerCase()})` : ""}`;
}

async function childNames(ctx: Context) {
  return new Map((await store.listChildren(ctx)).map((child) => [child.id, child.name]));
}

export const views: View[] = [
  defineView({
    name: "show_baby_names", title: "Show baby names",
    description: "Show the person names from their shortlist as a card where they can favorite, pass on or choose them. Pass ids to show the names you just added or talked about, or filter by status. To read the shortlist yourself, use list_baby_names.",
    input: z.object({ title: heading, ids: ids.optional(), status: nameStatus.optional(), gender: gender.optional(), limit }),
    output: z.object({ title: z.string(), names: z.array(nameSchema), more: z.boolean() }),
    invoking: "Getting your shortlist", invoked: "Your baby names",
    handler: async (ctx, input) => {
      const rows = inOrder(await store.listNames(ctx, { ...input, limit: input.ids?.length ? 50 : input.limit + 1 }), input.ids);
      const more = !input.ids?.length && rows.length > input.limit;
      const names = more ? rows.slice(0, input.limit) : rows;
      const list = names.slice(0, 10).map((name) => `${name.name} (${nameStatuses[name.status].toLowerCase()})`).join("; ");
      return {
        summary: names.length ? `Showed ${names.length}${more ? "+" : ""} ${names.length === 1 ? "name" : "names"}: ${list}${names.length > 10 ? "; …" : ""}.` : "No names match, so the card says so.",
        data: { title: input.title ?? (input.status ? `${nameStatuses[input.status]} names` : "Your shortlist"), names, more },
      };
    },
  }),
  defineView({
    name: "show_bloom_journal", title: "Show the journal",
    description: "Show the person foods, daily logs or milestones as a card. Pass ids to show the entries you just saved or found, or a child, kind and dates. To read entries yourself, use list_food_logs, list_daily_logs or list_milestones.",
    input: z.object({
      title: heading, ids: ids.optional(), childId: z.string().uuid().optional(), kind: kind.optional(),
      after: date.optional(), before: date.optional(), limit,
    }),
    output: z.object({ title: z.string(), entries: z.array(entrySchema.extend({ childName: z.string() })), more: z.boolean() }),
    invoking: "Opening the journal", invoked: "Your Bloom journal",
    handler: async (ctx, input) => {
      const rows = inOrder(await store.listEntries(ctx, { ...input, limit: input.ids?.length ? 50 : input.limit + 1 }), input.ids);
      const more = !input.ids?.length && rows.length > input.limit;
      const shown = more ? rows.slice(0, input.limit) : rows;
      const names = await childNames(ctx);
      const kindTitle = input.kind ? kinds[input.kind as Kind] : "The journal";
      const who = input.childId ? names.get(input.childId) : undefined;
      return {
        summary: shown.length ? `Showed ${shown.length}${more ? "+" : ""} ${shown.length === 1 ? "entry" : "entries"}: ${shown.slice(0, 8).map(entryLine).join("; ")}${shown.length > 8 ? "; …" : ""}.` : "No entries match, so the card says so.",
        data: { title: input.title ?? (who ? `${who}: ${kindTitle.toLowerCase()}` : kindTitle), entries: shown.map((entry) => ({ ...entry, childName: names.get(entry.childId) ?? "" })), more },
      };
    },
  }),
  defineView({
    name: "show_food_progress", title: "Show first-food progress",
    description: "Show a child's first-food progress as a card: distinct foods tried against their goal, reactions, and the foods most recently tried. Without a childId it shows the newest child who's born, since a baby on the way has no foods yet. To read the numbers yourself, use get_food_progress.",
    input: z.object({ childId: z.string().uuid().optional() }),
    output: z.object({ title: z.string(), child: childSchema, progress: progressSchema }),
    invoking: "Counting first foods", invoked: "First-food progress",
    handler: async (ctx, input) => {
      const family = input.childId ? [] : await store.listChildren(ctx);
      const child = input.childId ? await store.getChild(ctx, input.childId) : family.find((item) => item.birthDate) ?? family[0];
      if (!child) throw new Error("Add a child in Bloom first.");
      const progress = await store.foodProgress(ctx, child.id);
      return {
        summary: `${child.name} has tried ${progress.tried} of ${progress.goal} foods${progress.goalDate ? ` (goal date ${progress.goalDate})` : ""}.${progress.reactions.allergy ? ` ${progress.reactions.allergy} marked as an allergy or sensitivity.` : ""}`,
        data: { title: `${child.name}'s first foods`, child, progress },
      };
    },
  }),
];
