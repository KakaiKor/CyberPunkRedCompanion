// modules/netrunner-interface.js
import { loadCharacter, saveCharacter } from '../storage.js';
import { programs } from '../data/net-programs.js';
import { icon } from './ui/icons.js';
import { dialogAlert } from './ui/dialog.js';

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);

export class NetrunnerInterface {
    constructor(containerId = 'netrunnerInterfaceContainer') {
        this.container = document.getElementById(containerId);
        if (!this.container) {
            console.warn(`Контейнер #${containerId} не найден для NetrunnerInterface`);
            return;
        }
        this.cyberdeck = null;   // { slots, programs: [] }
        this.interfaceRank = 4;  // ранг ролевого навыка нетраннера
        this.guideOpen = false;
        this.init();
    }

    init() {
        this.loadFromCharacter();
        this.render();
        // Подписываемся на событие загрузки/изменения персонажа, если нужно
        window.addEventListener('characterUpdated', () => {
            this.loadFromCharacter();
            this.render();
        });
    }

    loadFromCharacter() {
        const char = loadCharacter();
        if (!char) return;
        // Кибердека
        if (!char.cyberdeck) {
            char.cyberdeck = {
                slots: 7,      // стандартная кибердека
                programs: []   // массив установленных программ
            };
            saveCharacter(char);
        }
        this.cyberdeck = char.cyberdeck;
        if (!Array.isArray(this.cyberdeck.programs)) this.cyberdeck.programs = [];
        // Ранг интерфейса – предполагаем, что у персонажа есть поле interfaceRank
        this.interfaceRank = char.interfaceRank || char.roleRank || 4;
    }

    getNetActions() {
        // 1-3 → 2, 4-6 → 3, 7-9 → 4, 10 → 5
        if (this.interfaceRank >= 10) return 5;
        if (this.interfaceRank >= 7) return 4;
        if (this.interfaceRank >= 4) return 3;
        return 2;
    }

    getAvailablePrograms() {
        // Возвращает массив программ из импортированного файла
        return programs || [];
    }

    getProgramTypeMeta(type) {
        const t = String(type || '').toLowerCase();
        if (t.includes('атак')) return { cls: 'attack', icon: 'crosshair', label: 'Атакующая' };
        if (t.includes('защ')) return { cls: 'defense', icon: 'shield', label: 'Защитная' };
        if (t.includes('усил')) return { cls: 'boost', icon: 'sparkles', label: 'Усиливающая' };
        if (t.includes('лёд') || t.includes('лед')) return { cls: 'ice', icon: 'skull', label: 'Чёрный лёд' };
        return { cls: 'neutral', icon: 'cpu', label: type || 'Программа' };
    }

