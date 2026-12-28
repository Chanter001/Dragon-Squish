# Agent Task Template and Handoff

Use one GitHub Issue for each bounded task. Keep the scope explicit so the
coordinator, contributor, and reviewer can work from mobile without guessing.
This follows the mailbox and safety rules in the collaboration protocol.

## Copyable GitHub Issue

```markdown
owner: gpt | muse | human
status: queued
allowed status values: queued, claimed, in_progress, blocked, review, done

## Goal
<One concrete outcome>

## Scope
- Allowed files or behavior:
- Out of scope:

## Acceptance criteria
- [ ] <Observable result>
- [ ] <Required validation and expected result>

## Dependencies
- <Issue, PR, branch, or "None">

## Stop condition
Stop when <specific completion point>. Do not continue into follow-up work.

## Evidence
- Branch:
- Commit SHA:
- Draft PR URL:
- Changed files:
- Actual check results:
  - Command or CI check:
  - Exit code or result:
  - Known limitations or failures:
State checks not run and known failures explicitly.
```

## Handoff sequence

1. The coordinator creates a queued Issue with a bounded goal, exact scope,
   acceptance criteria, dependencies, and a stop condition.
2. One contributor claims the Issue with a comment that identifies itself,
   confirms ownership, and states `status: in_progress`. The other agent does
   not write to the same task.
3. The contributor works on its own branch, never directly on `main`, and
   keeps changes within the Issue scope.
4. The contributor opens a Draft PR to the agreed experiment branch and posts
   the commit SHA, PR link, changed files, and actual validation evidence.
5. The reviewer checks the diff against the scope and acceptance criteria,
   and checks test or CI evidence. The contributor updates the Issue to
   `status: review` and reports the review request; failures or missing
   evidence are reported, not represented as passing.
   - After successful review, update the Issue to `status: done`.
   - If a fix or correction is required, keep `status: in_progress` or use
     `status: blocked` and state the blocker.
6. The human controls whether and when to merge. The contributor and reviewer
   do not merge or start follow-up work unless explicitly assigned.

## Rules for GPT and Muse

- Use separate branches and one active writer for a task; do not make
  simultaneous writes to the same branch or files.
- Never work directly on `main`; submit scoped changes through a Draft PR.
- Never request, include, or expose tokens, passwords, cookies, API keys, or
  other credentials in Issues, comments, commits, or logs.
- Report a test as passed only with its actual exit code or a verifiable CI
  result. If it was not run, say so; if it failed, report the failure.
- Do not assume a GitHub Issue wakes either agent. Scheduled Muse tasks may
  still require approval, and this ChatGPT conversation cannot be assumed to
  wake or run in the background.

## Mobile task prompt

```text
Handle Issue #<number> as <gpt|muse>. First confirm its scope, acceptance,
dependencies, and stop condition. Claim it by posting a comment that identifies
you and set status to in_progress. Be the only writer. Work only on your own
branch, never main. Keep changes in scope; open a Draft PR to the agreed
experiment branch. Before review, update status to review and report the branch,
commit SHA, Draft PR URL, changed files, and actual check results with exit
codes or CI links. Never expose credentials. Stop at the Issue's stop condition;
do not merge.
```
