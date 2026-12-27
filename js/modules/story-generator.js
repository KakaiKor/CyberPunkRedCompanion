// modules/gm/story-generator.js
import { AdvancedContractGenerator } from './gm/advanced-contract-generator.js';
import { EncounterGenerator } from './gm/encounter-generator.js';
import { NPCGenerator } from './gm/npc-generator.js';
import {
    buildScenarioContext, buildScenarioBeatEnemyContext, buildScenarioEnemyRosterContext,
    renderNpcLinkCta
} from './gm/npc-link.js';
import { icon } from './ui/icons.js';

// Импортируем данные битов (те, что мы создали)
import { STORY_HOOKS } from '../data/story-hooks.js';
import { STORY_DEVELOPMENTS } from '../data/story-developments.js';
import { STORY_CLIFFHANGERS } from '../data/story-cliffhangers.js';
import { STORY_CLIMAXES } from '../data/story-climaxes.js';
import { STORY_RESOLUTIONS } from '../data/story-resolutions.js';
import { STORY_TWISTS } from '../data/story-twists.js';
import { STORY_NPCS } from '../data/story-npcs.js';
import { STORY_LOCATIONS } from '../data/story-locations.js';
import { STORY_CLUES } from '../data/story-clues.js';
import { STORY_ITEMS } from '../data/story-items.js';
import { STORY_ENEMIES } from '../data/story-enemies.js';

export class StoryGenerator {
    /**
     * Генерирует полноценную историю в формате бит-чарта
     * @param {Object} params
     * @param {string} params.type - тип контракта (extraction, elimination, etc.)
     * @param {string} params.difficulty - сложность (easy, medium, hard, deadly)
     * @param {string} params.tone - тон (нуар, кибер-экшн, хоррор, корпоративная драма)
     * @param {string} params.complexity - сложность структуры (short, medium, long)
     * @param {number} params.playerCount - количество игроков (для подстановки NPC)
     * @param {string} params.zone - зона (corporate, moderate, combat, hot)
     * @param {string} params.time - время суток (day, evening, night)
     */
    static generate(params = {}) {
        const {
            type = 'random',
            difficulty = 'medium',
            tone = 'all',
            complexity = 'medium',
            playerCount = 4,
            zone = 'moderate',
            includeTwist = false,
            time = 'day'
        } = params;
         let twist = null;
    if (includeTwist) {
        // Выбираем случайный твист
        twist = this.pickRandom(STORY_TWISTS);
        // Вставляем твист в случайный бит (кроме крюка и развязки)
        if (twist && beats.length > 1) {
            const beatIndex = Math.floor(Math.random() * beats.length);
            const beat = beats[beatIndex];
            if (beat) {
                beat.twist = twist.text;
                beat.text = beat.text + `\n\n🔄 НЕОЖИДАННЫЙ ПОВОРОТ: ${twist.text}`;
            }
        }
    }
        // 1. Генерируем контракт через существующий генератор
        const contract = AdvancedContractGenerator.buildContract(
            type === 'random' ? this.randomType() : type,
            difficulty
        );
        contract.typeLabel = AdvancedContractGenerator.translateType(contract.type);
        contract.difficultyLabel = AdvancedContractGenerator.translateDifficulty(difficulty);

        // 2. Создаём крюк на основе контракта
        const hook = this.buildHookFromContract(contract, tone);

        // 3. Строим биты (развития и клиффхэнгеры)
        const beatCount = this.getBeatCount(complexity);
        const beats = this.buildBeats(contract, beatCount, tone);

        // 4. Выбираем кульминацию
        const climax = this.buildClimax(contract);

        // 5. Выбираем развязку
        const resolution = this.buildResolution(contract);

        // 6. Подбираем врагов и союзников
        const npcs = this.buildNPCs(contract, playerCount);

        // 7. Подбираем случайные встречи
        const encounters = this.buildEncounters(zone, time, playerCount);

        // 8. Собираем результат
        const result = {
            title: contract.title,
            contract: contract,
            hook: hook,
            beats: beats,
            climax: climax,
            resolution: resolution,
            npcs: npcs,
            encounters: encounters,
            meta: {
                type: contract.type,
                difficulty: difficulty,
                tone: tone,
                complexity: complexity,
                playerCount: playerCount,
                generatedAt: new Date().toISOString(),
                timeLimit: contract.timeLimit,
                reward: contract.reward
            }
        };

        return result;
    }

    static randomType() {
        const types = ['extraction', 'elimination', 'protection', 'theft', 'sabotage', 'transport', 'espionage', 'psyop'];
        return types[Math.floor(Math.random() * types.length)];
    }

