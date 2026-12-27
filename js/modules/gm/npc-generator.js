// modules/gm/npc-generator.js
import { NPC_TEMPLATES } from '../../data/npc-templates.js';
import { icon } from '../ui/icons.js';
import { MookGenerator } from './mook-generator.js';
import {
    escapeHtml, pickRandom, randomPerson, generateMachineName, getThreatMeta, isLegendary
} from './npc-rules.js';
import { renderWeapons as renderWeaponList, renderSkills, bindWeaponRolls } from './npc-card-parts.js';
import {
    toSnapshot, addToLibrary, saveCurrentNpc, loadCurrentNpc, npcFromSnapshot,
    buildStatblock, copyStatblockWithFeedback, printEntitiesWithFallback
} from './npc-library.js';
import { normalizeTemplateKey, getSourceReturn, returnToSource } from './npc-link.js';
import { generateNpcDescription } from './npc-descriptions.js';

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

export class NPCGenerator {
    static current = null;
    static activeContext = null;

    /** Восстанавливает последнего сгенерированного NPC после перезагрузки/смены вкладки. */
    static restore() {
        const npc = loadCurrentNpc();
        if (!npc) return;
        this.activeContext = null;
        this.current = npc;
        this.render(npc);
    }

    /** Загружает карточку из библиотеки в генератор. */
    static loadSnapshot(snapshot) {
        const npc = npcFromSnapshot(snapshot);
        if (!npc) return;
        this.activeContext = null;
        this.current = npc;
        this.render(npc);
    }

    /** Открывает генератор с привязкой к сценарию/контракту/случайной встрече. */
    static openContext(context, options = {}) {
        if (!context || !Array.isArray(context.cast) || context.cast.length === 0) return;
        const index = Number.isInteger(options.index) ? options.index : 0;
        this.activeContext = {
            ...context,
            activeIndex: Math.max(0, Math.min(context.cast.length - 1, index))
        };
        this.generateLinked();
    }

    /** Генерирует NPC по выбранной роли из активного контекста. */
    static generateLinked() {
        const ctx = this.activeContext;
        if (!ctx || !Array.isArray(ctx.cast) || ctx.cast.length === 0) {
            this.generate();
            return;
        }
        const idx = Math.max(0, Math.min(ctx.cast.length - 1, ctx.activeIndex || 0));
        ctx.activeIndex = idx;
        const item = ctx.cast[idx];
        const templates = this.getTemplates();
        const templateKey = normalizeTemplateKey(item.template, 'civilian');
        const template = templates[templateKey] || templates.civilian;
        if (!template) return;

        const isMachine = !!template.machine;
        const person = (!item.name && !isMachine)
            ? randomPerson({ nicknameChance: templateKey === 'mook' || templateKey === 'civilian' ? 0.25 : 0.15 })
            : null;
        const name = item.name || person?.name || (isMachine ? generateMachineName(templateKey) : '');
        const role = item.role || template.name;
        const generatedDescription = generateNpcDescription({
            name,
            role,
            template: templateKey,
            tags: item.tags || [],
            sourceDescription: item.sourceDescription || item.description || '',
            context: item.context || '',
            motivation: item.motivation || '',
            gender: person?.gender || ''
        });
        const npc = {
            id: Date.now() + Math.random(),
            name,
            role,
            template,
            type: templateKey,
            description: generatedDescription || item.description || template.description || '',
            source: {
                kind: ctx.kind,
                kindLabel: ctx.kindLabel,
                title: ctx.title,
                summary: ctx.summary || ''
            },
            currentHp: template.derived.hp,
            currentArmor: { head: template.armor.head, body: template.armor.body }
        };
        this.current = npc;
        this.render(npc);
    }

    static saveCurrentToLibrary(btn) {
        if (!this.current) return;
        addToLibrary(toSnapshot(this.current, 'npc'));
        flashButton(btn, 'Сохранено');
    }

    static async copyCurrentStatblock() {
        if (!this.current) return;
        await copyStatblockWithFeedback(buildStatblock(toSnapshot(this.current, 'npc')));
    }

    static async printCurrent() {
        if (!this.current) return;
        await printEntitiesWithFallback([toSnapshot(this.current, 'npc')]);
    }

    static getTemplates() {
        return NPC_TEMPLATES;
    }

    static getAvailableTypes(templates) {
        // Легендарные и машины (турели, дроны) не генерируются как обычные NPC.
        return Object.keys(templates).filter(key => !isLegendary(templates[key]) && !templates[key].machine);
    }

