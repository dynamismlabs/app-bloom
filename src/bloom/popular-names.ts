/**
 * The most given baby names in the U.S. for one year of birth, from the Social Security
 * Administration's public-domain national data (scripts/import-original-content.mjs): the 1,000
 * most given girls' and boys' names with their counts. The hosted Bloom showed the same lists as
 * "Popular names". Rank is the position in the list.
 */
import lists from "./popular-names.json";

export type PopularList = "girls" | "boys";
export interface PopularName { name: string; rank: number; count: number; list: PopularList }

export const popularYear: number = lists.year;
export const popularSource: string = lists.source;
export const popularLists: Record<PopularList, PopularName[]> = {
  girls: (lists.girls as [string, number][]).map(([name, count], index) => ({ name, count, rank: index + 1, list: "girls" })),
  boys: (lists.boys as [string, number][]).map(([name, count], index) => ({ name, count, rank: index + 1, list: "boys" })),
};

const key = (name: string) => name.normalize("NFKC").trim().toLocaleLowerCase("en-US");
const byName = new Map<string, PopularName[]>();
for (const item of [...popularLists.girls, ...popularLists.boys]) byName.set(key(item.name), [...byName.get(key(item.name)) ?? [], item]);

/** Where a name ranks, on each list it's on, most given first. */
export const popularity = (name: string) => [...byName.get(key(name)) ?? []].sort((a, b) => a.rank - b.rank);
