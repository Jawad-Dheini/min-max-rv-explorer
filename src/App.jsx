import React, { useEffect, useMemo, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { Analytics } from "@vercel/analytics/react"
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  ReferenceLine,
} from "recharts";

const COLORS = {
  base: "#2563eb",
  min: "#dc2626",
  max: "#16a34a",
  empMin: "#f59e0b",
  empMax: "#7c3aed",
  threshold: "#0f172a",
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function renderKatex(tex, displayMode = false) {
  try {
    return katex.renderToString(tex, {
      throwOnError: false,
      displayMode,
      strict: "ignore",
      trust: false,
    });
  } catch {
    return tex;
  }
}

function InlineFormula({ children }) {
  const html = useMemo(() => renderKatex(children, false), [children]);
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

function BlockFormula({ children }) {
  const html = useMemo(() => renderKatex(children, true), [children]);
  return (
    <div
      className="overflow-x-auto rounded-xl bg-white px-3 py-2 ring-1 ring-slate-200"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function linspace(a, b, n) {
  if (n <= 1) return [a];
  const step = (b - a) / (n - 1);
  return Array.from({ length: n }, (_, i) => a + i * step);
}

const DISTRIBUTIONS = {
  die: {
    key: "die",
    label: "Fair die {1,2,3,4,5,6}",
    type: "discrete",
    support: [1, 2, 3, 4, 5, 6],
    sample: () => 1 + Math.floor(Math.random() * 6),
    cdf: (x) => {
      if (x < 1) return 0;
      if (x >= 6) return 1;
      return Math.floor(x) / 6;
    },
    pmf: (x) => ([1, 2, 3, 4, 5, 6].includes(x) ? 1 / 6 : 0),
    pdf: () => 0,
    xDomain: [0.5, 6.5],
    densityDomain: [1, 6],
    xTicks: [1, 2, 3, 4, 5, 6],
  },
  uniform: {
    key: "uniform",
    label: "Uniform(0,1)",
    type: "continuous",
    sample: () => Math.random(),
    cdf: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x),
    pdf: (x) => (x >= 0 && x <= 1 ? 1 : 0),
    pmf: () => 0,
    xDomain: [0, 1],
    densityDomain: [0, 1],
  },
  exponential: {
    key: "exponential",
    label: "Exponential(λ=1)",
    type: "continuous",
    sample: () => -Math.log(1 - Math.random()),
    cdf: (x) => (x < 0 ? 0 : 1 - Math.exp(-x)),
    pdf: (x) => (x < 0 ? 0 : Math.exp(-x)),
    pmf: () => 0,
    xDomain: [0, 6],
    densityDomain: [0, 6],
  },
};

function cdfMin(baseCdf, x, n) {
  return 1 - (1 - baseCdf(x)) ** n;
}

function cdfMax(baseCdf, x, n) {
  return baseCdf(x) ** n;
}

function pdfMin(baseCdf, basePdf, x, n) {
  const Fx = baseCdf(x);
  return n * (1 - Fx) ** (n - 1) * basePdf(x);
}

function pdfMax(baseCdf, basePdf, x, n) {
  const Fx = baseCdf(x);
  return n * Fx ** (n - 1) * basePdf(x);
}

function pmfMinDiscrete(baseCdf, k, n) {
  return cdfMin(baseCdf, k, n) - cdfMin(baseCdf, k - 1e-9, n);
}

function pmfMaxDiscrete(baseCdf, k, n) {
  return cdfMax(baseCdf, k, n) - cdfMax(baseCdf, k - 1e-9, n);
}

function empiricalCdf(sorted, x) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (sorted[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo / sorted.length;
}

function histogram(values, bins, [xmin, xmax]) {
  const counts = Array(bins).fill(0);
  const width = (xmax - xmin) / bins;
  for (const v of values) {
    if (v < xmin || v > xmax) continue;
    let idx = Math.floor((v - xmin) / width);
    if (idx === bins) idx = bins - 1;
    counts[idx] += 1;
  }
  return counts.map((count, i) => {
    const x0 = xmin + i * width;
    const x1 = x0 + width;
    const center = (x0 + x1) / 2;
    const density = count / values.length / width;
    return { center, density };
  });
}

function buildOneSample(sampleFn, n) {
  return Array.from({ length: n }, () => sampleFn());
}

function simulateOrderStats(sampleFn, n, trials) {
  const mins = [];
  const maxs = [];
  for (let t = 0; t < trials; t++) {
    let mn = Infinity;
    let mx = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = sampleFn();
      if (x < mn) mn = x;
      if (x > mx) mx = x;
    }
    mins.push(mn);
    maxs.push(mx);
  }
  return { mins, maxs };
}

function approxEqual(a, b, eps = 1e-9) {
  return Math.abs(a - b) <= eps;
}

function SummaryPill({ label, value }) {
  return (
    <div className="rounded-2xl border bg-white px-3 py-2 shadow-sm">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-sm font-semibold text-slate-800">{value}</div>
    </div>
  );
}

function SectionTitle({ children }) {
  return <h2 className="text-lg font-semibold text-slate-900">{children}</h2>;
}

function FormulaBlock({ distKey, type }) {
  return (
    <div className="space-y-3 text-[13px]">
      <div>
        {distKey === "die" && (
          <BlockFormula>{String.raw`F_X(x)=\begin{cases}0,&x<1\\ \lfloor x\rfloor/6,&1\le x<6\\ 1,&x\ge 6\end{cases}`}</BlockFormula>
        )}
        {distKey === "uniform" && (
          <BlockFormula>{String.raw`F_X(x)=\begin{cases}0,&x<0\\ x,&0\le x\le 1\\ 1,&x>1\end{cases}`}</BlockFormula>
        )}
        {distKey === "exponential" && (
          <BlockFormula>{String.raw`F_X(x)=\begin{cases}0,&x<0\\ 1-e^{-x},&x\ge 0\end{cases}`}</BlockFormula>
        )}
      </div>
      <BlockFormula>{String.raw`F_{\max}(x)=[F_X(x)]^n`}</BlockFormula>
      <BlockFormula>{String.raw`F_{\min}(x)=1-[1-F_X(x)]^n`}</BlockFormula>
      {type === "continuous" && (
        <>
          <BlockFormula>{String.raw`f_{\max}(x)=n[F_X(x)]^{n-1}f_X(x)`}</BlockFormula>
          <BlockFormula>{String.raw`f_{\min}(x)=n[1-F_X(x)]^{n-1}f_X(x)`}</BlockFormula>
        </>
      )}
    </div>
  );
}

export default function OrderStatisticsExplorer() {
  const [distKey, setDistKey] = useState("exponential");
  const [n, setN] = useState(4);
  const [trials, setTrials] = useState(4000);
  const [threshold, setThreshold] = useState(1.2);
  const [oneSample, setOneSample] = useState([]);

  const dist = DISTRIBUTIONS[distKey];
  const cdfLineType = dist.type === "discrete" ? "stepAfter" : "monotone";

  useEffect(() => {
    const [xmin, xmax] = dist.xDomain;
    setThreshold((old) => clamp(old, xmin, xmax));
    setOneSample(buildOneSample(dist.sample, n));
  }, [distKey, n]);

  const simulation = useMemo(() => simulateOrderStats(dist.sample, n, trials), [distKey, n, trials]);
  const sortedMins = useMemo(() => [...simulation.mins].sort((a, b) => a - b), [simulation.mins]);
  const sortedMaxs = useMemo(() => [...simulation.maxs].sort((a, b) => a - b), [simulation.maxs]);

  const sampleStats = useMemo(() => {
    const sample = oneSample.length ? oneSample : buildOneSample(dist.sample, n);
    return { sample, mn: Math.min(...sample), mx: Math.max(...sample) };
  }, [oneSample, dist, n]);

  const grid = useMemo(() => {
    if (dist.type === "discrete") return [0.5, 1, 2, 3, 4, 5, 6, 6.5];
    return linspace(dist.xDomain[0], dist.xDomain[1], 180);
  }, [dist]);

  const cdfData = useMemo(() => {
    return grid.map((x) => ({
      x: Number(x.toFixed(4)),
      base: dist.cdf(x),
      min: cdfMin(dist.cdf, x, n),
      max: cdfMax(dist.cdf, x, n),
      empMin: empiricalCdf(sortedMins, x),
      empMax: empiricalCdf(sortedMaxs, x),
    }));
  }, [grid, dist, n, sortedMins, sortedMaxs]);

  const massOrDensityData = useMemo(() => {
    if (dist.type === "discrete") {
      return dist.support.map((k) => ({
        x: k,
        base: dist.pmf(k),
        min: pmfMinDiscrete(dist.cdf, k, n),
        max: pmfMaxDiscrete(dist.cdf, k, n),
        empMin: simulation.mins.filter((v) => v === k).length / simulation.mins.length,
        empMax: simulation.maxs.filter((v) => v === k).length / simulation.maxs.length,
      }));
    }
    const binsMin = histogram(simulation.mins, 32, dist.densityDomain);
    const binsMax = histogram(simulation.maxs, 32, dist.densityDomain);
    return binsMin.map((b, i) => ({
      x: b.center,
      base: dist.pdf(b.center),
      min: pdfMin(dist.cdf, dist.pdf, b.center, n),
      max: pdfMax(dist.cdf, dist.pdf, b.center, n),
      empMin: b.density,
      empMax: binsMax[i].density,
    }));
  }, [dist, n, simulation]);

  const thresholdFacts = useMemo(() => {
    const Fx = dist.cdf(threshold);
    return {
      baseLE: Fx,
      maxLE: Fx ** n,
      minGT: (1 - Fx) ** n,
      minLE: 1 - (1 - Fx) ** n,
    };
  }, [threshold, dist, n]);

  const sortedSample = [...sampleStats.sample].sort((a, b) => a - b);
  const thresholdDisplay = dist.type === "discrete" ? Math.round(threshold) : threshold.toFixed(2);

  return (
    <>
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <div className="mx-auto max-w-7xl p-6 md:p-8">
          <div className="mb-6 rounded-3xl border bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-3xl">
                <h1 className="text-3xl font-bold tracking-tight">Min and Max Distribution Explorer</h1>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  This page visualizes how the distributions of the minimum and maximum change when you take independent samples from a distribution.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium text-slate-700">Base distribution</span>
                  <select className="rounded-xl border bg-white px-3 py-2" value={distKey} onChange={(e) => setDistKey(e.target.value)}>
                    {Object.values(DISTRIBUTIONS).map((d) => (
                      <option key={d.key} value={d.key}>{d.label}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium text-slate-700">Sample size <InlineFormula>n</InlineFormula> = {n}</span>
                  <input type="range" min={2} max={12} step={1} value={n} onChange={(e) => setN(Number(e.target.value))} />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium text-slate-700">Monte Carlo trials = {trials}</span>
                  <input type="range" min={500} max={12000} step={500} value={trials} onChange={(e) => setTrials(Number(e.target.value))} />
                </label>
                <div className="flex h-full items-center">
                  <button className="w-full rounded-2xl border bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:opacity-90" onClick={() => setOneSample(buildOneSample(dist.sample, n))}>
                    Generate a new sample
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mb-6 rounded-3xl border bg-amber-50 p-5 shadow-sm">
            <SectionTitle>How to use this page</SectionTitle>
            <div className="mt-3 grid gap-4 lg:grid-cols-3 text-sm leading-6 text-slate-700">
              <div className="rounded-2xl border bg-white p-4">
                <div className="font-semibold text-slate-900">1. Start with the top-left graph</div>
                <div className="mt-2">Choose a base distribution and a sample size <InlineFormula>n</InlineFormula>. This means <InlineFormula>X_1,\dots,X_n</InlineFormula> are sampled independently from the same distribution.</div>
              </div>
              <div className="rounded-2xl border bg-white p-4">
                <div className="font-semibold text-slate-900">2. Compare the three theoretical cdfs</div>
                <div className="mt-2">Blue is the base variable, red is the minimum, and green is the maximum. The dashed curves come from simulation, and with more trials they should get closer to the theoretical curves.</div>
              </div>
              <div className="rounded-2xl border bg-white p-4">
                <div className="font-semibold text-slate-900">3. Adjust the threshold and watch how the event probabilities change</div>
                <div className="mt-2">The right panel explains why the formulas work at a fixed threshold. Then use the lower graph to see how the pmf or density (pdf) changes.</div>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border bg-white p-4 text-sm leading-6 text-slate-700">
              <div className="font-semibold text-slate-900 mb-2">What to notice</div>
              <ul className="list-disc pl-5 space-y-1">
                <li>As <InlineFormula>n</InlineFormula> increases, the minimum gets pushed left and the maximum gets pushed right.</li>
                <li>The cdf of the minimum lies above the base cdf because minima are usually smaller than a single draw.</li>
                <li>The cdf of the maximum lies below the base cdf because maxima are usually larger than a single draw.</li>
                <li>In the exponential case, the minimum still has an exponential shape, while the maximum takes a different form.</li>
              </ul>
            </div>
          </div>

          <div className="mb-6 grid gap-4 md:grid-cols-3">
            <SummaryPill label="Distribution" value={dist.label} />
            <SummaryPill label="Theoretical P(max ≤ threshold)" value={thresholdFacts.maxLE.toFixed(4)} />
            <SummaryPill label="Theoretical P(min > threshold)" value={thresholdFacts.minGT.toFixed(4)} />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="rounded-3xl border bg-white p-5 shadow-sm">
              <SectionTitle>1) Exact cdfs vs simulated empirical cdfs</SectionTitle>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Start with this graph. The solid curves are theoretical, and the dashed curves are empirical cdfs from simulation. When the simulation validates the formulas, it lends credibility to the theory.
              </p>
              <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-sm leading-6 text-slate-700">
                <div><span className="font-semibold" style={{ color: COLORS.base }}>Blue</span>: base cdf <InlineFormula>F_X(x)</InlineFormula></div>
                <div><span className="font-semibold" style={{ color: COLORS.min }}>Red</span>: cdf of <InlineFormula>\min(X_1,\dots,X_n)</InlineFormula></div>
                <div><span className="font-semibold" style={{ color: COLORS.max }}>Green</span>: cdf of <InlineFormula>\max(X_1,\dots,X_n)</InlineFormula></div>
                <div><span className="font-semibold" style={{ color: COLORS.empMin }}>Orange dashed</span>: simulated cdf of the minimum</div>
                <div><span className="font-semibold" style={{ color: COLORS.empMax }}>Purple dashed</span>: simulated cdf of the maximum</div>
              </div>
              <div className="mt-4 h-[380px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={cdfData} margin={{ top: 15, right: 20, left: 5, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="x" type="number" domain={dist.xDomain} ticks={dist.xTicks} />
                    <YAxis domain={[0, 1]} />
                    <Tooltip />
                    <Legend />
                    <ReferenceLine x={threshold} stroke={COLORS.threshold} strokeDasharray="4 4" />
                    <Line type={cdfLineType} dataKey="base" name="Base cdf" dot={false} stroke={COLORS.base} strokeWidth={2.5} />
                    <Line type={cdfLineType} dataKey="min" name="CDF of min" dot={false} stroke={COLORS.min} strokeWidth={2.5} />
                    <Line type={cdfLineType} dataKey="max" name="CDF of max" dot={false} stroke={COLORS.max} strokeWidth={2.5} />
                    <Line type={cdfLineType} dataKey="empMin" name="Empirical cdf of min" dot={false} stroke={COLORS.empMin} strokeDasharray="6 4" strokeWidth={2.5} />
                    <Line type={cdfLineType} dataKey="empMax" name="Empirical cdf of max" dot={false} stroke={COLORS.empMax} strokeDasharray="6 4" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-3xl border bg-white p-5 shadow-sm">
              <SectionTitle>2) Why the formula works at a movable threshold</SectionTitle>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                This is the main idea. As you move the threshold <InlineFormula>t</InlineFormula>, compare the formulas with the conditions shown below. <InlineFormula>\min \gt t</InlineFormula> if and only if every observation is above <InlineFormula>t</InlineFormula>, and <InlineFormula>\max \le t</InlineFormula> if and only if every observation is at or below <InlineFormula>t</InlineFormula>. The products appear because these are intersections of independent events.
              </p>
              <div className="mt-4">
                <div className="mb-2 text-sm font-medium text-slate-700">Threshold = {thresholdDisplay}</div>
                <input className="w-full" type="range"
                  min={dist.type === "discrete" ? 1 : dist.xDomain[0]}
                  max={dist.type === "discrete" ? 6 : dist.xDomain[1]}
                  step={dist.type === "discrete" ? 1 : 0.01}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                />
              </div>
              <div className="mt-4 rounded-2xl bg-slate-50 p-4">
                <div className="text-sm font-semibold text-slate-800">Key identities</div>
                <div className="mt-3 space-y-3 text-sm text-slate-700">
                  <BlockFormula>{String.raw`\{\max \le t\}=\bigcap_{i=1}^{n}\{X_i\le t\}`}</BlockFormula>
                  <BlockFormula>{String.raw`\{\min > t\}=\bigcap_{i=1}^{n}\{X_i>t\}`}</BlockFormula>
                  <BlockFormula>{String.raw`P(\max\le t)=\prod_{i=1}^{n}P(X_i\le t)=[F_X(t)]^n`}</BlockFormula>
                  <BlockFormula>{String.raw`P(\min\le t)=1-P(\min>t)=1-[1-F_X(t)]^n`}</BlockFormula>
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <SummaryPill label="F(threshold)" value={thresholdFacts.baseLE.toFixed(4)} />
                <SummaryPill label="P(max ≤ threshold)" value={thresholdFacts.maxLE.toFixed(4)} />
                <SummaryPill label="P(min > threshold)" value={thresholdFacts.minGT.toFixed(4)} />
                <SummaryPill label="P(min ≤ threshold)" value={thresholdFacts.minLE.toFixed(4)} />
              </div>
              <div className="mt-5">
                <div className="mb-2 text-sm font-medium text-slate-700">One actual sample of size <InlineFormula>n</InlineFormula></div>
                <div className="flex flex-wrap gap-2">
                  {sampleStats.sample.map((x, i) => {
                    const isMin = x === sampleStats.mn;
                    const isMax = x === sampleStats.mx;
                    const le = x <= threshold;
                    return (
                      <div
                        key={i}
                        className={`rounded-2xl border px-3 py-2 text-sm shadow-sm ${isMin || isMax ? "bg-slate-900 text-white" : "bg-white"}`}
                        title={`${le ? "≤" : ">"} threshold`}
                      >
                        <div className="font-semibold">X{i + 1} = {dist.type === "discrete" ? x : x.toFixed(3)}</div>
                        <div className={`text-[11px] ${isMin || isMax ? "text-slate-200" : "text-slate-500"}`}>
                          {isMin ? "minimum" : isMax ? "maximum" : le ? "≤ threshold" : "> threshold"}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 rounded-2xl border bg-white p-4 text-sm leading-6 text-slate-700">
                  <div>
                    In this sample, <span className="font-mono">max ≤ threshold</span> is <span className="font-semibold">{sampleStats.mx <= threshold ? "TRUE" : "FALSE"}</span> because every observation must be at or below the threshold.
                  </div>
                  <div className="mt-2">
                    Also, <span className="font-mono">min &gt; threshold</span> is <span className="font-semibold">{sampleStats.mn > threshold ? "TRUE" : "FALSE"}</span> because every observation must be above the threshold.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="rounded-3xl border bg-white p-5 shadow-sm">
              <SectionTitle>3) {dist.type === "discrete" ? "PMF comparison" : "Density comparison"}</SectionTitle>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {distKey === "exponential"
                  ? `This graph compares the densities directly. Here, the minimum is more concentrated near 0, while the maximum is shifted to the right.`
                  : `This graph compares the distributions directly and shows how the shapes of the minimum and maximum differ from the original one.`}
              </p>
              <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-sm leading-6 text-slate-700">
                <div><span className="font-semibold" style={{ color: COLORS.base }}>Blue</span>: base distribution</div>
                <div><span className="font-semibold" style={{ color: COLORS.min }}>Red</span>: minimum</div>
                <div><span className="font-semibold" style={{ color: COLORS.max }}>Green</span>: maximum</div>
              </div>
              <div className="mt-4 h-[380px]">
                <ResponsiveContainer width="100%" height="100%">
                  {dist.type === "discrete" ? (
                    <BarChart data={massOrDensityData} margin={{ top: 15, right: 20, left: 5, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="x" ticks={dist.xTicks} />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="base" name="Base pmf" fill={COLORS.base} />
                      <Bar dataKey="min" name="PMF of min" fill={COLORS.min} />
                      <Bar dataKey="max" name="PMF of max" fill={COLORS.max} />
                    </BarChart>
                  ) : (
                    <LineChart data={massOrDensityData} margin={{ top: 15, right: 20, left: 5, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="x" type="number" domain={dist.densityDomain} />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="base" name="Base density" dot={false} stroke={COLORS.base} strokeWidth={2.5} />
                      <Line type="monotone" dataKey="min" name="Density of min" dot={false} stroke={COLORS.min} strokeWidth={2.5} />
                      <Line type="monotone" dataKey="max" name="Density of max" dot={false} stroke={COLORS.max} strokeWidth={2.5} />
                      <Line type="monotone" dataKey="empMin" name="Empirical density of min" dot={false} stroke={COLORS.empMin} strokeDasharray="6 4" strokeWidth={2.5} />
                      <Line type="monotone" dataKey="empMax" name="Empirical density of max" dot={false} stroke={COLORS.empMax} strokeDasharray="6 4" strokeWidth={2.5} />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-3xl border bg-white p-5 shadow-sm">
              <SectionTitle>4) Formula panel</SectionTitle>
              <div className="mt-3 space-y-4 text-sm leading-6 text-slate-700">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="font-semibold text-slate-900">Exact formulas used for solid curves</div>
                  <div className="mt-3">
                    <FormulaBlock distKey={distKey} type={dist.type} />
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="font-semibold text-slate-900">What this shows</div>
                  <div className="mt-2 text-slate-700">
                    The minimum and maximum are random variables whose distributions can be derived directly from their probability definitions and the independence of the sample.
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="font-semibold text-slate-900">Best experiments to try</div>
                  <ul className="mt-2 list-disc pl-5 text-slate-700">
                    <li>Set the base distribution to Uniform(0,1), then increase <InlineFormula>n</InlineFormula> from 2 to 10.</li>
                    <li>Switch to Exponential(1) and compare the lower graph for the minimum and maximum.</li>
                    <li>Use the threshold slider and compare the formulas with the displayed sample.</li>
                  </ul>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="font-semibold text-slate-900">Special observation</div>
                  <div className="mt-2">
                    {distKey === "exponential"
                      ? `For Exponential(1), the minimum has distribution Exponential(${n}). That is why the red curve keeps the same general shape but becomes more concentrated near 0.`
                      : `For the exponential distribution, the minimum stays in the same distribution type. That is a special property of the exponential case and does not hold in general.`}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-3xl border bg-white p-5 shadow-sm">
            <SectionTitle>5) Current sample values</SectionTitle>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Here, you can see the actual sampled values directly, so it is easy to identify the minimum and the maximum.
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="text-sm font-semibold text-slate-900">Sorted sample</div>
                <div className="mt-2 font-mono text-sm text-slate-700 break-words">
                  [{sortedSample.map((x) => (dist.type === "discrete" ? x : x.toFixed(3))).join(", ")}]
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="text-sm font-semibold text-slate-900">Minimum</div>
                <div className="mt-2 font-mono text-sm text-slate-700">{dist.type === "discrete" ? sampleStats.mn : sampleStats.mn.toFixed(4)}</div>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="text-sm font-semibold text-slate-900">Maximum</div>
                <div className="mt-2 font-mono text-sm text-slate-700">{dist.type === "discrete" ? sampleStats.mx : sampleStats.mx.toFixed(4)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Analytics />
    </>
  );
}
