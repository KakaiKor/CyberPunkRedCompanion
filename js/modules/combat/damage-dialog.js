// js/modules/combat/damage-dialog.js
// Фирменное модальное окно получения урона + итоговое окно порогов ПЗ
// (тяжёлое / смертельное ранение). Заменяет нативные prompt/alert.

import { icon } from '../ui/icons.js';
import { dialogAlert } from '../ui/dialog.js';
import { loadCharacter } from '../../storage.js';
import { getSoloBonuses } from './solo-awareness.js';

const MODE_PRESETS = {
    damage: [5, 10, 15, 20],
    heal: [1, 5, 10]
};
const MODE_UI = {
    damage: {
        title: 'Получить урон',
        icon: 'explosion',
        fieldLabel: 'Сколько урона получить?',
        prefix: '−',
        previewLabel: 'После урона',
        confirmText: 'Применить урон'
    },
    heal: {
        title: 'Восстановить ПЗ',
        icon: 'heart',
        fieldLabel: 'Сколько ПЗ восстановить?',
        prefix: '+',
        previewLabel: 'После лечения',
        confirmText: 'Восстановить ПЗ'
    }
};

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

    return { max, current, damage: dmg, amount: dmg, severe, nextHp, valid, state, status, note, mortal, severeNow };
}

