// ==UserScript==
// @name         # Neopets SDB Pricer
// @namespace    local-advisor-fork
// @version      3.11
// @description  Prices your Safety Deposit Box from itemdb and restyles its table in the site's own fonts: a price on every row, a total for the page, a button that walks the whole SDB and totals it, and a sortable breakdown of every item you own with NP and donation-point values. It reads and prices; it moves nothing.
// @author       Austin Ryder
// @contributor  Safety Deposit Box Pricer by itemdb (itemdb.com.br, v2.1.2) - the prices, their wording, and the API this is built on
// @contributor  SDB Sorter and Est. NP/CC Value by NeoQuest.Guide (v20261104, MIT) - the breakdown table, its donation-point bands and its Shop Wizard rules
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
// FORKED FROM, AND MERGED WITH
//
// Two scripts, which were always two halves of one thing. itemdb's pricer put
// a price on each row and a total in the header, and stopped at the page you
// were on. NeoQuest.Guide's SDB Sorter took the long view - every item you
// own, sorted by what it is worth, with donation points beside it - and asked
// you to click Next through a hundred and three pages by hand to collect it.
//
// This has both, and the walk is what joins them: the thing the sorter wanted
// you to do by hand is the thing the pricer's re-scan already does. Press it
// once and the breakdown fills itself.
//
// Who contributed what is in the @contributor lines above, and said again
// where it appears in the code. The donation-point bands and the two Shop
// Wizard lists are NeoQuest.Guide's, kept as they had them; the prices and
// every awkward-case wording are itemdb's.
//
// WHAT THE PRICER WAS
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
//   - The breakdown: one row per item the SDB has been seen to hold, with
//     what it is worth, what it is worth donated, and the sum of both, under
//     the sorting and filtering the sorter had. It reads the two stores and
//     never the network, so a sort or a filter costs a redraw and nothing
//     else.
//   - Which is cheaper than it was, because the SDB describes its own items.
//     The sorter had to ask itemdb for a category and a rarity; the SDB sends
//     both in the reply that draws the page (type_name, obj_rarity), so the
//     only thing left to ask for is the price. That also keeps this on
//     itemdb's "pricer" intent - the cheap one, cached for an hour, the one
//     their own documentation names after this script - rather than the
//     fatter "card" intent the sorter needed for its category column.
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
// RUNNING IT BESIDE THE TWO IT CAME FROM
//
// Don't. itemdb's pricer prices the same rows and wants the same header
// total - the ids here are prefixed so the two cannot quietly overwrite each
// other's figure, but one of them should be off. NeoQuest.Guide's sorter
// keeps its own copies of the same two stores under its own keys and draws
// its own table above this one; nothing breaks if both run, but you will have
// two of everything and pay itemdb twice for it.
//
// WHAT IS KEPT, AND WHERE
//
// Four stores, all localStorage, all on www.neopets.com:
//
//   np_sdb_items   - what the SDB said: id to quantity, name, category and
//                    rarity. Written by every page you open and by the walk.
//   np_sdb_prices  - what itemdb said, trimmed to the fields the price cell
//                    and the breakdown read. Oldest readings go first once it
//                    is over its cap.
//   np_sdb_scan    - the last full walk: when, how many pages and items, the
//                    total, and which pool it covered.
//   np_sdb_prefs   - the breakdown's sort, filters and switches.
//
// np_sdb_items is written to by every page and pruned by one thing only: a
// scan that walked to the end of an unfiltered SDB, which has by then seen
// everything in the box and so can say that what it did not see has left.
// Those items are dropped from the log and the note says how many. A walk of
// a slice - a category picked, a search typed, a walk that stopped on a cap -
// proves nothing about what is missing and prunes nothing; it says in the
// console how many it is keeping and why. The NP/NC tab is the one filter
// that does not disqualify a walk, because every logged item records its own
// side of it, so an NP-only walk prunes the NP side and leaves the other
// alone.
//
// The cross on a breakdown row still forgets a single item by hand, for the
// one you have just taken out and do not want to rescan for.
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
    // Scan the SDB by turning its own pages, rather than by asking for them
    // in the background. It is slower - the page redraws every time - and it
    // is what the scan is for: the figures and the table then say the same
    // thing at the same time. The view is put back on page one afterwards;
    // the page size is left at the largest, which is the better setting for
    // anyone who has just counted their whole SDB and is the visible sign
    // that something happened. false keeps the quiet version, which never
    // moves the view. Either way the pages fetched are the same pages.
    VISIBLE_SCAN: true,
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
  // The site's own art host, for the three search icons in the breakdown.
  const IMG_HOST = "https://images.neopets.com";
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
      // Carried by the pricer intent, and the input to the donation-point
      // table; the SDB prints a rarity too, and either will do.
      rarity: Number.isFinite(item.rarity) ? item.rarity : null,
      price: item.price
        ? { value: item.price.value ?? null, type: item.price.type || null, flags: item.price.flags || null }
        : null,
      ncValue: item.ncValue
        ? {
            range: item.ncValue.range || null,
            // What the breakdown sorts NC items by: the bottom of the range,
            // which is the only part of it that is a number.
            min: Number.isFinite(item.ncValue.minValue) ? item.ncValue.minValue : null,
          }
        : null,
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

  // ---------------------------------------------------------------- the item log
  //
  // What the SDB itself said about each item, as against what itemdb says: the
  // quantity, and the name, category and rarity the page prints beside it.
  //
  // Those three are the reason the sorter's table does not need a second kind
  // of lookup. itemdb's pricer intent - the cheap one, the one their own docs
  // name after this script - carries a price, a rarity and the liquidity flag
  // but no category, and the category is what half the filtering is for. The
  // SDB sends it in its own reply (type_name, beside obj_rarity and the rest),
  // so it costs nothing to keep, and the only thing left to ask itemdb for is
  // the price.
  const ITEMS_KEY = "np_sdb_items";
  const items = readJSON(ITEMS_KEY, null) || {};

  function logItems(list) {
    let news = false;
    for (const it of list) {
      if (!it || !it.id) continue;
      const held = items[it.id] || {};
      const next = {
        qty: Number.isFinite(it.qty) ? it.qty : held.qty || 1,
        name: it.name || held.name || null,
        cat: it.cat || held.cat || null,
        rarity: Number.isFinite(it.rarity) ? it.rarity : (held.rarity ?? null),
        nc: it.nc ?? held.nc ?? false,
        at: Date.now(),
      };
      // Written back only on a change, so idling on one page does not rewrite
      // the whole store every few seconds.
      if (
        held.qty !== next.qty || held.name !== next.name ||
        held.cat !== next.cat || held.rarity !== next.rarity
      ) {
        news = true;
      }
      items[it.id] = next;
    }
    if (news) writeJSON(ITEMS_KEY, items);
    return news;
  }

  function forgetItems(ids) {
    for (const id of ids) delete items[String(id)];
    writeJSON(ITEMS_KEY, items);
  }

  // Donation points, which is the other thing an SDB is worth: the Money Tree
  // and the soup kitchen pay in charity points rather than NP, and the table
  // of rarity bands below is NeoQuest.Guide's, kept exactly as their SDB
  // Sorter had it (see the header). Rarity is the only input, and the SDB
  // prints that itself.
  function donationPoints(rarity, name) {
    if (name === "Sticky Snowball") return 1;
    const r = Number.isFinite(rarity) ? rarity : 0;
    if (r < 80) return 3;
    if (r < 90) return 5;
    if (r < 98) return 8;
    if (r < 101) return 6;
    if (r < 102) return 1;
    if (r < 180) return 10;
    return 0;
  }

  // ------------------------------------------------------------- the settings

  // The breakdown's own sort, filters and switches. Kept apart from the price
  // cache and the item log because this is the only part of the store that is
  // a preference rather than data, and the only part worth keeping when the
  // rest is thrown away.
  const PREFS_KEY = "np_sdb_prefs";
  const PREFS = {
    sortBy: "stackValue",
    reverse: false,
    top: 50,
    name: "",
    cat: "",
    rarityMin: 0,
    rarityMax: 999,
    minValue: 0,
    // Both ends are "off" at 0, so a ceiling of nothing means no ceiling
    // rather than a filter that hides the whole box.
    maxValue: 0,
    hideNc: true,
    hideWorthless: true,
    hidePts: false,
    hideTotals: false,
    open: false,
  };
  const prefs = { ...PREFS, ...(readJSON(PREFS_KEY, null) || {}) };

  function setPref(key, value) {
    prefs[key] = value;
    writeJSON(PREFS_KEY, prefs);
    renderSheet();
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
  // written out. The troubleshooting page is theirs and is about their script
  // rather than this one, but a 401 is the one answer where the reader has
  // somewhere to go, so the address stays in the wording - and writeNoteText
  // below turns it into a link on the way to the screen, since an address you
  // have to retype is barely an address at all.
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

  // The rest of what a row says about its item, for the breakdown. The page
  // prints all three in plain words - "Type: Clothes", "Rarity: R101
  // (special)" - so they are read as words rather than guessed at.
  function rowFacts(row) {
    const id = rowItemId(row);
    if (!id) return null;
    const rarity = row.querySelector(".sdb-item-rarity-text")?.textContent.match(/r\s*(\d{1,3})/i);
    const cat = row.querySelector(".sdb-item-meta")?.textContent.replace(/^\s*type:\s*/i, "").trim();
    return {
      id,
      qty: rowQtyFromMarkup(row),
      name: row.querySelector(".sdb-item-name")?.textContent.trim() || null,
      cat: cat || null,
      rarity: rarity ? Number(rarity[1]) : null,
    };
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

  // A note is a one-line string, written by a dozen call sites and read by
  // two of them - the bar's note and the red banner over the table. So the
  // link is made out of the text rather than threaded through every one of
  // those sites as a second argument: anything in a note naming a page on
  // itemdb is written out as a link to it.
  //
  // Bounded to their host deliberately. Some of these strings carry wording
  // from itemdb's own answer, and a linkifier that took any URL would let a
  // third party's text put a link of its choosing on a Neopets page. The host
  // is fixed here and only the path comes from the string, which is the same
  // trust this script already extends to every price cell's item link.
  //
  // The closing bracket and the full stop are kept out of the address: a
  // sentence ending "see itemdb.com.br/tools/troubleshooting." links the path
  // and leaves the stop as text, which is the difference between a link that
  // works and a 404.
  const URL_IN_TEXT = /\b(?:https?:\/\/)?itemdb\.com\.br(?:\/[^\s,;)]*[^\s,;).])?/gi;

  function writeNoteText(target, text) {
    const said = String(text || "");
    target.textContent = "";
    let at = 0;
    for (const match of said.matchAll(URL_IN_TEXT)) {
      if (match.index > at) {
        target.appendChild(document.createTextNode(said.slice(at, match.index)));
      }
      const shown = match[0];
      target.appendChild(
        link(/^https?:/i.test(shown) ? shown : `https://${shown}`, shown)
      );
      at = match.index + shown.length;
    }
    if (at < said.length) target.appendChild(document.createTextNode(said.slice(at)));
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
    const line = el("div");
    writeNoteText(line, message);
    note.appendChild(line);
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
    /* .idb-link is styled per place it appears rather than once, since a link
       in a price cell and a link in a red warning want different colours. In
       both of these it takes the colour of the text around it and earns its
       underline, which is the only thing left saying it is a link. */
    .idb-error .idb-link {
      color: inherit !important; text-decoration: underline !important;
    }
    #npsdb-note .idb-link {
      color: inherit !important; text-decoration: underline !important;
    }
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
      cursor: pointer !important;
      background: linear-gradient(#5b9bd9, #2367B5) !important;
      border-bottom: 1px solid #27486d !important;
      color: #fff !important; font: 13pt/1.15 ${CAFETERIA} !important;
      user-select: none !important;
    }
    #npsdb-title { flex: 1 1 auto !important; }
    /* The chevron points down while the breakdown is shut and up once it is
       open, turning rather than being swapped for a second shape. */
    #npsdb-chev {
      flex: none !important; display: flex !important; align-items: center !important;
      color: #fff !important; opacity: 0.9 !important;
      transition: transform 0.18s ease !important;
    }
    #npsdb-bar[data-open="1"] #npsdb-chev { transform: rotate(180deg) !important; }
    #npsdb-head:hover #npsdb-chev { opacity: 1 !important; }
    #npsdb-chev svg { display: block !important; }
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
    /* The house small button, which the breakdown's Copy uses. */
    .npsdb-mini {
      flex: none !important; cursor: pointer !important;
      margin: 0 !important; padding: 2px 10px 5px !important;
      font: 9pt/1.1 ${CAFETERIA} !important; color: #363636 !important;
      white-space: nowrap !important; outline: none !important;
      background: linear-gradient(#f6e250, #ebb233) !important;
      border: #fff solid 1px !important; border-radius: 15px !important;
      box-shadow: inset 0 0 0 1px rgba(246,226,80,1),
                  inset 0 -3px 2px 3px rgba(196,124,25,1),
                  inset 0 2px 0 1px rgba(253,249,220,1),
                  0 0 0 2px rgba(0,0,0,1) !important;
    }
    .npsdb-mini:hover, .npsdb-mini:focus {
      background: linear-gradient(#ffff54, #ffd328) !important;
    }
    /* Pushed to the right-hand end of the figures rather than sitting among
       them: it is the only thing on that line that does something. */
    #npsdb-copy {
      margin-left: auto !important;
      display: flex !important; align-items: center !important; gap: 5px !important;
    }
    #npsdb-copy svg { display: block !important; }

    /* ---- the breakdown ---- */
    /* Its own scroll, so a table of fifty rows does not push the SDB itself
       off the bottom of the page. The height is the sorter's 250px grown to
       fit the house row height. */
    #npsdb-sheet {
      background: #fff !important; border-top: 1px solid #bcd3ec !important;
      padding: 8px 10px 10px !important; max-height: 430px !important;
      overflow: auto !important; resize: vertical !important;
    }
    #npsdb-controls {
      display: flex !important; flex-wrap: wrap !important;
      align-items: center !important; gap: 6px 14px !important;
      padding-bottom: 7px !important; border-bottom: 1px solid #cfe0f2 !important;
    }
    .npsdb-ctl {
      display: flex !important; align-items: center !important; gap: 5px !important;
      font: 10.5px/1.4 ${MUSEO} !important; color: #4a5a6a !important;
    }
    .npsdb-ctl select,
    .npsdb-ctl input[type="text"],
    .npsdb-ctl input[type="number"] {
      font: 11.5px/1.3 ${MUSEO} !important; color: #22303f !important;
      border: 1px solid #b7c9dd !important; border-radius: 5px !important;
      padding: 1px 4px !important; background: #fff !important; margin: 0 !important;
    }
    .npsdb-ctl input[type="number"] { width: 62px !important; }
    .npsdb-ctl input[type="text"] { width: 120px !important; }
    .npsdb-ctl input[type="checkbox"] { width: 13px !important; height: 13px !important; margin: 0 !important; }
    #npsdb-sum {
      display: flex !important; align-items: center !important;
      flex-wrap: wrap !important;
      gap: 3px 18px !important; padding: 7px 0 !important;
      border-bottom: 1px solid #cfe0f2 !important;
      font: 10.5px/1.5 ${MUSEO} !important; color: #4a5a6a !important;
    }
    #npsdb-sum b {
      color: #1b4f85 !important; font: 11.5px/1.5 ${MONO} !important;
      font-variant-numeric: tabular-nums !important;
      font-feature-settings: "tnum" 1 !important;
    }
    #npsdb-table { width: 100% !important; border-collapse: collapse !important; }
    #npsdb-table th {
      position: sticky !important; top: 0 !important; z-index: 1 !important;
      background: #eaf2fb !important; cursor: pointer !important;
      text-align: left !important; padding: 4px 6px !important;
      border-bottom: 1px solid #bcd3ec !important;
      font: 11pt/1.1 ${CAFETERIA} !important; color: #1b4f85 !important;
      white-space: nowrap !important;
    }
    #npsdb-table th:hover { background: #dce8f6 !important; }
    #npsdb-table th[data-dir]::after { content: attr(data-dir) !important; opacity: 0.75 !important; }
    #npsdb-table td {
      padding: 3px 6px !important; border-top: 1px solid #eef4fb !important;
      font: 11px/1.45 ${MUSEO} !important; color: #333 !important;
      vertical-align: middle !important;
    }
    #npsdb-table tbody tr:nth-child(even) td { background: #f6f9fd !important; }
    #npsdb-table tbody tr:hover td { background: #eaf2fb !important; }
    /* Every figure in the breakdown is in a column of figures, so all of them
       are monospaced and right-aligned. */
    #npsdb-table td.n {
      text-align: right !important; color: #1b4f85 !important;
      font: 11px/1.45 ${MONO} !important;
      font-variant-numeric: tabular-nums !important;
      font-feature-settings: "tnum" 1 !important;
    }
    /* The forget column: as narrow as its one button, hard right. */
    #npsdb-table td.drop, #npsdb-table th:last-child {
      width: 1% !important; text-align: right !important;
      white-space: nowrap !important; padding-right: 4px !important;
    }
    #npsdb-table a { color: #2367B5 !important; text-decoration: none !important; }
    #npsdb-table a:hover { text-decoration: underline !important; }
    .npsdb-links {
      display: flex !important; flex-flow: row nowrap !important;
      align-items: center !important; gap: 4px !important;
    }
    .npsdb-links img, .npsdb-links svg {
      width: 16px !important; height: 16px !important; display: block !important;
    }
    .npsdb-drop {
      cursor: pointer !important; background: none !important; border: 0 !important;
      padding: 0 !important; color: #7b8aa0 !important; line-height: 1 !important;
      font: 11px/1 ${MUSEO} !important;
    }
    .npsdb-drop:hover { color: #a94442 !important; }
    #npsdb-empty {
      padding: 10px 2px !important; color: #4a5a6a !important;
      font: 11px/1.5 ${MUSEO} !important;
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

  // Under the SDB's own description - "Your Safety Deposit Box holds items you
  // want to keep safe..." - which is where the page stops explaining itself
  // and starts being a table, and so the place a thing about the table
  // belongs.
  //
  // That paragraph is inside the page's own framework, which owns every node
  // under it and throws away anything of ours when it redraws. The header is
  // the one part it never redraws - nothing in it is bound to anything that
  // changes - so the bar survives there, and keepUp puts it back if a rewrite
  // ever does take it. Where the paragraph is missing the bar goes above the
  // app root instead, which is nobody's but ours.
  const SEL_DESC = ".sdb-header-description";

  function place() {
    const under = document.querySelector(SEL_DESC);
    if (under) {
      under.insertAdjacentElement("afterend", bar);
      return;
    }
    const before =
      document.getElementById("sdb-vue-app") ||
      document.querySelector(".sdb-header-bar") ||
      document.querySelector(SEL.table);
    if (before?.parentNode) before.parentNode.insertBefore(bar, before);
    else (document.body || document.documentElement).appendChild(bar);
  }

  function build() {
    injectStyles();

    bar = el("div");
    bar.id = "npsdb-bar";

    // The whole head is the control: click anywhere along it to open or shut
    // the breakdown. A header that is a button needs to say so, hence the
    // role, the tab stop and the keyboard handler - and the chevron, which is
    // the only part of it that tells you which way it will go.
    const head = el("div");
    head.id = "npsdb-head";
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    head.setAttribute("aria-expanded", prefs.open ? "true" : "false");
    head.title = "Show or hide the breakdown of everything in your SDB";

    const dot = el("span");
    dot.id = "npsdb-dot";
    const title = el("span", null, "SDB Pricer");
    title.id = "npsdb-title";

    const chev = el("span");
    chev.id = "npsdb-chev";
    // Font Awesome's chevron, drawn rather than fetched. The house style's
    // reason holds here as much as anywhere: a stylesheet and a webfont on
    // every page of the SDB, for one arrow, is a poor trade, and a font that
    // arrives late or 404s leaves a box where the arrow was. The path is a
    // plain two-stroke chevron at the same weight, and it turns rather than
    // being swapped for a second icon.
    chev.innerHTML =
      '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">'
      + '<path d="M3.5 6 L8 10.5 L12.5 6" fill="none" stroke="currentColor"'
      + ' stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    head.appendChild(dot);
    head.appendChild(title);
    head.appendChild(chev);
    head.addEventListener("click", toggleSheet);
    head.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        toggleSheet();
      }
    });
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
    bar.appendChild(buildSheet());
    bar.dataset.open = prefs.open ? "1" : "0";
    place();
  }

  // The figure in full, where the corner panel would have had to shorten it.
  function toggleSheet() {
    prefs.open = !prefs.open;
    writeJSON(PREFS_KEY, prefs);
    sheet.hidden = !prefs.open;
    bar.dataset.open = prefs.open ? "1" : "0";
    bar.querySelector("#npsdb-head")?.setAttribute("aria-expanded", prefs.open ? "true" : "false");
    renderSheet();
  }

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
    writeNoteText(elNote, text);
    elNote.hidden = !text;
    bar.dataset.kind = kind || "info";
  }

  // What the button says while a walk is on: the page it is reading, so the
  // one control you are looking at is also the one telling you it is working.
  let progress = "";

  function render() {
    if (!bar) build();
    bar.dataset.running = walking ? "1" : "0";
    btn.textContent = walking ? `Stop${progress ? ` (${progress})` : ""}` : "Scan Full SDB";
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
  // How far along the whole walk is, which is what the track shows once the
  // SDB has said how many pages it has. Before that there is no fraction to
  // draw, and the wait drains it instead.
  function setProgress(done, total) {
    if (!elFill) return;
    const part = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
    elFill.style.transform = `scaleX(${part.toFixed(4)})`;
  }

  function drawnWait(ms, animate = true) {
    return new Promise((resolve) => {
      const started = Date.now();
      const token = runToken;
      let frame = 0;

      function draw() {
        if (!animate) return;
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
        if (animate) elFill.style.transform = "scaleX(0)";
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
    const rarity = Number(raw.obj_rarity ?? raw.rarity ?? NaN);
    return {
      id: String(id),
      qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
      // Everything below is the SDB's own description of the item, taken
      // where it offers it. None of it is required: an SDB that stops sending
      // a category costs the breakdown a column, not a figure.
      name: raw.obj_name || raw.name || null,
      cat: raw.type_name || raw.category || null,
      rarity: Number.isFinite(rarity) ? rarity : null,
      nc: raw.is_nc ?? raw.isNC ?? null,
    };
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
    const items = rows.map(rowFacts).filter(Boolean);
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

    // A page read out of its own markup logs what it can see, the same as a
    // page that announced itself through the feed.
    if (!sawFeed) {
      logItems(sdbRows().map(rowFacts).filter(Boolean));
      renderSheet();
    }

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
      renderSheet();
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
    progress = "";
    runToken += 1;
    elFill.style.transform = "scaleX(0)";
    setNote("Stopped.", "info");
    render();
  }

  // The SDB's own controls, where it has them: the page-size dropdown and
  // the Next button. Found by what they say rather than by position - the
  // dropdown is the one whose options are page sizes, which is the only
  // select on the page that could be mistaken for anything else.
  function pageSizeSelect() {
    for (const select of document.querySelectorAll(".sdb-filters select, select.sdb-select")) {
      const options = [...select.options];
      if (options.length && options.every((o) => /per page|^\d+$/i.test(o.textContent.trim()))) {
        return select;
      }
    }
    return null;
  }

  // Which pool is on screen, for an SDB that serves markup and so has no
  // captured request to read it off. Same two answers as poolIn and the same
  // standing: a caption, except that the sweep below needs it to know what a
  // walk was a census of.
  function poolOnScreen() {
    for (const select of document.querySelectorAll(".sdb-filters select, select.sdb-select")) {
      const said = String(select.value || "").trim().toLowerCase();
      if (said === "np" || said === "nc") return said.toUpperCase();
    }
    const q = new URL(location.href).searchParams;
    for (const key of POOL_KEYS) {
      const said = String(q.get(key) || "").trim().toLowerCase();
      if (said === "np" || said === "nc") return said.toUpperCase();
    }
    return "";
  }

  // Everything narrowing the SDB on screen that is not the pool: a category
  // picked, a search typed, either of them sitting in the address. A replay
  // inherits all of it (see readPage), so this is the list of reasons a walk
  // is a walk of a slice - which matters to the figure as a caveat and to the
  // sweep below as a veto.
  //
  // The pool is left out on purpose and handled separately: it is the one
  // filter the log can reverse, because every logged item records which side
  // of it the item is on.
  // A sort is not a filter: it changes the order of the box, not what is in
  // it, so a walk made under one still sees everything. Worth recognising
  // rather than lumping in with the rest, because a sort dropdown mistaken
  // for a category would veto every sweep there will ever be, and the symptom
  // would be nothing happening - see the console line in finishWalk.
  const SORTISH = /\bsort|\border\b|ascend|descend|a\s*-\s*z|z\s*-\s*a|high to low|low to high/i;

  // The SDB's "remove as" picker, which lives in the filter row and is not a
  // filter: it says where a removed item goes, not what the list shows. Its
  // options are Inventory, Shop, Gallery and the rest, which look exactly
  // like categories and are nothing of the kind. A real scan of a whole SDB -
  // 22 pages, 3,167 items, walked to the last page - reported itself
  // "filtered to Inventory" and swept none of the 24 items that had left.
  // These are the class names this script's own stylesheet already knows it
  // by, since it restyles them.
  const NOT_A_FILTER = ".sdb-as-native, .sdb-as-trigger, [class*='sdb-as-']";

  // What a filter looks like from the outside, used as a positive test rather
  // than as another thing to exclude. A filter has to offer not filtering, so
  // it has an "All" in it; a destination picker has no such option, and
  // neither has anything else that is not a filter. That, or a name that says
  // what it is outright.
  //
  // The direction matters: a control this cannot recognise is left out of the
  // list rather than treated as a filter. Vetoing a sweep is how the box goes
  // back to being pruned by hand, which is the thing the sweep exists to stop,
  // and a wrongly swept log is refilled by the next scan, since the log is a
  // copy of the box and the box is the original.
  const FILTERISH = /categor|filter|search|query|keyword|rarity/i;
  const ALL_OPTION = /^\s*(all|any|every|everything)\b|^\s*[-\u2013\u2014]+\s*$/i;

  function looksLikeFilter(select) {
    const named = [
      select.name || "", select.id || "", select.className || "",
      select.getAttribute("aria-label") || "",
    ].join(" ");
    if (FILTERISH.test(named)) return true;
    return [...select.options].some((o) => ALL_OPTION.test(o.textContent.trim()));
  }

  function isSortControl(select) {
    const named = [
      select.name || "", select.id || "", select.className || "",
      select.getAttribute("aria-label") || "",
    ].join(" ");
    if (SORTISH.test(named)) return true;
    const options = [...select.options].map((o) => o.textContent.trim());
    return options.length > 1 && options.some((text) => SORTISH.test(text));
  }

  function narrowingFilters() {
    const out = [];
    const size = pageSizeSelect();
    // Every way the SDB's own controls spell "not narrowing anything": an
    // empty value, a zero, an "All", or the NP/NC tab, which is handled
    // separately and must not read as a category here. The tab is matched on
    // its wording as well as its value, since a layout that numbers its
    // options would otherwise veto every sweep for the sake of a control the
    // sweep already understands.
    const POOL_WORDS = /^\s*(np|nc)\b|\b(np|nc) items?\b|neopoints?|neocash/i;
    const notFiltering = (value, text) =>
      !value
      || value === "0"
      || POOL_WORDS.test(value)
      || POOL_WORDS.test(text)
      || /^(all|any|every|none|choose|select|-+)\b/i.test(text);
    for (const select of document.querySelectorAll(".sdb-filters select, select.sdb-select")) {
      if (select === size || isSortControl(select)) continue;
      if (select.matches(NOT_A_FILTER) || select.closest(NOT_A_FILTER)) continue;
      if (!looksLikeFilter(select)) continue;
      const value = String(select.value || "").trim();
      const text = (select.selectedOptions?.[0]?.textContent || "").trim();
      if (notFiltering(value, text)) continue;
      out.push(text || value);
    }
    // The SDB's search box by its own class, which is what the stylesheet
    // above restyles it by, plus any other text box in the filter row. The
    // quantity inputs are in the table rather than the filter row, so they
    // are not in scope here.
    for (const input of document.querySelectorAll(
      '.sdb-search-input, .sdb-filters input[type="text"], .sdb-filters input[type="search"]'
    )) {
      const typed = String(input.value || "").trim();
      if (typed) out.push(`"${typed}"`);
    }
    const q = new URL(location.href).searchParams;
    for (const key of ["category", "obj_type", "type", "search", "query", "name", "keyword"]) {
      const value = String(q.get(key) || "").trim();
      if (notFiltering(value, value)) continue;
      out.push(`${key}=${value}`);
    }
    return [...new Set(out)];
  }

  const nextButton = () => document.querySelector(".sdb-pagination-next");
  const firstPageButton = () =>
    [...document.querySelectorAll(".sdb-pagination-btn")].find(
      (b) => b.textContent.trim() === "1"
    );

  // Items the SDB has stopped having.
  //
  // The log is written to and never pruned, so anything taken out of the box -
  // sold, donated, dropped on the Money Tree, moved to a pet - stayed in the
  // breakdown and in its total until the cross on its row was pressed. One
  // cross per item is the wrong price for a walk that already knows: a walk
  // that ran to the end of the SDB has just seen everything in it, so what it
  // did not see is not there.
  //
  // Two things bound that claim, and both are the difference between pruning
  // and losing data.
  //
  // A walk only knows about what it covered. A replay inherits the filters on
  // screen, so a walk made with a category picked or a search typed has seen a
  // slice, and a slice cannot say an item is gone - only that it is not in the
  // slice. Those walks sweep nothing. The pool is the exception: NP/NC is one
  // filter the log can reverse, since every item records its side, so an
  // NP-only walk retires NP items and leaves the NC side exactly as it was.
  //
  // And a walk has to have reached the end. `ended` is the walk's own word for
  // that - the page after the last one, or the SDB serving its last page again
  // - and a walk that stopped on the page budget, on a page that would not
  // turn, or on an error has it false. Those are the walks that have seen part
  // of the SDB without knowing it, which is exactly the walk that would
  // retire half the box.
  function unseenIds(seen, pool) {
    const gone = [];
    for (const [id, held] of Object.entries(items)) {
      if (seen.has(id)) continue;
      if (pool === "NP" && held.nc) continue;
      if (pool === "NC" && !held.nc) continue;
      gone.push(id);
    }
    return gone;
  }

  function retireUnseen(seen, pool) {
    const gone = unseenIds(seen, pool);
    if (!gone.length) return gone;
    // Named in the console rather than only counted. A figure that drops by
    // 400,000 NP wants a list of what left it, and the names are the one
    // thing the log keeps that the id does not say.
    console.info(
      `${TAG} scan: ${gone.length} item${gone.length === 1 ? "" : "s"} no longer in the SDB`
      + ` \u2014 ${gone.map((id) => items[id]?.name || id).join(", ")}`
    );
    forgetItems(gone);
    return gone;
  }

  // Both halves of a scan end the same way, so they end in one place.
  function finishWalk(token, out) {
    cacheSave();
    if (token !== runToken) return;

    const { pages, seen, trouble, stuck, empty, ended, guessed, pricedAll } = out;

    let total = 0;
    let unpriced = 0;
    for (const [id, qty] of seen) {
      const rec = cached(id);
      if (!rec) unpriced += 1;
      total += rowValue(rec, qty);
    }

    walking = false;
    progress = "";
    // Left full where the walk ran to the end, cleared where it did not: the
    // bar is the last thing still saying what happened once the note has
    // been read and forgotten.
    if (trouble || empty || stuck) elFill.style.transform = "scaleX(0)";
    else setProgress(1, 1);

    if (trouble) {
      setNote(trouble, "warn");
    } else if (empty) {
      setNote(
        feed
          ? "The SDB sent back no items for page 1. Reload the page and try again."
          : "Nothing to scan yet \u2014 this page has not shown the script its items."
          + " Reload the SDB and press it again.",
        "warn"
      );
      console.warn(`${TAG} scan: the first page came back with no items`);
    } else if (stuck) {
      setNote(
        `Read one page of ${seen.size} items \u2014 the SDB would not turn the page.`,
        "warn"
      );
    } else {
      // What this walk was a census of, which decides whether it can retire
      // anything. Read now rather than at the start: these are the controls
      // on screen, and the walk did not change them.
      const pool = feed?.pool || poolOnScreen();
      const narrowed = narrowingFilters();
      // A census of the SDB, or of one pool of it: the only kind of walk that
      // can say an item has left.
      const census = !!(ended && seen.size && !narrowed.length);
      const gone = census ? retireUnseen(seen, pool) : [];
      // Why nothing was swept, where something could have been. The whole
      // point of the sweep is not having to prune by hand, so a sweep that
      // quietly never runs is the failure worth being able to diagnose from a
      // console line rather than from a figure that stays wrong.
      const strays = census ? [] : unseenIds(seen, pool);
      if (strays.length) {
        console.info(
          `${TAG} scan: ${strays.length} logged item${strays.length === 1 ? "" : "s"} were not`
          + ` seen, and are kept because this walk was not a census of the box \u2014 `
          + (narrowed.length
            ? `it was filtered to ${narrowed.join(", ")}`
            : "it did not reach the end of the SDB")
        );
      }

      const caveats = [];
      if (pool) caveats.push(`${pool} only`);
      if (narrowed.length) caveats.push(`filtered to ${narrowed.join(", ")}`);
      if (strays.length) {
        caveats.push(`${intl.format(strays.length)} not seen, kept`);
      }
      if (guessed) caveats.push("quantities read off the markup");
      if (unpriced) caveats.push(`${intl.format(unpriced)} with no price`);
      // Said in the note and not only in the console: a total that has just
      // dropped should say why on the face of the panel.
      if (gone.length) {
        caveats.push(`${intl.format(gone.length)} no longer there, dropped`);
      }
      setNote(
        `${pages} page${pages === 1 ? "" : "s"}, ${intl.format(seen.size)} items`
        + (caveats.length ? ` (${caveats.join(", ")})` : ""),
        "done"
      );
      setFigure(vSdb, total);
      // Only a walk that ran to the end of the SDB is the SDB's total. A walk
      // that stopped on a cap, or on a page that would not turn, is a part of
      // it, and saving a part as the whole would have the bar quoting it back
      // for days.
      if (ended && pricedAll && seen.size) {
        writeJSON(SCAN_KEY, {
          at: Date.now(), pages, items: seen.size, total, guessed, pool,
        });
      }
      console.info(`${TAG} walked ${pages} pages, ${seen.size} items, ${intl.format(total)} NP`);
    }
    renderSheet();
    render();
  }

  async function startWalk() {
    if (walking) return;

    walking = true;
    runToken += 1;
    const token = runToken;
    render();

    // On screen where the SDB's own controls are there to be used, and in
    // the background where they are not. The on-screen scan is the slower of
    // the two and the one worth having: it sets the page size, turns the
    // pages, and lets the SDB draw each one, so what the figures say is also
    // what the table shows. The background walk asks for the same pages
    // without moving the view, which is all that is left when there is no
    // pager to press.
    const onScreen = CONFIG.VISIBLE_SCAN && !!nextButton() && !!feed;
    console.info(
      `${TAG} scan: ${onScreen
        ? "turning the SDB's own pages"
        : feed
          ? `replaying ${feed.method} ${feed.url.replace(/^https?:\/\/[^/]+/, "")}`
          : "no item request captured - will try this page's own address"}`
    );

    finishWalk(token, onScreen ? await screenWalk(token) : await replayWalk(token));
  }

  async function replayWalk(token) {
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
    let empty = false;
    // How many pages the SDB says it has, once it has said so. Until then the
    // walk is going until something stops it, which is what the note shows.
    let says = 0;
    // What the walk has priced so far, and whether every page's prices came
    // back. Both used to be worked out after the last page; they are kept as
    // the walk goes now, because the whole point is that the figures move.
    let running = 0;
    let pricedAll = true;

    // A page that never answers would otherwise hold the walk open with no
    // sign of it: the button would read "Stop (page 4 of 21)" for the rest of
    // the afternoon. Thirty seconds is far longer than the SDB has ever taken
    // and short enough to be noticed.
    const PAGE_TIMEOUT_MS = 30_000;
    const inTime = (work, page) =>
      Promise.race([
        work,
        new Promise((_, no) =>
          setTimeout(() => no(new Error(`page ${page} did not answer in 30s`)), PAGE_TIMEOUT_MS)
        ),
      ]);

    for (let i = 0; i < CONFIG.MAX_PAGES; i++) {
      if (token !== runToken) break;
      progress = `page ${i + 1}${says ? ` of ${says}` : ""}`;
      render();
      setNote(`Reading ${progress}\u2026`, "info");

      let got;
      try {
        got = await inTime(readPage(i, perPage), i + 1);
      } catch (err) {
        trouble = err.message;
        console.warn(`${TAG} scan: ${err.message}`);
        break;
      }
      if (token !== runToken) break;

      // One line a page. A walk of a full SDB is twenty-odd lines, which is
      // worth it the first time something goes wrong halfway through and the
      // only other record is a button that has stopped counting.
      console.info(
        `${TAG} scan: page ${i + 1}${says ? ` of ${says}` : ""}`
        + ` \u2014 ${got.items.length} item${got.items.length === 1 ? "" : "s"}`
      );

      if (!got.items.length) {
        // Nothing on the very first page is not the end of the SDB: it is the
        // walk having nothing to walk.
        if (i === 0) empty = true;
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
      logItems(got.items);
      if (i === 0 && got.items.length) perPage = got.items.length;
      if (got.pages) says = got.pages;
      if (got.guessed) guessed = true;
      const fresh = [];
      for (const it of got.items) {
        if (!seen.has(it.id)) fresh.push(it.id);
        seen.set(it.id, Math.max(seen.get(it.id) || 0, it.qty));
      }

      // Priced here rather than at the end, so the figures move while the
      // walk runs instead of everything arriving at once two minutes later.
      // It is the same number of items either way - itemdb counts items, not
      // requests - and a page's worth is already about half a chunk.
      for (let at = 0; at < fresh.length && token === runToken; at += CONFIG.CHUNK) {
        try {
          const prices = await fetchPrices(fresh.slice(at, at + CONFIG.CHUNK));
          for (const [id, item] of Object.entries(prices)) cachePut(id, item);
        } catch (err) {
          trouble = err.message;
          pricedAll = false;
          break;
        }
      }
      if (trouble) break;
      if (token !== runToken) break;
      cacheSave();

      // And now everything on screen can move: the running total, the item
      // count, the breakdown's rows, and the track.
      running = 0;
      for (const [id, qty] of seen) running += rowValue(cached(id), qty);
      setFigure(vSdb, running);
      setNote(
        `Page ${i + 1}${says ? ` of ${says}` : ""} \u2014 ${intl.format(seen.size)} items,`
        + ` ${intl.format(running)} NP so far`,
        "info"
      );
      setProgress(i + 1, says || i + 2);
      renderSheet();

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
      // The track is showing how far through the SDB the walk is, so the
      // wait does not also drain it; where the SDB has not said how many
      // pages it has, there is no fraction to show and the wait draws it.
      await drawnWait(waitSpan(), !says);
    }

    return { pages, seen, trouble, stuck, empty, ended, guessed, pricedAll };
  }

  // How many pages the pager says there are: its own total where it prints
  // one, the highest numbered button otherwise, and one page where there is
  // no pager at all.
  function pagesOnScreen() {
    const printed = document.querySelector(".sdb-pagination-jump-total");
    const said = printed && Number(printed.textContent.replace(/\D/g, ""));
    if (Number.isFinite(said) && said > 0) return said;
    const numbered = [...document.querySelectorAll(".sdb-pagination-btn")]
      .map((b) => Number(b.textContent.trim()))
      .filter(Number.isFinite);
    return numbered.length ? Math.max(...numbered) : 1;
  }

  // Which page the pager says is the current one, and how many rows the SDB
  // has drawn. Between them they are how a turn is noticed: the request is
  // the usual sign of one, but a page the SDB already holds arrives without
  // one, and the table changing is the thing that actually matters.
  function activePage() {
    const button = document.querySelector(".sdb-pagination-btn.active");
    const said = button && Number(button.textContent.trim());
    return Number.isFinite(said) ? said : 0;
  }

  const firstRowId = () => {
    const rows = sdbRows();
    for (const row of rows) {
      const id = rowItemId(row);
      if (id) return id;
    }
    return null;
  };

  // Waits for the SDB to show a different page: a new reply, a new page
  // number, or a different first row - whichever happens first. Polled
  // rather than hooked, because the three can arrive in any order and in a
  // page the SDB had in hand, two of them never arrive at all.
  async function waitForTurn(was, ms = 25_000) {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      await new Promise((r) => setTimeout(r, 200));
      if (
        feedTick !== was.tick ||
        (activePage() && activePage() !== was.page) ||
        (firstRowId() && firstRowId() !== was.first)
      ) {
        // A moment for the rest of the rows to land behind the first.
        await new Promise((r) => setTimeout(r, 350));
        return true;
      }
    }
    return false;
  }

  const snapshot = () => ({ tick: feedTick, page: activePage(), first: firstRowId() });

  // The scan you can watch: it sets the SDB's page size to the largest it
  // offers, turns its pages with its own Next button, and lets the SDB draw
  // each one. Nothing here fetches a page - the SDB's own request does that,
  // the watcher picks it up, and the ordinary pricing path prices what has
  // appeared - so this half of the script does little more than press things
  // and wait.
  //
  // What it counts is what is on the table in front of you, read back out of
  // the rows. The reply would be richer, but a page the SDB had in hand
  // arrives without a reply at all, and a scan that counted only replies
  // would skip those pages in silence.
  async function screenWalk(token) {
    const seen = new Map();
    let pages = 0;
    let trouble = null;
    let ended = false;
    let empty = false;
    let running = 0;
    let why = "the last page";

    try {
      // The page size first, because every page turned at thirty is five
      // turns that could have been one. The SDB keeps its own list of sizes
      // and ignores anything else, so the largest it offers is the one to
      // ask for.
      const select = pageSizeSelect();
      const sizes = select
        ? [...select.options].map((o) => Number(o.value)).filter((n) => Number.isFinite(n) && n > 0)
        : [];
      const biggest = sizes.length ? Math.max(...sizes) : 0;
      if (select && biggest && Number(select.value) !== biggest) {
        setNote(`Setting the page size to ${biggest}…`, "info");
        const was = snapshot();
        select.value = String(biggest);
        // Both events, because a framework may be listening for either.
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
        await waitForTurn(was);
      }

      // And start at the beginning, wherever you happened to be.
      const first = firstPageButton();
      if (first && !first.classList.contains("active")) {
        setNote("Back to page one…", "info");
        const was = snapshot();
        first.click();
        await waitForTurn(was);
      }
    } catch (err) {
      console.warn(`${TAG} scan: ${err.message}`);
      return {
        pages: 0, seen, trouble: err.message,
        stuck: false, empty: false, ended: false, guessed: false, pricedAll: false,
      };
    }

    while (token === runToken && pages < CONFIG.MAX_PAGES) {
      // What the SDB has just drawn, read off the rows. The reply that drew
      // them has already been logged with more in it than this; this is the
      // count, and the count is of what is actually on screen.
      await lastPricing;
      if (token !== runToken) break;

      const facts = sdbRows().map(rowFacts).filter(Boolean);
      if (!facts.length) {
        if (!pages) empty = true;
        ended = true;
        why = "an empty page";
        break;
      }
      logItems(facts);

      pages += 1;
      for (const it of facts) seen.set(it.id, Math.max(seen.get(it.id) || 0, it.qty));

      const says = pagesOnScreen();
      const here = activePage() || pages;
      running = 0;
      for (const [id, qty] of seen) running += rowValue(cached(id), qty);
      setFigure(vSdb, running);
      progress = `page ${here}${says > 1 ? ` of ${says}` : ""}`;
      render();
      setNote(
        `Page ${here}${says > 1 ? ` of ${says}` : ""} — ${intl.format(seen.size)} items,`
        + ` ${intl.format(running)} NP so far`,
        "info"
      );
      setProgress(here, says);
      renderSheet();
      console.info(
        `${TAG} scan: page ${here}${says > 1 ? ` of ${says}` : ""}`
        + ` — ${facts.length} item${facts.length === 1 ? "" : "s"},`
        + ` ${seen.size} so far`
      );

      if (seen.size >= CONFIG.MAX_ITEMS) {
        why = "the item cap";
        break;
      }
      if (says > 1 && here >= says) {
        ended = true;
        why = "the last page";
        break;
      }

      const next = nextButton();
      if (!next) {
        ended = true;
        why = "no Next button";
        break;
      }
      if (next.disabled) {
        ended = true;
        why = "Next was disabled";
        break;
      }

      await drawnWait(waitSpan(), says <= 1);
      if (token !== runToken) break;

      const was = snapshot();
      next.click();
      if (!(await waitForTurn(was))) {
        trouble = `the SDB did not turn past page ${here}`;
        why = "the page did not turn";
        console.warn(`${TAG} scan: ${trouble}`);
        break;
      }
    }

    console.info(
      `${TAG} scan: stopped after ${pages} page${pages === 1 ? "" : "s"} — ${
        token === runToken ? why : "you pressed Stop"
      }`
    );

    // Put the view back where it was found. One more page turn, which is
    // cheap against being left on page twenty-one of your own SDB.
    const back = firstPageButton();
    if (token === runToken && back && !back.classList.contains("active")) back.click();

    return { pages, seen, trouble, stuck: false, empty, ended, guessed: false, pricedAll: !trouble };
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

  // Counted up every time the SDB answers with items. The on-screen scan
  // watches this rather than holding a promise, because a reply is only one
  // of the two ways a page can turn: a page the SDB already has in hand
  // arrives with no request at all, and a scan waiting for a request that
  // never comes would stop after the first page with nothing to show for
  // itself.
  let feedTick = 0;
  let lastFeedItems = [];
  // The pricing that the last page kicked off, so a scan can wait for the
  // figures rather than reading them a moment too early.
  let lastPricing = Promise.resolve();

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
    // The SDB has just described a page of its own contents, which is the
    // cheapest the breakdown's figures ever get: no request of ours, and the
    // name, category and rarity included.
    logItems(items);
    renderSheet();
    sawFeed = true;
    lastFeedItems = items;
    feedTick += 1;
    // The reply can beat the table it is going to fill, so the pricing waits
    // for rows to exist rather than assuming they do.
    whenTable(() => {
      lastPricing = priceOnScreen();
    });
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

  // --------------------------------------------------------------- the breakdown
  //
  // The sorter half: one row per item the SDB has been seen to hold, with what
  // it is worth, what it is worth donated, and the sum of both. See the header
  // for whose idea this was.
  //
  // It reads the two stores and nothing else. The item log is what the SDB
  // said; the price cache is what itemdb said; neither is fetched here, so
  // sorting a column or typing in a filter costs nothing but a redraw.

  // The Super Shop Wizard cannot search these, so their row links to the
  // ordinary wizard instead - and the second list is the exceptions to the
  // first, which are searchable despite the name. Both are NeoQuest.Guide's
  // lists, kept as they had them.
  const NO_SSW = [
    "Average Nerkmid", "Lesser Nerkmid", "Aluminium Nerkmid", "Good Nerkmid",
    "Super Nerkmid", "Ultimate Nerkmid", "Ultra Nerkmid", "Normal Platinum Nerkmid",
    "Normal Golden Nerkmid", "Copper Nerkmid", "Basic Golden Nerkmid",
    "Basic Platinum Nerkmid", "Ultra Golden Nerkmid", "Golden Nerkmid X",
    "Ultra Platinum Nerkmid", "Platinum Nerkmid X", "Golden Nerkmid XX",
    "Magical Golden Nerkmid", "Platinum Nerkmid XX", "Magical Platinum Nerkmid",
    "Paint Brush", "Secret Laboratory Map", "Transmogrification Potion",
  ];
  const SSW_ANYWAY = [
    "Candy Paint Brush", "Valentine Paint Brush", "Dimensional Paint Brush",
    "Elderly Petpet Paint Brush", "Eventide Petpet Paint Brush",
    "Lutari Transmogrification Potion", "Magma Petpet Paint Brush",
    "Marble Paint Brush", "Nimmo Transmogrification Potion", "Oil Paint Brush",
    "Origami Paint Brush", "Pastel Paint Brush", "Polka Dot Paint Brush",
    "Poogle Transmogrification Potion", "Spring Petpet Paint Brush",
    "Stealth Paint Brush", "Stealthy Petpet Paint Brush", "Steampunk Paint Brush",
    "Toy Paint Brush", "Valentine Petpet Paint Brush",
    "Vandagyre Transmogrification Potion", "Woodland Petpet Paint Brush",
    "25th Anniversary Paint Brush",
  ];

  const hasSSW = () => !!document.querySelector(".navsub-ssw-icon__2020");
  const canSSW = (name) =>
    hasSSW() && (!NO_SSW.some((n) => name.includes(n)) || SSW_ANYWAY.some((n) => name.includes(n)));

  // The page's own Super Shop Wizard, opened and filled rather than searched:
  // the search is the user's click, which is where this script stops.
  function openSSW(name) {
    const widget = document.querySelector("#ssw__2020");
    if (!widget) return;
    widget.style.display = "block";
    const field = widget.querySelector("#searchstr");
    const how = widget.querySelector("#ssw-criteria");
    if (field) field.value = name;
    if (how) how.value = "exact";
  }

  const plus = (name) => encodeURIComponent(name.trim()).replace(/%20/g, "+");
  const slugOf = (row) => row.slug || row.name.trim().toLowerCase().replace(/\s+/g, "-");

  function breakdownRows() {
    const out = [];
    for (const [id, held] of Object.entries(items)) {
      const rec = cached(id);
      const qty = Number.isFinite(held.qty) ? held.qty : 1;
      // A price is a price only where itemdb has one and the item is an NP
      // item: a no-trade item and an item nobody has priced both come back
      // with nothing, and neither is worth zero.
      const value =
        rec && rec.type === "np" && Number.isFinite(rec.price?.value) ? rec.price.value : null;
      const rarity = Number.isFinite(held.rarity) ? held.rarity : rec?.rarity ?? null;
      const name = held.name || rec?.name || `Item ${id}`;
      const points = donationPoints(rarity, name);
      out.push({
        id,
        name,
        slug: rec?.slug || null,
        cat: held.cat || null,
        rarity,
        qty,
        nc: held.nc ?? rec?.type === "nc",
        value,
        stackValue: value === null ? null : value * qty,
        cc: points,
        stackCc: points * qty,
        ncMin: rec?.ncValue?.min ?? null,
        known: !!rec,
      });
    }
    return out;
  }

  function filterRows(rows) {
    const name = prefs.name.trim().toLowerCase();
    const cat = prefs.cat.trim().toLowerCase();
    return rows.filter((row) => {
      if (prefs.hideNc && row.nc) return false;
      if (prefs.hideWorthless && !(row.value > 0)) return false;
      if (name && !row.name.toLowerCase().includes(name)) return false;
      if (cat && !(row.cat || "").toLowerCase().includes(cat)) return false;
      if (Number.isFinite(row.rarity)) {
        if (row.rarity < prefs.rarityMin || row.rarity > prefs.rarityMax) return false;
      }
      if (prefs.minValue > 0 && !(row.value >= prefs.minValue)) return false;
      if (prefs.maxValue > 0 && !(row.value <= prefs.maxValue)) return false;
      return true;
    });
  }

  // Nothing known sorts last whichever way the column is pointing: an unpriced
  // item at the top of a list sorted by value would be the loudest thing in
  // the table and the least informative.
  function sortRows(rows) {
    const key = prefs.sortBy;
    const dir = prefs.reverse ? -1 : 1;
    const text = key === "name" || key === "cat";
    return rows.slice().sort((a, b) => {
      if (text) {
        const left = String(a[key] ?? "").toLowerCase();
        const right = String(b[key] ?? "").toLowerCase();
        return dir * left.localeCompare(right);
      }
      const left = a[key];
      const right = b[key];
      const hasLeft = Number.isFinite(left);
      const hasRight = Number.isFinite(right);
      if (!hasLeft && !hasRight) return 0;
      if (!hasLeft) return 1;
      if (!hasRight) return -1;
      return dir * (right - left);
    });
  }

  function sumRows(rows) {
    return rows.reduce(
      (acc, row) => {
        acc.qty += row.qty;
        acc.value += row.stackValue || 0;
        acc.cc += row.stackCc || 0;
        if (!row.known) acc.unknown += 1;
        return acc;
      },
      { qty: 0, value: 0, cc: 0, unknown: 0 }
    );
  }

  // kind marks the two columns that are controls rather than figures: the
  // links, and the one at the far right that forgets a row. Those were one
  // column to begin with, which sat a button that throws data away beside
  // three that only open a page - too easy a thing to hit by accident.
  const COLUMNS = [
    { key: "name", label: "Item" },
    { key: "rarity", label: "Rarity", num: true },
    { key: "qty", label: "Qty", num: true },
    { key: "value", label: "NP", num: true },
    { key: "stackValue", label: "Stack NP", num: true },
    { key: "cc", label: "Pts", num: true, pts: true },
    { key: "stackCc", label: "Stack pts", num: true, pts: true },
    { key: "cat", label: "Type" },
    { key: "ncMin", label: "NC min", num: true, nc: true },
    { key: null, label: "Links", kind: "links" },
    { key: null, label: "", kind: "forget" },
  ];

  const shownColumns = () =>
    COLUMNS.filter((col) => !(col.nc && prefs.hideNc) && !(col.pts && prefs.hidePts));

  function cellText(row, col) {
    if (col.key === "name") return row.name;
    if (col.key === "cat") return row.cat || "—";
    const value = row[col.key];
    return Number.isFinite(value) ? intl.format(value) : "—";
  }

  function forgetFor(row) {
    const drop = el("button", "npsdb-drop", "\u00d7");
    drop.type = "button";
    drop.title = `Forget ${row.name} \u2014 for an item that has left the SDB`;
    drop.addEventListener("click", () => {
      forgetItems([row.id]);
      renderSheet();
    });
    return drop;
  }

  function linksFor(row) {
    const wrap = el("span", "npsdb-links");

    const idb = link(`${ITEMDB}/item/${slugOf(row)}${UTM}`, "");
    idb.title = "itemdb";
    const logo = document.createElement("img");
    logo.src = `${ITEMDB}/logo_icon.svg`;
    logo.alt = "itemdb";
    idb.appendChild(logo);
    wrap.appendChild(idb);

    const tp = link(
      `/island/tradingpost.phtml?type=browse&criteria=item_exact&search_string=${plus(row.name)}`,
      ""
    );
    tp.title = "Trading Post";
    const tpImg = document.createElement("img");
    tpImg.src = `${IMG_HOST}/themes/h5/basic/images/tradingpost-icon.png`;
    tpImg.alt = "TP";
    tp.appendChild(tpImg);
    wrap.appendChild(tp);

    if (canSSW(row.name)) {
      const ssw = el("button", "npsdb-drop");
      ssw.type = "button";
      ssw.title = "Super Shop Wizard";
      const sswImg = document.createElement("img");
      sswImg.src = `${IMG_HOST}/premium/shopwizard/ssw-icon.svg`;
      sswImg.alt = "SSW";
      ssw.appendChild(sswImg);
      ssw.addEventListener("click", () => openSSW(row.name));
      wrap.appendChild(ssw);
    } else {
      const sw = link(`/shops/wizard.phtml?string=${plus(row.name)}`, "");
      sw.title = "Shop Wizard";
      const swImg = document.createElement("img");
      swImg.src = `${IMG_HOST}/themes/h5/basic/images/shopwizard-icon.png`;
      swImg.alt = "SW";
      sw.appendChild(swImg);
      wrap.appendChild(sw);
    }

    return wrap;
  }

  // ------------------------------------------------------------ its controls

  let sheet = null;
  let elControls = null;
  let elSummary = null;
  let elCopy = null;
  let elTable = null;

  function ctl(label) {
    const wrap = el("label", "npsdb-ctl");
    if (label) wrap.appendChild(el("span", null, label));
    return wrap;
  }

  // The two selects that a column header can also change, kept so a click on
  // the header moves the dropdown with it rather than leaving the controls
  // describing a sort the table is no longer in.
  const synced = {};

  function pick(label, key, options) {
    const wrap = ctl(label);
    const select = document.createElement("select");
    synced[key] = select;
    for (const [value, text] of options) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      select.appendChild(option);
    }
    select.value = String(prefs[key]);
    select.addEventListener("change", () => setPref(key, select.value === "true" ? true : select.value === "false" ? false : select.value));
    wrap.appendChild(select);
    return wrap;
  }

  function number(label, key, width) {
    const wrap = ctl(label);
    const input = document.createElement("input");
    input.type = "number";
    input.value = String(prefs[key]);
    if (width) input.style.width = width;
    input.addEventListener("change", () => setPref(key, Number(input.value) || 0));
    wrap.appendChild(input);
    return wrap;
  }

  function text(label, key, placeholder) {
    const wrap = ctl(label);
    const input = document.createElement("input");
    input.type = "text";
    input.value = prefs[key];
    input.placeholder = placeholder || "";
    // On a pause rather than on a keystroke: the table is redrawn whole, and
    // redrawing it per letter is the one thing here that could feel slow.
    let timer = 0;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => setPref(key, input.value), 250);
    });
    wrap.appendChild(input);
    return wrap;
  }

  function tick(label, key) {
    const wrap = ctl(null);
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = !!prefs[key];
    input.addEventListener("change", () => setPref(key, input.checked));
    wrap.appendChild(input);
    wrap.appendChild(el("span", null, label));
    return wrap;
  }

  function buildSheet() {
    sheet = el("div");
    sheet.id = "npsdb-sheet";
    sheet.hidden = !prefs.open;

    elControls = el("div");
    elControls.id = "npsdb-controls";
    elControls.appendChild(
      pick("Sort by", "sortBy", [
        ["stackValue", "Stack NP"],
        ["value", "NP each"],
        ["stackCc", "Stack donation pts"],
        ["cc", "Donation pts each"],
        ["qty", "Quantity"],
        ["rarity", "Rarity"],
        ["ncMin", "NC value"],
        ["name", "Name"],
        ["cat", "Type"],
      ])
    );
    elControls.appendChild(
      pick("Order", "reverse", [["false", "High to low"], ["true", "Low to high"]])
    );
    elControls.appendChild(number("Rows", "top"));
    elControls.appendChild(text("Name", "name", "nerkmid"));
    elControls.appendChild(text("Type", "cat", "book"));
    elControls.appendChild(number("Rarity", "rarityMin"));
    elControls.appendChild(number("to", "rarityMax"));
    elControls.appendChild(number("Min NP", "minValue", "80px"));
    // Paired with Min NP the way "to" is paired with Rarity, and the same
    // width, so the two ends of a range line up rather than stepping.
    elControls.appendChild(number("Max NP", "maxValue", "80px"));
    elControls.appendChild(tick("Hide NC", "hideNc"));
    elControls.appendChild(tick("Hide unpriced", "hideWorthless"));
    elControls.appendChild(tick("Hide donation pts", "hidePts"));
    elControls.appendChild(tick("Hide totals", "hideTotals"));

    elSummary = el("div");
    elSummary.id = "npsdb-sum";

    // At the right-hand end of the figures, because the figures are what it
    // copies. The spreadsheet is drawn rather than fetched, for the reason
    // the chevron is - see the note on it above.
    elCopy = el("button", "npsdb-mini", "");
    elCopy.id = "npsdb-copy";
    elCopy.type = "button";
    elCopy.title = "Copies the rows below as tab-separated text, for a spreadsheet";
    elCopy.innerHTML =
      '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">'
      + '<rect x="1.7" y="2.5" width="12.6" height="11" rx="1.6" fill="none"'
      + ' stroke="currentColor" stroke-width="1.5"/>'
      + '<path d="M1.7 6.2h12.6M6.3 6.2v7.3M1.7 9.9h12.6" fill="none"'
      + ' stroke="currentColor" stroke-width="1.3"/></svg>';
    elCopy.appendChild(el("span", null, "Copy"));
    elCopy.addEventListener("click", () => copyRows(elCopy));
    elSummary.appendChild(elCopy);

    elTable = el("table");
    elTable.id = "npsdb-table";

    sheet.appendChild(elControls);
    sheet.appendChild(elSummary);
    sheet.appendChild(elTable);
    return sheet;
  }

  function renderSheet() {
    if (!sheet || sheet.hidden) return;

    for (const [key, select] of Object.entries(synced)) {
      const want = String(prefs[key]);
      if (select.value !== want) select.value = want;
    }

    const all = breakdownRows();
    const rows = sortRows(filterRows(all));
    const shown = rows.slice(0, Math.max(1, prefs.top));
    const whole = sumRows(all);
    const picked = sumRows(rows);
    const mask = (n) => (prefs.hideTotals ? "••••••" : intl.format(n));

    elSummary.textContent = "";
    const stat = (label, value) => {
      const span = el("span", null, `${label} `);
      span.appendChild(el("b", null, value));
      elSummary.appendChild(span);
    };
    stat("Items logged", intl.format(all.length));
    stat("Priced", intl.format(all.length - whole.unknown));
    stat("Quantity", intl.format(whole.qty));
    stat("Whole SDB", `${mask(whole.value)} NP`);
    if (!prefs.hidePts) stat("Donation pts", mask(whole.cc));
    if (rows.length !== all.length) stat("Filtered to", `${mask(picked.value)} NP`);
    // Put back after the figures it belongs to, since they are rebuilt whole
    // on every draw.
    elSummary.appendChild(elCopy);

    elTable.textContent = "";
    if (!all.length) {
      elTable.appendChild(
        el(
          "caption",
          null,
          "Nothing logged yet. Open a page of the SDB, or press Re-scan Full SDB to walk the lot."
        )
      );
      return;
    }

    const cols = shownColumns();
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const col of cols) {
      const th = el("th", null, col.label);
      if (col.key) {
        th.title = `Sort by ${col.label}`;
        if (prefs.sortBy === col.key) th.dataset.dir = prefs.reverse ? " ↑" : " ↓";
        th.addEventListener("click", () => {
          if (prefs.sortBy === col.key) setPref("reverse", !prefs.reverse);
          else setPref("sortBy", col.key);
        });
      } else {
        th.style.cursor = "default";
      }
      headRow.appendChild(th);
    }
    head.appendChild(headRow);
    elTable.appendChild(head);

    const body = document.createElement("tbody");
    for (const row of shown) {
      const tr = document.createElement("tr");
      for (const col of cols) {
        const td = document.createElement("td");
        if (col.num) td.className = "n";
        if (col.kind === "links") {
          td.appendChild(linksFor(row));
        } else if (col.kind === "forget") {
          td.className = "drop";
          td.appendChild(forgetFor(row));
        } else if (col.key === "name") {
          // To the SDB's own search for that item, which is where you would
          // go next with a row you have decided something about.
          td.appendChild(link(`/safetydeposit.phtml?category=0&obj_name=${plus(row.name)}`, row.name));
        } else {
          td.textContent = cellText(row, col);
        }
        tr.appendChild(td);
      }
      body.appendChild(tr);
    }
    elTable.appendChild(body);
  }

  // Tab separated, which is what a spreadsheet takes from the clipboard
  // without being asked anything. The links column is left out: it is four
  // icons and no text.
  async function copyRows(button) {
    const cols = shownColumns().filter((col) => !col.kind);
    const rows = sortRows(filterRows(breakdownRows())).slice(0, Math.max(1, prefs.top));
    const lines = [cols.map((col) => col.label).join("\t")];
    for (const row of rows) {
      lines.push(cols.map((col) => cellText(row, col)).join("\t"));
    }
    const said = button.textContent;
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      button.textContent = "Copied";
    } catch (err) {
      console.warn(`${TAG} could not reach the clipboard`, err);
      button.textContent = "Blocked";
    }
    setTimeout(() => {
      button.textContent = said;
    }, 2500);
  }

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

    renderSheet();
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
