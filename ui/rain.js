// Rain (Settings › Look › Rain, config shell_ambient "rain"): falling glyphs
// over the panes, in the theme's colours. One canvas over #root that takes no
// pointer events and blends with what is under it, so the terminal's text
// stays on top. Go's shell_matrix_opacity (0-100) and shell_rain_color still
// set its strength and tint when present.
import { parseColor } from "./theme_palette.js"

const { invoke } = window.__TAURI__.core

const GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789ABCDEFGHJKLMNPQRSTUVWXYZ<>{}[]()=+-*/$#&%"
const STEP_MS = 70
const FADE = 0.07
const SPAWN = 0.012
const STRENGTH = 0.55
const COLOR_EVERY = 30

const canvas = document.createElement("canvas")
canvas.setAttribute("aria-hidden", "true")
canvas.style.cssText = "position: fixed; inset: 34px 0 0 0; width: 100%; height: calc(100% - 34px); pointer-events: none; display: none"
document.getElementById("root").after(canvas)
const ctx = canvas.getContext("2d")

let on = false
let whileUnfocused = true
let px = 14
let level = 1
let ink = ""
let tint = ""
let cols = []
let cw = 0
let ch = 0
let rows = 0
let timer = 0
let last = 0
let ticks = 0

function resolve(value) {
  const probe = document.createElement("div")
  probe.style.cssText = "position: absolute; width: 0; height: 0; visibility: hidden; pointer-events: none"
  probe.style.color = value
  document.body.appendChild(probe)
  const c = getComputedStyle(probe).color
  probe.remove()
  return c
}

function readColors() {
  ink = resolve(tint || "var(--color-success, var(--color-text-primary))")
  const bg = parseColor(resolve("var(--term-bg, var(--color-background-body))"))
  const light = bg ? 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b > 140 : false
  canvas.style.mixBlendMode = light ? "multiply" : "screen"
  canvas.style.opacity = String(STRENGTH * level)
}

function fit() {
  const dpr = window.devicePixelRatio || 1
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  canvas.width = Math.max(1, Math.round(w * dpr))
  canvas.height = Math.max(1, Math.round(h * dpr))
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  cw = Math.max(6, Math.round(px * 0.62))
  ch = Math.max(8, Math.round(px * 1.25))
  rows = Math.ceil(h / ch)
  const n = Math.ceil(w / cw)
  cols = Array.from({ length: n }, (_, i) => cols[i] || { y: -1, slow: 1 })
  ctx.font = `${px}px "Gohu", ui-monospace, Menlo, monospace`
  ctx.textBaseline = "top"
}

function step() {
  if (ticks % COLOR_EVERY === 0) readColors()
  ticks++
  ctx.globalCompositeOperation = "destination-out"
  ctx.fillStyle = `rgba(0, 0, 0, ${FADE})`
  ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight)
  ctx.globalCompositeOperation = "source-over"
  ctx.fillStyle = ink
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i]
    if (c.y < 0) {
      if (Math.random() < SPAWN) {
        c.y = 0
        c.slow = Math.random() < 0.4 ? 2 : 1
      }
      continue
    }
    if (ticks % c.slow) continue
    ctx.fillText(GLYPHS[(Math.random() * GLYPHS.length) | 0], i * cw, c.y * ch)
    c.y++
    if (c.y > rows) c.y = -1
  }
}

function frame(now) {
  timer = requestAnimationFrame(frame)
  if (now - last < STEP_MS) return
  last = now
  step()
}

function running() {
  return on && !document.hidden && (whileUnfocused || document.hasFocus())
}

function sync() {
  canvas.style.display = on ? "block" : "none"
  if (running()) {
    if (!timer) {
      fit()
      timer = requestAnimationFrame(frame)
    }
  } else if (timer) {
    cancelAnimationFrame(timer)
    timer = 0
  }
  if (!on) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    for (const c of cols) c.y = -1
  }
}

function apply(cfg) {
  if (!cfg) return
  on = cfg.shell_ambient === "rain"
  whileUnfocused = cfg.animate_unfocused !== false
  const pct = Number.isFinite(cfg.shell_matrix_opacity) ? cfg.shell_matrix_opacity : 100
  level = Math.min(100, Math.max(0, pct)) / 100
  tint = typeof cfg.shell_rain_color === "string" && parseColor(cfg.shell_rain_color) ? cfg.shell_rain_color : ""
  const size = cfg.font_size_px || 14
  if (size !== px) {
    px = size
    if (timer) fit()
  }
  ticks = 0
  sync()
}

new ResizeObserver(() => { if (timer) fit() }).observe(canvas)
document.addEventListener("visibilitychange", sync)
window.addEventListener("focus", sync)
window.addEventListener("blur", sync)
window.addEventListener("rsz:config", (e) => apply(e.detail))
invoke("config_get").then(apply).catch(() => {})
