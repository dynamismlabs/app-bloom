/**
 * Bloom as an MCP server: the tools an assistant sees, which are view-only,
 * the server instructions, the prompts, the cards, open_bloom and the @ menu.
 * All data is fictional.
 */
import { describe, expect, it } from "vitest";
import { actionContract } from "@app-builder/core";
import { application } from "../src/app";
import { catalog, categoryOrder } from "../src/bloom/catalog";
import { PICTURE_BATCH, foodPictures, pictureCount } from "../src/bloom/pictures";
import { popularity, popularLists, popularYear } from "../src/bloom/popular-names";
import { RECORD_PATHS } from "../src/bloom/records";
import { connect, family, mcp, setup, tool } from "./helpers";

const ACTIONS = [
  "list_children", "save_child", "update_child", "delete_child",
  "list_baby_names", "save_baby_name", "update_baby_name", "delete_baby_name", "suggest_baby_names",
  "search_foods", "get_food_pictures", "get_food_progress",
  "list_food_logs", "save_food_log", "list_daily_logs", "save_daily_log", "list_milestones", "save_milestone",
  "get_journal_entry", "update_journal_entry", "delete_journal_entry",
];
const VIEW_ONLY = ["delete_child", "delete_baby_name", "suggest_baby_names", "get_food_pictures", "delete_journal_entry"];

describe("the contract", () => {
  it("has Bloom's actions, with the person's own decisions view-only", () => {
    expect(application.actions.map((action) => action.name)).toEqual(ACTIONS);
    expect(application.actions.filter((action) => action.visibility?.includes("app") && !action.visibility.includes("model")).map((action) => action.name)).toEqual(VIEW_ONLY);
    expect(application.actions.every((action) => action.audience.includes("agent"))).toBe(true);
    expect((actionContract(application) as { actions: unknown[] }).actions).toHaveLength(ACTIONS.length);
  });

  it("carries the whole food catalog, every category in the screens' order", () => {
    expect(catalog).toHaveLength(385);
    expect(new Set(catalog.map((food) => food.name.toLowerCase())).size).toBe(385);
    expect(new Set(catalog.map((food) => food.slug)).size).toBe(385);
    expect([...new Set(catalog.map((food) => food.category))].sort()).toEqual([...categoryOrder].sort());
  });

  it("has a picture for every catalog food but Other", () => {
    expect(pictureCount()).toBe(384);
    expect(catalog.filter((food) => !foodPictures([food.slug])[food.slug]).map((food) => food.slug)).toEqual(["other"]);
    for (const url of Object.values(foodPictures(catalog.map((food) => food.slug)))) expect(url).toMatch(/^data:image\/webp;base64,UklGR/);
  });

  it("carries the year's 1,000 most given girls' and boys' names, ranked", () => {
    expect(popularYear).toBe(2024);
    for (const list of [popularLists.girls, popularLists.boys]) {
      expect(list).toHaveLength(1000);
      expect(list.map((item) => item.rank)).toEqual(list.map((_, index) => index + 1));
      expect(list.every((item, index) => index === 0 || item.count <= list[index - 1].count)).toBe(true);
    }
    expect(popularLists.girls[0]).toMatchObject({ name: "Olivia", rank: 1 });
    expect(popularLists.boys[0]).toMatchObject({ name: "Liam", rank: 1 });
    expect(popularity("  liam ")[0]).toMatchObject({ name: "Liam", list: "boys", rank: 1 });
    expect(popularity("Not A Name")).toEqual([]);
  });

  it("keeps the instructions under the core's limit and names only real tools", () => {
    const instructions = application.config.instructions!;
    expect(instructions.length).toBeLessThanOrEqual(2000);
    const tools = new Set([...ACTIONS, "show_baby_names", "show_bloom_journal", "show_food_progress", "open_bloom"]);
    for (const named of instructions.match(/\b[a-z]+_[a-z_]+\b/g) ?? []) if (named !== "show_") expect(tools.has(named), named).toBe(true);
  });
});

