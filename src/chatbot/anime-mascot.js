/* ── Star Agent V2: 3D-Styled Live Mini Anime Companion + Browser SpeechSynthesis Voice ──
   Zero-dependency persistent-node SVG + CSS 3D mascot with:
   - Single-build SVG updated in-place (zero innerHTML churn / zero forced reflows)
   - Preserved .speaking mouth animation across overlapping reactions
   - Distinct walk / run / glide movement speeds + dropdown pointing & checkbox hop
   - Complete stop() and destroy() cleanup (timers, rAF, ripples, sparks, listeners)
   - Accessible role="status" aria-live bubble outside aria-hidden stage
   - Mute-by-default Speak/Mute browser TTS (priority preemption, debounce, STT pause) */

/** @typedef {'cute' | 'funny' | 'angry' | 'auto'} MascotMood */
/** @typedef {'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'} MascotCorner */
/** @typedef {'idle' | 'click' | 'hop' | 'point' | 'scroll' | 'zoom' | 'navigate' | 'select' | 'success' | 'error' | 'listening' | 'found' | 'working' | 'complete' | 'recovery' | 'approval' | 'cancelled' | 'typed'} MascotAction */
/** @typedef {{ x: number, y: number, width: number, height: number }} MascotRect */

export const MASCOT_CORNERS = Object.freeze(['bottom-right', 'bottom-left', 'top-right', 'top-left']);

export const SPEECH_PRIORITY = Object.freeze({
  decorative: 1,
  action: 2,
  recovery: 3,
  complete: 4,
  error: 5,
  approval: 6,
});

const MASCOT_W = 74;
const MASCOT_H = 84;
const EDGE_PAD = 18;
const SVG_NS = 'http://www.w3.org/2000/svg';