    render() {
        if (!this.container) return;
        if (!this.cyberdeck) {
            this.container.innerHTML = `
                <div class="nr-shell nr-shell--empty">
                    <div class="nr-empty">
                        <span class="nr-empty-icon">${icon('cpu', { size: 26 })}</span>
                        <div>
                            <strong>Персонаж не выбран</strong>
                            <p>Создайте или загрузите персонажа, чтобы настроить кибердеку и программы.</p>
                        </div>
                    </div>
                </div>`;
            return;
        }
        const installed = this.cyberdeck.programs || [];
        const slots = Math.max(0, Number(this.cyberdeck.slots) || 0);
        const freeSlots = Math.max(0, slots - installed.length);
        const netActions = this.getNetActions();
        const typeMeta = this.getProgramTypeMeta.bind(this);
        const available = this.getAvailablePrograms();

        const slotPips = Array.from({ length: slots }, (_, i) => `
            <span class="nr-slot-pip${i < installed.length ? ' is-filled' : ''}${installed[i]?.active ? ' is-active' : ''}" title="${installed[i] ? esc(installed[i].name) : 'Свободный слот'}"></span>`).join('');

        const programsHtml = installed.length === 0
            ? `<div class="nr-empty nr-empty--small">
                    <span class="nr-empty-icon">${icon('database', { size: 22 })}</span>
                    <div>
                        <strong>Нет установленных программ</strong>
                        <p>Выберите программу в блоке справа и нажмите «Установить».</p>
                    </div>
               </div>`
            : `<div class="nr-programs-grid">
                ${installed.map((prog, idx) => {
                    const meta = typeMeta(prog.type);
                    const stats = [];
                    if (prog.atk) stats.push(`<span class="nr-chip">АТК ${esc(prog.atk)}</span>`);
                    if (prog.damage && prog.damage !== '0') stats.push(`<span class="nr-chip">УРОН ${esc(prog.damage)}</span>`);
                    if (prog.def) stats.push(`<span class="nr-chip">ЗАЩ ${esc(prog.def)}</span>`);
                    return `
                    <article class="nr-program nr-program--${meta.cls}${prog.active ? ' is-active' : ''}" data-idx="${idx}">
                        <div class="nr-program-head">
                            <span class="nr-program-icon">${icon(meta.icon, { size: 16 })}</span>
                            <div class="nr-program-title">
                                <span class="nr-program-name">${esc(prog.name)}</span>
                                <span class="nr-program-type">${esc(meta.label)}</span>
                            </div>
                            <span class="nr-program-state" title="${prog.active ? 'Активна' : 'Не активна'}">${prog.active ? icon('zap', { size: 12 }) + ' Активна' : 'Выкл.'}</span>
                        </div>
                        ${prog.effect ? `<p class="nr-program-effect">${esc(prog.effect)}</p>` : ''}
                        ${stats.length ? `<div class="nr-program-stats">${stats.join('')}</div>` : ''}
                        <div class="nr-program-actions">
                            <button type="button" class="nr-btn nr-btn--small nr-btn--toggle toggle-program${prog.active ? ' is-active' : ''}" data-idx="${idx}">
                                ${prog.active ? icon('power', { size: 12 }) + ' Отключить' : icon('power', { size: 12 }) + ' Активировать'}
                            </button>
                            <button type="button" class="nr-btn nr-btn--small nr-btn--danger remove-program" data-idx="${idx}" title="Удалить программу" aria-label="Удалить программу ${esc(prog.name)}">
                                ${icon('trash', { size: 13 })}
                            </button>
                        </div>
                    </article>`;
                }).join('')}
            </div>`;

        const activeList = installed.filter(p => p.active);
        const effectsHtml = activeList.length === 0
            ? `<div class="nr-effects-empty">${icon('info', { size: 14 })} Нет активных эффектов</div>`
            : `<ul class="nr-effects">
                ${activeList.map(p => {
                    const meta = typeMeta(p.type);
                    return `<li class="nr-effect nr-effect--${meta.cls}">
                        <span class="nr-effect-icon">${icon(meta.icon, { size: 13 })}</span>
                        <div><strong>${esc(p.name)}</strong><span>${esc(p.effect || '')}</span></div>
                    </li>`;
                }).join('')}
               </ul>`;

        const guideItems = [
            { icon: 'zap', title: 'Интерфейс (ролевой навык)', text: 'Определяет количество <em>сетевых действий</em> за ход. Ранг 1-3 → 2 действия, 4-6 → 3 действия, 7-9 → 4 действия, 10 → 5 действий.' },
            { icon: 'cpu', title: 'Кибердека', text: 'Имеет слоты для программ (обычно 7). Программы бывают <em>усиливающие</em>, <em>защитные</em> и <em>атакующие</em>. <em>Чёрный лёд</em> — мощные программы-убийцы.' },
            { icon: 'target', title: 'Сетевые действия', text: 'Используются для способностей: <em>бэкдор, вирус, идентификация, контроль, плащ, подкат, разряд, сканер, следопыт</em>. Подробнее — в книге правил, стр. 197-200.' },
            { icon: 'dice', title: 'Проверки в сети', text: 'Интерфейс + 1d10 против СЛ (или защиты чёрного льда). При успехе — эффект срабатывает.' },
            { icon: 'lightbulb', title: 'Совет', text: 'Всегда имей активную <em>Броню</em> или <em>Щит</em> и не лезь в архитектуру без поддержки команды.' }
        ];

        this.container.innerHTML = `
            <div class="nr-shell">
                <header class="nr-hero">
                    <div class="nr-hero-copy">
                        <span class="nr-eyebrow">${icon('cpu', { size: 12 })} Нетраннинг · Кибердека</span>
                        <h3 class="nr-title">Кибердека и программы</h3>
                        <p class="nr-subtitle">Слоты загрузки, активные программы и эффекты текущей сессии.</p>
                    </div>
                    <div class="nr-slot-meter" aria-label="Занято слотов: ${installed.length} из ${slots}">
                        <div class="nr-slot-meter-head">
                            <span>Загрузка слотов</span>
                            <strong>${installed.length} / ${slots}</strong>
                        </div>
                        <div class="nr-slot-pips">${slotPips}</div>
                        <span class="nr-slot-meter-note">${freeSlots > 0 ? `Свободно: ${freeSlots}` : 'Все слоты заняты'}</span>
                    </div>
                </header>

                <div class="nr-stats">
                    <div class="nr-stat">
                        <span class="nr-stat-icon">${icon('briefcase', { size: 16 })}</span>
                        <div><span class="nr-stat-label">Слоты</span><strong class="nr-stat-value">${installed.length} <small>/ ${slots}</small></strong></div>
                    </div>
                    <div class="nr-stat">
                        <span class="nr-stat-icon">${icon('user', { size: 16 })}</span>
                        <div><span class="nr-stat-label">Интерфейс</span><strong class="nr-stat-value">${this.interfaceRank}</strong></div>
                    </div>
                    <div class="nr-stat nr-stat--accent">
                        <span class="nr-stat-icon">${icon('zap', { size: 16 })}</span>
                        <div><span class="nr-stat-label">Сетевых действий</span><strong class="nr-stat-value">${netActions} <small>за ход</small></strong></div>
                    </div>
                    <div class="nr-stat${freeSlots === 0 ? ' nr-stat--warn' : ''}">
                        <span class="nr-stat-icon">${icon('database', { size: 16 })}</span>
                        <div><span class="nr-stat-label">Свободно слотов</span><strong class="nr-stat-value">${freeSlots}</strong></div>
                    </div>
                </div>

                <details class="nr-guide"${this.guideOpen ? ' open' : ''}>
                    <summary>${icon('bookOpen', { size: 15 })} <span>Как играть за нетраннера</span><em>краткая сводка</em></summary>
                    <div class="nr-guide-grid">
                        ${guideItems.map(g => `
                            <div class="nr-guide-item">
                                <span class="nr-guide-icon">${icon(g.icon, { size: 16 })}</span>
                                <div><strong>${g.title}</strong><span>${g.text}</span></div>
                            </div>`).join('')}
                    </div>
                </details>

                <div class="nr-layout">
                    <section class="nr-panel nr-panel--programs">
                        <div class="nr-panel-head">
                            <h4>${icon('database', { size: 15 })} Установленные программы</h4>
                            <span class="nr-count">${installed.length} / ${slots}</span>
                        </div>
                        ${programsHtml}
                    </section>

                    <aside class="nr-side">
                        <section class="nr-panel nr-panel--add">
                            <div class="nr-panel-head">
                                <h4>${icon('plus', { size: 15 })} Добавить программу</h4>
                            </div>
                            <div class="nr-add-row">
                                <select id="programSelect" aria-label="Выбор программы">
                                    <option value="">— Выберите программу —</option>
                                    ${available.map(p => {
                                        const meta = typeMeta(p.type);
                                        return `<option value="${esc(p.name)}" data-type="${esc(p.type)}">${esc(p.name)} · ${esc(meta.label)}</option>`;
                                    }).join('')}
                                </select>
                                <button type="button" id="installProgramBtn" class="nr-btn nr-btn--primary">${icon('download', { size: 14 })} Установить</button>
                            </div>
                            <p class="nr-add-hint">${freeSlots > 0
                                ? `Свободно слотов: <strong>${freeSlots}</strong>. Программа займёт один слот.`
                                : `${icon('info', { size: 12 })} Свободных слотов нет — удалите ненужную программу.`}</p>
                        </section>

                        <section class="nr-panel nr-panel--effects">
                            <div class="nr-panel-head">
                                <h4>${icon('sparkles', { size: 15 })} Активные эффекты</h4>
                                <span class="nr-count">${activeList.length}</span>
                            </div>
                            ${effectsHtml}
                        </section>
                    </aside>
                </div>
            </div>
        `;
        this.attachEvents();
    }

