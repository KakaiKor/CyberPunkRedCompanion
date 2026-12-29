// modules/netrunner-interface.js
import { loadCharacter, saveCharacter } from '../storage.js';
import { icon } from './ui/icons.js';
import { dialogAlert } from './ui/dialog.js';
import {
    migrateNetrunningState,
    findProgramRecord,
    getProgramSlotCost,
    getUsedSlots,
    setActiveDeck
} from './netrunning-store.js';

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);

export class NetrunnerInterface {
    constructor(containerId = 'netrunnerInterfaceContainer') {
        this.container = document.getElementById(containerId);
        if (!this.container) {
            console.warn(`Контейнер #${containerId} не найден для NetrunnerInterface`);
            return;
        }
        this.character = null;
        this.cyberdecks = [];
        this.cyberdeck = null;   // активная дека { id, name, slots, programs: [] }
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
        this.character = char || null;
        if (!char) {
            this.cyberdecks = [];
            this.cyberdeck = null;
            return;
        }
        if (migrateNetrunningState(char)) saveCharacter(char);
        this.cyberdecks = char.cyberdecks || [];
        this.cyberdeck = char.cyberdeck || null;   // null, если дека ещё не куплена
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

    getOwnedProgramRecords() {
        const owned = Array.isArray(this.character?.netPrograms) ? this.character.netPrograms : [];
        return owned.map(findProgramRecord).filter(Boolean);
    }

    getAvailablePrograms() {
        // Купленные программы, ещё не установленные в активную деку.
        const installed = new Set((this.cyberdeck?.programs || []).map(p => p.name));
        return this.getOwnedProgramRecords().filter(p => !installed.has(p.name));
    }

    getProgramTypeMeta(type) {
        const t = String(type || '').toLowerCase();
        if (t.includes('атак')) return { cls: 'attack', icon: 'crosshair', label: 'Атакующая' };
        if (t.includes('защ')) return { cls: 'defense', icon: 'shield', label: 'Защитная' };
        if (t.includes('усил')) return { cls: 'boost', icon: 'sparkles', label: 'Усиливающая' };
        if (t.includes('лёд') || t.includes('лед')) return { cls: 'ice', icon: 'skull', label: 'Чёрный лёд' };
        return { cls: 'neutral', icon: 'cpu', label: type || 'Программа' };
    }

    navigateToMarket() {
        document.querySelector('.main-tabs .tab-btn[data-tab="tab-market"]')?.click();
        document.querySelector('#tab-market .sub-tab-btn[data-sub="market-shop"]')?.click();
        if (window.shopUI) {
            window.shopUI.activeCategory = 'netrunning';
            window.shopUI.render();
        }
    }

    render() {
        if (!this.container) return;
        if (!this.character) {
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
        if (!this.cyberdeck) {
            this.container.innerHTML = `
                <div class="nr-shell nr-shell--empty">
                    <div class="nr-empty nr-empty--deck-missing">
                        <span class="nr-empty-icon">${icon('cpu', { size: 26 })}</span>
                        <div>
                            <strong>Кибердека не куплена</strong>
                            <p>Чтобы устанавливать программы, нужна кибердека. Базовые модели начинаются с 500 eb — загляните в <strong>Рынок → Нетраннинг</strong>.</p>
                            <div class="nr-empty-actions">
                                <button type="button" class="nr-btn nr-btn--primary nr-go-market">${icon('dollar', { size: 14 })} Купить кибердеку</button>
                            </div>
                        </div>
                    </div>
                </div>`;
            this.attachEvents();
            return;
        }

        const installed = this.cyberdeck.programs || [];
        const slots = Math.max(0, Number(this.cyberdeck.slots) || 0);
        const usedSlots = getUsedSlots(this.cyberdeck);
        const freeSlots = Math.max(0, slots - usedSlots);
        const netActions = this.getNetActions();
        const typeMeta = this.getProgramTypeMeta.bind(this);
        const available = this.getAvailablePrograms();
        const ownedCount = Array.isArray(this.character?.netPrograms) ? this.character.netPrograms.length : 0;

        const pips = [];
        installed.forEach(prog => {
            const cost = getProgramSlotCost(prog);
            for (let i = 0; i < cost; i++) {
                pips.push(`<span class="nr-slot-pip is-filled${prog.active ? ' is-active' : ''}" title="${esc(prog.name)}${cost > 1 ? ' (2 слота)' : ''} — слот ${i + 1}/${cost}"></span>`);
            }
        });
        while (pips.length < slots) {
            pips.push(`<span class="nr-slot-pip" title="Свободный слот"></span>`);
        }
        const slotPips = pips.join('');

        const programsHtml = installed.length === 0
            ? `<div class="nr-empty nr-empty--small">
                    <span class="nr-empty-icon">${icon('database', { size: 22 })}</span>
                    <div>
                        <strong>Нет установленных программ</strong>
                        <p>${available.length > 0
                            ? 'Выберите купленную программу в блоке справа и нажмите «Установить».'
                            : 'Купите программы на рынке (Рынок → Нетраннинг), затем установите их сюда.'}</p>
                    </div>
               </div>`
            : `<div class="nr-programs-grid">
                ${installed.map((prog, idx) => {
                    const meta = typeMeta(prog.type);
                    const slotCost = getProgramSlotCost(prog);
                    const stats = [];
                    if (prog.atk) stats.push(`<span class="nr-chip">АТК ${esc(prog.atk)}</span>`);
                    if (prog.damage && prog.damage !== '0') stats.push(`<span class="nr-chip">УРОН ${esc(prog.damage)}</span>`);
                    if (prog.def) stats.push(`<span class="nr-chip">ЗАЩ ${esc(prog.def)}</span>`);
                    if (slotCost > 1) stats.push(`<span class="nr-chip">${slotCost} СЛОТА</span>`);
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
                            <button type="button" class="nr-btn nr-btn--small nr-btn--danger remove-program" data-idx="${idx}" title="Снять программу с деки (останется в купленных)" aria-label="Снять программу ${esc(prog.name)}">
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
            { icon: 'cpu', title: 'Кибердека', text: 'Имеет слоты для программ (обычно 7). Кибердеки и программы <em>покупаются на рынке</em> (вкладка «Нетраннинг»). <em>Чёрный лёд</em> занимает 2 слота.' },
            { icon: 'target', title: 'Сетевые действия', text: 'Используются для способностей: <em>бэкдор, вирус, идентификация, контроль, плащ, подкат, разряд, сканер, следопыт</em>. Подробнее — в книге правил, стр. 197-200.' },
            { icon: 'dice', title: 'Проверки в сети', text: 'Интерфейс + 1d10 против СЛ (или защиты чёрного льда). При успехе — эффект срабатывает.' },
            { icon: 'lightbulb', title: 'Совет', text: 'Всегда имей активную <em>Броню</em> или <em>Щит</em> и не лезь в архитектуру без поддержки команды.' }
        ];

        const deckSelectHtml = this.cyberdecks.length > 1
            ? `<label class="nr-deck-select-label">
                    <span>Активная дека</span>
                    <select id="activeDeckSelect" aria-label="Выбор активной кибердеки">
                        ${this.cyberdecks.map(d => `<option value="${esc(d.id)}"${d.id === this.cyberdeck.id ? ' selected' : ''}>${esc(d.name)} · ${esc(d.slots)} слотов</option>`).join('')}
                    </select>
               </label>`
            : '';

        const availableOptions = available.map(p => {
            const meta = typeMeta(p.type);
            const cost = getProgramSlotCost(p);
            return `<option value="${esc(p.name)}" data-type="${esc(p.type)}">${esc(p.name)} · ${esc(meta.label)}${cost > 1 ? ` · ${cost} слота` : ''}</option>`;
        }).join('');

        const addHint = available.length === 0
            ? (ownedCount === 0
                ? `Купленных программ нет. Купите их в <strong>Рынок → Нетраннинг</strong>.`
                : `Все купленные программы установлены в деку.`)
            : (freeSlots > 0
                ? `Свободно слотов: <strong>${freeSlots}</strong>. Программа займёт 1 слот, чёрный лёд — 2.`
                : `${icon('info', { size: 12 })} Свободных слотов нет — снимите ненужную программу.`);

        this.container.innerHTML = `
            <div class="nr-shell">
                <header class="nr-hero">
                    <div class="nr-hero-copy">
                        <span class="nr-eyebrow">${icon('cpu', { size: 12 })} Нетраннинг · Кибердека</span>
                        <h3 class="nr-title">Кибердека и программы</h3>
                        <p class="nr-subtitle">Активная дека: <strong>${esc(this.cyberdeck.name || 'Кибердека')}</strong> · слоты загрузки, активные программы и эффекты текущей сессии.</p>
                    </div>
                    <div class="nr-slot-meter" aria-label="Занято слотов: ${usedSlots} из ${slots}">
                        <div class="nr-slot-meter-head">
                            <span>Загрузка слотов</span>
                            <strong>${usedSlots} / ${slots}</strong>
                        </div>
                        <div class="nr-slot-pips">${slotPips}</div>
                        <span class="nr-slot-meter-note">${freeSlots > 0 ? `Свободно: ${freeSlots}` : 'Все слоты заняты'}</span>
                    </div>
                </header>

                <div class="nr-stats">
                    <div class="nr-stat">
                        <span class="nr-stat-icon">${icon('briefcase', { size: 16 })}</span>
                        <div><span class="nr-stat-label">Слоты</span><strong class="nr-stat-value">${usedSlots} <small>/ ${slots}</small></strong></div>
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
                            <span class="nr-count">${usedSlots} / ${slots}</span>
                        </div>
                        ${programsHtml}
                    </section>

                    <aside class="nr-side">
                        <section class="nr-panel nr-panel--deck">
                            <div class="nr-panel-head">
                                <h4>${icon('cpu', { size: 15 })} Кибердека</h4>
                                <span class="nr-count">${this.cyberdecks.length} в наличии</span>
                            </div>
                            <div class="nr-deck-card">
                                <strong>${esc(this.cyberdeck.name || 'Кибердека')}</strong>
                                <span>${usedSlots} / ${slots} слотов занято · куплено программ: ${ownedCount}</span>
                            </div>
                            ${deckSelectHtml}
                            <button type="button" class="nr-btn nr-btn--small nr-go-market">${icon('dollar', { size: 13 })} Купить деки и программы</button>
                        </section>

                        <section class="nr-panel nr-panel--add">
                            <div class="nr-panel-head">
                                <h4>${icon('plus', { size: 15 })} Добавить программу</h4>
                            </div>
                            <div class="nr-add-row">
                                <select id="programSelect" aria-label="Выбор программы"${available.length === 0 ? ' disabled' : ''}>
                                    <option value="">— Выберите программу —</option>
                                    ${availableOptions}
                                </select>
                                <button type="button" id="installProgramBtn" class="nr-btn nr-btn--primary"${available.length === 0 ? ' disabled' : ''}>${icon('download', { size: 14 })} Установить</button>
                            </div>
                            <p class="nr-add-hint">${addHint}</p>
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
        // Переход в магазин за деками/программами
        scope.querySelectorAll('.nr-go-market').forEach(btn => {
            btn.addEventListener('click', () => this.navigateToMarket());
        });
        // Смена активной деки
        const deckSelect = scope.querySelector('#activeDeckSelect');
        if (deckSelect) {
            deckSelect.addEventListener('change', (e) => this.switchDeck(e.target.value));
        }
        // Активация/деактивация программы
        scope.querySelectorAll('.toggle-program').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                this.toggleProgram(idx);
            });
        });
        // Снятие программы с деки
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
        const list = this.cyberdeck?.programs;
        if (list && list[idx]) {
            list[idx].active = !list[idx].active;
            this.saveAndRender();
        }
    }

    removeProgram(idx) {
        if (!this.cyberdeck?.programs) return;
        this.cyberdeck.programs.splice(idx, 1);
        this.saveAndRender();
    }

    switchDeck(deckId) {
        const char = loadCharacter();
        if (!char) return;
        migrateNetrunningState(char);
        if (!setActiveDeck(char, deckId)) {
            this.render();
            return;
        }
        saveCharacter(char);
        this.loadFromCharacter();
        this.render();
        window.dispatchEvent(new Event('characterUpdated'));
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
        const program = findProgramRecord(programName);
        if (!program) return;
        const char = loadCharacter();
        if (!char) return;
        migrateNetrunningState(char);
        if (!Array.isArray(char.netPrograms) || !char.netPrograms.includes(program.name)) {
            await dialogAlert(`Программа «${program.name}» не куплена. Приобретите её на рынке (Рынок → Нетраннинг).`, {
                title: 'Программа не куплена',
                kind: 'warning'
            });
            return;
        }
        if (!this.cyberdeck) return;
        if ((this.cyberdeck.programs || []).some(p => p.name === program.name)) {
            await dialogAlert(`Программа «${program.name}» уже установлена в эту деку.`, {
                title: 'Уже установлена',
                kind: 'warning'
            });
            return;
        }
        const cost = getProgramSlotCost(program);
        const used = getUsedSlots(this.cyberdeck);
        if (used + cost > (Number(this.cyberdeck.slots) || 0)) {
            const free = Math.max(0, (Number(this.cyberdeck.slots) || 0) - used);
            await dialogAlert(`Недостаточно слотов: нужно ${cost}, свободно ${free}. Снимите одну из установленных программ или купите деку побольше.`, {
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
            migrateNetrunningState(char);
            const activeId = this.cyberdeck?.id;
            const deck = (char.cyberdecks || []).find(d => d.id === activeId);
            if (deck && this.cyberdeck) {
                deck.programs = this.cyberdeck.programs;
                deck.slots = this.cyberdeck.slots;
                char.activeCyberdeckId = deck.id;
                char.cyberdeck = deck;
            }
            saveCharacter(char);
        }
        this.loadFromCharacter();
        this.render();
        // Генерируем событие для обновления других модулей
        window.dispatchEvent(new Event('characterUpdated'));
    }

    escapeHtml(str) {
        return esc(str);
    }
}