    static getBeatCount(complexity) {
        const map = { short: 2, medium: 4, long: 6 };
        return map[complexity] || 4;
    }
    static getDetailsForBeat(beatType, tags = []) {
    let npcs = [];
    let locations = [];
    let clues = [];
    let items = [];
    let enemies = [];

    // --- NPC ---
    let candidates = STORY_NPCS;
    if (tags && tags.length) {
        candidates = candidates.filter(n => n.tags.some(t => tags.includes(t)));
    }
    if (candidates.length === 0) candidates = STORY_NPCS;
    const npcCount = Math.random() < 0.3 ? 2 : 1;
    for (let i = 0; i < npcCount; i++) {
        const chosen = this.pickRandom(candidates);
        if (chosen && !npcs.some(n => n.id === chosen.id)) npcs.push(chosen);
    }

    // --- Локация ---
    let locCandidates = STORY_LOCATIONS;
    if (tags && tags.length) {
        locCandidates = locCandidates.filter(l => l.tags.some(t => tags.includes(t)));
    }
    if (locCandidates.length === 0) locCandidates = STORY_LOCATIONS;
    const loc = this.pickRandom(locCandidates);
    if (loc) locations.push(loc);

    // --- Улика (50% шанс) ---
    if (Math.random() < 0.5) {
        let clueCandidates = STORY_CLUES;
        if (tags && tags.length) {
            clueCandidates = clueCandidates.filter(c => c.tags.some(t => tags.includes(t)));
        }
        if (clueCandidates.length === 0) clueCandidates = STORY_CLUES;
        const clue = this.pickRandom(clueCandidates);
        if (clue) clues.push(clue);
    }

    // --- Предмет (30% шанс) ---
    if (Math.random() < 0.3) {
        let itemCandidates = STORY_ITEMS;
        if (tags && tags.length) {
            itemCandidates = itemCandidates.filter(it => it.tags.some(t => tags.includes(t)));
        }
        if (itemCandidates.length === 0) itemCandidates = STORY_ITEMS;
        const item = this.pickRandom(itemCandidates);
        if (item) items.push(item);
    }

    // --- Враги (только для боевых битов) ---
    if (beatType === 'Клиффхэнгер' || beatType === 'Кульминация') {
        let enemyCandidates = STORY_ENEMIES;
        if (tags && tags.length) {
            enemyCandidates = enemyCandidates.filter(e => e.tags.some(t => tags.includes(t)));
        }
        if (enemyCandidates.length === 0) enemyCandidates = STORY_ENEMIES;
        const enemyCount = Math.random() < 0.5 ? 1 : 2;
        for (let i = 0; i < enemyCount; i++) {
            const enemy = this.pickRandom(enemyCandidates);
            if (enemy) enemies.push(enemy);
        }
    }

    return { npcs, locations, clues, items, enemies };
}

