// modules/gm/mook-generator.js
import { NPC_TEMPLATES } from '../../data/npc-templates.js';
import { icon } from '../ui/icons.js';
import {
    STAT_ORDER, STAT_LABELS, escapeHtml, pickRandom, randomPerson, generateMachineName,
    getThreatMeta
} from './npc-rules.js';
import { renderWeapons as renderWeaponList, renderSkills as renderSkillList, bindWeaponRolls } from './npc-card-parts.js';
import {
    toSnapshot, addToLibrary, saveEnemyRoster, loadEnemyRoster, enemyFromSnapshot,
    buildStatblock, buildRosterStatblock, copyStatblockWithFeedback,
    printEntitiesWithFallback
} from './npc-library.js';
import { normalizeTemplateKey, getSourceReturn, returnToSource } from './npc-link.js';
import { generateEnemyDescription } from './npc-descriptions.js';

const DIFFICULTY_LABELS = {
    easy: 'Лёгкая',
    normal: 'Средняя',
    hard: 'Тяжёлая',
    deadly: 'Смертельная',
    legendary: 'Легендарная'
};

function flashButton(btn, text) {
    if (!btn) return;
    const original = btn.innerHTML;
    btn.textContent = text;
    btn.disabled = true;
    setTimeout(() => {
        btn.innerHTML = original;
        btn.disabled = false;
    }, 1200);
}

export class MookGenerator {
    static enemies = [];
    static activeContext = null;

    /** Восстанавливает отряд противников после перезагрузки/смены вкладки. */
    static restore() {
        this.activeContext = null;
        const roster = loadEnemyRoster();
        if (!roster || !roster.enemies.length) return;
        this.enemies = roster.enemies;
        this.lastConfig = roster.config || {};
        this.render();
    }

    /** Загружает сохранённую карточку противника из библиотеки. */
    static loadSnapshot(snapshot) {
        const enemy = enemyFromSnapshot(snapshot);
        if (!enemy) return;
        this.activeContext = null;
        this.enemies = [enemy];
        this.lastConfig = {};
        this.persist();
        this.render();
    }

    /** Открывает генератор с отрядом противников из сценария/бита. */
    static openContext(context, options = {}) {
        if (!context || !Array.isArray(context.enemies) || context.enemies.length === 0) return;
        this.activeContext = { ...context, collapsed: false };
        this.generateLinked();
    }

