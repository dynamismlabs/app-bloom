# Bloom

Bloom is one family's baby journal: a baby name shortlist, and for each child their first foods (against a goal of distinct foods), daily logs and milestones. It runs on App Builder (core 0.2.3 from kit `b38d373`, starter 0.2.0, vendored in `vendor/`, upgraded with the kit's `upgrade --core`) as its own MCP server with its own data. It was ported from the November 2026 draft (`personal-app` in the hosted Bloom repository), which was built for Ri's old import-package installer. `docs/parity.md` lists what works as it did in the draft and in the hosted app, what works differently and what wasn't ported. Read it before changing how Bloom connects, runs or is shown.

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
- `src/bloom/actions.ts`: the actions, with strict `zod/v3` input and output.
- `src/bloom/views.ts`: `show_baby_names`, `show_bloom_journal`, `show_food_progress`. `open_bloom` is the core's.
- `src/bloom/records.ts`: the paths `open_bloom` opens and the @ menu's records.
- `src/bloom/suggest.ts`: name ideas through Ri's `ri__ai_text`.
- `src/bloom/prompts.ts`: Suggest baby names, First-foods check-in, Daily recap.
- `src/bloom/catalog.ts`, `foods.json`: the 385 foods (names and categories only). `fields.ts`: labels and small helpers shared with the screens.
- `src/view/workspace.tsx`: the whole app (the draft's screen, routed by path). `src/view/cards.tsx`: the cards. `src/screens.tsx` routes them.
- `fixtures/connectors.json`: the fictional hub `APP_CONNECTORS=fixtures` serves (and `change` checks with): `ri__ai_text` answering with name ideas.
- `test/*.test.ts`: records and rules (`journal`), what each connection sees (`access`), the MCP surface and prompts (`mcp`), name ideas through the hub (`suggest`). `test/host/*` are copies of the kit's test host and OAuth helper, which the core package doesn't ship.

## Who is calling

- **The person's browser** (no OAuth connection) sees everything their account has.
- **An assistant connection** (each Ri place, Claude, ChatGPT) sees what the consent screen gave it: the name shortlist (`names`) and single children (`child:<id>`), read or also write. A connection limited to some sources can't add or remove a child, since that changes what Bloom is made of.
- **Bloom's view inside a host** calls through that connection. Removing a child, a name or an entry, and asking for name ideas, are view-only (`visibility: ["app"]`): the host keeps them from its model. It's the host's rule (Ri enforces it), so mark nothing else view-only.

## The host grant

Since core 0.2.3, a host that installed Bloom (Ri on the Ri Home's computer) can allow itself with the key in the data directory (`host-key`, `hostKeyPath` in `status --json`), so connecting works when Ri is used from a laptop or phone. Bloom needs nothing for it. A host grant covers all of Bloom (read, or read and make changes). A connection limited to some children still goes through the consent screen. The key is the host's: never read, copy or commit it, or use it to connect anything yourself.

## The hub

Bloom asks Ri's hub for one tool, `ri__ai_text`, for name ideas in its own screen (`suggest_baby_names`). It reads no mail or calendar. Without a hub, without permission, or when Ri's model isn't available to apps (`unsupported`), the screen says so and nothing else changes. Tests use the kit's `fixtureSource`.

## Rules that must not regress

- Every read, list, count, card, record and export applies the account and the connection's sources (`store.ts`). A source a connection wasn't given reads as missing.
- Creates keep the client's UUID: a retry returns the same record, and someone else's id is a conflict that says nothing about it (`existingOnRetry`).
- Updates take `expectedUpdatedAt`, change only the fields given, and refuse a stale write.
- Writes are single statements or one `batch` (removing a child), so Bloom stays on the D1-compatible database and can run on Cloudflare. If a change needs a transaction that reads its own writes, use the core's `transaction()` and declare `platforms: ["node"]`.
- Bloom records what the person tells it. No medical, feeding or allergy advice anywhere: a reaction is an observation. Never let a model fill in a name's meaning or origin.
- Append migrations to `src/bloom/migrations.ts` (`app-0002` next). Applied SQL is immutable and checksum-checked; one statement per `-- statement-breakpoint`.
- Fixtures, previews, tests and examples are fictional. This repository is public.
- Copy: no em or long dashes, avoid semicolons, no sparkle or wand icons.

## Hosting

The Mac (Node) is where it runs. Docker works like the Node service. Bloom doesn't use `transaction()`, so it keeps both platforms and the build's Worker is real, but it hasn't been deployed to Cloudflare. The data directory is `~/.local/share/bloom` or `APP_DATA_DIR`. The kit's `backup` and `restore` cover it.
