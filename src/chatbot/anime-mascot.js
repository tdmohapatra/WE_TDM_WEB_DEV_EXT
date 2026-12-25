/* ── Star Agent V2: 3D-Styled Mini Anime Companion + Browser SpeechSynthesis Voice ──
   Zero-dependency layered SVG + CSS 3D mascot (pointer-events:none) with optional
   Mute-by-default Speak/Mute browser TTS, priority preemption, debounce, mouth sync,
   immediate cancel on Mute/disable, and STT pause guard. */

/** @typedef {'cute' | 'funny' | 'angry' | 'auto'} MascotMood */
/** @typedef {'idle' | 'click' | 'scroll' | 'zoom' | 'navigate' | 'select' | 'success' | 'error' | 'listening' | 'found' | 'working' | 'complete' | 'recovery' | 'approval' | 'cancelled' | 'typed'} MascotAction */

export const SPEECH_PRIORITY = Object.freeze({
  decorative: 1,
  action: 2,
  recovery: 3,
  complete: 4,
  error: 5,
  approval: 6,
});

const MASCOT_CSS = `
.tdm-mascot-wrap {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483646;
  width: 74px; height: 84px; pointer-events: none;
  perspective: 420px; display: none; flex-direction: column; align-items: center;
  user-select: none;
}
.tdm-mascot-wrap.enabled { display: flex; }
.tdm-mascot-stage {
  width: 64px; height: 68px; transform-style: preserve-3d;
  animation: tdmFloat 2.6s ease-in-out infinite;
  filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.35));
}
.tdm-mascot-stage.speaking { animation: tdmSpeakNod 420ms ease-in-out infinite; }
.tdm-mascot-stage.speaking .tdm-mascot-mouth {
  transform-box: fill-box; transform-origin: center;
  animation: tdmMouthTalk 190ms ease-in-out infinite alternate;
}
.tdm-mascot-shadow {
  width: 34px; height: 7px; border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(15, 23, 42, 0.55), transparent 72%);
  animation: tdmShadow 2.6s ease-in-out infinite;
}
.tdm-mascot-bubble {
  position: absolute; top: -22px; right: 0;
  padding: 2px 7px; border-radius: 999px;
  font: 700 10px/1.3 system-ui, sans-serif;
  background: rgba(15, 23, 42, 0.92); color: #e0f2fe;
  border: 1px solid rgba(56, 189, 248, 0.45);
  white-space: nowrap; opacity: 0; transform: translateY(4px) scale(0.9);
  transition: opacity 150ms ease, transform 150ms ease;
}
.tdm-mascot-bubble.show { opacity: 1; transform: translateY(0) scale(1); }
.tdm-mascot-wrap.mood-angry .tdm-mascot-bubble { color: #fecaca; border-color: rgba(248, 113, 113, 0.7); }
.tdm-mascot-wrap.mood-funny .tdm-mascot-bubble { color: #fde68a; border-color: rgba(251, 191, 36, 0.7); }

/* Action keyframes (GPU transform/opacity only) */
.tdm-mascot-stage.act-click, .tdm-mascot-stage.act-found { animation: tdmHop 420ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.tdm-mascot-stage.act-scroll { animation: tdmTiltGlide 520ms ease-out; }
.tdm-mascot-stage.act-zoom { animation: tdmSquishStretch 520ms cubic-bezier(0.22, 1, 0.36, 1); }
.tdm-mascot-stage.act-navigate { animation: tdmDashWave 580ms ease-in-out; }
.tdm-mascot-stage.act-select, .tdm-mascot-stage.act-typed, .tdm-mascot-stage.act-listening { animation: tdmSparkleNod 460ms ease-out; }
.tdm-mascot-stage.act-success, .tdm-mascot-stage.act-complete { animation: tdmHop 480ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.tdm-mascot-stage.act-error, .tdm-mascot-stage.act-approval { animation: tdmAngryShake 460ms ease-in-out; }
.tdm-mascot-stage.act-recovery, .tdm-mascot-stage.act-working { animation: tdmTiltGlide 500ms ease-out; }
.tdm-mascot-stage.act-cancelled { animation: tdmSparkleNod 320ms ease-out; }

@keyframes tdmFloat {
  0%, 100% { transform: translateY(0) rotateY(-8deg) rotateX(4deg); }
  50% { transform: translateY(-7px) rotateY(8deg) rotateX(-3deg); }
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
@media (prefers-reduced-motion: reduce) {
  .tdm-mascot-stage, .tdm-mascot-shadow, .tdm-mascot-stage.speaking .tdm-mascot-mouth { animation: none !important; }
}
`;

/**
 * Build layered 3D-shaded chibi anime mascot SVG matching the requested mood.
 * @param {'cute' | 'funny' | 'angry'} mood
 * @returns {string}
 */
