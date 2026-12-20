# Pixel Derby

A 2D pixel-art horse racing game with a full career mode and skill-based racing.
While you race, your coach, **Vera Blackwell**, pops up to tell you how disappointing you are. She does this even when you win.

![Race](docs/race.png)

## Play

No build step and no dependencies. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000. Progress autosaves to `localStorage`.

## Difficulty

Choose a difficulty when you start a career or a Quick Race. To change it mid-career, use the **Difficulty** button in the stable hub; the change applies from your next race.

| Level | Rivals | Rhythm window | Momentum fade | Starting money |
| --- | --- | --- | --- | --- |
| Casual | Much weaker fields and jockeys | Very wide | Very slow | $70,000 |
| Easy | Softer fields and jockeys | Wide | Slow | $55,000 |
| Normal | Standard | Standard | Standard | $40,000 |
| Hard | Stronger fields, sharper jockeys | Tight | Fast | $30,000 |

Casual and Easy also use a little less stamina and give your horse a small speed boost.

## Cheats & assists

Open **Cheats** from the title screen, the stable hub or Quick Race.

- **Race cheats** (toggles that apply to every race): Auto-Rhythm, Bottomless Tank (infinite stamina), Turbo Oats (+8% speed), Ghost Horse (no traffic), Auto-Jump, Bribed Stewards (no whip penalties), Mute the Coach (she gets one line about it).
- **Career toggles** (from the hub; they stay on for that career until you switch them off): Free Upgrades, Free Horses, Free Staff (no signing fees, wages or jockey prize cut), Free Entries, Free Stud Fees, No Upkeep, Iron Legs (no injuries), Never Tired (no fatigue), All-Access Pass (ignore reputation and rating limits) and Turbo Training (3x training gains).
- **Career boosts** (one-shot, from the hub): +$100,000, +$1,000,000, +20 reputation, max reputation, clear debt, heal and refresh all horses, max stats to potential, +10 potential, peak form, youth tonic (all horses age 3), jockey +5 levels, max jockey level, max hired jockey skill, free Elite Manager, max all facilities, fill the stable with free horses, and refresh the horse or jockey market.
- **Rhythm assists** (on by default, not counted as cheating): a **beat tick** sound right on the centre of the green zone, and **EARLY / LATE** hints after each non-perfect tap.

Races ridden with cheats on are marked on the results screen, and the coach notices.

## Staff & automation

Open the **Staff & Automation** tab.

- **Jockeys.** You can keep up to 4 hired jockeys. Each one rides up to 2 races a week and takes 8% of the prize money. They also cost a weekly wage and a signing fee. Their skill grows as they ride. Races ridden by a hired jockey are simulated. Races you ride yourself are played live.
- **Regular jockeys.** Open a horse and choose its regular jockey (you or a hired jockey). That rider is picked by default when you enter the horse, and the manager always books them when they're free.
- **Rest yourself.** Use **Rest me** on your card in the Staff tab to take no rides at all. Your entries are handed to free hired jockeys (or scratched if none is free), and the manager books jockeys only until you switch it off.
- **Two per race.** Up to two of your horses can run in the same race. Each needs a different rider. Your stablemate shows on track with a cyan marker.
- **Schedule manager.** There are three tiers: Junior Scheduler, Racing Secretary and Elite Racing Manager. Better managers choose better races and handle rest and training better. At the start of each week the manager lines up entries (and training, if you allow it).
- **Automation settings.** These cover everything from full manual control to full automation:
  - which horses the manager handles: none, the horses you tick, or all of them;
  - whether the manager sets training;
  - whether two of your horses may run in the same race;
  - who the manager books to ride: you on the best race, you whenever you're free, or hired jockeys only;
  - whether your own rides are played live or auto-ridden at your jockey level.

  Entries you make yourself are never overridden.

## Controls (race)

| Key | Action |
| --- | --- |
| `SPACE` | Break from the gate, then tap once per stride in the green zone |
| `←` / `→` (or `A`/`D`) | Pace: HOLD / CRUISE / PUSH |
| `↑` / `↓` (or `W`/`S`) | Change lanes |
| `X` (or `Shift`) | Whip (7 allowed; more gets you fined, 10 gets you disqualified) |
| `Z` (or `J`) | Jump (hurdle races) |
| `ESC` / `P` | Pause (`Q` while paused forfeits) |
| `M` | Mute |

On-screen buttons are available for touch devices.

## Skill-based racing

- **Gate break:** your reaction time when the gates open sets your start. Jumping early is a false start.
- **Stride rhythm:** perfect taps build momentum (up to +4% speed). Misses and double taps drain it. The perfect window depends on the horse's temperament and your jockey level.
- **Pace & stamina:** pushing burns stamina much faster, and an empty tank means your horse fades. Each horse has a best distance, so riding a sprinter over 2400m means saving energy.
- **Traffic:** a horse directly ahead gives you a draft (less stamina used) but can also box you in. On bends, outer lanes lose ground, so get near the rail.
- **Hurdles:** time your jumps. Hitting a hurdle costs speed and may unseat you.
- **Going and surface:** turf/dirt preference, ground conditions, and traits such as Mudlark, Late Kick and Bend Specialist all matter.

## Career mode

- Pick a stable name, silks and one of three starter horses.
- Each **24-week season** has Maiden → Class 4–1 → Listed → Group 3/2/1 races, plus the **Crown Cup** championship. Win the Spring Guineas, Grand Derby and Crown Cup with the same horse in one season for the **Triple Crown**.
- **Training plans** for each horse each week (sprint work, long gallops, gate practice, traffic drills, schooling, pool, hand walking, rest). Gains depend on potential, age, fatigue and your training facility. Overwork causes injuries.
- **Entries:** one race per horse each week. You ride every entry on race day.
- **Economy:** entry fees, purses split across the first places, weekly upkeep, stewards' fines. Stay in debt for 6 weeks and the bank takes the stable.
- **Reputation** unlocks higher grades. **Jockey XP** levels widen your rhythm window and strengthen the whip.
- **Market:** refreshes every 3 weeks. The scouting level sets how good the horses are and how accurate the potential estimates are.
- **Facilities:** Training Track, Vet Clinic, Stable Barn, Scouting Office, Breeding Barn (levels 1–5).
- **Breeding:** retire mares and stallions, then breed with your own stallions or paid studs. Foals arrive next season with inherited quality and traits.
- **Rival world:** 8 AI stables with about 90 persistent horses that race, improve, age and retire. Includes season standings (top 3 get a Crown Cup invitation), a trophy cabinet, season history and a news feed.

## Art

Every sprite is generated in code by `js/sprites.js`. Shapes are drawn on a low-res grid, then auto-shaded and outlined. That covers the galloping horses (8-frame cycle plus jump poses, 9 coat colours, socks and blazes), jockeys in your silks (6 patterns), the coach (a full-body woman in a suit, 5 poses × 5 expressions), trophies, hurdles and the scenery. Open `tools/model-viewer.html` to see the models.

## Code layout

| File | Purpose |
| --- | --- |
| `js/sprites.js` | Procedural pixel-art model generator |
| `js/data.js` | Names, grades, calendar features, training, traits, coach dialogue |
| `js/career.js` | Career state, economy, AI world, training, breeding, saves |
| `js/race.js` | Race simulation, AI riders, input, rendering, HUD, coach popups |
| `js/audio.js` | Synthesized sound effects (WebAudio) |
| `js/ui.js` | Menus, stable hub, results |
