import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Moresco et al., J. Appl. Phys. 106, 063719 (2009), Sec. III.
// SI units: x [m], field [V/m], A [1/m], Ecrit [V/m], thresholdEv [eV].
// Field values are magnitudes. Electrons move to +x and holes to -x.
export const ganExample = {
  fieldProfile: [{ x: 0, field: 4e8 }, { x: 100e-9, field: 4e8 }],
  electron: { A: 6.138e7, Ecrit: 6.656e8, exponent: 1.562, thresholdEv: 3.5 },
  hole: { A: 4.181e8, Ecrit: 1.181e9, exponent: 1.244, thresholdEv: 3.5 },
  gridPoints: 5,
};

function finite(value, name, min = 0, strict = false) {
  if (!Number.isFinite(value) || value < min || (strict && value === min)) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
}

function validate(input) {
  const { fieldProfile, electron, hole, gridPoints, tolerance, maxIterations } = input;
  if (!Array.isArray(fieldProfile) || fieldProfile.length < 2 || fieldProfile[0].x !== 0) {
    throw new Error('fieldProfile requires at least two points and must start at x=0.');
  }
  for (const [i, point] of fieldProfile.entries()) {
    finite(point.x, 'x');
    finite(point.field, 'field magnitude');
    if (i > 0 && point.x <= fieldProfile[i - 1].x) {
      throw new Error('fieldProfile positions must be strictly increasing.');
    }
  }
  for (const carrier of [electron, hole]) {
    finite(carrier.A, 'A');
    finite(carrier.Ecrit, 'Ecrit');
    finite(carrier.exponent, 'exponent', 0, true);
    finite(carrier.thresholdEv, 'thresholdEv');
  }
  if (!Number.isInteger(gridPoints) || gridPoints < 3 || gridPoints > 201) {
    throw new Error('gridPoints must be an integer from 3 to 201.');
  }
  finite(tolerance, 'tolerance', 0, true);
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 100000) {
    throw new Error('maxIterations must be an integer from 1 to 100000.');
  }
}

function fieldAt(points, x) {
  let i = 1;
  while (i < points.length - 1 && x > points[i].x) i++;
  const left = points[i - 1], right = points[i];
  const fraction = (x - left.x) / (right.x - left.x);
  return left.field + fraction * (right.field - left.field);
}

function enabledRate(field, { A, Ecrit, exponent }) {
  return field === 0 ? 0 : A * Math.exp(-((Ecrit / field) ** exponent));
}

// Integral of the linear field over the first distance l of a segment.
function work(l, length, fieldStart, fieldEnd) {
  return l * (fieldStart + (fieldEnd - fieldStart) * (l / length) / 2);
}