describe("over MCP", () => {
  it("lists tools with view-only ones marked, sends the instructions, and answers 401 without a token", async () => {
    await setup();
    const token = await connect();
    const initialized = await mcp(token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    expect(initialized.result.instructions).toBe(application.config.instructions);
    const { result } = await mcp(token, "tools/list");
    const names = result.tools.map((item: { name: string }) => item.name);
    expect(names).toEqual(expect.arrayContaining([...ACTIONS, "show_baby_names", "show_bloom_journal", "show_food_progress", "open_bloom", "search_mentions"]));
    for (const name of VIEW_ONLY) expect(result.tools.find((item: { name: string }) => item.name === name)._meta.ui.visibility).toEqual(["app"]);
    expect(result.tools.find((item: { name: string }) => item.name === "open_bloom").inputSchema.properties.path.description).toContain(RECORD_PATHS + ". Leave it out");
    expect(result.tools.find((item: { name: string }) => item.name === "show_baby_names")._meta.ui.resourceUri).toBe("ui://bloom/main");
    expect((await mcp("not-a-token", "tools/list")).status).toBe(401);
  });

  it("draws cards with a summary for the model, and opens Bloom at a path", async () => {
    await setup();
    const { pip, wren, nap } = await family();
    const token = await connect();
    const names = await mcp(token, "tools/call", { name: "show_baby_names", arguments: { ids: [wren.id] } });
    expect(names.result.content[0].text).toBe("Showed 1 name: Wren (favorite).");
    expect(names.result.structuredContent.data.names.map((name: { id: string }) => name.id)).toEqual([wren.id]);
    expect(names.result._meta["app/url"]).toBe("http://127.0.0.1:4794");
    const journal = await tool<{ data: { entries: { title: string; childName: string }[] } }>(token, "show_bloom_journal", { childId: pip.id, kind: "log" });
    expect(journal.ok && journal.value.data.entries).toEqual([expect.objectContaining({ title: "Morning nap", childName: "Pip" })]);
    const progress = await mcp(token, "tools/call", { name: "show_food_progress", arguments: { childId: pip.id } });
    expect(progress.result.content[0].text).toBe("Pip has tried 1 of 100 foods (goal date 2027-02-03).");
    const opened = await mcp(token, "tools/call", { name: "open_bloom", arguments: { path: `/entries/${nap.id}` } });
    expect(opened.result.structuredContent).toMatchObject({ path: `/entries/${nap.id}` });
  });

  it("serves food pictures in batches, to a read-only connection too", async () => {
    await setup();
    const token = await connect({ write: false });
    const pictures = await tool<{ pictures: Record<string, string> }>(token, "get_food_pictures", { slugs: ["banana", "other", "not-a-food", "banana"] });
    expect(pictures.ok && Object.keys(pictures.value.pictures)).toEqual(["banana"]);
    expect(pictures.ok && pictures.value.pictures.banana).toMatch(/^data:image\/webp;base64,/);
    const many = await tool(token, "get_food_pictures", { slugs: catalog.slice(0, PICTURE_BATCH + 1).map((food) => food.slug) });
    expect(many.ok).toBe(false);
  });

  it("offers records in the @ menu and reads one as markdown", async () => {
    await setup();
    const { rowan, pip } = await family();
    const token = await connect();
    const found = await tool<unknown>(token, "search_mentions", { query: "row" });
    expect(JSON.stringify(found)).toContain(`app://bloom/names/${rowan.id}`);
    const read = await mcp(token, "resources/read", { uri: `app://bloom/children/${pip.id}` });
    const text = read.result.contents[0].text as string;
    expect(text).toContain("Birthday: 2026-02-03");
    expect(text).toContain("First foods: 1 of 100 by 2027-02-03");
    expect(text).toContain("Morning nap");
  });

  it("offers the three prompts, with their arguments in place", async () => {
    await setup();
    const token = await connect();
    const listed = await mcp(token, "prompts/list");
    expect(listed.result.prompts.map((prompt: { name: string }) => prompt.name)).toEqual(["suggest-baby-names", "first-foods-check-in", "daily-recap"]);
    const names = await mcp(token, "prompts/get", { name: "suggest-baby-names", arguments: { wishes: "short and soft", gender: "girl" } });
    const text = names.result.messages[0].content.text as string;
    expect(text).toContain('(girl names). What I\'m looking for: "short and soft".');
    expect(text).toContain("save_baby_name");
    const recap = await mcp(token, "prompts/get", { name: "daily-recap", arguments: { child: "Pip", date: "2026-08-04" } });
    expect(recap.result.messages[0].content.text).toContain('Find "Pip" with list_children');
    expect(recap.result.messages[0].content.text).toContain("after and before both set to 2026-08-04");
    const bad = await mcp(token, "prompts/get", { name: "daily-recap", arguments: { date: "August 4" } });
    expect(JSON.stringify(bad.error ?? bad.result)).toContain("YYYY-MM-DD");
    const foods = await mcp(token, "prompts/get", { name: "first-foods-check-in", arguments: {} });
    expect(foods.result.messages[0].content.text).toContain("If there are several children, ask which one");
    // Every tool a prompt names exists.
    for (const prompt of [names, recap, foods]) for (const named of (prompt.result.messages[0].content.text as string).match(/\b[a-z]+_[a-z_]+\b/g) ?? [])
      expect([...ACTIONS, "show_baby_names", "show_bloom_journal", "show_food_progress"]).toContain(named);
  });
});
