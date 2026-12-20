import { clamp, type World } from './geography'
export const sectors = [
  'Industry',
  'Education and research',
  'Agriculture',
  'Infrastructure',
  'Public health',
  'Environmental protection',
]
export type Policy = readonly number[]
export const strategies: Record<string, Policy> = {
  'Balanced development': [20, 18, 17, 16, 15, 14],
  'Industrial acceleration': [52, 12, 10, 13, 8, 5],
  'Knowledge economy': [14, 42, 11, 13, 11, 9],
  'Resilient civilization': [10, 14, 23, 17, 17, 19],
}
export const [balanced, industrial, knowledge, resilient] = Object.values(strategies)
export const strategy = (p: Policy) =>
  Object.keys(strategies).find((k) => strategies[k].every((v, i) => p[i] === v)) ||
  'Custom strategy'
export function allocate(p: Policy, k: number, value: number): Policy {
  const x = clamp(Math.round(value), 0, 100)
  let sum = 0
  return p.map((v, j) => {
    if (j === k) return x
    const prev = Math.round(sum)
    sum += (100 - x) * (p[k] === 100 ? 1 / 5 : v / (100 - p[k]))
    return Math.round(sum) - prev
  })
}
export interface Snapshot {
  year: number
  population: number
  output: number
  capital: number
  harvest: number
  reserves: number
  resources: number
  tech: number
  education: number
  infrastructure: number
  health: number
  environment: number
  stability: number
  living: number
  shortage: number
  farm: number
  capacity: number
  policy: Policy
}
export const limit = 500
export const metrics = {
  population: ['Population', 'M people'],
  output: ['Economic output', 'units / yr'],
  environment: ['Environment', '% quality'],
  tech: ['Technology', '% index'],
  resources: ['Resources', '% remaining'],
  living: ['Living standards', '% index'],
  shortage: ['Food shortfall', '% demand'],
  health: ['Public health', '% index'],
  education: ['Education', '% index'],
  infrastructure: ['Infrastructure', '% index'],
  stability: ['Social stability', '% index'],
  capital: ['Productive capital', 'units'],
  harvest: ['Farm output', 'M rations / yr'],
  reserves: ['Food reserves', 'M rations'],
  capacity: ['Carrying capacity', 'M people'],
  farm: ['Farm efficiency', '% index'],
} as const
export type Metric = keyof typeof metrics
export const allMetrics = Object.keys(metrics) as Metric[]
export const display = (s: Snapshot, k: Metric) => s[k] * (metrics[k][1].startsWith('%') ? 100 : 1)
export const fixed = (n: number) =>
  n.toLocaleString('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
function production(s: Snapshot, w: World) {
  const labor =
    s.population * (0.45 + 0.35 * s.health + 0.2 * s.education) * (0.5 + 0.5 * s.stability)
  const r = 0.08 + 1.45 * w.ores * s.resources
  return (
    (1 + 2.15 * s.tech) *
    (0.7 + 0.5 * s.infrastructure) *
    s.capital ** 0.36 *
    labor ** 0.54 *
    (r * 32) ** 0.1
  )
}
function agriculture(s: Snapshot, w: World) {
  const potential =
    w.capacity * (0.3 + 1.25 * s.farm) * (0.65 + 0.85 * s.tech) * (0.35 + 0.75 * s.environment)
  return Math.min(
    potential,
    s.population * (0.94 + 0.89 * s.farm + 0.8 * s.tech) * (0.53 + 0.59 * s.environment),
  )
}
export function initial(w: World): Snapshot {
  const p = w.c.people
  const s: Snapshot = {
    year: 0,
    population: p,
    capital: p * 1.24,
    output: 0,
    harvest: 0,
    reserves: p * 0.26,
    resources: 1,
    tech: 0.12,
    education: 0.24,
    infrastructure: 0.28,
    health: 0.44,
    environment: 0.93,
    stability: 0.69,
    living: 0.38,
    shortage: 0,
    farm: 0.27,
    capacity: w.capacity,
    policy: balanced,
  }
  s.output = production(s, w)
  s.harvest = agriculture(s, w)
  return s
}
// Each annual flow uses only the previous snapshot and the incoming policy.
export function step(w: World, s: Snapshot, policy: Policy): Snapshot {
  const [ind, edu, agr, infra, med, env] = policy.map((v) => v / 100)
  const p = s.population,
    y = s.output,
    q = s.environment,
    t = s.tech
  const income = clamp(y / p / 1.55, 0.06, 1.8)
  const harvest = agriculture(s, w)
  const shortage = clamp(1 - (harvest + s.reserves) / p)
  const reserves = clamp(0.93 * s.reserves + harvest - p, 0, 1.5 * p)
  const drain = Math.min(
    s.resources,
    (0.35 * p + y * (0.35 + ind * 1.9)) / (w.land * (0.24 + w.ores) * 98000 * (1 + 1.8 * t)),
  )
  const resources = s.resources - drain
  const pressure = p / w.capacity
  const pollution = 0.42 * drain + 0.0016 * pressure + (0.0019 * ind * y) / p / (0.4 + t)
  const environment = clamp(q + (0.012 + 0.14 * env * income) * (1 - q) - pollution)
  const improve = (old: number, flow: number, decay: number) =>
    clamp(old + flow * (1 - old) - old * decay)
  const farm = improve(s.farm, 0.12 * agr * income + 0.002 * t, 0.012)
  const education = improve(s.education, 0.1 * edu * income, 0.009)
  const tech = improve(t, (0.001 + 0.108 * edu * s.education) * income * (0.6 + t), 0.002)
  const infrastructure = improve(s.infrastructure, 0.117 * infra * income * (1 + 0.55 * t), 0.014)
  const health = improve(
    s.health,
    0.115 * med * income + 0.011 * s.infrastructure + 0.007 * q,
    0.01 + 0.12 * shortage + 0.012 * (1 - q),
  )
  const capacity =
    w.capacity *
    (0.34 + 1.24 * farm) *
    (0.75 + 0.85 * tech) *
    (0.42 + 0.64 * environment) *
    (0.77 + 0.29 * infrastructure + 0.17 * health) *
    (1 + (0.1 * reserves) / p) *
    (1 - 0.63 * shortage)
  const growth =
    (0.013 + 0.016 * health + 0.006 * s.stability) * (1 - p / Math.max(0.1, capacity)) -
    0.065 * shortage -
    0.012 * (1 - s.stability)
  const population = Math.max(0.001, p * (1 + clamp(growth, -0.14, 0.05)))
  const capital = Math.min(
    population * 18,
    s.capital * 0.949 + y * 0.285 * ind * (0.28 + 0.72 * Math.sqrt(s.resources)),
  )
  const living = clamp(
    (0.48 * income) / (0.65 + income) +
      0.19 * health +
      0.15 * infrastructure +
      0.18 * environment -
      0.45 * shortage,
  )
  const shock = clamp(1 - y / (s.capital * 0.42 + p * 0.86))
  const stability = clamp(
    s.stability +
      0.082 *
        (0.31 * (1 - shortage) +
          0.33 * living +
          0.23 * health +
          0.13 * resources -
          0.34 * shock -
          s.stability),
  )
  const next = {
    year: s.year + 1,
    population,
    capital,
    harvest,
    reserves,
    resources,
    tech,
    education,
    infrastructure,
    health,
    environment,
    stability,
    living,
    shortage,
    farm,
    capacity,
    policy,
    output: 0,
  }
  next.output = production(next, w)
  return next
}
export type History = readonly Snapshot[]
export const last = (h: History) => h[h.length - 1]
export function advance(w: World, h: History, policy: Policy, years: number): History {
  const next = h.slice()
  for (let i = 0; i < years && last(next).year < limit; i++) next.push(step(w, last(next), policy))
  return next
}
export interface Experiment {
  start: number
  a: History
  b: History
  pa: Policy
  pb: Policy
}
export function branch(
  h: History,
  start: number,
  pa: Policy = industrial,
  pb: Policy = balanced,
): Experiment {
  return { start, a: [h[start]], b: [h[start]], pa, pb }
}
export function run(w: World, e: Experiment, years: number): Experiment {
  return { ...e, a: advance(w, e.a, e.pa, years), b: advance(w, e.b, e.pb, years) }
}
export function events(h: History) {
  const first = h[0]
  const list = [
    {
      year: first.year,
      title: first.year ? 'Timelines divide' : 'First settlements',
      body:
        fixed(first.population) +
        ' million people at ' +
        fixed(first.environment * 100) +
        '% environmental quality.',
    },
  ]
  const lastEvent = new Map<string, number>()
  for (let i = 1; i < h.length; i++) {
    const s = h[i],
      p = h[i - 1]
    const record = (title: string, body: string) => {
      if (s.year - (lastEvent.get(title) ?? -40) < 12) return
      list.push({ year: s.year, title, body })
      lastEvent.set(title, s.year)
    }
    const change = (s.output / p.output - 1) * 100
    if (s.shortage > 0.04 && p.shortage <= 0.04)
      record(
        'Food crisis',
        fixed(s.shortage * 100) +
          '% of demand went unmet. Farms supplied ' +
          fixed(s.harvest) +
          ' million annual rations.',
      )
    if (s.shortage === 0 && p.shortage > 0)
      record(
        'Food supply stabilizes',
        'Harvests and reserves covered demand for ' + fixed(p.population) + ' million people.',
      )
    if (s.population > first.population * 2 && p.population <= first.population * 2)
      record(
        'Population doubles',
        fixed(s.population) +
          ' million inhabitants. Capacity reached ' +
          fixed(s.capacity) +
          ' million.',
      )
    if (s.population < p.population * 0.98 && p.population >= first.population * 0.1)
      record(
        'Population contracts',
        fixed((1 - s.population / p.population) * 100) +
          '% lost in one year. Capacity stood at ' +
          fixed(s.capacity) +
          ' million.',
      )
    if (s.tech >= 0.4 && p.tech < 0.4)
      record(
        'Research milestone',
        'Technology passed 40% with ' + s.policy[1] + '% of investment in education and research.',
      )
    if (s.output > first.output * 2 && p.output <= first.output * 2)
      record(
        'Output doubles',
        fixed(s.output) + ' units of output with ' + fixed(s.capital) + ' units of capital.',
      )
    if (change < -2)
      record(
        'Economic contraction',
        'Output fell ' +
          fixed(-change) +
          '%. Remaining resource stock measured ' +
          fixed(s.resources * 100) +
          '%.',
      )
    if (s.resources <= 0.25 && p.resources > 0.25)
      record(
        'Mineral reserves run low',
        'Only ' +
          fixed(s.resources * 100) +
          '% of the original stock remains. Industry received ' +
          s.policy[0] +
          '% of investment.',
      )
    if (s.environment < 0.72 && p.environment >= 0.72)
      record(
        'Environmental stress',
        'Quality fell to ' +
          fixed(s.environment * 100) +
          '%. Industrial allocation stood at ' +
          s.policy[0] +
          '%.',
      )
    if (s.environment >= 0.8 && p.environment < 0.8)
      record(
        'Environmental recovery',
        'Quality crossed 80% with ' + s.policy[5] + '% of investment in protection.',
      )
    if (s.health > 0.65 && p.health <= 0.65)
      record(
        'Health improves',
        'Health reached ' +
          fixed(s.health * 100) +
          '%. Food shortfall was ' +
          fixed(s.shortage * 100) +
          '%.',
      )
  }
  return list.reverse()
}
