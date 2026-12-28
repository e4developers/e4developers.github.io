/* Number checker for the Texas, Pennsylvania, Lotto America and
 * Millionaire for Life pages (check-texas-*-numbers, check-lotto-texas-numbers,
 * check-pa-cash-5-numbers, check-lotto-america-numbers,
 * check-millionaire-for-life-numbers), and for the two "without account" pages,
 * which hold several games: each [data-game] block is its own checker. It makes
 * no requests: drawwatch.app's Worker writes the latest drawings into the block
 * (<script type="application/json">), from
 * the same results server the app reads. Without them (the github.io copy,
 * or a failed read) the checker says to use the app. Prizes match the app's
 * game specs (lib/core/games); amounts set per drawing come with the
 * drawings when the lottery has published them. */
(function () {
  "use strict";

  var JACKPOT = "Jackpot. Contact your state lottery right away.";
  var SET = "A prize set for that drawing";

  // Ball games: `prize(hits, bonusHit, drawing, addon)` says what a line won, or null.
  // Digit games: `bets`, each prize per 50 cents played, and its FIREBALL prize per win;
  // a combo pays what the straight bet above it does. `split` is the $1 play
  // that is both the straight and the box bet.
  var GAMES = {
    txcashfive: {
      count: 5, max: 35, cls: "tx5",
      prize: function (h, b, d) {
        if (h === 5) return paid(d, "5") ? money(paid(d, "5")) + " (top prize)" : "$25,000, or a share of $75,000 when more than 3 plays win";
        if (h === 4) return "$350";
        if (h === 3) return "$15";
        if (h === 2) return "Free Cash Five Quick Pick";
        return null;
      }
    },
    lottotexas: {
      count: 6, max: 54, cls: "ltx", addon: "Extra!",
      prize: function (h, b, d, extra) {
        var added = { 5: 1000000, 4: 10000, 3: 1000, 2: 200 };
        if (h === 6) return JACKPOT;
        if (h === 5 || h === 4) {
          var c = paid(d, String(h));
          if (!extra) return c ? money(c) : SET;
          return c ? money(c + added[h]) + " with Extra! (" + money(c) + " without)" : "That drawing's prize plus " + money(added[h]) + " with Extra!";
        }
        if (h === 3) return extra ? "$13 with Extra! ($3 without)" : "$3";
        if (h === 2) return extra ? "$2 with Extra!" : null;
        return null;
      }
    },
    texastwostep: {
      // The Bonus Ball has its own 1 to 35, so it may repeat one of the 4.
      count: 4, max: 35, bonusMax: 35, bonusName: "Bonus Ball", bonusCls: "tts",
      prize: function (h, b, d) {
        var key = h + "+" + (b ? 1 : 0);
        if (key === "4+1") return JACKPOT;
        if (key === "4+0" || key === "3+1" || key === "3+0" || key === "2+1") return paid(d, key) ? money(paid(d, key)) : SET;
        if (key === "1+1") return "$7";
        if (key === "0+1") return "$5";
        return null;
      }
    },
    txallornothing: {
      count: 12, max: 24, cls: "aon",
      prize: function (h, b, d) {
        if (h === 12 || h === 0) {
          // 12 and 0 share one amount, in whole dollars. Anything else published can't be right.
          var top = 25000000, c = paid(d, String(h)), opposite = paid(d, String(12 - h)), share = c || opposite;
          return share && share <= top && share % 100 === 0 && (!c || !opposite || c === opposite)
            ? money(share) + " (top prize)"
            : "Top prize, up to " + money(top) + ". Confirm the amount with the Texas Lottery.";
        }
        var pays = { 11: 500, 1: 500, 10: 50, 2: 50, 9: 10, 3: 10, 8: 2, 4: 2 };
        return pays[h] ? money(pays[h] * 100) : null;
      }
    },
    pacash5: {
      count: 5, max: 43, cls: "pa5",
      prize: function (h, b, d) {
        if (h === 5) return paid(d, "5") ? "Jackpot: " + money(paid(d, "5")) + " for each winning play" : JACKPOT;
        if (h === 4) return "$200";
        if (h === 3) return "$10";
        if (h === 2) return "$2";
        return null;
      }
    },
    lottoamerica: {
      count: 5, max: 52, bonusMax: 10, bonusName: "Star Ball", bonusCls: "la", addon: "All Star Bonus",
      prize: function (h, b, d, asb) {
        var tiers = { "5,1": "J", "5,0": 20000, "4,1": 1000, "4,0": 100, "3,1": 20, "3,0": 5, "2,1": 5, "1,1": 2, "0,1": 2 };
        var base = tiers[h + "," + (b ? 1 : 0)];
        if (!base) return null;
        if (base === "J") return JACKPOT;
        var c = base * 100;
        if (asb && d.mult) return money(c * d.mult) + " with All Star Bonus " + d.mult + "× (" + money(c) + " without)";
        if (asb) return money(c * 2) + " to " + money(c * 5) + " with All Star Bonus";
        return money(c) + (d.mult ? " (" + money(c * d.mult) + " with All Star Bonus)" : "");
      }
    },
    millionaire: {
      count: 5, max: 58, bonusMax: 5, bonusName: "Millionaire Ball", bonusCls: "mfl",
      prize: function (h, b) {
        var key = h + "," + (b ? 1 : 0);
        if (key === "5,1") return "$1,000,000 a year for life, shared if several tickets win. Contact your state lottery right away.";
        if (key === "5,0") return "$100,000 a year for life. Contact your state lottery right away.";
        var tiers = { "4,1": 7500, "4,0": 500, "3,1": 250, "3,0": 50, "2,1": 25, "2,0": 8, "1,1": 8 };
        return tiers[key] ? money(tiers[key] * 100) : null;
      }
    },
    txpick3: {
      digits: 3, cls: "p3", split: "Exact/Any Order",
      bets: [
        { name: "Exact Order", kind: "straight", prize: 250, fb: 90 },
        { name: "Combo", kind: "combo" },
        { name: "Any Order", kind: "box", prize: { 3: 80, 6: 40 }, fb: { 3: 30, 6: 15 } }
      ]
    },
    txdaily4: {
      digits: 4, cls: "d4", split: "Straight/Box",
      bets: [
        { name: "Straight", kind: "straight", prize: 2500, fb: 675 },
        { name: "Combo", kind: "combo" },
        { name: "Box", kind: "box", prize: { 4: 600, 6: 400, 12: 200, 24: 100 }, fb: { 4: 170, 6: 112, 12: 56, 24: 28 } },
        { name: "Front Pair", kind: "pair", at: 0, prize: 25, fb: 7 },
        { name: "Mid Pair", kind: "pair", at: 1, prize: 25, fb: 7 },
        { name: "Back Pair", kind: "pair", at: 2, prize: 25, fb: 7 }
      ]
    }
  };
  var SESSIONS = { morning: "Morning", day: "Day", evening: "Evening", night: "Night" };

  function paid(d, key) { return d.prizes && d.prizes[key] > 0 ? d.prizes[key] : 0; }
  /* Cents as "$1,738" or "$1,738.50". */
  function money(cents) {
    var whole = Math.floor(cents / 100), rest = cents % 100;
    return "$" + whole.toLocaleString("en-US") + (rest ? "." + (rest < 10 ? "0" : "") + rest : "");
  }

  function start(root) {
  var game = GAMES[root.getAttribute("data-game")];
  if (!game) return;
  var form = root.querySelector("form");
  var out = root.querySelector("#results, .results");
  var addon = root.querySelector("#addon");
  var draws = readDraws();

  function readDraws() {
    var node = root.querySelector('script[type="application/json"]');
    if (!node) return [];
    try {
      var data = JSON.parse(node.textContent);
      return Array.isArray(data.draws) ? data.draws : [];
    } catch (e) {
      return [];
    }
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function ball(n, cls, hit) {
    var b = el("i", "ball" + (cls ? " " + cls : "") + (hit === false ? " miss" : ""), String(n));
    b.setAttribute("aria-hidden", "true");
    return b;
  }
  function label(d) {
    var when = new Date(d.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    return d.session ? when + " · " + SESSIONS[d.session] : when;
  }

  function readPicks() {
    var vals = [];
    form.querySelectorAll("input[data-pick]").forEach(function (i) { vals.push(i.value.trim()); });
    if (game.digits) {
      if (vals.some(function (v) { return !/^\d$/.test(v); })) return { err: "Enter " + game.digits + " digits, 0 to 9." };
      return { nums: vals.map(Number) };
    }
    var nums = vals.map(function (v) { return /^\d{1,2}$/.test(v) ? Number(v) : NaN; });
    if (nums.some(function (n) { return !(n >= 1 && n <= game.max); })) {
      return { err: "Enter " + game.count + " numbers from 1 to " + game.max + "." };
    }
    if (new Set(nums).size !== game.count) return { err: "The " + game.count + " numbers must all be different." };
    var p = { nums: nums };
    if (game.bonusMax) {
      var raw = form.querySelector("input[data-bonus]").value.trim();
      var bonus = /^\d{1,2}$/.test(raw) ? Number(raw) : NaN;
      if (!(bonus >= 1 && bonus <= game.bonusMax)) return { err: "Enter the " + game.bonusName + " from 1 to " + game.bonusMax + "." };
      p.bonus = bonus;
    }
    return p;
  }

  // How many different orders the digits can come in (Any Order, Box).
  function ways(nums) {
    var counts = {}, f = function (k) { return k <= 1 ? 1 : k * f(k - 1); };
    nums.forEach(function (n) { counts[n] = (counts[n] || 0) + 1; });
    var w = f(nums.length);
    Object.keys(counts).forEach(function (k) { w /= f(counts[k]); });
    return w;
  }
  function sameDigits(a, b) { return a.slice().sort().join("") === b.slice().sort().join(""); }
  function betWins(bet, p, drawn) {
    if (bet.kind === "combo") return ways(p) > 1 && sameDigits(p, drawn);
    if (bet.kind === "straight") return p.join("") === drawn.join("");
    if (bet.kind === "box") return !!bet.prize[ways(p)] && sameDigits(p, drawn);
    return p[bet.at] === drawn[bet.at] && p[bet.at + 1] === drawn[bet.at + 1];
  }
  function betPrize(bet, p, withFireball) {
    if (bet.kind === "combo") bet = game.bets[0]; // every order played straight
    var chart = withFireball ? bet.fb : bet.prize;
    return bet.kind === "box" ? chart[ways(p)] : chart;
  }
  /* What each play on the digits would win in one drawing, per 50 cents.
     FIREBALL replaces each drawn digit in turn; every replacement that wins
     pays the FIREBALL prize (the Texas Lottery's FIREBALL prize charts). */
  function digitWins(p, d, withFireball) {
    var wins = [];
    // The $1 split play includes two 50-cent wagers. Combo is one
    // straight in each possible order, including FIREBALL replacements.
    var split = 0;
    var combined = ways(p) > 1;
    function add(bet, value, fire, count) {
      var cents = value * count * 100;
      wins.push((fire ? "FIREBALL " : "") + bet.name + " " + money(cents) +
        (bet.kind === "combo" ? " (50 cents on each order)" : "") +
        (count > 1 ? " (" + count + " wins)" : ""));
      if (combined && (bet.kind === "box" || bet.kind === "straight")) split += cents;
    }
    game.bets.forEach(function (bet) {
      if (betWins(bet, p, d.nums)) add(bet, betPrize(bet, p, false), false, 1);
    });
    if (withFireball && d.fireball != null) {
      game.bets.forEach(function (bet) {
        var n = 0;
        d.nums.forEach(function (x, i) {
          var swapped = d.nums.slice();
          swapped[i] = d.fireball;
          if (betWins(bet, p, swapped)) n++;
        });
        if (n) add(bet, betPrize(bet, p, true), true, n);
      });
    }
    if (split) wins.push(game.split + " " + money(split) + " ($1 play" + (withFireball ? " plus FIREBALL" : "") + ")");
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
    if (!draws.length) {
      say("The latest results aren't on this page right now. Check your ticket in the DrawWatch app or on your state lottery's site.", "err");
      return;
    }
    var withAddon = !!(addon && addon.checked);
    var won = 0;
    var list = el("ol", "draws");
    draws.forEach(function (d) {
      var li = el("li");
      li.appendChild(el("span", "d", label(d)));
      var row = el("span", "balls");
      var text, isWin;
      if (game.digits) {
        var any = sameDigits(p.nums, d.nums); // Any Order or Box: every digit is a match, in any place
        d.nums.forEach(function (n, i) { row.appendChild(ball(n, "sm " + game.cls, any || n === p.nums[i])); });
        if (d.fireball != null) {
          var fb = el("span", "fb", "FIREBALL");
          fb.setAttribute("aria-hidden", "true");
          row.appendChild(fb);
          row.appendChild(ball(d.fireball, "sm fbb"));
        }
        var wins = digitWins(p.nums, d, withAddon);
        isWin = wins.length > 0;
        text = isWin ? "If you played it for 50 cents" + (withAddon ? " plus FIREBALL" : "") + ": " + wins.join(", ") : "No match for any play" + (withAddon ? ", with or without FIREBALL" : "");
      } else {
        var hits = d.nums.filter(function (n) { return p.nums.indexOf(n) >= 0; }).length;
        d.nums.forEach(function (n) { row.appendChild(ball(n, "sm" + (game.cls ? " " + game.cls : ""), p.nums.indexOf(n) >= 0)); });
        var bonusHit = false;
        if (game.bonusMax && d.bonus != null) {
          bonusHit = d.bonus === p.bonus;
          row.appendChild(ball(d.bonus, "sm " + game.bonusCls, bonusHit));
        }
        var prize = game.prize(hits, bonusHit, d, withAddon);
        isWin = !!prize;
        text = hits + (hits === 1 ? " number" : " numbers") + (bonusHit ? " + " + game.bonusName : "") + ": " + (prize || "no prize");
      }
      if (isWin) { li.className = "won"; won++; }
      row.appendChild(el("span", "sr", "Drawn: " + d.nums.join(", ") + (d.bonus != null ? ", " + (game.bonusName || "bonus") + " " + d.bonus : "") +
        (d.fireball != null ? ", FIREBALL " + d.fireball : "") + "."));
      li.appendChild(row);
      li.appendChild(el("span", "r", text));
      list.appendChild(li);
    });
    var confirm = " Confirm any win with your state lottery before you throw a ticket away.";
    say(!won ? "No prize in the " + draws.length + " drawings listed here. Keep your ticket if one of its dates is not in this list."
      : game.digits
        ? "Your digits match in " + won + " of the last " + draws.length + " drawings. What you won depends on how you played them: look on your ticket." + confirm
        : "Your numbers won in " + won + " of the last " + draws.length + " drawings." + confirm, "sum");
    body.appendChild(list);
  });

  // Typing a full number moves to the next box
  var size = game.digits ? 1 : 2;
  form.querySelectorAll("input[inputmode=numeric]").forEach(function (i, idx, all) {
    i.addEventListener("input", function () {
      if (i.value.length >= size && all[idx + 1]) all[idx + 1].focus();
    });
  });
  }

  document.querySelectorAll("[data-game]").forEach(start);
})();
