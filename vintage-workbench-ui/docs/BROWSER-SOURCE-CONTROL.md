# Browser Source Control

Source Control in the activity bar compares the current workspace with a
dedicated folder on an existing GitHub branch. Connect by repository, branch
and folder. Public reads can work without credentials; use a fine-grained token
limited to the intended repository, with Contents read or write as needed.
The IDE keeps the token only in the current tab and never stores it on disk.

1. Open a change to review its line diff.
2. Stage the exact file revision. An edit you make afterward is a separate,
   unstaged change. A folder move is represented as additions and deletions.
3. Write a message and choose **Commit staged**. This prepares Git objects on
   GitHub but does not update the branch.
4. Choose **Push** to fast-forward only if the branch still has the expected
   parent. If it moved, nothing is force-pushed. Drop the unpushed commit to
   bring its changes back into the staging area.

Fetch checks the branch without replacing local work. Pull refuses unsaved
or staged local changes. From a new connection you can explicitly open the
GitHub copy; afterward a pull also requires a clean working tree. Remote files
outside the managed workspace are never implicitly deleted. A staged commit
updates the matching portable workspace metadata along with source files.

The Explorer supports source imports, files and folders, rename/move, duplicate,
delete, F2/Delete, and opening a file in the second editor group. A folder stores
its contained files, so **New folder** adds a starter include. Deleting a build
entry requires choosing another; rename/move does not rewrite include references.
The existing File sync dialog handles desktop folder import and export.

This is a scoped browser workflow, not a local Git clone. Staging and unpushed
commit state are tab-local; keep the tab open until pushed. There is no OAuth
broker, merge/rebase, pull request UI, or VS Code extensions/terminal. Workspaces
retain the portable file and source-size limits.

**Workspace Settings** is a separate change you can review and stage. It covers the build entry and project metadata; tracked paths are derived from staged file changes. For a first commit, stage Workspace Settings and the build entry if it does not already exist on the branch. If you remove the committed entry, stage the replacement entry selection in the same commit.
