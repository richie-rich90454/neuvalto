import { fields, keys, generate, type Config, type World } from './geography'
import {
  initial,
  step,
  limit,
  allMetrics,
  sectors,
  type Policy,
  type Experiment,
  type History,
} from './model'
export interface Session {
  w: World
  h: History
  policy: Policy
  exp?: Experiment
}
const orders = (h: History) => h.slice(1).map((s) => s.policy)
export function encode({ w, h, policy, exp: e }: Session) {
  return JSON.stringify({
    version: 1,
    config: w.c,
    orders: orders(h),
    policy,
    experiment: e && { start: e.start, a: orders(e.a), b: orders(e.b), pa: e.pa, pb: e.pb },
  })
}
function check(test: unknown): asserts test {
  if (!test)
    throw new Error('Incompatible neuvalto file. Check the schema version, settings and policy totals.')
}
function budget(v: unknown): Policy {
  check(
    Array.isArray(v) &&
      v.length === 6 &&
      v.every((n) => Number.isInteger(n) && n >= 0 && n <= 100) &&
      v.reduce((a, b) => a + b, 0) === 100,
  )
  return v
}
export function decode(data: string): Session {
  check(data.length < 200000)
  const obj = JSON.parse(data)
  check(obj?.version === 1 && obj.config)
  const c = {} as Config
  for (const k of keys) {
    const n = obj.config[k]
    check(Number.isInteger(n) && n >= fields[k][1] && n <= fields[k][2])
    c[k] = n
  }
  const w = generate(c)
  function replay(inputs: unknown, first = initial(w)) {
    check(Array.isArray(inputs) && inputs.length <= limit - first.year)
    const h = [first]
    for (const p of inputs) h.push(step(w, h[h.length - 1], budget(p)))
    return h
  }
  const h = replay(obj.orders)
  const session: Session = { w, h, policy: budget(obj.policy) }
  const e = obj.experiment
  if (e !== undefined) {
    check(e && Number.isInteger(e.start) && e.start >= 0 && e.start < h.length && e.start < limit)
    const a = replay(e.a, h[e.start]),
      b = replay(e.b, h[e.start])
    check(a.length === b.length)
    session.exp = { a, b, start: e.start, pa: budget(e.pa), pb: budget(e.pb) }
  }
  return session
}
export function csv({ h, exp }: Session) {
  const rows = [['timeline', 'year', ...allMetrics, ...sectors.map((k) => k + ' %')].join(',')]
  function add(name: string, line: History) {
    line.forEach((s) =>
      rows.push([name, s.year, ...allMetrics.map((k) => s[k]), ...s.policy].join(',')),
    )
  }
  add('Original', h)
  if (exp) {
    add('A', exp.a)
    add('B', exp.b)
  }
  return rows.join('\r\n')
}
