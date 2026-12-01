import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSeries, OPS, generateQuestion, mulberry32 } from '../public/js/questions.js';
import { decide } from '../public/js/decide.js';

test('même graine = même série (équité du duel)', () => {
  const a = createSeries({ seed: 42, ops: OPS, level: 3 });
  const b = createSeries({ seed: 42, ops: OPS, level: 3 });
  for (let i = 0; i < 200; i++) assert.equal(a.at(i).key, b.at(i).key);
});

test('règles de génération respectées sur 20 000 questions', () => {
  const r = mulberry32(7);
  for (const level of [1, 2, 3, 4]) {
    for (const op of OPS) {
      let prev = null;
      for (let i = 0; i < 1250; i++) {
        const q = generateQuestion(r, [op], level, prev);
        assert.ok(Number.isInteger(q.answer) && q.answer >= 0, `${q.text} = ${q.answer}`);
        assert.notEqual(prev?.key, q.key, 'deux fois la même d’affilée');
        if (level > 1) {
          assert.ok(q.a !== 0 && q.b !== 0, `trivial ${q.text}`);
          if (op === 'mul' || op === 'div') assert.ok(q.a !== 1 && q.b !== 1, `trivial ${q.text}`);
        }
        if (op === 'div') assert.equal(q.a % q.b, 0);
        if (level === 1 && op === 'add') assert.ok(q.a <= 9 && q.b <= 9);
        if (level === 1 && op === 'sub') assert.ok(q.a <= 20);
        if (level === 1 && op === 'mul') assert.ok(Math.min(q.a, q.b) <= 5 && Math.max(q.a, q.b) <= 10);
        if (level === 2 && op === 'mul') assert.ok(q.a <= 10 && q.b <= 10);
        if (level === 3 && op === 'div') assert.ok(q.a >= 10 && q.a <= 99 && q.b <= 9);
        if (level === 4 && op === 'mul') assert.ok(q.a >= 11 && q.b >= 11 && q.a <= 99 && q.b <= 99);
        if (level === 4 && op === 'div') assert.ok(q.a >= 100 && q.a <= 999);
        prev = q;
      }
    }
  }
});

test('vainqueur : premier à N, puis bonnes réponses, précision, nul', () => {
  const race = { type: 'race', n: 10 };
  const s = (o) => ({ correct: 0, attempts: 0, reachedAt: null, eliminatedAt: null, ...o });
  assert.equal(decide(race, s({ correct: 10, reachedAt: 20000 }), s({ correct: 10, reachedAt: 21000 })), 1);
  assert.equal(decide(race, s({ correct: 7, attempts: 9 }), s({ correct: 10, reachedAt: 30000 })), -1);
  assert.equal(decide(race, s({ correct: 7, attempts: 8 }), s({ correct: 7, attempts: 10 })), 1);
  assert.equal(decide(race, s({ correct: 7, attempts: 8 }), s({ correct: 7, attempts: 8 })), 0);
  const sudden = { type: 'sudden', n: 10 };
  assert.equal(decide(sudden, s({ correct: 3, eliminatedAt: 5000 }), s({ correct: 1 })), -1);
  assert.equal(decide(sudden, s({ correct: 3, eliminatedAt: 9000 }), s({ correct: 1, eliminatedAt: 4000 })), 1);
  const timed = { type: 'timed' };
  assert.equal(decide(timed, s({ correct: 12, attempts: 14 }), s({ correct: 11, attempts: 11 })), 1);
});