const MASCOT_CSS = `
.tdm-mascot-wrap {
  position: fixed; left: 0; top: 0; z-index: 2147483646;
  width: ${MASCOT_W}px; height: ${MASCOT_H}px; pointer-events: none;
  perspective: 420px; display: none; flex-direction: column; align-items: center;
  user-select: none; will-change: transform;
  transform: translate3d(calc(100vw - 92px), calc(100vh - 102px), 0);
  transition: transform 480ms cubic-bezier(0.22, 1, 0.36, 1);
}
.tdm-mascot-wrap.enabled { display: flex; }
.tdm-mascot-wrap.dragging { transition: none !important; }
.tdm-mascot-wrap.move-walk { transition: transform 420ms cubic-bezier(0.25, 0.9, 0.35, 1); }
.tdm-mascot-wrap.move-glide { transition: transform 520ms cubic-bezier(0.22, 1, 0.36, 1); }
.tdm-mascot-wrap.move-run { transition: transform 340ms cubic-bezier(0.2, 0.95, 0.3, 1.05); }
.tdm-mascot-stage {
  width: 64px; height: 68px; transform-style: preserve-3d;
  animation: tdmFloat 2.6s ease-in-out infinite;
  filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.35));
  pointer-events: none; touch-action: none;
}
.tdm-mascot-wrap.draggable .tdm-mascot-stage { pointer-events: auto; cursor: grab; }
.tdm-mascot-wrap.dragging .tdm-mascot-stage { cursor: grabbing; }
.tdm-mascot-stage.speaking { animation: tdmSpeakNod 420ms ease-in-out infinite; }
.tdm-mascot-stage.speaking .tdm-mascot-mouth {
  transform-box: fill-box; transform-origin: center;
  animation: tdmMouthTalk 190ms ease-in-out infinite alternate;
}
.tdm-mascot-eyes {
  transform-box: fill-box; transform-origin: center;
  animation: tdmBlink 4.8s ease-in-out infinite;
}
.tdm-mascot-pupils { transition: transform 90ms linear; }
.tdm-mascot-arm-l, .tdm-mascot-arm-r {
  transform-box: fill-box; transform-origin: center top;
}
.tdm-mascot-shadow {
  width: 34px; height: 7px; border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(15, 23, 42, 0.55), transparent 72%);
  animation: tdmShadow 2.6s ease-in-out infinite;
}
.tdm-mascot-bubble {
  position: absolute; top: -22px; left: 50%;
  padding: 2px 7px; border-radius: 999px;
  font: 700 10px/1.3 system-ui, sans-serif;
  background: rgba(15, 23, 42, 0.94); color: #e0f2fe;
  border: 1px solid rgba(56, 189, 248, 0.5);
  white-space: nowrap; opacity: 0; transform: translate(-50%, 4px) scale(0.9);
  transition: opacity 150ms ease, transform 150ms ease;
  pointer-events: none; max-width: 210px; overflow: hidden; text-overflow: ellipsis;
}
.tdm-mascot-bubble.show { opacity: 1; transform: translate(-50%, 0) scale(1); }
.tdm-mascot-wrap.mood-angry .tdm-mascot-bubble { color: #fecaca; border-color: rgba(248, 113, 113, 0.72); }
.tdm-mascot-wrap.mood-funny .tdm-mascot-bubble { color: #fde68a; border-color: rgba(251, 191, 36, 0.72); }

/* Target highlight ripple & action sparkle */
.tdm-mascot-ripple {
  position: fixed; left: 0; top: 0; z-index: 2147483645;
  pointer-events: none; border-radius: 10px;
  border: 2.5px solid #38bdf8;
  box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.28), 0 0 18px rgba(56, 189, 248, 0.45);
  opacity: 0; transform: scale(0.92);
  animation: tdmTargetRipple 850ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.tdm-mascot-ripple.mood-angry {
  border-color: #ef4444;
  box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.28), 0 0 18px rgba(239, 68, 68, 0.45);
}
.tdm-mascot-ripple.mood-funny {
  border-color: #f59e0b;
  box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.28), 0 0 18px rgba(245, 158, 11, 0.45);
}
.tdm-mascot-spark {
  position: fixed; left: 0; top: 0; z-index: 2147483646;
  width: 8px; height: 8px; border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle, #fff 0%, #38bdf8 55%, transparent 100%);
  animation: tdmSparkPop 620ms ease-out forwards;
}

/* Action keyframes (GPU transform/opacity only) */
.tdm-mascot-stage.act-click, .tdm-mascot-stage.act-found { animation: tdmHop 420ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.tdm-mascot-stage.act-hop { animation: tdmDoubleHop 520ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.tdm-mascot-stage.act-point .tdm-mascot-arm-r { animation: tdmArmPoint 520ms ease-in-out 2; }
.tdm-mascot-stage.act-click .tdm-mascot-arm-r, .tdm-mascot-stage.act-found .tdm-mascot-arm-r { animation: tdmArmTap 380ms ease-in-out 2; }
.tdm-mascot-stage.act-typed .tdm-mascot-arm-l, .tdm-mascot-stage.act-working .tdm-mascot-arm-l { animation: tdmArmType 240ms ease-in-out 3 alternate; }
.tdm-mascot-stage.act-typed .tdm-mascot-arm-r, .tdm-mascot-stage.act-working .tdm-mascot-arm-r { animation: tdmArmType 240ms ease-in-out 3 alternate-reverse; }
.tdm-mascot-stage.act-navigate .tdm-mascot-arm-r, .tdm-mascot-stage.act-complete .tdm-mascot-arm-r { animation: tdmArmWave 460ms ease-in-out 2; }
.tdm-mascot-stage.act-scroll { animation: tdmTiltGlide 520ms ease-out; }
.tdm-mascot-stage.act-zoom { animation: tdmSquishStretch 520ms cubic-bezier(0.22, 1, 0.36, 1); }
.tdm-mascot-stage.act-navigate { animation: tdmDashWave 580ms ease-in-out; }
.tdm-mascot-stage.act-select, .tdm-mascot-stage.act-typed, .tdm-mascot-stage.act-listening { animation: tdmSparkleNod 460ms ease-out; }
.tdm-mascot-stage.act-success, .tdm-mascot-stage.act-complete { animation: tdmHop 480ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.tdm-mascot-stage.act-error, .tdm-mascot-stage.act-approval { animation: tdmAngryShake 460ms ease-in-out; }
.tdm-mascot-stage.act-recovery, .tdm-mascot-stage.act-working { animation: tdmTiltGlide 500ms ease-out; }
.tdm-mascot-stage.act-cancelled { animation: tdmSparkleNod 320ms ease-out; }
.tdm-mascot-wrap.move-run .tdm-mascot-stage { animation: tdmRunLean 340ms ease-in-out; }

@keyframes tdmFloat {
  0%, 100% { transform: translateY(0) rotateY(-8deg) rotateX(4deg); }
  50% { transform: translateY(-7px) rotateY(8deg) rotateX(-3deg); }
}
@keyframes tdmBlink {
  0%, 92%, 100% { transform: scaleY(1); }
  95% { transform: scaleY(0.12); }
}
@keyframes tdmRunLean {
  0% { transform: rotateZ(0) scale(1, 1); }
  45% { transform: rotateZ(-14deg) scale(1.06, 0.94); }
  100% { transform: rotateZ(0) scale(1, 1); }
}
@keyframes tdmDoubleHop {
  0%, 100% { transform: translateY(0) scale(1, 1); }
  25% { transform: translateY(-16px) scale(0.94, 1.08); }
  50% { transform: translateY(0) scale(1.08, 0.92); }
  75% { transform: translateY(-10px) scale(0.96, 1.05); }
}
@keyframes tdmArmPoint {
  0%, 100% { transform: rotate(-18deg); }
  50% { transform: rotate(-92deg) translateX(2px); }
}
@keyframes tdmArmTap {
  0%, 100% { transform: rotate(0deg); }
  50% { transform: rotate(-42deg) translateY(2px); }
}
@keyframes tdmArmType {
  from { transform: translateY(-2px) rotate(-14deg); }
  to { transform: translateY(3px) rotate(12deg); }
}
@keyframes tdmArmWave {
  0%, 100% { transform: rotate(-20deg); }
  50% { transform: rotate(-72deg); }
}
@keyframes tdmSpeakNod {
  0%, 100% { transform: translateY(0) rotateX(2deg); }
  50% { transform: translateY(-3px) rotateX(-6deg); }
}
@keyframes tdmMouthTalk {
  from { transform: scaleY(0.55); }
  to { transform: scaleY(1.38); }
}
@keyframes tdmShadow {
  0%, 100% { transform: scaleX(1); opacity: 0.65; }
  50% { transform: scaleX(0.78); opacity: 0.35; }
}
@keyframes tdmHop {
  0% { transform: translateY(0) scale(1, 1); }
  25% { transform: translateY(4px) scale(1.12, 0.86); }
  55% { transform: translateY(-20px) rotateY(22deg) scale(0.92, 1.1); }
  100% { transform: translateY(0) rotateY(0) scale(1, 1); }
}
@keyframes tdmTiltGlide {
  0% { transform: rotateZ(0) rotateY(0); }
  35% { transform: rotateZ(-14deg) rotateY(-28deg) translateY(-6px); }
  70% { transform: rotateZ(12deg) rotateY(24deg) translateY(-3px); }
  100% { transform: rotateZ(0) rotateY(0); }
}
@keyframes tdmSquishStretch {
  0% { transform: scale(1, 1) rotateX(0); }
  30% { transform: scale(1.26, 0.72) rotateX(18deg); }
  65% { transform: scale(0.84, 1.24) rotateX(-12deg) translateY(-10px); }
  100% { transform: scale(1, 1) rotateX(0); }
}
@keyframes tdmDashWave {
  0% { transform: translateX(0) rotateZ(0); }
  35% { transform: translateX(18px) rotateY(-35deg) rotateZ(10deg); }
  65% { transform: translateX(-12px) rotateY(30deg) rotateZ(-8deg); }
  100% { transform: translateX(0) rotateZ(0); }
}
@keyframes tdmSparkleNod {
  0%, 100% { transform: rotateX(0) translateY(0); }
  35% { transform: rotateX(22deg) translateY(-5px) scale(1.06); }
  70% { transform: rotateX(-10deg) translateY(-2px); }
}
@keyframes tdmAngryShake {
  0%, 100% { transform: translateX(0) rotateZ(0); }
  15%, 45%, 75% { transform: translateX(-7px) rotateZ(-8deg) scale(1.06); }
  30%, 60%, 90% { transform: translateX(7px) rotateZ(8deg) scale(1.06); }
}
@keyframes tdmTargetRipple {
  0% { opacity: 0.95; transform: scale(0.94); }
  55% { opacity: 0.72; transform: scale(1.04); }
  100% { opacity: 0; transform: scale(1.14); }
}
@keyframes tdmSparkPop {
  0% { opacity: 1; transform: translate(0, 0) scale(1); }
  100% { opacity: 0; transform: translate(var(--dx, 14px), var(--dy, -16px)) scale(0.2); }
}
@media (prefers-reduced-motion: reduce) {
  .tdm-mascot-wrap { transition: none !important; }
  .tdm-mascot-stage, .tdm-mascot-shadow, .tdm-mascot-eyes, .tdm-mascot-arm-l, .tdm-mascot-arm-r,
  .tdm-mascot-stage.speaking .tdm-mascot-mouth, .tdm-mascot-ripple, .tdm-mascot-spark { animation: none !important; }
}
`;