    static buildHookFromContract(contract, tone) {
        // Берём подходящий крюк из story-hooks.js, подгоняем под контракт
        let available = STORY_HOOKS;
        if (tone !== 'all') {
            available = available.filter(h => h.tags && h.tags.includes(tone));
        }
        if (available.length === 0) available = STORY_HOOKS;
        const template = available[Math.floor(Math.random() * available.length)];

        // Кастомизируем текст под контракт
        let text = template.text;
        // Заменяем плейсхолдеры
        text = text.replace(/цель/g, contract.target || 'цель');
        text = text.replace(/заказчик/g, contract.client || 'заказчик');
        text = text.replace(/локация/g, contract.location || 'город');

        let example = template.example || '';
        if (contract.complication) {
            example += ` ⚠️ Осложнение: ${contract.complication}`;
        }
        if (contract.twist) {
            example += ` 🔄 Поворот: ${contract.twist}`;
        }

        return {
            ...template,
            text: text,
            example: example || undefined
        };
    }
    // modules/story-generator.js – дополнение

static toJSON(story) {
    if (!story) return null;
    return {
        version: '1.0',
        generatedAt: new Date().toISOString(),
        title: story.title,
        meta: story.meta,
        hook: {
            type: story.hook.type,
            text: story.hook.text,
            example: story.hook.example || null
        },
        beats: story.beats.map(beat => ({
            type: beat.type,
            beatType: beat.beatType,
            text: beat.text
        })),
        climax: {
            type: story.climax.type,
            text: story.climax.text
        },
        resolution: {
            type: story.resolution.type,
            text: story.resolution.text
        }
    };
}
    static buildBeats(contract, count, tone) {
    const beats = [];
    const devs = STORY_DEVELOPMENTS.filter(d => {
        if (tone !== 'all') return d.tags && d.tags.includes(tone);
        return true;
    });
    const cliffs = STORY_CLIFFHANGERS.filter(c => {
        if (tone !== 'all') return c.tags && c.tags.includes(tone);
        return true;
    });

    const devPool = devs.length ? devs : STORY_DEVELOPMENTS;
    const cliffPool = cliffs.length ? cliffs : STORY_CLIFFHANGERS;

    const isActionType = ['elimination', 'sabotage'].includes(contract.type);
    let nextIsDev = !isActionType;

    for (let i = 0; i < count; i++) {
        let beat;
        if (nextIsDev) {
            const template = devPool[Math.floor(Math.random() * devPool.length)];
            beat = {
                ...template,
                beatType: 'Развитие',
                text: this.customizeBeatText(template.text, contract)
            };
        } else {
            const template = cliffPool[Math.floor(Math.random() * cliffPool.length)];
            beat = {
                ...template,
                beatType: 'Клиффхэнгер',
                text: this.customizeBeatText(template.text, contract)
            };
        }

        // === ДОБАВЛЯЕМ ДЕТАЛИ К БИТУ ===
        const details = this.getDetailsForBeat(beat.beatType, beat.tags || []);
        let extraText = '';
        if (details.npcs.length) {
            extraText += '\n\n👤 NPC: ' + details.npcs.map(n => `${n.name} (${n.role})`).join(', ');
        }
        if (details.locations.length) {
            extraText += '\n\n📍 Локация: ' + details.locations.map(l => l.name).join(', ');
        }
        if (details.clues.length) {
            extraText += '\n\n🔍 Улики: ' + details.clues.map(c => c.name).join(', ');
        }
        if (details.items.length) {
            extraText += '\n\n📦 Предметы: ' + details.items.map(i => i.name).join(', ');
        }
        if (details.enemies.length) {
            extraText += '\n\n💀 Враги: ' + details.enemies.map(e => `${e.name} (${e.threat})`).join(', ');
        }
        if (extraText) {
            beat.text += extraText;
        }
        beat.details = details;

        beats.push(beat);
        nextIsDev = !nextIsDev;
    }

    return beats;
}
    // modules/story-generator.js – новые методы

static pickRandom(arr) {
    if (!arr || arr.length === 0) return null;
    return arr[Math.floor(Math.random() * arr.length)];
}

static getDetailsForBeat(beatType, tags = []) {
    let npcs = [];
    let locations = [];
    let clues = [];
    let items = [];
    let enemies = [];

    // --- NPC ---
    let candidates = STORY_NPCS;
    if (tags && tags.length) {
        candidates = candidates.filter(n => n.tags.some(t => tags.includes(t)));
    }
    if (candidates.length === 0) candidates = STORY_NPCS;
    const npcCount = Math.random() < 0.3 ? 2 : 1;
    for (let i = 0; i < npcCount; i++) {
        const chosen = this.pickRandom(candidates);
        if (chosen && !npcs.some(n => n.id === chosen.id)) npcs.push(chosen);
    }

    // --- Локация ---
    let locCandidates = STORY_LOCATIONS;
    if (tags && tags.length) {
        locCandidates = locCandidates.filter(l => l.tags.some(t => tags.includes(t)));
    }
    if (locCandidates.length === 0) locCandidates = STORY_LOCATIONS;
    const loc = this.pickRandom(locCandidates);
    if (loc) locations.push(loc);

    // --- Улика (50% шанс) ---
    if (Math.random() < 0.5) {
        let clueCandidates = STORY_CLUES;
        if (tags && tags.length) {
            clueCandidates = clueCandidates.filter(c => c.tags.some(t => tags.includes(t)));
        }
        if (clueCandidates.length === 0) clueCandidates = STORY_CLUES;
        const clue = this.pickRandom(clueCandidates);
        if (clue) clues.push(clue);
    }

    // --- Предмет (30% шанс) ---
    if (Math.random() < 0.3) {
        let itemCandidates = STORY_ITEMS;
        if (tags && tags.length) {
            itemCandidates = itemCandidates.filter(it => it.tags.some(t => tags.includes(t)));
        }
        if (itemCandidates.length === 0) itemCandidates = STORY_ITEMS;
        const item = this.pickRandom(itemCandidates);
        if (item) items.push(item);
    }

    // --- Враги (только для боевых битов) ---
    if (beatType === 'Клиффхэнгер' || beatType === 'Кульминация') {
        let enemyCandidates = STORY_ENEMIES;
        if (tags && tags.length) {
            enemyCandidates = enemyCandidates.filter(e => e.tags.some(t => tags.includes(t)));
        }
        if (enemyCandidates.length === 0) enemyCandidates = STORY_ENEMIES;
        const enemyCount = Math.random() < 0.5 ? 1 : 2;
        for (let i = 0; i < enemyCount; i++) {
            const enemy = this.pickRandom(enemyCandidates);
            if (enemy) enemies.push(enemy);
        }
    }

    return { npcs, locations, clues, items, enemies };
}
    static customizeBeatText(text, contract) {
        // Заменяем плейсхолдеры
        return text
            .replace(/цель/g, contract.target || 'цель')
            .replace(/заказчик/g, contract.client || 'заказчик')
            .replace(/локация/g, contract.location || 'город')
            .replace(/\bконтракт\b/g, 'задание');
    }

