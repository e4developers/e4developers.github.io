/* Number checker for the New York game pages: check-take-5-numbers,
 * check-ny-lotto-numbers, check-ny-numbers and check-win-4-numbers, and for
 * check-ny-lottery-ticket-without-account, which holds several games: each
 * [data-game] block is its own checker.
 * Results come from New York State's open data (data.ny.gov), which allows
 * reads from any site. New York sets Take 5 and Lotto prizes per drawing and
 * that data has no amounts, so those pages say what was matched and where to
 * see the amount. Numbers and Win 4 pay fixed prizes, shown per 50 cents. */
(function () {
  "use strict";

  var GAMES = {
    take5: {
      kind: "balls", dataset: "dg63-4siq", count: 5, max: 39, cls: "t5",
      cols: [["evening", "evening_winning_numbers"], ["midday", "midday_winning_numbers"]],
      // matches -> what it pays
      prize: function (hits) {
        if (hits === 5) return "Top prize, shared among that drawing's winners";
        if (hits === 4 || hits === 3) return "A prize set by the lottery for that drawing";
        if (hits === 2) return "Free Quick Pick";
        return null;
      }
    },
    nylotto: {
      kind: "balls", dataset: "6nbc-h7bj", count: 6, max: 59, cls: "nyl", bonus: "bonus",
      cols: [[null, "winning_numbers"]],
      prize: function (hits, bonusHit) {
        if (hits === 6) return "Jackpot. Contact the NY Lottery right away.";
        if (hits === 5 && bonusHit) return "Second prize, shared among that drawing's winners";
        if (hits === 5 || hits === 4) return "A prize set by the lottery for that drawing";
        if (hits === 3) return "At least $1";
        return null;
      }
    },
    numbers: {
      kind: "digits", dataset: "hsys-3def", count: 3,
      cols: [["evening", "evening_daily"], ["midday", "midday_daily"]],
      straight: 250, box: { 3: 80, 6: 40 }, pair: 25
    },
    win4: {
      kind: "digits", dataset: "hsys-3def", count: 4,
      cols: [["evening", "evening_win_4"], ["midday", "midday_win_4"]],
      straight: 2500, box: { 4: 600, 6: 400, 12: 200, 24: 100 }, pair: 25
    }
  };

  function start(root) {
  var game = GAMES[root.getAttribute("data-game")];
  if (!game) return;
  var latestBox = root.querySelector(".latest");
  var form = root.querySelector("form");
  var out = root.querySelector("#results, .results");
  var draws = null;

  /* Dollars as "$1,738" or "$27.50". */
  function money(n) { return "$" + n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0 }); }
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
  function day(iso, opts) {
    return new Date(iso.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", opts);
  }
  function label(d, long) {
    var when = day(d.date, long
      ? { weekday: "long", month: "long", day: "numeric", year: "numeric" }
      : { weekday: "short", month: "short", day: "numeric" });
    return d.session ? when + " · " + (d.session === "midday" ? "Midday" : "Evening") : when;
  }

  // Since mid-November 2026 New York's data drops leading zeros ("5" for
  // 005): pad back to the game's digit count.
  function digitsOf(text) {
    var s = String(text == null ? "" : text).trim();
    if (!/^\d+$/.test(s) || s.length > game.count) return null;
    while (s.length < game.count) s = "0" + s;
    return s.split("").map(Number);
  }

  function inRange(n) { return Number.isInteger(n) && n >= 1 && n <= game.max; }
  function parse(row) {
    var list = [];
    game.cols.forEach(function (c) {
      var raw = row[c[1]];
      if (raw == null) return;
      var nums = game.kind === "digits"
        ? digitsOf(raw)
        : String(raw).trim().split(/\s+/).map(Number);
      if (!nums || nums.length !== game.count) return;
      // A drawing with a number that can't be right is left out, not scored.
      if (game.kind === "balls" && (new Set(nums).size !== game.count || !nums.every(inRange))) return;
      var d = { date: row.draw_date, session: c[0], nums: nums };
      if (game.bonus) {
        d.bonus = Number(row[game.bonus]);
        if (!inRange(d.bonus)) return;
      }
      if (game.kind === "digits") {
        var boost = Number(row[c[1] + "_booster"]);
        if (boost > 0 && boost <= 100) d.boost = boost;
      }
      list.push(d);
    });
    return list;
  }

  function showLatest() {
    latestBox.textContent = "";
    if (!draws || !draws.length) {
      latestBox.appendChild(el("p", null, "The latest results couldn't load. Check the NY Lottery's site, or try again in a minute."));
      return;
    }
    var d = draws[0];
    latestBox.appendChild(el("p", "when", "Latest drawing: " + label(d, true)));
    var row = el("div", "balls");
    d.nums.forEach(function (n) { row.appendChild(ball(n, game.cls || "")); });
    if (d.bonus) row.appendChild(ball(d.bonus, "nylb"));
    latestBox.appendChild(row);
    latestBox.appendChild(el("p", "sr", "Winning numbers: " + d.nums.join(", ") + (d.bonus ? ", bonus " + d.bonus : "")));
    if (d.boost) latestBox.appendChild(el("p", "note", "Booster Ball " + d.boost + "%: every prize " + d.boost + "% higher"));
    latestBox.appendChild(el("p", "src", "New results usually show here by the morning after the drawing."));
  }

  function load() {
    var url = "https://data.ny.gov/resource/" + game.dataset + ".json?$limit=12&$order=draw_date%20DESC";
    fetch(url).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
      draws = [];
      rows.forEach(function (row) { draws = draws.concat(parse(row)); });
      draws = draws.slice(0, 10);
      showLatest();
    }).catch(function () { draws = []; showLatest(); });
  }

  function readPicks() {
    var vals = [];
    form.querySelectorAll("input[data-pick]").forEach(function (i) { vals.push(i.value.trim()); });
    if (game.kind === "digits") {
      if (vals.some(function (v) { return !/^\d$/.test(v); })) return { err: "Enter " + game.count + " digits, 0 to 9." };
      return { nums: vals.map(Number) };
    }
    var nums = vals.map(Number);
    if (nums.some(function (n) { return !Number.isInteger(n) || n < 1 || n > game.max; })) {
      return { err: "Enter " + game.count + " numbers from 1 to " + game.max + "." };
    }
    if (new Set(nums).size !== game.count) return { err: "The " + game.count + " numbers must all be different." };
    return { nums: nums };
  }

  // How many different orders the digits can come in (Box).
  function ways(nums) {
    var counts = {};
    nums.forEach(function (n) { counts[n] = (counts[n] || 0) + 1; });
    var f = function (k) { return k <= 1 ? 1 : k * f(k - 1); };
    var w = f(nums.length);
    Object.keys(counts).forEach(function (k) { w /= f(counts[k]); });
    return w;
  }
  function sameDigits(a, b) {
    return a.slice().sort().join("") === b.slice().sort().join("");
  }
  function boosted(amount, d) {
    return d.boost ? Math.round(amount * (100 + d.boost)) / 100 : amount;
  }

  // What a digit ticket wins against a drawing, per 50 cents played.
  function digitWins(p, d) {
    var wins = [];
    var exact = p.join("") === d.nums.join("");
    var w = ways(p);
    if (exact) wins.push("Straight " + money(boosted(game.straight, d)));
    if (sameDigits(p, d.nums) && game.box[w]) {
      wins.push("Box " + money(boosted(game.box[w], d)));
      // Combination plays every order straight.
      wins.push("Combination " + money(boosted(game.straight, d)) + " (50 cents on each order)");
      wins.push("Straight/Box " + money(boosted((exact ? game.straight : 0) + game.box[w], d)) + " ($1 play)");
    }
    var n = game.count;
    if (p[0] === d.nums[0] && p[1] === d.nums[1]) wins.push("Front pair " + money(boosted(game.pair, d)));
    if (p[n - 2] === d.nums[n - 2] && p[n - 1] === d.nums[n - 1]) wins.push("Back pair " + money(boosted(game.pair, d)));
    return wins;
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
    var won = 0;
    var list = el("ol", "draws");
    draws.forEach(function (d) {
      var li = el("li");
      li.appendChild(el("span", "d", label(d, false)));
      var row = el("span", "balls");
      var text, isWin;
      if (game.kind === "digits") {
        var any = sameDigits(p.nums, d.nums); // Box: every digit is a match, in any place
        d.nums.forEach(function (n, i) { row.appendChild(ball(n, "sm", any || n === p.nums[i])); });
        var wins = digitWins(p.nums, d);
        isWin = wins.length > 0;
        text = isWin
          ? "If you played it for 50 cents: " + wins.join(", ")
          : "No match for any bet";
      } else {
        var hits = d.nums.filter(function (n) { return p.nums.indexOf(n) >= 0; }).length;
        d.nums.forEach(function (n) { row.appendChild(ball(n, "sm " + (game.cls || ""), p.nums.indexOf(n) >= 0)); });
        var bonusHit = !!d.bonus && p.nums.indexOf(d.bonus) >= 0;
        if (d.bonus) row.appendChild(ball(d.bonus, "sm nylb", bonusHit));
        var prize = game.prize(hits, bonusHit);
        isWin = !!prize;
        text = hits + (hits === 1 ? " number" : " numbers") + (bonusHit && hits === 5 ? " + bonus" : "") + ": " + (prize || "no prize");
      }
      if (isWin) { li.className = "won"; won++; }
      row.appendChild(el("span", "sr", "Drawn: " + d.nums.join(", ") + (d.bonus ? ", bonus " + d.bonus : "") + "."));
      li.appendChild(row);
      li.appendChild(el("span", "r", text));
      list.appendChild(li);
    });
    var confirm = " Confirm any win with the NY Lottery before you throw a ticket away.";
    say(!won ? "No prize in the " + draws.length + " drawings listed here. Keep your ticket if one of its dates is not in this list."
      : game.kind === "digits"
        ? "Your digits match in " + won + " of the last " + draws.length + " drawings. What you won depends on how you played them: look for Straight, Box, Straight/Box, Combination or a pair on your ticket." + confirm
        : "Your numbers won in " + won + " of the last " + draws.length + " drawings." + confirm, "sum");
    body.appendChild(list);
  });

  // Typing a full number moves to the next box
  var size = game.kind === "digits" ? 1 : 2;
  form.querySelectorAll("input[data-pick]").forEach(function (i, idx, all) {
    i.addEventListener("input", function () {
      if (i.value.length >= size && all[idx + 1]) all[idx + 1].focus();
    });
  });

  load();
  }

  document.querySelectorAll("[data-game]").forEach(start);
})();
