// ==UserScript==
// @name         # Neopets Negg Cave Solver
// @namespace    local-advisor-fork
// @version      1.0
// @description  Puts a button on the Negg Cave that opens The Daily Neopets' solver beside the puzzle, with the page's source already pasted in. Reads and copies; it does not touch the cave's own controls.
// @author       Austin Ryder
// @contributor  Negg Cave Solver by @themagicteeth (Greasy Fork 431167); this is a restyled fork that opens the solver in a window beside the cave instead of in a tab
// @match        *://www.neopets.com/shenkuu/neggcave/*
// @match        *://neopets.com/shenkuu/neggcave/*
// @match        *://thedailyneopets.com/articles/negg-solver/*
// @match        *://www.thedailyneopets.com/articles/negg-solver/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_openInTab
// @license      MIT
// @downloadURL  https://raw.githubusercontent.com/peach300/neopets-optimization/main/Neopets%20Negg%20Cave%20Solver.user.js
// @updateURL    https://raw.githubusercontent.com/peach300/neopets-optimization/main/Neopets%20Negg%20Cave%20Solver.user.js
// ==/UserScript==

// WHY
//
// The Mysterious Negg Cave is a constraint puzzle: nine symbols on a grid,
// clues down the sides, one arrangement that fits. Working it out by hand is
// the activity, and The Daily Neopets publishes a solver that does it from the
// page's own HTML - you paste the source into a box and it prints the answer.
//
// @themagicteeth's script is the part nobody wants to do by hand: it copies the
// cave's source into storage and opens the solver with the box already filled.
// This fork changes one thing about it. The original opens the solver in a new
// tab, which means the puzzle and the answer are never on screen together, and
// reading an answer off one tab to enter it in another is where the mistakes
// come from. Here the solver opens as a window on the other half of the
// screen, so the grid and the solution are side by side and the answer can be
// entered while it is still in front of you.
//
// WHY A WINDOW AND NOT A TAB
//
// Two tabs cannot be seen at once, and nothing a script can do changes that.
// A window can be placed: window.open with left/top/width/height is honoured
// for a popup opened from a click, which this is. So the solver gets its own
// window on the far half of the screen, and GM_openInTab remains as the
// fallback for a browser or a blocker that refuses the popup - a tab is worse
// than side by side, and much better than nothing.
//
// The other half of the arrangement - the Neopets window taking the near half
// - is attempted and expected to fail. resizeTo and moveTo are ignored for a
// window the script did not open, which is every window you opened yourself,
// in every current browser. It is tried because it costs one line and works in
// some setups, and MOVE_THIS_WINDOW turns it off for anyone who would rather
// place their own windows. Nothing depends on it: the solver is placed against
// the screen, not against this window, so it lands on the far half whether or
// not this one moves out of the way.
//
// SCOPE
//
// Display and clipboard work only. The button copies the page's source and
// opens a page with it; it does not read the puzzle, solve it, or touch the
// cave's own controls, and the answer is still yours to enter. The repo's
// ground rule - a script may change what you see, never what you do - is not
// in question here.
//
// One thing worth knowing about the copy: the source of a logged-in Neopets
// page carries your username, your pets and your Neopoint balance in its
// header markup, and the solver's box is on thedailyneopets.com. Pasting it
// there is how that solver has always worked, and this script does no more
// than fill the box the site asks you to fill - but it is going to a third
// party, and that is worth knowing rather than finding out.

