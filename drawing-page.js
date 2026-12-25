/* drawing.html: puts drawing.js on the page. */
(function () {
  "use strict";
  var D = window.DrawWatchDrawing;
  var $ = function (id) { return document.getElementById(id); };
  var today = D.easternToday(new Date());
  var ask = D.read(location.search);

  function el(tag, cls, words) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (words != null) e.textContent = String(words);
    return e;
  }

  function balls(draw, cls, line) {
    var row = el("div", "balls");
    function one(n, c, hit) {
      var b = el("i", "ball " + c + (hit === false ? " miss" : ""), n);
      b.setAttribute("aria-hidden", "true");
      row.appendChild(b);
    }
    (line || draw).whites.forEach(function (n) { one(n, "", line ? draw.whites.indexOf(n) >= 0 : true); });
    one((line || draw).bonus, cls, line ? draw.bonus === line.bonus : true);
    return row;
  }

  function refuse(why) {
    var words = D.refusalWords(ask, why, today);
    $("title").textContent = words[0];
    $("day").hidden = true;
    $("missing-words").textContent = words[1];
    $("again").hidden = !words[2];
    $("loading").hidden = true;
    $("missing").hidden = false;
    more();
  }

  /* The checker for this game's newest drawings, or for any ticket. */
  function more() {
    if (!ask) return;
    $("more").href = ask.page.checker;
    $("more").textContent = "Check the latest " + ask.page.game.name + " drawings";
  }

  function show(draw) {
    var game = ask.page.game;
    var bonusMax = window.DrawWatchReplay.rulesOn(game, draw.date).bonusMax;
    $("drawn").appendChild(balls(draw, ask.page.cls));
    $("drawn").appendChild(el("p", "sr", "Winning numbers: " + draw.whites.join(", ") + ", " + game.bonusName + " " + draw.bonus));
    if (draw.mult) $("drawn").appendChild(el("p", "note", "Power Play " + draw.mult + "×"));
    $("ranges").textContent = "5 numbers from 1 to " + game.max + ", then the " + game.bonusName + " from 1 to " + bonusMax + ".";
    form.querySelector("[data-bonus]").setAttribute("aria-label", game.bonusName);
    $("opt-power").hidden = game.key !== "pb";
    $("opt-times").hidden = game.key !== "mm" || draw.date < "2025-04-08";
    $("double").hidden = game.key !== "pb" || draw.date < "2021-08-23";
    $("loading").hidden = true;
    $("ready").hidden = false;
    more();

    /* An answer is for the numbers it was asked for: typing clears it. */
    form.addEventListener("input", function () { $("answer").textContent = ""; });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var out = $("answer");
      out.textContent = "";
      var line = typed(game.max, bonusMax, game.bonusName);
      if (typeof line === "string") { out.appendChild(el("p", "err", line)); return; }
      var times = game.key === "pb" ? $("power").checked : Number($("times").value) || null;
      var r = D.check(ask, draw, line, times);
      var words = D.words(ask, draw, r, times);
      out.appendChild(balls(draw, ask.page.cls, line));
      out.appendChild(el("p", "sr", D.lineWords(ask, draw, line)));
      out.appendChild(el("h3", r.min || r.jackpot ? "won" : "", words[0]));
      out.appendChild(el("p", null, words[1]));
      $("app").hidden = false;
    });
  }

  var form = $("checker");
  /* The line typed, or what is wrong with it. */
  function typed(max, bonusMax, bonusName) {
    var nums = [].map.call(form.querySelectorAll("[data-white]"), function (i) { return i.value.trim() === "" ? 0 : Number(i.value); });
    var bonus = Number(form.querySelector("[data-bonus]").value);
    var ok = function (n, top) { return Number.isInteger(n) && n >= 1 && n <= top; };
    if (!nums.every(function (n) { return ok(n, max); })) return "Enter 5 numbers from 1 to " + max + ".";
    if (new Set(nums).size !== 5) return "The 5 numbers must all be different.";
    if (!ok(bonus, bonusMax)) return "Enter the " + bonusName + " from 1 to " + bonusMax + ".";
    return { whites: nums.sort(function (a, b) { return a - b; }), bonus: bonus };
  }
  /* Two digits typed: on to the next box. */
  form.querySelectorAll("input[inputmode=numeric]").forEach(function (i, at, all) {
    i.addEventListener("input", function () {
      if (i.value.length >= 2 && all[at + 1]) all[at + 1].focus();
    });
  });
  $("again").addEventListener("click", function () { location.reload(); });

  function json(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  var why = ask ? D.refusal(ask, today) : "ask";
  if (why) { refuse(why); return; }
  $("title").textContent = ask.page.game.name;
  $("day").textContent = D.longDate(ask.date);
  $("day").hidden = false;
  var written = $("drawing-data");
  var draw = written ? D.fromPage(ask, written.textContent) : null;
  if (draw) { show(draw); return; }
  var where = encodeURIComponent("draw_date='" + ask.date + "'");
  var failed = 0;
  var miss = function () { failed++; return null; };
  Promise.all([
    json(ask.page.history).catch(miss),
    json("https://data.ny.gov/resource/" + ask.page.dataset + ".json?$limit=5&$where=" + where).catch(miss)
  ]).then(function (got) {
    var found = D.fromSources(ask, got[0], got[1]);
    if (found) show(found);
    else refuse(failed ? "offline" : "missing");
  });
})();
