# Shuleni

A lean approach to school systems. **Shuleni** is a teaching and learning visibility layer for Kenya's CBC: it shows a school owner where each learner is, how teaching is landing in each class, and where to act, within days of a lesson rather than at exam time.

> **Status:** clickable prototype with **sample data** (fictional school, teachers and learners). Nothing is sent to a server.

## The loop

1. **Standard:** the CBC taxonomy (learning area → strand → sub-strand) and the term's scheme of work are data.
2. **Measure early:** after a lesson, the teacher runs a 3–5 item check on their phone, or taps a rubric level (EE / ME / AE / BE) per learner.
3. **See:** the owner gets coverage against the scheme, results by class and teacher, and a learner × sub-strand view.
4. **Act:** learners with repeated gaps are flagged → an action is logged (re-teach, peer support, specialist content, parent follow-up) → a follow-up check shows whether it worked.

## Screens

| Route | Who | What |
|---|---|---|
| `#/` | Owner / head teacher | KPIs, weekly heatmap by class, coverage grid, trend, interventions, learners to intervene with |
| `#/class/<classId>/<area>` | Owner | Learner × sub-strand matrix: "where each learner is" |
| `#/teacher` | Teacher (phone) | Log a lesson → post-lesson check → who needs support; follow-up checks |
| `#/interventions` | Owner | Every action with before/after levels |
| `#/about` | Anyone | Rules and thresholds, reset sample data |

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/pages.yml`, once Pages is enabled (Settings → Pages → Source: GitHub Actions).

## Design decisions

- **Static, free to host, mobile-first.** React + Vite + TypeScript with no paid services. The demo stores data in the browser (`localStorage`), and untouched sample data refreshes each week so the demo always reads "week 8".
- **Vendor-neutral data model** (`src/data/types.ts`): school → class → teacher → learner, with results normalised to a rubric level and tagged to a sub-strand. Any assessment tool's output can feed it, and a multi-school roll-up needs no schema change.
- **Store is the only persistence seam** (`src/data/store.ts`). To move to a backend, replace that module with API calls; the views and metrics stay as they are.
- **Analytics are pure functions** (`src/lib/metrics.ts`), so the same code can run server-side or over imported data.
- **Support, not surveillance.** Classes are labelled by class and learning area first and teacher second, and the flags say "support suggested" along with the reason.

## Rules (settings to agree with the school)

| Rule | Default |
|---|---|
| Class "on track" | ≥ 65% of learners at ME or above |
| Support suggested | < 55% ME+ over 3 weeks, **or** ≥ 20% behind scheme, **or** checks after < 70% of lessons |
| Learner flagged | AE/BE on 2 of the class's last 3 checks, with at least one BE |
| Score → level (5 items) | 5 = EE, 4 = ME, 2–3 = AE, 0–1 = BE |

## Caveats

- **Curriculum data is a draft.** Strands and sub-strands follow the shape of the KICD Upper Primary designs with a sample 10-week scheme. Verify them against the designs and schemes the pilot school uses (`src/data/cbc.ts`).
- There's no authentication yet: the teacher app uses a demo picker.
- Before real learner data goes in: hosting and consent under the Kenya Data Protection Act (2019).

See [`docs/PRODUCT.md`](docs/PRODUCT.md) for the problem, hypothesis, scope and open questions.
