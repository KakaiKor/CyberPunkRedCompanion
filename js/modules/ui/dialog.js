// js/modules/ui/dialog.js
// Единые модальные окна сообщений в стиле приложения (таро-скин):
// вместо нативных alert/confirm/prompt.
//
// Использование:
//   import { dialogAlert, dialogConfirm, dialogPrompt } from './modules/ui/dialog.js';
//   await dialogAlert('Текст сообщения', { title: 'Готово', kind: 'success' });
//   if (await dialogConfirm('Удалить?', { title: 'Подтверждение', kind: 'warning' })) { ... }
//   const value = await dialogPrompt('Сколько?', { title: 'Ввод', value: '10' });

import { icon } from './icons.js';

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);

const KIND_STYLES = {
    info: { icon: 'sparkles', color: 'var(--accent)', rgb: 'var(--accent-rgb)' },
    success: { icon: 'check', color: 'var(--ip)', rgb: '61, 220, 151' },
    warning: { icon: 'zap', color: 'var(--warn)', rgb: '251, 191, 36' },
    error: { icon: 'info', color: 'var(--hp)', rgb: '255, 92, 119' },
    question: { icon: 'question', color: 'var(--accent)', rgb: 'var(--accent-rgb)' }
};

const queue = [];
let active = null;
let lastFocused = null;

function ensureLayer() {
    let layer = document.getElementById('cprDialogLayer');
    if (!layer) {
        layer = document.createElement('div');
        layer.id = 'cprDialogLayer';
        layer.className = 'cpr-dialog-layer';
        layer.hidden = true;
        layer.addEventListener('click', onLayerClick);
        layer.addEventListener('keydown', onLayerKeydown);
        document.body.appendChild(layer);
    }
    return layer;
}

function currentDialog() {
    return active ? active : null;
}

function onLayerClick(e) {
    const dlg = currentDialog();
    if (!dlg) return;
    if (e.target.closest('[data-dialog-confirm]')) {
        finish(active && { ok: true, value: readInputValue() });
        return;
    }
    if (e.target.closest('[data-dialog-cancel]') || e.target.closest('[data-dialog-close]')) {
        finish(active && { ok: false, value: null });
        return;
    }
    if (e.target.matches('[data-dialog-backdrop]') && !dlg.options.locked) {
        finish(active && { ok: false, value: null });
    }
}

