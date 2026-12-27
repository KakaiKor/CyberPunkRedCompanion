// modules/gm/npc-link.js
// Привязка сценариев, контрактов и случайных встреч к генератору NPC:
// строит список ролей (cast) с подходящими шаблонами и контекстом источника.
// Модуль не зависит от генераторов, чтобы избежать циклических импортов.
import { icon } from '../ui/icons.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));

const TEMPLATE_LABELS = {
    civilian: 'Гражданский',
    mook: 'Пешка',
    lieutenant: 'Лейтенант',
    miniboss: 'Мини-босс',
    boss: 'Босс',
    adam_smasher: 'Легенда'
};

const CTA_COPY = {
    scenario: {
        title: 'Соберите NPC для этого сценария',
        text: 'Персонажи сюжета, союзники, враги и заказчик уже разобраны по ролям — выберите нужного и получите готовую карточку.'
    },
    contract: {
        title: 'Соберите NPC для этого контракта',
        text: 'Заказчик, цель, охрана и профильный специалист уже подобраны под тип и сложность контракта.'
    },
    encounter: {
        title: 'Соберите NPC для этой встречи',
        text: 'Участники и возможный лидер уже подобраны под уровень угрозы — можно сразу открыть карточки.'
    }
};

const KIND_META = {
    scenario: { label: 'Сценарий', icon: 'bookOpen' },
    contract: { label: 'Контракт', icon: 'clipboard' },
    encounter: { label: 'Случайная встреча', icon: 'mapPin' }
};

const TIME_LABELS = { day: 'День', evening: 'Вечер', night: 'Ночь' };
const ZONE_LABELS = {
    corporate: 'Корпоративная',
    moderate: 'Умеренная',
    combat: 'Боевая',
    hot: 'Горячая'
};

const CONTRACT_TYPE_LABELS = {
    extraction: 'Извлечение',
    elimination: 'Устранение',
    protection: 'Охрана',
    theft: 'Кража данных',
    sabotage: 'Саботаж',
    transport: 'Перевозка груза',
    espionage: 'Шпионаж',
    psyop: 'Психологическая операция'
};

const DIFFICULTY_LABELS = {
    easy: 'Лёгкая',
    medium: 'Средняя',
    hard: 'Тяжёлая',
    deadly: 'Смертельная',
    normal: 'Средняя',
    legendary: 'Легендарная'
};

let activeContext = null;
let linkHandler = null;
let activeEnemyContext = null;
let enemyLinkHandler = null;

export function getKindMeta(kind) {
    return KIND_META[kind] || { label: 'Источник', icon: 'link' };
}

const KIND_RETURN = {
    scenario: { sub: 'gm-story-generator', result: 'storyResult', label: 'К сценарию' },
    contract: { sub: 'gm-contract-advanced', result: 'advancedContractResult', label: 'К контракту' },
    encounter: { sub: 'gm-encounters', result: 'encounterResult', label: 'К встрече' }
};

/** Куда и с какой подписью возвращает кнопка «Назад» из связанной карточки. */
export function getSourceReturn(kind) {
    return KIND_RETURN[kind] || { sub: 'gm-story-generator', result: 'storyResult', label: 'К источнику' };
}

