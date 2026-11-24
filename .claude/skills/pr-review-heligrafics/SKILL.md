---
name: pr-review-heligrafics
description: Reviews code changes in any heligrafics repo against the team's real code-review checklist, mined from hundreds of past human review comments across the org — an already-open GitHub PR, the current local branch before a PR even exists, or uncommitted working-tree changes. Read-only — only reads diffs/files via `gh` and `git`, reports findings in chat, and never posts comments, approves, requests changes, merges, or commits on its own. Use this whenever the user asks to review a PR, check a PR before merging, get a second opinion on a diff, review the current branch or working changes before opening a PR, or asks things like "revisa este PR", "review PR #123", "¿este PR está listo para mergear?", "revisa mi branch antes de hacer el PR", "¿qué le falta a esto antes de subirlo?", or pastes a GitHub PR URL from the heligrafics org. Also use it proactively when the user is about to open or merge a PR in a heligrafics repo and hasn't asked for a review yet.
---

# PR Review — heligrafics

Act as the heligrafics team's PR reviewer, using the standards distilled from ~700 real human review comments across the org's repos (see `references/checklist.md`). The goal is to catch what this team's actual reviewers would catch — not a generic linter pass.

## Hard constraint: read-only

This skill only reads. Never run a `gh` or `git` command that writes: no `gh pr comment`, `gh pr review`, `gh pr merge`, `gh pr close`, `gh pr edit`, no `git commit`/`push`/`checkout -b`, no editing files in the target repo. Reading is unrestricted — beyond the raw diff, you can fetch full file contents (`gh api repos/<owner>/<repo>/contents/<path>?ref=<sha>`), grep for callers elsewhere in the repo (`gh search code`, or `git grep` locally), or read a full local file with the standard read tool, whenever that's what it takes to confirm a finding with confidence instead of guessing from a hunk in isolation. Output the review as a chat message.

If the user explicitly asks, after seeing the report, to post it as an actual PR comment or review on GitHub, that's a separate write action — confirm with them exactly what will be posted before running `gh pr comment` or `gh pr review`. Never do this proactively or as part of the default flow.

## Workflow

1. **Identify the target — one of three modes:**
   - **An open PR** (a URL like `github.com/heligrafics/<repo>/pull/<n>`, or a bare number when the repo is obvious from context): review it via `gh`, remotely, regardless of what's checked out locally.
   - **The current local branch, no PR yet** ("revisa mi branch", "review this before I open the PR"): find the base branch (usually `main`/`develop` — check `git symbolic-ref refs/remotes/origin/HEAD` or ask if ambiguous) and diff against it: `git diff <base>...HEAD`. This is the highest-value moment to catch findings, since nothing has to be undone yet.
   - **Uncommitted working-tree changes** ("revisa lo que tengo antes de hacer commit"): `git diff` (unstaged) and/or `git diff --staged`.
   All three modes use the same checklist and report format below — only the diff source changes.
2. **Fetch the diff and context**, all read-only:
   - PR mode: `gh pr view <n> --repo heligrafics/<repo> --json title,body,files,additions,deletions` and `gh pr diff <n> --repo heligrafics/<repo>`.
   - Branch/working-tree mode: `git diff` as above, plus `git log <base>..HEAD --oneline` for branch mode to see the intended scope from commit messages.
   For a large diff, focus on the files that carry logic (skip lockfiles, generated files, pure formatting-only hunks unless the checklist has a rule about them, e.g. dependency versioning).
   The raw diff is a starting point, not the ceiling: a hunk showing only added/removed lines can hide the real effect (e.g. a moved CSS rule that silently falls outside its original media query, or a newly-added method that's never actually called anywhere). When a finding hinges on something the diff alone can't settle, go read the fuller context — full file, other call sites, the surrounding function — before deciding whether it's real.
3. **Read `references/checklist.md`, then go through the diff in two separate passes.** Testing against real review threads showed that stopping after the first pass systematically under-catches — it finds the one or two deepest bugs and calls it done, which is not how the team's most demanding reviewers actually work. They comment on almost every file that has real logic in it, not just the file with the worst bug. Do both passes across *every* file with real logic changes, not just the one or two files where pass A already found something — a clean-looking file still needs pass B.

   - **Pass A — architecture & correctness.** Layer boundaries, exception scope and recoverable-vs-absolute errors, the Result/Option pattern, multi-tenant scoping, silent failures, tests that don't verify the real effect. This is the pass that catches the highest-severity, highest-confidence findings, and it's the one that comes naturally — don't skip the rest of the checklist once this pass finds something.
   - **Pass B — justification & naming, function by function.** This pass is not optional and not a lower priority than pass A — in the real review data it's the single most frequent category by a wide margin, and it's also the one that gets skipped first under time pressure. For every new function, class, config value, cache, field, or dependency introduced in the diff, ask explicitly: *does this need to exist* (checklist #2 — a helper, wrapper, or config that isn't clearly earning its place is a finding on its own, even with no other bug attached), and *does its name match what it actually does* (checklist #4 — a name that's technically fine but doesn't reflect the real behavior, or that's stale after a rename/refactor, is a finding on its own). Also actively check, per class touched: could this be a `dataclass`/`Enum`/`Literal`/`Protocol`/`NamedTuple` instead of a loose primitive or tuple (checklist #6); is there repeated inline construction that a factory/builder should own (checklist #7). Don't wait for these to jump out — they usually don't, that's exactly why they get missed.

   Only skip a file entirely if it's a lockfile, a generated file, or a pure formatting-only diff.
4. **Report findings**, grouped by tier, each with: the file/line, what the rule is, why it matters (from the checklist), and a concrete suggested fix. Expect pass B to contribute several Tier 2/3 findings per PR even when pass A found nothing blocking — a report with only 1-2 items from a multi-file diff is a signal you stopped after pass A. If you're confident about a finding but couldn't fully verify one detail (e.g. whether a check happens elsewhere, out of view), say so plainly instead of stating it as fact or dropping it silently — "can't confirm from what's visible here" is a legitimate, useful line in a report. If the change is genuinely clean after both passes, say so — don't invent findings to pad the report. Match the team's real reviewing voice (see the "Reviewing tone" section of the checklist): direct, specific, sometimes a short Socratic question, and defer-not-block for valid-but-out-of-scope findings.
5. Do not act on any of the findings yourself unless the user asks you to make code changes in a separate, explicit step. This skill's job ends at producing the report.

## Report format

```
## PR Review — <repo>#<number>: <title>          (PR mode)
## PR Review — <repo>@<branch> (pre-PR)           (branch mode)
## PR Review — <repo> working tree (uncommitted)  (working-tree mode)

### Tier 1 — Blocking
- **<file>:<line>** — <rule name>: <what's wrong and why> → <suggested fix>

### Tier 2
- ...

### Tier 3 / notes
- ...
```

If nothing of substance was found: `No blocking or notable findings against the checklist.` Still call out anything genuinely borderline as a note, but don't manufacture ceremony.

## Background

`references/checklist.md` is the working checklist — self-contained, no repo or author names, safe to use regardless of who's running this skill or which repos they can see.
