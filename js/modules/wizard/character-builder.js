// js/modules/wizard/character-builder.js
// Шестишаговый конструктор персонажа — интеграция одобренного прототипа.
// Работает внутри модального окна #wizardContent и сохраняет персонажа
// в тот же формат, что и остальное приложение (cpr_character).
//
// Правила (Cyberpunk RED, «Бегущий по грани»):
//   • 62 очка ХАР, каждая ХАР от 2 до 8;
//   • 86 очков навыков, уровень 2–6, базовые навыки уже на 2 и бесплатны;
//   • 2550 eb на снаряжение и импланты;
//   • ПЗ = 10 + 5 × ceil((ТЕЛО + ВОЛЯ) / 2);
//   • Человечность = ЭМП × 10 − потеря от имплантов.

import { allSkills, roleTemplates } from '../../data/skills-data.js';
import { rolesData } from '../../data/roles-data.js';
import { rangedWeapons, meleeWeapons, armors, detailedCyberware, gearItems } from '../../data.js';
import { getHP } from '../../utils.js';
import { saveCharacter as persistCharacter, loadCharacter as loadSavedCharacter } from '../../storage.js';
import { icon } from '../ui/icons.js';
import { getRequirements, areRequirementsMet } from '../../data/cyberware-requirements.js';
import { computeHumanity } from '../humanity-rules.js';
import { findCyberdeckRecord } from '../../data/net-decks.js';

/* ---------- КОНСТАНТЫ ---------- */
const BUDGET_STATS = 62;
const BUDGET_SKILLS = 86;
const BUDGET_GEAR = 2550;
const STORAGE_KEY = 'cpred_character_draft_v2';
const OLD_STORAGE_KEY = 'wizard_progress';

const STEPS = [
    { n: 1, label: 'Личность', sub: 'Имя и корни' },
    { n: 2, label: 'Роль', sub: 'Архетип и ранг' },
    { n: 3, label: 'Характеристики', sub: '62 очка' },
    { n: 4, label: 'Навыки', sub: '86 очков' },
    { n: 5, label: 'Снаряжение', sub: '2550 eb' },
    { n: 6, label: 'Проверка', sub: 'Итог и сохранение' }
];

const STEP_HINTS = {
    1: 'Имя и пара деталей — этого достаточно, чтобы персонаж перестал быть «безымянным». Остальное подставится из роли.',
    2: 'Роль — это архетип, а не жёсткий класс. Она задаёт стартовые навыки и набор снаряжения; характеристики вы распределите сами на следующем шаге.',
    3: 'Поднимите характеристики с базовых 2 до 8 так, чтобы их сумма составила 62. Кнопка «Пресет роли» заполнит их автоматически, если не хотите считать вручную.',
    4: 'Отметьте навыки, которыми персонаж будет пользоваться в игре. Базовые уже на 2, бюджет — 86 очков, дорогие навыки помечены ×2.',
    5: 'Соберите стартовый комплект в рамках 2550 eb: возьмите готовый набор роли или выберите предметы вручную в режиме «Собрать по себя».',
    6: 'Проверьте итог, добавьте зацепки для Мастера и сохраните. Черновик останется в браузере, даже если закрыть вкладку.'
};

const TIPS = {
    1: 'Имя можно придумать позже. «Быстрый старт» соберёт готовый черновик, а вы поменяете то, что не понравилось.',
    2: 'Не выбирайте роль по «силе»: берите ту, чьими занятиями хочется заниматься в игре. Пресет всё равно можно подстроить.',
    3: 'Два-три высоких показателя работают лучше ровных шестёрок. Соло живёт на ТЕЛЕ и РЕФ, нетраннер — на ИНТ и ТЕХ.',
    4: 'Поднимайте навыки, которые будете бросать за столом. Редкий навык на 6 полезнее пяти навыков на 3.',
    5: 'Набор роли — быстрый старт. «Собрать по себя» пригодится, если нужен нестандартный комплект: оружие, броня и импланты выбираются вручную, бюджет тот же.',
    6: 'Перед сохранением проверьте имя, роль и остаток бюджета. Всё остальное можно изменить позже.'
};

const STATS = [
    { key: 'INT', short: 'ИНТ', name: 'Интеллект', desc: 'Память, анализ, взлом' },
    { key: 'REF', short: 'РЕФ', name: 'Реакция', desc: 'Скорость и стрельба' },
    { key: 'DEX', short: 'ЛВК', name: 'Ловкость', desc: 'Точность и координация' },
    { key: 'TECH', short: 'ТЕХ', name: 'Техника', desc: 'Ремонт и электроника' },
    { key: 'COOL', short: 'КРУТ', name: 'Хладнокровие', desc: 'Стресс и харизма' },
    { key: 'WILL', short: 'ВОЛЯ', name: 'Воля', desc: 'Концентрация и стойкость' },
    { key: 'LUCK', short: 'УДЧ', name: 'Удача', desc: 'Перебросы и шанс' },
    { key: 'MOVE', short: 'СКО', name: 'Скорость', desc: 'Движение и уклонение' },
    { key: 'BODY', short: 'ТЕЛО', name: 'Телосложение', desc: 'Здоровье и сила' },
    { key: 'EMP', short: 'ЭМП', name: 'Эмпатия', desc: 'Люди и Человечность' }
];
const STAT_BY_SHORT = Object.fromEntries(STATS.map(s => [s.short, s]));

const ROLE_ORDER = ['Соло', 'Нетраннер', 'Техник', 'Медтех', 'Медиа', 'Рокербой', 'Законник', 'Менеджер', 'Фиксер', 'Кочевник'];

// Пресеты ХАР из одобренного прототипа (сумма — 62 в каждой роли).
const ROLE_STATS = {
    'Соло': { INT: 6, REF: 8, DEX: 7, TECH: 4, COOL: 6, WILL: 6, LUCK: 5, MOVE: 7, BODY: 8, EMP: 5 },
    'Нетраннер': { INT: 8, REF: 8, DEX: 6, TECH: 7, COOL: 6, WILL: 6, LUCK: 6, MOVE: 5, BODY: 5, EMP: 5 },
    'Техник': { INT: 8, REF: 6, DEX: 7, TECH: 8, COOL: 5, WILL: 6, LUCK: 6, MOVE: 6, BODY: 5, EMP: 5 },
    'Медтех': { INT: 8, REF: 6, DEX: 6, TECH: 8, COOL: 7, WILL: 7, LUCK: 5, MOVE: 6, BODY: 5, EMP: 4 },
    'Медиа': { INT: 8, REF: 6, DEX: 6, TECH: 4, COOL: 8, WILL: 6, LUCK: 6, MOVE: 6, BODY: 5, EMP: 7 },
    'Рокербой': { INT: 6, REF: 7, DEX: 7, TECH: 4, COOL: 8, WILL: 6, LUCK: 6, MOVE: 6, BODY: 5, EMP: 7 },
    'Законник': { INT: 6, REF: 8, DEX: 6, TECH: 5, COOL: 8, WILL: 7, LUCK: 5, MOVE: 6, BODY: 7, EMP: 4 },
    'Менеджер': { INT: 8, REF: 6, DEX: 6, TECH: 5, COOL: 8, WILL: 7, LUCK: 6, MOVE: 5, BODY: 5, EMP: 6 },
    'Фиксер': { INT: 7, REF: 7, DEX: 6, TECH: 5, COOL: 8, WILL: 6, LUCK: 6, MOVE: 6, BODY: 4, EMP: 7 },
    'Кочевник': { INT: 5, REF: 8, DEX: 6, TECH: 7, COOL: 6, WILL: 6, LUCK: 5, MOVE: 8, BODY: 7, EMP: 4 }
};

// Базовое значение ХАР для «чистого» листа: пользователь поднимает их сам.
const BASE_STATS = Object.fromEntries(STATS.map(s => [s.key, 2]));

const ROLE_TAGLINES = {
    'Соло': 'Бой, тактика, выживание',
    'Нетраннер': 'Взлом, Сеть, скрытность',
    'Техник': 'Ремонт, импланты, импровизация',
    'Медтех': 'Медицина, импланты, спасение',
    'Медиа': 'Информация, репортаж, влияние',
    'Рокербой': 'Сцена, харизма, улица',
    'Законник': 'Власть, порядок, подкрепление',
    'Менеджер': 'Люди, ресурсы, амбиции',
    'Фиксер': 'Сделки, связи, чёрный рынок',
    'Кочевник': 'Дорога, выживание, семья'
};

const ROLE_ICONS = {
    'Соло': 'sword', 'Нетраннер': 'cpu', 'Техник': 'wrench', 'Медтех': 'stethoscope',
    'Медиа': 'eye', 'Рокербой': 'megaphone', 'Законник': 'shield', 'Менеджер': 'briefcase',
    'Фиксер': 'dollar', 'Кочевник': 'car'
};

const CULTURES = ['Европа', 'Северная Америка', 'Южная Америка', 'Азия', 'Африка', 'Океания', 'СССР/Россия', 'Ближний Восток'];
const NAMES = {
    'Европа': ['Джонни', 'Ви', 'Роуг', 'Керри', 'Нэнси', 'Спайдер', 'Трейс', 'Ева'],
    'Северная Америка': ['Джек', 'Морган', 'Рик', 'Сэм', 'Кейси', 'Джун', 'Билл', 'Люси'],
    'Южная Америка': ['Диего', 'Роза', 'Мигель', 'Луна', 'Сантьяго', 'Изабель'],
    'Азия': ['Кенджи', 'Юки', 'Рин', 'Хару', 'Мэй', 'Такаши', 'Сора'],
    'Африка': ['Амара', 'Кваме', 'Зури', 'Коби', 'Нала', 'Сафи'],
    'Океания': ['Кай', 'Мэл', 'Тангароа', 'Пип', 'Руа'],
    'СССР/Россия': ['Илья', 'Вера', 'Максим', 'Аня', 'Сокол', 'Мила'],
    'Ближний Восток': ['Фарид', 'Лейла', 'Омар', 'Ясмин', 'Карим', 'Нур']
};
const ALIASES = ['Сильверхенд', 'Призрак', 'Ноль', 'Вирус', 'Койот', 'Ржавчина', 'Спектр', 'Клинок', 'Пиксель', 'Тень', 'Искра', 'Механик', 'Кобра', 'Скиталец'];

// Наборы роли — из каталога js/data.js. Все цены проверены по данным приложения.
const PACKS = {
    'Соло': {
        title: 'Штурмовой набор',
        desc: 'Оружие и броня для прямого боя. Всё, чтобы выжить в первой перестрелке.',
        items: ['Тяжёлый пистолет', 'Дробовик', 'Лёгкий арморджек', 'Киберглаз', 'Нейролинк', 'Сандевистан', 'Сумка медтеха']
    },
    'Нетраннер': {
        title: 'Комплект взломщика',
        desc: 'Кибердека, разъём и минимум брони. Остальное добудете в Сети.',
        items: ['Кибердека', 'Нейролинк', 'Интерфейсный разъём', 'Киберглаз', 'Средний пистолет', 'Набор отмычек', 'Кевлар']
    },
    'Техник': {
        title: 'Мастерская в рюкзаке',
        desc: 'Инструменты, киберрука и запас деталей для импровизации.',
        items: ['Киберрука', 'Нейролинк', 'Интерфейсный разъём', 'Сумка техника', 'Средний пистолет', 'Кевлар']
    },
    'Медтех': {
        title: 'Полевой медик',
        desc: 'Медсканер, аптечка и импланты для работы на передовой.',
        items: ['Медсканер', 'Сумка медтеха', 'Нейролинк', 'Киберглаз', 'Средний пистолет', 'Кевлар']
    },
    'Медиа': {
        title: 'Репортёрский набор',
        desc: 'Запись, связь и броня. Правда — тоже оружие.',
        items: ['Киберглаз', 'Радиокоммуникатор', 'Агент', 'Кевлар', 'Средний пистолет']
    },
    'Рокербой': {
        title: 'Сценический образ',
        desc: 'Свет, звук и стиль. Толпа должна запомнить лицо.',
        items: ['Внутренний агент', 'Химкожа', 'Техноволосы', 'Средний пистолет', 'Кожа', 'Агент', 'Киберглаз']
    },
    'Законник': {
        title: 'Патрульный комплект',
        desc: 'Законная сила и броня, которую видно издалека.',
        items: ['Тяжёлый пистолет', 'Дробовик', 'Лёгкий арморджек', 'Наручники', 'Агент', 'Киберглаз']
    },
    'Менеджер': {
        title: 'Корпоративный минимум',
        desc: 'Связь, охрана и достаточно лоска для переговоров.',
        items: ['Агент', 'Тяжёлый пистолет', 'Кожа', 'Киберглаз', 'Нейролинк']
    },
    'Фиксер': {
        title: 'Набор посредника',
        desc: 'Связь, лёгкая броня и лицо, которому доверяют.',
        items: ['Средний пистолет', 'Кожа', 'Агент', 'Киберглаз', 'Нейролинк']
    },
    'Кочевник': {
        title: 'Дорожный набор',
        desc: 'Оружие, инструменты и всё, что нужно в пути.',
        items: ['Дробовик', 'Кожа', 'Мультитул', 'Агент', 'Киберглаз']
    }
};

