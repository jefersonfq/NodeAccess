# Lifecycle and Gates

## States

| State | Owner | Exit gate |
|---|---|---|
| `draft` | Planner | Context and initial plan recorded |
| `planned` | Planner/human | Scope, acceptance, tests, risks, rollback approved |
| `ready-for-development` | Orchestrator | Correct branch/worktree and baseline recorded |
| `in-development` | Implementer | Planned implementation and local applicable checks complete |
| `ready-for-tests` | Orchestrator | Diff/plan alignment reviewed |
| `tests-failed` | Validator | Return to development with evidence |
| `tests-passed` | Validator | Latest candidate SHA passed applicable gates |
| `ready-for-review` | Git/PR role | Commits, PR, plan, and artifacts conform |
| `in-homologation` | Human/reviewers | Functional approval and required checks on latest SHA |
| `approved` | Orchestrator | Merge authorized by repository policy |
| `merged` | Git/PR role | Merge SHA and PR recorded |
| `closed` | Orchestrator | Final outcome, residual risks, follow-ups, cleanup recorded |
| `blocked` | Any gate | Missing authority, environment, decision, or external state identified |

Never skip a state silently. For small documentation-only changes, combine compatible gates but record why tests/states are not applicable.

## User-facing delivery states

Lifecycle states describe engineering gates. Always report these simpler delivery states as well:

| State | Meaning | Minimum evidence |
|---|---|---|
| `LOCAL_WIP` | The topic worktree has uncommitted changes | `git status --short` |
| `COMMITTED` | The topic branch has commits beyond its base | Local branch SHA |
| `PUSHED` | The remote topic branch matches the local SHA | Local and remote topic SHAs |
| `PR_OPEN` | A pull request exists for the topic branch | PR URL/API result; otherwise `Manual` |
| `MERGED` | The topic SHA is contained in the remote default branch | Ancestry check and merge SHA/PR |
| `MASTER_SYNCED` | The local default branch matches the remote default branch after merge | Local and remote default SHAs |

Never collapse these into a single “published” or “complete” status. A pushed branch without a PR or merge is not visible in the default branch.

## Scope classification

- `IN_PLAN`: implement.
- `NECESSARY_CORRECTION`: implement only when required for the planned outcome; document reason, impact, and tests.
- `RELATED_IMPROVEMENT`: propose a new plan/issue; do not implement automatically.
- `OUT_OF_SCOPE`: leave untouched and record only when useful.

If a necessary correction materially changes risk, architecture, schedule, authorization, or acceptance, return the plan to `draft` and reapprove.

## Resume audit

When resuming, inspect current branch, base/head, worktree, plan state, uncommitted/staged changes, open PR/checks, last tested SHA, and unresolved findings. Do not trust status text that conflicts with Git/CI evidence.

## Workspace and worktree isolation

Follow the [development guide](../../../../docs/fluxo-worktrees.html). Inspect Git status, branch, HEAD and the worktree registry first. Resume the existing worktree for the Change ID. For new work use a dedicated branch and a direct child of the configured worktree root, even for sequential changes. Never put a worktree in `.tmp`.

On the NodeAccess WSL installation, use this example only after checking that the ID, path and branch are free and the requested base is current.

```bash
git -C /home/jeferson/projects/NodeAccess worktree list --porcelain
git -C /home/jeferson/projects/NodeAccess worktree add -b feature/NA-0123-20260803-session-recording /home/jeferson/projects/NodeAccess-worktrees/NA-0123 origin/master
```

On another installation, resolve its configured root and confirm backup coverage. Give the user the actual directory to open in VS Code or Codex. Verify the working directory, runtime, ports and shared services before testing. The WSL launcher bin/dev starts in NodeAccess-current.

Integrate selected topics in a separate release candidate. Keep NodeAccess-current unchanged until human homologation and authorized merge. Preserve all local work before updating it. Verify the resulting HEAD and status. Deployment requires separate authority.

## Merge and closure

Never merge based only on local success. Verify required GitHub checks/reviews apply to the current head SHA. Record human homologation separately from technical validation.

After merge, document PR, merge SHA, deployment/release relationship when applicable, actual before/after, residual risks, follow-ups, and whether the topic branch can be deleted.

Immediately synchronize local `master` after the remote merge and verify that it tracks `origin/master`. Do not close delivery while `MERGED` or `MASTER_SYNCED` is pending. If the user abandons the topic, record that outcome and retain the branch/worktree until cleanup is explicitly authorized.

Before retiring a worktree, verify merged content (including squash changes), uncommitted and ignored files, active processes, shared paths and links. Verify a restored backup and synchronization. With explicit cleanup authorization, use `git worktree remove` from another checkout without force. Preserve original untracked files until merged copies and checksums have been verified. Retain branches and stashes unless separately authorized. Verify the registry and the next backup after cleanup.
