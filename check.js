/* Number checker for check-powerball-numbers.html,
 * check-mega-millions-numbers.html, and the pages that hold several games
 * (check-lottery-ticket-online.html and the two "without account" pages): each
 * [data-game] block is its own checker. Results come from New York State's open
 * data (data.ny.gov), which allows reads from any site. Prize amounts are the
 * national prize chart; the page tells people to confirm with their lottery. */
(function () {
  "use strict";

  var GAMES = {
    powerball: {
      dataset: "d6yy-54nr", max: 69, bonusMax: 26, bonusName: "Powerball", cls: "pb",
      // [white matches, bonus matched] -> base prize; "J" is the jackpot
      tiers: { "5,1": "J", "5,0": 1000000, "4,1": 50000, "4,0": 100, "3,1": 100, "3,0": 7, "2,1": 7, "1,1": 4, "0,1": 4 },
      where: null
    },
    megamillions: {
      dataset: "5xaw-6ayf", max: 70, bonusMax: 24, bonusName: "Mega Ball", cls: "mm",
      tiers: { "5,1": "J", "5,0": 1000000, "4,1": 10000, "4,0": 500, "3,1": 200, "3,0": 10, "2,1": 10, "1,1": 7, "0,1": 5 },
      // Today's $5 game with a multiplier on every line began April 8, 2025
      where: "draw_date >= '2025-04-08'"
    }
  };

  function start(root) {
  var game = GAMES[root.getAttribute("data-game")];
  if (!game) return;
  var latestBox = root.querySelector(".latest");
  var form = root.querySelector("form");
  var out = root.querySelector("#results, .results");
  var draws = null;

  function money(n) { return "$" + n.toLocaleString("en-US"); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function ball(n, cls, hit) {
    var b = el("i", "ball " + cls + (hit === false ? " miss" : ""), String(n));
    b.setAttribute("aria-hidden", "true");
    return b;
  }
  function longDate(iso) {
    var d = new Date(iso.slice(0, 10) + "T12:00:00");
    return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  }
  function shortDate(iso) {
    var d = new Date(iso.slice(0, 10) + "T12:00:00");
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  function inRange(n, max) { return Number.isInteger(n) && n >= 1 && n <= max; }
  /* A row as a drawing, or null when any number in it can't be right. */
  function parse(row) {
    var n = String(row.winning_numbers || "").trim().split(/\s+/).map(Number);
    var pb = game === GAMES.powerball;
    var whites = n.slice(0, 5), bonus = pb ? n[5] : Number(row.mega_ball);
    if (n.length !== (pb ? 6 : 5) || new Set(whites).size !== 5 || !inRange(bonus, game.bonusMax)) return null;
    if (!whites.every(function (x) { return inRange(x, game.max); })) return null;
    return { date: row.draw_date, whites: whites, bonus: bonus, mult: pb ? Number(row.multiplier) || null : null };
  }

  function showLatest() {
    latestBox.textContent = "";
    if (!draws || !draws.length) {
      latestBox.appendChild(el("p", null, "The latest results couldn't load. Check your state lottery's site, or try again in a minute."));
      return;
    }
    var d = draws[0];
    latestBox.appendChild(el("p", "when", "Latest draw: " + longDate(d.date)));
    var row = el("div", "balls");
    d.whites.forEach(function (n) { row.appendChild(ball(n, "")); });
    row.appendChild(ball(d.bonus, game.cls));
    latestBox.appendChild(row);
    var spoken = d.whites.join(", ") + ", " + game.bonusName + " " + d.bonus;
    latestBox.appendChild(el("p", "sr", "Winning numbers: " + spoken + (d.mult ? ", Power Play " + d.mult + " times" : "")));
    if (d.mult) latestBox.appendChild(el("p", "note", "Power Play " + d.mult + "×"));
    latestBox.appendChild(el("p", "src", "New results usually show here by the morning after the draw."));
  }

  function load() {
    var url = "https://data.ny.gov/resource/" + game.dataset + ".json?$limit=10&$order=draw_date%20DESC" +
      (game.where ? "&$where=" + encodeURIComponent(game.where) : "");
    fetch(url).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
      draws = rows.map(parse).filter(Boolean);
      showLatest();
    }).catch(function () { draws = []; showLatest(); });
  }

  function readPicks() {
    var inputs = form.querySelectorAll("input[data-white]");
    var whites = [], err = null;
    inputs.forEach(function (i) { whites.push(Number(i.value)); });
    var bonus = Number(form.querySelector("input[data-bonus]").value);
    if (whites.some(function (n) { return !Number.isInteger(n) || n < 1 || n > game.max; })) {
      err = "Enter 5 numbers from 1 to " + game.max + ".";
    } else if (new Set(whites).size !== 5) {
      err = "The 5 numbers must all be different.";
    } else if (!Number.isInteger(bonus) || bonus < 1 || bonus > game.bonusMax) {
      err = "Enter the " + game.bonusName + " from 1 to " + game.bonusMax + ".";
    }
    return { whites: whites, bonus: bonus, err: err };
  }

  function prizeText(base, d) {
    if (base === "J") return "Jackpot. Contact your state lottery right away.";
    if (game === GAMES.powerball) {
      var pp = form.querySelector("#addon") && form.querySelector("#addon").checked;
      if (pp && d.mult) {
        var amount = base === 1000000 ? 2000000 : base * d.mult;
        return money(amount) + " with Power Play " + d.mult + "× (" + money(base) + " without)";
      }
      if (pp && base === 1000000) return "$2,000,000 with Power Play";
      if (pp) return money(base) + ", and more with Power Play. That multiplier is not in the results yet";
      return money(base) + (d.mult ? " (" + money(base === 1000000 ? 2000000 : base * d.mult) + " with Power Play)" : "");
    }
    var m = Number(form.querySelector("#mult").value);
    if (m) return money(base * m) + " with your " + m + "× multiplier";
    return money(base * 2) + " to " + money(base * 10) + ", depending on the multiplier printed on your line";
  }


  // The answer's first line is read out by screen readers; the list below it is
  // there to go through. Typing something else clears both.
  var said = el("p"), body = el("div");
  said.setAttribute("aria-live", "polite");
  out.removeAttribute("aria-live");
  out.appendChild(said);
  out.appendChild(body);
  function say(text, cls) { said.className = cls; said.textContent = text; body.textContent = ""; }
  form.addEventListener("input", function () { say("", ""); });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var p = readPicks();
    if (p.err) { say(p.err, "err"); return; }
    if (!draws || !draws.length) {
      // An empty list is a read that failed: start it again.
      if (draws) { draws = null; load(); }
      say("The results haven't loaded yet. Try again in a moment.", "err");
      return;
    }
    var wins = 0;
    var list = el("ol", "draws");
    draws.forEach(function (d) {
      var hits = d.whites.filter(function (n) { return p.whites.indexOf(n) >= 0; }).length;
      var bonusHit = d.bonus === p.bonus;
      var base = game.tiers[hits + "," + (bonusHit ? 1 : 0)];
      var li = el("li", base ? "won" : null);
      li.appendChild(el("span", "d", shortDate(d.date)));
      var row = el("span", "balls");
      d.whites.forEach(function (n) { row.appendChild(ball(n, "sm", p.whites.indexOf(n) >= 0)); });
      row.appendChild(ball(d.bonus, "sm " + game.cls, bonusHit));
      row.appendChild(el("span", "sr", "Drawn: " + d.whites.join(", ") + ", " + game.bonusName + " " + d.bonus + "."));
      li.appendChild(row);
      var what = hits + (hits === 1 ? " number" : " numbers") + (bonusHit ? " + " + game.bonusName : "");
      var main = game === GAMES.powerball ? "Main drawing only. " : "";
      li.appendChild(el("span", "r", main + what + ": " + (base ? prizeText(base, d) : "no prize")));
      if (base) wins++;
      list.appendChild(li);
    });
    var scope = game === GAMES.powerball ? "Main drawing only. Check Double Play separately. " : "";
    say(scope + (wins
      ? "Your numbers won in " + wins + " of the last " + draws.length + " drawings. Confirm any win with your state lottery before you throw a ticket away."
      : "No prize in the " + draws.length + " drawings listed here. Keep your ticket if one of its dates is not in this list."), "sum");
    body.appendChild(list);
  });

  // Typing a full number moves to the next box
  form.querySelectorAll("input[inputmode=numeric]").forEach(function (i, idx, all) {
    i.addEventListener("input", function () {
      if (i.value.length >= 2 && all[idx + 1]) all[idx + 1].focus();
    });
  });

  load();
  }

  var blocks = document.querySelectorAll("[data-game]");
  blocks.forEach(start);

  // Several games on one page: buttons show one at a time. Without this script all
  // show. "#mega-millions" in the address opens that game, else the first one.
  var picker = document.querySelector(".game-pick");
  if (!picker) return;
  var buttons = picker.querySelectorAll("[data-pick]");
  function pick(id) {
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-pick") === id)); });
    blocks.forEach(function (s) { s.hidden = s.id !== id; });
  }
  buttons.forEach(function (b) {
    b.addEventListener("click", function () { pick(b.getAttribute("data-pick")); });
  });
  picker.hidden = false;
  var asked = location.hash.slice(1);
  var known = [].some.call(buttons, function (b) { return b.getAttribute("data-pick") === asked; });
  pick(known ? asked : buttons[0].getAttribute("data-pick"));
  window.addEventListener("hashchange", function () {
    var next = picker.querySelector('[data-pick="' + CSS.escape(location.hash.slice(1)) + '"]');
    if (next) next.click();
  });
})();
