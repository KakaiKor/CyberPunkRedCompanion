// modules/gm/npc-rules.js
// Общие правила Cyberpunk RED для генераторов врагов и NPC.
import { getHP } from '../../utils.js';
import { allSkills } from '../../data/skills-data.js';
import {
    MALE_FIRST_NAMES, FEMALE_FIRST_NAMES, LAST_NAMES_COMMON, LAST_NAMES_RU, NICKNAMES
} from '../../data/npc-names.js';

export const STAT_ORDER = ['INT', 'REF', 'DEX', 'TECH', 'COOL', 'WILL', 'LUCK', 'MOVE', 'BODY', 'EMP'];

export const STAT_LABELS = {
    INT: { ru: 'ИНТ', full: 'Интеллект' },
    REF: { ru: 'РЕФ', full: 'Рефлексы' },
    DEX: { ru: 'ЛВК', full: 'Ловкость' },
    TECH: { ru: 'ТЕХ', full: 'Техника' },
    COOL: { ru: 'КРУТ', full: 'Хладнокровие' },
    WILL: { ru: 'ВОЛЯ', full: 'Воля' },
    LUCK: { ru: 'УДЧ', full: 'Удача' },
    MOVE: { ru: 'СКО', full: 'Скорость' },
    BODY: { ru: 'ТЕЛО', full: 'Телосложение' },
    EMP: { ru: 'ЭМП', full: 'Эмпатия' }
};

// Сокращения характеристик из skills-data.js -> ключи характеристик
const STAT_ABBR_TO_KEY = {
    'ИНТ': 'INT',
    'РЕФ': 'REF',
    'ЛВК': 'DEX',
    'ТЕХ': 'TECH',
    'КРУТ': 'COOL',
    'ВОЛЯ': 'WILL',
    'УДЧ': 'LUCK',
    'СКО': 'MOVE',
    'ТЕЛО': 'BODY',
    'ЭМП': 'EMP'
};

// Навык -> характеристика, к которой он привязан (по данным приложения)
export const SKILL_STAT = Object.fromEntries(
    allSkills.map(skill => [skill.name, STAT_ABBR_TO_KEY[skill.stat] || null])
);

export function getSkillStat(skillName) {
    return SKILL_STAT[skillName] || null;
}

/**
 * Базовое значение навыка по правилам RED: характеристика + ранг навыка.
 */
export function skillBase(stats, skillName, rank) {
    const statKey = getSkillStat(skillName);
    if (!statKey) return rank;
    return (stats[statKey] || 0) + rank;
}

/**
 * Собирает блок навыков (базы) из рангов навыков.
 */
export function buildSkills(stats, skillRanks) {
    const result = {};
    for (const [skillName, rank] of Object.entries(skillRanks || {})) {
        result[skillName] = skillBase(stats, skillName, rank);
    }
    return result;
}

/**
 * Производные параметры по правилам приложения/CP RED:
 * ПЗ = 10 + 5 × ceil((ТЕЛО + ВОЛЯ) / 2) (таблица getHP),
 * порог тяжёлого ранения = половина ПЗ (вверх),
 * спасбросок от смерти = ТЕЛО.
 */
export function deriveCombatStats(stats) {
    const body = stats.BODY || 0;
    const will = stats.WILL || 0;
    const hp = getHP(body, will);
    const severe = Math.ceil(hp / 2);
    const deathSave = body;
    const humanity = (stats.EMP || 0) * 10;
    const initiative = stats.REF || 0;
    return { hp, severe, deathSave, humanity, initiative };
}

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

export function pickRandom(list, fallback = '') {
    if (!Array.isArray(list) || list.length === 0) return fallback;
    return list[Math.floor(Math.random() * list.length)];
}

const FEMININE_NICKNAME_FORMS = {
    'Ржавый': 'Ржавая',
    'Тихий': 'Тихая'
};

const FEMININE_ADJECTIVAL_SURNAMES = {
    'Белый': 'Белая',
    'Чёрный': 'Чёрная',
    'Кривой': 'Кривая',
    'Толстой': 'Толстая',
    'Косой': 'Косая',
    'Седой': 'Седая'
};

function feminineLastName(last) {
    if (!last) return last;
    if (FEMININE_ADJECTIVAL_SURNAMES[last]) return FEMININE_ADJECTIVAL_SURNAMES[last];
    if (/(ов|ев|ёв|ин|ын)$/.test(last)) return `${last}а`;
    return last;
}

/**
 * Случайный персонаж: имя, согласованное с полом, и сам пол для описания.
 */
