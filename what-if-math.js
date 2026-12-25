/* The rules behind what-if.html: one line played once in every drawing since
 * January 1, 2020. No page, no network, no clock: the dates come in.
 * They are the app's own rules (lib/logic/historical_game_rules.dart,
 * lib/logic/replay_history_parser.dart, lib/features/what_if/replay_math.dart)
 * and tool/drawwatch_www/what_if.test.mjs in the app's repo holds the two to
 * the same totals. Money is whole cents. */
(function () {
  "use strict";

  var FIRST_DAY = "2020-01-01";

  // Base prizes in dollars by "white matches, bonus matched (1 or 0)".
  // "J" is the jackpot: named with its date, never counted in money.
  var POWERBALL = { "5,1": "J", "5,0": 1000000, "4,1": 50000, "4,0": 100, "3,1": 100, "3,0": 7, "2,1": 7, "1,1": 4, "0,1": 4 };
  var MEGA_OLD = { "5,1": "J", "5,0": 1000000, "4,1": 10000, "4,0": 500, "3,1": 200, "3,0": 10, "2,1": 10, "1,1": 4, "0,1": 2 };
  var MEGA_NEW = { "5,1": "J", "5,0": 1000000, "4,1": 10000, "4,0": 500, "3,1": 200, "3,0": 10, "2,1": 10, "1,1": 7, "0,1": 5 };

  // `rules`: what held from each date on. `days`: 0 is Sunday. `times`: the
  // lowest and highest multiplier a play can carry; Mega Millions prints a
  // random one on each play since April 8, 2025, so a prize is a range.
  var GAMES = {
    pb: {
      key: "pb", name: "Powerball", bonusName: "Powerball", max: 69, bonusMax: 26,
      rules: [
        { from: FIRST_DAY, days: [3, 6], price: 200, bonusMax: 26, prizes: POWERBALL, times: [1, 1] },
        { from: "2021-08-23", days: [1, 3, 6], price: 200, bonusMax: 26, prizes: POWERBALL, times: [1, 1] }
      ]
    },
    mm: {
      key: "mm", name: "Mega Millions", bonusName: "Mega Ball", max: 70, bonusMax: 24,
      rules: [
        { from: FIRST_DAY, days: [2, 5], price: 200, bonusMax: 25, prizes: MEGA_OLD, times: [1, 1] },
        { from: "2025-04-08", days: [2, 5], price: 500, bonusMax: 24, prizes: MEGA_NEW, times: [2, 10] }
      ]
    }
  };

  /** A real calendar date written "2026-12-23". */
  function isDate(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var t = Date.parse(s + "T12:00:00Z");
    return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
  }
  function addDays(iso, n) {
    return new Date(Date.parse(iso + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  }
  function rulesOn(game, date) {
    var found = null;
    game.rules.forEach(function (r) { if (date >= r.from) found = r; });
    return found;
  }
  function isDrawDay(game, date) {
    var r = rulesOn(game, date);
    return !!r && r.days.indexOf(new Date(date + "T12:00:00Z").getUTCDay()) >= 0;
  }
  function inRange(n, max) { return typeof n === "number" && n % 1 === 0 && n >= 1 && n <= max; }
  function fiveDifferent(nums, max) {
    return Array.isArray(nums) && nums.length === 5 && nums.every(function (n, i) {
      return inRange(n, max) && nums.indexOf(n) === i;
    });
  }

  /** A line someone can play today: five different numbers and the bonus ball. */
  function isLine(game, line) {
    return !!line && fiveDifferent(line.whites, game.max) && inRange(line.bonus, game.bonusMax);
  }

  /** One line of a history file ("2020-01-01 49 53 57 59 62 26") as a drawing, or null. */
  function fromFileLine(text) {
    var p = String(text).split(" ");
    if (p.length !== 7) return null;
    return { date: p[0], whites: p.slice(1, 6).map(Number), bonus: Number(p[6]) };
  }

  /** One row of New York State's open data as a drawing, or null. */
  function fromOpenData(game, row) {
    if (!row) return null;
    var n = String(row.winning_numbers || "").trim().split(/\s+/).map(Number);
    var bonus = game.key === "pb" ? n[5] : Number(row.mega_ball);
    if (n.length !== (game.key === "pb" ? 6 : 5)) return null;
    return { date: String(row.draw_date || "").slice(0, 10), whites: n.slice(0, 5), bonus: bonus };
  }

  /**
   * The drawings that can be trusted, oldest first, one per date. Left out,
   * never guessed: numbers outside that day's range, a day the game didn't
   * draw, and both results when two rows disagree about one date.
   */
  function settle(game, list) {
    var byDate = {}, disputed = {};
    list.forEach(function (d) {
      if (!d || !isDate(d.date) || !isDrawDay(game, d.date)) return;
      if (!fiveDifferent(d.whites, game.max) || !inRange(d.bonus, rulesOn(game, d.date).bonusMax)) return;
      var draw = { date: d.date, whites: d.whites.slice().sort(function (a, b) { return a - b; }), bonus: d.bonus };
      var had = byDate[d.date];
      if (had && (had.whites.join() !== draw.whites.join() || had.bonus !== draw.bonus)) disputed[d.date] = true;
      byDate[d.date] = draw;
    });
    return Object.keys(byDate).filter(function (k) { return !disputed[k]; }).sort().map(function (k) { return byDate[k]; });
  }

  /**
   * [line] played once in each of [draws] up to and including [to].
   * Missing drawings are listed and cost nothing; a jackpot is counted in
   * `jackpots` and has no amount.
   */
  function replay(game, line, draws, to) {
    if (!isLine(game, line) || !isDate(to)) throw new Error("Not a line this page can play");
    var spent = 0, min = 0, max = 0, jackpots = 0;
    var points = [], wins = [], have = {};
    draws.forEach(function (d) {
      if (d.date > to || have[d.date]) return;
      have[d.date] = true;
      var r = rulesOn(game, d.date);
      var hits = d.whites.filter(function (n) { return line.whites.indexOf(n) >= 0; }).length;
      var bonusHit = d.bonus === line.bonus;
      var base = r.prizes[hits + "," + (bonusHit ? 1 : 0)];
      spent += r.price;
      if (base) {
        var win = { date: d.date, hits: hits, bonus: bonusHit, jackpot: base === "J", min: 0, max: 0 };
        if (win.jackpot) jackpots++;
        else { win.min = base * r.times[0] * 100; win.max = base * r.times[1] * 100; }
        min += win.min;
        max += win.max;
        wins.push(win);
      }
      points.push({ date: d.date, spent: spent, min: min, max: max });
    });
    var missing = [];
    for (var day = FIRST_DAY; day <= to; day = addDays(day, 1)) {
      if (isDrawDay(game, day) && !have[day]) missing.push(day);
    }
    return {
      game: game, line: { whites: line.whites.slice(), bonus: line.bonus },
      count: points.length, first: points.length ? points[0].date : null, last: points.length ? points[points.length - 1].date : null,
      spent: spent, min: min, max: max, jackpots: jackpots, points: points, wins: wins, missing: missing
    };
  }

  /** The drawing that matched most, by the prize chart's own order (the app's "best match"), first one when tied. */
  function closest(result) {
    var order = ["5,1", "5,0", "4,1", "4,0", "3,1", "3,0", "2,1", "1,1", "0,1"];
    var best = null, rank = 99;
    result.wins.forEach(function (w) {
      var r = order.indexOf(w.hits + "," + (w.bonus ? 1 : 0));
      if (r < rank) { rank = r; best = w; }
    });
    return best;
  }

  /** Spending and prizes per calendar year, oldest first. */
  function byYear(result) {
    var years = [], before = { spent: 0, min: 0, max: 0 };
    result.points.forEach(function (p) {
      var y = years[years.length - 1];
      if (!y || y.year !== p.date.slice(0, 4)) { y = { year: p.date.slice(0, 4), count: 0, spent: 0, min: 0, max: 0 }; years.push(y); }
      y.count++;
      y.spent += p.spent - before.spent;
      y.min += p.min - before.min;
      y.max += p.max - before.max;
      before = p;
    });
    return years;
  }

  window.DrawWatchReplay = {
    FIRST_DAY: FIRST_DAY, GAMES: GAMES,
    isDate: isDate, addDays: addDays, isDrawDay: isDrawDay, rulesOn: rulesOn, isLine: isLine,
    fromFileLine: fromFileLine, fromOpenData: fromOpenData, settle: settle,
    replay: replay, closest: closest, byYear: byYear
  };
})();