function distanceToThreshold(length, fieldStart, fieldEnd, remainingEv) {
  let low = 0, high = length;
  for (let i = 0; i < 56; i++) {
    const mid = (low + high) / 2;
    if (work(mid, length, fieldStart, fieldEnd) < remainingEv) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

// Conditional mean of t on [0,L], with density proportional to exp(-rate*t).
function meanOffset(rate, length) {
  const tau = rate * length;
  if (tau < 1e-4) return length * (0.5 - tau / 12 + tau ** 3 / 720);
  return 1 / rate - length / Math.expm1(tau);
}

function firstEventRow(nodes, segments, start, direction, carrier, trace) {
  const startX = segments[start].x;
  let remainingEv = carrier.thresholdEv, survival = 1;
  let deadEnd = remainingEv === 0 ? startX : null;
  const weights = Array(nodes.length).fill(0);
  const bins = [];
  for (let i = start; i + direction >= 0 && i + direction < segments.length; i += direction) {
    const from = segments[i], to = segments[i + direction];
    const length = Math.abs(to.x - from.x);
    let disabledLength = 0;
    if (remainingEv > 0) {
      const segmentWork = work(length, length, from.field, to.field);
      if (segmentWork <= remainingEv) {
        remainingEv -= segmentWork;
        if (remainingEv === 0) deadEnd = to.x;
        continue;
      }
      disabledLength = distanceToThreshold(length, from.field, to.field, remainingEv);
      deadEnd = from.x + direction * disabledLength;
      remainingEv = 0;
    }
    const enabledLength = length - disabledLength;
    const enabledStart = from.x + direction * disabledLength;
    const enabledStartField = from.field + (to.field - from.field) * disabledLength / length;
    const rate = enabledRate((enabledStartField + to.field) / 2, carrier);
    const integratedHazard = rate * enabledLength;
    const probability = survival * -Math.expm1(-integratedHazard);
    if (probability > 0) {
      const eventX = enabledStart + direction * meanOffset(rate, enabledLength);
      const step = nodes[1] - nodes[0];
      const left = Math.min(nodes.length - 2, Math.max(0, Math.floor(eventX / step)));
      const right = left + 1;
      const fraction = Math.min(1, Math.max(0, (eventX - nodes[left]) / (nodes[right] - nodes[left])));
      const leftWeight = probability * (1 - fraction), rightWeight = probability * fraction;
      weights[left] += leftWeight;
      weights[right] += rightWeight;
      if (trace) bins.push({
        enabledStart, enabledEnd: to.x, enabledLength, rate, survivalBefore: survival,
        probability, eventX, leftNode: left, rightNode: right, leftWeight, rightWeight,
      });
    }
    survival *= Math.exp(-integratedHazard);
  }
  const eventProbability = weights.reduce((sum, value) => sum + value, 0);
  return { weights, survival, eventProbability, deadEnd, bins };
}

function update(rows, same, opposite) {
  return rows.map(row => row.weights.reduce(
    (sum, weight, j) => sum + weight * (2 * same[j] + opposite[j]), row.survival,
  ));
}

function gain(z, y) {
  return { Me: (z[0] + 1) / 2, Mh: (y.at(-1) + 1) / 2 };
}

function relativeDifference(next, current) {
  return Math.max(...next.map((value, i) => Math.abs(value - current[i]) / Math.max(1, Math.abs(current[i]))));
}

export function solveRecurrence(config) {
  const input = { tolerance: 1e-12, maxIterations: 10000, ...config };
  validate(input);
  const { fieldProfile, electron, hole, gridPoints: n, tolerance, maxIterations } = input;
  const width = fieldProfile.at(-1).x;
  const nodes = Array.from({ length: n }, (_, i) => i === n - 1 ? width : width * i / (n - 1));
  const segments = [...new Set([...nodes, ...fieldProfile.map(point => point.x)])]
    .sort((a, b) => a - b).map(x => ({ x, field: fieldAt(fieldProfile, x) }));
  const nodeIndex = new Map(segments.map((point, i) => [point.x, i]));
  const electronRows = nodes.map((x, i) => firstEventRow(nodes, segments, nodeIndex.get(x), 1, electron, i === 0));
  const holeRows = nodes.map((x, i) => firstEventRow(nodes, segments, nodeIndex.get(x), -1, hole, i === n - 1));
  const normalizationError = Math.max(...[...electronRows, ...holeRows].map(
    row => Math.abs(row.survival + row.eventProbability - 1),
  ));
  if (normalizationError > 1e-10) throw new Error('First-event probability is not conserved.');
  let z = Array(n).fill(1), y = Array(n).fill(1);
  let status = 'iteration_limit', relativeResidual = null;
  const iterations = [{ step: 0, ...gain(z, y), z: [...z], y: [...y] }];
  for (let step = 1; step <= maxIterations; step++) {
    const nextZ = update(electronRows, z, y), nextY = update(holeRows, y, z);
    if (![...nextZ, ...nextY].every(Number.isFinite)) {
      status = 'overflow_without_convergence';
      break;
    }
    const relativeChange = Math.max(relativeDifference(nextZ, z), relativeDifference(nextY, y));
    const record = { step, ...gain(nextZ, nextY), relativeChange };
    if (step <= 3) Object.assign(record, { z: nextZ, y: nextY });
    iterations.push(record);
    z = nextZ;
    y = nextY;
    if (relativeChange <= tolerance) {
      status = 'converged';
      break;
    }
  }
  if (status === 'converged') {
    relativeResidual = Math.max(
      relativeDifference(update(electronRows, z, y), z),
      relativeDifference(update(holeRows, y, z), y),
    );
    if (relativeResidual > tolerance) status = 'residual_above_tolerance';
  }
  return {
    input, status, width, nodes, electronRows, holeRows, iterations,
    normalizationError, relativeResidual,
    solution: status === 'converged' ? {
      z, y, ...gain(z, y), Mpair: z.map((v, i) => (v + y[i]) / 2),
    } : null,
  };
}

function printCase(result) {
  const { input, status, iterations, solution } = result;
  console.log(`\nGrid points: ${input.gridPoints} | status: ${status}`);
  const e = result.electronRows[0], h = result.holeRows.at(-1);
  console.table([
    { primary: 'electron at x=0', deadEnd_nm: e.deadEnd === null ? null : e.deadEnd * 1e9, firstII: e.eventProbability, noIIExit: e.survival },
    { primary: 'hole at x=W', deadEnd_nm: h.deadEnd === null ? null : h.deadEnd * 1e9, firstII: h.eventProbability, noIIExit: h.survival },
  ]);
  if (input.gridPoints <= 9) {
    console.log('Electron first-event bins and their node weights');
    console.table(e.bins.map(bin => ({
      from_nm: bin.enabledStart * 1e9, to_nm: bin.enabledEnd * 1e9, event_nm: bin.eventX * 1e9,
      probability: bin.probability, leftWeight: bin.leftWeight, rightWeight: bin.rightWeight,
    })));
  }
  const selected = new Set([0, 1, 2, 3, 5, 10, 20, 50, iterations.at(-1).step]);
  console.table(iterations.filter(row => selected.has(row.step)).map(({ z, y, ...row }) => row));
  if (solution) console.log('Converged gains:', { Me: solution.Me, Mh: solution.Mh });
  else console.log('No converged gain. Inspect inputs, grid and convergence.');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2);
  const files = args.filter(arg => arg !== '--json');
  if (files.length > 1 || files.some(arg => arg.startsWith('--'))) {
    throw new Error('Usage: node gan_part2_recurrence.mjs [input.json] [--json]');
  }
  const cases = files.length ? [JSON.parse(readFileSync(files[0], 'utf8'))] : [
    ganExample, { ...ganExample, gridPoints: 201 },
  ];
  const results = cases.map(solveRecurrence);
  if (args.includes('--json')) console.log(JSON.stringify(results, null, 2));
  else results.forEach(printCase);
  if (results.some(result => result.status !== 'converged')) process.exitCode = 2;
}
