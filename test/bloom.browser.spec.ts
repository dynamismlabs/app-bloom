/**
 * Bloom in a real browser (installed Chrome), against the built server on a
 * disposable data directory with the fixture hub:
 *
 * - The web page: the November draft's browser check (all four parts, an
 *   edit, a restart and a phone's width), plus the hosted Bloom's look light
 *   and dark, the catalog's pictures, tracking several foods at once, popular
 *   names and name ideas.
 * - The view inside the kit's strict MCP Apps test host (test/host): a
 *   scripts-only sandbox, a page that may not reach the network (pictures come
 *   through the host), a host that keeps view-only tools from its model,
 *   drafts messages, goes full screen and can be dark, as Ri is.
 *
 * Verified in this test host only. Ri, ChatGPT and Claude are separate checks.
 */
import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { oauthToken } from "./host/connections";
import type { HostOptions } from "./host/browser-host";

type Result = { isError?: boolean; content: { type: string; text?: string }[]; structuredContent?: Record<string, any> };
const VIEW_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:";
const port = Number(process.env.BLOOM_BROWSER_TEST_PORT ?? 4895);
const origin = `http://127.0.0.1:${port}`;
// Made in beforeAll: Playwright also loads this file in its runner process, which never runs afterAll.
let root = "";
let server: ChildProcess | null = null;
let output = "";

