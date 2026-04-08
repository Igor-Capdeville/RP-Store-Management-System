# Project Rules

## Git Workflow

After every significant structural or code change (new files, refactors, feature additions, configuration changes), create a git commit and push to the remote:

```bash
git add <files>
git commit -m "descriptive message"
git push origin <branch>
```

Do not batch unrelated changes into a single commit. Commit message should describe what changed and why.

## Documentation First

Always check the `docs/` folder before answering questions about project requirements, features, business rules, or architecture. Do not assume — read the docs first.
