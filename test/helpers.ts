/**
 * A fresh Bloom in a temporary data directory, opened the way `serve` opens
 * it, and the callers that reach it:
 *
 * - `call(name, input)` is the person's own browser: no connection, sees everything.
 * - `call(name, input, connection)` is an assistant connection with the access
 *   the person chose on the consent screen, through the core's action router,
 *   which parses input, refuses writes for read-only connections and checks output.
 * - `mcp(token, method, params)` is JSON-RPC on /mcp with a connection's token.
 *
 * All data is fictional.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { createActionRouter, createApp, type Connection, type ConnectorFixtures, fixtureSource, type Context, type Platform } from "@app-builder/core";
import { createTestConnection, openNodePlatform } from "@app-builder/core/node";
import { application } from "../src/app";
import type { BabyName, Child, Entry } from "../src/schema";

export const ORIGIN = "http://127.0.0.1:4794";
export const OWNER = { id: "local-owner", name: "You", email: "owner@localhost" };

const temporary: string[] = [];
let opened: Awaited<ReturnType<typeof openNodePlatform>> | null = null;
let dataDir = "";

afterEach(() => {
  opened?.close();
  opened = null;
  for (const dir of temporary.splice(0)) {
    const resolved = fs.realpathSync(dir);
    if (!resolved.startsWith(fs.realpathSync(os.tmpdir()))) throw new Error(`Refusing to remove ${dir}`);
    fs.rmSync(resolved, { recursive: true, force: true });
  }
});

/** Open a fresh installation in a disposable data directory. */
export async function setup(): Promise<Platform> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bloom-test-"));
  temporary.push(dir);
  dataDir = path.join(dir, "data");
  opened = await openNodePlatform(application, { dataDir, localOwner: true, baseURL: ORIGIN });
  return opened.platform;
}
/** Stop and open the same data directory again, as a restart does. */
export async function restart(): Promise<Platform> {
  opened?.close();
  opened = await openNodePlatform(application, { dataDir, localOwner: true, baseURL: ORIGIN });
  return opened.platform;
}
export function platform(): Platform {
  if (!opened) throw new Error("Call setup() first");
  return opened.platform;
}
/** Serve hub calls from fixtures, as APP_CONNECTORS=fixtures does. */
export function useHub(fixtures: ConnectorFixtures) {
  platform().connectors = fixtureSource(fixtures);
}

export type Access = Pick<Connection, "sources" | "write">;
export function contextFor(access?: Access, viewer = OWNER): Context {
  return {
    platform: platform(), viewer, request: new Request(ORIGIN + "/api/trpc/run", { method: "POST" }),
    ...(access ? { connection: { clientId: "test-connection", name: "Test assistant", collections: false, ...access } } : {}),
  };
}

/** Call an action as the browser owner, or as a connection with this access. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function call<T = any>(name: string, input: Record<string, unknown> = {}, access?: Access, viewer = OWNER): Promise<T> {
  const router = createActionRouter(application, access ? "agent" : "user");
  return JSON.parse(JSON.stringify(await router.createCaller(contextFor(access, viewer)).run({ name, input }))) as T;
}

/** JSON-RPC on /mcp with a connection's token, as a host sends it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function mcp(token: string, method: string, params: Record<string, unknown> = {}): Promise<{ status: number; result?: any; error?: any }> {
  const app = createApp({ ...application, viewHTML: "<!doctype html><html><body></body></html>" } as typeof application, () => platform());
  const response = await app.request(ORIGIN + "/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (response.status !== 200) return { status: response.status };
  return { status: 200, ...await response.json() as { result?: unknown; error?: unknown } };
}
/** A tool call over MCP: the structured result, or the error text. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function tool<T = any>(token: string, name: string, args: Record<string, unknown> = {}): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  const { result, error } = await mcp(token, "tools/call", { name, arguments: args });
  if (error) return { ok: false, error: String(error.message) };
  if (result.isError) return { ok: false, error: result.content?.map((part: { text?: string }) => part.text ?? "").join(" ") ?? "" };
  return { ok: true, value: (result.structuredContent?.result ?? result.structuredContent) as T };
}
export const connect = (options: { name?: string; sources?: string[] | null; write?: boolean } = {}) =>
  createTestConnection(platform(), { name: "Test assistant", ...options }).then((connection) => connection.accessToken);

/** A fictional family: two children, a shortlist and a few entries. */
export async function family() {
  const pip = await call<Child>("save_child", { id: crypto.randomUUID(), name: "Pip", birthDate: "2026-02-03" });
  const sprout = await call<Child>("save_child", { id: crypto.randomUUID(), name: "Sprout", dueDate: "2027-01-20" });
  const rowan = await call<BabyName>("save_baby_name", { id: crypto.randomUUID(), name: "Rowan", gender: "unisex", origin: "A tree", notes: "Easy to say." });
  const wren = await call<BabyName>("save_baby_name", { id: crypto.randomUUID(), name: "Wren", gender: "girl", status: "favorite" });
  const avocado = await call<Entry>("save_food_log", { id: crypto.randomUUID(), childId: pip.id, title: "Avocado", date: "2026-08-04", reaction: "liked", amount: "Two spoonfuls" });
  const nap = await call<Entry>("save_daily_log", { id: crypto.randomUUID(), childId: pip.id, title: "Morning nap", date: "2026-08-04", time: "09:30", logType: "sleep", amount: "45 minutes" });
  const steps = await call<Entry>("save_milestone", { id: crypto.randomUUID(), childId: pip.id, title: "First steps", date: "2026-08-05", notes: "Across the kitchen." });
  return { pip, sprout, rowan, wren, avocado, nap, steps };
}
