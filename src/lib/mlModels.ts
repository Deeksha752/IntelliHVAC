import type {
  HvacReading, DetectionSettings, ClassMetrics, ShapImportance, ShapExplanation,
  FaultModelResult, EnergyModelResult, ComfortModelResult, Co2Forecast,
} from '@/types';

// =====================================================================
// Lightweight in-browser models with evaluation metrics and SHAP.
//   - Logistic regression  -> fault classification (HVAC Monitor)
//   - Ridge regression     -> energy prediction (EnergyLeak), comfort vote (ComfortIQ)
//   - Seasonal profile     -> CO2 forecasting (VentilationIQ)
// SHAP values use the exact closed form for linear models:
//   phi_j(x) = w_j * (x_j - E[x_j])  (feature-independent / interventional SHAP)
// For the logistic model the contributions are in log-odds units.
// =====================================================================

// ---------- helpers ----------
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const mean = (a: number[]) => (a.length ? sum(a) / a.length : 0);
const std = (a: number[], m = mean(a)) => (a.length ? Math.sqrt(sum(a.map((v) => (v - m) ** 2)) / a.length) : 0);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const sortKey = (r: HvacReading) => `${r.date} ${String(r.hour).padStart(2, '0')}`;
const byTime = (a: HvacReading, b: HvacReading) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0);

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function isWeekendDate(date: string): number {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return Number.isNaN(d) ? 0 : d === 0 || d === 6 ? 1 : 0;
}

function isSimulated(readings: HvacReading[]): boolean {
  return readings.some((r) => !String(r.id).startsWith('csv-'));
}

function solveLinear(A: number[][], b: number[]): number[] {
  const n = A.length;
  const aug = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(aug[r][col]) > Math.abs(aug[maxRow][col])) maxRow = r;
    [aug[col], aug[maxRow]] = [aug[maxRow], aug[col]];
    if (Math.abs(aug[col][col]) < 1e-12) continue;
    for (let r = col + 1; r < n; r++) {
      const f = aug[r][col] / aug[col][col];
      for (let c = col; c <= n; c++) aug[r][c] -= f * aug[col][c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = aug[r][n];
    for (let c = r + 1; c < n; c++) s -= aug[r][c] * x[c];
    x[r] = Math.abs(aug[r][r]) < 1e-12 ? 0 : s / aug[r][r];
  }
  return x;
}

/** Ridge regression on standardised features (intercept = mean of y). */
function ridge(Z: number[][], y: number[], lambda = 1e-3): { w: number[]; b: number } {
  const n = Z.length;
  const d = Z[0].length;
  const b = mean(y);
  const A = Array.from({ length: d }, () => new Array(d).fill(0));
  const c = new Array(d).fill(0);
  for (let i = 0; i < n; i++) {
    const yi = y[i] - b;
    for (let a = 0; a < d; a++) {
      c[a] += Z[i][a] * yi;
      for (let k = a; k < d; k++) A[a][k] += Z[i][a] * Z[i][k];
    }
  }
  for (let a = 0; a < d; a++) {
    for (let k = 0; k < a; k++) A[a][k] = A[k][a];
    A[a][a] += lambda * n;
  }
  return { w: solveLinear(A, c), b };
}

interface Scaler { mean: number[]; sd: number[] }

function fitScaler(X: number[][]): Scaler {
  const d = X[0].length;
  const m: number[] = [];
  const s: number[] = [];
  for (let j = 0; j < d; j++) {
    const col = X.map((r) => r[j]);
    const mj = mean(col);
    const sj = std(col, mj);
    m.push(mj);
    s.push(sj > 1e-9 ? sj : 1);
  }
  return { mean: m, sd: s };
}

const scaleRow = (x: number[], sc: Scaler, clip = 12) =>
  x.map((v, j) => Math.max(-clip, Math.min(clip, (v - sc.mean[j]) / sc.sd[j])));

const sigmoid = (s: number) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, s))));

function trainLogistic(Z: number[][], y: number[], posWeight: number, epochs = 500, lr = 0.2, l2 = 1e-3) {
  const d = Z[0].length;
  const w = new Array(d).fill(0);
  let b = 0;
  const sw = y.map((v) => (v === 1 ? posWeight : 1));
  const wsum = sum(sw);
  for (let e = 0; e < epochs; e++) {
    const gw = new Array(d).fill(0);
    let gb = 0;
    for (let i = 0; i < Z.length; i++) {
      let s = b;
      for (let j = 0; j < d; j++) s += w[j] * Z[i][j];
      const err = (sigmoid(s) - y[i]) * sw[i];
      for (let j = 0; j < d; j++) gw[j] += err * Z[i][j];
      gb += err;
    }
    for (let j = 0; j < d; j++) w[j] -= lr * (gw[j] / wsum + l2 * w[j]);
    b -= (lr * gb) / wsum;
  }
  return { w, b };
}

