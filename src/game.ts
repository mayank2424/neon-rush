import {
  prepareWithSegments,
  layoutNextLine,
  type PreparedTextWithSegments,
  type LayoutCursor,
} from '@chenglou/pretext'

// ── Text ───────────────────────────────────────────────────────────

const PARAGRAPH = `The signal cuts through static at three hundred kilometers per hour. Every frame is a calculation, every swerve a negotiation between momentum and mathematics. The neon trail you leave behind is not decoration — it is data, a record of decisions made in fractions of a second. The text flowing around your ship is being laid out in real time, sixty times per second, recalculating every line break as obstacles appear and vanish. This is not a pre-rendered track. There is no predetermined path. The words find their shape around whatever is in motion — your ship, the barriers, the geometry of the moment. Steer carefully. Speed is increasing. The gaps between obstacles will narrow and the margin for error will shrink with every passing second. The text will compress and stretch to fill whatever space remains, always finding a way to flow, always adapting to the chaos of the run. This is layout under pressure. This is pretext at velocity. The engine beneath these words does not know it is part of a game. It simply receives text, a width, and a cursor, and returns the characters that fit. That contract — simple, pure, mathematical — is what allows this paragraph to exist simultaneously as readable prose and as a living racetrack. Each obstacle you dodge reshapes the text around it. Each narrow escape creates new line breaks, new word arrangements, new visual patterns that exist for only a fraction of a second before the next frame recalculates everything from scratch. Nothing is cached. Nothing is pre-measured. Every layout is fresh. The future of text on the web is fluid, responsive, alive — words that dance with whatever shares their space. Now focus. The next wave is coming. The path narrows. The speed builds. And still the text flows, unbroken, around every obstacle in its way. What you are experiencing is a demonstration of what becomes possible when text measurement leaves the DOM entirely. Pure arithmetic. No reflow. No style recalculation. Just math, running at the speed of thought. Traditional web engines would choke under this workload — inserting text into the document, triggering a full layout pass, reading back computed dimensions, and cleaning up, all sixty times per second while a game loop demands consistent frame timing. That round-trip is simply too expensive. But when you strip the DOM out of the equation, text layout becomes what it always should have been: a pure function. Give it a string, a font, and a maximum width, and it returns exactly the characters that fit on one line. Call it again with a new width and a new cursor, and it picks up right where it left off. No side effects. No global state. No hidden dependencies on the rendering tree. That is the architecture that makes this game possible — the same architecture that could power virtualized lists, masonry layouts, balanced text, shrinkwrap containers, and dozens of other patterns the web has never had clean answers for. The obstacles keep coming. Your reflexes sharpen. The multiplier climbs. Somewhere beneath the adrenaline, a paragraph is being typeset with the precision of a professional layout engine, flowing around every moving object on screen without breaking a sweat. Welcome to the future of text. Try not to crash.`

const FONT = '16px "Space Grotesk"'
const LINE_HEIGHT = 26

// ── Constants ──────────────────────────────────────────────────────

const SHIP_RADIUS = 26
const SHIP_Y_RATIO = 0.78
const NEAR_MISS_MARGIN = 22
const START_SPEED = 0.09       // px/ms
const SPEED_ACCEL = 0.0000035  // px/ms²
const MAX_SPEED = 0.35
const SPAWN_INTERVAL_START = 1800  // ms
const SPAWN_INTERVAL_MIN = 550
const SHIP_LERP = 0.14
const KEYBOARD_SPEED = 0.55    // px/ms
const MARGIN = 48
const TEXT_COLOR = 'rgba(180, 175, 200, 0.55)'
const ORB_PAD = 22

const NEON = ['#ff3366', '#ff6633', '#ffcc33', '#33ff99', '#3399ff', '#cc44ff']

// ── Types ──────────────────────────────────────────────────────────

export type Screen = 'menu' | 'playing' | 'gameover'

interface Obstacle {
  x: number
  y: number
  radius: number
  color: string
  nearMissed: boolean
}

interface Trail {
  x: number
  y: number
  life: number
  size: number
}

interface Boom {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  color: string
  size: number
}

interface NearMissFlash {
  x: number
  y: number
  life: number
}