    static buildClimax(contract) {
        const templates = STORY_CLIMAXES;
        let template;
        
        if (['elimination', 'sabotage'].includes(contract.type)) {
            template = templates.find(c => c.id === 'climax_finalnaya_bitva') || templates[0];
        } else if (['extraction', 'protection'].includes(contract.type)) {
            template = templates.find(c => c.id === 'climax_finalnyy_akt') || templates[0];
        } else {
            template = templates[Math.floor(Math.random() * templates.length)];
        }

        return {
            ...template,
            text: this.customizeBeatText(template.text, contract)
        };
    }

    static buildResolution(contract) {
        const templates = STORY_RESOLUTIONS;
        let template;
        
        // Если контракт сложный, часто антагонист сбегает
        if (contract.difficulty === 'hard' || contract.difficulty === 'deadly') {
            const candidates = templates.filter(r => 
                r.id === 'res_antagonist_sbegaet' || 
                r.id === 'res_edgerunny_sbegayut'
            );
            template = candidates[Math.floor(Math.random() * candidates.length)] || templates[0];
        } else {
            template = templates[Math.floor(Math.random() * templates.length)];
        }

        return {
            ...template,
            text: this.customizeBeatText(template.text, contract)
        };
    }

    static buildNPCs(contract, playerCount) {
        const npcs = {
            allies: [],
            enemies: [],
            neutral: []
        };

        // Берём шаблоны из npc-templates.js
        const templates = NPCGenerator.getTemplates();
        const mookKeys = Object.keys(templates).filter(k => templates[k].threat === 'Mook');
        const lieutenantKeys = Object.keys(templates).filter(k => templates[k].threat === 'Lieutenant');
        const minibossKeys = Object.keys(templates).filter(k => templates[k].threat === 'Mini-Boss');

        // Враги: Mooks и лейтенанты
        const enemyCount = Math.max(2, Math.floor(playerCount / 2));
        for (let i = 0; i < enemyCount; i++) {
            const key = mookKeys[Math.floor(Math.random() * mookKeys.length)];
            const template = templates[key];
            if (template) npcs.enemies.push({ ...template, name: this.randomName() });
        }

        // Лейтенант
        if (lieutenantKeys.length) {
            const key = lieutenantKeys[Math.floor(Math.random() * lieutenantKeys.length)];
            const template = templates[key];
            if (template) npcs.enemies.push({ ...template, name: this.randomName() });
        }

        // Мини-босс для сложных контрактов
        if (contract.difficulty === 'hard' || contract.difficulty === 'deadly') {
            if (minibossKeys.length) {
                const key = minibossKeys[Math.floor(Math.random() * minibossKeys.length)];
                const template = templates[key];
                if (template) npcs.enemies.push({ ...template, name: this.randomName() });
            }
        }

        // Союзник (иногда)
        if (Math.random() > 0.5) {
            const key = mookKeys[Math.floor(Math.random() * mookKeys.length)];
            const template = templates[key];
            if (template) npcs.allies.push({ ...template, name: this.randomName() });
        }

        return npcs;
    }
    static generateFullAdventure(params = {}) {
    const story = this.generate(params);
    if (!story) return null;

    // Генерируем контракт на основе истории
    // (используем advanced-contract-generator)
    // Здесь нужен импорт AdvancedContractGenerator
    // Но чтобы избежать циклических зависимостей, можно вызвать через window или динамический импорт

    // Для простоты вернём только историю, а контракт сгенерируем отдельно
    return story;
}
    static buildEncounters(zone, time, playerCount) {
        // Используем EncounterGenerator для подстановки встреч
        // Но нам нужно получить данные, а не рендерить
        // EncounterGenerator.generate() не возвращает данные, поэтому мы эмулируем логику
        // В идеале нужно рефакторить EncounterGenerator, чтобы он возвращал объект
        
        // Пока просто генерируем 1-2 встречи
        const encounters = [];
        const count = Math.floor(Math.random() * 2) + 1;
        for (let i = 0; i < count; i++) {
            const roll = Math.floor(Math.random() * 100) + 1;
            let encounter = null;
            // Упрощённо берём из дневной корпоративной зоны
            // В идеале нужно использовать полную логику из encounter-generator
            if (roll < 30) {
                encounter = { title: 'Патруль NCPD', description: 'Полицейский патруль проверяет документы.', threat: 'Низкая' };
            } else if (roll < 60) {
                encounter = { title: 'Банда бустеров', description: 'Группа бустеров ищет неприятности.', threat: 'Средняя' };
            } else {
                encounter = { title: 'Кочевники', description: 'Караван кочевников проезжает мимо.', threat: 'Низкая' };
            }
            encounters.push(encounter);
        }
        return encounters;
    }

