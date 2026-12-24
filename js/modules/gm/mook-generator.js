// modules/gm/mook-generator.js
import { NPC_TEMPLATES } from '../../data/npc-templates.js';
import { icon } from '../ui/icons.js';
import {
    STAT_ORDER, STAT_LABELS, escapeHtml, pickRandom, randomPersonName,
    getThreatMeta, weaponAttack, formatWeaponLine
} from './npc-rules.js';

const DIFFICULTY_LABELS = {
    easy: 'Лёгкая',
    normal: 'Средняя',
    hard: 'Тяжёлая',
    deadly: 'Смертельная',
    legendary: 'Легендарная'
};

export class MookGenerator {
    static enemies = [];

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
        const name = template.unique
            ? template.name
            : randomPersonName({ nicknameChance: typeKey === 'mook' ? 0.35 : 0.2 });
        return {
            id: Date.now() + Math.random(),
            name,
            role,
            type: typeKey,
            threat: template.threat,
            stats: { ...template.stats },
            skills: { ...template.skills },
            skillRanks: { ...template.skillRanks },
            derived: { ...template.derived },
            armor: { ...template.armor },
            weapons: template.weapons.map(w => ({ ...w })),
            gear: [...template.gear],
            cyberware: [...template.cyberware],
            description: template.description,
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
        return Object.entries(entity.skills)
            .sort((a, b) => b[1] - a[1])
            .map(([skill, base]) => {
                const rank = entity.skillRanks?.[skill];
                return `<span class="tg-skill" title="${escapeHtml(skill)}">${escapeHtml(skill)} <strong>+${base}</strong>${rank != null ? `<em>${rank} р.</em>` : ''}</span>`;
            })
            .join('');
    }

    static renderWeapons(entity) {
        if (!entity.weapons.length) {
            return '<span class="tg-muted">Без оружия</span>';
        }
        return entity.weapons.map(w => {
            const meta = formatWeaponLine(w);
            const atk = weaponAttack(w, entity.skills, entity.stats);
            return `<div class="tg-weapon">
                <span class="tg-weapon-name">${icon(w.melee ? 'knife' : 'pistol', { size: 13 })} ${escapeHtml(w.name)}</span>
                <span class="tg-weapon-dmg">${escapeHtml(w.dmg)}</span>
                <span class="tg-weapon-meta">атака +${atk}${meta ? ' · ' + escapeHtml(meta) : ''}</span>
            </div>`;
        }).join('');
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
                    <div class="tg-vital tg-vital--static"><span>Тяжёлое</span><strong>≤ ${e.derived.severe}</strong></div>
                    <div class="tg-vital tg-vital--static"><span>Спасбросок</span><strong>${e.derived.deathSave}</strong></div>
                    <div class="tg-vital tg-vital--static"><span>Инициатива</span><strong>+${e.derived.initiative}</strong></div>
                </div>

                <div class="tg-section">
                    <div class="tg-section-title">Характеристики</div>
                    <div class="stats-grid-compact tg-stats">${this.renderStats(e.stats)}</div>
                </div>

                <div class="tg-section">
                    <div class="tg-section-title">Оружие</div>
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
        const rosterBar = `
            <div class="tg-roster-bar">
                <span class="tg-eyebrow">${icon('skull', { size: 12 })} Состав отряда</span>
                <strong>${this.enemies.length}</strong>
                <span class="tg-muted">${diffLabel ? `сложность: ${escapeHtml(diffLabel)}` : ''}${config.playerCount ? ` · игроков: ${config.playerCount}` : ''}</span>
            </div>`;

        const cards = this.enemies.map((e, idx) => this.renderCard(e, idx)).join('');
        container.innerHTML = rosterBar + `<div class="mook-grid tg-grid">${cards}</div>`;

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
            });
        });
        container.querySelectorAll('.remove-mook-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                if (!Number.isFinite(idx)) return;
                this.enemies.splice(idx, 1);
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
