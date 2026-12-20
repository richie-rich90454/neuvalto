import {
  createSignal as signal,
  createMemo,
  batch,
  For,
  Show,
  Switch,
  Match,
  onCleanup,
  createEffect,
  onMount,
} from 'solid-js'
import { render } from 'solid-js/web'
import { gsap } from 'gsap'
import {
  generate,
  presets,
  identity,
  keys,
  fields,
  type Config,
  type World,
  W,
  H,
} from './geography'
import {
  initial,
  advance,
  balanced,
  industrial,
  branch,
  run,
  last,
  limit,
  fixed,
  events,
  type Policy,
  type Metric,
} from './model'
import { encode, decode, csv, type Session } from './persistence'
import { type Layer, settlements } from './maps'
import { Icon, Tool, Sky, Planet, LayerMenu, reduced, type ViewControls } from './Instrument'
import { Graph, Budget, Values, Comparison, Methods } from './Panels'
import './style.css'

const nav = ['Observatory', 'Genesis', 'Civilization', 'Divergence'] as const
type Page = (typeof nav)[number]
type Modal = 'Worlds' | 'Methodology' | 'Historical archive' | 'Confirm' | 'World statistics'
const pct = (x: number) => fixed(100 * x) + '%'
const key = 'neuvalto:experiment:v1'
function createWorld(w: World): Session {
  return { w, h: [initial(w)], policy: balanced }
}
function App() {
  const [session, save] = signal<Session>(createWorld(generate(presets[0].config)))
  const [page, setPage] = signal<Page>('Observatory'),
    [layer, setLayer] = signal<Layer>('terrain'),
    [region, pick] = signal(-1)
  const [pause, setPause] = signal(reduced.matches),
    [full, setFull] = signal(false),
    [menu, setMenu] = signal(false)
  const [modal, setModal] = signal<Modal>(),
    [note, message] = signal(''),
    [draft, edit] = signal<Config>(session().w.c),
    [busy, setBusy] = signal(false)
  const [cursor, seek] = signal(0),
    [running, play] = signal(false),
    [speed, rate] = signal(4),
    [side, selectSide] = signal<'a' | 'b'>('a'),
    [metric, setMetric] = signal<Metric>('population')
  const [guide, setGuide] = signal(0),
    [demoMode, setDemoMode] = signal(false),
    [fileReady, setFileReady] = signal(false)
  const home = () => page() === 'Observatory',
    gen = () => page() === 'Genesis',
    dual = () => page() === 'Divergence',
    sim = () => !home() && !gen()
  const world = createMemo(() => session().w),
    name = () => identity(world().c)?.name ?? 'Custom world'
  const exp = () => session().exp!,
    base = () => (dual() ? exp().start : 0)
  const track = () => (dual() ? exp()[side()] : session().h),
    end = () => last(track()).year
  const snapshot = () => track()[cursor() - base()] ?? last(track())
  const actual = () => (sim() ? snapshot() : undefined)
  const policy = () => (dual() ? (side() === 'a' ? exp().pa : exp().pb) : session().policy)
  const pair = (id: 'a' | 'b') => exp()[id][cursor() - base()] ?? last(exp()[id])
  const changed = () => keys.some((k) => draft()[k] !== world().c[k])
  let camera!: ViewControls,
    panel!: HTMLElement,
    dialog!: HTMLDialogElement,
    file!: HTMLInputElement,
    timer: number,
    question = '',
    yes: () => void
  const status = (msg: string) => {
    message(msg)
    clearTimeout(timer)
    timer = window.setTimeout(() => message(''), 3800)
  }
  function show(m: Modal) {
    play(false)
    setMenu(false)
    message('')
    if (m === 'Worlds') {
      try {
        setFileReady(!!localStorage.getItem(key))
      } catch {
        setFileReady(false)
      }
    }
    setModal(m)
    if (!dialog.open) dialog.showModal()
  }
  function close() {
    dialog.close()
    setModal(undefined)
  }
  function ask(text: string, fn: () => void) {
    question = text
    yes = fn
    show('Confirm')
  }
  function replace(text: string, fn: () => void) {
    if (session().h.length > 1 || session().exp)
      ask(text + ' Unsaved timelines will be cleared.', fn)
    else fn()
  }
  function go(next: Page) {
    batch(() => {
      play(false)
      pick(-1)
      setMenu(false)
      if (next === 'Divergence' && !session().exp) {
        const t = Math.min(
          session().h.length - 1,
          limit - 1,
          page() === 'Civilization' ? cursor() : limit,
        )
        save((s) => ({ ...s, exp: branch(s.h, t) }))
        selectSide('a')
      }
      if (page() !== next) {
        setLayer('terrain')
        camera.reset()
        if (matchMedia('(max-width:800px),(max-aspect-ratio:4/5)').matches) window.scrollTo(0, 0)
      }
      setPage(next)
      if (gen()) edit(world().c)
      seek(end())
      setGuide(0)
    })
  }
  function startDemo() {
    const w = world().c === presets[0].config ? world() : generate(presets[0].config)
    const s = createWorld(w)
    s.h = advance(w, s.h, balanced, 30)
    batch(() => {
      save(s)
      selectSide('a')
      setDemoMode(true)
      setLayer('terrain')
      go('Civilization')
      setMetric('population')
      setGuide(1)
      setPause(reduced.matches)
    })
  }
  function demo() {
    if (dialog.open) close()
    replace('Start The Price of Progress?', startDemo)
  }
  function fork(curated = false) {
    const begin = () => {
      const t = curated ? 30 : cursor()
      batch(() => {
        save((s) => ({
          ...s,
          exp: branch(
            s.h,
            t,
            curated ? industrial : s.policy,
            !curated && s.policy.every((v, i) => v === balanced[i]) ? industrial : balanced,
          ),
        }))
        selectSide('a')
        go('Divergence')
        setGuide(curated ? 2 : 0)
      })
    }
    if (session().exp)
      ask('Replace the existing comparison? Your original history will stay intact.', begin)
    else begin()
  }
  function generateDraft(next: Config, enter = false) {
    replace('Generate a new world?', () => {
      setBusy(true)
      setTimeout(() => {
        const fresh = createWorld(generate(next))
        batch(() => {
          save(fresh)
          edit(next)
          setDemoMode(false)
          pick(-1)
          camera.reset()
          setBusy(false)
          if (enter) go('Civilization')
        })
        status('World generated · Seed ' + next.seed)
      }, 40)
    })
  }
  function restart() {
    ask(
      dual()
        ? 'Return both futures to the branch year? The original history will stay intact.'
        : 'Restart from Year 0? This clears both history and the comparison.',
      () => {
        batch(() => {
          if (dual()) save((s) => ({ ...s, exp: branch(s.h, exp().start, exp().pa, exp().pb) }))
          else {
            save(createWorld(world()))
            setDemoMode(false)
          }
          seek(base())
          setGuide(0)
          pick(-1)
        })
      },
    )
  }
  function step(n: number) {
    batch(() => {
      if (dual()) save((s) => ({ ...s, exp: run(s.w, s.exp!, n) }))
      else save((s) => ({ ...s, h: advance(s.w, s.h, s.policy, n) }))
      seek(end())
      if (end() >= limit) play(false)
      if (dual() && guide() === 2 && cursor() - base() >= 100) {
        setGuide(3)
        setMetric('output')
      }
    })
  }
  function inspect(t: number) {
    play(false)
    seek(t)
  }
  function update(v: Policy) {
    save((s) =>
      dual()
        ? { ...s, exp: { ...s.exp!, [side() === 'a' ? 'pa' : 'pb']: v } }
        : { ...s, policy: v },
    )
  }
  function exportFile(format: 'json' | 'csv') {
    const a = document.createElement('a')
    const url = URL.createObjectURL(
      new Blob([format === 'json' ? encode(session()) : csv(session())], {
        type: format === 'csv' ? 'text/csv' : 'application/json',
      }),
    )
    a.href = url
    a.download = 'neuvalto-' + world().c.seed + '.' + format
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function restore(data: string) {
    try {
      const s = decode(data)
      close()
      replace('Restore this world?', () => {
        batch(() => {
          save(s)
          setDemoMode(false)
          setGuide(0)
          selectSide('a')
          go(s.exp ? 'Divergence' : 'Civilization')
          setLayer('terrain')
          camera.reset()
        })
        status('World restored')
      })
    } catch {
      status('Invalid or incompatible neuvalto file. Choose a version 1 JSON export.')
    }
  }
  function store() {
    try {
      localStorage.setItem(key, encode(session()))
      setFileReady(true)
      status('Saved on this device')
    } catch {
      status('Storage unavailable. Export JSON to keep your work.')
    }
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      status('Full screen is unavailable in this browser.')
    }
  }
  createEffect(() => {
    if (running()) {
      const task = setInterval(() => {
        if (!document.hidden) step(1)
      }, 1000 / speed())
      onCleanup(() => clearInterval(task))
    }
  })
  onMount(() => {
    const changed = () => setFull(!!document.fullscreenElement)
    const hide = () => {
      if (document.hidden) play(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal()) {
        pick(-1)
        setMenu(false)
      }
    }
    document.addEventListener('fullscreenchange', changed)
    document.addEventListener('visibilitychange', hide)
    document.addEventListener('keydown', escape)
    onCleanup(() => {
      document.removeEventListener('fullscreenchange', changed)
      document.removeEventListener('visibilitychange', hide)
      document.removeEventListener('keydown', escape)
      clearTimeout(timer)
    })
  })
  createEffect(() => {
    const current = page()
    if (current !== 'Observatory') {
      panel.scrollTop = 0
      if (!reduced.matches)
        gsap.fromTo(
          panel,
          { opacity: 0.2, x: 18 },
          { opacity: 1, x: 0, duration: 0.38, ease: 'power2.out', overwrite: true },
        )
    }
  })
  const commands = () => (
    <div class="camera">
      <Tool
        name={pause() ? 'play' : 'pause'}
        label={pause() ? 'Resume rotation' : 'Pause rotation'}
        click={() => setPause(!pause())}
      />
      <i />
      <Tool name="minus" label="Zoom out" click={() => camera.zoom(0.83)} />
      <Tool name="plus" label="Zoom in" click={() => camera.zoom(1.2)} />
      <i />
      <Tool name="target" label="Reset camera" click={() => camera.reset()} />
    </div>
  )
  const stats = () => {
    const w = world()
    return (
      <dl class="stats">
        <For
          each={[
            ['Land coverage', pct(w.land)],
            ['Ocean coverage', pct(1 - w.land)],
            ['Mean temperature', fixed(w.mean) + ' °C'],
            ['Habitable land', pct(w.habitable)],
            ['Farm suitability', pct(w.fertility)],
            ['Resource abundance', pct(w.ores)],
            ['Potential carrying capacity', fixed(w.capacity) + ' M'],
          ]}
        >
          {(x) => (
            <div>
              <dt>{x[0]}</dt>
              <dd>{x[1]}</dd>
            </div>
          )}
        </For>
      </dl>
    )
  }
  const interval = () => cursor() < end()
  const playback = () => (
    <section class="playback">
      <div class="row spread">
        <strong>Year {cursor()}</strong>
        <Show
          when={interval()}
          fallback={
            <span class="muted">
              {end() === limit
                ? 'Year limit reached'
                : running()
                  ? 'Running'
                  : dual()
                    ? 'Synchronized'
                    : 'Paused'}
            </span>
          }
        >
          <button class="inline" onClick={() => inspect(end())}>
            Viewing history · Return to {end()}
          </button>
        </Show>
      </div>
      <input
        class="time"
        aria-label="Historical year"
        type="range"
        min={base()}
        max={Math.max(base() + 1, end())}
        disabled={end() === base()}
        value={cursor()}
        onInput={(e) => inspect(+e.currentTarget.value)}
      />
      <div class="row transport">
        <button
          class="main"
          disabled={interval() || end() === limit}
          onClick={() => play(!running())}
        >
          <Icon name={running() ? 'pause' : 'play'} size={15} />
          {running() ? 'Pause' : 'Play'}
        </button>
        <button disabled={interval() || end() === limit} onClick={() => step(1)}>
          +1 yr
        </button>
        <button disabled={interval() || end() === limit} onClick={() => step(10)}>
          +10 yr
        </button>
        <select
          aria-label="Simulation speed in years per second"
          value={speed()}
          onChange={(e) => rate(+e.currentTarget.value)}
        >
          <For each={[1, 4, 10, 25]}>{(v) => <option value={v}>{v} yr/s</option>}</For>
        </select>
        <Tool name="reset" label="Restart simulation" click={restart} />
      </div>
    </section>
  )
  const guideText = () => (
    <Show when={guide()}>
      <div class="guide">
        <div class="row spread">
          <b>The Price of Progress</b>
          <Tool name="close" label="Dismiss guide" click={() => setGuide(0)} />
        </div>
        <Switch>
          <Match when={guide() === 1}>
            <p>
              Terra has grown for 30 years. Scrub the timeline to inspect its past, then split its
              history at Year 30.
            </p>
            <button class="inline" onClick={() => fork(true)}>
              Compare two futures
            </button>
          </Match>
          <Match when={guide() === 2}>
            <p>
              Both futures start together. A favors industry. B spreads its budget across six
              sectors. Advance a century and compare their output and reserves.
            </p>
          </Match>
          <Match when={guide() === 3}>
            <p>
              Year {cursor()} · A produced {fixed(pair('a').output)} units and B produced{' '}
              {fixed(pair('b').output)}. Compare remaining resources, then scrub back to see when
              the gap opened.
            </p>
            <button
              class="inline"
              onClick={() =>
                panel
                  .querySelector('.graph')
                  ?.scrollIntoView({
                    behavior: reduced.matches ? 'instant' : 'smooth',
                    block: 'start',
                  })
              }
            >
              View results
            </button>
          </Match>
        </Switch>
      </div>
    </Show>
  )
  const timeline = () => (
    <>
      {guideText()}
      <Show when={dual()}>
        <div class="switch" aria-label="Displayed timeline">
          <For each={['a', 'b'] as const}>
            {(id) => (
              <button class={id} aria-pressed={side() === id} onClick={() => selectSide(id)}>
                {id.toUpperCase()} · {id === 'a' ? 'Baseline' : 'Alternative'}
              </button>
            )}
          </For>
        </div>
      </Show>
      {playback()}
      <Show
        when={dual()}
        fallback={
          <button class="branch" disabled={cursor() === limit} onClick={() => fork()}>
            <Icon name="split" />
            Branch from Year {cursor()}
          </button>
        }
      >
        <button
          class="branch"
          disabled={interval() || end() === limit}
          onClick={() => {
            play(false)
            step(100)
          }}
        >
          Advance both {Math.min(100, limit - end())} years
        </button>
      </Show>
      <Show
        when={!interval()}
        fallback={
          <p class="muted">
            Inspecting a snapshot. Return to Year {end()} to change investments or continue.
          </p>
        }
      >
        <Budget
          value={policy()}
          change={update}
          label={dual() ? 'Policy ' + side().toUpperCase() : 'Investment policy'}
        />
      </Show>
      <Graph
        a={dual() ? exp().a : track()}
        b={dual() ? exp().b : undefined}
        year={cursor()}
        metric={metric()}
        setMetric={setMetric}
        inspect={inspect}
      />
      <Show when={dual()} fallback={<Values s={snapshot()} />}>
        <Comparison a={pair('a')} b={pair('b')} choose={setMetric} />
      </Show>
      <div class="row spread actions">
        <button onClick={() => show('Historical archive')}>
          <Icon name="clock" />
          Historical archive
        </button>
        <button onClick={() => show('Worlds')}>Save or export</button>
      </div>
      <Show when={demoMode()}>
        <button class="inline" onClick={demo}>
          Reset demonstration
        </button>
      </Show>
      <Show when={dual()}>
        <button class="inline" onClick={() => go('Civilization')}>
          View original history
        </button>
      </Show>
    </>
  )
  return (
    <main class={home() ? 'home' : 'workspace'}>
      <Sky />
      <header>
        <button class="brand" aria-label="neuvalto home" onClick={() => go('Observatory')}>
          <img src="./neuvalto.svg" alt="" />
          neuvalto
        </button>
        <nav classList={{ open: menu() }}>
          <For each={nav}>
            {(k) => (
              <button aria-current={page() === k ? 'page' : undefined} onClick={() => go(k)}>
                {k}
              </button>
            )}
          </For>
          <button class="small-only" onClick={() => show('Methodology')}>
            Methodology
          </button>
        </nav>
        <div class="row utilities">
          <button class="method" onClick={() => show('Methodology')}>
            <Icon name="book" />
            Methodology
          </button>
          <Tool name="folder" label="Saved worlds and exports" click={() => show('Worlds')} />
          <Show when={document.fullscreenEnabled}>
            <Tool
              name={full() ? 'collapse' : 'expand'}
              label={full() ? 'Exit full screen' : 'Full screen'}
              click={fullscreen}
            />
          </Show>
          <button
            class="tool small-only"
            aria-label="Navigation"
            aria-expanded={menu()}
            onClick={() => setMenu(!menu())}
          >
            <Icon name={menu() ? 'close' : 'menu'} />
          </button>
        </div>
      </header>
      <div class="space">
        <div class="viewport">
          <Planet
            w={world()}
            s={actual()}
            layer={layer()}
            home={home()}
            paused={pause()}
            pause={() => setPause(true)}
            ready={(v) => (camera = v)}
            pick={pick}
            selected={region()}
          />
          <Show when={!home()}>
            <div class="maptools">
              <LayerMenu layer={layer()} set={setLayer} hasCities={sim()} />
              <button class="worldLabel" onClick={() => show('World statistics')}>
                <Icon name="globe" />
                {name()}
              </button>
            </div>
          </Show>
          <Show when={home() && region() < 0}>
            <button
              class="callout"
              title="View world statistics"
              onClick={() => show('World statistics')}
            >
              <svg viewBox="0 0 114 56" aria-hidden="true">
                <path d="M6 6L54 52H114" />
                <circle cx="6" cy="6" r="4" />
              </svg>
              <span>
                <b>{name()}</b>
                <small>Seed {world().c.seed}</small>
              </span>
            </button>
          </Show>
          <Show when={region() >= 0 ? region() + 1 : 0} keyed>
            {(id) => {
              const i = id - 1,
                w = world()
              const lat = 90 - ((Math.floor(i / W) + 0.5) * 180) / H,
                lon = (((i % W) + 0.5) * 360) / W - 180
              const local = () =>
                actual() ? settlements(w, snapshot()).find((c) => c.i === i) : undefined
              return (
                <div class="region">
                  <div class="row spread">
                    <strong>Region {i + 1}</strong>
                    <Tool name="close" label="Close region" click={() => pick(-1)} />
                  </div>
                  <small>
                    {fixed(Math.abs(lat))}°{lat > 0 ? 'N' : 'S'} · {fixed(Math.abs(lon))}°
                    {lon > 0 ? 'E' : 'W'}
                  </small>
                  <dl class="stats">
                    <div>
                      <dt>Elevation</dt>
                      <dd>{Math.round(w.height[i])} m</dd>
                    </div>
                    <div>
                      <dt>Temperature</dt>
                      <dd>{fixed(w.temperature[i])} °C</dd>
                    </div>
                    <div>
                      <dt>Moisture</dt>
                      <dd>{pct(w.water[i])}</dd>
                    </div>
                    <div>
                      <dt>Agriculture</dt>
                      <dd>{pct(w.food[i])}</dd>
                    </div>
                    <div>
                      <dt>Resources</dt>
                      <dd>{pct(w.resources[i] * (actual()?.resources ?? 1))}</dd>
                    </div>
                    <Show when={sim()}>
                      <div>
                        <dt>Population</dt>
                        <dd>{fixed(local()?.pop ?? 0)} M</dd>
                      </div>
                      <div>
                        <dt>Output</dt>
                        <dd>{fixed(local()?.activity ?? 0)} units/yr</dd>
                      </div>
                    </Show>
                  </dl>
                </div>
              )
            }}
          </Show>
          <footer>
            <div class="hints">
              <span>
                <Icon name="rotate" />
                Drag to rotate
              </span>
              <span>
                <Icon name="mouse" />
                {home() ? 'Scroll to zoom' : 'Click to inspect'}
              </span>
            </div>
            <span class="touch-hint">
              Drag to rotate
              <br />
              Pinch to zoom
            </span>
            {commands()}
          </footer>
        </div>
        <Show when={home()}>
          <section class="hero">
            <h1>neuvalto</h1>
            <h2>The Atlas of Possible Worlds</h2>
            <p>
              Every civilization begins with a world it did not choose, and ends with a world it
              helped create.
            </p>
            <div class="heroactions">
              <button class="main" onClick={() => go('Genesis')}>
                <Icon name="target" size={21} />
                Enter the observatory
              </button>
              <button class="demo" onClick={demo}>
                <span>
                  <Icon name="play" size={13} />
                </span>
                Explore the demonstration
              </button>
            </div>
          </section>
        </Show>
        <aside aria-label={page()} ref={panel} hidden={home()}>
          <Show when={!home()}>
            <div class="sectiontitle">
              <h2>{page()}</h2>
              <small>{dual() ? 'Split at Year ' + base() : 'Seed ' + world().c.seed}</small>
            </div>
            <Show when={gen()} fallback={timeline()}>
              <label class="preset">
                Planetary preset
                <select
                  value={identity(draft())?.name || 'Custom'}
                  onChange={(e) => {
                    const p = presets.find((p) => p.name === e.currentTarget.value)
                    if (p) edit(p.config)
                  }}
                >
                  <For each={presets}>{(p) => <option>{p.name}</option>}</For>
                  <option disabled>Custom</option>
                </select>
              </label>
              <p class="desc">
                {identity(draft())?.description ??
                  'Generate to apply your settings. The same seed and settings always reproduce the same world.'}
              </p>
              <For each={keys}>
                {(k) => (
                  <label class="setting">
                    <span>{fields[k][0]}</span>
                    <Show
                      when={k === 'seed'}
                      fallback={
                        <>
                          <input
                            aria-label={fields[k][0]}
                            type="range"
                            min={fields[k][1]}
                            max={fields[k][2]}
                            value={draft()[k]}
                            onInput={(e) => edit({ ...draft(), [k]: +e.currentTarget.value })}
                          />
                          <output>
                            {draft()[k]}
                            {fields[k][3]}
                          </output>
                        </>
                      }
                    >
                      <input
                        aria-label="World seed"
                        type="number"
                        min="1"
                        max="999999"
                        value={draft().seed}
                        onInput={(e) =>
                          edit({
                            ...draft(),
                            seed: Math.max(1, Math.min(999999, Math.round(+e.currentTarget.value))),
                          })
                        }
                      />
                      <button
                        aria-label="Random seed"
                        type="button"
                        class="tool"
                        onClick={(e) => {
                          e.preventDefault()
                          edit({ ...draft(), seed: 1 + Math.floor(Math.random() * 999999) })
                        }}
                      >
                        <Icon name="shuffle" />
                      </button>
                    </Show>
                  </label>
                )}
              </For>
              <div class="row genActions">
                <button disabled={busy() || !changed()} onClick={() => generateDraft(draft())}>
                  {busy() ? 'Generating…' : 'Generate world'}
                </button>
                <button
                  class="main"
                  disabled={busy()}
                  onClick={() => (changed() ? generateDraft(draft(), true) : go('Civilization'))}
                >
                  {session().h.length > 1 && !changed()
                    ? 'Resume civilization'
                    : 'Establish civilization'}
                </button>
              </div>
              <h3>{name()} · Current geography</h3>
              {stats()}
            </Show>
          </Show>
        </aside>
      </div>
      <dialog
        aria-label={modal()}
        ref={dialog}
        onCancel={() => setModal(undefined)}
        onClick={(e) => {
          if (e.target === dialog) close()
        }}
      >
        <article>
          <div class="row spread modalheading">
            <h2>{modal()}</h2>
            <Tool name="close" label="Close dialog" click={close} />
          </div>
          <Switch>
            <Match when={modal() === 'Methodology'}>
              <Methods />
            </Match>
            <Match when={modal() === 'World statistics'}>
              <h3>
                {name()} · Seed {world().c.seed}
              </h3>
              {stats()}
              <button
                class="main"
                onClick={() => {
                  close()
                  go('Genesis')
                }}
              >
                Open Genesis
              </button>
            </Match>
            <Match when={modal() === 'Confirm'}>
              <p>{question}</p>
              <div class="row">
                <button onClick={close}>Cancel</button>
                <button
                  class="main"
                  onClick={() => {
                    close()
                    yes()
                  }}
                >
                  Continue
                </button>
              </div>
            </Match>
            <Match when={modal() === 'Historical archive'}>
              <p>
                {name()} · {dual() ? 'Timeline ' + side().toUpperCase() : 'Original history'} ·
                Through Year {end()}
              </p>
              <For each={events(track())}>
                {(item) => (
                  <button
                    class="event"
                    onClick={() => {
                      close()
                      inspect(item.year)
                      panel.scrollTop = 0
                    }}
                  >
                    <b>
                      Year {item.year} · {item.title}
                    </b>
                    <span>{item.body}</span>
                  </button>
                )}
              </For>
            </Match>
            <Match when={modal() === 'Worlds'}>
              <h3>
                {name()} · Seed {world().c.seed}
              </h3>
              <p>
                One save slot on this device. A JSON file keeps the world, investment history and
                both futures together.
              </p>
              <div class="filegroup">
                <button
                  class="main"
                  onClick={() =>
                    fileReady() ? ask('Overwrite the world saved on this device?', store) : store()
                  }
                >
                  Save locally
                </button>
                <button
                  disabled={!fileReady()}
                  onClick={() => {
                    try {
                      restore(localStorage.getItem(key) || '')
                    } catch {
                      status('Local storage unavailable')
                    }
                  }}
                >
                  Restore local save
                </button>
                <button onClick={() => exportFile('json')}>Export JSON</button>
                <button onClick={() => file.click()}>Import JSON</button>
                <input
                  ref={file}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={async (e) => {
                    const input = e.currentTarget,
                      f = input.files?.[0]
                    input.value = ''
                    if (!f) return
                    if (f.size > 200000) return status('This file exceeds the neuvalto format limit.')
                    try {
                      restore(await f.text())
                    } catch {
                      status('Could not read the file.')
                    }
                  }}
                />
                <button onClick={() => exportFile('csv')}>Export results CSV</button>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(JSON.stringify(world().c))
                      status('Seed and settings copied')
                    } catch {
                      status('Clipboard unavailable. Use Export JSON.')
                    }
                  }}
                >
                  Copy settings
                </button>
              </div>
              <button class="inline" onClick={demo}>
                Reset demonstration
              </button>
              <button
                class="inline danger"
                onClick={() =>
                  ask('Erase the neuvalto save on this device and return to Terra?', () => {
                    try {
                      localStorage.removeItem(key)
                      batch(() => {
                        save(createWorld(generate(presets[0].config)))
                        setDemoMode(false)
                        go('Observatory')
                      })
                      status('neuvalto data reset')
                    } catch {
                      status('Could not clear local storage')
                    }
                  })
                }
              >
                Reset local data
              </button>
            </Match>
          </Switch>
          <p role="status" class="feedback">
            {note()}
          </p>
        </article>
      </dialog>
      <div role="status" class="notice">
        {!modal() ? note() : ''}
      </div>
    </main>
  )
}
const root = document.getElementById('root')!
root.textContent = ''
render(() => <App />, root)
