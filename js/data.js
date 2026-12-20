'use strict';
const Data = (() => {
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Math.random().toString(36).slice(2, 10);

  const NAME_A = ['Midnight', 'Copper', 'Silent', 'Royal', 'Thunder', 'Velvet', 'Iron', 'Golden', 'Wild', 'Lucky', 'Northern', 'Crimson', 'Electric', 'Brave', 'Desert', 'Silver', 'Storm', 'Rapid', 'Gallant', 'Majestic', 'Shadow', 'Blazing', 'Polar', 'Cosmic', 'Highland', 'Scarlet', 'Rustic', 'Noble', 'Sapphire', 'Amber', 'Hidden', 'Restless', 'Dancing', 'Frosted', 'Ivory', 'Rogue', 'Solar', 'Lunar', 'Emerald', 'Distant'];
  const NAME_B = ['Comet', 'Dancer', 'Arrow', 'Legend', 'Spirit', 'Monarch', 'Echo', 'Rebel', 'Harbor', 'Mirage', 'Tempest', 'Banner', 'Rocket', 'Sonnet', 'Cipher', 'Ember', 'Falcon', 'Voyager', 'Duchess', 'Baron', 'Outlaw', 'Prophet', 'Lantern', 'Rhapsody', 'Gambit', 'Fortune', 'Thistle', 'Horizon', 'Whisper', 'Crusader', 'Paragon', 'Riddle', 'Cavalier', 'Serenade', 'Bandit', 'Meadow', 'Quartz', 'Signal', 'Vagabond', 'Zephyr'];
  const NAME_FUN = ['Oats Malone', 'Hay Fever', 'Neigh Sayer', 'Mane Event', 'Sir Gallops-a-Lot', 'Fetlock Holmes', 'Bridle Party', 'Unbridled Chaos', 'Carrot Top', 'Stable Genius', 'Mare Necessities', 'Furlong Shot', 'Not This Again', 'Second Opinion', 'Tax Refund', 'Spreadsheet', 'Mild Panic', 'Coach Is Watching', 'Late Again', 'Paperwork', 'Quiet Quitter', 'Overdraft', 'Pocket Lint', 'Lukewarm', 'Tuesday', 'Small Talk', 'Bad Decision', 'Plot Twist'];
  function horseName() { return Math.random() < 0.18 ? pick(NAME_FUN) : pick(NAME_A) + ' ' + pick(NAME_B); }

  const FIRST = ['Ava', 'Liam', 'Mia', 'Noah', 'Zara', 'Kai', 'Iris', 'Theo', 'Nina', 'Omar', 'Ruby', 'Felix', 'Lena', 'Hugo', 'Ines', 'Rafael', 'Maya', 'Sami', 'Tess', 'Jonah', 'Priya', 'Mateo', 'Elsa', 'Kofi'];
  const LAST = ['Hart', 'Quinn', 'Moreau', 'Okafor', 'Silva', 'Brennan', 'Novak', 'Castillo', 'Lindqvist', 'Tanaka', 'Reyes', 'Fairbanks', 'Ashdown', 'Kowalski', 'Mercer', 'Duval', 'Achebe', 'Romano', 'Holt', 'Vance'];
  const personName = () => pick(FIRST) + ' ' + pick(LAST);

  const RIVAL_STABLES = [
    { name: 'Blackwood Stables', silks: { c1: '#1c1c24', c2: '#e8c030', pattern: 'hoops' }, prestige: 0.95 },
    { name: 'Sterling Downs', silks: { c1: '#c8ccd8', c2: '#2040a0', pattern: 'sash' }, prestige: 0.85 },
    { name: 'Ironmoor Racing', silks: { c1: '#6a2a1a', c2: '#e0e0e0', pattern: 'stripes' }, prestige: 0.75 },
    { name: 'Goldcrest Farms', silks: { c1: '#e8b030', c2: '#205a30', pattern: 'diamond' }, prestige: 0.7 },
    { name: 'Ravensgate', silks: { c1: '#4a2a6a', c2: '#f0f0f0', pattern: 'halves' }, prestige: 0.6 },
    { name: 'Thornfield Bloodstock', silks: { c1: '#208a5a', c2: '#f0a0b0', pattern: 'hoops' }, prestige: 0.5 },
    { name: 'Silverlake Equine', silks: { c1: '#30a0d0', c2: '#ffffff', pattern: 'stripes' }, prestige: 0.4 },
    { name: 'Crown Valley', silks: { c1: '#a01830', c2: '#f0d040', pattern: 'sash' }, prestige: 0.3 },
  ];

  const SILK_COLORS = ['#d02030', '#1a50c0', '#208040', '#802090', '#f0d020', '#f07020', '#f0f0f0', '#1c1c24', '#30b0c0', '#e060a0', '#6a3a1a', '#a0d040'];
  const PATTERNS = ['solid', 'stripes', 'hoops', 'sash', 'diamond', 'halves'];

  const TRAITS = {
    quickStart: { name: 'Quick Starter', desc: 'Breaks from the gate faster.' },
    mudlark: { name: 'Mudlark', desc: 'Loves soft and heavy going.' },
    bendSpec: { name: 'Bend Specialist', desc: 'Loses less ground on bends.' },
    lateKick: { name: 'Late Kick', desc: 'Extra speed in the final 400m.' },
    freeSpirit: { name: 'Free Spirit', desc: 'Narrower rhythm window, bigger momentum gains.' },
    workhorse: { name: 'Workhorse', desc: 'Gets less tired from training.' },
    fragile: { name: 'Fragile', desc: 'More prone to injury.' },
    natJumper: { name: 'Natural Jumper', desc: 'Clears hurdles more cleanly.' },
    frontRunner: { name: 'Front Runner', desc: 'Drains less stamina while leading.' },
    whipShy: { name: 'Whip Shy', desc: 'Whip is less effective.' },
    ironLungs: { name: 'Iron Lungs', desc: 'Recovers a little stamina when held up.' },
  };
  const TRAIT_KEYS = Object.keys(TRAITS);

  // ----- grades -----
  const GRADES = {
    MDN: { name: 'Maiden', band: [20, 37], purse: 9000, fee: 150, rep: 0, repWin: 3, field: [6, 8], maiden: true },
    C4: { name: 'Class 4', band: [28, 46], purse: 15000, fee: 250, rep: 0, repWin: 4, field: [6, 8], maxRating: 48 },
    C3: { name: 'Class 3', band: [38, 56], purse: 26000, fee: 400, rep: 5, repWin: 5, field: [7, 8], maxRating: 58 },
    C2: { name: 'Class 2', band: [48, 66], purse: 42000, fee: 700, rep: 12, repWin: 7, field: [7, 8], maxRating: 68 },
    C1: { name: 'Class 1', band: [58, 74], purse: 68000, fee: 1200, rep: 20, repWin: 9, field: [8, 8], maxRating: 78 },
    L: { name: 'Listed', band: [64, 78], purse: 90000, fee: 2000, rep: 28, repWin: 11, field: [8, 8] },
    G3: { name: 'Group 3', band: [69, 82], purse: 160000, fee: 3500, rep: 38, repWin: 14, field: [8, 8] },
    G2: { name: 'Group 2', band: [74, 87], purse: 320000, fee: 6000, rep: 52, repWin: 18, field: [8, 8] },
    G1: { name: 'Group 1', band: [79, 93], purse: 750000, fee: 12000, rep: 68, repWin: 26, field: [8, 8] },
    CROWN: { name: 'Championship', band: [84, 97], purse: 2000000, fee: 25000, rep: 80, repWin: 40, field: [8, 8] },
  };
  const GRADE_ORDER = ['MDN', 'C4', 'C3', 'C2', 'C1', 'L', 'G3', 'G2', 'G1', 'CROWN'];
  // AI jockey skill by grade (0..1)
  const GRADE_SKILL = { MDN: 0.35, C4: 0.4, C3: 0.47, C2: 0.54, C1: 0.6, L: 0.65, G3: 0.7, G2: 0.75, G1: 0.82, CROWN: 0.88 };

  // Difficulty: scales rivals, your rhythm window, momentum fade, stamina use and starting money.
  const DIFFICULTY = {
    casual: { name: 'Casual', desc: 'Weaker rivals, huge rhythm window, slow momentum fade. Just enjoy the ride.', aiSkill: 0.6, field: -8, window: 1.8, decay: 0.45, miss: 0.4, drain: 0.88, speed: 1.02, money: 70000 },
    easy: { name: 'Easy', desc: 'Softer fields and a forgiving rhythm window.', aiSkill: 0.8, field: -4, window: 1.4, decay: 0.7, miss: 0.65, drain: 0.94, speed: 1.01, money: 55000 },
    normal: { name: 'Normal', desc: 'The intended challenge.', aiSkill: 1, field: 0, window: 1, decay: 1, miss: 1, drain: 1, speed: 1, money: 40000 },
    hard: { name: 'Hard', desc: 'Stronger fields, sharp jockeys, tight timing, less money.', aiSkill: 1.15, field: 4, window: 0.8, decay: 1.25, miss: 1.3, drain: 1.04, speed: 1, money: 30000 },
  };
  const diff = k => DIFFICULTY[k] || DIFFICULTY.normal;

  // ---- Cheats & assists (stored per browser, apply to every race) ----
  /** Career-wide cheat toggles, stored on the career save. */
  const CAREER_TOGGLES = {
    freeUpgrades: { name: 'Free Upgrades', desc: 'Facility upgrades cost nothing.' },
    freeHorses: { name: 'Free Horses', desc: 'Every horse on the market is free.' },
    freeStaff: { name: 'Free Staff', desc: 'No signing fees or wages for jockeys and managers.' },
    freeEntries: { name: 'Free Entries', desc: 'Race entry fees are waived.' },
    freeStuds: { name: 'Free Stud Fees', desc: 'Breed to any stallion for free.' },
    noUpkeep: { name: 'No Upkeep', desc: 'Weekly running costs are $0.' },
    noInjuries: { name: 'Iron Legs', desc: 'Your horses never get injured.' },
    noFatigue: { name: 'Never Tired', desc: 'Your horses never build up fatigue.' },
    allRaces: { name: 'All-Access Pass', desc: 'Ignore reputation and rating limits for entries.' },
    turboTraining: { name: 'Turbo Training', desc: 'Training gains are tripled.' },
  };
  const CHEATS = {
    autoRhythm: { name: 'Auto-Rhythm', desc: 'Every stride is a Perfect. You just steer.' },
    infStamina: { name: 'Bottomless Tank', desc: 'Your horse never runs out of stamina.' },
    turbo: { name: 'Turbo Oats', desc: 'Your horse runs 8% faster.' },
    ghost: { name: 'Ghost Horse', desc: 'Never boxed in; change lanes through other horses.' },
    autoJump: { name: 'Auto-Jump', desc: 'Hurdles are jumped for you, perfectly.' },
    whipAmnesty: { name: 'Bribed Stewards', desc: 'No whip fines or disqualifications.' },
    silence: { name: 'Mute the Coach', desc: 'Attempt to stop Vera talking during races. Attempt.' },
  };
  const ASSISTS = {
    beatTick: { name: 'Beat Tick', desc: 'A click on every beat, right in the middle of the green zone.', def: true },
    timingHint: { name: 'Early/Late Hints', desc: 'Shows whether a non-perfect tap was early or late.', def: true },
  };
  const CHEAT_KEY = 'pixelDerby_cheats';
  function cheats() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(CHEAT_KEY) || '{}'); } catch (e) { c = {}; }
    for (const k in ASSISTS) if (c[k] === undefined) c[k] = ASSISTS[k].def;
    return c;
  }
  function setCheat(k, v) { const c = cheats(); c[k] = v; localStorage.setItem(CHEAT_KEY, JSON.stringify(c)); return c; }
  const anyCheat = c => Object.keys(CHEATS).some(k => c[k]);

  // ---- Staff ----
  const MANAGER_TIERS = [
    { tier: 'novice', title: 'Junior Scheduler', q: 0.45, wage: 500, desc: 'Cheap. Picks reasonable races, sometimes over-races horses.' },
    { tier: 'seasoned', title: 'Racing Secretary', q: 0.72, wage: 1400, desc: 'Solid race selection and sensible rest.' },
    { tier: 'elite', title: 'Elite Racing Manager', q: 0.95, wage: 3500, desc: 'Finds the best spots, manages fatigue expertly, optimal training.' },
  ];
  const JOCKEY_MAX = 4;          // hired jockeys
  const JOCKEY_RIDES_PER_WEEK = 2;
  const MAX_OWN_PER_RACE = 2;
  const AUTO_DEFAULT = { scope: 'off', training: true, riders: 'best', doubles: true, simMine: false };

  const WEEKS_PER_YEAR = 24;
  const FEATURES = [
    { week: 3, name: 'Frostline Stakes', grade: 'L', dist: 1400, surface: 'turf' },
    { week: 5, name: 'Meadowbrook Trophy', grade: 'G3', dist: 2000, surface: 'turf' },
    { week: 6, name: 'Winter Novices Hurdle', grade: 'L', dist: 2400, surface: 'turf', hurdles: true },
    { week: 8, name: 'The Spring Guineas', grade: 'G1', dist: 1600, surface: 'turf', crown: 1 },
    { week: 9, name: 'Dustbowl Derby', grade: 'G3', dist: 1800, surface: 'dirt' },
    { week: 10, name: 'Copperfield Hurdle', grade: 'G2', dist: 2800, surface: 'turf', hurdles: true },
    { week: 12, name: 'The Grand Derby', grade: 'G1', dist: 2400, surface: 'turf', crown: 2 },
    { week: 13, name: 'Harbourside Listed', grade: 'L', dist: 1200, surface: 'dirt' },
    { week: 14, name: 'Sundial Sprint', grade: 'G3', dist: 1200, surface: 'dirt' },
    { week: 16, name: 'Ironclad Stakes', grade: 'G2', dist: 2000, surface: 'dirt' },
    { week: 17, name: 'Long Road Cup', grade: 'G2', dist: 3200, surface: 'turf' },
    { week: 18, name: 'The Champion Hurdle', grade: 'G1', dist: 3200, surface: 'turf', hurdles: true },
    { week: 20, name: 'The Golden Mile', grade: 'G1', dist: 1600, surface: 'dirt' },
    { week: 21, name: 'Lantern Sprint', grade: 'G1', dist: 1200, surface: 'turf' },
    { week: 22, name: 'Autumn Cup', grade: 'G2', dist: 2000, surface: 'turf' },
    { week: 24, name: 'The Crown Cup', grade: 'CROWN', dist: 2400, surface: 'turf', crown: 3 },
  ];
  const TRACKS = ['Ashford Park', 'Kestrel Downs', 'Marlow Heath', 'Brightwater', 'Oakridge', 'Saltmarsh', 'Highgate Vale', 'Ferncliff'];
  const DISTANCES = [1000, 1200, 1400, 1600, 1800, 2000, 2400, 2800, 3200];
  const GOINGS = ['Firm', 'Good', 'Good', 'Good to Soft', 'Soft', 'Heavy'];

  const PURSE_SPLIT = [0.58, 0.2, 0.1, 0.06, 0.03, 0.02, 0.01, 0];

  const TRAINING = {
    speed: { name: 'Sprint Work', main: 'speed', sub: 'accel', fatigue: 14, desc: '+Speed, +Accel' },
    stamina: { name: 'Long Gallops', main: 'stamina', sub: 'speed', fatigue: 13, desc: '+Stamina' },
    accel: { name: 'Gate Practice', main: 'accel', sub: 'agility', fatigue: 10, desc: '+Accel, +Agility' },
    agility: { name: 'Traffic Drills', main: 'agility', sub: 'temperament', fatigue: 9, desc: '+Agility, +Temperament' },
    jumping: { name: 'Schooling', main: 'jumping', sub: 'agility', fatigue: 12, desc: '+Jumping' },
    bond: { name: 'Hand Walking', main: 'temperament', sub: null, fatigue: -8, desc: '+Temperament, light' },
    swim: { name: 'Pool Session', main: 'stamina', sub: null, fatigue: -6, desc: 'Light stamina, recovery', mult: 0.45 },
    rest: { name: 'Rest', main: null, sub: null, fatigue: -28, desc: 'Big fatigue recovery' },
  };

  const FACILITIES = {
    training: { name: 'Training Track', desc: 'Improves training gains (+15%/lvl).' },
    vet: { name: 'Vet Clinic', desc: 'Faster recovery, fewer and shorter injuries.' },
    stables: { name: 'Stable Barn', desc: 'Room for more racehorses (2 + level).' },
    scouting: { name: 'Scouting Office', desc: 'Better market horses and accurate potential reads.' },
    breeding: { name: 'Breeding Barn', desc: 'Room for broodmares/stallions; better foals.' },
  };
  const FAC_COST = [0, 15000, 45000, 120000, 300000];

  const STUDS = [
    { name: 'Grand Tempest', fee: 15000, q: 62 },
    { name: 'Velvet Monarch', fee: 40000, q: 72 },
    { name: 'Northern Paragon', fee: 90000, q: 80 },
    { name: 'Cosmic Crusader', fee: 200000, q: 87 },
    { name: 'Royal Riddle', fee: 450000, q: 93 },
  ];

  // ======================================================================
  //  COACH — Vera Blackwell. She is never satisfied.
  // ======================================================================
  const COACH_NAME = 'Coach Vera Blackwell';
  const C = {
    intro: [
      "I've seen better posture on a sack of feed. Let's get this over with.",
      "Try not to embarrass me. More than usual.",
      "Remember: I'm judging. I'm always judging.",
      "The horse is ready. You, I'm less sure about.",
      "If you fall off, at least fall off with conviction.",
    ],
    gateGood: [
      "Decent break. Don't let it go to your head, there's nothing up there to stop it.",
      "Oh, you pressed a button at the right time. Shall I alert the press?",
      "A good start. Now watch you waste it.",
    ],
    gateBad: [
      "Were you waiting for a written invitation?!",
      "The gates OPENED. That's the cue. That's the whole sport!",
      "My grandmother breaks faster and she's been dead for six years.",
      "Slow start. Of course. Why would today be different?",
    ],
    falseStart: [
      "You jumped before the gate?! The GATE was still SHUT!",
      "Patience is a virtue. One of the many you lack.",
    ],
    perfect: [
      "Perfect stride? The horse did that. You were just luggage.",
      "Lucky. Do it a hundred more times and I'll stop sighing.",
      "Fine. That one was acceptable. Don't get used to hearing that.",
      "Oh good, you found the rhythm. Took you long enough.",
      "That was barely perfect. There's perfect, and there's YOU perfect.",
    ],
    streak: [
      "A streak? Wow. A metronome could do that and it doesn't need lunch.",
      "Keep it up. Statistically, you'll ruin it any second now.",
      "Rhythm! Finally! Was that so hard? Don't answer.",
    ],
    miss: [
      "OFF THE BEAT. Are you riding a horse or tapping out Morse code?",
      "That horse has better rhythm than you, and it has hooves for hands.",
      "Feel the stride! FEEL IT! You feel nothing, don't you?",
      "Were you even trying on that one?",
      "Stop mashing. This isn't an arcade. Well — it is, but act like it isn't.",
    ],
    leading: [
      "You're leading. Which means everyone gets a perfect view of your terrible posture.",
      "In front? Don't look so smug. It's a long way home.",
      "Leading means nothing until the line. Ask anyone who's lost from the front. Ask YOU, probably.",
      "You're first. The bar was on the floor and you barely stepped over it.",
      "Yes, yes, you're in front. Sit still and stop grinning.",
    ],
    midpack: [
      "Middle of the pack. Middle of the road. Middle of my patience.",
      "Average. You're the beige wallpaper of horse racing.",
      "Are you planning to MOVE, or is this a scenic tour?",
    ],
    trailing: [
      "Is this a race or a funeral procession?!",
      "I can see the leaders. Can you? No? That's the PROBLEM.",
      "You're so far back you're in a different postcode.",
      "Did you take a wrong turn? The race is THAT way.",
      "I've seen glaciers with more urgency.",
    ],
    blocked: [
      "You're boxed in! Find a gap! A GAP! You know, empty space? Like your head?",
      "Staring at another horse's rear isn't a strategy!",
      "Switch lanes! Up, down, anything! Do SOMETHING!",
    ],
    noGap: [
      "There's no gap there! Use your eyes. You do have eyes?",
      "Wrong lane, genius. It's occupied.",
    ],
    tiring: [
      "Your horse is cooked! You pushed too early, didn't you? DIDN'T YOU?",
      "Out of gas. Who could have predicted this? Me. I predicted this.",
      "Running on fumes. Much like your career.",
    ],
    pushEarly: [
      "Pushing already? This isn't a sprint. Well — it might be. Check the distance, genius!",
      "Save some gas! The finish line isn't HERE!",
    ],
    whip: [
      "Easy with the whip, cowboy.",
      "Whip harder, think harder. Oh, wait.",
      "Whipping won't fix your timing.",
    ],
    whipOver: [
      "The STEWARDS are watching! Put the whip DOWN!",
      "That's too many! Do you WANT a fine? Because that's how you get a fine!",
    ],
    bend: [
      "Bend coming. Get on the rail or enjoy running the scenic route.",
      "Wide on the turn?! You're running extra meters for FUN?",
    ],
    hurdleGood: [
      "Cleared it. The horse jumped; you just held on.",
      "Okay, nice jump. Mild applause. Very mild.",
    ],
    hurdleBad: [
      "You CLATTERED it! That fence has a family, you know!",
      "That was less of a jump and more of a negotiation.",
      "Jump BEFORE the hurdle! Before! It's in the name — no it isn't. Still!",
    ],
    fall: [
      "...I'm not even going to say anything. *pinches bridge of nose*",
      "You FELL OFF. In a horse race. The ONE thing.",
    ],
    finalStretch: [
      "Final furlongs! This is where champions are made. So, not here.",
      "Last stretch! Give it EVERYTHING! Or at least give it something!",
      "If you've been saving energy, now would be a GREAT time to tell your horse.",
      "Home straight! Ride like you mean it for once in your life!",
    ],
    idle: [
      "Heels down. Head up. Stop slouching. Breathe. No, not like that.",
      "I'm writing notes. They're all bad.",
      "Do you know how much this horse costs? More than your opinions.",
      "I left a perfectly good brunch for this.",
      "Your elbows are flapping. You look like a confused pigeon.",
      "Watch the rhythm bar. It's the big obvious thing. The BIG. OBVIOUS. THING.",
      "Sit lower. Lower. That's not lower, that's just sadder.",
      "My clipboard has more race sense than you.",
      "Are you riding or reading a menu?",
      "You're not here to enjoy yourself.",
    ],
    win: [
      "You won. Against THAT field? A pony club could've won that.",
      "First place. Your form was a disaster, but sure, enjoy your little trophy.",
      "A win. I suppose. You were sloppy on the bend, sloppy on the stride, and sloppy in general.",
      "Congratulations. Now let's never ride like that again. Because it was awful.",
      "You won by luck, by horse, and by the others being worse. Mostly the horse.",
      "Don't smile. Winners who smile get complacent. You're ALREADY complacent.",
    ],
    bigWin: [
      "You won a feature race, and I've never been less impressed by a victory.",
      "A big win. The horse deserves a statue. You deserve a stern talking-to.",
      "Yes, the crowd is cheering. They're cheering the HORSE.",
    ],
    place: [
      "Second? Second is the first loser. Write that down. On your forehead.",
      "On the podium but not on top. The worst kind of almost.",
      "So close. And yet, so very, very you.",
      "Placed. Lovely. Shall I frame the participation ribbon too?",
    ],
    lose: [
      "That was the worst ride I've seen since... your last ride.",
      "I've seen more race-craft at a petting zoo.",
      "Somewhere, a horse is weeping because you rode it. That horse is right there.",
      "We'll be watching the replay. All of it. Frame by frame. Bring tissues.",
      "If mediocrity were an event, you'd still finish fourth.",
    ],
    last: [
      "LAST. Dead last. Even the horse looks embarrassed.",
      "Last place. You couldn't have done worse if you'd tried. Did you try? It's unclear.",
      "I'm going to need a minute. Or a year.",
    ],
    dq: [
      "DISQUALIFIED. For whip abuse. I said EASY. Do you not hear words?",
    ],
    dnf: [
      "Did not finish. Did not impress. Did not surprise me.",
    ],
    hub: [
      "Another week, another chance for you to disappoint me.",
      "I reviewed your race tape. I need new eyes now.",
      "The stable smells like hay and unmet expectations.",
      "Your horses train harder than you do. One of them looked at me with pity.",
      "Your finances are a horror story. I read it before bed. I didn't sleep.",
      "I've drafted a list of your strengths. It's a Post-it. It's blank.",
      "Rest days are for people who've earned them. So, not you.",
      "Reputation? You have one. It's just not the good kind.",
    ],
    hubBroke: [
      "You're nearly broke. Inspiring. Like a cautionary tale.",
      "Money's tight. Maybe sell your autograph. Oh wait, no one wants it.",
    ],
    hubWinning: [
      "Winning a few races doesn't make you good. It makes you lucky with a pulse.",
      "Don't read the newspapers. They're being far too nice about you.",
    ],
    train: [
      "Training? Good. Do it properly for once.",
      "The horse will improve. Whether YOU will is another matter.",
    ],
    buy: [
      "You bought a horse. I hope it came with a better jockey.",
      "Interesting purchase. 'Interesting' is not a compliment.",
    ],
    sell: [
      "Sold. Lucky horse. It escaped.",
    ],
    cheated: [
      "You won. With CHEATS. I've never been prouder. That was sarcasm. I've never been less proud.",
      "Congratulations on beating a field of honest horses with a cheat code. Truly a hero.",
      "Was that a horse race or a software exploit? Don't answer.",
      "I saw the turbo oats. EVERYONE saw the turbo oats.",
    ],
    cheatedLose: [
      "You CHEATED and STILL lost. I'm almost impressed. Almost.",
      "All those cheats and that's the result? Remarkable. Remarkably bad.",
    ],
    resting: [
      "A day off. For you. Because sitting on a horse was SO exhausting.",
      "Rest, then. Someone competent will ride. For once.",
      "Taking a break? From what, exactly? Winning? You never started.",
    ],
    silenced: [
      "Oh, you think a cheat can mute ME? Adorable. I'll be watching. Silently. Judgmentally.",
      "Muted? Fine. Just imagine everything I'm not saying. It's worse.",
    ],
    cheatMenu: [
      "Cheats. Of course. Why earn anything when you can just... not?",
      "Go ahead. Cheat. I'll be writing it all down.",
      "In my day we lost honestly.",
    ],
    yearEnd: [
      "Another season over. I've aged a decade. You've learned nothing.",
      "Season review: there's room for improvement. The room is enormous. It's a stadium.",
    ],
  };
  const COACH_STYLE = {
    intro: ['crossed', 'glare'], gateGood: ['crossed', 'smirk'], gateBad: ['point', 'shout'], falseStart: ['point', 'shout'],
    perfect: ['clipboard', 'smirk'], streak: ['crossed', 'eyeroll'], miss: ['point', 'shout'], leading: ['hips', 'smirk'],
    midpack: ['crossed', 'scowl'], trailing: ['point', 'shout'], blocked: ['point', 'shout'], noGap: ['facepalm', 'scowl'],
    tiring: ['facepalm', 'shout'], pushEarly: ['point', 'scowl'], whip: ['crossed', 'eyeroll'], whipOver: ['point', 'shout'],
    bend: ['point', 'scowl'], hurdleGood: ['clipboard', 'eyeroll'], hurdleBad: ['facepalm', 'shout'], fall: ['facepalm', 'glare'],
    finalStretch: ['point', 'shout'], idle: ['clipboard', 'glare'], win: ['crossed', 'scowl'], bigWin: ['hips', 'eyeroll'],
    place: ['crossed', 'glare'], lose: ['facepalm', 'scowl'], last: ['facepalm', 'shout'], dq: ['point', 'shout'], dnf: ['facepalm', 'glare'],
    hub: ['clipboard', 'glare'], cheated: ['facepalm', 'glare'], cheatedLose: ['facepalm', 'shout'], silenced: ['crossed', 'smirk'], resting: ['hips', 'eyeroll'], cheatMenu: ['clipboard', 'eyeroll'], hubBroke: ['hips', 'scowl'], hubWinning: ['crossed', 'eyeroll'], train: ['clipboard', 'scowl'],
    buy: ['crossed', 'eyeroll'], sell: ['hips', 'smirk'], yearEnd: ['clipboard', 'glare'],
  };
  const lastLine = {};
  function coachLine(cat) {
    const arr = C[cat] || C.idle;
    let l;
    do { l = pick(arr); } while (arr.length > 1 && l === lastLine[cat]);
    lastLine[cat] = l;
    const st = COACH_STYLE[cat] || ['crossed', 'scowl'];
    return { text: l, pose: st[0], expr: st[1], cat };
  }

  return {
    MANAGER_TIERS, JOCKEY_MAX, JOCKEY_RIDES_PER_WEEK, MAX_OWN_PER_RACE, AUTO_DEFAULT, CHEATS, ASSISTS, cheats, setCheat, anyCheat, DIFFICULTY, diff, rand, randi, pick, clamp, uid, horseName, personName, RIVAL_STABLES, SILK_COLORS, PATTERNS, TRAITS, TRAIT_KEYS,
    GRADES, GRADE_ORDER, GRADE_SKILL, WEEKS_PER_YEAR, FEATURES, TRACKS, DISTANCES, GOINGS, PURSE_SPLIT, TRAINING,
    FACILITIES, FAC_COST, STUDS, CAREER_TOGGLES, COACH_NAME, coachLine,
  };
})();
