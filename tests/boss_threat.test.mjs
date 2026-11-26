import test from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/core/combat.js';
import { makeRng } from '../src/core/util.js';

// v19.3: 체력이 꽉 차 있어도 보스 한 방에 쓰러질 수 있음 → 미리보기와 결과에서 이유를 보여 줌
const hero = (hp, def = 0) => ({ stats: { atk: 10, hp, def, crit: 0, critMul: 2, aspd: 1, evade: 0, lifesteal: 0, dmgTaken: 0 }, pet: null, skills: { equipped: [null, null, null], levels: {}, runes: null }, branch: null, cls: 'warrior', tier: 1, ult: 'starSlash', range: 'melee', skillLevel: () => 1 });

test('약한 영웅: 미리보기에서 강타가 체력 이상이고, 쓰러지면 killer가 남음', () => {
  const b = new Battle({ kind: 'boss', rng: makeRng(3), hero: hero(50), boss: { id: 'B10', diff: null } });
  const t = b.bossThreat();
  assert.ok(t.heavy > t.hit && t.heavy >= 1, JSON.stringify(t));
  let end = null, lastFull = 0, wounds = 0;
  for (let i = 0; i < 50000 && !b.over; i++) {
    if (b.hero.hp >= b.hero.maxHp * 0.99) lastFull = b.t;
    b.step();
    for (const e of b.drainEvents()) { if (e.type === 'defeat') end = e; if (e.type === 'wound') wounds++; }
  }
  assert.equal(b.over, 'defeat');
  assert.equal(end.reason, 'hp');
  // v19.4: 가득 찬 체력에서 한 방에 쓰러지지 않음 — 1초에 최대 50%, 나머지는 깊은 상처
  assert.ok(wounds > 0);
  assert.ok(end.killer && end.killer.wound, JSON.stringify(end.killer));
  assert.ok(end.t - lastFull >= 1000, `가득 찬 체력에서 쓰러지기까지 ${end.t - lastFull}ms`);
});

test('보스 피해 속도: 지난 1초 동안 받은 보스 피해는 최대 체력의 perSec 이하', () => {
  const b = new Battle({ kind: 'boss', rng: makeRng(5), hero: hero(80), boss: { id: 'B08', diff: null } });
  const log = [];
  for (let i = 0; i < 50000 && !b.over; i++) { b.step(); for (const e of b.drainEvents()) if (e.type === 'hit' && e.target === 'hero') log.push([e.t, e.dmg]); }
  for (const [t] of log) {
    const sum = log.filter(([u]) => u > t - 1000 && u <= t).reduce((a, [, d]) => a + d, 0);
    assert.ok(sum <= 80 * 0.5 + 2, `t=${t} sum=${sum}`);
  }
});

test('튼튼한 영웅: 미리보기 피해가 작음', () => {
  const b = new Battle({ kind: 'boss', rng: makeRng(3), hero: hero(1e9, 1e6), boss: { id: 'B01', diff: null } });
  const t = b.bossThreat();
  assert.ok(t.hit < 0.01 && t.heavy < 0.01);
});
