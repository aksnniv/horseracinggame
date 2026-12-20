'use strict';
/*
 * Race engine: simulation, AI, input, rendering, HUD and the coach popup.
 * World is drawn to a 480x270 low-res buffer, scaled 2x; HUD is drawn crisp on top.
 */
const RaceEngine = (() => {
  const LW = 480, LH = 270, S = 2;
  const PPM = 20;              // low-res pixels per metre
  const HLEN = 2.6;            // horse length (m)
  const TRACK_TOP = 122, TRACK_BOT = 236;
  const STRIDE_T = 0.5;        // seconds per stride (rhythm beat)
  const PACE = [0.84, 0.905, 0.965];
  const PACE_NAME = ['HOLD', 'CRUISE', 'PUSH'];
  const JUMP_T = 0.75;
  const WHIP_LIMIT = 7, WHIP_DQ = 10;
  const { rand, clamp, pick } = Data;

  let cv, ctx, low, lctx, raf = 0, lastT = 0, R = null, onDone = null, keyQ = [], paused = false;

  // ======================================================================
  //  Runner
  // ======================================================================
  class Runner {
    constructor(cfg, lane, race) {
      const h = cfg.horse, s = h.stats;
      this.cfg = cfg; this.horse = h; this.isPlayer = !!cfg.isPlayer; this.silks = cfg.silks;
      this.name = h.name; this.skill = cfg.jockeySkill || 0;
      this.lane = lane; this.laneTarget = lane;
      this.x = 0; this.v = 0; this.stamina = 100; this.momentum = this.isPlayer ? 0 : 20;
      this.whip = 0; this.whipCount = 0; this.pace = 1;
      this.started = false; this.startDelay = 0.3;
      this.jumpT = -1; this.stumble = 0; this.fallen = false; this.nextHurdle = 0;
      this.finished = false; this.finishTime = 0; this.blocked = false; this.blockedT = 0; this.drafting = false;
      this.aiT = Math.random() * 0.3; this.phase = Math.random(); this.dust = 0;
      this.has = t => h.traits && h.traits.includes(t);
      const gi = race.goingIdx;
      let top = 15.6 + s.speed * 0.034;
      top *= h.surface === race.surface ? 1.006 : 0.994;
      top *= 1 - gi * 0.012 + (this.has('mudlark') && gi >= 3 ? 0.03 : 0);
      const dd = race.dist - h.optDist;
      this.drainMul = 1 + Math.max(0, dd) / 1000 * 0.28;
      if (dd < 0) top *= 1 + dd / 1000 * 0.018;
      top *= 1 - (h.fatigue || 0) / 100 * 0.05;
      top *= 1 + (h.form || 0) * 0.003;
      this.drainMul *= 1 + gi * 0.035;
      // difficulty assists apply to the player only
      const dif = Data.diff(race.cfg.difficulty);
      this.dif = this.isPlayer ? dif : Data.diff('normal');
      if (this.isPlayer) { top *= dif.speed; this.drainMul *= dif.drain; if (race.cheats.turbo) top *= 1.08; }
      this.top = top;
      this.accelRate = 1.6 + s.accel * 0.028;
      this.staEff = 0.65 + s.stamina * 0.0075;
      this.laneRate = 1.6 + s.agility * 0.025;
      const lvl = cfg.jockeyLevel || 1;
      this.window = Math.min(0.24, (0.055 + s.temperament * 0.0006 + lvl * 0.0025) * (this.has('freeSpirit') ? 0.8 : 1) * this.dif.window);
      this.whipPow = 0.045 * (this.has('whipShy') ? 0.5 : 1) * (1 + lvl * 0.01);
      this.owned = cfg.owned || null;
      this.sprite = race.sim ? null : Sprites.horse({ coat: h.coat, socks: h.socks, blaze: h.blaze, silks: cfg.silks });
      this.style = h.style || 'stalk';
    }
    drainPerM(pace, extraWhip = 0) {
      const e = (PACE[pace] + extraWhip) / 0.905;
      return 0.031 * Math.pow(e, 6) / this.staEff * this.drainMul;
    }
  }

  // ======================================================================
  //  Race
  // ======================================================================
  function goingIndex(g) {
    return { Firm: 0, Fast: 0, Good: 1, 'Good to Soft': 2, Soft: 3, Sloppy: 3, Heavy: 4 }[g] ?? 1;
  }

  function setupRace(cfg, sim = false) {
    const race = {
      sim, cfg, cheats: Data.cheats(), dist: cfg.dist, surface: cfg.surface, going: cfg.going, goingIdx: goingIndex(cfg.going), hurdles: cfg.hurdles,
      t: 0, phase: 'intro', phaseT: 0, openAt: rand(1.6, 3.0), gateOpen: false,
      runners: [], player: null, camX: 0, particles: [], flags: [], finishOrder: [],
      stats: { perfects: 0, goods: 0, misses: 0, whips: 0, bestStreak: 0, streak: 0, falseStart: false, reaction: 0 },
      rhythm: { lastStride: -1, result: '', resultT: 0 }, popup: null, coachCD: 3, idleCD: 8, said: {},
      hurdleXs: [], bends: [], lastPos: 0, playerFinishT: 0, banner: null,
    };
    cfg.runners.forEach((rc, i) => {
      const r = new Runner(rc, i, race);
      race.runners.push(r);
      if (r.isPlayer) race.player = r;
    });
    race.lanes = cfg.runners.length;
    race.laneDY = Math.min(13, (TRACK_BOT - TRACK_TOP - 30) / Math.max(1, race.lanes - 1));
    if (race.hurdles) for (let x = 300; x < race.dist - 150; x += 260 + Math.random() * 60) race.hurdleXs.push(Math.round(x));
    if (race.dist >= 1200) race.bends = [[race.dist * 0.2, race.dist * 0.36], [race.dist * 0.55, race.dist * 0.7]];
    else race.bends = [[race.dist * 0.3, race.dist * 0.5]];
    if (!sim) buildScenery(race);
    return race;
  }

  const laneY = (race, l) => TRACK_TOP + 22 + l * race.laneDY;
  const inBend = (race, x) => race.bends.some(b => x >= b[0] && x <= b[1]);

  // ======================================================================
  //  Coach popup
  // ======================================================================
  function coachSay(race, cat, force = false) {
    if (race.cheats.silence) {
      // She cannot be fully silenced. She gets exactly one line per race about it.
      if (race.said.silenced || race.phase === 'intro') return;
      race.said.silenced = 1; cat = 'silenced'; force = true;
    }
    if (!force && race.coachCD > 0) return;
    if (race.popup && race.popup.t < 1.2 && !force) return;
    const l = Data.coachLine(cat);
    race.popup = { ...l, t: 0, dur: 2.6 + l.text.length * 0.035, shown: 0 };
    race.coachCD = 4.5 + Math.random() * 2;
    race.idleCD = 9 + Math.random() * 5;
  }

  // ======================================================================
  //  Simulation
  // ======================================================================
  function playerInput(race, k, auto = false) {
    const p = race.player;
    if (k === 'space') {
      if (race.phase === 'intro') { race.phase = 'gate'; race.phaseT = 0; return; }
      if (race.phase === 'gate') {
        if (!race.stats.falseStart) { race.stats.falseStart = true; coachSay(race, 'falseStart', true); Sfx.miss(); race.banner = { text: 'FALSE START!', t: 0, c: '#f77' }; }
        return;
      }
      if (race.phase === 'run' && !p.started && p.startDelay === null) {
        const react = race.t - race.openT;
        race.stats.reaction = react;
        p.startDelay = clamp(react, 0.05, 0.9) + (race.stats.falseStart ? 0.6 : 0) - (p.has('quickStart') ? 0.1 : 0);
        if (react < 0.25 && !race.stats.falseStart) { race.banner = { text: 'GREAT BREAK!', t: 0, c: '#7f7' }; coachSay(race, 'gateGood', true); }
        else if (react > 0.5 || race.stats.falseStart) { race.banner = { text: 'SLOW BREAK', t: 0, c: '#f77' }; coachSay(race, 'gateBad', true); }
        return;
      }
      if (!p.started) return;
      if (race.phase !== 'run' || p.finished || p.fallen) return;
      // rhythm tap
      if (race.cheats.autoRhythm && !auto) return;
      const sIdx = Math.floor(race.t / STRIDE_T);
      const ph = (race.t / STRIDE_T) % 1;
      const err = Math.abs(ph - 0.5);
      const st = race.stats;
      let res;
      if (race.rhythm.lastStride === sIdx) res = 'miss';
      else if (err <= p.window) res = 'perfect';
      else if (err <= p.window * 2.2) res = 'good';
      else res = 'miss';
      race.rhythm.hint = race.rhythm.lastStride === sIdx ? 'DOUBLE TAP' : res === 'perfect' ? '' : ph < 0.5 ? 'EARLY' : 'LATE';
      race.rhythm.lastStride = sIdx;
      const gainM = p.has('freeSpirit') ? 1.3 : 1;
      if (res === 'perfect') {
        st.perfects++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak);
        p.momentum = Math.min(100, p.momentum + 8 * gainM * (st.streak >= 10 ? 1.25 : 1));
        Sfx.perfect();
        if (st.streak === 12 || st.streak === 30) coachSay(race, 'streak');
        else if (Math.random() < 0.12) coachSay(race, 'perfect');
      } else if (res === 'good') {
        st.goods++; st.streak = 0; p.momentum = Math.min(100, p.momentum + 3 * gainM); Sfx.good();
      } else {
        st.misses++; st.streak = 0; p.momentum = Math.max(0, p.momentum - 12 * p.dif.miss); Sfx.miss();
        if (Math.random() < 0.3) coachSay(race, 'miss');
      }
      race.rhythm.result = res; race.rhythm.resultT = 0;
    } else if (race.phase === 'run' && !p.finished && !p.fallen) {
      if (k === 'up' || k === 'down') {
        const tgt = clamp(Math.round(p.laneTarget) + (k === 'up' ? -1 : 1), 0, race.lanes - 1);
        if (tgt !== Math.round(p.laneTarget)) {
          if (laneFree(race, p, tgt)) p.laneTarget = tgt;
          else { race.banner = { text: 'NO GAP!', t: 0, c: '#fa5' }; Sfx.miss(); if (Math.random() < 0.5) coachSay(race, 'noGap'); }
        }
      } else if (k === 'left') p.pace = Math.max(0, p.pace - 1);
      else if (k === 'right') {
        p.pace = Math.min(2, p.pace + 1);
        if (p.pace === 2 && p.x < race.dist * 0.4 && race.dist >= 1800 && !race.said.pushEarly) { race.said.pushEarly = 1; coachSay(race, 'pushEarly'); }
      } else if (k === 'whip') doWhip(race, p);
      else if (k === 'jump') { if (p.jumpT < 0 && p.stumble <= 0) { p.jumpT = 0; p.stamina = Math.max(0, p.stamina - 1); Sfx.jump(); } }
    }
  }

  function doWhip(race, r) {
    if (r.whipCount >= 99) return;
    r.whipCount++;
    r.whip = r.stamina > 8 ? 1 : 0.35;
    r.stamina = Math.max(0, r.stamina - 2.5);
    r.momentum = Math.min(100, r.momentum + 4);
    if (r.isPlayer) {
      race.stats.whips = r.whipCount;
      Sfx.whip();
      if (!race.cheats.whipAmnesty && (r.whipCount === WHIP_LIMIT - 1 || r.whipCount === WHIP_LIMIT + 1)) coachSay(race, 'whipOver', true);
      else if (r.whipCount === 3) coachSay(race, 'whip');
    }
  }

  function laneFree(race, r, lane) {
    if (r.isPlayer && race.cheats.ghost) return true;
    for (const o of race.runners) {
      if (o === r || o.fallen) continue;
      if (Math.abs(o.lane - lane) < 0.75 && Math.abs(o.x - r.x) < HLEN * 1.1) return false;
    }
    return true;
  }

  function aiThink(race, r) {
    const rem = race.dist - r.x;
    const p = r.x / race.dist;
    const needPush = rem * r.drainPerM(2);
    const needCruise = rem * r.drainPerM(1);
    const sk = r.skill;
    const margin = 1.05 + (1 - sk) * rand(-0.25, 0.35);
    let pace;
    if (r.stamina > needPush * margin) pace = 2;
    else if (r.style === 'front') pace = p < 0.18 && r.stamina > needCruise * 1.3 ? 2 : 1;
    else if (r.style === 'closer') pace = p < 0.5 ? 0 : 1;
    else pace = p < 0.15 ? 1 : 1;
    if (pace >= 1 && r.stamina < needCruise * 0.95 && rem > 300) pace = 0;
    if (Math.random() < (1 - sk) * 0.08) pace = Math.floor(Math.random() * 3);
    r.pace = pace;
    // whip in the closing stages
    if (rem < 380 && r.whipCount < 5 && r.stamina > 4 && Math.random() < 0.18 + sk * 0.2) doWhip(race, r);
    // lanes
    const cur = Math.round(r.laneTarget);
    if (r.blockedT > 0.35 - sk * 0.2) {
      const opts = [cur - 1, cur + 1].filter(l => l >= 0 && l < race.lanes && laneFree(race, r, l));
      if (opts.length) r.laneTarget = opts[0];
    } else if (cur > 0 && Math.random() < (inBend(race, r.x + 30) ? 0.5 : 0.12) * sk + 0.03) {
      if (laneFree(race, r, cur - 1)) {
        const ahead = race.runners.find(o => o !== r && Math.abs(o.lane - (cur - 1)) < 0.6 && o.x > r.x && o.x - r.x < 6);
        if (!ahead) r.laneTarget = cur - 1;
      }
    }
    // jockey rhythm quality
    const tgtM = clamp(sk * 85 + rand(-15, 10), 0, 100);
    r.momentum += (tgtM - r.momentum) * 0.25;
  }

  function step(race, dt) {
    race.t += dt; race.phaseT += dt;
    race.coachCD -= dt; race.idleCD -= dt;
    if (race.popup) { race.popup.t += dt; if (race.popup.t > race.popup.dur) race.popup = null; }
    if (race.banner) { race.banner.t += dt; if (race.banner.t > 1.4) race.banner = null; }
    race.rhythm.resultT += dt;
    const p = race.player;

    if (race.phase === 'intro') {
      if (race.phaseT > 0.3 && !race.said.intro) { race.said.intro = 1; coachSay(race, 'intro', true); }
      return;
    }
    if (race.phase === 'gate' && race.phaseT >= race.openAt) {
      race.gateOpen = true; race.phase = 'run'; race.phaseT = 0; race.openT = race.t;
      Sfx.bell(); Sfx.crowd(0.5);
      p.startDelay = null;
      for (const r of race.runners) if (!r.isPlayer) r.startDelay = clamp(rand(0.12, 0.5) - r.horse.stats.accel * 0.002 - (r.has('quickStart') ? 0.1 : 0), 0.05, 0.7);
    }
    if (race.phase === 'run' || race.phase === 'finish') {
      const since = race.t - race.openT;
      if (p.startDelay === null && since > 0.9) {
        p.startDelay = 0.9 + (race.stats.falseStart ? 0.6 : 0);
        race.stats.reaction = 0.9;
        race.banner = { text: 'SLOW BREAK', t: 0, c: '#f77' }; coachSay(race, 'gateBad', true);
      }
      for (const r of race.runners) if (!r.started && r.startDelay !== null && since >= r.startDelay) r.started = true;
      simRunners(race, dt);
    }

    // momentum decay for player
    if (!p.finished) p.momentum = Math.max(0, p.momentum - 4 * p.dif.decay * dt);

    // coach triggers
    if (race.phase === 'run' && !p.finished && !p.fallen) {
      const pos = position(race, p);
      const rem = race.dist - p.x;
      if (rem < 420 && !race.said.final) { race.said.final = 1; coachSay(race, 'finalStretch', true); race.banner = { text: 'FINAL FURLONGS!', t: 0, c: '#ff5' }; }
      if (p.stamina < 12 && rem > 200 && !race.said.tiring) { race.said.tiring = 1; coachSay(race, 'tiring', true); }
      if (p.blockedT > 1.2 && Math.random() < dt * 0.8) coachSay(race, 'blocked');
      if (inBend(race, p.x + 40) && !inBend(race, p.x) && Math.round(p.lane) >= 2 && Math.random() < dt * 2) coachSay(race, 'bend');
      if (race.idleCD <= 0) {
        const n = race.runners.length;
        if (pos === 1) coachSay(race, 'leading');
        else if (pos > n * 0.7) coachSay(race, 'trailing');
        else if (Math.random() < 0.5) coachSay(race, 'midpack');
        else coachSay(race, 'idle');
      }
    }
    // crowd volume
    if (race.gateOpen) {
      const lead = Math.max(...race.runners.map(r => r.x));
      Sfx.crowd(0.35 + clamp(lead / race.dist, 0, 1) * 0.9);
    }
    // beat tick at the centre of the green zone, and the auto-rhythm cheat
    if (race.phase === 'run' && p.started && !p.finished && !p.fallen) {
      const beat = Math.floor(race.t / STRIDE_T + 0.5);
      if (beat !== race.lastTick) {
        race.lastTick = beat;
        if (race.cheats.beatTick) Sfx.tick();
        if (race.cheats.autoRhythm) playerInput(race, 'space', true);
      }
    }
    // player hoofbeats (4 beats per stride)
    if (race.phase === 'run' && p.v > 2) {
      const b = Math.floor(race.t / (STRIDE_T / 4));
      if (b !== race.lastBeat) { race.lastBeat = b; if (b % 4 !== 3) Sfx.hoof(); }
    }

    // finish handling
    if (race.phase === 'run' && (p.finished || p.fallen)) {
      race.phase = 'finish'; race.phaseT = 0;
    }
    if (race.phase === 'finish') {
      const all = race.runners.every(r => r.finished || r.fallen);
      if ((all && race.phaseT > 2.5) || race.phaseT > 9) endRace(race);
    }
    // particles
    for (const q of race.particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 160 * dt; q.life -= dt; }
    race.particles = race.particles.filter(q => q.life > 0);
  }

  function simRunners(race, dt) {
    const rs = race.runners;
    const order = rs.slice().sort((a, b) => b.x - a.x);
    const leader = order[0];
    for (const r of rs) {
      if (r.finished) { r.v = Math.max(8, r.v - 3 * dt); r.x += r.v * dt; r.phase += dt / STRIDE_T * (r.v / 17); continue; }
      if (r.fallen) { r.v = Math.max(0, r.v - 10 * dt); r.x += r.v * dt; continue; }
      if (!r.started) continue;
      if (!r.isPlayer && race.phase === 'run') { r.aiT -= dt; if (r.aiT <= 0) { r.aiT = 0.3; aiThink(race, r); } }
      const rem = race.dist - r.x;
      // target speed
      let tgt = r.top * (PACE[r.pace] + r.momentum / 100 * 0.04 + r.whip * r.whipPow + (r.has('lateKick') && rem < 400 ? 0.015 : 0));
      if (r.stamina < 25) tgt *= 0.76 + 0.24 * (r.stamina / 25);
      if (inBend(race, r.x)) tgt *= 1 - r.lane * 0.0035 * (r.has('bendSpec') ? 0.4 : 1);
      if (r.stumble > 0) { tgt *= 0.6; r.stumble -= dt; }
      // accelerate
      if (r.v < tgt) r.v = Math.min(tgt, r.v + r.accelRate * dt * (r.v < 8 ? 1.6 : 1));
      else r.v = Math.max(tgt, r.v - 1.4 * dt);
      // traffic
      r.blocked = false; r.drafting = false;
      let ahead = null, gap = 1e9;
      for (const o of rs) {
        if (o === r || o.fallen) continue;
        if (Math.abs(o.lane - r.lane) < 0.7) { const g = o.x - r.x; if (g > 0 && g < gap) { gap = g; ahead = o; } }
      }
      if (r.isPlayer && race.cheats.ghost) { if (ahead && gap < HLEN + 6) r.drafting = true; }
      else if (ahead && gap < HLEN + 0.5) {
        if (r.v > ahead.v) { r.v = ahead.v - 0.05; r.blocked = true; }
        if (gap < HLEN) r.x = ahead.x - HLEN;
      } else if (ahead && gap < HLEN + 6) r.drafting = true;
      r.blockedT = r.blocked ? r.blockedT + dt : Math.max(0, r.blockedT - dt * 2);
      // stamina
      const dx = r.v * dt;
      let drain = r.drainPerM(r.pace, r.whip * r.whipPow) * dx;
      if (r.drafting) drain *= 0.8;
      if (r === leader && r.has('frontRunner')) drain *= 0.88;
      r.stamina = r.isPlayer && race.cheats.infStamina ? 100 : Math.max(0, r.stamina - drain);
      if (r.blocked && r.has('ironLungs')) r.stamina = Math.min(100, r.stamina + 0.6 * dt);
      r.whip = Math.max(0, r.whip - dt / 1.8);
      r.x += dx;
      r.phase = r.isPlayer && r.v > 10 ? race.t / STRIDE_T : r.phase + dt / STRIDE_T * (r.v / 17);
      // lanes
      if (r.lane !== r.laneTarget) {
        const d = r.laneTarget - r.lane, m = r.laneRate * dt;
        r.lane = Math.abs(d) <= m ? r.laneTarget : r.lane + Math.sign(d) * m;
      }
      // jumps / hurdles
      if (r.jumpT >= 0) { r.jumpT += dt; if (r.jumpT > JUMP_T) r.jumpT = -1; }
      if (race.hurdles && r.nextHurdle < race.hurdleXs.length) {
        const hx = race.hurdleXs[r.nextHurdle];
        if (r.isPlayer && race.cheats.autoJump && r.jumpT < 0 && hx - r.x <= r.v * 0.33 && hx - r.x > 0) r.jumpT = 0;
        if (!r.isPlayer && r.jumpT < 0) {
          const err = (1 - r.horse.stats.jumping / 110) * 0.22 * (r.has('natJumper') ? 0.5 : 1);
          const lead = r.v * (0.32 + rand(-err, err));
          if (hx - r.x <= lead && hx - r.x > 0) r.jumpT = 0;
        }
        if (r.x >= hx) {
          r.nextHurdle++;
          resolveHurdle(race, r);
        }
      }
      // dust
      r.dust -= dt;
      if (!race.sim && r.dust <= 0 && r.v > 5) {
        r.dust = 0.06;
        const sx = (r.x - race.camX) * PPM + 190 - 36;
        if (sx > -40 && sx < LW + 40) race.particles.push({ x: sx + race.camX * PPM, y: laneY(race, r.lane) - 1, vx: -rand(10, 40), vy: -rand(20, 60), life: rand(0.25, 0.5), c: race.surface === 'dirt' ? '#8a6a48' : '#4a7a30', world: true });
      }
      // finish
      if (r.x >= race.dist && !r.finished) {
        r.finished = true;
        const over = (r.x - race.dist) / Math.max(1, r.v);
        r.finishTime = race.t - over - race.openT;
        race.finishOrder.push(r);
        if (r.isPlayer) race.playerFinishT = race.t;
      }
    }
    // bump: no two horses fully overlap in a lane
  }

  function resolveHurdle(race, r) {
    const jt = r.jumpT;
    const jumpSkill = r.horse.stats.jumping / 100 * (r.has('natJumper') ? 1.3 : 1);
    if (jt >= 0.1 && jt <= 0.62) {
      const q = 1 - Math.abs(jt - 0.33) / 0.33;
      r.v *= 0.97 + 0.03 * q;
      if (q < 0.35 && Math.random() > jumpSkill) { r.v *= 0.85; r.stumble = 0.5; }
      if (r.isPlayer) { race.banner = { text: q > 0.6 ? 'CLEAN JUMP!' : 'JUMPED', t: 0, c: '#7f7' }; if (Math.random() < 0.4) coachSay(race, 'hurdleGood'); }
    } else {
      const fallChance = 0.32 * (1 - Math.min(1, jumpSkill) * 0.7) * (jt < 0 ? 1 : 0.5);
      r.v *= jt < 0 ? 0.55 : 0.75; r.stumble = 1.0;
      if (!race.sim) Sfx.thud();
      if (Math.random() < fallChance) {
        r.fallen = true;
        if (r.isPlayer) { race.banner = { text: 'UNSEATED!', t: 0, c: '#f55' }; coachSay(race, 'fall', true); }
      } else if (r.isPlayer) { race.banner = { text: 'HIT THE HURDLE!', t: 0, c: '#fa5' }; coachSay(race, 'hurdleBad', true); }
      r.jumpT = -1;
    }
  }

  function position(race, r) {
    const live = race.runners.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1; if (b.finished) return 1;
      if (a.fallen !== b.fallen) return a.fallen ? 1 : -1;
      return b.x - a.x;
    });
    return live.indexOf(r) + 1;
  }

  function buildResult(race) {
    // anyone unfinished: project finish time
    for (const r of race.runners) {
      if (!r.finished && !r.fallen) r.finishTime = race.t - race.openT + (race.dist - r.x) / Math.max(5, r.v);
    }
    const order = race.runners.slice().sort((a, b) => {
      if (a.fallen !== b.fallen) return a.fallen ? 1 : -1;
      return a.finishTime - b.finishTime;
    });
    const p = race.player;
    const dq = !!p && p.whipCount >= WHIP_DQ && !race.cheats.whipAmnesty;
    let final = order.slice();
    if (dq) { final = final.filter(r => r !== p); final.push(p); }
    const win = final[0];
    return {
      order: final.map((r, i) => ({
        horse: r.horse, isPlayer: r.isPlayer, owned: r.owned, rider: r.cfg.rider, place: i + 1, time: r.finishTime, silks: r.silks, stableName: r.cfg.stableName,
        dnf: r.fallen, fell: r.fallen, dq: r.isPlayer && dq,
        margin: i === 0 ? '' : r.fallen ? 'Fell' : marginText((r.finishTime - final[i - 1].finishTime) * 16),
        behind: i === 0 || r.fallen ? 0 : (r.finishTime - win.finishTime),
      })),
      stats: p ? { ...race.stats, whips: race.cheats.whipAmnesty ? Math.min(p.whipCount, WHIP_LIMIT) : p.whipCount }
        : { perfects: 0, goods: 0, misses: 0, whips: 0, bestStreak: 0, streak: 0, falseStart: false, reaction: 0 },
      cheated: p ? Object.keys(Data.CHEATS).filter(k => race.cheats[k]) : [],
      simulated: race.sim,
    };
  }

  function endRace(race) {
    if (race.ended) return;
    race.ended = true;
    const res = buildResult(race);
    stop();
    if (onDone) onDone(res);
  }

  /** Run a whole race instantly with every horse AI-ridden (used for hired-jockey and auto-ridden races). */
  function simulate(cfg) {
    const race = setupRace({ ...cfg, runners: cfg.runners.map(r => ({ ...r, isPlayer: false })) }, true);
    race.gateOpen = true; race.phase = 'run'; race.openT = 0;
    for (const r of race.runners) r.startDelay = clamp(rand(0.12, 0.5) - r.horse.stats.accel * 0.002 - (r.has('quickStart') ? 0.1 : 0), 0.05, 0.7);
    const dt = 1 / 30;
    while (race.t < 900) {
      race.t += dt;
      for (const r of race.runners) if (!r.started && race.t >= r.startDelay) r.started = true;
      simRunners(race, dt);
      if (race.runners.every(r => r.finished || r.fallen)) break;
    }
    return buildResult(race);
  }

  function marginText(m) {
    const l = m / HLEN;
    if (l < 0.05) return 'nose';
    if (l < 0.15) return 'short head';
    if (l < 0.3) return 'head';
    if (l < 0.6) return 'neck';
    if (l > 20) return 'distance';
    const whole = Math.floor(l), frac = l - whole;
    const f = frac < 0.125 ? '' : frac < 0.375 ? '¼' : frac < 0.625 ? '½' : frac < 0.875 ? '¾' : '';
    const w = frac >= 0.875 ? whole + 1 : whole;
    return (w ? w : '') + f + (w > 1 || (w === 1 && f) ? ' lengths' : ' length');
  }

  // ======================================================================
  //  Scenery generation (pixel art backgrounds)
  // ======================================================================
  function buildScenery(race) {
    const turf = race.surface === 'turf';
    const sc = {};
    // sky
    sc.sky = Sprites.makeCanvas(LW, 120);
    let g = sc.sky.getContext('2d');
    const bands = ['#5a8ad8', '#6a9ae0', '#7aaae6', '#8ebaec', '#a4caf0', '#bcd8f2'];
    for (let y = 0; y < 120; y++) {
      const t = y / 120 * (bands.length - 1);
      const i = Math.floor(t), f = t - i;
      for (let x = 0; x < LW; x++) {
        const dither = ((x + y) % 2 === 0 ? 0.25 : -0.25) + ((x * 7 + y * 3) % 4) / 8 - 0.2;
        g.fillStyle = bands[Math.min(bands.length - 1, f + dither > 0.5 ? i + 1 : i)];
        g.fillRect(x, y, 1, 1);
      }
    }
    // clouds tile
    sc.clouds = Sprites.makeCanvas(LW * 2, 80);
    g = sc.clouds.getContext('2d');
    for (let k = 0; k < 7; k++) {
      const cx = Math.random() * LW * 2, cy = 10 + Math.random() * 50, w = 20 + Math.random() * 40;
      for (let j = 0; j < 6; j++) {
        const bx = cx + (Math.random() - 0.5) * w, by = cy + (Math.random() - 0.5) * 6, r = 5 + Math.random() * 8;
        for (let y = -r; y <= r; y++) for (let x = -r * 1.6; x <= r * 1.6; x++) {
          if ((x / 1.6) ** 2 + y * y <= r * r) {
            g.fillStyle = y > r * 0.4 ? '#d8e4f4' : '#f6f8fc';
            g.fillRect(Math.round(((bx + x) % (LW * 2) + LW * 2) % (LW * 2)), Math.round(by + y), 1, 1);
          }
        }
      }
    }
    // hills (two layers)
    function hills(color, color2, base, amp, seed, h) {
      const c = Sprites.makeCanvas(LW, h);
      const gg = c.getContext('2d');
      for (let x = 0; x < LW; x++) {
        const t = x / LW * Math.PI * 2;
        const y = base - (Math.sin(t * 2 + seed) * amp + Math.sin(t * 5 + seed * 2) * amp * 0.4 + Math.sin(t * 11 + seed) * amp * 0.12);
        for (let yy = Math.round(y); yy < h; yy++) {
          gg.fillStyle = yy - y < 2 ? color2 : color;
          gg.fillRect(x, yy, 1, 1);
        }
      }
      // trees dots
      for (let i = 0; i < 40; i++) {
        const x = Math.floor(Math.random() * LW);
        const t = x / LW * Math.PI * 2;
        const y = base - (Math.sin(t * 2 + seed) * amp + Math.sin(t * 5 + seed * 2) * amp * 0.4 + Math.sin(t * 11 + seed) * amp * 0.12);
        gg.fillStyle = Sprites.css(Sprites.shade(Sprites.hex(color), -0.25));
        gg.fillRect(x - 1, Math.round(y) - 3, 3, 4); gg.fillRect(x, Math.round(y) - 4, 1, 1);
      }
      return c;
    }
    sc.hillsFar = hills('#7a9ec0', '#8cb0cc', 40, 14, 1.3, 60);
    sc.hillsNear = hills('#5a8a5a', '#74a468', 44, 10, 4.1, 70);
    // grandstand tile (2 crowd variants)
    sc.stand = [0, 1].map(v => {
      const c = Sprites.makeCanvas(320, 60);
      const gg = c.getContext('2d');
      const rnd = mulberry(v ? 77 : 77);
      // roof
      gg.fillStyle = '#7a2a2a'; gg.fillRect(0, 0, 320, 6);
      gg.fillStyle = '#a03a34'; for (let x = 0; x < 320; x += 8) gg.fillRect(x, 0, 4, 6);
      gg.fillStyle = '#3a2a2a'; gg.fillRect(0, 6, 320, 2);
      // tiers
      gg.fillStyle = '#6a6470'; gg.fillRect(0, 8, 320, 46);
      for (let row = 0; row < 7; row++) {
        const y = 10 + row * 6;
        gg.fillStyle = '#56505c'; gg.fillRect(0, y + 4, 320, 2);
        for (let x = 1; x < 320; x += 3) {
          const r = rnd();
          if (r < 0.08) continue;
          const shirt = ['#d04040', '#4060c0', '#e0c040', '#40a060', '#f0f0f0', '#202020', '#c060c0', '#e08030'][Math.floor(rnd() * 8)];
          const skin = ['#f0c8a0', '#c89064', '#8a5a3a', '#e8b080'][Math.floor(rnd() * 4)];
          const up = v === 1 && rnd() < 0.35 ? -1 : 0;
          gg.fillStyle = shirt; gg.fillRect(x, y + 2 + up, 2, 2);
          gg.fillStyle = skin; gg.fillRect(x, y + up, 2, 2);
          if (v === 1 && up && rnd() < 0.5) { gg.fillStyle = skin; gg.fillRect(x + (rnd() < 0.5 ? -1 : 2), y - 2, 1, 2); }
        }
      }
      // pillars
      gg.fillStyle = '#d8d0c8';
      for (let x = 10; x < 320; x += 80) gg.fillRect(x, 6, 3, 50);
      gg.fillStyle = '#8a8490'; gg.fillRect(0, 54, 320, 6);
      return c;
    });
    // trackside: far rail and track
    sc.track = Sprites.makeCanvas(LW * 2, TRACK_BOT - TRACK_TOP);
    g = sc.track.getContext('2d');
    const th = TRACK_BOT - TRACK_TOP;
    const rnd = mulberry(5);
    for (let y = 0; y < th; y++) for (let x = 0; x < LW * 2; x++) {
      let c;
      if (turf) {
        const stripe = Math.floor(x / 40) % 2;
        c = stripe ? [76, 140, 64] : [86, 152, 70];
        const n = rnd();
        if (n < 0.08) c = [c[0] - 14, c[1] - 18, c[2] - 10];
        else if (n > 0.95) c = [c[0] + 12, c[1] + 14, c[2] + 6];
        if (race.goingIdx >= 3) c = [c[0] - 10, c[1] - 14, c[2] - 6];
      } else {
        c = [166, 124, 84];
        const n = rnd();
        if (n < 0.1) c = [146, 106, 70]; else if (n > 0.93) c = [186, 146, 104];
        if (race.goingIdx >= 3) c = [c[0] - 30, c[1] - 26, c[2] - 18];
        if (y % 13 === 0 && n < 0.6) c = [c[0] - 10, c[1] - 10, c[2] - 8];
      }
      g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(x, y, 1, 1);
    }
    // foreground grass with flowers
    sc.fore = Sprites.makeCanvas(LW * 2, LH - TRACK_BOT);
    g = sc.fore.getContext('2d');
    for (let y = 0; y < LH - TRACK_BOT; y++) for (let x = 0; x < LW * 2; x++) {
      const n = rnd();
      g.fillStyle = n < 0.1 ? '#3a6a2a' : n > 0.92 ? '#5a9a3a' : '#4a7c32';
      g.fillRect(x, y, 1, 1);
    }
    for (let i = 0; i < 60; i++) {
      const x = Math.floor(rnd() * LW * 2), y = 10 + Math.floor(rnd() * 22);
      g.fillStyle = ['#f0e040', '#f0f0f0', '#e060a0', '#a060e0'][Math.floor(rnd() * 4)];
      g.fillRect(x, y, 2, 2); g.fillStyle = '#2a5a1a'; g.fillRect(x, y + 2, 1, 2);
    }
    sc.hurdle = Sprites.hurdle();
    race.sc = sc;
  }

  function mulberry(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // ======================================================================
  //  Rendering
  // ======================================================================
  const PX = 190; // player's screen x (low-res)
  function wx(race, x) { return Math.round((x - race.camX) * PPM + PX); }
  function tile(g, img, offset, y, w) {
    const o = ((offset % w) + w) % w;
    for (let x = -o; x < LW; x += w) g.drawImage(img, Math.round(x), y);
  }

  function renderWorld(race) {
    const g = lctx, sc = race.sc, cam = race.camX * PPM;
    g.drawImage(sc.sky, 0, 0);
    tile(g, sc.clouds, cam * 0.03 + race.t * 3, 4, LW * 2);
    tile(g, sc.hillsFar, cam * 0.06, 14, LW);
    tile(g, sc.hillsNear, cam * 0.12, 24, LW);
    const crowdV = race.gateOpen && (race.dist - race.player.x < 500 || race.phase === 'finish') ? Math.floor(race.t * 6) % 2 : 0;
    tile(g, sc.stand[crowdV], cam * 0.45, 64, 320);
    // infield strip
    g.fillStyle = '#5a8a44'; g.fillRect(0, 112, LW, 10);
    // far rail
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 113, LW, 2);
    g.fillStyle = '#c8c8c8'; g.fillRect(0, 115, LW, 1);
    for (let m = Math.floor(race.camX - 12); m < race.camX + 20; m++) {
      if (m % 3) continue;
      const x = wx(race, m);
      g.fillStyle = '#e8e8e8'; g.fillRect(x, 113, 2, 9); g.fillStyle = '#9a9a9a'; g.fillRect(x + 1, 116, 1, 6);
    }
    // track
    tile(g, sc.track, cam, TRACK_TOP, LW * 2);
    // bend shading hint on track
    if (inBend(race, race.camX)) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, TRACK_TOP, LW, TRACK_BOT - TRACK_TOP); }
    // finish line
    const fx = wx(race, race.dist);
    if (fx > -10 && fx < LW + 10) {
      for (let y = TRACK_TOP; y < TRACK_BOT; y += 3) for (let k = 0; k < 2; k++) {
        g.fillStyle = (Math.floor((y - TRACK_TOP) / 3) + k) % 2 ? '#fff' : '#111';
        g.fillRect(fx + k * 3 - Math.round((y - TRACK_TOP) * 0.15), y, 3, 3);
      }
    }
    // start line
    const sx0 = wx(race, 0);
    if (sx0 > -10 && sx0 < LW + 10) { g.fillStyle = 'rgba(255,255,255,0.7)'; for (let y = TRACK_TOP; y < TRACK_BOT; y++) g.fillRect(sx0 - Math.round((y - TRACK_TOP) * 0.15), y, 1, 1); }

    // starting gate (back frame)
    const gateX = wx(race, 0.6);
    if (gateX > -80 && gateX < LW + 80) {
      g.fillStyle = '#2a6a3a'; g.fillRect(gateX - 60, TRACK_TOP + 2, 64, 6);
      g.fillStyle = '#3a8a4a'; g.fillRect(gateX - 60, TRACK_TOP + 2, 64, 2);
    }

    // drawables sorted by y
    const items = [];
    for (const r of race.runners) items.push({ y: laneY(race, r.lane), r });
    for (const hx of race.hurdleXs) {
      const x = wx(race, hx);
      if (x < -30 || x > LW + 30) continue;
      for (let l = 0; l < race.lanes; l++) items.push({ y: laneY(race, l) - 0.5, hurdle: x, l });
    }
    if (gateX > -80 && gateX < LW + 80) for (let l = 0; l < race.lanes; l++) items.push({ y: laneY(race, l) + 0.5, gate: gateX, l });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      if (it.r) drawRunner(race, it.r, it.y);
      else if (it.hurdle != null) {
        const hy = Math.round(it.y);
        g.drawImage(sc.hurdle, it.hurdle - 7 - Math.round((hy - TRACK_TOP) * 0.15), hy - 20);
      } else if (it.gate != null) {
        const gy = Math.round(it.y);
        const open = race.gateOpen;
        g.fillStyle = '#2a6a3a';
        g.fillRect(it.gate - 58, gy - 30, 2, 31); // back post
        g.fillStyle = '#3a8a4a';
        g.fillRect(it.gate, gy - 30, 3, 31);
        g.fillRect(it.gate - 58, gy - 30, 61, 2);
        if (!open) { g.fillStyle = '#e8e8e8'; g.fillRect(it.gate + 2, gy - 18, 2, 18); g.fillStyle = '#c03030'; g.fillRect(it.gate + 2, gy - 12, 2, 2); }
        else { g.fillStyle = '#e8e8e8'; g.fillRect(it.gate + 3, gy - 18, 7, 2); }
        g.fillStyle = '#ffffff'; g.fillRect(it.gate - 52, gy - 28, 6, 5);
      }
    }
    // particles
    for (const q of race.particles) {
      const x = Math.round(q.x - race.camX * PPM), y = Math.round(q.y);
      g.fillStyle = q.c; g.fillRect(x, y, 2, 2);
    }
    // near rail & posts with distance markers
    g.fillStyle = '#f4f4f4'; g.fillRect(0, TRACK_BOT + 2, LW, 3);
    g.fillStyle = '#b8b8b8'; g.fillRect(0, TRACK_BOT + 5, LW, 1);
    for (let m = Math.floor(race.camX - 12); m < race.camX + 20; m++) {
      if (m % 3) continue;
      const x = wx(race, m);
      g.fillStyle = '#ececec'; g.fillRect(x, TRACK_BOT + 2, 2, 12);
      g.fillStyle = '#a0a0a0'; g.fillRect(x + 1, TRACK_BOT + 6, 1, 8);
    }
    // foreground
    tile(g, sc.fore, cam * 1.0, TRACK_BOT + 8, LW * 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(0, TRACK_BOT + 2, LW, 3);
    // finish post
    if (fx > -20 && fx < LW + 20) {
      g.fillStyle = '#f0f0f0'; g.fillRect(fx + 2, TRACK_BOT - 60, 3, 76);
      g.fillStyle = '#d02020'; g.fillRect(fx - 3, TRACK_BOT - 66, 13, 9);
      g.fillStyle = '#fff'; g.fillRect(fx - 1, TRACK_BOT - 64, 9, 5);
      g.fillStyle = '#d02020'; g.fillRect(fx + 2, TRACK_BOT - 63, 3, 3);
    }
    // distance poles every 200m
    for (let d = 200; d < race.dist; d += 200) {
      const x = wx(race, race.dist - d);
      if (x < -20 || x > LW + 20) continue;
      g.fillStyle = '#f8f8f8'; g.fillRect(x, TRACK_BOT - 20, 2, 36);
      g.fillStyle = d === 400 ? '#e0c020' : '#2050c0'; g.fillRect(x - 6, TRACK_BOT - 30, 15, 10);
    }
  }

  function drawRunner(race, r, y) {
    const g = lctx;
    const x = wx(race, r.x);
    if (x < -70 || x > LW + 70) return;
    const gy = Math.round(y);
    // shadow
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(x - 40, gy - 1, 34, 2); g.fillRect(x - 36, gy, 26, 1);
    let img, oy = 0;
    if (r.jumpT >= 0) {
      const t = r.jumpT / JUMP_T;
      oy = Math.round(Math.sin(t * Math.PI) * 12);
      img = r.sprite.jump[t < 0.33 ? 0 : t < 0.7 ? 1 : 2];
    } else if (r.fallen) {
      img = r.sprite.frames[0];
    } else {
      const f = r.v < 0.5 ? 2 : Math.floor(((r.phase % 1) + 1) % 1 * 8);
      img = r.sprite.frames[f];
    }
    if (r.fallen) { g.globalAlpha = Math.max(0, 1 - (race.t % 0.4 < 0.2 ? 0.5 : 0)); }
    g.drawImage(img, x - 49, gy - 42 - oy);
    g.globalAlpha = 1;
    if (r.isPlayer || r.owned) {
      // marker arrow (yellow: you, cyan: your other runner)
      const ay = gy - 52 - oy + Math.round(Math.sin(race.t * 6));
      g.fillStyle = '#111'; g.fillRect(x - 21, ay - 1, 7, 5);
      g.fillStyle = r.isPlayer ? '#ffe040' : '#40e0f0'; g.fillRect(x - 20, ay, 5, 2); g.fillRect(x - 19, ay + 2, 3, 1); g.fillRect(x - 18, ay + 3, 1, 1);
    }
  }

  // ---------- HUD (native resolution) ----------
  const FONT = '"Lucida Console", "Courier New", monospace';
  function txt(s, x, y, size = 14, color = '#fff', align = 'left', bold = true) {
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillText(s, x + 2, y + 2);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function panel(x, y, w, h, a = 0.72) {
    ctx.fillStyle = `rgba(14,12,26,${a})`; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#f0e6c8'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.strokeStyle = '#000'; ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
  }
  function bar(x, y, w, h, frac, col, bg = '#222') {
    ctx.fillStyle = '#000'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = bg; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), h);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), 2);
  }

  function renderHUD(race) {
    const p = race.player;
    // world-space labels: distance pole numbers
    for (let d = 200; d < race.dist; d += 200) {
      const x = wx(race, race.dist - d);
      if (x < -20 || x > LW + 20) continue;
      txt(String(d), (x + 1.5) * S, (TRACK_BOT - 22) * S, 11, '#fff', 'center');
    }
    // runner number tags near horses
    race.runners.forEach((r, i) => {
      const x = wx(race, r.x); if (x < -40 || x > LW + 40) return;
      const y = laneY(race, r.lane);
      if (r.isPlayer) txt('YOU', (x - 17) * S, (y - 56) * S, 12, '#ffe040', 'center');
      else if (r.owned) txt(r.cfg.rider ? r.cfg.rider.split(' ')[0].toUpperCase() : 'OURS', (x - 17) * S, (y - 56) * S, 11, '#40e0f0', 'center');
    });

    // top bar
    panel(8, 8, 944, 58);
    const G = race.cfg;
    txt(`${G.name}`, 22, 32, 16, '#ffe9a8');
    txt(`${G.gradeName} · ${G.dist}m ${G.surface} · ${G.going}${G.hurdles ? ' · HURDLES' : ''} · ${Data.diff(G.difficulty).name}`, 22, 54, 12, '#cfc6e8', 'left', false);
    // minimap
    const mx = 400, mw = 380, my = 30;
    ctx.fillStyle = '#000'; ctx.fillRect(mx - 2, my - 2, mw + 4, 10);
    ctx.fillStyle = '#3a5a30'; ctx.fillRect(mx, my, mw, 6);
    for (const b of race.bends) { ctx.fillStyle = '#5a7a40'; ctx.fillRect(mx + b[0] / race.dist * mw, my, (b[1] - b[0]) / race.dist * mw, 6); }
    ctx.fillStyle = '#e0c020'; ctx.fillRect(mx + (race.dist - 400) / race.dist * mw, my, 2, 6);
    for (const hx of race.hurdleXs) { ctx.fillStyle = '#8a5a30'; ctx.fillRect(mx + hx / race.dist * mw, my - 1, 2, 8); }
    ctx.fillStyle = '#fff'; ctx.fillRect(mx + mw - 2, my - 6, 3, 18);
    const sorted = race.runners.slice().sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const r of sorted) {
      const px = mx + clamp(r.x / race.dist, 0, 1) * mw;
      const sz = r.isPlayer ? 10 : 7;
      ctx.fillStyle = '#000'; ctx.fillRect(px - sz / 2 - 1, my + 3 - sz / 2 - 1, sz + 2, sz + 2);
      ctx.fillStyle = r.isPlayer ? '#ffe040' : r.silks.c1; ctx.fillRect(px - sz / 2, my + 3 - sz / 2, sz, sz);
    }
    txt('BENDS', mx, 58, 10, '#9ab08a', 'left', false);
    txt('400m', mx + (race.dist - 400) / race.dist * mw, 58, 10, '#e0c020', 'center', false);
    // position & remaining
    const pos = position(race, p);
    txt(`${Career.placeStr(pos)}`, 870, 38, 26, pos === 1 ? '#ffe040' : '#fff', 'center');
    txt(`of ${race.runners.length}`, 870, 56, 11, '#cfc6e8', 'center', false);
    const rem = Math.max(0, Math.ceil(race.dist - p.x));
    txt(`${rem}m`, 940, 38, 14, '#fff', 'right');
    const tm = race.gateOpen ? Math.max(0, race.t - race.openT) : 0;
    txt(race.gateOpen ? tm.toFixed(1) + 's' : '--', 940, 56, 11, '#cfc6e8', 'right', false);

    // bottom HUD
    const by = 440;
    panel(8, by, 770, 92);
    // rhythm meter
    const rx = 24, ry = by + 30, rw = 330, rh = 22;
    txt('STRIDE  [SPACE]', rx, by + 22, 12, '#ffe9a8');
    ctx.fillStyle = '#000'; ctx.fillRect(rx - 2, ry - 2, rw + 4, rh + 4);
    ctx.fillStyle = '#2a2440'; ctx.fillRect(rx, ry, rw, rh);
    const w1 = p.window * 2.2 * rw, w0 = p.window * rw;
    ctx.fillStyle = '#3a6a8a'; ctx.fillRect(rx + rw / 2 - w1, ry, w1 * 2, rh);
    ctx.fillStyle = '#5ad85a'; ctx.fillRect(rx + rw / 2 - w0, ry, w0 * 2, rh);
    ctx.fillStyle = '#8af08a'; ctx.fillRect(rx + rw / 2 - w0, ry, w0 * 2, 3);
    const ph = (race.t / STRIDE_T) % 1;
    const run = race.phase === 'run' && !p.finished && !p.fallen;
    if (run) {
      const mxp = rx + ph * rw;
      ctx.fillStyle = '#000'; ctx.fillRect(mxp - 3, ry - 6, 6, rh + 12);
      ctx.fillStyle = '#fff'; ctx.fillRect(mxp - 2, ry - 5, 4, rh + 10);
    }
    if (race.rhythm.result && race.rhythm.resultT < 0.6) {
      const c = { perfect: '#7f7', good: '#8cf', miss: '#f66' }[race.rhythm.result];
      const lbl = race.rhythm.result === 'perfect' ? `PERFECT${race.stats.streak > 2 ? ' x' + race.stats.streak : ''}` : race.rhythm.result.toUpperCase();
      txt(lbl, rx + rw / 2, ry - 8 - race.rhythm.resultT * 20, 14, c, 'center');
      if (race.cheats.timingHint && race.rhythm.hint) {
        const hx = race.rhythm.hint === 'EARLY' ? rx + 40 : race.rhythm.hint === 'LATE' ? rx + rw - 40 : rx + rw / 2;
        txt(race.rhythm.hint === 'EARLY' ? '◀ EARLY' : race.rhythm.hint === 'LATE' ? 'LATE ▶' : race.rhythm.hint, hx, ry + rh + 2 + 14, 12, '#fc6', 'center');
      }
    }
    txt(`streak ${race.stats.streak}  best ${race.stats.bestStreak}`, rx, by + 82, 11, '#9a92b8', 'left', false);
    // stamina & momentum
    const sx = 380;
    txt('STAMINA', sx, by + 22, 12, '#ffe9a8');
    bar(sx, by + 30, 160, 14, p.stamina / 100, p.stamina > 50 ? '#5ad85a' : p.stamina > 22 ? '#e0c030' : '#e04040');
    txt('MOMENTUM', sx, by + 64, 12, '#ffe9a8');
    bar(sx, by + 70, 160, 10, p.momentum / 100, '#40b0f0');
    // pace
    const px0 = 560;
    txt('PACE  [←/→]', px0, by + 22, 12, '#ffe9a8');
    for (let i = 0; i < 3; i++) {
      const bx = px0 + i * 68, act = p.pace === i;
      ctx.fillStyle = '#000'; ctx.fillRect(bx - 2, by + 28, 64, 22);
      ctx.fillStyle = act ? ['#4a8ad8', '#5ab05a', '#e06030'][i] : '#2a2440'; ctx.fillRect(bx, by + 30, 60, 18);
      txt(PACE_NAME[i], bx + 30, by + 44, 11, act ? '#fff' : '#7a7298', 'center');
    }
    const wc = p.whipCount;
    txt(`WHIP [X] ${wc}/${WHIP_LIMIT}`, px0, by + 70, 12, wc >= WHIP_LIMIT ? '#f66' : wc >= WHIP_LIMIT - 2 ? '#fc6' : '#ddd');
    txt(race.hurdles ? 'JUMP [Z]' : 'LANE [↑/↓]', px0, by + 86, 11, '#9a92b8', 'left', false);
    if (race.hurdles) txt('LANE [↑/↓]', px0 + 110, by + 86, 11, '#9a92b8', 'left', false);
    // status chips
    const chips = [];
    if (Data.anyCheat(race.cheats)) chips.push(['CHEATS ON', '#e6f']);
    if (p.blocked) chips.push(['BOXED IN', '#f66']);
    if (p.drafting) chips.push(['DRAFTING', '#8cf']);
    if (inBend(race, p.x)) chips.push(['BEND: hug rail', '#fc6']);
    if (race.dist - p.x < 400 && !p.finished) chips.push(['FINAL 400m', '#ff5']);
    if (p.stamina < 25 && !p.finished) chips.push(['TIRING', '#f66']);
    if (race.hurdles && p.nextHurdle < race.hurdleXs.length) {
      const d = race.hurdleXs[p.nextHurdle] - p.x;
      if (d < 30) chips.push([`HURDLE ${Math.max(0, d).toFixed(0)}m`, d < 9 && d > 3 ? '#7f7' : '#fa5']);
    }
    chips.forEach((c, i) => {
      ctx.font = `bold 12px ${FONT}`;
      const w = ctx.measureText(c[0]).width + 16;
      const cx = 16 + chips.slice(0, i).reduce((a, cc) => { ctx.font = `bold 12px ${FONT}`; return a + ctx.measureText(cc[0]).width + 24; }, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(cx, 400, w, 24);
      ctx.strokeStyle = c[1]; ctx.lineWidth = 2; ctx.strokeRect(cx, 400, w, 24);
      txt(c[0], cx + 8, 417, 12, c[1]);
    });

    // banners / phases
    if (race.phase === 'intro') {
      panel(240, 170, 480, 130, 0.85);
      txt('UNDER STARTER\'S ORDERS', 480, 210, 20, '#ffe9a8', 'center');
      txt(`You ride ${p.name}`, 480, 238, 14, '#fff', 'center', false);
      txt('Press SPACE to load the gates', 480, 266, 13, '#9ad89a', 'center');
      txt('Then press SPACE the instant they open!', 480, 286, 12, '#cfc6e8', 'center', false);
    } else if (race.phase === 'gate' && !race.gateOpen) {
      txt('STEADY...', 480, 200, 30, '#fff', 'center');
      txt('Press SPACE when the gates open', 480, 228, 13, '#cfc6e8', 'center', false);
    } else if (race.phase === 'run' && race.phaseT < 1.2) {
      txt("THEY'RE OFF!", 480, 200, 34, '#ffe040', 'center');
    }
    if (race.banner) {
      const a = race.banner.t < 1 ? 1 : 1 - (race.banner.t - 1) / 0.4;
      ctx.globalAlpha = clamp(a, 0, 1);
      txt(race.banner.text, 480, 150 - race.banner.t * 10, 24, race.banner.c, 'center');
      ctx.globalAlpha = 1;
    }
    if (race.phase === 'finish') {
      const pp = position(race, p);
      txt(p.fallen ? 'UNSEATED' : pp === 1 ? 'WINNER!' : `FINISHED ${Career.placeStr(pp).toUpperCase()}`, 480, 170, 36, p.fallen ? '#f66' : pp === 1 ? '#ffe040' : '#fff', 'center');
    }
    if (paused) {
      panel(300, 180, 360, 150, 0.92);
      txt('PAUSED', 480, 220, 24, '#ffe9a8', 'center');
      txt('ESC / P  resume', 480, 256, 13, '#fff', 'center', false);
      txt('Q  forfeit race (finish last)', 480, 280, 13, '#f99', 'center', false);
      txt('M  toggle sound', 480, 304, 13, '#cfc6e8', 'center', false);
    }
    renderCoach(race);
  }

  function wrap(text, maxW, size) {
    ctx.font = `bold ${size}px ${FONT}`;
    const words = text.split(' '), lines = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }

  function renderCoach(race) {
    const pu = race.popup;
    if (!pu) return;
    const t = pu.t, dur = pu.dur;
    const slide = t < 0.25 ? 1 - t / 0.25 : t > dur - 0.3 ? (t - (dur - 0.3)) / 0.3 : 0;
    const ease = slide * slide;
    const cw = 52 * 3, chh = 92 * 3;
    const x = 960 - cw - 10 + ease * 200, y = 540 - chh - 4;
    // character
    const chars = Math.min(pu.text.length, Math.floor((t - 0.2) * 45));
    const talking = chars < pu.text.length && chars > 0 && Math.floor(t * 10) % 2 === 0;
    if (chars > pu.shown) { if (chars % 3 === 0) Sfx.blip(); pu.shown = chars; }
    const img = Sprites.coach(pu.pose, pu.expr, talking);
    // name plate & glow
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 20, y + chh - 6, cw - 40, 8);
    ctx.imageSmoothingEnabled = false;
    // shake when shouting
    const shake = pu.expr === 'shout' && t < 0.8 ? Math.round(Math.sin(t * 60) * 2) : 0;
    ctx.drawImage(img, x + shake, y, cw, chh);
    // speech bubble
    if (t > 0.15 && slide < 0.5) {
      const bw = 420;
      const lines = wrap(pu.text.slice(0, Math.max(0, chars)), bw - 32, 15);
      const allLines = wrap(pu.text, bw - 32, 15);
      const bh = 40 + allLines.length * 20;
      const bx = 960 - bw - 14 + ease * 200, byy = Math.max(74, y - bh - 18);
      ctx.fillStyle = '#000'; ctx.fillRect(bx - 3, byy - 3, bw + 6, bh + 6);
      ctx.fillStyle = '#fffaf0'; ctx.fillRect(bx, byy, bw, bh);
      ctx.fillStyle = '#b8202c'; ctx.fillRect(bx, byy, bw, 22);
      // tail pointing down to her head
      const tx = x + 70;
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(tx - 16, byy + bh); ctx.lineTo(tx + 4, y + 14); ctx.lineTo(tx + 8, byy + bh); ctx.fill();
      ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.moveTo(tx - 12, byy + bh - 3); ctx.lineTo(tx + 3, y + 8); ctx.lineTo(tx + 4, byy + bh - 3); ctx.fill();
      ctx.font = `bold 12px ${FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
      ctx.fillText(Data.COACH_NAME.toUpperCase(), bx + 10, byy + 16);
      ctx.font = `bold 15px ${FONT}`; ctx.fillStyle = '#1a1420';
      lines.forEach((l, i) => ctx.fillText(l, bx + 14, byy + 44 + i * 20));
    }
  }

  // ======================================================================
  //  Loop & input
  // ======================================================================
  const KEYMAP = {
    Space: 'space', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    KeyX: 'whip', ShiftLeft: 'whip', KeyZ: 'jump', KeyJ: 'jump', Escape: 'pause', KeyP: 'pause', KeyQ: 'quit', KeyM: 'mute',
  };
  function onKey(e) {
    const k = KEYMAP[e.code];
    if (!k) return;
    e.preventDefault();
    if (e.repeat) return;
    keyQ.push(k);
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    const race = R;
    if (!race) return;
    while (keyQ.length) {
      const k = keyQ.shift();
      if (k === 'pause') { paused = !paused; continue; }
      if (k === 'mute') { Sfx.toggleMute(); continue; }
      if (k === 'quit' && paused) { paused = false; forfeit(race); return; }
      if (!paused) playerInput(race, k);
    }
    if (!paused) {
      // fixed sub-steps for stable sim
      let acc = dt;
      while (acc > 0) { const h = Math.min(acc, 1 / 60); step(race, h); acc -= h; if (race.ended) return; }
      // camera
      const target = race.player.x;
      race.camX += (target - race.camX) * Math.min(1, dt * 8);
    }
    lctx.clearRect(0, 0, LW, LH);
    renderWorld(race);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(low, 0, 0, LW * S, LH * S);
    renderHUD(race);
  }

  function forfeit(race) {
    const p = race.player;
    p.fallen = true; p.forfeit = true;
        endRace(race);
  }

  function start(cfg, done) {
    cv = document.getElementById('raceCanvas');
    ctx = cv.getContext('2d');
    low = Sprites.makeCanvas(LW, LH); lctx = low.getContext('2d');
    R = setupRace(cfg); onDone = done; keyQ = []; paused = false;
    R.camX = 0;
    window.addEventListener('keydown', onKey);
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
    Sfx.resume(); Sfx.crowd(0.25);
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    window.removeEventListener('keydown', onKey);
    Sfx.crowd(0);
    R = null;
  }
  // touch / button input
  function press(k) { keyQ.push(k); }

  return { start, stop, press, simulate, marginText, PACE_NAME, _debug: () => R };
})();
