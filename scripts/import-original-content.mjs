// Brings the hosted Bloom's food pictures and the popular-name lists into Bloom, as data files the
// app ships with. Run it again only to change the picture size or to take a newer year of names.
//
//   node scripts/import-original-content.mjs --foods <folder of <slug>.png> --names <yobYYYY.txt>
//
// - Food pictures: the hosted Bloom's catalog pictures (public/images/food/<slug>.png in its repository,
//   1024 px, made for Bloom with GPT-4o: each carries OpenAI's C2PA manifest). Each catalog food's picture
//   becomes a 96 px WebP (shown at 48 px), without metadata, in src/bloom/food-pictures.json. Needs
//   ImageMagick (`magick`) with WebP.
// - Popular names: the Social Security Administration's national baby names file for one year of birth
//   (yobYYYY.txt from https://www.ssa.gov/oact/babynames/limits.html, public domain), the 1,000 most
//   given girls' and boys' names with their counts, in src/bloom/popular-names.json.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const argument = (name) => {
  const index = process.argv.indexOf(name);
  return index > 0 ? process.argv[index + 1] : undefined;
};
const foodsFolder = argument("--foods");
const namesFile = argument("--names");
if (!foodsFolder && !namesFile) {
  console.error("Usage: node scripts/import-original-content.mjs --foods <folder> --names <yobYYYY.txt>");
  process.exit(1);
}

if (foodsFolder) {
  const catalog = JSON.parse(fs.readFileSync(path.join(root, "src/bloom/foods.json"), "utf8"));
  const pictures = {};
  const missing = [];
  for (const food of catalog) {
    const source = path.join(foodsFolder, `${food.slug}.png`);
    if (!fs.existsSync(source)) { missing.push(food.slug); continue; }
    const webp = execFileSync("magick", [source, "-strip", "-resize", "96x96", "-quality", "72", "-define", "webp:method=6", "webp:-"]);
    pictures[food.slug] = webp.toString("base64");
  }
  fs.writeFileSync(path.join(root, "src/bloom/food-pictures.json"), JSON.stringify(pictures, null, 0).replaceAll('","', '",\n"').replace("{", "{\n").replace(/}$/, "\n}") + "\n");
  const bytes = Object.values(pictures).reduce((sum, value) => sum + Buffer.from(value, "base64").length, 0);
  console.log(`Food pictures: ${Object.keys(pictures).length} of ${catalog.length} (${Math.round(bytes / 1024)} KB). Without one: ${missing.join(", ") || "none"}.`);
}

if (namesFile) {
  const year = Number(/yob(\d{4})\.txt$/.exec(namesFile)?.[1]);
  if (!year) throw new Error("Use the SSA's yobYYYY.txt file.");
  const rows = fs.readFileSync(namesFile, "utf8").trim().split(/\r?\n/).map((line) => line.split(","));
  // The file is sorted by sex, then by count (most first), then by name: the first row of each sex is rank 1.
  const top = (sex) => rows.filter((row) => row[1] === sex).slice(0, 1000).map(([name, , count]) => [name, Number(count)]);
  const lists = { year, source: "U.S. Social Security Administration, names of U.S. births with a Social Security number (public domain)", girls: top("F"), boys: top("M") };
  fs.writeFileSync(path.join(root, "src/bloom/popular-names.json"), JSON.stringify(lists).replace('"girls":[', '"girls":[\n').replace('],"boys":[', '],\n"boys":[\n').replaceAll("],[", "],\n[") + "\n");
  console.log(`Popular names ${year}: ${lists.girls.length} girls' and ${lists.boys.length} boys' names.`);
}