(function () {
  "use strict";

  const TAG = "[negg-solver]";
  const SOLVER_URL = "https://thedailyneopets.com/articles/negg-solver/";
  const SOURCE_KEY = "source";

  const CONFIG = {
    // Try to pull this window over to the near half of the screen as the
    // solver opens. Nearly always ignored by the browser (see the header);
    // false stops it trying.
    MOVE_THIS_WINDOW: true,
    // Which half the solver gets. The solver's output is narrow and tall,
    // which suits either side; "right" leaves the Neopets window where most
    // people keep it.
    SOLVER_SIDE: "right",
    // Nothing narrower than this is worth opening - below it the solver's own
    // layout wraps and the point of having both on screen is lost.
    MIN_WIDTH: 620,
  };

  // ------------------------------------------------------------------ the geometry

  // The usable screen, which is not the same as the screen: availLeft and
  // availTop are where it starts once the dock, taskbar or menu bar has taken
  // its share, and on a second monitor they are not zero. Both are missing in
  // some browsers, hence the fallbacks.
  function usableScreen() {
    const left = Number.isFinite(screen.availLeft) ? screen.availLeft : 0;
    const top = Number.isFinite(screen.availTop) ? screen.availTop : 0;
    return {
      left,
      top,
      width: screen.availWidth || screen.width || 1280,
      height: screen.availHeight || screen.height || 800,
    };
  }

  function halves() {
    const s = usableScreen();
    const width = Math.max(CONFIG.MIN_WIDTH, Math.floor(s.width / 2));
    const far = CONFIG.SOLVER_SIDE === "left"
      ? { left: s.left, top: s.top, width, height: s.height }
      : { left: s.left + (s.width - width), top: s.top, width, height: s.height };
    const near = CONFIG.SOLVER_SIDE === "left"
      ? { left: s.left + width, top: s.top, width: s.width - width, height: s.height }
      : { left: s.left, top: s.top, width: s.width - width, height: s.height };
    return { far, near };
  }

  function openBeside(url) {
    const { far, near } = halves();
    // "popup=yes" is what asks for a window rather than a tab in a current
    // browser; the old noopener/noreferrer-adjacent feature names are kept
    // alongside it because some builds still read those instead.
    const features = [
      "popup=yes",
      `width=${far.width}`,
      `height=${far.height}`,
      `left=${far.left}`,
      `top=${far.top}`,
      "resizable=yes",
      "scrollbars=yes",
    ].join(",");

    let win = null;
    try {
      win = window.open(url, "neggsolver", features);
    } catch (err) {
      console.warn(`${TAG} window.open refused`, err);
    }

    if (!win) {
      // Blocked, or a browser that will not do windows. A tab is the
      // original's behaviour and is still better than nothing.
      console.info(`${TAG} no window - falling back to a tab`);
      if (typeof GM_openInTab === "function") GM_openInTab(url);
      else window.open(url, "_blank");
      return;
    }

    try {
      win.focus();
    } catch {
      /* a window that refuses focus is still a window */
    }

    if (!CONFIG.MOVE_THIS_WINDOW) return;
    try {
      window.moveTo(near.left, near.top);
      window.resizeTo(near.width, near.height);
    } catch {
      /* expected: see the header */
    }
  }

  // ------------------------------------------------------------------ the button

  // The site's own yellow button, so it reads as part of the page rather than
  // as the browser's default control the original used. Declaration for
  // declaration from template.css's .button-default__2020 + .button-yellow__2020
  // - the four-layer inset shadow is the bevel, and dropping a layer makes it
  // look flat and nearly right, which is worse than looking different.
  const CSS = `
    @font-face {
      font-family: "NCS Cafeteria"; font-display: swap;
      src: url("https://images.neopets.com/js/fonts/cafeteria-black.ttf") format("truetype");
    }
    #ncs-btn {
      display: inline-block !important; margin: 10px 0 !important;
      padding: 3px 14px 7px !important; cursor: pointer !important;
      position: relative !important; overflow: hidden !important;
      outline: none !important; text-align: center !important;
      font: 11pt/1.1 "NCS Cafeteria", "Cafeteria", "Arial Bold", sans-serif !important;
      white-space: nowrap !important; color: #363636 !important;
      background: linear-gradient(#f6e250, #ebb233) !important;
      border: #fff solid 1px !important; border-radius: 15px !important;
      box-shadow: inset 0 0 0 1px rgba(246,226,80,1),
                  inset 0 -3px 2px 3px rgba(196,124,25,1),
                  inset 0 2px 0 1px rgba(253,249,220,1),
                  0 0 0 2px rgba(0,0,0,1) !important;
    }
    #ncs-btn:hover, #ncs-btn:focus {
      background: linear-gradient(#ffff54, #ffd328) !important;
      box-shadow: inset 0 0 0 1px rgba(255,255,84,1),
                  inset 0 -3px 2px 3px rgba(234,143,9,1),
                  inset 0 2px 0 1px rgba(255,255,243,1),
                  0 0 0 2px rgba(0,0,0,1) !important;
    }
    #ncs-btn:active {
      background: linear-gradient(#ebb233, #f6e250) !important;
      box-shadow: inset 0 0 0 1px rgba(235,178,51,1),
                  inset 0 -1px 2px 3px rgba(196,124,25,1),
                  inset 0 2px 0 1px rgba(253,249,220,1),
                  0 0 0 2px rgba(0,0,0,1) !important;
    }
    #ncs-wrap { text-align: center !important; }
  `;

  function injectStyle() {
    if (document.getElementById("ncs-style")) return;
    const style = document.createElement("style");
    style.id = "ncs-style";
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  // Where the original put it: after the cave's own hidden "wrong date" popup,
  // which sits just under the puzzle. If that element ever goes away the
  // button should still appear, so the content column and then the body are
  // tried in turn - a button in the wrong place beats no button at all.
  function anchor() {
    return (
      document.getElementById("mnc_popup_generic_wrongdate") ||
      document.querySelector("#neggcave") ||
      document.querySelector(".content") ||
      document.getElementById("content") ||
      document.body
    );
  }

  function addButton() {
    if (document.getElementById("ncs-btn")) return;
    injectStyle();

    const wrap = document.createElement("div");
    wrap.id = "ncs-wrap";

    const btn = document.createElement("button");
    btn.id = "ncs-btn";
    btn.type = "button";
    btn.textContent = "Solve it beside this";
    btn.title = "Opens The Daily Neopets' solver in a window on the "
      + `${CONFIG.SOLVER_SIDE} half of the screen, with this page's source already in it`;
    btn.addEventListener("click", () => openBeside(SOLVER_URL));

    wrap.appendChild(btn);
    const where = anchor();
    if (where === document.body) where.appendChild(wrap);
    else where.after(wrap);
  }

  // ------------------------------------------------------------------ the two pages

  function onCave() {
    // Stored on every load rather than on the click, as the original does:
    // whatever the page said when you looked at it is what the solver should
    // be given, and the click may come after the page's own scripts have been
    // at the DOM.
    try {
      if (typeof GM_setValue !== "function") throw new Error("GM_setValue is not granted");
      GM_setValue(SOURCE_KEY, document.documentElement.outerHTML);
    } catch (err) {
      console.warn(`${TAG} cannot store the page source`, err);
    }
    addButton();
  }

  function onSolver() {
    const box = document.getElementById("PageSourceBox");
    if (!box) {
      console.warn(`${TAG} no #PageSourceBox on the solver page - paste it yourself`);
      return;
    }
    // The two pages are different sites, so the manager's own store is the
    // only thing that can carry the source between them: localStorage is
    // per-origin and would hand the solver an empty box. A manager that did
    // not grant these says so here rather than throwing into the void.
    if (typeof GM_getValue !== "function") {
      console.warn(`${TAG} GM_getValue is not granted - paste the source yourself`);
      return;
    }
    const src = GM_getValue(SOURCE_KEY, "");
    if (!src) {
      console.info(`${TAG} nothing stored yet - open the Negg Cave first`);
      return;
    }
    box.value = src;
    // The site watches its own box, and a value set from script fires nothing
    // on its own.
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // By path rather than by host, as the original has it: the @match list
  // above is what decides which pages this runs on at all, so the only
  // question left here is which of the two it is.
  function start() {
    if (location.pathname.includes("negg-solver")) onSolver();
    else onCave();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
