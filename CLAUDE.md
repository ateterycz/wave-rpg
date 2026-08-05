# Wave RPG — project conventions

See `CONTEXT.md` for the domain glossary (use its canonical terms in code and copy) and `docs/adr/` for recorded decisions.

## UI conventions

- **Buttons that sit near each other in the same control menu must share size, shape, and color.** Differentiate by label, not by styling. (Style variants like `.big` are for buttons standing alone or in different sections.)
- All game tuning numbers live in `public/js/config.js` — never inline them in gameplay modules.

## Commands

- `npm start` — run the server (binds loopback; override with `HOSTS`/`PORT` env vars)
- `npm test` — full suite (API, game logic, headless gameplay simulation)

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature-slug>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

Default canonical labels, used as `Status:` lines in issue files (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