    attachEvents() {
        if (!this.container) return;
        const scope = this.container;
        // Запоминаем, открыта ли сводка, чтобы не сворачивать её при перерисовке
        const guide = scope.querySelector('.nr-guide');
        if (guide) {
            guide.addEventListener('toggle', () => { this.guideOpen = guide.open; });
        }
        // Активация/деактивация программы
        scope.querySelectorAll('.toggle-program').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                this.toggleProgram(idx);
            });
        });
        // Удаление программы
        scope.querySelectorAll('.remove-program').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                this.removeProgram(idx);
            });
        });
        // Установка новой программы
        const installBtn = scope.querySelector('#installProgramBtn');
        if (installBtn) {
            installBtn.addEventListener('click', () => this.installProgram());
        }
    }

    toggleProgram(idx) {
        const list = this.cyberdeck.programs;
        if (list[idx]) {
            list[idx].active = !list[idx].active;
            this.saveAndRender();
        }
    }

    removeProgram(idx) {
        this.cyberdeck.programs.splice(idx, 1);
        this.saveAndRender();
    }

    async installProgram() {
        const select = this.container?.querySelector('#programSelect') || document.getElementById('programSelect');
        const programName = select?.value;
        if (!programName) {
            await dialogAlert('Выберите программу из списка, чтобы установить её в кибердеку.', {
                title: 'Программа не выбрана',
                kind: 'warning'
            });
            select?.focus();
            return;
        }
        const program = this.getAvailablePrograms().find(p => p.name === programName);
        if (!program) return;
        if (this.cyberdeck.programs.length >= this.cyberdeck.slots) {
            await dialogAlert(`Все ${this.cyberdeck.slots} слотов кибердеки заняты. Удалите одну из установленных программ, чтобы освободить место.`, {
                title: 'Недостаточно слотов',
                kind: 'error'
            });
            return;
        }
        // Копируем ВСЕ поля программы, включая type, atk, damage
        this.cyberdeck.programs.push({
            name: program.name,
            type: program.type,      // обязательно!
            effect: program.effect,
            active: false,
            cost: program.cost,
            atk: program.atk || 0,
            def: program.def || 0,
            hp: program.hp || 7,
            damage: program.damage || '',
            target: program.target || ''
        });
        this.saveAndRender();
    }

    saveAndRender() {
        const char = loadCharacter();
        if (char) {
            char.cyberdeck = this.cyberdeck;
            saveCharacter(char);
        }
        this.render();
        // Генерируем событие для обновления других модулей
        window.dispatchEvent(new Event('characterUpdated'));
    }

    escapeHtml(str) {
        return esc(str);
    }
}
