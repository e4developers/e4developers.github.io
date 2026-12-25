/* The chart on what-if.html: money spent and money won since January 2020,
 * one drawing at a time. Drawn as SVG at the width it gets. The year table
 * next to it holds the same numbers for anyone who can't use a picture. */
(function () {
  "use strict";
  var W = window.DrawWatchReplayWords;
  var NS = "http://www.w3.org/2000/svg";

  function time(iso) { return Date.parse(iso + "T12:00:00Z"); }

  /** Three or four round steps up to [top] cents. */
  function steps(top) {
    var raw = top / 3, size = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var step = [1, 2, 2.5, 5, 10].map(function (m) { return m * size; }).filter(function (s) { return s >= raw; })[0];
    var out = [];
    for (var v = 0; v <= top * 1.001; v += step) out.push(Math.round(v));
    return out;
  }
  /** An axis amount: "$500", "$250K", "$1M". */
  function tick(cents) {
    var d = cents / 100;
    if (d >= 1e6) return "$" + (d / 1e6) + "M";
    if (d >= 1e4) return "$" + (d / 1e3) + "K";
    return W.money(cents);
  }

  /** Where everything goes for a box of [width] by [height]. Shared with the picture. */
  function layout(r, width, height, text) {
    var pad = { left: text * 4.1, right: 6, top: text * 2, bottom: text * 1.9 };
    var top = Math.max(r.spent, r.max, 100);
    var from = time("2020-01-01"), to = Math.max(time(r.last), from + 86400000);
    function x(iso) { return pad.left + (width - pad.left - pad.right) * (time(iso) - from) / (to - from); }
    function y(cents) { return pad.top + (height - pad.top - pad.bottom) * (1 - cents / top); }
    var last = r.points[r.points.length - 1];
    var years = [];
    for (var yr = 2020; time(yr + "-01-01") <= to; yr++) years.push({ year: yr, x: x(yr + "-01-01") });
    // Skip years when their labels would touch.
    var every = Math.ceil(text * 3.2 / Math.max(1, years.length > 1 ? years[1].x - years[0].x : 1e9));
    var spentY = y(last.spent) - text * 0.6, wonY = y(last.max) - text * 0.6;
    if (Math.abs(spentY - wonY) < text * 1.5) {
      if (spentY <= wonY) wonY = y(last.max) + text * 1.4; else spentY = y(last.spent) + text * 1.4;
    }
    return {
      x: x, y: y, width: width, height: height, pad: pad,
      ticks: steps(top).map(function (v) { return { y: y(v), label: tick(v) }; }),
      years: years.filter(function (_, i) { return i % every === 0; }),
      spentLabel: { x: width - pad.right, y: spentY, text: "Spent" },
      wonLabel: { x: width - pad.right, y: Math.min(wonY, height - pad.bottom - text * 0.4), text: r.jackpots ? "Other prizes" : "Won" }
    };
  }

  /** The line for one amount as [x, y] corners: money moves on drawing days, so it steps. */
  function corners(r, l, amount) {
    var out = [[l.x("2020-01-01"), l.y(0)]];
    r.points.forEach(function (p) {
      var at = l.x(p.date), was = out[out.length - 1][1], now = l.y(p[amount]);
      if (now !== was) out.push([at, was], [at, now]);
    });
    out.push([l.x(r.last), out[out.length - 1][1]]);
    return out;
  }

  function el(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  function path(points) {
    return "M" + points.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L");
  }

  /** Draws [r] into [box]; [tip] shows one drawing's amounts under the pointer. */
  function draw(box, tip, r) {
    var width = Math.max(260, Math.floor(box.clientWidth));
    var text = parseFloat(getComputedStyle(box).fontSize) || 14;
    var height = Math.round(Math.max(170, Math.min(240, width * 0.4)) + text);
    var l = layout(r, width, height, text);
    var svg = el("svg", { viewBox: "0 0 " + width + " " + height, width: width, height: height, role: "img",
      "aria-label": "Money over time. By " + W.day(r.last) + " spending reached " + W.money(r.spent) + " and prizes " + W.range(r.min, r.max) + ". The year table has the numbers." });
    l.ticks.forEach(function (t) {
      svg.appendChild(el("line", { x1: l.pad.left, x2: width - l.pad.right, y1: t.y, y2: t.y, "class": "wi-grid" }));
      svg.appendChild(el("text", { x: l.pad.left - 8, y: t.y + text * 0.35, "text-anchor": "end", "class": "wi-tick" }, t.label));
    });
    l.years.forEach(function (t, i) {
      svg.appendChild(el("text", { x: t.x, y: height - text * 0.4, "text-anchor": i ? "middle" : "start", "class": "wi-tick" }, String(t.year)));
    });
    if (r.min !== r.max) {
      svg.appendChild(el("path", { d: path(corners(r, l, "max").concat(corners(r, l, "min").reverse())) + "Z", "class": "wi-band" }));
      svg.appendChild(el("path", { d: path(corners(r, l, "min")), "class": "wi-won" }));
    }
    svg.appendChild(el("path", { d: path(corners(r, l, "max")), "class": "wi-won" }));
    svg.appendChild(el("path", { d: path(corners(r, l, "spent")), "class": "wi-spent" }));
    [l.spentLabel, l.wonLabel].forEach(function (t) {
      svg.appendChild(el("text", { x: t.x, y: t.y, "text-anchor": "end", "class": "wi-name" }, t.text));
    });
    var hair = el("line", { y1: l.pad.top, y2: height - l.pad.bottom, x1: 0, x2: 0, "class": "wi-hair", visibility: "hidden" });
    svg.appendChild(hair);
    box.textContent = "";
    box.appendChild(svg);
    box.appendChild(tip);
    tip.hidden = true;

    function point(e) {
      var rect = svg.getBoundingClientRect();
      var px = (e.clientX - rect.left) * width / rect.width;
      var near = r.points[0], gap = Infinity;
      r.points.forEach(function (p) { var d = Math.abs(l.x(p.date) - px); if (d < gap) { gap = d; near = p; } });
      var at = l.x(near.date);
      hair.setAttribute("x1", at);
      hair.setAttribute("x2", at);
      hair.setAttribute("visibility", "visible");
      tip.textContent = W.day(near.date, true) + ": spent " + W.money(near.spent) + ", won " + W.range(near.min, near.max);
      tip.hidden = false;
      tip.style.left = Math.max(0, Math.min(width - tip.offsetWidth, at - tip.offsetWidth / 2)) + "px";
    }
    function leave() { hair.setAttribute("visibility", "hidden"); tip.hidden = true; }
    svg.addEventListener("pointermove", point);
    svg.addEventListener("pointerdown", point);
    svg.addEventListener("pointerleave", leave);
  }

  window.DrawWatchReplayChart = { draw: draw, layout: layout, corners: corners };
})();