export function buildMascotSvg(mood = 'cute') {
  const accent = mood === 'angry' ? '#ef4444' : mood === 'funny' ? '#f59e0b' : '#38bdf8';
  const cheek = mood === 'angry' ? '#f87171' : '#fb7185';
  const brows = mood === 'angry'
    ? '<path d="M20 27 L29 31 M44 27 L35 31" stroke="#0f172a" stroke-width="2.6" stroke-linecap="round"/>'
    : mood === 'funny'
    ? '<path d="M20 26 Q25 22 29 27 M35 28 Q40 23 44 27" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>'
    : '';
  const eyes = mood === 'funny'
    ? '<circle cx="24.5" cy="34" r="5" fill="#0f172a"/><circle cx="39.5" cy="34" r="3.8" fill="#0f172a"/><circle cx="26" cy="32.5" r="1.8" fill="#fff"/><circle cx="40.5" cy="32.8" r="1.3" fill="#fff"/>'
    : '<ellipse cx="24.5" cy="34" rx="3.8" ry="4.4" fill="#0f172a"/><ellipse cx="39.5" cy="34" rx="3.8" ry="4.4" fill="#0f172a"/><circle cx="25.8" cy="32.3" r="1.5" fill="#fff"/><circle cx="40.8" cy="32.3" r="1.5" fill="#fff"/>';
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

  return `<svg viewBox="0 0 64 68" width="64" height="68" aria-hidden="true">
    <defs>
      <radialGradient id="tdmHead3d" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="55%" stop-color="#e2e8f0"/>
        <stop offset="100%" stop-color="#94a3b8"/>
      </radialGradient>
      <linearGradient id="tdmBody3d" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${accent}"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <line x1="32" y1="15" x2="32" y2="7" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="32" cy="5.5" r="3.4" fill="${accent}"/>
    <ellipse cx="10.5" cy="34" rx="4.5" ry="8" fill="url(#tdmBody3d)"/>
    <ellipse cx="53.5" cy="34" rx="4.5" ry="8" fill="url(#tdmBody3d)"/>
    <ellipse cx="32" cy="58" rx="14" ry="8.5" fill="url(#tdmBody3d)"/>
    <ellipse cx="32" cy="34" rx="21" ry="18.5" fill="url(#tdmHead3d)" stroke="rgba(15,23,42,0.22)" stroke-width="1"/>
    <ellipse cx="25" cy="21" rx="8" ry="3.2" fill="#ffffff" opacity="0.65"/>
    <ellipse cx="18.5" cy="40" rx="4" ry="2.2" fill="${cheek}" opacity="0.48"/>
    <ellipse cx="45.5" cy="40" rx="4" ry="2.2" fill="${cheek}" opacity="0.48"/>
    ${brows}${eyes}${mouth}${puff}
  </svg>`;
}

