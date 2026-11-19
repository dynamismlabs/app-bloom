/**
 * Bloom's fixed vocabularies and labels. Shared by the server and the screens,
 * so it imports nothing.
 */
export const genders = { girl: "Girl", boy: "Boy", unisex: "Unisex" } as const;
export type Gender = keyof typeof genders;

export const nameStatuses = { considering: "Considering", favorite: "Favorite", passed: "Passed", chosen: "Chosen" } as const;
export type NameStatus = keyof typeof nameStatuses;

export const kinds = { food: "First foods", log: "Daily logs", milestone: "Milestones" } as const;
export type Kind = keyof typeof kinds;

export const logTypes = {
  sleep: "Sleep",
  nurse: "Nursing",
  food: "Feeding",
  diaper: "Diaper",
  pumping: "Pumping",
  medication: "Medication",
  temperature: "Temperature",
  growth: "Growth / measurements",
  potty: "Potty",
  symptom: "Symptom / health note",
} as const;
export type LogType = keyof typeof logTypes;

export const reactions = { liked: "Liked", neutral: "Neutral", disliked: "Disliked", allergy: "Allergy / sensitivity" } as const;
export type Reaction = keyof typeof reactions;

/** The four parts of the app, in the order the sidebar shows them, with their paths. */
export const sections = { names: "Baby names", foods: "First foods", logs: "Daily logs", milestones: "Milestones" } as const;
export type Section = keyof typeof sections;
export const sectionKind: Record<Exclude<Section, "names">, Kind> = { foods: "food", logs: "log", milestones: "milestone" };
export const kindSection: Record<Kind, Exclude<Section, "names">> = { food: "foods", log: "logs", milestone: "milestones" };

/** Action names per kind of journal entry. */
export const listAction: Record<Kind, string> = { food: "list_food_logs", log: "list_daily_logs", milestone: "list_milestones" };
export const saveAction: Record<Kind, string> = { food: "save_food_log", log: "save_daily_log", milestone: "save_milestone" };

/** The default number of distinct foods to aim for, as the hosted Bloom suggested: 100 before the first birthday. */
export const DEFAULT_FOOD_GOAL = 100;

/** Source ids a connection can be limited to on the consent screen. */
export const NAMES_SOURCE = "names";
export const childSource = (childId: string) => `child:${childId}`;

/** A food's key: the same food typed differently counts once. */
export const foodKey = (name: string) => name.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");

/** A local calendar date, YYYY-MM-DD, in the device's own time zone. */
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** The first birthday of a child born on `birthDate`, or "" when it isn't known. Feb 29 becomes Feb 28. */
export function firstBirthday(birthDate: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return "";
  const year = Number(match[1]) + 1;
  const day = match[2] === "02" && match[3] === "29" ? "28" : match[3];
  return `${year}-${match[2]}-${day}`;
}
