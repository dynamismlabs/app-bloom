# Bloom: parity with the draft and the hosted app

Bloom existed twice before this port:

- **The hosted Bloom**: a Next.js app with Supabase sign-in, a Hasura database, OpenAI for its chat and name generator, and Capacitor apps for phones. Its source is the reference here. None of its code or data is in this repository.
- **The November draft** (`personal-app`, written November 11, 2026): Bloom's four tools rebuilt on App Builder core 0.2.0, with a `ri/` adapter for Ri's old import-package installer (`ri-ipc-v1`), which Ri has since removed.

Bloom now runs on App Builder as its own MCP server with its own data, like People, Job Search, Travel and Bookmarks: core 0.2.4 from kit `d2b87bf` (vendored tarball sha256 `0d5eaa94…`), starter 0.2.0. It was ported on core 0.2.2 (kit `e44b499`) and moved to 0.2.3 with the kit's `upgrade`. Ri connects to it over OAuth like any assistant, and since 0.2.3 a Ri that installed Bloom can allow itself without a browser (see [Host grant](#host-grant-core-023)).

Each feature below is marked:

- **Works**: the same behavior, checked by a test (see [Evidence](#evidence)).
- **Works differently**: available, with the difference said.
- **Not ported**: not here, with why and what it would take.

## The short version

**Everything in the draft works**, on the kit's own plumbing instead of the Ri adapter: the four tools, child profiles, the 385-food catalog, distinct-food progress, the cards and `open_bloom`, retries, stale-edit conflicts and privacy per account. The port added what the other apps have: a choice per connection (the shortlist, and each child), records a host can open and offer in its @ menu, three prompts, server instructions, a third card for food progress, a food catalog view, and name ideas from the person's own model through Ri.

**From the hosted app**, the baby names, first foods and milestones work, in a smaller shape: one family per installation, kept on the person's own computer. Since v0.1.3 Bloom also looks like the hosted app (its logo, colors, type and the layout of its food tracker and name picker), and carries its 384 food pictures and the year's popular names. The hosted chat becomes the person's own assistant using Bloom's tools.

**Expected gaps, not ported:** photos and videos, chat history (and everything the hosted app extracted from chats), family voting on names, and importing data from the hosted app. Each is below with what it would take.

## The November draft

| Feature | Status | Notes |
| --- | --- | --- |
| Child profiles: name, birthday, due date, distinct-food goal and goal date, notes | Works | Same fields and table. New: without a goal date, the goal date is the first birthday, as the hosted app's default goal was. New: removing a child and all their entries (view-only, all or nothing). |
| Baby names: candidates with gender, origin, meaning and notes. Favorite, pass, choose. Status filter and search. Up to 500 shown | Works | New: a status can be changed from the card's menu, and a name can be removed (view-only). |
| "Ask Ri for suggestions and have it save candidates" | Works differently | In a chat, the assistant suggests names itself (the **Suggest baby names** prompt) and saves the ones the person picks with `save_baby_name`. In Bloom's own screen, **Get name ideas** asks the person's model through Ri's hub (`ri__ai_text`). See [Name ideas](#name-ideas). |
| First foods: the 385-food catalog, custom foods, amounts, observed reactions, a distinct-food goal per child, progress over the full history | Works | Same catalog, now with the hosted app's pictures (see [The hosted app](#the-hosted-app)). The one food with no category, "Other", is filed under Other. Distinct foods are counted by normalized name, as in the draft. New: a catalog view by category that shows what each child has tried, with Log from there. A custom food keeps a category the assistant gives it, or Custom. Progress also lists each food's first and last date, how many times, its latest reaction and any allergy or sensitivity ever marked. |
| Daily logs: sleep, nursing, feeding, diaper, pumping, medication, temperature, growth, potty, symptom. Real records | Works | New: filter by log type, and a log's type can be corrected. |
| Milestones: a dated journal with notes, corrections and removal of incorrect entries | Works differently | Corrections work as before. Removal is now view-only, as in the other apps: the person removes an entry in Bloom's view, and an assistant can correct it but not remove it. |
| Records private to the account, child references checked, a retried create stays one record, a stale edit refused | Works | |
| Updates | Works differently | The draft's update tools replaced every field and filled in defaults, so an assistant that sent only a status would have wiped a name's origin, meaning and notes, and a profile's food goal. Updates now change only the fields given. |
| The same actions and screens standalone and in Ri | Works differently | One MCP server for every host. Ri connects over OAuth like Claude or ChatGPT. The `ri/` adapter, `BloomClient` transport interface and the Node 26.5 qualification for Ri's runtime are gone. |
| `show_baby_names`, `show_bloom_journal`, `open_bloom` | Works | The cards are the kit's `ViewCard`s, built for the host's theme, with food pictures and each name's popularity. New: `show_food_progress`. `open_bloom` opens at `/names/<id>`, `/children/<id>/<foods\|logs\|milestones>` or `/entries/<id>`, and so do host links. |
| The selected record goes to the assistant and clears on leaving | Works | `client.select` with the id and title, plus the section, its path and filters (`client.setSection`). |
| The template's offline save queue, account settings and private export | Works | The kit's: creates are queued by `client.save`. Settings works inside the view too. "Download my data" includes Bloom's records. |
| Dates are local calendar dates. The journal shows the latest 500 entries | Works | |
| Backup and restore of a stopped standalone app | Works | The kit's `backup` and `restore`. |
| Phone layout at 390 px | Works | |
| Docker and Cloudflare targets | Works differently | Docker runs the Node service. Bloom doesn't need the core's `transaction()`, so it keeps both platforms and the build emits a real Worker, but it hasn't been deployed to Cloudflare. |
| Ri import package (`release/bloom-0.1.0.tar.gz`), `package:ri`, `test:ri-browser`, the `@ri/app-kit` tarball | Not ported | Ri removed the `ri-ipc-v1` installer. Ri's app catalog installs apps with `serve --install` from a pinned, checksummed version, as it does the other four. |

## The hosted app

| Feature | Status | Notes |
| --- | --- | --- |
| Sign-in with an email code, one account per person | Works differently | On the person's Mac, Bloom is theirs with no sign-in (the kit's local owner, loopback only). Exposed beyond the Mac, the kit's sign-in applies (`APP_AUTH=required`). No email codes. |
| Family profile: parents and children with name, preferred name, birthday, gender, role and notes, and the family's location and notes | Works differently | Child profiles only: name, birthday, due date, notes and the food goal. Adults, preferred names, gender, roles and the family's location and notes aren't kept: in the hosted app they fed the chat's personalization, which Bloom no longer has. A members table and a migration would bring them back if a feature needed them. |
| Name generator: from wishes, due date, gender and siblings' names, the model suggests 16 names with meaning, origin, nicknames, pronunciation and popularity, in a chat thread | Works differently | **Get name ideas** sends the wishes, the gender, the shortlist, the names passed on, the siblings' names and the due month to the person's model through Ri. Each idea says why it fits. Meanings and origins aren't generated (see [Name ideas](#name-ideas)): the person adds the ones they know. Nicknames and pronunciation can go in notes. There are no name-generator chat threads. |
| Family voting: each family member votes up or down on each name, a liked list and voting progress | Works differently | One person's votes: each name card has the hosted app's thumbs up (Favorite) and thumbs down (Passed), and the shortlist shows how many are liked, passed and still to decide, with a progress bar, as the hosted voting summary did. Votes by other family members aren't ported (expected): Bloom has one owner per installation. That would take the kit's sharing collections (as Recipe Box uses them) for the shortlist, a votes table keyed by member, and screens for each member's votes. |
| One overall winner (a crown) | Works differently | The crown button on a liked name sets the **Chosen** status, and a yellow card shows the chosen name, as the hosted app's winner card did. More than one name can be chosen (a first and a middle name). |
| Popular names (top lists for the year) | Works | The hosted app fetched `top-girl-names-2024.json` and `top-boy-names-2024.json` from its own API, made from the Social Security Administration's national data. Bloom carries the same lists, the 1,000 most given girls' and boys' names of 2024 with their counts, taken from the SSA's `yob2024.txt` (public domain, in the hosted repository's ignored `ignore/names`). **Popular names** lists them by rank with Girls and Boys tabs and a search, and a thumbs up or down adds the name to the shortlist as a favorite or passed. Every name on the shortlist shows its rank. |
| First foods: catalog search and category filter, logging several foods at once, amount, reaction (like, neutral, dislike, allergy or sensitivity), notes, custom foods, a goal of 100 foods before the first birthday, progress | Works | The hosted Solid Food Tracker's flow: **Track food** shows the food database as picture tiles (search and category), several foods are selected at once, with a custom food by its own name, then **Next** takes the meal's date and time and each food's amount, reaction and notes, and **Save entry** saves one entry per food. The goal progress, Edit goal and the timeline (picture, reaction, amount, Today or Yesterday, time) are the hosted app's. The timeline filters by reaction and words, newest first. The tools filter by date range too. New: each tile shows whether the child has tried the food and their latest reaction. |
| The catalog's food pictures | Works | The hosted app's own pictures (`public/images/food/<slug>.png`, 1024 px), one per catalog food except Other, as 96 px WebP shown at 48 px. They ship inside the server and reach the screens through the view-only `get_food_pictures`, since a view in an assistant can't load files. A custom food and Other show a bowl (drawn, not the hosted `empty-food.png`). See [Privacy](#privacy) for where the pictures come from. |
| Food photos the person takes | Not ported (expected) | See photos and videos below. |
| Food timeline filters for custom or catalog foods, has notes, has photo, and sorting by name or reaction | Not ported | The catalog view shows custom foods apart, and search covers notes. Sorting is newest first. Small screen work if wanted. |
| The public first-food tracker page for visitors without an account | Not ported | Marketing for the hosted service. |
| Daily logs and the quick-log box | Works differently | In the hosted app both were a mock: the panel showed sample cards and the quick-log box pretended to process text, and nothing was saved. Bloom keeps real daily logs (from the draft). Quick logging is the person's assistant: "she napped 45 minutes at 9:30" becomes `save_daily_log`. |
| Milestones: a family member, a date and time, a description and up to five photos or videos | Works differently | Per child, with date, time and notes. Photos and videos aren't ported (below). The hosted timeline also showed events the chat extracted. Bloom shows only milestones. |
| Chat: threads with a parenting assistant, personalized with family details, a medical check that switched to a web-search model, titles, image attachments | Works differently | The person's own assistant (Ri, Claude, ChatGPT) uses Bloom's tools and prompts. Bloom's instructions say it gives no medical, feeding or allergy advice and points to the pediatrician. Chat history isn't ported (below). |
| What the chat extracted: timeline events and measurements (weight, height, sleep, temperature and more), character traits, thread summaries, extended family | Not ported (expected) | It all came from chat history. Growth, temperature and sleep can be logged as daily logs, by the person or their assistant. |
| Photos and videos (milestones, foods, custom foods, chat attachments) | Not ported (expected) | The kit has private files (`Photo`, `authorizeFile`, uploads through `client.save`, as Recipe Box uses them). It would take a files column or table per record, upload fields in the editors, the parent check in `authorizeFile` with the connection's sources, and a decision about videos' size. |
| Chat history | Not ported (expected) | Bloom isn't a chat. Chats live in the person's assistant. |
| Importing data from the hosted app | Not ported (expected) | It would take an export of the hosted database (families, family members, names and votes, food logs, the timeline), a view-only `import_hosted_bloom` action that previews before it saves, foods matched by name, the old UUIDs kept as record ids so a retried import saves once, and media moved separately once photos exist. |
| Look: the logo, colors, type and layout | Works | The hosted app's shadcn/ui theme (stone neutrals, the yellow primary `#facc15`, 0.75rem corners), Poppins headings over Inter (both bundled, under the OFL), its logo, a sidebar, and pages that open with a badge and a Poppins title with yellow last words ("Baby Solid Food **Tracker**", "Find the Perfect **Name**"), then one card. Before v0.1.3 the port had its own green serif look. |
| Theme: light, dark or the system's | Works differently | Inside a host, Bloom follows the host's theme (Ri is dark). Its own page follows the system's. There's no toggle. |
| Deleting the account (the hosted app emailed its operators) | Works differently | Removing is per record or per child. "Download my data" is in Settings. The installation is the person's own folder. |
| Blog (Sanity), analytics (PostHog), error reports (Sentry), iOS and Android apps (Capacitor) | Not ported | The hosted service's own infrastructure. Bloom's page works in a phone's browser, and assistants with MCP Apps show its view. |
| An image-to-text endpoint and a prompt tester | Not ported | Developer tools of the hosted service. |

## Name ideas

**Get name ideas** (`suggest_baby_names`, view-only) asks the person's model through Ri's hub, `ri__ai_text`: Bloom holds no AI key. The prompt marks everything from the person (wishes, shortlist, names passed on, siblings) as data. The reply must be JSON names with a gender and one sentence on why each fits. Names already on the shortlist, passed on or a sibling's are dropped, and anything that doesn't look like a name is too. Nothing is saved: **Add…** opens the editor with the idea in its notes.

Meanings and origins aren't asked for. A model states them with confidence whether or not they're right, and the shortlist keeps only what the person knows. In a chat, the **Suggest baby names** prompt lets the assistant mention a well-known meaning, said as commonly given.

Without Ri connected, without Bloom allowed to use the model, or when Ri's model isn't available to apps (Ri answers `unsupported` unless its background harness is Claude), the screen says so.

## Host grant (core 0.2.3)

When Ri installs Bloom on the Ri Home's computer, "Allow Ri in Bloom" used to open Bloom's consent page on `127.0.0.1`, which can't load from a laptop or a phone using Ri remotely. Core 0.2.3 lets the host that installed the app grant the access itself: a key in the data directory (`host-key`, mode 0600, its path in `status --json` as `hostKeyPath`), and `GET /api/host/access-choices` and `POST /api/host/approve` with that key as a bearer token, refused with an Origin or a forwarding header. Bloom changed nothing for it.

- Bloom's choices there are **Read and make changes** (recommended) and **Read only**. Bloom has no add actions, so no "Only add".
- **A host grant covers all of Bloom**, the shortlist and every child, including new ones. A connection limited to some children still needs Bloom's consent screen, in a browser on the computer Bloom runs on.

## Access per connection

Each assistant connection chooses, on Bloom's consent screen, the name shortlist and any of the children, and whether it may also make changes. Every read, list, card, @ menu search, record read and export applies it. A connection limited to some children can't add or remove a child. The view-only tools (removing a child, a name or an entry, and name ideas) are kept from the model by hosts that follow MCP Apps, which Ri does.

## Gaps in the kit and in Ri

None blocked the port. Found along the way:

- **The kit's strict test host doesn't take a real click near the bottom of a full-screen frame** (People's K12, seen again). Bloom's footer button is there, so its test dispatches that one click.
- **The test host and the OAuth helper aren't in the core package**, so Bloom copies them into `test/host/` from kit `e44b499`, as People does.
- **`create` run from an app's installed core packs a different tarball.** Run from People's `node_modules`, `create` packed a 0.2.2 core with sha256 `ae3ef390…`, not the vendored `598743c1…`, though the code is the same build. The vendored tarball was copied in and the lockfile relocked by hand. A `create --core <tarball>` option, or packing reproducibly, would make this a single step.
- **`open_<app>`'s path description:** the core adds ". Leave it out…" after `records.paths`, so paths that end in a period read "entry.. Leave". Bloom's don't end in one.
- **Ri:** `ri__ai_text` needs Ri's harness to be Claude, otherwise it answers `unsupported`. Bloom says so in the screen.
- **A view can't show an app's own static pictures.** The view resource declares an empty CSP and Ri frames it without network, so a picture catalog has to come through a tool (`get_food_pictures`, like the core's `read_photo`) and fonts have to be inlined. A core way to ship static assets with the view (a resource per asset, or `resourceDomains` for the app's own origin when the host can reach it) would save each app that work.
- **The server bundles carry app code twice.** `dist/server.mjs` and `dist/worker.js` bundle the SSR build (whose loader imports the application) and the application again, so the 570 KB of pictures are in each twice: `server.mjs` is 1.5 MB and `worker.js` 6.8 MB (2.1 MB gzipped, under the Workers free plan's 3 MB). The view (`mcp.html`, 1.1 MB) has none of them.
- **The kit writes the web app's icon and theme color** (`manifest.webmanifest`, `icon.svg`: a green book, `#2d513d`) at build, the same for every app, so Bloom's installed web app icon isn't Bloom's. An `icon` and `themeColor` in `app.config.ts` would fix it.

## Hosting

The Mac (the kit's Node target), as the person's own service. Docker works like the Node service. Bloom declares no `platforms`, so it could deploy to Cloudflare, but that's unverified. The data directory is `~/.local/share/bloom`, or `APP_DATA_DIR`.

## Privacy

This repository is public. What was checked before anything was copied:

- The draft's `src`, `tests`, `scripts`, `ri` and docs: the only names are "Sample baby", "Private child" and "Rowan", the only dates November 2026 test dates, the only addresses `owner@localhost` and `other@example.test`. Its `release/` folder (screenshots and the built package) wasn't copied.
- The food catalog: food names, categories and slugs only. They follow the list in the hosted app's scripts (`scripts/foodList.js`, `checkFoodImages.js`), which name solidstarts.com pages as their origin: facts about foods, with no text or pictures from there.
- **The food pictures (v0.1.3)** are the hosted app's own `public/images/food/*.png`, committed by Trey in June 2025. Each of the 384 carries OpenAI's C2PA manifest: created by GPT-4o (`trainedAlgorithmicMedia`) in ChatGPT, then converted by the OpenAI API. Its one ingredient is that same ChatGPT picture (each embedded ingredient thumbnail matches the picture, within JPEG noise), so none was made from someone else's photo. OpenAI's terms give the output to the person who made it. `empty-food.png` has no manifest, so it wasn't copied: Bloom draws its own bowl. The thumbnails are stripped of metadata.
- **The popular names (v0.1.3)** are the Social Security Administration's national data (`yob2024.txt`, a U.S. government work in the public domain): names and counts only, at least 5 births each by the SSA's own rule.
- **The logo (v0.1.3)** is the hosted app's own (`src/svg/LogoName.tsx`, Trey's, March 2025).
- **The fonts (v0.1.3)**, Inter and Poppins, are under the SIL Open Font License 1.1. Their license texts are in `src/fonts`.
- The hosted app: read for its features only. Its prompt tester holds what look like real people's conversations, its sign-in code holds e-mail addresses, and its environment files hold secrets. None of it was copied, and Bloom's fictional names avoid every name in those files.
- Everything in this repository's tests, fixtures, preview and examples is invented: Pip, Sprout, Rowan, Wren, Theo, Juniper, Ellis, Hazel, Milo, foods from the catalog and dates in 2026 to 2029.
- The history is fresh: it starts at `create`, with none of the draft's or the hosted repository's history.

## Evidence

December 1, 2026 (v0.1.4): Bloom opens on a home page instead of the name shortlist, at Trey's ask ("hard to find the nav bar"). It shows every part of Bloom as a card, with what it's for and where it stands (the shortlist and its favorites, foods tried toward the goal, the latest log and milestone), and a click opens that part. Home leads the sidebar. A family with no child yet gets Add a child first. `/`, `/home` and any path Bloom doesn't know open home, and every other path is unchanged. `pnpm typecheck`, `pnpm test` (28) and `pnpm test:host` (3) pass. The web test now checks home at the first run and after everything, and that it fits 390 px. Checked by eye on a fictional preview, at desktop, phone and dark.

Checked on November 19, 2026, on this Mac, with Node 24.2.0 and pnpm 10.30.1.

- `pnpm typecheck` and `pnpm build` pass.
- `pnpm test`: 4 files, 25 tests.
  - `journal.test.ts`: the draft's three tests (the four tools persist, retry, refuse a stale edit and survive a restart, another account is kept out, and distinct foods are counted with strict dates), plus partial updates, filters, custom categories, the first-birthday goal date and removing a child all or nothing.
  - `access.test.ts`: the consent screen's sources, and a connection limited to one child, to the shortlist or to reading, over MCP with real tokens, for tools, cards, the @ menu, record reads, retries and export. Removing the connection filter from the journal list fails three of these tests.
  - `mcp.test.ts`: the tools and which are view-only, the instructions at initialize, card summaries, `open_bloom` paths, the @ menu and the prompts with their arguments.
  - `suggest.test.ts`: name ideas through the kit's fixture source, with the reply checked and every failure a message.
- `pnpm test:host`: 3 tests in installed Chrome. The web page: every part, name ideas, the catalog, an edit, a restart and 390 px. In the kit's strict MCP Apps host: the model's tool list, cards, a status change told to the assistant, `open_bloom` at an entry, removing it from the view, a draft for the chat, Settings in the view, and a connection limited to one child.
- **As a service:** `serve --install --service process` with a disposable `APP_DATA_DIR` passed every step (copy, install, typecheck, test, build, rehearse in 7 s, stop, snapshot, switch) and switched to `3efc07097855`. `status` reported it running on `http://127.0.0.1:4794` with core 0.2.2. No launchd agent was written, and `~/.local/share/bloom` was never created.
- **An MCP client over OAuth** (`scripts/oauth-check.mjs --approve`, the MCP SDK's own client) against that service: a 401 with the resource metadata without a token, dynamic registration, the consent screen offering the shortlist and each child, a PKCE code exchange with a refresh token, the 1,080-character instructions, 27 tools and 3 prompts, a write, reads, the `show_bloom_journal` card and the `ui://bloom/main` view resource. A read-only connection was refused the write ("can read but not make changes"), and one given only the shortlist saw no children and couldn't add one.
- **A change on that service:** `change --service process` to the docs commit first stopped at its test gate, with nothing changed: on a busy machine two tests had assumed the order of two names saved in the same millisecond. With the tests fixed (and checked with the clock frozen, so every timestamp ties), `change` passed every step, rehearsed on a copy of the live data (it answered in 3 s) and switched `3efc07097855` to `cf9fc4c32b66`. The records written over OAuth were still there.
- **Not checked:** Bloom in Ri, Claude or ChatGPT (it isn't in Ri's catalog yet), a launchd install, and Cloudflare.
- **Core 0.2.3 (host grant), November 19:** the kit's `upgrade --core` (driven from kit `e44b499`, tarball `4b45b689…`) ran against a throwaway process-mode Bloom holding fictional records: every step passed (typecheck, test, build, rehearse in 12 s, snapshot, switch) and it merged its commit into main. Then `pnpm typecheck`, `pnpm test` (25), `pnpm build` and `pnpm test:host` (3) passed with nothing to fix. On that throwaway instance: `status --json` reported `hostKeyPath`, the key file was mode 0600, `access-choices` returned the two choices, and a request without the key or with a wrong one got 401, and one with an Origin or forwarding header got 403. A host approve with "write" gave a client a code, then a token, and it read the child and the name saved before the upgrade and saved a milestone. One with "read" read them and was refused the write.
- **Core 0.2.4 (restart on a Mac), November 23:** Restart in Ri on a Mac mini failed with launchd's "Try re-running the command as root for richer errors." and left the app stopped, because core 0.2.3 bootstrapped the service while launchd still held the old process. Core 0.2.4 (kit `d2b87bf`, #28) waits for launchd to let it go and restarts a still-loaded service in place. `upgrade --core` (tarball `0d5eaa94…`) `--service process --health-timeout 300`, with Bloom's own CLI, ran against a throwaway process-mode Bloom in a scratch `APP_DATA_DIR` (no records): every step passed and it switched to `4507027` and merged it into main. `~/.local/share/bloom` was never created. Bloom's code doesn't change, and the launchd fix itself was checked on the other apps' services.
- **v0.1.3 (the hosted look, food pictures and popular names), November 24:** `pnpm typecheck`, `pnpm test` (4 files, 28 tests: new, a picture for every catalog food but Other as WebP data URLs, `get_food_pictures` view-only and capped at 40 a call, and the SSA lists ranked 1 to 1,000 by count), `pnpm build` and `pnpm test:host` (3) pass. The browser test now tracks two catalog foods at once and a custom one, checks the pictures load and what's been tried, likes a popular name into the shortlist with its rank, and checks the look light and dark (white or `#0c0a09`, Poppins and Inter loaded). In the strict host, the progress card's pictures come through the host, and the whole app renders dark with picture tiles, with no request leaving the frame. A throwaway process-mode Bloom in a scratch `APP_DATA_DIR`, installed at v0.1.2 and given fictional records, took `change --service process` to `168772b`: every step passed (rehearse in 1 s) and the records were all there. `scripts/oauth-check.mjs --approve` against it listed 28 tools and read and wrote as before. Screenshots before and after, in a browser light, dark and at 390 px and in the strict host dark as Ri shows it, were compared with the hosted app's own pages (its static build, served locally). `~/.local/share/bloom` was never touched, and no launchd agent was written.
