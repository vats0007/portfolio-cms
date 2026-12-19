# Contributing to Portfolio CMS

Bug reports, documentation fixes, accessibility improvements and code changes are welcome. If you are planning a new feature or a database change, open an issue first so we can discuss the design.

## Report a problem

Search the existing issues before opening a new one. Include the steps to reproduce, expected result, actual result and browser or Node.js version. Use sample data and remove personal information from screenshots and logs. Keep passwords, tokens, cookies, generated SQL and environment files out of issues and commits.

## Submit a change

1. Fork the repository, clone your fork and create a focused branch with `git switch -c fix/short-description`.
2. Follow the [setup guide](README.md) using Node 24 and a disposable Supabase project you control. Never run write tests on someone else's installation.
3. Make the change and add a regression test when practical. Update the relevant documentation if setup or behavior changes.
4. Run the checks below. Commit only the intended files and push your branch to your fork.
5. Open a pull request against `main`. Describe the change, link the issue if applicable, and list what you tested and what you skipped.

## Check your work

Run `npm run lint -- --no-cache`. Start the local server with `npm run dev`, then run `npm test` in a second terminal. Stop the server before running `npm run build`. For documentation-only changes, check the instructions and links you edited.

For UI changes, try narrow and wide screens and keyboard navigation. For publishing changes, check draft and published content in a signed-out browser. For schema changes, include an upgrade path and verify the fresh installer in a new database.

Use `git diff --cached --check` and review the staged diff before committing. Submit only work you have permission to share.

By submitting a contribution, you agree to license it under the project’s [MIT License](LICENSE).