/**
 * Clamp a floating mascot position strictly inside the viewport.
 * @param {number} x
 * @param {number} y
 * @param {number} [vw]
 * @param {number} [vh]
 */
export function clampMascotPosition(x, y, vw = 1280, vh = 720) {
  const maxX = Math.max(8, vw - MASCOT_W - 8);
  const maxY = Math.max(8, vh - MASCOT_H - 8);
  return {
    x: Math.round(Math.min(maxX, Math.max(8, x))),
    y: Math.round(Math.min(maxY, Math.max(8, y))),
  };
}

/**
 * Compute ideal mascot coordinates beside a target rect while keeping clear of the element.
 * @param {MascotRect} rect
 * @param {number} [vw]
 * @param {number} [vh]
 */
export function computeTargetSpot(rect, vw = 1280, vh = 720) {
  const r = rect || { x: vw - MASCOT_W - EDGE_PAD, y: vh - MASCOT_H - EDGE_PAD, width: 0, height: 0 };
  const rightCandidate = r.x + r.width + 10;
  const leftCandidate = r.x - MASCOT_W - 10;
  const aboveCandidate = r.y - MASCOT_H - 6;
  const belowCandidate = r.y + r.height + 10;
  let x = rightCandidate + MASCOT_W <= vw - 8 ? rightCandidate : (leftCandidate >= 8 ? leftCandidate : r.x + r.width / 2 - MASCOT_W / 2);
  let y = r.y + r.height / 2 - MASCOT_H / 2;
  if (x === r.x + r.width / 2 - MASCOT_W / 2) {
    y = aboveCandidate >= 8 ? aboveCandidate : belowCandidate;
  }
  return clampMascotPosition(x, y, vw, vh);
}

/**
 * Choose distinct movement class based on Euclidean distance in pixels.
 * @param {{ x: number, y: number }} from
 * @param {{ x: number, y: number }} to
 * @returns {'move-walk' | 'move-glide' | 'move-run'}
 */
export function classifyMoveMode(from, to) {
  const dx = (to?.x ?? 0) - (from?.x ?? 0);
  const dy = (to?.y ?? 0) - (from?.y ?? 0);
  const dist = Math.hypot(dx, dy);
  if (dist < 260) return 'move-walk';
  if (dist >= 620) return 'move-run';
  return 'move-glide';
}

/**
 * Normalize a corner preference string.
 * @param {any} raw
 * @returns {MascotCorner}
 */
export function normalizeMascotCorner(raw) {
  const s = String(raw || '').toLowerCase();
  return s === 'bottom-left' || s === 'top-right' || s === 'top-left' ? s : 'bottom-right';
}

/**
 * Compute pixel position for a corner preset.
 * @param {MascotCorner} corner
 * @param {number} [vw]
 * @param {number} [vh]
 */
export function cornerToPosition(corner, vw = 1280, vh = 720) {
  const isLeft = corner === 'bottom-left' || corner === 'top-left';
  const isTop = corner === 'top-left' || corner === 'top-right';
  const x = isLeft ? EDGE_PAD : vw - MASCOT_W - EDGE_PAD;
  const y = isTop ? EDGE_PAD : vh - MASCOT_H - EDGE_PAD;
  return clampMascotPosition(x, y, vw, vh);
}

/**
 * Check whether two viewport rects overlap.
 * @param {MascotRect} a
 * @param {MascotRect} b
 */
