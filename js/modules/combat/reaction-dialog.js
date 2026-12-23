// js/modules/combat/reaction-dialog.js
// Брендированное модальное окно проверки реакции NPC (d10 + репутация).
// Заменяет старую модалку на общий стиль cpr-dialog (как урон/деньги).

import { icon } from '../ui/icons.js';
import { dialogAlert } from '../ui/dialog.js';
import { loadCharacter } from '../../storage.js';

export const REACTION_MIN = -5;
export const REACTION_MAX = 10;

let active = null;
let lastFocused = null;
let keyHandler = null;

function clampInt(value, min, max) {
    const num = Math.floor(Number(value) || 0);
    return Math.max(min, Math.min(max, num));
}

function rollD10() {
    return Math.floor(Math.random() * 10) + 1;
}

function getReputation(char) {
    return clampInt(char?.reputation, REACTION_MIN, REACTION_MAX);
}

/**
 * Чистый расчёт реакции NPC по броску d10 и репутации.
 * Сохраняет прежнюю механику: NPC знает о персонаже, если rep > 0 и d10 < rep.
 */
export function calcNpcReaction({ reputation = 0, d10, reactionRoll }) {
    const rep = clampInt(reputation, REACTION_MIN, REACTION_MAX);
    const roll = clampInt(d10, 1, 10);
    const reaction = clampInt(reactionRoll, 1, 10);
    const known = rep > 0 && roll < rep;

    let state = 'neutral';
    let tone = 'neutral';
    let status = 'Вас не слышали';
    let iconName = 'search';
    let message = 'NPC не слышал о вас. Ваша репутация пока не достигла его ушей.';
    let reactionText = '';

    if (rep < 0) {
        state = 'negative';
        tone = 'negative';
        status = 'Дурная слава';
        iconName = 'skull';
        message = 'О вас ходят позорные слухи! NPC знает о вашем предательстве или трусости.';
        if (reaction <= 3) reactionText = 'Презрение / насмешки';
        else if (reaction <= 6) reactionText = 'Осторожность / страх';
        else reactionText = 'Враждебность / желание наказать';
    } else if (rep === 0) {
        state = 'neutral';
        tone = 'neutral';
        status = 'Вас не знают';
        iconName = 'user';
        message = 'NPC не знает о вас. Вы для него обычный прохожий.';
        if (reaction <= 4) reactionText = 'Безразлично';
        else if (reaction <= 7) reactionText = 'Нейтрально';
        else reactionText = 'Небольшое недоверие';
    } else if (known) {
        state = 'positive';
        tone = 'positive';
        status = 'Слухи дошли';
        iconName = 'megaphone';
        message = 'NPC знает о вас! Он слышал о ваших подвигах.';
        if (rep >= 8) {
            if (reaction <= 3) reactionText = 'Благоговение / восхищение';
            else if (reaction <= 6) reactionText = 'Желание помочь / услужить';
            else reactionText = 'Страх и уважение';
        } else if (rep >= 4) {
            if (reaction <= 4) reactionText = 'Дружелюбно / готов поболтать';
            else if (reaction <= 7) reactionText = 'Заинтересованность в сотрудничестве';
            else reactionText = 'Восхищение';
        } else {
            if (reaction <= 5) reactionText = 'Нейтрально / слегка заинтересован';
            else reactionText = 'Небольшая симпатия';
        }
    } else {
        state = 'neutral';
        tone = 'neutral';
        status = 'Вас не слышали';
        iconName = 'search';
        message = 'NPC не слышал о вас. Ваша репутация пока не достигла его ушей.';
        if (reaction <= 5) reactionText = 'Обычное безразличие';
        else reactionText = 'Нейтрально';
    }

    return {
        reputation: rep,
        d10: roll,
        reactionRoll: reaction,
        known,
        state,
        tone,
        status,
        icon: iconName,
        message,
        reactionText
    };
}

function getLayer() {
    return document.getElementById('reactionModal');
}

