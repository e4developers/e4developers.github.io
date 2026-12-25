/* What what-if.html says about a result (what-if-math.js). Words only: no
 * page, no clock. A loss is never softened, a jackpot never gets an amount,
 * and totals with drawings missing say so. */
(function () {
  "use strict";
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function grouped(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  /** Whole cents as "$2,016" or "$2,016.50". */
  function money(cents) {
    var rest = cents % 100;
    return "$" + grouped(Math.floor(cents / 100)) + (rest ? "." + (rest < 10 ? "0" : "") + rest : "");
  }
  /** "$4", or "$4 to $20" when the multiplier isn't known. */
  function range(min, max) { return min === max ? money(min) : money(min) + " to " + money(max); }
  /** "Dec 23, 2026", with the weekday in front when asked. */
  function day(iso, weekday) {
    var d = new Date(iso + "T12:00:00Z");
    return (weekday ? DAYS[d.getUTCDay()] + ", " : "") + MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear();
  }
  function days(list) { return list.map(function (d) { return day(d, true); }).join("; "); }
  function count(n, one, many) { return grouped(n) + " " + (n === 1 ? one : many); }

  /** "3 numbers + Powerball", "1 number + Mega Ball", "Powerball only". */
  function matched(game, win) {
    if (!win.hits) return game.bonusName + " only";
    return win.hits + (win.hits === 1 ? " number" : " numbers") + (win.bonus ? " + " + game.bonusName : "");
  }
  function prize(win) { return win.jackpot ? "Jackpot, not counted" : range(win.min, win.max); }

  function coverage(r) {
    return count(r.count, r.game.name + " drawing", r.game.name + " drawings") + ", " + day(r.first) + " to " + day(r.last);
  }

  /** Why a Mega Millions result is a range, or "". */
  function whyRange(r) {
    return r.min === r.max ? "" : "This is a range because each play since April 8, 2025 has its own multiplier, 2\u00D7 to 10\u00D7, and nobody can know which one you would have had.";
  }

  /** The answer: a label, the amount that is set in the largest type, and what has to be said with it. */
  function verdict(r) {
    var least = r.spent - r.max, most = r.spent - r.min; // what was lost, at best and at worst
    var here = r.missing.length ? "In the drawings we have, you" : "You";
    if (r.jackpots) {
      var hits = r.wins.filter(function (w) { return w.jackpot; });
      return {
        label: hits.length === 1 ? "These numbers hit the jackpot on" : "These numbers hit the jackpot " + hits.length + " times",
        amount: hits.map(function (w) { return day(w.date); }).join(" and "),
        note: (least > 0 ? "Without it you would have lost " + range(least, most) + ". " : "") + "The jackpot is not in the totals here. What you would have been paid depends on how many people shared it, cash or yearly payments, and tax."
      };
    }
    if (least > 0) return { label: here + " would have lost", amount: range(least, most), note: whyRange(r) };
    if (most < 0) return { label: here + " would have come out ahead by", amount: range(-most, -least), note: whyRange(r) };
    if (!least && !most) return { label: here + " would have broken even", amount: "$0", note: "" };
    return {
      label: here + " would have ended between",
      amount: (most ? money(most) + " lost" : "even") + " and " + (least ? money(-least) + " ahead" : "even"),
      note: whyRange(r)
    };
  }

  /** "8% of the money came back." Only for a loss with nothing missing or unknown, as in the app. */
  function cameBack(r) {
    if (r.jackpots || r.missing.length || !r.spent || r.max >= r.spent) return "";
    var low = Math.round(100 * r.min / r.spent), high = Math.round(100 * r.max / r.spent);
    return low === high ? low + "%" : low + "% to " + high + "%";
  }

  function best(r, win) {
    if (!win) return "These numbers never won a prize in these drawings.";
    var text = "Best match: " + matched(r.game, win) + " on " + day(win.date, true) + ".";
    if (win.jackpot) return text;
    return text + " It would have paid " + range(win.min, win.max) + ". The jackpot needs all 5 numbers and the " + r.game.bonusName + ".";
  }

  /** What isn't counted: [gaps] inside the period, [waiting] after its last drawing. */
  function notes(gaps, waiting, unread, last) {
    var out = [];
    if (gaps.length) out.push(count(gaps.length, "drawing has", "drawings have") + " no result here, so nothing was spent or won on " + (gaps.length === 1 ? "it" : "them") + ": " + days(gaps) + ".");
    if (waiting.length && unread) out.push("The newest drawings could not be loaded. This stops at " + day(last, true) + ". Load this page again to get the rest.");
    else if (waiting.length) out.push("Not in yet, so not counted: " + days(waiting) + ".");
    return out;
  }

  /** The words sent along with the link or the picture. */
  function share(r) {
    var start = r.line.whites.join(" ") + " and " + r.game.bonusName + " " + r.line.bonus + " in " + coverage(r) + ": ";
    var least = r.spent - r.max, most = r.spent - r.min;
    if (r.jackpots) return start + "a jackpot match on " + verdict(r).amount + ".";
    return start + money(r.spent) + " spent, " + range(r.min, r.max) + " won" + (least > 0 ? ", " + range(least, most) + " lost" : "") + ".";
  }

  window.DrawWatchReplayWords = {
    money: money, range: range, day: day, matched: matched, prize: prize, coverage: coverage,
    verdict: verdict, cameBack: cameBack, best: best, notes: notes, share: share, grouped: grouped
  };
})();
