/* The link that opens one result of what-if.html again:
 * #g=pb&n=5-17-28-40-50-12&to=2026-12-23 (game, five numbers and the bonus
 * ball, the last drawing counted). Everything sits after the #, so a browser
 * never sends it to a server. */
(function () {
  "use strict";
  var R = window.DrawWatchReplay;

  /** The part after the # for a result. */
  function write(game, line, to) {
    return "#g=" + game.key + "&n=" + line.whites.concat(line.bonus).join("-") + "&to=" + to;
  }

  /**
   * {game, line, to} from a link's # part; null when it isn't one of ours or
   * anything in it is off. [to] is null when the link has none.
   */
  function read(hash) {
    var q = {};
    String(hash || "").replace(/^#/, "").slice(0, 200).split("&").forEach(function (part) {
      var at = part.indexOf("=");
      if (at > 0) q[part.slice(0, at)] = part.slice(at + 1);
    });
    var game = q.g === "pb" || q.g === "mm" ? R.GAMES[q.g] : null;
    if (!game || !/^\d{1,2}(-\d{1,2}){5}$/.test(q.n || "")) return null;
    var n = q.n.split("-").map(Number);
    var line = { whites: n.slice(0, 5).sort(function (a, b) { return a - b; }), bonus: n[5] };
    if (!R.isLine(game, line)) return null;
    if (q.to !== undefined && !(R.isDate(q.to) && q.to >= R.FIRST_DAY)) return null;
    return { game: game, line: line, to: q.to || null };
  }

  window.DrawWatchReplayLink = { write: write, read: read };
})();