function ensureLayer() {
    let layer = getLayer();
    if (!layer) {
        layer = document.createElement('div');
        layer.id = 'reactionModal';
        layer.className = 'cpr-dialog-layer reaction-layer';
        layer.hidden = true;
        document.body.appendChild(layer);
    }
    return layer;
}

function focusables(root) {
    return [...root.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null);
}

function closeReactionDialog() {
    if (!active) return;
    const { layer } = active;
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
}

function renderReactionResult(result) {
    return `
        <div class="reaction-card reaction-card--${result.tone}" data-tone="${result.tone}">
            <div class="reaction-result-head">
                <span class="reaction-result-icon" aria-hidden="true">${icon(result.icon, { size: 18 })}</span>
                <div class="reaction-result-heading">
                    <span class="reaction-result-eyebrow">Результат проверки</span>
                    <strong class="reaction-result-title">${result.status}</strong>
                </div>
                <span class="reaction-result-badge" title="Бросок d10">d10 ${result.d10}</span>
            </div>
            <div class="reaction-result-stats">
                <div class="reaction-result-stat">
                    <span class="reaction-result-stat-label">${icon('dice', { size: 12 })} Бросок d10</span>
                    <b>${result.d10}</b>
                </div>
                <div class="reaction-result-stat">
                    <span class="reaction-result-stat-label">${icon('megaphone', { size: 12 })} Ваша репутация</span>
                    <b>${result.reputation}</b>
                </div>
            </div>
            <div class="reaction-result-message">
                <span class="reaction-result-message-icon" aria-hidden="true">${icon(result.icon, { size: 15 })}</span>
                <p>${result.message}</p>
            </div>
            <div class="reaction-result-verdict">
                <span class="reaction-result-verdict-label">Реакция NPC</span>
                <span class="reaction-result-verdict-value">${result.reactionText}</span>
            </div>
        </div>`;
}

function renderEmptyState() {
    return `
        <div class="reaction-empty" data-reaction-empty>
            <span class="reaction-empty-icon" aria-hidden="true">${icon('dice', { size: 20 })}</span>
            <strong>Проверьте, как отреагирует NPC</strong>
            <span>Бросьте d10 — результат сравним с вашей репутацией.</span>
        </div>`;
}

function renderRoll() {
    if (!active) return null;
    const { layer, char } = active;
    const rep = getReputation(char);
    const result = calcNpcReaction({
        reputation: rep,
        d10: rollD10(),
        reactionRoll: rollD10()
    });

    const dialog = layer.querySelector('.reaction-dialog');
    const resultEl = layer.querySelector('#reactionResult');
    const rollBtn = layer.querySelector('#rollReactionBtn');
    const valueEl = layer.querySelector('#reputationValue');

    if (valueEl) valueEl.textContent = String(rep);
    if (dialog) {
        dialog.dataset.state = result.tone;
        dialog.dataset.rolled = 'true';
    }
    layer.dataset.state = result.tone;
    if (resultEl) {
        resultEl.innerHTML = renderReactionResult(result);
        resultEl.dataset.tone = result.tone;
    }
    if (rollBtn) {
        rollBtn.innerHTML = `${icon('refresh', { size: 14 })} Бросить ещё раз`;
    }
    return result;
}

/**
 * Открывает брендированную модалку реакции NPC.
 * @param {{ autoRoll?: boolean }} [options]
 * @returns {ReturnType<typeof calcNpcReaction>|null}
 */
