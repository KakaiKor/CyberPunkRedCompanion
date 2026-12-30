// modules/combat/solo-awareness.js
// Ролевой навык Соло «Боевое чутьё»: распределение очков между способностями.
// Правила Cyberpunk RED (Core Rulebook, стр. 146):
//   - очков = ранг ролевого навыка «Боевое чутьё»;
//   - распределять можно в начале боя (до инициативы), вне боя или действием в бою;
//   - Отражение повреждений: 2/4/6/8/10 очков → −1/−2/−3/−4/−5 к первому получаемому урону за раунд;
//   - Восстановление после осечки: 4 очка → критический провал при атаке (1) игнорируется, но 1 остаётся единицей;
//   - Рефлекторная инициатива: 1 очко → +1 к инициативе;
//   - Точная атака: 3/6/9 очков → +1/+2/+3 ко всем атакам;
//   - Выявление слабости: 1 очко → +1 к урону первой успешной атаки за раунд (до брони);
//   - Обнаружение угроз: 1 очко → +1 ко всем проверкам Восприятия.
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

/** Сколько очков даёт ролевой ранг Соло. По правилам — ровно ранг «Боевого чутья». */
export function getSoloPointsAvailable(char) {
    if (!char || char.role !== 'Соло') return 0;
    const rawRank = Number(char.roleRank);
    const rank = Number.isFinite(rawRank) ? rawRank : 4;
    return Math.max(0, Math.min(10, Math.floor(rank)));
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

function sumAllocation(alloc) {
    return Object.values(alloc).reduce((sum, n) => sum + n, 0);
}

/** Сумма потраченных очков. */
export function getSoloSpent(char) {
    return sumAllocation(getSoloAllocation(char));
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
    const spent = sumAllocation(normalized);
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

/** Следующее значение способности при нажатии −/+ с учётом допустимых стоимостей. */
function stepAllocation(current, key, delta, pool) {
    const next = { ...current };
    const fixedCosts = key === 'damageReduction'
        ? SOLO_COSTS.damageReduction
        : key === 'attack'
            ? SOLO_COSTS.attack
            : key === 'critRecovery'
                ? SOLO_COSTS.critRecovery
                : null;

    if (fixedCosts) {
        const idx = fixedCosts.indexOf(current[key]);
        const nextIdx = Math.max(0, Math.min(fixedCosts.length - 1, idx + delta));
        next[key] = fixedCosts[nextIdx];
    } else {
        next[key] = Math.max(0, Math.min(10, current[key] + delta));
    }

    if (sumAllocation(next) > pool) return null;
    return next;
}

const ABILITY_ROWS = [
    {
        key: 'damageReduction',
        name: 'Отражение повреждений',
        hint: '2 / 4 / 6 / 8 / 10 очков → −1 / −2 / −3 / −4 / −5 к первому получаемому урону за раунд.',
        effect: (value) => Math.floor(value / 2),
        effectText: (value) => `Первый получаемый урон в раунде −${Math.floor(value / 2)}.`,
        usage: 'Учитывай вручную: когда получаешь первый урон за раунд, уменьши его на этот бонус.'
    },
    {
        key: 'initiative',
        name: 'Рефлекторная инициатива',
        hint: '1 очко → +1 к броску инициативы.',
        effect: (value) => value,
        effectText: (value) => `Инициатива +${value}.`,
        usage: 'Учитывается автоматически при броске инициативы в трекере.'
    },
    {
        key: 'attack',
        name: 'Точная атака',
        hint: '3 / 6 / 9 очков → +1 / +2 / +3 ко всем броскам атаки.',
        effect: (value) => Math.floor(value / 3),
        effectText: (value) => `Все броски атаки +${Math.floor(value / 3)}.`,
        usage: 'Учитывается автоматически в калькуляторе атаки и автоогне.'
    },
    {
        key: 'weakness',
        name: 'Выявление слабости',
        hint: '1 очко → +1 к урону первой успешной атаки за раунд (до вычитания брони).',
        effect: (value) => value,
        effectText: (value) => `Урон первой успешной атаки в раунде +${value} (до брони).`,
        usage: 'Отметь галочку «Выявление слабости» в карточке «Урон и броня» перед первым броском урона.'
    },
    {
        key: 'perception',
        name: 'Обнаружение угроз',
        hint: '1 очко → +1 ко всем проверкам Восприятия.',
        effect: (value) => value,
        effectText: (value) => `Все проверки Восприятия +${value}.`,
        usage: 'Учитывается автоматически во всех проверках Восприятия.'
    },
    {
        key: 'critRecovery',
        name: 'Восстановление после осечки',
        hint: '4 очка → критический провал при броске атаки (выпавшая 1) игнорируется, но сама 1 всё равно считается единицей.',
        effect: (value) => (value >= 4 ? 1 : 0),
        effectText: (value) => 'Критический провал при атаке игнорируется (1 всё равно = 1).',
        usage: 'Учитывается автоматически: в результате атаки с выпавшей 1 появится напоминание.'
    }
];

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

        card.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-solo-action]');
            if (!btn || btn.disabled) return;
            if (btn.dataset.soloAction === 'reset') {
                this.applyAllocation({ ...SOLO_DEFAULTS });
                return;
            }
            if (btn.dataset.soloAction === 'step') {
                this.step(btn.dataset.soloField, Number(btn.dataset.soloDelta) || 0);
            }
        });

        this.render();
        window.addEventListener('characterUpdated', () => this.render());
    }

    step(key, delta) {
        if (!key || !delta) return;
        const char = loadCharacter();
        if (!char) return;
        const pool = getSoloPointsAvailable(char);
        const next = stepAllocation(getSoloAllocation(char), key, delta, pool);
        if (!next) {
            this.render(`Не хватает свободных очков: доступно ${pool} (ранг ${char.roleRank || 4}).`);
            return;
        }
        this.applyAllocation(next, char);
    }

    applyAllocation(alloc, charOverride = null) {
        const result = setSoloAllocation(alloc, charOverride);
        if (!result.ok) {
            this.render(result.message);
            return;
        }
        window.dispatchEvent(new Event('characterUpdated'));
    }

    /** Обновляет галочку «Выявления слабости» в карточке «Урон и броня». */
    syncDamageCard(bonuses) {
        const row = document.getElementById('soloWeaknessRow');
        const check = document.getElementById('soloWeaknessCheck');
        const label = document.getElementById('soloWeaknessLabel');
        if (!row || !check || !label) return;
        const bonus = Math.max(0, Number(bonuses.weakness) || 0);
        const show = bonus > 0;
        row.hidden = !show;
        row.style.display = show ? '' : 'none';
        check.disabled = !show;
        if (!show) check.checked = false;
        if (label) {
            label.textContent = show
                ? `+${bonus} к урону первой успешной атаки в раунде (до брони). Отметь перед броском урона — после броска галочка снимется.`
                : '';
        }
    }

    render(warningMessage = '') {
        const card = document.getElementById('soloAwarenessCard');
        if (!card) return;
        const char = loadCharacter();
        const isSolo = !!char && char.role === 'Соло';
        card.hidden = !isSolo;
        if (!isSolo) {
            card.innerHTML = '';
            this.syncDamageCard({ weakness: 0 });
            return;
        }

        const pool = getSoloPointsAvailable(char);
        const alloc = getSoloAllocation(char);
        const spent = sumAllocation(alloc);
        const left = pool - spent;
        const bonuses = getSoloBonuses(char);
        const rank = Math.max(0, Math.min(10, Number(char.roleRank) || 4));
        this.syncDamageCard(bonuses);

        const activeChips = [];
        if (bonuses.attack > 0) activeChips.push(`Атака +${bonuses.attack}`);
        if (bonuses.initiative > 0) activeChips.push(`Инициатива +${bonuses.initiative}`);
        if (bonuses.damageReduction > 0) activeChips.push(`Получаемый урон −${bonuses.damageReduction} (1-й в раунде)`);
        if (bonuses.weakness > 0) activeChips.push(`Урон 1-й успешной атаки +${bonuses.weakness}`);
        if (bonuses.perception > 0) activeChips.push(`Восприятие +${bonuses.perception}`);
        if (bonuses.critRecovery) activeChips.push('Крит. провал атаки игнорируется');

        const rowsHtml = ABILITY_ROWS.map((ability) => {
            const value = alloc[ability.key];
            const active = value > 0;
            const canDec = value > 0;
            const canInc = stepAllocation(alloc, ability.key, 1, pool) !== null;
            const effectText = active
                ? ability.effectText(value)
                : 'Не выбрано — нажми «+», чтобы вложить очки.';
            const usageText = active ? `<span class="solo-awareness-usage">${ability.usage}</span>` : '';
            return `
                <div class="solo-awareness-row ${active ? 'is-active' : ''}" data-solo-row="${ability.key}">
                    <div class="solo-awareness-row-head">
                        <div class="solo-awareness-name">
                            ${ability.name}
                            <small>${ability.hint}</small>
                        </div>
                        <div class="solo-awareness-controls">
                            <button type="button" class="solo-awareness-step" data-solo-action="step" data-solo-field="${ability.key}" data-solo-delta="-1" aria-label="Уменьшить: ${esc(ability.name)}" ${canDec ? '' : 'disabled'}>${icon('minus', { size: 14 })}</button>
                            <span class="solo-awareness-value ${active ? 'is-on' : ''}">${value}<small> очк.</small></span>
                            <button type="button" class="solo-awareness-step" data-solo-action="step" data-solo-field="${ability.key}" data-solo-delta="1" aria-label="Увеличить: ${esc(ability.name)}" ${canInc ? '' : 'disabled'}>${icon('plus', { size: 14 })}</button>
                        </div>
                    </div>
                    <div class="solo-awareness-effect ${active ? 'is-on' : ''}">
                        ${effectText}
                    </div>
                    ${usageText}
                </div>`;
        }).join('');

        card.innerHTML = `
            <div class="solo-awareness-head">
                <div>
                    <h3>${icon('target', { size: 18 })} Боевое чутьё <span class="combat-card-sub">ролевой навык Соло</span></h3>
                    <p class="solo-awareness-summary">
                        Ранг ${rank} · очков: <strong>${pool}</strong> · распределено: <strong>${spent}</strong> · свободно: <strong class="${left < 0 ? 'is-over' : ''}">${left}</strong>
                    </p>
                </div>
                <button type="button" class="cyber-btn small solo-awareness-reset" data-solo-action="reset" ${spent === 0 ? 'disabled' : ''}>${icon('refresh', { size: 13 })} Сбросить</button>
            </div>
            <p class="solo-awareness-warning" ${warningMessage ? '' : 'hidden'}>${warningMessage ? `⚠️ ${esc(warningMessage)}` : ''}</p>
            <div class="solo-awareness-howto">
                <strong>Как пользоваться:</strong> распредели очки кнопками −/+. В начале боя это делается до броска инициативы, вне боя — свободно, в бою — только потратив Действие. Свободные очки остаются в запасе, пока не вложишь их в способность.
            </div>
            <div class="solo-awareness-active">
                <span class="solo-awareness-active-title">Сейчас активно</span>
                <div class="solo-awareness-chips">
                    ${activeChips.length
                        ? activeChips.map((chip) => `<span class="solo-awareness-chip">${chip}</span>`).join('')
                        : '<span class="solo-awareness-empty">Очки не распределены — выбери способности ниже.</span>'}
                </div>
            </div>
            <div class="solo-awareness-grid">${rowsHtml}</div>
            <p class="solo-awareness-note">
                Лимит очков равен ролевому рангу Соло: при повышении ранга в «Развитии» он увеличивается автоматически.
                Точная атака, Рефлекторная инициатива и Обнаружение угроз уже подставляются в соответствующие калькуляторы.
                Выявление слабости включается галочкой в карточке «Урон и броня», Отражение повреждений — галочкой в окне получения урона; после применения обе галочки снимаются.
            </p>
        `;
    }
}