export interface GameState {
  screen: Screen
  shipX: number
  shipY: number
  targetX: number
  leftDown: boolean
  rightDown: boolean
  mouseActive: boolean
  speed: number
  distance: number
  highScore: number
  spawnTimer: number
  obstacles: Obstacle[]
  trail: Trail[]
  booms: Boom[]
  flashes: NearMissFlash[]
  nearMissCount: number
  flashAlpha: number
  prepared: PreparedTextWithSegments | null
}

// ── Create / Start ─────────────────────────────────────────────────

export function createGame(): GameState {
  let hs = 0
  try { hs = parseFloat(localStorage.getItem('neonrush_hs') ?? '0') || 0 } catch { /* ok */ }
  return {
    screen: 'menu',
    shipX: 0, shipY: 0, targetX: 0,
    leftDown: false, rightDown: false, mouseActive: false,
    speed: 0, distance: 0, highScore: hs,
    spawnTimer: 0,
    obstacles: [], trail: [], booms: [], flashes: [],
    nearMissCount: 0, flashAlpha: 0,
    prepared: null,
  }
}

export function prepareText(state: GameState): void {
  state.prepared = prepareWithSegments(PARAGRAPH, FONT)
}

export function startGame(state: GameState, w: number, h: number): void {
  state.screen = 'playing'
  state.shipX = w / 2
  state.shipY = h * SHIP_Y_RATIO
  state.targetX = w / 2
  state.speed = START_SPEED
  state.distance = 0
  state.spawnTimer = 800
  state.obstacles = []
  state.trail = []
  state.booms = []
  state.flashes = []
  state.nearMissCount = 0
  state.flashAlpha = 0
}

// ── Update ─────────────────────────────────────────────────────────

export function updateGame(state: GameState, dt: number, w: number, h: number): void {
  if (state.screen === 'menu') {
    // Gentle ship hover at menu
    state.shipY = h * SHIP_Y_RATIO
    state.shipX += (w / 2 - state.shipX) * 0.02
    return
  }

  if (state.screen === 'gameover') {
    updateBooms(state, dt)
    state.flashAlpha *= 0.94
    return
  }

  // ── Playing ────────────────────────────────────────────────

  // Ship movement
  state.shipY = h * SHIP_Y_RATIO
  if (state.leftDown) state.targetX -= KEYBOARD_SPEED * dt
  if (state.rightDown) state.targetX += KEYBOARD_SPEED * dt
  state.targetX = clamp(state.targetX, MARGIN + 30, w - MARGIN - 30)
  state.shipX += (state.targetX - state.shipX) * SHIP_LERP

  // Speed & distance
  state.speed = Math.min(MAX_SPEED, state.speed + SPEED_ACCEL * dt)
  state.distance += state.speed * dt * 0.06 // ~meters

  // Spawn obstacles
  state.spawnTimer -= dt
  if (state.spawnTimer <= 0) {
    const interval = Math.max(SPAWN_INTERVAL_MIN,
      SPAWN_INTERVAL_START - state.distance * 2)
    state.spawnTimer = interval

    // Spawn pattern
    if (Math.random() < 0.6) {
      // Single
      spawnOne(state, w)
    } else {
      // Pair with gap
      const gap = clamp(180 - state.distance * 0.15, 100, 180)
      const cx = MARGIN + 80 + Math.random() * (w - MARGIN * 2 - 160)
      const r1 = 28 + Math.random() * 20
      const r2 = 28 + Math.random() * 20
      state.obstacles.push(makeObs(cx - gap / 2 - r1, -60, r1))
      state.obstacles.push(makeObs(cx + gap / 2 + r2, -60, r2))
    }
  }

  // Move obstacles
  for (const o of state.obstacles) {
    o.y += state.speed * dt
  }
  state.obstacles = state.obstacles.filter(o => o.y < h + 100)

  // Collision & near-miss
  for (const o of state.obstacles) {
    const dx = state.shipX - o.x
    const dy = state.shipY - o.y
    const dist = Math.sqrt(dx * dx + dy * dy)
    const hitDist = SHIP_RADIUS + o.radius

    if (dist < hitDist) {
      // CRASH
      gameOver(state, w, h)
      return
    }

    if (!o.nearMissed && dist < hitDist + NEAR_MISS_MARGIN && o.y > state.shipY - 40) {
      o.nearMissed = true
      state.nearMissCount++
      state.distance += 8 // bonus
      state.flashes.push({ x: o.x, y: o.y, life: 1 })
    }
  }

  // Trail
  state.trail.push({
    x: state.shipX + (Math.random() - 0.5) * 6,
    y: state.shipY + 18,
    life: 1,
    size: 3 + state.speed * 12,
  })
  for (let i = state.trail.length - 1; i >= 0; i--) {
    state.trail[i].life -= dt * 0.003
    if (state.trail[i].life <= 0) state.trail.splice(i, 1)
  }

  // Near-miss flashes
  for (let i = state.flashes.length - 1; i >= 0; i--) {
    state.flashes[i].life -= dt * 0.004
    if (state.flashes[i].life <= 0) state.flashes.splice(i, 1)
  }

  state.flashAlpha *= 0.92
}

