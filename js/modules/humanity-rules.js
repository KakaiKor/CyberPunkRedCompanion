// js/modules/humanity-rules.js
// Единые правила человечности для всего приложения:
//   • Человечность = ЭМП × 10;
//   • установка импланта отнимает ПЧ (среднее из справочника: 2d6 → 7, 4d6 → 14, 1d6/2 → 2, 1d6 → 3);
//   • каждый имплант снижает максимум ЧЕЛ на 2, боргирование — на 4;
//   • терапия восстанавливает 2d6 (500 eb) или 4d6 (1000 eb), но не выше максимума.
import { detailedCyberware } from '../data.js';

export const THERAPY_MODES = {
    standard: {
        id: 'standard',
        name: 'Стандартная терапия',
        short: 'Стандартная',
        cost: 500,
        dice: '2d6',
        min: 2,
        max: 12
    },
    extreme: {
        id: 'extreme',
        name: 'Экстремальная терапия',
        short: 'Экстремальная',
        cost: 1000,
        dice: '4d6',
        min: 4,
        max: 24
    }
};

export function getImplantRecord(name) {
    return detailedCyberware.find(item => item.name === name) || null;
}

// «7(2d6)» → 7, «2(1d6/2)» → 2, «0» → 0
export function parseHumanityLoss(value) {
    const match = String(value ?? '').match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
}

export function getImplantHumanityLoss(name) {
    const implant = getImplantRecord(name);
    return implant ? parseHumanityLoss(implant.humanity) : 0;
}

// Каждый имплант режет максимум ЧЕЛ на 2, боргирование — на 4.
export function getImplantMaxPenalty(name) {
    const implant = getImplantRecord(name);
    if (!implant) return 0;
    return implant.type === 'боргирование' ? 4 : 2;
}

export function getBaseEmpathy(char) {
    const base = Number(char?.baseStats?.EMP);
    if (Number.isFinite(base) && base > 0) return base;
    const legacy = Number(char?.EMP);
    if (Number.isFinite(legacy) && legacy > 0) return legacy;
    return 6;
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

/**
 * Расчёт человечности персонажа.
 * Если в персонаже ещё нет сохранённого humanity (старые сохранения),
 * текущая ЧЕЛ считается как ЭМП×10 минус потери от установленных имплантов.
 */
export function computeHumanity(char = {}) {
    const emp = getBaseEmpathy(char);
    const baseMax = Math.max(0, emp * 10);
    const cyberware = Array.isArray(char?.cyberware) ? char.cyberware : [];

    let lossTotal = 0;
    let maxPenalty = 0;
    for (const name of cyberware) {
        lossTotal += getImplantHumanityLoss(name);
        maxPenalty += getImplantMaxPenalty(name);
    }

    const max = Math.max(0, baseMax - maxPenalty);
    const lossBased = Math.max(0, baseMax - lossTotal);

    const raw = char?.humanity;
    const hasStored = raw !== undefined && raw !== null && raw !== '' && Number.isFinite(Number(raw));
    const current = hasStored
        ? clamp(Math.round(Number(raw)), 0, max)
        : Math.min(lossBased, max);

    return {
        emp,
        baseMax,
        max,
        current,
        lossTotal,
        maxPenalty,
        empFrom: Math.floor(current / 10)
    };
}

function applyHumanity(char, current, max) {
    char.humanity = clamp(Math.round(current), 0, Math.max(0, max));
    char.maxHumanity = Math.max(0, Math.round(max));
    char.empFrom = Math.floor(char.humanity / 10);
    return { humanity: char.humanity, maxHumanity: char.maxHumanity, empFrom: char.empFrom };
}

/**
 * Приводит сохранённые поля персонажа к актуальным значениям.
 * Возвращает { info, changed }.
 */
export function syncCharacterHumanity(char) {
    const info = computeHumanity(char);
    let changed = false;
    if (char.humanity !== info.current) { char.humanity = info.current; changed = true; }
    if (char.maxHumanity !== info.max) { char.maxHumanity = info.max; changed = true; }
    if (char.empFrom !== info.empFrom) { char.empFrom = info.empFrom; changed = true; }
    return { info, changed };
}

/**
 * Установка импланта: потеря ЧЕЛ + снижение максимума.
 * Возвращает подробности для сообщения пользователю.
 */
export function installCyberware(char, name) {
    const before = computeHumanity(char);
    if (!Array.isArray(char.cyberware)) char.cyberware = [];

    const known = Boolean(getImplantRecord(name));
    const loss = getImplantHumanityLoss(name);
    const maxPenalty = known ? getImplantMaxPenalty(name) : 0;

    char.cyberware.push(name);

    const newMax = Math.max(0, before.max - maxPenalty);
    const newCurrent = clamp(before.current - loss, 0, newMax);
    applyHumanity(char, newCurrent, newMax);

    return {
        name,
        loss,
        maxPenalty,
        currentBefore: before.current,
        currentAfter: newCurrent,
        maxBefore: before.max,
        maxAfter: newMax,
        humanity: newCurrent,
        maxHumanity: newMax
    };
}

/**
 * Удаление импланта (продажа). Потерянная человечность не возвращается,
 * но максимум ЧЕЛ пересчитывается без этого импланта.
 */
export function removeCyberwareAt(char, index) {
    if (!Array.isArray(char?.cyberware)) return null;
    if (!Number.isInteger(index) || index < 0 || index >= char.cyberware.length) return null;

    const before = computeHumanity(char);
    const [removed] = char.cyberware.splice(index, 1);
    const after = computeHumanity({ ...char, humanity: before.current });

    applyHumanity(char, after.current, after.max);

    return {
        name: removed,
        currentBefore: before.current,
        currentAfter: char.humanity,
        maxBefore: before.max,
        maxAfter: char.maxHumanity
    };
}

export function rollDice(dice, rng = Math.random) {
    const match = String(dice || '').match(/^(\d+)d(\d+)$/i);
    if (!match) return 0;
    const count = parseInt(match[1], 10);
    const sides = parseInt(match[2], 10);
    let total = 0;
    for (let i = 0; i < count; i++) total += Math.floor(rng() * sides) + 1;
    return total;
}

/**
 * Курс терапии: списывает деньги и восстанавливает ЧЕЛ (не выше максимума).
 * Возвращает { ok, reason?, ... }.
 */
export function useTherapy(char, modeId, rng = Math.random) {
    const mode = THERAPY_MODES[modeId];
    if (!mode) return { ok: false, reason: 'unknown', mode: null };

    const info = computeHumanity(char);
    if (info.current >= info.max) {
        return { ok: false, reason: 'full', mode, info };
    }

    const money = Number.isFinite(Number(char.money)) ? Number(char.money) : 0;
    if (money < mode.cost) {
        return { ok: false, reason: 'funds', mode, info, money };
    }

    const roll = rollDice(mode.dice, rng);
    const restored = Math.min(roll, info.max - info.current);
    const currentAfter = info.current + restored;

    char.money = money - mode.cost;
    applyHumanity(char, currentAfter, info.max);

    return {
        ok: true,
        mode,
        roll,
        restored,
        cost: mode.cost,
        currentBefore: info.current,
        currentAfter,
        max: info.max,
        moneyAfter: char.money
    };
}
