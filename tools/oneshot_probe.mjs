// 보스전에서 "체력이 거의 꽉 찬 상태에서 한 방(또는 3초 안)에 쓰러지는" 경우를 찾는 진단 도구
//   node tools/oneshot_probe.mjs <snapshot dir> [--diffs easy,normal,hard] [--tries 3]
import { readdirSync, readFileSync } from 'node:fs';
import { Game } from '../src/core/game.js';
import { Battle } from '../src/core/combat.js';
import { MemorySaver } from '../src/platform/memorySaver.js';
import { migrate } from '../src/core/state.js';
import { REGIONS, BOSSES } from '../src/data/content.js';
import { makeRng } from '../src/core/util.js';
import * as DF from '../src/core/difficulty.js';
const dir = process.argv[2];
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const diffs = String(arg('diffs', 'easy,normal,hard')).split(',');
const tries = Number(arg('tries', 3));
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const st = migrate(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  const g = new Game({ saver: new MemorySaver(), now: () => Date.now() }); g.state = st; g.rng = makeRng(1);
  const out = []; const fullToDead = [];
  for (const d of diffs) for (const r of REGIONS) {
    for (let t = 0; t < tries; t++) {
      const b = new Battle({ kind: 'boss', rng: makeRng(200 + t), hero: g.heroCfg({ session: true, kind: 'boss' }), boss: { id: r.boss, diff: d === 'easy' ? null : { level: DF.bossLevel(d, r.boss), mul: DF.enemyMul(d, r.id, 'boss') } } });
      const hist = []; let big = 0, bigSrc = '';
      while (!b.over) {
        const before = b.hero.hp / b.hero.maxHp;
        b.step();
        for (const e of b.drainEvents()) if (e.type === 'hit' && e.target === 'hero') { const p = e.dmg / b.hero.maxHp; if (p > big) { big = p; bigSrc = (e.heavy ? 'heavy' : e.thorns ? 'reflect' : 'hit'); } }
        hist.push([b.t, before]);
      }
      if (b.over === 'defeat' && b.hero.dead) {
        const tEnd = b.t; const was = hist.filter(([tt]) => tt >= tEnd - 3000).reduce((m, [, p]) => Math.max(m, p), 0);
        const lastFull = [...hist].reverse().find(([, p]) => p >= 0.9); fullToDead.push(lastFull ? (tEnd - lastFull[0]) / 1000 : 99);
        if (was >= 0.9) out.push(`${d} ${r.order + 1}지역 ${BOSSES[r.boss].name}: 3초 전 체력 ${Math.round(was * 100)}% → 쓰러짐 (가장 큰 한 방 ${Math.round(big * 100)}% ${bigSrc}, ${Math.round(tEnd / 1000)}초)`);
      }
    }
  }
  fullToDead.sort((a, b) => a - b);
  console.log(`\n${f}  패배 ${fullToDead.length}판 · 체력 90%→쓰러짐 걸린 시간 중앙값 ${fullToDead.length ? fullToDead[Math.floor(fullToDead.length / 2)].toFixed(1) : '-'}초 · 3초 안에 쓰러진 판 ${out.length}`);
  if (process.argv.includes('--list')) console.log([...new Set(out)].join('\n') || '  (없음)');
}
