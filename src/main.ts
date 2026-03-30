import {
  createGame,
  prepareText,
  startGame,
  updateGame,
  renderGame,
  renderMenu,
  renderGameOver,
  type GameState,
} from './game'

// ── Constants ──────────────────────────────────────────────────────

const BG = '#04040a'
const HEADER_H = 48
const FOOTER_H = 44
const MARGIN = 48

// ── Entry ──────────────────────────────────────────────────────────

async function main(): Promise<void> {
  await document.fonts.ready

  const canvas = document.getElementById('canvas') as HTMLCanvasElement
  const ctx = canvas.getContext('2d')!
  const state: GameState = createGame()
  prepareText(state)

  // ── Resize ─────────────────────────────────────────────────

  function resize(): void {
    const dpr = window.devicePixelRatio || 1
    canvas.width = window.innerWidth * dpr
    canvas.height = window.innerHeight * dpr
    canvas.style.width = window.innerWidth + 'px'
    canvas.style.height = window.innerHeight + 'px'
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()
  window.addEventListener('resize', resize)

  // ── Input ──────────────────────────────────────────────────

  canvas.addEventListener('mousemove', (e) => {
    state.targetX = e.clientX
    state.mouseActive = true
  })

  canvas.addEventListener('click', () => {
    if (state.screen === 'menu') {
      startGame(state, window.innerWidth, window.innerHeight)
    } else if (state.screen === 'gameover') {
      startGame(state, window.innerWidth, window.innerHeight)
    }
  })

  window.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && state.screen !== 'playing') {
      e.preventDefault()
      startGame(state, window.innerWidth, window.innerHeight)
    }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') state.leftDown = true
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') state.rightDown = true
  })

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') state.leftDown = false
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') state.rightDown = false
  })

  // ── Loop ───────────────────────────────────────────────────

  let lastTime = performance.now()

  function frame(now: number): void {
    const dt = Math.min(now - lastTime, 50)
    lastTime = now
    const w = window.innerWidth, h = window.innerHeight

    // Update
    updateGame(state, dt, w, h)

    // ── Draw ───────────────────────────────────────────────

    // Background
    const bg = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.7)
    bg.addColorStop(0, '#08081a')
    bg.addColorStop(1, BG)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    // Game content
    renderGame(ctx, state, w, h, now, HEADER_H, FOOTER_H)

    // Overlays
    if (state.screen === 'menu') renderMenu(ctx, w, h, now)
    if (state.screen === 'gameover') renderGameOver(ctx, state, w, h, now)

    // Header
    renderHeader(ctx, w)

    // Footer
    renderFooter(ctx, w, h, state)

    requestAnimationFrame(frame)
  }

  requestAnimationFrame(frame)
}

// ── Header ─────────────────────────────────────────────────────────

function renderHeader(ctx: CanvasRenderingContext2D, w: number): void {
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, HEADER_H)
  ctx.lineTo(w - MARGIN, HEADER_H)
  ctx.stroke()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = '700 16px Orbitron'
  ctx.fillStyle = 'rgba(0,255,204,0.5)'
  ctx.fillText('NEON RUSH', MARGIN, HEADER_H / 2)
}

// ── Footer ─────────────────────────────────────────────────────────

function renderFooter(
  ctx: CanvasRenderingContext2D, w: number, h: number, state: GameState,
): void {
  const barY = h - FOOTER_H

  ctx.strokeStyle = 'rgba(255,255,255,0.05)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, barY)
  ctx.lineTo(w - MARGIN, barY)
  ctx.stroke()

  const midY = barY + FOOTER_H / 2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  if (state.screen === 'playing') {
    const items = [
      { key: 'Mouse', desc: 'steer' },
      { key: '\u2190 \u2192 / A D', desc: 'move' },
      { key: 'Dodge', desc: 'near-miss = bonus' },
    ]
    const itemW = 175
    let x = (w - items.length * itemW) / 2

    for (const item of items) {
      const cx = x + itemW / 2
      ctx.font = '600 10px Inter'
      const kw = ctx.measureText(item.key).width
      const bw = kw + 14
      const bx = cx - bw / 2 - 22

      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.beginPath()
      ctx.roundRect(bx, midY - 9, bw, 18, 3)
      ctx.fill()

      ctx.fillStyle = 'rgba(255,255,255,0.45)'
      ctx.font = '600 10px Inter'
      ctx.textAlign = 'center'
      ctx.fillText(item.key, bx + bw / 2, midY)

      ctx.fillStyle = 'rgba(255,255,255,0.2)'
      ctx.font = '300 11px Inter'
      ctx.textAlign = 'left'
      ctx.fillText(item.desc, bx + bw + 6, midY)

      x += itemW
    }
  } else {
    ctx.font = '300 12px Inter'
    ctx.fillStyle = 'rgba(255,255,255,0.15)'
    ctx.fillText(
      'Dodge obstacles \u00b7 Near-misses score bonus \u00b7 Speed increases over time',
      w / 2, midY,
    )
  }
}

main()