export function calcHealState({ currentHp, maxHp, amount }) {
    const max = Math.max(1, clampInt(maxHp));
    const current = Math.max(0, Math.min(max, clampInt(currentHp)));
    const amt = clampInt(amount);
    const missing = max - current;

    if (missing <= 0) {
        return {
            max, current, amount: amt, nextHp: max, valid: false, state: 'full',
            status: 'ПЗ на максимуме',
            note: 'Здоровье уже полностью восстановлено — лечение не требуется.'
        };
    }
    if (amt <= 0) {
        return {
            max, current, amount: amt, nextHp: current, valid: false, state: 'idle',
            status: 'Введите лечение',
            note: 'Укажите целое число больше нуля или выберите быстрый пресет.'
        };
    }

    const nextHp = Math.min(max, current + amt);
    const restored = nextHp - current;
    const full = nextHp >= max;
    return {
        max, current, amount: amt, nextHp, valid: true,
        state: full ? 'full' : 'heal',
        status: full ? 'Полное восстановление' : 'Лечение',
        note: full
            ? `ПЗ восстановятся до максимума: +${restored} (${current} → ${max}).`
            : `Будет восстановлено ${restored} ПЗ (${current} → ${nextHp}).`
    };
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
 * Открывает модалку работы с ПЗ. По умолчанию доступны и урон, и лечение.
 * @param {{ currentHp: number, maxHp: number, initialMode?: 'damage'|'heal', allowHeal?: boolean }} options
 * @returns {Promise<{ mode: 'damage'|'heal', amount: number, state: string }|null>}
 */
export function openHpDialog({ currentHp, maxHp, initialMode = 'damage', allowHeal = true }) {
    if (active) closeDamageDialog(null);

    const layer = ensureLayer();
    const max = Math.max(1, clampInt(maxHp));
    const current = Math.max(0, Math.min(max, clampInt(currentHp)));
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    return new Promise((resolve) => {
        const totalSevere = Math.ceil(max / 2);
        const missingHp = Math.max(0, max - current);
        const soloDR = Math.max(0, Number(getSoloBonuses(loadCharacter()).damageReduction) || 0);
        active = { layer, resolve };

        layer.innerHTML = `
            <div class="cpr-dialog-backdrop" data-dmg-backdrop></div>
            <div class="cpr-dialog dmg-dialog" role="dialog" aria-modal="true" aria-labelledby="dmgDialogTitle" aria-describedby="dmgDialogNote" data-kind="damage" data-mode="${allowHeal ? initialMode : 'damage'}" data-state="idle">
                <span class="cpr-dialog-glow" aria-hidden="true"></span>
                <header class="cpr-dialog-head">
                    <span class="cpr-dialog-icon" aria-hidden="true">${icon(allowHeal && initialMode === 'heal' ? 'heart' : 'explosion', { size: 20 })}</span>
                    <div class="cpr-dialog-heading">
                        <span class="cpr-dialog-eyebrow">${icon('heart', { size: 11 })} Cyberpunk RED · Состояние</span>
                        <h3 class="cpr-dialog-title" id="dmgDialogTitle">${allowHeal && initialMode === 'heal' ? 'Восстановить ПЗ' : 'Получить урон'}</h3>
                    </div>
                    <button type="button" class="cpr-dialog-close" data-dmg-cancel aria-label="Закрыть">${icon('x', { size: 16 })}</button>
                </header>
                <div class="cpr-dialog-body dmg-body">
                    ${allowHeal ? `
                    <div class="dmg-mode-switch" role="tablist" aria-label="Действие с ПЗ">
                        <button type="button" class="dmg-mode-btn" role="tab" data-dmg-mode="damage" aria-selected="false">${icon('explosion', { size: 13 })} Урон</button>
                        <button type="button" class="dmg-mode-btn" role="tab" data-dmg-mode="heal" aria-selected="false">${icon('heart', { size: 13 })} Лечение</button>
                    </div>` : ''}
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
                    <div class="dmg-presets" role="group" aria-label="Быстрый выбор"></div>
                    ${soloDR > 0 ? `
                    <label class="cold-checkbox-label combat-check dmg-solo-dr" id="dmgSoloDrRow">
                        <input type="checkbox" id="dmgSoloDrCheck">
                        <span class="combat-check-copy">
                            <strong>Отражение повреждений</strong>
                            <small>−${soloDR} к первому получаемому урону в раунде (Боевое чутьё). Введи полный урон — уменьшение применится автоматически.</small>
                        </span>
                    </label>` : ''}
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
        const presetsEl = layer.querySelector('.dmg-presets');
        const titleEl = layer.querySelector('#dmgDialogTitle');
        const headerIconEl = layer.querySelector('.cpr-dialog-icon');
        const fieldLabelEl = layer.querySelector('.dmg-field-label');
        const prefixEl = layer.querySelector('.dmg-input-prefix');
        const previewLabelEl = layer.querySelector('.dmg-preview-label');
        const modeBtns = [...layer.querySelectorAll('[data-dmg-mode]')];
        const drRow = layer.querySelector('#dmgSoloDrRow');
        const drCheck = layer.querySelector('#dmgSoloDrCheck');

        let currentMode = allowHeal && initialMode === 'heal' ? 'heal' : 'damage';
        let currentState = null;

        const buildPresets = () => {
            if (currentMode === 'heal') {
                const items = [];
                for (const n of MODE_PRESETS.heal) {
                    if (n < missingHp) items.push({ value: n, label: `+${n}`, title: `Восстановить ${n} ПЗ` });
                }
                if (missingHp > 0) {
                    items.push({ value: missingHp, label: 'Макс', title: `Восстановить до максимума (+${missingHp} ПЗ)` });
                }
                return items;
            }
            return MODE_PRESETS.damage.map((n) => ({ value: n, label: `−${n}`, title: `Получить ${n} урона` }));
        };

        const renderPresets = () => {
            const items = buildPresets();
            presetsEl.innerHTML = items.length
                ? items.map((item) => `<button type="button" class="dmg-preset" data-dmg-preset="${item.value}" title="${item.title}">${item.label}</button>`).join('')
                : '';
            presetsEl.setAttribute('aria-label', currentMode === 'heal' ? 'Быстрый выбор лечения' : 'Быстрый выбор урона');
        };

        const applyState = (amountValue) => {
            const entered = Math.max(0, Math.floor(Number(amountValue) || 0));
            const drActive = currentMode === 'damage' && !!drCheck && drCheck.checked && soloDR > 0;
            const drApplied = drActive ? Math.min(entered, soloDR) : 0;
            const amount = Math.max(0, entered - drApplied);
            const state = currentMode === 'heal'
                ? calcHealState({ currentHp: current, maxHp: max, amount })
                : calcDamageState({ currentHp: current, maxHp: max, damage: amount });
            if (drApplied > 0) {
                state.note = `Отражение повреждений: −${drApplied} (введено ${entered} → ${amount}). ${state.note}`;
            }
            currentState = state;
            dialog.dataset.state = state.state;
            layer.dataset.state = state.state;
            preview.dataset.state = state.state;
            nextEl.textContent = String(state.nextHp);
            nextBar.style.width = `${(state.nextHp / state.max) * 100}%`;
            if (statusText) statusText.textContent = state.status;
            if (statusDot) {
                const statusIcon = statusDot.querySelector('.cpr-icon');
                let iconName = 'activity';
                if (currentMode === 'heal') {
                    iconName = state.state === 'full' ? 'check' : state.state === 'heal' ? 'heart' : 'activity';
                } else {
                    iconName = state.state === 'mortal' ? 'skull' : state.state === 'severe' ? 'zap' : state.state === 'ok' ? 'check' : 'activity';
                }
                if (statusIcon) {
                    const next = document.createElement('span');
                    next.innerHTML = icon(iconName, { size: 11 });
                    statusIcon.replaceWith(next.firstElementChild);
                }
            }
            if (noteEl) noteEl.textContent = state.note;
            confirmBtn.disabled = !state.valid;
            presetsEl.querySelectorAll('[data-dmg-preset]').forEach((btn) => {
                btn.classList.toggle('is-active', state.valid && Number(btn.dataset.dmgPreset) === entered);
            });
        };

        const setMode = (mode, { focusInput = false } = {}) => {
            if (!allowHeal) mode = 'damage';
            currentMode = mode === 'heal' ? 'heal' : 'damage';
            const ui = MODE_UI[currentMode];
            dialog.dataset.mode = currentMode;
            layer.dataset.mode = currentMode;
            modeBtns.forEach((btn) => {
                const active = btn.dataset.dmgMode === currentMode;
                btn.classList.toggle('is-active', active);
                btn.setAttribute('aria-selected', active ? 'true' : 'false');
            });
            if (titleEl) titleEl.textContent = ui.title;
            if (headerIconEl) headerIconEl.innerHTML = icon(ui.icon, { size: 20 });
            if (fieldLabelEl) fieldLabelEl.textContent = ui.fieldLabel;
            if (prefixEl) prefixEl.textContent = ui.prefix;
            if (previewLabelEl) previewLabelEl.textContent = ui.previewLabel;
            if (drRow) drRow.style.display = currentMode === 'damage' ? '' : 'none';
            if (drCheck && currentMode !== 'damage') drCheck.checked = false;
            confirmBtn.innerHTML = `${icon(ui.icon, { size: 14 })} ${ui.confirmText}`;
            input.value = '';
            input.placeholder = '0';
            renderPresets();
            applyState(0);
            if (focusInput) {
                requestAnimationFrame(() => {
                    input.focus({ preventScroll: true });
                    input.select?.();
                });
            }
        };

        const confirm = () => {
            if (!currentState || !currentState.valid) return;
            closeDamageDialog({
                mode: currentMode,
                amount: currentState.amount,
                state: currentState.state
            });
        };

        input.addEventListener('input', () => {
            const raw = input.value.trim();
            applyState(raw === '' ? 0 : parseInt(raw, 10));
        });

        drCheck?.addEventListener('change', () => {
            const raw = input.value.trim();
            applyState(raw === '' ? 0 : parseInt(raw, 10));
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                confirm();
            }
        });

        presetsEl.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-dmg-preset]');
            if (!btn) return;
            const value = Number(btn.dataset.dmgPreset) || 0;
            input.value = String(value);
            applyState(value);
            input.focus({ preventScroll: true });
            input.select?.();
        });

        modeBtns.forEach((btn, idx) => {
            btn.addEventListener('click', () => setMode(btn.dataset.dmgMode, { focusInput: true }));
            btn.addEventListener('keydown', (e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                const dir = e.key === 'ArrowRight' ? 1 : -1;
                const nextBtn = modeBtns[(idx + dir + modeBtns.length) % modeBtns.length];
                setMode(nextBtn.dataset.dmgMode);
                nextBtn.focus({ preventScroll: true });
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
        setMode(currentMode);
        layer.hidden = false;
        requestAnimationFrame(() => {
            input.focus({ preventScroll: true });
            input.select?.();
        });
    });
}

/**
 * Открывает модалку ввода урона (совместимый API для карточки персонажа).
 * @param {{ currentHp: number, maxHp: number }} options
 * @returns {Promise<number|null>} введённый урон или null при отмене
 */
export async function openDamageDialog({ currentHp, maxHp }) {
    const result = await openHpDialog({ currentHp, maxHp, initialMode: 'damage', allowHeal: false });
    return result ? result.amount : null;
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