    /** Собирает карточки противников по ролям из активного контекста. */
    static generateLinked() {
        const ctx = this.activeContext;
        if (!ctx || !Array.isArray(ctx.enemies) || ctx.enemies.length === 0) {
            this.generate();
            return;
        }
        const templates = this.getEnemyTemplates();
        const source = {
            kind: ctx.kind,
            kindLabel: ctx.kindLabel,
            title: ctx.title,
            summary: ctx.summary || ''
        };
        this.enemies = ctx.enemies.map((item, index) => {
            const typeKey = normalizeTemplateKey(item.template, 'mook');
            const template = templates[typeKey] || templates.mook;
            const enemy = this.createEnemy(template, typeKey);
            enemy.id = `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
            if (item.name) enemy.name = item.name;
            if (item.role) enemy.role = item.role;
            if (item.description) enemy.description = item.description;
            if (typeKey !== 'adam_smasher') {
                const generatedDescription = generateEnemyDescription({
                    name: enemy.name,
                    role: enemy.role,
                    template: typeKey,
                    sourceDescription: item.description || '',
                    gender: enemy.gender || ''
                });
                if (generatedDescription) enemy.description = generatedDescription;
            }
            if (item.tierLabel) enemy.tierLabel = item.tierLabel;
            enemy.source = { ...source };
            return enemy;
        });
        this.lastConfig = { linked: true, source };
        this.persist();
        this.render();
    }

    static persist() {
        saveEnemyRoster(this.enemies, this.lastConfig || {});
    }

    static getEnemyTemplates() {
        return NPC_TEMPLATES;
    }

    static getEnemyByType(type, templates) {
        const template = templates[type];
        if (!template) {
            console.warn(`Тип ${type} не найден, использую mook`);
            return templates.mook;
        }
        return template;
    }

    static createEnemy(template, typeKey) {
        const role = pickRandom(template.roles, template.name);
        const isMachine = !!template.machine;
        const person = (!template.unique && !isMachine)
            ? randomPerson({ nicknameChance: typeKey === 'mook' ? 0.35 : 0.2 })
            : null;
        const name = template.unique
            ? template.name
            : (isMachine ? generateMachineName(typeKey) : person.name);
        const description = (template.unique || isMachine)
            ? template.description
            : generateEnemyDescription({
                name,
                role,
                template: typeKey,
                gender: person?.gender || ''
            });
        return {
            id: Date.now() + Math.random(),
            name,
            role,
            type: typeKey,
            gender: person?.gender || '',
            threat: template.threat,
            stats: { ...template.stats },
            skills: { ...template.skills },
            skillRanks: { ...template.skillRanks },
            derived: { ...template.derived },
            armor: { ...template.armor },
            weapons: template.weapons.map(w => ({ ...w })),
            gear: [...template.gear],
            cyberware: [...template.cyberware],
            description,
            currentHp: template.derived.hp,
            currentArmor: { head: template.armor.head, body: template.armor.body },
        };
    }

    static normalizeType(type) {
        const synonyms = { grunt: 'mook', elite: 'lieutenant', miniboss: 'miniboss' };
        return synonyms[type] || type;
    }

    static randomRunSeed() {
        return Math.floor(Math.random() * 100) + 1;
    }

    static generate() {
        this.activeContext = null;
        const playerCountRaw = parseInt(document.getElementById('playerCount')?.value, 10);
        const playerCount = Math.min(20, Math.max(1, Number.isFinite(playerCountRaw) ? playerCountRaw : 4));
        const difficulty = document.getElementById('encounterDifficulty')?.value || 'normal';
        let selectedType = document.getElementById('enemyTypeFilter')?.value || 'all';
        const templates = this.getEnemyTemplates();

        if (selectedType !== 'all') selectedType = this.normalizeType(selectedType);

        const enemies = [];
        const createByType = (typeKey) => {
            const template = this.getEnemyByType(typeKey, templates);
            return this.createEnemy(template, typeKey);
        };

        const useSpecificType = (selectedType !== 'all' && templates[selectedType]);

        // ========== 1. Выбран конкретный тип врага ==========
        if (useSpecificType) {
            let count = 1;
            if (selectedType === 'mook') count = playerCount;
            else if (selectedType === 'lieutenant') count = Math.max(1, Math.floor(playerCount / 2));
            else if (selectedType === 'miniboss') count = Math.max(1, Math.floor(playerCount / 3));
            else if (selectedType === 'boss') count = 1;
            else if (selectedType === 'adam_smasher') count = 1;
            else count = Math.ceil(playerCount / 2);
            for (let i = 0; i < count; i++) enemies.push(createByType(selectedType));
        }
        // ========== 2. Стандартная генерация (Тип: Авто) ==========
        else {
            if (difficulty === 'easy') {
                for (let i = 0; i < playerCount; i++) enemies.push(createByType('mook'));
            }
            else if (difficulty === 'normal') {
                const lieutenantCount = Math.floor(playerCount / 2);
                for (let i = 0; i < lieutenantCount; i++) enemies.push(createByType('lieutenant'));
                for (let i = 0; i < playerCount; i++) enemies.push(createByType('mook'));
            }
            else if (difficulty === 'hard') {
                enemies.push(createByType('miniboss'));
                const lieutenantCount = Math.max(1, Math.floor(playerCount / 2));
                for (let i = 0; i < lieutenantCount; i++) enemies.push(createByType('lieutenant'));
            }
            else if (difficulty === 'deadly') {
                enemies.push(createByType('boss'));
                const lieutenantCount = Math.floor(playerCount / 2) + 1;
                for (let i = 0; i < lieutenantCount; i++) enemies.push(createByType('lieutenant'));
            }
            else if (difficulty === 'legendary') {
                enemies.push(createByType('adam_smasher'));
            }
            else {
                for (let i = 0; i < playerCount; i++) enemies.push(createByType('mook'));
            }
        }

        this.enemies = enemies;
        this.lastConfig = { playerCount, difficulty, selectedType };
        this.persist();
        this.render();
    }

    static renderStats(stats) {
        return STAT_ORDER
            .filter(key => key in stats)
            .map(key => {
                const meta = STAT_LABELS[key] || { ru: key, full: key };
                return `<span class="tg-stat" data-stat="${key}" title="${escapeHtml(meta.full)}">
                    <small>${escapeHtml(meta.ru)}</small><strong>${stats[key]}</strong>
                </span>`;
            })
            .join('');
    }

    static renderSkills(entity) {
        return renderSkillList(entity);
    }

    static renderWeapons(entity) {
        return renderWeaponList(entity);
    }

    static renderCard(e, idx) {
        const threat = getThreatMeta(e.threat);
        const hpPercent = Math.max(0, Math.min(100, (e.currentHp / e.derived.hp) * 100));
        const severePercent = Math.max(0, Math.min(100, (e.derived.severe / e.derived.hp) * 100));
        return `
            <article class="mook-card tg-card npc-card" data-idx="${idx}" data-threat="${escapeHtml(threat.slug)}">
                <header class="tg-card-head">
                    <div class="tg-card-id">
                        <span class="tg-eyebrow">${escapeHtml(threat.ru)} · ${escapeHtml(e.role)}</span>
                        <h4 class="mook-name npc-name tg-name">${escapeHtml(e.name)}</h4>
                        <div class="tg-badges">
                            <span class="mook-type npc-threat tg-badge tg-badge--threat">${escapeHtml(threat.label)}</span>
                            <span class="tg-badge">${escapeHtml(e.role)}</span>
                            ${e.source?.title ? `<span class="npc-source tg-badge npc-source-badge" title="${escapeHtml([e.source.kindLabel, e.source.title, e.source.summary].filter(Boolean).join(' · '))}">${icon('link', { size: 11 })} ${escapeHtml(e.source.kindLabel || 'Источник')}: ${escapeHtml(e.source.title)}</span>` : ''}
                        </div>
                    </div>
                    <div class="tg-hp-box">
                        <span class="tg-label">ПЗ</span>
                        <div class="tg-hp-row">
                            <input type="number" class="mook-hp tg-input" value="${e.currentHp}" min="0" max="${e.derived.hp}" step="1" aria-label="Текущие ПЗ">
                            <span class="tg-hp-max">/ ${e.derived.hp}</span>
                        </div>
                    </div>
                </header>

                <div class="hp-progress-container tg-hpbar" title="Тяжёлое ранение при ПЗ ≤ ${e.derived.severe}">
                    <div class="hp-progress-fill tg-hpfill" style="width: ${hpPercent}%;"></div>
                    <span class="tg-hpbar-mark" style="left: ${severePercent}%;"></span>
                </div>

                <div class="tg-vitals-row armor-info">
                    <label class="armor-badge tg-vital">
                        <span>${icon('shield', { size: 13 })} Голова</span>
                        <span class="tg-vital-input"><input type="number" class="mook-armor-head tg-input" value="${e.currentArmor.head}" min="0" step="1"> <small>ОС</small></span>
                    </label>
                    <label class="armor-badge tg-vital">
                        <span>${icon('shield', { size: 13 })} Тело</span>
                        <span class="tg-vital-input"><input type="number" class="mook-armor-body tg-input" value="${e.currentArmor.body}" min="0" step="1"> <small>ОС</small></span>
                    </label>
                    <div class="tg-vital tg-vital--static" title="Тяжёлое ранение наступает при ПЗ ≤ ${e.derived.severe} (половина максимума, вверх). Штраф −2 ко всем действиям."><span>Тяжёлое</span><strong>≤ ${e.derived.severe}</strong></div>
                    <div class="tg-vital tg-vital--static tg-vital--save" title="Спасбросок от смерти при смертельном ранении: 1d10 меньше ТЕЛО (${e.stats.BODY}); выпадение 10 — авто-провал."><span>Спасбросок</span><strong>d10 &lt; ${e.derived.deathSave}</strong></div>
                    <div class="tg-vital tg-vital--static" title="Инициатива: 1d10 + РЕФ (${e.stats.REF})."><span>Инициатива</span><strong>+${e.derived.initiative}</strong></div>
                </div>

                <div class="tg-section">
                    <div class="tg-section-title">Характеристики</div>
                    <div class="stats-grid-compact tg-stats">${this.renderStats(e.stats)}</div>
                </div>

                <div class="tg-section tg-section--weapons">
                    <div class="tg-section-head">
                        <div class="tg-section-title">Оружие</div>
                        <span class="tg-section-hint" title="В Cyberpunk RED бросок атаки = 1d10 + характеристика + ранг навыка владения оружием.">атака = 1d10 + характеристика + ранг навыка</span>
                    </div>
                    <div class="tg-weapon-list">${this.renderWeapons(e)}</div>
                </div>

                <details class="tg-details">
                    <summary>Навыки (базы: характеристика + ранг)</summary>
                    <div class="skills-list-compact tg-skills">${this.renderSkills(e)}</div>
                </details>

                <details class="tg-details">
                    <summary>Снаряжение и импланты</summary>
                    <div class="tg-gear-list">
                        <div class="tg-gear-line"><span class="tg-gear-key">${icon('briefcase', { size: 13 })} Снаряжение</span><span>${e.gear.length ? e.gear.map(escapeHtml).join(', ') : '—'}</span></div>
                        <div class="tg-gear-line"><span class="tg-gear-key">${icon('cpu', { size: 13 })} Импланты</span><span>${e.cyberware.length ? e.cyberware.map(escapeHtml).join(', ') : '—'}</span></div>
                    </div>
                </details>

                <p class="npc-description tg-desc">${escapeHtml(e.description)}</p>

                <footer class="mook-controls tg-card-foot">
                    <button class="mook-save-btn tg-btn" data-idx="${idx}" type="button" title="Сохранить карточку в библиотеку Мастера">${icon('save', { size: 13 })} Сохранить</button>
                    <button class="mook-copy-btn tg-btn" data-idx="${idx}" type="button" title="Скопировать статблок в буфер обмена">${icon('clipboardList', { size: 13 })} Статблок</button>
                    <button class="remove-mook-btn tg-btn tg-btn--danger" data-idx="${idx}" type="button">${icon('trash', { size: 13 })} Удалить</button>
                </footer>
            </article>
        `;
    }

    static render() {
        const container = document.getElementById('mookResult');
        if (!container) {
            console.error('Контейнер mookResult не найден');
            return;
        }
        if (!this.enemies || this.enemies.length === 0) {
            container.innerHTML = `
                <div class="tg-empty">
                    <div class="tg-empty-icon">${icon('skull', { size: 22 })}</div>
                    <div>
                        <strong>Врагов пока нет</strong>
                        <p>У Меня нет врагов, но я всегда могу их <strong>создать</strong>.</p>
                    </div>
                </div>`;
            return;
        }

        const config = this.lastConfig || {};
        const diffLabel = DIFFICULTY_LABELS[config.difficulty] || '';
        const collapsed = !!this.activeContext?.collapsed;
        const ctx = this.activeContext && !collapsed ? this.activeContext : null;
        const linkedSource = this.activeContext || (config.linked && config.source ? config.source : null);
        const backLabel = this.activeContext ? getSourceReturn(this.activeContext.kind).label : '';
        const sourceNote = linkedSource?.title
            ? ` · ${escapeHtml(linkedSource.kindLabel || 'Источник')}: ${escapeHtml(linkedSource.title)}`
            : '';
        const linkedPanel = ctx ? `
            <section class="npc-link-bar npc-link-bar--enemies" data-enemy-link aria-label="Противники из источника">
                <div class="npc-link-head">
                    <div class="npc-link-info">
                        <span class="tg-eyebrow">${icon(ctx.icon || 'skull', { size: 12 })} Подборка противников · ${escapeHtml(ctx.kindLabel || 'Источник')}</span>
                        <strong class="npc-link-title">${escapeHtml(ctx.title || '')}</strong>
                        ${ctx.summary ? `<span class="npc-link-summary">${escapeHtml(ctx.summary)}</span>` : ''}
                    </div>
                    <div class="npc-link-actions">
                        <button type="button" class="gm-lib-btn npc-link-back" data-enemy-link-back title="Вернуться к источнику, из которого открыт отряд">${icon('chevronLeft', { size: 12 })} ${escapeHtml(backLabel)}</button>
                        <button type="button" class="gm-lib-btn npc-link-close" data-enemy-link-close title="Свернуть подборку — карточки и привязка к источнику останутся">${icon('x', { size: 12 })} Свернуть</button>
                    </div>
                </div>
                <p class="npc-link-help">${icon('info', { size: 12 })} <span>Противники уже подобраны под роли и уровни угрозы из источника. <strong>«Другие имена»</strong> перегенерируют имена, сохранив роли и привязку. Карточки можно править, сохранять в библиотеку и печатать как обычно.</span></p>
            </section>` : '';
        const linkedRosterActions = this.activeContext ? `
                    <button type="button" class="tg-roster-btn tg-roster-btn--back" data-enemy-link-back title="Вернуться к источнику, из которого открыт отряд">${icon('chevronLeft', { size: 12 })} ${escapeHtml(backLabel)}</button>
                    ${collapsed ? `<button type="button" class="tg-roster-btn" data-enemy-link-reopen title="Показать подборку противников из источника">${icon('link', { size: 12 })} Показать подборку</button>` : ''}
                    <button type="button" class="tg-roster-btn tg-roster-btn--accent" data-roster-reroll title="Перегенерировать имена, сохранив роли и привязку к источнику">${icon('dice', { size: 12 })} Другие имена</button>` : '';
        const rosterBar = `
            <div class="tg-roster-bar">
                <span class="tg-eyebrow">${icon('skull', { size: 12 })} Состав отряда</span>
                <strong>${this.enemies.length}</strong>
                <span class="tg-muted">${diffLabel ? `сложность: ${escapeHtml(diffLabel)}` : ''}${config.playerCount ? ` · игроков: ${config.playerCount}` : ''}${sourceNote}</span>
                <div class="tg-roster-actions">
                    ${linkedRosterActions}
                    <button type="button" class="tg-roster-btn" data-roster-save title="Сохранить всех противников в библиотеку">${icon('save', { size: 12 })} Сохранить отряд</button>
                    <button type="button" class="tg-roster-btn" data-roster-copy title="Скопировать статблоки всего отряда">${icon('clipboardList', { size: 12 })} Статблок отряда</button>
                    <button type="button" class="tg-roster-btn" data-roster-print title="Распечатать карточки отряда">${icon('fileText', { size: 12 })} Печать</button>
                    <button type="button" class="tg-roster-btn tg-roster-btn--danger" data-roster-clear title="Очистить отряд">${icon('trash', { size: 12 })} Очистить</button>
                </div>
            </div>`;

        const cards = this.enemies.map((e, idx) => this.renderCard(e, idx)).join('');
        container.innerHTML = linkedPanel + rosterBar + `<div class="mook-grid tg-grid">${cards}</div>`;

        // Кнопки «Бросок» у оружия (1d10 + база навыка)
        this.enemies.forEach((enemy, idx) => {
            const card = container.querySelector(`.mook-card[data-idx="${idx}"]`);
            if (card) bindWeaponRolls(card, enemy);
        });

        // Действия с отрядом: сохранить, скопировать, распечатать, очистить
        container.querySelector('[data-roster-save]')?.addEventListener('click', (e) => {
            this.enemies.forEach(enemy => addToLibrary(toSnapshot(enemy, 'enemy')));
            flashButton(e.currentTarget, 'Отряд сохранён');
        });
        container.querySelector('[data-roster-copy]')?.addEventListener('click', async () => {
            await copyStatblockWithFeedback(buildRosterStatblock(this.enemies));
        });
        container.querySelector('[data-roster-print]')?.addEventListener('click', async () => {
            await printEntitiesWithFallback(this.enemies.map(enemy => toSnapshot(enemy, 'enemy')));
        });
        container.querySelector('[data-roster-clear]')?.addEventListener('click', () => {
            this.enemies = [];
            this.lastConfig = {};
            this.activeContext = null;
            this.persist();
            this.render();
        });
        container.querySelector('[data-roster-reroll]')?.addEventListener('click', () => {
            if (this.activeContext) this.generateLinked();
        });
        container.querySelectorAll('[data-enemy-link-back]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (this.activeContext) returnToSource(this.activeContext.kind);
            });
        });
        container.querySelector('[data-enemy-link-close]')?.addEventListener('click', () => {
            if (!this.activeContext) return;
            this.activeContext.collapsed = true;
            this.render();
        });
        container.querySelector('[data-enemy-link-reopen]')?.addEventListener('click', () => {
            if (!this.activeContext) return;
            this.activeContext.collapsed = false;
            this.render();
        });

        // Обработчики для редактирования ПЗ и ОС
        container.querySelectorAll('.mook-hp').forEach(input => {
            input.addEventListener('change', (e) => {
                const card = input.closest('.mook-card');
                const idx = parseInt(card?.dataset.idx, 10);
                const enemy = this.enemies[idx];
                if (!enemy) return;
                let newHp = parseInt(e.target.value, 10);
                if (isNaN(newHp)) newHp = 0;
                newHp = Math.max(0, Math.min(enemy.derived.hp, newHp));
                enemy.currentHp = newHp;
                e.target.value = newHp;
                const fill = card.querySelector('.hp-progress-fill');
                if (fill) fill.style.width = `${(newHp / enemy.derived.hp) * 100}%`;
                card.classList.toggle('is-severe', newHp <= enemy.derived.severe);
                this.persist();
            });
        });
        container.querySelectorAll('.mook-armor-head').forEach(input => {
            input.addEventListener('change', (e) => {
                const idx = parseInt(input.closest('.mook-card')?.dataset.idx, 10);
                const enemy = this.enemies[idx];
                if (!enemy) return;
                const value = parseInt(e.target.value, 10);
                enemy.currentArmor.head = Number.isFinite(value) ? Math.max(0, value) : 0;
                e.target.value = enemy.currentArmor.head;
                this.persist();
            });
        });
        container.querySelectorAll('.mook-armor-body').forEach(input => {
            input.addEventListener('change', (e) => {
                const idx = parseInt(input.closest('.mook-card')?.dataset.idx, 10);
                const enemy = this.enemies[idx];
                if (!enemy) return;
                const value = parseInt(e.target.value, 10);
                enemy.currentArmor.body = Number.isFinite(value) ? Math.max(0, value) : 0;
                e.target.value = enemy.currentArmor.body;
                this.persist();
            });
        });
        container.querySelectorAll('.mook-save-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                const enemy = this.enemies[idx];
                if (!enemy) return;
                addToLibrary(toSnapshot(enemy, 'enemy'));
                flashButton(btn, 'Сохранено');
            });
        });
        container.querySelectorAll('.mook-copy-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const idx = parseInt(btn.dataset.idx, 10);
                const enemy = this.enemies[idx];
                if (!enemy) return;
                await copyStatblockWithFeedback(buildStatblock(toSnapshot(enemy, 'enemy')));
            });
        });
        container.querySelectorAll('.remove-mook-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                if (!Number.isFinite(idx)) return;
                this.enemies.splice(idx, 1);
                if (this.enemies.length === 0) {
                    this.activeContext = null;
                    this.lastConfig = {};
                }
                this.persist();
                this.render();
            });
        });
    }
}

// Диапазоны ориентиров для будущей вариативности
export const STAT_RANGES = {
    Mook: {
        REF: [5, 7], BODY: [4, 6], стрельба: [7, 9], броня: [6, 8], урон: "2d6"
    },
    Lieutenant: {
        REF: [7, 9], BODY: [6, 8], стрельба: [10, 12], броня: [10, 12], урон: "3d6"
    },
    'Mini-Boss': {
        REF: [9, 11], BODY: [8, 10], стрельба: [12, 14], броня: [12, 15], урон: "4d6"
    },
    Boss: {
        REF: [11, 13], BODY: [10, 12], стрельба: [14, 16], броня: [14, 18], урон: "4d6+"
    }
};
