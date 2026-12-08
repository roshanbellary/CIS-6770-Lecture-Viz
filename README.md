# Trust, but Verify — CIS 6770 lecture companions

One interactive page per week of CIS 6770 (property testing for LLMs, Fall 2026): the course notes for that week,
typeset in LaTeX style, with interactive figures. Open `index.html` for the list of weeks.

## Layout

```
index.html               the home page: every week, linked when its page exists
assets/
  css/editorial.css      shared typography (LaTeX-style notes, mastheads, captions)
  js/nav.js              shared "All lectures · ← Week N · Week N →" bar
week-03/                 Closeness testing
week-05/                 Rankings in LLM-as-a-judge
week-06/                 Testing for equivalence relations
week-08/                 Monotonicity testing
serve.bat                serves the site locally on http://localhost:8770/
```

Each `week-NN/` folder is self-contained: its page is `week-NN/index.html`, and its scripts, styles, data and lab
material live beside it (see that folder's README).

## View it

Double-click `index.html` (every page works over `file://`), or serve the folder:

```
python -m http.server 8770      # then open http://localhost:8770/
```

KaTeX and the web fonts load from a CDN.

## Add a week

1. Make `week-NN/index.html` (two-digit week number). Link the shared files with paths relative to it:
   ```html
   <link rel="stylesheet" href="../assets/css/editorial.css">
   …
   <script src="../assets/js/nav.js" data-week="N" defer></script>
   ```
2. In `index.html`, set that week's href in `PARTS` to `"week-NN/index.html"`.
3. Add the week to `LECTURES` in `assets/js/nav.js` so the previous/next links include it.
