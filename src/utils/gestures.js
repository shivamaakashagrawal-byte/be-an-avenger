export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const clamp = v => Math.max(0, Math.min(1, v));
const angle = (a, b, c) => {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return Math.acos(Math.max(-1, Math.min(1, d / (Math.hypot(...u) * Math.hypot(...v) || 1)))) * 180 / Math.PI;
};
export const defaultCal = { angle: 130, spread: 0.3 };

// Stable anatomical slots: 0 = player's left, 1 = player's right,
// 2/3 = the second player's left/right. If a label is missing or duplicated,
// use the mirrored preview position as a fallback instead of proximity drift.
export function assignHandSlots(found, width, handMode = 'two') {
  const slots = [null, null, null, null];
  const limit = handMode === 'four' ? 4 : 2;
  const pending = [];
  for (const hand of found) {
    const spatialSide = hand?.c?.x >= width / 2 ? 0 : 1;
    const preferred = hand?.side === 0 || hand?.side === 1 ? hand.side : spatialSide;
    if (!slots[preferred]) { slots[preferred] = hand; continue; }
    if (!slots[spatialSide]) { slots[spatialSide] = hand; continue; }
    if (limit === 4) {
      const extra = preferred === 0 ? 2 : 3;
      if (!slots[extra]) { slots[extra] = hand; continue; }
    }
    pending.push(hand);
  }
  for (const hand of pending) {
    const empty = slots.findIndex((slot, index) => index < limit && !slot);
    if (empty >= 0) slots[empty] = hand;
  }
  return slots;
}
const FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];

export function measure(p) {
  const palm = dist(p[0], p[9]) || 1e-3;
  const angles = FINGERS.map(([m, j, t]) => angle(p[m], p[j], p[t]));
  const spread = (dist(p[8], p[12]) + dist(p[12], p[16]) + dist(p[16], p[20])) / 3 / palm;
  return { palm, angles, spread };
}

// Calibration must not depend on Water already being recognised; otherwise it
// cannot help when Water is the gesture that needs calibration.
export function isCalibrationPalm(points) {
  if (!Array.isArray(points) || points.length < 21 || points.some(p => !Number.isFinite(p?.x) || !Number.isFinite(p?.y))) return false;
  const { palm, spread } = measure(points);
  const extended = FINGERS.map(([mcp, pip, tip]) => extensionScore(points, 0, mcp, pip, tip, palm, 112));
  const averageExtension = extended.reduce((sum, value) => sum + value, 0) / extended.length;
  const thumbReach = dist(points[4], points[9]) / palm;
  // Accept a naturally relaxed open hand but reject a folded little finger.
  return averageExtension >= 0.50 && extended[3] >= 0.10 && thumbReach >= 0.35 && spread >= 0.10;
}

function extensionScore(points, wrist, mcp, pip, tip, palm, angleFloor) {
  const bend = clamp((angle(points[mcp], points[pip], points[tip]) - angleFloor) / (180 - angleFloor));
  const radialReach = (dist(points[tip], points[wrist]) - dist(points[pip], points[wrist])) / palm;
  const reach = clamp((radialReach - 0.10) / 0.28);
  return Math.min(bend, reach);
}

