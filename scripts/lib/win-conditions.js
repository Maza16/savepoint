// Win conditions: the "ending" achievements picked in the admin (data/{steam,xbox}/win-conditions.json)
// that make a Steam or Xbox game count as beaten. One copy of the rule for every script.
//
// A condition is { mode: 'or' | 'and', achievements: [apiName, ...] } (an old plain array = 'or').
// 'or':  beaten by the first of them unlocked, dated by that unlock
// 'and': beaten once all of them are unlocked, dated by the last one
// Only unlocks with a date count.

const parse = cond => Array.isArray(cond)
    ? { mode: 'or', names: cond.map(String) }
    : { mode: cond?.mode === 'and' ? 'and' : 'or', names: (cond?.achievements ?? []).map(String) };

// The achievement that met the condition (from the game file's achievements[]), or null
function beatenBy(cond, achievements) {
    const { mode, names } = parse(cond);
    if (!names.length) return null;
    const hit = (achievements ?? [])
        .filter(a => names.includes(String(a.apiName)) && a.unlocked && a.unlockedAt)
        .sort((a, b) => Date.parse(a.unlockedAt) - Date.parse(b.unlockedAt));
    if (mode === 'and') return new Set(hit.map(a => String(a.apiName))).size === new Set(names).size ? hit[hit.length - 1] : null;
    return hit[0] ?? null;
}

module.exports = { beatenBy };