async function start() {
  server = spawn(process.execPath, ["dist/server.mjs"], {
    env: {
      ...process.env, NODE_ENV: "production", APP_DATA_DIR: path.join(root, "data"), APP_URL: origin, PORT: String(port), APP_HOST: "127.0.0.1",
      APP_CONNECTORS: "fixtures", APP_CONNECTOR_FIXTURES: path.resolve("fixtures/connectors.json"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout?.on("data", (chunk) => { output += chunk; });
  server.stderr?.on("data", (chunk) => { output += chunk; });
  for (let attempt = 0; attempt < 300; attempt++) {
    if (server.exitCode !== null) throw new Error("Bloom stopped: " + output);
    try { if ((await fetch(origin + "/api/health")).ok) return; } catch { /* not yet */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Bloom didn't start: " + output);
}
async function stop() {
  if (server && server.exitCode === null) { server.kill("SIGTERM"); await once(server, "exit"); }
  server = null;
}
test.describe.configure({ mode: "serial" });
test.beforeAll(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "bloom-browser-"));
  await start();
});
test.afterAll(async () => {
  await stop();
  if (/bloom-browser-/.test(root)) fs.rmSync(root, { recursive: true, force: true });
});

async function save(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

test("the web page: every part of Bloom, its pictures, popular names, name ideas, an edit, a restart and a phone's width", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin);
  await page.getByRole("button", { name: "Add a child" }).first().click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Pip");
  await page.getByRole("dialog").getByLabel("Birthday").fill("2026-02-03");
  await save(page);
  await expect(page.getByText("Added Pip.")).toBeVisible();

  // Bloom opens on its home: every part, what it's for and where it stands, each a click away.
  const home = page.getByRole("list", { name: "Everything in Bloom" });
  for (const part of ["Baby names", "First foods", "Daily logs", "Milestones"]) await expect(home.getByRole("button", { name: new RegExp(`^${part}`) })).toBeVisible();
  await expect(home).toContainText("No names yet");
  await expect(home).toContainText("0 of 100 foods tried");
  await expect(home).toContainText("Nothing logged yet");
  await expect(page.getByRole("button", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  await home.getByRole("button", { name: /^Baby names/ }).click();
  await expect(page).toHaveURL(/\/names$/);

  await page.getByRole("button", { name: "Add a name" }).first().click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Rowan");
  await page.getByRole("dialog").getByLabel("Origin").fill("A tree");
  await save(page);
  await expect(page.getByRole("heading", { name: "Rowan", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Favorite Rowan" }).click();
  await expect(page.getByText("Marked Rowan as favorite.")).toBeVisible();

  // The year's popular names: liking one adds it to the shortlist as a favorite.
  await page.getByRole("button", { name: "Popular names", exact: true }).click();
  const popular = page.getByRole("dialog");
  await expect(popular.getByText("Olivia", { exact: true })).toBeVisible();
  await popular.getByRole("button", { name: "Boys", exact: true }).click();
  await popular.getByPlaceholder("Starts with…").fill("theo");
  await popular.getByRole("button", { name: "Favorite Theodore" }).click();
  await expect(page.getByText("Added Theodore to your favorites.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("article").filter({ hasText: "Theodore" })).toContainText(/Popularity: #\d+ for boys in 2024/);

  // Name ideas come through the hub (here the fixture source); nothing is saved until one is added.
  await page.getByRole("button", { name: "Get name ideas" }).click();
  await page.getByLabel("What kind of names are you looking for?").fill("Short, with a nature feel");
  await page.getByRole("button", { name: "Start finding names" }).click();
  const juniper = page.getByRole("region", { name: "Name ideas" }).getByRole("listitem").filter({ hasText: "Juniper" });
  await expect(juniper).toBeVisible();
  await juniper.getByRole("button", { name: "Add…" }).click();
  await expect(page.getByRole("dialog").getByLabel("Notes")).toHaveValue(/Idea from my model/);
  await save(page);
  await expect(page.getByRole("region", { name: "Your shortlist" }).getByRole("heading", { name: "Juniper", exact: true })).toBeVisible();

  // First foods: choose two from the catalog's pictures, then record them at once.
  await page.getByRole("button", { name: "First foods" }).click();
  await page.getByRole("button", { name: "Track food" }).click();
  const avocado = page.getByRole("button", { name: "Avocado", exact: true });
  await expect(avocado.locator("img")).toHaveAttribute("src", /^data:image\/webp;base64,/);
  await avocado.click();
  await page.getByRole("button", { name: "Banana", exact: true }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Reaction for Avocado").selectOption("liked");
  await page.getByLabel("Amount for Avocado").fill("Two spoonfuls");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { name: "Avocado", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Banana", exact: true })).toBeVisible();
  await expect(page.locator(".goal-count")).toHaveText(/^2 of 100 foods before .*, the first birthday$/);
  // The catalog shows what Pip has tried, and a food of their own is logged by its name.
  await page.getByRole("button", { name: "Track food" }).click();
  await page.getByLabel("Category").selectOption("Fruit");
  await expect(page.locator('[data-food="avocado"]')).toHaveAttribute("data-tried", "liked");
  await page.getByRole("button", { name: "Add custom food" }).click();
  await page.getByLabel("Custom food").fill("Grandma's soup");
  await page.getByRole("button", { name: "Add to selected" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { name: "Grandma's soup", exact: true })).toBeVisible();
  await expect(page.locator(".goal-count")).toHaveText(/^3 of 100 foods/);

  await page.getByRole("button", { name: "Daily logs" }).click();
  await page.getByRole("button", { name: "Add a log" }).first().click();
  await page.getByRole("dialog").getByLabel("Log type").selectOption("sleep");
  await page.getByRole("dialog").getByLabel("What happened?").fill("Morning nap");
  await page.getByRole("dialog").getByLabel("Amount or measurement").fill("45 minutes");
  await save(page);
  await expect(page.getByRole("heading", { name: "Morning nap", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Milestones" }).click();
  await page.getByRole("button", { name: "Add a milestone" }).first().click();
  await page.getByRole("dialog").getByLabel("What happened?").fill("First steps");
  await save(page);
  await page.getByRole("button", { name: "Edit First steps" }).click();
  await page.getByRole("dialog").getByLabel("Notes").fill("Across the kitchen.");
  await save(page);
  await expect(page.getByText("Across the kitchen.")).toBeVisible();

  // A restart keeps everything.
  await stop();
  await start();
  await page.goto(origin + "/names");
  for (const [section, title] of [["Baby names", "Rowan"], ["First foods", "Avocado"], ["Daily logs", "Morning nap"], ["Milestones", "First steps"]]) {
    await page.getByRole("button", { name: section }).click();
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
  // The hosted Bloom's look, light and dark: Poppins headings, the yellow primary, stone neutrals.
  const look = () => page.evaluate(() => ({
    background: getComputedStyle(document.body).backgroundColor,
    heading: getComputedStyle(document.querySelector("h1")!).fontFamily,
    fonts: document.fonts.check("700 16px Poppins") && document.fonts.check("16px Inter"),
  }));
  expect(await look()).toEqual({ background: "rgb(255, 255, 255)", heading: expect.stringMatching(/^Poppins/), fonts: true });
  // Bloom's own buttons keep their Tailwind classes: the kit's screens.css sits under them, in the base layer.
  expect(await page.getByRole("button", { name: "Milestones", exact: true }).evaluate((button) => [getComputedStyle(button).fontSize, getComputedStyle(button).fontWeight])).toEqual(["14px", "500"]);
  await page.emulateMedia({ colorScheme: "dark" });
  expect((await look()).background).toBe("rgb(12, 10, 9)");
  // The kit's Settings takes the kit's look (a serif title, each part a card), dark with the system as Bloom is.
  await page.goto(origin + "/settings");
  await page.locator(".settings-page section").first().waitFor();
  const settings = () => page.evaluate(() => ({
    title: getComputedStyle(document.querySelector(".settings-page h1")!).fontFamily,
    card: getComputedStyle(document.querySelector(".settings-page section")!).borderRadius,
    surface: getComputedStyle(document.querySelector(".settings-page section")!).backgroundColor,
  }));
  expect(await settings()).toEqual({ title: expect.not.stringMatching(/Poppins/), card: "16px", surface: "rgb(20, 20, 20)" });
  await page.emulateMedia({ colorScheme: "light" });
  expect((await settings()).surface).toBe("rgb(255, 255, 255)");
  await page.goto(origin + "/names");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const section of ["Baby names", "First foods", "Daily logs"]) {
    await page.getByRole("button", { name: section }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${section} fits 390 px`).toBe(true);
  }
  // Home, after everything: where each part stands, and it fits a phone too.
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(home).toContainText("3 names on the shortlist, 2 favorites");
  await expect(home).toContainText("3 of 100 foods tried");
  await expect(home).toContainText("Last: Morning nap · Today");
  await expect(home).toContainText("Latest: First steps · Today");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Home fits 390 px").toBe(true);
  // Home's title has no Home badge above it: the menu and the top bar already say it.
  await expect(page.getByText("Home", { exact: true })).toHaveCount(2);

  // A reload opens on the child picked last, and with no pick yet on one who's born, not a baby on the way.
  await page.getByRole("button", { name: "Add a child" }).first().click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Sprout");
  await page.getByRole("dialog").getByLabel("Due date").fill("2027-01-20");
  await save(page);
  await expect(page.getByText("Added Sprout.")).toBeVisible();
  const picked = page.locator("#child-select option:checked");
  await page.locator("#child-select").selectOption({ label: "Sprout" });
  await page.reload();
  await expect(picked).toHaveText("Sprout");
  await page.locator("#child-select").selectOption({ label: "Pip" });
  await page.reload();
  await expect(picked).toHaveText("Pip");
  await page.evaluate(() => localStorage.removeItem("bloom-child"));
  await page.reload();
  await expect(picked).toHaveText("Pip");
  await expect(home).toContainText("3 of 100 foods tried");
  expect(errors).toEqual([]);
});

/** A host like Ri around Bloom's view resource, connected with its own OAuth token and the access chosen for it. */
async function openHost(sourcePage: Page, access: { sources?: string[] | null; write?: boolean } = {}) {
  const context = await sourcePage.context().browser()!.newContext();
  const page = await context.newPage();
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("console", (message) => { if (/Content Security Policy|Refused to/i.test(message.text())) failures.push(message.text()); });
  page.on("request", (request) => {
    if (request.frame().parentFrame() && !request.url().endsWith("/__mcp-view__")) failures.push("The view reached the network: " + request.url());
  });
  const token = await oauthToken(origin, { name: "Qualification host", access });
  const response = await page.request.post(origin + "/mcp", {
    headers: { accept: "application/json, text/event-stream", authorization: "Bearer " + token },
    data: { jsonrpc: "2.0", id: 1, method: "resources/read", params: { uri: "ui://bloom/main" } },
  });
  const resource = await response.json() as { result: { contents: { text: string; _meta: { ui: { csp: Record<string, string[]> } } }[] } };
  expect(resource.result.contents[0]._meta.ui.csp).toEqual({ connectDomains: [], resourceDomains: [] });
  await page.route("**/__mcp-view__", (route) => route.fulfill({ contentType: "text/html", headers: { "content-security-policy": VIEW_CSP }, body: resource.result.contents[0].text }));
  await page.route("**/__mcp-host__", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>MCP Apps qualification host</title><body style='margin:0'></body>" }));
  const bundle = await build({ entryPoints: [path.resolve("test/host/browser-host.ts")], bundle: true, write: false, format: "iife", platform: "browser" });
  await page.goto(origin + "/__mcp-host__");
  await page.evaluate((value) => { (window as unknown as { mcpToken: string }).mcpToken = value; }, token);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  return {
    page, failures,
    view: page.frameLocator("#app-frame"),
    mount: (tool: string, input: Record<string, unknown> = {}, options: HostOptions = {}) =>
      page.evaluate(([tool, input, options]) => window.mcpFixture.mount("/__mcp-view__", tool, input, options), [tool, input, options] as const) as Promise<Result>,
    call: (name: string, input: Record<string, unknown> = {}) => page.evaluate(([name, input]) => window.mcpFixture.call(name, input), [name, input] as const) as Promise<Result>,
    modelTools: () => page.evaluate(() => window.mcpFixture.modelTools()),
    messages: () => page.evaluate(() => window.mcpFixture.messages) as Promise<{ content: { text?: string }[] }[]>,
    modelContext: () => page.evaluate(() => JSON.stringify(window.mcpFixture.context ?? "")),
    displayMode: () => page.evaluate(() => window.mcpFixture.displayMode),
    close: () => context.close(),
  };
}

test("inside a strict host: cards, the whole app at a record, view-only tools and a draft for the chat", async ({ page }) => {
  const host = await openHost(page);
  const { view } = host;
  try {
    // The model never sees the person's own decisions, and the host refuses its call to one.
    const modelTools = await host.modelTools();
    expect(modelTools).toEqual(expect.arrayContaining(["list_children", "save_food_log", "show_baby_names", "show_food_progress", "open_bloom"]));
    for (const name of ["delete_child", "delete_baby_name", "delete_journal_entry", "suggest_baby_names", "search_mentions"]) expect(modelTools).not.toContain(name);
    const milestones = (await host.call("list_milestones", {})).structuredContent!.result as { id: string; title: string; updatedAt: string }[];
    const steps = milestones.find((entry) => entry.title === "First steps")!;
    expect((await host.call("delete_journal_entry", { id: steps.id, expectedUpdatedAt: steps.updatedAt })).isError).toBe(true);

    // A card: the shortlist, with a status changed in place and told to the assistant.
    await host.mount("show_baby_names", {});
    await expect(view.getByText("Juniper")).toBeVisible();
    await view.getByLabel("Status of Rowan").selectOption("chosen");
    await expect.poll(async () => ((await host.call("list_baby_names", {})).structuredContent!.result as { name: string; status: string }[]).find((name) => name.name === "Rowan")?.status).toBe("chosen");
    await expect.poll(() => host.modelContext()).toContain("Marked Rowan as chosen");

    await host.mount("show_food_progress", {});
    await expect(view.getByText("of 100 foods")).toBeVisible();
    await expect(view.getByText("Avocado")).toBeVisible();
    // Pictures come through the host (get_food_pictures), since the frame can't reach the network.
    await expect(view.locator('[data-picture="avocado"] img')).toHaveAttribute("src", /^data:image\/webp;base64,/);

    // The whole app, opened at one entry: it's selected, and the person removes it from the view.
    await host.mount("open_bloom", { path: `/entries/${steps.id}` });
    await expect.poll(() => host.displayMode()).toBe("fullscreen");
    await expect(view.getByRole("heading", { name: "First steps", exact: true })).toBeVisible();
    await expect(view.locator(`[data-record="${steps.id}"]`)).toHaveClass(/selected/);
    await view.getByRole("button", { name: "Edit First steps" }).click();
    await view.getByRole("button", { name: "Delete entry" }).click();
    await view.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(view.getByText("Removed First steps.")).toBeVisible();
    expect(((await host.call("list_milestones", {})).structuredContent!.result as unknown[]).length).toBe(0);

    // The catalog's pictures in the whole app, dark as Ri shows it.
    const pip = ((await host.call("list_children", {})).structuredContent!.result as { id: string; name: string }[]).find((child) => child.name === "Pip")!;
    await host.mount("open_bloom", { path: `/children/${pip.id}/foods` }, { theme: "dark" });
    await expect(view.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await view.locator("body").evaluate((body) => getComputedStyle(body).backgroundColor)).toBe("rgb(12, 10, 9)");
    await view.getByRole("button", { name: "Track food" }).click();
    await expect(view.locator('[data-food="banana"] img')).toHaveAttribute("src", /^data:image\/webp;base64,/);
    await expect(view.locator('[data-food="avocado"]')).toHaveAttribute("data-tried", "liked");

    // A question for the chat is a draft the person sends, never a message sent for them.
    await host.mount("open_bloom", { path: "/names" });
    // The footer sits at the bottom of the full-screen frame, where the kit's test host doesn't pass a real
    // mouse click into the frame (CRM's K12), so this one click is dispatched.
    await view.getByRole("button", { name: "Ask for name ideas in the chat" }).dispatchEvent("click");
    await expect.poll(async () => JSON.stringify(await host.messages())).toContain("Help me find more baby names");
    await expect(view.getByText("It’s in the chat for you to edit and send.")).toBeVisible();
    // Settings opens inside the view.
    await view.getByRole("link", { name: "Settings" }).click();
    await expect(view.getByText(/Qualification host/).first()).toBeVisible();
    expect(host.failures).toEqual([]);
  } finally {
    await host.close();
  }
});

test("inside a host for a connection limited to one child: only that child, no shortlist", async ({ page }) => {
  const owner = await openHost(page);
  const children = (await owner.call("list_children", {})).structuredContent!.result as { id: string; name: string }[];
  await owner.call("save_child", { id: crypto.randomUUID(), name: "Sprout", dueDate: "2027-01-20" });
  await owner.close();
  const pip = children.find((child) => child.name === "Pip")!;
  const host = await openHost(page, { sources: [`child:${pip.id}`] });
  try {
    await host.mount("open_bloom", { path: `/children/${pip.id}/logs` });
    await expect(host.view.getByRole("heading", { name: "Morning nap", exact: true })).toBeVisible();
    await expect(host.view.locator("#child-select option")).toHaveText(["Pip"]);
    await host.view.getByRole("button", { name: "Baby names" }).click();
    await expect(host.view.getByText(/wasn't given the baby name shortlist/).first()).toBeVisible();
    expect(host.failures).toEqual([]);
  } finally {
    await host.close();
  }
});
