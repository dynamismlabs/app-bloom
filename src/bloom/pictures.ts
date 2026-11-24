/**
 * The catalog's food pictures: the hosted Bloom's own, made for it with GPT-4o, as 96 px WebP
 * (scripts/import-original-content.mjs). Every catalog food has one except "Other".
 *
 * They ship inside the server, not as files, because Bloom's view in an assistant can't reach the
 * network: the screens ask for the pictures they show through `get_food_pictures`, a host tool call
 * like the core's photos, and the same call works in the person's browser. Only the server imports
 * this module, so the pictures stay out of the screens' bundle.
 */
import pictures from "./food-pictures.json";

const table: Record<string, string> = pictures;

/** How many pictures one call returns, about 80 KB. */
export const PICTURE_BATCH = 40;

/** Data URLs for the slugs that have a picture. Unknown slugs are left out. */
export function foodPictures(slugs: string[]) {
  return Object.fromEntries([...new Set(slugs)].filter((slug) => Object.hasOwn(table, slug)).map((slug) => [slug, `data:image/webp;base64,${table[slug]}`]));
}

export const pictureCount = () => Object.keys(table).length;
