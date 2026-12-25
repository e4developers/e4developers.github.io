/* The picture of a what-if.html result that people save or send: a 1080 by
 * 1080 PNG drawn here in the browser. Everything the page says about the
 * totals that changes their meaning is on the picture too. */
(function () {
  "use strict";
  var W = window.DrawWatchReplayWords;
  var C = window.DrawWatchReplayChart;
  var SIZE = 1080, PAD = 72;
  var INK = "#0E0F11", SOFT = "#3C4148", MUTED = "#646A73", LINE = "#D3D3CD", PAPER = "#F5F5F2", CARD = "#FFFFFF", MONEY = "#0A8A54", BAND = "#CFE8DC";
  var BONUS = { pb: ["#FF4155", "#FFFFFF"], mm: ["#FFC23D", "#1D1400"] };
  var DISPLAY = '"Unbounded", system-ui, sans-serif', BODY = '"DM Sans", system-ui, sans-serif';

  /** Writes [text] in lines no wider than [max]; returns the next free y. */
  function wrap(g, text, x, y, max, lead) {
    var line = "";
    text.split(" ").forEach(function (word) {
      var next = line ? line + " " + word : word;
      if (line && g.measureText(next).width > max) { g.fillText(line, x, y); y += lead; line = word; } else line = next;
    });
    if (line) { g.fillText(line, x, y); y += lead; }
    return y;
  }
  /** The largest size up to [from] at which [text] fits [max]. */
  function fit(g, text, from, max) {
    var size = from;
    do { g.font = "700 " + size + "px " + DISPLAY; size -= 2; } while (size > 30 && g.measureText(text).width > max);
    return size + 2;
  }
  function trace(g, points) {
    g.beginPath();
    points.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
  }

  function chart(g, r, x, y, width, height) {
    var text = 26, l = C.layout(r, width, height, text);
    g.save();
    g.translate(x, y);
    g.font = "500 " + (text - 2) + "px " + BODY;
    l.ticks.forEach(function (t) {
      g.strokeStyle = LINE; g.lineWidth = 1.5;
      trace(g, [[l.pad.left, t.y], [width - l.pad.right, t.y]]);
      g.stroke();
      g.fillStyle = MUTED; g.textAlign = "right";
      g.fillText(t.label, l.pad.left - 12, t.y + 9);
    });
    l.years.forEach(function (t, i) { g.fillStyle = MUTED; g.textAlign = i ? "center" : "left"; g.fillText(String(t.year), t.x, height - 6); });
    g.lineJoin = "round";
    if (r.min !== r.max) {
      trace(g, C.corners(r, l, "max").concat(C.corners(r, l, "min").reverse()));
      g.fillStyle = BAND; g.fill();
      trace(g, C.corners(r, l, "min")); g.strokeStyle = MONEY; g.lineWidth = 4; g.stroke();
    }
    trace(g, C.corners(r, l, "max")); g.strokeStyle = MONEY; g.lineWidth = 4; g.stroke();
    trace(g, C.corners(r, l, "spent")); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
    g.textAlign = "right"; g.fillStyle = INK; g.font = "700 " + text + "px " + BODY;
    [l.spentLabel, l.wonLabel].forEach(function (t) {
      g.lineWidth = 8; g.strokeStyle = CARD; g.strokeText(t.text, t.x, t.y); g.fillText(t.text, t.x, t.y);
    });
    g.restore();
  }

  function paint(g, r) {
    var said = W.verdict(r), inner = SIZE - 2 * PAD, y;
    g.fillStyle = PAPER; g.fillRect(0, 0, SIZE, SIZE);
    g.fillStyle = CARD; g.fillRect(36, 36, SIZE - 72, SIZE - 72);
    g.strokeStyle = LINE; g.lineWidth = 2; g.strokeRect(36, 36, SIZE - 72, SIZE - 72);

    g.textAlign = "left"; g.fillStyle = INK; g.font = "700 40px " + DISPLAY;
    y = wrap(g, "What if you had played these numbers in every drawing?", PAD, 112, inner, 52);

    var cx = PAD + 38;
    r.line.whites.concat(r.line.bonus).forEach(function (n, i) {
      var bonus = i === 5, colors = BONUS[r.game.key];
      g.beginPath(); g.arc(cx, y + 26, 37, 0, 2 * Math.PI);
      g.fillStyle = bonus ? colors[0] : CARD; g.fill();
      if (!bonus) { g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); }
      g.fillStyle = bonus ? colors[1] : INK; g.textAlign = "center"; g.font = "700 30px " + DISPLAY;
      g.fillText(String(n), cx, y + 37);
      cx += 90;
    });
    y += 112;
    g.textAlign = "left"; g.fillStyle = SOFT; g.font = "500 28px " + BODY;
    g.fillText(W.coverage(r), PAD, y);

    y += 58;
    g.fillStyle = INK; g.font = "700 34px " + BODY;
    g.fillText(said.label, PAD, y);
    var size = fit(g, said.amount, 104, inner);
    y += size + 6;
    g.fillText(said.amount, PAD, y);

    y += 54;
    g.font = "500 30px " + BODY; g.fillStyle = SOFT;
    g.fillText((r.jackpots ? "Without the jackpot: spent " : "Spent ") + W.money(r.spent) + ", won " + W.range(r.min, r.max) + ".", PAD, y);
    if (r.min !== r.max) {
      y += 36; g.font = "500 24px " + BODY; g.fillStyle = MUTED;
      g.fillText("A range: the multiplier on each play since April 2025 can't be known.", PAD, y);
      g.font = "500 30px " + BODY; g.fillStyle = SOFT;
    }
    if (r.missing.length) { y += 38; g.fillText(r.missing.length + (r.missing.length === 1 ? " drawing" : " drawings") + " with no result left out.", PAD, y); }

    var foot = SIZE - 128;
    chart(g, r, PAD, y + 14, inner, foot - 30 - (y + 14));
    g.textAlign = "left"; g.fillStyle = MUTED; g.font = "500 24px " + BODY;
    g.fillText("Past drawings say nothing about the next one.", PAD, foot + 22);
    g.fillText("Standard prizes, no extras, before tax. Not affiliated with any lottery.", PAD, foot + 56);
    g.textAlign = "right"; g.fillStyle = INK; g.font = "700 26px " + BODY;
    g.fillText("drawwatch.app/what-if", SIZE - PAD, foot + 22);
  }

  /** A promise of the PNG for [r]. */
  function make(r) {
    var ready = document.fonts && document.fonts.load
      ? Promise.all([document.fonts.load("700 40px Unbounded"), document.fonts.load("500 28px 'DM Sans'"), document.fonts.load("700 28px 'DM Sans'")]).catch(function () {})
      : Promise.resolve();
    return ready.then(function () {
      var canvas = document.createElement("canvas");
      canvas.width = SIZE;
      canvas.height = SIZE;
      paint(canvas.getContext("2d"), r);
      return new Promise(function (done, fail) {
        canvas.toBlob(function (blob) { if (blob) done(blob); else fail(new Error("no picture")); }, "image/png");
      });
    });
  }

  window.DrawWatchReplayPicture = { make: make };
})();