// Дополнения к набору роли.
const EXTRA_NAMES = ['Агент', 'Кибердека', 'Медсканер', 'Сумка медтеха', 'Мультитул', 'Набор отмычек', 'Рация', 'Фонарь'];
const GEAR_FILTERS = ['Все', 'Оружие', 'Импланты', 'Снаряжение'];
const IMPLANT_GROUPS = [
    { key: 'нейро', label: 'Нейроимпланты', icon: 'brain' },
    { key: 'оптика', label: 'Оптика', icon: 'eye' },
    { key: 'аудио', label: 'Аудио', icon: 'activity' },
    { key: 'внутренние', label: 'Внутренние', icon: 'heart' },
    { key: 'внешние', label: 'Внешние', icon: 'shield' },
    { key: 'конечности', label: 'Конечности', icon: 'cpu' },
    { key: 'боргирование', label: 'Боргирование', icon: 'bot' },
    { key: 'стилевые', label: 'Стилевые', icon: 'sparkles' }
];

/* ---------- КАТАЛОГ ПРЕДМЕТОВ ---------- */
function humanityOf(value) {
    const n = parseInt(String(value || '0'), 10);
    return Number.isFinite(n) ? n : 0;
}

const CATALOG = [];
for (const w of rangedWeapons) {
    CATALOG.push({ name: w.name, cat: 'Оружие', cost: w.cost, hum: 0, armor: 0, note: `${w.dmg || ''}${w.rof ? ` · ROF ${w.rof}` : ''}`.trim() });
}
for (const w of meleeWeapons) {
    CATALOG.push({ name: w.name, cat: 'Оружие', cost: w.cost, hum: 0, armor: 0, note: `${w.dmg || ''}${w.rof ? ` · ROF ${w.rof}` : ''}`.trim() });
}
for (const a of armors) {
    CATALOG.push({ name: a.name, cat: 'Броня', cost: a.cost, hum: 0, armor: Number(a.sp) || 0, note: `СП ${a.sp ?? '—'}${a.penalty ? ` · штраф ${a.penalty}` : ''}` });
}
for (const c of detailedCyberware) {
    if (!c.humanity || !Number.isFinite(c.cost)) continue;
    CATALOG.push({ name: c.name, cat: 'Импланты', sub: c.type, install: c.install || '', cost: c.cost, hum: humanityOf(c.humanity), armor: 0, note: c.effect || c.type || '' });
}
for (const g of gearItems) {
    CATALOG.push({ name: g.name, cat: 'Снаряжение', cost: g.cost, hum: 0, armor: 0, note: g.category || '' });
}
const ITEM_BY_NAME = new Map(CATALOG.map(item => [item.name, item]));

// Броня: отдельные слоты для тела и головы (как в правилах — СП по зонам).
const WEARABLE_ARMORS = armors.filter(a => a.sp !== null && a.sp !== undefined && Number.isFinite(Number(a.sp)));
const ARMORS_BY_NAME = new Map(WEARABLE_ARMORS.map(a => [a.name, a]));
const ARMOR_NAMES = new Set(armors.map(a => a.name));
const BODYWEIGHT = 'Костюм Bodyweight';

function packArmorDefaults(role) {
    const items = PACKS[role]?.items || [];
    const armor = items.find(name => ARMORS_BY_NAME.has(name)) || '';
    return { body: armor, head: armor === BODYWEIGHT ? armor : '' };
}

/** Убирает импланты, чьи базовые импланты больше не выбраны (каскадно). */
function pruneImplantDependents(list) {
    let result = [...new Set(list)];
    const removed = [];
    let changed = true;
    while (changed) {
        changed = false;
        const next = [];
        for (const name of result) {
            const item = ITEM_BY_NAME.get(name);
            const needsBase = item && item.cat === 'Импланты' && getRequirements(name).length > 0;
            if (needsBase && !areRequirementsMet(name, result)) {
                if (!removed.includes(name)) removed.push(name);
                changed = true;
            } else {
                next.push(name);
            }
        }
        result = next;
    }
    return { list: result, removed };
}

/* ---------- УТИЛИТЫ ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));
const fmt = n => Number(n).toLocaleString('ru-RU');
const plural = (n, one, few, many) => {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (last === 1) return one;
    if (last >= 2 && last <= 4) return few;
    return many;
};
const pick = list => list[Math.floor(Math.random() * list.length)];
const rnd = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function defaultState() {
    return {
        step: 1,
        name: '', alias: '', culture: 'Европа', avatar: 0, avatarMode: 'color', customAvatar: '',
        role: 'Соло', roleRank: 4,
        stats: { ...BASE_STATS },
        statsManual: true,
        skills: { ...roleTemplates['Соло'] },
        gearMode: 'pack',
        gearExtras: [],
        customGear: [],
        armorBody: 'Лёгкий арморджек',
        armorHead: '',
        notes: '',
        saved: false
    };
}

function normalizeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    const next = { ...base, ...raw };
    next.step = Math.min(6, Math.max(1, Number(next.step) || 1));
    next.avatar = Math.min(5, Math.max(0, Number(next.avatar) || 0));
    next.customAvatar = typeof next.customAvatar === 'string'
        && /^data:image\//.test(next.customAvatar)
        && next.customAvatar.length <= 1200000
        ? next.customAvatar : '';
    next.avatarMode = next.avatarMode === 'photo' && next.customAvatar ? 'photo' : 'color';
    next.roleRank = Math.min(10, Math.max(1, Number(next.roleRank) || 4));
    if (!ROLE_STATS[next.role]) next.role = 'Соло';
    if (!CULTURES.includes(next.culture)) next.culture = 'Европа';

    // Старые черновики (без флага statsManual) получили ХАР из пресета роли —
    // сбрасываем их к базовым 2, чтобы игрок распределил очки сам.
    const stats = {};
    const legacyPreset = raw.statsManual !== true;
    for (const s of STATS) {
        const value = Number(next.stats?.[s.key]);
        stats[s.key] = !legacyPreset && Number.isFinite(value)
            ? Math.min(8, Math.max(2, Math.round(value)))
            : BASE_STATS[s.key];
    }
    next.stats = stats;
    next.statsManual = true;

    const skills = {};
    for (const [name, level] of Object.entries(next.skills || {})) {
        if (!allSkills.some(s => s.name === name)) continue;
        const lvl = Number(level);
        if (Number.isFinite(lvl) && lvl > 0) skills[name] = Math.min(6, Math.max(0, Math.round(lvl)));
    }
    next.skills = skills;

    next.gearMode = next.gearMode === 'custom' ? 'custom' : 'pack';
    const rawExtras = Array.isArray(raw.gearExtras) ? raw.gearExtras : [];
    const rawCustom = Array.isArray(raw.customGear) ? raw.customGear : [];
    next.gearExtras = rawExtras.filter(n => ITEM_BY_NAME.has(n) && !ARMOR_NAMES.has(n));
    next.customGear = [...new Set(rawCustom.filter(n => ITEM_BY_NAME.has(n) && !ARMOR_NAMES.has(n)))];
    next.customGear = pruneImplantDependents(next.customGear).list;
    if (Object.prototype.hasOwnProperty.call(raw, 'armorBody') || Object.prototype.hasOwnProperty.call(raw, 'armorHead')) {
        next.armorBody = ARMORS_BY_NAME.has(raw.armorBody) ? raw.armorBody : '';
        next.armorHead = ARMORS_BY_NAME.has(raw.armorHead) ? raw.armorHead : '';
    } else {
        // Старые черновики: переносим броню из набора/своего комплекта в слоты.
        const legacy = next.gearMode === 'custom'
            ? rawCustom
            : [...(PACKS[next.role]?.items || []), ...rawExtras];
        const legacyArmors = legacy.map(n => ARMORS_BY_NAME.get(n)).filter(Boolean);
        const best = legacyArmors.slice().sort((a, b) => (Number(b.sp) || 0) - (Number(a.sp) || 0))[0];
        next.armorBody = best ? best.name : '';
        next.armorHead = legacyArmors.some(a => a.name === BODYWEIGHT) ? BODYWEIGHT : '';
    }
    if (next.armorBody === BODYWEIGHT || next.armorHead === BODYWEIGHT) {
        next.armorBody = BODYWEIGHT;
        next.armorHead = BODYWEIGHT;
    }
    next.notes = typeof next.notes === 'string' ? next.notes.slice(0, 600) : '';
    next.saved = Boolean(next.saved);
    next.name = typeof next.name === 'string' ? next.name.slice(0, 40) : '';
    next.alias = typeof next.alias === 'string' ? next.alias.slice(0, 32) : '';
    return next;
}

/* ---------- КЛАСС ---------- */
export class CharacterBuilder {
    constructor(root) {
        this.root = root;
        this.state = normalizeState(this._read() || this._seedFromSaved());
        this.skillFilter = 'Все';
        this.skillQuery = '';
        this.gearFilter = 'Все';
        this.gearQuery = '';
        this._mounted = false;
        this._saveTimer = null;
        this._toastTimer = null;
        this._toastUndo = null;
    }