    static generate() {
        this.activeContext = null;
        const selectedType = document.getElementById('npcTypeFilter')?.value || 'all';
        const templates = this.getTemplates();
        const available = this.getAvailableTypes(templates);

        if (available.length === 0) {
            console.warn('Нет доступных шаблонов для генерации NPC');
            const container = document.getElementById('npcResult');
            if (container) {
                container.innerHTML = `<div class="tg-empty"><div class="tg-empty-icon">${icon('users', { size: 22 })}</div><div><strong>Нет доступных NPC</strong><p>Проверьте данные шаблонов.</p></div></div>`;
            }
            return;
        }

        let randomType = selectedType;
        // Легендарные персонажи не генерируются как обычные NPC (фильтр без учёта регистра)
        if (selectedType === 'all' || !available.includes(selectedType)) {
            randomType = pickRandom(available, available[0]);
        }
        const template = templates[randomType];
        const role = pickRandom(template.roles, template.name);

        const person = template.machine ? null : randomPerson({
            nicknameChance: randomType === 'mook' || randomType === 'civilian' ? 0.25 : 0.15
        });
        const name = template.machine ? generateMachineName(randomType) : person.name;
        const description = generateNpcDescription({
            name, role, template: randomType, gender: person?.gender || ''
        });
        const npc = {
            id: Date.now() + Math.random(),
            name,
            role,
            template,
            type: randomType,
            description: description || template.description || '',
            currentHp: template.derived.hp,
            currentArmor: { head: template.armor.head, body: template.armor.body }
        };
        this.current = npc;
        this.render(npc);
    }

    static renderWeapons(entity) {
        return renderWeaponList(entity);
    }

