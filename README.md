# Job Search Assistant

A personal web app for managing a job search: find jobs, analyze them against your CV,
tailor your CV, build portfolio projects, and track applications.

**Free by design.** No paid APIs. AI steps use a copy-paste workflow with your normal
Claude chat (claude.ai). All data is stored locally in your browser (IndexedDB).

## Screenshots

Shown with a made-up test CV.

| Dashboard (dark) | My CV (light) | Mobile menu |
|---|---|---|
| ![Dashboard](docs/screenshots/dash-dark.png) | ![My CV](docs/screenshots/cv-light.png) | ![Mobile menu](docs/screenshots/mobile-menu.png) |

## Status

| Phase | Feature | Status |
|---|---|---|
| 1 | Dashboard, CV upload & parsing, confirmed skills, theme, backup/restore | ✅ Done |
| 2 | Job search (LinkedIn links, JobTech API) & job capture (paste + Chrome extension) | ✅ Done |
| 3 | AI job analysis & CV gap analysis (free copy-paste mode) | ✅ Done |
| 4 | CV optimization, match scores, PDF/DOCX export | Done |
| 5 | Portfolio project generator | Done |
| 6 | GitHub integration (approve every commit) | Done |
| 7 | Application tracker & final review | Planned |
| 8 | Testing & Vercel deployment | Planned |

## Chrome extension

See [`extension/README.md`](extension/README.md) to install it (free, no Chrome Web Store).

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Scripts

- `npm run dev`: development server
- `npm run build`: production build
- `npm test`: unit tests (Vitest)
- `npm run typecheck`: TypeScript check
- `npm run lint`: ESLint

## Privacy

- Your CV is parsed inside the browser (pdf.js / mammoth) and never sent to a server.
- Data lives only in this browser on this device. Use **Settings → Download backup**
  regularly; the backup file contains your CV, so keep it private.
- GitHub: use a fine-grained token limited to your portfolio repositories with only
  "Contents: Read and write". The token goes from your browser straight to
  api.github.com, is kept only for the browser tab (unless you tick "Remember"),
  and is never included in backups. Every push needs your review and approval;
  the app never deletes files on GitHub and never force-pushes.
- A Content Security Policy only lets the page connect to this app and api.github.com.

## Tech

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Dexie (IndexedDB) ·
pdf.js · mammoth · Zod · Vitest
