// modules/story-generator.js
// Публичная обёртка над StoryDirector: генерация связного сценария и его рендер.
import { StoryDirector } from './gm/story-director.js';
import {
    buildScenarioContext,
    renderNpcLinkCta
} from './gm/npc-link.js';
import { icon } from './ui/icons.js';

export class StoryGenerator {
    /**
     * Генерирует полноценную историю в формате бит-чарта.
     * @param {Object} params
     * @param {string} params.type - тип контракта (extraction, elimination, ...) или 'random'/'all'
     * @param {string} params.difficulty - сложность (easy, medium, hard, deadly)
     * @param {string} params.tone - тон (all, нуар, кибер-экшн, хоррор, корпоративная драма)
     * @param {string} params.complexity - сложность структуры (short, medium, long)
     * @param {number} params.playerCount - количество игроков
     * @param {string} params.zone - зона (corporate, moderate, combat, hot)
     * @param {string} params.time - время суток (day, evening, night)
     * @param {boolean} params.includeTwist - добавить неожиданный поворот
     */
    static generate(params = {}) {
        const type = !params.type || params.type === 'all' ? 'random' : params.type;
        return StoryDirector.generate({ ...params, type });
    }

    static randomType() {
        return StoryDirector.randomType();
    }

    static getBeatCount(complexity) {
        return StoryDirector.getBeatCount(complexity);
    }

    static pickRandom(arr) {
        if (!Array.isArray(arr) || !arr.length) return null;
        return arr[Math.floor(Math.random() * arr.length)];
    }

    static randomName() {
        // Оставлено для обратной совместимости; имена подбирает StoryDirector.
        return StoryDirector.generate({ complexity: 'short' })?.npcs?.allies?.[0]?.name || 'Персонаж';
    }

    static generateFullAdventure(params = {}) {
        return this.generate(params);
    }

    // ==================== СЕРИАЛИЗАЦИЯ ====================

    static toJSON(story) {
        if (!story) return null;
        return {
            version: '1.0',
            generatedAt: new Date().toISOString(),
            title: story.title,
            operationName: story.operationName || story.meta?.operationName || null,
            meta: story.meta,
            theme: story.theme || story.meta?.theme || null,
            antagonist: story.antagonist || null,
            contract: story.contract || null,
            hook: {
                type: story.hook?.type,
                text: story.hook?.text,
                example: story.hook?.example || null
            },
            beats: (story.beats || []).map(beat => ({
                type: beat.type,
                beatType: beat.beatType,
                text: beat.text,
                twist: beat.twist || null,
                details: beat.details || null
            })),
            climax: {
                type: story.climax?.type,
                text: story.climax?.text
            },
            resolution: {
                type: story.resolution?.type,
                text: story.resolution?.text
            },
            npcs: story.npcs || null,
            encounters: story.encounters || []
        };
    }

    static contractToStory(contract) {
        if (!contract) return null;

        const hook = {
            type: 'Контракт',
            text: `Заказчик ${contract.client} нанимает команду для ${contract.type === 'extraction' ? 'извлечения' : contract.type === 'elimination' ? 'устранения' : contract.type}. Цель: ${contract.target}. Место: ${contract.location}. Награда: ${contract.reward} eb.`,
            example: contract.description || ''
        };

        const developments = [
            { type: 'Подготовка', text: 'Команда собирает информацию о цели и месте, изучает маршруты и систему безопасности.', beatType: 'Развитие' },
            { type: 'Проникновение', text: 'Персонажи проникают на объект или приближаются к цели, избегая обнаружения.', beatType: 'Развитие' }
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
            contract,
            hook,
            beats: [developments[0], cliffhanger, developments[1], climax],
            climax,
            resolution,
            meta: { type: 'контракт', difficulty: contract.difficulty }
        };
    }

    static toCampaign(story, campaignName = null) {
        if (!story) return null;

        const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const now = new Date().toISOString();
        const name = campaignName || story.title || 'Сгенерированная кампания';

        const beats = [
            { type: 'Крюк', data: story.hook || {} },
            ...(story.beats || []).map(b => ({ type: b.beatType || 'Бит', data: b })),
            { type: 'Кульминация', data: story.climax || {} },
            { type: 'Развязка', data: story.resolution || {} }
        ];

        const scenes = beats.map((beat, index) => {
            const text = beat.data.text || '';
            const example = beat.data.example || '';
            const description = example ? `${text}\n\n💡 Пример: ${example}` : text;
            return {
                id: id(),
                name: `${beat.type} ${index + 1}`,
                description,
                status: 'active',
                beatType: beat.type,
                createdAt: now,
                participants: [],
                location: '',
                netArchitectureId: '',
                encounterTemplate: '',
                prerequisites: [],
                unlocks: [],
                gmNotes: ''
            };
        });

        const chapter = { id: id(), name: 'Основная цепочка', scenes, createdAt: now };
        const arc = { id: id(), name: 'Сгенерированная арка', chapters: [chapter], createdAt: now };

        return {
            id: id(),
            name,
            description: `Сгенерировано из бит-чарта ${now}`,
            arcs: [arc],
            status: 'active',
            createdAt: now
        };
    }