export function openReactionDialog({ autoRoll = false } = {}) {
    const char = loadCharacter();
    if (!char) {
        void dialogAlert('Сначала создайте или загрузите персонажа.', {
            title: 'Персонаж не найден',
            kind: 'warning'
        });
        return null;
    }

    if (active) closeReactionDialog();

    const layer = ensureLayer();
    const rep = getReputation(char);
    const scalePercent = Math.max(0, Math.min(100, ((rep - REACTION_MIN) / (REACTION_MAX - REACTION_MIN)) * 100));
    const hint = rep < 0
        ? 'Дурная слава всегда играет против вас.'
        : rep === 0
            ? 'О вас пока никто не слышал.'
            : `NPC слышал о вас, если d10 < ${rep}.`;

    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    active = { layer, char };
    layer.dataset.state = 'idle';
    layer.innerHTML = `
        <div class="cpr-dialog-backdrop" data-reaction-backdrop></div>
        <div class="cpr-dialog reaction-dialog" role="dialog" aria-modal="true" aria-labelledby="reactionDialogTitle" aria-describedby="reactionDialogHint" data-state="idle">
            <span class="cpr-dialog-glow" aria-hidden="true"></span>
            <header class="cpr-dialog-head">
                <span class="cpr-dialog-icon" aria-hidden="true">${icon('users', { size: 20 })}</span>
                <div class="cpr-dialog-heading">
                    <span class="cpr-dialog-eyebrow">${icon('megaphone', { size: 11 })} Cyberpunk RED · Репутация</span>
                    <h3 class="cpr-dialog-title" id="reactionDialogTitle">Реакция NPC</h3>
                </div>
                <button type="button" class="cpr-dialog-close" id="closeReactionModalBtn" data-reaction-cancel aria-label="Закрыть">${icon('x', { size: 16 })}</button>
            </header>
            <div class="cpr-dialog-body reaction-body">
                <div class="reaction-rep">
                    <div class="reaction-rep-top">
                        <span class="reaction-rep-label">${icon('megaphone', { size: 12 })} Ваша репутация</span>
                        <span class="reaction-rep-value"><b id="reputationValue">${rep}</b><small>${rep >= 0 ? '+' : ''}${rep} / ${REACTION_MAX}</small></span>
                    </div>
                    <div class="reaction-rep-track" aria-hidden="true">
                        <span class="reaction-rep-zone reaction-rep-zone--neg"></span>
                        <span class="reaction-rep-zone reaction-rep-zone--pos"></span>
                        <i class="reaction-rep-marker" style="left:${scalePercent}%"></i>
                    </div>
                    <div class="reaction-rep-scale" aria-hidden="true">
                        <span>${REACTION_MIN}</span>
                        <span>0</span>
                        <span>+${REACTION_MAX}</span>
                    </div>
                    <p class="reaction-rep-hint" id="reactionDialogHint">${icon('info', { size: 11 })} ${hint}</p>
                </div>
                <div id="reactionResult" class="reaction-result" aria-live="polite">${renderEmptyState()}</div>
            </div>
            <footer class="cpr-dialog-foot">
                <button type="button" class="cpr-dialog-btn cpr-dialog-btn--ghost" id="closeReactionModalFooterBtn" data-reaction-cancel>Закрыть</button>
                <button type="button" class="cpr-dialog-btn cpr-dialog-btn--primary" id="rollReactionBtn" data-reaction-roll>${icon('dice', { size: 14 })} Бросить d10</button>
            </footer>
        </div>`;

    const rollBtn = layer.querySelector('#rollReactionBtn');
    layer.querySelectorAll('[data-reaction-cancel]').forEach((btn) => {
        btn.addEventListener('click', () => closeReactionDialog());
    });
    layer.querySelector('[data-reaction-backdrop]')?.addEventListener('click', () => closeReactionDialog());
    rollBtn?.addEventListener('click', () => renderRoll());

    keyHandler = (e) => {
        if (!active || (e.key !== 'Escape' && e.key !== 'Tab')) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeReactionDialog();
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

    requestAnimationFrame(() => {
        if (!active) return;
        rollBtn?.focus({ preventScroll: true });
    });

    return autoRoll ? renderRoll() : null;
}

/**
 * Бросок в открытой модалке; если модалка закрыта — открывает и сразу бросает.
 */
export function rollNpcReaction() {
    if (active) return renderRoll();
    return openReactionDialog({ autoRoll: true });
}
