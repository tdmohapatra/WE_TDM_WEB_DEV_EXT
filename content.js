(() => {
  // src/chatbot/anime-mascot.js
  var MASCOT_CORNERS = Object.freeze(["bottom-right", "bottom-left", "top-right", "top-left"]);
  var SPEECH_PRIORITY = Object.freeze({
    decorative: 1,
    action: 2,
    recovery: 3,
    complete: 4,
    error: 5,
    approval: 6
  });
  var MASCOT_W = 74;
  var MASCOT_H = 84;
  var EDGE_PAD = 18;
  var SVG_NS = "http://www.w3.org/2000/svg";
  var MASCOT_CSS = `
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
  function clampMascotPosition(x, y, vw = 1280, vh = 720) {
    const maxX = Math.max(8, vw - MASCOT_W - 8);
    const maxY = Math.max(8, vh - MASCOT_H - 8);
    return {
      x: Math.round(Math.min(maxX, Math.max(8, x))),
      y: Math.round(Math.min(maxY, Math.max(8, y)))
    };
  }
  function computeTargetSpot(rect, vw = 1280, vh = 720) {
    const r = rect || { x: vw - MASCOT_W - EDGE_PAD, y: vh - MASCOT_H - EDGE_PAD, width: 0, height: 0 };
    const rightCandidate = r.x + r.width + 10;
    const leftCandidate = r.x - MASCOT_W - 10;
    const aboveCandidate = r.y - MASCOT_H - 6;
    const belowCandidate = r.y + r.height + 10;
    let x = rightCandidate + MASCOT_W <= vw - 8 ? rightCandidate : leftCandidate >= 8 ? leftCandidate : r.x + r.width / 2 - MASCOT_W / 2;
    let y = r.y + r.height / 2 - MASCOT_H / 2;
    if (x === r.x + r.width / 2 - MASCOT_W / 2) {
      y = aboveCandidate >= 8 ? aboveCandidate : belowCandidate;
    }
    return clampMascotPosition(x, y, vw, vh);
  }
  function classifyMoveMode(from, to) {
    const dx = (to?.x ?? 0) - (from?.x ?? 0);
    const dy = (to?.y ?? 0) - (from?.y ?? 0);
    const dist = Math.hypot(dx, dy);
    if (dist < 260) return "move-walk";
    if (dist >= 620) return "move-run";
    return "move-glide";
  }
  function normalizeMascotCorner(raw) {
    const s = String(raw || "").toLowerCase();
    return s === "bottom-left" || s === "top-right" || s === "top-left" ? s : "bottom-right";
  }
  function cornerToPosition(corner, vw = 1280, vh = 720) {
    const isLeft = corner === "bottom-left" || corner === "top-left";
    const isTop = corner === "top-left" || corner === "top-right";
    const x = isLeft ? EDGE_PAD : vw - MASCOT_W - EDGE_PAD;
    const y = isTop ? EDGE_PAD : vh - MASCOT_H - EDGE_PAD;
    return clampMascotPosition(x, y, vw, vh);
  }
  function rectsOverlap(a, b) {
    if (!a || !b || b.width <= 0 || b.height <= 0) return false;
    return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  }
  function moodVisuals(mood) {
    const accent = mood === "angry" ? "#ef4444" : mood === "funny" ? "#f59e0b" : "#38bdf8";
    const cheek = mood === "angry" ? "#f87171" : "#fb7185";
    const brows = mood === "angry" ? '<path d="M20 27 L29 31 M44 27 L35 31" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round"/>' : mood === "funny" ? '<path d="M20 26 Q25 22 29 27 M35 28 Q40 23 44 27" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>' : "";
    const eyes = mood === "funny" ? '<circle cx="24.5" cy="34" r="5" fill="#0f172a"/><circle cx="39.5" cy="34" r="3.8" fill="#0f172a"/>' : '<ellipse cx="24.5" cy="34" rx="3.8" ry="4.4" fill="#0f172a"/><ellipse cx="39.5" cy="34" rx="3.8" ry="4.4" fill="#0f172a"/>';
    const pupils = mood === "funny" ? '<circle cx="26" cy="32.5" r="1.8" fill="#fff"/><circle cx="40.5" cy="32.8" r="1.3" fill="#fff"/>' : '<circle cx="25.8" cy="32.3" r="1.5" fill="#fff"/><circle cx="40.8" cy="32.3" r="1.5" fill="#fff"/>';
    const mouth = mood === "angry" ? '<path class="tdm-mascot-mouth" d="M26 44 Q32 39 38 44" fill="none" stroke="#0f172a" stroke-width="2.3" stroke-linecap="round"/>' : mood === "funny" ? '<g class="tdm-mascot-mouth"><ellipse cx="32" cy="43" rx="4.5" ry="5" fill="#0f172a"/><ellipse cx="32" cy="45.2" rx="2.6" ry="1.8" fill="#fb7185"/></g>' : '<path class="tdm-mascot-mouth" d="M27 42 Q32 47 37 42" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>';
    const puff = mood === "angry" ? '<path d="M51 14 L54 10 L55 15 L60 15 L56 18 L59 22 L54 20 L51 23 L51 19 L47 17 Z" fill="#ef4444" opacity="0.92"/>' : mood === "funny" ? '<circle cx="52" cy="14" r="2.2" fill="#facc15"/><circle cx="11" cy="16" r="1.8" fill="#38bdf8"/>' : '<circle cx="51" cy="15" r="2" fill="#7dd3fc" opacity="0.9"/>';
    return { accent, cheek, brows, eyes, pupils, mouth, puff };
  }
  function buildMascotSvg(mood = "cute") {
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
  var ACTION_REACTIONS = {
    idle: { mood: "cute", text: "Ready!", say: "", priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
    click: { mood: "cute", text: "Boop!", say: "Boop!", priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
    hop: { mood: "cute", text: "Checked!", say: "Done!", priority: SPEECH_PRIORITY.action, speakByDefault: true },
    point: { mood: "cute", text: "Over here!", say: "Found it!", priority: SPEECH_PRIORITY.action, speakByDefault: false },
    scroll: { mood: "cute", text: "Weeee~", say: "", priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
    zoom: { mood: "funny", text: "WHOA!", say: "Whoa!", priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
    navigate: { mood: "funny", text: "On my way!", say: "On my way!", priority: SPEECH_PRIORITY.action, speakByDefault: false },
    select: { mood: "cute", text: "Ooh shiny!", say: "", priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
    typed: { mood: "cute", text: "Text entered.", say: "Text entered.", priority: SPEECH_PRIORITY.action, speakByDefault: true },
    listening: { mood: "cute", text: "I'm listening.", say: "I'm listening.", priority: SPEECH_PRIORITY.action, speakByDefault: false },
    found: { mood: "cute", text: "Found it!", say: "Found it!", priority: SPEECH_PRIORITY.action, speakByDefault: true },
    working: { mood: "cute", text: "Working on it.", say: "Working on it.", priority: SPEECH_PRIORITY.action, speakByDefault: true },
    success: { mood: "cute", text: "Done!", say: "Done!", priority: SPEECH_PRIORITY.action, speakByDefault: true },
    complete: { mood: "cute", text: "All done!", say: "All done!", priority: SPEECH_PRIORITY.complete, speakByDefault: true },
    recovery: { mood: "funny", text: "Let me try another way.", say: "Let me try another way.", priority: SPEECH_PRIORITY.recovery, speakByDefault: true },
    error: { mood: "angry", text: "Oops, something went wrong.", say: "Oops, something went wrong.", priority: SPEECH_PRIORITY.error, speakByDefault: true },
    approval: { mood: "angry", text: "Please confirm.", say: "Please confirm.", priority: SPEECH_PRIORITY.approval, speakByDefault: true },
    cancelled: { mood: "cute", text: "Stopped.", say: "Stopped.", priority: SPEECH_PRIORITY.action, speakByDefault: true }
  };
  function normalizeMascotVoiceConfig(raw = {}) {
    const volNum = Number(raw?.volume ?? 60);
    const rateNum = Number(raw?.rate ?? 1);
    return {
      speak: Boolean(raw?.speak),
      volume: Number.isFinite(volNum) ? Math.min(100, Math.max(0, Math.round(volNum))) : 60,
      rate: Number.isFinite(rateNum) ? Math.min(1.5, Math.max(0.75, Math.round(rateNum * 100) / 100)) : 1,
      voiceName: String(raw?.voiceName || "").trim()
    };
  }
  function createAnimeMascot(shadowRoot) {
    const style = document.createElement("style");
    style.textContent = MASCOT_CSS;
    shadowRoot.appendChild(style);
    const wrap = document.createElement("div");
    wrap.className = "tdm-mascot-wrap mood-cute";
    const bubble = document.createElement("div");
    bubble.className = "tdm-mascot-bubble";
    bubble.setAttribute("role", "status");
    bubble.setAttribute("aria-live", "polite");
    bubble.setAttribute("aria-atomic", "true");
    const stage = document.createElement("div");
    stage.className = "tdm-mascot-stage";
    stage.setAttribute("aria-hidden", "true");
    stage.innerHTML = buildMascotSvg("cute");
    const shadowEl = document.createElement("div");
    shadowEl.className = "tdm-mascot-shadow";
    shadowEl.setAttribute("aria-hidden", "true");
    wrap.appendChild(bubble);
    wrap.appendChild(stage);
    wrap.appendChild(shadowEl);
    shadowRoot.appendChild(wrap);
    const qRole = (role) => stage.querySelector?.(`[data-role="${role}"]`) || null;
    const svgRefs = {
      accentStop: qRole("accent-stop"),
      antennaLine: qRole("antenna-line"),
      antennaDot: qRole("antenna-dot"),
      cheekL: qRole("cheek-l"),
      cheekR: qRole("cheek-r"),
      brows: qRole("brows"),
      eyeShapes: qRole("eye-shapes"),
      pupils: qRole("pupils"),
      mouth: qRole("mouth"),
      puff: qRole("puff")
    };
    let renderedMood = "cute";
    let enabled = false;
    let destroyed = false;
    let movementEnabled = true;
    let draggable = false;
    let pausedForInput = false;
    let preferredMood = "auto";
    let homeCorner = "bottom-right";
    let avoidRect = null;
    let currentPos = { x: 1180, y: 618 };
    let activeActClass = "";
    let activeMoveClass = "";
    let voiceCfg = normalizeMascotVoiceConfig({});
    let currentSpeechPriority = 0;
    let speechGen = 0;
    let lastSpokenAt = 0;
    let lastSpokenText = "";
    let hideTimer = null;
    let actTimer = null;
    let returnHomeTimer = null;
    let restartRaf = null;
    const effectTimers = /* @__PURE__ */ new Set();
    const activeEffects = /* @__PURE__ */ new Set();
    let onCornerChangeCb = null;
    const getViewport = () => ({
      vw: typeof window !== "undefined" && Number.isFinite(window.innerWidth) && window.innerWidth > 0 ? window.innerWidth : 1280,
      vh: typeof window !== "undefined" && Number.isFinite(window.innerHeight) && window.innerHeight > 0 ? window.innerHeight : 720
    });
    function applyMood(mood) {
      if (mood === renderedMood) return;
      renderedMood = mood;
      wrap.classList.remove("mood-cute", "mood-funny", "mood-angry");
      wrap.classList.add(`mood-${mood}`);
      const v = moodVisuals(mood);
      if (svgRefs.accentStop) svgRefs.accentStop.setAttribute?.("stop-color", v.accent);
      if (svgRefs.antennaLine) svgRefs.antennaLine.setAttribute?.("stroke", v.accent);
      if (svgRefs.antennaDot) svgRefs.antennaDot.setAttribute?.("fill", v.accent);
      if (svgRefs.cheekL) svgRefs.cheekL.setAttribute?.("fill", v.cheek);
      if (svgRefs.cheekR) svgRefs.cheekR.setAttribute?.("fill", v.cheek);
      if (svgRefs.brows) svgRefs.brows.innerHTML = v.brows;
      if (svgRefs.eyeShapes) svgRefs.eyeShapes.innerHTML = v.eyes;
      if (svgRefs.pupils) svgRefs.pupils.innerHTML = v.pupils;
      if (svgRefs.mouth) svgRefs.mouth.innerHTML = v.mouth;
      if (svgRefs.puff) svgRefs.puff.innerHTML = v.puff;
      void SVG_NS;
    }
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
        const p = cornerToPosition(
          /** @type {MascotCorner} */
          c,
          vw,
          vh
        );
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
        try {
          el.remove?.();
        } catch (_) {
        }
      }
      activeEffects.clear();
    }
    const hasSynth = () => typeof window !== "undefined" && typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance === "function";
    function cancelSpeech() {
      speechGen += 1;
      currentSpeechPriority = 0;
      stage.classList.remove("speaking");
      if (hasSynth()) {
        try {
          window.speechSynthesis.cancel();
        } catch (_) {
        }
      }
    }
    function stop() {
      clearTimeout(actTimer);
      actTimer = null;
      clearTimeout(hideTimer);
      hideTimer = null;
      clearTimeout(returnHomeTimer);
      returnHomeTimer = null;
      if (restartRaf != null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(restartRaf);
      }
      restartRaf = null;
      if (activeActClass) {
        stage.classList.remove(activeActClass);
        activeActClass = "";
      }
      if (activeMoveClass) {
        wrap.classList.remove(activeMoveClass);
        activeMoveClass = "";
      }
      bubble.classList.remove("show");
      clearEffects();
      cancelSpeech();
    }
    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && document.hidden) cancelSpeech();
    };
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", onVisibilityChange);
    }
    let dragState = null;
    const onPointerDown = (ev) => {
      if (destroyed || !draggable || !enabled) return;
      ev.preventDefault?.();
      clearTimeout(returnHomeTimer);
      returnHomeTimer = null;
      dragState = { startX: ev.clientX, startY: ev.clientY, origX: currentPos.x, origY: currentPos.y };
      wrap.classList.add("dragging");
      try {
        stage.setPointerCapture?.(ev.pointerId);
      } catch (_) {
      }
    };
    const onPointerMove = (ev) => {
      if (!dragState || destroyed) return;
      applyPos(dragState.origX + (ev.clientX - dragState.startX), dragState.origY + (ev.clientY - dragState.startY), false);
    };
    const endDrag = () => {
      if (!dragState) return;
      dragState = null;
      wrap.classList.remove("dragging");
      const { vw, vh } = getViewport();
      const left = currentPos.x + MASCOT_W / 2 < vw / 2;
      const top = currentPos.y + MASCOT_H / 2 < vh / 2;
      const nextCorner = top ? left ? "top-left" : "top-right" : left ? "bottom-left" : "bottom-right";
      homeCorner = nextCorner;
      moveHome();
      onCornerChangeCb?.(nextCorner);
    };
    if (typeof stage.addEventListener === "function") {
      stage.addEventListener("pointerdown", onPointerDown);
      stage.addEventListener("pointermove", onPointerMove);
      stage.addEventListener("pointerup", endDrag);
      stage.addEventListener("pointercancel", endDrag);
    }
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      enabled = false;
      stop();
      if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      if (typeof stage.removeEventListener === "function") {
        stage.removeEventListener("pointerdown", onPointerDown);
        stage.removeEventListener("pointermove", onPointerMove);
        stage.removeEventListener("pointerup", endDrag);
        stage.removeEventListener("pointercancel", endDrag);
      }
      onCornerChangeCb = null;
      try {
        wrap.remove?.();
      } catch (_) {
      }
      try {
        style.remove?.();
      } catch (_) {
      }
    }
    function setEnabled(on) {
      if (destroyed) return;
      enabled = Boolean(on);
      wrap.classList.toggle("enabled", enabled);
      if (enabled) moveHome();
      else stop();
    }
    function setMovementEnabled(on) {
      if (destroyed) return;
      movementEnabled = Boolean(on);
      if (!movementEnabled) {
        clearTimeout(returnHomeTimer);
        returnHomeTimer = null;
        moveHome();
      }
    }
    function setDraggable(on) {
      if (destroyed) return;
      draggable = Boolean(on);
      wrap.classList.toggle("draggable", draggable);
    }
    function setCorner(corner) {
      if (destroyed) return;
      homeCorner = normalizeMascotCorner(corner);
      moveHome();
    }
    function onCornerChange(cb) {
      onCornerChangeCb = typeof cb === "function" ? cb : null;
    }
    function setAvoidRect(rect) {
      if (destroyed) return;
      avoidRect = rect && rect.width > 0 && rect.height > 0 ? { ...rect } : null;
      if (enabled && !dragState) moveHome();
    }
    function setMood(mood) {
      if (destroyed) return;
      preferredMood = mood === "cute" || mood === "funny" || mood === "angry" ? mood : "auto";
      applyMood(preferredMood === "auto" ? "cute" : preferredMood);
    }
    function setVoiceConfig(nextCfg) {
      voiceCfg = normalizeMascotVoiceConfig({ ...voiceCfg, ...nextCfg || {} });
      if (!voiceCfg.speak) cancelSpeech();
    }
    function setPausedForInput(paused) {
      pausedForInput = Boolean(paused);
      if (pausedForInput) cancelSpeech();
    }
    function trackPoint(x, y) {
      if (!enabled || destroyed) return;
      const pupils = (
        /** @type {any} */
        svgRefs.pupils || stage.querySelector?.(".tdm-mascot-pupils")
      );
      if (!pupils?.style) return;
      const cx = currentPos.x + MASCOT_W / 2;
      const cy = currentPos.y + MASCOT_H / 2;
      const dx = Math.max(-2.2, Math.min(2.2, (x - cx) / 110));
      const dy = Math.max(-1.6, Math.min(1.6, (y - cy) / 110));
      pupils.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
    }
    function showTargetEffects(rect, mood) {
      if (destroyed || !rect || rect.width <= 0 || rect.height <= 0 || typeof document === "undefined") return;
      const ripple = document.createElement("div");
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
        try {
          ripple.remove?.();
        } catch (_) {
        }
      }, 900);
      effectTimers.add(rt);
      const cx = Math.round(rect.x + rect.width / 2);
      const cy = Math.round(rect.y + rect.height / 2);
      const dirs = [[-18, -16], [18, -14], [14, 16]];
      for (const [dx, dy] of dirs) {
        const sp = document.createElement("div");
        sp.className = "tdm-mascot-spark";
        if (sp.style) {
          sp.style.left = `${cx}px`;
          sp.style.top = `${cy}px`;
          sp.style.setProperty?.("--dx", `${dx}px`);
          sp.style.setProperty?.("--dy", `${dy}px`);
        }
        shadowRoot.appendChild(sp);
        activeEffects.add(sp);
        const st = setTimeout(() => {
          effectTimers.delete(st);
          activeEffects.delete(sp);
          try {
            sp.remove?.();
          } catch (_) {
          }
        }, 660);
        effectTimers.add(st);
      }
    }
    function speak(text, priority = SPEECH_PRIORITY.action) {
      const clean = String(text || "").trim().slice(0, 80);
      if (destroyed || !clean || !enabled || !voiceCfg.speak || pausedForInput || !hasSynth()) return false;
      if (typeof document !== "undefined" && document.hidden) return false;
      const now = Date.now();
      if (clean === lastSpokenText && now - lastSpokenAt < 700) return false;
      if (window.speechSynthesis.speaking && priority < currentSpeechPriority) return false;
      const needCancel = Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending);
      if (needCancel) {
        cancelSpeech();
      } else {
        speechGen += 1;
        currentSpeechPriority = 0;
        stage.classList.remove("speaking");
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
          if (voiceCfg.speak && enabled && !pausedForInput) stage.classList.add("speaking");
        };
        const done = () => {
          if (gen !== speechGen) return;
          currentSpeechPriority = 0;
          stage.classList.remove("speaking");
        };
        utt.onend = done;
        utt.onerror = done;
        window.speechSynthesis.speak(utt);
        return true;
      } catch (_) {
        if (gen === speechGen) {
          currentSpeechPriority = 0;
          stage.classList.remove("speaking");
        }
        return false;
      }
    }
    function react(action, customText = "", opts = {}) {
      if (!enabled || destroyed) return;
      const preset = ACTION_REACTIONS[action] || ACTION_REACTIONS.click;
      const mood = preferredMood === "auto" ? preset.mood : preferredMood;
      applyMood(mood);
      const nextActClass = `act-${action}`;
      if (activeActClass && activeActClass !== nextActClass) {
        stage.classList.remove(activeActClass);
      }
      if (activeActClass === nextActClass) {
        stage.classList.remove(nextActClass);
        if (restartRaf != null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(restartRaf);
        if (typeof requestAnimationFrame === "function") {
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
      bubble.classList.add("show");
      clearTimeout(actTimer);
      clearTimeout(hideTimer);
      actTimer = setTimeout(() => {
        stage.classList.remove(nextActClass);
        if (activeActClass === nextActClass) activeActClass = "";
      }, 580);
      hideTimer = setTimeout(() => {
        bubble.classList.remove("show");
      }, 1400);
      const isDecorative = Boolean(opts.decorative);
      const shouldSpeak = isDecorative ? false : opts.speak !== void 0 ? opts.speak : preset.speakByDefault;
      if (shouldSpeak && preset.say) {
        speak(preset.say, preset.priority);
      }
    }
    function moveToRect(rect, action = "click", customText = "", opts = {}) {
      if (!enabled || destroyed) return;
      const preset = ACTION_REACTIONS[action] || ACTION_REACTIONS.click;
      const mood = preferredMood === "auto" ? preset.mood : preferredMood;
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
      getActiveEffectsCount: () => activeEffects.size
    };
  }

  // src/agent/mascot-events.js
  var MASCOT_EVENT_TYPES = Object.freeze([
    "action:target-found",
    "action:started",
    "action:verified",
    "action:failed",
    "action:cancelled",
    "task:completed",
    "task:failed"
  ]);
  function buildMascotEvent(event, fields = {}) {
    const safeRect = fields.rect && Number.isFinite(fields.rect.x) && Number.isFinite(fields.rect.y) && Number.isFinite(fields.rect.width) && Number.isFinite(fields.rect.height) && fields.rect.width > 0 && fields.rect.height > 0 ? {
      x: Math.round(fields.rect.x),
      y: Math.round(fields.rect.y),
      width: Math.round(fields.rect.width),
      height: Math.round(fields.rect.height)
    } : null;
    return {
      event,
      taskId: String(fields.taskId || ""),
      stepId: String(fields.stepId || ""),
      action: String(fields.action || ""),
      frameId: Number.isInteger(fields.frameId) ? Number(fields.frameId) : 0,
      rect: safeRect,
      verified: Boolean(fields.verified),
      label: String(fields.label || "").trim().slice(0, 60),
      decorative: Boolean(fields.decorative),
      speak: fields.speak !== void 0 ? Boolean(fields.speak) : void 0
    };
  }
  function mapEventToMascotAction(payload) {
    const actLower = String(payload.action || "").toLowerCase();
    const isDropdown = /select|combo|listbox|dropdown/.test(actLower);
    const isFill = /fill|type|input|typed/.test(actLower);
    const isCheck = /check|toggle|radio/.test(actLower);
    const isNav = /nav|tab|url|switch/.test(actLower);
    switch (payload.event) {
      case "action:target-found":
        return {
          mascotAction: isDropdown ? "point" : "found",
          text: payload.label || (isDropdown ? "Found dropdown" : "Found it!"),
          speak: payload.decorative ? false : payload.speak
        };
      case "action:started":
        return {
          mascotAction: isDropdown ? "point" : isFill ? "working" : isCheck ? "hop" : isNav ? "navigate" : "click",
          text: payload.label || "",
          speak: payload.decorative ? false : payload.speak
        };
      case "action:verified":
        if (!payload.verified) {
          return {
            mascotAction: "error",
            text: payload.label || "Not verified.",
            speak: payload.decorative ? false : payload.speak
          };
        }
        return {
          mascotAction: isDropdown ? "point" : isFill ? "typed" : isCheck ? "hop" : "success",
          text: payload.label || (isFill ? "Text entered." : "Done!"),
          speak: payload.decorative ? false : payload.speak
        };
      case "action:failed":
        return {
          mascotAction: "error",
          text: payload.label || "Oops, something went wrong.",
          speak: payload.decorative ? false : payload.speak
        };
      case "action:cancelled":
        return {
          mascotAction: "cancelled",
          text: payload.label || "Stopped.",
          speak: payload.decorative ? false : payload.speak
        };
      case "task:completed":
        if (!payload.verified) {
          return {
            mascotAction: "idle",
            text: payload.label || "Finished (unverified).",
            speak: false
          };
        }
        return {
          mascotAction: "complete",
          text: payload.label || "All done!",
          speak: payload.decorative ? false : payload.speak
        };
      case "task:failed":
        return {
          mascotAction: "error",
          text: payload.label || "Task failed.",
          speak: payload.decorative ? false : payload.speak
        };
      default:
        return { mascotAction: "idle", text: payload.label || "", speak: false };
    }
  }
  function createMascotEventController(opts) {
    const cancelledTasks = /* @__PURE__ */ new Set();
    function emit(eventType, fields = {}) {
      if (opts.isEnabled && !opts.isEnabled()) return false;
      const mascot = opts.getMascot?.();
      if (!mascot || !mascot.isEnabled?.()) return false;
      const payload = buildMascotEvent(eventType, fields);
      if (payload.taskId && cancelledTasks.has(payload.taskId) && payload.event !== "action:cancelled") {
        return false;
      }
      if (payload.event === "action:cancelled") {
        if (payload.taskId) cancelledTasks.add(payload.taskId);
        mascot.stop?.();
        const mappedCancel = mapEventToMascotAction(payload);
        mascot.react?.(mappedCancel.mascotAction, mappedCancel.text, {
          speak: mappedCancel.speak,
          decorative: payload.decorative
        });
        return true;
      }
      const mapped = mapEventToMascotAction(payload);
      const reactOpts = {
        speak: mapped.speak,
        decorative: payload.decorative
      };
      if (payload.rect) {
        mascot.moveToRect?.(payload.rect, mapped.mascotAction, mapped.text, reactOpts);
      } else {
        mascot.react?.(mapped.mascotAction, mapped.text, reactOpts);
      }
      return true;
    }
    function cancelTask(taskId = "") {
      if (taskId) {
        cancelledTasks.add(taskId);
        if (cancelledTasks.size > 40) {
          const first = cancelledTasks.values().next().value;
          if (first) cancelledTasks.delete(first);
        }
      }
      return emit("action:cancelled", { taskId, label: "Stopped.", speak: false });
    }
    function resetTask(taskId) {
      if (taskId) cancelledTasks.delete(taskId);
    }
    function clear() {
      cancelledTasks.clear();
    }
    return { emit, cancelTask, resetTask, clear };
  }

  // src/content.js
  (() => {
    if (window.__tdmContentScript) return;
    window.__tdmContentScript = true;
    const pageOrigin = window.location.origin;
    const isTopFrame = window === window.top;
    const frameUrlOf = () => location.origin + location.pathname;
    const tick = (ms) => new Promise((r) => setTimeout(r, ms));
    function cssEscape(s) {
      try {
        return CSS.escape(s);
      } catch (_) {
        return String(s).replace(/([^\w-])/g, "\\$1");
      }
    }
    const escAttrVal = (v) => String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    function isDynamicId(id) {
      if (!id) return true;
      return /^\d/.test(id) || /^(ember|react|mui|radix|headlessui|yui_|ext-|cdk-|mat-|ngb-|:|__)/i.test(id) || /\d{3,}/.test(id) || /^[a-f0-9-]{16,}$/i.test(id) || id.length > 48;
    }
    function stableClasses(el) {
      return [...el.classList || []].filter((c) => c && c.length < 40 && !/^(active|hover|focus|focused|selected|open|opened|show|shown|visible|hidden|disabled|checked|expanded|collapsed|loading|ng-|css-|sc-|jsx-|svelte-|is-|has-|js-|_)/.test(c) && !/\d{3,}/.test(c) && !/__[A-Za-z0-9]{4,}$/.test(c) && !/^[a-z]{1,3}-?[a-z0-9]{6,}$/i.test(c)).slice(0, 2);
    }
    const rootOf = (el) => {
      const r = el.getRootNode ? el.getRootNode() : document;
      return r && r.nodeType === 11 && r.host ? r : document;
    };
    function shadowChain(el) {
      const hosts = [];
      let r = el.getRootNode();
      while (r && r.nodeType === 11 && r.host) {
        hosts.unshift(r.host);
        r = r.host.getRootNode();
      }
      return hosts;
    }
    function cssPath(el, root) {
      const parts = [];
      let node = el;
      const uniq = (sel) => {
        try {
          return root.querySelectorAll(sel).length === 1;
        } catch (_) {
          return false;
        }
      };
      while (node && node.nodeType === 1 && node !== root && node.tagName !== "HTML") {
        let part = node.tagName.toLowerCase();
        if (node.id && !isDynamicId(node.id) && uniq("#" + cssEscape(node.id))) {
          parts.unshift("#" + cssEscape(node.id));
          break;
        }
        const cls = stableClasses(node);
        if (cls.length) part += "." + cls.map(cssEscape).join(".");
        const pn = node.parentNode;
        const siblings = pn && pn.children ? [...pn.children].filter((c) => c.tagName === node.tagName) : [];
        if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
        parts.unshift(part);
        const cand = parts.join(" > ");
        if (uniq(cand)) return cand;
        node = node.parentElement;
      }
      return parts.join(" > ");
    }
    function xpathOf(el, root) {
      root = root || rootOf(el);
      const segs = [];
      let node = el;
      while (node && node.nodeType === 1 && node !== root) {
        if (node.id && !isDynamicId(node.id) && root === document) {
          segs.unshift(`//*[@id="${node.id}"]`);
          break;
        }
        let i = 1;
        let sib = node.previousElementSibling;
        while (sib) {
          if (sib.tagName === node.tagName) i++;
          sib = sib.previousElementSibling;
        }
        segs.unshift(`${node.tagName.toLowerCase()}[${i}]`);
        node = node.parentElement;
      }
      if (segs[0]?.startsWith("//")) return segs.join("/");
      return (root === document ? "/" : "./") + segs.join("/");
    }
    const normText = (el) => (el && (el.innerText != null ? el.innerText : el.textContent) || "").replace(/\s+/g, " ").trim();
    function labelTextOf(el) {
      try {
        if (el.labels && el.labels.length) return normText(el.labels[0]).slice(0, 80);
        const lb = el.getAttribute("aria-labelledby");
        if (lb) {
          const t = lb.split(/\s+/).map((id) => normText(document.getElementById(id))).filter(Boolean).join(" ");
          if (t) return t.slice(0, 80);
        }
      } catch (_) {
      }
      return "";
    }
    function buildLocators(el) {
      const root = rootOf(el);
      const tag = el.tagName.toLowerCase();
      const L = [];
      const uniq = (sel) => {
        try {
          return root.querySelectorAll(sel).length === 1;
        } catch (_) {
          return false;
        }
      };
      const attr = (a) => el.getAttribute(a);
      for (const a of ["data-testid", "data-test", "data-cy", "data-qa", "data-test-id", "data-automation-id", "data-tid"]) {
        const v = attr(a);
        if (v) {
          const s = `[${a}="${escAttrVal(v)}"]`;
          if (uniq(s)) L.push({ k: "testid", v: s });
        }
      }
      if (el.id && !isDynamicId(el.id) && uniq("#" + cssEscape(el.id))) L.push({ k: "id", v: "#" + cssEscape(el.id) });
      const name = attr("name");
      if (name) {
        const s = `${tag}[name="${escAttrVal(name)}"]`;
        if (uniq(s)) L.push({ k: "name", v: s });
        else {
          const f = el.form || el.closest("form");
          const fs = f ? f.id && !isDynamicId(f.id) ? "#" + cssEscape(f.id) : f.getAttribute("name") ? `form[name="${escAttrVal(f.getAttribute("name"))}"]` : null : null;
          if (fs && uniq(fs + " " + s)) L.push({ k: "name", v: fs + " " + s });
        }
      }
      const aria = attr("aria-label");
      if (aria) {
        const s = `${tag}[aria-label="${escAttrVal(aria)}"]`;
        if (uniq(s)) L.push({ k: "aria", v: s });
      }
      const ph = attr("placeholder");
      if (ph) {
        const s = `${tag}[placeholder="${escAttrVal(ph)}"]`;
        if (uniq(s)) L.push({ k: "placeholder", v: s });
      }
      const title = attr("title");
      if (title && title.length < 80) {
        const s = `${tag}[title="${escAttrVal(title)}"]`;
        if (uniq(s)) L.push({ k: "title", v: s });
      }
      const href = attr("href");
      if (tag === "a" && href && !/^(#|javascript:)/i.test(href)) {
        const s = `a[href="${escAttrVal(href)}"]`;
        if (uniq(s)) L.push({ k: "href", v: s });
      }
      const role = attr("role");
      const type = attr("type");
      if (tag === "input" && type && name == null && uniq(`input[type="${type}"]`)) L.push({ k: "type", v: `input[type="${type}"]` });
      const path = cssPath(el, root);
      if (path) L.push({ k: "css", v: path });
      const lbl = labelTextOf(el);
      if (lbl) L.push({ k: "label", v: lbl, tag });
      const text = normText(el).slice(0, 80);
      if (text && text.length <= 80 && (/^(a|button|label|option|li|td|th|span|div|p|h[1-6]|summary|legend|dt|dd|nav|section)$/.test(tag) || role)) L.push({ k: "text", v: text, tag });
      L.push({ k: "xpath", v: xpathOf(el, root) });
      try {
        const r = el.getBoundingClientRect();
        if (r.width || r.height) L.push({ k: "point", tag, x: Math.round(r.left + r.width / 2 + scrollX), y: Math.round(r.top + r.height / 2 + scrollY) });
      } catch (_) {
      }
      return L;
    }
    const PRIMARY_KINDS = ["testid", "id", "name", "aria", "placeholder", "title", "href", "type", "css"];
    function primarySelector(locs) {
      const p = locs.find((l) => PRIMARY_KINDS.includes(l.k));
      return p ? p.v : locs.find((l) => l.k === "xpath")?.v || "";
    }
    function isVisible(el) {
      if (!el || el.nodeType !== 1) return false;
      try {
        if (typeof el.checkVisibility === "function") return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
      } catch (_) {
      }
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return !!(r.width || r.height) && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0";
    }
    const isDisabled = (el) => !!(el.disabled || el.getAttribute("aria-disabled") === "true" || el.closest?.("fieldset[disabled]"));
    function findByLocator(loc, root) {
      try {
        switch (loc.k) {
          case "text": {
            const tag = loc.tag || "*";
            const all = [...root.querySelectorAll(tag)];
            let list = all.filter((e) => normText(e) === loc.v);
            if (!list.length && loc.v.length > 3) list = all.filter((e) => normText(e).includes(loc.v) && normText(e).length < loc.v.length * 3);
            return list;
          }
          case "label": {
            const out = [];
            for (const lb of root.querySelectorAll("label")) {
              if (normText(lb) !== loc.v) continue;
              const forId = lb.getAttribute("for");
              const c = lb.control || (forId && typeof root.getElementById === "function" ? root.getElementById(forId) : null) || lb.querySelector("input,select,textarea,[contenteditable]");
              if (c) out.push(c);
            }
            if (!out.length) for (const e of root.querySelectorAll("[aria-labelledby]")) {
              if (labelTextOf(e) === loc.v) out.push(e);
            }
            return out;
          }
          case "xpath": {
            const ctx = root === document ? document : root;
            const res = document.evaluate(loc.v, ctx, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
            const out = [];
            for (let i = 0; i < res.snapshotLength; i++) out.push(res.snapshotItem(i));
            return out;
          }
          case "point": {
            const targetY = loc.y - innerHeight / 2;
            if (Math.abs(scrollY - targetY) > innerHeight / 2) window.scrollTo(scrollX, Math.max(0, targetY));
            let e = root.elementFromPoint ? root.elementFromPoint(loc.x - scrollX, loc.y - scrollY) : document.elementFromPoint(loc.x - scrollX, loc.y - scrollY);
            while (e && e.shadowRoot && root === document) {
              const inner = e.shadowRoot.elementFromPoint(loc.x - scrollX, loc.y - scrollY);
              if (!inner || inner === e) break;
              e = inner;
            }
            return e && (!loc.tag || e.tagName.toLowerCase() === loc.tag) ? [e] : [];
          }
          default:
            return [...root.querySelectorAll(loc.v)];
        }
      } catch (_) {
        return [];
      }
    }
    function resolveRoot(step) {
      let root = document;
      for (const hs of step.shadow || []) {
        let h = null;
        try {
          h = root.querySelector(hs);
        } catch (_) {
        }
        if (!h || !h.shadowRoot) return null;
        root = h.shadowRoot;
      }
      return root;
    }
    function locatorsOf(step) {
      const base = step.selector ? [{ k: "selector", v: step.selector }] : [];
      const extra = (Array.isArray(step.locators) ? step.locators : []).filter((l) => l && l.k && !(l.v === step.selector && l.k !== "text" && l.k !== "label"));
      return [...base, ...extra];
    }
    function resolveOnce(step) {
      const root = resolveRoot(step);
      if (!root) return { el: null, reason: "Shadow host not found: " + (step.shadow || []).join(" >>> ") };
      const locs = locatorsOf(step);
      if (!locs.length) return { el: null, reason: "Step has no selector" };
      for (let i = 0; i < locs.length; i++) {
        const loc = locs[i];
        const list = findByLocator(loc, root).filter((e) => e && e.nodeType === 1 && !e.hasAttribute("data-tdm-picker"));
        if (!list.length) continue;
        const vis = list.filter(isVisible);
        const pool = vis.length ? vis : list;
        let el = pool[0];
        if (pool.length > 1) {
          const byText = step.text ? pool.find((e) => normText(e) === step.text) : null;
          const byTag = step.tag ? pool.find((e) => e.tagName.toLowerCase() === step.tag) : null;
          el = byText || byTag || pool[0];
        }
        return { el, strategy: loc.k, locator: loc, index: i, ambiguous: pool.length > 1 ? pool.length : 0, tried: i + 1 };
      }
      return { el: null, tried: locs.length };
    }
    async function waitForElement(step, timeout, need = {}) {
      const t0 = Date.now();
      let last = null;
      while (true) {
        const r = resolveOnce(step);
        if (r.el) {
          const vis = isVisible(r.el);
          const dis = isDisabled(r.el);
          if ((!need.visible || vis) && (!need.enabled || !dis)) return { ...r, waitedMs: Date.now() - t0 };
          last = { ...r, el: null, reason: !vis && need.visible ? "Element found but not visible" : "Element found but disabled", found: r };
        } else last = r;
        if (Date.now() - t0 >= timeout) return last || { el: null };
        await tick(100);
      }
    }
    async function until(fn, timeout) {
      const t0 = Date.now();
      while (true) {
        try {
          if (fn()) return true;
        } catch (_) {
        }
        if (Date.now() - t0 >= timeout) return false;
        await tick(100);
      }
    }
    function notFoundMessage(step, r) {
      const locs = locatorsOf(step);
      const first = locs[0] ? locs[0].k === "text" ? `text "${locs[0].v}"` : locs[0].v : "(no selector)";
      if (r && r.reason) return `${r.reason}: ${first}`;
      return `Element not found: ${first}${locs.length > 1 ? ` (tried ${locs.length} locator strategies)` : ""}`;
    }
    function fire(el, type, init = {}) {
      const base = { bubbles: !/^(focus|blur|mouseenter|mouseleave|pointerenter|pointerleave)$/.test(type), cancelable: true, composed: true, view: window };
      let ev;
      if (/^pointer/.test(type)) ev = new PointerEvent(type, { ...base, ...init });
      else if (/^key/.test(type)) ev = new KeyboardEvent(type, { ...base, ...init });
      else if (/^(mouse|click|dblclick|contextmenu)/.test(type)) ev = new MouseEvent(type, { ...base, ...init });
      else if (/^(focus|blur)/.test(type)) ev = new FocusEvent(type, { ...base, ...init });
      else if (/input$/.test(type)) ev = new InputEvent(type, { ...base, ...init });
      else ev = new Event(type, { ...base, ...init });
      return el.dispatchEvent(ev);
    }
    function center(el) {
      const r = el.getBoundingClientRect();
      return { clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + r.height / 2) };
    }
    function mouseInit(el, extra = {}) {
      const c = center(el);
      return { ...c, screenX: c.clientX, screenY: c.clientY, button: 0, buttons: 1, pointerId: 1, pointerType: "mouse", isPrimary: true, ...extra };
    }
    async function realHover(el) {
      el.scrollIntoView({ block: "center", inline: "nearest" });
      await tick(40);
      const m = mouseInit(el, { buttons: 0 });
      fire(el, "pointerover", m);
      fire(el, "pointerenter", m);
      fire(el, "mouseover", m);
      fire(el, "mouseenter", m);
      fire(el, "pointermove", m);
      fire(el, "mousemove", m);
    }
    async function realClick(el, { count = 1, button = 0 } = {}) {
      await realHover(el);
      const m = mouseInit(el, { button });
      for (let i = 1; i <= count; i++) {
        const down = fire(el, "pointerdown", { ...m, detail: i });
        if (down) fire(el, "mousedown", { ...m, detail: i });
        try {
          if (document.activeElement !== el && typeof el.focus === "function") el.focus({ preventScroll: true });
        } catch (_) {
        }
        fire(el, "pointerup", { ...m, buttons: 0, detail: i });
        fire(el, "mouseup", { ...m, buttons: 0, detail: i });
        fire(el, "click", { ...m, buttons: 0, detail: i });
      }
      if (count === 2) fire(el, "dblclick", { ...m, buttons: 0, detail: 2 });
    }
    function nativeSet(el, v) {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLInputElement ? HTMLInputElement.prototype : null;
      const d = proto && Object.getOwnPropertyDescriptor(proto, "value");
      if (d && d.set) d.set.call(el, v);
      else el.value = v;
    }
    const KEYCODES = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, Delete: 46, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35, PageUp: 33, PageDown: 34, " ": 32 };
    const codeFor = (key) => KEYCODES[key] ? key === " " ? "Space" : key : /^[a-z]$/i.test(key) ? "Key" + key.toUpperCase() : /^\d$/.test(key) ? "Digit" + key : key;
    function keyInit(key, mods = {}) {
      const kc = KEYCODES[key] || (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
      return { key, code: codeFor(key), keyCode: kc, which: kc, ctrlKey: !!mods.ctrlKey, shiftKey: !!mods.shiftKey, altKey: !!mods.altKey, metaKey: !!mods.metaKey };
    }
    async function typeInto(el, value, mode) {
      el.scrollIntoView({ block: "center", inline: "nearest" });
      await tick(30);
      const m = mouseInit(el);
      fire(el, "pointerdown", m);
      fire(el, "mousedown", m);
      try {
        el.focus({ preventScroll: true });
      } catch (_) {
      }
      fire(el, "pointerup", { ...m, buttons: 0 });
      fire(el, "mouseup", { ...m, buttons: 0 });
      fire(el, "click", { ...m, buttons: 0 });
      if (el.isContentEditable) {
        const sel = getSelection();
        const range = document.createRange();
        range.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(range);
        let ok = false;
        try {
          ok = document.execCommand("insertText", false, value);
        } catch (_) {
        }
        if (!ok) {
          el.textContent = value;
          fire(el, "input", { inputType: "insertText", data: value });
        }
        return;
      }
      if (!("value" in el)) throw new Error("Element is not an editable field");
      try {
        if (typeof el.select === "function") el.select();
      } catch (_) {
      }
      if (el.value) {
        nativeSet(el, "");
        fire(el, "input", { inputType: "deleteContentBackward" });
      }
      const fast = mode === "fast" || value.length > 300 || /^(date|time|datetime-local|month|week|color|range|number|file)$/.test(el.type || "");
      if (fast) {
        nativeSet(el, value);
        fire(el, "input", { inputType: "insertText", data: value });
      } else {
        for (const ch of value) {
          const ki = keyInit(ch);
          if (!fire(el, "keydown", ki)) {
            fire(el, "keyup", ki);
            continue;
          }
          fire(el, "keypress", { ...ki, charCode: ch.charCodeAt(0) });
          if (fire(el, "beforeinput", { inputType: "insertText", data: ch })) {
            nativeSet(el, (el.value || "") + ch);
            fire(el, "input", { inputType: "insertText", data: ch });
          }
          fire(el, "keyup", ki);
          if (mode === "human") await tick(12);
        }
      }
      fire(el, "change");
    }
    async function selectOption(el, value) {
      if (el instanceof HTMLSelectElement) {
        const opts = [...el.options];
        const want2 = String(value ?? "");
        const opt = opts.find((o) => o.value === want2) || opts.find((o) => normText(o) === want2) || opts.find((o) => normText(o).toLowerCase() === want2.toLowerCase()) || opts.find((o) => normText(o).toLowerCase().includes(want2.toLowerCase()));
        if (!opt) throw new Error(`No option "${want2}" in select (${opts.slice(0, 8).map((o) => o.value || normText(o)).join(", ")}${opts.length > 8 ? ", \u2026" : ""})`);
        el.focus({ preventScroll: true });
        nativeSet(el, opt.value);
        opt.selected = true;
        fire(el, "input");
        fire(el, "change");
        return opt.value;
      }
      await realClick(el);
      await tick(250);
      const want = String(value ?? "").toLowerCase();
      const cands = [...document.querySelectorAll("[role=option],[role=menuitem],[role=menuitemradio],li,option,.option,.item")].filter((o) => isVisible(o) && normText(o).toLowerCase() === want);
      if (!cands.length) throw new Error(`Option "${value}" not found after opening the dropdown`);
      await realClick(cands[0]);
      return value;
    }
    function focusNext(from, backwards) {
      const f = [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"]),[contenteditable=true]')].filter((e) => isVisible(e) && !isDisabled(e));
      const i = f.indexOf(from);
      const n = f[(i + (backwards ? -1 : 1) + f.length) % f.length];
      if (n) n.focus();
    }
    async function pressKey(el, key, mods = {}) {
      const ki = keyInit(key, mods);
      const kd = fire(el, "keydown", ki);
      if (kd) {
        if (key.length === 1 || key === "Enter") fire(el, "keypress", { ...ki, charCode: key === "Enter" ? 13 : key.charCodeAt(0) });
        if (key === "Enter") {
          if (el.matches("input") && el.form) {
            const submitter = el.form.querySelector("button:not([type]),button[type=submit],input[type=submit]");
            if (submitter && !isDisabled(submitter)) await realClick(submitter);
            else if (typeof el.form.requestSubmit === "function") el.form.requestSubmit();
            else el.form.submit();
          } else if (el.matches("a,button,[role=button],[role=link],summary")) await realClick(el);
        } else if (key === "Tab") focusNext(el, !!mods.shiftKey);
        else if (key === " " && el.matches("button,[role=button],input[type=checkbox],input[type=radio]")) await realClick(el);
      }
      fire(el, "keyup", ki);
    }
    function willNavigate(el) {
      const a = el.closest ? el.closest("a[href]") : null;
      if (a) {
        const h = a.getAttribute("href") || "";
        if (/^(#|javascript:|mailto:|tel:)/i.test(h)) return false;
        if (a.target && a.target !== "_self") return false;
        if (a.hasAttribute("download")) return false;
        try {
          const u = new URL(h, location.href);
          if (u.href.split("#")[0] === location.href.split("#")[0] && u.hash) return false;
        } catch (_) {
        }
        return true;
      }
      if (el.matches && el.matches("button:not([type=button]):not([type=reset]),input[type=submit],input[type=image]") && el.form) return true;
      return false;
    }
    let unloading = false;
    window.addEventListener("pagehide", () => {
      unloading = true;
    }, true);
    window.addEventListener("beforeunload", () => {
      unloading = true;
    }, true);
    async function domReady() {
      if (document.readyState === "loading") await new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true }));
    }
    function flashEl(el, ms = 700) {
      ensurePickerUi();
      const r = el.getBoundingClientRect();
      Object.assign(pickerBox.style, { display: "block", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", borderColor: "#16a34a", background: "rgba(22,163,74,0.14)" });
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        if (!pickerActive) {
          pickerBox.style.display = "none";
          pickerBox.style.borderColor = "#7c3aed";
          pickerBox.style.background = "rgba(124,58,237,0.12)";
        }
      }, ms);
    }
    async function playStep(step, opts = {}, early = () => {
    }) {
      const t0 = Date.now();
      const timeout = Math.max(500, Number(step.timeoutMs || opts.timeoutMs || 8e3));
      const vars = opts.vars || {};
      const sub = (s) => typeof s === "string" ? s.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (m, k) => k in vars ? String(vars[k]) : m) : s;
      const out = (o = {}) => ({ ok: true, ...o, ms: Date.now() - t0, url: location.href });
      const fail = (error, extra = {}) => ({ ok: false, error, ...extra, ms: Date.now() - t0, url: location.href });
      unloading = false;
      try {
        await domReady();
        switch (step.type) {
          case "wait":
            await tick(Math.min(6e4, Number(step.delayMs) || 1e3));
            return out();
          case "navigate":
          case "screenshot":
            return out();
          case "assertUrl": {
            const want = sub(step.url || step.text || step.value || "");
            return await until(() => location.href.includes(want), timeout) ? out() : fail(`URL "${location.href}" does not contain "${want}"`);
          }
          case "assertText":
          case "assertNoText": {
            const want = sub(step.text || "");
            const has = () => {
              const el2 = step.selector || step.locators ? resolveOnce(step).el : null;
              return ((el2 || document.body)?.innerText || "").includes(want);
            };
            const ok = step.type === "assertText" ? await until(has, timeout) : await until(() => !has(), timeout);
            return ok ? out() : fail(step.type === "assertText" ? `Text not found on page: "${want}"` : `Text still present: "${want}"`);
          }
          case "assertSelector":
          case "waitFor": {
            const r2 = await waitForElement(step, timeout, { visible: true });
            return r2.el ? out({ strategy: r2.strategy, healed: r2.index > 0 ? r2.locator : null, waitedMs: r2.waitedMs }) : fail(notFoundMessage(step, r2));
          }
          case "assertHidden": {
            const ok = await until(() => {
              const r2 = resolveOnce(step);
              return !r2.el || !isVisible(r2.el);
            }, timeout);
            return ok ? out() : fail("Element is still visible: " + (step.selector || ""));
          }
          case "scroll": {
            if (step.selector || step.locators) {
              const r2 = await waitForElement(step, timeout, {});
              if (!r2.el) return fail(notFoundMessage(step, r2));
              r2.el.scrollIntoView({ block: "center", behavior: "instant" });
              return out({ strategy: r2.strategy });
            }
            window.scrollTo({ top: Number(step.value ?? step.y ?? 0) || 0, left: Number(step.x) || 0, behavior: "instant" });
            await tick(80);
            return out();
          }
        }
        const actionable = /^(click|dblclick|input|select|keydown|check)$/.test(step.type);
        const r = await waitForElement(step, timeout, { visible: step.type !== "assertValue", enabled: actionable });
        if (!r.el) return fail(notFoundMessage(step, r));
        const el = r.el;
        const meta = { strategy: r.strategy, healed: r.index > 0 ? r.locator : null, suggested: r.index > 0 ? primarySelector(buildLocators(el)) : null, ambiguous: r.ambiguous || 0, matched: `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${normText(el).slice(0, 40)}"`, waitedMs: r.waitedMs };
        if (opts.highlight !== false) flashEl(el);
        switch (step.type) {
          case "hover":
            await realHover(el);
            return out(meta);
          case "click":
          case "dblclick": {
            if (step.checked != null && /^(checkbox|radio)$/.test(el.type || "") && el.checked === !!step.checked) return out({ ...meta, note: "already " + (step.checked ? "checked" : "unchecked") });
            const nav = willNavigate(el);
            if (nav) early(out({ ...meta, navigating: true }));
            await realClick(el, { count: step.type === "dblclick" ? 2 : 1 });
            if (nav || unloading) return out({ ...meta, navigating: true });
            await tick(120);
            return out({ ...meta, navigating: unloading });
          }
          case "input": {
            if (step.secret && (!step.value || /^[•*]+$/.test(step.value))) return fail("Secret value is not stored \u2014 edit the step (\u270E) and enter it, or reference a run variable like {{password}}");
            await typeInto(el, String(sub(step.value ?? "")), opts.typing || "natural");
            return out({ ...meta, value: "value" in el ? String(el.value).slice(0, 80) : void 0 });
          }
          case "select": {
            const v = await selectOption(el, sub(step.value ?? ""));
            return out({ ...meta, value: v });
          }
          case "keydown": {
            const key = step.key || "Enter";
            if (key === "Enter" && el.form && el.matches("input")) early(out({ ...meta, navigating: true }));
            await pressKey(el, key, step);
            if (unloading) return out({ ...meta, navigating: true });
            await tick(step.key === "Enter" ? 200 : 60);
            return out({ ...meta, navigating: unloading });
          }
          case "assertValue": {
            const want = String(sub(step.value ?? ""));
            const got = "value" in el ? String(el.value ?? "") : normText(el);
            const ok = step.contains ? got.includes(want) : got === want;
            return ok ? out(meta) : fail(`Expected ${step.contains ? "to contain" : ""} "${want}" but field has "${got.slice(0, 80)}"`, meta);
          }
        }
        return fail("Unknown step type: " + step.type);
      } catch (err) {
        return fail(String(err?.message || err));
      }
    }
    function resolveReport(step) {
      const r = resolveOnce(step);
      if (!r.el) return { found: false, reason: r.reason || notFoundMessage(step, r), tried: r.tried };
      return { found: true, strategy: r.strategy, healed: r.index > 0, ambiguous: r.ambiguous || 0, visible: isVisible(r.el), disabled: isDisabled(r.el), matched: `${r.el.tagName.toLowerCase()}${r.el.id ? "#" + r.el.id : ""} "${normText(r.el).slice(0, 40)}"`, suggestedSelector: r.index > 0 ? primarySelector(buildLocators(r.el)) : null };
    }
    function stepFrameMatches(step) {
      if (!step.frameUrl) return isTopFrame;
      return frameUrlOf() === step.frameUrl || location.href === step.frameUrl;
    }
    function describeElement(el) {
      const rect = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const attrs = {};
      for (const a2 of el.attributes) attrs[a2.name] = a2.value.slice(0, 300);
      const styleKeys = ["display", "position", "width", "height", "margin", "padding", "color", "background-color", "font-size", "font-family", "font-weight", "line-height", "border", "border-radius", "z-index", "opacity", "flex", "grid-template-columns", "overflow", "cursor", "box-shadow", "text-align"];
      const styles = {};
      styleKeys.forEach((k) => {
        styles[k] = cs.getPropertyValue(k);
      });
      const px = (k) => Math.round(parseFloat(cs.getPropertyValue(k)) || 0);
      const box = {
        margin: ["margin-top", "margin-right", "margin-bottom", "margin-left"].map(px),
        border: ["border-top-width", "border-right-width", "border-bottom-width", "border-left-width"].map(px),
        padding: ["padding-top", "padding-right", "padding-bottom", "padding-left"].map(px),
        content: [Math.round(el.clientWidth - px("padding-left") - px("padding-right")), Math.round(el.clientHeight - px("padding-top") - px("padding-bottom"))]
      };
      const ancestors = [];
      let a = el.parentElement;
      while (a && a.nodeType === 1 && ancestors.length < 8) {
        ancestors.unshift(a.tagName.toLowerCase() + (a.id ? "#" + a.id : "") + (a.classList.length ? "." + [...a.classList].slice(0, 2).join(".") : ""));
        a = a.parentElement;
      }
      const dataset = {};
      for (const [k, v] of Object.entries(el.dataset || {})) dataset[k] = String(v).slice(0, 200);
      const locators = buildLocators(el);
      const sh = shadowChain(el);
      return {
        box,
        ancestors,
        dataset,
        locators,
        shadow: sh.length ? sh.map((h) => cssPath(h, rootOf(h))) : void 0,
        frameUrl: isTopFrame ? void 0 : frameUrlOf(),
        visible: isVisible(el),
        inViewport: rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth,
        contrast: (() => {
          try {
            const p = (s) => {
              const m = s.match(/\d+(\.\d+)?/g) || [];
              return m.slice(0, 3).map(Number);
            };
            const lum = (c) => {
              const [r, g, b] = c.map((v) => {
                v /= 255;
                return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
              });
              return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            let bg = cs.backgroundColor;
            let n = el;
            while (n && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) {
              n = n.parentElement;
              bg = n ? getComputedStyle(n).backgroundColor : "rgb(255, 255, 255)";
            }
            const l1 = lum(p(cs.color));
            const l2 = lum(p(bg));
            return +((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2);
          } catch (_) {
            return null;
          }
        })(),
        tag: el.tagName.toLowerCase(),
        id: el.id || "",
        classes: [...el.classList],
        selector: primarySelector(locators),
        xpath: xpathOf(el),
        text: normText(el).slice(0, 200),
        attrs,
        rect: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) },
        styles,
        outerHTML: el.outerHTML.slice(0, 1500),
        children: el.children.length,
        parent: el.parentElement ? el.parentElement.tagName.toLowerCase() + (el.parentElement.id ? "#" + el.parentElement.id : "") : "",
        accessibleName: el.getAttribute("aria-label") || el.getAttribute("alt") || el.getAttribute("title") || labelTextOf(el) || "",
        role: el.getAttribute("role") || ""
      };
    }
    let pickerActive = false;
    let pickerBox = null;
    let pickerLabel = null;
    function ensurePickerUi() {
      if (pickerBox) return;
      pickerBox = document.createElement("div");
      pickerBox.setAttribute("data-tdm-picker", "1");
      Object.assign(pickerBox.style, { position: "fixed", pointerEvents: "none", zIndex: "2147483646", border: "2px solid #7c3aed", background: "rgba(124,58,237,0.12)", borderRadius: "3px", transition: "all 40ms linear", display: "none", boxSizing: "border-box" });
      pickerLabel = document.createElement("div");
      pickerLabel.setAttribute("data-tdm-picker", "1");
      Object.assign(pickerLabel.style, { position: "fixed", pointerEvents: "none", zIndex: "2147483647", background: "#7c3aed", color: "#fff", font: "11px/1.4 ui-monospace, monospace", padding: "2px 6px", borderRadius: "3px", display: "none", maxWidth: "60vw", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" });
      (document.documentElement || document.body).appendChild(pickerBox);
      (document.documentElement || document.body).appendChild(pickerLabel);
    }
    function deepElementFromPoint(x, y) {
      let e = document.elementFromPoint(x, y);
      while (e && e.shadowRoot) {
        const inner = e.shadowRoot.elementFromPoint(x, y);
        if (!inner || inner === e) break;
        e = inner;
      }
      return e;
    }
    function pickerMove(e) {
      const el = deepElementFromPoint(e.clientX, e.clientY);
      if (!el || el.hasAttribute("data-tdm-picker")) return;
      const r = el.getBoundingClientRect();
      Object.assign(pickerBox.style, { display: "block", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
      pickerLabel.textContent = `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.classList.length ? "." + [...el.classList].slice(0, 2).join(".") : ""}  ${Math.round(r.width)}\xD7${Math.round(r.height)}`;
      Object.assign(pickerLabel.style, { display: "block", left: Math.max(0, r.left) + "px", top: Math.max(0, r.top - 20) + "px" });
    }
    function pickerClick(e) {
      e.preventDefault();
      e.stopPropagation();
      const el = deepElementFromPoint(e.clientX, e.clientY);
      stopPicker();
      if (!el) return;
      sendPageEvent("picked", describeElement(el));
    }
    function pickerKey(e) {
      if (e.key === "Escape") {
        stopPicker();
        sendPageEvent("pickCancelled", null);
      }
    }
    function startPicker() {
      if (pickerActive) return;
      ensurePickerUi();
      pickerActive = true;
      document.addEventListener("mousemove", pickerMove, true);
      document.addEventListener("click", pickerClick, true);
      document.addEventListener("keydown", pickerKey, true);
      document.documentElement.style.cursor = "crosshair";
    }
    function stopPicker() {
      if (!pickerActive) return;
      pickerActive = false;
      document.removeEventListener("mousemove", pickerMove, true);
      document.removeEventListener("click", pickerClick, true);
      document.removeEventListener("keydown", pickerKey, true);
      document.documentElement.style.cursor = "";
      if (pickerBox) pickerBox.style.display = "none";
      if (pickerLabel) pickerLabel.style.display = "none";
    }
    let recording = false;
    let recOpts = {};
    const REC_INTERACTIVE = 'a,button,input,select,textarea,label,summary,option,[role=button],[role=link],[role=tab],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=option],[role=checkbox],[role=radio],[role=switch],[role=treeitem],[onclick],[contenteditable],[tabindex]:not([tabindex="-1"])';
    const TEXT_FIELD = "input:not([type]),input[type=text],input[type=search],input[type=email],input[type=password],input[type=number],input[type=tel],input[type=url],textarea";
    const pendingInput = /* @__PURE__ */ new Map();
    let lastDown = null;
    let lastClick = null;
    let lastUrl = location.href;
    let scrollTimer = null;
    let lastScrollY = scrollY;
    function recordStep(step) {
      sendPageEvent("recordStep", { ts: Date.now(), url: location.href, ...step });
    }
    function deepTarget(e) {
      const p = e.composedPath ? e.composedPath() : [];
      const t = p.find((n) => n && n.nodeType === 1) || e.target;
      return t && t.nodeType === 1 ? t : null;
    }
    function closestDeep(el, sel) {
      let n = el;
      while (n) {
        if (n.nodeType === 1 && n.matches(sel)) return n;
        n = n.parentElement || n.parentNode && n.parentNode.host || null;
      }
      return null;
    }
    function elementStep(el, extra) {
      const locs = buildLocators(el);
      const s = { tag: el.tagName.toLowerCase(), text: normText(el).slice(0, 80), selector: primarySelector(locs), locators: locs, ...extra };
      const sh = shadowChain(el);
      if (sh.length) s.shadow = sh.map((h) => cssPath(h, rootOf(h)));
      if (!isTopFrame) s.frameUrl = frameUrlOf();
      return s;
    }
    function labelFor(el) {
      return (el.getAttribute("aria-label") || normText(el) || el.value || el.getAttribute("title") || el.getAttribute("alt") || el.name || el.id || el.tagName).toString().trim().slice(0, 60);
    }
    function recPointerDown(e) {
      if (!e.isTrusted || pickerActive) return;
      const t = deepTarget(e);
      if (t) lastDown = { el: t, ts: Date.now() };
    }
    function recClick(e) {
      if (!e.isTrusted || pickerActive) return;
      let raw = deepTarget(e);
      if (!raw || raw.hasAttribute("data-tdm-picker")) return;
      if ((raw === document.documentElement || raw === document.body) && lastDown && Date.now() - lastDown.ts < 800) raw = lastDown.el;
      const target = closestDeep(raw, REC_INTERACTIVE) || raw;
      if (target.matches(TEXT_FIELD) || target.isContentEditable || target.matches("select,option,input[type=file]")) return;
      if (lastClick && lastClick.el === target && Date.now() - lastClick.ts < 80) return;
      lastClick = { el: target, ts: Date.now() };
      const extra = { type: "click", label: labelFor(target) };
      if (target.matches("input[type=checkbox],input[type=radio]")) extra.checked = target.checked;
      recordStep(elementStep(target, extra));
    }
    function recDblClick(e) {
      if (!e.isTrusted || pickerActive) return;
      const raw = deepTarget(e);
      if (!raw) return;
      const target = closestDeep(raw, REC_INTERACTIVE) || raw;
      if (target.matches(TEXT_FIELD) || target.isContentEditable) return;
      recordStep(elementStep(target, { type: "dblclick", label: labelFor(target) }));
    }
    function flushInput(el) {
      const p = pendingInput.get(el);
      if (!p) return;
      clearTimeout(p.timer);
      pendingInput.delete(el);
      const secret = el.type === "password";
      const value = el.isContentEditable ? normText(el) : el.value;
      recordStep(elementStep(el, { ts: p.ts, type: "input", value: secret ? "\u2022\u2022\u2022\u2022\u2022\u2022" : value, secret, label: el.name || el.id || el.placeholder || labelTextOf(el) || "input" }));
    }
    function recInput(e) {
      if (!e.isTrusted || pickerActive) return;
      const el = deepTarget(e);
      if (!el) return;
      const editable = el.isContentEditable || el.matches("input,textarea");
      if (!editable || el.matches("input[type=checkbox],input[type=radio],input[type=file],input[type=submit],input[type=button]")) return;
      const p = pendingInput.get(el) || { ts: Date.now() };
      clearTimeout(p.timer);
      p.timer = setTimeout(() => flushInput(el), 600);
      pendingInput.set(el, p);
    }
    function recChange(e) {
      if (pickerActive) return;
      const el = deepTarget(e);
      if (!el) return;
      if (!e.isTrusted && !el.matches("select")) return;
      if (el.matches("select")) {
        const o = el.options[el.selectedIndex];
        recordStep(elementStep(el, { type: "select", value: el.value, label: (o ? normText(o) : el.value) || el.name || el.id || "select" }));
        return;
      }
      if (el.matches("input[type=file]")) {
        recordStep(elementStep(el, { type: "file", enabled: false, files: [...el.files || []].map((f) => f.name), label: "File upload (cannot be replayed automatically)" }));
        return;
      }
      if (pendingInput.has(el)) flushInput(el);
      else if (el.matches("input") && /^(date|time|datetime-local|month|week|color|range)$/.test(el.type)) recordStep(elementStep(el, { type: "input", value: el.value, label: el.name || el.id || el.type }));
    }
    function recBlur(e) {
      const el = deepTarget(e);
      if (el && pendingInput.has(el)) flushInput(el);
    }
    const REC_KEYS = /* @__PURE__ */ new Set(["Enter", "Tab", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End"]);
    function recKey(e) {
      if (!e.isTrusted || pickerActive) return;
      const el = deepTarget(e) || document.body;
      const combo = (e.ctrlKey || e.metaKey) && e.key.length === 1 && !/^[vxc]$/i.test(e.key);
      if (!REC_KEYS.has(e.key) && !combo) return;
      if (e.key === "Tab" && !el.matches("input,textarea,select,[contenteditable]")) return;
      if (pendingInput.has(el)) flushInput(el);
      if (e.key === " " || e.key === "Enter" && el.matches("button,a,[role=button]")) return;
      const mods = { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey };
      const name = (e.ctrlKey ? "Ctrl+" : "") + (e.metaKey ? "Meta+" : "") + (e.altKey ? "Alt+" : "") + (e.shiftKey && e.key.length > 1 ? "Shift+" : "") + e.key;
      recordStep(elementStep(el, { type: "keydown", key: e.key, ...mods, label: "Press " + name }));
    }
    function recScroll() {
      if (!recOpts.scroll) return;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        if (Math.abs(scrollY - lastScrollY) > 100) {
          lastScrollY = scrollY;
          recordStep({ type: "scroll", value: Math.round(scrollY), x: Math.round(scrollX), label: `Scroll to ${Math.round(scrollY)}px` });
        }
      }, 500);
    }
    function recPageHide() {
      for (const el of [...pendingInput.keys()]) flushInput(el);
    }
    function spaCheck() {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        recordStep({ type: "navigate", url: location.href, implicit: true, spa: true, label: "Wait for " + location.href });
      }
    }
    function startRecorder(opts, resumed) {
      recOpts = opts || {};
      if (recording) return;
      recording = true;
      document.addEventListener("pointerdown", recPointerDown, true);
      document.addEventListener("click", recClick, true);
      document.addEventListener("dblclick", recDblClick, true);
      document.addEventListener("input", recInput, true);
      document.addEventListener("change", recChange, true);
      document.addEventListener("focusout", recBlur, true);
      document.addEventListener("keydown", recKey, true);
      window.addEventListener("scroll", recScroll, true);
      window.addEventListener("pagehide", recPageHide, true);
      if (isTopFrame) {
        lastUrl = location.href;
        lastScrollY = scrollY;
        window.addEventListener("popstate", spaCheck);
        window.addEventListener("hashchange", spaCheck);
        if (!resumed) recordStep({ type: "navigate", url: location.href, label: "Open " + location.href });
        else recordStep({ type: "navigate", url: location.href, implicit: true, label: "Wait for " + location.href });
      }
    }
    function stopRecorder() {
      if (!recording) return;
      recording = false;
      for (const el of [...pendingInput.keys()]) flushInput(el);
      document.removeEventListener("pointerdown", recPointerDown, true);
      document.removeEventListener("click", recClick, true);
      document.removeEventListener("dblclick", recDblClick, true);
      document.removeEventListener("input", recInput, true);
      document.removeEventListener("change", recChange, true);
      document.removeEventListener("focusout", recBlur, true);
      document.removeEventListener("keydown", recKey, true);
      window.removeEventListener("scroll", recScroll, true);
      window.removeEventListener("pagehide", recPageHide, true);
      window.removeEventListener("popstate", spaCheck);
      window.removeEventListener("hashchange", spaCheck);
    }
    const _eventQueue = [];
    let _eventFlushTimer = null;
    function flushPageEvents() {
      _eventFlushTimer = null;
      if (!_eventQueue.length) return;
      const batch = _eventQueue.splice(0, _eventQueue.length);
      try {
        const msg = batch.length === 1 ? { action: "tdmPageEvent", event: batch[0].event, payload: batch[0].payload } : { action: "tdmPageEventBatch", events: batch };
        chrome.runtime.sendMessage(msg, () => {
          void chrome.runtime.lastError;
        });
      } catch (_) {
      }
    }
    function sendPageEvent(event, payload) {
      _eventQueue.push({ event, payload });
      if (!_eventFlushTimer) _eventFlushTimer = setTimeout(flushPageEvents, 50);
    }
    let flashTimer = null;
    function flashSelector(selector) {
      let el = null;
      try {
        el = document.querySelector(selector);
      } catch (_) {
      }
      if (!el) return { ok: false, error: "No element matches " + selector };
      ensurePickerUi();
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      const r = el.getBoundingClientRect();
      Object.assign(pickerBox.style, { display: "block", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        if (!pickerActive) pickerBox.style.display = "none";
      }, 1800);
      return { ok: true, info: describeElement(el) };
    }
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || typeof msg.action !== "string") return false;
      if (msg.action === "getPageContext") {
        if (!isTopFrame) return false;
        const raw = document.body?.innerText || document.documentElement?.innerText || "";
        sendResponse({ text: raw.slice(0, 15e3) });
        return true;
      }
      if (msg.action === "recorderStart") {
        startRecorder(msg.payload || {}, false);
        if (isTopFrame) sendResponse({ ok: true });
        return isTopFrame;
      }
      if (msg.action === "recorderStop") {
        stopRecorder();
        if (isTopFrame) sendResponse({ ok: true });
        return isTopFrame;
      }
      if (msg.action === "playStep") {
        const step = msg.payload?.step || {};
        if (!stepFrameMatches(step)) return false;
        let responded = false;
        const respond = (r) => {
          if (responded || !r) return;
          responded = true;
          try {
            sendResponse(r);
          } catch (_) {
          }
        };
        playStep(step, msg.payload?.opts || {}, respond).then(respond).catch((err) => respond({ ok: false, error: String(err?.message || err) }));
        return true;
      }
      if (msg.action === "resolveStep") {
        const step = msg.payload?.step || {};
        if (!stepFrameMatches(step)) return false;
        try {
          sendResponse({ ok: true, ...resolveReport(step) });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
        }
        return true;
      }
      if (!isTopFrame) return false;
      switch (msg.action) {
        case "pickerStart":
          startPicker();
          sendResponse({ ok: true });
          return true;
        case "pickerStop":
          stopPicker();
          sendResponse({ ok: true });
          return true;
        case "recorderStatus":
          sendResponse({ ok: true, recording });
          return true;
        case "flashSelector":
          sendResponse(flashSelector(msg.payload?.selector || ""));
          return true;
        case "tdmMascotEvent":
          handleMascotEvent(msg);
          sendResponse({ ok: true });
          return true;
        case "querySelector": {
          try {
            const list = [...document.querySelectorAll(msg.payload?.selector || "")].slice(0, 50);
            sendResponse({ ok: true, count: document.querySelectorAll(msg.payload?.selector || "").length, items: list.map(describeElement) });
          } catch (err) {
            sendResponse({ ok: false, error: String(err?.message || err) });
          }
          return true;
        }
        default:
          return false;
      }
    });
    try {
      chrome.runtime.sendMessage({ action: "recorderQuery" }, (r) => {
        if (chrome.runtime.lastError || !r || !r.recording) return;
        startRecorder(r.opts || {}, true);
      });
    } catch (_) {
    }
    const _apiQueue = [];
    let _apiFlushTimer = null;
    function flushApiQueue() {
      _apiFlushTimer = null;
      if (!_apiQueue.length) return;
      const batch = _apiQueue.splice(0, _apiQueue.length);
      try {
        const msg = batch.length === 1 ? { action: "captureAPI", request: batch[0] } : { action: "captureAPIBatch", requests: batch };
        chrome.runtime.sendMessage(msg, () => {
          if (chrome.runtime.lastError) {
          }
        });
      } catch (_) {
      }
    }
    window.addEventListener("pagehide", () => {
      flushApiQueue();
      flushPageEvents();
    }, true);
    window.addEventListener("message", (event) => {
      if (event.source !== window) return;
      if (event.origin !== pageOrigin) return;
      const data = event.data;
      if (!data?.__apiInspector || !data.payload) return;
      _apiQueue.push(data.payload);
      if (!_apiFlushTimer) _apiFlushTimer = setTimeout(flushApiQueue, 50);
    });
    const _ruleChannel = typeof MessageChannel !== "undefined" ? new MessageChannel() : null;
    if (_ruleChannel) {
      try {
        window.postMessage({ __tdmRulePort: true }, pageOrigin, [_ruleChannel.port2]);
      } catch (_) {
      }
    }
    function postRuleToInjected(msg) {
      if (_ruleChannel) {
        try {
          _ruleChannel.port1.postMessage(msg);
          return;
        } catch (_) {
        }
      }
      try {
        window.postMessage(msg, pageOrigin);
      } catch (_) {
      }
    }
    try {
      chrome.runtime.sendMessage({ action: "getMocks" }, (res) => {
        if (chrome.runtime.lastError) return;
        postRuleToInjected({ __apiMockRules: true, mocks: res?.mocks || [] });
      });
    } catch (_) {
    }
    function captureCfgFrom(settings) {
      const s = settings || {};
      return {
        maxBodyBytes: s.maxBodyBytes,
        captureInitiator: s.captureInitiator !== false,
        captureDomEvents: s.captureDomEvents !== false,
        captureErrors: s.captureErrors !== false
      };
    }
    let _liveMascotCfg = { liveAnimations: false, liveMovement: true, mascotMood: "auto", mascotCorner: "bottom-right", mascotVoice: normalizeMascotVoiceConfig({}) };
    let _liveMascotCtrl = null;
    let _liveMascotHost = null;
    let _liveMascotScrollAt = 0;
    let _liveMascotMoveRaf = 0;
    let _liveMascotMovePt = null;
    let _liveMascotListenersBound = false;
    const _liveMascotEvents = createMascotEventController({
      getMascot: () => _liveMascotCtrl,
      isEnabled: () => _liveMascotCfg.liveAnimations
    });
    function isInsideChatbotPanel(ev) {
      try {
        const path = ev?.composedPath?.() || [];
        return path.some((n) => n && n.id === "groq-chat-widget-host");
      } catch (_) {
        return false;
      }
    }
    function getDockedPanelAvoidRect() {
      const host = document.getElementById("groq-chat-widget-host");
      const p = host?.shadowRoot?.querySelector?.(".gcb-panel.open");
      if (!p) return null;
      const r = p.getBoundingClientRect();
      return r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
    }
    const _onMascotClick = (ev) => {
      if (!_liveMascotCtrl?.isEnabled() || isInsideChatbotPanel(ev)) return;
      const t = ev.target;
      const rect = t && typeof t.getBoundingClientRect === "function" ? t.getBoundingClientRect() : null;
      if (rect && rect.width > 0 && rect.height > 0 && rect.width < window.innerWidth * 0.9) {
        _liveMascotCtrl.moveToRect({ x: Math.round(rect.left), y: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) }, "click", "", { speak: false, decorative: true });
      } else {
        _liveMascotCtrl.react("click", "", { speak: false, decorative: true });
      }
    };
    const _onMascotSelect = () => {
      if (!_liveMascotCtrl?.isEnabled()) return;
      const txt = String(window.getSelection?.() || "").trim();
      if (txt.length > 2) _liveMascotCtrl.react("select", "", { speak: false, decorative: true });
    };
    const _onMascotCopy = (ev) => {
      if (_liveMascotCtrl?.isEnabled() && !isInsideChatbotPanel(ev)) _liveMascotCtrl.react("select", "Copied!", { speak: false, decorative: true });
    };
    const _onMascotPaste = (ev) => {
      if (_liveMascotCtrl?.isEnabled() && !isInsideChatbotPanel(ev)) _liveMascotCtrl.react("typed", "Pasted!", { speak: false, decorative: true });
    };
    const _onMascotMouseMove = (ev) => {
      if (!_liveMascotCtrl?.isEnabled()) return;
      _liveMascotMovePt = { x: ev.clientX, y: ev.clientY };
      if (_liveMascotMoveRaf) return;
      _liveMascotMoveRaf = requestAnimationFrame(() => {
        _liveMascotMoveRaf = 0;
        if (_liveMascotMovePt) _liveMascotCtrl?.trackPoint(_liveMascotMovePt.x, _liveMascotMovePt.y);
      });
    };
    const _onMascotScroll = () => {
      if (!_liveMascotCtrl?.isEnabled()) return;
      const now = Date.now();
      if (now - _liveMascotScrollAt > 900) {
        _liveMascotScrollAt = now;
        _liveMascotCtrl.react("scroll", "", { speak: false, decorative: true });
      }
    };
    const _onMascotResize = () => {
      if (!_liveMascotCtrl?.isEnabled()) return;
      _liveMascotCtrl.setAvoidRect(getDockedPanelAvoidRect());
      _liveMascotCtrl.moveHome();
      _liveMascotCtrl.react("zoom", "", { speak: false, decorative: true });
    };
    const _onMascotNav = () => {
      if (_liveMascotCtrl?.isEnabled()) _liveMascotCtrl.react("navigate", "", { speak: false, decorative: true });
    };
    const _onMascotPageHide = () => {
      destroyLiveMascot();
    };
    function bindLiveMascotPageListeners() {
      if (_liveMascotListenersBound || !isTopFrame) return;
      _liveMascotListenersBound = true;
      document.addEventListener("click", _onMascotClick, true);
      document.addEventListener("selectionchange", _onMascotSelect);
      document.addEventListener("copy", _onMascotCopy, true);
      document.addEventListener("paste", _onMascotPaste, true);
      document.addEventListener("mousemove", _onMascotMouseMove, { passive: true });
      window.addEventListener("scroll", _onMascotScroll, { passive: true, capture: true });
      window.addEventListener("resize", _onMascotResize, { passive: true });
      window.addEventListener("hashchange", _onMascotNav, { passive: true });
      window.addEventListener("popstate", _onMascotNav, { passive: true });
      window.addEventListener("pagehide", _onMascotPageHide, { passive: true });
    }
    function unbindLiveMascotPageListeners() {
      if (!_liveMascotListenersBound) return;
      _liveMascotListenersBound = false;
      if (_liveMascotMoveRaf) {
        cancelAnimationFrame(_liveMascotMoveRaf);
        _liveMascotMoveRaf = 0;
      }
      document.removeEventListener("click", _onMascotClick, true);
      document.removeEventListener("selectionchange", _onMascotSelect);
      document.removeEventListener("copy", _onMascotCopy, true);
      document.removeEventListener("paste", _onMascotPaste, true);
      document.removeEventListener("mousemove", _onMascotMouseMove);
      window.removeEventListener("scroll", _onMascotScroll, true);
      window.removeEventListener("resize", _onMascotResize);
      window.removeEventListener("hashchange", _onMascotNav);
      window.removeEventListener("popstate", _onMascotNav);
      window.removeEventListener("pagehide", _onMascotPageHide);
    }
    function destroyLiveMascot() {
      unbindLiveMascotPageListeners();
      _liveMascotEvents.clear();
      if (_liveMascotCtrl) {
        _liveMascotCtrl.destroy();
        _liveMascotCtrl = null;
      }
      if (_liveMascotHost) {
        try {
          _liveMascotHost.remove();
        } catch (_) {
        }
        _liveMascotHost = null;
      }
    }
    function ensureLiveMascotMounted() {
      if (!isTopFrame) return null;
      if (_liveMascotCtrl && !_liveMascotCtrl.isDestroyed() && _liveMascotHost?.isConnected) return _liveMascotCtrl;
      const rootParent = document.documentElement || document.body;
      if (!rootParent) return null;
      let host = document.getElementById("tdm-live-mascot-host");
      if (!host) {
        host = document.createElement("div");
        host.id = "tdm-live-mascot-host";
        host.style.cssText = "position:fixed;inset:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2147483646;";
        rootParent.appendChild(host);
      }
      const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
      if (!_liveMascotCtrl || _liveMascotCtrl.isDestroyed()) {
        _liveMascotCtrl = createAnimeMascot(shadow);
        _liveMascotCtrl.onCornerChange((nextCorner) => {
          try {
            chrome.storage.local.get("app_ai_config_v3", (res) => {
              const prev = res?.app_ai_config_v3 || {};
              chrome.storage.local.set({ app_ai_config_v3: { ...prev, mascotCorner: nextCorner } });
            });
          } catch (_) {
          }
        });
      }
      _liveMascotHost = host;
      bindLiveMascotPageListeners();
      return _liveMascotCtrl;
    }
    function syncLiveMascotFromCfg(rawCfg) {
      if (!isTopFrame) return;
      const c = rawCfg || {};
      _liveMascotCfg = {
        liveAnimations: Boolean(c.liveAnimations),
        liveMovement: c.liveMovement !== false,
        mascotMood: c.mascotMood || "auto",
        mascotCorner: normalizeMascotCorner(c.mascotCorner),
        mascotVoice: normalizeMascotVoiceConfig(c.mascotVoice)
      };
      if (!_liveMascotCfg.liveAnimations) {
        destroyLiveMascot();
        return;
      }
      const ctrl = ensureLiveMascotMounted();
      if (!ctrl) return;
      ctrl.setEnabled(true);
      ctrl.setMovementEnabled(_liveMascotCfg.liveMovement);
      ctrl.setDraggable(true);
      ctrl.setAvoidRect(getDockedPanelAvoidRect());
      ctrl.setCorner(_liveMascotCfg.mascotCorner);
      ctrl.setMood(_liveMascotCfg.mascotMood);
      ctrl.setVoiceConfig(_liveMascotCfg.mascotVoice);
    }
    function handleMascotEvent(msg) {
      if (!isTopFrame || !msg) return;
      if (msg.command === "stop") {
        _liveMascotCtrl?.stop();
        return;
      }
      if (msg.command === "cancelSpeech") {
        _liveMascotCtrl?.cancelSpeech();
        return;
      }
      if (msg.command === "setPausedForInput") {
        _liveMascotCtrl?.setPausedForInput(Boolean(msg.paused));
        return;
      }
      if (!_liveMascotCfg.liveAnimations) return;
      const ctrl = ensureLiveMascotMounted();
      if (!ctrl) return;
      if (!ctrl.isEnabled()) syncLiveMascotFromCfg(_liveMascotCfg);
      if (msg.event) {
        _liveMascotEvents.emit(msg.event, {
          taskId: msg.taskId,
          stepId: msg.stepId,
          action: msg.mascotAction || "",
          frameId: msg.frameId,
          rect: msg.rect || null,
          verified: msg.verified,
          label: msg.label || msg.text || "",
          decorative: msg.decorative,
          speak: msg.speak
        });
        return;
      }
      const action = msg.mascotAction || "click";
      const text = msg.text || "";
      const opts = msg.speak !== void 0 ? { speak: Boolean(msg.speak), decorative: Boolean(msg.decorative) } : { decorative: Boolean(msg.decorative) };
      if (msg.rect && msg.rect.width > 0 && msg.rect.height > 0) {
        ctrl.moveToRect(msg.rect, action, text, opts);
      } else {
        ctrl.react(action, text, opts);
      }
    }
    try {
      if (isTopFrame && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(["headerRules", "tdm_settings", "app_ai_config_v3"], (res) => {
          if (chrome.runtime.lastError) return;
          postRuleToInjected({ __apiHeaderRules: true, headerRules: res?.headerRules || [] });
          if (res?.tdm_settings) postRuleToInjected({ __apiCaptureCfg: true, cfg: captureCfgFrom(res.tdm_settings) });
          if (res?.app_ai_config_v3) syncLiveMascotFromCfg(res.app_ai_config_v3);
        });
      }
    } catch (_) {
    }
    try {
      if (chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === "local") {
            if (changes.mocks) {
              postRuleToInjected({ __apiMockRules: true, mocks: changes.mocks.newValue || [] });
            }
            if (changes.headerRules) {
              postRuleToInjected({ __apiHeaderRules: true, headerRules: changes.headerRules.newValue || [] });
            }
            if (changes.tdm_settings) {
              postRuleToInjected({ __apiCaptureCfg: true, cfg: captureCfgFrom(changes.tdm_settings.newValue) });
            }
            if (changes.app_ai_config_v3) {
              syncLiveMascotFromCfg(changes.app_ai_config_v3.newValue);
            }
          }
        });
      }
    } catch (_) {
    }
  })();
})();
