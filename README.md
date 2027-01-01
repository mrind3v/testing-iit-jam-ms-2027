# IIT JAM MS 2027 Trainer — Testing of Hypotheses

Interactive CBT-style exam practice web app covering **Section 10 — Testing of Hypotheses** of the official **IIT JAM Mathematical Statistics (MS) 2027** syllabus.

- **Live App:** https://mrind3v.github.io/testing-iit-jam-ms-2027/
- **Repository:** https://github.com/mrind3v/testing-iit-jam-ms-2027

## Features
- **48 high-yield `[PYQ-Style]` problems** (`15 MCQ · 13 MSQ · 20 NAT`; `8 Core [1m] · 20 Exam-Standard [2m] · 20 Trap-Heavy [2m]`) across **18 patterns (`P01`–`P18`)** and **5 modules (`A`–`E`)** — pruned to eliminate redundant drills while keeping 100% Section 10 coverage (strictly IIT JAM MS 2027; no non-Normal LRTs, no Wilks/Wald/Score/SPRT, no Cauchy MLR, no ANOVA/GoF, no Section 11 nonparametric tests, no Bayesian tests).
- **Bundled KaTeX rendering** for statements (including discrete PMF pipe tables and bullet lists), options, micro-solutions, `"Spot It Fast"` cues, and trap notes.
- **Authentic MCQ / MSQ / NAT grading engine** with JAM-style negative-marking toggle (`-1/3` for 1-mark MCQ, `-2/3` for 2-mark MCQ; `0` for MSQ/NAT), strict set equality on MSQ, and rounding/tolerance windows on NAT.
- **Practice filters & search** (module, pattern, format, difficulty, status, hybrid/twist toggle, keyword search) + status question palette + keyboard shortcuts (`1–4` options, `P`/`←` prev, `N`/`→` next, `Enter` submit, `S` solution toggle, `F` flag/save).
- **Timed Mock Mode** — includes a **Full-Length Test covering all 48 questions** (recommended **90 min / 1h 30m** derived from the `86.0 min` target-time sum), **24-Q Half-Set Sprint**, **16-Q Quick Drill**, **single-module sprint**, and **Weak-Pattern Recovery Sprint**, with pause/resume, `localStorage` session persistence, and completed mock history.
- **Analytics & Weak-Pattern Queue** across modules `A`–`E` and all 18 patterns `P01`–`P18`.
- **Solution & Revision Drawer** with exact answer key, fast exam-hall micro-solution, `"Spot It Fast"` cue, common mistake warning, and **persistent Mistake Log** (`localStorage` + JSON/CSV export).
- **Multi-unit-ready schema** (`src/data/registry.ts` + `src/data/units/`).
- **Responsive light/dark UI** for desktop and tablet.

## Local Development

```bash
pnpm install
pnpm validate:data
pnpm dev
```

Production build:

```bash
pnpm build
pnpm preview
```

Re-extract `src/data/problems.json` verbatim from the parent markdown source:

```bash
pnpm extract:data
pnpm validate:data
```

## Adding Another JAM MS 2027 Unit
1. Place the new unit dataset JSON (matching `UnitDataset` in `src/types/trainer.ts`) into `src/data/units/<unit-slug>.json`.
2. Import it in `src/data/registry.ts` and append it to the `UNITS` array.
3. Run `pnpm build` — the unit switcher in the header activates automatically with zero component changes.

## Deploy to GitHub Pages

```bash
pnpm deploy
```
