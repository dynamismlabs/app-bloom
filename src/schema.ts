import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "@app-builder/core/schema";

// Bloom's records, as the November draft kept them. Every row belongs to one
// account (user_id); the SQL is in src/bloom/migrations.ts.
const owner = () => text("user_id").notNull().references(() => users.id);

/** A child's profile and first-food goal. Dates are local calendar dates, or "". */
export const children = sqliteTable("children", {
  id: text("id").primaryKey(),
  userId: owner(),
  name: text("name").notNull(),
  birthDate: text("birth_date").notNull(),
  dueDate: text("due_date").notNull(),
  foodGoal: integer("food_goal").notNull(),
  foodGoalDate: text("food_goal_date").notNull(),
  notes: text("notes").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/** A name on the shortlist. */
export const babyNames = sqliteTable("baby_names", {
  id: text("id").primaryKey(),
  userId: owner(),
  name: text("name").notNull(),
  gender: text("gender", { enum: ["girl", "boy", "unisex"] }).notNull(),
  status: text("status", { enum: ["considering", "favorite", "passed", "chosen"] }).notNull(),
  origin: text("origin").notNull(),
  meaning: text("meaning").notNull(),
  notes: text("notes").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/**
 * One journal entry for a child: a food tried (`food`, with reaction and
 * amount, `food_key` for counting distinct foods), a daily log (`log`, with
 * its `log_type`) or a milestone. Unused columns hold "".
 */
export const entries = sqliteTable("entries", {
  id: text("id").primaryKey(),
  userId: owner(),
  childId: text("child_id").notNull().references(() => children.id),
  kind: text("kind", { enum: ["food", "log", "milestone"] }).notNull(),
  title: text("title").notNull(),
  date: text("date").notNull(),
  time: text("time").notNull(),
  notes: text("notes").notNull(),
  foodKey: text("food_key").notNull(),
  category: text("category").notNull(),
  reaction: text("reaction").notNull(),
  amount: text("amount").notNull(),
  logType: text("log_type").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type Child = typeof children.$inferSelect;
export type BabyName = typeof babyNames.$inferSelect;
export type Entry = typeof entries.$inferSelect;