export function rectsOverlap(a, b) {
  if (!a || !b || b.width <= 0 || b.height <= 0) return false;
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/**
 * Compute mood-specific colors & SVG path data without rebuilding DOM trees.
 * @param {'cute' | 'funny' | 'angry'} mood
 */
function moodVisuals(mood) {
  const accent = mood === 'angry' ? '#ef4444' : mood === 'funny' ? '#f59e0b' : '#38bdf8';
  const cheek = mood === 'angry' ? '#f87171' : '#fb7185';
  const brows = mood === 'angry'
    ? '<path d="M20 27 L29 31 M44 27 L35 31" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round"/>'
    : mood === 'funny'
    ? '<path d="M20 26 Q25 22 29 27 M35 28 Q40 23 44 27" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>'
    : '';
  const eyes = mood === 'funny'
    ? '<circle cx="24.5" cy="34" r="5" fill="#0f172a"/><circle cx="39.5" cy="34" r="3.8" fill="#0f172a"/>'
    : '<ellipse cx="24.5" cy="34" rx="3.8" ry="4.4" fill="#0f172a"/><ellipse cx="39.5" cy="34" rx="3.8" ry="4.4" fill="#0f172a"/>';
  const pupils = mood === 'funny'
    ? '<circle cx="26" cy="32.5" r="1.8" fill="#fff"/><circle cx="40.5" cy="32.8" r="1.3" fill="#fff"/>'
    : '<circle cx="25.8" cy="32.3" r="1.5" fill="#fff"/><circle cx="40.8" cy="32.3" r="1.5" fill="#fff"/>';
  const mouth = mood === 'angry'
    ? '<path class="tdm-mascot-mouth" d="M26 44 Q32 39 38 44" fill="none" stroke="#0f172a" stroke-width="2.3" stroke-linecap="round"/>'
    : mood === 'funny'
    ? '<g class="tdm-mascot-mouth"><ellipse cx="32" cy="43" rx="4.5" ry="5" fill="#0f172a"/><ellipse cx="32" cy="45.2" rx="2.6" ry="1.8" fill="#fb7185"/></g>'
    : '<path class="tdm-mascot-mouth" d="M27 42 Q32 47 37 42" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>';
  const puff = mood === 'angry'
    ? '<path d="M51 14 L54 10 L55 15 L60 15 L56 18 L59 22 L54 20 L51 23 L51 19 L47 17 Z" fill="#ef4444" opacity="0.92"/>'
    : mood === 'funny'
    ? '<circle cx="52" cy="14" r="2.2" fill="#facc15"/><circle cx="11" cy="16" r="1.8" fill="#38bdf8"/>'
    : '<circle cx="51" cy="15" r="2" fill="#7dd3fc" opacity="0.9"/>';
  return { accent, cheek, brows, eyes, pupils, mouth, puff };
}

/**
 * Build layered 3D-shaded chibi anime mascot SVG markup for a mood.
 * @param {'cute' | 'funny' | 'angry'} mood
 * @returns {string}
 */
export function buildMascotSvg(mood = 'cute') {
  const v = moodVisuals(mood);
  return `<svg viewBox="0 0 64 68" width="64" height="68" aria-hidden="true">
    <defs>
      <radialGradient id="tdmHead3d" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="55%" stop-color="#e2e8f0"/>
        <stop offset="100%" stop-color="#94a3b8"/>
      </radialGradient>
      <linearGradient id="tdmBody3d" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop data-role="accent-stop" offset="0%" stop-color="${v.accent}"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <line data-role="antenna-line" x1="32" y1="15" x2="32" y2="7" stroke="${v.accent}" stroke-width="2.5" stroke-linecap="round"/>
    <circle data-role="antenna-dot" cx="32" cy="5.5" r="3.4" fill="${v.accent}"/>
    <ellipse class="tdm-mascot-arm-l" cx="13" cy="56" rx="4.2" ry="6.2" fill="url(#tdmBody3d)"/>
    <ellipse class="tdm-mascot-arm-r" cx="51" cy="56" rx="4.2" ry="6.2" fill="url(#tdmBody3d)"/>
    <ellipse cx="10.5" cy="34" rx="4.5" ry="8" fill="url(#tdmBody3d)"/>
    <ellipse cx="53.5" cy="34" rx="4.5" ry="8" fill="url(#tdmBody3d)"/>
    <ellipse cx="32" cy="58" rx="14" ry="8.5" fill="url(#tdmBody3d)"/>
    <ellipse cx="32" cy="34" rx="21" ry="18.5" fill="url(#tdmHead3d)" stroke="rgba(15,23,42,0.22)" stroke-width="1"/>
    <ellipse cx="25" cy="21" rx="8" ry="3.2" fill="#ffffff" opacity="0.65"/>
    <ellipse data-role="cheek-l" cx="18.5" cy="40" rx="4" ry="2.2" fill="${v.cheek}" opacity="0.48"/>
    <ellipse data-role="cheek-r" cx="45.5" cy="40" rx="4" ry="2.2" fill="${v.cheek}" opacity="0.48"/>
    <g data-role="brows">${v.brows}</g>
    <g class="tdm-mascot-eyes">
      <g data-role="eye-shapes">${v.eyes}</g>
      <g class="tdm-mascot-pupils" data-role="pupils">${v.pupils}</g>
    </g>
    <g data-role="mouth">${v.mouth}</g>
    <g data-role="puff">${v.puff}</g>
  </svg>`;
}

/** @type {Record<MascotAction, { mood: 'cute' | 'funny' | 'angry', text: string, say: string, priority: number, speakByDefault: boolean }>} */
export const ACTION_REACTIONS = {
  idle:      { mood: 'cute',  text: 'Ready!',                      say: '',                            priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  click:     { mood: 'cute',  text: 'Boop!',                       say: 'Boop!',                       priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  hop:       { mood: 'cute',  text: 'Checked!',                    say: 'Done!',                       priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  point:     { mood: 'cute',  text: 'Over here!',                  say: 'Found it!',                   priority: SPEECH_PRIORITY.action,     speakByDefault: false },
  scroll:    { mood: 'cute',  text: 'Weeee~',                      say: '',                            priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  zoom:      { mood: 'funny', text: 'WHOA!',                       say: 'Whoa!',                       priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  navigate:  { mood: 'funny', text: 'On my way!',                  say: 'On my way!',                  priority: SPEECH_PRIORITY.action,     speakByDefault: false },
  select:    { mood: 'cute',  text: 'Ooh shiny!',                  say: '',                            priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  typed:     { mood: 'cute',  text: 'Text entered.',               say: 'Text entered.',               priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  listening: { mood: 'cute',  text: "I'm listening.",              say: "I'm listening.",              priority: SPEECH_PRIORITY.action,     speakByDefault: false },
  found:     { mood: 'cute',  text: 'Found it!',                   say: 'Found it!',                   priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  working:   { mood: 'cute',  text: 'Working on it.',              say: 'Working on it.',              priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  success:   { mood: 'cute',  text: 'Done!',                       say: 'Done!',                       priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  complete:  { mood: 'cute',  text: 'All done!',                   say: 'All done!',                   priority: SPEECH_PRIORITY.complete,   speakByDefault: true },
  recovery:  { mood: 'funny', text: 'Let me try another way.',     say: 'Let me try another way.',     priority: SPEECH_PRIORITY.recovery,   speakByDefault: true },
  error:     { mood: 'angry', text: 'Oops, something went wrong.', say: 'Oops, something went wrong.', priority: SPEECH_PRIORITY.error,      speakByDefault: true },
  approval:  { mood: 'angry', text: 'Please confirm.',             say: 'Please confirm.',             priority: SPEECH_PRIORITY.approval,   speakByDefault: true },
  cancelled: { mood: 'cute',  text: 'Stopped.',                    say: 'Stopped.',                    priority: SPEECH_PRIORITY.action,     speakByDefault: true },
};

/**
 * Clamp mascot voice settings to safe bounds (Mute default, Volume 0-100, Rate 0.75-1.5).
 * @param {any} raw
 */
export function normalizeMascotVoiceConfig(raw = {}) {
  const volNum = Number(raw?.volume ?? 60);
  const rateNum = Number(raw?.rate ?? 1.0);
  return {
    speak: Boolean(raw?.speak),
    volume: Number.isFinite(volNum) ? Math.min(100, Math.max(0, Math.round(volNum))) : 60,
    rate: Number.isFinite(rateNum) ? Math.min(1.5, Math.max(0.75, Math.round(rateNum * 100) / 100)) : 1.0,
    voiceName: String(raw?.voiceName || '').trim(),
  };
}

/**
 * Create a live animated mascot controller with single-build SVG updates,
 * preserved .speaking state, stop()/destroy() cleanup, walk/run/glide movement,
 * dropdown pointing, highlight ripples, eye tracking, auto-dodge, corner drag,
 * accessible status bubble, and optional browser SpeechSynthesis voice.
 * @param {ShadowRoot} shadowRoot
 */
export function createAnimeMascot(shadowRoot) {
  const style = document.createElement('style');
  style.textContent = MASCOT_CSS;
  shadowRoot.appendChild(style);

  const wrap = document.createElement('div');
  wrap.className = 'tdm-mascot-wrap mood-cute';

  // Accessible status bubble lives OUTSIDE aria-hidden stage so screen readers announce it
  const bubble = document.createElement('div');
  bubble.className = 'tdm-mascot-bubble';
  bubble.setAttribute('role', 'status');
  bubble.setAttribute('aria-live', 'polite');
  bubble.setAttribute('aria-atomic', 'true');

  const stage = document.createElement('div');
  stage.className = 'tdm-mascot-stage';
  stage.setAttribute('aria-hidden', 'true');
  stage.innerHTML = buildMascotSvg('cute');

  const shadowEl = document.createElement('div');
  shadowEl.className = 'tdm-mascot-shadow';
  shadowEl.setAttribute('aria-hidden', 'true');

  wrap.appendChild(bubble);
  wrap.appendChild(stage);
  wrap.appendChild(shadowEl);
  shadowRoot.appendChild(wrap);

  // Cache persistent SVG node refs once (never rebuild full SVG per reaction)
  const qRole = (/** @type {string} */ role) => stage.querySelector?.(`[data-role="${role}"]`) || null;
  const svgRefs = {
    accentStop: qRole('accent-stop'),
    antennaLine: qRole('antenna-line'),
    antennaDot: qRole('antenna-dot'),
    cheekL: qRole('cheek-l'),
    cheekR: qRole('cheek-r'),
    brows: qRole('brows'),
    eyeShapes: qRole('eye-shapes'),
    pupils: qRole('pupils'),
    mouth: qRole('mouth'),
    puff: qRole('puff'),
  };

  /** @type {'cute' | 'funny' | 'angry'} */
  let renderedMood = 'cute';
  let enabled = false;
  let destroyed = false;
  let movementEnabled = true;
  let draggable = false;
  let pausedForInput = false;
  /** @type {MascotMood} */
  let preferredMood = 'auto';
  /** @type {MascotCorner} */
  let homeCorner = 'bottom-right';
  /** @type {MascotRect | null} */
  let avoidRect = null;
  let currentPos = { x: 1180, y: 618 };
  let activeActClass = '';
  let activeMoveClass = '';
  let voiceCfg = normalizeMascotVoiceConfig({});
  let currentSpeechPriority = 0;
  let speechGen = 0;
  let lastSpokenAt = 0;
  let lastSpokenText = '';
  /** @type {any} */
  let hideTimer = null;
  /** @type {any} */
  let actTimer = null;
  /** @type {any} */
  let returnHomeTimer = null;
  /** @type {number | null} */
  let restartRaf = null;
  /** @type {Set<any>} */
  const effectTimers = new Set();
  /** @type {Set<any>} */
  const activeEffects = new Set();
  /** @type {((corner: MascotCorner) => void) | null} */
  let onCornerChangeCb = null;

  const getViewport = () => ({
    vw: typeof window !== 'undefined' && Number.isFinite(window.innerWidth) && window.innerWidth > 0 ? window.innerWidth : 1280,
    vh: typeof window !== 'undefined' && Number.isFinite(window.innerHeight) && window.innerHeight > 0 ? window.innerHeight : 720,
  });

  /**
   * Update only the SVG nodes/attributes that change when mood switches.
   * Preserves .speaking class and pupil transforms!
   * @param {'cute' | 'funny' | 'angry'} mood
   */
  function applyMood(mood) {
    if (mood === renderedMood) return;
    renderedMood = mood;
    wrap.classList.remove('mood-cute', 'mood-funny', 'mood-angry');
    wrap.classList.add(`mood-${mood}`);
    const v = moodVisuals(mood);
    if (svgRefs.accentStop) svgRefs.accentStop.setAttribute?.('stop-color', v.accent);
    if (svgRefs.antennaLine) svgRefs.antennaLine.setAttribute?.('stroke', v.accent);
    if (svgRefs.antennaDot) svgRefs.antennaDot.setAttribute?.('fill', v.accent);
    if (svgRefs.cheekL) svgRefs.cheekL.setAttribute?.('fill', v.cheek);
    if (svgRefs.cheekR) svgRefs.cheekR.setAttribute?.('fill', v.cheek);
    if (svgRefs.brows) svgRefs.brows.innerHTML = v.brows;
    if (svgRefs.eyeShapes) svgRefs.eyeShapes.innerHTML = v.eyes;
    if (svgRefs.pupils) svgRefs.pupils.innerHTML = v.pupils;
    if (svgRefs.mouth) svgRefs.mouth.innerHTML = v.mouth;
    if (svgRefs.puff) svgRefs.puff.innerHTML = v.puff;
    // Reference SVG_NS to silence unused hint & support future dynamic creation
    void SVG_NS;
  }

  /** @param {number} x @param {number} y @param {boolean} [withMoveClass] */
  function applyPos(x, y, withMoveClass = true) {
    const { vw, vh } = getViewport();
    const next = clampMascotPosition(x, y, vw, vh);
    if (withMoveClass) {
      const nextMove = classifyMoveMode(currentPos, next);
      if (activeMoveClass && activeMoveClass !== nextMove) wrap.classList.remove(activeMoveClass);
      activeMoveClass = nextMove;
      wrap.classList.add(nextMove);
    }
    currentPos = next;
    if (wrap.style) wrap.style.transform = `translate3d(${currentPos.x}px, ${currentPos.y}px, 0)`;
  }

  function resolveHomeCorner() {
    const { vw, vh } = getViewport();
    const candidates = [homeCorner, ...MASCOT_CORNERS.filter((c) => c !== homeCorner)];
    for (const c of candidates) {
      const p = cornerToPosition(/** @type {MascotCorner} */ (c), vw, vh);
      if (!avoidRect || !rectsOverlap({ x: p.x, y: p.y, width: MASCOT_W, height: MASCOT_H }, avoidRect)) {
        return p;
      }
    }
    return cornerToPosition(homeCorner, vw, vh);
  }

  function moveHome() {
    if (destroyed) return;
    const p = resolveHomeCorner();
    applyPos(p.x, p.y);
  }

  function clearEffects() {
    for (const t of effectTimers) clearTimeout(t);
    effectTimers.clear();
    for (const el of activeEffects) {
      try { el.remove?.(); } catch (_) {}
    }
    activeEffects.clear();
  }

  const hasSynth = () =>
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance === 'function';

  function cancelSpeech() {
    speechGen += 1;
    currentSpeechPriority = 0;
    stage.classList.remove('speaking');
    if (hasSynth()) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  /**
   * Immediately cancel active movement, pending timers, speech, ripples, sparks, and queued animations.
   */
  function stop() {
    clearTimeout(actTimer); actTimer = null;
    clearTimeout(hideTimer); hideTimer = null;
    clearTimeout(returnHomeTimer); returnHomeTimer = null;
    if (restartRaf != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(restartRaf);
    }
    restartRaf = null;
    if (activeActClass) {
      stage.classList.remove(activeActClass);
      activeActClass = '';
    }
    if (activeMoveClass) {
      wrap.classList.remove(activeMoveClass);
      activeMoveClass = '';
    }
    bubble.classList.remove('show');
    clearEffects();
    cancelSpeech();
  }

  const onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.hidden) cancelSpeech();
  };
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  /* Optional corner drag (only on character stage so wrapper stays click-through) */
  /** @type {{ startX: number, startY: number, origX: number, origY: number } | null} */
  let dragState = null;
  const onPointerDown = (/** @type {any} */ ev) => {
    if (destroyed || !draggable || !enabled) return;
    ev.preventDefault?.();
    clearTimeout(returnHomeTimer); returnHomeTimer = null;
    dragState = { startX: ev.clientX, startY: ev.clientY, origX: currentPos.x, origY: currentPos.y };
    wrap.classList.add('dragging');
    try { stage.setPointerCapture?.(ev.pointerId); } catch (_) {}
  };
  const onPointerMove = (/** @type {any} */ ev) => {
    if (!dragState || destroyed) return;
    applyPos(dragState.origX + (ev.clientX - dragState.startX), dragState.origY + (ev.clientY - dragState.startY), false);
  };
  const endDrag = () => {
    if (!dragState) return;
    dragState = null;
    wrap.classList.remove('dragging');
    const { vw, vh } = getViewport();
    const left = currentPos.x + MASCOT_W / 2 < vw / 2;
    const top = currentPos.y + MASCOT_H / 2 < vh / 2;
    /** @type {MascotCorner} */
    const nextCorner = top ? (left ? 'top-left' : 'top-right') : (left ? 'bottom-left' : 'bottom-right');
    homeCorner = nextCorner;
    moveHome();
    onCornerChangeCb?.(nextCorner);
  };
  if (typeof stage.addEventListener === 'function') {
    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
  }

  /**
   * Fully destroy overlay, timers, speech, and registered DOM listeners.
   */
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    enabled = false;
    stop();
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof stage.removeEventListener === 'function') {
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerup', endDrag);
      stage.removeEventListener('pointercancel', endDrag);
    }
    onCornerChangeCb = null;
    try { wrap.remove?.(); } catch (_) {}
    try { style.remove?.(); } catch (_) {}
  }

  /** @param {boolean} on */
  function setEnabled(on) {
    if (destroyed) return;
    enabled = Boolean(on);
    wrap.classList.toggle('enabled', enabled);
    if (enabled) moveHome();
    else stop();
  }

  /** @param {boolean} on */
  function setMovementEnabled(on) {
    if (destroyed) return;
    movementEnabled = Boolean(on);
    if (!movementEnabled) {
      clearTimeout(returnHomeTimer); returnHomeTimer = null;
      moveHome();
    }
  }

  /** @param {boolean} on */
  function setDraggable(on) {
    if (destroyed) return;
    draggable = Boolean(on);
    wrap.classList.toggle('draggable', draggable);
  }

  /** @param {MascotCorner | string} corner */
  function setCorner(corner) {
    if (destroyed) return;
    homeCorner = normalizeMascotCorner(corner);
    moveHome();
  }

  /** @param {((corner: MascotCorner) => void) | null} cb */
  function onCornerChange(cb) {
    onCornerChangeCb = typeof cb === 'function' ? cb : null;
  }

  /** @param {MascotRect | null} rect */
  function setAvoidRect(rect) {
    if (destroyed) return;
    avoidRect = rect && rect.width > 0 && rect.height > 0 ? { ...rect } : null;
    if (enabled && !dragState) moveHome();
  }

  /** @param {MascotMood} mood */
  function setMood(mood) {
    if (destroyed) return;
    preferredMood = mood === 'cute' || mood === 'funny' || mood === 'angry' ? mood : 'auto';
    applyMood(preferredMood === 'auto' ? 'cute' : preferredMood);
  }

  /** @param {any} nextCfg */
  function setVoiceConfig(nextCfg) {
    voiceCfg = normalizeMascotVoiceConfig({ ...voiceCfg, ...(nextCfg || {}) });
    if (!voiceCfg.speak) cancelSpeech();
  }

  /** @param {boolean} paused */
  function setPausedForInput(paused) {
    pausedForInput = Boolean(paused);
    if (pausedForInput) cancelSpeech();
  }

  /**
   * Shift pupils slightly toward a viewport coordinate (eye tracking).
   * @param {number} x
   * @param {number} y
   */
  function trackPoint(x, y) {
    if (!enabled || destroyed) return;
    const pupils = /** @type {any} */ (svgRefs.pupils || stage.querySelector?.('.tdm-mascot-pupils'));
    if (!pupils?.style) return;
    const cx = currentPos.x + MASCOT_W / 2;
    const cy = currentPos.y + MASCOT_H / 2;
    const dx = Math.max(-2.2, Math.min(2.2, (x - cx) / 110));
    const dy = Math.max(-1.6, Math.min(1.6, (y - cy) / 110));
    pupils.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
  }

  /**
   * Spawn a pulsing highlight ring and tiny sparkle particles on a target rect.
   * All created nodes & timers are tracked so stop()/destroy() clean them immediately.
   * @param {MascotRect} rect
   * @param {'cute' | 'funny' | 'angry'} mood
   */
  function showTargetEffects(rect, mood) {
    if (destroyed || !rect || rect.width <= 0 || rect.height <= 0 || typeof document === 'undefined') return;
    const ripple = document.createElement('div');
    ripple.className = `tdm-mascot-ripple mood-${mood}`;
    if (ripple.style) {
      ripple.style.left = `${Math.round(rect.x - 4)}px`;
      ripple.style.top = `${Math.round(rect.y - 4)}px`;
      ripple.style.width = `${Math.round(rect.width + 8)}px`;
      ripple.style.height = `${Math.round(rect.height + 8)}px`;
    }
    shadowRoot.appendChild(ripple);
    activeEffects.add(ripple);
    const rt = setTimeout(() => {
      effectTimers.delete(rt);
      activeEffects.delete(ripple);
      try { ripple.remove?.(); } catch (_) {}
    }, 900);
    effectTimers.add(rt);

    const cx = Math.round(rect.x + rect.width / 2);
    const cy = Math.round(rect.y + rect.height / 2);
    const dirs = [[-18, -16], [18, -14], [14, 16]];
    for (const [dx, dy] of dirs) {
      const sp = document.createElement('div');
      sp.className = 'tdm-mascot-spark';
      if (sp.style) {
        sp.style.left = `${cx}px`;
        sp.style.top = `${cy}px`;
        sp.style.setProperty?.('--dx', `${dx}px`);
        sp.style.setProperty?.('--dy', `${dy}px`);
      }
      shadowRoot.appendChild(sp);
      activeEffects.add(sp);
      const st = setTimeout(() => {
        effectTimers.delete(st);
        activeEffects.delete(sp);
        try { sp.remove?.(); } catch (_) {}
      }, 660);
      effectTimers.add(st);
    }
  }

  /**
   * Speak short non-sensitive feedback with priority preemption, anti-overlap, and mouth sync.
   * @param {string} text
   * @param {number} [priority]
   */
  function speak(text, priority = SPEECH_PRIORITY.action) {
    const clean = String(text || '').trim().slice(0, 80);
    if (destroyed || !clean || !enabled || !voiceCfg.speak || pausedForInput || !hasSynth()) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;

    const now = Date.now();
    if (clean === lastSpokenText && now - lastSpokenAt < 700) return false;
    if (window.speechSynthesis.speaking && priority < currentSpeechPriority) return false;

    const needCancel = Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending);
    if (needCancel) {
      cancelSpeech();
    } else {
      speechGen += 1;
      currentSpeechPriority = 0;
      stage.classList.remove('speaking');
    }
    const gen = speechGen;
    lastSpokenText = clean;
    lastSpokenAt = now;
    currentSpeechPriority = priority;

    try {
      const utt = new window.SpeechSynthesisUtterance(clean);
      utt.volume = voiceCfg.volume / 100;
      utt.rate = voiceCfg.rate;
      if (voiceCfg.voiceName) {
        const voices = window.speechSynthesis.getVoices() || [];
        const match = voices.find((v) => v.name === voiceCfg.voiceName || v.voiceURI === voiceCfg.voiceName);
        if (match) utt.voice = match;
      }
      utt.onstart = () => {
        if (gen !== speechGen || destroyed) return;
        if (voiceCfg.speak && enabled && !pausedForInput) stage.classList.add('speaking');
      };
      const done = () => {
        if (gen !== speechGen) return;
        currentSpeechPriority = 0;
        stage.classList.remove('speaking');
      };
      utt.onend = done;
      utt.onerror = done;
      window.speechSynthesis.speak(utt);
      return true;
    } catch (_) {
      if (gen === speechGen) {
        currentSpeechPriority = 0;
        stage.classList.remove('speaking');
      }
      return false;
    }
  }

  /**
   * Play a reaction animation WITHOUT rebuilding SVG or stripping .speaking or forcing offsetWidth.
   * @param {MascotAction} action
   * @param {string} [customText]
   * @param {{ speak?: boolean, decorative?: boolean }} [opts]
   */
  function react(action, customText = '', opts = {}) {
    if (!enabled || destroyed) return;
    const preset = ACTION_REACTIONS[action] || ACTION_REACTIONS.click;
    const mood = preferredMood === 'auto' ? preset.mood : preferredMood;
    applyMood(mood);

    const nextActClass = `act-${action}`;
    if (activeActClass && activeActClass !== nextActClass) {
      stage.classList.remove(activeActClass);
    }
    if (activeActClass === nextActClass) {
      stage.classList.remove(nextActClass);
      if (restartRaf != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(restartRaf);
      if (typeof requestAnimationFrame === 'function') {
        restartRaf = requestAnimationFrame(() => {
          restartRaf = null;
          if (!destroyed && enabled) stage.classList.add(nextActClass);
        });
      } else {
        stage.classList.add(nextActClass);
      }
    } else {
      stage.classList.add(nextActClass);
    }
    activeActClass = nextActClass;

    const label = customText || preset.text;
    bubble.textContent = label;
    bubble.classList.add('show');
    clearTimeout(actTimer);
    clearTimeout(hideTimer);
    actTimer = setTimeout(() => {
      stage.classList.remove(nextActClass);
      if (activeActClass === nextActClass) activeActClass = '';
    }, 580);
    hideTimer = setTimeout(() => { bubble.classList.remove('show'); }, 1400);

    const isDecorative = Boolean(opts.decorative);
    const shouldSpeak = isDecorative ? false : (opts.speak !== undefined ? opts.speak : preset.speakByDefault);
    if (shouldSpeak && preset.say) {
      speak(preset.say, preset.priority);
    }
  }

  /**
   * Move beside a target element rect, spawn highlight ripple + sparkles, react, and return home.
   * @param {MascotRect | null | undefined} rect
   * @param {MascotAction} [action]
   * @param {string} [customText]
   * @param {{ speak?: boolean, holdMs?: number, decorative?: boolean }} [opts]
   */
  function moveToRect(rect, action = 'click', customText = '', opts = {}) {
    if (!enabled || destroyed) return;
    const preset = ACTION_REACTIONS[action] || ACTION_REACTIONS.click;
    const mood = preferredMood === 'auto' ? preset.mood : preferredMood;
    if (rect && rect.width > 0 && rect.height > 0) {
      showTargetEffects(rect, mood);
      trackPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      if (movementEnabled) {
        const { vw, vh } = getViewport();
        const spot = computeTargetSpot(rect, vw, vh);
        applyPos(spot.x, spot.y, true);
        clearTimeout(returnHomeTimer);
        const holdMs = Number.isFinite(opts.holdMs) ? Math.max(400, Number(opts.holdMs)) : 2200;
        returnHomeTimer = setTimeout(() => {
          if (enabled && !destroyed && !dragState) moveHome();
        }, holdMs);
      }
    }
    react(action, customText, opts);
  }

  return {
    setEnabled,
    setMovementEnabled,
    setDraggable,
    setCorner,
    onCornerChange,
    setAvoidRect,
    setMood,
    setVoiceConfig,
    setPausedForInput,
    trackPoint,
    moveHome,
    moveToRect,
    speak,
    cancelSpeech,
    stop,
    destroy,
    react,
    isEnabled: () => enabled && !destroyed,
    isDestroyed: () => destroyed,
    isMovementEnabled: () => movementEnabled,
    isSpeakingEnabled: () => voiceCfg.speak,
    getCorner: () => homeCorner,
    getPosition: () => ({ ...currentPos }),
    getVoiceConfig: () => ({ ...voiceCfg }),
    getActiveEffectsCount: () => activeEffects.size,
  };
}
