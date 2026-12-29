// modules/combat/solo-awareness.js
// Ролевой навык Соло «Боевое чутьё»: распределение очков между способностями.
import { loadCharacter, saveCharacter } from '../../storage.js';
import { icon } from '../ui/icons.js';

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);

export const SOLO_ALLOCATION_KEY = 'soloAwareness';

export const SOLO_COSTS = {
    damageReduction: [0, 2, 4, 6, 8, 10],
    attack: [0, 3, 6, 9],
    critRecovery: [0, 4]
};

export const SOLO_DEFAULTS = {
    damageReduction: 0,
    initiative: 0,
    attack: 0,
    weakness: 0,
    perception: 0,
    critRecovery: 0
};

/** Сколько очков даёт ролевой ранг Соло. Ранг 1-3 = 2-3 очка, далее = ранг. */
export function getSoloPointsAvailable(char) {
    if (!char || char.role !== 'Соло') return 0;
    const rank = Math.max(1, Math.min(10, Number(char.roleRank) || 4));
    return rank <= 1 ? 2 : rank;
}

function normalizeAllocation(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const pickAllowed = (value, allowed) => {
        const n = Math.max(0, Math.floor(Number(value) || 0));
        return allowed.includes(n) ? n : 0;
    };
    const clampInt = (value) => Math.max(0, Math.min(10, Math.floor(Number(value) || 0)));
    return {
        damageReduction: pickAllowed(src.damageReduction, SOLO_COSTS.damageReduction),
        initiative: clampInt(src.initiative),
        attack: pickAllowed(src.attack, SOLO_COSTS.attack),
        weakness: clampInt(src.weakness),
        perception: clampInt(src.perception),
        critRecovery: pickAllowed(src.critRecovery, SOLO_COSTS.critRecovery)
    };
}

/** Текущее распределение очков (нормализованное). */
export function getSoloAllocation(char) {
    return normalizeAllocation(char && char[SOLO_ALLOCATION_KEY]);
}

/** Сумма потраченных очков. */
export function getSoloSpent(char) {
    const a = getSoloAllocation(char);
    return Object.values(a).reduce((sum, n) => sum + n, 0);
}

/** Итоговые бонусы от «Боевого чутья». */
export function getSoloBonuses(char) {
    if (!char || char.role !== 'Соло') {
        return { damageReduction: 0, initiative: 0, attack: 0, weakness: 0, perception: 0, critRecovery: false };
    }
    const a = getSoloAllocation(char);
    return {
        damageReduction: Math.min(5, Math.floor(a.damageReduction / 2)),
        initiative: a.initiative,
        attack: Math.min(3, Math.floor(a.attack / 3)),
        weakness: a.weakness,
        perception: a.perception,
        critRecovery: a.critRecovery >= 4
    };
}

/**
 * Сохранить распределение. Возвращает { ok, message, allocation }.
 * Не даёт потратить больше очков, чем даёт ролевой ранг.
 */
export function setSoloAllocation(alloc, charOverride = null) {
    const char = charOverride || loadCharacter();
    if (!char) return { ok: false, message: 'Персонаж не загружен.' };
    if (char.role !== 'Соло') return { ok: false, message: 'Боевое чутьё доступно только Соло.' };

    const normalized = normalizeAllocation(alloc);
    const spent = Object.values(normalized).reduce((sum, n) => sum + n, 0);
    const pool = getSoloPointsAvailable(char);
    if (spent > pool) {
        return {
            ok: false,
            message: `Превышен лимит: потрачено ${spent} из ${pool} очков (ранг ${char.roleRank || 4}).`,
            allocation: normalized
        };
    }
    char[SOLO_ALLOCATION_KEY] = normalized;
    saveCharacter(char);
    return { ok: true, allocation: normalized, message: '' };
}

export class SoloAwarenessUI {
    constructor() {
        this.initUI();
        window.soloAwarenessUI = this;
    }

    initUI() {
        const container = document.getElementById('combat-formulas');
        if (!container) {
            console.warn('SoloAwarenessUI: контейнер #combat-formulas не найден');
            return;
        }
        if (document.getElementById('soloAwarenessCard')) return;

        const card = document.createElement('div');
        card.id = 'soloAwarenessCard';
        card.className = 'card solo-awareness-card';
        card.hidden = true;
        container.appendChild(card);

        card.addEventListener('change', (e) => {
            const field = e.target.closest('[data-solo-field]');
            if (!field) return;
            this.handleChange(field);
        });

        this.render();
        window.addEventListener('characterUpdated', () => this.render());
    }

    readInputs() {
        const card = document.getElementById('soloAwarenessCard');
        if (!card) return null;
        const alloc = { ...SOLO_DEFAULTS };
        card.querySelectorAll('[data-solo-field]').forEach((el) => {
            const key = el.dataset.soloField;
            alloc[key] = Math.max(0, Math.floor(Number(el.value) || 0));
        });
        return normalizeAllocation(alloc);
    }

    handleChange(field) {
        const char = loadCharacter();
        if (!char) return;
        const attempted = this.readInputs();
        if (!attempted) return;
        const result = setSoloAllocation(attempted, char);
        if (!result.ok) {
            // Возвращаем сохранённые значения и показываем предупреждение
            this.render(result.message);
            return;
        }
        window.dispatchEvent(new Event('characterUpdated'));
    }

