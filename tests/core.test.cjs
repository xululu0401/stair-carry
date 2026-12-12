'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../core.js');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function independentSolve(massKg, L, H, cgU, cgV, aU, aV, bU, bV, theta) {
  const x = (u, v) => u * Math.cos(theta) - v * Math.sin(theta);
  const xA = x(aU, aV);
  const xB = x(bU, bV);
  const xG = x(cgU, cgV);
  const det = xB - xA;
  if (det <= 0.01) return { infeasible: true };
  const mA = (xB * massKg - xG * massKg) / det;
  const mB = (-xA * massKg + xG * massKg) / det;
  return { infeasible: false, mA, mB, xA, xB, xG };
}

test('1. Default scenario matches exact hand-derived static equilibrium numbers', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  assert.equal(res.ok, true);
  assert.equal(res.current.infeasible, false);
  assert.ok(Math.abs(res.current.lowerMassKg - 52.25) < 1e-9);
  assert.ok(Math.abs(res.current.upperMassKg - 27.75) < 1e-9);
  assert.ok(Math.abs(res.current.lowerSharePct - 65.3125) < 1e-9);
  assert.ok(Math.abs(res.current.deltaLowerKg - 12.25) < 1e-9);
  assert.equal(res.current.status, 'overload');
  assert.ok(Math.abs(res.current.tipBackAngleDeg - (Math.atan(80 / 35) * 180 / Math.PI)) < 1e-9);
});

test('2. Flat ground (stepRiseCm = 0) reduces to pure horizontal lever arm', () => {
  const res = Core.analyze({
    ...Core.DEFAULT_INPUT,
    stepRiseCm: 0,
    cgAlongPct: 30,
    cgHeightPct: 80
  });
  assert.equal(res.ok, true);
  assert.equal(res.current.thetaDeg, 0);
  assert.ok(Math.abs(res.current.lowerMassKg - 56) < 1e-9);
  assert.ok(Math.abs(res.current.upperMassKg - 24) < 1e-9);
  assert.ok(Math.abs(res.current.deltaLowerKg) < 1e-9);
});

test('3. Diagonal grip (A=(0,0), B=(L,H)) gives exact 50/50 split for centered CG at any feasible slope', () => {
  for (const rise of [0, 5, 12, 17.5, 25, 35]) {
    const res = Core.analyze({
      ...Core.DEFAULT_INPUT,
      stepRiseCm: rise,
      stepRunCm: 25,
      gripMode: 'diagonal_balance',
      cgAlongPct: 50,
      cgHeightPct: 50
    });
    assert.equal(res.ok, true);
    assert.equal(res.current.infeasible, false);
    assert.ok(Math.abs(res.current.lowerMassKg - 40) < 1e-9);
    assert.ok(Math.abs(res.current.upperMassKg - 40) < 1e-9);
    assert.equal(res.current.status, 'balanced');
  }
});

test('4. Both-top grip shifts extra load to upper person when CG is below top edge', () => {
  const res = Core.analyze({
    ...Core.DEFAULT_INPUT,
    gripMode: 'both_top'
  });
  assert.equal(res.ok, true);
  assert.ok(Math.abs(res.current.lowerMassKg - 27.75) < 1e-9);
  assert.ok(Math.abs(res.current.upperMassKg - 52.25) < 1e-9);
});

test('5. Backward tipping threshold detected precisely on both sides of critical angle', () => {
  const base = {
    ...Core.DEFAULT_INPUT,
    lengthCm: 80,
    heightCm: 160,
    cgAlongPct: 50,
    cgHeightPct: 50,
    stepRunCm: 30,
    gripMode: 'both_bottom'
  };
  const safeSide = Core.analyze({ ...base, stepRiseCm: 14.7 });
  assert.equal(safeSide.current.tipBack, false);
  assert.ok(safeSide.current.upperMassKg > 0);
  const tipSide = Core.analyze({ ...base, stepRiseCm: 15.3 });
  assert.equal(tipSide.current.tipBack, true);
  assert.ok(tipSide.current.upperMassKg < 0);
  assert.equal(tipSide.current.status, 'tip_back');
});

test('6. Physical infeasibility when horizontal spanX <= 1 cm (steep slope + tall diagonal grip)', () => {
  const res = Core.analyze({
    ...Core.DEFAULT_INPUT,
    lengthCm: 60,
    heightCm: 120,
    stepRiseCm: 20,
    stepRunCm: 25,
    gripMode: 'diagonal_balance'
  });
  assert.equal(res.ok, true);
  assert.equal(res.current.infeasible, true);
  assert.ok(res.suggestions.length >= 1);
  const fixed = Core.analyze({ ...Core.DEFAULT_INPUT, lengthCm: 60, heightCm: 120, stepRiseCm: 20, stepRunCm: 25, ...res.suggestions[0].patch });
  assert.equal(fixed.current.infeasible, false);
});