// ---------- metrics ----------
export function classificationMetrics(yTrue: number[], yPred: number[], classes: string[]): ClassMetrics {
  const k = classes.length;
  const confusion = Array.from({ length: k }, () => new Array(k).fill(0));
  for (let i = 0; i < yTrue.length; i++) confusion[yTrue[i]][yPred[i]]++;
  const precision: number[] = [];
  const recall: number[] = [];
  const f1: number[] = [];
  const support: number[] = [];
  for (let c = 0; c < k; c++) {
    const tp = confusion[c][c];
    const fp = sum(confusion.map((row) => row[c])) - tp;
    const fn = sum(confusion[c]) - tp;
    const p = tp + fp > 0 ? tp / (tp + fp) : 0;
    const r = tp + fn > 0 ? tp / (tp + fn) : 0;
    precision.push(p);
    recall.push(r);
    f1.push(p + r > 0 ? (2 * p * r) / (p + r) : 0);
    support.push(tp + fn);
  }
  const correct = confusion.reduce((a, row, i) => a + row[i], 0);
  return {
    classes,
    confusion,
    accuracy: yTrue.length ? correct / yTrue.length : 0,
    precision,
    recall,
    f1,
    support,
    macroPrecision: mean(precision),
    macroRecall: mean(recall),
    macroF1: mean(f1),
  };
}

// ---------- SHAP (linear) ----------
function shapImportance(names: string[], w: number[], Zs: number[][]): ShapImportance[] {
  return names
    .map((feature, j) => ({
      feature,
      meanAbs: mean(Zs.map((z) => Math.abs(w[j] * z[j]))),
      direction: (w[j] >= 0 ? 'increases' : 'decreases') as 'increases' | 'decreases',
    }))
    .sort((a, b) => b.meanAbs - a.meanAbs);
}

function shapExplain(
  names: string[], w: number[], z: number[], raw: number[],
  base: number, output: number, label: string, unit: string, outputLabel: string,
): ShapExplanation {
  return {
    label,
    base,
    output,
    unit,
    outputLabel,
    contributions: names
      .map((feature, j) => ({ feature, value: raw[j], shap: w[j] * z[j] }))
      .sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap)),
  };
}

const finiteMean = (vals: number[]) => mean(vals.filter(isNum));
const fill = (v: number, fallback: number) => (isNum(v) ? v : fallback);

// =====================================================================
// 1. HVAC Monitor — fault classification (logistic regression)
// =====================================================================
const FAULT_FEATURES = [
  'kWh vs room-hour baseline', 'Indoor temperature', 'Humidity', 'Occupancy', 'Outdoor temperature', 'Night hours (21-05)',
];

