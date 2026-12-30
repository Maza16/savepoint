// Lifted from memory-card/page.html as it is: the lines, the plan and the covers of today's story
window.MCCovers = (y, G, count) => {
const n = v => Math.round(v).toLocaleString('en-US'), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), hrs = m => n(m / 60);
const hash = t => [...t].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], topWd = y.weekdays.indexOf(Math.max(...y.weekdays)), T = y.t, byTime = y.byTime;
const sv = k => y.saves.find(s => s.k === k), top = y.order.rank.slice(0, 5).map(k => ({ name: G[k].n, minutes: sv(k).min, sessions: sv(k).ses, unlocks: sv(k).un })), top1 = top[0];
const R = { year: y.year, user: { name: count.who }, weekdays: y.weekdays, completions: y.order.done, rarest: y.order.rare.map(k => ({ pct: sv(k).rar.pct })), dayPart: y.dayPart, streak: y.streak, bestDay: { unlocks: y.best?.u }, first: y.first, partial: !!y.asOf, top };
const YEARS = { length: count.of }, slotNo = count.no, plats = Object.values(T.byPlatform).filter(Boolean), daysSoFar = y.asOf ? Math.round((Date.parse(y.asOf) - Date.UTC(y.year, 0, 1)) / 864e5) + 1 : y.heat.length;
let wide = false;
        const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
        const shuffled = (list, r) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
        const WHO = hash(R.user.name), SEED = hash(`${R.year}·${R.user.name}`);
        const sg = i => i % 2 ? 1 : -1;
        // Where a piece starts from: (index, random) → the custom properties of the `sin` keyframe
        const MOVES = [() => ({ dy: '30px' }), () => ({ dy: '-30px' }), () => ({ dx: '-46px', dy: '0px' }), () => ({ dx: '46px', dy: '0px' }), i => ({ dx: `${sg(i) * 46}px`, dy: '0px' }),
            i => ({ dy: '24px', dr: `${sg(i) * 5}deg` }), () => ({ dy: '0px', ds: 0.8 }), () => ({ dy: '-8px', rx: '-78deg' }), i => ({ dy: '0px', ry: `${sg(i) * 72}deg` }), () => ({ dy: '36px', dr: '-6deg', ds: 0.9 }),
            (i, r) => ({ dx: `${Math.round(r() * 110 - 55)}px`, dy: `${Math.round(r() * 80 - 40)}px`, dr: `${Math.round(r() * 22 - 11)}deg` }), () => ({ dx: '120px', dy: '0px' })];
        const POPS = [() => ({ dy: '0px', ds: 0.55 }), i => ({ dy: '0px', ry: `${sg(i) * 90}deg` }), () => ({ dy: '-48px', ds: 1 }), i => ({ dy: '0px', dr: `${sg(i) * 14}deg`, ds: 0.5 }), () => ({ dy: '42px', ds: 0.9 }), () => ({ dy: '0px', rx: '90deg', ds: 1 }),
            (i, r) => ({ dx: `${Math.round(r() * 90 - 45)}px`, dy: `${Math.round(r() * 90 - 45)}px`, ds: 0.7 })];
        const YRS = [{ dy: '0px', ds: 1.14 }, { dx: '-80px', dy: '0px', ds: 1 }, { dy: '0px', ds: 0.5 }, { dy: '70px', ds: 1 }, { dy: '0px', dr: '-8deg', ds: 1.25 }, { dy: '0px', rx: '80deg', ds: 1 }];
        const WIPES = ['inset(0 100% 0 0)', 'inset(0 0 0 100%)', 'inset(0 50% 0 50%)'];
        const EASES = ['cubic-bezier(.2, .7, .2, 1)', 'cubic-bezier(.3, 1.45, .45, 1)', 'cubic-bezier(.16, 1, .3, 1)'];
        // Shapes the cover arrives or leaves through: clip-path, closed → open
        const MASKS = [...['0% 0%', '100% 0%', '0% 100%', '100% 100%'].map(c => [`circle(0% at ${c})`, `circle(150% at ${c})`]), ['circle(0% at 50% 50%)', 'circle(75% at 50% 50%)'],
            ['inset(0 100% 0 0)', 'inset(0 0 0 0)'], ['inset(0 0 0 100%)', 'inset(0 0 0 0)'], ['inset(100% 0 0 0)', 'inset(0 0 0 0)'], ['inset(0 0 100% 0)', 'inset(0 0 0 0)'],
            ['inset(0 50% 0 50%)', 'inset(0 0 0 0)'], ['inset(50% 0 50% 0)', 'inset(0 0 0 0)'],
            ['polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%)', 'polygon(50% -100%, 200% 50%, 50% 200%, -100% 50%)'],
            ['polygon(0% 0%, 0% 0%, -60% 100%, -60% 100%)', 'polygon(0% 0%, 160% 0%, 100% 100%, -60% 100%)'], ['polygon(100% 0%, 100% 0%, 160% 100%, 160% 100%)', 'polygon(100% 0%, -60% 0%, 0% 100%, 160% 100%)']];
        const KINDS = ['rise', 'slam', 'flip', 'side', 'drop', 'spin', 'fill', 'skew', 'blur', 'pop', 'roll', 'wave', 'stretch', 'type', 'glitch', 'peel'];
        const SHAPES = ['circle', 'ring', 'quarter', 'half', 'pill', 'square', 'tri', 'plus', 'star', 'blocks'];
        const INKS = [['rgba(9, 11, 18, 0.16)', 'rgba(255, 255, 255, 0.3)'], ['rgb(var(--a))', 'rgba(255, 255, 255, 0.1)'], ['rgba(var(--a), 0.6)', 'rgba(0, 0, 0, 0.28)'],
            ['rgba(var(--a), 0.85)', 'rgba(9, 11, 18, 0.08)'], ['rgba(255, 255, 255, 0.12)', 'rgba(var(--a), 0.5)']];       // shape colours per cover colouring
        const shapesHtml = (r, spots, inks, [s0, s1], drift) => shuffled(spots, r).slice(0, drift ? 2 : 3).map(([x, y], j) => {
            const size = Math.round(s0 + r() * (s1 - s0));
            return `<span class="shp" style="--x:${x + Math.round(r() * 12 - 6)}%;--y:${y + Math.round(r() * 12 - 6)}%;--s:${size}cqmin;--r:${Math.round(r() * 360)}deg;--j:${j};--sc:${inks[j % inks.length]};--mx:${Math.round((r() - 0.5) * drift)}px;--my:${Math.round((r() - 0.5) * drift)}px;--mr:${Math.round((r() - 0.5) * (drift ? 70 : 24))}deg;--sd:${(7 + r() * 5).toFixed(1)}s"><i class="${SHAPES[Math.floor(r() * SHAPES.length)]}"></i></span>`;
        }).join('');
        // The lines, one per cover. Each slide has a pool of whole lines ([fits this year?, text]) and a second kind put
        // together from a fact (a number of the year) and a tag (a short closing phrase), so the pools multiply. Every owner
        // has their own order of every pool (shuffled by name) and walks it by year: two owners never share an order, and
        // one owner's neighbouring years never open a slide alike. Written to no one in particular, so they read right to
        // the owner and to a visitor. <b> marks the word in the highlight colour
        const B = v => `<b>${v}</b>`, short = g => g && g.name.length <= 24, wk = R.weekdays.filter(Boolean).length > 1, Y = B(R.year), nm = B(esc(top1?.name ?? ''));
        const dn = R.completions.length, rr = R.rarest.length, r0 = R.rarest[0], dayPct = Math.round(100 * T.activeDays / Math.max(daysSoFar, 1)), wd = WEEKDAYS[topWd], part = esc(R.dayPart?.label ?? '');
        const ANY = ['Well played.', 'Not bad at all.', 'Worth it.', 'Good times.', 'Respect.', 'Quite a run.', 'No regrets.', 'Time well spent.', 'Remember this.', 'And it shows.', 'Proper effort.', 'Solid.',
            'Nicely done.', 'That counts.', 'Keep that energy.', 'On the record.'];
        const LINES = {
            year: { whole: [[1, `${Y}. Press start.`], [1, `One year. One card. ${Y}.`], [T.unlocks >= 100, `${B(n(T.unlocks))} unlocks. Every one earned.`], [T.activeDays >= 60, `${B(T.activeDays)} days of showing up.`],
                [1, `Save file found: ${Y}.`], [1, `A year well played.`], [T.games >= 20, `${B(T.games)} games. No regrets.`], [T.minutes >= 6000, `${B(hrs(T.minutes))} hours. Worth every minute.`],
                [1, `Slot ${B(slotNo)}. Here is what got saved.`], [T.unlocks < 40, `A small year. It still counts.`], [R.partial, `Still going. ${Y} so far.`], [!R.partial, `Rewind to ${Y}.`],
                [!R.partial, `Remember ${Y}? The card does.`], [T.newGames >= 10, `${B(T.newGames)} new games. Curiosity wins.`], [1, `Now loading: ${Y}.`], [T.unlocks >= 40, `Progress is progress. ${B(n(T.unlocks))} times.`],
                [1, `${Y}: the highlights.`], [1, `Insert card. Load ${Y}.`], [1, `${Y}, played back.`], [!R.partial, `Twelve months. One save.`], [1, `This is ${Y} in games.`], [1, `Ready? ${Y} starts here.`],
                [1, `A year of play, saved.`], [1, `${Y}. All of it counted.`], [1, `New year unlocked: ${Y}.`], [1, `Chapter ${Y}.`], [1, `The ${Y} file is open.`], [1, `Loading save ${B(slotNo)} of ${YEARS.length}.`],
                [T.activeDays >= 30, `${Y} had some good days.`], [1, `Checkpoint reached: ${Y}.`], [1, `Here comes ${Y}.`], [R.partial, `The year so far, in play.`], [R.partial, `Not finished. Already good.`],
                [1, `${Y}: no cutscenes skipped.`], [1, `Played, counted, saved.`], [1, `It all started with one unlock.`], [1, `${Y}. Roll the tape.`], [1, `Continue from ${Y}.`], [!R.partial, `${Y}: the full run.`],
                [1, `Every session left a mark.`], [1, `What a year looks like, saved.`], [T.unlocks < 40, `Quiet year. Good year.`], [1, `Player one: ready.`], [1, `${Y}. Nothing skipped.`], [1, `Boot up ${Y}.`],
                [T.games >= 10, `A year, ${B(T.games)} games deep.`], [!R.partial, `Looking back at ${Y}.`], [1, `The story of ${Y}.`]],
              fact: [[T.unlocks >= 40, `${B(n(T.unlocks))} unlocks.`], [T.activeDays >= 20, `${B(T.activeDays)} days played.`], [T.games >= 5, `${B(T.games)} games.`], [T.minutes >= 600, `${B(hrs(T.minutes))} hours.`],
                [T.newGames >= 3, `${B(T.newGames)} new games.`], [T.sessions >= 20, `${B(n(T.sessions))} sessions.`], [plats.length > 1, `${B(plats.length)} platforms.`],
                [T.unlocks >= 40, `${B(n(T.unlocks))} achievements.`], [T.activeDays >= 20, `${B(T.activeDays)} play days.`], [T.minutes >= 600, `${B(hrs(T.minutes))} hours of play.`], [T.games >= 5, `${B(T.games)} games touched.`]],
              tag: ['Every one earned.', 'That adds up.', 'Here is the proof.', 'It all counts.', 'Press start.', 'Roll the tape.', 'No shortcuts.', 'A year well played.', 'The card remembers.', 'Now watch.',
                'That is commitment.', 'Progress is progress.', 'Saved for good.', 'One year.', 'All of it real.', 'Here is how.', 'Not by accident.', 'Count them.', 'A good start.', 'That is a year.'] },
            top: { whole: [[1, `One game ran the year.`], [short(top1), `${nm}. Obviously.`], [top1?.minutes >= 600, `${B(hrs(top1?.minutes))} hours in one world.`], [1, `Favourites earn their spot.`],
                [1, `The save that kept getting loaded.`], [short(top1), `Top of the stack: ${nm}.`], [top1?.sessions >= 10, `${B(top1?.sessions)} sessions. Always one more.`], [1, `Some games just stick.`],
                [top1?.unlocks >= 20, `${B(top1?.unlocks)} unlocks from a single game.`], [byTime, `This one got the hours.`], [short(top1), `Player’s choice: ${nm}.`], [1, `Hard to put down. Clearly.`],
                [1, `Time well spent looks like this.`], [R.top.length > 2, `${B(R.top.length)} games made the cut. One led.`], [1, `The main character of ${Y}.`], [short(top1), `${nm}. Again and again.`],
                [short(top1), `No contest. ${nm}.`], [short(top1), `${nm} had the year.`], [byTime, `Played most. Loved most.`], [1, `The one worth coming back to.`], [1, `Always one more session.`], [1, `First pick. Every time.`],
                [top1?.minutes >= 600, `Just one more hour. Repeatedly.`], [1, `The comfort game.`], [1, `Some worlds are hard to leave.`], [R.top.length > 1, `Number one, by a distance.`], [R.top.length > 2, `The shortlist of ${Y}.`],
                [1, `Good taste, on record.`], [1, `Loaded more than any other.`], [1, `Home screen regular.`], [short(top1), `${Y} belonged to ${nm}.`], [short(top1), `Guess what won. ${nm}.`], [1, `The favourite, by the numbers.`],
                [1, `One save file to rule the year.`], [short(top1), `Start menu. ${nm}. Repeat.`], [1, `The game of the year, personally.`], [1, `And the winner is clear.`], [1, `Back again. And again.`], [1, `The headliner.`],
                [R.top.length > 2, `Five-star rotation.`], [short(top1), `${nm}: the long stay.`], [1, `It kept calling.`], [1, `Top spot, well earned.`], [byTime, `Where the hours went.`], [!byTime, `Where the unlocks came from.`]],
              fact: [[top1?.minutes >= 120, `${B(hrs(top1?.minutes))} hours in one game.`], [top1?.sessions >= 5, `${B(top1?.sessions)} sessions with one game.`], [top1?.unlocks >= 5, `${B(top1?.unlocks)} unlocks in one game.`], [short(top1), `${nm}.`],
                [R.top.length > 2, `Top ${B(R.top.length)}, locked in.`], [short(top1), `Number one: ${nm}.`], [short(top1), `Most loaded: ${nm}.`], [top1?.minutes >= 120, `${B(hrs(top1?.minutes))} hours, one title.`]],
              tag: ['Obviously.', 'No contest.', 'Hard to put down.', 'Worth every minute.', 'That is devotion.', 'Always one more.', 'The clear favourite.', 'Some games just stick.', 'Top of the stack.', 'A proper obsession.',
                'And still not bored.', 'Player’s choice.', 'Called it.', 'No surprise there.', 'The headliner.', 'Good taste.', 'Home screen regular.', 'It kept calling.'] },
            done: { whole: [[1, `${B(dn)} games seen through.`], [1, `Started. Finished. Repeat.`], [1, `Credits rolled ${B(dn)} times.`], [1, `Plenty get started. These got finished.`],
                [T.completed >= 1, `${B(T.completed)} at 100%. Nothing left behind.`], [1, `The backlog: ${B(dn)} lighter.`], [1, `The end, ${B(dn)} times over.`], [1, `Finishing is a skill.`],
                [1, `Seen through to the last screen.`], [1, `Every cleared list began with one unlock.`], [1, `${B(dn)} done. Next.`], [1, `Final bosses: handled.`], [T.beaten >= 1, `${B(T.beaten)} beaten. The credits were earned.`],
                [1, `Start to finish, ${B(dn)} times.`], [1, `${B(dn)} endings reached.`], [1, `Nothing abandoned here.`], [1, `Credits watched. All of them.`], [1, `From title screen to the end.`], [1, `Unfinished business: finished.`],
                [1, `${B(dn)} stories, complete.`], [1, `The last level, ${B(dn)} times.`], [1, `Done means done.`], [1, `Follow-through, on display.`], [1, `Hall of finished games.`], [1, `Cleared.`], [1, `Game over. The good kind.`],
                [1, `Stuck with it. ${B(dn)} times.`], [T.completed >= 1, `${B(T.completed)} perfect clears.`], [1, `The pile got shorter.`], [1, `${B(dn)} times, the long way to the end.`], [1, `Saw it through.`],
                [1, `No loose ends in ${Y}.`], [1, `The finish line, ${B(dn)} times.`], [1, `What finishing looks like.`], [T.completed >= 2, `${B(T.completed)} lists, fully cleared.`], [1, `The end credits club.`],
                [1, `Beat it. Kept going.`], [1, `${B(dn)} closed chapters.`], [1, `Endings are earned.`], [1, `One more off the pile. Then another.`], [1, `Completed. Certified.`], [1, `Roll credits. Roll them again.`]],
              fact: [[1, `${B(dn)} games finished.`], [T.completed >= 1, `${B(T.completed)} at 100%.`], [T.beaten >= 1, `${B(T.beaten)} beaten.`], [1, `${B(dn)} sets of credits.`], [1, `${B(dn)} final bosses down.`],
                [1, `Backlog minus ${B(dn)}.`], [1, `${B(dn)} endings.`], [1, `${B(dn)} seen through.`], [T.completed >= 1, `${B(T.completed)} perfect.`]],
              tag: ['Finishing is a skill.', 'Nothing left behind.', 'Next.', 'Started. Finished.', 'Credits earned.', 'To the last screen.', 'That takes patience.', 'No loose ends.', 'Done and dusted.', 'The end. Again.',
                'Handled.', 'Persistence pays.', 'Clean sweep.', 'Saw it through.', 'Done means done.', 'All the way.', 'Chapter closed.', 'The good kind of over.'] },
            blocks: { whole: [[T.activeDays >= 30, `${B(T.activeDays)} days. That is a habit.`], [R.streak?.days >= 5, `${B(R.streak?.days)} days in a row. No skips.`], [1, `Show up. Play. Repeat.`], [R.dayPart, `${B(part)} is prime time.`],
                [R.bestDay?.unlocks >= 10, `Best day: ${B(R.bestDay?.unlocks)} unlocks. What a run.`], [1, `Every lit block is a day well spent.`], [T.activeDays >= 100, `Consistency beats intensity. ${B(T.activeDays)} days.`], [1, `A little, often. It adds up.`],
                [wk, `${B(wd + 's')} carried the year.`], [1, `The calendar does not lie.`], [1, `Blocks filled, one day at a time.`], [T.sessions >= 50, `${B(n(T.sessions))} sessions. Each one a choice.`],
                [T.activeDays < 40, `Few days. Big days.`], [1, `One block at a time.`], [1, `One more day, one more block.`], [1, `Days add up. These did.`], [1, `A year, block by block.`], [T.activeDays >= 60, `Routine is a superpower.`],
                [1, `Small sessions. Big year.`], [R.streak?.days >= 5, `The streak speaks.`], [R.streak?.days >= 7, `${B(R.streak?.days)} straight days. Locked in.`], [1, `Light them up.`], [1, `Play days, on the record.`],
                [dayPct >= 10, `${B(dayPct + '%')} of the year, played.`], [T.activeDays >= 30, `Rhythm found.`], [R.dayPart, `${B(part)} belongs to games.`], [wk, `Best served on ${B(wd + 's')}.`], [1, `Every block has a story.`],
                [1, `Momentum looks like this.`], [1, `Keep the lights on.`], [R.bestDay?.unlocks >= 10, `One day, ${B(R.bestDay?.unlocks)} unlocks.`], [T.activeDays >= 60, `Day after day after day.`], [1, `The year, one square at a time.`],
                [wk, `${B(wd)}: the reliable one.`], [R.dayPart, `Clock says ${B(part)}.`], [1, `Good days leave a light on.`], [T.activeDays >= 100, `${B(T.activeDays)} days. Not a fluke.`], [1, `This is what a routine looks like.`],
                [1, `Time, well stacked.`], [1, `The grid tells it straight.`], [R.streak?.days >= 3, `Longest run: ${B(R.streak?.days)} days.`], [1, `Dark squares rest. Lit ones play.`], [1, `Built one day at a time.`],
                [T.sessions >= 50, `Pick up. Play. ${B(n(T.sessions))} times.`], [1, `Steady wins.`], [1, `Calendar, completed differently.`]],
              fact: [[T.activeDays >= 10, `${B(T.activeDays)} days played.`], [R.streak?.days >= 3, `${B(R.streak?.days)} days in a row.`], [T.sessions >= 20, `${B(n(T.sessions))} sessions.`], [R.bestDay?.unlocks >= 5, `${B(R.bestDay?.unlocks)} unlocks in one day.`],
                [R.dayPart, `Prime time: ${B(part)}.`], [wk, `Peak day: ${B(wd)}.`], [dayPct >= 10, `${B(dayPct + '%')} of days played.`], [T.activeDays >= 10, `${B(T.activeDays)} blocks lit.`], [R.streak?.days >= 3, `A ${B(R.streak?.days)}-day streak.`],
                [wk, `Mostly ${B(wd + 's')}.`]],
              tag: ['That is a habit.', 'No skips.', 'It adds up.', 'One block at a time.', 'The calendar does not lie.', 'Show up. Repeat.', 'Consistency wins.', 'A little, often.', 'Rhythm found.', 'Keep it going.',
                'Locked in.', 'Day by day.', 'Momentum.', 'Right on schedule.', 'Steady wins.', 'Lights on.', 'Like clockwork.', 'Built slowly.'] },
            rare: { whole: [[r0, `Only ${B(r0?.pct + '%')} of players got this far.`], [rr, `The hard ones count double.`], [rr, `Rare finds. Proper bragging rights.`], [rr, `Most players never see these.`],
                [T.rare >= 2, `${B(T.rare)} rare unlocks. Patience pays.`], [rr, `Difficulty is just a longer road.`], [rr, `Off the beaten path.`], [rr, `Earned, not handed out.`],
                [R.first, `First unlock to last: the whole arc.`], [R.first, `Where it began. Where it stands.`], [rr, `The ones worth the retries.`], [rr, `Top shelf.`], [!rr, `Every year has a first step.`],
                [rr, `Not everyone gets these.`], [rr, `The deep cuts.`], [rr, `Trophy shelf, top row.`], [rr, `Hard mode has rewards.`], [rr, `For the stubborn only.`], [rr, `One more try paid off.`], [r0, `${B(r0?.pct + '%')}. That is rare air.`],
                [r0, `The ${B(r0?.pct + '%')} club.`], [rr, `Skill issue? Not here.`], [rr, `The long way round.`], [rr, `Retry. Retry. Unlock.`], [rr, `Proof of patience.`], [rr, `Above and beyond.`], [R.first, `From the first unlock on.`],
                [R.first, `Every run has a first.`], [rr, `Gold among the grind.`], [!rr, `Where the year began.`], [!rr, `First and last, side by side.`], [rr, `The stuff of legend. Small legend.`], [rr, `Few bother. Fewer manage.`],
                [rr, `The extra mile, measured.`], [rr, `These took something.`], [rr, `Finds of the year.`], [r0, `Rarer than ${B(100 - Math.ceil(r0?.pct ?? 0) + '%')} of runs.`], [rr, `Hidden, found, kept.`], [rr, `No easy ones here.`],
                [rr, `Hard-won. Well kept.`], [rr, `The collector’s corner.`], [T.rare >= 5, `${B(T.rare)} rare ones. Not luck.`], [rr, `One in a few. Sometimes fewer.`], [rr, `This is the good stuff.`], [R.first, `Opening move, closing move.`]],
              fact: [[r0, `Only ${B(r0?.pct + '%')} have this.`], [T.rare >= 2, `${B(T.rare)} rare unlocks.`], [rr >= 2, `Top ${B(rr)} rarest.`], [r0, `A ${B(r0?.pct + '%')} unlock.`], [r0, `Rarest: ${B(r0?.pct + '%')}.`], [T.rare >= 2, `${B(T.rare)} hard ones.`]],
              tag: ['Patience pays.', 'Earned, not given.', 'Bragging rights.', 'Worth the retries.', 'Top shelf.', 'Rare air.', 'The hard way.', 'Not for everyone.', 'Skill, on record.', 'Stubbornness wins.', 'Off the beaten path.',
                'That took nerve.', 'No easy ones.', 'Hard-won.', 'The deep cuts.', 'Above and beyond.'] },
            end: { whole: [[1, `That is the card.`], [1, `Saved. Do not turn off the power.`], [1, `Good game.`], [!R.partial, `One more year in the bank.`], [1, `Not bad. Not bad at all.`], [1, `Game saved.`], [!R.partial, `Roll credits.`],
                [1, `Same time next year?`], [R.partial, `Still writing this one.`], [1, `Slot ${B(slotNo)} filled.`], [T.unlocks >= 40, `A year to be proud of.`], [1, `Well played.`], [R.partial, `${Y} is not over yet.`],
                [!R.partial, `And that was ${Y}.`], [1, `Card full. Heart full.`], [1, `File saved.`], [1, `GG.`], [1, `Thanks for playing.`], [1, `That is a wrap.`], [1, `Saving. Done.`], [1, `Achievement unlocked: ${Y}.`],
                [1, `The end. For now.`], [1, `Checkpoint.`], [1, `Quit to title? Never.`], [!R.partial, `Level complete.`], [1, `To be continued.`], [1, `One for the shelf.`], [1, `Stored safely.`], [1, `End of tape.`],
                [R.partial, `Hold that thought.`], [1, `${Y}: saved.`], [1, `Progress kept.`], [!R.partial, `${Y}, in the books.`], [1, `Nothing lost. All saved.`], [1, `That was a good one.`], [1, `Autosave complete.`],
                [1, `Memory card: one more good year.`], [!R.partial, `Year cleared.`], [1, `Keep the card safe.`], [1, `Fin.`], [1, `And scene.`], [R.partial, `More to come.`]],
              fact: [[T.unlocks >= 40, `${B(n(T.unlocks))} unlocks saved.`], [T.games >= 5, `${B(T.games)} games on the card.`], [T.activeDays >= 20, `${B(T.activeDays)} days banked.`], [1, `Slot ${B(slotNo)} filled.`], [1, `${Y} saved.`],
                [T.minutes >= 600, `${B(hrs(T.minutes))} hours kept.`]],
              tag: ['Good game.', 'Game saved.', 'Do not turn off the power.', 'One for the shelf.', 'That is the card.', 'Thanks for playing.', 'That is a wrap.', 'The end. For now.', 'Stored safely.', 'GG.'] },
            after: { whole: [[1, `The next slot is empty. Go fill it.`], [1, `Progress saved. Keep going.`], [1, `On to the next one.`], [1, `The backlog is waiting.`], [R.partial, `The year is not over. Neither is the list.`],
                [1, `See you at the next save point.`], [1, `Continue?`], [1, `New game plus awaits.`], [1, `Next save, coming up.`], [1, `The story continues.`], [1, `Plenty of slots left.`], [1, `Go make next year’s card.`],
                [1, `More to unlock.`], [1, `Pick up where this left off.`], [1, `Press any button to continue.`], [1, `There is always a next level.`], [1, `Keep playing.`], [1, `The best save is the next one.`],
                [1, `Same card, new year.`], [1, `Rest. Then round two.`], [1, `Onwards.`], [1, `One more game?`], [1, `The controller is still warm.`], [1, `Next chapter: unwritten.`], [R.partial, `Back to it.`], [1, `Another year, another slot.`]] },
        };
        const lineMemo = {}, lineUsed = new Set();
        const lineFor = key => lineMemo[key] ??= (() => {
            const L = LINES[key] ?? LINES.end, r = rng(hash(`${R.user.name}·${key}`)), mix = rng(SEED ^ hash(key));
            // This owner's own order of a pool, walked from a spot set by the year; skips what doesn't fit and what this story already said
            const walk = (list, stride) => { const order = shuffled(list.map((_, i) => i), r);
                for (let j = 0; j < order.length; j++) { const x = list[order[(R.year * stride + j) % order.length]]; if (x[0] && !lineUsed.has(x[1])) { lineUsed.add(x[1]); return x[1]; } } return null; };
            const whole = () => walk(L.whole, 7), fact = L.fact && mix() < 0.5 ? walk(L.fact, 3) : null;
            return fact ? `${fact} ${walk([...L.tag, ...(key === 'year' || key === 'blocks' ? ANY : ANY.slice(0, 8))].map(t => [1, t]), 5)}` : whole() ?? walk(LINES.end.whole, 7) ?? 'Saved.';
        })();
        // The plan: what the story is like as a whole (typeface, letter case, how the covers are labelled) and what changes with every slide
        const KICKS = [(k, c, name) => name, (k, c) => `${String(k + 1).padStart(2, '0')} / ${String(c).padStart(2, '0')}`, k => `Chapter ${k + 1}`, k => `Stage ${k + 1}`, (k, c, name) => `Save ${slotNo} · ${name}`,
            k => `Level ${k + 1}`, (k, c) => `Part ${k + 1} of ${c}`, k => `Track ${String(k + 1).padStart(2, '0')}`, (k, c, name) => `${R.year} · ${name}`, k => `Disc ${k + 1}`];
        const LAYS = ['c', 'c', 'l', 'r', 'stair', 'stack'], HLS = ['ink', 'box', 'bar', 'out', 'big'], PATS = ['', '', 'dots', 'grid', 'stripes', 'scan', 'rings'], TILTS = [0, 0, -4, 3, -2], EXTRAS = ['', '', 'ghost', 'band'];
        const FONTS = ['', '', 'px', 'body'], CASES = ['', '', 'low', 'as'];
        const storyPlan = () => {
            const r = rng(SEED), moves = shuffled(MOVES, r), pops = shuffled(POPS, r), masks = shuffled(MASKS, r), kinds = shuffled(KINDS, r), looks = shuffled([0, 1, 2, 3, 4], r);
            const lays = shuffled(LAYS, r), hls = shuffled(HLS, r), pats = shuffled(PATS, r), tilts = shuffled(TILTS, r), extras = shuffled(EXTRAS, r);
            const pick = list => list[Math.floor(r() * list.length)], font = pick(FONTS), kase = pick(CASES), kick = pick(KICKS);
            const ease = pick(EASES), yr = pick(YRS), step = pick([50, 70, 90, 110]), turn = Math.floor(r() * 3), out = 3 + Math.floor(r() * (MASKS.length - 4));
            return k => ({ move: moves[k % moves.length], pop: pops[k % pops.length], yr, ease, step, wipe: WIPES[(k + turn) % WIPES.length], order: (k + turn) % 3,       // 0 in order, 1 backwards, 2 shuffled
                enter: masks[k % masks.length], leave: masks[(k + out) % masks.length], kind: kinds[k % kinds.length], look: looks[k % looks.length], lay: lays[k % lays.length], hl: hls[k % hls.length],
                pat: pats[k % pats.length], tilt: tilts[k % tilts.length], extra: extras[k % extras.length], font, kase, kick, r: rng(SEED + (k + 1) * 7919) });
        };
            const lineHtml = (text, kicker, p) => {
                const words = [];
                text.split(/(<b>.*?<\/b>)/).forEach(part => part.replace(/<\/?b>/g, '').split(/\s+/).filter(Boolean).forEach(t => {
                    if (/^[.,:;?!]/.test(t) && words.length) words[words.length - 1].tail = t; else words.push({ t, hl: part.startsWith('<b>') }); }));
                const len = words.reduce((a, w) => a + w.t.length + 1, 0), longest = Math.max(...words.map(w => w.t.length + (w.tail?.length ?? 0)));
                const lay = (p.lay === 'stack' || p.lay === 'stair') && (wide || words.length > 5) ? 'c' : p.lay, lines = lay === 'stack' || lay === 'stair';
                const wideFont = p.font === 'px' ? 0.82 : 1, big = p.hl === 'big' && !lines;
                const fs = (lines ? Math.min(19, (96 - (lay === 'stair' ? 7 * (words.length - 1) : 0)) / (longest * 0.68))
                    : Math.min(len <= 18 ? 14 : len <= 26 ? 12.5 : len <= 38 ? 11 : len <= 50 ? 9.6 : 8.4, Math.max(7.2, 92 / (longest * 0.68)))) * wideFont * (big ? 0.92 : 1);
                const ghost = words.find(w => w.hl)?.t ?? String(R.year);
                const extra = p.extra === 'ghost' && ghost.length <= 9 ? `<div class="sghost" style="--gy:${20 + Math.round(p.r() * 60)}%;--gr:${Math.round(p.r() * 16 - 8)}deg">${ghost}</div>`
                    : p.extra === 'band' ? `<div class="sband" style="--by:${p.r() < 0.5 && !wide ? 17 : 90}%;--br:${Math.round(p.r() * 10 - 5)}deg"><span>${`${kicker} · ${R.year} · `.repeat(16)}</span></div>` : '';
                return { count: words.length, html: `${extra}<div class="sline k-${p.kind} a-${lay} h-${p.hl}${p.font ? ` f-${p.font}` : ''}${p.kase ? ` c-${p.kase}` : ''}" style="--fs:${fs.toFixed(1)}cqmin;--ks:${words.length > 7 ? 60 : 90}ms;--tilt:${p.tilt}deg"><span class="px">${kicker}</span><h2>${words.map((w, i) =>
                    `<span class="w${w.hl ? ` hl${w.t.length <= 8 ? ' sm' : ''}` : ''}" style="--w:${i};--sg:${sg(i)}"><i>${w.t}${w.tail ? `<u>${w.tail}</u>` : ''}</i></span>`).join(' ')}</h2></div>` };
            };
