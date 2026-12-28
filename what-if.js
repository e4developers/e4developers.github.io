/* The page what-if.html: the form, the drawings it plays against and the
 * result. The rules are in what-if-math.js, the words in what-if-words.js,
 * the link in what-if-link.js, the chart and the picture in their own files.
 * Drawings: a history file made ahead of time (data/), plus the newest ones
 * straight from New York State's open data, which allows reads from any
 * site. Nothing typed here is sent anywhere. */
(function () {
  "use strict";
  var R = window.DrawWatchReplay, L = window.DrawWatchReplayLink, W = window.DrawWatchReplayWords;
  var SOURCES = {
    pb: { file: "data/powerball-since-2020.json", dataset: "d6yy-54nr" },
    mm: { file: "data/mega-millions-since-2020.json", dataset: "5xaw-6ayf" }
  };
  var PRIZES_SHOWN = 7;

  function $(id) { return document.getElementById(id); }
  var form = $("wi-form"), error = $("wi-error"), status = $("wi-status"), result = $("wi-result"), about = $("wi-about");
  var details = $("wi-details"), linkBox = $("wi-link"), said = $("wi-said");
  var whites = form.querySelectorAll("input[data-white]"), bonus = form.querySelector("input[data-bonus]");
  var buttons = document.querySelectorAll("[data-pick]");
  var game = R.GAMES.pb, shown = null, run = 0, histories = {};

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // --- Drawings ---------------------------------------------------------------

  /** JSON from [url], given up after 10 seconds. */
  function read(url) {
    return new Promise(function (done, fail) {
      var late = setTimeout(function () { fail(new Error("too slow")); }, 10000);
      fetch(url).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      }).then(function (body) { clearTimeout(late); done(body); }, function (e) { clearTimeout(late); fail(e); });
    });
  }
  /** The history file, read once per visit. */
  function history(g) {
    if (!histories[g.key]) {
      histories[g.key] = read(SOURCES[g.key].file).then(function (file) {
        return { draws: file.draws.map(R.fromFileLine), through: file.through };
      });
      histories[g.key].catch(function () { delete histories[g.key]; });
    }
    return histories[g.key];
  }
  /** Drawings after [since]; null when they can't be read. */
  function newer(g, since) {
    var url = "https://data.ny.gov/resource/" + SOURCES[g.key].dataset + ".json?$limit=1000&$order=draw_date&$where=" +
      encodeURIComponent("draw_date > '" + since + "T23:59:59'");
    return read(url).then(function (rows) {
      return rows.map(function (row) { return R.fromOpenData(g, row); });
    }).catch(function () { return null; });
  }
  /** Yesterday in New York: the last day whose drawing is surely over. */
  function yesterday() {
    var p = {};
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return R.addDays(p.year + "-" + p.month + "-" + p.day, -1);
  }

  // --- The form ---------------------------------------------------------------

  function choose(g) {
    game = g;
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-pick") === g.key)); });
    $("wi-whites-label").textContent = "5 numbers, 1 to " + g.max;
    $("wi-bonus-label").textContent = g.bonusName;
    bonus.setAttribute("aria-label", g.bonusName + ", 1 to " + g.bonusMax);
    form.querySelector(".picks").className = "picks " + g.key;
    $("wi-price").textContent = g.key === "pb" ? "One $2 play in every drawing, no extras." : "One play in every drawing: $2 each until April 4, 2025, $5 since.";
  }
  function fill(line) {
    whites.forEach(function (i, k) { i.value = line.whites[k]; });
    bonus.value = line.bonus;
  }
  function fault(text, input) {
    error.textContent = text;
    whites.forEach(function (i) { i.removeAttribute("aria-invalid"); });
    bonus.removeAttribute("aria-invalid");
    if (input) { input.setAttribute("aria-invalid", "true"); input.focus(); }
  }
  /** The typed line, or null after saying what is wrong with it. */
  function typed() {
    var nums = [], wrong = null, seen = {};
    whites.forEach(function (i) {
      var v = i.value.trim(), n = /^\d{1,2}$/.test(v) ? Number(v) : 0;
      if (!wrong && (n < 1 || n > game.max || seen[n])) wrong = { input: i, twice: !!seen[n] };
      seen[n] = true;
      nums.push(n);
    });
    if (wrong) {
      fault(wrong.twice ? "The 5 numbers must all be different." : "Enter 5 numbers from 1 to " + game.max + ".", wrong.input);
      return null;
    }
    var b = /^\d{1,2}$/.test(bonus.value.trim()) ? Number(bonus.value) : 0;
    if (b < 1 || b > game.bonusMax) { fault("Enter the " + game.bonusName + ", from 1 to " + game.bonusMax + ".", bonus); return null; }
    fault("");
    return { whites: nums.sort(function (x, y) { return x - y; }), bonus: b };
  }
  /** A whole number from 1 to [max], each as likely as the next. */
  function random(max) {
    var box = new Uint32Array(1), limit = Math.floor(4294967296 / max) * max;
    do { crypto.getRandomValues(box); } while (box[0] >= limit);
    return 1 + box[0] % max;
  }
  function quickPick() {
    var nums = [];
    while (nums.length < 5) { var n = random(game.max); if (nums.indexOf(n) < 0) nums.push(n); }
    return { whites: nums.sort(function (x, y) { return x - y; }), bonus: random(game.bonusMax) };
  }

  // --- The result -------------------------------------------------------------

  function hideResult() {
    run++;
    shown = null;
    linkBox.value = "";
    linkBox.hidden = true;
    said.textContent = "";
    result.hidden = true;
    details.hidden = true;
    about.hidden = false;
    status.textContent = "";
  }

  /** Plays [line] up to [to] (a link's last day), or up to yesterday. [ask] moves focus to the answer. */
  function play(line, to, ask) {
    hideResult();
    var g = game, mine = ++run, end = yesterday();
    if (to && to < end) end = to;
    status.textContent = "Playing every drawing\u2026";
    history(g).then(function (past) {
      return (end > past.through ? newer(g, past.through) : Promise.resolve([])).then(function (more) {
        if (mine !== run) return;
        var draws = R.settle(g, past.draws.concat(more || []));
        var all = R.replay(g, line, draws, end);
        if (!all.count) { status.textContent = "There was no " + g.name + " drawing in that time."; return; }
        // The result ends with the last drawing we have; what comes after is said apart.
        var r = R.replay(g, line, draws, all.last);
        var waiting = all.missing.filter(function (d) { return d > all.last; });
        status.textContent = "";
        // A link that asks for more than we can count today keeps its address, so it can be opened again later.
        show(r, waiting, more === null, ask, !!to && (more === null || end < to));
      });
    }).catch(function () {
      if (mine !== run) return;
      status.textContent = "The past drawings could not be loaded. Your numbers are still here. Try again in a minute.";
    });
  }

  function row(cells, head) {
    var tr = el("tr");
    cells.forEach(function (c, i) {
      var cell = el(head || !i ? "th" : "td", null, c);
      if (head) cell.scope = "col"; else if (!i) cell.scope = "row";
      tr.appendChild(cell);
    });
    return tr;
  }

  function show(r, waiting, unread, ask, keepAddress) {
    shown = r;
    about.hidden = true;
    result.hidden = false;
    details.hidden = false;
    said.textContent = "";
    linkBox.hidden = true;

    var balls = $("wi-balls");
    balls.textContent = "";
    r.line.whites.forEach(function (n) { balls.appendChild(ball(n, "")); });
    balls.appendChild(ball(r.line.bonus, r.game.key));
    balls.appendChild(el("span", "sr", r.line.whites.join(", ") + ", " + r.game.bonusName + " " + r.line.bonus));
    $("wi-coverage").textContent = W.coverage(r);

    var v = W.verdict(r);
    $("wi-label").textContent = v.label;
    $("wi-amount").textContent = v.amount;
    $("wi-amount").className = "wi-amount" + (v.amount.length > 12 ? " long" : "");
    $("wi-spent").textContent = W.money(r.spent);
    $("wi-won").textContent = W.range(r.min, r.max);
    $("wi-won-label").textContent = r.jackpots ? "Other prizes" : "Won";
    $("wi-back").textContent = W.cameBack(r);
    $("wi-back").parentNode.hidden = !W.cameBack(r);
    $("wi-best").textContent = W.best(r, R.closest(r));

    var notes = $("wi-notes");
    notes.textContent = "";
    (v.note ? [v.note] : []).concat(W.notes(r.missing, waiting, unread, r.last)).forEach(function (t) { notes.appendChild(el("p", null, t)); });
    if (!waiting.length && hasDrawing(r.game, R.addDays(r.last, 1), yesterday())) {
      var more = el("button", "wi-text", "Count the drawings since then");
      more.type = "button";
      more.addEventListener("click", function () { play(r.line, null, true); });
      var p = el("p", null, "This result ends on " + W.day(r.last, true) + ". ");
      p.appendChild(more);
      notes.appendChild(p);
    }

    window.DrawWatchReplayChart.draw($("wi-chart"), $("wi-tip"), r);
    years(r);
    prizes(r, false);
    if (!keepAddress) window.history.replaceState(null, "", L.write(r.game, r.line, r.last));
    if (ask) {
      $("wi-answer").focus({ preventScroll: true });
      var top = result.getBoundingClientRect().top;
      if (top < 64 || top > window.innerHeight * 0.4) result.scrollIntoView({ block: "start" });
    }
  }
  function ball(n, cls) {
    var b = el("i", "ball " + cls, String(n));
    b.setAttribute("aria-hidden", "true");
    return b;
  }
  function hasDrawing(g, from, to) {
    for (var d = from; d <= to; d = R.addDays(d, 1)) if (R.isDrawDay(g, d)) return true;
    return false;
  }
  function years(r) {
    var body = $("wi-years");
    body.textContent = "";
    R.byYear(r).forEach(function (y) {
      var jackpot = r.wins.some(function (w) { return w.jackpot && w.date.slice(0, 4) === String(y.year); });
      body.appendChild(row([y.year, W.grouped(y.count), W.money(y.spent), W.range(y.min, y.max) + (jackpot ? " + jackpot" : "")]));
    });
  }
  function prizes(r, all) {
    var body = $("wi-prizes"), wins = r.wins.slice().reverse(), more = $("wi-more");
    $("wi-prizes-title").textContent = wins.length === 1 ? "1 prize" : W.grouped(wins.length) + " prizes";
    body.textContent = "";
    (all ? wins : wins.slice(0, PRIZES_SHOWN)).forEach(function (w) {
      body.appendChild(row([W.day(w.date, true), W.matched(r.game, w), W.prize(w)]));
    });
    body.parentNode.hidden = !wins.length;
    more.hidden = all || wins.length <= PRIZES_SHOWN;
    more.textContent = "Show all " + wins.length;
  }

  // --- Sending it on ----------------------------------------------------------

  function url() { return "https://drawwatch.app/what-if" + L.write(shown.game, shown.line, shown.last); }
  function copy() {
    if (!shown) return;
    var id = run;
    var link = url();
    function byHand() {
      if (id !== run) return;
      linkBox.hidden = false;
      linkBox.value = link;
      linkBox.focus();
      linkBox.select();
      said.textContent = "Copy the link from the box.";
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) { byHand(); return; }
    navigator.clipboard.writeText(link).then(function () { if (id === run) said.textContent = "Link copied. It opens this same result."; }, byHand);
  }
  function save() {
    if (!shown) return;
    var id = run;
    window.DrawWatchReplayPicture.make(shown).then(function (blob) {
      if (id !== run) return;
      var a = el("a");
      a.href = URL.createObjectURL(blob);
      a.download = "what-if.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      said.textContent = "Picture saved to your downloads.";
    }).catch(function () { if (id === run) said.textContent = "The picture could not be made. The link still works."; });
  }
  function send() {
    if (!shown) return;
    var r = shown, words = W.share(r) + "\n" + url();
    window.DrawWatchReplayPicture.make(r).then(function (blob) {
      if (r !== shown) return;
      return navigator.share({ files: [new File([blob], "what-if.png", { type: "image/png" })], text: words });
    }).catch(function (e) {
      if (r !== shown || (e && e.name === "AbortError")) return;
      said.textContent = "Sharing did not open. Copy the link instead.";
    });
  }
  function canSend() {
    try {
      return !!navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.png", { type: "image/png" })] });
    } catch (e) { return false; }
  }

  // --- Wiring -----------------------------------------------------------------

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    hideResult();
    var line = typed();
    if (line) play(line, null, true);
  });
  $("wi-quick").addEventListener("click", function () {
    var line = quickPick();
    fill(line);
    fault("");
    play(line, null, true);
  });
  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      var g = R.GAMES[b.getAttribute("data-pick")];
      if (g === game) return;
      choose(g);
      fault("");
      hideResult();
      window.history.replaceState(null, "", location.pathname);
    });
  });
  // A full number moves on to the next empty box, and leaves a filled one alone.
  var boxes = form.querySelectorAll("input[inputmode=numeric]");
  boxes.forEach(function (i, k) {
    i.addEventListener("focus", function () { i.select(); });
    i.addEventListener("input", function (e) {
      hideResult();
      if (location.hash) window.history.replaceState(null, "", location.pathname);
      if (i.value.length >= 2 && e.inputType !== "deleteContentBackward" && boxes[k + 1] && !boxes[k + 1].value) boxes[k + 1].focus();
    });
  });
  $("wi-more").addEventListener("click", function () {
    if (!shown) return;
    prizes(shown, true);
    $("wi-prizes-title").focus();
  });
  $("wi-copy").addEventListener("click", copy);
  $("wi-save").addEventListener("click", save);
  $("wi-send").addEventListener("click", send);
  $("wi-send").hidden = !canSend();
  var resize = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resize);
    resize = setTimeout(function () { if (shown) window.DrawWatchReplayChart.draw($("wi-chart"), $("wi-tip"), shown); }, 150);
  });

  /** Opens what the address says: a result, or an empty form. */
  function open() {
    hideResult();
    var link = L.read(location.hash);
    if (!link) {
      choose(game);
      if (/[#&]n=/.test(location.hash)) status.textContent = "That link is not complete. Type your numbers instead.";
      return;
    }
    choose(link.game);
    fill(link.line);
    fault("");
    play(link.line, link.to, false);
  }
  window.addEventListener("hashchange", function () {
    if (location.hash !== "#main") open(); // "Skip to content" leaves the result alone.
  });
  open();
})();
