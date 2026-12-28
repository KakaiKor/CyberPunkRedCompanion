// js/modules/combat/range-dv.js
// Единая таблица дальних атак: диапазоны и СЛ (DV) для дальних видов оружия.
// Используется карточками NPC/моков (npc-card-parts.js) и расчётами боя
// (combat-formulas.js, distance-calculator.js). Холодное оружие (melee) не
// использует эту таблицу: его СЛ = MELEE_DV (13), т.к. уклонение цели может менять СЛ.

export const RANGES = [
    { min: 0, max: 6, label: '0–6 м' },
    { min: 7, max: 12, label: '7–12 м' },
    { min: 13, max: 25, label: '13–25 м' },
    { min: 26, max: 50, label: '26–50 м' },
    { min: 51, max: 100, label: '51–100 м' },
    { min: 101, max: 200, label: '101–200 м' },
    { min: 201, max: 400, label: '201–400 м' },
    { min: 401, max: 800, label: '401–800 м' }
];

// СЛ по диапазону для дальних видов оружия (null — вне дальности).
export const RANGE_DV = {
    pistol: [13, 15, 20, 25, 30, 30, null, null],
    smg: [15, 13, 15, 20, 25, 25, 30, null],
    shotgun: [13, 15, 20, 25, 30, 35, null, null],
    rifle: [17, 16, 15, 13, 15, 20, 25, 30],
    sniper: [30, 25, 25, 20, 15, 16, 17, 20],
    bow: [15, 13, 15, 17, 20, 22, null, null],
    grenade: [16, 15, 15, 17, 20, 22, 25, null],
    rocket: [17, 16, 15, 15, 20, 20, 25, 30]
};

// СЛ для рукопашной атаки (если цель не уклоняется от удара).
export const MELEE_DV = 13;

/** Категория дальнего оружия (пистолет, smg, shotgun, rifle, sniper, bow, grenade, rocket). null — холодное или неизвестное. */
export function rangeCategoryFor(weapon) {
    if (!weapon || weapon.melee) return null;
    const name = String(weapon.name || '').toLowerCase();
    if (name) {
        if (/пулемёт|пп|автоогонь/.test(name)) return 'smg';
        if (/пистолет/.test(name)) return 'pistol';
        if (name === 'дробовик') return 'shotgun';
        if (name.includes('винтовка')) return name.includes('снайпер') ? 'sniper' : 'rifle';
        if (name.includes('лук') || name.includes('арбалет')) return 'bow';
        if (name.includes('гранатомёт') || name.includes('граната')) return 'grenade';
        if (name.includes('ракетниц')) return 'rocket';
    }
    // Запасной вариант — по навыку владения оружием.
    const skill = String(weapon.skill || '').toLowerCase();
    if (skill.includes('короткоствольное')) return 'pistol';
    if (skill.includes('автоогонь')) return 'smg';
    if (skill.includes('длинноствольное')) {
        if (skill.includes('дроб')) return 'shotgun';
        if (skill.includes('снайпер')) return 'sniper';
        return 'rifle';
    }
    if (skill.includes('тяжё')) return 'grenade';
    return null;
}

/** Индекс диапазона по метке (например, '0–6 м'). -1 — если метки нет. */
export function rangeIndexFor(label) {
    return RANGES.findIndex(r => r.label === label);
}

/** СЛ для категории и метки диапазона; null — вне дальности. */
export function getRangeDVL(category, rangeLabel) {
    if (!category || rangeIndexFor(rangeLabel) < 0) return null;
    const dv = RANGE_DV[category] && RANGE_DV[category][rangeIndexFor(rangeLabel)];
    return dv == null ? null : dv;
}

/**
 * Разрешение ДЛ для конкретного оружия и выбранной дистанции.
 * Возвращает: { status: 'off-range' | 'ranged' | 'melee' | 'unknown', dv, label }.
 */
export function resolveWeaponDV(weapon, rangeLabel) {
    if (!weapon) return { status: 'unknown', dv: null, label: null };
    if (weapon.melee) return { status: 'melee', dv: MELEE_DV, label: 'ручной' };
    const category = rangeCategoryFor(weapon);
    if (!category) return { status: 'unknown', dv: null, label: null };
    const dv = getRangeDVL(category, rangeLabel);
    if (dv == null) return { status: 'off-range', dv: null, label: rangeLabel || null };
    return { status: 'ranged', dv, label: rangeLabel || null };
}

function escapeHtmlSimple(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/** HTML селекта дистанции для оружия (или подсказка для холодного оружия). */
export function renderRangeSelect(weapon, idx) {
    if (rangeCategoryFor(weapon)) {
        const options = RANGES.map(r =>
            `<option value="${r.label}"${r.min === 0 ? ' selected' : ''}>${r.label}</option>`).join('');
        return `<div class="tg-weapon-range">
                <label class="tg-range-label">Дистанция</label>
                <select class="tg-range-select" data-weapon-idx="${idx}" title="Дистанция для ${escapeHtmlSimple(weapon && weapon.name ? weapon.name : '')}">
                    ${options}
                </select>
            </div>`;
    }
    return `<div class="tg-weapon-range">
                <span class="tg-range-hint">ручной бой · СЛ ${MELEE_DV}</span>
            </div>`;
}