export function randomPerson({ nicknameChance = 0.3, gender } = {}) {
    const g = gender === 'm' || gender === 'f'
        ? gender
        : (Math.random() < 0.5 ? 'm' : 'f');
    const first = pickRandom(
        g === 'f' ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES,
        g === 'f' ? 'Кира' : 'Джек'
    );
    const lastPool = Math.random() < 0.35 ? LAST_NAMES_RU : LAST_NAMES_COMMON;
    let last = pickRandom(lastPool, 'Смит');
    if (g === 'f') last = feminineLastName(last);
    let nick = '';
    if (Math.random() < nicknameChance) {
        let nickname = pickRandom(NICKNAMES, 'Тень');
        if (g === 'f' && FEMININE_NICKNAME_FORMS[nickname]) nickname = FEMININE_NICKNAME_FORMS[nickname];
        nick = ` «${nickname}»`;
    }
    return { name: `${first}${nick} ${last}`, gender: g };
}

/**
 * Случайное имя персонажа; иногда с уличным прозвищем.
 * Можно передать gender: 'm' | 'f', чтобы имя совпало с описанием.
 */
export function randomPersonName({ nicknameChance = 0.3, gender } = {}) {
    return randomPerson({ nicknameChance, gender }).name;
}

const MACHINE_MODELS = {
    turret: {
        prefix: 'Автотурель',
        models: ['Оса', 'Гроза', 'Страж', 'Коготь', 'Зенит', 'Цербер', 'Око', 'Шквал', 'Бастион', 'Рубеж', 'Гарпия', 'Скала', 'Игла', 'Молот', 'Караул']
    },
    drone: {
        prefix: 'Дрон',
        models: ['Шершень', 'Сова', 'Стриж', 'Скат', 'Паук', 'Коршун', 'Светляк', 'Серпантин', 'Клещ', 'Гарпия', 'Зяблик', 'Вьюн']
    }
};

/** Серийное обозначение машины (турели, дрона) вместо человеческого имени. */
export function generateMachineName(typeKey = 'turret') {
    const set = MACHINE_MODELS[typeKey] || MACHINE_MODELS.turret;
    const model = pickRandom(set.models, 'Оса');
    const serial = Math.floor(Math.random() * 90) + 10;
    return `${set.prefix} «${model}-${serial}»`;
}

// Отображаемые названия уровней угрозы и CSS-модификаторы
export const THREAT_META = {
    civilian: { label: 'Гражданский', ru: 'Гражданский', slug: 'civilian' },
    mook: { label: 'Mook', ru: 'Пешка', slug: 'mook' },
    lieutenant: { label: 'Lieutenant', ru: 'Лейтенант', slug: 'lieutenant' },
    'mini-boss': { label: 'Mini-Boss', ru: 'Мини-босс', slug: 'miniboss' },
    boss: { label: 'Boss', ru: 'Босс', slug: 'boss' },
    legendary: { label: 'Legendary', ru: 'Легенда', slug: 'legendary' }
};

export function getThreatMeta(threat) {
    const slug = String(threat || '').toLowerCase().replace(/[^a-z-]/g, '');
    return THREAT_META[slug] || { label: threat || 'Неизвестно', ru: threat || 'Неизвестно', slug: slug || 'unknown' };
}

export function isLegendary(template) {
    return String(template?.threat || '').toLowerCase() === 'legendary';
}

/**
 * Оружейная атака = базовое значение навыка владения оружием.
 */
export function weaponAttack(weapon, skills, stats) {
    if (!weapon) return 0;
    if (weapon.skill && skills && typeof skills[weapon.skill] === 'number') {
        return skills[weapon.skill];
    }
    const statKey = weapon.skill ? getSkillStat(weapon.skill) : null;
    return statKey && stats ? (stats[statKey] || 0) : 0;
}

/**
 * Атака оружия с расшифровкой: итоговая база + из чего она сложилась.
 * В CP RED бросок атаки = 1d10 + характеристика + ранг навыка владения оружием.
 */
export function getWeaponAttackDetails(weapon, skills, stats, skillRanks = {}) {
    if (!weapon) return { total: 0, breakdown: '', statKey: null, statLabel: '', statValue: null, rank: null };
    const total = weaponAttack(weapon, skills, stats);
    const skillName = weapon.skill || '';
    const statKey = skillName ? getSkillStat(skillName) : null;
    const statLabel = statKey ? (STAT_LABELS[statKey]?.ru || statKey) : '';
    const statValue = statKey && stats ? (stats[statKey] || 0) : null;
    const rank = skillName && skillRanks ? skillRanks[skillName] : undefined;
    let breakdown = '';
    if (statKey && statValue != null && skillName) {
        if (rank != null) {
            breakdown = `${statLabel} ${statValue} + ${skillName} ${rank}`;
        } else {
            breakdown = `${statLabel} ${statValue}`;
        }
        // Если база в данных не совпала с формулой — не показываем вводящую в заблуждение расшифровку.
        if (rank != null && statValue + rank !== total) breakdown = '';
    }
    return { total, breakdown, statKey, statLabel, statValue, rank };
}

export function formatWeaponLine(weapon) {
    const parts = [];
    if (weapon.mag != null) parts.push(`маг. ${weapon.mag}`);
    if (weapon.rof != null) parts.push(`ROF ${weapon.rof}`);
    if (weapon.notes) parts.push(weapon.notes);
    return parts.join(' · ');
}
