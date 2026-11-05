// Independent numerical/unit checks, not experimental or paper reproduction.
// Synthetic inputs below are not PbS material constants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coefficient, coefficientParameters, multiplication, runLocal } from '../core/local.mjs';

function close(actual, expected, tolerance = 1e-10) {
  assert.ok(Number.isFinite(actual), `Expected finite value, received ${actual}`);
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} differs from ${expected}`);
}

// Solve the independent backward expected-descendant ODE by RK4:
// u'=-alpha(u+v), v'=beta(u+v), v(0)=0, u(W)=1.
// Shooting from u(0)=1 gives Me=1/u(W), Mh=1+Me*v(W).
function meanByOde(alpha, beta, width, steps = 10000) {
  const h = width / steps;
  let u = 1, v = 0;
  const derivative = (e, hole) => [-alpha * (e + hole), beta * (e + hole)];
  for (let i = 0; i < steps; i++) {
    const a = derivative(u, v);
    const b = derivative(u + h*a[0]/2, v + h*a[1]/2);
    const c = derivative(u + h*b[0]/2, v + h*b[1]/2);
    const d = derivative(u + h*c[0], v + h*c[1]);
    u += h * (a[0] + 2*b[0] + 2*c[0] + d[0]) / 6;
    v += h * (a[1] + 2*b[1] + 2*c[1] + d[1]) / 6;
  }
  return { Me: 1/u, Mh: 1 + v/u };
}

test('generalized exponent is explicit and changes curvature on either side of Ecrit', () => {
  const p = { A: 7e6, Ecrit: 9e7, exponent: 1.4 };
  close(coefficient(p.Ecrit, p), p.A / Math.E);
  for (const exponent of [1, 1.4, 1.6, 2.3]) {
    const coeff = coefficient(p.Ecrit / 2, { ...p, exponent });
    close(-Math.log(coeff / p.A), 2 ** exponent);
  }
  assert.ok(coefficient(p.Ecrit/2, {...p,exponent:1.6}) < coefficient(p.Ecrit/2, {...p,exponent:1}));
  assert.ok(coefficient(p.Ecrit*2, {...p,exponent:1.6}) > coefficient(p.Ecrit*2, {...p,exponent:1}));
  assert.throws(() => coefficientParameters({ A: 1, Ecrit: 2 }, 'electron'));
});

test('coefficient conversion cm^-1 and V/cm to SI preserves the dimensionless exponent', () => {
  const fieldCm = 3e5, aCm = 2e4, criticalCm = 8e5, exponent = 1.615;
  const expectedPerCm = aCm * Math.exp(-((criticalCm / fieldCm) ** exponent));
  const si = coefficient(fieldCm * 100, { A: aCm * 100, Ecrit: criticalCm * 100, exponent });
  close(si / 100, expectedPerCm);
});

test('Part I Table II Gamma-A equation evaluation keeps direction and carrier columns intact', () => {
  // Source transcribed in research/equations.md, Part I PDF p11 Table II.
  // This is GaN equation evaluation only, not PbS material data or graph reproduction.
  const electron = {A:2.0496e8,Ecrit:1.27e9,exponent:1.07};
  const hole = {A:2.0415e8,Ecrit:9.141e8,exponent:1.41};
  close(coefficient(3.5e8,electron),3863821.69872542,1e-12);
  close(coefficient(3.5e8,hole),4252387.11903610,1e-12);
  assert.ok(coefficient(3.5e8,hole)/coefficient(3.5e8,electron)>1);
  assert.ok(Math.abs(coefficient(3.5e8,hole)-coefficient(3.5e8,{...hole,exponent:1}))>1e6);
});

test('pure injection multiplication agrees with an independent backward ODE', () => {
  for (const [alpha, beta, width] of [[2e6, 3e5, 3e-7], [2e5, 1e6, 5e-7], [1e6, 1e6, 5e-7], [0, 1e6, 7e-7], [1e6, 0, 7e-7]]) {
    const calculated = multiplication(alpha, beta, width);
    const independent = meanByOde(alpha, beta, width);
    assert.equal(calculated.status, 'ok');
    close(calculated.Me, independent.Me, 2e-10);
    close(calculated.Mh, independent.Mh, 2e-10);
  }
});

test('carrier interchange swaps pure-injection gain and noise, without assuming k<=1', () => {
  for (const [alpha, beta] of [[4e5, 2e6], [1e6, 1e6], [0, 2e6], [1e-7, 2e6]]) {
    const direct = multiplication(alpha, beta, 2e-7);
    const swapped = multiplication(beta, alpha, 2e-7);
    close(direct.Me, swapped.Mh); close(direct.Mh, swapped.Me);
    close(direct.Fe, swapped.Fh); close(direct.Fh, swapped.Fe);
  }
});

test('equal and nearly equal rates are continuous through the analytic removable singularity', () => {
  const alpha = 1e6, width = 6e-7, expected = 1/(1-alpha*width);
  const exact = multiplication(alpha, alpha, width);
  close(exact.Me, expected); close(exact.Mh, expected);
  close(exact.Fe, expected); close(exact.Fh, expected);
  for (const epsilon of [-1e-9, -1e-12, 1e-12, 1e-9]) {
    const near = multiplication(alpha, alpha*(1+epsilon), width);
    close(near.Me, expected, 1e-8); close(near.Mh, expected, 1e-8);
  }
});

test('zero-II and one-carrier limits distinguish gain from excess noise', () => {
  assert.deepEqual(multiplication(0, 0, 1e-6), { Me: 1, Mh: 1, Fe: 1, Fh: 1, status: 'ok' });
  const electron = multiplication(2e6, 0, 3e-7);
  close(electron.Me, Math.exp(.6)); close(electron.Mh, 1);
  close(electron.Fe, 2-Math.exp(-.6)); close(electron.Fh, 1);
});

test('critical denominator is marked breakdown rather than emitting a negative or clipped finite gain', () => {
  const alpha = 2e6, beta = 1e6;
  const criticalWidth = Math.log(alpha/beta)/(alpha-beta);
  assert.equal(multiplication(alpha,beta,criticalWidth*(1+1e-8)).status, 'breakdown');
  assert.equal(multiplication(alpha,beta,criticalWidth*(1-1e-8)).status, 'ok');
  assert.equal(multiplication(1e6,1e6,1e-6).status, 'breakdown');
});

test('run preserves independent electron/hole exponents and leaves missing velocity uncomputed', () => {
  const input = { model:'local', electron:{A:1e7,Ecrit:8e7,exponent:1.4}, hole:{A:1e7,Ecrit:8e7,exponent:1.6}, width:2e-7, probeField:4e7, fieldMin:2e7, fieldMax:6e7, points:5, voltageMin:0, voltageMax:8 };
  const result = runLocal(input);
  assert.ok(result.probe.alpha > result.probe.beta);
  close(result.probe.k, Math.exp(2**1.4 - 2**1.6));
  assert.equal(result.probe.transitElectron,null); assert.equal(result.probe.transitHole,null);
  const altered = runLocal({...input,velocityElectron:1e4,velocityHole:2e4});
  close(altered.probe.transitElectron,2e-11); close(altered.probe.transitHole,1e-11);
  close(altered.probe.Me,result.probe.Me); close(altered.probe.Mh,result.probe.Mh);
  assert.equal(result.input.electron.exponent,1.4); assert.equal(result.input.hole.exponent,1.6);
});
