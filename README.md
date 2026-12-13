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
| 7 | Application tracker & final review | Done |
| 8 | Testing & deployment | Done (deployed on Netlify) |
| + | One-click prepare: one prompt does analysis, CV and project ideas | Done |

## One-click prepare

When you save a job (pasted or from the Chrome extension), the app opens **Prepare application**:

1. Click **Copy prompt & open Claude**, paste in Claude and send.
2. Copy Claude's whole reply and paste it into the app. It starts by itself.

That single reply contains the job analysis, a CV rewritten for the job and portfolio
project ideas for your missing skills. The app then:

- checks every skill, number and employer against your original CV, confirmed skills and
  projects you have marked as built;
- removes unsupported skills and lines automatically and lists what it removed;
- stops for your review if something bigger looks invented (for example an unknown employer);
- saves the analysis, the optimized CV (PDF/DOCX) and the project ideas, and moves the job to
  *CV Optimized*.

Your original CV is never changed. On a project's page, **I've built this project** adds it to
future optimized CVs, only under *Projects*, never as work experience. Nothing is ever submitted
to an employer for you. The step-by-step flow is still available on each job's page.

## Chrome extension

See [`extension/README.md`](extension/README.md) to install it (free, no Chrome Web Store).

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy (free: Netlify or Vercel)

The app needs no environment variables, database or API keys. Everything is stored in
the visitor's browser.

1. Sign in at [vercel.com](https://vercel.com) with GitHub (the Hobby plan is free for personal use).
2. **Add New → Project**, import this repository, keep the detected Next.js settings, click **Deploy**.
3. Open the `https://<project>.vercel.app` URL. Data saved on `localhost` doesn't move
   automatically: use **Settings → Download backup** locally and restore it on the live site.
4. In the Chrome extension's settings, change the app URL to the live address.

On Netlify: **Add new site → Import an existing project**, pick this repository and keep the
detected Next.js settings.

Every push to `main` then redeploys automatically. Search engines are asked not to index the site.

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