    static randomName() {
        const first = ['Джек', 'Майк', 'Кира', 'Сара', 'Виктор', 'Елена', 'Маркус', 'Зоя', 'Иван', 'Ли', 'Алекс', 'Джейн', 'Стив', 'Ника', 'Оскар', 'Рико', 'Мия', 'Джей', 'Том', 'Эмма', 'Хуан', 'Ким'];
        const last = ['Смит', 'Джонсон', 'Ли', 'Ким', 'Браун', 'Гарсия', 'Мюллер', 'Дюбуа', 'Иванов', 'Чжан', 'Коэн', 'Судзуки', 'О\'Коннор', 'Дюваль', 'Фернандес', 'Ву'];
        return `${first[Math.floor(Math.random() * first.length)]} ${last[Math.floor(Math.random() * last.length)]}`;
    }

    // ==================== РЕНДЕРИНГ ====================

    static renderToHTML(story) {
        if (!story) {
            return `<div class="tg-empty sw-empty"><div class="tg-empty-icon">${icon('bookOpen', { size: 22 })}</div><div><strong>Ошибка генерации</strong><p>Попробуйте сгенерировать сценарий ещё раз.</p></div></div>`;
        }

        const esc = (value) => this.escapeHtml(String(value ?? ''));
        const contract = story.contract || {};
        const meta = story.meta || {};
        const complexityLabel = { short: 'Короткий', medium: 'Средний', long: 'Длинный' }[meta.complexity] || 'Средний';
        const toneLabel = meta.tone && meta.tone !== 'all' ? meta.tone : 'Любой';
        const generatedAt = meta.generatedAt ? new Date(meta.generatedAt).toLocaleString('ru-RU') : '';
        const diffTone = { easy: 'ok', medium: 'accent', hard: 'warn', deadly: 'danger' }[contract.difficulty] || 'accent';
        const detailIcons = { locations: 'mapPin', clues: 'search', items: 'briefcase' };
        const detailLabels = { locations: 'Место', clues: 'Улика', items: 'Предмет' };
        const storyContext = buildScenarioContext(story);
        const castIndexByKey = new Map(storyContext.cast.map((p, i) => [p.key, i]));
        const cleanBeatText = (text) => String(text ?? '').split(/\n\n(?=(?:👤|📍|🔍|📦|💀)\s)/)[0];

        const callouts = [];
        if (contract.complication) {
            callouts.push(`<div class="sw-callout sw-callout--warn">${icon('zap', { size: 13 })}<div><span>Осложнение</span><p>${esc(contract.complication)}</p></div></div>`);
        }
        if (contract.twist) {
            callouts.push(`<div class="sw-callout sw-callout--info">${icon('refresh', { size: 13 })}<div><span>Поворот</span><p>${esc(contract.twist)}</p></div></div>`);
        }

        const beats = [];
        let step = 0;
        const pushBeat = (kind, label, text, detailsHtml = '', extra = '') => {
            step += 1;
            beats.push(`
                <li class="sw-beat sw-beat--${kind}">
                    <span class="sw-beat-num">${String(step).padStart(2, '0')}</span>
                    <div class="sw-beat-body">
                        <div class="sw-beat-label">${label}</div>
                        <div class="sw-beat-text">${text}</div>
                        ${extra}
                        ${detailsHtml}
                    </div>
                </li>
            `);
        };

        if (story.hook) {
            const example = story.hook.example
                ? `<div class="sw-beat-example">${icon('lightbulb', { size: 12 })} <span><strong>Пример:</strong> ${esc(story.hook.example)}</span></div>`
                : '';
            pushBeat('hook', `${icon('crosshair', { size: 12 })} Крюк · ${esc(story.hook.type)}`, esc(story.hook.text), '', example);
        }

        (story.beats || []).forEach((beat, index) => {
            const d = beat.details || {};
            const parts = [];

            // NPC бита: кнопка открывает генератор с этим персонажем
            const beatNpcs = Array.isArray(d.npcs) ? d.npcs : [];
            if (beatNpcs.length) {
                const items = beatNpcs.map((npc, npcIndex) => {
                    const npcName = npc?.name || 'NPC';
                    const titleText = `${npcName}${npc?.role ? ` (${npc.role})` : ''}`;
                    let castIdx = castIndexByKey.get(`beat-${index}-${npcIndex}`);
                    if (castIdx === undefined && npc) {
                        castIdx = storyContext.cast.findIndex(p => p.name === npc.name && p.role === npc.role);
                    }
                    if (castIdx !== undefined && castIdx >= 0) {
                        return `<button type="button" class="sw-entity-btn" data-open-npc="${castIdx}" title="Создать карточку NPC: ${esc(titleText)}">${icon('user', { size: 11 })} <span class="sw-entity-name">${esc(npcName)}</span> <span class="sw-entity-go">${icon('link', { size: 10 })} NPC</span></button>`;
                    }
                    return `<span class="sw-entity-static">${esc(npcName)}</span>`;
                });
                parts.push(`<span class="sw-detail sw-detail--entities"><em>${icon('user', { size: 11 })} NPC:</em><span class="sw-entity-list">${items.join('')}</span></span>`);
            }

            // Враги бита: показываем состав и кнопку генерации отряда противников
            const beatEnemies = Array.isArray(d.enemies) ? d.enemies : [];
            if (beatEnemies.length) {
                const enemyNames = beatEnemies.map(e => {
                    const threat = String(e?.threat || '').trim();
                    const suffix = threat && threat !== '—' && threat !== '-' ? ` (${threat})` : '';
                    return `${esc(e?.name || 'Противник')}${esc(suffix)}`;
                }).join(', ');
                const combatCount = beatEnemies.filter(e => {
                    const threat = String(e?.threat || '').trim();
                    return threat && threat !== '—' && threat !== '-';
                }).length;
                const enemyBtn = combatCount > 0
                    ? `<button type="button" class="sw-entity-btn sw-entity-btn--enemy" data-open-enemies="${index}" title="Сгенерировать отряд противников из этого бита">${icon('skull', { size: 11 })} <span class="sw-entity-go">${icon('link', { size: 10 })} Создать отряд · ${combatCount}</span></button>`
                    : '';
                parts.push(`<span class="sw-detail sw-detail--entities sw-detail--enemies"><em>${icon('skull', { size: 11 })} Враги:</em><span class="sw-entity-list"><span class="sw-entity-text">${enemyNames}</span>${enemyBtn}</span></span>`);
            }

            Object.keys(detailIcons).forEach(key => {
                const list = d[key];
                if (Array.isArray(list) && list.length) {
                    const names = list.map(item => esc(typeof item === 'string' ? item : item.name)).join(', ');
                    parts.push(`<span class="sw-detail">${icon(detailIcons[key], { size: 11 })} <em>${detailLabels[key]}:</em> ${names}</span>`);
                }
            });
            const detailsHtml = parts.length ? `<div class="sw-details">${parts.join('')}</div>` : '';
            const isCliff = beat.beatType === 'Клиффхэнгер';
            const beatIcon = isCliff ? icon('zap', { size: 12 }) : icon('map', { size: 12 });
            pushBeat(isCliff ? 'cliff' : 'beat', `${beatIcon} Бит ${index + 1} · ${esc(beat.beatType)} (${esc(beat.type)})`, esc(cleanBeatText(beat.text)), detailsHtml);
        });

        if (story.climax) {
            pushBeat('climax', `${icon('explosion', { size: 12 })} Кульминация · ${esc(story.climax.type)}`, esc(story.climax.text));
        }
        if (story.resolution) {
            pushBeat('resolution', `${icon('check', { size: 12 })} Развязка · ${esc(story.resolution.type)}`, esc(story.resolution.text));
        }

        const npcs = story.npcs || {};
        const enemies = Array.isArray(npcs.enemies) ? npcs.enemies : [];
        const allies = Array.isArray(npcs.allies) ? npcs.allies : [];
        let npcsHtml = '';
        if (enemies.length || allies.length) {
            const chipList = (list, cls, keyPrefix, actionLabel) => list.map((n, idx) => {
                const castIdx = castIndexByKey.get(`${keyPrefix}-${idx}`);
                const iconName = cls === 'is-enemy' ? 'skull' : 'user';
                if (castIdx === undefined) {
                    return `<span class="sw-chip ${cls}">${icon(iconName, { size: 11 })} ${esc(n.name)}</span>`;
                }
                return `<button type="button" class="sw-chip ${cls} sw-chip--action" data-open-npc="${castIdx}" title="Создать карточку: ${esc(n.name)}">${icon(iconName, { size: 11 })} ${esc(n.name)} <span class="sw-entity-go">${icon('link', { size: 10 })} ${actionLabel}</span></button>`;
            }).join('');
            const enemyRosterBtn = enemies.length
                ? `<button type="button" class="sw-entity-btn sw-entity-btn--enemy" data-open-enemy-roster title="Сгенерировать отряд противников из состава сценария">${icon('skull', { size: 11 })} <span class="sw-entity-go">${icon('link', { size: 10 })} Создать отряд · ${enemies.length}</span></button>`
                : '';
            npcsHtml = `
                <section class="sw-panel">
                    <h5 class="sw-panel-label">${icon('users', { size: 13 })} NPC сценария</h5>
                    <div class="sw-chip-groups">
                        ${enemies.length ? `<div class="sw-chip-group"><span class="sw-chip-label">Враги</span><div class="sw-chips">${chipList(enemies, 'is-enemy', 'enemy', 'NPC')}${enemyRosterBtn}</div></div>` : ''}
                        ${allies.length ? `<div class="sw-chip-group"><span class="sw-chip-label">Союзники</span><div class="sw-chips">${chipList(allies, 'is-ally', 'ally', 'NPC')}</div></div>` : ''}
                    </div>
                </section>
            `;
        }

        const encounters = Array.isArray(story.encounters) ? story.encounters : [];
        let encountersHtml = '';
        if (encounters.length) {
            const rows = encounters.map(e => `
                <li class="sw-enc-row">
                    <div class="sw-enc-row-head">
                        <strong>${esc(e.title)}</strong>
                        <span class="sw-badge sw-badge--tone">${esc(e.threat)}</span>
                    </div>
                    <p>${esc(e.description)}</p>
                </li>
            `).join('');
            encountersHtml = `
                <section class="sw-panel">
                    <h5 class="sw-panel-label">${icon('dice', { size: 13 })} Случайные встречи</h5>
                    <ul class="sw-enc-list">${rows}</ul>
                </section>
            `;
        }

        const npcCta = renderNpcLinkCta(storyContext);

        return `
            <article class="sw-card sw-story-card" data-tone="${diffTone}">
                <header class="sw-card-head">
                    <div class="sw-card-id">
                        <span class="tg-eyebrow">${icon('bookOpen', { size: 12 })} Бит-чарт · ${esc(complexityLabel)} сценарий</span>
                        <h4 class="sw-title">${esc(story.title || 'Без названия')}</h4>
                        <div class="sw-badges">
                            <span class="sw-badge">${icon('clipboard', { size: 11 })} ${esc(contract.typeLabel || contract.type || 'Контракт')}</span>
                            <span class="sw-badge sw-badge--tone">${icon('target', { size: 11 })} ${esc(contract.difficultyLabel || contract.difficulty || '')}</span>
                            <span class="sw-badge">${icon('mask', { size: 11 })} Тон: ${esc(toneLabel)}</span>
                            <span class="sw-badge">${icon('dollar', { size: 11 })} ${esc(contract.reward)} eb</span>
                            <span class="sw-badge">${icon('activity', { size: 11 })} ${esc(contract.timeLimit || meta.timeLimit || '')}</span>
                        </div>
                    </div>
                    <div class="sw-rank-box">
                        <span class="sw-rank-label">Ранг</span>
                        <strong class="sw-rank-value">${esc(contract.recommendedRank || '—')}</strong>
                        <span class="sw-rank-cap">рекомендуемый</span>
                    </div>
                </header>
                <div class="sw-card-body sw-story-body">
                    ${npcCta}
                    <section class="sw-panel sw-brief">
                        <h5 class="sw-panel-label">${icon('briefcase', { size: 13 })} Брифинг</h5>
                        <dl class="sw-facts">
                            <div class="sw-fact"><dt>Заказчик</dt><dd>${esc(contract.client)}</dd></div>
                            <div class="sw-fact"><dt>Цель</dt><dd>${esc(contract.target)}</dd></div>
                            <div class="sw-fact sw-fact--wide"><dt>Место</dt><dd>${esc(contract.location)}</dd></div>
                        </dl>
                        ${contract.description ? `<p class="sw-text">${esc(contract.description)}</p>` : ''}
                        ${callouts.length ? `<div class="sw-callouts">${callouts.join('')}</div>` : ''}
                    </section>
                    <section class="sw-panel sw-arc">
                        <h5 class="sw-panel-label">${icon('scrollText', { size: 13 })} Сюжетная дуга</h5>
                        <ol class="sw-timeline">${beats.join('')}</ol>
                    </section>
                    ${npcsHtml}
                    ${encountersHtml}
                </div>
                <footer class="sw-card-foot">
                    <span class="sw-footnote">${icon('activity', { size: 11 })} Сгенерировано: ${esc(generatedAt)}</span>
                    <span class="sw-footnote">${icon('target', { size: 11 })} Ранг: ${esc(contract.recommendedRank || '—')}</span>
                </footer>
            </article>
        `;
    }

