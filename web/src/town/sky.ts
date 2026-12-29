// 3D equirectangular sky dome, real-azimuth sunrise/sunset glow, starfield, Solar disc, and phased Moon billboard.

import type { Board, Room } from '../engine'
import { altAzToUnit, smoothstep, type VisibleStar } from './astronomy'
import { type DayLight, mixHex } from './day'
import type { Vec3 } from './layout'

export type SkyRig = {
  readonly update: (light: DayLight, eye: Vec3) => void
  readonly setVisible: (visible: boolean) => void
}

const SUN_DIST = 124
const MOON_DIST = 116
const DOME_RADIUS = 140

function drawSkyDome(pen: CanvasRenderingContext2D, width: number, height: number, light: DayLight) {
  const sunAlt = light.sky.sun.altitudeDeg
  const moonAlt = light.sky.moon.altitudeDeg
  const isMorning = light.minutes < 780
  const moonLift = moonAlt > 0 ? smoothstep(0, 35, moonAlt) * light.sky.moon.illuminatedFraction : 0

  // Vertical atmospheric gradient from zenith (y=0) to horizon (y=height/2) to ground nadir (y=height).
  const nightZenith = mixHex('#050814', '#0c152e', moonLift)
  const nightHorizon = mixHex('#101933', '#1c2b4f', moonLift)
  const twiZenith = mixHex('#121d3b', '#36588c', smoothstep(-10, 4, sunAlt))
  const twiHorizon = mixHex('#303966', isMorning ? '#df916a' : '#d66d50', smoothstep(-10, 1, sunAlt))
  const dayZenith = mixHex('#356fb8', '#2c6ec4', smoothstep(4, 30, sunAlt))
  const dayMid = mixHex('#72aee0', '#6ab2e8', smoothstep(4, 30, sunAlt))
  const dayHorizon = mixHex('#f0be96', '#b8dcf6', smoothstep(2, 20, sunAlt))

  const zenith =
    sunAlt < -2 ? mixHex(nightZenith, twiZenith, smoothstep(-14, -2, sunAlt)) : mixHex(twiZenith, dayZenith, smoothstep(-2, 12, sunAlt))
  const horizon =
    sunAlt < -2 ? mixHex(nightHorizon, twiHorizon, smoothstep(-14, -2, sunAlt)) : mixHex(twiHorizon, dayHorizon, smoothstep(-2, 12, sunAlt))
  const mid = sunAlt < 0 ? mixHex(zenith, horizon, 0.45) : mixHex(mixHex(zenith, horizon, 0.5), dayMid, smoothstep(0, 12, sunAlt))

  const grad = pen.createLinearGradient(0, 0, 0, height)
  grad.addColorStop(0, zenith)
  grad.addColorStop(0.34, mid)
  grad.addColorStop(0.495, horizon)
  grad.addColorStop(0.51, light.groundColour)
  grad.addColorStop(1, light.groundColour)
  pen.fillStyle = grad
  pen.fillRect(0, 0, width, height)

  const horizonY = height * 0.5

  // Directional sunrise/sunset glow centered on the Sun's true azimuth, wrapping smoothly across 0°/360°.
  const twilightGlow = smoothstep(-14, -1, sunAlt) * (1 - smoothstep(4, 22, sunAlt))
  if (twilightGlow > 0.01) {
    const sunX = (light.sky.sun.azimuthDeg / 360) * width
    const sunY = (0.5 - Math.max(-10, sunAlt) / 180) * height
    const glowColour = sunAlt < -3 ? '#d45a3a' : sunAlt < 2 ? '#ff8b47' : '#ffd080'
    for (const offset of [-width, 0, width]) {
      const cx = sunX + offset
      if (cx < -width * 0.4 || cx > width * 1.4) continue
      const g = pen.createRadialGradient(cx, Math.min(sunY, horizonY), 2, cx, Math.min(sunY, horizonY), width * 0.24)
      g.addColorStop(
        0,
        `${glowColour}${Math.round(twilightGlow * 210)
          .toString(16)
          .padStart(2, '0')}`,
      )
      g.addColorStop(
        0.45,
        `#ff7b4c${Math.round(twilightGlow * 95)
          .toString(16)
          .padStart(2, '0')}`,
      )
      g.addColorStop(1, 'rgba(255,120,76,0)')
      pen.fillStyle = g
      pen.fillRect(0, 0, width, horizonY + 8)
    }

    // Belt of Venus: soft rose-lavender anti-solar band opposite the rising/setting Sun.
    const antiX = (((light.sky.sun.azimuthDeg + 180) % 360) / 360) * width
    const beltStrength = smoothstep(-7, -1, sunAlt) * (1 - smoothstep(0, 6, sunAlt))
    if (beltStrength > 0.01) {
      for (const offset of [-width, 0, width]) {
        const cx = antiX + offset
        if (cx < -width * 0.4 || cx > width * 1.4) continue
        const bg = pen.createRadialGradient(cx, horizonY - 8, 4, cx, horizonY - 8, width * 0.22)
        bg.addColorStop(0, `rgba(182,126,158,${(beltStrength * 0.42).toFixed(3)})`)
        bg.addColorStop(1, 'rgba(182,126,158,0)')
        pen.fillStyle = bg
        pen.fillRect(0, 0, width, horizonY + 4)
      }
    }
  }

  // Soft moonlight scatter halo when the Moon is above the horizon in a dark/twilight sky.
  if (moonAlt > 0 && sunAlt < 2) {
    const moonScatter = smoothstep(2, -8, sunAlt) * light.sky.moon.illuminatedFraction * smoothstep(0, 15, moonAlt)
    if (moonScatter > 0.01) {
      const mx = (light.sky.moon.azimuthDeg / 360) * width
      const my = (0.5 - moonAlt / 180) * height
      for (const offset of [-width, 0, width]) {
        const cx = mx + offset
        if (cx < -width * 0.25 || cx > width * 1.25) continue
        const mg = pen.createRadialGradient(cx, my, 2, cx, my, width * 0.09)
        mg.addColorStop(0, `rgba(195,216,255,${(moonScatter * 0.45).toFixed(3)})`)
        mg.addColorStop(1, 'rgba(195,216,255,0)')
        pen.fillStyle = mg
        pen.fillRect(0, 0, width, horizonY + 4)
      }
    }
  }

  // Real catalog stars sized >= 1.2px so Kuwahara post-processing keeps them visible and bright stars bloom gently.
  for (const star of light.sky.stars) drawStar(pen, width, height, star)
}

