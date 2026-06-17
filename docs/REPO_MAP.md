# REPO_MAP.md

> Maintained by the repo-orient skill. Incremental refresh only — update
> the lines for touched modules, do not regenerate the whole file.
> Keep under 150 lines.

## Modules
- [path/] — [responsibility, one line]

## Where features live
- [Vertical-slice convention, e.g. src/features/<name>/ holds api+ui+tests]

## Entry points
- [Routes / jobs / CLI]

## Do not edit
- [Generated, vendored, migration history, etc.]

## Commands
- Build: [npm run build]
- Lint:  [npm run lint]
- Test:  [npm test]

## Deploy
- Env var names: [NAME, NAME — names only, never values]
- Platform steps: [ordered]
- Migration ordering: [before/after deploy]
- Likely failure points: [...]
