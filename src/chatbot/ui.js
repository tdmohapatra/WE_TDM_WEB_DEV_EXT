/* ── Chatbot UI Helpers: Removable Context Chips & Font Size Presets ── */
import { el, clearEl } from '../popup/dom.js';

/** @type {Record<string, { label: string, sizePx: number }>} */
export const FONT_SIZE_PRESETS = {
  smallest: { label: 'Smallest', sizePx: 11 },
  small:    { label: 'Small',    sizePx: 12 },
  normal:   { label: 'Normal',   sizePx: 13.5 },
  medium:   { label: 'Medium',   sizePx: 15 },
  large:    { label: 'Large',    sizePx: 17 },
  largest:  { label: 'Largest',  sizePx: 19 },
};

/**
 * Resolve CSS pixel size for a font preset key.
 * @param {string} key
 * @returns {number}
 */
export function resolveFontSizePx(key) {
  return (FONT_SIZE_PRESETS[key] || FONT_SIZE_PRESETS.normal).sizePx;
}

export const DEFAULT_CONTEXT_CHIPS = [
  { id: 'activeTab', label: 'Active Tab' },
  { id: 'selectedReq', label: 'Selected Request' },
  { id: 'pageErrors', label: 'Page Errors' },
  { id: 'domSelection', label: 'DOM Selection' },
];

/**
 * Renders interactive removable/restorable context chips above the prompt input.
 * @param {HTMLElement} container
 */
export function createContextChipsController(container) {
  const enabled = new Set(DEFAULT_CONTEXT_CHIPS.map((c) => c.id));

  function render() {
    clearEl(container);
    for (const chip of DEFAULT_CONTEXT_CHIPS) {
      const active = enabled.has(chip.id);
      const pill = el(
        'span',
        {
          class: `gcb-ctx-chip ${active ? 'active' : 'muted'}`,
          title: active ? `Click × to detach ${chip.label}` : `Click to attach ${chip.label}`,
        },
        [
          el('button', {
            type: 'button',
            class: 'gcb-ctx-lbl',
            text: chip.label,
            onClick: () => {
              if (!enabled.has(chip.id)) {
                enabled.add(chip.id);
                render();
              }
            },
          }),
          active
            ? el('button', {
                type: 'button',
                class: 'gcb-ctx-x',
                'aria-label': `Remove ${chip.label} context`,
                text: '×',
                onClick: () => {
                  enabled.delete(chip.id);
                  render();
                },
              })
            : null,
        ]
      );
      container.appendChild(pill);
    }
  }

  render();
  return {
    isEnabled: (/** @type {string} */ id) => enabled.has(id),
    getEnabledIds: () => Array.from(enabled),
    render,
  };
}