    static render(npc) {
        const container = document.getElementById('npcResult');
        if (!container) return;
        const t = npc.template;
        const threat = getThreatMeta(t.threat);
        const hpPercent = Math.max(0, Math.min(100, (npc.currentHp / t.derived.hp) * 100));
        const severePercent = Math.max(0, Math.min(100, (t.derived.severe / t.derived.hp) * 100));
        const description = npc.description ?? t.description ?? '';
        const linked = !!this.activeContext;
        const collapsed = !!this.activeContext?.collapsed;
        const ctx = linked && !collapsed ? this.activeContext : null;
        const backLabel = linked ? getSourceReturn(this.activeContext.kind).label : '';
        const activeIndex = linked ? Math.max(0, Math.min(this.activeContext.cast.length - 1, this.activeContext.activeIndex || 0)) : 0;
        const hint = document.getElementById('npcLinkHint');
        if (hint) hint.hidden = linked;
        const contextBar = ctx ? `
            <section class="npc-link-bar" data-npc-link aria-label="Подборка NPC из источника">
                <div class="npc-link-head">
                    <div class="npc-link-info">
                        <span class="tg-eyebrow">${icon(ctx.icon || 'link', { size: 12 })} Подборка NPC · ${escapeHtml(ctx.kindLabel || 'Источник')}</span>
                        <strong class="npc-link-title">${escapeHtml(ctx.title || '')}</strong>
                        ${ctx.summary ? `<span class="npc-link-summary">${escapeHtml(ctx.summary)}</span>` : ''}
                    </div>
                    <div class="npc-link-actions">
                        <button type="button" class="gm-lib-btn npc-link-back" data-npc-link-back title="Вернуться к источнику, из которого открыта карточка">${icon('chevronLeft', { size: 12 })} ${escapeHtml(backLabel)}</button>
                        <button type="button" class="gm-lib-btn npc-link-close" data-npc-link-close title="Свернуть подборку — карточка и привязка к источнику останутся">${icon('x', { size: 12 })} Свернуть</button>
                    </div>
                </div>
                <p class="npc-link-help">${icon('info', { size: 12 })} <span><strong>Шаг 1.</strong> Выберите персонажа из списка — карточка ниже пересоберётся под его роль. <strong>Шаг 2.</strong> Кнопка «Другое имя» перегенерирует имя, сохранив роль и привязку к источнику.</span></p>
                <div class="npc-link-cast" role="group" aria-label="Персонажи из источника">
                    ${ctx.cast.map((item, idx) => {
                        const roleName = item.name || item.label || 'NPC';
                        const roleSub = item.name
                            ? [item.role, item.label].filter(Boolean).join(' · ')
                            : (item.role || '');
                        const sideClass = item.side === 'enemy' ? ' is-enemy' : item.side === 'ally' ? ' is-ally' : '';
                        const isActive = idx === activeIndex;
                        return `<button type="button" class="npc-link-role${isActive ? ' is-active' : ''}${sideClass}" data-link-index="${idx}" title="${escapeHtml(item.description || item.role || '')}" aria-pressed="${isActive}">
                            <span class="npc-link-role-top">
                                <span class="npc-link-role-name">${escapeHtml(roleName)}</span>
                                ${item.tierLabel ? `<span class="npc-link-role-tier">${escapeHtml(item.tierLabel)}</span>` : ''}
                            </span>
                            ${roleSub ? `<span class="npc-link-role-sub">${escapeHtml(roleSub)}</span>` : ''}
                        </button>`;
                    }).join('')}
                </div>
            </section>
        ` : '';
        const sourceBadge = npc.source ? `<span class="npc-source tg-badge npc-source-badge" title="${escapeHtml([npc.source.kindLabel, npc.source.title, npc.source.summary].filter(Boolean).join(' · '))}">${icon('link', { size: 11 })} ${escapeHtml(npc.source.kindLabel || 'Источник')}: ${escapeHtml(npc.source.title || '')}</span>` : '';

        container.innerHTML = contextBar + `
            <article class="npc-card tg-card" data-id="${npc.id}" data-threat="${escapeHtml(threat.slug)}">
                <header class="tg-card-head">
                    <div class="tg-card-id">
                        <span class="tg-eyebrow">NPC · ${escapeHtml(threat.ru)}</span>
                        <h4 class="npc-name tg-name">${escapeHtml(npc.name)}</h4>
                        <div class="tg-badges">
                            <span class="npc-role tg-badge">${escapeHtml(npc.role)}</span>
                            <span class="npc-threat tg-badge tg-badge--threat">${escapeHtml(threat.label)}</span>
                            ${sourceBadge}
                        </div>
                    </div>
                    <div class="tg-hp-box">
                        <span class="tg-label">ПЗ</span>
                        <div class="tg-hp-row">
                            <input type="number" class="npc-hp tg-input" value="${npc.currentHp}" min="0" max="${t.derived.hp}" step="1" aria-label="Текущие ПЗ">
                            <span class="tg-hp-max">/ ${t.derived.hp}</span>
                        </div>
                    </div>
                </header>

                <div class="hp-progress-container tg-hpbar" title="Тяжёлое ранение при ПЗ ≤ ${t.derived.severe}">
                    <div class="hp-progress-fill tg-hpfill" style="width: ${hpPercent}%;"></div>
                    <span class="tg-hpbar-mark" style="left: ${severePercent}%;"></span>
                </div>

                <div class="tg-vitals-row armor-info">
                    <label class="armor-badge tg-vital">
                        <span>${icon('shield', { size: 13 })} Голова</span>
                        <span class="tg-vital-input"><input type="number" class="npc-armor-head tg-input" value="${npc.currentArmor.head}" min="0" step="1"> <small>ОС</small></span>
                    </label>
                    <label class="armor-badge tg-vital">
                        <span>${icon('shield', { size: 13 })} Тело</span>
                        <span class="tg-vital-input"><input type="number" class="npc-armor-body tg-input" value="${npc.currentArmor.body}" min="0" step="1"> <small>ОС</small></span>
                    </label>
                    <div class="tg-vital tg-vital--static" title="Тяжёлое ранение наступает при ПЗ ≤ ${t.derived.severe} (половина максимума, вверх). Штраф −2 ко всем действиям."><span>Тяжёлое</span><strong>≤ ${t.derived.severe}</strong></div>
                    <div class="tg-vital tg-vital--static tg-vital--save" title="Спасбросок от смерти при смертельном ранении: 1d10 меньше ТЕЛО (${t.stats.BODY}); выпадение 10 — авто-провал."><span>Спасбросок</span><strong>d10 &lt; ${t.derived.deathSave}</strong></div>
                    <div class="tg-vital tg-vital--static" title="Инициатива: 1d10 + РЕФ (${t.stats.REF})."><span>Инициатива</span><strong>+${t.derived.initiative}</strong></div>
                </div>

                <div class="tg-section">
                    <div class="tg-section-title">Характеристики</div>
                    <div class="stats-grid-compact tg-stats">${MookGenerator.renderStats(t.stats)}</div>
                </div>

                <div class="tg-section tg-section--weapons">
                    <div class="tg-section-head">
                        <div class="tg-section-title">Оружие</div>
                        <span class="tg-section-hint" title="В Cyberpunk RED бросок атаки = 1d10 + характеристика + ранг навыка владения оружием.">атака = 1d10 + характеристика + ранг навыка</span>
                    </div>
                    <div class="tg-weapon-list">${this.renderWeapons(t)}</div>
                </div>

                <details class="tg-details">
                    <summary>Навыки (базы: характеристика + ранг)</summary>
                    <div class="skills-list-compact tg-skills">${renderSkills(t)}</div>
                </details>

                <details class="tg-details">
                    <summary>Снаряжение и импланты</summary>
                    <div class="tg-gear-list">
                        <div class="tg-gear-line"><span class="tg-gear-key">${icon('briefcase', { size: 13 })} Снаряжение</span><span>${t.gear.length ? t.gear.map(escapeHtml).join(', ') : '—'}</span></div>
                        <div class="tg-gear-line"><span class="tg-gear-key">${icon('cpu', { size: 13 })} Импланты</span><span>${t.cyberware.length ? t.cyberware.map(escapeHtml).join(', ') : '—'}</span></div>
                    </div>
                </details>

                <p class="npc-description tg-desc">${escapeHtml(description)}</p>

                <footer class="npc-controls tg-card-foot">
                    ${linked ? `<button class="npc-back-link tg-btn" type="button" title="Вернуться к источнику, из которого открыта карточка">${icon('chevronLeft', { size: 13 })} ${escapeHtml(backLabel)}</button>` : ''}
                    ${collapsed ? `<button class="npc-reopen-link tg-btn" type="button" title="Показать подборку персонажей из источника">${icon('link', { size: 13 })} Показать подборку</button>` : ''}
                    <button class="npc-save-btn tg-btn" type="button" title="Сохранить карточку в библиотеку Мастера">${icon('save', { size: 13 })} Сохранить</button>
                    <button class="npc-copy-btn tg-btn" type="button" title="Скопировать статблок в буфер обмена">${icon('clipboardList', { size: 13 })} Статблок</button>
                    <button class="npc-print-btn tg-btn" type="button" title="Открыть карточку для печати">${icon('fileText', { size: 13 })} Печать</button>
                    <button class="regenerate-npc-btn tg-btn tg-btn--accent" type="button" title="${linked ? 'Новое имя для выбранной роли — привязка к источнику сохранится' : 'Сгенерировать нового случайного NPC'}">${icon('dice', { size: 13 })} ${linked ? 'Другое имя' : 'Сгенерировать другого'}</button>
                </footer>
            </article>
        `;

        bindWeaponRolls(container, t);

        // Переключение роли внутри привязанного источника
        container.querySelectorAll('.npc-link-role').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this.activeContext) return;
                const idx = parseInt(btn.dataset.linkIndex, 10);
                if (!Number.isFinite(idx)) return;
                this.activeContext.activeIndex = idx;
                this.generateLinked();
            });
        });
        container.querySelectorAll('[data-npc-link-back], .npc-back-link').forEach(btn => {
            btn.addEventListener('click', () => {
                if (this.activeContext) returnToSource(this.activeContext.kind);
            });
        });
        container.querySelector('[data-npc-link-close]')?.addEventListener('click', () => {
            if (!this.activeContext) return;
            this.activeContext.collapsed = true;
            this.render(npc);
        });
        container.querySelector('.npc-reopen-link')?.addEventListener('click', () => {
            if (!this.activeContext) return;
            this.activeContext.collapsed = false;
            this.render(npc);
        });

        const regenBtn = container.querySelector('.regenerate-npc-btn');
        if (regenBtn) regenBtn.addEventListener('click', () => {
            if (this.activeContext) this.generateLinked();
            else this.generate();
        });
        container.querySelector('.npc-save-btn')?.addEventListener('click', (e) => this.saveCurrentToLibrary(e.currentTarget));
        container.querySelector('.npc-copy-btn')?.addEventListener('click', () => this.copyCurrentStatblock());
        container.querySelector('.npc-print-btn')?.addEventListener('click', () => this.printCurrent());

        const hpInput = container.querySelector('.npc-hp');
        const armorHead = container.querySelector('.npc-armor-head');
        const armorBody = container.querySelector('.npc-armor-body');
        const card = container.querySelector('.npc-card');

        if (hpInput) {
            hpInput.addEventListener('change', (e) => {
                let newHp = parseInt(e.target.value, 10);
                if (isNaN(newHp)) newHp = 0;
                newHp = Math.max(0, Math.min(t.derived.hp, newHp));
                npc.currentHp = newHp;
                e.target.value = newHp;
                const fill = container.querySelector('.hp-progress-fill');
                if (fill) fill.style.width = `${(newHp / t.derived.hp) * 100}%`;
                card?.classList.toggle('is-severe', newHp <= t.derived.severe);
                saveCurrentNpc(npc);
            });
        }
        if (armorHead) {
            armorHead.addEventListener('change', (e) => {
                const value = parseInt(e.target.value, 10);
                npc.currentArmor.head = Number.isFinite(value) ? Math.max(0, value) : 0;
                e.target.value = npc.currentArmor.head;
                saveCurrentNpc(npc);
            });
        }
        if (armorBody) {
            armorBody.addEventListener('change', (e) => {
                const value = parseInt(e.target.value, 10);
                npc.currentArmor.body = Number.isFinite(value) ? Math.max(0, value) : 0;
                e.target.value = npc.currentArmor.body;
                saveCurrentNpc(npc);
            });
        }

        // Автосохранение текущей карточки (ПЗ/ОС/выбор) между перезагрузками и вкладками
        saveCurrentNpc(npc);
    }
}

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
        REF: [11, 13], BODY: [10, 12], стрельба: [14, 18], броня: [14, 18], урон: "4d6+"
    }
};