export function evaluateFaultModel(readings: HvacReading[]): FaultModelResult {
  const empty = (reason: string, labelSource = ''): FaultModelResult => ({
    available: false, reason, labelSource, nTrain: 0, nTest: 0, positivesTrain: 0, positivesTest: 0,
    metrics: null, importance: [], examples: [],
  });

  const rows = readings.filter((r) => !r.isDuplicate && isNum(r.electricityKwh) && r.electricityKwh >= 0).sort(byTime);
  if (rows.length < 200) return empty('At least 200 valid readings are needed to train and test the classifier.');

  const simulated = isSimulated(readings);
  const labelSource = simulated
    ? 'Ground truth: faults injected into the built-in simulated dataset.'
    : 'Labels come from the import rule that flags implausible readings (e.g. > 500 kWh), so these metrics show how well the model reproduces that rule.';

  const groups = new Map<string, number[]>();
  for (const r of rows) {
    const k = `${r.floor}|${r.hour}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r.electricityKwh);
  }
  const baseline = new Map<string, number>();
  for (const [k, v] of groups) baseline.set(k, median(v) || 1);

  const tMean = finiteMean(rows.map((r) => r.temperatureC));
  const hMean = finiteMean(rows.map((r) => r.humidityPct));
  const oMean = finiteMean(rows.map((r) => r.occupancy));
  const outMean = finiteMean(rows.map((r) => r.outdoorTempC));

  const X = rows.map((r) => [
    r.electricityKwh / (baseline.get(`${r.floor}|${r.hour}`) || 1),
    fill(r.temperatureC, tMean),
    fill(r.humidityPct, hMean),
    fill(r.occupancy, oMean),
    fill(r.outdoorTempC, outMean),
    r.hour < 6 || r.hour > 20 ? 1 : 0,
  ]);
  const y = rows.map((r) => (r.isInconsistent ? 1 : 0));

  const split = Math.floor(rows.length * 0.7);
  const Xtr = X.slice(0, split);
  const Xte = X.slice(split);
  const ytr = y.slice(0, split);
  const yte = y.slice(split);
  const posTr = sum(ytr);
  const posTe = sum(yte);
  if (posTr < 3 || posTe < 2) {
    return empty(`Too few labelled faults to evaluate (${posTr} in training, ${posTe} in test).`, labelSource);
  }

  const sc = fitScaler(Xtr);
  const Ztr = Xtr.map((x) => scaleRow(x, sc));
  const Zte = Xte.map((x) => scaleRow(x, sc));
  const posWeight = Math.min(10, Math.sqrt((ytr.length - posTr) / posTr));
  const { w, b } = trainLogistic(Ztr, ytr, posWeight);

  const probs = Zte.map((z) => sigmoid(b + sum(z.map((v, j) => v * w[j]))));
  const pred = probs.map((p) => (p >= 0.5 ? 1 : 0));
  const metrics = classificationMetrics(yte, pred, ['normal', 'abnormal']);

  const top = probs
    .map((p, i) => ({ p, i }))
    .filter((o) => pred[o.i] === 1)
    .sort((a, c) => c.p - a.p)
    .slice(0, 3);
  const examples = top.map(({ p, i }) => {
    const r = rows[split + i];
    return shapExplain(
      FAULT_FEATURES, w, Zte[i], Xte[i], b, p,
      `${r.floor} · ${r.date} ${String(r.hour).padStart(2, '0')}:00`, 'log-odds', `P(abnormal) = ${(p * 100).toFixed(0)}%`,
    );
  });

  return {
    available: true, labelSource, nTrain: ytr.length, nTest: yte.length,
    positivesTrain: posTr, positivesTest: posTe, metrics,
    importance: shapImportance(FAULT_FEATURES, w, Zte), examples,
  };
}

// =====================================================================
// 2. EnergyLeak — multivariate energy regression (ridge)
// =====================================================================
const ENERGY_FEATURES = [
  'Occupancy', 'Outdoor temperature', 'Indoor temperature', 'Humidity', 'Peak hours (13-17)', 'Night hours (21-05)', 'Weekend', 'Room baseline',
];

export function evaluateEnergyModel(readings: HvacReading[]): EnergyModelResult {
  const none = (reason: string): EnergyModelResult => ({
    available: false, reason, nTrain: 0, nTest: 0, metrics: null, importance: [], examples: [],
  });
  const rows = readings.filter((r) => !r.isDuplicate && !r.isInconsistent && isNum(r.electricityKwh)).sort(byTime);
  if (rows.length < 200) return none('At least 200 valid readings are needed to train and test the model.');

  const split = Math.floor(rows.length * 0.8);
  const train = rows.slice(0, split);
  const test = rows.slice(split);

  const roomSums = new Map<string, number[]>();
  for (const r of train) {
    if (!roomSums.has(r.floor)) roomSums.set(r.floor, []);
    roomSums.get(r.floor)!.push(r.electricityKwh);
  }
  const globalMean = mean(train.map((r) => r.electricityKwh));
  const roomMean = (f: string) => (roomSums.has(f) ? mean(roomSums.get(f)!) : globalMean);

  const tMean = finiteMean(rows.map((r) => r.temperatureC));
  const hMean = finiteMean(rows.map((r) => r.humidityPct));
  const oMean = finiteMean(rows.map((r) => r.occupancy));
  const outMean = finiteMean(rows.map((r) => r.outdoorTempC));

  const feat = (r: HvacReading) => [
    fill(r.occupancy, oMean),
    fill(r.outdoorTempC, outMean),
    fill(r.temperatureC, tMean),
    fill(r.humidityPct, hMean),
    r.hour >= 13 && r.hour <= 17 ? 1 : 0,
    r.hour < 6 || r.hour > 20 ? 1 : 0,
    isWeekendDate(r.date),
    roomMean(r.floor),
  ];

  const Xtr = train.map(feat);
  const Xte = test.map(feat);
  const sc = fitScaler(Xtr);
  const Ztr = Xtr.map((x) => scaleRow(x, sc));
  const Zte = Xte.map((x) => scaleRow(x, sc));
  const { w, b } = ridge(Ztr, train.map((r) => r.electricityKwh));
  const pred = Zte.map((z) => b + sum(z.map((v, j) => v * w[j])));
  const actual = test.map((r) => r.electricityKwh);

  const errs = actual.map((a, i) => a - pred[i]);
  const mae = mean(errs.map(Math.abs));
  const rmse = Math.sqrt(mean(errs.map((e) => e * e)));
  const am = mean(actual);
  const ssTot = sum(actual.map((a) => (a - am) ** 2));
  const r2 = ssTot > 0 ? 1 - sum(errs.map((e) => e * e)) / ssTot : 0;
  const pct = actual.map((a, i) => (a > 0 ? Math.abs(errs[i] / a) * 100 : NaN)).filter(isNum);
  const mape = mean(pct);

  const topIdx = actual.map((a, i) => ({ a, i })).sort((p, q) => q.a - p.a).slice(0, 3);
  const examples = topIdx.map(({ i }) => {
    const r = test[i];
    return shapExplain(
      ENERGY_FEATURES, w, Zte[i], Xte[i], b, pred[i],
      `${r.floor} · ${r.date} ${String(r.hour).padStart(2, '0')}:00`, 'kWh', `Predicted ${pred[i].toFixed(1)} kWh (actual ${actual[i].toFixed(1)})`,
    );
  });

  return {
    available: true, nTrain: train.length, nTest: test.length,
    metrics: { mae, rmse, r2, mape }, importance: shapImportance(ENERGY_FEATURES, w, Zte), examples,
  };
}

// =====================================================================
// 3. ComfortIQ — thermal comfort prediction from occupant votes
// =====================================================================
const COMFORT_CLASSES = ['too_cold', 'comfortable', 'too_warm'];
const voteClass = (v: number) => (v >= 1.5 ? 2 : v <= -1.5 ? 0 : 1);

export function evaluateComfortModel(readings: HvacReading[], settings: DetectionSettings): ComfortModelResult {
  const base: ComfortModelResult = {
    available: false, simulatedVotes: isSimulated(readings), hasAirSpeed: false, nTrain: 0, nTest: 0,
    metrics: null, voteMae: 0, baselineAccuracy: 0, features: [], importance: [], examples: [],
  };
  const rows = readings
    .filter((r) => !r.isDuplicate && isNum(r.temperatureC) && isNum(r.humidityPct) && isNum(r.comfortVote) && r.comfortVote >= -3 && r.comfortVote <= 3)
    .sort(byTime);
  if (rows.length < 60) {
    return { ...base, reason: 'Comfort prediction needs occupant votes: add a comfort_vote column (-3 cold ... +3 hot) with at least 60 rows. Air speed (air_speed) is optional.' };
  }

  const hasAirSpeed = rows.filter((r) => isNum(r.airSpeedMs)).length >= rows.length * 0.7;
  const asMean = finiteMean(rows.map((r) => r.airSpeedMs as number));
  const outMean = finiteMean(rows.map((r) => r.outdoorTempC));

  let names = ['Temperature', 'Humidity'];
  let cols = rows.map((r) => [r.temperatureC, r.humidityPct]);
  if (hasAirSpeed) {
    names = [...names, 'Air speed'];
    cols = cols.map((c, i) => [...c, fill(rows[i].airSpeedMs as number, asMean)]);
  }
  if (std(rows.map((r) => fill(r.outdoorTempC, outMean))) > 1e-6) {
    names = [...names, 'Outdoor temperature'];
    cols = cols.map((c, i) => [...c, fill(rows[i].outdoorTempC, outMean)]);
  }

  const y = rows.map((r) => r.comfortVote as number);
  const split = Math.floor(rows.length * 0.7);
  const Xtr = cols.slice(0, split);
  const Xte = cols.slice(split);
  const sc = fitScaler(Xtr);
  const Ztr = Xtr.map((x) => scaleRow(x, sc));
  const Zte = Xte.map((x) => scaleRow(x, sc));
  const { w, b } = ridge(Ztr, y.slice(0, split));
  const pred = Zte.map((z) => b + sum(z.map((v, j) => v * w[j])));
  const yte = y.slice(split);

  const trueC = yte.map((v) => voteClass(v));
  const predC = pred.map((p) => voteClass(p));
  const metrics = classificationMetrics(trueC, predC, COMFORT_CLASSES);

  // Existing rule-based thresholds as a baseline
  const tMin = settings.tempMin > 0 ? Math.max(18, settings.tempMin) : 20;
  const tMax = Math.min(28, settings.tempMax);
  const ruleC = Xte.map((x) => (x[0] > tMax ? 2 : x[0] < tMin ? 0 : 1));
  const baselineAccuracy = mean(ruleC.map((c, i) => (c === trueC[i] ? 1 : 0)));

  const topIdx = pred.map((p, i) => ({ p, i })).sort((a, c) => Math.abs(c.p) - Math.abs(a.p)).slice(0, 3);
  const examples = topIdx.map(({ p, i }) => {
    const r = rows[split + i];
    return shapExplain(
      names, w, Zte[i], Xte[i], b, p,
      `${r.floor} · ${r.date} ${String(r.hour).padStart(2, '0')}:00`, 'vote', `Predicted vote ${p.toFixed(1)} → ${COMFORT_CLASSES[voteClass(p)].replace('_', ' ')}`,
    );
  });

  return {
    ...base, available: true, hasAirSpeed, nTrain: split, nTest: yte.length, metrics,
    voteMae: mean(yte.map((v, i) => Math.abs(v - pred[i]))), baselineAccuracy,
    features: names, importance: shapImportance(names, w, Zte), examples,
  };
}

// =====================================================================
// 4. VentilationIQ — CO2 forecasting (hour-of-day profile x recent level)
// =====================================================================
export function forecastCo2(readings: HvacReading[]): Co2Forecast {
  const none = (reason: string): Co2Forecast => ({
    available: false, reason, mae: 0, rmse: 0, backtestHours: 0, future: [], futureAbove1000: 0,
  });

  const buckets = new Map<number, { s: number; n: number }>();
  for (const r of readings) {
    if (!isNum(r.co2Ppm) || r.isDuplicate) continue;
    const baseMs = Date.parse(`${r.date}T00:00:00Z`);
    if (!Number.isFinite(baseMs)) continue;
    const ms = baseMs + r.hour * 3600000;
    const b = buckets.get(ms) ?? { s: 0, n: 0 };
    b.s += r.co2Ppm;
    b.n++;
    buckets.set(ms, b);
  }
  const series = [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([ms, b]) => ({ ms, v: b.s / b.n }));
  if (series.length < 72) return none('At least 72 hourly CO₂ readings are needed to train and back-test a forecast.');

  const build = (s: { ms: number; v: number }[]) => {
    const acc = [0, 1].map(() => Array.from({ length: 24 }, () => ({ s: 0, n: 0 })));
    const hourAll = Array.from({ length: 24 }, () => ({ s: 0, n: 0 }));
    for (const x of s) {
      const d = new Date(x.ms);
      const wk = d.getUTCDay() === 0 || d.getUTCDay() === 6 ? 1 : 0;
      const h = d.getUTCHours();
      acc[wk][h].s += x.v; acc[wk][h].n++;
      hourAll[h].s += x.v; hourAll[h].n++;
    }
    const overall = mean(s.map((x) => x.v));
    const profile = (ms: number) => {
      const d = new Date(ms);
      const wk = d.getUTCDay() === 0 || d.getUTCDay() === 6 ? 1 : 0;
      const h = d.getUTCHours();
      if (acc[wk][h].n) return acc[wk][h].s / acc[wk][h].n;
      if (hourAll[h].n) return hourAll[h].s / hourAll[h].n;
      return overall;
    };
    const last = s.slice(-24);
    const denom = mean(last.map((x) => profile(x.ms)));
    const ratio = denom > 0 ? Math.max(0.7, Math.min(1.3, mean(last.map((x) => x.v)) / denom)) : 1;
    return (ms: number) => profile(ms) * ratio;
  };

  const H = Math.min(48, Math.floor(series.length * 0.25));
  const trainS = series.slice(0, series.length - H);
  const testS = series.slice(series.length - H);
  const model = build(trainS);
  const errs = testS.map((x) => x.v - model(x.ms));
  const mae = mean(errs.map(Math.abs));
  const rmse = Math.sqrt(mean(errs.map((e) => e * e)));

  const full = build(series);
  const lastMs = series[series.length - 1].ms;
  const future = Array.from({ length: 24 }, (_, k) => {
    const ms = lastMs + (k + 1) * 3600000;
    const p = full(ms);
    const iso = new Date(ms).toISOString();
    return {
      label: `${iso.slice(5, 10)} ${iso.slice(11, 13)}:00`,
      predicted: p,
      lower: Math.max(380, p - 1.28 * rmse),
      upper: p + 1.28 * rmse,
    };
  });

  return {
    available: true, mae, rmse, backtestHours: H, future,
    futureAbove1000: future.filter((f) => f.predicted > 1000).length,
  };
}
