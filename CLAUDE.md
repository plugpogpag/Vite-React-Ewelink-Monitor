# CLAUDE.md

Project agent instructions live in [AGENTS.md](./AGENTS.md). Also enforced by [`.cursor/rules/dev-workflow.mdc`](./.cursor/rules/dev-workflow.mdc).

Summary:

1. **Before coding** — ponytail gate (full): YAGNI → shortest working diff. State the rung before editing.
2. **After coding (loop until done)** —
   1. `npm run lint` → `npm run build` → `npm test` (green)
   2. Review: `react-expert`, `vercel-react-best-practices`, `code-review`, `react-specialist`
   3. Fix Important/Critical → re-run lint + build + test → re-review
   4. Repeat step 3 until validate is green **and** review has no open Important/Critical