export function classify(p, cal = defaultCal) {
  if (!Array.isArray(p) || p.length < 21 || p.some(q => !Number.isFinite(q?.x) || !Number.isFinite(q?.y))) return { gesture: null, confidence: 0 };
  const { palm, spread } = measure(p);
  const wrist = 0;
  const floor = Math.max(100, Math.min(145, (cal?.angle ?? defaultCal.angle) - 18));
  const ext = [
    extensionScore(p, wrist, 5, 6, 8, palm, floor),
    extensionScore(p, wrist, 9, 10, 12, palm, floor),
    extensionScore(p, wrist, 13, 14, 16, palm, floor),
    extensionScore(p, wrist, 17, 18, 20, palm, floor),
  ];
  const fold = ext.map(value => 1 - value);
  const thumbReach = dist(p[4], p[9]) / palm;
  const thumb = clamp((thumbReach - 0.48) / 0.48);
  const fingerSpread = clamp((spread - (cal?.spread ?? defaultCal.spread) * 0.45) * 4.2);
  // Score the open-palm family across the whole hand, allowing natural bend
  // and camera-angle variation without treating a folded little finger as Water.
  const meanExtension = ext.reduce((sum, value) => sum + value, 0) / ext.length;
  const waterScore = clamp(meanExtension * 0.58 + ext[3] * 0.18 + thumb * 0.14 + fingerSpread * 0.10);
  // Nature uses crossed index + middle fingers, with ring and little fingers folded.
  // A reversed fingertip order relative to the knuckles indicates the cross.
  const baseOrder = p[5].x - p[9].x;
  const tipOrder = p[8].x - p[12].x;
  const crossedOrder = baseOrder * tipOrder < 0 ? 1 : 0;
  const crossedTipProximity = clamp((0.86 - dist(p[8], p[12]) / palm) * 3.2);
  const crossedFingers = Math.min(crossedOrder, crossedTipProximity);
  const scores = {
    fire: Math.min(ext[0], ext[1], ext[2], fold[3], 1 - thumb * 0.7),
    water: waterScore,
    bolt: Math.min(ext[0], ext[1], fold[2], fold[3], clamp((spread - 0.14) * 5.5), 1 - crossedFingers),
    earth: Math.min(...fold),
    nature: Math.min(ext[0], ext[1], fold[2], fold[3], crossedFingers),
    ice: Math.min(ext[0], fold[1], fold[2], fold[3], 1 - thumb * 0.7),
  };
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [gesture, confidence] = ranked[0];
  const runnerUp = ranked[1]?.[1] ?? 0;
  const minConfidence = gesture === 'water' ? 0.52 : 0.58;
  const minMargin = gesture === 'water' ? 0.06 : 0.10;
  return confidence >= minConfidence && confidence - runnerUp >= minMargin
    ? { gesture, confidence }
    : { gesture: null, confidence: Math.min(confidence, minConfidence - 0.01) };
}

// A new sign must be clear and stable; ambiguous frames do not replace the current element.
export function stabilize(state, gesture, now) {
  if (gesture !== state.candidate) { state.candidate = gesture; state.since = now; }
  const changingToAnotherElement = !!gesture && !!state.active && gesture !== state.active;
  const holdTime = !gesture ? 340 : changingToAnotherElement ? 240 : 170;
  if (now - state.since >= holdTime) state.active = gesture;
  return state.active;
}

export function isPinching(p, was) {
  const palm = dist(p[0], p[9]) || 1e-3;
  const notFist = dist(p[8], p[0]) > dist(p[5], p[0]) * 1.15;
  return notFist && dist(p[4], p[8]) / palm < (was ? 0.54 : 0.38);
}


// Estimate throw direction from the whole pinch path using linear regression.
// This filters landmark jitter instead of trusting a noisy first/last-frame delta.
export function estimateThrowVector(path, fallbackX = 1, fallbackY = 0) {
  const samples = Array.isArray(path) ? path.filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y) && Number.isFinite(p?.t)).slice(-10) : [];
  let fallbackLength = Math.hypot(fallbackX, fallbackY);
  // A hand aimed exactly at the core can produce a zero vector; use a stable
  // upward launch in that rare case rather than a zero-velocity projectile.
  if (fallbackLength < 1e-4) { fallbackX = 0; fallbackY = -1; fallbackLength = 1; }
  const fallback = { x: fallbackX / fallbackLength, y: fallbackY / fallbackLength, speed: 0, usedFallback: true };
  if (samples.length < 4) return fallback;
  const displacement = Math.hypot(samples[samples.length - 1].x - samples[0].x, samples[samples.length - 1].y - samples[0].y);
  if (displacement < 22) return fallback;
  const t0 = samples[0].t;
  const meanT = samples.reduce((sum, p) => sum + (p.t - t0), 0) / samples.length;
  const meanX = samples.reduce((sum, p) => sum + p.x, 0) / samples.length;
  const meanY = samples.reduce((sum, p) => sum + p.y, 0) / samples.length;
  let variance = 0, covX = 0, covY = 0;
  for (const p of samples) {
    const dt = p.t - t0 - meanT;
    variance += dt * dt;
    covX += dt * (p.x - meanX);
    covY += dt * (p.y - meanY);
  }
  if (variance < 1) return fallback;
  const vx = covX / variance * 1000, vy = covY / variance * 1000;
  const speed = Math.hypot(vx, vy);
  // Ignore small, fast landmark fluctuations: only deliberate movement should
  // override the deterministic aim toward the Arena core.
  if (speed < 170) return fallback;
  return { x: vx / speed, y: vy / speed, speed, usedFallback: false };
}
