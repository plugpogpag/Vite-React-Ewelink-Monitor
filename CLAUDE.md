# CLAUDE.md

Project agent instructions live in [AGENTS.md](./AGENTS.md). Also enforced by [`.cursor/rules/dev-workflow.mdc`](./.cursor/rules/dev-workflow.mdc).

Summary:

1. **Before coding** — ponytail gate (full): YAGNI → shortest working diff. State the rung before editing.
2. **After coding (loop until done)** —
   1. `npm run lint` → `npm run build` → `npm test` (green)
   2. Test every affected flow in real Edge before reporting done (AGENTS.md → "Test in real Edge")
   3. Review: `react-expert`, `vercel-react-best-practices`, `code-review`, `react-specialist`
   4. Fix Important/Critical → re-run lint + build + test + Edge → re-review
   5. Repeat step 4 until validate is green, the Edge test passes **and** review has no open Important/Critical
3. **Version bump** — when a task changes what users see or get, run `npm run bump <patch|minor|major> "หัวข้อ" "ข้อ 1" ...` without being asked (rules in AGENTS.md → "Version bump").