function drawStar(pen: CanvasRenderingContext2D, width: number, height: number, star: VisibleStar) {
  const x = (star.azimuthDeg / 360) * width
  const y = (0.5 - star.altitudeDeg / 180) * height
  const r = Math.max(1.1, 2.7 - star.mag * 0.42)
  pen.save()
  if (star.mag < 1.2) {
    pen.globalAlpha = star.brightness * 0.35
    pen.fillStyle = star.colour
    pen.beginPath()
    pen.arc(x, y, r * 2.4, 0, Math.PI * 2)
    pen.fill()
  }
  pen.globalAlpha = star.brightness
  pen.fillStyle = star.colour
  pen.beginPath()
  pen.arc(x, y, r, 0, Math.PI * 2)
  pen.fill()
  pen.restore()
}

function drawSunDisc(pen: CanvasRenderingContext2D, size: number, light: DayLight) {
  const c = size * 0.5
  const alt = light.sky.sun.altitudeDeg
  const warm = 1 - smoothstep(0, 14, alt)
  const coreHex = mixHex('#fff8e6', '#ff9b4a', warm * 0.75)
  const haloHex = mixHex('#ffe8a3', '#ff6b2b', warm)
  const grad = pen.createRadialGradient(c, c, size * 0.08, c, c, size * 0.48)
  grad.addColorStop(0, coreHex)
  grad.addColorStop(0.28, `${coreHex}ee`)
  grad.addColorStop(0.55, `${haloHex}55`)
  grad.addColorStop(1, 'rgba(255,200,120,0)')
  pen.fillStyle = grad
  pen.fillRect(0, 0, size, size)
}

