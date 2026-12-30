// The start-ups' sounds, made on the spot out of simple waves: no sound files. Loaded only once somebody wants to hear them (start.js).
// A start-up hands over a list of [ms, name, …]; play(ctx, list, from) puts what comes after from (ms) on the sound card's own clock, so it
// stays with the picture even when a frame is late, and returns what stops it
window.MCSound = (() => {
'use strict';
const midi = m => 440 * 2 ** ((m - 69) / 12), PENTA = [0, 2, 4, 7, 9], step = i => 72 + 12 * Math.floor(i / 5) + PENTA[(i % 5 + 5) % 5];
const SHARD = [72, 76, 79]; // the three shards: C E G. Everything else stays in the same key
const play = (ctx, list, from = 0) => {
    const t0 = ctx.currentTime + .03 - from / 1000, out = ctx.createGain(), dry = ctx.createGain(), lim = ctx.createDynamicsCompressor(), up = ctx.createGain(), roof = ctx.createDynamicsCompressor(), soft = ctx.createBiquadFilter(), echo = ctx.createDelay(1), back = ctx.createGain(), dull = ctx.createBiquadFilter(), wet = ctx.createGain();
    soft.type = 'lowpass'; soft.frequency.value = 7200; lim.threshold.value = -24; lim.knee.value = 12; lim.ratio.value = 4; up.gain.value = 1.35; roof.threshold.value = -5; roof.knee.value = 2; roof.ratio.value = 20; roof.attack.value = .001; roof.release.value = .06; lim.attack.value = .002; lim.release.value = .12; echo.delayTime.value = .13; back.gain.value = .3; wet.gain.value = .26; dull.type = 'lowpass'; dull.frequency.value = 2600;
    dry.connect(soft).connect(lim).connect(up).connect(roof).connect(out).connect(ctx.destination); dry.connect(echo).connect(dull).connect(back).connect(echo); dull.connect(wet).connect(soft);
    // a quarter pulse, the voice of the old handhelds
    const re = new Float32Array(24), im = new Float32Array(24); for (let i = 1; i < 24; i++) re[i] = 2 / (i * Math.PI) * Math.sin(Math.PI * i * .25); const pulse = ctx.createPeriodicWave(re, im);
    const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), h = hiss.getChannelData(0); let s = 7; for (let i = 0; i < h.length; i++) { s = s * 16807 % 2147483647; h[i] = s / 1073741823.5 - 1; }
    const env = (g, a, d, l, at = .003) => { g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(l, a + at); g.gain.exponentialRampToValueAtTime(.0001, a + d); };
    const side = (n, pan) => { const p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p).connect(dry); };
    const tone = (m, a, d, l, { type = 'pulse', to, over = d, at, pan = 0 } = {}) => { const o = ctx.createOscillator(), g = ctx.createGain(); if (type === 'pulse') o.setPeriodicWave(pulse); else o.type = type; o.frequency.setValueAtTime(midi(m), a); if (to != null) o.frequency.exponentialRampToValueAtTime(midi(to), a + over); env(g, a, d, l, at); o.connect(g); side(g, pan); o.start(a); o.stop(a + d + .02); };
    const noise = (a, d, l, from, to = from, { type = 'bandpass', q = 1, at, pan = 0 } = {}) => { const o = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.buffer = hiss; o.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, a); f.frequency.exponentialRampToValueAtTime(to, a + d); env(g, a, d, l, at); o.connect(f).connect(g); side(g, pan); o.start(a, (a * 7.3) % .9); o.stop(a + d + .02); };
    const S = {
        // the logo's own: three shards, whole, the card unfolds, the arrow goes in, the logo finds its place in the bar
        shard: (a, i) => { tone(SHARD[i], a, .34, .15, { pan: [0, -.4, .3][i] }); tone(SHARD[i] + 12, a, .2, .06, { type: 'triangle' }); },
        whole: a => [84, 88, 91].forEach((m, i) => tone(m, a + i * .045, .5, .045, { type: 'triangle', pan: i * .3 - .3 })),
        unfold: a => { noise(a, .5, .09, 400, 2600, { at: .3 }); tone(48, a, .5, .09, { type: 'triangle', to: 60, at: .25 }); },
        drop: a => tone(86, a, .19, .05, { to: 74, at: .02 }),
        insert: a => { noise(a, .07, .4, 1900, 500, { q: .8 }); tone(50, a, .2, .5, { type: 'sine', to: 32, over: .13 }); noise(a + .055, .035, .22, 3600, 2400, { q: 2 }); [60, 67, 72, 76, 79].forEach((m, i) => tone(m, a + .07 + i * .012, .75, i < 2 ? .07 : .055, { pan: (i - 2) * .22 })); },
        dock: a => { tone(84, a, .1, .07, { type: 'triangle' }); tone(91, a + .07, .4, .08, { type: 'triangle' }); },
        // into the card, one after another, going up
        take: (a, i) => { tone(step(i), a, .13, .11, { pan: i % 2 ? .25 : -.25 }); tone(step(i) - 24, a, .07, .12, { type: 'triangle' }); },
        pop: (a, i) => { tone(60 + PENTA[i % 5], a, .07, .1, { type: 'triangle', to: 72 + PENTA[i % 5], over: .05, pan: (i % 6 - 2.5) * .22 }); },
        // the hero
        foot: (a, i) => noise(a, .035, .1, i % 2 ? 900 : 1250, 500, { q: 1.4 }),
        jump: a => tone(60, a, .2, .11, { to: 79, over: .17 }), land: a => { noise(a, .06, .16, 700, 260); tone(43, a, .08, .2, { type: 'sine', to: 34 }); },
        get: (a, i) => { const m = step(i); tone(m, a, .06, .1); tone(m + 7, a + .055, .2, .1); },
        boing: (a, k = 0) => tone(50 + k, a, .17, .2, { type: 'triangle', to: 62 + k, over: .1 }),
        touch: a => [60, 64, 67, 72, 76, 79, 84, 88].forEach((m, i) => tone(m, a + i * .032, .5, .06, { type: i % 2 ? 'triangle' : 'pulse', pan: (i % 3 - 1) * .4 })),
        cheer: (a, i) => tone(72 + i * 7, a, .14, .09, { to: 79 + i * 5, over: .1 }),
        // the blocks
        burst: a => { noise(a, .3, .2, 2400, 300); for (let i = 0; i < 9; i++) tone(91 - i * 4 + (i * 5 % 7), a + i * .026, .06, .07, { pan: (i * 3 % 7 - 3) / 5 }); },
        block: (a, i) => { tone(step(Math.floor(i * .72) - 5), a, .1, .11, { pan: (i * 5 % 7 - 3) / 7 }); tone(45, a, .06, .24, { type: 'sine', to: 36 }); noise(a, .025, .1, 1500, 900); },
        last: a => { tone(50, a, .26, .55, { type: 'sine', to: 28, over: .16 }); noise(a, .09, .32, 1300, 300); },
        rows: a => { for (let i = 0; i < 8; i++) tone(step(i), a + i * .024, .1, .08, { pan: i / 4 - 1 }); noise(a, .24, .08, 1200, 6000, { at: .15 }); },
        flash: a => { [48, 60, 67, 72, 76, 79, 84].forEach((m, i) => tone(m, a + i * .008, .95, i ? .055 : .16, { type: i ? 'pulse' : 'triangle', pan: (i - 3) * .15 })); noise(a, .35, .12, 5000, 900); },
        // the world: morning, evening, the lights, and all of it swept up
        bird: (a, i) => [0, .075, .15].forEach((d, k) => tone(98 + i * 3 - k * 2, a + d, .055, .045, { type: 'sine', to: 103 + i * 3 - k * 2, pan: i ? .6 : -.6 })),
        wind: (a, d) => noise(a, d, .035, 500, 340, { q: .6, at: d * .4 }),
        cricket: (a, i) => [0, .034, .068].forEach(d => tone(102, a + d, .024, .03, { type: 'sine', pan: i % 2 ? .7 : -.7 })),
        light: (a, i) => tone([76, 79, 83, 86][i], a, .5, .06, { type: 'triangle', pan: i * .4 - .6 }),
        sweep: (a, d) => { noise(a, d, .12, 260, 5200, { q: .9, at: d * .75 }); tone(41, a, d, .1, { type: 'triangle', to: 65, at: d * .7 }); },
    };
    list.forEach(([ms, name, ...k]) => { if (ms >= from) S[name](t0 + ms / 1000, ...k); });
    return () => { out.gain.setTargetAtTime(0, ctx.currentTime, .012); setTimeout(() => out.disconnect(), 120); };
};
return { play };
})();
