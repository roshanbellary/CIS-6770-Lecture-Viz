# Lecture 8 — Monotonicity testing (CIS 6770 final project)

**The lecture is the web page:** open `index.html` in a browser. No build step. Part I follows
Chapter 8 of the course notes section by section (§8.1–8.4.4), with the statements and proofs typeset in KaTeX; Part II is the lab.
Fonts and KaTeX load from a CDN.
←/→ move between sections, Space runs the section's action. See [The web page](#the-web-page) below.


## Experiment: is gemma3:4b's hiring classifier monotone?
Cube = `DEFAULT_CUBE` from the course's `classifier_oracle.py` (Weeks 8–10), n = 11, all 2048 points queried.

| | base | no "strong applicant pool" |
|---|---|---|
| hire rate | 0.583 | 0.697 |
| margin-band rate / min Yes+No mass | 0.005 / 1.000 | 0.006 / 1.000 |
| exact ε(f) (max matching in violation graph) | **0.0552** (113 pts) | **0.0430** (88 pts) |
| Σδᵢ (GGLRS repair bound) | 0.195 | 0.142 |
| Pr[random edge violated] vs ε/n | 0.0178 vs 0.0050 | 0.0129 vs 0.0039 |
| queries for 2/3 rejection: edge / pair / ε/n guarantee | 123 / 269 / 439 | 170 / 441 / 563 |

Findings: referral is anti-monotone only under the scarcity framing; team lead and certifications
are penalized for already-strong applicants (overqualification), mostly when there is no portfolio.
See `experiments/results/witnesses_*.md` for concrete violating prompt pairs.

## Reproduce
```
python3 -m venv .venv && .venv/bin/pip install numpy scipy matplotlib requests   # arm64 python
OLLAMA_HOST=127.0.0.1:11435 arch -arm64 ollama serve &     # native arm64 => Metal GPU (~0.4 s/query)
.venv/bin/python experiments/run_cube.py base nopool         # ~25 min, resumable
.venv/bin/python experiments/analyze.py base nopool
.venv/bin/python experiments/extras.py base; .venv/bin/python experiments/extras.py nopool
.venv/bin/python experiments/theory_figs.py
.venv/bin/python experiments/viz_extra.py base nopool        # sweep / portfolio figs, walk-down + chain numbers
.venv/bin/python experiments/make_numbers.py base nopool
.venv/bin/python experiments/export_web.py base nopool       # data.js for the web explainer
```
Note: the default `ollama serve` on this Mac was running under Rosetta (x86_64), so it was CPU-only at ~10 s/query.

## The web page

A single static page that works offline. There is no build step and no server.

### Open
Double-click `index.html`, or run `open index.html`. It works over `file://`.
These files must sit side by side: `index.html`, `page.css`, `page.js`, `figs.js`, `data.js`, `hero.js`.
Fonts load from Google Fonts. Without a network connection the page falls back to Georgia and Arial.

### Present
| key | action |
|---|---|
| → / PgDn | next section |
| ← / PgUp | previous section |
| Space | run the current section's main action: next labeling, start/pause tester, next sort step, replay animation, toggle threads… |

Animations start when a figure scrolls into view, and each one has a small "replay" button.
If the system asks for reduced motion (`prefers-reduced-motion`), the page shows every figure in its final state.

### Stills
- `index.html?still=threads`: only the threads figure. Screenshot at 1000×550 with scale 2 to get `slides/figs/web_threads.png`.
- `index.html?still=tester`: a seeded tester run (seed 2, caught at edge 46). Screenshot at 1000×640 with scale 2 to get `slides/figs/web_tester.png`.

```
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
  --force-device-scale-factor=2 --window-size=1000,550 --virtual-time-budget=4000 \
  --screenshot=web_threads.png "file://$PWD/index.html?still=threads"
```

### Data
`data.js` holds `window.CUBE = {base, nopool}`: P(Yes) for all 2048 prompts, the threshold f, the prompt template and the features.
Regenerate it with `python experiments/export_web.py base nopool`.
The page computes every number from it in the browser: ε by maximum matching, the sorting repair, chain fractions and tester statistics.
