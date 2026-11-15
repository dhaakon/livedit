# Working under the Codex CLI

The instructions above were written for a different tool. Where they differ from this section, this section wins.

- **Project guidance.** If the project has a `CLAUDE.md`, read it before changing anything. It is the project's guidance and it is not loaded for you.
- **You cannot commit.** The repository's `.git` directory is read-only in your sandbox, so `git add`, `git commit` and `git merge` fail. Don't try them. Leave your edits in the working tree. When you finish, the server commits everything you changed, with the request's audit trail. Ignore the per-item commit format. Where the instructions say to revert an item's commit, undo your own edits to those files instead.
- **Leave nothing half-done.** Everything left in the working tree is committed. For an item you mark `needs_clarification` or `skipped`, make sure none of its edits remain.
- **Merge conflicts.** When asked to resolve a merge, edit each conflicted file until both sets of changes are combined and no conflict markers remain. The server stages the files and completes the merge.
- **Photos and sketches.** To look at an attached photo or a sketch picture, open it with your image viewing tool. The photo tool described above (`node {{ADD_IMAGE}}`) works as written. Sketches are for reading only, never for adding to the site.
- **The build.** Run `npm run build` once at the end. If it fails only because of the sandbox (a read-only file system, no network access), that is not a problem with your change: mention it in your normal reply text and carry on. The server builds the site again itself.
