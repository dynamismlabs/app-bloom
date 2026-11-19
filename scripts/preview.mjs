// A fictional preview: Bloom with an invented family, in a disposable data directory. Nothing
// reads a real account: APP_CONNECTORS=fixtures answers the hub (name ideas) from
// fixtures/connectors.json. Every name, date and note below is made up.
//
//   pnpm preview            (then open the address it prints)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { appConfig } from "../app.config.ts";

const dataDir = process.env.APP_DATA_DIR ?? fs.mkdtempSync(path.join(os.tmpdir(), "bloom-preview-"));
// The dev server answers on the app's own port (the one 1000 above is its live-reload socket).
const port = Number(process.env.PORT ?? appConfig.port);
const origin = `http://127.0.0.1:${port}`;
console.log(`Fictional preview. Data: ${dataDir} (disposable)`);
const child = spawn("pnpm", ["exec", "app-builder", "dev"], {
  stdio: "inherit",
  env: { ...process.env, APP_DATA_DIR: dataDir, APP_CONNECTORS: "fixtures", APP_CONNECTOR_FIXTURES: path.resolve("fixtures/connectors.json") },
});
child.on("exit", (code) => process.exit(code ?? 0));

const run = async (name, input) => {
  const response = await fetch(`${origin}/api/trpc/run`, { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ name, input }) });
  if (!response.ok) throw new Error(`${name}: ${response.status} ${await response.text()}`);
  return (await response.json()).result?.data;
};
for (let attempt = 0; attempt < 600; attempt++) {
  try { if ((await fetch(`${origin}/api/health`)).ok) break; } catch { /* starting */ }
  await new Promise((resolve) => setTimeout(resolve, 200));
}
try {
  if ((await run("list_children", {}))?.length) process.exitCode = 0;
  else {
    const pip = await run("save_child", { id: crypto.randomUUID(), name: "Pip", birthDate: "2026-02-03" });
    await run("save_child", { id: crypto.randomUUID(), name: "Sprout", dueDate: "2027-01-20" });
    for (const [name, gender, status, notes] of [["Rowan", "unisex", "favorite", "Easy to say."], ["Wren", "girl", "considering", ""], ["Theo", "boy", "passed", ""]])
      await run("save_baby_name", { id: crypto.randomUUID(), name, gender, status, notes });
    const day = (offset) => new Date(Date.UTC(2026, 7, 4 + offset)).toISOString().slice(0, 10);
    for (const [title, reaction, offset] of [["Avocado", "liked", 0], ["Banana", "liked", 1], ["Sweet Potato", "neutral", 2], ["Egg", "allergy", 3], ["Blueberries", "disliked", 4]])
      await run("save_food_log", { id: crypto.randomUUID(), childId: pip.id, title, reaction, date: day(offset), amount: "A few spoonfuls" });
    for (const [title, logType, time, amount] of [["Morning nap", "sleep", "09:30", "45 minutes"], ["Nursed, left side", "nurse", "11:00", "15 minutes"], ["Wet diaper", "diaper", "12:15", ""]])
      await run("save_daily_log", { id: crypto.randomUUID(), childId: pip.id, title, logType, time, amount, date: day(4) });
    await run("save_milestone", { id: crypto.randomUUID(), childId: pip.id, title: "First steps", date: day(5), notes: "Across the kitchen." });
    console.log(`Seeded a fictional family at ${origin}`);
  }
} catch (error) {
  console.error(`Couldn't seed the preview: ${error.message}`);
}
