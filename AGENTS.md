# Bloom

Bloom is one family's baby journal: a baby name shortlist, and for each child their first foods (against a goal of distinct foods), daily logs and milestones. It runs on App Builder (core 0.2.13 from kit `ba80008`, starter 0.2.0, vendored in `vendor/`, normally upgraded with the kit's `upgrade --core`) as its own MCP server with its own data. It was ported from the November 2026 draft (`personal-app` in the hosted Bloom repository), which was built for Ri's old import-package installer. `docs/parity.md` lists what works as it did in the draft and in the hosted app, what works differently and what wasn't ported. Read it before changing how Bloom connects, runs or is shown.

## Commands

- `pnpm install --frozen-lockfile`
- `pnpm typecheck`, `pnpm test` (vitest, disposable data), `pnpm build`
- `pnpm test:host`: builds, then runs `test/bloom.browser.spec.ts` with installed Chrome: the web page (every part, a restart, a phone's width) and Bloom's view in the kit's strict MCP Apps test host. It starts and stops its own server on a disposable data directory (port 4895, or `BLOOM_BROWSER_TEST_PORT`).
- `pnpm preview`: a fictional family in a disposable data directory, with the fixture hub.
- `pnpm dev` with a disposable `APP_DATA_DIR`.
- `node scripts/oauth-check.mjs http://127.0.0.1:<port>/mcp` connects as any MCP client does and uses the tools. `--approve` answers the consent screen itself, for a Bloom on this computer with disposable data only.
- `pnpm exec app-builder serve --install` runs it as the person's service, `pnpm exec app-builder change` changes it. Use `--service process` and a disposable `APP_DATA_DIR` while developing. Never install a launchd service while developing, and never open `~/.local/share/bloom`.
- Keep wall-clock assertions out of `pnpm test`: it's the gate every `change` and `serve --install` runs.

## Layout

- `app.config.ts`: the id (`bloom`), port 4794 and `instructions`, what an assistant should know across Bloom's tools (at most 2,000 characters). Put there only what no tool's description says.
- `src/app.ts`: the application: actions, views, prompts, records, sources, the hub request and the migrations, all from `src/bloom`.
- `src/schema.ts`: the three tables (`children`, `baby_names`, `entries`), the draft's columns unchanged. `src/bloom/migrations.ts` holds their SQL.
- `src/bloom/store.ts`: every read and write. It applies the account (`user_id`) and the connection's sources in every query.
- `src/bloom/actions.ts`: the actions, with strict `zod/v3` input and output. `get_food_pictures` is view-only: only the screens need it.
- `src/bloom/views.ts`: `show_baby_names`, `show_bloom_journal`, `show_food_progress`. `open_bloom` is the core's.
- `src/bloom/records.ts`: the paths `open_bloom` opens and the @ menu's records.
- `src/bloom/suggest.ts`: name ideas through Ri's `ri__ai_text`.
- `src/bloom/prompts.ts`: Suggest baby names, First-foods check-in, Daily recap.
- `src/bloom/catalog.ts`, `foods.json`: the 385 foods (names and categories). `fields.ts`: labels and small helpers shared with the screens.
- `src/bloom/pictures.ts`, `food-pictures.json`: the hosted Bloom's food pictures (made for it with GPT-4o) as 96 px WebP, one per catalog food except Other, served by `get_food_pictures`. Server only: never import it from `src/view`, or 570 KB lands in the view.
- `src/bloom/popular-names.ts`, `popular-names.json`: the SSA's 1,000 most given girls' and boys' names of 2024 (public domain), for Popular names and each name's rank.
- `scripts/import-original-content.mjs`: how both JSON files were made, from the hosted Bloom's pictures and the SSA's `yob2024.txt`. Run it only to change the picture size or take a newer year.
- `src/view/workspace.tsx`: the shell (sidebar, header, routing by path) and the editor. `home.tsx` is where Bloom opens (`/`, `/home` and any path it doesn't know): every part of Bloom as a card, with what it's for and where it stands. `names.tsx`, `foods.tsx` (the Solid Food Tracker: timeline and Track food) and `journal.tsx` (daily logs, milestones, the entry card) are the sections. `food-picture.tsx` loads pictures in batches as they near the screen. `ui.tsx`: shared pieces, icons and the logo. `format.ts`: labels and dates. `src/view/cards.tsx`: the cards. `src/screens.tsx` routes them.
- `src/styles.css`: the hosted Bloom's look (shadcn/ui stone with a yellow primary, Poppins over Inter) as tokens for light and dark. It imports the kit's `screens.css` first, in Tailwind's base layer, for the kit's screens. `src/fonts/`: Inter and Poppins with their OFL licenses, inlined into the CSS by `vite.config.ts`.
- `fixtures/connectors.json`: the fictional hub `APP_CONNECTORS=fixtures` serves (and `change` checks with): `ri__ai_text` answering with name ideas.
- `test/*.test.ts`: records and rules (`journal`), what each connection sees (`access`), the MCP surface, pictures, popular names and prompts (`mcp`), name ideas through the hub (`suggest`). `test/host/*` are copies of the kit's test host and OAuth helper, which the core package doesn't ship. Bloom's copy of the host takes a `theme` option, to check the view dark as Ri shows it.

## Who is calling

- **The person's browser** (no OAuth connection) sees everything their account has.
- **An assistant connection** (each Ri place, Claude, ChatGPT) sees what the consent screen gave it: the name shortlist (`names`) and single children (`child:<id>`), read or also write. A connection limited to some sources can't add or remove a child, since that changes what Bloom is made of.
- **Bloom's view inside a host** calls through that connection. Removing a child, a name or an entry, and asking for name ideas, are view-only (`visibility: ["app"]`): the host keeps them from its model. It's the host's rule (Ri enforces it), so mark nothing else view-only.

## The host grant

Since core 0.2.3, a host that installed Bloom (Ri on the Ri Home's computer) can allow itself with the key in the data directory (`host-key`, `hostKeyPath` in `status --json`), so connecting works when Ri is used from a laptop or phone. Bloom needs nothing for it. A host grant covers all of Bloom (read, or read and make changes). A connection limited to some children still goes through the consent screen. The key is the host's: never read, copy or commit it, or use it to connect anything yourself.

## The look

Bloom looks like the hosted Bloom (`~/dynamism/bloom`, its `globals.css` and food tracker): its logo, white or near-black stone, a yellow primary, Poppins headings over Inter, cards with 0.75rem corners, a centered page title with a badge and yellow last words. Use the tokens in `src/styles.css` (`bg-primary`, `text-muted-foreground`, `bg-liked-soft` and the rest), never fixed colors in the screens, so light and dark both work. Inside a host the theme is the host's (`data-theme`: Ri is dark and sends no style variables), in the browser the system's. Never set `color-scheme`. A view can't load files, so pictures come through `get_food_pictures` and fonts are inlined.

The kit's own screens (Settings, the consent screen, sign-in, saves waiting to upload) keep the kit's look from `@app-builder/core/screens.css` (core 0.2.6 and later). Import it with `layer(base)`, never plainly: unlayered, its `button` and `input` rules beat every Tailwind class. Bloom's rules for class names the kit also uses (forms, `.choice`, `.text-button`, `.error`, `.loading`, Poppins headings) stop at the kit's screens, and Bloom's editor (in the kit's Modal) and its cards keep Bloom's look. screens.css turns dark only with a host's `data-theme`, so `src/styles.css` repeats the kit's dark palette for a browser on a dark system: take it again from a newer core's screens.css when it changes.

## The hub

Bloom asks Ri's hub for one tool, `ri__ai_text`, for name ideas in its own screen (`suggest_baby_names`). It reads no mail or calendar. Without a hub, without permission, or when Ri's model isn't available to apps (`unsupported`), the screen says so and nothing else changes. Tests use the kit's `fixtureSource`.

## Rules that must not regress

- Every read, list, count, card, record and export applies the account and the connection's sources (`store.ts`). A source a connection wasn't given reads as missing.
- Creates keep the client's UUID: a retry returns the same record, and someone else's id is a conflict that says nothing about it (`existingOnRetry`).
- Updates take `expectedUpdatedAt`, change only the fields given, and refuse a stale write.
- Writes are single statements or one `batch` (removing a child), so Bloom stays on the D1-compatible database and can run on Cloudflare. If a change needs a transaction that reads its own writes, use the core's `transaction()` and declare `platforms: ["node"]`.
- Bloom records what the person tells it. No medical, feeding or allergy advice anywhere: a reaction is an observation. Never let a model fill in a name's meaning or origin.
- Append migrations to `src/bloom/migrations.ts` (`app-0002` next). Applied SQL is immutable and checksum-checked; one statement per `-- statement-breakpoint`.
- Fixtures, previews, tests and examples are fictional. This repository is public. Pictures, data and fonts come in only when they're Trey's own, public domain or openly licensed, said in the README and `docs/parity.md`.
- Copy: no em or long dashes, avoid semicolons, no sparkle or wand icons.

## Hosting

The Mac (Node) is where it runs. Docker works like the Node service. Bloom doesn't use `transaction()`, so it keeps both platforms and the build's Worker is real, but it hasn't been deployed to Cloudflare. The data directory is `~/.local/share/bloom` or `APP_DATA_DIR`. The kit's `backup` and `restore` cover it.
