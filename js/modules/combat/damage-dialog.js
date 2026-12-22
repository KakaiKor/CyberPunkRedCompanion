// js/modules/combat/damage-dialog.js
// Фирменное модальное окно получения урона + итоговое окно порогов ПЗ
// (тяжёлое / смертельное ранение). Заменяет нативные prompt/alert.

import { icon } from '../ui/icons.js';
import { dialogAlert } from '../ui/dialog.js';

const PRESETS = [5, 10, 15, 20];

let active = null;
let lastFocused = null;
let keyHandler = null;

function getLayer() {
    return document.getElementById('damageDialogLayer');
}

function ensureLayer() {
    let layer = getLayer();
    if (!layer) {
        layer = document.createElement('div');
        layer.id = 'damageDialogLayer';
        layer.className = 'cpr-dialog-layer dmg-layer';
        layer.hidden = true;
        document.body.appendChild(layer);
    }
    return layer;
}

function clampInt(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.floor(num));
}

export function calcDamageState({ currentHp, maxHp, damage }) {
    const max = Math.max(1, clampInt(maxHp));
    const current = Math.max(0, Math.min(max, clampInt(currentHp)));
    const dmg = clampInt(damage);
    const severe = Math.ceil(max / 2);
    const nextHp = Math.max(0, current - dmg);
    const valid = dmg > 0;
    const mortal = valid && nextHp <= 0;
    const severeNow = valid && !mortal && nextHp <= severe;
    const alreadySevere = current <= severe && current > 0;

    let state = 'idle';
    let status = 'Введите урон';
    let note = 'Укажите целое число больше нуля или выберите быстрый пресет.';
    if (valid) {
        if (mortal) {
            state = 'mortal';
            status = 'Смертельное ранение';
            note = 'ПЗ упадут до 0. Персонаж при смерти — потребуется спасбросок от смерти (d10 + штраф против ТЕЛО).';
        } else if (severeNow) {
            state = 'severe';
            status = 'Тяжёлое ранение';
            note = alreadySevere
                ? `Персонаж уже тяжело ранен: штраф −2 ко всем действиям, пока ПЗ не поднимутся выше ${severe}.`
                : `Порог тяжёлого ранения пройден: штраф −2 ко всем действиям, пока ПЗ не поднимутся выше ${severe}.`;
        } else {
            state = 'ok';
            status = 'В норме';
            note = `Запас ПЗ останется выше порога тяжёлого ранения (${severe}).`;
        }
    }

    return { max, current, damage: dmg, severe, nextHp, valid, state, status, note, mortal, severeNow };
}

function focusables(root) {
    return [...root.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null);
}