    /* ----- хранение черновика ----- */
    _read() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch { return null; }
    }

    /** Если черновика нет, но персонаж уже сохранён — начинаем с него, а не с пустого листа. */
    _seedFromSaved() {
        try {
            const saved = loadSavedCharacter();
            if (!saved || typeof saved !== 'object' || !saved.name) return null;
            return {
                name: saved.name,
                alias: saved.alias || '',
                culture: saved.culture,
                role: saved.role,
                roleRank: saved.roleRank,
                stats: saved.baseStats || undefined,
                statsManual: true,
                skills: saved.skills || {},
                notes: saved.notes || '',
                avatar: Number(saved.avatarIndex) || 0,
                customAvatar: typeof saved.avatar === 'string' && saved.avatar.startsWith('data:image') ? saved.avatar : '',
                avatarMode: typeof saved.avatar === 'string' && saved.avatar.startsWith('data:image') ? 'photo' : 'color',
                saved: true,
                step: 1
            };
        } catch { return null; }
    }

    _persist() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
            localStorage.removeItem(OLD_STORAGE_KEY);
        } catch (e) {
            console.warn('[CharacterBuilder] Не удалось сохранить черновик', e);
        }
    }

    _scheduleSave() {
        clearTimeout(this._saveTimer);
        this._saveTimer = setTimeout(() => this._persist(), 250);
    }

    _markDirty() {
        this.state.saved = false;
        this._scheduleSave();
    }

    /* ----- вычисления ----- */
    statValue(key) { return Number(this.state.stats[key]) || 0; }
    statsSpent() { return STATS.reduce((sum, s) => sum + this.statValue(s.key), 0); }
    hpValue() { return 10 + 5 * Math.ceil((this.statValue('BODY') + this.statValue('WILL')) / 2); }

    skillLevel(skill) {
        const saved = this.state.skills[skill.name];
        return saved === undefined ? (skill.base ? 2 : 0) : Number(saved);
    }
    skillCost(skill) {
        const level = this.skillLevel(skill);
        return (skill.base ? Math.max(0, level - 2) : level) * (skill.costMult || 1);
    }
    skillSpent() { return allSkills.reduce((sum, s) => sum + this.skillCost(s), 0); }
    skillRemaining() { return BUDGET_SKILLS - this.skillSpent(); }
    skillTotal(skill) { return this.statValue(STAT_BY_SHORT[skill.stat]?.key || 'INT') + this.skillLevel(skill); }

    pack() { return PACKS[this.state.role] || PACKS['Соло']; }
    packItems() { return this.pack().items.filter(n => ITEM_BY_NAME.has(n)); }

    selectedNames() {
        const names = this.state.gearMode === 'custom'
            ? [...new Set(this.state.customGear)]
            : [...new Set([...this.packItems(), ...this.state.gearExtras])];
        return names.filter(name => !ARMOR_NAMES.has(name));
    }

    gearSelection() {
        const baseItems = this.selectedNames()
            .map(name => ({ name, ...ITEM_BY_NAME.get(name) }))
            .filter(i => i.cat);
        const bodyInfo = ARMORS_BY_NAME.get(this.state.armorBody) || null;
        const headInfo = ARMORS_BY_NAME.get(this.state.armorHead) || null;
        const armorItems = [];
        let armorCost = 0;
        if (bodyInfo) {
            armorItems.push({
                name: bodyInfo.name, label: `Тело · ${bodyInfo.name}`, cat: 'Броня',
                cost: bodyInfo.cost, hum: 0, armor: Number(bodyInfo.sp) || 0, slot: 'body'
            });
            armorCost += bodyInfo.cost || 0;
        }
        if (headInfo) {
            const coveredBySuit = Boolean(bodyInfo && bodyInfo.name === BODYWEIGHT && headInfo.name === BODYWEIGHT);
            const cost = coveredBySuit ? 0 : (headInfo.cost || 0);
            armorItems.push({
                name: headInfo.name, label: `Голова · ${headInfo.name}${coveredBySuit ? ' (в костюме)' : ''}`, cat: 'Броня',
                cost, hum: 0, armor: Number(headInfo.sp) || 0, slot: 'head'
            });
            armorCost += cost;
        }
        const items = [...baseItems, ...armorItems];
        const cost = baseItems.reduce((sum, i) => sum + (i.cost || 0), 0) + armorCost;
        const hum = baseItems.reduce((sum, i) => sum + (i.hum || 0), 0);
        const armorBody = bodyInfo ? Number(bodyInfo.sp) || 0 : 0;
        const armorHead = headInfo ? Number(headInfo.sp) || 0 : 0;
        const armor = Math.max(armorBody, armorHead);
        const custom = this.state.gearMode === 'custom';
        return {
            mode: this.state.gearMode,
            pack: this.pack(),
            extras: this.state.gearExtras,
            items,
            title: custom ? 'Свой комплект' : this.pack().title,
            cost,
            armorCost,
            armor,
            armorBody,
            armorHead,
            bodyArmor: bodyInfo ? bodyInfo.name : '',
            headArmor: headInfo ? headInfo.name : '',
            hum,
            remaining: BUDGET_GEAR - cost
        };
    }

    extraOptions() {
        const inPack = new Set(this.packItems());
        return EXTRA_NAMES
            .filter(name => ITEM_BY_NAME.has(name) && !inPack.has(name))
            .map(name => ({ name, ...ITEM_BY_NAME.get(name) }));
    }

    humanityValue() { return Math.max(0, this.statValue('EMP') * 10 - this.gearSelection().hum); }

    readiness() {
        const gear = this.gearSelection();
        let ready = 0;
        if (this.state.name.trim()) ready++;
        if (ROLE_STATS[this.state.role]) ready++;
        if (this.statsSpent() === BUDGET_STATS) ready++;
        if (this.skillSpent() > 0 && this.skillSpent() <= BUDGET_SKILLS) ready++;
        if (gear.cost > 0 && gear.cost <= BUDGET_GEAR) ready++;
        if (this.state.saved) ready++;
        return ready;
    }

    initials() {
        const parts = this.state.name.trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return '?';
        return parts.slice(0, 2).map(p => p[0]).join('').toUpperCase();
    }

    roleInfo() {
        return rolesData.find(r => r.name === this.state.role) || rolesData[0] || {
            name: this.state.role, skill: 'Роль', description: '', ranks: []
        };
    }

    /* ----- уведомления ----- */
    showToast(text, actionLabel, actionFn) {
        const toast = $('#cpToast', this.root);
        if (!toast) return;
        this._toastUndo = actionFn || null;
        const textEl = $('#cpToastText', this.root);
        const action = $('#cpToastAction', this.root);
        if (textEl) textEl.textContent = text;
        if (action) {
            action.hidden = !actionLabel;
            action.textContent = actionLabel || 'Вернуть';
        }
        toast.hidden = false;
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => this.hideToast(), 7000);
    }

    hideToast() {
        const toast = $('#cpToast', this.root);
        if (toast) toast.hidden = true;
        this._toastUndo = null;
    }

    /* ----- монтирование ----- */
    mount() {
        if (!this.root) return;
        this.renderAll();
        if (!this._mounted) {
            this._bind();
            this._mounted = true;
        }
    }

    // Публичный метод для main.js (вызывается при открытии модалки).
    renderStep() { this.renderAll(); }

    /** Возвращает модальное окно к началу, чтобы новый шаг не открывался «с середины». */
    _resetScroll() {
        const scroller = this.root.closest('.wizard-modal');
        if (scroller) scroller.scrollTop = 0;
    }

    /* ----- навигация ----- */
    setStep(n, options = {}) {
        this.state.step = Math.min(6, Math.max(1, Number(n) || 1));
        this._scheduleSave();
        this.renderAll();
        this._resetScroll();
        if (options.focus !== false) {
            const title = $('#stepTitle', this.root);
            if (title) title.focus({ preventScroll: true });
        }
    }

    validateStep(step = this.state.step) {
        if (step === 3) {
            const total = this.statsSpent();
            if (total !== BUDGET_STATS) {
                this.showToast(`Сумма ХАР должна быть ровно ${BUDGET_STATS}. Сейчас ${total}, осталось ${BUDGET_STATS - total}.`);
                return false;
            }
        }
        if (step === 4) {
            const spent = this.skillSpent();
            if (spent > BUDGET_SKILLS) {
                this.showToast(`Превышение очков навыков на ${spent - BUDGET_SKILLS}. Понизьте уровни.`);
                return false;
            }
        }
        if (step === 5) {
            const gear = this.gearSelection();
            if (gear.cost > BUDGET_GEAR) {
                this.showToast(`Бюджет превышен на ${fmt(gear.cost - BUDGET_GEAR)} eb. Уберите лишнее.`);
                return false;
            }
        }
        return true;
    }

    nextStep() {
        if (!this.validateStep()) return;
        if (this.state.step < 6) this.setStep(this.state.step + 1);
        else this.save();
    }

    prevStep() {
        if (this.state.step > 1) this.setStep(this.state.step - 1);
    }

    /* ============================================================
       РЕНДЕР
       ============================================================ */
    renderAll() {
        if (!this.root) return;
        this.root.innerHTML = this.shell();
        this.renderStepper();
        this.renderPanelHead();
        this.renderIdentity();
        this.renderRoles();
        this.renderStats();
        this.renderSkills();
        this.renderGear();
        this.renderSummary();
        this.renderPreview();
        this.renderStepView();
        this.renderSaveState();
    }

    shell() {
        return `<div class="cp-builder" id="cpBuilder">
  <div class="page-head">
    <div>
      <h1>Создание персонажа <span class="tag is-warn" id="draftTag">черновик</span></h1>
      <p class="page-sub">Шесть шагов вместо длинной анкеты: выберите роль, подстройте цифры — карточка справа обновится сама. Имя можно ввести позже, черновик не потеряется.</p>
    </div>
    <div class="page-actions">
      <button type="button" class="btn btn-primary" data-action="quick">${icon('zap', { size: 16, className: 'icon' })} Быстрый старт</button>
      <button type="button" class="btn" data-action="random">${icon('dice', { size: 16, className: 'icon' })} Случайный</button>
    </div>
  </div>

  <div class="studio">
    <aside class="stepper" aria-label="Шаги создания персонажа">
      <div class="stepper-head"><strong>Шаги</strong><span id="stepCounter">1 / 6</span></div>
      <div class="progress" role="progressbar" aria-label="Прогресс создания" aria-valuemin="1" aria-valuemax="6" aria-valuenow="1" id="stepProgress">
        <span id="stepProgressBar" style="width: 16.6%"></span>
      </div>
      <ol class="steps" id="stepList"></ol>
      <div class="stepper-foot">
        <strong>Можно вернуться на любой шаг</strong>
        Ответы сохраняются автоматически в этом браузере.
      </div>
    </aside>

    <section class="panel" aria-labelledby="stepTitle">
      <div class="panel-head">
        <div class="kicker"><span class="line" aria-hidden="true"></span><span id="stepKicker">Шаг 1 из 6</span></div>
        <h2 id="stepTitle" tabindex="-1">Личность</h2>
        <p class="hint" id="stepHint"></p>
      </div>

      <div class="panel-body" id="stepBody">
        <section class="step-section" id="step-1" data-step="1" aria-labelledby="stepTitle">
          <div class="field-grid">
            <div class="field">
              <label for="cpName">Имя персонажа <span class="req" aria-hidden="true">*</span></label>
              <input class="input" id="cpName" type="text" maxlength="40" placeholder="Например, Джонни" autocomplete="off">
              <span class="field-hint">Так персонажа будут называть за столом. Можно изменить позже.</span>
            </div>
            <div class="field">
              <label for="cpAlias">Прозвище</label>
              <input class="input" id="cpAlias" type="text" maxlength="32" placeholder="Например, Сильверхенд" autocomplete="off">
              <span class="field-hint">Уличное имя — необязательно.</span>
            </div>
            <div class="field">
              <label for="cpCulture">Культурные корни</label>
              <select class="select" id="cpCulture">
                ${CULTURES.map(c => `<option value="${esc(c)}">${c === 'СССР/Россия' ? 'СССР / Россия' : esc(c)}</option>`).join('')}
              </select>
              <span class="field-hint">Влияет на имя и родной язык.</span>
            </div>
            <div class="field span-2">
              <span class="field-label" id="avatarLabel">Аватар</span>
              <div class="avatar-picker" id="avatarPicker" role="group" aria-labelledby="avatarLabel"></div>
              <div class="avatar-upload">
                <button type="button" class="avatar-upload-btn" data-action="avatar-pick">${icon('upload', { size: 14, className: 'icon' })} Загрузить фото</button>
                <button type="button" class="avatar-remove-btn" data-avatar-clear hidden>Убрать фото</button>
                <input type="file" id="cpAvatarInput" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
                <span class="field-hint">Выберите цвет или загрузите своё фото — оно попадёт в карточку персонажа.</span>
              </div>
            </div>
          </div>

          <div class="section-block">
            <div class="subhead"><h3>${icon('zap', { size: 16, className: 'icon' })} Не хочется заполнять вручную?</h3></div>
            <div class="save-banner">
              ${icon('sparkles', { size: 18, className: 'icon' })}
              <p><strong>Быстрый старт</strong> подставит имя, роль, характеристики, навыки и набор снаряжения. Дальше можно править что угодно — это черновик.</p>
              <button type="button" class="btn btn-sm btn-cyan" data-action="quick">Собрать за минуту</button>
            </div>
          </div>
        </section>

        <section class="step-section" id="step-2" data-step="2" hidden aria-labelledby="stepTitle">
          <div class="subhead">
            <h3>${icon('users', { size: 16, className: 'icon' })} Выберите роль</h3>
            <span class="field-hint">Роль подскажет навыки и снаряжение; ХАР распределите вручную</span>
          </div>
          <div class="role-grid" id="roleGrid" role="radiogroup" aria-label="Роль персонажа"></div>
          <div class="role-detail" id="roleDetail"></div>
        </section>

        <section class="step-section" id="step-3" data-step="3" hidden aria-labelledby="stepTitle">
          <div class="subhead">
            <h3>${icon('activity', { size: 16, className: 'icon' })} Распределите очки</h3>
            <div class="right">
              <button type="button" class="btn btn-sm" data-action="stat-preset">Пресет роли</button>
              <button type="button" class="btn btn-sm" data-action="stat-random">${icon('dice', { size: 14, className: 'icon' })} Случайно</button>
            </div>
          </div>
          <div class="budget" id="statBudget" role="status" aria-live="polite"></div>
          <div class="stat-grid" id="statGrid"></div>
          <div class="derived-grid" id="derivedGrid" aria-label="Производные характеристики"></div>
          <p class="field-hint" style="margin-top: 10px">Каждая характеристика от 2 до 8. Значение можно ввести с клавиатуры или менять кнопками − / +. ПЗ и Человечность пересчитываются автоматически — вручную ничего считать не нужно.</p>
        </section>

        <section class="step-section" id="step-4" data-step="4" hidden aria-labelledby="stepTitle">
          <div class="subhead">
            <h3>${icon('target', { size: 16, className: 'icon' })} Список навыков</h3>
            <div class="right">
              <button type="button" class="btn btn-sm" data-action="skill-preset">Пресет роли</button>
            </div>
          </div>
          <div class="budget" id="skillBudget" role="status" aria-live="polite"></div>
          <div class="skill-toolbar">
            <label class="search-field">
              <span class="sr-only">Поиск навыка</span>
              <input class="input" id="skillSearch" type="search" placeholder="Найти навык…" autocomplete="off">
            </label>
            <div class="filter-chips" id="skillFilters" role="group" aria-label="Категории навыков"></div>
          </div>
          <div class="skill-list" id="skillList"></div>
          <p class="field-hint" style="margin-top: 10px">Базовые навыки уже стоят на 2 и не тратят бюджет. Навыки с меткой <span class="skill-cost">×2</span> стоят вдвое дороже. Показатель проверки = ХАР + уровень.</p>
        </section>

        <section class="step-section" id="step-5" data-step="5" hidden aria-labelledby="stepTitle">
          <div class="subhead">
            <h3>${icon('briefcase', { size: 16, className: 'icon' })} Комплект и импланты</h3>
          </div>
          <div class="gear-modes" id="gearModes" role="group" aria-label="Способ сборки снаряжения"></div>
          <div class="budget" id="gearBudget" role="status" aria-live="polite"></div>

          <div class="armor-slots" id="armorSlots" aria-label="Броня: тело и голова"></div>

          <div id="gearPackPane">
            <div class="gear-pack" id="gearPack"></div>
            <div class="section-block">
              <div class="subhead">
                <h3>${icon('plus', { size: 16, className: 'icon' })} Дополнения</h3>
                <button type="button" class="btn btn-sm" data-action="gear-reset">${icon('refresh', { size: 14, className: 'icon' })} Сбросить</button>
              </div>
              <div class="gear-grid" id="gearExtras"></div>
            </div>
          </div>

          <div id="gearCustom" hidden>
            <div class="gear-custom-bar">
              <p id="gearCustomSummary">Ничего не выбрано.</p>
              <div class="gear-custom-actions">
                <button type="button" class="btn btn-sm" data-action="gear-seed">${icon('shield', { size: 14, className: 'icon' })} Взять набор роли</button>
                <button type="button" class="btn btn-sm" data-action="gear-clear">${icon('refresh', { size: 14, className: 'icon' })} Очистить</button>
              </div>
            </div>
            <div class="skill-toolbar" style="margin-top: 12px">
              <label class="search-field">
                <span class="sr-only">Поиск предмета</span>
                <input class="input" id="gearSearch" type="search" placeholder="Найти предмет…" autocomplete="off">
              </label>
              <div class="filter-chips" id="gearFilters" role="group" aria-label="Категории снаряжения"></div>
            </div>
            <div id="gearCatalog"></div>
          </div>

          <p class="field-hint" style="margin-top: 10px">Броня выбирается отдельно для тела и головы: СП и штраф считаются по каждой зоне. Костюм Bodyweight закрывает обе зоны и оплачивается один раз. Импланты уменьшают Человечность и сгруппированы по категориям: опции вроде Киберглаза или Нейролинка доступны только после установки базового импланта. Если она опустится ниже 20, интерфейс предупредит о риске киберпсихоза.</p>
        </section>

        <section class="step-section" id="step-6" data-step="6" hidden aria-labelledby="stepTitle">
          <div id="summaryHero"></div>
          <div class="summary-columns" id="summaryColumns"></div>
          <div class="field" style="margin-top: 16px">
            <label for="cpNotes">Заметки и зацепки для Мастера</label>
            <textarea class="textarea" id="cpNotes" maxlength="600" placeholder="Враги, долги, мечта, тайна… Всё, что поможет в игре."></textarea>
            <span class="field-hint">Необязательно. Заметки сохранятся вместе с персонажем.</span>
          </div>
          <div class="save-banner" id="saveBanner">
            ${icon('check', { size: 18, className: 'icon' })}
            <p><strong>Всё готово.</strong> Проверьте карточку и сохраните персонажа. Потом его можно открыть на вкладке «Персонаж».</p>
            <button type="button" class="btn btn-sm btn-primary" data-action="save">${icon('save', { size: 14, className: 'icon' })} Сохранить персонажа</button>
          </div>
        </section>
      </div>

      <div class="panel-foot">
        <span class="foot-note" id="footNote">Шаг 1 из 6</span>
        <div class="foot-actions">
          <button type="button" class="btn btn-ghost" data-action="prev" id="backBtn">← Назад</button>
          <button type="button" class="btn btn-primary" data-action="next" id="nextBtn">Далее →</button>
        </div>
      </div>
    </section>

    <aside class="preview" aria-label="Предпросмотр персонажа">
      <div class="preview-card">
        <div class="preview-top">
          <div class="pv-eyebrow">
            <span>Карточка персонажа</span>
            <span class="pv-live"><span class="dot" aria-hidden="true"></span> live</span>
          </div>
          <div class="pv-head">
            <div class="pv-avatar av-0" id="pvAvatar" aria-hidden="true">?</div>
            <div class="pv-id">
              <strong id="pvName">Безымянный</strong>
              <span id="pvRole">Соло · ранг 4</span>
              <span class="pv-alias" id="pvAlias">прозвище не задано</span>
            </div>
          </div>
          <div class="pv-meter">
            <div class="pv-meter-head"><span>Готовность</span><strong id="pvReady">0 / 6</strong></div>
            <div class="pv-meter-track"><span id="pvMeter" style="width: 0%"></span></div>
          </div>
        </div>

        <div class="pv-tiles">
          <div class="pv-tile"><span>ПЗ</span><strong id="pvHp">—</strong><small>здоровье</small></div>
          <div class="pv-tile"><span>Человечность</span><strong id="pvHum">—</strong><small id="pvHumNote">ЭМП × 10</small></div>
          <div class="pv-tile"><span>Броня</span><strong id="pvArmor">—</strong><small>тело / голова</small></div>
          <div class="pv-tile"><span>Остаток</span><strong id="pvMoney">—</strong><small>eb</small></div>
        </div>

        <div class="pv-section">
          <h4>Характеристики <em id="pvStatSpent">62 / 62</em></h4>
          <div class="pv-attrs" id="pvAttrs"></div>
        </div>

        <div class="pv-section">
          <h4>Ключевые навыки <em>ХАР + ур.</em></h4>
          <div id="pvSkills"></div>
        </div>

        <div class="pv-section">
          <h4>Снаряжение <em id="pvGearCost">—</em></h4>
          <div id="pvGear"></div>
        </div>

        <div class="pv-actions">
          <button type="button" class="btn btn-cyan" data-action="review">К итогу</button>
          <button type="button" class="btn btn-primary" data-action="save">${icon('save', { size: 14, className: 'icon' })} Сохранить</button>
        </div>
      </div>

      <div class="tip-card" aria-live="polite">
        <div class="tip-head">${icon('info', { size: 14, className: 'icon' })} Подсказка</div>
        <p id="tipText"></p>
      </div>
    </aside>
  </div>

  <div class="toast" id="cpToast" role="status" aria-live="polite" hidden>
    <span id="cpToastText"></span>
    <button type="button" class="toast-btn" id="cpToastAction" hidden>Вернуть</button>
    <button type="button" class="toast-close" id="cpToastClose" aria-label="Закрыть уведомление">✕</button>
  </div>
</div>`;
    }

    renderStepper() {
        const counter = $('#stepCounter', this.root);
        if (counter) counter.textContent = `${this.state.step} / 6`;
        const progress = $('#stepProgress', this.root);
        if (progress) progress.setAttribute('aria-valuenow', String(this.state.step));
        const bar = $('#stepProgressBar', this.root);
        if (bar) bar.style.width = `${(this.state.step / 6) * 100}%`;

        const list = $('#stepList', this.root);
        if (!list) return;
        list.innerHTML = STEPS.map(step => {
            const current = step.n === this.state.step;
            const done = step.n < this.state.step;
            return `<li>
        <button type="button" class="step-link${current ? ' is-current' : ''}${done ? ' is-done' : ''}" data-step="${step.n}"${current ? ' aria-current="step"' : ''}>
          <span class="sr-only">Шаг ${step.n}: </span>
          <span class="step-num" aria-hidden="true">${done ? '✓' : step.n}</span>
          <span class="step-text"><span>${step.label}</span><small>${step.sub}</small></span>
        </button>
      </li>`;
        }).join('');
    }

    renderPanelHead() {
        const step = STEPS[this.state.step - 1];
        const kicker = $('#stepKicker', this.root);
        if (kicker) kicker.textContent = `Шаг ${this.state.step} из 6`;
        const title = $('#stepTitle', this.root);
        if (title) title.textContent = step.label;
        const hint = $('#stepHint', this.root);
        if (hint) hint.textContent = STEP_HINTS[this.state.step];
        const foot = $('#footNote', this.root);
        if (foot) foot.textContent = this.state.step === 6 ? 'Проверьте итог перед сохранением' : `Шаг ${this.state.step} из 6 · ${step.label}`;
        const back = $('#backBtn', this.root);
        if (back) back.disabled = this.state.step === 1;
        const next = $('#nextBtn', this.root);
        if (next) {
            next.innerHTML = this.state.step === 6 ? 'Сохранить персонажа' : 'Далее →';
            next.hidden = false;
        }
    }

    renderStepView() {
        this.root.querySelectorAll('.step-section').forEach(section => {
            section.hidden = Number(section.dataset.step) !== this.state.step;
        });
        this.renderPanelHead();
        const tip = $('#tipText', this.root);
        if (tip) tip.textContent = TIPS[this.state.step];
    }

    /* ---------- шаг 1: личность ---------- */
    renderIdentity() {
        const name = $('#cpName', this.root);
        if (name && document.activeElement !== name) name.value = this.state.name;
        const alias = $('#cpAlias', this.root);
        if (alias && document.activeElement !== alias) alias.value = this.state.alias;
        const culture = $('#cpCulture', this.root);
        if (culture) culture.value = this.state.culture;

        const picker = $('#avatarPicker', this.root);
        if (picker) {
            const photoActive = this.state.avatarMode === 'photo' && this.state.customAvatar;
            const photoChoice = this.state.customAvatar
                ? `<button type="button" class="avatar-choice avatar-choice-photo" data-avatar="photo" aria-pressed="${photoActive ? 'true' : 'false'}" aria-label="Загруженное фото" title="Загруженное фото"><img src="${this.state.customAvatar}" alt=""></button>`
                : '';
            picker.innerHTML = photoChoice + Array.from({ length: 6 }, (_, i) => `
      <button type="button" class="avatar-choice av-${i}" data-avatar="${i}" aria-pressed="${!photoActive && this.state.avatar === i}" aria-label="Вариант аватара ${i + 1}">${esc(this.initials())}</button>
    `).join('');
        }
        const removeBtn = $('[data-avatar-clear]', this.root);
        if (removeBtn) removeBtn.hidden = !this.state.customAvatar;
    }

    /* ---------- шаг 2: роль ---------- */
    renderRoles() {
        const grid = $('#roleGrid', this.root);
        if (!grid) return;
        grid.innerHTML = ROLE_ORDER.map(name => {
            const selected = name === this.state.role;
            return `<button type="button" class="role-card${selected ? ' is-selected' : ''}" data-role="${esc(name)}" role="radio" aria-checked="${selected}" tabindex="${selected ? '0' : '-1'}">
        <span class="role-check" aria-hidden="true">✓</span>
        <span class="role-icon" aria-hidden="true">${icon(ROLE_ICONS[name] || 'mask', { size: 26 })}</span>
        <strong class="role-name">${name}</strong>
        <span class="role-desc">${ROLE_TAGLINES[name] || ''}</span>
      </button>`;
        }).join('');
        this.renderRoleDetail();
    }

    renderRoleDetail() {
        const detail = $('#roleDetail', this.root);
        if (!detail) return;
        const info = this.roleInfo();
        const recommended = ROLE_STATS[this.state.role] || BASE_STATS;
        const topStats = STATS
            .slice()
            .sort((a, b) => (recommended[b.key] || 0) - (recommended[a.key] || 0))
            .slice(0, 3)
            .map(s => s.short)
            .join(' · ');
        const gear = this.gearSelection();
        detail.innerHTML = `
      <div class="role-detail-head">
        <div>
          <h3>${esc(info.skill || 'Роль')}</h3>
          <p>${esc(info.description || '')}</p>
        </div>
        <div class="rank-control" role="group" aria-label="Ранг роли ${esc(this.state.role)}">
          <button type="button" data-rank="-1" aria-label="Понизить ранг" ${this.state.roleRank <= 1 ? 'disabled' : ''}>−</button>
          <span class="rank-value">ранг ${this.state.roleRank}</span>
          <button type="button" data-rank="1" aria-label="Повысить ранг" ${this.state.roleRank >= 10 ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <div class="role-perks">
        <span class="perk">Ключевые ХАР: <strong>${topStats}</strong></span>
        <span class="perk">Набор: <strong>${esc(gear.title)}</strong></span>
        <span class="perk">Человечность: <strong>${this.humanityValue()}</strong></span>
      </div>`;
    }

    chooseRole(name) {
        if (!ROLE_STATS[name] || name === this.state.role) return;
        const snapshot = JSON.stringify(this.state);
        this.state.role = name;
        this.state.skills = { ...(roleTemplates[name] || {}) };
        this.state.gearExtras = [];
        const armor = packArmorDefaults(name);
        this.state.armorBody = armor.body;
        this.state.armorHead = armor.head;
        this.state.roleRank = 4;
        this._markDirty();
        this.renderAll();
        this.showToast(`Роль «${name}» выбрана: навыки обновлены. Характеристики распределите вручную на шаге 3.`, 'Вернуть', () => {
            this.state = normalizeState(JSON.parse(snapshot));
            this.renderAll();
            this._scheduleSave();
            this.hideToast();
        });
    }

    /* ---------- шаг 3: характеристики ---------- */
    renderStats() {
        this.renderStatBudget();
        const remaining = BUDGET_STATS - this.statsSpent();

        const grid = $('#statGrid', this.root);
        if (grid) {
            grid.innerHTML = STATS.map(stat => {
                const value = this.statValue(stat.key);
                return `<div class="stat-row">
          <span class="stat-abbr" aria-hidden="true">${stat.short}</span>
          <span class="stat-meta"><strong>${stat.name}</strong><small>${stat.desc}</small></span>
          <span class="stat-controls" role="group" aria-label="${stat.name}">
            <button type="button" class="stat-btn" data-stat="${stat.key}" data-delta="-1" aria-label="Уменьшить: ${stat.name}" ${value <= 2 ? 'disabled' : ''}>−</button>
            <input type="number" class="stat-val stat-input" data-stat-input="${stat.key}" value="${value}" min="2" max="8" step="1" inputmode="numeric" autocomplete="off" aria-label="${stat.name}: значение от 2 до 8" title="Введите значение от 2 до 8">
            <button type="button" class="stat-btn" data-stat="${stat.key}" data-delta="1" aria-label="Увеличить: ${stat.name}" ${value >= 8 || remaining <= 0 ? 'disabled' : ''}>+</button>
          </span>
        </div>`;
            }).join('');
        }

        this.renderDerived();
    }

    renderStatBudget() {
        const budget = $('#statBudget', this.root);
        if (!budget) return;
        const spent = this.statsSpent();
        const remaining = BUDGET_STATS - spent;
        budget.innerHTML = `
      <div class="budget-head">
        <span class="budget-title">${icon('activity', { size: 15, className: 'icon' })} Осталось очков</span>
        <span class="budget-value${remaining < 0 ? ' is-over' : ''}"><strong>${remaining}</strong> из ${BUDGET_STATS}</span>
      </div>
      <div class="budget-track" aria-hidden="true"><span style="width:${Math.min(100, Math.max(0, spent / BUDGET_STATS * 100))}%"></span></div>
      <div class="budget-note">${remaining === 0 ? 'Бюджет распределён полностью — можно переходить дальше.' : remaining > 0 ? `Можно добавить ещё ${remaining} ${plural(remaining, 'очко', 'очка', 'очков')}.` : 'Перерасход: уберите лишние очки.'}</div>`;
        budget.classList.toggle('is-over', remaining < 0);
    }

    renderDerived() {
        const derived = $('#derivedGrid', this.root);
        if (!derived) return;
        const loss = this.gearSelection().hum;
        derived.innerHTML = `
        <div class="derived-tile is-hp"><span>ПЗ</span><strong>${this.hpValue()}</strong><small>10 + 5 × ср. ТЕЛО/ВОЛЯ</small></div>
        <div class="derived-tile is-hum"><span>Человечность</span><strong>${this.humanityValue()}</strong><small>${loss ? `−${loss} от имплантов` : 'ЭМП × 10'}</small></div>
        <div class="derived-tile is-move"><span>Скорость</span><strong>${this.statValue('MOVE')}</strong><small>движение за раунд</small></div>
        <div class="derived-tile is-ref"><span>Инициатива</span><strong>1d10+${this.statValue('REF')}</strong><small>проверка РЕФ</small></div>`;
    }

    // Живое обновление бюджета/производных/кнопок при ручном вводе значения
    syncStatsPanels() {
        this.renderStatBudget();
        this.renderDerived();
        const remaining = BUDGET_STATS - this.statsSpent();
        this.root.querySelectorAll('#statGrid .stat-row').forEach(row => {
            const input = row.querySelector('[data-stat-input]');
            if (!input) return;
            const value = this.statValue(input.dataset.statInput);
            const minus = row.querySelector('.stat-btn[data-delta="-1"]');
            const plus = row.querySelector('.stat-btn[data-delta="1"]');
            if (minus) minus.disabled = value <= 2;
            if (plus) plus.disabled = value >= 8 || remaining <= 0;
        });
        this.renderRoleDetail();
        this.renderPreview();
    }

    commitStatInput(input) {
        const key = input.dataset.statInput;
        const parsed = parseInt(input.value, 10);
        const value = Number.isFinite(parsed)
            ? Math.min(8, Math.max(2, Math.round(parsed)))
            : this.statValue(key);
        if (this.state.stats[key] !== value) {
            this.state.stats[key] = value;
            this._markDirty();
        }
        input.value = value;
        input.dataset.prevValue = String(value);
        this.syncStatsPanels();
    }

    changeStat(key, delta) {
        const value = this.statValue(key);
        if (delta > 0) {
            if (value >= 8 || this.statsSpent() >= BUDGET_STATS) return;
        } else if (value <= 2) {
            return;
        }
        this.state.stats[key] = value + delta;
        this._markDirty();
        this.renderStats();
        this.renderRoleDetail();
        this.renderPreview();
    }

    randomStats() {
        const next = {};
        STATS.forEach(s => { next[s.key] = 2; });
        let pool = BUDGET_STATS - 20;
        while (pool > 0) {
            const stat = pick(STATS);
            if (next[stat.key] < 8) { next[stat.key] += 1; pool -= 1; }
        }
        this.state.stats = next;
        this._markDirty();
        this.renderStats();
        this.renderRoleDetail();
        this.renderPreview();
        this.showToast('Характеристики перераспределены случайно. Можно поправить вручную.');
    }

    /* ---------- шаг 4: навыки ---------- */
    renderSkills() {
        const budget = $('#skillBudget', this.root);
        if (!budget) return;
        const remaining = this.skillRemaining();
        const spent = BUDGET_SKILLS - remaining;
        budget.innerHTML = `
      <div class="budget-head">
        <span class="budget-title">${icon('target', { size: 15, className: 'icon' })} Осталось очков навыков</span>
        <span class="budget-value${remaining < 0 ? ' is-over' : ''}"><strong>${remaining}</strong> из ${BUDGET_SKILLS}</span>
      </div>
      <div class="budget-track" aria-hidden="true"><span style="width:${Math.min(100, Math.max(0, spent / BUDGET_SKILLS * 100))}%"></span></div>
      <div class="budget-note">${remaining < 0 ? 'Перерасход бюджета — понизьте уровни навыков.' : remaining === 0 ? 'Бюджет израсходован полностью.' : `Можно поднять ещё на ${remaining}. Базовые навыки уже оплачены.`}</div>`;
        budget.classList.toggle('is-over', remaining < 0);

        const chips = $('#skillFilters', this.root);
        if (chips) {
            const filters = [['Все', 'Все'], ['Роль', `Роль · ${Object.keys(roleTemplates[this.state.role] || {}).length}`], ...STATS.map(s => [s.short, s.short])];
            chips.innerHTML = filters.map(([value, label]) => `
        <button type="button" class="chip${this.skillFilter === value ? ' is-active' : ''}" data-filter="${esc(value)}" aria-pressed="${this.skillFilter === value}">${esc(label)}</button>`).join('');
        }

        const listEl = $('#skillList', this.root);
        if (!listEl) return;
        const recommended = roleTemplates[this.state.role] || {};
        const query = this.skillQuery.trim().toLowerCase();
        let list = allSkills.filter(skill => {
            if (this.skillFilter === 'Роль' && !recommended[skill.name]) return false;
            if (this.skillFilter !== 'Все' && this.skillFilter !== 'Роль' && skill.stat !== this.skillFilter) return false;
            if (query && !skill.name.toLowerCase().includes(query)) return false;
            return true;
        });
        if (this.skillFilter === 'Роль') {
            list = list.slice().sort((a, b) => (recommended[b.name] || 0) - (recommended[a.name] || 0) || a.name.localeCompare(b.name, 'ru'));
        }

        listEl.innerHTML = list.length ? list.map(skill => {
            const level = this.skillLevel(skill);
            const min = skill.base ? 2 : 0;
            const unit = skill.costMult || 1;
            const stat = STAT_BY_SHORT[skill.stat] || STAT_BY_SHORT['ИНТ'];
            const isRec = Boolean(recommended[skill.name]);
            const canAdd = level < 6 && remaining >= unit;
            return `<div class="skill-row${isRec ? ' is-rec' : ''}">
        <span class="skill-name">
          <strong>${esc(skill.name)}</strong>
          <small>${skill.base ? 'базовый · ' : ''}${stat ? esc(stat.name) : ''}${isRec ? ' · <span class="rec-badge">рекомендован роли</span>' : ''}</small>
        </span>
        <span class="skill-tags">
          <span class="skill-stat" title="${stat ? esc(stat.name) : ''}">${stat ? stat.short : ''}</span>
          ${unit > 1 ? '<span class="skill-cost" title="Стоит вдвое дороже">×2</span>' : ''}
        </span>
        <span class="skill-controls" role="group" aria-label="${esc(skill.name)}">
          <button type="button" class="stat-btn" data-skill="${esc(skill.name)}" data-delta="-1" aria-label="Понизить: ${esc(skill.name)}" ${level <= min ? 'disabled' : ''}>−</button>
          <span class="skill-level" aria-label="Уровень ${esc(skill.name)}: ${level}">${level}</span>
          <button type="button" class="stat-btn" data-skill="${esc(skill.name)}" data-delta="1" aria-label="Повысить: ${esc(skill.name)}" ${canAdd ? '' : 'disabled'}>+</button>
        </span>
        <span class="skill-total" title="Показатель проверки">+${this.skillTotal(skill)}</span>
      </div>`;
        }).join('') : '<div class="skill-more">Ничего не найдено. Измените запрос или фильтр.</div>';
    }

    changeSkill(name, delta) {
        const skill = allSkills.find(s => s.name === name);
        if (!skill) return;
        const level = this.skillLevel(skill);
        const min = skill.base ? 2 : 0;
        if (delta > 0) {
            if (level >= 6 || this.skillRemaining() < (skill.costMult || 1)) return;
            this.state.skills[name] = level + 1;
        } else {
            if (level <= min) return;
            this.state.skills[name] = level - 1;
        }
        this._markDirty();
        this.renderSkills();
        this.renderPreview();
    }

    /* ---------- шаг 5: снаряжение ---------- */
    renderGear() {
        if (!$('#gearModes', this.root)) return;
        const gear = this.gearSelection();
        const remaining = gear.remaining;
        const custom = gear.mode === 'custom';
        const packCost = this.packItems()
            .filter(name => !ARMOR_NAMES.has(name))
            .reduce((sum, name) => sum + (ITEM_BY_NAME.get(name)?.cost || 0), 0) + gear.armorCost;

        $('#gearModes', this.root).innerHTML = [
            { id: 'pack', title: 'Набор роли', note: 'Готовый комплект', iconName: 'shield' },
            { id: 'custom', title: 'Собрать по себя', note: 'Выбрать предметы', iconName: 'wrench' }
        ].map(mode => {
            const active = gear.mode === mode.id;
            return `<button type="button" class="gear-mode${active ? ' is-active' : ''}" data-gear-mode="${mode.id}" aria-pressed="${active}">
        <span class="gm-icon" aria-hidden="true">${icon(mode.iconName, { size: 20, className: 'icon' })}</span>
        <span class="gm-text"><strong>${mode.title}</strong><small>${mode.note}</small></span>
        <span class="gm-check" aria-hidden="true">✓</span>
      </button>`;
        }).join('');

        const budget = $('#gearBudget', this.root);
        budget.innerHTML = `
      <div class="budget-head">
        <span class="budget-title">${icon('briefcase', { size: 15, className: 'icon' })} ${custom ? 'Бюджет своего набора' : 'Стартовый бюджет'}</span>
        <span class="budget-value${remaining < 0 ? ' is-over' : ''}"><strong>${fmt(remaining)}</strong> eb из ${fmt(BUDGET_GEAR)}</span>
      </div>
      <div class="budget-track" aria-hidden="true"><span style="width:${Math.min(100, Math.max(0, gear.cost / BUDGET_GEAR * 100))}%"></span></div>
      <div class="budget-note">${remaining < 0
                ? `Перерасход на ${fmt(-remaining)} eb — уберите лишнее, иначе не получится перейти к итогу.`
                : custom
                    ? (gear.items.length
                        ? `Выбрано ${gear.items.length} предметов. Осталось ${fmt(remaining)} eb.`
                        : 'Пока ничего не выбрано. Возьмите набор роли как основу или отметьте предметы в каталоге.')
                    : remaining === 0
                        ? 'Бюджет израсходован ровно.'
                        : `Осталось ${fmt(remaining)} eb. Можно добавить дополнения ниже.`}</div>`;
        budget.classList.toggle('is-over', remaining < 0);

        this.renderArmorSlots();

        $('#gearPackPane', this.root).hidden = custom;
        $('#gearCustom', this.root).hidden = !custom;
        if (custom) {
            this.renderCustomGear();
        } else {
            this.renderPackGear(packCost);
        }
        this.renderPreview();
    }

    renderArmorSlots() {
        const box = $('#armorSlots', this.root);
        if (!box) return;
        const renderSlot = (key, label) => {
            const value = key === 'body' ? this.state.armorBody : this.state.armorHead;
            const info = ARMORS_BY_NAME.get(value);
            const options = ['<option value="">Нет</option>', ...WEARABLE_ARMORS.map(a => {
                const selected = a.name === value ? ' selected' : '';
                return `<option value="${esc(a.name)}"${selected}>${esc(a.name)} · СП ${a.sp} · ${fmt(a.cost)} eb</option>`;
            })].join('');
            const meta = info
                ? `СП ${info.sp} · штраф ${info.penalty || 0} · ${fmt(info.cost)} eb${info.name === BODYWEIGHT ? ' · закрывает обе зоны' : ''}`
                : 'Слот пуст';
            return `<label class="armor-slot">
          <span class="as-label">${label}</span>
          <select class="select armor-select" data-armor-slot="${key}" aria-label="Броня: ${label}">${options}</select>
          <span class="as-meta" data-armor-sp="${key}">${meta}</span>
        </label>`;
        };
        box.innerHTML = `
      <div class="armor-slots-head">
        <h4>${icon('shield', { size: 15, className: 'icon' })} Броня тела и головы</h4>
        <span>СП и штраф — по зонам</span>
      </div>
      <div class="armor-slot-grid">
        ${renderSlot('body', 'Тело')}
        ${renderSlot('head', 'Голова')}
      </div>`;
    }

    setArmorSlot(slot, value) {
        if (slot !== 'body' && slot !== 'head') return;
        const next = value && ARMORS_BY_NAME.has(value) ? value : '';
        if (slot === 'body') {
            const wasSuit = this.state.armorBody === BODYWEIGHT;
            this.state.armorBody = next;
            if (next === BODYWEIGHT) this.state.armorHead = BODYWEIGHT;
            else if (wasSuit && this.state.armorHead === BODYWEIGHT) this.state.armorHead = '';
        } else {
            const wasSuit = this.state.armorHead === BODYWEIGHT;
            this.state.armorHead = next;
            if (next === BODYWEIGHT) this.state.armorBody = BODYWEIGHT;
            else if (wasSuit && this.state.armorBody === BODYWEIGHT) this.state.armorBody = '';
        }
        this._markDirty();
        this.renderGear();
        this.renderSummary();
        const select = this.root.querySelector(`#armorSlots [data-armor-slot="${slot}"]`);
        if (select) select.focus();
        const gear = this.gearSelection();
        if (gear.cost > BUDGET_GEAR) {
            this.showToast(`Бюджет превышен на ${fmt(gear.cost - BUDGET_GEAR)} eb. Уберите лишнее.`);
        }
    }

    renderPackGear(packCost) {
        const gear = this.gearSelection();
        const packEl = $('#gearPack', this.root);
        if (packEl) {
            packEl.innerHTML = `
        <div class="gear-pack-head">
          <h3>${icon('shield', { size: 16, className: 'icon' })} ${esc(gear.pack.title)}</h3>
          <span class="pack-cost">${fmt(packCost)} eb</span>
        </div>
        <p>${esc(gear.pack.desc)} Броня: тело СП ${gear.armorBody}, голова СП ${gear.armorHead}. Начальная потеря Человечности: ${gear.hum}.</p>
        <div class="pack-items">
          ${[...gear.pack.items.filter(name => !ARMOR_NAMES.has(name)), ...(gear.bodyArmor ? [`Тело · ${gear.bodyArmor}`] : []), ...(gear.headArmor ? [`Голова · ${gear.headArmor}${gear.headArmor === BODYWEIGHT && gear.bodyArmor === BODYWEIGHT ? ' (обе зоны)' : ''}`] : [])].map(name => `<span class="item-pill">${icon('check', { size: 12, className: 'icon' })} ${esc(name)}</span>`).join('')}
        </div>`;
        }
        const extras = $('#gearExtras', this.root);
        if (extras) {
            extras.innerHTML = this.extraOptions().map(extra => {
                const checked = this.state.gearExtras.includes(extra.name);
                const effects = [extra.hum ? `Человечность −${extra.hum}` : '', extra.armor ? `СП ${extra.armor}` : ''].filter(Boolean).join(' · ');
                return `<label class="gear-option${checked ? ' is-checked' : ''}">
          <input type="checkbox" data-extra="${esc(extra.name)}" ${checked ? 'checked' : ''}>
          <span class="go-text">
            <strong>${esc(extra.name)}</strong>
            <small>${esc(extra.note || '')}${effects ? ` · ${effects}` : ''}</small>
          </span>
          <span class="go-cost">${fmt(extra.cost)} eb</span>
        </label>`;
            }).join('') || '<div class="skill-more">Всё основное уже в наборе роли. Смените роль, чтобы увидеть другие варианты.</div>';
        }
    }

    renderCustomGear() {
        const pressed = this.state.customGear;
        const picked = new Set(pressed);
        const gear = this.gearSelection();
        const summary = $('#gearCustomSummary', this.root);
        if (summary) {
            summary.innerHTML = gear.items.length
                ? `Выбрано <strong>${gear.items.length}</strong> · СП тела <strong>${gear.armorBody}</strong> / головы <strong>${gear.armorHead}</strong> · Человечность <strong>−${gear.hum}</strong>`
                : 'Ничего не выбрано. Набор роли можно взять как основу и убрать лишнее.';
        }

        const filters = $('#gearFilters', this.root);
        if (filters) {
            filters.innerHTML = GEAR_FILTERS.map(f => `
        <button type="button" class="chip${this.gearFilter === f ? ' is-active' : ''}" data-gear-filter="${esc(f)}" aria-pressed="${this.gearFilter === f}">${esc(f)}</button>`).join('');
        }
        this.renderCustomList();
    }

    renderCustomList() {
        const catalog = $('#gearCatalog', this.root);
        if (!catalog) return;
        const pickedArr = this.state.customGear;
        const picked = new Set(pickedArr);
        const query = this.gearQuery.trim().toLowerCase();
        const cats = this.gearFilter === 'Все' ? GEAR_FILTERS.slice(1) : [this.gearFilter];

        const renderItem = (item) => {
            const checked = picked.has(item.name);
            const reqs = item.cat === 'Импланты' ? getRequirements(item.name) : [];
            const locked = !checked && reqs.length > 0 && !areRequirementsMet(item.name, pickedArr);
            const effects = [item.hum ? `Человечность −${item.hum}` : '', item.armor ? `СП ${item.armor}` : ''].filter(Boolean).join(' · ');
            const reqText = reqs.length
                ? `<span class="go-req${locked ? ' is-missing' : ''}">${locked ? 'Сначала установите: ' : 'Требует: '}${esc(reqs.join(', '))}</span>`
                : '';
            return `<label class="gear-option${checked ? ' is-checked' : ''}${locked ? ' is-locked' : ''}"${locked ? ` title="Сначала установите: ${esc(reqs.join(', '))}"` : ''}>
            <input type="checkbox" data-custom="${esc(item.name)}" ${checked ? 'checked' : ''}${locked ? ' disabled' : ''}>
            <span class="go-text">
              <strong>${esc(item.name)}</strong>
              <small>${esc(item.note || '')}${effects ? ` · ${effects}` : ''}</small>
              ${reqText}
            </span>
            <span class="go-cost">${fmt(item.cost)} eb</span>
          </label>`;
        };
        const renderGrid = (items) => `<div class="gear-grid">${items.map(renderItem).join('')}</div>`;
        const renderCatHead = (label, items) => {
            const count = items.filter(item => picked.has(item.name)).length;
            return `<div class="gear-cat-head"><h4>${label}</h4><span>${count} / ${items.length}</span></div>`;
        };

        catalog.innerHTML = cats.map(cat => {
            const items = CATALOG.filter(item => item.cat === cat && (!query || item.name.toLowerCase().includes(query)));
            if (!items.length) return '';

            if (cat === 'Импланты') {
                const known = new Set(IMPLANT_GROUPS.map(g => g.key));
                const blocks = IMPLANT_GROUPS.map(group => {
                    const groupItems = items.filter(item => item.sub === group.key);
                    if (!groupItems.length) return '';
                    const head = renderCatHead(`${icon(group.icon, { size: 14, className: 'icon' })} ${esc(group.label)}`, groupItems);
                    return `<div class="gear-cat is-sub">${head}${renderGrid(groupItems)}</div>`;
                }).join('');
                const rest = items.filter(item => !known.has(item.sub));
                const restBlock = rest.length
                    ? `<div class="gear-cat is-sub">${renderCatHead('Прочие', rest)}${renderGrid(rest)}</div>`
                    : '';
                return `<div class="gear-cat gear-cat-implants">
          ${renderCatHead(esc(cat), items)}
          ${blocks}${restBlock}
        </div>`;
            }

            return `<div class="gear-cat">
        ${renderCatHead(esc(cat), items)}
        ${renderGrid(items)}
      </div>`;
        }).join('') || '<div class="skill-more">Ничего не найдено. Измените запрос или категорию.</div>';
    }

    setGearMode(mode) {
        if (!['pack', 'custom'].includes(mode) || this.state.gearMode === mode) return;
        this.state.gearMode = mode;
        this._markDirty();
        this.renderGear();
        this.showToast(mode === 'custom'
            ? 'Свой комплект: отметьте предметы в каталоге или возьмите набор роли как основу.'
            : 'Вернулись к готовому набору роли. Свой комплект сохранён.');
        const btn = this.root.querySelector(`#gearModes [data-gear-mode="${mode}"]`);
        if (btn) btn.focus();
    }

    toggleCustomGear(name, checked) {
        if (!ITEM_BY_NAME.has(name) || ARMOR_NAMES.has(name)) return;
        const item = ITEM_BY_NAME.get(name);
        let removed = [];
        if (checked) {
            const reqs = item.cat === 'Импланты' ? getRequirements(name) : [];
            if (reqs.length && !areRequirementsMet(name, this.state.customGear)) {
                this.showToast(`Сначала установите: ${reqs.join(', ')}.`);
                this.renderGear();
                return;
            }
            if (!this.state.customGear.includes(name)) this.state.customGear.push(name);
        } else {
            const next = this.state.customGear.filter(n => n !== name);
            if (item.cat === 'Импланты') {
                const pruned = pruneImplantDependents(next);
                this.state.customGear = pruned.list;
                removed = pruned.removed;
            } else {
                this.state.customGear = next;
            }
        }
        this._markDirty();
        this.renderGear();
        const input = this.root.querySelector(`#gearCatalog [data-custom="${CSS.escape(name)}"]`);
        if (input && !input.disabled) input.focus();
        const gear = this.gearSelection();
        if (gear.cost > BUDGET_GEAR) {
            this.showToast(`Бюджет превышен на ${fmt(gear.cost - BUDGET_GEAR)} eb. Уберите лишнее.`);
        } else if (removed.length) {
            this.showToast(`Убраны зависимые импланты: ${removed.join(', ')}.`);
        }
    }

    toggleExtra(name, checked) {
        if (!ITEM_BY_NAME.has(name)) return;
        if (checked) {
            if (!this.state.gearExtras.includes(name)) this.state.gearExtras.push(name);
        } else {
            this.state.gearExtras = this.state.gearExtras.filter(n => n !== name);
        }
        this._markDirty();
        this.renderGear();
        const input = this.root.querySelector(`#gearExtras [data-extra="${CSS.escape(name)}"]`);
        if (input) input.focus();
        const gear = this.gearSelection();
        if (gear.cost > BUDGET_GEAR) {
            this.showToast(`Бюджет превышен на ${fmt(gear.cost - BUDGET_GEAR)} eb. Уберите лишнее.`);
        }
    }

    seedCustomGear() {
        const pruned = pruneImplantDependents(this.packItems().filter(n => !ARMOR_NAMES.has(n)));
        this.state.customGear = pruned.list;
        const armor = packArmorDefaults(this.state.role);
        this.state.armorBody = armor.body;
        this.state.armorHead = armor.head;
        this._markDirty();
        this.renderGear();
        this.showToast(pruned.removed.length
            ? `Набор «${this.pack().title}» перенесён; без базовых имплантов не добавлены: ${pruned.removed.join(', ')}.`
            : `Набор «${this.pack().title}» перенесён в свой комплект — теперь можно менять.`);
    }

    clearCustomGear() {
        if (!this.state.customGear.length && !this.state.armorBody && !this.state.armorHead) return;
        const snapshot = {
            customGear: [...this.state.customGear],
            armorBody: this.state.armorBody,
            armorHead: this.state.armorHead
        };
        this.state.customGear = [];
        this.state.armorBody = '';
        this.state.armorHead = '';
        this._markDirty();
        this.renderGear();
        this.showToast('Свой комплект и броня очищены.', 'Вернуть', () => {
            this.state.customGear = snapshot.customGear;
            this.state.armorBody = snapshot.armorBody;
            this.state.armorHead = snapshot.armorHead;
            this._markDirty();
            this.renderGear();
            this.hideToast();
        });
    }

    /* ---------- шаг 6: итог ---------- */
    renderSummary() {
        const hero = $('#summaryHero', this.root);
        if (!hero) return;
        const role = this.roleInfo();
        const gear = this.gearSelection();
        const ready = this.readiness();
        const topSkills = allSkills
            .filter(s => this.skillLevel(s) > 0)
            .sort((a, b) => this.skillTotal(b) - this.skillTotal(a))
            .slice(0, 6);

        hero.innerHTML = `
      <div class="summary-hero">
        ${this.state.avatarMode === 'photo' && this.state.customAvatar
            ? `<div class="summary-avatar" aria-hidden="true"><img src="${this.state.customAvatar}" alt=""></div>`
            : `<div class="summary-avatar av-${this.state.avatar}" aria-hidden="true">${esc(this.initials())}</div>`}
        <div class="sh-main">
          <h3>${esc(this.state.name.trim() || 'Безымянный')}</h3>
          <div class="sh-role">${esc(this.state.role)} · ${esc(role.skill || 'Роль')} · ранг ${this.state.roleRank}${this.state.alias.trim() ? ` · «${esc(this.state.alias.trim())}»` : ''}</div>
          <div class="sh-tags">
            <span class="tag">${esc(this.state.culture)}</span>
            <span class="tag">${esc(gear.title)}</span>
            <span class="tag ${this.state.saved ? 'is-ok' : 'is-warn'}">${this.state.saved ? 'сохранён' : 'черновик'}</span>
          </div>
        </div>
        <div class="sh-ready"><strong>${ready}/6</strong><small>готовность</small></div>
      </div>`;

        const columns = $('#summaryColumns', this.root);
        if (columns) {
            columns.innerHTML = `
        <div class="summary-block">
          <h4>Характеристики</h4>
          <div class="summary-list">${STATS.map(s => `<div class="kv"><span>${s.short} · ${s.name}</span><strong>${this.statValue(s.key)}</strong></div>`).join('')}</div>
        </div>
        <div class="summary-block">
          <h4>Производные</h4>
          <div class="summary-list">
            <div class="kv"><span>Пункты здоровья</span><strong>${this.hpValue()}</strong></div>
            <div class="kv"><span>Человечность</span><strong class="${this.humanityValue() < 20 ? 'is-danger' : 'is-accent'}">${this.humanityValue()}</strong></div>
            <div class="kv"><span>Броня · тело</span><strong>${gear.bodyArmor ? `${esc(gear.bodyArmor)} · СП ${gear.armorBody}` : 'нет'}</strong></div>
            <div class="kv"><span>Броня · голова</span><strong>${gear.headArmor ? `${esc(gear.headArmor)} · СП ${gear.armorHead}` : 'нет'}</strong></div>
            <div class="kv"><span>Инициатива</span><strong>1d10+${this.statValue('REF')}</strong></div>
            <div class="kv"><span>Снаряжение</span><strong>${fmt(gear.cost)} eb</strong></div>
            <div class="kv"><span>Сборка</span><strong>${gear.mode === 'custom' ? 'свой набор' : 'набор роли'}</strong></div>
            <div class="kv"><span>Остаток бюджета</span><strong class="${gear.remaining < 0 ? 'is-danger' : 'is-accent'}">${fmt(gear.remaining)} eb</strong></div>
          </div>
          <p class="mini-note">${this.humanityValue() < 20 ? 'Человечность ниже 20: риск киберпсихоза.' : 'Человечность в безопасной зоне.'}</p>
        </div>
        <div class="summary-block">
          <h4>Ключевые навыки</h4>
          <div class="summary-list">${topSkills.length ? topSkills.map(s => `<div class="kv"><span>${esc(s.name)}</span><strong class="is-accent">+${this.skillTotal(s)}</strong></div>`).join('') : '<div class="kv"><span>Пока не выбраны</span><strong>—</strong></div>'}</div>
          <p class="mini-note">Показатель = ХАР + уровень навыка.</p>
        </div>
        <div class="summary-block">
          <h4>Снаряжение</h4>
          <div class="summary-list">
            ${gear.items.length ? gear.items.map(item => `<div class="kv"><span>${esc(item.label || item.name)}${!item.slot && this.state.gearExtras.includes(item.name) && gear.mode === 'pack' ? ' · дополнение' : ''}</span><strong>${item.slot && item.cost === 0 ? 'входит в костюм' : `${fmt(item.cost)} eb`}</strong></div>`).join('') : '<div class="kv"><span>Ничего не выбрано</span><strong>—</strong></div>'}
          </div>
          <p class="mini-note">${gear.items.length} предметов · итого ${fmt(gear.cost)} eb · осталось ${fmt(gear.remaining)} eb.</p>
        </div>`;
        }

        const notes = $('#cpNotes', this.root);
        if (notes && document.activeElement !== notes) notes.value = this.state.notes;
    }

    /* ---------- предпросмотр ---------- */
    renderPreview() {
        if (!$('#pvName', this.root)) return;
        const gear = this.gearSelection();
        const ready = this.readiness();
        const remaining = gear.remaining;

        const avatar = $('#pvAvatar', this.root);
        if (avatar) {
            if (this.state.avatarMode === 'photo' && this.state.customAvatar) {
                avatar.className = 'pv-avatar';
                avatar.innerHTML = `<img src="${this.state.customAvatar}" alt="">`;
            } else {
                avatar.className = `pv-avatar av-${this.state.avatar}`;
                avatar.textContent = this.initials();
            }
        }
        const name = $('#pvName', this.root);
        if (name) name.textContent = this.state.name.trim() || 'Безымянный';
        const role = $('#pvRole', this.root);
        if (role) role.textContent = `${this.state.role} · ранг ${this.state.roleRank}`;
        const alias = $('#pvAlias', this.root);
        if (alias) alias.textContent = this.state.alias.trim() ? `«${this.state.alias.trim()}»` : 'прозвище не задано';
        const readyEl = $('#pvReady', this.root);
        if (readyEl) readyEl.textContent = `${ready} / 6`;
        const meter = $('#pvMeter', this.root);
        if (meter) meter.style.width = `${(ready / 6) * 100}%`;

        const hp = $('#pvHp', this.root);
        if (hp) hp.textContent = this.hpValue();
        const hum = this.humanityValue();
        const humEl = $('#pvHum', this.root);
        if (humEl) {
            humEl.textContent = hum;
            humEl.style.color = hum < 20 ? 'var(--danger)' : '';
        }
        const humNote = $('#pvHumNote', this.root);
        if (humNote) humNote.textContent = this.state.saved && hum < 20 ? 'риск киберпсихоза' : (gear.hum ? `−${gear.hum} импланты` : 'ЭМП × 10');
        const armor = $('#pvArmor', this.root);
        if (armor) armor.textContent = `${gear.armorBody} / ${gear.armorHead}`;
        const money = $('#pvMoney', this.root);
        if (money) {
            money.textContent = fmt(remaining);
            money.style.color = remaining < 0 ? 'var(--danger)' : '';
        }

        const statSpent = $('#pvStatSpent', this.root);
        if (statSpent) statSpent.textContent = `${this.statsSpent()} / ${BUDGET_STATS}`;
        const attrs = $('#pvAttrs', this.root);
        if (attrs) attrs.innerHTML = STATS.map(s => `<span class="pv-attr">${s.short} <b>${this.statValue(s.key)}</b></span>`).join('');

        const topSkills = allSkills
            .filter(s => this.skillLevel(s) > 0)
            .sort((a, b) => this.skillTotal(b) - this.skillTotal(a))
            .slice(0, 4);
        const skillsEl = $('#pvSkills', this.root);
        if (skillsEl) {
            skillsEl.innerHTML = topSkills.length
                ? topSkills.map(s => `<div class="pv-skill"><span>${esc(s.name)}</span><b>+${this.skillTotal(s)}</b></div>`).join('')
                : '<div class="pv-skill"><span>Пока не выбраны</span><b>—</b></div>';
        }

        const gearCost = $('#pvGearCost', this.root);
        if (gearCost) gearCost.textContent = `${fmt(gear.cost)} eb`;
        const pvGear = $('#pvGear', this.root);
        if (pvGear) {
            pvGear.innerHTML = `
        <div class="pv-gear-line">${icon('shield', { size: 13, className: 'icon' })} ${esc(gear.title)}</div>
        <div class="pv-gear-line">${icon('briefcase', { size: 13, className: 'icon' })} ${gear.items.length} предметов · СП тела ${gear.armorBody} / головы ${gear.armorHead}</div>`;
        }
        this.renderSaveState();
    }

    renderSaveState() {
        const tag = $('#draftTag', this.root);
        if (!tag) return;
        if (this.state.saved) {
            tag.textContent = 'сохранён';
            tag.className = 'tag is-ok';
        } else {
            tag.textContent = 'черновик';
            tag.className = 'tag is-warn';
        }
    }

    /* ---------- действия ---------- */
    applyStatsPreset() {
        this.state.stats = { ...ROLE_STATS[this.state.role] };
        this._markDirty();
        this.renderStats();
        this.renderRoleDetail();
        this.renderPreview();
        this.showToast(`ХАР сброшены к пресету «${this.state.role}».`);
    }

    applySkillPreset() {
        this.state.skills = { ...(roleTemplates[this.state.role] || {}) };
        this._markDirty();
        this.renderSkills();
        this.renderPreview();
        this.showToast(`Навыки сброшены к пресету «${this.state.role}». Свободные очки можно распределить вручную.`);
    }

    quickStart() {
        const snapshot = JSON.stringify(this.state);
        const culture = pick(CULTURES);
        this.state.culture = culture;
        this.state.name = pick(NAMES[culture]);
        this.state.alias = pick(ALIASES);
        this.state.avatar = rnd(0, 5);
        this.state.avatarMode = 'color';
        this.state.roleRank = 4;
        this.state.stats = { ...ROLE_STATS[this.state.role] };
        this.state.skills = { ...(roleTemplates[this.state.role] || {}) };
        this.state.gearMode = 'pack';
        this.state.gearExtras = [];
        this.state.customGear = [];
        const armor = packArmorDefaults(this.state.role);
        this.state.armorBody = armor.body;
        this.state.armorHead = armor.head;
        this.state.saved = false;
        this.state.step = 6;
        this._markDirty();
        this.renderAll();
        this._resetScroll();
        this.showToast(`Готово: ${this.state.name} «${this.state.alias}», ${this.state.role}. Проверьте итог и сохраните.`, 'Вернуть', () => {
            this.state = normalizeState(JSON.parse(snapshot));
            this.renderAll();
            this._scheduleSave();
            this.hideToast();
        });
    }

    randomCharacter() {
        const snapshot = JSON.stringify(this.state);
        const role = pick(ROLE_ORDER);
        const culture = pick(CULTURES);
        this.state.role = role;
        this.state.culture = culture;
        this.state.name = pick(NAMES[culture]);
        this.state.alias = pick(ALIASES);
        this.state.avatar = rnd(0, 5);
        this.state.avatarMode = 'color';
        this.state.roleRank = rnd(3, 6);
        this.state.stats = { ...ROLE_STATS[role] };
        this.state.skills = { ...(roleTemplates[role] || {}) };
        this.state.gearMode = 'pack';
        this.state.gearExtras = [];
        this.state.customGear = [];
        const armor = packArmorDefaults(role);
        this.state.armorBody = armor.body;
        this.state.armorHead = armor.head;
        this.state.saved = false;
        this.state.step = 6;
        this._markDirty();
        this.renderAll();
        this._resetScroll();
        this.showToast(`Случайный персонаж: ${this.state.name} «${this.state.alias}», ${role}. Не понравилось? Отмените.`, 'Вернуть', () => {
            this.state = normalizeState(JSON.parse(snapshot));
            this.renderAll();
            this._scheduleSave();
            this.hideToast();
        });
    }

    /* ---------- загрузка своего аватара ---------- */
    _avatarFromFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const img = new Image();
                img.onload = () => {
                    try {
                        const size = 400;
                        const canvas = document.createElement('canvas');
                        canvas.width = size;
                        canvas.height = size;
                        const ctx = canvas.getContext('2d');
                        ctx.fillStyle = '#121826';
                        ctx.fillRect(0, 0, size, size);
                        const scale = Math.max(size / img.width, size / img.height);
                        const drawW = img.width * scale;
                        const drawH = img.height * scale;
                        ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
                        resolve(canvas.toDataURL('image/jpeg', 0.86));
                    } catch (err) {
                        reject(err);
                    }
                };
                img.onerror = () => reject(new Error('image'));
                img.src = reader.result;
            };
            reader.onerror = () => reject(new Error('read'));
            reader.readAsDataURL(file);
        });
    }

    async handleAvatarFile(file) {
        if (!file) return;
        if (!/^image\//.test(file.type)) {
            this.showToast('Это не изображение. Выберите JPG, PNG или WebP.');
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            this.showToast('Файл больше 10 МБ — выберите картинку поменьше.');
            return;
        }
        try {
            const data = await this._avatarFromFile(file);
            if (!data) return;
            this.state.customAvatar = data;
            this.state.avatarMode = 'photo';
            this._markDirty();
            this.renderIdentity();
            this.renderSummary();
            this.renderPreview();
            this.showToast('Фото добавлено в карточку персонажа.');
        } catch {
            this.showToast('Не удалось прочитать изображение. Попробуйте другой файл.');
        }
    }

    save() {
        const name = this.state.name.trim();
        if (!name) {
            this.setStep(1);
            this.showToast('Добавьте имя персонажа — без него нельзя сохранить.');
            const input = $('#cpName', this.root);
            if (input) setTimeout(() => input.focus(), 280);
            return;
        }
        this.state.name = name;
        if (!this.validateStep(3)) { this.setStep(3); return; }
        if (!this.validateStep(4)) { this.setStep(4); return; }
        if (!this.validateStep(5)) { this.setStep(5); return; }

        const gear = this.gearSelection();
        const weapons = gear.items.filter(i => i.cat === 'Оружие').map(i => i.name);
        const cyberware = gear.items.filter(i => i.cat === 'Импланты').map(i => i.name);
        const bodyArmor = ARMORS_BY_NAME.has(this.state.armorBody) ? this.state.armorBody : '';
        const headArmor = ARMORS_BY_NAME.has(this.state.armorHead) ? this.state.armorHead : '';
        const misc = gear.items
            .filter(i => i.cat !== 'Оружие' && i.cat !== 'Импланты' && i.cat !== 'Броня')
            .map(i => i.name);
        // Кибердека оплачена из стартовых 2550 eb, но хранится в нетраннерском состоянии,
        // а не в обычном снаряжении.
        const deckRecord = misc.includes('Кибердека') ? findCyberdeckRecord('Кибердека') : null;
        const gearItems = misc.filter(name => name !== 'Кибердека');
        const ownedDeck = deckRecord
            ? { id: deckRecord.id, name: deckRecord.name, slots: deckRecord.slots, programs: [] }
            : null;

        const stats = { ...this.state.stats };
        const maxHp = getHP(stats.BODY || 6, stats.WILL || 6);
        const humanityInfo = computeHumanity({ baseStats: stats, cyberware });
        const humanity = humanityInfo.current;
        const char = {
            name,
            alias: this.state.alias.trim(),
            culture: this.state.culture,
            role: this.state.role,
            roleRank: this.state.roleRank,
            baseStats: stats,
            skills: { ...this.state.skills },
            cyberware,
            gear: {
                weapons,
                armor: { body: bodyArmor, head: headArmor },
                items: gearItems
            },
            style: [],
            lifestyle: '100',
            housing: '500',
            notes: this.state.notes,
            avatar: this.state.avatarMode === 'photo' && this.state.customAvatar ? this.state.customAvatar : '',
            avatarIndex: this.state.avatar,
            money: Math.max(0, gear.remaining),
            humanity,
            maxHumanity: humanityInfo.max,
            empFrom: humanityInfo.empFrom,
            deathSave: stats.BODY || 6,
            totalSpentOnGearAndCyber: gear.cost,
            maxHp,
            currentHp: maxHp
        };
        // Обратная совместимость: отдельные поля характеристик.
        Object.assign(char, stats);

        char.cyberdecks = ownedDeck ? [ownedDeck] : [];
        char.activeCyberdeckId = ownedDeck ? ownedDeck.id : null;
        char.cyberdeck = ownedDeck;
        char.netPrograms = [];
        if (this.state.role === 'Нетраннер') {
            char.interfaceRank = this.state.roleRank || 4;
        } else {
            char.interfaceRank = 0;
        }

        persistCharacter(char);
        this.state.saved = true;
        this._persist();
        this.renderAll();
        this.renderPreview();

        // Обновляем карточку, быстрые статы, нетраннинг и остальные модули.
        window.dispatchEvent(new Event('characterUpdated'));
        const modal = document.getElementById('wizardModal');
        if (modal) modal.style.display = 'none';
        const mainTab = document.querySelector('.main-tabs .tab-btn[data-tab="tab-character"]');
        if (mainTab && !mainTab.classList.contains('active')) mainTab.click();
        const subTab = document.querySelector('#tab-character .sub-tab-btn[data-sub="char-main"]');
        if (subTab && !subTab.classList.contains('active')) subTab.click();
    }

    /* ============================================================
       СОБЫТИЯ
       ============================================================ */
    _bind() {
        this.root.addEventListener('click', (event) => {
            const target = event.target;

            const stepBtn = target.closest('[data-step]');
            if (stepBtn && stepBtn.classList.contains('step-link')) {
                this.setStep(Number(stepBtn.dataset.step));
                return;
            }

            const actionEl = target.closest('[data-action]');
            if (actionEl) {
                const action = actionEl.dataset.action;
                if (action === 'quick') this.quickStart();
                else if (action === 'random') this.randomCharacter();
                else if (action === 'prev') this.prevStep();
                else if (action === 'next') this.nextStep();
                else if (action === 'save') this.save();
                else if (action === 'review') this.setStep(6);
                else if (action === 'stat-preset') this.applyStatsPreset();
                else if (action === 'stat-random') this.randomStats();
                else if (action === 'skill-preset') this.applySkillPreset();
                else if (action === 'gear-reset') {
                    this.state.gearExtras = [];
                    this._markDirty();
                    this.renderGear();
                } else if (action === 'gear-seed') this.seedCustomGear();
                else if (action === 'gear-clear') this.clearCustomGear();
                else if (action === 'avatar-pick') {
                    const fileInput = $('#cpAvatarInput', this.root);
                    if (fileInput) fileInput.click();
                }
                return;
            }

            const roleCard = target.closest('[data-role]');
            if (roleCard) {
                event.preventDefault();
                this.chooseRole(roleCard.dataset.role);
                return;
            }

            const rankBtn = target.closest('[data-rank]');
            if (rankBtn) {
                const delta = Number(rankBtn.dataset.rank);
                this.state.roleRank = Math.min(10, Math.max(1, this.state.roleRank + delta));
                this._markDirty();
                this.renderRoleDetail();
                this.renderPreview();
                return;
            }

            const statBtn = target.closest('[data-stat]');
            if (statBtn) {
                this.changeStat(statBtn.dataset.stat, Number(statBtn.dataset.delta));
                return;
            }

            const skillBtn = target.closest('[data-skill]');
            if (skillBtn) {
                this.changeSkill(skillBtn.dataset.skill, Number(skillBtn.dataset.delta));
                return;
            }

            const filterBtn = target.closest('[data-filter]');
            if (filterBtn) {
                this.skillFilter = filterBtn.dataset.filter;
                this.renderSkills();
                return;
            }

            const avatarClear = target.closest('[data-avatar-clear]');
            if (avatarClear) {
                this.state.customAvatar = '';
                this.state.avatarMode = 'color';
                this._markDirty();
                this.renderIdentity();
                this.renderSummary();
                this.renderPreview();
                return;
            }

            const avatarBtn = target.closest('[data-avatar]');
            if (avatarBtn) {
                if (avatarBtn.dataset.avatar === 'photo') {
                    this.state.avatarMode = 'photo';
                } else {
                    this.state.avatarMode = 'color';
                    this.state.avatar = Number(avatarBtn.dataset.avatar) || 0;
                }
                this._markDirty();
                this.renderIdentity();
                this.renderSummary();
                this.renderPreview();
                return;
            }

            const modeBtn = target.closest('[data-gear-mode]');
            if (modeBtn) {
                this.setGearMode(modeBtn.dataset.gearMode);
                return;
            }

            const gearFilter = target.closest('[data-gear-filter]');
            if (gearFilter) {
                this.gearFilter = gearFilter.dataset.gearFilter;
                this.renderCustomGear();
                return;
            }

            if (target.closest('#cpToastAction')) {
                if (this._toastUndo) this._toastUndo();
                this.hideToast();
                return;
            }
            if (target.closest('#cpToastClose')) {
                this.hideToast();
            }
        });

        this.root.addEventListener('change', (event) => {
            const target = event.target;
            if (target.matches('[data-armor-slot]')) {
                this.setArmorSlot(target.dataset.armorSlot, target.value);
            } else if (target.matches('[data-extra]')) {
                this.toggleExtra(target.dataset.extra, target.checked);
            } else if (target.matches('[data-custom]')) {
                this.toggleCustomGear(target.dataset.custom, target.checked);
            } else if (target.id === 'cpCulture') {
                this.state.culture = target.value;
                this._markDirty();
                this.renderIdentity();
                this.renderPreview();
            } else if (target.id === 'cpAvatarInput') {
                this.handleAvatarFile(target.files && target.files[0]);
                target.value = '';
            } else if (target.matches('[data-stat-input]')) {
                this.commitStatInput(target);
            }
        });

        this.root.addEventListener('input', (event) => {
            const target = event.target;
            if (target.id === 'cpName' || target.id === 'cpAlias') {
                this.state[target.id === 'cpName' ? 'name' : 'alias'] = target.value;
                this._markDirty();
                this.renderPreview();
            } else if (target.id === 'skillSearch') {
                this.skillQuery = target.value;
                this.renderSkills();
            } else if (target.id === 'gearSearch') {
                this.gearQuery = target.value;
                this.renderCustomList();
            } else if (target.id === 'cpNotes') {
                this.state.notes = target.value.slice(0, 600);
                this._scheduleSave();
            } else if (target.matches('[data-stat-input]')) {
                // Снимок значения до первой правки — для отката по Escape,
                // даже если focusin не сработал (программный фокус и т.п.).
                if (target.dataset.prevValue === undefined) {
                    target.dataset.prevValue = String(this.statValue(target.dataset.statInput));
                }
                const raw = target.value.trim();
                if (!/^\d+$/.test(raw)) return;
                const value = Number(raw);
                if (value < 2 || value > 8) return;
                const key = target.dataset.statInput;
                if (this.state.stats[key] === value) return;
                this.state.stats[key] = value;
                this._markDirty();
                this.syncStatsPanels();
            }
        });

        this.root.addEventListener('focusin', (event) => {
            const input = event.target.closest?.('[data-stat-input]');
            if (!input) return;
            input.dataset.prevValue = String(this.statValue(input.dataset.statInput));
            requestAnimationFrame(() => {
                if (document.activeElement === input) input.select();
            });
        });

        this.root.addEventListener('keydown', (event) => {
            const statInput = event.target.closest?.('[data-stat-input]');
            if (statInput) {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    statInput.blur();
                    return;
                }
                if (event.key === 'Escape') {
                    event.preventDefault();
                    const key = statInput.dataset.statInput;
                    const prevRaw = parseInt(statInput.dataset.prevValue, 10);
                    const prev = Number.isFinite(prevRaw) ? prevRaw : this.statValue(key);
                    if (this.state.stats[key] !== prev) {
                        this.state.stats[key] = prev;
                        this._markDirty();
                    }
                    statInput.value = prev;
                    this.syncStatsPanels();
                    statInput.blur();
                    return;
                }
            }
            if (event.key === 'Enter' && event.target.id === 'cpName') {
                event.preventDefault();
                this.nextStep();
                return;
            }

            // Клавиатурная навигация по карточкам ролей (role=radio).
            const card = event.target.closest?.('#roleGrid .role-card');
            if (!card) return;
            const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
            if (!(event.key in keys) && event.key !== 'Home' && event.key !== 'End') return;
            event.preventDefault();
            const cards = [...this.root.querySelectorAll('#roleGrid .role-card')];
            if (!cards.length) return;
            const next = event.key === 'Home'
                ? cards[0]
                : event.key === 'End'
                    ? cards[cards.length - 1]
                    : cards[(cards.indexOf(card) + keys[event.key] + cards.length) % cards.length];
            const role = next.dataset.role;
            this.chooseRole(role);
            this.root.querySelector(`#roleGrid [data-role="${CSS.escape(role)}"]`)?.focus();
        });
    }
}
