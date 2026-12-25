/* One drawing, opened from "Send this drawing" in the DrawWatch app:
 * drawwatch.app/drawing?game=powerball&date=2026-12-23. It shows the drawn
 * numbers and checks the numbers typed here against that drawing only.
 *
 * The rules (ranges, drawing days, prizes, by date) are what-if-math.js's,
 * which the app's repo holds to the app's own. The drawing comes from the
 * page itself, where drawwatch.app's Worker writes it (<script
 * id="drawing-data">). Without it (an older drawing, or the github.io copy)
 * it is looked up in this site's history file and New York State's open
 * data. Numbers typed here never leave the page. */
(function (global) {
  "use strict";
  var R = global.DrawWatchReplay;

  /* By the name in the address; the app writes the same ones
     (lib/features/results/drawing_share.dart). */
  var PAGES = {
    "powerball": { game: R.GAMES.pb, cls: "pb", dataset: "d6yy-54nr", history: "data/powerball-since-2020.json", checker: "check-powerball-numbers" },
    "mega-millions": { game: R.GAMES.mm, cls: "mm", dataset: "5xaw-6ayf", history: "data/mega-millions-since-2020.json", checker: "check-mega-millions-numbers" }
  };
  var POWER_PLAYS = [2, 3, 4, 5, 10];
  /* Results are often in the next morning, sometimes a day or two later. */
  var LATE_DAYS = 3;

  /** What the address asks for: {page, date}, date null when it isn't one; null for no known game. */
  function read(search) {
    var q = new URLSearchParams(String(search || "").slice(0, 200));
    var name = q.get("game");
    if (!name || !Object.prototype.hasOwnProperty.call(PAGES, name)) return null;
    var date = q.get("date");
    return { page: PAGES[name], date: R.isDate(date) ? date : null };
  }

  /** Why [date] can't have a drawing here, or null: "date", "old", "none" (no drawing that day), "future". */
  function refusal(ask, today) {
    if (!ask.date) return "date";
    if (ask.date < R.FIRST_DAY) return "old";
    if (!R.isDrawDay(ask.page.game, ask.date)) return "none";
    return ask.date > today ? "future" : null;
  }

  function multiplier(v) {
    var n = Number(v);
    return POWER_PLAYS.indexOf(n) >= 0 ? n : null;
  }

  /** The one trusted drawing of [ask] in [list], or null. */
  function pick(ask, list) {
    return R.settle(ask.page.game, list.filter(function (d) { return d && d.date === ask.date; }))[0] || null;
  }

  /** The drawing the Worker wrote into the page, with its Power Play, or null. */
  function fromPage(ask, text) {
    var d;
    try { d = JSON.parse(text); } catch (e) { return null; }
    if (!d || typeof d !== "object") return null;
    var draw = pick(ask, [{ date: d.date, whites: d.whites, bonus: d.bonus }]);
    if (draw) draw.mult = multiplier(d.mult);
    return draw;
  }

  function same(a, b) {
    return a.bonus === b.bonus && a.whites.join() === b.whites.join();
  }

  /**
   * The drawing in the history file and New York's rows, or null. The file
   * goes first: it was compared with the app's results server and corrects
   * a drawing New York has wrong. So without the file there is no answer,
   * and a drawing newer than the file comes from New York. Only New York has
   * the Power Play number, taken from a row with these same numbers.
   */
  function fromSources(ask, file, rows) {
    var game = ask.page.game;
    if (!file || !Array.isArray(file.draws)) return null;
    rows = Array.isArray(rows) ? rows : [];
    var draw = pick(ask, file.draws.map(R.fromFileLine)) ||
      pick(ask, rows.map(function (row) { return R.fromOpenData(game, row); }));
    if (!draw) return null;
    draw.mult = null;
    if (game.key === "pb") {
      rows.forEach(function (row) {
        var d = pick(ask, [R.fromOpenData(game, row)]);
        if (d && same(d, draw)) draw.mult = multiplier(row.multiplier);
      });
    }
    return draw;
  }

  /**
   * What [line] wins in [draw]. `times`: Power Play bought (true), or the
   * multiplier printed on a Mega Millions line, or null when not said.
   * Dollars in `min` and `max`; both 0 for no prize. `open`: Power Play was
   * bought but its number isn't known here, so the amount is without it.
   */
  function check(ask, draw, line, times) {
    var rules = R.rulesOn(ask.page.game, draw.date);
    var whites = draw.whites.filter(function (n) { return line.whites.indexOf(n) >= 0; }).length;
    var bonus = draw.bonus === line.bonus;
    var base = rules.prizes[whites + "," + (bonus ? 1 : 0)];
    var out = { whites: whites, bonus: bonus, jackpot: base === "J", min: 0, max: 0, open: false };
    if (!base || out.jackpot) return out;
    if (ask.page.game.key === "mm") {
      var printed = rules.times[1] > 1 ? multiplier(times) : null;
      out.min = base * (printed || rules.times[0]);
      out.max = base * (printed || rules.times[1]);
      return out;
    }
    var by = 1;
    if (times === true) {
      // Power Play pays $2,000,000 for all 5, whatever number is drawn.
      if (base === 1000000) by = 2;
      else if (draw.mult) by = draw.mult;
      else out.open = true;
    }
    out.min = out.max = base * by;
    return out;
  }

  function dollars(n) { return "$" + n.toLocaleString("en-US"); }

  /** "3 numbers and the Powerball". */
  function matchWords(ask, r) {
    var parts = [];
    if (r.whites) parts.push(r.whites === 5 ? "all 5 numbers" : r.whites + (r.whites === 1 ? " number" : " numbers"));
    if (r.bonus) parts.push("the " + ask.page.game.bonusName);
    return parts.join(" and ");
  }

  /** The checked line for a screen reader: "Your numbers: 31, drawn. 2, not drawn. ... Powerball 19, drawn." */
  function lineWords(ask, draw, line) {
    var said = function (n, hit) { return n + (hit ? ", drawn." : ", not drawn."); };
    return "Your numbers: " + line.whites.map(function (n) { return said(n, draw.whites.indexOf(n) >= 0); }).join(" ") +
      " " + ask.page.game.bonusName + " " + said(line.bonus, line.bonus === draw.bonus);
  }

  /** The answer: [what it won, what matched and what to know]. */
  function words(ask, draw, r, times) {
    var matched = matchWords(ask, r);
    var said = matched ? "You matched " + matched + "." : "None of your numbers were drawn.";
    if (r.jackpot) return ["The jackpot", said + " Keep the ticket safe and contact your state lottery."];
    if (!r.min) return ["No prize", said];
    var amount = r.min === r.max ? dollars(r.min) : dollars(r.min) + " to " + dollars(r.max);
    if (r.min !== r.max) said += " It depends on the multiplier printed on your line.";
    if (r.open) said += " That is without Power Play. This page doesn't have the Power Play number for this drawing.";
    if (ask.page.game.key === "mm" && draw.date < "2025-04-08") said += " That is without the Megaplier.";
    if (ask.page.game.key === "pb" && times !== true && (draw.mult || r.min === 1000000)) {
      var more = r.min === 1000000 ? 2000000 : r.min * draw.mult;
      said += " With Power Play it is " + dollars(more) + ".";
    }
    return [amount, said + " Confirm it with your state lottery."];
  }

  function longDate(iso, year) {
    var o = { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" };
    if (year !== false) o.year = "numeric";
    return new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", o);
  }

  /** The date in New York, where both games' drawing days are counted. */
  function easternToday(now) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  }

  /** The page's words when there is nothing to check: [title, words, whether to offer "Try again"]. */
  function refusalWords(ask, why, today) {
    if (!ask) return ["Which drawing?", "This link doesn't say which drawing to show.", false];
    var name = ask.page.game.name;
    if (why === "date") return [name, "This link doesn't say which drawing to show.", false];
    var day = longDate(ask.date);
    if (why === "old") return [name, "This page goes back to January 1, 2020. It can't show the drawing on " + day + ".", false];
    if (why === "none") return [name, "There was no " + name + " drawing on " + day + ".", false];
    if (why === "future") return [name, "The drawing on " + day + " hasn't happened yet.", false];
    if (why === "offline") return [name, "The numbers for " + day + " couldn't load. Check your connection and try again.", true];
    if (ask.date >= R.addDays(today, -LATE_DAYS)) return [name, "The numbers for " + day + " aren't in yet. They are often here within an hour of the drawing, sometimes the next morning.", true];
    return [name, "The numbers for " + day + " aren't available here. Your state lottery's site has them.", false];
  }

  global.DrawWatchDrawing = {
    PAGES: PAGES, read: read, refusal: refusal, fromPage: fromPage, fromSources: fromSources,
    check: check, words: words, lineWords: lineWords, refusalWords: refusalWords, easternToday: easternToday, longDate: longDate
  };
})(window);