/** @type {Record<MascotAction, { mood: 'cute' | 'funny' | 'angry', text: string, say: string, priority: number, speakByDefault: boolean }>} */
export const ACTION_REACTIONS = {
  idle:      { mood: 'cute',  text: 'Ready!',                   say: '',                         priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  click:     { mood: 'cute',  text: 'Boop!',                    say: 'Boop!',                    priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  scroll:    { mood: 'cute',  text: 'Weeee~',                   say: '',                         priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  zoom:      { mood: 'funny', text: 'WHOA!',                    say: 'Whoa!',                    priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  navigate:  { mood: 'funny', text: 'On my way!',               say: 'On my way!',               priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  select:    { mood: 'cute',  text: 'Ooh shiny!',               say: '',                         priority: SPEECH_PRIORITY.decorative, speakByDefault: false },
  typed:     { mood: 'cute',  text: 'Text entered.',            say: 'Text entered.',            priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  listening: { mood: 'cute',  text: "I'm listening.",           say: "I'm listening.",           priority: SPEECH_PRIORITY.action,     speakByDefault: false },
  found:     { mood: 'cute',  text: 'Found it!',                say: 'Found it!',                priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  working:   { mood: 'cute',  text: 'Working on it.',           say: 'Working on it.',           priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  success:   { mood: 'cute',  text: 'Done!',                    say: 'Done!',                    priority: SPEECH_PRIORITY.action,     speakByDefault: true },
  complete:  { mood: 'cute',  text: 'All done!',                say: 'All done!',                priority: SPEECH_PRIORITY.complete,   speakByDefault: true },
  recovery:  { mood: 'funny', text: 'Let me try another way.',  say: 'Let me try another way.',  priority: SPEECH_PRIORITY.recovery,   speakByDefault: true },
  error:     { mood: 'angry', text: 'Oops, something went wrong.', say: 'Oops, something went wrong.', priority: SPEECH_PRIORITY.error, speakByDefault: true },
  approval:  { mood: 'angry', text: 'Please confirm.',          say: 'Please confirm.',          priority: SPEECH_PRIORITY.approval,   speakByDefault: true },
  cancelled: { mood: 'cute',  text: 'Stopped.',                 say: 'Stopped.',                 priority: SPEECH_PRIORITY.action,     speakByDefault: true },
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
 * Create a live animated mascot controller with optional browser SpeechSynthesis voice.
 * @param {ShadowRoot} shadowRoot
 */
export function createAnimeMascot(shadowRoot) {
  const style = document.createElement('style');
  style.textContent = MASCOT_CSS;
  shadowRoot.appendChild(style);

  const wrap = document.createElement('div');
  wrap.className = 'tdm-mascot-wrap';
  wrap.setAttribute('aria-hidden', 'true');

  const bubble = document.createElement('div');
  bubble.className = 'tdm-mascot-bubble';
  const stage = document.createElement('div');
  stage.className = 'tdm-mascot-stage';
  stage.innerHTML = buildMascotSvg('cute');
  const shadowEl = document.createElement('div');
  shadowEl.className = 'tdm-mascot-shadow';

  wrap.appendChild(bubble);
  wrap.appendChild(stage);
  wrap.appendChild(shadowEl);
  shadowRoot.appendChild(wrap);

  let enabled = false;
  let pausedForInput = false;
  /** @type {MascotMood} */
  let preferredMood = 'auto';
  let voiceCfg = normalizeMascotVoiceConfig({});
  let currentSpeechPriority = 0;
  let speechGen = 0;
  let lastSpokenAt = 0;
  let lastSpokenText = '';
  /** @type {any} */
  let hideTimer = null;
  /** @type {any} */
  let actTimer = null;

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

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelSpeech();
    });
  }

  /** @param {boolean} on */
  function setEnabled(on) {
    enabled = Boolean(on);
    wrap.classList.toggle('enabled', enabled);
    if (!enabled) cancelSpeech();
  }

  /** @param {MascotMood} mood */
  function setMood(mood) {
    preferredMood = mood === 'cute' || mood === 'funny' || mood === 'angry' ? mood : 'auto';
    stage.innerHTML = buildMascotSvg(preferredMood === 'auto' ? 'cute' : preferredMood);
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
   * Speak short non-sensitive feedback with priority preemption, anti-overlap, and mouth sync.
   * @param {string} text
   * @param {number} [priority]
   */
  function speak(text, priority = SPEECH_PRIORITY.action) {
    const clean = String(text || '').trim().slice(0, 80);
    if (!clean || !enabled || !voiceCfg.speak || pausedForInput || !hasSynth()) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;

    const now = Date.now();
    // Debounce identical repeated speech within 700ms
    if (clean === lastSpokenText && now - lastSpokenAt < 700) return false;
    // Do not interrupt higher-priority speech with lower-priority chatter
    if (window.speechSynthesis.speaking && priority < currentSpeechPriority) return false;

    cancelSpeech();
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
        if (gen !== speechGen) return;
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
   * Play a reaction animation for a live UI action and optionally speak short safe feedback.
   * @param {MascotAction} action
   * @param {string} [customText]
   * @param {{ speak?: boolean }} [opts]
   */
  function react(action, customText = '', opts = {}) {
    if (!enabled) return;
    const preset = ACTION_REACTIONS[action] || ACTION_REACTIONS.click;
    const mood = preferredMood === 'auto' ? preset.mood : preferredMood;
    wrap.className = `tdm-mascot-wrap enabled mood-${mood}`;
    stage.innerHTML = buildMascotSvg(mood);
    stage.className = 'tdm-mascot-stage';
    void stage.offsetWidth;
    stage.classList.add(`act-${action}`);
    const label = customText || preset.text;
    bubble.textContent = label;
    bubble.classList.add('show');
    clearTimeout(actTimer);
    clearTimeout(hideTimer);
    actTimer = setTimeout(() => { stage.classList.remove(`act-${action}`); }, 580);
    hideTimer = setTimeout(() => { bubble.classList.remove('show'); }, 1400);

    const shouldSpeak = opts.speak !== undefined ? opts.speak : preset.speakByDefault;
    if (shouldSpeak && preset.say) {
      speak(preset.say, preset.priority);
    }
  }

  return {
    setEnabled,
    setMood,
    setVoiceConfig,
    setPausedForInput,
    speak,
    cancelSpeech,
    react,
    isEnabled: () => enabled,
    isSpeakingEnabled: () => voiceCfg.speak,
    getVoiceConfig: () => ({ ...voiceCfg }),
  };
}
