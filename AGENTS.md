# AGENTS.md — Vite React eWeLink Monitor

Guidance for AI agents working in this repository.

## Pre-dev gate: Ponytail

**Every coding task** (feature, fix, refactor, UI) must pass the **ponytail gate** before edits:

1. Load / follow the **ponytail** skill at intensity **full** (unless the user chose lite/ultra).
2. Understand the problem and the code path end-to-end first.
3. Climb the lazy ladder; stop at the first rung that works:
   - YAGNI → reuse in repo → stdlib/native → existing deps → one line → minimum code
4. State in one line what you will do and what you are skipping, then implement.

Say `stop ponytail` or `normal mode` to disable for the session.

## Post-task: validate ↔ review until done

**When a coding task is finished**, loop until clean — do not stop after one pass:

### 1. Validate (required)

```bash
npm run lint
npm run build
npm test
```

Fix failures and re-run until green. Also run `npm run typecheck` when types/logic changed.

### 2. Test in real Edge (required)

Every feature, fix or UI change must be used in the real extension in Edge **before it is reported as done**. Green unit tests do not replace this.

```bash
npm run build
PW_CHANNEL=msedge node scripts/pw/launch.mjs   # keep running; separate profile in .pw-profile
node scripts/pw/run.mjs <step.mjs>             # drives that window
```

- Reload the extension after a build, then do what the user would do, with real data where possible.
- Test **every flow the change reaches**, not only the page that was edited. A change under `src/billing/` also needs a real run of "ดึงหน่วย + คำนวณรอบนี้".
- Check the numbers against a separate calculation and look at a screenshot.
- Back up any `chrome.storage.local` data the test changes and restore it afterwards.
- Never flip a real switch without asking: it turns power on or off in the user's home.
- If sign-in is needed, open the login page and let the user sign in.
- Report what was tested in Edge and the result. If any part could not be tested, the task is **not done**: say which part and why.

### 3. Review squad (required)

Prefer subagents / skills:

| Lens | Purpose |
|------|---------|
| `react-expert` | React 19 client, hooks, Query, types, a11y (Vite CRX — ignore Next/RSC) |
| `vercel-react-best-practices` | Client bundle/rerender/fetch rules for the diff — not Next server/RSC waterfalls |
| `code-review` | Standards + Spec vs the user request (separate axes) |
| `react-specialist` | Fit with existing popup/options/billing patterns |

- No open PR / no `.git` → review the local diff or touched files; do not invent a GitHub comment.
- Surface Important/Critical only.

### 4. Loop (required)

After review, if you fixed anything or findings remain:

1. Apply Important/Critical fixes (or ask before skipping).
2. Re-run **lint** + **build** + **test** until green, then repeat the Edge test.
3. Re-run the review squad on the new diff.
4. Repeat until validate is green, the Edge test passes **and** review has no open Important/Critical issues.

Also enforced via [`.cursor/rules/dev-workflow.mdc`](./.cursor/rules/dev-workflow.mdc) (`alwaysApply: true`).

## Version bump (required, without being asked)

When a task changes what users see or get (feature, fix, UI, bill results), run this once before the final validate:

```bash
npm run bump <patch|minor|major> "หัวข้อรุ่น" "สิ่งที่เปลี่ยนข้อ 1" "ข้อ 2"
```

- `patch` = fixes only · `minor` = something new · `major` = existing setups stop working.
- Write Thai highlights from the user's point of view; list only what the diff really does.
- While the version is not in `main` yet, the script adds the highlights to that release instead of bumping again, so run it for every task.
- Skip it for tests, docs, tooling and refactors. Do not edit version numbers by hand.
- Tell the user the resulting version. Committing still needs their request.

## Project notes

- Chrome extension: Vite + React 19 + Ant Design + TanStack Query + Chart.js
- Prefer Thai for user-facing UI copy
- Keep diffs small; match existing theme tokens under `src/theme/`
- Do not commit or push unless explicitly requested
