// ==UserScript==
// @name         # Neopets Grumpy and Wise Kings
// @namespace    local-advisor-fork
// @version      1.0
// @description  Adds a Randomize button to the Grumpy Old King and the Wise Old King, and a Fill Avatar Joke button to the Grumpy one. They fill in the dropdowns; telling the king is still your click.
// @author       Austin Ryder
// @contributor  Legacy Grumpy Old King Joke Button by dainosawr; the one-button Peophin joke is that script's idea, rewritten here for the current page
// @match        *://www.neopets.com/medieval/grumpyking.phtml*
// @match        *://www.neopets.com/medieval/wiseking.phtml*
// @grant        none
// @license      MIT
// @downloadURL  https://raw.githubusercontent.com/peach300/neopets-optimization/main/Neopets%20Grumpy%20and%20Wise%20Kings.user.js
// @updateURL    https://raw.githubusercontent.com/peach300/neopets-optimization/main/Neopets%20Grumpy%20and%20Wise%20Kings.user.js
// ==/UserScript==

// WHY
//
// Both kings want a sentence built out of dropdowns, eighteen of them on
// Skarl's page and seven on Hagan's, and neither king reads it. Jellyneo's
// guides to both say the score is random whatever you pick, so the only reason
// to choose with any care is the one sentence that is worth an avatar.
//
// dainosawr's script did that sentence in one click and stopped working. It
// posted straight to /medieval/grumpyking2.phtml and replaced the whole page
// with the reply. The page now posts to /np-templates/ajax/grumpyking.php and
// gets JSON back. Rather than chase the address, this fills in the page's own
// form and leaves the sending to the page, so the next move of the address is
// the page's problem and not this script's.
//
// The avatar is Blumaroo Court Jester: tell Skarl "What do you do if *blank*
// fierce Peophins *blank* has eaten too much *blank* tin of olives?" and have
// him laugh hysterically. The answer can be anything (The Daily Neopets and
// Jellyneo agree), so the answer half is randomized. Hagan's own avatar wants
// an A+ for any words at all, which is why his page has no second button.
//
// Both pages already remember the last thing you picked, in localStorage, and
// put it back on the next visit. What these buttons fill in is remembered the
// same way, so the avatar joke is still there for the second try of the day.
//
// SCOPE
//
// Fills dropdowns. It never submits, so the repo's ground rule - a script may
// change what you see, never what you do - is not in question: each joke is
// still one press of the king's own button.

(function () {
  "use strict";

  // Set this to true once you have the Blumaroo Court Jester avatar, and the
  // Fill Avatar Joke button goes away. An update from GitHub replaces the whole
  // file, this line included, so it needs setting again after one.
  const HAVE_COURT_JESTER_AVATAR = false;

  // The question half only. "" is the page's own value for *Leave blank*; its
  // "Select part N" placeholder is "none", which is a different thing.
  const AVATAR_QUESTION = {
    qp1: "What",
    qp2: "do",
    qp3: "you do if",
    qp4: "",
    qp5: "fierce",
    qp6: "Peophins",
    qp7: "",
    qp8: "has eaten too much",
    qp9: "",
    qp10: "tin of olives",
  };

  // The form is the gate. While a king is away from the throne the page has no
  // form, and then there is nothing to fill in and nothing is added.
  const grumpyForm = document.getElementById("process_grumpyking");
  const form = grumpyForm || document.getElementById("process_wiseking");
  const siteButtons = form?.querySelector(".button-grid2__2020");
  if (!siteButtons || document.getElementById("npkings-style")) return;

  const style = document.createElement("style");
  style.id = "npkings-style";
  style.textContent = `
    .npkings-btn { user-select: none !important; }
    /* The site's row is a two-column grid. Hagan gets one button, and alone in
       the left column it looked like something was missing beside it. */
    .npkings-btn.is-alone { grid-column: 1 / -1 !important; }
    #npkings-note {
      margin: 8px auto !important; text-align: center !important;
      font: 12px/1.45 "Museo Sans Rounded", "MuseoSansRounded500", Verdana, sans-serif !important;
      color: #7a2b2b !important;
    }
    #npkings-note[hidden] { display: none !important; }
  `;
  (document.head || document.documentElement).appendChild(style);

  const note = document.createElement("div");
  note.id = "npkings-note";
  note.setAttribute("role", "status");
  note.hidden = true;
  siteButtons.before(note);

  const hasOption = (select, value) => [...select.options].some((o) => o.value === value);

  function fill(select, value) {
    select.value = value;
    // The page's own onchange handler saves the pick and hides a blank one.
    select.dispatchEvent(new Event("change", { bubbles: true }));
    // It hides blanks but never brings one back, so a dropdown that was blank
    // last time would stay invisible with a real phrase in it.
    if (value !== "" && select.parentElement) select.parentElement.style.visibility = "visible";
  }

  // Real phrases only. Blanks are allowed by the page, but a full sentence is
  // the more entertaining one and the score does not care.
  function fillRandom(select) {
    const phrases = [...select.options].map((o) => o.value).filter((v) => v !== "" && v !== "none");
    if (phrases.length) fill(select, phrases[Math.floor(Math.random() * phrases.length)]);
  }

  function randomize() {
    note.hidden = true;
    form.querySelectorAll("select").forEach(fillRandom);
  }

  function fillAvatarJoke() {
    // Checked before anything is changed: half of this joke is just a joke, and
    // sending one would spend a try on something that cannot win the avatar.
    const missing = Object.entries(AVATAR_QUESTION).filter(([id, value]) => {
      const select = form.querySelector(`#${id}`);
      return !select || !hasOption(select, value);
    });
    if (missing.length) {
      const words = missing.map(([id, value]) => `"${value || "*Leave blank*"}" (${id})`).join(", ");
      note.textContent = `The avatar joke can't be filled in: the page no longer offers ${words}.`;
      note.hidden = false;
      return;
    }
    note.hidden = true;
    form.querySelectorAll("select").forEach((select) => {
      if (select.id in AVATAR_QUESTION) fill(select, AVATAR_QUESTION[select.id]);
      else fillRandom(select);
    });
  }

  // The site's own button classes, so these match their neighbours exactly and
  // follow the theme. A div rather than a <button>, for a reason: Daily Timers
  // takes a click on any <button> on a king's page as the day's visit, and
  // filling in a joke is not telling one. The site builds buttons out of divs
  // too. The tabindex and key handler give back what a div lacks.
  function makeButton(label, title, onPress) {
    const button = document.createElement("div");
    button.className = "npkings-btn button-default__2020 button-yellow__2020";
    button.setAttribute("role", "button");
    button.tabIndex = 0;
    button.textContent = label;
    button.title = title;
    button.addEventListener("click", onPress);
    button.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault(); // Space would scroll the page
      onPress();
    });
    return button;
  }

  const buttons = [
    makeButton("Randomize", "Pick a random phrase in every dropdown. Does not send it.", randomize),
  ];
  if (grumpyForm && !HAVE_COURT_JESTER_AVATAR) {
    buttons.push(
      makeButton(
        "Fill Avatar Joke",
        "Fill in the Blumaroo Court Jester joke, with a random answer. Does not send it.",
        fillAvatarJoke,
      ),
    );
  }
  if (buttons.length === 1) buttons[0].classList.add("is-alone");
  // Above the king's own buttons: fill in first, then tell.
  siteButtons.prepend(...buttons);
})();
