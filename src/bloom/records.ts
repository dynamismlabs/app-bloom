/**
 * Records a host can open Bloom at (`open_bloom`'s path) and offer in its @
 * menu. Both run as the connection, through store.ts, so a connection limited
 * to one child never sees another's records here either.
 */
import type { Context, Records } from "@app-builder/core";
import { TRPCError } from "@trpc/server";
import { genders, logTypes, nameStatuses, reactions, type Kind } from "./fields";
import * as store from "./store";

export const RECORD_PATHS = "/names opens the shortlist and /names/<id> one name. /children/<id> opens a child's daily logs, and /children/<id>/foods, /children/<id>/logs or /children/<id>/milestones one part of their journal. /entries/<id> opens one entry.";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const single: Record<Kind, string> = { food: "First food", log: "Daily log", milestone: "Milestone" };

/** A record this connection can't see reads as missing. */
async function unlessHidden<T>(read: () => Promise<T>): Promise<T | null> {
  try { return await read(); } catch (error) {
    if (error instanceof TRPCError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}

export async function searchRecords(ctx: Context, query: string) {
  const words = query.trim();
  const names = store.canSeeNames(ctx) ? await store.listNames(ctx, { query: words || undefined, limit: 6 }) : [];
  const everyChild = await store.listChildren(ctx);
  const childName = new Map(everyChild.map((child) => [child.id, child.name]));
  const children = everyChild.filter((child) => !words || child.name.toLocaleLowerCase("en-US").includes(words.toLocaleLowerCase("en-US")));
  const entries = await store.listEntries(ctx, { query: words || undefined, limit: 10 });
  return [
    ...children.slice(0, 6).map((child) => ({ path: `/children/${child.id}`, title: child.name, description: child.birthDate ? `Born ${child.birthDate}` : child.dueDate ? `Due ${child.dueDate}` : "Child" })),
    ...names.map((name) => ({ path: `/names/${name.id}`, title: name.name, description: `Baby name, ${nameStatuses[name.status].toLowerCase()}` })),
    ...entries.map((entry) => ({ path: `/entries/${entry.id}`, title: entry.title, description: `${single[entry.kind]}, ${childName.get(entry.childId) ?? ""}, ${entry.date}` })),
  ];
}

export async function readRecord(ctx: Context, path: string): Promise<{ title: string; text: string } | null> {
  let match = new RegExp(`^/names/(${UUID})$`).exec(path);
  if (match) {
    const name = await unlessHidden(() => store.getName(ctx, match![1]));
    if (!name) return null;
    return {
      title: name.name,
      text: [`Baby name id: ${name.id}`, `Gender: ${genders[name.gender].toLowerCase()}`, `Status: ${nameStatuses[name.status].toLowerCase()}`,
        `Origin: ${name.origin || "not recorded"}`, `Meaning: ${name.meaning || "not recorded"}`, `Updated: ${name.updatedAt}`, "", name.notes ? `Notes:\n${name.notes}` : "No notes."].join("\n"),
    };
  }
  match = new RegExp(`^/children/(${UUID})(?:/(foods|logs|milestones))?$`).exec(path);
  if (match) {
    const child = await unlessHidden(() => store.getChild(ctx, match![1]));
    if (!child) return null;
    const progress = await store.foodProgress(ctx, child.id);
    const recent = await store.listEntries(ctx, { childId: child.id, limit: 10 });
    return {
      title: child.name,
      text: [`Child id: ${child.id}`, `Birthday: ${child.birthDate || "not recorded"}`, `Due date: ${child.dueDate || "not recorded"}`,
        `First foods: ${progress.tried} of ${progress.goal}${progress.goalDate ? ` by ${progress.goalDate}` : ""}`, `Notes: ${child.notes || "none"}`,
        "", recent.length ? "Latest entries:" : "No entries yet.", ...recent.map((entry) => `- ${entry.date}${entry.time ? " " + entry.time : ""} ${single[entry.kind]}: ${entry.title}`)].join("\n"),
    };
  }
  match = new RegExp(`^/entries/(${UUID})$`).exec(path);
  if (match) {
    const entry = await unlessHidden(() => store.getEntry(ctx, match![1]));
    if (!entry) return null;
    const child = await store.getChild(ctx, entry.childId);
    return {
      title: entry.title,
      text: [`${single[entry.kind]} id: ${entry.id}`, `Child: ${child.name}`, `Date: ${entry.date}${entry.time ? " at " + entry.time : ""}`,
        entry.kind === "food" ? `Category: ${entry.category}\nReaction: ${reactions[entry.reaction as keyof typeof reactions] ?? "not recorded"}` : "",
        entry.kind === "log" ? `Type: ${logTypes[entry.logType as keyof typeof logTypes] ?? entry.logType}` : "",
        entry.amount ? `Amount: ${entry.amount}` : "", `Updated: ${entry.updatedAt}`, "", entry.notes ? `Notes:\n${entry.notes}` : "No notes."].filter(Boolean).join("\n"),
    };
  }
  return null;
}

export const records: Records = { paths: RECORD_PATHS, search: searchRecords, read: readRecord };
