import { createEffect, createMemo, createSignal, For, Show } from 'solid-js'
import { clamp } from './geography'
import {
  allMetrics,
  allocate,
  display,
  fixed,
  metrics,
  sectors,
  strategies,
  strategy,
  type History,
  type Metric,
  type Policy,
  type Snapshot,
} from './model'

export function Budget(p: { value: Policy; change: (v: Policy) => void; label: string }) {
  const [custom, customize] = createSignal(false)
  createEffect(
    () => p.label,
    () => {
      customize(false)
    },
  )
  const select = (v: string) => {
    customize(!strategies[v])
    if (strategies[v]) p.change(strategies[v])
  }
  const colors = ['#dfa969', '#6396f0', '#82baa1', '#9899c9', '#dd9082', '#79bfdb']
  return (
    <section class="budget">
      <label class="row spread">
        {p.label}
        <select
          value={custom() ? 'Custom strategy' : strategy(p.value)}
          onChange={(e) => select(e.currentTarget.value)}
        >
          <For each={[...Object.keys(strategies), 'Custom strategy']}>
            {(k) => <option>{k}</option>}
          </For>
        </select>
      </label>
      <div class="bar" aria-label="Investment shares">
        <For each={sectors}>
          {(label, i) => (
            <div
              title={label + ' · ' + p.value[i()] + '%'}
              style={{ background: colors[i()], width: p.value[i()] + '%' }}
            />
          )}
        </For>
      </div>
      <details open={custom() || strategy(p.value) === 'Custom strategy'}>
        <summary>
          Adjust investments <span>100%</span>
        </summary>
        <p class="muted">Moving one slider redistributes the remaining budget proportionally.</p>
        <For each={sectors}>
          {(label, i) => (
            <label class="setting">
              <span>{label}</span>
              <input
                style={{ 'accent-color': colors[i()] }}
                type="range"
                min="0"
                max="100"
                aria-label={label}
                value={p.value[i()]}
                onInput={(e) => {
                  customize(true)
                  p.change(allocate(p.value, i(), +e.currentTarget.value))
                }}
              />
              <output>{p.value[i()]}%</output>
            </label>
          )}
        </For>
      </details>
    </section>
  )
}
const unit = (k: Metric) =>
  metrics[k][1].startsWith('%')
    ? '%'
    : k === 'population'
      ? ' M'
      : k === 'output'
        ? ' units/yr'
        : ''