/** Возвращает пользователя из связанной карточки NPC/отряда к исходному сценарию, контракту или встрече. */
export function returnToSource(kind) {
    const target = getSourceReturn(kind);
    document.querySelector(`#tab-gm .sub-tab-btn[data-sub="${target.sub}"]`)?.click();
    const result = document.getElementById(target.result);
    if (result) {
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return true;
}

export function getActiveNpcContext() {
    return activeContext;
}

export function setActiveNpcContext(context) {
    activeContext = context || null;
    return activeContext;
}

export function clearActiveNpcContext() {
    activeContext = null;
}

/** Регистрирует обработчик открытия карточки по контексту (вызывается из gm-init). */
export function registerNpcLinkHandler(handler) {
    linkHandler = typeof handler === 'function' ? handler : null;
}

/** Открывает генератор NPC с привязкой к сценарию/контракту/встрече. */
export function openNpcLink(context, options = {}) {
    if (!context || !Array.isArray(context.cast) || context.cast.length === 0) return false;
    activeContext = context;
    if (typeof linkHandler === 'function') {
        linkHandler(context, options);
        return true;
    }
    return false;
}

export function getActiveEnemyContext() {
    return activeEnemyContext;
}

export function clearActiveEnemyContext() {
    activeEnemyContext = null;
}

/** Регистрирует обработчик открытия отряда противников по контексту (вызывается из gm-init). */
export function registerEnemyLinkHandler(handler) {
    enemyLinkHandler = typeof handler === 'function' ? handler : null;
}

/** Открывает генератор противников с привязкой к источнику. */
export function openEnemyLink(context, options = {}) {
    if (!context || !Array.isArray(context.enemies) || context.enemies.length === 0) return false;
    activeEnemyContext = context;
    if (typeof enemyLinkHandler === 'function') {
        enemyLinkHandler(context, options);
        return true;
    }
    return false;
}

/** Нормализует ключ шаблона NPC. */
export function normalizeTemplateKey(key, fallback = 'civilian') {
    const allowed = ['civilian', 'mook', 'lieutenant', 'miniboss', 'boss', 'adam_smasher', 'turret', 'drone'];
    return allowed.includes(key) ? key : fallback;
}

/** Подбирает шаблон NPC по тексту роли/описания. */
export function inferTemplateKey(text, fallback = 'civilian') {
    const s = String(text || '').toLowerCase();
    if (!s) return fallback;
    if (/адам смэшер|adam smasher/.test(s)) return 'adam_smasher';
    if (/турел/.test(s)) return 'turret';
    if (/дрон-|дрон-наблюдател|боевой дрон|дрон-разведчик|патрульный дрон|летающий дрон|\bдрон(?:ы)?\b/.test(s)) return 'drone';
    if (/глава корпорации|военачальник|легендарн|могущественн|полный борг/.test(s)) return 'boss';
    if (/киберпсих|max-tac|мейктак|психоохот|элитн|глава банды|криминальный авторитет|наёмный убийца|киллер|командир отряда/.test(s)) return 'miniboss';
    if (/соло|лидер|капитан|офицер|детектив|нетраннер|хакер|фиксер|наёмник|телохранител|ветеран|снайпер|рипердок|trauma|врач|дипломат|судья|боевик/.test(s)) return 'lieutenant';
    if (/граждан|жител|сотрудник|служащ|менеджер|учён|учен|исследовател|журналист|техник|механик|курьер|водител|таксист|торгов|бармен|уборщик|прохож|свидетель|студент|фанат|пилот|медиа/.test(s)) return 'civilian';
    if (/бандит|бустер|пешк|головорез|боец|солдат|патрул|ncpd|охран|страж|мародёр|мародер|скавенджер|культист|панк|кочевник|контрабандист|ополченец|охотник|вымогател|убийца|налётчик|налетчик|шестёрк|шестерк/.test(s)) return 'mook';
    return fallback;
}

function templateForThreat(threat, fallback = 'mook') {
    const t = String(threat || '').toLowerCase();
    if (t.includes('legend') || t.includes('легенд')) return 'adam_smasher';
    if (t.includes('boss') || t.includes('босс')) return 'boss';
    if (t.includes('mini')) return 'miniboss';
    if (t.includes('lieutenant') || t.includes('лейтенант')) return 'lieutenant';
    if (t.includes('mook') || t.includes('пешк')) return 'mook';
    if (t.includes('civilian') || t.includes('граждан')) return 'civilian';
    return fallback;
}

export function getTemplateLabel(key) {
    return TEMPLATE_LABELS[normalizeTemplateKey(key, 'civilian')] || 'NPC';
}

function profile(overrides) {
    const template = normalizeTemplateKey(overrides.template, 'civilian');
    return {
        key: overrides.key || `${template}-${Math.random().toString(36).slice(2, 7)}`,
        label: overrides.label || 'NPC',
        template,
        tierLabel: getTemplateLabel(template),
        role: overrides.role || 'Житель Найт-Сити',
        name: overrides.name || '',
        description: overrides.description || '',
        sourceDescription: overrides.sourceDescription || '',
        motivation: overrides.motivation || '',
        context: overrides.context || '',
        tags: Array.isArray(overrides.tags) ? [...overrides.tags] : [],
        side: overrides.side || 'neutral'
    };
}

/**
 * Плашка-призыв в карточке сценария/контракта/встречи:
 * объясняет, что можно получить готовых NPC, и открывает подборку.
 */
export function renderNpcLinkCta(context, options = {}) {
    if (!context || !Array.isArray(context.cast) || context.cast.length === 0) return '';
    const copy = CTA_COPY[context.kind] || {
        title: 'Подобрать NPC из источника',
        text: 'Роли уже разобраны — откройте подборку и выберите персонажа.'
    };
    const preview = context.cast.slice(0, 5).map((item) => {
        const label = item.name || item.label;
        const sideClass = item.side === 'enemy' ? ' is-enemy' : item.side === 'ally' ? ' is-ally' : '';
        return `<span class="npc-link-cta-chip${sideClass}" title="${esc(item.role || label)}">${esc(label)}</span>`;
    }).join('');
    const more = context.cast.length > 5 ? `<span class="npc-link-cta-more">+${context.cast.length - 5}</span>` : '';
    const label = options.label || `Подобрать NPC · ${context.cast.length}`;
    return `
        <section class="npc-link-cta" data-npc-cta>
            <div class="npc-link-cta-icon">${icon('users', { size: 20 })}</div>
            <div class="npc-link-cta-copy">
                <span class="npc-link-cta-eyebrow">${icon('link', { size: 11 })} Связано с генератором NPC</span>
                <strong class="npc-link-cta-title">${esc(copy.title)}</strong>
                <p class="npc-link-cta-text">${esc(copy.text)}</p>
                <div class="npc-link-cta-preview" aria-label="Кого можно создать">${preview}${more}</div>
            </div>
            <button type="button" class="na-btn na-btn--small na-btn--accent sw-btn npc-link-btn" title="Открыть подборку NPC: роли уже подобраны под источник">${icon('link', { size: 13 })} ${esc(label)}</button>
        </section>
    `;
}

function makeContext(kind, title, summary, cast) {
    const meta = getKindMeta(kind);
    const unique = [];
    const seen = new Set();
    cast.forEach(item => {
        if (!item) return;
        const dedupe = `${item.name || ''}|${item.role || ''}|${item.template || ''}`;
        if (seen.has(dedupe)) return;
        seen.add(dedupe);
        unique.push(item);
    });
    return {
        kind,
        kindLabel: meta.label,
        icon: meta.icon,
        title: String(title || meta.label),
        summary: String(summary || ''),
        cast: unique.slice(0, 40)
    };
}

// ========== Контракты ==========

function buildContractCast(contract) {
    const c = contract || {};
    const difficulty = c.difficulty || 'medium';
    const type = c.type || 'extraction';
    const typeLabel = c.typeLabel || CONTRACT_TYPE_LABELS[type] || type;
    const diffLabel = c.difficultyLabel || DIFFICULTY_LABELS[difficulty] || difficulty;
    const client = c.client || 'Заказчик';
    const target = c.target || 'цель';
    const location = c.location || 'Найт-Сити';
    const title = c.title || 'Контракт';
    const cast = [];

    const clientIsGang = /банда|мальстрём|мальстрем|тигриные|якудза|синдикат|кочев|фиксер|хакер|коллекционер|культ|рокербой/i.test(client);
    const clientIsOrg = /корпорац|arasaka|militech|biotechnica|petrochem|trauma|правительств|медиа|сеть|посольств|союз|совет|netwatch|ziggurat|zhirafa/i.test(client);
    cast.push(profile({
        key: 'client',
        label: 'Заказчик',
        template: clientIsGang ? 'lieutenant' : 'civilian',
        role: clientIsOrg ? `Представитель · ${client}` : `Заказчик · ${client}`,
        description: `Контакт по контракту «${title}» (${typeLabel}, ${diffLabel.toLowerCase()}). Место встречи: ${location}.`,
        context: `Контакт по контракту «${title}» (${typeLabel}, ${diffLabel.toLowerCase()}). Место встречи: ${location}.`,
        tags: clientIsOrg ? ['корпоративный'] : []
    }));

    const targetIsPerson = /учён|учен|свидетел|предател|лидер|шпион|цел[ьи]|конкурент|киберпсих|информатор|менеджер|агент|судь|журналист|коллег|дипломат|вор|хакер|соло|человек|животн|заложник|vip|персон|исследовател|мстител|должник/i.test(target)
        || ['extraction', 'elimination', 'protection'].includes(type);

    if (targetIsPerson) {
        let targetTemplate = 'civilian';
        if (type === 'elimination') {
            targetTemplate = ['hard', 'deadly'].includes(difficulty) ? 'miniboss' : 'lieutenant';
        } else if (type === 'extraction' && ['hard', 'deadly'].includes(difficulty)) {
            targetTemplate = 'lieutenant';
        } else if (type === 'protection' && difficulty === 'deadly') {
            targetTemplate = 'lieutenant';
        }
        cast.push(profile({
            key: 'target',
            label: type === 'protection' ? 'VIP' : 'Цель',
            template: targetTemplate,
            role: `${type === 'protection' ? 'VIP' : 'Цель'} · ${target}`,
            description: `Цель контракта «${title}». Место: ${location}.${c.complication ? ` Осложнение: ${c.complication}.` : ''}`,
            context: `Цель контракта «${title}». Место: ${location}.${c.complication ? ` Осложнение: ${c.complication}.` : ''}`,
            tags: [target]
        }));
    }

    const guardTemplate = difficulty === 'deadly' ? 'miniboss' : difficulty === 'hard' ? 'lieutenant' : 'mook';
    cast.push(profile({
        key: 'security',
        label: difficulty === 'hard' || difficulty === 'deadly' ? 'Элитная охрана' : 'Охрана',
        template: guardTemplate,
        role: type === 'protection' ? 'Телохранитель' : 'Охранник цели',
        description: `Охрана по контракту «${title}». ${c.twist ? `Поворот: ${c.twist}.` : `Место: ${location}.`}`,
        context: `Охрана по контракту «${title}». ${c.twist ? `Поворот: ${c.twist}.` : `Место: ${location}.`}`
    }));

    if (['theft', 'espionage'].includes(type)) {
        cast.push(profile({
            key: 'specialist',
            label: 'Хакер',
            template: 'lieutenant',
            role: 'Нетраннер-взломщик',
            description: `Специалист по контракту «${title}». Система безопасности: ${location}.`,
            context: `Специалист по контракту «${title}». Система безопасности: ${location}.`,
            tags: ['техно']
        }));
    } else if (type === 'transport' || type === 'extraction') {
        cast.push(profile({
            key: 'specialist',
            label: 'Водитель',
            template: 'mook',
            role: type === 'extraction' ? 'Водитель эвакуации' : 'Водитель конвоя',
            description: `Водитель по контракту «${title}». Маршрут: ${location}.`,
            context: `Водитель по контракту «${title}». Маршрут: ${location}.`
        }));
    } else if (type === 'sabotage') {
        cast.push(profile({
            key: 'specialist',
            label: 'Техник',
            template: 'civilian',
            role: 'Техник-подрывник',
            description: `Технический специалист по контракту «${title}». Объект: ${location}.`,
            context: `Технический специалист по контракту «${title}». Объект: ${location}.`,
            tags: ['техно']
        }));
    } else if (type === 'psyop') {
        cast.push(profile({
            key: 'specialist',
            label: 'Агитатор',
            template: 'civilian',
            role: 'Агитатор / журналист',
            description: `Специалист по психологической операции «${title}». Площадка: ${location}.`,
            context: `Специалист по психологической операции «${title}». Площадка: ${location}.`,
            tags: ['медиа']
        }));
    }

    return cast;
}

export function buildContractContext(contract) {
    if (!contract) return null;
    const type = contract.type || 'extraction';
    const typeLabel = contract.typeLabel || CONTRACT_TYPE_LABELS[type] || type;
    const diffLabel = contract.difficultyLabel || DIFFICULTY_LABELS[contract.difficulty] || contract.difficulty || '';
    const summary = [typeLabel, diffLabel, contract.timeLimit ? `Срок: ${contract.timeLimit}` : ''].filter(Boolean).join(' · ');
    return makeContext('contract', contract.title || 'Контракт', summary, buildContractCast(contract));
}

// ========== Сценарии ==========

export function buildScenarioContext(story) {
    if (!story) return null;
    const contract = story.contract || {};
    const title = story.title || contract.title || 'Сценарий';
    const typeLabel = contract.typeLabel || CONTRACT_TYPE_LABELS[contract.type] || '';
    const diffLabel = contract.difficultyLabel || DIFFICULTY_LABELS[contract.difficulty] || '';
    const summary = [typeLabel, diffLabel, contract.location].filter(Boolean).join(' · ');
    const cast = [];

    // NPC из битов сценария (именные персонажи из базы STORY_NPCS)
    (story.beats || []).forEach((beat, beatIndex) => {
        const npcs = beat?.details?.npcs || [];
        npcs.forEach((npc, npcIndex) => {
            if (!npc) return;
            const details = [npc.description, npc.motivation ? `Мотивация: ${npc.motivation}` : '']
                .filter(Boolean).join(' ');
            cast.push(profile({
                key: `beat-${beatIndex}-${npcIndex}`,
                label: 'NPC сюжета',
                template: inferTemplateKey(`${npc.role || ''} ${npc.motivation || ''}`, 'civilian'),
                role: npc.role || 'NPC сценария',
                name: npc.name || '',
                description: details || `Персонаж сценария «${title}».`,
                sourceDescription: npc.description || '',
                motivation: npc.motivation || '',
                tags: npc.tags || []
            }));
        });
    });

    // Союзники сценария
    (story.npcs?.allies || []).forEach((ally, index) => {
        if (!ally) return;
        const templateKey = templateForThreat(ally.threat, inferTemplateKey(`${ally.role || ''} ${ally.name || ''}`, 'mook'));
        cast.push(profile({
            key: `ally-${index}`,
            label: 'Союзник',
            template: templateKey,
            role: ally.role || inferRoleFromCharacter(ally) || 'Союзник',
            name: ally.name || '',
            description: ally.description || `Союзник по сценарию «${title}».`,
            sourceDescription: ally.description || '',
            tags: ally.tags || ally.roles || [],
            side: 'ally'
        }));
    });

    // Враги сценария
    (story.npcs?.enemies || []).forEach((enemy, index) => {
        if (!enemy) return;
        const inferred = inferTemplateKey(`${enemy.role || ''} ${enemy.name || ''} ${enemy.description || ''}`, 'mook');
        const machine = inferred === 'turret' || inferred === 'drone';
        const templateKey = machine ? inferred : templateForThreat(enemy.threat, inferred);
        cast.push(profile({
            key: `enemy-${index}`,
            label: 'Враг',
            template: templateKey,
            role: enemy.role || inferRoleFromCharacter(enemy) || 'Противник',
            name: machine ? '' : (enemy.name || ''),
            description: enemy.description || `Противник по сценарию «${title}».`,
            sourceDescription: enemy.description || '',
            tags: enemy.tags || enemy.roles || [],
            side: 'enemy'
        }));
    });

    // Заказчик контракта, если он ещё не представлен в сцене
    const contractCast = buildContractCast(contract);
    if (contractCast[0]) cast.push(contractCast[0]);

    if (cast.length === 0) {
        cast.push(profile({
            key: 'scenario-main',
            template: 'civilian',
            role: contract.client ? `Заказчик · ${contract.client}` : 'Житель Найт-Сити',
            description: contract.description || `Персонаж сценария «${title}».`
        }));
    }

    return makeContext('scenario', title, summary, cast);
}

function inferRoleFromCharacter(character) {
    const roles = character?.roles;
    if (Array.isArray(roles) && roles.length) return roles[0];
    if (typeof character?.role === 'string' && character.role) return character.role;
    return '';
}

// ========== Случайные встречи ==========

function encounterRoleFromTitle(title) {
    const t = String(title || '').toLowerCase();
    if (/турел/.test(t)) return 'Автотурель';
    if (/^дрон|боевые дроны|рой дронов/.test(t)) return 'Дрон';
    if (/ncpd/.test(t)) return 'Офицер NCPD';
    if (/max-tac/.test(t)) return 'Боец MAX-TAC';
    if (/trauma team/.test(t)) return 'Медик Trauma Team';
    if (/киберпсих/.test(t)) return 'Киберпсих';
    if (/нетраннер/.test(t)) return 'Нетраннер';
    if (/детектив/.test(t)) return 'Частный детектив';
    if (/охран/.test(t)) return 'Охранник';
    if (/бустер/.test(t)) return 'Бустер';
    if (/кочевник/.test(t)) return 'Кочевник';
    if (/корпорат|топ-менеджер/.test(t)) return 'Корпорат';
    if (/техник/.test(t)) return 'Техник';
    if (/уборщик/.test(t)) return 'Уборщик';
    if (/курьер/.test(t)) return 'Курьер';
    if (/таксист/.test(t)) return 'Таксист';
    if (/торговец/.test(t)) return 'Уличный торговец';
    if (/медиа/.test(t)) return 'Съёмочная группа';
    if (/жител/.test(t)) return 'Местный житель';
    return String(title || 'Участник встречи');
}

function encounterTemplates(title, threat) {
    const text = String(title || '').toLowerCase();
    let base = inferTemplateKey(title, 'civilian');

    if (/турел/.test(text)) {
        base = 'turret';
    } else if (/^дрон|боевые дроны|рой дронов/.test(text)) {
        base = 'drone';
    } else if (/дрон/.test(text)) {
        base = 'mook';
    } else if (/ncpd|патруль/.test(text)) {
        base = 'mook';
    } else if (/trauma team/.test(text)) {
        base = 'lieutenant';
    } else if (/киберпсих/.test(text)) {
        base = threat === 'Очень высокая' ? 'miniboss' : 'lieutenant';
    } else if (/max-tac/.test(text)) {
        base = 'lieutenant';
    } else if (/охрана|охранник/.test(text) && threat !== 'Очень высокая') {
        base = 'mook';
    }

    if (threat === 'Очень высокая' && (base === 'civilian' || base === 'mook')) base = 'miniboss';
    if (threat === 'Высокая' && base === 'civilian') base = 'mook';
    if (threat === 'Нет' && base !== 'civilian') base = 'civilian';

    let elite = null;
    if (base === 'turret' || base === 'drone') {
        elite = null;
    } else if (threat === 'Очень высокая') {
        elite = 'boss';
    } else if (threat === 'Высокая') {
        elite = base === 'boss' ? 'boss' : base === 'miniboss' ? 'miniboss' : 'lieutenant';
    } else if (threat === 'Средняя' && base === 'mook') {
        elite = 'lieutenant';
    }
    if (elite === base) elite = null;
    return { base, elite };
}

export function buildEncounterContext(encounter) {
    if (!encounter) return null;
    const title = encounter.title || 'Случайная встреча';
    const threat = encounter.threat || 'Нет';
    const description = encounter.description || '';
    const timeLabel = TIME_LABELS[encounter.time] || encounter.time || '';
    const zoneLabel = ZONE_LABELS[encounter.zone] || encounter.zone || '';
    const pc = encounter.pc || 4;
    const summary = [
        timeLabel,
        zoneLabel ? `${zoneLabel} зона` : '',
        `Угроза: ${threat}`,
        `Игроков: ${pc}`
    ].filter(Boolean).join(' · ');

    const role = encounterRoleFromTitle(title);
    const { base, elite } = encounterTemplates(title, threat);
    const contextLine = [zoneLabel ? `${zoneLabel} зона` : '', timeLabel ? timeLabel.toLowerCase() : '', `игроков: ${pc}`]
        .filter(Boolean).join(', ');
    const baseDescription = `${description}${description ? ' ' : ''}Случайная встреча в Найт-Сити${contextLine ? ` (${contextLine})` : ''}.`;

    const cast = [profile({
        key: 'member',
        label: base === 'civilian' ? 'Участник' : 'Боец',
        template: base,
        role,
        description: baseDescription,
        context: baseDescription
    })];

    if (elite) {
        cast.push(profile({
            key: 'leader',
            label: base === 'civilian' ? 'Опасный участник' : 'Лидер / элита',
            template: elite,
            role: `Лидер · ${title}`,
            description: `Элитный участник случайной встречи «${title}» (${threat.toLowerCase()} угроза). ${contextLine ? `Контекст: ${contextLine}.` : ''}`,
            context: `Элитный участник случайной встречи «${title}» (${threat.toLowerCase()} угроза). ${contextLine ? `Контекст: ${contextLine}.` : ''}`
        }));
    }

    return makeContext('encounter', title, summary, cast);
}

// ========== Отряды противников из сценария ==========

const ENEMY_THREAT_LABELS = {
    mook: 'Пешка',
    lieutenant: 'Лейтенант',
    miniboss: 'Мини-босс',
    boss: 'Босс',
    adam_smasher: 'Легенда'
};

function enemyProfile(overrides) {
    const template = normalizeTemplateKey(overrides.template, 'mook');
    return {
        key: overrides.key || `${template}-${Math.random().toString(36).slice(2, 7)}`,
        label: overrides.label || 'Противник',
        template,
        tierLabel: getTemplateLabel(template),
        role: overrides.role || overrides.label || 'Противник',
        name: overrides.name || '',
        description: overrides.description || '',
        side: 'enemy'
    };
}

function makeEnemyContext(kind, title, summary, enemies, iconName = 'skull') {
    const meta = getKindMeta(kind);
    const unique = [];
    const seen = new Set();
    enemies.forEach((item) => {
        if (!item) return;
        const dedupe = `${item.name || ''}|${item.role || ''}|${item.template || ''}`;
        if (seen.has(dedupe)) return;
        seen.add(dedupe);
        unique.push(item);
    });
    return {
        kind,
        kindLabel: meta.label,
        icon: iconName,
        title: String(title || meta.label),
        summary: String(summary || ''),
        enemies: unique.slice(0, 40)
    };
}

/** Противники конкретного бита сценария (из details.enemies). */
export function buildScenarioBeatEnemyContext(story, beatIndex) {
    const beat = story?.beats?.[beatIndex];
    if (!beat) return null;
    const storyTitle = story.title || story.contract?.title || 'Сценарий';
    const raw = Array.isArray(beat.details?.enemies) ? beat.details.enemies : [];
    const enemies = [];
    raw.forEach((enemy, index) => {
        if (!enemy) return;
        const threat = String(enemy.threat || '').trim();
        if (!threat || threat === '—' || threat === '-') return;
        const inferred = inferTemplateKey(`${enemy.name || ''} ${enemy.description || ''}`, 'mook');
        const templateKey = (inferred === 'turret' || inferred === 'drone')
            ? inferred
            : templateForThreat(threat, inferred || 'mook');
        const name = enemy.name || ENEMY_THREAT_LABELS[templateKey] || 'Противник';
        enemies.push(enemyProfile({
            key: `beat-${beatIndex}-enemy-${index}`,
            label: name,
            role: name,
            // В бите указан тип противника, а не имя: генератор сам подберёт имя человека или машины.
            name: '',
            template: templateKey,
            description: [
                enemy.description,
                `Противник из сценария «${storyTitle}» (бит ${beatIndex + 1}: ${beat.type || 'Бит'}).`
            ].filter(Boolean).join(' ')
        }));
    });
    if (enemies.length === 0) return null;
    const beatLabel = beat.type ? ` · ${beat.type}` : '';
    const summary = `Бит ${beatIndex + 1}${beatLabel} · противников: ${enemies.length}`;
    return makeEnemyContext('scenario', storyTitle, summary, enemies);
}

/** Все враги из итогового состава сценария (story.npcs.enemies). */
export function buildScenarioEnemyRosterContext(story) {
    const storyTitle = story?.title || story?.contract?.title || 'Сценарий';
    const raw = Array.isArray(story?.npcs?.enemies) ? story.npcs.enemies : [];
    const enemies = [];
    raw.forEach((enemy, index) => {
        if (!enemy) return;
        const inferred = inferTemplateKey(`${enemy.name || ''} ${inferRoleFromCharacter(enemy)} ${enemy.description || ''}`, 'mook');
        const machine = inferred === 'turret' || inferred === 'drone';
        const templateKey = machine ? inferred : templateForThreat(enemy.threat, inferred);
        enemies.push(enemyProfile({
            key: `roster-enemy-${index}`,
            label: enemy.name || inferRoleFromCharacter(enemy) || 'Противник',
            role: enemy.role || inferRoleFromCharacter(enemy) || ENEMY_THREAT_LABELS[templateKey] || 'Противник',
            name: machine ? '' : (enemy.name || ''),
            template: templateKey,
            description: enemy.description || `Противник по сценарию «${storyTitle}».`
        }));
    });
    if (enemies.length === 0) return null;
    return makeEnemyContext('scenario', storyTitle, `Отряд сценария · противников: ${enemies.length}`, enemies);
}