    static escapeHtml(str) {
        if (!str) return '';
        return str.replace(/[&<>]/g, function(m) {
            if (m === '&') return '&amp;';
            if (m === '<') return '&lt;';
            if (m === '>') return '&gt;';
            return m;
        });
    }
    // modules/story-generator.js
// modules/story-generator.js

static contractToStory(contract) {
    if (!contract) return null;

    // Создаём бит-чарт на основе контракта
    const hook = {
        type: 'Контракт',
        text: `Заказчик ${contract.client} нанимает команду для ${contract.type === 'extraction' ? 'извлечения' : contract.type === 'elimination' ? 'устранения' : contract.type}. Цель: ${contract.target}. Место: ${contract.location}. Награда: ${contract.reward} eb.`,
        example: contract.description || ''
    };

    const developments = [
        { type: 'Подготовка', text: 'Команда собирает информацию о цели и месте, изучает маршруты и систему безопасности.', beatType: 'Развитие' },
        { type: 'Проникновение', text: 'Персонажи проникают на объект или приближаются к цели, избегая обнаружения.', beatType: 'Развитие' },
    ];

    const cliffhanger = contract.complication ? {
        type: 'Осложнение',
        text: contract.complication,
        beatType: 'Клиффхэнгер'
    } : {
        type: 'Столкновение',
        text: 'Персонажи сталкиваются с охраной или неожиданным препятствием на пути к цели.',
        beatType: 'Клиффхэнгер'
    };

    const climax = {
        type: 'Выполнение',
        text: `Команда выполняет задание: ${contract.type === 'extraction' ? 'извлекает' : contract.type === 'elimination' ? 'устраняет' : 'завершает'} ${contract.target}.`,
        beatType: 'Кульминация'
    };

    const resolution = {
        type: contract.twist ? 'Неожиданный поворот' : 'Завершение',
        text: contract.twist || `Команда получает награду ${contract.reward} eb и завершает контракт.`,
        beatType: 'Развязка'
    };

    return {
        title: contract.title || 'Контракт',
        hook,
        beats: [developments[0], cliffhanger, developments[1], climax],
        climax,
        resolution,
        meta: { type: 'контракт', difficulty: contract.difficulty }
    };
}
static toCampaign(story, campaignName = null) {
    if (!story) return null;

    const id = () => Date.now().toString(36) + Math.random().toString(36).substr(2, 4);
    const now = new Date().toISOString();

    const name = campaignName || story.title || 'Сгенерированная кампания';

    // Собираем все биты в массив
    const beats = [
        { type: 'Крюк', data: story.hook },
        ...story.beats.map(b => ({ type: b.beatType || 'Бит', data: b })),
        { type: 'Кульминация', data: story.climax },
        { type: 'Развязка', data: story.resolution }
    ];

    // Преобразуем в сцены
    const scenes = beats.map((beat, index) => {
        const text = beat.data.text || '';
        const example = beat.data.example || '';
        const description = example ? `${text}\n\n💡 Пример: ${example}` : text;
        return {
            id: id(),
            name: `${beat.type} ${index + 1}`,
            description: description,
            status: 'active',
            beatType: beat.type,
            createdAt: now,
            // дополнительные поля – можно расширить
            participants: [],
            location: '',
            netArchitectureId: '',
            encounterTemplate: '',
            prerequisites: [],
            unlocks: [],
            gmNotes: ''
        };
    });

    // Глава
    const chapter = {
        id: id(),
        name: 'Основная цепочка',
        scenes: scenes,
        createdAt: now
    };

    // Арка
    const arc = {
        id: id(),
        name: 'Сгенерированная арка',
        chapters: [chapter],
        createdAt: now
    };

    // Кампания
    const campaign = {
        id: id(),
        name: name,
        description: `Сгенерировано из бит-чарта ${now}`,
        arcs: [arc],
        status: 'active',
        createdAt: now
    };

    return campaign;
}
}