export function Graph(p: {
  a: History
  b?: History
  year: number
  metric: Metric
  setMetric: (k: Metric) => void
  inspect: (t: number) => void
}) {
  const lo = () => p.a[0].year,
    n = () => p.a.length - 1
  const value = (s: Snapshot) => display(s, p.metric)
  const max = createMemo(() => {
    const v = Math.max(...p.a.map(value), ...(p.b?.map(value) ?? []), 0.1)
    const step = 10 ** (Math.floor(Math.log10(v)) - 1)
    return unit(p.metric) === '%' ? 100 : Math.ceil(v / step / 2) * step * 2
  })
  const x = (i: number) => 49 + (i * 334) / Math.max(1, n()),
    y = (s: Snapshot) => 130 - (114 * value(s)) / max()
  const path = (h: History) =>
    h.map((s, i) => (i ? 'L' : 'M') + x(i).toFixed(2) + ' ' + y(s).toFixed(2)).join('')
  const index = () => clamp(p.year - lo(), 0, n())
  const inspect = (e: PointerEvent) => {
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
    p.inspect(
      lo() + Math.round(clamp((((e.clientX - rect.left) / rect.width) * 400 - 49) / 334) * n()),
    )
  }
  return (
    <section class="graph">
      <div class="row spread">
        <select
          aria-label="Chart metric"
          value={p.metric}
          onChange={(e) => p.setMetric(e.currentTarget.value as Metric)}
        >
          <For each={allMetrics}>{(k) => <option value={k}>{metrics[k][0]}</option>}</For>
        </select>
        <small>{metrics[p.metric][1]}</small>
      </div>
      <div class="readings" aria-live="off">
        <span>Year {p.year}</span>
        <b class="a">
          {p.b ? 'A · ' : ''}
          {fixed(value(p.a[index()]))}
        </b>
        <Show when={p.b}>{(b) => <b class="b">B · {fixed(value(b()[index()]))}</b>}</Show>
      </div>
      <svg
        role="img"
        aria-label={
          metrics[p.metric][0] +
          ' history in ' +
          metrics[p.metric][1] +
          '. Select a year with the historical year slider.'
        }
        viewBox="0 0 400 159"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          inspect(e)
        }}
        onPointerMove={(e) => {
          if (e.buttons) inspect(e)
        }}
      >
        <For each={[0, 0.5, 1]}>
          {(f) => (
            <>
              <path class="grid" d={'M49 ' + (130 - f * 114) + 'h334'} />
              <text x="42" y={134 - f * 114} text-anchor="end">
                {Number((max() * f).toFixed(2))}
              </text>
            </>
          )}
        </For>
        <text x="49" y="151">
          Yr {lo()}
        </text>
        <Show when={n() > 0}>
          <text x="383" y="151" text-anchor="end">
            Yr {lo() + n()}
          </text>
        </Show>
        <path stroke="#a2afc0" stroke-dasharray="3 4" d={'M' + x(index()) + ' 12V130'} />
        <path class="series a" d={path(p.a)} />
        <circle class="a" cx={x(index())} cy={y(p.a[index()])} r="4" />
        <Show when={p.b}>
          {(h) => (
            <>
              <path class="series b" d={path(h())} stroke-dasharray="5 3" />
              <circle class="b" cx={x(index())} cy={y(h()[index()])} r="3.5" />
            </>
          )}
        </Show>
      </svg>
      <Show when={n() === 0}>
        <p class="muted">Advance time to draw the trajectory.</p>
      </Show>
    </section>
  )
}
export function Values(p: { s: Snapshot }) {
  return (
    <dl class="stats values">
      <For each={allMetrics}>
        {(k, i) => (
          <div>
            <dt>{metrics[k][0]}</dt>
            <dd>
              {fixed(display(p.s, k))} {unit(k) || metrics[k][1]}
            </dd>
          </div>
        )}
      </For>
    </dl>
  )
}
export function Comparison(p: { a: Snapshot; b: Snapshot; choose: (k: Metric) => void }) {
  const diff = (k: Metric) => display(p.a, k) - display(p.b, k)
  const summary = (k: Metric) =>
    Math.abs(diff(k)) < 0.05
      ? 'Nearly equal ' + metrics[k][0].toLowerCase()
      : (diff(k) > 0 ? 'A' : 'B') +
        ' leads in ' +
        metrics[k][0].toLowerCase() +
        ' by ' +
        fixed(Math.abs(diff(k))) +
        (unit(k) === '%' ? ' percentage points' : unit(k))
  return (
    <div class="comparison">
      <h3>Year {p.a.year} · Observed differences</h3>
      <p>
        {summary('output')}. {summary('resources')}.
      </p>
      <table>
        <thead>
          <tr>
            <th>Measure</th>
            <th class="a">A</th>
            <th class="b">B</th>
            <th>A − B</th>
          </tr>
        </thead>
        <tbody>
          <For each={allMetrics.slice(0, 7)}>
            {(k) => (
              <tr>
                <td>
                  <button class="inline" onClick={() => p.choose(k)}>
                    {metrics[k][0]}
                    {k === 'output' ? '' : k === 'population' ? ' (M)' : ' (%)'}
                  </button>
                </td>
                <td>{fixed(display(p.a, k))}</td>
                <td>{fixed(display(p.b, k))}</td>
                <td>
                  {diff(k) > 0.049 ? '+' : ''}
                  {fixed(diff(k))}
                </td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
      <small>
        Output in units per year. Percentage differences in points. Select a row label to plot it.
      </small>
    </div>
  )
}
export function Methods() {
  return (
    <div class="methods">
      <p>
        neuvalto is an educational model of a fictional planet. Its coefficients are illustrative. It
        has no empirical calibration or forecasting power.
      </p>
      <h3>From a seed to a landscape</h3>
      <p>
        Each seed fixes a sequence of noise fields sampled on a sphere. A sea level chosen by area
        sets the ocean fraction. Temperature falls with latitude and altitude. Rainfall, relief and
        temperature determine crop suitability, highest near 21 °C. The calculation weights cells by
        their area.
      </p>
      <p>
        A settlement score combines crops (53%), resources (18%), moisture (17%) and low elevation
        (12%), with penalties for heat, cold and steep terrain. Land scoring above 0.4 counts as
        habitable. The best sites in separate districts develop first.
      </p>
      <h3>Population and food</h3>
      <code>P′ = P × [1 + r(1 − P/C) − 0.065s − 0.012(1 − S)]</code>
      <p>
        P counts millions of people. Growth r ranges from 1.3% to 3.5% with health and stability S.
        Potential capacity depends on land, crop suitability and habitability. Effective capacity C
        adjusts for farming, technology, environmental quality, infrastructure, health and available
        food. Annual population change is bounded between −14% and +5%.
      </p>
      <code>F′ = clamp(0.93F + harvest − P, 0, 1.5P)</code>
      <p>
        One annual ration feeds one person. Harvest is limited by available labor and productive
        land. Shortfall s is the fraction of demand left uncovered by harvest and opening reserves
        F. Shortages reduce health, stability and growth.
      </p>
      <h3>Production and policy</h3>
      <code>Y = A × K⁰·³⁶ × L⁰·⁵⁴ × (32R)⁰·¹⁰</code>
      <p>
        Output Y and capital K use model units. Productivity A increases with technology and
        infrastructure. Effective labor L adjusts population for education, health and stability. R
        is 0.08 plus 1.45 times geological abundance times the remaining fraction of the initial
        stock.
      </p>
      <code>K′ = 0.949K + 0.285Y × i × (0.28 + 0.72√B)</code>
      <p>
        Industry share i builds capital up to 18 units per inhabitant. B is the remaining stock.
        Education supports research. Investment in farms, transport and health improves each index
        with diminishing returns. Income per person determines how much a given share buys.
      </p>
      <h3>Extraction and recovery</h3>
      <code>
        B′ = B − extraction
        <br />
        Q′ = Q + recovery × (1 − Q) − pollution
      </code>
      <p>
        Population and industrial activity consume finite resources. Technology lowers the cost per
        unit. Extraction, crowding and industry put pressure on environmental quality Q. Protection
        raises its recovery rate. Living standards combine income, health, infrastructure and
        quality, with a penalty for missing food. Indices are bounded from zero to one and displayed
        as percentages.
      </p>
      <h3>Reading the atlas</h3>
      <p>
        Settlement dots scale with population. Rings indicate annual output. The density layer
        smooths settlement populations relative to the current peak. Local quality adjusts the
        global index for vegetation and density. Regional figures report the selected cell. Surface
        details and clouds are illustrative.
      </p>
      <h3>Comparing futures</h3>
      <p>
        Each step advances one year. A and B start from the exact same snapshot and receive
        independent policy allocations. The original record stays separate. Select a year to inspect
        both futures together. Each history stops at Year 500. Exports store raw indices on a 0–1
        scale and policy shares in percent.
      </p>
      <p>
        The model omits trade, war, migration between worlds and political institutions. A
        difference between runs describes the policies tested in this model. It does not establish a
        real-world cause.
      </p>
    </div>
  )
}
