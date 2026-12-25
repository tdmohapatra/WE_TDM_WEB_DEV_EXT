/* ── Centralized Structured Mascot Event Controller ──
   Normalizes Star Agent execution events into validated mascot reactions so only
   genuinely verified actions trigger success/complete animations or speech, and
   cancelled tasks never emit stale late reactions. Zero dependencies. */

/**
 * @typedef {'action:target-found' | 'action:started' | 'action:verified' | 'action:failed' | 'action:cancelled' | 'task:completed' | 'task:failed'} MascotEventType
 * @typedef {{ x: number, y: number, width: number, height: number }} MascotEventRect
 * @typedef {{
 *   event: MascotEventType,
 *   taskId?: string,
 *   stepId?: string,
 *   action?: string,
 *   frameId?: number,
 *   rect?: MascotEventRect | null,
 *   verified?: boolean,
 *   label?: string,
 *   decorative?: boolean,
 *   speak?: boolean,
 * }} MascotEventPayload
 */

export const MASCOT_EVENT_TYPES = Object.freeze([
  'action:target-found',
  'action:started',
  'action:verified',
  'action:failed',
  'action:cancelled',
  'task:completed',
  'task:failed',
]);

/**
 * Normalize & validate a structured mascot event payload.
 * @param {MascotEventType} event
 * @param {Partial<MascotEventPayload>} [fields]
 * @returns {MascotEventPayload}
 */
export function buildMascotEvent(event, fields = {}) {
  const safeRect =
    fields.rect &&
    Number.isFinite(fields.rect.x) &&
    Number.isFinite(fields.rect.y) &&
    Number.isFinite(fields.rect.width) &&
    Number.isFinite(fields.rect.height) &&
    fields.rect.width > 0 &&
    fields.rect.height > 0
      ? {
          x: Math.round(fields.rect.x),
          y: Math.round(fields.rect.y),
          width: Math.round(fields.rect.width),
          height: Math.round(fields.rect.height),
        }
      : null;

  return {
    event,
    taskId: String(fields.taskId || ''),
    stepId: String(fields.stepId || ''),
    action: String(fields.action || ''),
    frameId: Number.isInteger(fields.frameId) ? Number(fields.frameId) : 0,
    rect: safeRect,
    verified: Boolean(fields.verified),
    label: String(fields.label || '').trim().slice(0, 60),
    decorative: Boolean(fields.decorative),
    speak: fields.speak !== undefined ? Boolean(fields.speak) : undefined,
  };
}

/**
 * Map a validated mascot event onto the visual action name and text bubble.
 * Ensures unverified actions NEVER produce celebratory 'success' or 'complete' reactions.
 * @param {MascotEventPayload} payload
 * @returns {{ mascotAction: string, text: string, speak: boolean | undefined }}
 */
export function mapEventToMascotAction(payload) {
  const actLower = String(payload.action || '').toLowerCase();
  const isDropdown = /select|combo|listbox|dropdown/.test(actLower);
  const isFill = /fill|type|input|typed/.test(actLower);
  const isCheck = /check|toggle|radio/.test(actLower);
  const isNav = /nav|tab|url|switch/.test(actLower);

  switch (payload.event) {
    case 'action:target-found':
      return {
        mascotAction: isDropdown ? 'point' : 'found',
        text: payload.label || (isDropdown ? 'Found dropdown' : 'Found it!'),
        speak: payload.decorative ? false : payload.speak,
      };
    case 'action:started':
      return {
        mascotAction: isDropdown ? 'point' : isFill ? 'working' : isCheck ? 'hop' : isNav ? 'navigate' : 'click',
        text: payload.label || '',
        speak: payload.decorative ? false : payload.speak,
      };
    case 'action:verified':
      if (!payload.verified) {
        return {
          mascotAction: 'error',
          text: payload.label || 'Not verified.',
          speak: payload.decorative ? false : payload.speak,
        };
      }
      return {
        mascotAction: isDropdown ? 'point' : isFill ? 'typed' : isCheck ? 'hop' : 'success',
        text: payload.label || (isFill ? 'Text entered.' : 'Done!'),
        speak: payload.decorative ? false : payload.speak,
      };
    case 'action:failed':
      return {
        mascotAction: 'error',
        text: payload.label || 'Oops, something went wrong.',
        speak: payload.decorative ? false : payload.speak,
      };
    case 'action:cancelled':
      return {
        mascotAction: 'cancelled',
        text: payload.label || 'Stopped.',
        speak: payload.decorative ? false : payload.speak,
      };
    case 'task:completed':
      if (!payload.verified) {
        return {
          mascotAction: 'idle',
          text: payload.label || 'Finished (unverified).',
          speak: false,
        };
      }
      return {
        mascotAction: 'complete',
        text: payload.label || 'All done!',
        speak: payload.decorative ? false : payload.speak,
      };
    case 'task:failed':
      return {
        mascotAction: 'error',
        text: payload.label || 'Task failed.',
        speak: payload.decorative ? false : payload.speak,
      };
    default:
      return { mascotAction: 'idle', text: payload.label || '', speak: false };
  }
}

/**
 * Create a centralized mascot event controller enforcing verified-only success
 * and task cancellation fences.
 * @param {{
 *   getMascot: () => any,
 *   isEnabled?: () => boolean,
 * }} opts
 */
export function createMascotEventController(opts) {
  /** @type {Set<string>} */
  const cancelledTasks = new Set();

  /**
   * @param {MascotEventType} eventType
   * @param {Partial<MascotEventPayload>} [fields]
   */
  function emit(eventType, fields = {}) {
    if (opts.isEnabled && !opts.isEnabled()) return false;
    const mascot = opts.getMascot?.();
    if (!mascot || !mascot.isEnabled?.()) return false;

    const payload = buildMascotEvent(eventType, fields);

    // Block stale events emitted for a task that was already cancelled
    if (payload.taskId && cancelledTasks.has(payload.taskId) && payload.event !== 'action:cancelled') {
      return false;
    }

    if (payload.event === 'action:cancelled') {
      if (payload.taskId) cancelledTasks.add(payload.taskId);
      mascot.stop?.();
      const mappedCancel = mapEventToMascotAction(payload);
      mascot.react?.(mappedCancel.mascotAction, mappedCancel.text, {
        speak: mappedCancel.speak,
        decorative: payload.decorative,
      });
      return true;
    }

    const mapped = mapEventToMascotAction(payload);
    const reactOpts = {
      speak: mapped.speak,
      decorative: payload.decorative,
    };

    if (payload.rect) {
      mascot.moveToRect?.(payload.rect, mapped.mascotAction, mapped.text, reactOpts);
    } else {
      mascot.react?.(mapped.mascotAction, mapped.text, reactOpts);
    }
    return true;
  }

  /** @param {string} [taskId] */
  function cancelTask(taskId = '') {
    if (taskId) {
      cancelledTasks.add(taskId);
      if (cancelledTasks.size > 40) {
        const first = cancelledTasks.values().next().value;
        if (first) cancelledTasks.delete(first);
      }
    }
    return emit('action:cancelled', { taskId, label: 'Stopped.', speak: false });
  }

  /** @param {string} taskId */
  function resetTask(taskId) {
    if (taskId) cancelledTasks.delete(taskId);
  }

  function clear() {
    cancelledTasks.clear();
  }

  return { emit, cancelTask, resetTask, clear };
}
