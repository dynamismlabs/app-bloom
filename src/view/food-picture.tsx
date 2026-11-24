/**
 * A catalog food's picture, round or square like the hosted Bloom's. Pictures come through
 * `get_food_pictures` (src/bloom/pictures.ts): in an assistant's view that's a host tool call, since
 * the frame can't reach the network, and in the browser the same action over Bloom's own API.
 *
 * A picture is asked for once it's near the screen. The slugs asked for at the same moment go in one
 * call (at most PICTURE_BATCH each), and every picture is kept for the page's life. A custom food,
 * "Other", or a picture that couldn't load shows a bowl.
 */
import React, { useEffect, useRef, useState } from "react";
import { useAppClient } from "@app-builder/core/react";
import { catalogFood } from "../bloom/catalog";
import { cx, Icon } from "./ui";

type Client = ReturnType<typeof useAppClient>;
const BATCH = 40;
const pictures = new Map<string, string | null>();
const waiting = new Map<string, Set<(url: string | null) => void>>();
let queued = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let caller: Client | undefined;

function settle(slug: string, url: string | null, keep: boolean) {
  if (keep) pictures.set(slug, url);
  for (const listener of waiting.get(slug) ?? []) listener(url);
  waiting.delete(slug);
}

function flush() {
  timer = undefined;
  const slugs = [...queued];
  queued = new Set();
  const client = caller;
  if (!client) return;
  for (let start = 0; start < slugs.length; start += BATCH) {
    const batch = slugs.slice(start, start + BATCH);
    client.call<{ pictures: Record<string, string> }>("get_food_pictures", { slugs: batch })
      .then((result) => { for (const slug of batch) settle(slug, result.pictures[slug] ?? null, true); })
      // Not kept: the next time the picture is shown it's asked for again.
      .catch(() => { for (const slug of batch) settle(slug, null, false); });
  }
}

function request(client: Client, slug: string, listener: (url: string | null) => void) {
  const known = pictures.get(slug);
  if (known !== undefined) { listener(known); return () => {}; }
  const listeners = waiting.get(slug) ?? new Set();
  const first = !waiting.has(slug);
  listeners.add(listener);
  waiting.set(slug, listeners);
  if (first) {
    queued.add(slug);
    caller = client;
    timer ??= setTimeout(flush, 20);
  }
  return () => { listeners.delete(listener); };
}

/** The slug of the catalog food a name means, if it's one. */
export const slugOf = (name: string) => catalogFood(name)?.slug;

export function FoodPicture({ name, slug, round = false, className = "h-12 w-12" }: { name: string; slug?: string; round?: boolean; className?: string }) {
  const client = useAppClient();
  const resolved = slug ?? slugOf(name);
  const [url, setURL] = useState<string | null | undefined>(() => resolved ? pictures.get(resolved) : null);
  const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!resolved) { setURL(null); return; }
    const known = pictures.get(resolved);
    if (known !== undefined) { setURL(known); return; }
    let stop = () => {};
    const load = () => { stop = request(client, resolved, setURL); };
    const target = element.current;
    if (!target || typeof IntersectionObserver === "undefined") { load(); return () => stop(); }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); load(); }
    }, { rootMargin: "400px" });
    observer.observe(target);
    return () => { observer.disconnect(); stop(); };
  }, [client, resolved]);
  return <span ref={element} data-picture={resolved ?? ""} className={cx("flex shrink-0 items-center justify-center overflow-hidden bg-picture", round ? "rounded-full" : "rounded-lg", className)} aria-hidden="true">
    {url ? <img src={url} alt="" className="h-full w-full object-cover" draggable={false} /> : url === null && <Icon name="bowl" className="h-1/2 w-1/2 text-muted-foreground/70" />}
  </span>;
}
