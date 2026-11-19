/**
 * Bloom on App Builder: its actions (data tools), the `show_*` views, the
 * prompts, what a connection may be limited to, the records a host can open,
 * and what it borrows from the person's hub (Ri). The pieces are in src/bloom.
 *
 * Importing this module opens nothing: the build imports it to write the contract.
 */
import { type Application } from "@app-builder/core";
import { and, desc, eq } from "drizzle-orm";
import { appConfig } from "../app.config";
import { actions } from "./bloom/actions";
import { NAMES_SOURCE, childSource } from "./bloom/fields";
import { BLOOM_MIGRATIONS } from "./bloom/migrations";
import { prompts } from "./bloom/prompts";
import { records } from "./bloom/records";
import { exportRecords } from "./bloom/store";
import { AI_TEXT } from "./bloom/suggest";
import { views } from "./bloom/views";
import { children } from "./schema";

export const application: Application = {
  config: appConfig,
  actions,
  views,
  prompts,
  records,
  /**
   * What an assistant connection can be limited to on the consent screen: the
   * name shortlist, and each child's profile and journal. Every read applies
   * the choice (src/bloom/store.ts).
   */
  sources: {
    label: "children and name lists",
    list: async (ctx) => [
      { id: NAMES_SOURCE, name: "Baby name shortlist", detail: "Names you're considering, your favorites and the one you chose" },
      ...(await ctx.platform.db.select().from(children).where(and(eq(children.userId, ctx.viewer.id))).orderBy(desc(children.createdAt)))
        .map((child) => ({ id: childSource(child.id), name: child.name, detail: "Their profile, first foods, daily logs and milestones" })),
    ],
  },
  /** Name ideas from the person's own model, through Ri (src/bloom/suggest.ts). Nothing else leaves Bloom. */
  connectors: {
    purpose: "to suggest baby names from what you're looking for and the names you've saved",
    capabilities: [],
    tools: [AI_TEXT],
  },
  migrations: BLOOM_MIGRATIONS,
  async exportData(ctx) {
    return { records: await exportRecords(ctx) };
  },
};