function spawnOne(state: GameState, w: number): void {
  const r = 30 + Math.random() * 25
  const x = MARGIN + r + Math.random() * (w - MARGIN * 2 - r * 2)
  state.obstacles.push(makeObs(x, -r - 20, r))
}

function makeObs(x: number, y: number, radius: number): Obstacle {
  return { x, y, radius, color: NEON[Math.floor(Math.random() * NEON.length)], nearMissed: false }
}

function gameOver(state: GameState, _w: number, _h: number): void {
  state.screen = 'gameover'
  state.flashAlpha = 1
  if (state.distance > state.highScore) {
    state.highScore = state.distance
    try { localStorage.setItem('neonrush_hs', String(state.highScore)) } catch { /* ok */ }
  }

  // Explosion
  for (let i = 0; i < 70; i++) {
    const angle = Math.random() * Math.PI * 2
    const spd = 0.1 + Math.random() * 0.35
    state.booms.push({
      x: state.shipX + (Math.random() - 0.5) * 20,
      y: state.shipY + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      life: 0.8 + Math.random() * 0.8,
      color: Math.random() < 0.4 ? '#00ffcc' : Math.random() < 0.7 ? '#ffffff' : '#3399ff',
      size: 2.5 + Math.random() * 5,
    })
  }
}

function updateBooms(state: GameState, dt: number): void {
  for (let i = state.booms.length - 1; i >= 0; i--) {
    const b = state.booms[i]
    b.x += b.vx * dt
    b.y += b.vy * dt
    b.vy += 0.0002 * dt // gravity
    b.life -= dt * 0.0015
    if (b.life <= 0) state.booms.splice(i, 1)
  }
}

