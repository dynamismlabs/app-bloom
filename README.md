# Bloom

Baby names, first foods, daily rhythms and milestones.

Bloom is a small, private baby journal. It runs on your own computer as its own app with its own data, and any assistant can use it over MCP: Ri, Claude, ChatGPT. It's built with App Builder. What changed from the hosted Bloom and the November draft is in [docs/parity.md](docs/parity.md).

## What it does

- **Baby names**: a shortlist with each name's gender, origin, meaning and notes as you know them. Like (thumbs up), pass on or choose a name (the crown), see how the list stands, filter by status and search. **Popular names** lists the 1,000 names most given to girls and to boys born in the U.S. in 2024, to like or pass on from there, and each name on your list shows its rank. **Get name ideas** asks your own model, through Ri, for names that fit what you're looking for, your shortlist and your other children's names. Nothing is saved until you add one.
- **First foods**: a catalog of 385 foods by category, each with its picture, and any food of your own. **Track food** picks several foods at once, then records the meal's date and time and each food's amount, the reaction you saw (liked, neutral, disliked, allergy or sensitivity) and notes. Progress counts distinct foods against each child's goal, by a goal date or their first birthday. The catalog shows what each child has tried.
- **Daily logs**: sleep, nursing, feeding, diapers, pumping, medication, temperature, growth, potty and symptoms, with times and amounts.
- **Milestones**: a dated journal of firsts, with notes.
- **Child profiles**: name, birthday or due date, food goal and notes.

Bloom records what you tell it. It gives no medical, feeding or allergy advice.

It looks like the hosted Bloom: its logo, yellow on white or near black, Poppins headings over Inter. Inside an assistant it follows the host's light or dark theme, and in a browser your system's.

## In an assistant

Add `http://127.0.0.1:4794/mcp` as an MCP server. Each assistant connection gets Bloom's consent screen, where you choose which parts it may see (the name shortlist, and each child) and whether it may also make changes.

- Data tools: `list_children`, `list_baby_names`, `save_baby_name`, `search_foods`, `get_food_progress`, `list_daily_logs`, `save_daily_log` and the rest.
- Cards: `show_baby_names`, `show_bloom_journal` and `show_food_progress`.
- `open_bloom` opens the whole app, at a name, a child's journal or an entry when given its path. Names, children and entries are in the host's @ menu.
- Prompts: **Suggest baby names**, **First-foods check-in** and **Daily recap**.

Removing a child, a name or an entry is yours to do in Bloom's view: hosts that follow MCP Apps keep those tools from the model.

## Name ideas through Ri

In Bloom's Settings, under "Your accounts through Ri", connect Ri once and allow Bloom to use your model. Bloom asks for nothing else: it reads no mail or calendar.

## Run it

```sh
pnpm install --frozen-lockfile
pnpm preview
```

`pnpm preview` opens a fictional family in a disposable data folder. To run Bloom as your own service, commit, then:

```sh
pnpm exec app-builder serve --install
```

It checks the committed app in a separate copy and installs it as a background service on your Mac. Your data stays in `~/.local/share/bloom`. Change it later with `pnpm exec app-builder change`, check it with `pnpm exec app-builder status`, and back it up with `pnpm exec app-builder backup <folder>`.

## Develop

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm test:host
```

`pnpm test:host` runs Bloom in installed Chrome: its page, and its view inside the kit's strict MCP Apps test host. Use a disposable `APP_DATA_DIR` for anything you run by hand. AGENTS.md has the layout and the rules.

## License

MIT. Also in this repository:

- The food pictures and the logo are the hosted Bloom's own. The pictures were made for it with GPT-4o.
- The popular names are the U.S. Social Security Administration's national baby names data for 2024, which is public domain.
- Inter and Poppins are under the SIL Open Font License ([src/fonts](src/fonts)).
