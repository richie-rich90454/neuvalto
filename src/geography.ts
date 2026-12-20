import { createNoise3D } from 'simplex-noise'
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const W = 512,
  H = 256,
  N = W * H
export function random(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const fields = {
  seed: ['World seed', 1, 999999, ''],
  ocean: ['Ocean coverage', 20, 90, '%'],
  fragment: ['Continental fragmentation', 0, 100, '%'],
  peaks: ['Mountainousness', 0, 100, '%'],
  temp: ['Mean temperature', -8, 35, ' °C'],
  rain: ['Rainfall', 5, 100, '%'],
  ore: ['Resource abundance', 5, 100, '%'],
  people: ['Initial population', 1, 150, ' M'],
} as const
export type Field = keyof typeof fields
export type Config = Record<Field, number>
export const presets = [
  [
    'Terra',
    'Temperate coastlines and broad interiors support a mix of crops and industry.',
    4217,
    68,
    32,
    56,
    15,
    62,
    64,
    32,
  ],
  [
    'Pelagia',
    'Small islands break the ocean surface. Settlements compete for arable land.',
    8173,
    86,
    86,
    58,
    18,
    81,
    41,
    14,
  ],
  [
    'Borealis',
    'Long belts of ice leave a narrow farming zone above rich mineral deposits.',
    1921,
    57,
    27,
    83,
    -5,
    48,
    87,
    22,
  ],
  [
    'Aridia',
    'Dry interiors and scarce water make every harvest count.',
    7108,
    39,
    40,
    63,
    29,
    13,
    73,
    38,
  ],
  [
    'Eden',
    'Rain-fed plains and mineral-rich uplands favor a large founding population.',
    3430,
    53,
    47,
    35,
    18,
    89,
    93,
    60,
  ],
].map(([name, description, seed, ocean, fragment, peaks, temp, rain, ore, people]) => ({
  name: String(name),
  description: String(description),
  config: { seed, ocean, fragment, peaks, temp, rain, ore, people } as Config,
}))
export const keys = Object.keys(fields) as Field[]
export const identity = (c: Config) => presets.find((p) => keys.every((k) => p.config[k] === c[k]))
export type Cell = { i: number; score: number }
export interface World {
  c: Config
  height: Float32Array
  temperature: Float32Array
  water: Float32Array
  plants: Float32Array
  food: Float32Array
  resources: Float32Array
  fitness: Float32Array
  sites: Cell[]
  land: number
  mean: number
  habitable: number
  fertility: number
  ores: number
  capacity: number
}
// Equal angles per texel. Area weights shrink with the cosine of latitude.
export function generate(c: Config): World {
  const noise = createNoise3D(random(c.seed))
  const array = () => new Float32Array(N)
  const height = array(),
    temperature = array(),
    water = array(),
    plants = array(),
    food = array(),
    resources = array(),
    fitness = array()
  const histogram = new Float64Array(4096)
  const f = 1.04 + c.fragment * 0.017
  let total = 0,
    heat = 0
  for (let j = 0, i = 0; j < H; j++) {
    const lat = ((j + 0.5) / H - 0.5) * Math.PI,
      y = -Math.sin(lat),
      w = Math.cos(lat)
    for (let k = 0; k < W; k++, i++) {
      const lon = ((k + 0.5) / W - 0.5) * 2 * Math.PI,
        x = w * Math.sin(lon),
        z = w * Math.cos(lon)
      const n = (scale: number, b = 0) => noise(scale * x + b, scale * y, scale * z)
      const u = x + 0.14 * n(2.6, 6),
        v = y + 0.13 * n(2.3, 15),
        t = z + 0.14 * n(2.6, 22)
      let e = 0,
        amp = 0.61
      for (let s = f; s < 240; s *= 2.06) {
        e += amp * noise(u * s, v * s, t * s)
        amp *= 0.55
      }
      const ridge =
        (1 - Math.abs(n(5.4, 21))) ** 3 * clamp(0.38 + n(2.7, 17)) * (0.62 + 0.42 * n(32))
      e += ridge * c.peaks * 0.003
      height[i] = e
      histogram[clamp(Math.floor((e + 1.5) * 1300), 0, 4095)] += w
      total += w
      temperature[i] = 32 - 48 * y * y + 3 * n(3, 22) + 1.4 * n(12)
      water[i] = clamp(
        c.rain * 0.009 +
          0.32 * n(3.6, 10) +
          0.13 * n(13, 5) +
          0.19 * Math.cos(11 * y) -
          0.23 * y * y,
      )
      resources[i] = clamp(c.ore * 0.009 + 0.32 * n(6.8, 25) + 0.16 * n(26, 12) + ridge * 0.28)
    }
  }
  let accum = 0,
    bin = 0
  while (accum < (total * c.ocean) / 100) accum += histogram[bin++]
  const sea = bin / 1300 - 1.5
  for (let i = 0; i < N; i++) {
    const h = height[i] - sea
    height[i] =
      h > 0
        ? Math.min(8850, (h * 0.36 + h * h * 1.36) * (1000 + 76 * c.peaks))
        : Math.max(-9850, h * 9700)
    temperature[i] -= Math.max(0, height[i]) * 0.0055
    heat += temperature[i] * Math.sin(((Math.floor(i / W) + 0.5) * Math.PI) / H)
  }
  let land = 0,
    habitable = 0,
    fertility = 0,
    ores = 0,
    mean = 0
  const candidates: Cell[] = []
  for (let i = 0; i < N; i++) {
    const row = Math.floor(i / W),
      w = Math.sin(((row + 0.5) * Math.PI) / H)
    temperature[i] += c.temp - heat / total
    mean += temperature[i] * w
    if (height[i] <= 0) {
      resources[i] = 0
      continue
    }
    const T = temperature[i],
      moisture = water[i],
      low = Math.exp(-height[i] / 3200)
    plants[i] = clamp((T + 5) * 0.056) * clamp((50 - T) / 15) * clamp(moisture * 1.4) * low
    food[i] = Math.exp(-(((T - 21) / 17) ** 2)) * clamp(moisture * 1.5) * low
    fitness[i] =
      (0.53 * food[i] + 0.18 * resources[i] + 0.17 * moisture + 0.12 * low) *
      clamp((T + 18) / 14) *
      clamp((57 - T) / 15) *
      Math.sqrt(low)
    land += w
    if (fitness[i] > 0.4) habitable += w
    fertility += food[i] * w
    ores += resources[i] * w
    const b = (row >> 5) * 16 + (i % W >> 5)
    if (!candidates[b] || candidates[b].score < fitness[i]) candidates[b] = { i, score: fitness[i] }
  }
  const sites = candidates
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 42)
  const capacity = Math.max(
    2,
    (land / total) * (48 + (1280 * fertility) / land) * (0.55 + (0.8 * habitable) / land),
  )
  return {
    c,
    height,
    temperature,
    water,
    plants,
    food,
    resources,
    fitness,
    sites,
    land: land / total,
    habitable: habitable / land,
    mean: mean / total,
    fertility: fertility / land,
    ores: ores / land,
    capacity,
  }
}