// ── Render ─────────────────────────────────────────────────────────

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  w: number, h: number,
  now: number,
  headerH: number, footerH: number,
): void {
  // Speed lines (background motion cue)
  renderSpeedLines(ctx, state, w, h, now)

  // Text layout around ship + obstacles
  renderText(ctx, state, w, h, headerH, footerH, now)

  // Trail
  for (const t of state.trail) {
    ctx.globalAlpha = t.life * 0.5
    ctx.fillStyle = '#00ffcc'
    ctx.beginPath()
    ctx.arc(t.x, t.y, t.size * t.life, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // Obstacles
  for (const o of state.obstacles) {
    renderObstacle(ctx, o, now)
  }

  // Ship (only if playing or menu)
  if (state.screen !== 'gameover') {
    renderShip(ctx, state.shipX, state.shipY, state.speed, now)
  }

  // Explosion particles
  for (const b of state.booms) {
    ctx.globalAlpha = b.life
    ctx.fillStyle = b.color
    ctx.beginPath()
    ctx.arc(b.x, b.y, b.size * b.life, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // Near-miss flashes
  for (const f of state.flashes) {
    ctx.globalAlpha = f.life
    ctx.font = '700 14px Orbitron'
    ctx.fillStyle = '#ffcc33'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText('CLOSE!', f.x, f.y - 30 - (1 - f.life) * 20)
  }
  ctx.globalAlpha = 1

  // Hit flash overlay
  if (state.flashAlpha > 0.01) {
    ctx.fillStyle = `rgba(255,255,255,${state.flashAlpha * 0.3})`
    ctx.fillRect(0, 0, w, h)
  }

  // HUD
  if (state.screen === 'playing') {
    renderHUD(ctx, state, w, headerH)
  }
}

// ── Sub-renderers ──────────────────────────────────────────────────

function renderSpeedLines(
  ctx: CanvasRenderingContext2D, state: GameState,
  w: number, h: number, now: number,
): void {
  if (state.screen !== 'playing') return
  const intensity = (state.speed - START_SPEED) / (MAX_SPEED - START_SPEED)
  const count = 6
  const period = h / count
  const scroll = (now * state.speed * 0.4) % period

  ctx.strokeStyle = `rgba(255,255,255,${0.015 + intensity * 0.03})`
  ctx.lineWidth = 1
  for (let i = -1; i < count + 1; i++) {
    const y = i * period + scroll
    const len = 12 + intensity * 40
    ctx.beginPath()
    ctx.moveTo(w / 2, y)
    ctx.lineTo(w / 2, y + len)
    ctx.stroke()
  }
}

function renderShip(
  ctx: CanvasRenderingContext2D,
  x: number, y: number,
  speed: number, now: number,
): void {
  const s = 30
  const pulse = 1 + Math.sin(now * 0.006) * 0.04

  // Outer glow halo
  const glow = ctx.createRadialGradient(x, y, s * 0.3, x, y, s * 2.5)
  glow.addColorStop(0, 'rgba(0,255,204,0.12)')
  glow.addColorStop(1, 'rgba(0,255,204,0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, s * 2.5, 0, Math.PI * 2)
  ctx.fill()

  // Engine flare (back of ship)
  const flareLen = 8 + speed * 50
  const flareGrad = ctx.createLinearGradient(x, y + s * 0.4, x, y + s * 0.4 + flareLen)
  flareGrad.addColorStop(0, 'rgba(0,255,204,0.6)')
  flareGrad.addColorStop(0.4, 'rgba(0,180,255,0.3)')
  flareGrad.addColorStop(1, 'rgba(0,180,255,0)')
  ctx.fillStyle = flareGrad
  ctx.beginPath()
  ctx.moveTo(x - s * 0.2, y + s * 0.35)
  ctx.lineTo(x + s * 0.2, y + s * 0.35)
  ctx.lineTo(x + s * 0.06, y + s * 0.4 + flareLen)
  ctx.lineTo(x - s * 0.06, y + s * 0.4 + flareLen)
  ctx.closePath()
  ctx.fill()

  // Shadow/glow on canvas
  ctx.shadowColor = '#00ffcc'
  ctx.shadowBlur = 18 + speed * 40

  // Main body — sleek arrow
  ctx.fillStyle = '#00ffcc'
  ctx.beginPath()
  ctx.moveTo(x, y - s * pulse)                  // nose
  ctx.lineTo(x - s * 0.22, y - s * 0.3)         // left neck
  ctx.lineTo(x - s * 0.55, y + s * 0.42)        // left wing tip
  ctx.lineTo(x - s * 0.15, y + s * 0.28)        // left wing notch
  ctx.lineTo(x, y + s * 0.38)                    // tail center
  ctx.lineTo(x + s * 0.15, y + s * 0.28)        // right wing notch
  ctx.lineTo(x + s * 0.55, y + s * 0.42)        // right wing tip
  ctx.lineTo(x + s * 0.22, y - s * 0.3)         // right neck
  ctx.closePath()
  ctx.fill()

  ctx.shadowBlur = 0
  ctx.shadowColor = 'transparent'

  // Cockpit (bright core)
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.beginPath()
  ctx.moveTo(x, y - s * 0.6 * pulse)
  ctx.lineTo(x - s * 0.13, y)
  ctx.lineTo(x, y + s * 0.12)
  ctx.lineTo(x + s * 0.13, y)
  ctx.closePath()
  ctx.fill()

  // Canopy highlight
  ctx.fillStyle = 'rgba(200,255,240,0.3)'
  ctx.beginPath()
  ctx.moveTo(x, y - s * 0.55 * pulse)
  ctx.lineTo(x - s * 0.07, y - s * 0.15)
  ctx.lineTo(x + s * 0.07, y - s * 0.15)
  ctx.closePath()
  ctx.fill()
}

function renderObstacle(
  ctx: CanvasRenderingContext2D, o: Obstacle, now: number,
): void {
  const pulse = 1 + Math.sin(now * 0.004 + o.x) * 0.04
  const r = o.radius * pulse

  // Outer glow
  const glow = ctx.createRadialGradient(o.x, o.y, r * 0.3, o.x, o.y, r * 2)
  glow.addColorStop(0, o.color + '25')
  glow.addColorStop(1, o.color + '00')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(o.x, o.y, r * 2, 0, Math.PI * 2)
  ctx.fill()

  // Body
  ctx.fillStyle = o.color + '30'
  ctx.beginPath()
  ctx.arc(o.x, o.y, r, 0, Math.PI * 2)
  ctx.fill()

  // Ring
  ctx.strokeStyle = o.color + '90'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(o.x, o.y, r, 0, Math.PI * 2)
  ctx.stroke()

  // Inner dot
  ctx.fillStyle = o.color + '60'
  ctx.beginPath()
  ctx.arc(o.x, o.y, r * 0.3, 0, Math.PI * 2)
  ctx.fill()
}

function renderHUD(
  ctx: CanvasRenderingContext2D, state: GameState,
  w: number, headerH: number,
): void {
  const y = headerH + 16

  // Distance (left)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.font = '700 30px Orbitron'
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillText(`${Math.floor(state.distance)}m`, MARGIN, y)

  // Speed multiplier (right)
  const mult = (state.speed / START_SPEED).toFixed(1)
  ctx.textAlign = 'right'
  ctx.font = '600 18px Orbitron'
  ctx.fillStyle = `rgba(0,255,204,${0.4 + (state.speed / MAX_SPEED) * 0.4})`
  ctx.fillText(`\u00d7${mult}`, w - MARGIN, y + 4)

  // Near-miss counter
  if (state.nearMissCount > 0) {
    ctx.textAlign = 'right'
    ctx.font = '400 13px "Space Grotesk"'
    ctx.fillStyle = 'rgba(255,204,51,0.5)'
    ctx.fillText(`${state.nearMissCount} close calls`, w - MARGIN, y + 30)
  }
}

// ── Text layout ────────────────────────────────────────────────────

function renderText(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  w: number, h: number,
  headerH: number, footerH: number,
  _now: number,
): void {
  if (!state.prepared) return

  const pageL = MARGIN
  const pageR = w - MARGIN
  const pageT = headerH + (state.screen === 'playing' ? 54 : 12)
  const pageB = h - footerH - 8
  const minSeg = 45

  // Collect obstacles as circular exclusion zones
  interface Obs { x: number; y: number; r: number }
  const excl: Obs[] = []

  for (const o of state.obstacles) {
    excl.push({ x: o.x, y: o.y, r: o.radius + ORB_PAD })
  }
  // Ship exclusion
  if (state.screen !== 'gameover') {
    excl.push({ x: state.shipX, y: state.shipY, r: SHIP_RADIUS + ORB_PAD + 10 })
  }

  ctx.font = FONT
  ctx.fillStyle = TEXT_COLOR
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'

  let cursor: LayoutCursor = { segmentIndex: 0, graphemeIndex: 0 }
  let y = pageT

  while (y + LINE_HEIGHT <= pageB) {
    const yTop = y
    const yBot = y + LINE_HEIGHT

    // Exclusion zones for this line band
    const zones: { l: number; r: number }[] = []
    for (const o of excl) {
      const cy = clamp(o.y, yTop, yBot)
      const dy = cy - o.y
      if (Math.abs(dy) >= o.r) continue
      const dx = Math.sqrt(o.r * o.r - dy * dy)
      const l = Math.max(pageL, o.x - dx)
      const r = Math.min(pageR, o.x + dx)
      if (l < r) zones.push({ l, r })
    }

    // Sort & merge
    zones.sort((a, b) => a.l - b.l)
    const merged: { l: number; r: number }[] = []
    for (const z of zones) {
      if (merged.length && z.l <= merged[merged.length - 1].r) {
        merged[merged.length - 1].r = Math.max(merged[merged.length - 1].r, z.r)
      } else {
        merged.push({ l: z.l, r: z.r })
      }
    }

    // Available segments
    const segs: { x: number; w: number }[] = []
    let edge = pageL
    for (const m of merged) {
      if (m.l > edge) segs.push({ x: edge, w: m.l - edge })
      edge = Math.max(edge, m.r)
    }
    if (edge < pageR) segs.push({ x: edge, w: pageR - edge })

    // Fill text
    let done = false
    for (const seg of segs) {
      if (seg.w < minSeg) continue
      const line = layoutNextLine(state.prepared, cursor, seg.w)
      if (!line) { done = true; break }
      ctx.fillStyle = TEXT_COLOR
      ctx.font = FONT
      ctx.fillText(line.text, seg.x, y)
      cursor = line.end
    }
    if (done) break
    y += LINE_HEIGHT
  }
}

// ── Menu & Game Over overlays ──────────────────────────────────────

export function renderMenu(
  ctx: CanvasRenderingContext2D, w: number, h: number, now: number,
): void {
  // Title
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  // Glow title
  ctx.shadowColor = '#00ffcc'
  ctx.shadowBlur = 35 + Math.sin(now * 0.003) * 12
  ctx.font = '900 72px Orbitron'
  ctx.fillStyle = '#00ffcc'
  ctx.fillText('NEON RUSH', w / 2, h * 0.30)
  ctx.shadowBlur = 0
  ctx.shadowColor = 'transparent'

  // White core
  ctx.font = '900 72px Orbitron'
  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.fillText('NEON RUSH', w / 2, h * 0.30)

  // Subtitle
  ctx.font = '300 16px "Space Grotesk"'
  ctx.fillStyle = 'rgba(255,255,255,0.3)'
  ctx.fillText('Text reflow at velocity \u2014 powered by pretext', w / 2, h * 0.30 + 55)

  // CTA
  const pulse = 0.5 + Math.sin(now * 0.004) * 0.3
  ctx.font = '600 18px "Space Grotesk"'
  ctx.fillStyle = `rgba(255,255,255,${pulse})`
  ctx.fillText('Click or press SPACE to start', w / 2, h * 0.52)

  // Controls hint
  ctx.font = '300 13px "Space Grotesk"'
  ctx.fillStyle = 'rgba(255,255,255,0.2)'
  ctx.fillText('Mouse to steer  \u00b7  Arrow keys or A/D also work', w / 2, h * 0.59)
}

export function renderGameOver(
  ctx: CanvasRenderingContext2D, state: GameState,
  w: number, h: number, now: number,
): void {
  // Dim overlay
  ctx.fillStyle = 'rgba(4,4,10,0.6)'
  ctx.fillRect(0, 0, w, h)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  // Title
  ctx.shadowColor = '#ff3366'
  ctx.shadowBlur = 25
  ctx.font = '900 56px Orbitron'
  ctx.fillStyle = '#ff3366'
  ctx.fillText('GAME OVER', w / 2, h * 0.32)
  ctx.shadowBlur = 0
  ctx.shadowColor = 'transparent'

  // Score
  ctx.font = '700 40px Orbitron'
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillText(`${Math.floor(state.distance)}m`, w / 2, h * 0.43)

  // High score
  ctx.font = '400 15px "Space Grotesk"'
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillText(`Best: ${Math.floor(state.highScore)}m`, w / 2, h * 0.50)

  // Near misses
  if (state.nearMissCount > 0) {
    ctx.fillStyle = 'rgba(255,204,51,0.4)'
    ctx.fillText(`${state.nearMissCount} close calls`, w / 2, h * 0.55)
  }

  // CTA
  const pulse = 0.4 + Math.sin(now * 0.004) * 0.3
  ctx.font = '500 16px "Space Grotesk"'
  ctx.fillStyle = `rgba(255,255,255,${pulse})`
  ctx.fillText('Click or press SPACE to try again', w / 2, h * 0.65)
}

// ── Helpers ────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}