function closeDamageDialog(result) {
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
 * Открывает модалку ввода урона.
 * @param {{ currentHp: number, maxHp: number }} options
 * @returns {Promise<number|null>} введённый урон или null при отмене
 */
export function openDamageDialog({ currentHp, maxHp }) {
    if (active) closeDamageDialog(null);

    const layer = ensureLayer();
    const max = Math.max(1, clampInt(maxHp));
    const current = Math.max(0, Math.min(max, clampInt(currentHp)));
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    return new Promise((resolve) => {
        const totalSevere = Math.ceil(max / 2);
        active = { layer, resolve };

        layer.innerHTML = `
            <div class="cpr-dialog-backdrop" data-dmg-backdrop></div>
            <div class="cpr-dialog dmg-dialog" role="dialog" aria-modal="true" aria-labelledby="dmgDialogTitle" aria-describedby="dmgDialogNote" data-kind="damage" data-state="idle">
                <span class="cpr-dialog-glow" aria-hidden="true"></span>
                <header class="cpr-dialog-head">
                    <span class="cpr-dialog-icon" aria-hidden="true">${icon('explosion', { size: 20 })}</span>
                    <div class="cpr-dialog-heading">
                        <span class="cpr-dialog-eyebrow">${icon('heart', { size: 11 })} Cyberpunk RED · Состояние</span>
                        <h3 class="cpr-dialog-title" id="dmgDialogTitle">Получить урон</h3>
                    </div>
                    <button type="button" class="cpr-dialog-close" data-dmg-cancel aria-label="Закрыть">${icon('x', { size: 16 })}</button>
                </header>
                <div class="cpr-dialog-body dmg-body">
                    <div class="dmg-vitals">
                        <div class="dmg-vitals-top">
                            <span class="dmg-vitals-label">${icon('heart', { size: 12 })} ПЗ персонажа</span>
                            <span class="dmg-vitals-value"><b>${current}</b> / ${max}</span>
                        </div>
                        <div class="dmg-hpbar" aria-hidden="true">
                            <i style="width:${max > 0 ? (current / max) * 100 : 0}%"></i>
                            <span class="dmg-hpbar-mark" style="left:${(totalSevere / max) * 100}%" title="Порог тяжёлого ранения"></span>
                        </div>
                        <div class="dmg-thresholds">
                            <span>${icon('zap', { size: 10 })} Тяжёлое: ПЗ ≤ <b>${totalSevere}</b></span>
                            <span>${icon('skull', { size: 10 })} Смертельное: ПЗ ≤ <b>0</b></span>
                        </div>
                    </div>
                    <label class="dmg-field" for="dmgAmountInput">
                        <span class="dmg-field-label">Сколько урона получить?</span>
                        <div class="dmg-input-row">
                            <span class="dmg-input-prefix" aria-hidden="true">−</span>
                            <input id="dmgAmountInput" type="number" min="0" max="9999" step="1" inputmode="numeric" placeholder="0" autocomplete="off">
                            <span class="dmg-input-suffix">ПЗ</span>
                        </div>
                    </label>
                    <div class="dmg-presets" role="group" aria-label="Быстрый выбор урона">
                        ${PRESETS.map((n) => `<button type="button" class="dmg-preset" data-dmg-preset="${n}">−${n}</button>`).join('')}
                    </div>
                    <div class="dmg-preview" data-dmg-preview data-state="idle" aria-live="polite">
                        <div class="dmg-preview-main">
                            <span class="dmg-preview-label">После урона</span>
                            <span class="dmg-preview-hp"><b data-dmg-next>${current}</b> / ${max} <small>ПЗ</small></span>
                        </div>
                        <span class="dmg-status" data-dmg-status>${icon('activity', { size: 11 })} <span class="dmg-status-text" data-dmg-status-text>Введите урон</span></span>
                        <p class="dmg-preview-note" id="dmgDialogNote" data-dmg-note></p>
                        <div class="dmg-preview-bar" aria-hidden="true"><i data-dmg-nextbar style="width:${max > 0 ? (current / max) * 100 : 0}%"></i></div>
                    </div>
                </div>
                <footer class="cpr-dialog-foot">
                    <button type="button" class="cpr-dialog-btn cpr-dialog-btn--ghost" data-dmg-cancel>Отмена</button>
                    <button type="button" class="cpr-dialog-btn cpr-dialog-btn--primary" data-dmg-confirm disabled>${icon('explosion', { size: 14 })} Применить урон</button>
                </footer>
            </div>`;

        const dialog = layer.querySelector('.dmg-dialog');
        const input = layer.querySelector('#dmgAmountInput');
        const nextEl = layer.querySelector('[data-dmg-next]');
        const nextBar = layer.querySelector('[data-dmg-nextbar]');
        const preview = layer.querySelector('[data-dmg-preview]');
        const statusDot = layer.querySelector('[data-dmg-status]');
        const statusText = layer.querySelector('[data-dmg-status-text]');
        const noteEl = layer.querySelector('[data-dmg-note]');
        const confirmBtn = layer.querySelector('[data-dmg-confirm]');
        const presetBtns = [...layer.querySelectorAll('[data-dmg-preset]')];

        let currentState = calcDamageState({ currentHp: current, maxHp: max, damage: 0 });

        const applyState = (damageValue) => {
            const state = calcDamageState({ currentHp: current, maxHp: max, damage: damageValue });
            currentState = state;
            dialog.dataset.state = state.state;
            layer.dataset.state = state.state;
            preview.dataset.state = state.state;
            nextEl.textContent = String(state.nextHp);
            nextBar.style.width = `${(state.nextHp / state.max) * 100}%`;
            if (statusText) statusText.textContent = state.status;
            if (statusDot) {
                const statusIcon = statusDot.querySelector('.cpr-icon');
                const iconName = state.state === 'mortal' ? 'skull' : state.state === 'severe' ? 'zap' : state.state === 'ok' ? 'check' : 'activity';
                if (statusIcon) {
                    const next = document.createElement('span');
                    next.innerHTML = icon(iconName, { size: 11 });
                    statusIcon.replaceWith(next.firstElementChild);
                }
            }
            if (noteEl) noteEl.textContent = state.note;
            confirmBtn.disabled = !state.valid;
            presetBtns.forEach((btn) => {
                btn.classList.toggle('is-active', state.valid && Number(btn.dataset.dmgPreset) === state.damage);
            });
        };

        const confirm = () => {
            if (!currentState.valid) return;
            const value = currentState.damage;
            closeDamageDialog(value);
        };

        input.addEventListener('input', () => {
            const raw = input.value.trim();
            presetBtns.forEach((b) => b.classList.remove('is-active'));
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
                const value = Number(btn.dataset.dmgPreset) || 0;
                input.value = String(value);
                applyState(value);
                input.focus({ preventScroll: true });
                input.select?.();
            });
        });

        layer.querySelectorAll('[data-dmg-cancel]').forEach((btn) => {
            btn.addEventListener('click', () => closeDamageDialog(null));
        });
        layer.querySelector('[data-dmg-backdrop]')?.addEventListener('click', () => closeDamageDialog(null));
        confirmBtn.addEventListener('click', confirm);

        keyHandler = (e) => {
            if (!active || e.key !== 'Escape' && e.key !== 'Tab') return;
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closeDamageDialog(null);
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
 * Показывает фирменное предупреждение, если урон пересёк порог тяжёлого
 * или смертельного ранения. Возвращает Promise, который завершается
 * после закрытия окна (или сразу, если порог не пересечён).
 */
export function showDamageOutcome({ previousHp, newHp, maxHp }) {
    const max = Math.max(1, clampInt(maxHp));
    const severe = Math.ceil(max / 2);
    const prev = clampInt(previousHp);
    const next = Math.max(0, Math.min(max, clampInt(newHp)));

    if (next <= 0) {
        return dialogAlert(
            `ПЗ персонажа упали до 0 (${prev} → 0 из ${max}).\n\n` +
            'Персонаж при смерти. Требуется спасбросок от смерти: d10 + штраф против ТЕЛО; ' +
            'натуральная 10 — автоматический провал. Каждый следующий бросок увеличивает штраф на +1.',
            {
                title: 'Смертельное ранение',
                kind: 'error',
                confirmText: 'Понятно'
            }
        );
    }

    if (prev > severe && next <= severe) {
        return dialogAlert(
            `ПЗ персонажа: ${next} / ${max} — порог тяжёлого ранения (≤ ${severe}) пройден.\n\n` +
            'Персонаж тяжело ранен: штраф −2 ко всем действиям, пока ПЗ не восстановятся выше порога.',
            {
                title: 'Тяжёлое ранение',
                kind: 'warning',
                confirmText: 'Принято'
            }
        );
    }

    return Promise.resolve();
}
