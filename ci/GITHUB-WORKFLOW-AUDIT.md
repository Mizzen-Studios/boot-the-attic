# GitHub development audit, 2026-11-07

Repository: private `Mizzen-Studios/second-life-retro-workbench`.
Read-only GitHub connector audit and signed-in browser inspection found:

- `main`: `b6ef6b5a61be9966cbbf8540f5756c7900bbac56`, old four-target recovery.
- Current product branch: `recovery/dos-c64-rebuilt-20261107`,
  `6dd39c427f4c1960d4d4d234ec97a2bf91b83c9e`.
- Its exact root tree is `1da52503e6505cff7d28e739ad0933c88cdd732e`, matching
  local `c23791e0d81c6a794cbd5f5cfb68a3779112f834` (4,516 tracked files).
- That remote commit is a new connector-created snapshot commit with remote
  parent `11ecf22e9403d8731f73eb7d7215ed8c2e648900`. It is **not** local c23791e
  and does not preserve all intermediate local reconstruction commits. Earlier
  snapshots describe their mappings; some older mapped merges have multiple
  remote parents. This is real Git history with reconstructed snapshot ancestry,
  not recovery of the missing original local history.
- The recursive current-product tree has no `.github` workflows. Repository
  Actions run listing returned zero runs, and open PR listing returned none.
  The branches inspected were unprotected. No branch protection was configured.
- The connector does not expose organization billing/usage or a budget-setting
  operation. Its workflow-list endpoint was outside its allowed fetch routes.
  Browser visits to organization billing summary and profile settings returned
  GitHub 404 pages. This does not establish plan, available minutes, allowance,
  storage usage or a hard spending stop. Those facts remain **unverified**.
- No billing settings, permissions, credentials, hosted workflows, scheduled jobs,
  deployment, repository visibility or release state were changed by this work.

## Concrete next steps

1. Commit and verify small development changes on the current-product ancestry.
2. Run the clean-commit local gate; attach the scoped result to a draft PR.
3. Keep using connector commits with exact tree and SHA mappings while native
   authenticated Git transport is unavailable. Do not claim a local-only origin
   is a GitHub remote or that a backup mapping preserves exact commit objects.
4. Verify Actions allowance plus an enforced no-overage stop with an authorized
   organization billing view. Only then consider moving the reviewed template to
   `.github/workflows/offline-review.yml`, checking host prerequisites and doing
   one bounded run. If any part is unknown, leave it dormant.
5. Decide separately how and when to integrate the current product into `main`.
   Do not rewrite, force-push, change defaults or mark historical CI green.

These observations are a dated audit, not a guarantee that account settings or
branch heads will remain unchanged. The local runner is automated validation;
the dormant template is prepared hosted automation, not a completed hosted run.

## Main consolidation update, 2026-11-07

The owner subsequently requested direct development on `main`, without mandatory
branches or PRs, and merging all existing work. That supersedes steps 1, 2 and 5
above as workflow instructions; the preceding observations remain a dated record.

PRs #1 and #2 are now merged. Main commit
`3bcd048f6bd97b84f55ff387468aea4bf75fd0d3` preserves old main and PR #2 ancestry
with exact previously tested tree `0896b7e1bed73ba0c6c5938e70aa323716dcd57f`.
The obsolete fidelity/mobile branch histories were then integrated while keeping
that tree, because later approved layout and rendering work superseded them.
The unique banked-cartridge, runtime-availability and toolchain work is now
semantically integrated with the current product, retaining later safety changes
and exact corresponding toolchain sources. The 65-head inventory and individual
resolutions are recorded in `main-branch-inventory.json`. The integrated final
tree must pass the serial configured-host gate before publication.

No review approval, branch deletion, force push, security-setting change, hosted
Actions activation or public release is part of consolidation. Hosted Actions
cost prerequisites above still apply. Use `CONTRIBUTING.md` for current practice.