function onLayerKeydown(e) {
    const dlg = currentDialog();
    if (!dlg) return;
    if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!dlg.options.locked) finish(active && { ok: false, value: null });
        return;
    }
    if (e.key === 'Tab') {
        const focusables = [...dlg.root.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')]
            .filter((el) => el.offsetParent !== null);
        if (!focusables.length) {
            e.preventDefault();
            return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
        return;
    }
    if (e.key === 'Enter' && (e.target.matches('[data-dialog-confirm]') || e.target.matches('.cpr-dialog-field input'))) {
        e.preventDefault();
        finish(active && { ok: true, value: readInputValue() });
    }
}

function readInputValue() {
    const dlg = currentDialog();
    const input = dlg?.root?.querySelector('.cpr-dialog-field input');
    return input ? input.value : null;
}

function renderDialog(options) {
    const layer = ensureLayer();
    const kind = KIND_STYLES[options.kind] ? options.kind : 'info';
    const style = KIND_STYLES[kind];
    const title = options.title || (options.mode === 'confirm' ? 'Подтверждение' : options.mode === 'prompt' ? 'Ввод' : 'Сообщение');
    const confirmText = options.confirmText || (options.mode === 'prompt' ? 'Применить' : options.mode === 'confirm' ? 'Подтвердить' : 'Понятно');
    const cancelText = options.cancelText || 'Отмена';
    const showCancel = options.mode === 'confirm' || options.mode === 'prompt';
    const messageHtml = esc(options.message || '').replace(/\n/g, '<br>');
    const inputHtml = options.mode === 'prompt' ? `
        <label class="cpr-dialog-field">
            ${options.inputLabel ? `<span class="cpr-dialog-field-label">${esc(options.inputLabel)}</span>` : ''}
            <input type="${options.inputType === 'number' ? 'number' : 'text'}"
                   value="${esc(options.value ?? '')}"
                   ${options.inputType === 'number' ? 'step="1"' : ''}
                   autocomplete="off">
        </label>` : '';

    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.documentElement.classList.add('cpr-dialog-open');

    layer.hidden = false;
    layer.style.setProperty('--dlg-color', style.color);
    layer.style.setProperty('--dlg-rgb', style.rgb);
    layer.innerHTML = `
        <div class="cpr-dialog-backdrop" data-dialog-backdrop></div>
        <div class="cpr-dialog" role="dialog" aria-modal="true" aria-labelledby="cprDialogTitle" aria-describedby="cprDialogMessage" data-kind="${kind}" data-mode="${options.mode}">
            <span class="cpr-dialog-glow" aria-hidden="true"></span>
            <header class="cpr-dialog-head">
                <span class="cpr-dialog-icon" aria-hidden="true">${icon(style.icon, { size: 20 })}</span>
                <div class="cpr-dialog-heading">
                    <span class="cpr-dialog-eyebrow">${icon('sparkles', { size: 11 })} Cyberpunk RED · Система</span>
                    <h3 class="cpr-dialog-title" id="cprDialogTitle">${esc(title)}</h3>
                </div>
                ${options.locked ? '' : `<button type="button" class="cpr-dialog-close" data-dialog-close aria-label="Закрыть">${icon('x', { size: 16 })}</button>`}
            </header>
            <div class="cpr-dialog-body">
                <p class="cpr-dialog-message" id="cprDialogMessage">${messageHtml}</p>
                ${inputHtml}
            </div>
            <footer class="cpr-dialog-foot">
                ${showCancel ? `<button type="button" class="cpr-dialog-btn cpr-dialog-btn--ghost" data-dialog-cancel>${esc(cancelText)}</button>` : ''}
                <button type="button" class="cpr-dialog-btn cpr-dialog-btn--primary" data-dialog-confirm>${esc(confirmText)}</button>
            </footer>
        </div>`;

    active.root = layer.querySelector('.cpr-dialog');
    active.mode = options.mode;
    active.kind = kind;
    // Фокус — на поле ввода (prompt) или на основной кнопке.
    requestAnimationFrame(() => {
        const target = layer.querySelector('.cpr-dialog-field input') || layer.querySelector('[data-dialog-confirm]');
        target?.focus();
    });
}

function finish(result) {
    const dlg = active;
    if (!dlg) return;
    active = null;
    const layer = ensureLayer();
    layer.hidden = true;
    layer.innerHTML = '';
    if (!queue.length) document.documentElement.classList.remove('cpr-dialog-open');

    if (lastFocused && document.contains(lastFocused)) {
        try { lastFocused.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }

    if (dlg.mode === 'alert') {
        dlg.resolve(undefined);
    } else if (dlg.mode === 'confirm') {
        dlg.resolve(Boolean(result && result.ok));
    } else {
        dlg.resolve(result && result.ok ? result.value : null);
    }

    if (queue.length) {
        show(queue.shift());
    }
}

function show(entry) {
    active = entry;
    renderDialog(entry.options);
}

function open(options) {
    return new Promise((resolve) => {
        const entry = { options, mode: options.mode || 'alert', resolve, root: null };
        if (active) {
            queue.push(entry);
            return;
        }
        show(entry);
    });
}

export function dialogAlert(message, opts = {}) {
    return open({ ...opts, message, mode: 'alert' });
}

export function dialogConfirm(message, opts = {}) {
    return open({ ...opts, message, mode: 'confirm', kind: opts.kind || 'question' });
}

export function dialogPrompt(message, opts = {}) {
    return open({ ...opts, message, mode: 'prompt', kind: opts.kind || 'question' });
}

// Удобный глобальный доступ для остальных модулей (постепенная замена нативных alert/confirm).
if (typeof window !== 'undefined') {
    window.cprDialog = { alert: dialogAlert, confirm: dialogConfirm, prompt: dialogPrompt };
}