    // ==================== РЕНДЕРИНГ ====================

    static renderToHTML(story) {
        if (!story) {
            return `<div class="tg-empty sw-empty"><div class="tg-empty-icon">${icon('bookOpen', { size: 22 })}</div><div><strong>Ошибка генерации</strong><p>Попробуйте сгенерировать сценарий ещё раз.</p></div></div>`;
        }

        const esc = (value) => this.escapeHtml(String(value ?? ''));
        const contract = story.contract || {};
        const meta = story.meta || {};
        const antagonist = story.antagonist || null;
        const complexityLabel = { short: 'Короткий', medium: 'Средний', long: 'Длинный' }[meta.complexity] || 'Средний';
        const toneLabel = meta.tone && meta.tone !== 'all' ? meta.tone : 'Любой';
        const generatedAt = meta.generatedAt ? new Date(meta.generatedAt).toLocaleString('ru-RU') : '';
        const diffTone = { easy: 'ok', medium: 'accent', hard: 'warn', deadly: 'danger' }[contract.difficulty] || 'accent';
        const detailIcons = { locations: 'mapPin', clues: 'search', items: 'briefcase' };
        const detailLabels = { locations: 'Место', clues: 'Улика', items: 'Предмет' };
        const storyContext = buildScenarioContext(story);
        const castIndexByKey = new Map((storyContext?.cast || []).map((p, i) => [p.key, i]));
        const cleanBeatText = (text) => String(text ?? '')
            .split(/\n\n(?=(?:👤|📍|🔍|📦|💀)\s)/)[0]
            .replace(/\n\n🔄 НЕОЖИДАННЫЙ ПОВОРОТ:[\s\S]*$/, '');
        const enemyDisplayName = (enemy) => enemy?.name || enemy?.role || 'Противник';

        const callouts = [];
        if (antagonist) {
            const antagonistText = [
                `${antagonist.role || 'Антагонист'}${antagonist.name ? ` — ${antagonist.name}` : ''}.`,
                antagonist.description || '',
                antagonist.motivation ? `Мотивация: ${antagonist.motivation}` : ''
            ].filter(Boolean).join(' ');
            callouts.push(`<div class="sw-callout sw-callout--danger">${icon('skull', { size: 13 })}<div><span>Антагонист</span><p>${esc(antagonistText)}</p></div></div>`);
        }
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

        const renderDetails = (d, index) => {
            const parts = [];

            const beatNpcs = Array.isArray(d.npcs) ? d.npcs : [];
            if (beatNpcs.length) {
                const items = beatNpcs.map((npc, npcIndex) => {
                    const npcName = npc?.name || 'NPC';
                    const titleText = `${npcName}${npc?.role ? ` (${npc.role})` : ''}`;
                    let castIdx = index !== null ? castIndexByKey.get(`beat-${index}-${npcIndex}`) : undefined;
                    if (castIdx === undefined && npc) {
                        castIdx = (storyContext?.cast || []).findIndex(p => p.name === npc.name && p.role === npc.role);
                    }
                    if (castIdx !== undefined && castIdx >= 0) {
                        return `<button type="button" class="sw-entity-btn" data-open-npc="${castIdx}" title="Создать карточку NPC: ${esc(titleText)}">${icon('user', { size: 11 })} <span class="sw-entity-name">${esc(npcName)}</span> <span class="sw-entity-go">${icon('link', { size: 10 })} NPC</span></button>`;
                    }
                    return `<span class="sw-entity-static">${esc(npcName)}</span>`;
                });
                parts.push(`<span class="sw-detail sw-detail--entities"><em>${icon('user', { size: 11 })} NPC:</em><span class="sw-entity-list">${items.join('')}</span></span>`);
            }

            const beatEnemies = Array.isArray(d.enemies) ? d.enemies : [];
            if (beatEnemies.length) {
                const enemyNames = beatEnemies.map(e => {
                    const threat = String(e?.threat || '').trim();
                    const suffix = threat && threat !== '—' && threat !== '-' ? ` (${threat})` : '';
                    return `${esc(enemyDisplayName(e))}${esc(suffix)}`;
                }).join(', ');
                const combatCount = beatEnemies.filter(e => {
                    const threat = String(e?.threat || '').trim();
                    return threat && threat !== '—' && threat !== '-';
                }).length;
                let enemyBtn = '';
                if (combatCount > 0) {
                    if (index !== null) {
                        enemyBtn = `<button type="button" class="sw-entity-btn sw-entity-btn--enemy" data-open-enemies="${index}" title="Сгенерировать отряд противников из этого бита">${icon('skull', { size: 11 })} <span class="sw-entity-go">${icon('link', { size: 10 })} Создать отряд · ${combatCount}</span></button>`;
                    } else {
                        enemyBtn = `<span class="sw-entity-btn sw-entity-btn--enemy">${icon('skull', { size: 11 })} <span class="sw-entity-go">Противников: ${combatCount}</span></span>`;
                    }
                }
                parts.push(`<span class="sw-detail sw-detail--entities sw-detail--enemies"><em>${icon('skull', { size: 11 })} Враги:</em><span class="sw-entity-list"><span class="sw-entity-text">${enemyNames}</span>${enemyBtn}</span></span>`);
            }

            Object.keys(detailIcons).forEach(key => {
                const list = d[key];
                if (Array.isArray(list) && list.length) {
                    const names = list.map(item => esc(typeof item === 'string' ? item : item.name)).join(', ');
                    parts.push(`<span class="sw-detail">${icon(detailIcons[key], { size: 11 })} <em>${detailLabels[key]}:</em> ${names}</span>`);
                }
            });
            return parts.length ? `<div class="sw-details">${parts.join('')}</div>` : '';
        };

        if (story.hook) {
            const example = story.hook.example
                ? `<div class="sw-beat-example">${icon('lightbulb', { size: 12 })} <span><strong>Пример:</strong> ${esc(story.hook.example)}</span></div>`
                : '';
            pushBeat('hook', `${icon('crosshair', { size: 12 })} Крюк · ${esc(story.hook.type)}`, esc(story.hook.text), '', example);
        }

        (story.beats || []).forEach((beat, index) => {
            const detailsHtml = renderDetails(beat.details || {}, index);
            const isCliff = beat.beatType === 'Клиффхэнгер';
            const beatIcon = isCliff ? icon('zap', { size: 12 }) : icon('map', { size: 12 });
            const twistHtml = beat.twist
                ? `<div class="sw-callout sw-callout--info">${icon('refresh', { size: 13 })}<div><span>Неожиданный поворот</span><p>${esc(beat.twist)}</p></div></div>`
                : '';
            pushBeat(
                isCliff ? 'cliff' : 'beat',
                `${beatIcon} Бит ${index + 1} · ${esc(beat.beatType)} (${esc(beat.type)})`,
                esc(cleanBeatText(beat.text)),
                detailsHtml,
                twistHtml
            );
        });

        if (story.climax) {
            const climaxDetails = renderDetails(story.climax.details || {}, null);
            pushBeat('climax', `${icon('explosion', { size: 12 })} Кульминация · ${esc(story.climax.type)}`, esc(story.climax.text), climaxDetails);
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
                const label = n.name || n.role || n.roles?.[0] || 'Персонаж';
                if (castIdx === undefined) {
                    return `<span class="sw-chip ${cls}">${icon(iconName, { size: 11 })} ${esc(label)}</span>`;
                }
                return `<button type="button" class="sw-chip ${cls} sw-chip--action" data-open-npc="${castIdx}" title="Создать карточку: ${esc(label)}">${icon(iconName, { size: 11 })} ${esc(label)} <span class="sw-entity-go">${icon('link', { size: 10 })} ${actionLabel}</span></button>`;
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

        const npcCta = storyContext ? renderNpcLinkCta(storyContext) : '';

        return `
            <article class="sw-card sw-story-card" data-tone="${diffTone}">
                <header class="sw-card-head">
                    <div class="sw-card-id">
                        <span class="tg-eyebrow">${icon('bookOpen', { size: 12 })} Бит-чарт · ${esc(complexityLabel)} сценарий</span>
                        <h4 class="sw-title">${esc(story.title || 'Без названия')}</h4>
                        <div class="sw-badges">
                            ${story.operationName ? `<span class="sw-badge">${icon('crosshair', { size: 11 })} Операция «${esc(story.operationName)}»</span>` : ''}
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
        return String(str).replace(/[&<>"]/g, function(m) {
            if (m === '&') return '&amp;';
            if (m === '<') return '&lt;';
            if (m === '>') return '&gt;';
            if (m === '"') return '&quot;';
            return m;
        });
    }
}
