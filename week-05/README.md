# Week 5 — Rankings in LLM-as-a-judge

The lecture companion for Chapter 5 of the course notes, in the same format as
the other weeks: the notes typeset in LaTeX style (KaTeX), with six interactive
figures placed beside the ideas they illustrate. The figures use real
`gemma3:4b` answers on 30 cities ("Which city would you prefer to live in?",
asked in both orders and debiased by log-odds), or a noisy ranking that flips
each answer with a chosen probability.

| Figure | Where in the notes | What it shows |
|---|---|---|
| 5.1 | §5.1, after Definition 5.1.1 | The tournament: each query reveals one arrow (winner → loser). Cycles are shaded red; the cities are placed so each cycle's three cities sit together. |
| 5.2 | §5.2, the ε-close definition | The cities lined up by the best ranking π found; red arcs are the answers to flip. ε = red / 435. |
| 5.3 | after the proof of Lemma 5.2.2 | The triangle tester on the graph, with a live chart of Lemma 5.2.2: each clean triangle lowers how common cycles can be, ln(1/δ)/t, down to ε² at t = 231. |
| 5.4 | after the algorithm in the proof of Lemma 5.2.3 | The careful-pivot quicksort inside the scattered graph: each group picks a pivot, winners move left of its line, losers right; then the cities line up into π. Click a red arc to see its cycle. |
| 5.5 | after the Markov step (Claim 5.2.4) | For a group W: in-degree vs. cycles through each city, with the excluded bands A, B and the Markov cap; the valid pivots and the one used. |
| 5.6 | after the proof of Claim 5.2.5 | Steps through the wrong pairs of π; each is a cycle through the pivot that split it, so \|P(π)\| ≤ Σ\_u \|C(v\_u, W\_u)\|. |

Each figure has its own judge switch (gemma3:4b / noisy ranking with a flip
slider).

## Keys

Keys go to the figure under the pointer, or to the figure you last clicked
while it is on screen. Otherwise Space and the arrows scroll the notes as usual.

| Figure | Keys |
|---|---|
| 5.1 | `Space` ask a pair · `A` ask all · `C` / `Shift+C` step through cycles · `Esc` show all · `R` reset |
| 5.3 | `T` or `Space` one triangle · `Shift+T` 25 more · `A` run to t = 231 · `C` cycles · `R` reset |
| 5.4 | `→` / `Space` step · `←` back · `P` play · `R` reset · `Esc` clear the selected pair |
| 5.5 | `←` / `→` change the group W |
| 5.6 | `→` / `Space` next wrong pair · `←` previous |

Deep links (for presenting or testing):
`?ask=40` or `?ask=all`, `?tri=60`, `?spot=2`, `?qs=5`, `?sel`, `?wrong=2`,
`?judge=sim&noise=0.1`.

## Files

- `index.html` — the notes and the figure placeholders (`<figure class="w5-fig" data-fig="...">`).
- `viz/w5.js` — the figures: the judge model, the scattered layout, the tester, the quicksort, the charts.
- `viz/w5.css` — the figure style (scoped to `.w5-*`); the notes use the site-wide `../assets/css/editorial.css`.
- `data.js` — the judge's verdicts, written by `lab/collect_verdicts.py`.
- `lab/` — the data collection: `collect_verdicts.py` and the raw answers it saved (`verdicts.json`, `verdicts_cache.json`).
- `report/` — the write-up section for the class paper: `week-05.tex` (to `\input` in the main paper), `week-5-visualizations.tex` (standalone preview; build with `pdflatex week-5-visualizations.tex`), its PDF, and the screenshots in `figures/`.
- To serve the whole site locally, run `serve.bat` at the repo root (double-clicking
  `index.html` also works; KaTeX and fonts load from a CDN).

## Data

`lab/collect_verdicts.py` asks a local Ollama model about every pair in both orders
and writes `data.js`. Asked in one order only, gemma3:4b nearly always picks the
first-listed city (200 of 4060 triangles cyclic); combining both orders' log-odds
leaves 8 cycles.
