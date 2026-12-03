// ==UserScript==
// @name         # Neopets SDB Pricer
// @namespace    local-advisor-fork
// @version      2.0
// @description  Prices your Safety Deposit Box from itemdb and restyles its table in the site's own fonts: a market price on every row, a total for the page, and a button that walks the whole SDB page by page and totals it. It reads and prices; it moves nothing.
// @author       Austin Ryder
// @contributor  Safety Deposit Box Pricer by itemdb (itemdb.com.br, v2.1.2); this is a restyled, self-contained fork that adds the whole-box re-scan
// @match        *://www.neopets.com/safetydeposit.phtml*
// @match        *://neopets.com/safetydeposit.phtml*
// @grant        GM_xmlhttpRequest
// @connect      itemdb.com.br
// @noframes
// @run-at       document-start
// @license      MIT
// @downloadURL  https://raw.githubusercontent.com/peach300/neopets-optimization/main/Neopets%20SDB%20Pricer.user.js
// @updateURL    https://raw.githubusercontent.com/peach300/neopets-optimization/main/Neopets%20SDB%20Pricer.user.js
// ==/UserScript==
//
// FORKED FROM
//
// "itemdb - Safety Deposit Box Pricer" v2.1.2 by itemdb (itemdb.com.br). The
// thing worth forking is itemdb itself: a community price database with an API
// that takes a list of item ids and hands back what each one is worth, which
// is the only part of a pricer nobody can write for themselves. Their wording
// for the awkward cases is kept too - No Trade, Buyable, caps for an NC item
// with no mall price, ??? for an item with no price yet, the inflation warning
// and the ETS/HTS flag - because those are their database's distinctions and
// paraphrasing them would be inventing confidence.
//
// WHAT THIS FORK CHANGES
//
//   - The SDB's own table is restyled to the house style from the rest of
//     this folder (see .claude/skills/neopets-panel-style): the site's two
//     fonts, the #2367B5 header row, hairline separators, tabular figures in
//     every column holding a number. The controls sit in a full-width bar
//     above the table rather than in a panel in the corner - the thing being
//     looked at here is the table, and the prices belong in its rows. Only
//     type, colour and alignment are touched; the layout is the page's.
//   - It is self-contained. The original pulls itemdb's script-utils.js in
//     with @require, which is a third-party file running at document-start
//     that can change under you between one page load and the next. The three
//     things it was used for - a fetch watcher, an XHR watcher and a table of
//     friendly messages for an HTTP status - are a hundred lines, they are
//     here, and the watcher here keeps the one thing theirs throws away: the
//     request's own url and body. That is what the re-scan walks. See FEED.
//   - No jQuery. The page has one, but a sandboxed userscript reaching for the
//     page's globals is a thing that works until a manager tightens up.
//   - It does not run on itemdb.com.br. The original matches their site too,
//     where it announces its version on the window so the site can tell you
//     the script is installed. A fork has no business answering to that - the
//     version it would be announcing is not theirs - so the match is dropped,
//     and itemdb's site will offer you their script as though you had none.
//   - Prices are kept. Every reading is cached in localStorage against the
//     item id, so a page you have seen before prices itself before the network
//     answers, and the whole SDB has a total even on a page showing thirty
//     items of it.
//   - And the re-scan, which is the point of the fork.
//
// THE RE-SCAN
//
// The SDB is paged, the page you are on is the only one priced, and the
// question anyone opening the SDB actually has - what is all of this worth -
// is the one question the original cannot answer. So there is a button that
// walks the SDB: every page in turn, item ids collected as they come, priced
// in chunks against itemdb, and a total for the lot.
//
// It waits a few seconds between pages, drawn from a range rather than fixed,
// the way the auto-wisher waits between wishes. Nothing about the SDB is rate
// limited as far as anyone has published, but a script that asks for sixty
// pages as fast as the socket allows is a script that looks like exactly what
// it is, and the walk is not in a hurry.
//
// FEED, and why the endpoint is not written down here
//
// The current SDB builds its table from its own request rather than from the
// HTML it was served, and the url, the shape and the name of the page
// parameter are TNT's to change on any Tuesday. None of them are in this file.
// Instead the watcher that notices the item data also keeps the request that
// carried it, and the walk replays that request with the page number moved:
// whatever the page asks for its own items, this asks for the next page of.
// The page knob is found by name - page, pg, p, offset, start, skip - in the
// query string or in the JSON body, and whichever one the page itself sent is
// also what says whether the count starts at 0 or at 1.
//
// Two things follow. A page parameter nobody recognises means the server hands
// back the same page again, so the walk fingerprints every page it reads and
// stops the moment a page repeats - an unknown knob ends the scan rather than
// looping it. And an SDB served as plain HTML, which is what it was until
// recently and may be again, has no feed to replay: that case falls back to
// fetching safetydeposit.phtml?offset=N and reading the ids out of the markup,
// where quantities are a guess and the panel says so.
//
// WHAT THE REAL SDB TURNED OUT TO BE
//
// The watcher found it on the first load, which is the whole point of doing it
// this way, and what it found is written here as a record rather than as
// something the code depends on. The SDB is a Vue app; its table comes from
// POST /np-templates/ajax/safetydeposit/get-items.php with a JSON body
// carrying page, per_page, search, category, sort, the rarity range,
// view_filter and the page's _ref_ck token, and it answers with
// data.items plus a data.pagination holding total_items, total_qty and
// total_pages. The page knob is "page", counting from 1 - found by name, as
// described above, with no part of that url or body spelled out in the walk.
//
// Three things follow from having seen it.
//
// The walk asks for bigger pages. The body carries per_page, the page's own
// dropdown offers up to 150, and the server keeps its own allow-list - so the
// walk sets it to 150 and an SDB that is 103 pages of thirty becomes 21.
// A server that refuses the size just sends its own, and the stride is taken
// from what comes back rather than from what was asked for.
//
// It stops when the SDB says it has. total_pages is read from the reply, so
// the walk ends on the last page instead of on a page that repeats.
//
// And the walk inherits the NP/NC tab, because view_filter is part of the
// request being replayed. The panel says which pool a figure covers rather
// than calling one pool's total the whole SDB.
//
// RUNNING IT BESIDE itemdb's OWN
//
// Don't. They do the same job on the same rows: both would price every line
// and both would want the header's total, and the ids here are prefixed so
// that the two cannot quietly overwrite each other's figure while they do it.
// Turn itemdb's off in Tampermonkey and use one or the other.
//
// SCOPE, and the ground rule
//
// The README's rule is that a script may change what you see, never what you
// do. This one stays on the right side of it. It reads pages of your own
// SDB - pages you could open yourself, in the order you would open them -
// and it prices them. It fills in no form, moves no item, removes no
// item, and spends nothing. Nothing in the game changes because this ran.
//
// What it does do is make requests you did not make by hand, so it carries the
// same bounds as the scripts here that act:
//
//   - It starts stopped. The walk is a button, every time, and it is not
//     remembered across page loads.
//   - Stop is live for the whole walk and is never hidden while a page is
//     pending. Stopping keeps what was read so far.
//   - A few seconds between pages, drawn from a range, with the wait drawn as
//     a draining bar.
//   - Hard caps on pages and on items, so an SDB that will not stop turning
//     the page cannot turn this into a loop.
//
// WHAT LEAVES THE BROWSER
//
// Item ids, to itemdb's API, which is what a pricer is. No username, no pet,
// no balance, nothing about the account: the request is a list of numbers and
// the word "pricer". The page you are on is a logged-in Neopets page and this
// script sends none of it anywhere.

