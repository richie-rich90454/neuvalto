import { expect, it, beforeAll } from 'vitest'
import { generate, presets, W, H, type World } from '../src/geography'
import {
  advance,
  allocate,
  allMetrics,
  balanced,
  branch,
  events,
  industrial,
  initial,
  last,
  limit,
  run,
  strategies,
} from '../src/model'
import { encode, decode, csv } from '../src/persistence'
import { hit, project } from '../src/renderer'
let w: World
beforeAll(() => {
  w = generate(presets[0].config)
})
it('reproduces every elevation with the same seed, and changes with the seed', () => {
  expect(w.height.every((v, i) => Number.isFinite(v))).toBe(true)
  const copy = generate({ ...w.c }),
    other = generate({ ...w.c, seed: 212 })
  expect(w.height.every((v, i) => copy.height[i] === v && copy.food[i] === w.food[i])).toBe(true)
  expect(other.height.some((v, i) => w.height[i] !== v)).toBe(true)
})
it('area weights match target sea and temperature, with bounded fields', () => {
  expect(w.land).toBeCloseTo(1 - w.c.ocean / 100, 2)
  expect(w.mean).toBeCloseTo(w.c.temp, 3)
  expect(w.height.length).toBe(W * H)
  for (const field of [w.plants, w.water, w.food, w.resources, w.fitness])
    expect(field.every((v) => v >= 0 && v <= 1)).toBe(true)
  expect(w.sites.every((site) => w.height[site.i] > 0)).toBe(true)
})
it('inverts a projected region at any visible latitude', () => {
  const v = { lat: 0.38, lon: 0.86 }
  for (const { i } of w.sites) {
    const point = project(i, v)
    if (point.z > 0.025) expect(hit(point.x, point.y, v)).toBe(i)
  }
})
it('retains an integer 100% budget, including all-in reallocations', () => {
  let p = balanced
  for (let i = 0; i < 6; i++)
    for (const n of [100, 0, 15, 83]) {
      p = allocate(p, i, n)
      expect(p[i]).toBe(n)
      expect(p.reduce((a, b) => a + b)).toBe(100)
      expect(p.every((v) => Number.isInteger(v) && v >= 0 && v <= 100)).toBe(true)
    }
})
it('bounds histories, physical flows and all normalized variables under stress', () => {
  for (const world of [w, generate({ ...presets[3].config, people: 150, ore: 5, rain: 5 })]) {
    for (const p of [
      ...Object.values(strategies),
      ...balanced.map((_, i) => allocate(balanced, i, 100)),
    ]) {
      const h = advance(world, [initial(world)], p, 600)
      expect(h.length).toBe(limit + 1)
      expect(
        h.every((s) =>
          allMetrics.every(
            (k) =>
              Number.isFinite(s[k]) &&
              s[k] >= 0 &&
              (['population', 'output', 'reserves', 'capital', 'harvest', 'capacity'].includes(k) ||
                s[k] <= 1),
          ),
        ),
      ).toBe(true)
    }
  }
})
it('preserves the original, branches from the same state and gives repeatable distinct outcomes', () => {
  const h = advance(w, [initial(w)], balanced, 60),
    copy = JSON.stringify(h)
  const e = branch(h, 30),
    out = run(w, e, 100)
  expect(out.a[0]).toEqual(out.b[0])
  expect(out.a[0]).toEqual(h[30])
  expect(JSON.stringify(h)).toBe(copy)
  expect(last(out.a)).toEqual(last(run(w, e, 100).a))
  expect(last(out.b).output).not.toBe(last(out.a).output)
  expect(events(out.a).length).toBeGreaterThan(1)
})
it('restores exact trajectories and exports one row per snapshot', () => {
  const h = advance(w, [initial(w)], industrial, 12),
    exp = run(w, branch(h, 6), 18),
    s = { w, h, policy: balanced, exp }
  const restored = decode(encode(s))
  expect(restored.h).toEqual(h)
  expect(restored.exp).toEqual(exp)
  expect(restored.w.c).toEqual(w.c)
  expect(csv(s).split('\n').length).toBe(h.length + 2 * exp.a.length + 1)
})
it('rejects malformed settings, oversize histories and invalid allocations', () => {
  const data = { version: 1, config: w.c, policy: balanced, orders: [] }
  for (const v of [
    { ...data, version: 2 },
    { ...data, config: { ...w.c, temp: 1000 } },
    { ...data, orders: [[1, 1, 1, 1, 1, 1]] },
    { ...data, orders: Array(501).fill(balanced) },
  ])
    expect(() => decode(JSON.stringify(v))).toThrow()
})