const plan = storyPlan();
// ── The scenes follow the covers' rule: whatever can differ is drawn from the year and the owner's name ──
// One of a list per year, never the same two years running: the draw of the year before is known, so a repeat moves on
const vary = (key, list) => { let was = -1; for (let v = 1990; v <= y.year; v++) { const r = rng(hash(`${v}·${R.user.name}·${key}`)); let i = Math.floor(r() * list.length); if (i === was) i = (i + 1 + Math.floor(r() * (list.length - 1))) % list.length; was = i; } return list[was]; };
const flatMoves = MOVES.map((m, i) => i).filter(i => { const v = MOVES[i](1, () => .3); return !v.rx && !v.ry; }), after = lineFor('after').split('<b>').join('').split('</b>').join('');
const deco = (k, inks) => `<div class="deco">${shapesHtml(rng(SEED + (k + 7) * 15485863), [[0, 0], [100, 0], [0, 100], [100, 100], [0, 50], [100, 50], [50, 100]], inks, [50, 90], 70)}</div>`;
const moveOrder = shuffled(flatMoves, rng(SEED + 31));
return { rng, hash, shuffled, SEED, vary, after, deco, mix: key => rng(SEED ^ hash(key)), ease: plan(0).ease, step: plan(0).step, move: k => { const r = rng(SEED + k * 97), m = MOVES[moveOrder[k % moveOrder.length]]; return i => m(i, r); }, cover: (k, of, key, name, w) => { wide = w; const p = plan(k), hold = 0, line = lineHtml(lineFor(key), esc(p.kick(k, of, name)), p);
    return { hold: Math.min(2700, 1600 + line.count * 110), cls: `scover p${p.look}${p.pat ? ` t-${p.pat}` : ''}`, ga: 100 + Math.round(p.r() * 160), html: shapesHtml(rng(SEED + (k + 1) * 104729), [[0, 0], [100, 0], [0, 100], [100, 100], [50, 0], [50, 100]], INKS[p.look], [46, 78], 0) + line.html }; } };
};
