'use strict';
const Career = (() => {
  const D = Data;
  const { rand, randi, pick, clamp, uid } = D;
  const STATS = ['speed', 'stamina', 'accel', 'agility', 'jumping', 'temperament'];
  const SAVE_KEY = 'pixelDerby_save_v1';
  const the = n => (/^the /i.test(n) ? n : 'the ' + n);

  // ---------------------------------------------------------------- horses
  const PROFILES = [
    { id: 'sprinter', dist: [1000, 1400], b: { speed: 6, accel: 7, stamina: -10, agility: 2 } },
    { id: 'miler', dist: [1400, 1800], b: { speed: 4, accel: 3, stamina: -3, agility: 3 } },
    { id: 'middle', dist: [1800, 2400], b: { speed: 1, stamina: 4, accel: 0 } },
    { id: 'stayer', dist: [2400, 3200], b: { speed: -3, stamina: 10, accel: -4, temperament: 3 } },
  ];

  function flatRating(s) { return s.speed * 0.32 + s.stamina * 0.22 + s.accel * 0.2 + s.agility * 0.12 + s.temperament * 0.14; }
  function rating(h, hurdle = false) {
    const f = flatRating(h.stats);
    return Math.round(hurdle ? f * 0.7 + h.stats.jumping * 0.3 : f);
  }
  function potRating(h, hurdle = false) {
    const f = flatRating(h.pot);
    return Math.round(hurdle ? f * 0.7 + h.pot.jumping * 0.3 : f);
  }

  function makeHorse(q, o = {}) {
    const prof = o.profile ? PROFILES.find(p => p.id === o.profile) : pick(PROFILES);
    const age = o.age != null ? o.age : randi(2, 5);
    const sex = o.sex || pick(['colt', 'colt', 'filly', 'filly', 'gelding']);
    const h = {
      id: uid(), name: o.name || D.horseName(), sex, age,
      coat: pick(Sprites.COAT_KEYS), socks: Math.random() < 0.4, blaze: Math.random() < 0.45,
      stats: {}, pot: {}, optDist: randi(prof.dist[0] / 100, prof.dist[1] / 100) * 100, profile: prof.id,
      surface: Math.random() < 0.6 ? 'turf' : 'dirt', traits: [], style: pick(['front', 'stalk', 'stalk', 'closer']),
      fatigue: 0, form: 0, injury: 0, plan: 'rest', peak: 0,
      record: { starts: 0, wins: 0, places: 0, earnings: 0, g1: 0 },
      owner: o.owner || 'ai', stableId: o.stableId || null, sire: o.sire || null, dam: o.dam || null, log: [],
    };
    const spread = o.spread != null ? o.spread : 7;
    for (const k of STATS) {
      const b = (prof.b[k] || 0) + rand(-spread, spread);
      h.stats[k] = q + b + (k === 'jumping' ? rand(-10, 6) : 0);
    }
    // normalise to target rating
    const shift = q - flatRating(h.stats);
    for (const k of STATS) h.stats[k] = clamp(Math.round(h.stats[k] + shift), 5, 99);
    const ageGap = age <= 2 ? 1 : age <= 3 ? 0.75 : age <= 4 ? 0.5 : age <= 5 ? 0.25 : 0.05;
    const gap = o.potGap != null ? o.potGap : rand(6, 30);
    for (const k of STATS) h.pot[k] = clamp(Math.round(h.stats[k] + gap * ageGap * rand(0.6, 1.4) + (k === 'jumping' ? rand(-5, 10) : 0)), h.stats[k], 99);
    const nt = o.traits != null ? o.traits : (Math.random() < 0.55 ? 1 : 0) + (Math.random() < 0.18 ? 1 : 0);
    while (h.traits.length < nt) { const t = pick(D.TRAIT_KEYS); if (!h.traits.includes(t)) h.traits.push(t); }
    if (h.traits.includes('frontRunner')) h.style = 'front';
    if (h.traits.includes('lateKick') && Math.random() < 0.6) h.style = 'closer';
    h.peak = rating(h);
    return h;
  }

  function sexLabel(h) {
    if (h.sex === 'gelding') return 'Gelding';
    if (h.sex === 'colt') return h.age >= 5 ? 'Stallion' : 'Colt';
    return h.age >= 5 ? 'Mare' : 'Filly';
  }

  function value(h) {
    const r = Math.max(rating(h), rating(h, true) - 3);
    const p = potRating(h);
    const ageF = h.age <= 4 ? 1 : h.age === 5 ? 0.85 : h.age === 6 ? 0.65 : 0.4;
    let v = 1500 * Math.pow(1.065, r) * Math.pow(1.035, Math.max(0, p - r)) * ageF * (1 + h.record.wins * 0.05);
    if (h.injury > 0) v *= 0.7;
    return Math.round(v / 100) * 100;
  }

  function horseSprite(h, silks) {
    return Sprites.horse({ coat: h.coat, socks: h.socks, blaze: h.blaze, silks });
  }

  // ---------------------------------------------------------------- calendar
  function makeRace(year, week, grade, o = {}) {
    const G = D.GRADES[grade];
    const hurdles = o.hurdles != null ? o.hurdles : Math.random() < 0.18;
    const dist = o.dist || (hurdles ? pick([2000, 2400, 2800, 3200]) : pick(D.DISTANCES));
    const surface = o.surface || (hurdles ? 'turf' : Math.random() < 0.6 ? 'turf' : 'dirt');
    let going = pick(D.GOINGS);
    if (surface === 'dirt') going = pick(['Fast', 'Fast', 'Good', 'Sloppy']);
    const track = pick(D.TRACKS);
    const name = o.name || `${track} ${hurdles ? 'Hurdle' : G.name === 'Maiden' ? 'Maiden Stakes' : 'Handicap'}`;
    const purse = Math.round(G.purse * (o.feature ? 1.25 : rand(0.85, 1.1)) * (hurdles && !o.feature ? 0.9 : 1) / 100) * 100;
    return {
      id: uid(), year, week, grade, name, dist, surface, going, hurdles, purse, fee: G.fee, track,
      feature: !!o.feature, crown: o.crown || 0, fieldSize: randi(G.field[0], G.field[1]),
    };
  }

  function generateCalendar(year) {
    const cal = [];
    for (let w = 1; w <= D.WEEKS_PER_YEAR; w++) {
      const list = [];
      list.push(makeRace(year, w, pick(['MDN', 'MDN', 'C4'])));
      list.push(makeRace(year, w, pick(['C4', 'C3', 'C3'])));
      list.push(makeRace(year, w, pick(['C3', 'C2', 'C2', 'C1'])));
      if (w % 2 === 0) list.push(makeRace(year, w, pick(['C2', 'C1', 'C1', 'L'])));
      if (w % 3 === 1) list.push(makeRace(year, w, pick(['C4', 'C3', 'C2']), { hurdles: true }));
      for (const f of D.FEATURES.filter(f => f.week === w))
        list.push(makeRace(year, w, f.grade, { name: f.name, dist: f.dist, surface: f.surface, hurdles: !!f.hurdles, feature: true, crown: f.crown }));
      cal.push(list);
    }
    return cal;
  }

  // ---------------------------------------------------------------- new career
  function newCareer(o) {
    const s = {
      v: 1, stable: { name: o.stableName, silks: o.silks }, jockey: { name: o.jockeyName, level: 1, xp: 0 },
      money: D.diff(o.difficulty).money, difficulty: o.difficulty || 'normal', rep: 0, year: 1, week: 1,
      horses: [], breeders: [], foals: [],
      facilities: { training: 1, vet: 1, stables: 1, scouting: 1, breeding: 1 },
      market: [], entries: [], calendar: generateCalendar(1),
      ai: { stables: [], horses: [] },
      season: { earnings: 0, wins: 0, starts: 0, places: 0, crown: {} },
      seasons: [], history: [], trophies: [], news: [],
      totals: { wins: 0, starts: 0, earnings: 0, g1: 0, perfects: 0 },
      weeksBroke: 0, gameOver: false, coach: Data.coachLine('hub'),
      jockeys: [], jockeyMarket: [], managerMarket: [], manager: null, auto: { ...D.AUTO_DEFAULT },
    };
    const starter = o.starter;
    starter.owner = 'player';
    s.horses.push(starter);
    // AI world
    D.RIVAL_STABLES.forEach((st, i) => {
      const id = 'ai' + i;
      s.ai.stables.push({ id, name: st.name, silks: st.silks, prestige: st.prestige, earnings: 0, wins: 0, jockey: D.personName(), skill: 0.35 + st.prestige * 0.5 });
      for (let k = 0; k < 11; k++) {
        const q = clamp(22 + st.prestige * 58 + rand(-16, 10), 20, 94);
        s.ai.horses.push(makeHorse(q, { owner: 'ai', stableId: id, age: randi(2, 7) }));
      }
    });
    refreshMarket(s); refreshStaffMarket(s);
    addNews(s, `${s.stable.name} opens its doors. ${D.COACH_NAME} has been hired. She is already disappointed.`);
    return s;
  }

  function starterChoices() {
    return [
      makeHorse(33, { profile: 'sprinter', age: 2, potGap: 34, sex: 'colt', traits: 1, owner: 'player' }),
      makeHorse(33, { profile: 'middle', age: 2, potGap: 34, sex: 'filly', traits: 1, owner: 'player' }),
      makeHorse(32, { profile: 'stayer', age: 3, potGap: 30, sex: 'gelding', traits: 1, owner: 'player' }),
    ].map((h, i) => { if (i === 2) { h.stats.jumping = clamp(h.stats.jumping + 12, 5, 99); h.pot.jumping = clamp(h.pot.jumping + 14, 5, 99); if (!h.traits.includes('natJumper')) h.traits = ['natJumper']; } return h; });
  }

  // ---------------------------------------------------------------- persistence
  function save(s) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); return true; } catch (e) { return false; } }
  function load() {
    try {
      const t = localStorage.getItem(SAVE_KEY);
      if (!t) return null;
      const s = JSON.parse(t);
      if (!s.entries) s.entries = s.entry ? [s.entry] : [];
      delete s.entry;
      for (const e of s.entries) if (!e.rider) e.rider = 'player';
      if (!s.jockeys) s.jockeys = [];
      if (!s.jockeyMarket || !s.managerMarket) refreshStaffMarket(s);
      if (s.manager === undefined) s.manager = null;
      s.auto = { ...D.AUTO_DEFAULT, ...(s.auto || {}) };
      return s;
    } catch (e) { return null; }
  }
  function hasSave() { return !!localStorage.getItem(SAVE_KEY); }
  function wipe() { localStorage.removeItem(SAVE_KEY); }

  function addNews(s, text) { s.news.unshift({ y: s.year, w: s.week, text }); if (s.news.length > 60) s.news.length = 60; }

  // ---------------------------------------------------------------- facilities / capacity
  /** Career cheat toggle helpers. */
  const cc = (s, k) => !!(s.ccheats && s.ccheats[k]);
  const entryFee = (s, r) => cc(s, 'freeEntries') ? 0 : r.fee;
  const buyPrice = (s, h) => cc(s, 'freeHorses') ? 0 : h.price;
  const signFee = (s, wage, mult) => cc(s, 'freeStaff') ? 0 : wage * mult;
  const studFee = (s, o) => cc(s, 'freeStuds') ? 0 : o.fee;
  const capacity = s => 2 + s.facilities.stables;
  const breedCapacity = s => 1 + s.facilities.breeding;
  function upgradeCost(s, k) { const l = s.facilities[k]; return l >= 5 ? null : cc(s, 'freeUpgrades') ? 0 : D.FAC_COST[l]; }
  function upgrade(s, k) {
    const c = upgradeCost(s, k);
    if (c == null || s.money < c) return false;
    s.money -= c; s.facilities[k]++;
    addNews(s, `${D.FACILITIES[k].name} upgraded to level ${s.facilities[k]}.`);
    return true;
  }

  // ---------------------------------------------------------------- market
  function refreshMarket(s) {
    const n = 3 + s.facilities.scouting;
    s.market = [];
    for (let i = 0; i < n; i++) {
      const q = clamp(rand(22, 36) + s.facilities.scouting * 4 + s.rep * 0.4 + rand(-4, 8), 20, 90);
      const h = makeHorse(q, { owner: 'market', age: randi(2, 5) });
      const err = (5 - s.facilities.scouting) * 5 + 2;
      const p = potRating(h);
      h.potRead = [clamp(p - randi(0, err), 1, 99), clamp(p + randi(0, err), 1, 99)];
      h.price = Math.round(value(h) * rand(0.92, 1.12) / 100) * 100;
      s.market.push(h);
    }
    s.marketWeek = s.week; s.marketStamp = absWeek(s);
  }
  function buy(s, id) {
    const i = s.market.findIndex(h => h.id === id);
    if (i < 0) return 'Not found';
    const h = s.market[i];
    if (s.horses.length >= capacity(s)) return 'Stable is full. Upgrade the Stable Barn or sell a horse.';
    const price = buyPrice(s, h);
    if (s.money < price) return 'Not enough money.';
    s.money -= price; h.owner = 'player'; delete h.potRead; h.plan = 'rest';
    s.horses.push(h); s.market.splice(i, 1);
    addNews(s, `Purchased ${h.name} for $${price.toLocaleString()}.`);
    return null;
  }
  function sell(s, id) {
    const i = s.horses.findIndex(h => h.id === id);
    if (i < 0) return;
    const h = s.horses[i];
    const v = Math.round(value(h) * 0.75);
    s.money += v; s.horses.splice(i, 1);
    s.entries = s.entries.filter(e => e.horseId !== id);
    addNews(s, `Sold ${h.name} for $${v.toLocaleString()}.`);
    return v;
  }
  function retireToBreeding(s, id) {
    const i = s.horses.findIndex(h => h.id === id);
    const h = s.horses[i];
    if (!h) return 'Not found';
    if (h.sex === 'gelding') return 'Geldings cannot breed.';
    if (s.breeders.length >= breedCapacity(s)) return 'Breeding barn is full. Upgrade it first.';
    s.horses.splice(i, 1); s.breeders.push(h);
    s.entries = s.entries.filter(e => e.horseId !== id);
    addNews(s, `${h.name} retired to the breeding barn.`);
    return null;
  }
  function releaseBreeder(s, id) {
    const i = s.breeders.findIndex(h => h.id === id);
    if (i >= 0) { addNews(s, `${s.breeders[i].name} retired to a quiet pasture.`); s.breeders.splice(i, 1); }
  }

  function breedOptions(s) {
    const own = s.breeders.filter(h => h.sex !== 'filly').map(h => ({ id: h.id, name: h.name + ' (own)', fee: 0, q: h.peak }));
    return own.concat(D.STUDS.map((st, i) => ({ id: 'stud' + i, name: st.name, fee: st.fee, q: st.q })));
  }
  function breed(s, mareId, sireId) {
    const mare = s.breeders.find(h => h.id === mareId);
    if (!mare || mare.sex !== 'filly') return 'Choose a mare.';
    if (mare.bredYear === s.year) return 'This mare has already been bred this year.';
    const sire = breedOptions(s).find(o => o.id === sireId);
    if (!sire) return 'Choose a sire.';
    const sf = studFee(s, sire);
    if (s.money < sf) return 'Not enough money for the stud fee.';
    s.money -= sf; mare.bredYear = s.year;
    s.foals.push({ dam: mare.name, damPeak: mare.peak, damTraits: mare.traits.slice(), damProfile: mare.profile, sire: sire.name.replace(' (own)', ''), sireQ: sire.q, due: s.year + 1 });
    addNews(s, `${mare.name} has been covered by ${sire.name.replace(' (own)', '')}. Foal due next season.`);
    return null;
  }
  function birthFoal(s, f) {
    const q = (f.damPeak + f.sireQ) / 2 + s.facilities.breeding * 1.5 + rand(-6, 8);
    const potQ = clamp(q, 20, 99);
    const h = makeHorse(potQ * rand(0.42, 0.52), { age: 2, owner: 'player', potGap: 0, profile: Math.random() < 0.5 ? f.damProfile : null, traits: 0 });
    // set potential around parents' quality
    const shift = potQ - flatRating(h.stats);
    for (const k of STATS) h.pot[k] = clamp(Math.round(h.stats[k] + shift + rand(-4, 4)), h.stats[k], 99);
    for (const t of f.damTraits) if (Math.random() < 0.4 && !h.traits.includes(t)) h.traits.push(t);
    if (Math.random() < 0.35) { const t = pick(D.TRAIT_KEYS); if (!h.traits.includes(t)) h.traits.push(t); }
    h.sire = f.sire; h.dam = f.dam; h.homebred = true;
    s.horses.push(h);
    addNews(s, `A foal is born! ${h.name} (by ${f.sire} out of ${f.dam}) joins the stable.`);
    return h;
  }

  // ---------------------------------------------------------------- eligibility & fields
  function hasStandingsInvite(s) {
    const tbl = standings(s);
    const idx = tbl.findIndex(r => r.player);
    return idx >= 0 && idx < 3;
  }
  function eligibility(s, h, race) {
    const G = D.GRADES[race.grade];
    if (h.injury > 0) return { ok: false, why: `Injured (${h.injury} wk)` };
    if (h.age < 2) return { ok: false, why: 'Too young' };
    if (h.fatigue >= 85) return { ok: false, why: 'Too tired' };
    if (s.entries.some(e => e.horseId === h.id && e.raceId !== race.id)) return { ok: false, why: 'Entered elsewhere' };
    if (s.entries.filter(e => e.raceId === race.id && e.horseId !== h.id).length >= D.MAX_OWN_PER_RACE) return { ok: false, why: `Already ${D.MAX_OWN_PER_RACE} of yours` };
    if (G.maiden && h.record.wins > 0) return { ok: false, why: 'Maidens only' };
    const r = rating(h, race.hurdles);
    if (cc(s, 'allRaces')) return s.money < entryFee(s, race) ? { ok: false, why: 'Cannot afford fee' } : { ok: true };
    if (G.maxRating && r > G.maxRating) return { ok: false, why: `Rating > ${G.maxRating}` };
    if (race.grade === 'CROWN') {
      if (s.rep < G.rep && !hasStandingsInvite(s)) return { ok: false, why: `Rep ${G.rep} or top-3 stable` };
    } else if (s.rep < G.rep) return { ok: false, why: `Needs rep ${G.rep}` };
    if (s.money < entryFee(s, race)) return { ok: false, why: 'Cannot afford fee' };
    return { ok: true };
  }

  function stableById(s, id) { return s.ai.stables.find(x => x.id === id); }

  function buildField(s, race, exclude = new Set(), ownCount = 1) {
    const G = D.GRADES[race.grade];
    const sh = D.diff(s.difficulty).field;
    const lo = G.band[0] + sh, hi = G.band[1] + sh;
    let cands = s.ai.horses.filter(h => !exclude.has(h.id) && h.injury <= 0 && h.age >= 2 && !h.ranWeek);
    if (G.maiden) cands = cands.filter(h => h.record.wins === 0 || rating(h) < lo + 8);
    cands = cands.map(h => ({ h, r: rating(h, race.hurdles) })).filter(c => c.r >= lo - 6 && c.r <= hi + 3);
    cands.sort(() => Math.random() - 0.5);
    const n = Math.max(2, race.fieldSize - ownCount);
    const field = cands.slice(0, n).map(c => c.h);
    while (field.length < n) {
      const st = pick(s.ai.stables);
      const h = makeHorse(rand(lo, hi), { owner: 'ai', stableId: st.id, age: randi(2, 6) });
      h.filler = true;
      if (race.hurdles) h.stats.jumping = clamp(h.stats.jumping + 10, 5, 99);
      field.push(h);
    }
    return field;
  }

  function aiRunnerCfg(s, h, race) {
    const st = stableById(s, h.stableId) || { name: 'Independent', silks: { c1: '#888', c2: '#fff', pattern: 'solid' }, skill: 0.5 };
    const skill = clamp((D.GRADE_SKILL[race.grade] * 0.6 + st.skill * 0.4 + rand(-0.08, 0.08)) * D.diff(s.difficulty).aiSkill, 0.1, 0.97);
    return { horse: h, silks: st.silks, jockeySkill: skill, stableName: st.name, isPlayer: false };
  }

  // ---------------------------------------------------------------- riders
  const playerSimSkill = s => clamp(0.45 + s.jockey.level * 0.02, 0, 0.9);
  function riderInfo(s, rider) {
    if (rider === 'player') return { name: s.jockey.name + ' (you)', skill: playerSimSkill(s) };
    const j = s.jockeys.find(x => x.id === rider);
    return j ? { name: j.name, skill: j.skill } : { name: 'Stable lad', skill: 0.3 };
  }
  const ridesThisWeek = (s, rider) => s.entries.filter(e => e.rider === rider).length;
  /** Riders free for a race: not already riding in it, and hired jockeys under their weekly ride limit. */
  function availableRiders(s, raceId, exceptHorseId = null) {
    const inRace = s.entries.filter(e => e.raceId === raceId && e.horseId !== exceptHorseId).map(e => e.rider);
    const out = [];
    if (!s.playerRest && !inRace.includes('player')) out.push('player');
    for (const j of s.jockeys) {
      const mine = s.entries.filter(e => e.rider === j.id && e.horseId !== exceptHorseId).length;
      if (!inRace.includes(j.id) && mine < D.JOCKEY_RIDES_PER_WEEK) out.push(j.id);
    }
    return out;
  }
  function enter(s, raceId, horseId, rider, auto = false) {
    const race = (s.calendar[s.week - 1] || []).find(r => r.id === raceId);
    const h = s.horses.find(x => x.id === horseId);
    if (!race || !h) return 'Not found';
    const el = eligibility(s, h, race);
    if (!el.ok) return el.why;
    if (!availableRiders(s, raceId, horseId).includes(rider)) return 'That rider is not available for this race';
    s.entries = s.entries.filter(e => e.horseId !== horseId);
    s.entries.push({ raceId, horseId, rider, auto });
    return null;
  }
  /** The horse's regular jockey ('player' or a hired jockey id), if still valid. */
  function regularRider(s, h) {
    if (!h || !h.jockey) return null;
    if (h.jockey === 'player') return 'player';
    return s.jockeys.some(j => j.id === h.jockey) ? h.jockey : null;
  }
  function setRegular(s, horseId, rider) {
    const h = s.horses.find(x => x.id === horseId);
    if (!h) return 'Not found';
    h.jockey = rider || null;
    const e = s.entries.find(x => x.horseId === horseId);
    if (e && rider && e.rider !== rider) {
      if (availableRiders(s, e.raceId, horseId).includes(rider)) { e.rider = rider; e.auto = false; }
      else return 'Regular jockey set, but they are not free for this week\'s race; the current rider keeps the ride.';
    }
    return null;
  }
  /** Rest your own rider: you take no rides. Your entries are handed to a free hired jockey, or scratched. */
  function setPlayerRest(s, on) {
    s.playerRest = !!on;
    const res = { moved: 0, scratched: 0 };
    if (!on) return res;
    for (const e of s.entries.filter(x => x.rider === 'player')) {
      const free = availableRiders(s, e.raceId, e.horseId).filter(x => x !== 'player')
        .sort((a, b) => s.jockeys.find(j => j.id === b).skill - s.jockeys.find(j => j.id === a).skill);
      if (free.length) { e.rider = free[0]; res.moved++; }
      else { s.entries = s.entries.filter(x => x !== e); res.scratched++; }
    }
    return res;
  }
  function setRider(s, horseId, rider) {
    const e = s.entries.find(x => x.horseId === horseId);
    if (!e) return 'No entry';
    if (!availableRiders(s, e.raceId, horseId).includes(rider)) return 'That rider is not available for this race';
    e.rider = rider; e.auto = false;
    return null;
  }

  /** Race config for one race and all of your entries in it. interactive: the player rides their own entry live. */
  function raceConfig(s, race, group, interactive = true) {
    const field = buildField(s, race, new Set(), group.length);
    const runners = field.map(h => aiRunnerCfg(s, h, race));
    group.forEach((e, i) => {
      const horse = s.horses.find(h => h.id === e.horseId);
      const ri = riderInfo(s, e.rider);
      const silks = i === 0 ? s.stable.silks : { ...s.stable.silks, cap: s.stable.silks.c1 !== s.stable.silks.c2 ? s.stable.silks.c1 : '#f0f0f0' };
      runners.splice(randi(0, runners.length), 0, {
        horse, silks, jockeySkill: ri.skill, stableName: s.stable.name, isPlayer: interactive && e.rider === 'player',
        owned: horse.id, rider: ri.name, jockeyLevel: s.jockey.level,
      });
    });
    return {
      name: race.name, grade: race.grade, gradeName: D.GRADES[race.grade].name, dist: race.dist, surface: race.surface,
      going: race.going, hurdles: race.hurdles, purse: race.purse, track: race.track, feature: race.feature, runners, difficulty: s.difficulty || 'normal',
    };
  }

  // ---------------------------------------------------------------- applying results
  const placeStr = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');

  /** Apply a finished race (played or simulated) for every one of your entries in it. */
  function applyResult(s, race, res, group) {
    const G = D.GRADES[race.grade];
    const n = res.order.length;
    const out = { prize: 0, repDelta: 0, xp: 0, fine: 0, levelUp: false, trophy: null, lines: [], horses: [] };
    // records for every runner in the race
    for (const r of res.order) {
      const h = r.horse;
      h.ranWeek = true;
      const ok = !r.dq && !r.dnf;
      const prize = ok ? Math.round(race.purse * (D.PURSE_SPLIT[r.place - 1] || 0)) : 0;
      h.record.starts++;
      if (r.place === 1 && ok) { h.record.wins++; if (race.grade === 'G1' || race.grade === 'CROWN') h.record.g1++; }
      if (r.place <= 3 && ok) h.record.places++;
      h.record.earnings += prize;
      if (!r.owned) {
        const st = stableById(s, h.stableId);
        if (st) { st.earnings += prize; if (r.place === 1) st.wins++; }
        h.form = clamp(h.form + (r.place === 1 ? 2 : r.place <= 3 ? 1 : -1), -5, 5);
      }
    }
    const winner = res.order[0];
    for (const e of group) {
      const row = res.order.find(r => r.owned === e.horseId);
      const horse = s.horses.find(h => h.id === e.horseId);
      if (!row || !horse) continue;
      const place = row.place, ok = !row.dq && !row.dnf;
      const prize = ok ? Math.round(race.purse * (D.PURSE_SPLIT[place - 1] || 0)) : 0;
      const ri = riderInfo(s, e.rider);
      const jk = e.rider !== 'player' ? s.jockeys.find(j => j.id === e.rider) : null;
      const cut = jk && !cc(s, 'freeStaff') ? Math.round(prize * 0.08) : 0;
      let fine = 0;
      const fee = entryFee(s, race);
      s.money -= fee;
      if (row.isPlayer) {
        if (row.dq) { fine = 2000 + fee; out.lines.push('DISQUALIFIED by the stewards (excessive whip).'); }
        else if (res.stats.whips > 7) { fine = 500 * (res.stats.whips - 7); out.lines.push(`Stewards fine for whip use: -$${fine.toLocaleString()}`); }
      }
      s.money += prize - fine - cut;
      out.prize += prize; out.fine += fine;
      out.lines.push(`${horse.name} · ${ri.name}: ${row.dq ? 'DQ' : row.dnf ? 'fell' : placeStr(place) + '/' + n}${prize ? ` · +$${prize.toLocaleString()}` : ''}${cut ? ` (jockey's 8%: -$${cut.toLocaleString()})` : ''}${fee ? ` · fee -$${fee.toLocaleString()}` : ''}`);
      // reputation
      let rep = 0;
      if (ok) {
        if (place === 1) rep = G.repWin; else if (place === 2) rep = G.repWin * 0.5; else if (place === 3) rep = G.repWin * 0.3;
        else if (place <= Math.ceil(n / 2)) rep = 0.4; else if (place === n) rep = -0.6;
      } else rep = -2;
      out.repDelta = Math.round((out.repDelta + rep) * 10) / 10;
      s.rep = clamp(Math.round((s.rep + rep) * 10) / 10, 0, 100);
      // horse effects
      horse.fatigue = clamp(horse.fatigue + 20 + race.dist / 220 + (race.hurdles ? 6 : 0), 0, 100);
      horse.form = clamp(horse.form + (place === 1 ? 2 : place <= 3 ? 1 : -1), -5, 5);
      const gainK = race.hurdles ? ['jumping', 'stamina'] : race.dist <= 1400 ? ['speed', 'accel'] : race.dist >= 2400 ? ['stamina', 'temperament'] : ['speed', 'agility'];
      for (const k of gainK) horse.stats[k] = Math.min(horse.pot[k], horse.stats[k] + rand(0.3, 1.2));
      horse.peak = Math.max(horse.peak, rating(horse));
      let inj = 0.015 + Math.max(0, horse.fatigue - 60) * 0.004;
      if (horse.traits.includes('fragile')) inj *= 2;
      if (row.fell) inj += 0.25;
      inj *= 1.25 - s.facilities.vet * 0.12;
      let injury = 0;
      if (cc(s, 'noFatigue')) horse.fatigue = 0;
      if (!cc(s, 'noInjuries') && Math.random() < inj) {
        injury = horse.injury = Math.max(1, randi(2, 6) - Math.floor(s.facilities.vet / 2));
        out.lines.push(`${horse.name} came back sore: out for ${horse.injury} week(s).`);
      }
      horse.log.unshift({ y: s.year, w: s.week, race: race.name, grade: race.grade, place, n, prize, dq: row.dq, dnf: row.dnf, rider: ri.name });
      if (horse.log.length > 30) horse.log.length = 30;
      // riders
      if (e.rider === 'player') {
        const xp = Math.round((15 + res.stats.perfects * 0.1 + (place === 1 ? 35 : place <= 3 ? 15 : 0) + G.repWin) * (row.isPlayer ? 1 : 0.5));
        out.xp += xp; s.jockey.xp += xp;
        while (s.jockey.xp >= s.jockey.level * 100 && s.jockey.level < 25) { s.jockey.xp -= s.jockey.level * 100; s.jockey.level++; out.levelUp = true; }
        if (row.isPlayer) s.totals.perfects += res.stats.perfects;
      } else if (jk) {
        jk.rides++; jk.earnings += cut;
        if (place === 1 && ok) jk.wins++;
        jk.skill = Math.min(0.97, jk.skill + 0.002 + (place === 1 ? 0.004 : 0));
      }
      // season & totals
      s.season.starts++; s.totals.starts++;
      s.season.earnings += prize; s.totals.earnings += prize;
      if (place === 1 && ok) {
        s.season.wins++; s.totals.wins++;
        if (race.grade === 'G1' || race.grade === 'CROWN') s.totals.g1++;
        if (race.feature) {
          out.trophy = { name: race.name, year: s.year, horse: horse.name, kind: race.grade === 'CROWN' ? 'crown' : race.grade === 'G1' ? 'gold' : race.grade === 'G2' ? 'silver' : 'bronze' };
          s.trophies.push(out.trophy);
        }
        if (race.crown) {
          const c = s.season.crown[horse.id] = s.season.crown[horse.id] || [];
          if (!c.includes(race.crown)) c.push(race.crown);
          if (c.length === 3) {
            s.trophies.push({ name: 'TRIPLE CROWN', year: s.year, horse: horse.name, kind: 'crown' });
            s.rep = clamp(s.rep + 15, 0, 100);
            out.lines.push('*** TRIPLE CROWN! *** History is made.');
            addNews(s, `${horse.name} completes the TRIPLE CROWN! The coach called it "adequate".`);
          }
        }
      }
      if (place <= 3 && ok) s.season.places++;
      s.history.unshift({ y: s.year, w: s.week, race: race.name, grade: race.grade, horse: horse.name, place, n, prize, rider: ri.name });
      if (s.history.length > 200) s.history.length = 200;
      addNews(s, row.dq ? `${horse.name} disqualified in ${the(race.name)}.` : place === 1 ? `${horse.name} (${ri.name}) wins ${the(race.name)}!` : `${horse.name} finishes ${placeStr(place)} in ${the(race.name)}; ${winner.horse.name} wins.`);
      out.horses.push({ horse: horse.name, rider: ri.name, place, n, prize, cut, dq: row.dq, dnf: row.dnf, injury, race: race.name, grade: race.grade });
    }
    if (out.levelUp) out.lines.push(`Jockey level up! Now level ${s.jockey.level}.`);
    race.done = true;
    return out;
  }

  // ---------------------------------------------------------------- staff
  const absWeek = s => (s.year - 1) * D.WEEKS_PER_YEAR + s.week;
  const jockeyWage = skill => Math.round((150 + skill * skill * 2600) / 10) * 10;
  function refreshStaffMarket(s) {
    s.jockeyMarket = [];
    for (let i = 0; i < 4; i++) {
      const skill = clamp(rand(0.28, 0.55) + s.rep * 0.004 + rand(0, 0.18), 0.2, 0.93);
      s.jockeyMarket.push({ id: uid(), name: D.personName(), skill, wage: jockeyWage(skill), age: randi(19, 38), rides: 0, wins: 0, earnings: 0 });
    }
    s.managerMarket = D.MANAGER_TIERS.map(t => ({ ...t, name: D.personName() }));
  }
  const wages = s => cc(s, 'freeStaff') ? 0 : s.jockeys.reduce((a, j) => a + j.wage, 0) + (s.manager ? s.manager.wage : 0);
  function hireJockey(s, id) {
    const j = s.jockeyMarket.find(x => x.id === id);
    if (!j) return 'Not found';
    if (s.jockeys.length >= D.JOCKEY_MAX) return `You can retain at most ${D.JOCKEY_MAX} jockeys.`;
    const fee = signFee(s, j.wage, 3);
    if (s.money < fee) return `Signing fee is $${fee.toLocaleString()}.`;
    s.money -= fee;
    s.jockeys.push(j); s.jockeyMarket = s.jockeyMarket.filter(x => x !== j);
    addNews(s, `${s.stable.name} signs jockey ${j.name}.`);
    return null;
  }
  function releaseJockey(s, id) {
    const j = s.jockeys.find(x => x.id === id);
    if (!j) return;
    s.jockeys = s.jockeys.filter(x => x !== j);
    s.entries = s.entries.filter(e => e.rider !== id);
    for (const h of s.horses) if (h.jockey === id) h.jockey = null;
    addNews(s, `Jockey ${j.name} has left the stable.`);
  }
  function hireManager(s, tier) {
    const m = s.managerMarket.find(x => x.tier === tier);
    if (!m) return 'Not found';
    const fee = signFee(s, m.wage, 4);
    if (s.money < fee) return `Signing fee is $${fee.toLocaleString()}.`;
    s.money -= fee;
    s.manager = { ...m };
    if (s.auto.scope === 'off') s.auto.scope = 'all';
    addNews(s, `${m.name} hired as ${m.title}.`);
    return null;
  }
  function fireManager(s) {
    if (!s.manager) return;
    addNews(s, `${s.manager.name} (${s.manager.title}) has been let go.`);
    s.manager = null;
    s.entries.forEach(e => { e.auto = false; });
  }
  function managedHorses(s) {
    if (!s.manager || s.auto.scope === 'off') return [];
    return s.horses.filter(h => s.auto.scope === 'all' || h.managed);
  }
  const isManaged = (s, h) => !!s.manager && (s.auto.scope === 'all' || (s.auto.scope === 'selected' && !!h.managed));

  /** Estimated value of running horse h in race r (purse share + reputation, minus fee). */
  function expectedValue(s, h, r) {
    const G = D.GRADES[r.grade];
    let eff = rating(h, r.hurdles);
    const dd = r.dist - h.optDist;
    eff -= Math.abs(dd) / 100 * (dd > 0 ? 1.4 : 0.8);
    if (h.surface !== r.surface) eff -= 1.5;
    if (r.hurdles && h.stats.jumping < 40) eff -= 6;
    eff += h.form * 0.4 - h.fatigue * 0.05;
    const mid = (G.band[0] + G.band[1]) / 2 + D.diff(s.difficulty).field;
    const z = (eff - mid) / 5;
    const pWin = 1 / (1 + Math.exp(-(z * 1.6 - 1.2)));
    const pPlace = 1 / (1 + Math.exp(-(z * 1.6)));
    return r.purse * (pWin * 0.58 + (pPlace - pWin) * 0.15) + G.repWin * 500 * pWin - entryFee(s, r);
  }

  function managerTraining(s, h, q, restAt) {
    if (h.injury > 0 || h.fatigue > restAt) return 'rest';
    if (h.fatigue > restAt - 18) return Math.random() < q ? 'swim' : 'bond';
    const prof = h.profile || 'middle';
    const hurdler = h.traits.includes('natJumper') || rating(h, true) > rating(h) + 2;
    const w = { speed: 1.2, stamina: 1, accel: 0.9, agility: 0.5, temperament: 0.55, jumping: hurdler ? 1.1 : 0.05 };
    if (prof === 'sprinter') { w.speed = 1.4; w.accel = 1.25; w.stamina = 0.5; }
    if (prof === 'stayer') { w.stamina = 1.45; w.speed = 0.95; w.accel = 0.6; }
    const map = { speed: 'speed', stamina: 'stamina', accel: 'accel', agility: 'agility', jumping: 'jumping', temperament: 'bond' };
    let best = 'speed', bv = -1;
    for (const k in w) {
      const v = (h.pot[k] - h.stats[k]) * w[k] * (1 + rand(-1, 1) * (1 - q) * 0.7);
      if (v > bv) { bv = v; best = k; }
    }
    return map[best];
  }

  /** The schedule manager plans the coming week: training for managed horses and race entries. Manual entries are kept. */
  function managerPlan(s) {
    const m = s.manager;
    if (!m || s.auto.scope === 'off') return { entered: 0 };
    const managed = managedHorses(s);
    const ids = new Set(managed.map(h => h.id));
    s.entries = s.entries.filter(e => !(e.auto && ids.has(e.horseId)));
    const q = m.q;
    const restAt = 70 - q * 22;
    if (s.auto.training) for (const h of managed) h.plan = managerTraining(s, h, q, restAt);
    const wk = s.calendar[s.week - 1] || [];
    const cands = [];
    for (const h of managed) {
      if (s.entries.some(e => e.horseId === h.id)) continue;
      if (h.injury > 0 || h.fatigue > restAt - 10 * q) continue;
      for (const r of wk) {
        if (r.done || !eligibility(s, h, r).ok) continue;
        const ev = expectedValue(s, h, r) + rand(-1, 1) * (1 - q) * r.purse * 0.2;
        if (ev > entryFee(s, r) * 0.5) cands.push({ h, r, ev });
      }
    }
    cands.sort((a, b) => b.ev - a.ev);
    const done = new Set();
    let entered = 0, playerAuto = s.entries.some(e => e.rider === 'player');
    for (const c of cands) {
      if (done.has(c.h.id)) continue;
      const inRace = s.entries.filter(e => e.raceId === c.r.id);
      if (inRace.length >= (s.auto.doubles ? D.MAX_OWN_PER_RACE : 1)) continue;
      if (!eligibility(s, c.h, c.r).ok) continue;
      const free = availableRiders(s, c.r.id);
      // jockeys who are the regular rider of another managed horse still waiting for a race go last
      const reserved = id => cands.some(o => o.h !== c.h && !done.has(o.h.id) && regularRider(s, o.h) === id);
      const hired = free.filter(x => x !== 'player').sort((a, b) => (reserved(a) - reserved(b)) || (s.jockeys.find(j => j.id === b).skill - s.jockeys.find(j => j.id === a).skill));
      let rider = null;
      const canPlayer = free.includes('player') && s.auto.riders !== 'hired';
      const reg = regularRider(s, c.h);
      if (reg && free.includes(reg) && (reg !== 'player' || canPlayer)) rider = reg;
      else if (canPlayer && (s.auto.riders === 'you' || !playerAuto)) rider = 'player';
      else if (hired.length) rider = hired[0];
      else if (canPlayer && s.auto.riders === 'best' && !s.jockeys.length) rider = 'player';
      if (!rider) continue;
      if (rider === 'player') playerAuto = true;
      s.entries.push({ raceId: c.r.id, horseId: c.h.id, rider, auto: true });
      done.add(c.h.id); entered++;
    }
    return { entered };
  }

  // ---------------------------------------------------------------- weekly processing
  function trainingPreview(s, h, planKey) {
    const T = D.TRAINING[planKey];
    if (!T || !T.main) return {};
    const ageM = h.age <= 3 ? 1.2 : h.age <= 5 ? 1 : h.age === 6 ? 0.55 : 0.25;
    const facM = 1 + 0.15 * (s.facilities.training - 1);
    const fatM = 1 - h.fatigue / 160;
    const m = (T.mult || 1) * ageM * facM * fatM;
    const g = {};
    g[T.main] = (h.pot[T.main] - h.stats[T.main]) * 0.05 * m + 0.2 * m;
    if (T.sub) g[T.sub] = (h.pot[T.sub] - h.stats[T.sub]) * 0.025 * m + 0.08 * m;
    return g;
  }

  function trainHorse(s, h, planKey) {
    const T = D.TRAINING[planKey] || D.TRAINING.rest;
    const res = { gains: {}, injury: 0 };
    if (T.main) {
      const g = trainingPreview(s, h, planKey);
      for (const k in g) {
        const add = g[k] * rand(0.7, 1.3) * (cc(s, 'turboTraining') ? 3 : 1);
        const before = h.stats[k];
        h.stats[k] = Math.min(h.pot[k], h.stats[k] + add);
        res.gains[k] = h.stats[k] - before;
      }
    }
    let fat = T.fatigue;
    if (fat > 0 && h.traits.includes('workhorse')) fat *= 0.6;
    if (planKey === 'rest') fat -= s.facilities.vet * 5;
    h.fatigue = cc(s, 'noFatigue') ? 0 : clamp(h.fatigue + fat, 0, 100);
    if (!cc(s, 'noInjuries') && T.fatigue > 0 && h.fatigue > 55) {
      let c = (h.fatigue - 55) * 0.004;
      if (h.traits.includes('fragile')) c *= 2;
      c *= 1.25 - s.facilities.vet * 0.12;
      if (Math.random() < c) { h.injury = Math.max(1, randi(1, 4) - Math.floor(s.facilities.vet / 2)); res.injury = h.injury; }
    }
    if (planKey === 'rest' || planKey === 'bond') h.form = clamp(h.form + 0.5, -5, 5);
    h.peak = Math.max(h.peak, rating(h));
    return res;
  }

  function simAIRace(s, race, exclude) {
    const field = buildField(s, race, exclude);
    const G = D.GRADES[race.grade];
    const sc = field.map(h => ({ h, sc: rating(h, race.hurdles) + h.form + rand(-9, 9) - Math.max(0, race.dist - h.optDist) / 200 }));
    sc.sort((a, b) => b.sc - a.sc);
    sc.forEach((e, i) => {
      const h = e.h;
      const prize = Math.round(race.purse * (D.PURSE_SPLIT[i] || 0));
      h.record.starts++; h.record.earnings += prize; h.ranWeek = true;
      if (i === 0) { h.record.wins++; if (race.grade === 'G1' || race.grade === 'CROWN') h.record.g1++; }
      if (i < 3) h.record.places++;
      h.form = clamp(h.form + (i === 0 ? 2 : i < 3 ? 1 : -1), -5, 5);
      const st = stableById(s, h.stableId);
      if (st) { st.earnings += prize; if (i === 0) st.wins++; }
    });
    race.done = true;
    race.winner = sc[0].h.name;
    race.winnerStable = (stableById(s, sc[0].h.stableId) || {}).name;
    if (race.feature) addNews(s, `${sc[0].h.name} (${race.winnerStable}) wins ${the(race.name)}.`);
    if (G && race.grade === 'CROWN') addNews(s, `${sc[0].h.name} is crowned champion at the Crown Cup.`);
  }

  function upkeep(s) {
    if (cc(s, 'noUpkeep')) return 0;
    const facil = Object.values(s.facilities).reduce((a, b) => a + b, 0) - 5;
    return s.horses.length * 350 + s.breeders.length * 200 + facil * 250 + wages(s);
  }

  /** Process end of week. Returns report object. */
  function advanceWeek(s) {
    const rep = { training: [], injuries: [], upkeep: 0, notes: [] };
    const raced = new Set(s.entries.map(e => e.horseId));
    for (const h of s.horses) {
      if (h.injury > 0) {
        h.injury--; h.fatigue = clamp(h.fatigue - 15 - s.facilities.vet * 3, 0, 100);
        rep.training.push({ name: h.name, plan: h.injury > 0 ? `Injured (${h.injury} wk left)` : 'Recovered from injury!', gains: {} });
        continue;
      }
      if (raced.has(h.id)) { rep.training.push({ name: h.name, plan: 'Raced', gains: {} }); continue; }
      const plan = h.plan || 'rest';
      const r = trainHorse(s, h, plan);
      rep.training.push({ name: h.name, plan: D.TRAINING[plan].name, gains: r.gains });
      if (r.injury) rep.injuries.push(`${h.name} picked up a knock in training (${r.injury} wk).`);
    }
    for (const h of s.horses) h.fatigue = clamp(h.fatigue - 5 - s.facilities.vet * 1.5, 0, 100);
    // AI-only races this week
    const week = s.calendar[s.week - 1] || [];
    for (const race of week) if (!race.done) simAIRace(s, race, new Set());
    // AI horses: recovery & slow growth
    for (const h of s.ai.horses) {
      h.ranWeek = false;
      if (h.injury > 0) h.injury--;
      else if (Math.random() < 0.006) h.injury = randi(2, 6);
      if (s.week % 3 === 0) for (const k of STATS) h.stats[k] = Math.min(h.pot[k], h.stats[k] + (h.pot[k] - h.stats[k]) * 0.07);
    }
    // costs
    rep.upkeep = upkeep(s);
    s.money -= rep.upkeep;
    if (s.money < 0) { s.weeksBroke++; rep.notes.push(`You are in debt! (${s.weeksBroke}/6 weeks before the bank takes the stable)`); }
    else s.weeksBroke = 0;
    if (s.weeksBroke >= 6) s.gameOver = true;
    s.entries = [];
    // advance time
    s.week++;
    let yearReport = null;
    if (s.week > D.WEEKS_PER_YEAR) yearReport = yearEnd(s);
    if (absWeek(s) - (s.marketStamp || 0) >= 3 || s.market.length === 0) { refreshMarket(s); refreshStaffMarket(s); }
    if (s.manager && s.auto.scope !== 'off') {
      const mp = managerPlan(s);
      rep.notes.push(`${s.manager.name} lined up ${mp.entered} race entr${mp.entered === 1 ? 'y' : 'ies'} for next week${s.auto.training ? ' and set training plans' : ''}.`);
    }
    // coach mood
    s.coach = Data.coachLine(s.money < 5000 ? 'hubBroke' : s.season.wins >= 3 && Math.random() < 0.4 ? 'hubWinning' : 'hub');
    rep.year = yearReport;
    return rep;
  }

  function standings(s) {
    const rows = s.ai.stables.map(st => ({ name: st.name, earnings: st.earnings, wins: st.wins, silks: st.silks }));
    rows.push({ name: s.stable.name, earnings: s.season.earnings, wins: s.season.wins, silks: s.stable.silks, player: true });
    rows.sort((a, b) => b.earnings - a.earnings);
    return rows;
  }

  function yearEnd(s) {
    const tbl = standings(s);
    const out = { year: s.year, champion: tbl[0].name, playerRank: tbl.findIndex(r => r.player) + 1, retired: [], foals: [], aged: [] };
    if (tbl[0].player) {
      s.trophies.push({ name: 'Champion Stable', year: s.year, horse: '-', kind: 'gold' });
      s.rep = clamp(s.rep + 6, 0, 100);
    }
    s.seasons.push({ year: s.year, rank: out.playerRank, earnings: s.season.earnings, wins: s.season.wins, starts: s.season.starts, champion: tbl[0].name });
    addNews(s, `Season ${s.year} ends. Champion stable: ${tbl[0].name}. You finished ${placeStr(out.playerRank)}.`);
    // age player horses
    const keep = [];
    for (const h of s.horses) {
      h.age++;
      ageStats(h);
      if (h.age >= 10) {
        out.retired.push(h.name);
        if (h.sex !== 'gelding' && s.breeders.length < breedCapacity(s)) { s.breeders.push(h); addNews(s, `${h.name} retires to the breeding barn.`); }
        else addNews(s, `${h.name} retires to a green pasture. Good horse.`);
      } else keep.push(h);
    }
    s.horses = keep;
    for (const b of s.breeders) b.age++;
    s.breeders = s.breeders.filter(b => { if (b.age >= 20) { addNews(s, `${b.name} has passed away peacefully at ${b.age}.`); return false; } return true; });
    // foals
    const due = s.foals.filter(f => f.due <= s.year + 1);
    s.foals = s.foals.filter(f => f.due > s.year + 1);
    for (const f of due) out.foals.push(birthFoal(s, f).name);
    // AI world
    const aiKeep = [];
    for (const h of s.ai.horses) {
      h.age++; ageStats(h);
      if (h.age >= 9 || (h.age >= 7 && Math.random() < 0.3)) continue;
      aiKeep.push(h);
    }
    s.ai.horses = aiKeep;
    for (const st of s.ai.stables) {
      const mine = s.ai.horses.filter(h => h.stableId === st.id).length;
      for (let k = mine; k < 11; k++) {
        const q = clamp(18 + st.prestige * 50 + rand(-12, 8), 18, 80);
        s.ai.horses.push(makeHorse(q, { owner: 'ai', stableId: st.id, age: 2, potGap: rand(15, 35) }));
      }
      st.earnings = 0; st.wins = 0;
    }
    for (const h of s.ai.horses) { h.record.wins = Math.min(h.record.wins, 99); }
    s.rep = Math.round(s.rep * 0.92 * 10) / 10;
    s.year++; s.week = 1;
    s.season = { earnings: 0, wins: 0, starts: 0, places: 0, crown: {} };
    s.calendar = generateCalendar(s.year);
    return out;
  }

  function ageStats(h) {
    const young = h.age <= 4;
    for (const k of STATS) {
      if (young) h.stats[k] = Math.min(h.pot[k], h.stats[k] + (h.pot[k] - h.stats[k]) * 0.12);
      else if (h.age >= 7) { h.stats[k] = Math.max(5, h.stats[k] - rand(1, 4) * (h.age - 6)); h.pot[k] = Math.max(h.stats[k], h.pot[k] - 3); }
    }
  }

  return {
    the, STATS, PROFILES, rating, potRating, flatRating, makeHorse, sexLabel, value, horseSprite, generateCalendar, newCareer, starterChoices,
    save, load, hasSave, wipe, addNews, capacity, breedCapacity, upgradeCost, upgrade, refreshMarket, buy, sell, retireToBreeding, releaseBreeder,
    breedOptions, breed, eligibility, raceConfig, riderInfo, availableRiders, ridesThisWeek, enter, setRider, regularRider, setRegular, setPlayerRest, refreshStaffMarket, wages, hireJockey, entryFee, buyPrice, signFee, studFee, releaseJockey, hireManager, fireManager, managedHorses, isManaged, managerPlan, expectedValue, buildField, aiRunnerCfg, applyResult, trainingPreview, advanceWeek, standings, upkeep, placeStr,
  };
})();
