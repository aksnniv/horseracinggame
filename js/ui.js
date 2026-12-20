'use strict';
const UI = (() => {
  const D = Data, C = Career;
  const $ = sel => document.querySelector(sel);
  const app = () => $('#app');
  const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString();
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let S = null;            // career state
  let tab = 'stable';
  let selected = null;     // selected horse id for modal
  let quick = null;        // quick race context
  const imgCache = new Map();

  function horseImg(h, silks, scale = 3) {
    const k = [h.coat, h.socks, h.blaze, silks.c1, silks.c2, silks.pattern, scale].join('|');
    if (!imgCache.has(k)) imgCache.set(k, Sprites.toDataURL(C.horseSprite(h, silks).frames[1], scale));
    return imgCache.get(k);
  }
  function coachImg(pose, expr, scale = 3) {
    const k = 'coach|' + pose + expr + scale;
    if (!imgCache.has(k)) imgCache.set(k, Sprites.toDataURL(Sprites.coach(pose, expr), scale));
    return imgCache.get(k);
  }
  function trophyImg(kind) {
    const k = 'tro|' + kind;
    if (!imgCache.has(k)) imgCache.set(k, Sprites.toDataURL(Sprites.trophy(kind), 3));
    return imgCache.get(k);
  }

  function show(html) { app().innerHTML = html; app().scrollTop = 0; }
  function toast(msg, bad = false) {
    const t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 2700);
  }
  function modal(html, cls = '') {
    closeModal();
    const m = document.createElement('div');
    m.className = 'modal-bg'; m.id = 'modal';
    m.innerHTML = `<div class="modal ${cls}">${html}</div>`;
    m.addEventListener('click', e => { if (e.target === m) closeModal(); });
    document.body.appendChild(m);
  }
  function closeModal() { const m = $('#modal'); if (m) m.remove(); }
  function persist() { if (S) C.save(S); }

  // ------------------------------------------------------------ widgets
  function statBar(label, v, pot, showPot = true) {
    const vv = Math.round(v), pp = Math.round(pot);
    return `<div class="stat"><span class="sl">${label}</span><div class="sb"><div class="sf" style="width:${vv}%"></div>${showPot ? `<div class="sp" style="left:${pp}%"></div>` : ''}</div><span class="sv">${vv}${showPot ? `<small>/${pp}</small>` : ''}</span></div>`;
  }
  function traitChips(h) {
    return h.traits.map(t => `<span class="chip" title="${esc(D.TRAITS[t].desc)}">${esc(D.TRAITS[t].name)}</span>`).join('');
  }
  function fatigueChip(h) {
    if (h.injury > 0) return `<span class="chip bad">Injured ${h.injury}wk</span>`;
    const f = Math.round(h.fatigue);
    return `<span class="chip ${f > 70 ? 'bad' : f > 40 ? 'warn' : 'good'}">Fatigue ${f}</span>`;
  }
  function diffPicker(cur, act) {
    return `<div class="diffs">${Object.entries(D.DIFFICULTY).map(([k, d]) => `<button class="diff ${cur === k ? 'on' : ''}" data-act="${act}" data-d="${k}"><b>${d.name}</b><small>${d.desc}</small></button>`).join('')}</div>`;
  }
  function distLabel(d) { return d <= 1400 ? 'Sprinter' : d <= 1800 ? 'Miler' : d <= 2400 ? 'Middle dist.' : 'Stayer'; }
  function coachBox(line, small = false) {
    return `<div class="coachbox ${small ? 'small' : ''}"><img class="px" src="${coachImg(line.pose, line.expr, small ? 2 : 3)}" alt="Coach"><div class="bubble"><b>${esc(D.COACH_NAME)}</b><p>${esc(line.text)}</p></div></div>`;
  }

  // ============================================================ TITLE
  function title() {
    S = null;
    const has = C.hasSave();
    const sample = { coat: 'bay', socks: true, blaze: true };
    show(`
      <div class="title-screen">
        <div class="logo"><span>PIXEL</span> DERBY</div>
        <div class="subtitle">A career horse racing game. Your coach is not impressed.</div>
        <div class="title-art">
          <img class="px run" src="${horseImg(sample, { c1: '#d02030', c2: '#f0f0f0', pattern: 'stripes' }, 4)}">
          <img class="px" src="${coachImg('crossed', 'glare', 3)}">
        </div>
        <div class="menu">
          ${has ? `<button class="btn big" data-act="continue">Continue Career</button>` : ''}
          <button class="btn big ${has ? 'alt' : ''}" data-act="newCareer">New Career</button>
          <button class="btn" data-act="quickRace">Quick Race</button>
          <button class="btn" data-act="howto">How to Play</button>
          <button class="btn" data-act="cheatMenu">Cheats</button>
          <button class="btn ghost" data-act="mute">${Sfx.isMuted() ? 'Sound: OFF' : 'Sound: ON'}</button>
        </div>
        <div class="foot">All art is procedurally generated pixel models. Keyboard recommended.</div>
      </div>`);
  }

  function howto() {
    modal(`
      <h2>How to Ride</h2>
      <div class="howto">
        <div><h3>The Break</h3><p>Press <kbd>SPACE</kbd> to load the gates, then press <kbd>SPACE</kbd> the instant they open. Pressing early is a false start.</p></div>
        <div><h3>Stride Rhythm</h3><p>Tap <kbd>SPACE</kbd> once per stride when the marker crosses the <span class="g">green zone</span>. Perfect taps build <b>Momentum</b> (up to +4% speed). Misses and double-taps drain it. Long streaks build faster.</p></div>
        <div><h3>Pace</h3><p><kbd>←</kbd>/<kbd>→</kbd> switch between HOLD, CRUISE and PUSH. Pushing burns stamina fast. Run out of stamina and your horse fades. Plan when to go, based on the race distance and your horse's stamina.</p></div>
        <div><h3>Lanes &amp; Traffic</h3><p><kbd>↑</kbd>/<kbd>↓</kbd> change lanes. Sitting right behind a horse gives you a <b>draft</b> (less stamina use), but get too close and you're <b>boxed in</b>. On <b>bends</b>, outer lanes lose ground, so get near the rail.</p></div>
        <div><h3>Whip</h3><p><kbd>X</kbd> gives a short burst. The stewards allow ${7}. Go over and you get fined. Use 10 and you're disqualified.</p></div>
        <div><h3>Hurdles</h3><p>In jump races press <kbd>Z</kbd> just before each hurdle (when the HUD chip turns green). Mistimed jumps cost speed, and you might fall.</p></div>
        <div><h3>Career</h3><p>Each week, give each horse a training plan, enter races (one per horse, up to two of yours per race), and then ride them on race day. Hire jockeys to ride your other horses, and a schedule manager to plan entries and training for you, from a little help up to full automation. Win to earn money and reputation, which unlocks bigger races. Upgrade facilities, buy prospects, and breed your champions. The Triple Crown is the Spring Guineas, the Grand Derby and the Crown Cup.</p></div>
        <div><h3>The Coach</h3><p>Vera Blackwell will pop up during every race to tell you how disappointing you are. That never changes, even when you win.</p></div>
      </div>
      <p class="center"><kbd>ESC</kbd> pauses a race. <kbd>M</kbd> toggles sound.</p>
      <div class="center"><button class="btn" data-act="closeModal">Got it</button></div>`, 'wide');
  }

  // ============================================================ NEW CAREER
  let nc = null;
  function newCareer() {
    nc = { stableName: 'Hayward Stables', jockeyName: D.personName(), silks: { c1: '#1a50c0', c2: '#f0d020', pattern: 'hoops' }, starters: C.starterChoices(), pick: 0, difficulty: 'normal' };
    renderNC();
  }
  function renderNC() {
    const sw = (key) => D.SILK_COLORS.map(c => `<button class="sw ${nc.silks[key] === c ? 'on' : ''}" style="background:${c}" data-act="ncColor" data-k="${key}" data-c="${c}"></button>`).join('');
    show(`
      <div class="page">
        <h1>New Career</h1>
        <div class="grid2">
          <div class="card">
            <label>Stable name<input id="ncStable" maxlength="28" value="${esc(nc.stableName)}"></label>
            <label>Jockey name (you)<input id="ncJockey" maxlength="24" value="${esc(nc.jockeyName)}"></label>
            <div class="lbl">Silks: main colour</div><div class="swatches">${sw('c1')}</div>
            <div class="lbl">Silks: second colour</div><div class="swatches">${sw('c2')}</div>
            <div class="lbl">Pattern</div>
            <div class="patterns">${D.PATTERNS.map(p => `<button class="btn tiny ${nc.silks.pattern === p ? 'on' : ''}" data-act="ncPattern" data-p="${p}">${p}</button>`).join('')}</div>
            <div class="silk-preview"><img class="px" src="${horseImg(nc.starters[nc.pick], nc.silks, 4)}"></div>
          </div>
          <div class="card">
            ${coachBox({ text: "So you're the new one. Pick a horse. Try not to pick wrong. You will, but try.", pose: 'clipboard', expr: 'glare' }, true)}
            <div class="lbl">Choose your first horse (free, courtesy of a "generous" benefactor)</div>
            <div class="starters">
              ${nc.starters.map((h, i) => `
                <div class="starter ${nc.pick === i ? 'on' : ''}" data-act="ncPick" data-i="${i}">
                  <img class="px" src="${horseImg(h, nc.silks, 2)}">
                  <div><b>${esc(h.name)}</b><br><small>${h.age}yo ${C.sexLabel(h)} · ${distLabel(h.optDist)} (${h.optDist}m) · ${h.surface}</small><br>
                  <small>Rating ${C.rating(h)} · Potential ~${C.potRating(h)}${h.traits.length ? ' · ' + h.traits.map(t => D.TRAITS[t].name).join(', ') : ''}</small></div>
                </div>`).join('')}
            </div>
            <div class="center"><button class="btn" data-act="ncReroll">Reroll horses</button></div>
            <div class="lbl">Difficulty (you can change it later)</div>
            ${diffPicker(nc.difficulty, 'ncDiff')}
          </div>
        </div>
        <div class="center gap">
          <button class="btn ghost" data-act="title">Back</button>
          <button class="btn big" data-act="ncStart">Start Career</button>
        </div>
      </div>`);
  }
  function grabNC() {
    const a = $('#ncStable'), b = $('#ncJockey');
    if (a) nc.stableName = a.value.trim() || 'Nameless Stables';
    if (b) nc.jockeyName = b.value.trim() || 'Anonymous';
  }

  // ============================================================ HUB
  function hub() {
    if (!S) return title();
    if (S.gameOver) return gameOver();
    const wk = S.calendar[S.week - 1] || [];
    const ents = S.entries.map(e => ({ e, r: wk.find(r => r.id === e.raceId), h: S.horses.find(h => h.id === e.horseId) })).filter(x => x.r && x.h);
    const tabs = [['stable', 'Stable'], ['races', 'Race Entries'], ['market', 'Market'], ['breeding', 'Breeding'], ['staff', 'Staff & Automation'], ['facilities', 'Facilities'], ['standings', 'Standings'], ['records', 'Trophies & Records'], ['news', 'News']];
    show(`
      <div class="hub">
        <header class="topbar">
          <div class="brand"><span class="silkdot" style="background:${S.stable.silks.c1};border-color:${S.stable.silks.c2}"></span>${esc(S.stable.name)}</div>
          <div class="kpis">
            <div><small>Season</small><b>Y${S.year} · Wk ${S.week}/${D.WEEKS_PER_YEAR}</b></div>
            <div><small>Bank</small><b class="${S.money < 0 ? 'neg' : ''}">${money(S.money)}</b></div>
            <div><small>Reputation</small><b>${S.rep.toFixed(1)}</b></div>
            <div><small>Jockey</small><b>${esc(S.jockey.name)} L${S.jockey.level}</b><div class="xp"><i style="width:${S.jockey.xp / (S.jockey.level * 100) * 100}%"></i></div></div>
          </div>
          <div class="topbtns"><button class="btn tiny ghost" data-act="cheatMenu">Cheats${D.anyCheat(D.cheats()) || Object.values(S.ccheats || {}).some(Boolean) ? ' (ON)' : ''}</button><button class="btn tiny ghost" data-act="diffMenu">Difficulty: ${D.diff(S.difficulty).name}</button><button class="btn tiny ghost" data-act="howto">Help</button><button class="btn tiny ghost" data-act="mute">${Sfx.isMuted() ? 'Sound off' : 'Sound on'}</button><button class="btn tiny ghost" data-act="saveQuit">Save &amp; Quit</button></div>
        </header>
        <nav class="tabs">${tabs.map(([k, n]) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="tab" data-t="${k}">${n}</button>`).join('')}</nav>
        <div class="hubbody">
          <main class="content">${renderTab()}</main>
          <aside class="side">
            ${coachBox(S.coach || D.coachLine('hub'))}
            <div class="card nextup">
              <h3>This week</h3>
              ${S.manager ? `<p class="muted">Manager: <b>${esc(S.manager.name)}</b> · ${S.auto.scope === 'off' ? 'standing by (automation off)' : S.auto.scope === 'all' ? 'handling all horses' : 'handling selected horses'}</p>` : ''}
              ${ents.length ? ents.map(({ e, r, h }) => `<div class="entry"><p><b>${esc(h.name)}</b> in <b>${esc(C.the(r.name))}</b>${e.auto ? ' <span class="chip plan">manager</span>' : ''}<br><small>${D.GRADES[r.grade].name} · ${r.dist}m ${r.surface}${r.hurdles ? ' hurdles' : ''} · ${r.going} · Purse ${money(r.purse)}</small><br>
                  <select data-change="setRider" data-h="${h.id}">${riderOptions(r.id, h.id, e.rider)}</select></p>
                  <button class="btn tiny ghost" data-act="scratch" data-h="${h.id}">Scratch</button></div>`).join('') + `
                <button class="btn big full" data-act="raceDay">Race Day ▶</button>
                <p class="muted center">${raceDaySummary()}</p>`
                : `<p>No race entry this week. Go to <a data-act="tab" data-t="races">Race Entries</a> to enter one, or just train and advance.</p>
                <button class="btn big full" data-act="advance">Advance Week ▶</button>`}
              <p class="muted">Weekly upkeep: ${money(C.upkeep(S))}</p>
            </div>
          </aside>
        </div>
      </div>`);
  }

  function renderTab() {
    switch (tab) {
      case 'stable': return tabStable();
      case 'races': return tabRaces();
      case 'market': return tabMarket();
      case 'breeding': return tabBreeding();
      case 'facilities': return tabFacilities();
      case 'standings': return tabStandings();
      case 'records': return tabRecords();
      case 'news': return tabNews();
      case 'staff': return tabStaff();
    }
    return '';
  }

  function horseCard(h, opts = {}) {
    const r = C.rating(h), hr = C.rating(h, true);
    return `
      <div class="hcard" data-act="${opts.act || 'openHorse'}" data-id="${h.id}">
        <img class="px" src="${horseImg(h, opts.silks || S.stable.silks, 2)}">
        <div class="hinfo">
          <div class="hname">${esc(h.name)} ${h.homebred ? '<span class="chip">Homebred</span>' : ''}</div>
          <div class="hmeta">${h.age}yo ${C.sexLabel(h)} · ${distLabel(h.optDist)} ${h.optDist}m · ${h.surface} · ${h.style}</div>
          <div class="hmeta">Rating <b>${r}</b> · Hurdle <b>${hr}</b> · ${h.record.wins}W from ${h.record.starts} · ${money(h.record.earnings)}</div>
          <div class="chips">${fatigueChip(h)}${traitChips(h)}${opts.extra || ''}</div>
        </div>
      </div>`;
  }

  function tabStable() {
    const hs = S.horses;
    return `
      <h2>Racing String <small>${hs.length}/${C.capacity(S)}</small></h2>
      ${hs.length ? '' : '<p class="muted">You have no racehorses. Visit the Market or wait for a foal.</p>'}
      <div class="hlist">
        ${hs.map(h => horseCard(h, { extra: `<span class="chip plan">${entryLabel(h)}</span>${C.isManaged(S, h) ? '<span class="chip gold">Managed</span>' : ''}${C.regularRider(S, h) ? `<span class="chip">Jockey: ${esc(C.riderInfo(S, C.regularRider(S, h)).name)}</span>` : ''}` })).join('')}
      </div>
      <p class="muted">Click a horse to set its training plan, see its stats, sell it or retire it.</p>`;
  }

  function tabRaces() {
    const wk = S.calendar[S.week - 1] || [];
    const upcoming = [];
    for (let w = S.week + 1; w <= Math.min(D.WEEKS_PER_YEAR, S.week + 6); w++) for (const r of S.calendar[w - 1]) if (r.feature) upcoming.push(r);
    const hs = S.horses;
    return `
      <h2>Week ${S.week} Races</h2>
      <table class="tbl races">
        <tr><th>Race</th><th>Grade</th><th>Dist</th><th>Going</th><th>Purse</th><th>Fee</th><th>Enter with</th></tr>
        ${wk.map(r => {
          const G = D.GRADES[r.grade];
          const opts = hs.map(h => { const e = C.eligibility(S, h, r); return `<option value="${h.id}" ${e.ok ? '' : 'disabled'}>${esc(h.name)} (${C.rating(h, r.hurdles)})${e.ok ? '' : ' — ' + e.why}</option>`; }).join('');
          const any = hs.some(h => C.eligibility(S, h, r).ok);
          const mine = S.entries.filter(e => e.raceId === r.id);
          const entered = mine.length > 0;
          const room = mine.length < D.MAX_OWN_PER_RACE;
          const riders = C.availableRiders(S, r.id);
          const firstOk = hs.find(h => C.eligibility(S, h, r).ok);
          const reg = C.regularRider(S, firstOk);
          const defRider = reg && riders.includes(reg) ? reg : riders[0];
          const enterUI = room && any ? (riders.length ? `<select id="sel_${r.id}" data-change="pickHorse" data-r="${r.id}">${opts}</select> <select id="rid_${r.id}">${riderOptions(r.id, null, defRider)}</select> <button class="btn tiny" data-act="enter" data-r="${r.id}">Enter</button>` : `<small class="muted">No free rider.${S.playerRest ? ' You are resting.' : ''} Hire a jockey in Staff.</small>`) : '';
          return `<tr class="${r.feature ? 'feature' : ''} ${entered ? 'entered' : ''}">
            <td><b>${esc(r.name)}</b>${r.crown ? ' <span class="chip gold">Triple Crown leg ' + r.crown + '</span>' : ''}${r.hurdles ? ' <span class="chip">Hurdles</span>' : ''}<br><small>${esc(r.track)} · ${r.fieldSize} runners${G.maxRating ? ' · max rating ' + G.maxRating : ''}${G.maiden ? ' · maidens only' : ''}${G.rep ? ' · rep ' + G.rep + '+' : ''}</small></td>
            <td>${G.name}</td><td>${r.dist}m<br><small>${r.surface}</small></td><td>${r.going}</td><td>${money(r.purse)}</td><td>${money(C.entryFee(S, r))}</td>
            <td>${mine.map(e => { const h = S.horses.find(x => x.id === e.horseId); return `<div class="good">✔ ${esc(h ? h.name : '?')} <small>· ${esc(C.riderInfo(S, e.rider).name)}</small> <button class="btn tiny ghost" data-act="scratch" data-h="${e.horseId}">x</button></div>`; }).join('')}
              ${enterUI || (!entered ? '<small class="muted">No eligible horse</small>' : room ? '' : `<small class="muted">${D.MAX_OWN_PER_RACE} of yours max</small>`)}</td>
          </tr>`;
        }).join('')}
      </table>
      <h3>Upcoming feature races</h3>
      <table class="tbl">
        <tr><th>Week</th><th>Race</th><th>Grade</th><th>Dist</th><th>Purse</th><th>Needs</th></tr>
        ${upcoming.map(r => `<tr><td>${r.week}</td><td>${esc(r.name)}${r.crown ? ' 👑' : ''}</td><td>${D.GRADES[r.grade].name}</td><td>${r.dist}m ${r.surface}${r.hurdles ? ' (H)' : ''}</td><td>${money(r.purse)}</td><td>${r.grade === 'CROWN' ? 'Rep 80 or top-3 stable' : 'Rep ' + D.GRADES[r.grade].rep}</td></tr>`).join('') || '<tr><td colspan=6 class="muted">None in the next 6 weeks.</td></tr>'}
      </table>`;
  }

  function tabMarket() {
    return `
      <h2>Bloodstock Market <small>refreshes every 3 weeks</small></h2>
      <p class="muted">Scouting level ${S.facilities.scouting}: potential estimates are ${S.facilities.scouting >= 5 ? 'precise' : 'rough'}. Stable space ${S.horses.length}/${C.capacity(S)}.</p>
      <div class="hlist">
        ${S.market.map(h => `
          <div class="hcard static">
            <img class="px" src="${horseImg(h, { c1: '#8a8a94', c2: '#e8e8e8', pattern: 'solid' }, 2)}">
            <div class="hinfo">
              <div class="hname">${esc(h.name)}</div>
              <div class="hmeta">${h.age}yo ${C.sexLabel(h)} · ${distLabel(h.optDist)} ${h.optDist}m · ${h.surface} · ${h.style}</div>
              <div class="hmeta">Rating <b>${C.rating(h)}</b> · Hurdle <b>${C.rating(h, true)}</b> · Potential <b>${h.potRead[0]}–${h.potRead[1]}</b></div>
              <div class="mini-stats">${C.STATS.map(k => `<span>${k.slice(0, 3).toUpperCase()} ${Math.round(h.stats[k])}</span>`).join('')}</div>
              <div class="chips">${traitChips(h)}</div>
            </div>
            <div class="buy"><b>${money(C.buyPrice(S, h))}</b><button class="btn" data-act="buy" data-id="${h.id}" ${S.money < C.buyPrice(S, h) ? 'disabled' : ''}>Buy</button></div>
          </div>`).join('')}
      </div>`;
  }

  function tabBreeding() {
    const opts = C.breedOptions(S);
    const mares = S.breeders.filter(h => h.sex === 'filly');
    return `
      <h2>Breeding Barn <small>${S.breeders.length}/${C.breedCapacity(S)}</small></h2>
      <p class="muted">Retire fillies/mares and colts/stallions from the Stable tab. You can breed each mare once a season, and the foal arrives next season as a 2-year-old. Foal quality depends on the dam's peak rating, the sire's quality, and your breeding barn level.</p>
      <div class="hlist">
        ${S.breeders.map(h => horseCard(h, { act: 'noop', extra: `<span class="chip">Peak ${h.peak}</span>${h.sex === 'filly' ? `<span class="chip ${h.bredYear === S.year ? 'warn' : 'good'}">${h.bredYear === S.year ? 'In foal' : 'Ready to breed'}</span>` : '<span class="chip">Stud</span>'}<button class="btn tiny ghost" data-act="release" data-id="${h.id}">Pension off</button>` })).join('') || '<p class="muted">The barn is empty.</p>'}
      </div>
      ${mares.length ? `
        <div class="card">
          <h3>Arrange a covering</h3>
          <div class="row">
            <label>Mare <select id="brMare">${mares.map(m => `<option value="${m.id}" ${m.bredYear === S.year ? 'disabled' : ''}>${esc(m.name)} (peak ${m.peak})</option>`).join('')}</select></label>
            <label>Sire <select id="brSire">${opts.map(o => `<option value="${o.id}">${esc(o.name)} · quality ${o.q} · ${C.studFee(S, o) ? money(C.studFee(S, o)) : 'free'}</option>`).join('')}</select></label>
            <button class="btn" data-act="breed">Breed</button>
          </div>
        </div>` : ''}
      <h3>Foals due</h3>
      ${S.foals.length ? `<ul>${S.foals.map(f => `<li>By <b>${esc(f.sire)}</b> out of <b>${esc(f.dam)}</b>, due in season ${f.due}</li>`).join('')}</ul>` : '<p class="muted">No foals on the way.</p>'}`;
  }

  function tabFacilities() {
    return `
      <h2>Facilities</h2>
      <div class="facs">
        ${Object.entries(D.FACILITIES).map(([k, f]) => {
          const lvl = S.facilities[k], cost = C.upgradeCost(S, k);
          return `<div class="card fac">
            <h3>${f.name}</h3>
            <div class="lvl">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= lvl ? 'on' : ''}"></i>`).join('')}</div>
            <p>${f.desc}</p>
            ${cost == null ? '<b class="good">MAXED</b>' : `<button class="btn" data-act="upgrade" data-k="${k}" ${S.money < cost ? 'disabled' : ''}>Upgrade · ${money(cost)}</button>`}
          </div>`;
        }).join('')}
      </div>
      <p class="muted">Each facility level above 1 adds ${money(250)} to weekly upkeep.</p>`;
  }

  function tabStandings() {
    const rows = C.standings(S);
    return `
      <h2>Season ${S.year} Stable Standings</h2>
      <table class="tbl">
        <tr><th>#</th><th>Stable</th><th>Wins</th><th>Earnings</th></tr>
        ${rows.map((r, i) => `<tr class="${r.player ? 'me' : ''}"><td>${i + 1}</td><td><span class="silkdot" style="background:${r.silks.c1};border-color:${r.silks.c2}"></span>${esc(r.name)}</td><td>${r.wins}</td><td>${money(r.earnings)}</td></tr>`).join('')}
      </table>
      <p class="muted">The top 3 stables get an invitation to the Crown Cup, even without the reputation.</p>
      <h3>Top rival horses</h3>
      <table class="tbl">
        <tr><th>Horse</th><th>Stable</th><th>Age</th><th>Rating</th><th>Record</th><th>Earnings</th></tr>
        ${S.ai.horses.slice().sort((a, b) => C.rating(b) - C.rating(a)).slice(0, 12).map(h => {
          const st = S.ai.stables.find(s => s.id === h.stableId);
          return `<tr><td>${esc(h.name)}</td><td>${esc(st ? st.name : '')}</td><td>${h.age}</td><td>${C.rating(h)}</td><td>${h.record.wins}/${h.record.starts}</td><td>${money(h.record.earnings)}</td></tr>`;
        }).join('')}
      </table>`;
  }

  function tabRecords() {
    const T = S.totals;
    return `
      <h2>Trophy Cabinet</h2>
      <div class="trophies">
        ${S.trophies.map(t => `<div class="trophy"><img class="px" src="${trophyImg(t.kind)}"><b>${esc(t.name)}</b><small>Y${t.year} · ${esc(t.horse)}</small></div>`).join('') || '<p class="muted">Empty. The coach has noticed.</p>'}
      </div>
      <h3>Career</h3>
      <div class="kv">
        <div><small>Starts</small><b>${T.starts}</b></div><div><small>Wins</small><b>${T.wins}</b></div>
        <div><small>Strike rate</small><b>${T.starts ? Math.round(T.wins / T.starts * 100) : 0}%</b></div>
        <div><small>Group 1 wins</small><b>${T.g1}</b></div><div><small>Prize money</small><b>${money(T.earnings)}</b></div>
        <div><small>Perfect strides</small><b>${T.perfects}</b></div>
        <div><small>Races with cheats</small><b>${S.cheatRaces || 0}</b></div>
        <div><small>Career cheats used</small><b>${S.careerCheats || 0}</b></div>
      </div>
      ${S.seasons.length ? `<h3>Seasons</h3><table class="tbl"><tr><th>Year</th><th>Rank</th><th>Wins</th><th>Starts</th><th>Earnings</th><th>Champion</th></tr>${S.seasons.map(s => `<tr><td>${s.year}</td><td>${C.placeStr(s.rank)}</td><td>${s.wins}</td><td>${s.starts}</td><td>${money(s.earnings)}</td><td>${esc(s.champion)}</td></tr>`).join('')}</table>` : ''}
      <h3>Recent rides</h3>
      <table class="tbl"><tr><th>When</th><th>Race</th><th>Horse</th><th>Rider</th><th>Result</th><th>Prize</th></tr>
        ${S.history.slice(0, 25).map(h => `<tr><td>Y${h.y} W${h.w}</td><td>${esc(h.race)} <small>${D.GRADES[h.grade].name}</small></td><td>${esc(h.horse)}</td><td><small>${esc(h.rider || '')}</small></td><td>${C.placeStr(h.place)}/${h.n}</td><td>${money(h.prize)}</td></tr>`).join('') || '<tr><td colspan=6 class="muted">No rides yet.</td></tr>'}
      </table>`;
  }

  function tabNews() {
    return `<h2>Racing News</h2><div class="news">${S.news.map(n => `<div><small>Y${n.y} W${n.w}</small> ${esc(n.text)}</div>`).join('')}</div>`;
  }

  // ------------------------------------------------------------ horse modal
  function openHorse(id) {
    const h = S.horses.find(x => x.id === id);
    if (!h) return;
    selected = id;
    const plan = h.plan || 'rest';
    const racing = S.entries.some(e => e.horseId === h.id);
    modal(`
      <div class="hdetail">
        <div class="hd-left">
          <img class="px" src="${horseImg(h, S.stable.silks, 4)}">
          <h2>${esc(h.name)}</h2>
          <p>${h.age}yo ${C.sexLabel(h)} · ${h.coat} · ${h.sire ? `by ${esc(h.sire)} out of ${esc(h.dam)}` : 'unknown pedigree'}</p>
          <p>Best trip: <b>${h.optDist}m</b> (${distLabel(h.optDist)}) · Prefers <b>${h.surface}</b> · Style: <b>${h.style}</b></p>
          <div class="chips">${fatigueChip(h)}<span class="chip">Form ${h.form > 0 ? '+' : ''}${Math.round(h.form)}</span>${traitChips(h)}</div>
          <p>Rating <b>${C.rating(h)}</b> (potential ${C.potRating(h)}) · Hurdle rating <b>${C.rating(h, true)}</b> · Value ~${money(C.value(h))}</p>
          ${C.STATS.map(k => statBar(k[0].toUpperCase() + k.slice(1), h.stats[k], h.pot[k])).join('')}
          <p class="muted">The bar shows current ability. The marker shows potential.</p>
        </div>
        <div class="hd-right">
          ${S.manager && S.auto.scope !== 'off' ? `<div class="row"><button class="btn tiny ${C.isManaged(S, h) ? 'on' : 'ghost'}" data-act="toggleManaged" data-id="${h.id}" ${S.auto.scope === 'all' ? 'disabled title="Manager handles all horses (Staff tab)"' : ''}>${C.isManaged(S, h) ? '■' : '□'} Manager handles this horse</button></div>` : ''}
          <h3>Regular jockey</h3>
          <div class="row"><select data-change="setRegular" data-h="${h.id}">
            <option value="">None (any rider)</option>
            ${['player', ...S.jockeys.map(j => j.id)].map(id => `<option value="${id}" ${h.jockey === id ? 'selected' : ''}>${esc(C.riderInfo(S, id).name)}${id === 'player' && S.playerRest ? ' · resting' : ''}</option>`).join('')}
          </select></div>
          <p class="muted"><small>Picked by default when you enter this horse, and always booked by the manager when free.</small></p>
          <h3>Weekly plan</h3>
          ${C.isManaged(S, h) && S.auto.training ? '<p class="muted">Your manager sets this horse\'s training each week. You can still override it for this week.</p>' : ''}
          ${racing ? '<p class="good">Entered in a race this week. Training resumes next week.</p>' : ''}
          <div class="plans">
            ${Object.entries(D.TRAINING).map(([k, t]) => {
              const g = C.trainingPreview(S, h, k);
              const gs = Object.entries(g).map(([s, v]) => `${s.slice(0, 3)} +${v.toFixed(1)}`).join(', ');
              return `<button class="plan ${plan === k ? 'on' : ''}" data-act="setPlan" data-id="${h.id}" data-p="${k}"><b>${t.name}</b><small>${t.desc}${gs ? ' · ~' + gs : ''} · fatigue ${t.fatigue > 0 ? '+' : ''}${t.fatigue}</small></button>`;
            }).join('')}
          </div>
          <h3>Record</h3>
          <p>${h.record.starts} starts · ${h.record.wins} wins · ${h.record.places} places · ${money(h.record.earnings)}</p>
          <div class="log">${h.log.map(l => `<div>Y${l.y}W${l.w} · ${esc(l.race)} · <b>${l.dq ? 'DQ' : l.dnf ? 'Fell' : C.placeStr(l.place)}</b>/${l.n}${l.prize ? ' · ' + money(l.prize) : ''}</div>`).join('') || '<small class="muted">No runs yet.</small>'}</div>
          <div class="row gap">
            <button class="btn tiny ghost" data-act="rename" data-id="${h.id}">Rename</button>
            <button class="btn tiny ghost" data-act="retire" data-id="${h.id}" ${h.sex === 'gelding' ? 'disabled title="Geldings cannot breed"' : ''}>Retire to breeding</button>
            <button class="btn tiny danger" data-act="sell" data-id="${h.id}">Sell (~${money(C.value(h) * 0.75)})</button>
          </div>
        </div>
      </div>
      <div class="center"><button class="btn" data-act="closeModal">Close</button></div>`, 'wide');
  }

  // ============================================================ RACING
  function startRace(cfg, after) {
    closeModal();
    show(`<div class="race-wrap"><canvas id="raceCanvas" width="960" height="540"></canvas>
      <div class="touch">
        <button data-k="left">◀ Pace</button><button data-k="right">Pace ▶</button>
        <button data-k="up">▲ Lane</button><button data-k="down">▼ Lane</button>
        <button data-k="whip">Whip</button>${cfg.hurdles ? '<button data-k="jump">Jump</button>' : ''}
        <button class="stride" data-k="space">STRIDE</button><button data-k="pause">II</button>
      </div></div>`);
    document.querySelectorAll('.touch button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); RaceEngine.press(b.dataset.k); }));
    RaceEngine.start(cfg, res => after(res));
  }

  function raceDay() {
    const wk = S.calendar[S.week - 1] || [];
    const groups = [];
    for (const e of S.entries.slice()) {
      const race = wk.find(r => r.id === e.raceId), horse = S.horses.find(h => h.id === e.horseId);
      if (!race || !horse || race.done) continue;
      const el = C.eligibility(S, horse, race);
      if (!el.ok) { toast(`${horse.name} withdrawn: ${el.why}`, true); S.entries = S.entries.filter(x => x !== e); continue; }
      let g = groups.find(x => x.race === race);
      if (!g) groups.push(g = { race, group: [] });
      g.group.push(e);
    }
    const summary = [];
    const plays = [];
    for (const g of groups) {
      const live = g.group.some(e => e.rider === 'player') && !S.auto.simMine;
      if (live) { plays.push(g); continue; }
      const res = RaceEngine.simulate(C.raceConfig(S, g.race, g.group, false));
      summary.push({ out: C.applyResult(S, g.race, res, g.group), fees: C.entryFee(S, g.race) * g.group.length, played: false });
    }
    persist();
    const next = () => {
      const g = plays.shift();
      if (!g) return finishWeek(summary);
      const cfg = C.raceConfig(S, g.race, g.group, true);
      startRace(cfg, res => {
        const out = C.applyResult(S, g.race, res, g.group);
        summary.push({ out, fees: C.entryFee(S, g.race) * g.group.length, played: true });
        persist();
        results(res, cfg, out, next, plays.length);
      });
    };
    next();
  }

  function raceDaySummary() {
    const races = new Map();
    for (const e of S.entries) { const g = races.get(e.raceId) || []; g.push(e); races.set(e.raceId, g); }
    let live = 0, sim = 0;
    for (const g of races.values()) (g.some(e => e.rider === 'player') && !S.auto.simMine ? live++ : sim++);
    return `${live ? `You ride ${live} race${live > 1 ? 's' : ''} live` : 'No live rides'}${sim ? ` · ${sim} simulated` : ''}`;
  }
  function entryLabel(h) {
    const e = S.entries.find(x => x.horseId === h.id);
    if (!e) return 'Plan: ' + D.TRAINING[h.plan || 'rest'].name;
    return 'RACING · ' + C.riderInfo(S, e.rider).name;
  }
  function riderOptions(raceId, horseId, cur) {
    const free = C.availableRiders(S, raceId, horseId);
    return ['player', ...S.jockeys.map(j => j.id)].map(id => {
      const ri = C.riderInfo(S, id), ok = free.includes(id) || id === cur;
      const extra = id === 'player' ? (S.auto.simMine ? ' · auto-ridden' : ' · ride live') : ` · skill ${Math.round(ri.skill * 100)} · ${C.ridesThisWeek(S, id)}/${D.JOCKEY_RIDES_PER_WEEK}`;
      return `<option value="${id}" ${id === cur ? 'selected' : ''} ${ok ? '' : 'disabled'}>${esc(ri.name)}${extra}</option>`;
    }).join('');
  }

  function regularFor(id) {
    const hs = S.horses.filter(h => C.regularRider(S, h) === id);
    return hs.length ? `<br>Regular rider for: <b>${hs.map(h => esc(h.name)).join(', ')}</b>` : '';
  }
  function tabStaff() {
    const opt = (k, v, label, desc) => `<button class="plan ${S.auto[k] === v ? 'on' : ''}" data-act="setAuto" data-k="${k}" data-v="${v}"><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</button>`;
    const pct = x => Math.round(x * 100);
    return `
      <h2>Jockeys <small>${S.jockeys.length}/${D.JOCKEY_MAX} retained · each rides up to ${D.JOCKEY_RIDES_PER_WEEK} races a week · takes 8% of prize money</small></h2>
      <div class="hlist">
        <div class="hcard static"><div class="hinfo"><div class="hname">${esc(S.jockey.name)} (you)</div>
          <div class="hmeta">Level ${S.jockey.level} · ${S.playerRest ? '<b>RESTING</b>: you take no rides; hired jockeys ride everything' : `Rides live with your own skill${S.auto.simMine ? ` · <b>auto-ride is ON</b> (simulated at skill ${pct(Math.min(0.9, 0.45 + S.jockey.level * 0.02))})` : ''} · no limit on rides`}${regularFor('player')}</div></div>
          <button class="btn tiny ${S.playerRest ? 'on' : 'ghost'}" data-act="togglePlayerRest">${S.playerRest ? '■ Resting' : '□ Rest me'}</button></div>
        ${S.jockeys.map(j => `<div class="hcard static"><div class="hinfo"><div class="hname">${esc(j.name)}</div>
          <div class="hmeta">Skill <b>${pct(j.skill)}</b> · Age ${j.age} · Wage ${money(j.wage)}/wk · ${j.wins}W from ${j.rides} rides · earned ${money(j.earnings)} · this week ${C.ridesThisWeek(S, j.id)}/${D.JOCKEY_RIDES_PER_WEEK}${regularFor(j.id)}</div>
          <div class="sb" style="max-width:300px"><div class="sf" style="width:${pct(j.skill)}%"></div></div></div>
          <button class="btn tiny danger" data-act="releaseJockey" data-id="${j.id}">Release</button></div>`).join('')}
      </div>
      <h3>Available jockeys <small class="muted">(signing fee = 3 weeks' wages; list refreshes every 3 weeks)</small></h3>
      <div class="hlist">
        ${S.jockeyMarket.map(j => `<div class="hcard static"><div class="hinfo"><div class="hname">${esc(j.name)}</div>
          <div class="hmeta">Skill <b>${pct(j.skill)}</b> · Age ${j.age} · Wage ${money(j.wage)}/wk · Signing fee ${money(C.signFee(S, j.wage, 3))}</div>
          <div class="sb" style="max-width:300px"><div class="sf" style="width:${pct(j.skill)}%"></div></div></div>
          <button class="btn tiny" data-act="hireJockey" data-id="${j.id}" ${S.jockeys.length >= D.JOCKEY_MAX || S.money < C.signFee(S, j.wage, 3) ? 'disabled' : ''}>Sign</button></div>`).join('') || '<p class="muted">Nobody available right now.</p>'}
      </div>

      <h2>Schedule Manager</h2>
      ${S.manager ? `<div class="card"><b>${esc(S.manager.name)}</b>, ${esc(S.manager.title)} · ${money(S.manager.wage)}/wk<br><small class="muted">${esc(S.manager.desc)}</small>
        <div class="row gap"><button class="btn tiny" data-act="planNow" ${S.auto.scope === 'off' ? 'disabled' : ''}>Plan this week now</button><button class="btn tiny danger" data-act="fireManager">Let go</button></div></div>` : '<p class="muted">No manager. Hire one to plan race entries (and training) for you.</p>'}
      <div class="facs">
        ${S.managerMarket.map(m => `<div class="card fac"><h3>${esc(m.title)}</h3><p><b>${esc(m.name)}</b><br><small>${esc(m.desc)}</small></p>
          <p>Planning skill ${pct(m.q)} · ${money(m.wage)}/wk<br><small>Signing fee ${money(C.signFee(S, m.wage, 4))}</small></p>
          <button class="btn tiny" data-act="hireManager" data-t="${m.tier}" ${S.money < C.signFee(S, m.wage, 4) || (S.manager && S.manager.tier === m.tier) ? 'disabled' : ''}>${S.manager ? 'Switch to' : 'Hire'}</button></div>`).join('')}
      </div>

      <h2>Automation</h2>
      <p class="muted">Anything from full manual control to fully automatic. The manager plans at the start of each week; entries you make yourself are never overridden.</p>
      <h3>Who the manager handles ${S.manager ? '' : '<small class="muted">(needs a manager)</small>'}</h3>
      <div class="plans">
        ${opt('scope', 'off', 'Nobody: full manual', 'You choose every entry and training plan.')}
        ${opt('scope', 'selected', 'Selected horses', 'Tick "Manager handles this horse" on each horse.')}
        ${opt('scope', 'all', 'All horses: full automation', 'The manager runs the whole schedule.')}
      </div>
      <h3>Manager options</h3>
      <div class="plans">
        ${opt('training', true, 'Manager sets training', 'Picks training and rest each week.')}
        ${opt('training', false, 'I set training', 'The manager only handles race entries.')}
        ${opt('doubles', true, 'Allow 2 runners per race', 'May run two of your horses in the same race.')}
        ${opt('doubles', false, 'One runner per race', '')}
      </div>
      <h3>Riders the manager books</h3>
      <div class="plans">
        ${opt('riders', 'best', 'You ride the best race', 'You get the top ride; hired jockeys take the rest.')}
        ${opt('riders', 'you', 'You ride whenever you can', 'You ride one horse in every race you can.')}
        ${opt('riders', 'hired', 'Hired jockeys only', 'You never ride; every race is simulated.')}
      </div>
      <h3>Your own rides</h3>
      <div class="plans">
        ${opt('simMine', false, 'Ride my races live', 'You play every race you ride.')}
        ${opt('simMine', true, 'Auto-ride my races', 'Your rides are simulated using your jockey level. Fully hands-off.')}
      </div>
      ${S.manager && S.auto.scope === 'selected' ? `<h3>Managed horses</h3><div class="patterns">${S.horses.map(h => `<button class="btn tiny ${h.managed ? 'on' : 'ghost'}" data-act="toggleManaged" data-id="${h.id}">${h.managed ? '■' : '□'} ${esc(h.name)}</button>`).join('')}</div>` : ''}`;
  }

  function resultCategory(res, cfg) {
    const me = res.order.find(r => r.isPlayer);
    if (me.dq) return 'dq';
    if (me.dnf) return me.fell ? 'fall' : 'dnf';
    if (me.place === 1) return (cfg.grade === 'G1' || cfg.grade === 'CROWN' || cfg.feature) ? 'bigWin' : 'win';
    if (me.place <= 3) return 'place';
    if (me.place === res.order.length) return 'last';
    return 'lose';
  }

  function results(res, cfg, out, next, remaining = 0) {
    const me = res.order.find(r => r.isPlayer);
    const cheated = res.cheated && res.cheated.length;
    let cat = resultCategory(res, cfg);
    if (cheated) cat = me.place === 1 && !me.dq && !me.dnf ? 'cheated' : 'cheatedLose';
    const line = D.coachLine(cat);
    if (cheated && S && out) S.cheatRaces = (S.cheatRaces || 0) + 1;
    if (me.place === 1 && !me.dq) Sfx.fanfare(); else Sfx.sad();
    const st = res.stats;
    const acc = st.perfects + st.goods + st.misses ? Math.round(st.perfects / (st.perfects + st.goods + st.misses) * 100) : 0;
    show(`
      <div class="page results">
        <h1>${me.dq ? 'Disqualified' : me.dnf ? 'Did Not Finish' : me.place === 1 ? 'Victory!' : 'Result: ' + C.placeStr(me.place)}</h1>
        <p class="center muted">${esc(cfg.name)} · ${cfg.gradeName} · ${cfg.dist}m ${cfg.surface} · ${cfg.going}</p>
        ${cheated ? `<p class="center"><span class="chip cheat">CHEATS USED: ${res.cheated.map(k => esc(D.CHEATS[k].name)).join(', ')}</span></p>` : ''}
        <div class="grid2">
          <div class="card">
            <table class="tbl">
              <tr><th>#</th><th>Horse</th><th>Stable</th><th>Margin</th><th>Time</th></tr>
              ${res.order.map(r => `<tr class="${r.isPlayer ? 'me' : r.owned ? 'own' : ''}"><td>${r.dnf ? 'F' : r.place}</td><td><span class="silkdot" style="background:${r.silks.c1};border-color:${r.silks.c2}"></span>${esc(r.horse.name)}${r.dq ? ' (DQ)' : ''}</td><td><small>${esc(r.owned ? r.rider : r.stableName || '')}</small></td><td><small>${esc(r.margin)}</small></td><td><small>${r.dnf ? '-' : r.time.toFixed(2) + 's'}</small></td></tr>`).join('')}
            </table>
            <div class="kv">
              <div><small>Perfect strides</small><b>${st.perfects}</b></div>
              <div><small>Rhythm accuracy</small><b>${acc}%</b></div>
              <div><small>Best streak</small><b>${st.bestStreak}</b></div>
              <div><small>Break</small><b>${st.falseStart ? 'False start' : st.reaction < 0.25 ? 'Great' : st.reaction < 0.5 ? 'OK' : 'Slow'}</b></div>
              <div><small>Whips</small><b>${st.whips}</b></div>
            </div>
            ${out ? `<div class="lines">${out.lines.map(l => `<div>${esc(l)}</div>`).join('')}
              <div>Reputation ${out.repDelta >= 0 ? '+' : ''}${out.repDelta} · Jockey XP +${out.xp}</div>
              ${out.trophy ? `<div class="trophy-won"><img class="px" src="${trophyImg(out.trophy.kind)}"> Trophy: ${esc(out.trophy.name)}</div>` : ''}</div>` : ''}
          </div>
          <div class="card coach-big">
            <img class="px" src="${coachImg(line.pose, line.expr, 3)}">
            <div class="bubble big"><b>${esc(D.COACH_NAME)}</b><p>${esc(line.text)}</p></div>
          </div>
        </div>
        <div class="center"><button class="btn big" data-act="resultsNext">${remaining ? `Next ride (${remaining} more) ▶` : 'Continue'}</button></div>
      </div>`);
    resultsNext = next;
  }
  let resultsNext = null;

  function finishWeek(summary = []) {
    const rep = C.advanceWeek(S);
    persist();
    if (S.gameOver) return gameOver();
    weekReport(rep, summary);
  }

  function weekReport(rep, summary = []) {
    const rows = summary.flatMap(x => x.out.horses.map(hh => ({ ...hh, played: x.played })));
    hub();
    const y = rep.year;
    modal(`
      <h2>Week Report</h2>
      ${rows.length ? `<h3>Race results</h3><table class="tbl">
        <tr><th>Race</th><th>Horse</th><th>Rider</th><th>Result</th><th>Prize</th></tr>
        ${rows.map(x => `<tr class="${x.place === 1 && !x.dq && !x.dnf ? 'own' : ''}"><td>${esc(x.race)} <small>${D.GRADES[x.grade].name}</small></td><td>${esc(x.horse)}</td><td>${esc(x.rider)}${x.played ? '' : ' <small class="muted">(sim)</small>'}</td><td><b>${x.dq ? 'DQ' : x.dnf ? 'Fell' : C.placeStr(x.place)}</b>/${x.n}${x.injury ? ' <span class="bad">injured</span>' : ''}</td><td>${money(x.prize - x.cut)}</td></tr>`).join('')}
      </table>
      <p class="muted">Net prize after jockey cuts: <b>${money(rows.reduce((a, x) => a + x.prize - x.cut, 0))}</b>. Entry fees: ${money(rows.length ? summary.reduce((a, x) => a + x.fees, 0) : 0)}.</p>` : ''}
      <h3>Stable</h3>
      <table class="tbl">
        <tr><th>Horse</th><th>Activity</th><th>Changes</th></tr>
        ${rep.training.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.plan)}</td><td>${Object.entries(t.gains).filter(([, v]) => v > 0.05).map(([k, v]) => `${k} +${v.toFixed(1)}`).join(', ') || '-'}</td></tr>`).join('') || '<tr><td colspan=3 class="muted">No horses.</td></tr>'}
      </table>
      ${rep.injuries.map(i => `<p class="bad">${esc(i)}</p>`).join('')}
      <p>Upkeep paid: <b>${money(rep.upkeep)}</b></p>
      ${rep.notes.map(n => `<p class="bad">${esc(n)}</p>`).join('')}
      ${y ? `<div class="card yearend">
        <h3>Season ${y.year} Complete</h3>
        <p>Champion stable: <b>${esc(y.champion)}</b>. You finished <b>${C.placeStr(y.playerRank)}</b>.</p>
        ${y.retired.length ? `<p>Retired: ${y.retired.map(esc).join(', ')}</p>` : ''}
        ${y.foals.length ? `<p>New foals: ${y.foals.map(esc).join(', ')}</p>` : ''}
        <p>All horses are a year older. Reputation cooled slightly.</p>
        ${coachBox(D.coachLine('yearEnd'), true)}
      </div>` : ''}
      <div class="center"><button class="btn" data-act="closeModal">Continue</button></div>`);
  }

  function gameOver() {
    const sv = S;
    C.wipe();
    show(`<div class="page center">
      <h1>Bankrupt</h1>
      <p>The bank has taken ${esc(sv.stable.name)}. You lasted ${sv.year - 1} season(s) and ${sv.week} week(s), with ${sv.totals.wins} wins.</p>
      ${coachBox({ text: "Well. I'd say I'm disappointed, but that would imply I expected something. Goodbye.", pose: 'hips', expr: 'smirk' })}
      <button class="btn big" data-act="title">Back to title</button>
    </div>`);
  }

  // ------------------------------------------------------------ cheats
  function renderCheats() {
    const c = D.cheats();
    const tog = (k, d) => `<button class="plan ${c[k] ? 'on' : ''}" data-act="toggleCheat" data-k="${k}"><b>${c[k] ? '■' : '□'} ${esc(d.name)}</b><small>${esc(d.desc)}</small></button>`;
    const inCareer = S && !document.querySelector('.race-wrap');
    const cc = [['money', '+$100,000'], ['rep', '+20 Reputation'], ['heal', 'Heal & refresh all horses'], ['maxStats', 'Max stats to potential'], ['potential', '+10 potential (all horses)'], ['jockey', 'Jockey +5 levels'], ['facilities', 'Max all facilities'], ['market', 'Refresh market'],
      ['million', '+$1,000,000'], ['maxRep', 'Max reputation'], ['clearDebt', 'Clear debt'], ['maxJockey', 'Max jockey level'], ['maxHired', 'Max hired jockey skill'],
      ['eliteManager', 'Free Elite Manager'], ['staffMarket', 'Refresh jockey market'], ['youth', 'Youth tonic (all horses age 3)'], ['perfectForm', 'Peak form (all horses)'], ['fillStable', 'Fill stable (free horses)']];
    const ct = S ? (S.ccheats || {}) : {};
    const ctog = (k, d) => `<button class="plan ${ct[k] ? 'on' : ''}" data-act="toggleCareerCheat" data-k="${k}"><b>${ct[k] ? '■' : '□'} ${esc(d.name)}</b><small>${esc(d.desc)}</small></button>`;
    modal(`
      <h2>Cheats</h2>
      ${coachBox(D.coachLine('cheatMenu'), true)}
      <h3>Race cheats <small class="muted">(toggle; they apply to every race, career or quick)</small></h3>
      <div class="plans">${Object.entries(D.CHEATS).map(([k, d]) => tog(k, d)).join('')}</div>
      <h3>Rhythm assists <small class="muted">(not cheats: the coach won't mention them)</small></h3>
      <div class="plans">${Object.entries(D.ASSISTS).map(([k, d]) => tog(k, d)).join('')}</div>
      ${inCareer ? `<h3>Career toggles <small class="muted">(stay on for this career until you switch them off)</small></h3>
        <div class="plans">${Object.entries(D.CAREER_TOGGLES).map(([k, d]) => ctog(k, d)).join('')}</div>
        <h3>Career boosts <small class="muted">(one-shot)</small></h3>
        <div class="patterns">${cc.map(([k, n]) => `<button class="btn tiny" data-act="careerCheat" data-k="${k}">${n}</button>`).join('')}</div>` : '<p class="muted">Career cheats (money, reputation, stats...) are available from the stable hub during a career.</p>'}
      <p class="muted">Races ridden with cheats on are marked on the results screen.</p>
      <div class="center"><button class="btn" data-act="closeModal">Done</button></div>`, 'wide');
  }

  // ------------------------------------------------------------ quick race
  function quickRace() {
    const silks = { c1: '#d02030', c2: '#f0f0f0', pattern: 'stripes' };
    quick = { silks, horses: [60, 62, 61].map((q, i) => C.makeHorse(q, { profile: ['sprinter', 'middle', 'stayer'][i], age: 4, potGap: 0 })), pick: 0, type: 'mile', difficulty: (S && S.difficulty) || localStorage.getItem('pixelDerby_qdiff') || 'normal' };
    renderQuick();
  }
  const QTYPES = { sprint: { n: 'Sprint · 1200m dirt', dist: 1200, surface: 'dirt' }, mile: { n: 'Mile · 1600m turf', dist: 1600, surface: 'turf' }, derby: { n: 'Derby · 2400m turf', dist: 2400, surface: 'turf' }, hurdle: { n: 'Hurdle · 2400m', dist: 2400, surface: 'turf', hurdles: true } };
  function renderQuick() {
    show(`<div class="page">
      <h1>Quick Race</h1>
      <div class="grid2">
        <div class="card"><div class="lbl">Pick a horse</div>
          <div class="starters">${quick.horses.map((h, i) => `<div class="starter ${quick.pick === i ? 'on' : ''}" data-act="qPick" data-i="${i}"><img class="px" src="${horseImg(h, quick.silks, 2)}"><div><b>${esc(h.name)}</b><br><small>${distLabel(h.optDist)} ${h.optDist}m · rating ${C.rating(h)} · hurdle ${C.rating(h, true)}</small></div></div>`).join('')}</div>
        </div>
        <div class="card"><div class="lbl">Race type</div>
          <div class="patterns">${Object.entries(QTYPES).map(([k, t]) => `<button class="btn ${quick.type === k ? 'on' : ''}" data-act="qType" data-t="${k}">${t.n}</button>`).join('')}</div>
          <div class="lbl">Difficulty</div>
          ${diffPicker(quick.difficulty, 'qDiff')}
          ${coachBox({ text: 'A practice race. Nothing is at stake, so you have no excuse for being bad.', pose: 'clipboard', expr: 'scowl' }, true)}
        </div>
      </div>
      <div class="center gap"><button class="btn ghost" data-act="title">Back</button><button class="btn" data-act="cheatMenu">Cheats</button><button class="btn big" data-act="qGo">Go to the Gate</button></div></div>`);
  }
  function quickGo() {
    const t = QTYPES[quick.type], h = quick.horses[quick.pick];
    h.fatigue = 0;
    const runners = [];
    for (let i = 0; i < 7; i++) {
      const st = D.RIVAL_STABLES[i];
      const dq = D.diff(quick.difficulty);
      const ai = C.makeHorse(Data.rand(56, 64) + dq.field, { age: 4, potGap: 0 });
      if (t.hurdles) ai.stats.jumping = Math.max(ai.stats.jumping, 55);
      runners.push({ horse: ai, silks: st.silks, jockeySkill: Data.rand(0.45, 0.7) * dq.aiSkill, stableName: st.name });
    }
    runners.splice(Data.randi(0, 7), 0, { horse: h, silks: quick.silks, isPlayer: true, jockeyLevel: 3, stableName: 'You' });
    const cfg = { name: 'Practice ' + t.n.split(' ·')[0], grade: 'C1', gradeName: 'Exhibition', dist: t.dist, surface: t.surface, going: 'Good', hurdles: !!t.hurdles, purse: 0, track: 'Practice Oval', runners, difficulty: quick.difficulty };
    startRace(cfg, res => results(res, cfg, null, () => renderQuick()));
  }

  // ============================================================ ACTIONS
  const actions = {
    title, howto, quickRace, newCareer,
    noop() { },
    closeModal,
    mute(el) { Sfx.toggleMute(); el.textContent = Sfx.isMuted() ? 'Sound: OFF' : 'Sound: ON'; },
    continue() { S = C.load(); if (!S) return title(); tab = 'stable'; hub(); },
    ncColor(el) { grabNC(); nc.silks[el.dataset.k] = el.dataset.c; renderNC(); },
    ncPattern(el) { grabNC(); nc.silks.pattern = el.dataset.p; renderNC(); },
    ncPick(el) { grabNC(); nc.pick = +el.dataset.i; renderNC(); },
    ncReroll() { grabNC(); nc.starters = C.starterChoices(); renderNC(); },
    ncStart() {
      grabNC();
      if (C.hasSave() && !confirm('Starting a new career will overwrite your existing save. Continue?')) return;
      S = C.newCareer({ stableName: nc.stableName, jockeyName: nc.jockeyName, silks: { ...nc.silks }, starter: nc.starters[nc.pick], difficulty: nc.difficulty });
      tab = 'stable'; persist(); hub();
      setTimeout(() => modal(`
        ${coachBox({ text: `Welcome to ${S.stable.name}. I'm your coach. I've already filed a complaint about you. Train your horse, enter a maiden race, and please, PLEASE read the riding instructions.`, pose: 'crossed', expr: 'glare' })}
        <div class="center"><button class="btn" data-act="howto">Riding instructions</button> <button class="btn ghost" data-act="closeModal">I'll wing it</button></div>`), 50);
    },
    tab(el) { tab = el.dataset.t; closeModal(); hub(); },
    openHorse(el) { openHorse(el.dataset.id); },
    setPlan(el) {
      const h = S.horses.find(x => x.id === el.dataset.id);
      h.plan = el.dataset.p; persist(); Sfx.click(); hub(); openHorse(h.id);
    },
    sell(el) {
      const h = S.horses.find(x => x.id === el.dataset.id);
      if (!confirm(`Sell ${h.name}?`)) return;
      const v = C.sell(S, h.id); S.coach = D.coachLine('sell'); persist(); closeModal(); hub(); toast(`Sold for ${money(v)}`);
    },
    retire(el) {
      const h = S.horses.find(x => x.id === el.dataset.id);
      if (!confirm(`Retire ${h.name} to the breeding barn? They will never race again.`)) return;
      const err = C.retireToBreeding(S, h.id);
      if (err) return toast(err, true);
      persist(); closeModal(); hub();
    },
    rename(el) {
      const h = S.horses.find(x => x.id === el.dataset.id);
      const n = prompt('New name', h.name);
      if (n && n.trim()) { h.name = n.trim().slice(0, 28); persist(); hub(); openHorse(h.id); }
    },
    enter(el) {
      const sel = document.getElementById('sel_' + el.dataset.r);
      const hid = sel && sel.value;
      const race = S.calendar[S.week - 1].find(r => r.id === el.dataset.r);
      const horse = S.horses.find(h => h.id === hid);
      if (!horse) return toast('Pick a horse', true);
      const rid = document.getElementById('rid_' + el.dataset.r);
      const err = C.enter(S, race.id, horse.id, rid ? rid.value : 'player');
      if (err) return toast(err, true);
      persist(); Sfx.click(); hub(); toast(`${horse.name} entered in ${C.the(race.name)}`);
    },
    scratch(el) { S.entries = S.entries.filter(e => e.horseId !== el.dataset.h); persist(); hub(); },
    setRider(el) { const err = C.setRider(S, el.dataset.h, el.value); if (err) toast(err, true); persist(); hub(); },
    setRegular(el) { const err = C.setRegular(S, el.dataset.h, el.value); if (err) toast(err, true); else toast(el.value ? 'Regular jockey set' : 'Regular jockey cleared'); persist(); hub(); openHorse(el.dataset.h); },
    pickHorse(el) {
      const h = S.horses.find(x => x.id === el.value), reg = C.regularRider(S, h);
      const rid = document.getElementById('rid_' + el.dataset.r);
      if (rid && reg && C.availableRiders(S, el.dataset.r, h.id).includes(reg)) rid.value = reg;
    },
    togglePlayerRest() {
      const r = C.setPlayerRest(S, !S.playerRest);
      if (S.playerRest) { S.coach = D.coachLine('resting'); toast(`You are resting.${r.moved ? ` ${r.moved} ride(s) handed to jockeys.` : ''}${r.scratched ? ` ${r.scratched} entry(ies) scratched: no free jockey.` : ''}`); }
      else toast('You are back in the saddle');
      persist(); Sfx.click(); hub();
    },
    toggleManaged(el) { const h = S.horses.find(x => x.id === el.dataset.id); h.managed = !h.managed; persist(); hub(); openHorse(h.id); },
    hireJockey(el) { const err = C.hireJockey(S, el.dataset.id); if (err) return toast(err, true); persist(); hub(); toast('Jockey signed'); },
    releaseJockey(el) { if (!confirm('Release this jockey? Their rides this week are cancelled.')) return; C.releaseJockey(S, el.dataset.id); persist(); hub(); },
    hireManager(el) {
      if (S.manager && !confirm(`Replace ${S.manager.name}?`)) return;
      const err = C.hireManager(S, el.dataset.t); if (err) return toast(err, true);
      const p = C.managerPlan(S); S.coach = { text: "A manager? So now someone ELSE can make your decisions. Finally, some competence.", pose: 'crossed', expr: 'smirk' };
      persist(); hub(); toast(`Manager hired. ${p.entered} entries planned for this week.`);
    },
    fireManager() { if (!confirm('Let your manager go?')) return; C.fireManager(S); persist(); hub(); },
    setAuto(el) {
      const k = el.dataset.k; let v = el.dataset.v;
      if (v === 'true' || v === 'false') v = v === 'true';
      S.auto[k] = v; persist(); hub();
    },
    planNow() { const p = C.managerPlan(S); persist(); hub(); toast(`${S.manager.name} planned ${p.entered} entr${p.entered === 1 ? 'y' : 'ies'}.`); },
    raceDay,
    advance() {
      if (!S.horses.length && !S.market.length) { }
      finishWeek();
    },
    resultsNext() { if (resultsNext) { const f = resultsNext; resultsNext = null; f(); } },
    buy(el) {
      const err = C.buy(S, el.dataset.id);
      if (err) return toast(err, true);
      S.coach = D.coachLine('buy'); persist(); hub(); toast('Welcome to the stable!');
    },
    upgrade(el) { if (C.upgrade(S, el.dataset.k)) { persist(); hub(); toast('Upgraded!'); } },
    breed() {
      const err = C.breed(S, $('#brMare').value, $('#brSire').value);
      if (err) return toast(err, true);
      persist(); hub(); toast('Covering arranged. Foal due next season.');
    },
    release(el) { if (confirm('Pension this horse off permanently?')) { C.releaseBreeder(S, el.dataset.id); persist(); hub(); } },
    saveQuit() { persist(); title(); toast('Saved'); },
    qPick(el) { quick.pick = +el.dataset.i; renderQuick(); },
    qType(el) { quick.type = el.dataset.t; renderQuick(); },
    qGo: quickGo,
    cheatMenu() { renderCheats(); },
    toggleCheat(el) { const k = el.dataset.k; D.setCheat(k, !D.cheats()[k]); Sfx.click(); if (S && document.querySelector('.hub')) hub(); renderCheats(); },
    toggleCareerCheat(el) {
      if (!S) return;
      const k = el.dataset.k;
      S.ccheats = S.ccheats || {};
      S.ccheats[k] = !S.ccheats[k];
      if (S.ccheats[k]) { S.careerCheats = (S.careerCheats || 0) + 1; S.coach = D.coachLine('cheatMenu'); }
      persist(); Sfx.click(); hub(); renderCheats();
    },
    careerCheat(el) {
      if (!S) return;
      const k = el.dataset.k;
      if (k === 'money') { S.money += 100000; toast('+$100,000. Mysteriously.'); }
      else if (k === 'rep') { S.rep = Math.min(100, S.rep + 20); toast('+20 reputation'); }
      else if (k === 'heal') { for (const h of S.horses) { h.fatigue = 0; h.injury = 0; h.form = Math.max(h.form, 3); } toast('All horses fresh, healed and in form'); }
      else if (k === 'maxStats') { for (const h of S.horses) { for (const st of C.STATS) h.stats[st] = h.pot[st]; h.peak = Math.max(h.peak, C.rating(h)); } toast('Every horse is at full potential'); }
      else if (k === 'potential') { for (const h of S.horses) for (const st of C.STATS) h.pot[st] = Math.min(99, h.pot[st] + 10); toast('+10 potential for every horse'); }
      else if (k === 'jockey') { S.jockey.level = Math.min(25, S.jockey.level + 5); toast('Jockey +5 levels'); }
      else if (k === 'facilities') { for (const f in S.facilities) S.facilities[f] = 5; toast('All facilities maxed'); }
      else if (k === 'market') { C.refreshMarket(S); toast('Market refreshed'); }
      else if (k === 'million') { S.money += 1000000; toast('+$1,000,000. Nobody asks questions.'); }
      else if (k === 'maxRep') { S.rep = 100; toast('Reputation maxed'); }
      else if (k === 'clearDebt') { S.money = Math.max(S.money, 0); S.weeksBroke = 0; toast('Debt cleared'); }
      else if (k === 'maxJockey') { S.jockey.level = 25; S.jockey.xp = 0; toast('Jockey level 25'); }
      else if (k === 'maxHired') { if (!S.jockeys.length) return toast('Hire a jockey first', true); for (const j of S.jockeys) j.skill = 0.95; toast('All hired jockeys at max skill'); }
      else if (k === 'eliteManager') { const m = S.managerMarket.find(x => x.tier === 'elite') || D.MANAGER_TIERS.find(x => x.tier === 'elite'); S.manager = { ...m, name: m.name || D.personName() }; if (S.auto.scope === 'off') S.auto.scope = 'all'; toast(`${S.manager.name} hired for free`); }
      else if (k === 'staffMarket') { C.refreshStaffMarket(S); toast('Jockey market refreshed'); }
      else if (k === 'youth') { for (const h of S.horses) h.age = 3; toast('Every horse is 3 again'); }
      else if (k === 'perfectForm') { for (const h of S.horses) h.form = 5; toast('All horses in peak form'); }
      else if (k === 'fillStable') { let n = 0; while (S.market.length && S.horses.length < C.capacity(S)) { const h = S.market[0]; h.price = 0; C.buy(S, h.id); n++; } C.refreshMarket(S); toast(n ? `Added ${n} horse(s)` : 'Stable is already full', !n); }
      S.careerCheats = (S.careerCheats || 0) + 1;
      S.coach = D.coachLine('cheatMenu');
      persist(); Sfx.click(); hub(); renderCheats();
    },
    qDiff(el) { quick.difficulty = el.dataset.d; localStorage.setItem('pixelDerby_qdiff', quick.difficulty); renderQuick(); },
    ncDiff(el) { grabNC(); nc.difficulty = el.dataset.d; renderNC(); },
    diffMenu() {
      modal(`<h2>Difficulty</h2>
        <p class="muted">Changes apply from your next race. Starting money is not changed.</p>
        ${diffPicker(S.difficulty || 'normal', 'setDiff')}
        <div class="center"><button class="btn" data-act="closeModal">Close</button></div>`);
    },
    setDiff(el) {
      S.difficulty = el.dataset.d; persist();
      S.coach = { text: el.dataset.d === 'casual' || el.dataset.d === 'easy' ? 'Lowering the difficulty? Bold move. Cowardly, but bold.' : el.dataset.d === 'hard' ? "Hard mode? Adorable. I'll be taking notes on your suffering." : 'Normal. How fitting.', pose: 'crossed', expr: 'eyeroll' };
      closeModal(); hub(); toast('Difficulty: ' + D.diff(S.difficulty).name);
    },
  };

  function init() {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const a = actions[el.dataset.act];
      if (a) { Sfx.resume(); e.preventDefault(); a(el); }
    });
    document.addEventListener('change', e => {
      const el = e.target.closest('[data-change]');
      if (el && actions[el.dataset.change]) actions[el.dataset.change](el);
    });
    document.addEventListener('keydown', e => {
      if (e.code === 'Escape' && $('#modal')) closeModal();
    });
    title();
  }

  return { init, title, hub };
})();
