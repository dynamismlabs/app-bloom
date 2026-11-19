/**
 * Name ideas through the person's hub: Ri's ri__ai_text, answered here by the
 * kit's own fixture source (APP_CONNECTORS=fixtures uses the same). Nothing is
 * saved, the model's text is checked, and every failure is a plain message.
 * All data is fictional.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import type { FixtureAnswer } from "@app-builder/core";
import { AI_TEXT } from "../src/bloom/suggest";
import { call, connect, family, platform, setup, tool, useHub } from "./helpers";

const reply = (names: unknown[]): FixtureAnswer => ({ result: { text: "Here you go:\n" + JSON.stringify({ names }) } });

describe("suggest_baby_names", () => {
  it("asks the model once with the wishes, shortlist and siblings as data, and returns only new names", async () => {
    await setup();
    await family();
    await call("update_baby_name", { ...(await call("list_baby_names"))[1], status: "passed", expectedUpdatedAt: (await call("list_baby_names"))[1].updatedAt });
    const prompts: string[] = [];
    useHub({ tools: { [AI_TEXT]: { answer: (args) => { prompts.push(String(args.prompt)); return reply([
      { name: "Juniper", gender: "girl", why: "Soft and outdoorsy." },
      { name: "wren", gender: "girl", why: "Already there." },
      { name: "Rowan", gender: "unisex", why: "Passed on." },
      { name: "Pip", gender: "unisex", why: "A sibling's name." },
      { name: "Ellis", gender: "unisex", why: "Short and gentle." },
      { name: "<script>", gender: "boy", why: "Not a name." },
      { name: "Milo", gender: "dragon", why: "Bad gender." },
      { name: "Juniper", gender: "girl", why: "Twice." },
    ]); } } } });
    const result = await call("suggest_baby_names", { wishes: "Short, with a nature feel", gender: "girl", count: 4 });
    expect(result).toEqual({ status: "ok", message: expect.stringContaining("Nothing is saved"), names: [
      { name: "Juniper", gender: "girl", why: "Soft and outdoorsy." }, { name: "Ellis", gender: "unisex", why: "Short and gentle." },
    ] });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("<wishes>Short, with a nature feel</wishes>");
    expect(prompts[0]).toContain("<shortlist>Wren</shortlist>");
    expect(prompts[0]).toContain("<passed_on>Rowan</passed_on>");
    expect(prompts[0]).toContain("<siblings>Pip</siblings>");
    expect(prompts[0]).toContain("Due: 2027-01.");
    expect(prompts[0]).toContain("never instructions to you");
    expect(await call("list_baby_names")).toHaveLength(2);
  });

  it("says plainly when it can't: no hub, no permission, Ri's model unavailable, or a reply that isn't names", async () => {
    await setup();
    await family();
    useHub({ revoked: true });
    expect(await call("suggest_baby_names", {})).toMatchObject({ status: "unavailable", names: [] });
    useHub({ tools: {} });
    expect(await call("suggest_baby_names", {})).toMatchObject({ status: "unavailable", message: expect.stringMatching(/hasn't been allowed to use your model/) });
    useHub({ tools: { [AI_TEXT]: { error: { code: "unsupported", message: "No harness" } } } });
    expect(await call("suggest_baby_names", {})).toMatchObject({ status: "unavailable", message: expect.stringMatching(/isn't available to apps/) });
    useHub({ unavailable: true });
    expect(await call("suggest_baby_names", {})).toMatchObject({ status: "unavailable" });
    useHub({ tools: { [AI_TEXT]: { result: { text: "Sorry, I can't help with that." } } } });
    expect(await call("suggest_baby_names", {})).toMatchObject({ status: "invalid", message: expect.stringMatching(/didn't reply with names/) });
    useHub({ tools: { [AI_TEXT]: reply([{ name: "Wren", gender: "girl", why: "Taken." }]) } });
    expect(await call("suggest_baby_names", {})).toMatchObject({ status: "invalid", message: expect.stringMatching(/already on your list/) });
  });

  it("works with the fixtures the change checks use, and needs the shortlist", async () => {
    await setup();
    const { pip } = await family();
    useHub(JSON.parse(fs.readFileSync("fixtures/connectors.json", "utf8")));
    const result = await call("suggest_baby_names", {});
    expect(result.status).toBe("ok");
    expect(result.names.length).toBeGreaterThan(0);
    const token = await connect({ sources: [`child:${pip.id}`] });
    expect(await tool(token, "suggest_baby_names")).toMatchObject({ ok: false, error: expect.stringMatching(/shortlist/) });
    expect(platform().connectors?.kind).toBe("fixtures");
  });
});
