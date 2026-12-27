/* DrawWatch pool pages (pool.html, pool-sheet.html): reads a pool from the
   link's #fragment, in this browser only. Browsers never send the part
   after "#" to any server, so no server ever sees the pool.

   Format (the app's lib/features/pools/pool_invite.dart): compact JSON ->
   UTF-8 -> gzip -> base64url without padding, starting "H4sI". Optional
   "r" is the latest drawing (pool_link_result.dart). Everything read is
   checked, cut to size and shown with textContent, never as HTML. */
(function (global) {
  "use strict";

  var MAX_LINK = 8000;
  var MAX_JSON = 64 * 1024;

  /* cls: the ball colours (drawwatch.css, pool.css). bonus: the name of a
     ball the player picks separately. drawnBonus: a bonus ball only the
     lottery draws (NY Lotto). digits: order matters, so no matching. */
  var GAMES = {
    "Powerball": { cls: "pb", bonus: "Powerball" },
    "Mega Millions": { cls: "mm", bonus: "Mega Ball" },
    "Lotto America": { cls: "la", bonus: "Star Ball" },
    "Millionaire for Life": { cls: "mfl", bonus: "Millionaire Ball" },
    "NY Lotto": { cls: "nylb", drawnBonus: "Bonus" },
    "NY Take 5": { cls: "t5" },
    "NY Numbers": { cls: "", digits: true },
    "NY Win 4": { cls: "", digits: true },
    "PA Cash 5": { cls: "pa5" },
    "TX Cash Five": { cls: "tx5" },
    "Lotto Texas": { cls: "ltx" },
    "Texas Two Step": { cls: "tts", bonus: "Bonus Ball" },
    "TX Pick 3": { cls: "p3", digits: true },
    "TX Daily 4": { cls: "d4", digits: true },
    "TX All or Nothing": { cls: "aon" }
  };

  function bytesOf(payload) {
    var s = payload.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function gunzip(bytes) {
    var reader = new Blob([bytes]).stream()
      .pipeThrough(new DecompressionStream("gzip")).getReader();
    var chunks = [], size = 0;
    for (;;) {
      var part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > MAX_JSON) { reader.cancel(); throw new Error("too big"); }
      chunks.push(part.value);
    }
    var all = new Uint8Array(size), at = 0;
    chunks.forEach(function (c) { all.set(c, at); at += c.length; });
    return new TextDecoder().decode(all);
  }

  /* A phone opens the app from a link to another site, never from a link to
     the site it is on, and the app answers to both addresses. So the button
     goes to the one this page isn't on, marked so that page knows it. */
  var HOSTS = ["drawwatch.app", "e4developers.github.io"];
  function openInApp(at) {
    var other = at.hostname === HOSTS[0] ? HOSTS[1] : HOSTS[0];
    return "https://" + other + "/pool?from=open" + at.hash;
  }
  function cameFromOpen(at) { return /[?&]from=open(?:&|$)/.test(at.search); }

  function text(v, max) {
    return typeof v === "string" ? v.trim().slice(0, max) : "";
  }

  function ints(v, max) {
    if (!Array.isArray(v) || v.length === 0 || v.length > max) return null;
    for (var i = 0; i < v.length; i++) {
      if (!Number.isInteger(v[i]) || v[i] < 0 || v[i] > 99) return null;
    }
    return v.slice();
  }

  function int(v) {
    return Number.isInteger(v) && v >= 0 && v <= 99 ? v : null;
  }

  /* The pool, checked; null when anything needed is missing or wrong. */
  function clean(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (!Number.isInteger(raw.v) || raw.v < 1 || raw.v > 3) return null;
    var game = GAMES[raw.game];
    if (!game) return null;
    if (!Array.isArray(raw.plays) || !raw.plays.length || raw.plays.length > 100) return null;
    var lines = [];
    for (var i = 0; i < raw.plays.length; i++) {
      var p = raw.plays[i];
      var w = p && ints(p.w, 20);
      if (!w) return null;
      lines.push({ whites: w, bonus: int(p.s) });
    }
    var members = Array.isArray(raw.members)
      ? raw.members.slice(0, 50).map(function (m) { return text(m, 40); }).filter(Boolean)
      : [];
    var pool = {
      game: raw.game, look: game, name: text(raw.name, 60), members: members,
      lines: lines, draws: Number.isInteger(raw.draws) && raw.draws >= 0 ? raw.draws : null,
      session: text(raw.session, 12), result: null
    };
    var r = raw.r;
    if (r && typeof r === "object" && /^\d{4}-\d{2}-\d{2}$/.test(r.d)) {
      var won = ints(r.w, 20);
      if (won) {
        pool.result = {
          date: r.d, session: text(r.ss, 12), whites: won, bonus: int(r.b),
          words: (Array.isArray(r.t) ? r.t : []).slice(0, 6)
            .map(function (t) { return text(t, 240); }).filter(Boolean)
        };
      }
    }
    return pool;
  }

  /* The pool in [hash] ("#H4sI…"), or null. */
  async function readPool(hash) {
    var payload = String(hash || "").replace(/^#/, "");
    if (!payload || payload.length > MAX_LINK) return null;
    if (!/^H4sI[A-Za-z0-9_-]+$/.test(payload)) return null;
    if (typeof DecompressionStream === "undefined" || typeof TextDecoder === "undefined") return null;
    try {
      return clean(JSON.parse(await gunzip(bytesOf(payload))));
    } catch (e) {
      return null;
    }
  }

  function el(tag, cls, words) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (words != null) e.textContent = String(words);
    return e;
  }

  function ball(n, cls, miss, label) {
    var b = el("i", "ball sm " + (cls || "") + (miss ? " miss" : ""), n);
    if (label) b.title = label;
    return b;
  }

  /* "Sat, Dec 5", or with a session, "Sat, Dec 5 · Evening". */
  function dayWords(ymd, session) {
    var p = ymd.split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    var day = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
    return session ? day + " · " + session.charAt(0).toUpperCase() + session.slice(1) : day;
  }

  /* "5 17 28 40 50, Powerball 12" */
  function lineWords(pool, line) {
    var words = line.whites.join(" ");
    if (line.bonus != null && pool.look.bonus) words += ", " + pool.look.bonus + " " + line.bonus;
    return words;
  }

  /* One line as balls; with a result, the numbers it missed are faded. */
  function lineBalls(pool, line) {
    var row = el("div", "balls");
    var r = pool.result, match = r && !pool.look.digits;
    line.whites.forEach(function (n) {
      var extra = match && pool.look.drawnBonus && n === r.bonus;
      row.appendChild(ball(n, extra ? pool.look.cls : "", match && !extra && r.whites.indexOf(n) < 0,
        extra ? pool.look.drawnBonus : null));
    });
    if (line.bonus != null && pool.look.bonus) {
      row.appendChild(ball(line.bonus, pool.look.cls, match && line.bonus !== r.bonus, pool.look.bonus));
    }
    return row;
  }

  function resultBalls(pool) {
    var r = pool.result, row = el("div", "balls");
    r.whites.forEach(function (n) { row.appendChild(ball(n, "")); });
    var bonusName = pool.look.bonus || pool.look.drawnBonus;
    if (r.bonus != null && bonusName) row.appendChild(ball(r.bonus, pool.look.cls, false, bonusName));
    return row;
  }

  global.DrawWatchPool = {
    readPool: readPool, openInApp: openInApp, cameFromOpen: cameFromOpen,
    el: el, dayWords: dayWords, lineWords: lineWords,
    lineBalls: lineBalls, resultBalls: resultBalls
  };
})(window);