(function () {
  "use strict";

  const TAG = "[sdb-pricer]";

  const CONFIG = {
    // The wait between pages of a walk, seconds, drawn from this range. Two
    // to six is the auto-wisher's range and it is the right scale here for the
    // same reason: long enough that the walk is not a burst, short enough that
    // a sixty-page SDB is minutes rather than an afternoon.
    PAGE_MIN_SECONDS: 2,
    PAGE_MAX_SECONDS: 6,
    // Ask for this many items a page while walking, where the request has a
    // page size in it to change. 150 is the largest the SDB's own dropdown
    // offers, and the server keeps an allow-list of its own, so a size it
    // dislikes simply comes back as whatever it would rather send. A real SDB
    // of three thousand items is 21 pages at this size and 103 at thirty,
    // which is the difference between a minute and seven.
    WALK_PER_PAGE: 150,
    // How many pages a walk will read before it stops on its own. A walk
    // normally ends because the SDB said how many pages it has, or because a
    // page came back short; this is the backstop for a page parameter that
    // does nothing. 200 rather than 60: an SDB of several thousand items paged
    // in thirties is past a hundred pages on its own.
    MAX_PAGES: 200,
    // And the same guard counted in items.
    MAX_ITEMS: 30000,
    // Item ids per request to itemdb. Their API takes a list; 300 keeps a full
    // SDB to four requests without sending a URL-length-sized body.
    CHUNK: 300,
    // How many cached prices to keep. A full SDB is thousands of distinct
    // items, so this is several of them and still under a megabyte
    // against a 5 MB store.
    CACHE_MAX: 20000,
  };

  const API_MANY = "https://itemdb.com.br/api/v2/items/many";
  const ITEMDB = "https://itemdb.com.br";
  // itemdb's own tracking parameter, kept so links from this script are
  // recognisable as script traffic at their end, marked as the fork so their
  // numbers for their own script stay their own.
  const UTM = "?utm_content=sdbPricer-fork";

  const PRICE_KEY = "np_sdb_prices";
  const SCAN_KEY = "np_sdb_scan";

  const intl = new Intl.NumberFormat();

  // ------------------------------------------------------------------ the store

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.warn(`${TAG} cannot read ${key}`, err);
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      // A full store is not a reason to stop pricing: the cache is a
      // convenience and everything in it can be fetched again.
      console.warn(`${TAG} cannot write ${key}`, err);
      return false;
    }
  }

  // ------------------------------------------------------------- the price cache

  // What is kept per item, which is not the whole record itemdb sends. Their
  // item objects carry comments, categories, colours and images that nothing
  // here reads, and a thousand of those is a megabyte of store for no gain.
  // The fields below are exactly the ones the price cell is built from, so a
  // cached row renders identically to a fresh one.
  function trim(item) {
    if (!item) return null;
    return {
      slug: item.slug || null,
      name: item.name || null,
      status: item.status || null,
      type: item.type || null,
      price: item.price
        ? { value: item.price.value ?? null, type: item.price.type || null, flags: item.price.flags || null }
        : null,
      ncValue: item.ncValue ? { range: item.ncValue.range || null } : null,
      saleStatus: item.saleStatus ? { status: item.saleStatus.status || null } : null,
      flags: item.flags || null,
      at: Date.now(),
    };
  }

  const cache = readJSON(PRICE_KEY, null) || { items: {} };
  if (!cache.items || typeof cache.items !== "object") cache.items = {};

  function cached(id) {
    return cache.items[String(id)] || null;
  }

  function cachePut(id, item) {
    const rec = trim(item);
    if (!rec) return;
    cache.items[String(id)] = rec;
  }

  // Oldest readings go first when the cache is over its cap. Oldest rather
  // than least used: a price nobody has refreshed in months is the one most
  // likely to be wrong, which makes it both the least valuable and the most
  // misleading thing in there.
  function cacheSave() {
    const ids = Object.keys(cache.items);
    if (ids.length > CONFIG.CACHE_MAX) {
      ids
        .sort((a, b) => (cache.items[a].at || 0) - (cache.items[b].at || 0))
        .slice(0, ids.length - CONFIG.CACHE_MAX)
        .forEach((id) => delete cache.items[id]);
    }
    writeJSON(PRICE_KEY, cache);
  }

  function lastScan() {
    const held = readJSON(SCAN_KEY, null);
    if (!held || !Number.isFinite(held.at) || held.at > Date.now()) return null;
    return held;
  }

  // ---------------------------------------------------------------- itemdb's API

  // The original's request, unchanged in shape: their API wants the intent,
  // the kind of key and the keys. "pricer" is how itemdb tells pricer traffic
  // from the rest, and sending something else would be lying to a service
  // doing us a favour.
  function fetchPrices(ids) {
    return new Promise((resolve, reject) => {
      if (!ids.length) {
        resolve({});
        return;
      }
      GM_xmlhttpRequest({
        method: "POST",
        url: API_MANY,
        headers: { "Content-Type": "application/json" },
        data: JSON.stringify({ intent: "pricer", type: "item_id", data: ids }),
        onerror: (res) => reject(apiError(res)),
        ontimeout: (res) => reject(apiError(res)),
        onload: (res) => {
          if (res.status !== 200) {
            reject(apiError(res));
            return;
          }
          try {
            resolve(JSON.parse(res.responseText) || {});
          } catch (err) {
            reject(new Error(`itemdb sent something that is not JSON (${err.message})`));
          }
        },
      });
    });
  }

  // The useful half of itemdb's own error table, which is the half that says
  // what to do about it. Theirs arrives by @require; this is the same mapping
  // written out, minus the troubleshooting link, which is on itemdb's site and
  // about itemdb's script rather than about this one.
  const API_SAYS = {
    0: "Could not reach itemdb. Check the connection and try again.",
    400: "itemdb refused the request as malformed.",
    401: "itemdb would not accept the request \u2014 see itemdb.com.br/tools/troubleshooting.",
    403: "itemdb would not allow the request.",
    404: "itemdb has no such endpoint any more \u2014 this script needs updating.",
    429: "itemdb is rate limiting. Wait a few minutes and try again.",
    500: "itemdb had a problem at its end. Try again in a moment.",
  };

  function apiError(res) {
    const status = res && typeof res.status === "number" ? res.status : 0;
    let said = API_SAYS[status];
    if (!said && status >= 500) said = API_SAYS[500];
    const err = new Error(said || `itemdb answered ${status}.`);
    err.status = status;
    // Retry-After, where it is sent, is the only number in a rate limit worth
    // repeating back.
    const headers = typeof res?.responseHeaders === "string" ? res.responseHeaders : "";
    const after = headers.match(/^retry-after:\s*(\d+)/im);
    if (after) err.retryAfter = Number(after[1]);
    return err;
  }

  // ------------------------------------------------------------- the page's table

  // The new SDB's own class names, taken from the original script, which is
  // the only place they are written down. Every one of them is read rather
  // than required: a missing table means no prices and no figure, not a
  // thrown error, because the alternative is a script that breaks the page it
  // is on the day TNT renames a div.
  const SEL = {
    table: ".sdb-table",
    imgWrap: ".sdb-item-img-wrap input",
    info: ".sdb-item-info",
    totals: ".sdb-header-totals",
    bar: ".sdb-header-bar",
  };

  function sdbRows() {
    const table = document.querySelector(SEL.table);
    if (!table) return [];
    // The first row is the header. Taken by position because that is what it
    // is - there is no thead on this table - and a header row has no item id,
    // so a miscount here costs nothing but a wasted look.
    return Array.from(table.querySelectorAll("tr")).slice(1);
  }

  // The item id lives in the id attribute of the checkbox in the image cell.
  function rowItemId(row) {
    const input = row.querySelector(SEL.imgWrap);
    const found = input?.id?.match(/\d+/);
    return found ? found[0] : null;
  }

  // How many of the item this row is. The feed says so outright and that is
  // what is used wherever a feed has been seen; this is for a page read out of
  // its own markup.
  //
  // The SDB prints the figure twice - as a bare number in the quantity cell,
  // and as "Qty: N" in the item cell for the narrow layout - and both are
  // read, in that order. The last resort is a cell whose whole text is a
  // number, which was the only rule here until the real page showed that the
  // quantity cell also holds a button: "1Remove 1" is not a number, and every
  // stack was being counted as one.
  function rowQtyFromMarkup(row) {
    const printed = row.querySelector(".sdb-qty-num");
    if (printed && /^\d{1,5}$/.test(printed.textContent.trim())) {
      return Number(printed.textContent.trim());
    }
    const narrow = row.querySelector(".sdb-item-qty-mobile");
    const said = narrow?.textContent.match(/(\d{1,5})/);
    if (said) return Number(said[1]);
    for (const cell of Array.from(row.querySelectorAll("td")).reverse()) {
      const text = cell.textContent.trim();
      if (/^\d{1,5}$/.test(text)) return Number(text);
    }
    return 1;
  }

  // ------------------------------------------------------------- the price cell

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function link(href, text) {
    const a = el("a", "idb-link", text);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }

  function itemUrl(item) {
    return item?.slug ? `${ITEMDB}/item/${item.slug}${UTM}` : `${ITEMDB}${UTM}`;
  }

  // Built as nodes rather than as a string of HTML, which the original
  // composes. Everything in here except the quantity comes from a third
  // party's API, and a slug or a range with a tag in it would be a tag on the
  // page: textContent cannot do that, and a template literal can.
  function priceCell(item, qty) {
    const wrap = el("div", "idb-price");

    const logo = document.createElement("img");
    logo.src = `${ITEMDB}/logo_icon.svg`;
    logo.width = 16;
    logo.height = 16;
    logo.alt = "itemdb";
    logo.className = "idb-logo";
    wrap.appendChild(logo);

    if (!item) {
      wrap.appendChild(link(`${ITEMDB}/contribute${UTM}`, "Not found"));
      wrap.appendChild(missingInfo("itemdb has no record of this item \u2014 how to help"));
      return wrap;
    }

    if (item.status === "no trade") {
      wrap.appendChild(link(itemUrl(item), "No Trade"));
    } else if (item.status === "active" && item.type === "nc") {
      // An NC item's "price" is the mall price while it is on sale and
      // nothing at all once it is not; what it is worth to anyone after that
      // is the cap range, which itemdb keeps in its own field precisely
      // because the two are different claims.
      if (item.price?.type === "ncMall") wrap.appendChild(link(itemUrl(item), "Buyable"));
      else if (item.ncValue?.range) wrap.appendChild(link(itemUrl(item), `${item.ncValue.range} caps`));
      else wrap.appendChild(link(itemUrl(item), "NC"));
    } else if (item.status === "active" && item.type === "np") {
      if (!item.price?.value) {
        // itemdb's own answer for an item it has no price for yet, kept in
        // their words: three question marks say "nobody knows" where a 0 NP
        // would have said something false.
        wrap.appendChild(link(itemUrl(item), "???"));
      } else {
        const line = el("span", "idb-np");
        const sale = item.saleStatus?.status;
        if (sale && sale !== "regular") {
          // Easy to sell / hard to sell, itemdb's own flag. Green for ETS
          // because it is good news about selling, red for the other.
          const tag = el("b", sale === "ets" ? "idb-ets" : "idb-hts", `[${sale.toUpperCase()}]`);
          line.appendChild(tag);
        }
        const inflated = item.price.flags?.includes("inflation");
        const a = link(itemUrl(item), `${inflated ? "⚠ " : ""}${intl.format(item.price.value)} NP`);
        if (inflated) a.title = "itemdb thinks this price is inflated";
        line.appendChild(a);
        wrap.appendChild(line);

        if (qty > 1) {
          wrap.appendChild(el("small", "idb-sub", `${intl.format(item.price.value * qty)} NP for ${qty}`));
        }
      }
    } else if (item.status) {
      // A status itemdb has that this script has never heard of. Printed
      // rather than swallowed: an unknown answer is still an answer, and
      // seeing it is how the next version learns about it.
      wrap.appendChild(link(itemUrl(item), String(item.status)));
    }

    if (item.flags?.includes("missingInfo")) {
      wrap.appendChild(missingInfo("itemdb needs info about this item \u2014 how to help"));
    }

    return wrap;
  }

  function missingInfo(text) {
    const sub = el("small", "idb-sub");
    sub.appendChild(link(`${ITEMDB}/contribute${UTM}`, text));
    return sub;
  }

  // What one row is worth, for the page total and the SDB's. NC items are
  // left out of both: caps are not NP, and adding a range to a sum would be
  // making up a number.
  function rowValue(item, qty) {
    if (!item || item.type !== "np") return 0;
    return (item.price?.value || 0) * qty;
  }

  // --------------------------------------------------------------- the page total

  // The figure goes in the SDB's own header, beside the totals the page
  // already prints there, because that is where someone looking for a total
  // looks. The bar carries the same figure and the whole SDB's, for the page
  // where the header has been restyled out from under us.
  function showPageTotal(total) {
    const totals = document.querySelector(SEL.totals);
    if (!totals) return;

    // Prefixed, where the original uses "idb-sdb-total": if both scripts are
    // installed the first one to run would otherwise find the other's chip,
    // decide it was its own, and the two would overwrite one figure between
    // them. See the header - run one or the other.
    let chip = document.getElementById("npsdb-total");
    if (!chip) {
      const divider = el("span", "sdb-header-divider");
      divider.setAttribute("aria-hidden", "true");
      totals.appendChild(divider);
      chip = el("span", null, "");
      chip.id = "npsdb-total";
      totals.appendChild(chip);
    }
    chip.textContent = "";
    chip.appendChild(el("span", null, "This page: "));
    chip.appendChild(el("strong", "idb-figure", `${intl.format(total)} NP`));
  }

  function showError(message) {
    clearError();
    const note = el("div", "idb-error");
    note.id = "npsdb-error";
    note.appendChild(el("strong", null, "SDB Pricer"));
    note.appendChild(el("div", null, message));
    const bar = document.querySelector(SEL.bar) || document.querySelector(SEL.table);
    if (bar?.parentNode) bar.parentNode.insertBefore(note, bar);
    else (document.body || document.documentElement).appendChild(note);
  }

  function clearError() {
    document.getElementById("npsdb-error")?.remove();
  }

  // ------------------------------------------------------------------- the styles
  //
  // House style, per .claude/skills/neopets-panel-style - but applied to the
  // SDB's own table rather than to a panel in the corner.
  //
  // The corner panel is what the other scripts here draw, and it is the right
  // answer when a script has something of its own to say beside a page it does
  // not otherwise touch. This page is not that: the thing being looked at is a
  // table of items, the prices belong in its rows, and a 150px panel in the
  // margin would be the fourth place on screen already showing a figure about
  // the same items. So the table gets the house treatment - the site's own two
  // fonts, the #2367B5 header, hairline separators, tabular figures in every
  // column that holds a number - and the controls sit in a full-width bar
  // above it rather than off in a corner.
  //
  // Typography, colour and alignment only. The SDB's own layout is the page's
  // business: nothing here changes a width, a column or a display mode, and a
  // price that made a row taller would be a price that had made the table
  // worse.

  const FONT_HOST = "https://images.neopets.com/js/fonts";
  const CAFETERIA = '"NPSDB Cafeteria", "Cafeteria", "Arial Bold", sans-serif';
  const MUSEO = '"NPSDB Museo", "Museo Sans Rounded", Verdana, sans-serif';
  const MONO = `ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace`;

  const CSS = `
    @font-face {
      font-family: "NPSDB Cafeteria"; font-display: swap;
      src: url("${FONT_HOST}/cafeteria-black.ttf") format("truetype");
    }
    @font-face {
      font-family: "NPSDB Museo"; font-style: normal; font-display: swap;
      src: url("${FONT_HOST}/museosansrounded-500.woff") format("woff"),
           url("${FONT_HOST}/museosansrounded-500.ttf") format("truetype");
    }

    /* ---- the table ---- */
    .sdb-table {
      border-collapse: collapse !important;
      font: 12px/1.5 ${MUSEO} !important; color: #333 !important;
      background: #fff !important; text-align: left !important;
      border: 1px solid #27486d !important; border-radius: 10px !important;
      overflow: hidden !important;
    }
    .sdb-table thead th {
      background: linear-gradient(#5b9bd9, #2367B5) !important;
      border-bottom: 1px solid #27486d !important;
      color: #fff !important; text-align: left !important;
      font: 13pt/1.15 ${CAFETERIA} !important;
      padding: 5px 10px !important;
    }
    /* The separator is a hairline between rows, so the first row has none and
       the header's own border is not doubled. */
    .sdb-table tbody tr + tr td { border-top: 1px solid #dce8f6 !important; }
    .sdb-table tbody td {
      padding: 6px 10px !important; background: transparent !important;
      font: 12px/1.5 ${MUSEO} !important; color: #333 !important;
    }
    /* The site stripes its rows with a class of its own; both it and the
       nth-child rule are declared so the striping survives either. */
    .sdb-table tbody tr.sdb-row-even,
    .sdb-table tbody tr:nth-child(even) { background: #f6f9fd !important; }
    .sdb-table tbody tr:hover { background: #eaf2fb !important; }
    .sdb-item-name {
      color: #1b4f85 !important; font: 12.5px/1.4 ${MUSEO} !important;
    }
    .sdb-item-meta { color: #6a7a8c !important; font: 10.5px/1.4 ${MUSEO} !important; }
    .sdb-item-rarity-text { font: 10.5px/1.4 ${MUSEO} !important; }
    .sdb-item-view-details {
      color: #2367B5 !important; font: 10.5px/1.4 ${MUSEO} !important;
      text-decoration: underline !important;
    }
    /* Everything that is a number gets the monospace treatment: a column of
       quantities or prices in a proportional face reads ragged, and these sit
       directly above and below each other. */
    .sdb-qty-num, .sdb-item-qty-mobile {
      color: #1b4f85 !important;
      font: 12px/1.4 ${MONO} !important;
      font-variant-numeric: tabular-nums !important;
      font-feature-settings: "tnum" 1 !important;
    }
    .sdb-table .sdb-select,
    .sdb-table .sdb-as-native,
    .sdb-table .sdb-as-trigger {
      font: 11.5px/1.3 ${MUSEO} !important; color: #22303f !important;
      border: 1px solid #b7c9dd !important; border-radius: 5px !important;
      background: #fff !important;
    }
    /* The filter row and the pager, which frame the table and would otherwise
       be the only Verdana left on screen. */
    .sdb-filters .sdb-select,
    .sdb-filters .sdb-as-trigger,
    .sdb-search-input {
      font: 12px/1.3 ${MUSEO} !important; color: #22303f !important;
      border: 1px solid #b7c9dd !important; border-radius: 5px !important;
    }
    .sdb-header-totals, .sdb-pagination-meta {
      font: 12px/1.4 ${MUSEO} !important;
    }
    .sdb-pagination-label, .sdb-pagination-jump-label, .sdb-pagination-jump-total {
      font: 11pt/1.1 ${CAFETERIA} !important;
    }
    .sdb-pagination-btn {
      font: 11.5px/1.3 ${MUSEO} !important;
      font-variant-numeric: tabular-nums !important;
    }
    .sdb-pagination-btn.active {
      background: linear-gradient(#5b9bd9, #2367B5) !important;
      border-color: #27486d !important; color: #fff !important;
    }

    /* ---- the prices, inside the rows ---- */
    .idb-price {
      display: flex !important; flex-flow: row wrap !important;
      align-items: center !important; gap: 4px !important;
      max-width: 240px !important; margin-top: 3px !important;
      font: 11px/1.4 ${MUSEO} !important; color: #333 !important;
      text-align: left !important;
    }
    .idb-logo { flex: none !important; vertical-align: middle !important; }
    .idb-price .idb-link { color: #2367B5 !important; text-decoration: none !important; }
    .idb-price .idb-link:hover { text-decoration: underline !important; }
    .idb-np, .idb-figure {
      font: 11.5px/1.4 ${MONO} !important;
      font-variant-numeric: tabular-nums !important;
      font-feature-settings: "tnum" 1 !important;
      letter-spacing: 0 !important;
    }
    .idb-np { display: flex !important; align-items: baseline !important; gap: 3px !important; }
    .idb-np .idb-link { font: inherit !important; }
    .idb-ets { color: #156141 !important; font-size: 9.5px !important; }
    .idb-hts { color: #a94442 !important; font-size: 9.5px !important; }
    .idb-sub {
      flex: 1 0 100% !important; color: #4a5a6a !important;
      font: 10px/1.35 ${MUSEO} !important;
    }
    .idb-sub .idb-link { color: #4a5a6a !important; }
    #npsdb-total { font: 12px/1.4 ${MUSEO} !important; color: #1b4f85 !important; }
    #npsdb-total .idb-figure { color: #1b4f85 !important; }
    .idb-error {
      margin: 10px auto !important; padding: 6px 10px !important;
      max-width: 520px !important; text-align: center !important;
      font: 11px/1.4 ${MUSEO} !important;
      color: #7a2b2b !important; background: #fdf3f3 !important;
      border: 1px solid #a94442 !important; border-radius: 6px !important;
    }

    /* ---- the bar above the table ---- */
    /* Full width rather than fixed to a corner: it belongs to the table it is
       about, scrolls with it, and has room to print a figure in full instead
       of the "1.23b" a 150px panel would have to. */
    #npsdb-bar {
      box-sizing: border-box !important;
      width: 100% !important; max-width: 1000px !important;
      margin: 10px auto !important; text-align: left !important;
      font: 12px/1.45 ${MUSEO} !important; color: #333 !important;
      direction: ltr !important;
      letter-spacing: normal !important; word-spacing: normal !important;
      text-indent: 0 !important; text-transform: none !important;
      text-shadow: none !important; white-space: normal !important;
      border: 1px solid #27486d !important; border-radius: 10px !important;
      overflow: hidden !important; background: #fff !important;
      box-shadow: 0 2px 7px rgba(0,0,0,0.18) !important;
    }
    #npsdb-bar * { box-sizing: border-box !important; }
    #npsdb-bar [hidden] { display: none !important; }
    #npsdb-head {
      display: flex !important; align-items: center !important;
      gap: 7px !important; padding: 4px 10px !important;
      background: linear-gradient(#5b9bd9, #2367B5) !important;
      border-bottom: 1px solid #27486d !important;
      color: #fff !important; font: 13pt/1.15 ${CAFETERIA} !important;
      user-select: none !important;
    }
    #npsdb-title { flex: 1 1 auto !important; }
    #npsdb-dot {
      flex: none !important; width: 8px !important; height: 8px !important;
      border-radius: 50% !important; border: 1px solid #fff !important;
      background: transparent !important;
    }
    #npsdb-bar[data-running="1"] #npsdb-dot { background: #fff !important; }
    /* Green for a finished walk, and only then: a walk in progress is a walk
       whose total is still wrong. */
    #npsdb-bar[data-kind="done"] #npsdb-head {
      background: linear-gradient(#2fa86f, #1d774f) !important;
      border-bottom-color: #14543a !important;
    }
    #npsdb-body {
      display: flex !important; align-items: center !important;
      flex-wrap: wrap !important; gap: 8px 16px !important;
      background: #eaf2fb !important; border-top: 1px solid #bcd3ec !important;
      padding: 7px 10px !important; border-radius: 0 0 9px 9px !important;
    }
    .npsdb-stat {
      display: flex !important; align-items: baseline !important;
      gap: 5px !important; flex: none !important;
    }
    .npsdb-stat .k { color: #4a5a6a !important; font: 10.5px/1.4 ${MUSEO} !important; }
    .npsdb-stat .v {
      color: #1b4f85 !important; font: 12px/1.4 ${MONO} !important;
      font-variant-numeric: tabular-nums !important;
      font-feature-settings: "tnum" 1 !important;
      letter-spacing: 0 !important;
    }
    #npsdb-note {
      flex: 1 1 200px !important; min-width: 0 !important;
      font: 10.5px/1.4 ${MUSEO} !important; color: #22303f !important;
    }
    #npsdb-bar[data-kind="done"] #npsdb-note { color: #156141 !important; font-weight: bold !important; }
    #npsdb-bar[data-kind="info"] #npsdb-note { color: #4a5a6a !important; }
    #npsdb-bar[data-kind="warn"] #npsdb-note { color: #7a2b2b !important; }
    /* The wait between pages, drawn rather than counted down. It keeps its
       place while nothing is pending so the bar does not change height. */
    #npsdb-track {
      flex: 0 0 110px !important; height: 7px !important;
      border: 1px solid #bcd3ec !important; border-radius: 4px !important;
      background: #dce8f6 !important; overflow: hidden !important;
    }
    /* No transform declared: an author !important beats an inline one, and
       declaring it here would make the fill unmovable from script. */
    #npsdb-fill {
      display: block !important; width: 100% !important; height: 100% !important;
      transform-origin: left center !important;
      background: linear-gradient(#5b9bd9, #2367B5) !important;
    }
    #npsdb-bar[data-kind="done"] #npsdb-fill {
      background: linear-gradient(#2fa86f, #1d774f) !important;
    }
    /* The Safety Deposit Box's "Remove 1": template.css .button-default__2020
       + .button-yellow__2020 plus safetydeposit.css .sdb-remove1, copied
       declaration for declaration. The four inset layers are the bevel; drop
       one and it looks flat and nearly right, which is worse than different. */
    #npsdb-btn {
      flex: none !important; display: block !important;
      margin: 0 !important; padding: 3px 14px 7px !important;
      cursor: pointer !important; position: relative !important;
      overflow: hidden !important; outline: none !important;
      text-align: center !important; white-space: nowrap !important;
      font: 11pt/1.1 ${CAFETERIA} !important; color: #363636 !important;
      background: linear-gradient(#f6e250, #ebb233) !important;
      border: #fff solid 1px !important; border-radius: 15px !important;
      box-shadow: inset 0 0 0 1px rgba(246,226,80,1),
                  inset 0 -3px 2px 3px rgba(196,124,25,1),
                  inset 0 2px 0 1px rgba(253,249,220,1),
                  0 0 0 2px rgba(0,0,0,1) !important;
    }
    #npsdb-btn:hover, #npsdb-btn:focus {
      background: linear-gradient(#ffff54, #ffd328) !important;
      box-shadow: inset 0 0 0 1px rgba(255,255,84,1),
                  inset 0 -3px 2px 3px rgba(234,143,9,1),
                  inset 0 2px 0 1px rgba(255,255,243,1),
                  0 0 0 2px rgba(0,0,0,1) !important;
    }
    #npsdb-btn:active {
      background: linear-gradient(#ebb233, #f6e250) !important;
      box-shadow: inset 0 0 0 1px rgba(235,178,51,1),
                  inset 0 -1px 2px 3px rgba(196,124,25,1),
                  inset 0 2px 0 1px rgba(253,249,220,1),
                  0 0 0 2px rgba(0,0,0,1) !important;
    }
  `;

  function injectStyles() {
    if (document.getElementById("npsdb-style")) return;
    const style = document.createElement("style");
    style.id = "npsdb-style";
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---------------------------------------------------------------------- the bar

  function ago(at) {
    const mins = Math.max(0, Math.round((Date.now() - at) / 60000));
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    return `${days}d ago`;
  }

  let bar = null;
  let vPage = null;
  let vSdb = null;
  let elFill = null;
  let elNote = null;
  let btn = null;

  function addStat(parent, label, hint) {
    const stat = el("div", "npsdb-stat");
    const k = el("span", "k", label);
    if (hint) k.title = hint;
    const v = el("span", "v", "—");
    stat.appendChild(k);
    stat.appendChild(v);
    parent.appendChild(stat);
    return v;
  }

  // Above the SDB's own app rather than inside it. The table is drawn by the
  // page's own framework, which owns every node under it and will throw away
  // anything of ours that it finds there the next time it redraws a row; the
  // element before that root is nobody's but ours.
  function anchor() {
    return (
      document.getElementById("sdb-vue-app") ||
      document.querySelector(".sdb-header-bar") ||
      document.querySelector(SEL.table) ||
      document.body
    );
  }

  function place() {
    const where = anchor();
    if (where === document.body || !where.parentNode) where.appendChild(bar);
    else where.parentNode.insertBefore(bar, where);
  }

  function build() {
    injectStyles();

    bar = el("div");
    bar.id = "npsdb-bar";

    const head = el("div");
    head.id = "npsdb-head";
    const dot = el("span");
    dot.id = "npsdb-dot";
    const title = el("span", null, "SDB Pricer");
    title.id = "npsdb-title";
    head.appendChild(dot);
    head.appendChild(title);
    bar.appendChild(head);

    const body = el("div");
    body.id = "npsdb-body";

    vPage = addStat(body, "This page", "What the rows on screen come to, NP only");
    vSdb = addStat(body, "Whole SDB", "The total from the last full walk of the SDB");

    const track = el("div");
    track.id = "npsdb-track";
    elFill = el("span");
    elFill.id = "npsdb-fill";
    elFill.style.transform = "scaleX(0)";
    track.appendChild(elFill);
    body.appendChild(track);

    elNote = el("div");
    elNote.id = "npsdb-note";
    body.appendChild(elNote);

    btn = el("button");
    btn.id = "npsdb-btn";
    btn.type = "button";
    btn.addEventListener("click", () => (walking ? stopWalk() : startWalk()));
    body.appendChild(btn);

    bar.appendChild(body);
    place();
  }

  // The figure in full, where the corner panel would have had to shorten it.
  function setFigure(v, total) {
    if (!Number.isFinite(total)) {
      v.textContent = "—";
      v.title = "";
      return;
    }
    v.textContent = `${intl.format(total)} NP`;
    v.title = `${intl.format(total)} NP`;
  }

  function setNote(text, kind) {
    if (!bar) build();
    elNote.textContent = text || "";
    elNote.hidden = !text;
    bar.dataset.kind = kind || "info";
  }

  function render() {
    if (!bar) build();
    bar.dataset.running = walking ? "1" : "0";
    btn.textContent = walking ? "Stop" : "Re-scan Full SDB";
    btn.title = walking
      ? "Stops the walk after the page in hand"
      : "Walks every page of the SDB, a few seconds apart, and prices the lot";
  }

  // The wait between pages: a timer that resolves it, and an animation frame
  // that draws it. Two clocks for one wait, because they want opposite
  // things.
  //
  // The drain was drawn from requestAnimationFrame alone at first, and the
  // walk was the slowest thing in the folder for a day before the reason
  // turned up: a hidden tab fires no animation frames at all, so a wait only
  // advanced while you were looking at it. Switch to another tab for a minute
  // and the walk waited a minute. The timer is what the walk actually runs
  // on - a background tab throttles those to about a second, which is nothing
  // against a wait of several - and the frame only moves the bar.
  //
  // It is also what answers Stop promptly: a walk that is between pages is
  // sitting in here, so both halves check the run's own token rather than
  // assuming they are still wanted.
  function drawnWait(ms) {
    return new Promise((resolve) => {
      const started = Date.now();
      const token = runToken;
      let frame = 0;

      function draw() {
        frame = 0;
        if (token !== runToken) {
          elFill.style.transform = "scaleX(0)";
          return;
        }
        const left = Math.max(0, ms - (Date.now() - started));
        elFill.style.transform = `scaleX(${(left / ms).toFixed(4)})`;
        if (left > 0) frame = requestAnimationFrame(draw);
      }
      draw();

      setTimeout(() => {
        if (frame) cancelAnimationFrame(frame);
        elFill.style.transform = "scaleX(0)";
        resolve();
      }, ms);
    });
  }

  function waitSpan() {
    const lo = Math.max(0, CONFIG.PAGE_MIN_SECONDS);
    const hi = Math.max(lo, CONFIG.PAGE_MAX_SECONDS);
    return Math.round((lo + Math.random() * (hi - lo)) * 1000);
  }

  // -------------------------------------------------------------------- the feed
  //
  // What the page asked for its own items, kept so the walk can ask for the
  // next page of the same thing. See FEED in the header for why none of this
  // is a constant.

  const host = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
  // Kept before anything is patched, and used for every request this script
  // makes: going back through the patched one would have the walk's own
  // replies land in the watcher and re-price the page under itself.
  const realFetch = host.fetch.bind(host);

  const PAGE_KEYS = ["page", "pg", "p", "pageno", "page_number", "pagenumber"];
  const OFFSET_KEYS = ["offset", "start", "skip", "from", "first"];
  // How many items a page holds, where the request says so. Changing this is
  // what makes a walk of a large SDB bearable - see CONFIG.WALK_PER_PAGE.
  const SIZE_KEYS = ["per_page", "perPage", "page_size", "pageSize", "limit", "count"];
  // Which pool of items the request is for, where it says. The SDB's NP/NC
  // tabs are a parameter on its own request, so a replay inherits the tab you
  // were looking at, and a figure from that walk covers that pool only.
  const POOL_KEYS = ["view_filter", "viewFilter", "pool", "type"];

  let feed = null;

  // The id and the quantity under whichever names they came in. obj_info_id
  // is what the SDB sends and what the original reads; the others are there
  // because the cost of accepting a synonym is one line and the cost of not
  // is a dead script.
  function readItem(raw) {
    const id = raw.obj_info_id ?? raw.objInfoId ?? raw.item_id ?? raw.obj_info ?? null;
    if (id == null) return null;
    const qty = Number(raw.amount ?? raw.quantity ?? raw.qty ?? 1);
    return { id: String(id), qty: Number.isFinite(qty) && qty > 0 ? qty : 1 };
  }

  // An item list anywhere a JSON reply might reasonably put one. The SDB's own
  // is data.items; the rest are the shapes a rewrite of that endpoint would
  // most likely take, and each is checked for an item-shaped first element
  // rather than just for being an array.
  function itemsIn(data) {
    const maybe = [data?.data?.items, data?.items, data?.data, data?.results, data?.rows];
    for (const list of maybe) {
      if (Array.isArray(list) && list.length && typeof list[0] === "object" && readItem(list[0])) {
        return list.map(readItem).filter(Boolean);
      }
    }
    return null;
  }

  function sizeKeyIn(obj) {
    if (!obj || typeof obj !== "object") return null;
    for (const name of SIZE_KEYS) {
      if (Object.prototype.hasOwnProperty.call(obj, name) && Number.isFinite(Number(obj[name]))) {
        return name;
      }
    }
    return null;
  }

  // "NP" / "NC", or "" where the request names no pool. Only ever used as a
  // caption: nothing is decided by it.
  function poolIn(body) {
    if (typeof body !== "string" || !body.trim().startsWith("{")) return "";
    try {
      const parsed = JSON.parse(body);
      for (const key of POOL_KEYS) {
        const said = String(parsed[key] ?? "").toLowerCase();
        if (said === "np" || said === "nc") return said.toUpperCase();
      }
    } catch {
      /* not JSON */
    }
    return "";
  }

  // How many pages the SDB says it has, where it says. A walk that knows this
  // stops on the last page instead of on the first page that repeats.
  function pagesIn(data) {
    const where = data?.data?.pagination || data?.pagination || data?.meta || data;
    const said = Number(where?.total_pages ?? where?.totalPages ?? where?.pages);
    return Number.isFinite(said) && said > 0 ? said : 0;
  }

  function knobIn(obj) {
    if (!obj || typeof obj !== "object") return null;
    for (const name of PAGE_KEYS) {
      if (Object.prototype.hasOwnProperty.call(obj, name) && Number.isFinite(Number(obj[name]))) {
        return { name, style: "page", base: Number(obj[name]) };
      }
    }
    for (const name of OFFSET_KEYS) {
      if (Object.prototype.hasOwnProperty.call(obj, name) && Number.isFinite(Number(obj[name]))) {
        return { name, style: "offset", base: Number(obj[name]) };
      }
    }
    return null;
  }

  // The page knob, in the query string or in the JSON body - one level down
  // as well as at the top, since a body of {data: {page: 1}} is as likely as
  // a flat one. Where nothing is recognised the walk still runs: it reads a
  // page, sees the same page come back, and stops. See startWalk.
  function findKnob(url, body) {
    try {
      const u = new URL(url, location.origin);
      for (const name of PAGE_KEYS) {
        if (u.searchParams.has(name)) {
          return { where: "query", name, style: "page", base: Number(u.searchParams.get(name)) || 0 };
        }
      }
      for (const name of OFFSET_KEYS) {
        if (u.searchParams.has(name)) {
          return { where: "query", name, style: "offset", base: Number(u.searchParams.get(name)) || 0 };
        }
      }
    } catch {
      /* a url this script cannot parse is a url it cannot walk either */
    }
    if (typeof body === "string" && body.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(body);
        const top = knobIn(parsed);
        if (top) return { where: "json", path: [], ...top };
        for (const key of ["data", "params", "variables", "payload", "filters"]) {
          const inner = knobIn(parsed[key]);
          if (inner) return { where: "json", path: [key], ...inner };
        }
      } catch {
        /* not JSON after all */
      }
    }
    if (typeof body === "string" && body.includes("=")) {
      const form = new URLSearchParams(body);
      for (const name of [...PAGE_KEYS, ...OFFSET_KEYS]) {
        if (form.has(name)) {
          return {
            where: "form",
            name,
            style: PAGE_KEYS.includes(name) ? "page" : "offset",
            base: Number(form.get(name)) || 0,
          };
        }
      }
    }
    return null;
  }

  function noteFeed(req, count) {
    if (feed && feed.kind === "json") return;
    feed = {
      kind: "json",
      url: req.url,
      method: req.method,
      body: typeof req.body === "string" ? req.body : null,
      headers: req.headers || null,
      knob: findKnob(req.url, typeof req.body === "string" ? req.body : null),
      pool: poolIn(typeof req.body === "string" ? req.body : null),
      perPage: count || 30,
    };
    console.info(
      `${TAG} the SDB's own item request is ${feed.method} ${feed.url.replace(/^https?:\/\/[^/]+/, "")}`
      + ` \u2014 ${count} items a page, page knob ${feed.knob ? `${feed.knob.where} ${feed.knob.name} (${feed.knob.style}, from ${feed.knob.base})` : "not recognised"}`
    );
  }

  // Sets the knob to what the walk wants and hands back a request to make.
  // The stride is the walk's own, not the feed's: a page of the SDB says how
  // big a page of the SDB is, and the figure captured when the script loaded
  // was a page that may have been the last one.
  function pageRequest(index, stride) {
    const knob = feed.knob;
    const value = knob
      ? (knob.style === "page" ? knob.base + index : knob.base + index * stride)
      : null;

    let url = feed.url;
    let body = feed.body;

    if (knob && knob.where === "query") {
      const u = new URL(url, location.origin);
      u.searchParams.set(knob.name, String(value));
      // A bigger page where the request has a page size to change. The server
      // is free to ignore it; the stride the walk uses comes from the reply.
      if (CONFIG.WALK_PER_PAGE) {
        for (const name of SIZE_KEYS) {
          if (u.searchParams.has(name)) {
            u.searchParams.set(name, String(CONFIG.WALK_PER_PAGE));
            break;
          }
        }
      }
      url = u.toString();
    } else if (knob && knob.where === "json") {
      const parsed = JSON.parse(body);
      const target = knob.path.length ? parsed[knob.path[0]] : parsed;
      target[knob.name] = value;
      if (CONFIG.WALK_PER_PAGE) {
        const beside = sizeKeyIn(target);
        const atRoot = beside ? null : sizeKeyIn(parsed);
        if (beside) target[beside] = CONFIG.WALK_PER_PAGE;
        else if (atRoot) parsed[atRoot] = CONFIG.WALK_PER_PAGE;
      }
      body = JSON.stringify(parsed);
    } else if (knob && knob.where === "form") {
      const form = new URLSearchParams(body);
      form.set(knob.name, String(value));
      body = form.toString();
    }

    const init = { method: feed.method, credentials: "same-origin" };
    if (feed.headers) init.headers = feed.headers;
    if (body != null && feed.method !== "GET" && feed.method !== "HEAD") init.body = body;
    return { url, init };
  }

  // ------------------------------------------------------------- reading one page

  // Index 0 is the first page of the SDB, whichever page you happen to be
  // looking at: a walk of the whole SDB that started in the middle would be a
  // walk of part of it.
  //
  // What a replay cannot do is drop a filter. The request being replayed is
  // the page's own, so a category or a search in force on screen is in force
  // for the walk as well, and the total is a total of what is on screen's
  // terms. That is the honest behaviour for a button that says it will scan
  // what you are looking at, and the panel's note says so.
  async function readPage(index, stride) {
    if (feed?.kind === "json") {
      const { url, init } = pageRequest(index, stride);
      const res = await realFetch(url, init);
      if (!res.ok) throw new Error(`the SDB answered ${res.status} for page ${index + 1}`);
      const data = await res.json();
      const items = itemsIn(data);
      return { items: items || [], guessed: false, pages: pagesIn(data) };
    }

    // No feed: an SDB served as markup. The page walked is this page with its
    // page number moved - built from the url you are on rather than from a
    // bare path, so a category or a sort in the address goes along with it
    // instead of being quietly dropped halfway through a scan. "page" is what
    // the SDB's own address uses; offset is sent alongside it for the older
    // layout, which took that instead, and a page that reads neither sends
    // back the same page and ends the walk.
    const url = new URL(location.href);
    url.searchParams.set("page", String(index + 1));
    url.searchParams.set("offset", String(index * stride));
    const res = await realFetch(url.toString(), { credentials: "same-origin" });
    if (!res.ok) throw new Error(`the SDB answered ${res.status} for page ${index + 1}`);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const rows = Array.from(doc.querySelectorAll(`${SEL.table} tr`)).slice(1);
    const items = [];
    for (const row of rows) {
      const input = row.querySelector(SEL.imgWrap);
      const id = input?.id?.match(/\d+/)?.[0];
      if (!id) continue;
      items.push({ id, qty: rowQtyFromMarkup(row) });
    }
    return { items, guessed: items.length > 0, pages: 0 };
  }

  // ------------------------------------------------------------- pricing the page

  const qtyByIdOnScreen = new Map();
  // Whether itemdb has answered for the page on screen. Until it has, a row
  // with nothing known is left alone; afterwards an unknown item is genuinely
  // unknown and says so, and a repaint has to keep saying it.
  let answered = false;

  function paint(byId, final) {
    let total = 0;
    let priced = 0;
    for (const row of sdbRows()) {
      const id = rowItemId(row);
      if (!id) continue;
      const qty = qtyByIdOnScreen.get(id) || rowQtyFromMarkup(row);
      const item = byId[id] || null;
      // Nothing known yet and the answer still coming: leave the row alone
      // rather than printing "Not found" at an item itemdb knows perfectly
      // well.
      if (!item && !final) continue;

      const info = row.querySelector(SEL.info) || row.querySelector("td:last-child");
      if (!info) continue;
      info.querySelector(".idb-price")?.remove();
      info.appendChild(priceCell(item, qty));

      if (item) priced += 1;
      total += rowValue(item, qty);
    }
    showPageTotal(total);
    setFigure(vPage, total);
    return { total, priced };
  }

  function fromCache(ids) {
    const byId = {};
    for (const id of ids) {
      const rec = cached(id);
      if (rec) byId[id] = rec;
    }
    return byId;
  }

  async function priceOnScreen() {
    const ids = sdbRows().map(rowItemId).filter(Boolean);
    if (!ids.length) return;

    // The cache first, so a page you have seen before is priced before the
    // network has been asked anything.
    const held = fromCache(ids);
    if (Object.keys(held).length) paint(held, false);

    try {
      const fresh = await fetchPrices(ids);
      clearError();
      answered = true;
      for (const [id, item] of Object.entries(fresh)) cachePut(id, item);
      cacheSave();
      // The cache fills in for anything itemdb left out of this answer but
      // has answered before, so a hiccup at their end does not blank a row
      // that was priced a minute ago.
      paint({ ...held, ...fresh }, true);
    } catch (err) {
      console.error(`${TAG} itemdb would not price this page`, err);
      showError(err.message);
      setNote(err.message, "warn");
    }
  }

  // --------------------------------------------------------------------- the walk

  let walking = false;
  // Bumped on every start and every stop, which is how a walk sitting in a
  // wait between pages finds out it is no longer the walk.
  let runToken = 0;

  function stopWalk() {
    if (!walking) return;
    walking = false;
    runToken += 1;
    elFill.style.transform = "scaleX(0)";
    setNote("Stopped.", "info");
    render();
  }

  async function startWalk() {
    if (walking) return;
    walking = true;
    runToken += 1;
    const token = runToken;
    render();

    const seen = new Map();
    const prints = new Set();
    // The stride for the second page onwards. The first page is offset zero
    // whatever this says, and its own length replaces this before the stride
    // is used for anything - which is the only reliable way to learn a page
    // size, since the page on screen may be the last one and short.
    let perPage = feed?.kind === "json" ? feed.perPage : (sdbRows().filter(rowItemId).length || 30);
    let pages = 0;
    let guessed = false;
    let trouble = null;
    let stuck = false;
    let ended = false;
    // How many pages the SDB says it has, once it has said so. Until then the
    // walk is going until something stops it, which is what the note shows.
    let says = 0;

    for (let i = 0; i < CONFIG.MAX_PAGES; i++) {
      if (token !== runToken) break;
      setNote(`Reading page ${i + 1}${says ? ` of ${says}` : ""}\u2026`, "info");

      let got;
      try {
        got = await readPage(i, perPage);
      } catch (err) {
        trouble = err.message;
        break;
      }
      if (token !== runToken) break;

      if (!got.items.length) {
        ended = true;
        break;
      }

      // Which page this was, as the SDB itself describes it. Two pages with
      // the same first id, last id and length are the same page.
      const print = `${got.items[0].id}:${got.items[got.items.length - 1].id}:${got.items.length}`;
      if (prints.has(print)) {
        // An SDB that clamps a request past its last page sends the last page
        // again, which is the end of the walk and nothing to report. The same
        // thing on the second request is the page knob doing nothing, which
        // is worth saying out loud, since the figure that follows would
        // otherwise be one page of an SDB presented as all of it.
        if (i === 1) stuck = true;
        else ended = true;
        break;
      }
      prints.add(print);
      pages += 1;
      if (i === 0 && got.items.length) perPage = got.items.length;
      if (got.pages) says = got.pages;
      if (got.guessed) guessed = true;
      for (const it of got.items) seen.set(it.id, Math.max(seen.get(it.id) || 0, it.qty));

      if (seen.size >= CONFIG.MAX_ITEMS) break;
      // The SDB's own count of its pages, where it gives one: the walk ends
      // on the last page rather than on the first page to come back twice.
      if (says && i + 1 >= says) {
        ended = true;
        break;
      }
      // A short page is the last page: there is nothing after it to ask for.
      if (got.items.length < perPage) {
        ended = true;
        break;
      }
      await drawnWait(waitSpan());
    }

    // Pricing, in chunks, and only for a walk still wanted. A Stop means no
    // more requests of any kind - the point of the button is that the asking
    // stops - so what has been collected is left unpriced and the cache keeps
    // whatever it already had.
    const ids = [...seen.keys()];
    let pricedAll = ids.length > 0;
    for (let i = 0; i < ids.length && token === runToken && !trouble; i += CONFIG.CHUNK) {
      const slice = ids.slice(i, i + CONFIG.CHUNK);
      setNote(`Pricing ${intl.format(Math.min(i + slice.length, ids.length))} of ${intl.format(ids.length)}\u2026`, "info");
      try {
        const got = await fetchPrices(slice);
        for (const [id, item] of Object.entries(got)) cachePut(id, item);
      } catch (err) {
        trouble = err.message;
        pricedAll = false;
        break;
      }
      if (i + CONFIG.CHUNK < ids.length) await drawnWait(waitSpan());
    }
    cacheSave();

    if (token !== runToken) return;

    let total = 0;
    let unpriced = 0;
    for (const [id, qty] of seen) {
      const rec = cached(id);
      if (!rec) unpriced += 1;
      total += rowValue(rec, qty);
    }

    walking = false;
    elFill.style.transform = "scaleX(0)";

    if (trouble) {
      setNote(trouble, "warn");
    } else if (stuck) {
      setNote(
        `Read one page of ${seen.size} items \u2014 the SDB would not turn the page.`,
        "warn"
      );
    } else {
      const caveats = [];
      if (feed?.pool) caveats.push(`${feed.pool} only`);
      if (guessed) caveats.push("quantities read off the markup");
      if (unpriced) caveats.push(`${intl.format(unpriced)} with no price`);
      setNote(
        `${pages} page${pages === 1 ? "" : "s"}, ${intl.format(seen.size)} items`
        + (caveats.length ? ` (${caveats.join(", ")})` : ""),
        "done"
      );
      setFigure(vSdb, total);
      // Only a walk that ran to the end of the SDB is the SDB's total. A walk
      // that stopped on a cap, or on a page that would not turn, is a part of
      // it, and saving a part as the whole would have the panel quoting it
      // back for days.
      if (ended && pricedAll) {
        writeJSON(SCAN_KEY, {
          at: Date.now(), pages, items: seen.size, total, guessed, pool: feed?.pool || "",
        });
      }
      console.info(`${TAG} walked ${pages} pages, ${seen.size} items, ${intl.format(total)} NP`);
    }
    render();
  }

  // ----------------------------------------------------------------- the watchers
  //
  // Installed at document-start, before the page has had a chance to ask for
  // anything. Both are pass-throughs: the reply is cloned or read after the
  // fact and the page's own copy is handed back untouched.

  let sawFeed = false;

  function headersOf(h) {
    if (!h) return null;
    try {
      if (Array.isArray(h)) return Object.fromEntries(h);
      if (typeof h.forEach === "function") {
        const out = {};
        h.forEach((v, k) => { out[k] = v; });
        return out;
      }
      if (typeof h === "object") return { ...h };
    } catch {
      /* a header set this script cannot read is one it will not replay */
    }
    return null;
  }

  async function describe(args) {
    const [input, init = {}] = args;
    if (input && typeof input === "object" && typeof input.url === "string") {
      const method = (input.method || "GET").toUpperCase();
      let body = null;
      if (method !== "GET" && method !== "HEAD") {
        try {
          body = await input.clone().text();
        } catch {
          /* a stream that cannot be cloned is a request that cannot be replayed */
        }
      }
      return { url: input.url, method, body, headers: headersOf(input.headers) };
    }
    return {
      url: new URL(String(input), location.href).toString(),
      method: String(init.method || "GET").toUpperCase(),
      body: typeof init.body === "string" ? init.body : null,
      headers: headersOf(init.headers),
    };
  }

  function inspectReply(req, text) {
    if (!text || typeof text !== "string" || !text.includes("{")) return;
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return;
    }
    const items = itemsIn(data);
    if (!items || !items.length) return;

    noteFeed(req, items.length);
    for (const it of items) qtyByIdOnScreen.set(it.id, it.qty);
    sawFeed = true;
    // The reply can beat the table it is going to fill, so the pricing waits
    // for rows to exist rather than assuming they do.
    whenTable(priceOnScreen);
  }

  host.fetch = async (...args) => {
    const res = await realFetch(...args);
    void (async () => {
      try {
        inspectReply(await describe(args), await res.clone().text());
      } catch {
        /* a reply this script cannot read is not the page's problem */
      }
    })();
    return res;
  };

  const XHR = host.XMLHttpRequest;
  const realOpen = XHR.prototype.open;
  const realSend = XHR.prototype.send;
  const realSetHeader = XHR.prototype.setRequestHeader;

  XHR.prototype.open = function (method, url, ...rest) {
    try {
      this.__sdbReq = {
        method: String(method || "GET").toUpperCase(),
        url: new URL(String(url), location.href).toString(),
        body: null,
        headers: {},
      };
    } catch {
      this.__sdbReq = null;
    }
    return realOpen.call(this, method, url, ...rest);
  };

  XHR.prototype.setRequestHeader = function (name, value) {
    if (this.__sdbReq) this.__sdbReq.headers[String(name).toLowerCase()] = String(value);
    return realSetHeader.call(this, name, value);
  };

  XHR.prototype.send = function (body) {
    const req = this.__sdbReq;
    if (req) {
      req.body = typeof body === "string" ? body : null;
      this.addEventListener("load", () => {
        try {
          // responseText throws outright on a request that asked for
          // anything other than text, so the parsed response is used where
          // there is one.
          const text = !this.responseType || this.responseType === "text"
            ? this.responseText
            : (typeof this.response === "object" ? JSON.stringify(this.response) : null);
          inspectReply(req, text);
        } catch {
          /* same as above: not the page's problem */
        }
      });
    }
    return realSend.call(this, body);
  };

  // ------------------------------------------------------------------- the start

  // Rows can be a moment behind their data; eight seconds of looking, a fifth
  // of a second apart, covers a slow build without becoming a timer that
  // never ends.
  function whenTable(fn, tries = 40) {
    if (sdbRows().length) {
      fn();
      return;
    }
    if (tries <= 0) {
      console.info(`${TAG} no SDB table on this page`);
      return;
    }
    setTimeout(() => whenTable(fn, tries - 1), 200);
  }

  function boot() {
    build();
    render();

    const scan = lastScan();
    if (scan) {
      setFigure(vSdb, scan.total);
      setNote(
        `${scan.pages} page${scan.pages === 1 ? "" : "s"}, ${intl.format(scan.items)} items`
        + (scan.pool ? ` (${scan.pool} only)` : "")
        + ` \u2014 ${ago(scan.at)}`,
        "info"
      );
    } else {
      setNote("No full scan yet.", "info");
    }

    // An SDB served as markup rather than fetched has no feed to wait for,
    // and four seconds is long enough to tell the two apart: a page that
    // fetches its own items does it as it loads, not half a minute later.
    setTimeout(() => {
      if (sawFeed || !sdbRows().length) return;
      console.info(`${TAG} no item request seen; pricing this page off its own markup`);
      priceOnScreen();
    }, 4000);

    setInterval(keepUp, 1500);
  }

  // Two things the page can undo, checked on a slow interval rather than
  // watched: the page's own framework redraws rows whenever anything is
  // selected or sorted, and takes the prices in them with it; and a page that
  // rebuilds itself after loading can throw the bar away with everything else
  // (the Daily Timers panel learned this the same way).
  //
  // Both repairs are cheap and silent. The prices are repainted out of the
  // cache, which is where the ones on screen came from anyway, and nothing is
  // asked of itemdb to put a row back.
  function keepUp() {
    if (bar && !bar.isConnected) place();

    const rows = sdbRows();
    if (!rows.length) return;
    const missing = rows.some((row) => rowItemId(row) && !row.querySelector(".idb-price"));
    if (!missing) return;

    const ids = rows.map(rowItemId).filter(Boolean);
    const held = fromCache(ids);
    if (Object.keys(held).length || answered) paint(held, answered);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