test('7. Actionable suggestions genuinely reduce peak per-person load when applied', () => {
  const res = Core.analyze(Core.DEFAULT_INPUT);
  const diagSug = res.suggestions.find(s => s.id === 'adopt_diagonal');
  const addLowerSug = res.suggestions.find(s => s.id === 'add_lower_person');
  assert.ok(diagSug && addLowerSug);

  const afterDiag = Core.analyze({ ...Core.DEFAULT_INPUT, ...diagSug.patch });
  assert.equal(afterDiag.current.status, 'balanced');
  assert.ok(afterDiag.current.maxPerPersonKg <= Core.DEFAULT_INPUT.safeLimitKg);

  const afterAdd = Core.analyze({ ...Core.DEFAULT_INPUT, ...addLowerSug.patch });
  assert.equal(afterAdd.input.lowerCount, 2);
  assert.ok(afterAdd.current.lowerPerPersonKg <= Core.DEFAULT_INPUT.safeLimitKg);
});

test('8. Invalid inputs are rejected cleanly', () => {
  const bads = [
    null,
    { ...Core.DEFAULT_INPUT, gripMode: 'invalid' },
    { ...Core.DEFAULT_INPUT, massKg: 0 },
    { ...Core.DEFAULT_INPUT, massKg: -10 },
    { ...Core.DEFAULT_INPUT, massKg: 9999 },
    { ...Core.DEFAULT_INPUT, lengthCm: 10 },
    { ...Core.DEFAULT_INPUT, heightCm: 5 },
    { ...Core.DEFAULT_INPUT, cgAlongPct: 5 },
    { ...Core.DEFAULT_INPUT, cgHeightPct: 95 },
    { ...Core.DEFAULT_INPUT, stepRiseCm: -1 },
    { ...Core.DEFAULT_INPUT, stepRunCm: 10 },
    { ...Core.DEFAULT_INPUT, lowerCount: 1.5 },
    { ...Core.DEFAULT_INPUT, upperCount: 0 },
    { ...Core.DEFAULT_INPUT, safeLimitKg: NaN }
  ];
  for (const b of bads) {
    const r = Core.analyze(b);
    assert.equal(r.ok, false);
    assert.ok(Array.isArray(r.errors) && r.errors.length > 0);
  }
});

test('9. 300 randomized configurations crosschecked against independent 2x2 equilibrium solver', () => {
  const rnd = mulberry32(20261212234);
  const modes = ['both_bottom', 'diagonal_balance', 'both_top', 'custom'];
  let feasibleCount = 0;
  for (let i = 0; i < 300; i++) {
    const mode = modes[Math.floor(rnd() * modes.length)];
    const inp = {
      massKg: Math.round((5 + rnd() * 400) * 10) / 10,
      lengthCm: Math.round(40 + rnd() * 260),
      heightCm: Math.round(20 + rnd() * 160),
      cgAlongPct: Math.round(15 + rnd() * 70),
      cgHeightPct: Math.round(15 + rnd() * 70),
      stepRiseCm: Math.round(rnd() * 35 * 10) / 10,
      stepRunCm: Math.round((18 + rnd() * 32) * 10) / 10,
      gripMode: mode,
      gripAU: Math.round(rnd() * 30),
      gripAV: Math.round(rnd() * 100),
      gripBU: Math.round(60 + rnd() * 40),
      gripBV: Math.round(rnd() * 100),
      lowerCount: 1 + Math.floor(rnd() * 4),
      upperCount: 1 + Math.floor(rnd() * 4),
      safeLimitKg: Math.round(20 + rnd() * 60)
    };
    const res = Core.analyze(inp);
    assert.equal(res.ok, true);
    assert.equal(res.slopeScan.length, 7);

    const L = inp.lengthCm / 100;
    const H = inp.heightCm / 100;
    const grips = Core.resolveGripPoints(inp);
    const theta = Math.atan2(inp.stepRiseCm, inp.stepRunCm);
    const ref = independentSolve(
      inp.massKg, L, H,
      (inp.cgAlongPct / 100) * L, (inp.cgHeightPct / 100) * H,
      grips.a.u, grips.a.v, grips.b.u, grips.b.v, theta
    );
    assert.equal(res.current.infeasible, ref.infeasible);
    if (!ref.infeasible) {
      feasibleCount++;
      assert.ok(Math.abs(res.current.lowerMassKg - ref.mA) < 1e-9);
      assert.ok(Math.abs(res.current.upperMassKg - ref.mB) < 1e-9);
      assert.ok(Math.abs(res.current.lowerMassKg + res.current.upperMassKg - inp.massKg) < 1e-9);
      const torque = res.current.upperMassKg * (ref.xB - ref.xG) - res.current.lowerMassKg * (ref.xG - ref.xA);
      assert.ok(Math.abs(torque) < 1e-7);
    }
  }
  assert.ok(feasibleCount > 200);
});
