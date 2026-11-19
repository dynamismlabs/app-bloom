/**
 * Bloom in a real browser (installed Chrome), against the built server on a
 * disposable data directory with the fixture hub:
 *
 * - The web page: the November draft's browser check (all four parts, an
 *   edit, a restart and a phone's width), plus name ideas and the catalog.
 * - The view inside the kit's strict MCP Apps test host (test/host): a
 *   scripts-only sandbox, a page that may not reach the network, a host that
 *   keeps view-only tools from its model, drafts messages and goes full screen.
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

test("the web page: every part of Bloom, name ideas, an edit, a restart and a phone's width", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin);
  await page.getByRole("button", { name: "Add a child" }).click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Pip");
  await page.getByRole("dialog").getByLabel("Birthday").fill("2026-02-03");
  await save(page);
  await expect(page.getByText("Added Pip.")).toBeVisible();

  await page.getByRole("button", { name: "＋ Add a name" }).click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Rowan");
  await page.getByRole("dialog").getByLabel("Origin").fill("A tree");
  await save(page);
  await expect(page.getByRole("heading", { name: "Rowan", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Favorite Rowan" }).click();
  await expect(page.getByText("Marked Rowan as favorite.")).toBeVisible();

  // Name ideas come through the hub (here the fixture source); nothing is saved until one is added.
  await page.getByRole("button", { name: "Get name ideas" }).click();
  await page.getByLabel("What are you looking for?").fill("Short, with a nature feel");
  await page.getByRole("button", { name: "Get ideas" }).click();
  const juniper = page.locator(".idea-list li").filter({ hasText: "Juniper" });
  await expect(juniper).toBeVisible();
  await juniper.getByRole("button", { name: "Add…" }).click();
  await expect(page.getByRole("dialog").getByLabel("Notes")).toHaveValue(/Idea from my model/);
  await save(page);
  await expect(page.getByRole("heading", { name: "Juniper", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "First foods" }).click();
  await page.getByRole("button", { name: "＋ Log a food" }).click();
  await page.getByRole("dialog").getByLabel("Food", { exact: true }).fill("Avocado");
  await page.getByRole("dialog").getByLabel("Reaction").selectOption("liked");
  await page.getByRole("dialog").getByLabel("Amount").fill("Two spoonfuls");
  await save(page);
  await expect(page.getByRole("heading", { name: "Avocado", exact: true })).toBeVisible();
  await expect(page.locator(".food-progress h2")).toHaveText("1 / 100 foods");
  await expect(page.locator(".food-progress")).toContainText("the first birthday");
  await page.getByRole("tab", { name: "Food catalog" }).click();
  await page.getByLabel("Category").selectOption("Fruit");
  await expect(page.locator(".catalog-grid li.tried")).toHaveText(/Avocado.*Liked/);
  await page.getByRole("button", { name: "Log Banana" }).click();
  await expect(page.getByRole("dialog").getByLabel("Food", { exact: true })).toHaveValue("Banana");
  await save(page);
  await expect(page.locator(".food-progress h2")).toHaveText("2 / 100 foods");

  await page.getByRole("button", { name: "Daily logs" }).click();
  await page.getByRole("button", { name: "＋ Add a log" }).click();
  await page.getByRole("dialog").getByLabel("Log type").selectOption("sleep");
  await page.getByRole("dialog").getByLabel("What happened?").fill("Morning nap");
  await page.getByRole("dialog").getByLabel("Amount or measurement").fill("45 minutes");
  await save(page);
  await expect(page.getByRole("heading", { name: "Morning nap", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Milestones" }).click();
  await page.getByRole("button", { name: "＋ Add a milestone" }).click();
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
  await page.setViewportSize({ width: 390, height: 844 });
  for (const section of ["Baby names", "First foods", "Daily logs"]) {
    await page.getByRole("button", { name: section }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${section} fits 390 px`).toBe(true);
  }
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

    // A question for the chat is a draft the person sends, never a message sent for them.
    await host.mount("open_bloom", { path: "/names" });
    // The footer sits at the bottom of the full-screen frame, where the kit's test host doesn't pass a real
    // mouse click into the frame (People's K12), so this one click is dispatched.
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
