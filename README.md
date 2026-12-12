# Eric's Project Tracker

A desktop app for Windows that tracks my projects: progress rings, checklists and roadmaps, a progress log, statuses, themes and a profile picture.

**Download:** get the latest `Erics-Project-Tracker-Setup-x.y.z.exe` from [Releases](../../releases/latest). After it's installed, the app updates itself.

Your projects are stored only on your own PC (`%APPDATA%\Eric's Project Tracker\data.json`). Nothing personal is in this repository.

## Development

```bash
npm install
npm start
```

## Releasing a new version

1. Bump `version` in `package.json`.
2. Commit, then tag and push: `git tag v3.0.1 && git push origin main --tags`
3. GitHub Actions builds the Windows installer and publishes the release. Installed apps pick it up automatically.
