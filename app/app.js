/* Pass the CORE, web version. Mirrors the iPhone app: pick a state, take a timed practice test or a
   category set, see each answer explained, review, print. Data comes from data.js (built from the app). */
window.PTC_START = function () {
  "use strict";
  var D = window.PTC_DATA, app = document.getElementById("app");
  if (!D) { app.innerHTML = '<p class="loading">Could not load the questions (data.js is missing).</p>'; return; }

  var CATS = D.categories, STATES = D.states, QBYID = {};
  D.questions.forEach(function (q) { QBYID[q.id] = q; });
  var STATE = {}; STATES.forEach(function (s) { STATE[s.abbr] = s; });
  var CAT = {}; CATS.forEach(function (c) { CAT[c.key] = c; });
  var ICON = { pestManagement: "🐜", federalLaws: "🏛️", maLaws: "🗺️", stateLaws: "🏢", labels: "📄", formulations: "💧",
    toxicology: "⚕️", ppe: "🛡️", environment: "🍃", storage: "📦", equipment: "🔧" };
  var COUNTS = [50, 75, 100, 125, 150], SECS_PER_Q = 108, LETTERS = ["A", "B", "C", "D"];

  /* ---------- saved state (this browser only) ---------- */
  var KEY = "ptc.v1", S;
  try { S = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { S = {}; }
  S.lang = S.lang || "system"; S.fullCount = S.fullCount || 50; S.sessions = S.sessions || [];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode: keep going */ } }

  var ui = { view: S.state ? "home" : "picker", welcome: !S.seenWelcome, test: null, results: null, filter: "all", open: true };

  /* ---------- language ---------- */
  function lang() {
    if (S.lang === "en" || S.lang === "es") return S.lang;
    return ((navigator.language || "en").toLowerCase().indexOf("es") === 0) ? "es" : "en";
  }
  function L(en, es) { return lang() === "es" ? es : en; }
  function qText(q) { return lang() === "es" && q.es ? q.es.t : q.t; }
  function qExpl(q) { return lang() === "es" && q.es ? q.es.e : q.e; }
  function qOpts(q) { return lang() === "es" && q.es && q.es.o.length === q.o.length ? q.es.o : q.o; }
  function catName(k) { return lang() === "es" ? CAT[k].es : CAT[k].en; }

  /* ---------- question logic (same rules as the app) ---------- */
  function bankFor(st) { return D.questions.filter(function (q) { return !q.st || q.st === st; }); }
  function forCat(k, st) { return bankFor(st).filter(function (q) { return q.cat === k; }); }
  function shuffled(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // State-law questions were written with the right answer first; the app rotates their options by id.
  function rotation(q) {
    if (!q.st || q.cat === "maLaws" || q.o.length !== 4) return 0;
    var sensitive = q.o.some(function (o) {
      var l = o.toLowerCase();
      return l.indexOf("of the above") >= 0 || l.indexOf("of these") >= 0 || l.indexOf("all of") >= 0 ||
        l.indexOf("none of") >= 0 || l.indexOf("both ") === 0;
    });
    return sensitive ? 0 : q.id % 4;
  }
  function dispOpts(q) { var o = qOpts(q), k = rotation(q); return k > 0 && o.length === 4 ? o.slice(k).concat(o.slice(0, k)) : o; }
  function dispCorrect(q) { var k = rotation(q); return k > 0 ? ((q.c - k) % 4 + 4) % 4 : q.c; }

  /* ---------- helpers ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function clock(t) { var m = Math.floor(t / 60), s = t % 60; return m + ":" + (s < 10 ? "0" : "") + s; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function countLabel(n) {
    var base = L(n + " questions · " + (n * SECS_PER_Q / 60) + " min", n + " preguntas · " + (n * SECS_PER_Q / 60) + " min");
    return n === 50 ? base + L(" (exam length)", " (como el examen)") : base;
  }
  function answeredCount(t) { return Object.keys(t.answers).length; }

  /* ---------- sessions ---------- */
  function persist() {
    var t = ui.test; if (!t || t.complete) return;
    var rec = { id: t.id, ids: t.ids, answers: t.answers, idx: t.idx, time: t.time, timed: t.timed, title: t.title, st: t.st, full: t.full };
    var i = S.sessions.findIndex(function (s) { return s.id === t.id; });
    if (i >= 0) S.sessions[i] = rec; else S.sessions.unshift(rec);
    save();
  }
  function removeSession(id) { S.sessions = S.sessions.filter(function (s) { return s.id !== id; }); save(); }
  function startFull() {
    var n = S.fullCount, qs = shuffled(bankFor(S.state)).slice(0, n);
    openTest({ id: uid(), ids: qs.map(function (q) { return q.id; }), answers: {}, idx: 0, time: n * SECS_PER_Q, full: n * SECS_PER_Q, timed: true,
      title: n === 50 ? L("Full Practice Test", "Examen de práctica completo") : L("Practice Test · " + n + " questions", "Examen de práctica · " + n + " preguntas"),
      st: S.state });
  }
  function startCat(k) {
    var qs = shuffled(forCat(k, S.state));
    openTest({ id: uid(), ids: qs.map(function (q) { return q.id; }), answers: {}, idx: 0, time: 0, full: 0, timed: false, title: catName(k), st: S.state });
  }
  function openTest(t) { t.complete = false; ui.test = t; ui.view = "test"; persist(); render(); window.scrollTo(0, 0); }
  function finish(t, fresh) {
    S.last = { ids: t.ids, answers: t.answers, title: t.title, date: Date.now() };
    removeSession(t.id); save();
    t.complete = true;
    ui.results = { ids: t.ids, answers: t.answers, title: t.title, retake: fresh ? t : null };
    ui.filter = "all"; ui.open = true; ui.view = "results"; render(); window.scrollTo(0, 0);
  }
  setInterval(function () {
    var t = ui.test;
    if (ui.view !== "test" || !t || !t.timed || t.complete) return;
    if (t.time > 0) {
      t.time -= 1;
      if (t.time % 5 === 0) persist();
      var el = document.getElementById("clock"); if (el) el.textContent = "⏱ " + clock(t.time);
    } else { finish(t, true); }
  }, 1000);

  /* ---------- views ---------- */
  function langSelect() {
    return '<select class="pillbtn" data-act="lang" aria-label="' + L("Language", "Idioma") + '">' +
      [["system", L("Match device", "Según el dispositivo")], ["en", "English"], ["es", "Español"]].map(function (o) {
        return '<option value="' + o[0] + '"' + (S.lang === o[0] ? " selected" : "") + ">🌐 " + o[1] + "</option>";
      }).join("") + "</select>";
  }

  function vPicker() {
    var canCancel = !!S.state;
    return '<div class="bar">' + (canCancel ? '<button class="pillbtn" data-act="home">' + L("Cancel", "Cancelar") + "</button>" : "<span></span>") +
      '<div class="title">' + L("Choose Your State", "Elige tu estado") + "</div>" + langSelect() + "</div>" +
      '<div class="states">' + STATES.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (s) {
        return '<button class="statebtn' + (S.state === s.abbr ? " on" : "") + '" data-act="state" data-v="' + s.abbr + '"><span>' + esc(s.name) + "</span><i>" + s.abbr + "</i></button>";
      }).join("") + "</div>";
  }

  function vHome() {
    var st = STATE[S.state], bank = bankFor(S.state);
    var cats = CATS.filter(function (c) { return forCat(c.key, S.state).length > 0; });
    var h = '<div class="bar"><button class="pillbtn" data-act="picker">📍 ' + st.abbr + '</button><div class="title">' +
      L(st.abbr + " CORE Pesticide Exam", "Examen de Plaguicidas CORE de " + st.abbr) + "</div>" + langSelect() + "</div>";
    h += '<div class="stack">';
    h += '<div class="card tint header"><div><h1>' + st.abbr + ' CORE</h1><p class="sub">' + L("Pesticide Practice Test", "Examen de práctica de plaguicidas") +
      '</p><p class="cap">' + L("50 questions · 90 min · 70% to pass", "50 preguntas · 90 min · 70% para aprobar") + '</p></div><div class="seal" aria-hidden="true">✅</div></div>';
    h += '<a class="card tint linkcard" href="' + esc(st.url) + '" target="_blank" rel="noopener"><div style="font-size:1.5rem" aria-hidden="true">🏛️</div><div style="flex:1"><b>' +
      L("Official " + st.name + " licensing page", "Página oficial de licencias de " + st.name) + "</b><span>" + esc(st.agency) + '</span></div><div aria-hidden="true">↗</div></a>';
    h += '<div class="stats"><div class="stat"><b>' + bank.length + "</b><span>" + L("Questions", "Preguntas") + '</span></div><div class="stat"><b>' + cats.length +
      "</b><span>" + L("Categories", "Categorías") + '</span></div><div class="stat"><b>70%</b><span>' + L("Pass Score", "Para aprobar") + "</span></div></div>";
    S.sessions.forEach(function (s) {
      var pos = Math.min(s.idx + 1, s.ids.length), n = Object.keys(s.answers).length;
      h += '<div class="card resume"><div class="tag">⏸ ' + L("Test in progress", "Examen en curso") + "</div><b>" + (s.st ? s.st + " · " : "") + esc(s.title) + '</b><div class="small">' +
        L("You're on question " + pos + " of " + s.ids.length + " · " + n + " answered", "Vas en la pregunta " + pos + " de " + s.ids.length + " · " + n + " respondidas") +
        '</div><div class="row"><button class="btn-orange" data-act="resume" data-v="' + s.id + '">▶ ' + L("Resume", "Reanudar") + "</button>" +
        (n ? '<button class="btn-orange-soft" data-act="endreview" data-v="' + s.id + '">' + L("End & Review", "Terminar y revisar") + "</button>" : "") +
        '<button class="btn-plain" data-act="discard" data-v="' + s.id + '">' + L("Discard", "Descartar") + "</button></div></div>";
    });
    h += '<div><button class="primary" data-act="full">▶ ' + L("Take Full Practice Test", "Tomar examen de práctica completo") + '</button><div class="center"><select class="pillbtn" data-act="count" aria-label="' +
      L("Questions", "Preguntas") + '">' + COUNTS.map(function (n) { return '<option value="' + n + '"' + (S.fullCount === n ? " selected" : "") + ">" + countLabel(n) + "</option>"; }).join("") + "</select></div></div>";
    if (S.last) {
      h += '<button class="card reviewcard" data-act="reviewlast"><div style="font-size:1.4rem" aria-hidden="true">📋</div><div style="flex:1"><b>' + L("Review Last Test", "Revisar último examen") +
        '</b><div class="small">' + L(esc(S.last.title) + " · see what you got right and wrong", esc(S.last.title) + " · mira qué acertaste y qué fallaste") + '</div></div><div aria-hidden="true">›</div></button>';
    }
    h += "<hr><div><h3>" + L("Study by Category", "Estudiar por categoría") + '</h3><div class="grid" style="margin-top:12px">' + cats.map(function (c) {
      var n = forCat(c.key, S.state).length;
      return '<button class="cat" data-act="cat" data-v="' + c.key + '"><div class="ico" aria-hidden="true">' + ICON[c.key] + "</div><b>" + esc(catName(c.key)) + "</b><span>" + L(n + " questions", n + " preguntas") + "</span></button>";
    }).join("") + "</div></div>";
    h += '<p class="fine">' + L("Independent study tool. Not affiliated with any state agency or the U.S. EPA. Practice questions are original study material, not actual exam questions.",
      "Herramienta de estudio independiente. No está afiliada a ninguna agencia estatal ni a la EPA de EE. UU. Las preguntas de práctica son material de estudio original, no preguntas reales del examen.") +
      ' <button data-act="welcome" style="text-decoration:underline">' + L("Welcome tour", "Guía de bienvenida") + "</button></p>";
    return h + "</div>";
  }

  function vTest() {
    var t = ui.test, q = QBYID[t.ids[t.idx]], opts = dispOpts(q), ci = dispCorrect(q), mine = t.answers[t.idx], answered = mine !== undefined;
    var h = '<div class="bar" style="display:block"><div class="progress"><i style="width:' + ((t.idx + 1) / t.ids.length * 100) + '%"></i></div><div class="meta"><span>' +
      L("Question " + (t.idx + 1) + " of " + t.ids.length, "Pregunta " + (t.idx + 1) + " de " + t.ids.length) + "</span>" + (t.timed ? '<span id="clock">⏱ ' + clock(t.time) + "</span>" : "") + "</div></div>";
    h += '<div class="stack"><div class="card"><div class="qcat">' + esc(catName(q.cat)) + '</div><div class="qtext">' + esc(qText(q)) + "</div></div>";
    h += '<div class="stack" style="gap:10px">' + opts.map(function (o, i) {
      var cls = "opt", mark = "";
      if (answered) {
        if (i === ci) { cls += " right"; mark = '<span class="mark ok" aria-label="' + L("correct", "correcta") + '">✓</span>'; }
        else if (i === mine) { cls += " wrong"; mark = '<span class="mark no" aria-label="' + L("your answer, wrong", "tu respuesta, incorrecta") + '">✗</span>'; }
        else cls += " dim";
      }
      return '<button class="' + cls + '" data-act="answer" data-v="' + i + '"' + (answered ? " disabled" : "") + '><span class="let">' + LETTERS[i] + '</span><span class="txt">' + esc(o) + "</span>" + mark + "</button>";
    }).join("") + "</div>";
    if (answered) h += '<div class="expl"><b>💡 ' + L("Explanation", "Explicación") + "</b>" + esc(qExpl(q)) + "</div>";
    h += '</div><div class="bottom"><button class="exit" data-act="exit">' + L("Save & Exit", "Guardar y salir") + "</button>" +
      (answered ? '<button class="next" data-act="next">' + (t.idx < t.ids.length - 1 ? L("Next Question", "Siguiente pregunta") + " →" : L("See Results", "Ver resultados") + " ✓") + "</button>" : "") + "</div>";
    return h;
  }

  function vResults() {
    var r = ui.results, qs = r.ids.map(function (id) { return QBYID[id]; }), A = r.answers;
    function ok(i) { return A[i] === dispCorrect(qs[i]); }
    function has(i) { return A[i] !== undefined; }
    var idxs = qs.map(function (_, i) { return i; });
    var score = idxs.filter(ok).length, ans = idxs.filter(has).length, partial = ans < qs.length;
    var base = partial ? ans : qs.length, pct = base > 0 ? Math.floor(score / base * 100) : 0, passed = !partial && pct >= 70;
    var color = partial ? "var(--orange)" : passed ? "var(--green)" : "var(--red)", C = 2 * Math.PI * 65;
    var h = '<div class="bar"><span></span><div class="title">' + esc(r.title) + "</div><span></span></div><div class=\"stack\">";
    h += '<div class="card score"><div class="ring"><svg width="150" height="150" aria-hidden="true"><circle cx="75" cy="75" r="65" fill="none" stroke="var(--fill)" stroke-width="10"/>' +
      '<circle cx="75" cy="75" r="65" fill="none" stroke="' + color + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (C * pct / 100) + " " + C + '"/></svg>' +
      '<div class="in"><span class="pct">' + pct + '%</span><span class="lab" style="color:' + color + '">' +
      (partial ? L("PARTIAL", "PARCIAL") : passed ? L("PASS", "APROBADO") : L("FAIL", "REPROBADO")) + "</span></div></div>";
    if (partial) {
      h += "<b>" + L(score + " / " + ans + " correct · " + ans + " of " + qs.length + " answered", score + " / " + ans + " correctas · " + ans + " de " + qs.length + " respondidas") + '</b><p class="small">' +
        L("Ended early. Only the questions you answered are scored; the rest are listed below as not answered.",
          "Terminado antes de tiempo. Solo se califican las preguntas que respondiste; las demás aparecen abajo como sin responder.") + "</p>";
    } else {
      var need = Math.ceil(qs.length * 0.7);
      h += "<b>" + L(score + " / " + qs.length + " correct", score + " / " + qs.length + " correctas") + '</b><p class="small">' +
        (passed ? L("You passed! Great work.", "¡Aprobaste! Buen trabajo.") : L("Need 70% (" + need + " correct) to pass. Keep studying!", "Necesitas 70% (" + need + " correctas) para aprobar. ¡Sigue estudiando!")) + "</p>";
    }
    h += "</div>";
    h += '<div class="card"><h3>' + L("Category Breakdown", "Desglose por categoría") + "</h3>" + CATS.map(function (c) {
      var mine = idxs.filter(function (i) { return qs[i].cat === c.key && (!partial || has(i)); });
      if (!mine.length) return "";
      var good = mine.filter(ok).length, p = Math.floor(good / mine.length * 100), col = p >= 70 ? "var(--green)" : "var(--red)";
      return '<div class="catrow"><div class="top"><span>' + ICON[c.key] + " " + esc(catName(c.key)) + '</span><b style="color:' + col + '">' + good + "/" + mine.length +
        '</b></div><div class="progress" style="margin-top:4px"><i style="width:' + p + "%;background:" + col + '"></i></div></div>';
    }).join("") + "</div>";
    var wrong = idxs.filter(function (i) { return has(i) && !ok(i); }).length;
    var rows = idxs.filter(function (i) { return ui.filter === "all" ? true : ui.filter === "right" ? ok(i) : has(i) && !ok(i); });
    h += '<div class="card"><button class="reviewcard" data-act="toggle"><h3 style="flex:1">' + L("Review Questions", "Revisar preguntas") + '</h3><span aria-hidden="true">' + (ui.open ? "▲" : "▼") + "</span></button>";
    if (ui.open) {
      h += '<div class="seg">' + [["all", L("All (" + qs.length + ")", "Todas (" + qs.length + ")")], ["wrong", L("Wrong (" + wrong + ")", "Incorrectas (" + wrong + ")")], ["right", L("Right (" + score + ")", "Correctas (" + score + ")")]]
        .map(function (f) { return '<button class="' + (ui.filter === f[0] ? "on" : "") + '" data-act="filter" data-v="' + f[0] + '">' + f[1] + "</button>"; }).join("") + "</div>";
      if (!rows.length) h += '<p class="small" style="padding:12px 0">' + (ui.filter === "wrong" ? L("No wrong answers — nice work!", "Sin respuestas incorrectas — ¡buen trabajo!") : L("Nothing to show here.", "Nada que mostrar aquí.")) + "</p>";
      h += rows.map(function (i) {
        var q = qs[i], o = dispOpts(q), ci = dispCorrect(q), m = A[i];
        var head = !has(i) ? "— " + L("Not answered", "Sin responder") : ok(i) ? "✓ " + L("Correct", "Correcta") : "✗ " + L("Wrong", "Incorrecta");
        var x = '<div class="rrow"><div class="n">' + L("Question", "Pregunta") + " " + (i + 1) + " · " + esc(catName(q.cat)) + " · " + head + '</div><div class="q">' + esc(qText(q)) + "</div>";
        if (has(i) && !ok(i)) x += '<div class="a no"><span>✗</span><span>' + L("Your answer: ", "Tu respuesta: ") + LETTERS[m] + ". " + esc(o[m]) + "</span></div>";
        x += '<div class="a ok"><span>✓</span><span>' + L("Correct answer: ", "Respuesta correcta: ") + LETTERS[ci] + ". " + esc(o[ci]) + "</span></div>";
        return x + '<div class="ex">' + esc(qExpl(q)) + "</div></div>";
      }).join("");
    }
    h += "</div>";
    h += '<div class="two noprint"><button class="secondary" data-act="print">🖨 ' + L("Print", "Imprimir") + '</button><button class="secondary" data-act="print">⬆ ' + L("Export PDF", "Exportar PDF") + "</button></div>";
    h += '<p class="small noprint" style="text-align:center">' + L("To save a PDF, choose “Save as PDF” as the printer.", "Para guardar un PDF, elige «Guardar como PDF» como impresora.") + "</p>";
    h += '<div class="stack noprint" style="gap:12px">' + (r.retake ? '<button class="primary" data-act="retake">↻ ' + L("Retake Test", "Repetir examen") + "</button>" : "") +
      '<button class="secondary" data-act="home">' + L("Done", "Listo") + "</button></div>";
    return h + "</div>";
  }

  function vWelcome() {
    var f = [
      ["📍", L("Pick your state", "Elige tu estado"), L("All 50 states, each with its own state-law questions.", "Los 50 estados, cada uno con sus preguntas de leyes estatales.")],
      ["📚", L("4,300+ practice questions", "Más de 4,300 preguntas de práctica"), L("Full timed tests or one category at a time.", "Exámenes completos con tiempo o una categoría a la vez.")],
      ["💡", L("Every answer explained", "Cada respuesta explicada"), L("See why the right answer is right as soon as you answer.", "Ve por qué la respuesta correcta lo es en cuanto respondes.")],
      ["📋", L("Review your last test", "Repasa tu último examen"), L("Go back over what you got right and wrong.", "Vuelve a ver qué acertaste y qué fallaste.")],
      ["🖨", L("Print or export your results", "Imprime o exporta tus resultados"), L("Save a PDF report of any test for your records or your employer.", "Guarda un informe en PDF de cualquier examen para tus registros o tu empleador.")],
      ["🌐", L("English or Spanish", "Inglés o español"), L("Switch languages anytime from the globe button.", "Cambia de idioma cuando quieras con el botón del globo.")]
    ];
    return '<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="Pass the CORE"><h2>Pass the CORE</h2>' + f.map(function (x) {
      return '<div class="feat"><div class="ico" aria-hidden="true">' + x[0] + "</div><div><b>" + x[1] + "</b><span>" + x[2] + "</span></div></div>";
    }).join("") + '<p class="fine">' + L("Independent study tool. Not affiliated with any state agency or the U.S. EPA. Practice questions are original study material, not actual exam questions.",
      "Herramienta de estudio independiente. No está afiliada a ninguna agencia estatal ni a la EPA de EE. UU. Las preguntas de práctica son material de estudio original, no preguntas reales del examen.") +
      '</p><button class="primary" data-act="closewelcome">' + L("Get started", "Empezar") + "</button></div></div>";
  }

  function render() {
    document.documentElement.lang = lang();
    var h = ui.view === "picker" ? vPicker() : ui.view === "test" ? vTest() : ui.view === "results" ? vResults() : vHome();
    if (ui.welcome) h += vWelcome();
    app.innerHTML = h;
  }

  /* ---------- actions ---------- */
  function act(a, v) {
    var t = ui.test, s;
    switch (a) {
      case "state": S.state = v; save(); ui.view = "home"; break;
      case "picker": ui.view = "picker"; break;
      case "home": ui.view = "home"; ui.test = null; break;
      case "welcome": ui.welcome = true; break;
      case "closewelcome": ui.welcome = false; S.seenWelcome = true; save(); break;
      case "full": startFull(); return;
      case "cat": startCat(v); return;
      case "resume":
        s = S.sessions.find(function (x) { return x.id === v; }); if (!s) break;
        openTest(JSON.parse(JSON.stringify(s))); return;
      case "endreview":
        s = S.sessions.find(function (x) { return x.id === v; }); if (!s) break;
        finish(JSON.parse(JSON.stringify(s)), false); return;
      case "discard": removeSession(v); break;
      case "reviewlast":
        ui.results = { ids: S.last.ids, answers: S.last.answers, title: S.last.title, retake: null }; ui.filter = "all"; ui.open = true; ui.view = "results"; break;
      case "answer":
        if (t.answers[t.idx] !== undefined) return;
        t.answers[t.idx] = +v; persist(); break;
      case "next":
        if (t.idx < t.ids.length - 1) { t.idx += 1; persist(); render(); window.scrollTo(0, 0); return; }
        finish(t, true); return;
      case "exit": persist(); ui.view = "home"; ui.test = null; break;
      case "retake":
        t = ui.results.retake;
        openTest({ id: t.id, ids: t.ids, answers: {}, idx: 0, time: t.full || 0, full: t.full || 0, timed: t.timed, title: t.title, st: t.st }); return;
      case "filter": ui.filter = v; break;
      case "toggle": ui.open = !ui.open; break;
      case "print":
        ui.filter = "all"; ui.open = true; render(); window.print(); return;
      default: return;
    }
    render();
  }
  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT") return;
    act(b.getAttribute("data-act"), b.getAttribute("data-v"));
  });
  app.addEventListener("change", function (e) {
    var el = e.target, a = el.getAttribute("data-act");
    if (a === "lang") { S.lang = el.value; save(); render(); }
    if (a === "count") { S.fullCount = +el.value; save(); render(); }
  });
  document.addEventListener("keydown", function (e) {
    if (ui.view !== "test" || ui.welcome || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = ui.test, k = e.key.toLowerCase(), i = "abcd".indexOf(k);
    if (i < 0) i = "1234".indexOf(k);
    if (i >= 0 && k.length === 1 && t.answers[t.idx] === undefined) { act("answer", i); }
    else if ((k === "enter" || k === "arrowright") && t.answers[t.idx] !== undefined) { e.preventDefault(); act("next"); }
  });
  window.addEventListener("beforeunload", persist);

  render();
};