function drawMoonDisc(pen: CanvasRenderingContext2D, size: number, light: DayLight) {
  const { illuminatedFraction, brightLimbAngleRad, visibility } = light.sky.moon
  if (visibility <= 0.01) return
  const c = size * 0.5
  const r = size * 0.34
  const isDaytime = light.sky.sun.altitudeDeg > 2
  const darkAlpha = isDaytime ? 0 : 0.72 * visibility

  // Subtle glow behind the Moon at night.
  if (!isDaytime) {
    const glow = pen.createRadialGradient(c, c, r * 0.7, c, c, size * 0.49)
    glow.addColorStop(0, `rgba(210,226,255,${(visibility * 0.45).toFixed(3)})`)
    glow.addColorStop(1, 'rgba(210,226,255,0)')
    pen.fillStyle = glow
    pen.fillRect(0, 0, size, size)
  }

  pen.save()
  pen.translate(c, c)
  // Flip X so +X points screen-right on the left-handed lookAt(eye) billboard; canvas Y is inverted vs sky altitude.
  pen.scale(-1, 1)
  pen.rotate(-brightLimbAngleRad)
  pen.beginPath()
  pen.arc(0, 0, r, 0, Math.PI * 2)
  pen.clip()

  if (darkAlpha > 0.01) {
    pen.fillStyle = `rgba(24,34,58,${darkAlpha.toFixed(3)})`
    pen.fillRect(-r, -r, r * 2, r * 2)
  }

  const litColour = isDaytime ? `rgba(240,244,252,${(visibility * 0.85).toFixed(3)})` : `rgba(242,240,228,${visibility.toFixed(3)})`
  const rx = r * Math.abs(2 * illuminatedFraction - 1)
  pen.fillStyle = litColour
  pen.beginPath()
  pen.arc(0, 0, r, -Math.PI * 0.5, Math.PI * 0.5)
  pen.ellipse(0, 0, rx, r, 0, Math.PI * 0.5, illuminatedFraction >= 0.5 ? Math.PI * 1.5 : -Math.PI * 0.5, illuminatedFraction < 0.5)
  pen.closePath()
  pen.fill()

  // Subtle maria shading on the lit face so it reads unmistakably as the Moon.
  pen.globalCompositeOperation = 'source-atop'
  pen.fillStyle = `rgba(110,120,136,${(visibility * (isDaytime ? 0.14 : 0.22)).toFixed(3)})`
  for (const [mx, my, mr] of [
    [-0.2, -0.18, 0.24],
    [0.24, -0.1, 0.2],
    [0.14, 0.28, 0.22],
    [-0.18, 0.22, 0.14],
  ] as const) {
    pen.beginPath()
    pen.arc(mx * r, my * r, mr * r, 0, Math.PI * 2)
    pen.fill()
  }
  pen.restore()
}

export function createSkyRig(room: Pick<Room, 'skyDome' | 'board'>): SkyRig {
  let activeLight: DayLight | null = null
  let lastKey = ''
  let shown = true
  let sunShown = false
  let moonShown = false

  const dome: Board = room.skyDome(DOME_RADIUS, [512, 256], pen => {
    if (activeLight) drawSkyDome(pen, 512, 256, activeLight)
  })
  const sunBoard: Board = room.board([16, 16], [128, 128], pen => {
    if (activeLight) drawSunDisc(pen, 128, activeLight)
  })
  const moonBoard: Board = room.board([11, 11], [128, 128], pen => {
    if (activeLight) drawMoonDisc(pen, 128, activeLight)
  })

  const applyVisible = () => {
    dome.block.visible(shown)
    sunBoard.block.visible(shown && sunShown)
    moonBoard.block.visible(shown && moonShown)
  }

  return {
    update: (light, eye) => {
      activeLight = light
      const loc = light.sky.location
      const key = `${Math.round(light.minutes * 4)}:${loc.id}:${loc.dayOfYear}:${loc.latitudeDeg}:${loc.longitudeDeg}:${loc.utcOffsetHours}:${loc.lunarAgeDays}`
      if (key !== lastKey) {
        lastKey = key
        dome.redraw()
        sunBoard.redraw()
        moonBoard.redraw()
      }

      dome.block.place(eye[0], eye[1], eye[2])

      const [sx, sy, sz] = altAzToUnit(light.sky.sun.altitudeDeg, light.sky.sun.azimuthDeg)
      sunShown = light.sky.sun.altitudeDeg > -1.8
      sunBoard.block.place(eye[0] + sx * SUN_DIST, eye[1] + sy * SUN_DIST, eye[2] + sz * SUN_DIST)
      sunBoard.block.lookAt(eye[0], eye[1], eye[2])

      const [mx, my, mz] = altAzToUnit(light.sky.moon.altitudeDeg, light.sky.moon.azimuthDeg)
      moonShown = light.sky.moon.altitudeDeg > -1.5 && light.sky.moon.visibility > 0.02
      moonBoard.block.place(eye[0] + mx * MOON_DIST, eye[1] + my * MOON_DIST, eye[2] + mz * MOON_DIST)
      moonBoard.block.lookAt(eye[0], eye[1], eye[2])
      applyVisible()
    },
    setVisible: visible => {
      shown = visible
      applyVisible()
    },
  }
}
