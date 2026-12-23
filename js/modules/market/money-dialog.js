// js/modules/market/money-dialog.js
// Брендированная модалка пополнения баланса эдди + применение пополнения.
// Используется плиткой «Деньги» на «Основном» и кнопкой в инвентаре.

import { icon } from '../ui/icons.js';
import { loadCharacter, saveCharacter } from '../../storage.js';
import { dialogAlert } from '../ui/dialog.js';

export const MONEY_TOPUP_PRESETS = [100, 500, 1000, 5000];
export const MONEY_TOPUP_MAX = 100000000;

let active = null;
let lastFocused = null;
let keyHandler = null;

const fmtMoney = (value) => Math.max(0, Math.floor(Number(value) || 0)).toLocaleString('ru-RU');

function getLayer() {
    return document.getElementById('moneyDialogLayer');
}

function ensureLayer() {
    let layer = getLayer();
    if (!layer) {
        layer = document.createElement('div');
        layer.id = 'moneyDialogLayer';
        layer.className = 'cpr-dialog-layer money-layer';
        layer.hidden = true;
        document.body.appendChild(layer);
    }
    return layer;
}

function focusables(root) {
    return [...root.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null);
}

export function calcTopUpState({ currentMoney, amount, maxAmount = MONEY_TOPUP_MAX }) {
    const current = Math.max(0, Math.floor(Number(currentMoney) || 0));
    const max = Math.max(1, Math.floor(Number(maxAmount) || MONEY_TOPUP_MAX));
    const raw = Math.floor(Number(amount) || 0);

    if (raw <= 0) {
        return {
            current, amount: raw, next: current, valid: false, state: 'idle',
            status: 'Введите сумму',
            note: 'Укажите целое число больше нуля или выберите быстрый пресет.'
        };
    }
    if (raw > max) {
        return {
            current, amount: raw, next: current, valid: false, state: 'error',
            status: 'Слишком большая сумма',
            note: `За одно пополнение можно добавить не более ${fmtMoney(max)} eb.`
        };
    }

    const next = current + raw;
    return {
        current, amount: raw, next, valid: true, state: 'ok',
        status: 'Пополнение',
        note: `На счёт будет добавлено ${fmtMoney(raw)} eb (${fmtMoney(current)} → ${fmtMoney(next)}).`
    };
}