    render(warningMessage = '') {
        const card = document.getElementById('soloAwarenessCard');
        if (!card) return;
        const char = loadCharacter();
        const isSolo = !!char && char.role === 'Соло';
        card.hidden = !isSolo;
        if (!isSolo) {
            card.innerHTML = '';
            return;
        }

        const pool = getSoloPointsAvailable(char);
        const alloc = getSoloAllocation(char);
        const spent = getSoloSpent(char);
        const left = pool - spent;
        const bonuses = getSoloBonuses(char);
        const rank = Math.max(1, Math.min(10, Number(char.roleRank) || 4));

        const drOptions = SOLO_COSTS.damageReduction.map((cost, idx) => {
            const label = cost === 0 ? '0 очков — без эффекта' : `${cost} очк. — −${idx} к первому урону за раунд`;
            return `<option value="${cost}" ${alloc.damageReduction === cost ? 'selected' : ''}>${label}</option>`;
        }).join('');

        const attackOptions = SOLO_COSTS.attack.map((cost, idx) => {
            const label = cost === 0 ? '0 очков — без бонуса' : `${cost} очк. — +${idx} ко всем атакам`;
            return `<option value="${cost}" ${alloc.attack === cost ? 'selected' : ''}>${label}</option>`;
        }).join('');

        const critOptions = SOLO_COSTS.critRecovery.map((cost) => {
            const label = cost === 0 ? '0 очков — нет' : '4 очка — игнорировать критический провал (выпавшую 1)';
            return `<option value="${cost}" ${alloc.critRecovery === cost ? 'selected' : ''}>${label}</option>`;
        }).join('');

        const numInput = (key, label, hint, value) => `
            <label class="solo-awareness-row">
                <span class="solo-awareness-name">${label}<small>${hint}</small></span>
                <input type="number" class="solo-awareness-input" data-solo-field="${key}" min="0" max="${pool}" step="1" value="${value}" aria-label="${esc(label)}">
            </label>`;

        card.innerHTML = `
            <div class="solo-awareness-head">
                <div>
                    <h3>${icon('target', { size: 18 })} Боевое чутьё <span class="combat-card-sub">ролевой навык Соло</span></h3>
                    <p class="solo-awareness-summary">
                        Ранг ${rank} · очков: <strong>${pool}</strong> · распределено: <strong>${spent}</strong> · свободно: <strong class="${left < 0 ? 'is-over' : ''}">${left}</strong>
                    </p>
                </div>
                <span class="solo-awareness-active" title="Бонусы, которые уже учитываются в калькуляторах">
                    Активно: атака +${bonuses.attack} · иниц. +${bonuses.initiative} · урон −${bonuses.damageReduction} · Воспр. +${bonuses.perception}${bonuses.critRecovery ? ' · крит. провал игнорирован' : ''}
                </span>
            </div>
            <p class="solo-awareness-warning" ${warningMessage ? '' : 'hidden'}>${warningMessage ? `⚠️ ${esc(warningMessage)}` : ''}</p>
            <div class="solo-awareness-grid">
                <label class="solo-awareness-row">
                    <span class="solo-awareness-name">Отражение повреждений<small>−1 к первому урону за раунд за каждые 2 очка (макс. −5)</small></span>
                    <select class="solo-awareness-input" data-solo-field="damageReduction" aria-label="Отражение повреждений">${drOptions}</select>
                </label>
                <label class="solo-awareness-row">
                    <span class="solo-awareness-name">Рефлекторная инициатива<small>+1 к инициативе за каждое очко</small></span>
                    <input type="number" class="solo-awareness-input" data-solo-field="initiative" min="0" max="${pool}" step="1" value="${alloc.initiative}" aria-label="Рефлекторная инициатива">
                </label>
                <label class="solo-awareness-row">
                    <span class="solo-awareness-name">Точная атака<small>+1 ко всем атакам за каждые 3 очка (макс. +3)</small></span>
                    <select class="solo-awareness-input" data-solo-field="attack" aria-label="Точная атака">${attackOptions}</select>
                </label>
                ${numInput('weakness', 'Выявление слабости', '+1 к урону первой успешной атаки за раунд (до брони)', alloc.weakness)}
                ${numInput('perception', 'Обнаружение угроз', '+1 к проверкам Восприятия', alloc.perception)}
                <label class="solo-awareness-row">
                    <span class="solo-awareness-name">Восстановление после осечки<small>Игнорировать критический провал</small></span>
                    <select class="solo-awareness-input" data-solo-field="critRecovery" aria-label="Восстановление после осечки">${critOptions}</select>
                </label>
            </div>
            <p class="solo-awareness-note">
                Очки «Боевого чутья» = ролевой ранг Соло: при повышении ранга в «Развитии» лимит очков увеличивается автоматически.
                «Точная атака» и «Рефлекторная инициатива» уже подставляются в расчёт атаки/автоогня и бросок инициативы, «Обнаружение угроз» — в проверку Восприятия.
                «Отражение повреждений» и «Выявление слабости» действуют на первый урон/атаку в раунде — учитывай их при броске урона.
            </p>
        `;
    }
}
