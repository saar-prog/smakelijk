/* Smakelijk: eigen recepten (alleen op dit toestel) en een weekmenu dat naar Pandora gezet kan worden. */
(function () {
  'use strict';
  var VER = '1.3.1';
  var KEY = 'smakelijk.v1';
  var $ = function (id) { return document.getElementById(id); };
  var view = $('view'), sheet = $('sheet');
  var DEF_CATS = ['Hoofdgerecht', 'Ontbijt', 'Lunch', 'Soep', 'Salade', 'Bijgerecht', 'Snack', 'Toetje', 'Snel', 'Vegetarisch'];

  var S = load();
  var tab = 'recepten', q = '', catF = '', weekStart = monday(new Date());

  function load() {
    var d = {};
    try { d = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
    d.recipes = d.recipes || [];
    d.cats = d.cats || DEF_CATS.slice();
    d.menu = d.menu || {};
    d.settings = d.settings || {};
    d.plan = d.plan || null; /* laatst geïmporteerd weekmenu: titel, opzet, voorbereiding, boodschappen */
    return d;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Opslaan lukt niet (geheugen vol?)'); } }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }
  function monday(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function recipe(id) { return S.recipes.filter(function (r) { return r.id === id; })[0]; }
  function toast(t) {
    var el = $('toast'); el.textContent = t; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true; }, 2800);
  }
  function dayLabel(d) { return d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }); }

  /* ---------- tabs ---------- */
  $('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    tab = b.dataset.tab;
    [].forEach.call($('tabs').children, function (x) { x.classList.toggle('on', x === b); });
    render();
  });
  function render() {
    $('title').textContent = { recepten: 'Recepten', menu: 'Weekmenu', meer: 'Meer' }[tab];
    if (tab === 'recepten') renderRecipes(); else if (tab === 'menu') renderMenu(); else renderMore();
  }

  /* ---------- recepten ---------- */
  function matches(r) {
    if (catF === '★') { if (!r.fav) return false; }
    else if (catF && (r.cats || []).indexOf(catF) < 0) return false;
    var words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    var hay = norm([r.title, r.ingredients, r.tags, (r.cats || []).join(' '), r.notes].join(' '));
    return words.every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function renderRecipes() {
    var chips = ['', '★'].concat(S.cats).map(function (c) {
      return '<button class="chip' + (catF === c ? ' on' : '') + '" data-c="' + esc(c) + '">' + (c === '' ? 'Alles' : c === '★' ? '★ Favorieten' : esc(c)) + '</button>';
    }).join('');
    var list = S.recipes.filter(matches).sort(function (a, b) { return norm(a.title) < norm(b.title) ? -1 : 1; });
    var html = '<input id="q" type="search" placeholder="Zoek op naam of ingrediënt" value="' + esc(q) + '" autocomplete="off">' +
      '<div class="chips" id="chips">' + chips + '</div>' +
      '<div class="row noprint"><button class="btn small accent" id="new">+ Nieuw recept</button><button class="btn small ghost" id="paste">Plakken uit chat</button></div>';
    if (!S.recipes.length) {
      html += '<div class="empty"><p class="big">Nog geen recepten</p><p>Plak een recept uit een gesprek met Claude, of typ er zelf een.</p></div>';
    } else if (!list.length) {
      html += '<div class="empty"><p class="big">Niets gevonden</p></div>';
    } else {
      html += '<div id="list">' + list.map(function (r) {
        var meta = [(r.cats || []).join(', '), r.time ? r.time + ' min' : ''].filter(Boolean).join(' · ');
        return '<button class="ride" data-id="' + r.id + '"><div class="l1"><span>' + esc(r.title) + '</span><span>' + (r.fav ? '★' : '') + '</span></div><div class="l2">' + esc(meta) + '</div></button>';
      }).join('') + '</div>';
    }
    view.innerHTML = html;
    var qi = $('q');
    qi.addEventListener('input', function () {
      q = qi.value;
      var pos = qi.selectionStart; renderRecipes(); var n = $('q'); n.focus(); n.setSelectionRange(pos, pos);
    });
    $('chips').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; catF = b.dataset.c; renderRecipes(); });
    $('new').onclick = function () { editRecipe({}); };
    $('paste').onclick = pasteSheet;
    var l = $('list');
    if (l) l.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) showRecipe(b.dataset.id); });
  }

  function openSheet(title, body, right) {
    sheet.innerHTML = '<div class="sheetTop"><button id="sx">Sluiten</button><h2>' + esc(title) + '</h2><span>' + (right || '') + '</span></div><div class="sheetBody">' + body + '</div>';
    sheet.hidden = false; sheet.scrollTop = 0;
    $('sx').onclick = closeSheet;
  }
  function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; render(); }

  function showRecipe(id) {
    var r = recipe(id); if (!r) return;
    var meta = [(r.cats || []).join(', '), r.time ? r.time + ' min' : '', r.servings ? r.servings + ' personen' : '', r.source ? 'Bron: ' + esc(r.source) : ''].filter(Boolean).join(' · ');
    var mac = r.kcal ? '<p class="muted">Per portie: ' + [Math.round(r.kcal) + ' kcal', r.eiwit != null ? r.eiwit + ' g eiwit' : '', r.kh != null ? r.kh + ' g koolhydraten' : '', r.vet != null ? r.vet + ' g vet' : ''].filter(Boolean).join(' · ') + '</p>' : '';
    var b = '<h2 style="margin:6px 0">' + esc(r.title) + '</h2><p class="muted">' + meta + '</p>' + mac +
      (r.ingredients ? '<h3>Ingrediënten</h3><div class="card"><pre class="pre">' + esc(r.ingredients) + '</pre></div>' : '') +
      (r.steps ? '<h3>Bereiding</h3><div class="card"><pre class="pre">' + esc(r.steps) + '</pre></div>' : '') +
      (r.notes ? '<h3>Notities</h3><div class="card"><pre class="pre">' + esc(r.notes) + '</pre></div>' : '') +
      '<div class="row"><button class="btn accent" id="tomenu">Op het menu zetten</button></div>' +
      (r.ingredients ? '<div class="row"><button class="btn ghost" id="tobordje">📋 Kopieer voor Bordje (calorieën)</button></div>' : '') +
      '<div class="row"><button class="btn ghost" id="fav">' + (r.fav ? '★ Favoriet (tik om weg te halen)' : '☆ Maak favoriet') + '</button></div>' +
      '<div class="row"><button class="btn ghost" id="ed">Bewerken</button><button class="btn danger" id="del">Verwijderen</button></div>';
    openSheet('Recept', b);
    $('fav').onclick = function () { r.fav = !r.fav; save(); showRecipe(id); };
    $('ed').onclick = function () { editRecipe(r); };
    $('del').onclick = function () { if (confirm('Dit recept verwijderen?')) { S.recipes = S.recipes.filter(function (x) { return x.id !== id; }); save(); closeSheet(); } };
    $('tomenu').onclick = function () { pickDay(r); };
    if ($('tobordje')) $('tobordje').onclick = function () { copyForBordje(r); };
  }

  /* Bordje is een aparte app met eigen opslag; het klembord is de brug. */
  function copyForBordje(r) {
    var txt = 'Recept: ' + r.title + '\n' + (r.servings ? r.servings + ' porties\n' : '') + '\n' + r.ingredients;
    function fallback() {
      openSheet('Kopieer voor Bordje', '<p class="muted">Houd het vak ingedrukt, kies "Selecteer alles" en dan "Kopieer". Open daarna Bordje: Eigen > Recept van Smakelijk plakken.</p><textarea id="cb" rows="12">' + esc(txt) + '</textarea>');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast('Gekopieerd. Open Bordje > Eigen > Recept van Smakelijk plakken'); }, fallback);
    } else fallback();
  }

  function editRecipe(r) {
    var isNew = !r.id;
    var cats = S.cats.map(function (c) {
      return '<label class="chk"><input type="checkbox" name="cat" value="' + esc(c) + '"' + ((r.cats || []).indexOf(c) >= 0 ? ' checked' : '') + '> ' + esc(c) + '</label>';
    }).join('');
    var b = '<label>Naam</label><input id="f_t" value="' + esc(r.title) + '">' +
      '<label>Categorieën</label><div>' + cats + '</div>' +
      '<label>Zoekwoorden (optioneel, bv. pasta, kip, oven)</label><input id="f_g" value="' + esc(r.tags) + '">' +
      '<div class="row"><div><label>Tijd (min)</label><input id="f_m" inputmode="numeric" value="' + esc(r.time) + '"></div><div><label>Personen</label><input id="f_p" inputmode="numeric" value="' + esc(r.servings) + '"></div></div>' +
      '<label>Ingrediënten (één per regel)</label><textarea id="f_i" rows="8">' + esc(r.ingredients) + '</textarea>' +
      '<label>Bereiding</label><textarea id="f_s" rows="8">' + esc(r.steps) + '</textarea>' +
      '<label>Notities</label><textarea id="f_n" rows="3">' + esc(r.notes) + '</textarea>' +
      '<label>Bron (bv. Claude weekmenu, oma, website)</label><input id="f_b" value="' + esc(r.source) + '">' +
      '<div class="row"><button class="btn" id="ok">Opslaan</button></div>';
    openSheet(isNew ? 'Nieuw recept' : 'Bewerken', b);
    $('ok').onclick = function () {
      var t = $('f_t').value.trim();
      if (!t) { toast('Geef het recept een naam'); return; }
      var o = isNew ? { id: uid(), created: Date.now() } : r;
      o.title = t;
      o.cats = [].map.call(sheet.querySelectorAll('input[name=cat]:checked'), function (x) { return x.value; });
      o.tags = $('f_g').value.trim(); o.time = $('f_m').value.trim(); o.servings = $('f_p').value.trim();
      o.ingredients = $('f_i').value.trim(); o.steps = $('f_s').value.trim(); o.notes = $('f_n').value.trim(); o.source = $('f_b').value.trim();
      if (isNew) S.recipes.push(o);
      save(); showRecipe(o.id);
    };
  }

  /* Plakken: eerste regel = naam; kopjes Ingrediënten / Bereiding worden herkend. */
  function pasteSheet() {
    openSheet('Plakken uit chat',
      '<p class="muted">Plak hier een recept. De eerste regel wordt de naam. Kopjes als "Ingrediënten" en "Bereiding" worden herkend. Je kunt daarna alles nog aanpassen.</p>' +
      '<textarea id="pt" rows="14" placeholder="Plak hier"></textarea><div class="row"><button class="btn" id="go">Verder</button></div>');
    $('go').onclick = function () {
      var lines = $('pt').value.replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/^[#*\s]+/, '').replace(/[*\s]+$/, ''); });
      var title = '', mode = 'pre', ing = [], st = [], pre = [];
      lines.forEach(function (l) {
        if (!title) { if (l.trim()) title = l.trim(); return; }
        var h = l.toLowerCase().replace(/[:\s]+$/, '');
        if (/^ingredi[eë]nten$/.test(h)) { mode = 'ing'; return; }
        if (/^(bereiding|bereidingswijze|werkwijze|instructies|stappen|zo maak je het)$/.test(h)) { mode = 'st'; return; }
        (mode === 'ing' ? ing : mode === 'st' ? st : pre).push(mode === 'ing' ? l.replace(/^[-•]\s*/, '') : l);
      });
      var trim = function (a) { return a.join('\n').replace(/^\n+|\n+$/g, ''); };
      var r = { title: title, ingredients: trim(ing), steps: trim(st), notes: trim(pre), source: 'Geplakt' };
      if (!r.ingredients && !r.steps) { r.ingredients = trim(pre); r.notes = ''; }
      editRecipe(r);
    };
  }


  /* ---------- weekmenu importeren (JSON van Claude) ---------- */
  var SOORT = [['ontbijt', 'Ontbijt'], ['lunch', 'Lunch'], ['avondeten', 'Avondeten'], ['tussendoor', 'Tussendoor']];
  var SOORT_CAT = { ontbijt: 'Ontbijt', lunch: 'Lunch', avondeten: 'Hoofdgerecht', tussendoor: 'Snack' };
  var INSTR = "Als ik om een weekmenu vraag, lever je twee dingen:\n\n1. Het leesbare menu zoals altijd (opzet, weekoverzicht, recepten, mealprep, boodschappenlijst). Als pdf of in de chat.\n2. Daarna ALTIJD één JSON-blok in een code-block, zodat ik het menu in één keer in mijn apps Smakelijk en Bordje kan plakken. Zet er niets anders in dan de JSON.\n\nRegels voor de JSON (formaat \"weekmenu-1\"):\n\n- Hoofdvelden: \"formaat\": \"weekmenu-1\", \"titel\", \"opzet\" (lijst korte punten), \"dagen\", \"recepten\", \"voorbereiding\" (lijst met \"wanneer\" en \"tekst\"), \"boodschappen\" (lijst met \"groep\" en \"items\").\n- Elke dag in \"dagen\" heeft \"datum\" (YYYY-MM-DD), \"maaltijden\", en optioneel \"notitie\" en \"nils\" (wat Nils die avond eet, als dat anders is dan mijn avondeten, bijvoorbeeld wanneer ik buiten de deur eet).\n- Elke maaltijd heeft \"soort\": precies één van \"ontbijt\", \"lunch\", \"avondeten\" of \"tussendoor\". Alles wat geen hoofdmaaltijd is (extra's, snacks, dessert, pudding, melk, fruit, wijn) is \"tussendoor\". Meerdere maaltijden van dezelfde soort mogen.\n- Elke maaltijd heeft \"naam\", \"kcal\" en \"eiwit\" (gram) voor MIJN portie. Geef ook \"kh\" en \"vet\" (gram) per maaltijd, zodat de dagtotalen kloppen. Laat een waarde weg als je het niet weet. Zet er nooit 0 voor onbekend.\n- Wijn of andere alcohol: voeg \"alcohol_g\" toe. Is een waarde een schatting, zet dan \"schatting\": true.\n- Maaltijden met een recept verwijzen met \"recept\": \"<sleutel>\" naar een recept in \"recepten\". Een recept dat meerdere dagen terugkomt (bijvoorbeeld de skyr-bowl) staat maar één keer in \"recepten\".\n- Een recept heeft \"sleutel\" (korte kleine letters met underscores), \"naam\", \"porties\" (voor hoeveel personen de hoeveelheden gelden), \"tijd\" (minuten), \"ingredienten\" (lijst; elke regel: hoeveelheid, eenheid, product, bijvoorbeeld \"200 g tofu\"), \"bereiding\" (lijst met stappen), \"notitie\", en per portie \"kcal\" en \"eiwit\" (en \"kh\" en \"vet\" als je ze weet).\n- Eet ik buiten de deur, maak dan een maaltijd met als naam \"Buiten de deur (richtbudget ~550 kcal)\" en \"schatting\": true.\n- Gebruik gewone Nederlandse productnamen en metrische hoeveelheden, zodat mijn apps de producten kunnen opzoeken.\n- Controleer dat de JSON geldig is (dubbele aanhalingstekens, geen komma achter het laatste item).\n\nZeg na de JSON in één zin dat ik hem in Smakelijk (Menu > Weekmenu plakken) en in Bordje (Meer > Weekmenu) kan plakken.";
  function sumSlots(m) {
    var t = { kcal: 0, eiwit: 0 };
    (m.slots || []).forEach(function (s) { t.kcal += +s.kcal || 0; t.eiwit += +s.eiwit || 0; });
    return t;
  }
  function parsePlan(text) {
    var t = String(text || '').trim();
    var i = t.indexOf('{'), j = t.lastIndexOf('}');
    if (i < 0 || j <= i) throw new Error('Geen JSON gevonden');
    var o = JSON.parse(t.slice(i, j + 1));
    if (!o.dagen || !o.dagen.length) throw new Error('Geen dagen in het menu');
    return o;
  }
  function importPlan(o) {
    var byKey = {}, added = 0, reused = 0;
    (o.recepten || []).forEach(function (rc) {
      var title = String(rc.naam || '').trim(); if (!title) return;
      var ex = S.recipes.filter(function (r) { return norm(r.title) === norm(title); })[0];
      var isMine = ex && /^Weekmenu/.test(ex.source || '');
      if (ex && !isMine) { byKey[rc.sleutel] = ex.id; reused++; return; }
      var r = ex || { id: uid(), created: Date.now() };
      r.title = title; r.source = 'Weekmenu: ' + (o.titel || '');
      r.servings = rc.porties ? String(rc.porties) : ''; r.time = rc.tijd ? String(rc.tijd) : '';
      r.ingredients = (rc.ingredienten || []).join('\n');
      r.steps = (rc.bereiding || []).map(function (s, n) { return (n + 1) + '. ' + s; }).join('\n');
      r.notes = rc.notitie || '';
      r.kcal = rc.kcal; r.eiwit = rc.eiwit; r.kh = rc.kh; r.vet = rc.vet;
      var cats = r.cats || [];
      (o.dagen || []).forEach(function (d) { (d.maaltijden || []).forEach(function (m) { if (m.recept === rc.sleutel && SOORT_CAT[m.soort] && cats.indexOf(SOORT_CAT[m.soort]) < 0) cats.push(SOORT_CAT[m.soort]); }); });
      r.cats = cats; cats.forEach(function (c) { if (S.cats.indexOf(c) < 0) S.cats.push(c); });
      if (!ex) { S.recipes.push(r); added++; }
      byKey[rc.sleutel] = r.id;
    });
    (o.dagen || []).forEach(function (d) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.datum || '')) return;
      var slots = (d.maaltijden || []).map(function (m) {
        return { soort: m.soort, title: m.naam, rid: m.recept && byKey[m.recept] || '', kcal: m.kcal, eiwit: m.eiwit, kh: m.kh, vet: m.vet, alc: m.alcohol_g, est: !!m.schatting };
      });
      var din = slots.filter(function (s) { return s.soort === 'avondeten'; })[0];
      var entry = { slots: slots, note: d.notitie || '', nils: d.nils || '', title: d.nils || (din ? din.title : 'Zie weekmenu'), rid: !d.nils && din && din.rid || '' };
      if (!entry.rid) delete entry.rid;
      S.menu[d.datum] = entry;
    });
    S.plan = { titel: o.titel || 'Weekmenu', opzet: o.opzet || [], voorbereiding: o.voorbereiding || [], boodschappen: o.boodschappen || [], van: (o.dagen[0] || {}).datum, tot: (o.dagen[o.dagen.length - 1] || {}).datum };
    save(); publish(false);
    return { added: added, reused: reused, days: o.dagen.length };
  }
  function planSheet() {
    openSheet('Weekmenu plakken',
      '<p class="muted">Plak de JSON die Claude bij je weekmenu levert (of kies het bestand). Bestaande dagen in die periode worden overschreven. Recepten worden bij Recepten gezet. Tik daarna in Bordje op Meer > Weekmenu en plak daar dezelfde tekst.</p>' +
      '<textarea id="pj" rows="9" placeholder="Plak hier de JSON"></textarea>' +
      '<div class="row"><button class="btn ghost" id="pjc">📋 Van klembord</button></div>' +
      '<div class="row"><button class="btn ghost" id="pjf">Kies bestand (.json)</button></div><input type="file" id="pjfi" accept=".json,.txt" hidden>' +
      '<div class="row"><button class="btn" id="pjgo">Importeren</button></div>');
    function go(txt) {
      var o, r;
      try { o = parsePlan(txt); } catch (e) { toast('Dit is geen geldig weekmenu: ' + e.message); return; }
      var over = o.dagen.filter(function (d) { return S.menu[d.datum]; }).length;
      if (over && !confirm(over + ' dag(en) in deze periode staan al in je menu en worden vervangen. Doorgaan?')) return;
      r = importPlan(o);
      tab = 'menu'; weekStart = monday(parse(o.dagen[0].datum));
      [].forEach.call($('tabs').children, function (t) { t.classList.toggle('on', t.dataset.tab === 'menu'); });
      closeSheet(); toast(r.days + ' dagen, ' + r.added + ' nieuwe recepten');
    }
    $('pjgo').onclick = function () { go($('pj').value); };
    $('pjc').onclick = function () {
      if (!navigator.clipboard || !navigator.clipboard.readText) { toast('Plakken kan hier niet: plak zelf in het vak'); return; }
      navigator.clipboard.readText().then(function (t) { if (!t) { toast('Het klembord is leeg'); return; } $('pj').value = t; go(t); }, function () { toast('Plakken niet toegestaan: plak zelf in het vak'); });
    };
    $('pjf').onclick = function () { $('pjfi').click(); };
    $('pjfi').onchange = function () { var f = $('pjfi').files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { $('pj').value = rd.result; go(rd.result); }; rd.readAsText(f); };
  }
  function dayView(k) {
    var m = S.menu[k] || {};
    var tot = sumSlots(m), nav = '<div class="nav"><button id="dprev" aria-label="Dag ervoor">‹</button><b>' + dayLabel(parse(k)) + '</b><button id="dnext" aria-label="Dag erna">›</button></div>';
    var b = nav + (m.slots && m.slots.length ? '' : '<div class="empty"><p class="big">Nog niets gepland</p></div>') + '<p class="muted">' + (tot.kcal ? Math.round(tot.kcal) + ' kcal · ' + Math.round(tot.eiwit) + ' g eiwit (som van de onderdelen, schattingen inbegrepen)' : '') + '</p>' + (m.note ? '<div class="card">' + esc(m.note) + '</div>' : '');
    SOORT.forEach(function (so) {
      var ss = (m.slots || []).filter(function (s) { return s.soort === so[0]; });
      if (!ss.length) return;
      b += '<h3>' + so[1] + '</h3>';
      ss.forEach(function (s) {
        var mac = [s.kcal != null ? (s.est ? '~' : '') + Math.round(s.kcal) + ' kcal' : '', s.eiwit != null ? Math.round(s.eiwit * 10) / 10 + ' g eiwit' : ''].filter(Boolean).join(' · ');
        b += '<button class="ride" data-id="' + esc(s.rid || '') + '"><div class="l1"><span>' + esc(s.title) + '</span></div><div class="l2">' + mac + '</div></button>';
      });
    });
    b += '<div class="row"><button class="btn ghost" id="de">' + (m.slots && m.slots.length ? 'Avondeten aanpassen' : 'Avondeten kiezen') + '</button></div>';
    openSheet(dayLabel(parse(k)), b);
    var go = function (n) { dayView(ymd(addDays(parse(k), n))); };
    var sb = sheet.querySelector('.sheetBody'), tx = 0, ty = 0;
    sb.ontouchstart = function (e) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; };
    sb.ontouchend = function (e) { var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; if (Math.abs(dx) > 70 && Math.abs(dy) < 45) go(dx < 0 ? 1 : -1); };
    sb.onclick = function (e) {
      var x = e.target.closest('button'); if (!x) return;
      if (x.id === 'dprev') { go(-1); return; }
      if (x.id === 'dnext') { go(1); return; }
      if (x.id === 'de') { editDay(k); return; }
      if (x.dataset.id && recipe(x.dataset.id)) showRecipe(x.dataset.id);
    };
  }
  function planInfo(what) {
    var p = S.plan; if (!p) return;
    var b = '';
    if (what === 'prep') {
      b = (p.opzet || []).length ? '<h3>Opzet</h3><div class="card"><pre class="pre">' + esc(p.opzet.map(function (x) { return '• ' + x; }).join('\n')) + '</pre></div>' : '';
      b += '<h3>Voorbereiding</h3>' + (p.voorbereiding || []).map(function (v) { return '<div class="card"><b>' + esc(v.wanneer) + '</b><br>' + esc(v.tekst) + '</div>'; }).join('');
      openSheet('Voorbereiding en tips', b);
    } else {
      var txt = (p.boodschappen || []).map(function (g) { return '— ' + g.groep + ' —\n' + (g.items || []).map(function (i) { return '[ ] ' + i; }).join('\n'); }).join('\n\n');
      openSheet('Boodschappen weekmenu', '<p class="muted">Kopieer en plak in je notitie-app of bestel-app.</p><textarea id="sh" rows="18">' + esc(txt) + '</textarea>');
    }
  }

  /* ---------- menu ---------- */
  function renderMenu() {
    var today = ymd(new Date());
    var end = addDays(weekStart, 6);
    var head = '<div class="nav"><button id="pw">‹</button><b>' + dayLabel(weekStart) + ' – ' + dayLabel(end) + '</b><button id="nw">›</button></div>';
    var days = '';
    for (var i = 0; i < 7; i++) {
      var d = addDays(weekStart, i), k = ymd(d), m = S.menu[k];
      var sm = m && m.slots && m.slots.length ? sumSlots(m) : null;
      days += '<button class="day' + (k === today ? ' today' : '') + '" data-d="' + k + '"><b>' + d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric' }) + '</b><span class="eten">' +
        (m ? esc(m.title) : '<span class="muted">Nog niets gepland</span>') + (sm && sm.kcal ? '<small class="muted" style="display:block;font-weight:400">' + Math.round(sm.kcal) + ' kcal · ' + Math.round(sm.eiwit) + ' g eiwit</small>' : '') + '</span></button>';
    }
    var srv = S.settings.server;
    view.innerHTML = head + days +
      '<div class="row"><button class="btn accent" id="plan">Weekmenu plakken</button></div>' +
      (S.plan ? '<div class="row"><button class="btn ghost" id="pinfo">Voorbereiding en tips (' + esc(S.plan.titel) + ')</button></div><div class="row"><button class="btn ghost" id="pshop">Boodschappenlijst van het weekmenu</button></div>' : '') +
      '<div class="row"><button class="btn ghost" id="shop">Boodschappenlijst uit recepten deze week</button></div>' +
      '<div class="row"><button class="btn" id="pub"' + (srv ? '' : ' disabled') + '>Zet menu voor Nils op Pandora</button></div>' +
      (srv ? '<div class="row"><a class="btn ghost" style="text-align:center;line-height:52px;text-decoration:none" href="' + esc(safariLink()) + '">Lukt dat niet? Verstuur via Safari</a></div>' : '') +
      (srv ? '<p class="muted">Gaat automatisch mee bij elke wijziging. Laatst gelukt: ' + esc(S.settings.lastPub || 'nog niet') + '</p>' : '<p class="hint warn">Nils kan het menu pas zien als Pandora klaar is. Vul dan bij Meer het serveradres in.</p>');
    $('pw').onclick = function () { weekStart = addDays(weekStart, -7); renderMenu(); };
    $('nw').onclick = function () { weekStart = addDays(weekStart, 7); renderMenu(); };
    $('pub').onclick = function () { publish(true); };
    $('shop').onclick = shopping;
    $('plan').onclick = planSheet;
    if ($('pinfo')) { $('pinfo').onclick = function () { planInfo('prep'); }; $('pshop').onclick = function () { planInfo('shop'); }; }
    view.querySelectorAll('.day').forEach(function (b) { b.onclick = function () { var mm = S.menu[b.dataset.d]; if (mm && mm.slots && mm.slots.length) dayView(b.dataset.d); else editDay(b.dataset.d); }; });
  }

  function editDay(k) {
    var m = S.menu[k] || {};
    var b = '<label>Zoek een recept</label><input id="ds" type="search" placeholder="Naam of ingrediënt" autocomplete="off"><div id="dl"></div>' +
      '<label>Of vrije tekst (bv. uit eten, restjes, pizza)</label><input id="dt" value="' + (m.rid ? '' : esc(m.title)) + '">' +
      '<div class="row"><button class="btn" id="dk">Opslaan</button><button class="btn danger" id="dc">Leeg maken</button></div>';
    openSheet(dayLabel(parse(k)), b);
    function lst() {
      var w = norm($('ds').value).split(/\s+/).filter(Boolean);
      var rs = S.recipes.filter(function (r) { var h = norm(r.title + ' ' + r.ingredients + ' ' + r.tags); return w.every(function (x) { return h.indexOf(x) >= 0; }); })
        .sort(function (a, b) { return norm(a.title) < norm(b.title) ? -1 : 1; }).slice(0, 30);
      $('dl').innerHTML = rs.map(function (r) { return '<button class="ride" data-id="' + r.id + '"><div class="l1"><span>' + esc(r.title) + '</span></div></button>'; }).join('') || '<p class="muted">Geen recepten gevonden</p>';
    }
    lst(); $('ds').oninput = lst;
    $('dl').onclick = function (e) {
      var x = e.target.closest('button'); if (!x) return;
      var r = recipe(x.dataset.id), old = S.menu[k] || {}; setDay(k, { rid: r.id, title: r.title, slots: old.slots, note: old.note }); closeSheet();
    };
    $('dk').onclick = function () { var t = $('dt').value.trim(), old = S.menu[k] || {}; if (t) setDay(k, { title: t, slots: old.slots, note: old.note }); closeSheet(); };
    $('dc').onclick = function () { setDay(k, null); closeSheet(); };
  }
  function setDay(k, v) { if (v) S.menu[k] = v; else delete S.menu[k]; save(); publish(false); }

  function pickDay(r) {
    var b = '';
    for (var i = 0; i < 14; i++) {
      var d = addDays(new Date(), i), k = ymd(d), m = S.menu[k];
      b += '<button class="day" data-d="' + k + '"><b>' + d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric' }) + '</b><span class="eten">' + (m ? esc(m.title) : '<span class="muted">vrij</span>') + '</span></button>';
    }
    openSheet('Welke dag?', b);
    sheet.querySelector('.sheetBody').onclick = function (e) {
      var x = e.target.closest('button'); if (!x) return;
      setDay(x.dataset.d, { rid: r.id, title: r.title });
      tab = 'menu'; weekStart = monday(parse(x.dataset.d));
      [].forEach.call($('tabs').children, function (t) { t.classList.toggle('on', t.dataset.tab === 'menu'); });
      closeSheet(); toast('Op het menu gezet');
    };
  }

  function shopping() {
    var seen = {}, out = [];
    for (var i = 0; i < 7; i++) {
      var m = S.menu[ymd(addDays(weekStart, i))], r = m && m.rid && recipe(m.rid);
      if (!r) continue;
      out.push('— ' + r.title + ' —');
      (r.ingredients || '').split('\n').forEach(function (l) { if (l.trim()) out.push('[ ] ' + l.trim()); });
    }
    var txt = out.join('\n') || 'Geen recepten op het menu deze week.';
    openSheet('Boodschappen', '<p class="muted">Per recept; combineer zelf dubbele dingen. Kopieer en plak in je notitie-app.</p><textarea id="sh" rows="16">' + esc(txt) + '</textarea>');
  }

  /* ---------- Pandora ---------- */
  function payload() {
    var from = ymd(addDays(new Date(), -7)), days = {};
    Object.keys(S.menu).forEach(function (k) {
      if (k >= from) { var r = S.menu[k].rid && recipe(S.menu[k].rid); days[k] = { title: S.menu[k].title, time: r && r.time || '' }; }
    });
    return days;
  }
  function safariLink() {
    var srv = (S.settings.fallback || 'http://100.109.42.53:8090').replace(/\/+$/, '');
    var b = btoa(unescape(encodeURIComponent(JSON.stringify({ days: payload() }))));
    return srv + '/sync#' + b;
  }
  function publish(manual) {
    var srv = (S.settings.server || '').replace(/\/+$/, '');
    if (!srv) return;
    var days = payload();
    fetch(srv + '/api/menu', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ days: days }) })
      .then(function (res) { if (!res.ok) throw new Error(res.status); S.settings.lastPub = new Date().toLocaleString('nl-NL'); save(); if (manual) { toast('Menu staat op Pandora'); renderMenu(); } })
      .catch(function () { toast('Direct versturen lukt niet. Gebruik de knop "Via Safari" bij Menu.'); if (tab === 'menu') renderMenu(); });
  }

  /* ---------- meer ---------- */
  function renderMore() {
    var srv = S.settings.server || '';
    view.innerHTML =
      '<div class="card"><b>Pandora (voor Nils)</b><label>Serveradres</label><input id="srv" placeholder="https://pandora.xxxx.ts.net" value="' + esc(srv) + '" autocapitalize="off" autocorrect="off">' +
      '<div class="row"><button class="btn small" id="ssv">Opslaan</button></div>' +
      '<label>Reserveadres (zonder naam, voor "via Safari")</label><input id="fb" placeholder="http://100.109.42.53:8090" value="' + esc(S.settings.fallback || '') + '" autocapitalize="off" autocorrect="off">' +
      (srv ? '<p class="muted">Nils opent: ' + esc(srv.replace(/\/+$/, '')) + '/menu</p>' : '') + '</div>' +
      '<div class="card"><b>Weekmenu van Claude</b><p class="muted">Kopieer deze instructies naar Claude (in je project of je bericht). Claude levert dan bij elk weekmenu ook een stuk JSON dat je bij Menu > Weekmenu plakken in deze app zet, en bij Meer > Weekmenu in Bordje.</p><div class="row"><button class="btn ghost" id="cin">📋 Kopieer instructies voor Claude</button></div></div>' +
      '<div class="card"><b>Categorieën</b><div id="cl"></div><div class="row"><input id="nc" placeholder="Nieuwe categorie"><button class="btn small" id="ac">Toevoegen</button></div></div>' +
      '<div class="card"><b>Back-up</b><p class="muted">Recepten staan alleen op deze telefoon. Maak regelmatig een back-up en bewaar die in iCloud Drive.</p>' +
      '<div class="row"><button class="btn ghost" id="ex">Back-up maken</button></div><div class="row"><button class="btn ghost" id="im">Back-up terugzetten</button></div><input type="file" id="fi" accept=".json" hidden></div>' +
      '<div class="card"><b>App bijwerken</b><p class="muted">Versie ' + VER + '. Mis je een nieuwe functie: tik hieronder. Je recepten blijven bewaard.</p><div class="row"><button class="btn ghost" id="upd">Nu bijwerken</button></div></div>';
    $('cin').onclick = function () {
      var t = 'Instructies voor Claude: weekmenu voor Saar\n\n' + INSTR;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Gekopieerd'); }, function () { openSheet('Instructies', '<textarea rows="16">' + esc(t) + '</textarea>'); });
      else openSheet('Instructies', '<textarea rows="16">' + esc(t) + '</textarea>');
    };
    $('upd').onclick = function () {
      (window.caches ? caches.keys().then(function (k) { return Promise.all(k.map(function (x) { return caches.delete(x); })); }) : Promise.resolve())
        .then(function () { return navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (x) { return x.unregister(); })); }) : null; })
        .then(function () { location.reload(); });
    };
    $('ssv').onclick = function () { S.settings.server = $('srv').value.trim(); S.settings.fallback = $('fb').value.trim(); save(); toast('Opgeslagen'); renderMore(); };
    function cl() {
      $('cl').innerHTML = S.cats.map(function (c, i) { return '<div class="row" style="align-items:center"><span>' + esc(c) + '</span><button class="btn small danger" data-i="' + i + '" style="flex:none">Weg</button></div>'; }).join('');
    }
    cl();
    $('cl').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.cats.splice(+b.dataset.i, 1); save(); cl(); };
    $('ac').onclick = function () { var v = $('nc').value.trim(); if (v && S.cats.indexOf(v) < 0) { S.cats.push(v); save(); renderMore(); } };
    $('ex').onclick = function () {
      var blob = new Blob([JSON.stringify(S)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'smakelijk-backup-' + ymd(new Date()) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
    };
    $('im').onclick = function () { $('fi').click(); };
    $('fi').onchange = function () {
      var f = $('fi').files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try { var d = JSON.parse(rd.result); if (!d.recipes) throw 0; if (!confirm('Dit vervangt alles op deze telefoon door de back-up. Doorgaan?')) return; S = d; load; save(); S = load(); toast('Teruggezet'); renderMore(); }
        catch (e) { toast('Dat is geen geldige back-up'); }
      };
      rd.readAsText(f);
    };
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  render();
})();
