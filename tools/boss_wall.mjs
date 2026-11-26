// 보스 벽 위치: 스냅샷마다 난이도별로 몇 지역 보스까지 잡는지 (보스전만, 빠르게)
//   node tools/boss_wall.mjs <dir> [--diffs normal,hard] [--tries 3] [--cap off] [--set normal.boss.hp=0.5,...] [--file name]
import { readdirSync, readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { Battle } from '../src/core/combat.js';
import { MemorySaver } from '../src/platform/memorySaver.js';
import { migrate } from '../src/core/state.js';
import { REGIONS } from '../src/data/content.js';
import { BALANCE } from '../src/data/balance.js';
import { makeRng } from '../src/core/util.js';
import * as DF from '../src/core/difficulty.js';
const dir = process.argv[2];
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const diffs = String(arg('diffs', 'easy,normal,hard')).split(',');
const tries = Number(arg('tries', 3));
const only = arg('file', null);
if (arg('cap', 'on') === 'off' && BALANCE.combat.bossPace) BALANCE.combat.bossPace.off = true;
for (const kv of String(arg('set', '')).split(',').filter(Boolean)) {
  const [path, v] = kv.split('='); const ks = path.split('.');
  let o = path.startsWith('combat.') ? BALANCE : DF.DIFFICULTY; for (const k of ks.slice(0, -1)) o = o[k];
  o[ks[ks.length - 1]] = Number(v);
}
const deep = (o) => { if (o && typeof o === 'object') { Object.freeze(o); } return o; };
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json') && (!only || x.includes(only))).sort()) {
  const st = migrate(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  const g = new Game({ saver: new MemorySaver(), now: () => Date.now() }); g.state = st; g.rng = makeRng(1);
  const row = [];
  for (const d of diffs) {
    let wall = null; const deaths = [];
    for (const r of REGIONS) {
      let w = 0, dead = 0, to = 0;
      for (let t = 0; t < tries; t++) {
        const b = new Battle({ kind: 'boss', rng: makeRng(300 + t), hero: g.heroCfg({ session: true, kind: 'boss' }), boss: { id: r.boss, diff: (() => { const em = DF.enemyMul(d, r.id, 'boss'); return em ? { level: DF.bossLevel(d, r.boss), mul: em } : null; })() } });
        while (!b.over) { b.step(); b.drainEvents(); }
        if (b.over === 'victory') w++; else if (b.hero.dead) dead++; else to++;
      }
      if (w * 2 < tries) { wall = `${r.order + 1}(${dead ? '사망' : ''}${to ? '시간' : ''})`; break; }
    }
    row.push(`${d[0].toUpperCase()}:${wall || '끝'}`);
  }
  console.log(f.padEnd(22), row.join('  '));
}
