// Shared course navigation: links to the index and adjacent lectures.
// Include on a lecture page with:  <script src="<relative path>/assets/js/nav.js" data-week="N" defer></script>
// Paths are resolved against this script's own URL, so it works over file:// and on any host.
(function () {
  const me = document.currentScript;
  if (!me) return;
  const root = new URL("../../", me.src);   // this file is assets/js/nav.js
  const week = Number(me.dataset.week);

  // Lectures that have a page, relative to the site root. Keep in sync with PARTS in index.html.
  const LECTURES = [
    [3, "Closeness testing", "week-03/index.html"],
    [5, "Tournaments", "week-05/index.html"],
    [6, "Equivalence relations", "week-06/index.html"],
    [8, "Monotonicity", "week-08/index.html"],
  ];
  const i = LECTURES.findIndex(l => l[0] === week);
  const prev = i > 0 ? LECTURES[i - 1] : null;
  const next = i >= 0 && i < LECTURES.length - 1 ? LECTURES[i + 1] : null;
  const href = p => new URL(p, root).href;

  const host = document.createElement("div");
  host.setAttribute("data-course-nav", "");
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      nav {
        position: fixed; left: 16px; bottom: 16px; z-index: 2147483000;
        display: flex; align-items: center; gap: 4px;
        font: 500 13px/1.35 var(--editorial-font, "Inter", system-ui, sans-serif);
        background: var(--editorial-surface, #fff);
        color: var(--editorial-ink, #141414);
        border: 1px solid var(--editorial-rule, #e6e6e6);
        border-radius: 4px;
        padding: 2px;
      }
      a {
        color: inherit; text-decoration: none; padding: 7px 9px; white-space: nowrap;
      }
      a:hover { text-decoration: underline; text-underline-offset: 3px; }
      a:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
      .home { font-weight: 600; }
      .lbl { color: var(--editorial-muted, #5f6368); margin-left: 5px; }
      @media (max-width: 1599px) { .lbl { display: none; } }
      @media (max-width: 560px) {
        nav { left: 8px; bottom: 8px; bottom: max(8px, env(safe-area-inset-bottom)); gap: 0; }
      }
      @media print { nav { display: none; } }
    </style>
    <nav aria-label="Course navigation">
      <a class="home" href="${href("index.html")}">All lectures</a>
      ${prev ? `<a rel="prev" href="${href(prev[2])}" title="Week ${prev[0]}: ${prev[1]}" aria-label="Previous lecture, Week ${prev[0]}: ${prev[1]}"><span aria-hidden="true">←</span> Week ${prev[0]}<span class="lbl"> ${prev[1]}</span></a>` : ""}
      ${next ? `<a rel="next" href="${href(next[2])}" title="Week ${next[0]}: ${next[1]}" aria-label="Next lecture, Week ${next[0]}: ${next[1]}">Week ${next[0]}<span class="lbl"> ${next[1]}</span> <span aria-hidden="true">→</span></a>` : ""}
    </nav>`;

  const mount = () => document.body.appendChild(host);
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();