function closeMoneyDialog(result) {
    if (!active) return;
    const { resolve, layer } = active;
    active = null;
    layer.hidden = true;
    layer.innerHTML = '';
    layer.removeAttribute('data-state');
    document.documentElement.classList.remove('cpr-dialog-open');
    if (keyHandler) {
        document.removeEventListener('keydown', keyHandler, true);
        keyHandler = null;
    }
    if (lastFocused && document.contains(lastFocused)) {
        try { lastFocused.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    lastFocused = null;
    resolve(result);
}

/**
 * Открывает модалку ручного пополнения баланса.
 * @param {{ currentMoney: number, maxAmount?: number }} options
 * @returns {Promise<number|null>} добавленная сумма или null при отмене
 */
export function openMoneyTopUpDialog({ currentMoney, maxAmount = MONEY_TOPUP_MAX }) {
    if (active) closeMoneyDialog(null);

    const layer = ensureLayer();
    const current = Math.max(0, Math.floor(Number(currentMoney) || 0));
    const max = Math.max(1, Math.floor(Number(maxAmount) || MONEY_TOPUP_MAX));
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    return new Promise((resolve) => {
        active = { layer, resolve };

        layer.innerHTML = `
            <div class="cpr-dialog-backdrop" data-money-backdrop></div>
            <div class="cpr-dialog money-dialog" role="dialog" aria-modal="true" aria-labelledby="moneyDialogTitle" aria-describedby="moneyDialogNote" data-state="idle">
                <span class="cpr-dialog-glow" aria-hidden="true"></span>
                <header class="cpr-dialog-head">
                    <span class="cpr-dialog-icon" aria-hidden="true">${icon('coin', { size: 20 })}</span>
                    <div class="cpr-dialog-heading">
                        <span class="cpr-dialog-eyebrow">${icon('sparkles', { size: 11 })} Cyberpunk RED · Эдди</span>
                        <h3 class="cpr-dialog-title" id="moneyDialogTitle">Пополнить счёт</h3>
                    </div>
                    <button type="button" class="cpr-dialog-close" data-money-cancel aria-label="Закрыть">${icon('x', { size: 16 })}</button>
                </header>
                <div class="cpr-dialog-body money-body">
                    <div class="money-balance">
                        <div class="money-balance-top">
                            <span class="money-balance-label">${icon('coin', { size: 12 })} Текущий баланс</span>
                            <span class="money-balance-value"><b>${fmtMoney(current)}</b> <small>eb</small></span>
                        </div>
                    </div>
                    <label class="money-field" for="moneyAmountInput">
                        <span class="money-field-label">Сколько эдди добавить?</span>
                        <div class="money-input-row">
                            <span class="money-input-prefix" aria-hidden="true">+</span>
                            <input id="moneyAmountInput" type="number" min="1" max="${max}" step="1" inputmode="numeric" placeholder="0" autocomplete="off">
                            <span class="money-input-suffix">eb</span>
                        </div>
                    </label>
                    <div class="money-presets" role="group" aria-label="Быстрый выбор суммы">
                        ${MONEY_TOPUP_PRESETS.filter((n) => n <= max).map((n) => `<button type="button" class="money-preset" data-money-preset="${n}" title="Добавить ${fmtMoney(n)} eb">+${fmtMoney(n)}</button>`).join('')}
                    </div>
                    <div class="money-preview" data-money-preview data-state="idle" aria-live="polite">
                        <div class="money-preview-main">
                            <span class="money-preview-label">Новый баланс</span>
                            <span class="money-preview-value"><b data-money-next>${fmtMoney(current)}</b> <small>eb</small></span>
                        </div>
                        <span class="money-status" data-money-status>${icon('activity', { size: 11 })} <span class="money-status-text" data-money-status-text>Введите сумму</span></span>
                        <p class="money-preview-note" id="moneyDialogNote" data-money-note></p>
                    </div>
                </div>
                <footer class="cpr-dialog-foot">
                    <button type="button" class="cpr-dialog-btn cpr-dialog-btn--ghost" data-money-cancel>Отмена</button>
                    <button type="button" class="cpr-dialog-btn cpr-dialog-btn--primary" data-money-confirm disabled>${icon('plus', { size: 14 })} Пополнить</button>
                </footer>
            </div>`;

        const dialog = layer.querySelector('.money-dialog');
        const input = layer.querySelector('#moneyAmountInput');
        const nextEl = layer.querySelector('[data-money-next]');
        const preview = layer.querySelector('[data-money-preview]');
        const statusDot = layer.querySelector('[data-money-status]');
        const statusText = layer.querySelector('[data-money-status-text]');
        const noteEl = layer.querySelector('[data-money-note]');
        const confirmBtn = layer.querySelector('[data-money-confirm]');
        const presetBtns = [...layer.querySelectorAll('[data-money-preset]')];

        let currentState = calcTopUpState({ currentMoney: current, amount: 0, maxAmount: max });

        const applyState = (amountValue) => {
            const amount = Math.max(0, Math.floor(Number(amountValue) || 0));
            const state = calcTopUpState({ currentMoney: current, amount, maxAmount: max });
            currentState = state;
            dialog.dataset.state = state.state;
            layer.dataset.state = state.state;
            preview.dataset.state = state.state;
            nextEl.textContent = fmtMoney(state.next);
            if (statusText) statusText.textContent = state.status;
            if (statusDot) {
                const statusIcon = statusDot.querySelector('.cpr-icon');
                const iconName = state.state === 'ok' ? 'check' : state.state === 'error' ? 'info' : 'activity';
                if (statusIcon) {
                    const next = document.createElement('span');
                    next.innerHTML = icon(iconName, { size: 11 });
                    statusIcon.replaceWith(next.firstElementChild);
                }
            }
            if (noteEl) noteEl.textContent = state.note;
            confirmBtn.disabled = !state.valid;
            presetBtns.forEach((btn) => {
                btn.classList.toggle('is-active', state.valid && Number(btn.dataset.moneyPreset) === state.amount);
            });
        };

        const confirm = () => {
            if (!currentState || !currentState.valid) return;
            closeMoneyDialog(currentState.amount);
        };

        input.addEventListener('input', () => {
            const raw = input.value.trim();
            applyState(raw === '' ? 0 : parseInt(raw, 10));
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                confirm();
            }
        });

        presetBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                const value = Number(btn.dataset.moneyPreset) || 0;
                input.value = String(value);
                applyState(value);
                input.focus({ preventScroll: true });
                input.select?.();
            });
        });

        layer.querySelectorAll('[data-money-cancel]').forEach((btn) => {
            btn.addEventListener('click', () => closeMoneyDialog(null));
        });
        layer.querySelector('[data-money-backdrop]')?.addEventListener('click', () => closeMoneyDialog(null));
        confirmBtn.addEventListener('click', confirm);

        keyHandler = (e) => {
            if (!active || e.key !== 'Escape' && e.key !== 'Tab') return;
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closeMoneyDialog(null);
                return;
            }
            const items = focusables(layer);
            if (!items.length) {
                e.preventDefault();
                return;
            }
            const first = items[0];
            const last = items[items.length - 1];
            if (e.shiftKey && (document.activeElement === first || !layer.contains(document.activeElement))) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (document.activeElement === last || !layer.contains(document.activeElement))) {
                e.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', keyHandler, true);

        document.documentElement.classList.add('cpr-dialog-open');
        layer.hidden = false;
        applyState(0);
        requestAnimationFrame(() => {
            input.focus({ preventScroll: true });
            input.select?.();
        });
    });
}

/**
 * Открывает модалку пополнения и применяет сумму к текущему персонажу.
 * @returns {Promise<{ before: number, after: number, amount: number }|null>}
 */
export async function topUpMoney() {
    const char = loadCharacter();
    if (!char) {
        await dialogAlert('Сначала создайте или загрузите персонажа.', {
            title: 'Персонаж не найден',
            kind: 'warning'
        });
        return null;
    }

    const currentMoney = Math.max(0, Math.floor(Number(char.money) || 0));
    const amount = await openMoneyTopUpDialog({ currentMoney });
    if (!amount) return null;

    // Перечитываем персонажа: за время открытой модалки его могли изменить.
    const fresh = loadCharacter() || char;
    const before = Math.max(0, Math.floor(Number(fresh.money) || 0));
    const after = before + amount;
    fresh.money = after;
    saveCharacter(fresh);
    window.dispatchEvent(new Event('characterUpdated'));
    if (window.inventoryUI && typeof window.inventoryUI.render === 'function') window.inventoryUI.render();
    if (window.shopUI && typeof window.shopUI.render === 'function') window.shopUI.render();
    return { before, after, amount };
}
