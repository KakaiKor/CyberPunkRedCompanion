// modules/net-architecture-ui.js
import { loadCharacter, saveCharacter } from '../storage.js';
import { icon } from './ui/icons.js';
import { dialogAlert } from './ui/dialog.js';

const FLOOR_TYPES = {
    PASSWORD: 'password',
    FILE: 'file',
    CONTROL_NODE: 'control_node',
    ICE: 'ice'
};

const TYPE_NAMES = {
    [FLOOR_TYPES.PASSWORD]: '🔒 Пароль',
    [FLOOR_TYPES.FILE]: '📄 Файл',
    [FLOOR_TYPES.CONTROL_NODE]: '🎮 Узел управления',
    [FLOOR_TYPES.ICE]: '💀 Чёрный лёд'
};

// Короткие атмосферные строки для карточки этажа (без шуток и случайных диалогов).
const FLOOR_FLAVOR = {
    [FLOOR_TYPES.PASSWORD]: 'Ледяная стена кода перекрывает канал. Нужен ключ доступа.',
    [FLOOR_TYPES.FILE]: 'Закрытый пакет данных ждёт, пока его вскроют.',
    [FLOOR_TYPES.CONTROL_NODE]: 'Управляющий контур дремлет в ожидании команды.',
    [FLOOR_TYPES.ICE]: 'Лёд не спит: одно неверное действие — и он ударит.'
};

const COMPLEXITY_LABELS = { easy: 'Лёгкая', medium: 'Средняя', hard: 'Тяжёлая' };

const ICE_STATS = {
    "Адская гончая": { perception: 6, reaction: 6, attack: 6, defense: 2, hp: 20, effect: "2d6 урона по мозгу + возгорание" },
    "Аспид": { perception: 4, reaction: 6, attack: 2, defense: 2, hp: 15, effect: "Уничтожает случайную программу" },
    "Блуждающий огонёк": { perception: 4, reaction: 4, attack: 4, defense: 2, hp: 15, effect: "1d6 урона по мозгу, -1 сетевое действие" },
    "Ворон": { perception: 6, reaction: 4, attack: 4, defense: 2, hp: 15, effect: "Делает нецелостной защитную программу + 1d6 урона" },
    "Скорпион": { perception: 2, reaction: 6, attack: 2, defense: 2, hp: 15, effect: "-1d6 к РЕА на час" },
    "Скунс": { perception: 2, reaction: 4, attack: 4, defense: 2, hp: 10, effect: "-2 к подкату" },
    "Лич": { perception: 8, reaction: 2, attack: 6, defense: 2, hp: 25, effect: "-1d6 к ИНТ, РЕФ, ЛВК на час" },
    "Кракен": { perception: 6, reaction: 2, attack: 8, defense: 4, hp: 30, effect: "3d6 урона + блокировка продвижения/отключения на ход" },
    "Великан": { perception: 2, reaction: 2, attack: 8, defense: 4, hp: 25, effect: "3d6 урона + небезопасный выход" },
    "Убийца": { perception: 4, reaction: 8, attack: 6, defense: 2, hp: 20, effect: "4d6 урона программе (если недостаточно – уничтожение)" },
    "Саблезубый": { perception: 8, reaction: 6, attack: 6, defense: 2, hp: 25, effect: "6d6 урона программе (уничтожение)" },
    "Дракон": { perception: 6, reaction: 4, attack: 6, defense: 6, hp: 30, effect: "6d6 урона программе (уничтожение)" }
};

function getRandomFileContent() {
    const files = ["Финансовые отчёты корпорации", "Список сотрудников с допуском", "Чертежи прототипа оружия", "Переписка менеджеров", "Видеозапись с камер наблюдения", "Коды доступа к серверу"];
    return files[Math.floor(Math.random() * files.length)];
}

function getRandomControlNode() {
    const nodes = ["Камеры наблюдения", "Автоматические турели", "Система вентиляции", "Электронные замки дверей", "Лифты", "Система оповещения"];
    return nodes[Math.floor(Math.random() * nodes.length)];
}

function getRandomIceType() {
    return Object.keys(ICE_STATS)[Math.floor(Math.random() * Object.keys(ICE_STATS).length)];
}

function createIceData(iceName) {
    const stats = ICE_STATS[iceName];
    if (!stats) return null;
    return {
        name: iceName,
        perception: stats.perception,
        reaction: stats.reaction,
        attack: stats.attack,
        defense: stats.defense,
        hp: stats.hp,
        maxHp: stats.hp,
        effect: stats.effect,
        isLurking: true,
        inCombat: false
    };
}

// Генерация архитектуры с ответвлениями и полем revealed
export function generateRandomArchitecture(complexity = 'medium', gmMode = false) {
    const slBase = { easy: 6, medium: 8, hard: 10 }[complexity] || 8;
    
    let totalFloors = 0;
    for (let i = 0; i < 3; i++) totalFloors += Math.floor(Math.random() * 6) + 1;
    totalFloors = Math.min(totalFloors, 18);
    
    let branchCount = 0;
    while (Math.random() < 0.4 && branchCount < 5) branchCount++;
    
    let mainFloors = Math.max(2, Math.floor(totalFloors * 0.6));
    let remaining = totalFloors - mainFloors;
    const branchFloorCounts = new Array(branchCount).fill(1);
    remaining -= branchCount;
    for (let i = 0; i < remaining && branchCount > 0; i++) branchFloorCounts[i % branchCount]++;
    
    const generateFloor = (index, branchInfo = null) => {
        let type;
        if (index < 2 && !branchInfo) {
            type = Math.random() < 0.7 ? FLOOR_TYPES.PASSWORD : FLOOR_TYPES.FILE;
        } else {
            const r = Math.random();
            if (r < 0.4) type = FLOOR_TYPES.PASSWORD;
            else if (r < 0.6) type = FLOOR_TYPES.FILE;
            else if (r < 0.75) type = FLOOR_TYPES.CONTROL_NODE;
            else type = FLOOR_TYPES.ICE;
        }
        
        let sl = slBase;
        let content = '';
        let iceData = null;
        
        switch (type) {
            case FLOOR_TYPES.PASSWORD:
                sl = slBase + Math.floor(Math.random() * 4);
                content = `Сложность: ${sl}`;
                break;
            case FLOOR_TYPES.FILE:
                content = `Файл: ${getRandomFileContent()}`;
                break;
            case FLOOR_TYPES.CONTROL_NODE:
                sl = slBase + Math.floor(Math.random() * 3);
                content = `Управляет: ${getRandomControlNode()}`;
                break;
            case FLOOR_TYPES.ICE:
                const iceName = getRandomIceType();
                iceData = createIceData(iceName);
                content = `${iceName} (ЦЕЛ ${iceData.hp})`;
                break;
        }
        
        return {
            id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36),
            index,
            type,
            sl,
            content,
            isResolved: false,
            revealed: false,
            ice: iceData,
            branch: branchInfo
        };
    };
    
    const main = [];
    for (let i = 0; i < mainFloors; i++) {
        const floor = generateFloor(i);
        floor.revealed = (i === 0); // первый этаж открыт
        main.push(floor);
    }
    
    const branches = [];
    let globalIndex = mainFloors;
    for (let b = 0; b < branchCount; b++) {
        const attachAt = Math.floor(Math.random() * (mainFloors - 1)) + 1;
        const branchFloors = [];
        for (let i = 0; i < branchFloorCounts[b]; i++) {
            const floor = generateFloor(globalIndex + i, { branchId: b, attachAt });
            floor.isResolved = false;
            floor.revealed = false;
            branchFloors.push(floor);
        }
        branches.push({
            id: b,
            attachAt: attachAt,
            floors: branchFloors
        });
        globalIndex += branchFloorCounts[b];
    }
    
    return { main, branches, totalFloors, complexity };
}

export class NetArchitectureUI {
    constructor(containerId = 'architectureContainer', gmMode = false) {
        this.container = document.getElementById(containerId);
        if (!this.container) return;
        this.architecture = null;
        this.currentBranch = null;      // null = основная ветка, иначе id ответвления
        this.currentFloorIndex = 0;     // индекс внутри текущей ветки
        this.initiativeQueue = [];
        this.currentTurn = null;
        this.netActionsRemaining = 0;
        this.isCombat = false;
        this.gmMode = gmMode;           // если true – отключаем скрытие этажей
        this.sessionLog = [];           // журнал сеанса для консоли нетраннера
        this.init();

        window.addEventListener('characterUpdated', () => this.render());
    }

    init() {
        this.renderEmpty();
        document.getElementById('genArchitectureBtn')?.addEventListener('click', () => this.generateNew());
        document.getElementById('resetArchitectureBtn')?.addEventListener('click', () => this.reset());
    }

    // === Проверки ===
    checkCharacterExists() {
        const char = loadCharacter();
        if (!char || !char.name) {
            dialogAlert("Персонаж не найден. Сначала создайте персонажа во вкладке «Персонаж» — раздел «Создать персонажа» — или заполните имя и роль.", {
                title: 'Нужен персонаж',
                kind: 'warning'
            });
            return false;
        }
        return true;
    }

    notify(message, opts = {}) {
        return dialogAlert(message, opts);
    }

    // === Журнал сеанса ===
    logEvent(text, tone = 'info') {
        if (!text) return;
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
        this.sessionLog.push({ time, text: String(text), tone });
        if (this.sessionLog.length > 60) this.sessionLog = this.sessionLog.slice(-60);
    }

    logSessionStart() {
        this.sessionLog = [];
        if (!this.architecture) return;
        const complexity = COMPLEXITY_LABELS[this.architecture.complexity] || 'Средняя';
        const total = this.architecture.totalFloors
            || (this.architecture.main.length + (this.architecture.branches || []).reduce((sum, b) => sum + (b.floors?.length || 0), 0));
        this.logEvent(`Канал открыт. Интерфейс ${this.getInterfaceRank()}.`, 'info');
        this.logEvent(`Архитектура: ${total} эт., сложность «${complexity.toLowerCase()}».`, 'info');
        const first = this.getCurrentFloor();
        if (first) {
            this.logEvent(`Сканирую этаж 1 — ${this.getFloorTypeMeta(first.type).label.toLowerCase()}.`, 'info');
        }
    }

    logCurrentLocation(prefix) {
        const loc = this.getLocationParts();
        const floor = this.getCurrentFloor();
        if (!floor) return;
        const typeLabel = this.getFloorTypeMeta(floor.type).label.toLowerCase();
        this.logEvent(`${prefix}: ${loc.branch.toLowerCase()}, ${loc.floor.toLowerCase()} — ${typeLabel}.`, 'info');
    }

    renderSessionLog() {
        if (!this.sessionLog.length) return '';
        const lines = this.sessionLog.map((entry) => {
            const prefix = entry.tone === 'success' ? 'OK' : entry.tone === 'error' ? 'ERR' : entry.tone === 'warn' ? 'WRN' : '>>';
            return `<div class="na-console-line na-console-line--${entry.tone}"><span class="na-console-time">[${entry.time}]</span><span class="na-console-prefix">${prefix}</span><span class="na-console-text">${this.escapeHtml(entry.text)}</span></div>`;
        }).join('');
        const underAttack = this.isCombat;
        return `
            <section class="na-console" aria-label="Журнал сеанса">
                <div class="na-console-head">
                    <span class="na-console-title">${icon('activity', { size: 14 })} Поток сеанса</span>
                    <span class="na-console-status${underAttack ? ' is-danger' : ''}"><i class="na-console-dot"></i>${underAttack ? 'канал под атакой' : 'канал активен'}</span>
                </div>
                <div class="na-console-log" role="log">${lines}<div class="na-console-line na-console-line--prompt"><span class="na-console-cursor" aria-hidden="true"></span>ожидание ввода…</div></div>
            </section>`;
    }

    getFloorTypeMeta(type) {
        if (type === FLOOR_TYPES.PASSWORD) return { cls: 'password', icon: 'lock', label: 'Пароль' };
        if (type === FLOOR_TYPES.CONTROL_NODE) return { cls: 'control', icon: 'gamepad', label: 'Узел управления' };
        if (type === FLOOR_TYPES.ICE) return { cls: 'ice', icon: 'skull', label: 'Чёрный лёд' };
        return { cls: 'file', icon: 'fileText', label: 'Файл' };
    }

    getInterfaceRank() {
        const char = loadCharacter();
        if (!char) return 4;
        return char.interfaceRank || char.roleRank || 4;
    }

    getNetActionsPerTurn() {
        const rank = this.getInterfaceRank();
        if (rank >= 10) return 5;
        if (rank >= 7) return 4;
        if (rank >= 4) return 3;
        return 2;
    }

    computeMaxHp(body, will) {
        const avg = (body + will) / 2;
        return 10 + Math.ceil(avg) * 5;
    }

    getCharacterHP() {
        const char = loadCharacter();
        if (!char) return { current: 0, max: 0, exists: false };
        let maxHp = char.maxHp;
        let currentHp = char.currentHp;
        if (maxHp === undefined) {
            const body = char.baseStats?.BODY ?? char.BODY ?? 6;
            const will = char.baseStats?.WILL ?? char.WILL ?? 6;
            maxHp = this.computeMaxHp(body, will);
        }
        if (currentHp === undefined) currentHp = maxHp;
        return { current: currentHp, max: maxHp, exists: true };
    }

    async applyDamageToCharacter(damage) {
        if (!this.checkCharacterExists()) return false;
        const char = loadCharacter();
        const hp = this.getCharacterHP();
        let newCurrent = Math.max(0, hp.current - damage);
        char.currentHp = newCurrent;
        if (char.maxHp === undefined) char.maxHp = hp.max;
        saveCharacter(char);
        if (newCurrent <= 0) {
            this.logEvent('Связь оборвана. Сознание потеряно.', 'error');
        } else {
            this.logEvent(`Урон по мозгу: −${damage} ПЗ (осталось ${newCurrent}/${hp.max}).`, 'error');
        }
        this.render();
        if (newCurrent <= 0) {
            await this.notify("Персонаж потерял сознание. Нетраннинг прерван.", {
                title: 'Отключение',
                kind: 'error'
            });
            this.reset();
            return false;
        }
        window.dispatchEvent(new Event('characterUpdated'));
        return true;
    }

    rollDice(count, sides) {
        let total = 0;
        for (let i = 0; i < count; i++) total += Math.floor(Math.random() * sides) + 1;
        return total;
    }

    ensureIceData(floor) {
        if (!floor || floor.type !== FLOOR_TYPES.ICE) return;
        if (floor.ice && floor.ice.name && floor.ice.isLurking !== undefined) return;
        const match = floor.content.match(/^([^\(]+)/);
        if (match) {
            const iceName = match[1].trim();
            floor.ice = createIceData(iceName);
        }
        if (!floor.ice) floor.ice = createIceData("Адская гончая");
        floor.content = `${floor.ice.name} (ЦЕЛ ${floor.ice.hp})`;
    }

    // === Генерация и сброс ===
    generateNew() {
        this.architecture = generateRandomArchitecture('medium', this.gmMode);
        this.currentBranch = null;
        this.currentFloorIndex = 0;
        this.resetCombatState();
        this.logSessionStart();
        this.render();
    }

    generateWithComplexity(complexity = 'medium') {
        this.architecture = generateRandomArchitecture(complexity, this.gmMode);
        this.currentBranch = null;
        this.currentFloorIndex = 0;
        this.resetCombatState();
        this.logSessionStart();
        this.render();
    }

    reset() {
        this.architecture = null;
        this.resetCombatState();
        this.sessionLog = [];
        if (this.container?.id === 'netrunnerArchitectureContainer') {
            localStorage.removeItem('player_net_architecture');
        }
        this.renderEmpty();
    }

    resetCombatState() {
        this.initiativeQueue = [];
        this.currentTurn = null;
        this.netActionsRemaining = 0;
        this.isCombat = false;
    }

    renderEmpty() {
        if (!this.container) return;
        const isGm = this.container.id === 'gmVisArchitectureContainer';
        this.container.innerHTML = `
            <div class="na-empty">
                <span class="na-empty-icon">${icon(isGm ? 'map' : 'lock', { size: 28 })}</span>
                <div>
                    <strong>${isGm ? 'Архитектура ещё не создана' : 'Нет загруженной архитектуры'}</strong>
                    <p>${isGm
                        ? 'Выберите сложность и нажмите «Сгенерировать» — этажи и карта сети появятся здесь.'
                        : 'Попросите GM экспортировать архитектуру и загрузите JSON-файл кнопкой «Загрузить архитектуру».'}</p>
                </div>
            </div>`;
    }

    // === Навигация по веткам ===
    getCurrentFloors() {
        if (this.currentBranch === null) return this.architecture?.main || [];
        const branch = this.architecture?.branches?.find(b => b.id === this.currentBranch);
        return branch?.floors || [];
    }

    getCurrentFloor() {
        const floors = this.getCurrentFloors();
        return floors[this.currentFloorIndex];
    }

    isFirstFloor() {
        const idx = this.currentFloorIndex;
        return idx === 0;
    }

    isLastFloor() {
        const floors = this.getCurrentFloors();
        return this.currentFloorIndex === floors.length - 1;
    }

    getLocationString() {
        if (this.currentBranch === null) {
            return `Основная ветка | Этаж ${this.currentFloorIndex+1} / ${this.architecture.main.length}`;
        } else {
            const branch = this.architecture.branches.find(b => b.id === this.currentBranch);
            return `Ответвление (от этажа ${branch.attachAt+1}) | Этаж ${this.currentFloorIndex+1} / ${branch.floors.length}`;
        }
    }

    getLocationParts() {
        if (this.currentBranch === null) {
            return {
                branch: 'Основная ветка',
                floor: `Этаж ${this.currentFloorIndex + 1} / ${this.architecture.main.length}`
            };
        }
        const branch = this.architecture.branches.find(b => b.id === this.currentBranch);
        return {
            branch: branch ? `Ответвление · от этажа ${branch.attachAt + 1}` : 'Ответвление',
            floor: `Этаж ${this.currentFloorIndex + 1} / ${branch ? branch.floors.length : 1}`
        };
    }

    // Открывает следующий этаж в текущей ветке (если есть и он скрыт)
    revealNextFloor() {
        const floors = this.getCurrentFloors();
        const idx = this.currentFloorIndex;
        if (idx + 1 < floors.length && !floors[idx + 1].revealed) {
            floors[idx + 1].revealed = true;
            this.render();
            return true;
        }
        return false;
    }

    // Открывает первый этаж ответвления при входе
    revealBranchFirstFloor(branchId) {
        const branch = this.architecture.branches.find(b => b.id === branchId);
        if (branch && branch.floors.length && !branch.floors[0].revealed) {
            branch.floors[0].revealed = true;
            this.render();
        }
    }

    // Временный следопыт (открывает все этажи)
    // В классе NetArchitectureUI замените метод usePathfinder() на этот:

// Следопыт – открывает несколько следующих этажей в текущей ветке
async usePathfinder() {
    if (!this.architecture) return;
    if (!this.gmMode && !this.checkCharacterExists()) return;

    // Если в бою – проверяем наличие сетевых действий
    if (this.isCombat && this.netActionsRemaining < 1) {
        await this.notify("Сетевых действий на этот ход не осталось — завершите ход или перейдите к действиям льда.", {
            title: 'Недостаточно действий',
            kind: 'warning'
        });
        return;
    }

    const floors = this.getCurrentFloors();
    const currentIdx = this.currentFloorIndex;
    const unrevealedCount = floors.slice(currentIdx + 1).filter(f => !f.revealed).length;
    if (unrevealedCount === 0) {
        await this.notify("Впереди в этой ветке нет скрытых этажей — все уже открыты.", {
            title: 'Следопыт',
            kind: 'info'
        });
        return;
    }

    const interfaceRank = this.getInterfaceRank();
    const bonuses = this.getActiveProgramBonuses();
    const roll = this.rollDice(1, 10);
    const result = interfaceRank + roll + (bonuses.pathfinder || 0);
    
    // Сложность: базовая 8 + текущий этаж (0-индекс)
    // Для ответвлений используем индекс внутри ответвления
    let sl = 8 + currentIdx;
    // Дополнительный модификатор от сложности архитектуры
    const complexityMod = { easy: 0, medium: 2, hard: 4 }[this.architecture.complexity] || 2;
    sl += complexityMod;
    
    if (result >= sl) {
        // Сколько этажей открыть? 1d6, но не больше количества скрытых этажей впереди
        let count = this.rollDice(1, 6);
        count = Math.min(count, unrevealedCount);
        if (count === 0) count = 1;
        
        const opened = this.revealNextFloors(count);
        this.logEvent(`Следопыт: скан вперёд, открыто ${opened} эт. (${result} ≥ ${sl}).`, 'success');
        await this.notify(`Интерфейс ${interfaceRank} + d10(${roll}) + бонус ${bonuses.pathfinder || 0} = ${result} ≥ СЛ ${sl}.\nВы заглянули на ${opened} этаж(ей) вперёд.`, {
            title: 'Следопыт · успех',
            kind: 'success'
        });
        
        if (this.isCombat) {
            this.netActionsRemaining--;
            this.render();
            if (this.netActionsRemaining === 0) this.nextTurn();
        } else {
            this.render();
        }
    } else {
        this.logEvent(`Следопыт: сигнал утонул в шуме (${result} < ${sl}).`, 'warn');
        await this.notify(`Интерфейс ${interfaceRank} + d10(${roll}) + бонус ${bonuses.pathfinder || 0} = ${result} < СЛ ${sl}.\nНичего не удалось разглядеть.`, {
            title: 'Следопыт · провал',
            kind: 'error'
        });
        if (this.isCombat) {
            this.netActionsRemaining--;
            this.render();
            if (this.netActionsRemaining === 0) this.nextTurn();
        }
    }
}

// Открывает указанное количество следующих этажей в текущей ветке
revealNextFloors(count) {
    const floors = this.getCurrentFloors();
    let opened = 0;
    let idx = this.currentFloorIndex + 1;
    while (opened < count && idx < floors.length) {
        if (!floors[idx].revealed) {
            floors[idx].revealed = true;
            opened++;
        }
        idx++;
    }
    return opened;
}

    async moveNext() {
        const floors = this.getCurrentFloors();
        if (this.currentFloorIndex + 1 < floors.length) {
            // Проверяем, что следующий этаж открыт (revealed). Если нет – не пускаем.
            if (floors[this.currentFloorIndex + 1].revealed) {
                this.currentFloorIndex++;
                this.logCurrentLocation('Сдвиг вглубь');
                this.render();
            } else {
                await this.notify("Следующий этаж ещё не открыт. Используйте «Следопыт» или пройдите текущий этаж.", {
                    title: 'Этаж заблокирован',
                    kind: 'warning'
                });
            }
        } else {
            await this.notify("Вы достигли конца этой ветки.", {
                title: 'Тупик',
                kind: 'info'
            });
        }
    }

    async movePrev() {
        if (this.currentFloorIndex > 0) {
            this.currentFloorIndex--;
            this.logCurrentLocation('Отход назад');
            this.render();
        } else {
            await this.notify("Вы в начале ветки — дальше отступать некуда.", {
                title: 'Начало ветки',
                kind: 'info'
            });
        }
    }

    enterBranch(branchId) {
        const branch = this.architecture.branches.find(b => b.id === branchId);
        if (branch && branch.attachAt === this.currentFloorIndex && this.currentBranch === null) {
            this.currentBranch = branchId;
            this.currentFloorIndex = 0;
            this.revealBranchFirstFloor(branchId); // открываем первый этаж ответвления
            this.logCurrentLocation('Вход в ответвление');
            this.render();
        }
    }

    exitToMain() {
        if (this.currentBranch !== null) {
            const branch = this.architecture.branches.find(b => b.id === this.currentBranch);
            this.currentBranch = null;
            this.currentFloorIndex = branch.attachAt;
            this.logCurrentLocation('Возврат на основной путь');
            this.render();
        }
    }

    // === Поиск этажа по ID ===
    findFloorById(floorId) {
        const allFloors = [...this.architecture.main];
        for (const branch of this.architecture.branches) allFloors.push(...branch.floors);
        return allFloors.find(f => f.id === floorId);
    }

    // === Взаимодействие с этажами ===
    async resolvePassword(floorId) {
        const floor = this.findFloorById(floorId);
        if (!floor) return;
        if (!floor.revealed) {
            await this.notify("Этот этаж ещё не открыт.", { title: 'Этаж скрыт', kind: 'warning' });
            return;
        }
        const interfaceRank = this.getInterfaceRank();
        const bonuses = this.getActiveProgramBonuses();
        const roll = this.rollDice(1,10);
        const result = interfaceRank + roll + (bonuses.backdoor || 0);
        const required = floor.sl || 8;
        if (result >= required) {
            floor.isResolved = true;
            this.logEvent(`Бэкдор: защита снята (${result} ≥ ${required}).`, 'success');
            await this.notify(`Интерфейс ${interfaceRank} + d10(${roll}) + бонус ${bonuses.backdoor || 0} = ${result} ≥ ${required}.\nПароль взломан.`, {
                title: 'Бэкдор · успех',
                kind: 'success'
            });
            this.revealNextFloor();
            this.render();
        } else {
            this.logEvent(`Бэкдор: защита устояла (${result} < ${required}).`, 'error');
            await this.notify(`Интерфейс ${interfaceRank} + d10(${roll}) + бонус ${bonuses.backdoor || 0} = ${result} < ${required}.\nПароль устоял — попробуйте ещё раз.`, {
                title: 'Бэкдор · провал',
                kind: 'error'
            });
        }
    }
    
    async readFile(floorId) {
        const floor = this.findFloorById(floorId);
        if (!floor) return;
        if (!floor.revealed) {
            await this.notify("Этот этаж ещё не открыт.", { title: 'Этаж скрыт', kind: 'warning' });
            return;
        }
        const fileLabel = String(floor.content || '').replace(/^Файл:\s*/i, '');
        this.logEvent(`Пакет извлечён: ${fileLabel}.`, 'success');
        await this.notify(floor.content, {
            title: 'Файл прочитан',
            kind: 'info'
        });
        floor.isResolved = true;
        this.revealNextFloor();
        this.render();
    }
    
    async controlNode(floorId) {
        const floor = this.findFloorById(floorId);
        if (!floor) return;
        if (!floor.revealed) {
            await this.notify("Этот этаж ещё не открыт.", { title: 'Этаж скрыт', kind: 'warning' });
            return;
        }
        const nodeLabel = String(floor.content || '').replace(/^Управляет:\s*/i, '');
        this.logEvent(`Узел под контролем: ${nodeLabel}.`, 'success');
        await this.notify(`${floor.content}.\nТеперь вы можете управлять этой системой.`, {
            title: 'Узел под контролем',
            kind: 'success'
        });
        floor.isResolved = true;
        this.revealNextFloor();
        this.render();
    }
    
    async fightIce(floorId) {
        const floor = this.findFloorById(floorId);
        if (!floor) return;
        if (!floor.revealed) {
            await this.notify("Этот этаж ещё не открыт.", { title: 'Этаж скрыт', kind: 'warning' });
            return;
        }
        if (floor.type !== FLOOR_TYPES.ICE) {
            await this.notify("На этом этаже нет чёрного льда.", { title: 'Не лёд', kind: 'info' });
            return;
        }
        if (floor.isResolved) {
            await this.notify("Этот лёд уже уничтожен.", { title: 'Лёд повержен', kind: 'info' });
            return;
        }
        this.ensureIceData(floor);
        if (!floor.ice) {
            await this.notify("Не удалось создать данные о чёрном льде. Попробуйте перегенерировать архитектуру.", {
                title: 'Ошибка', kind: 'error'
            });
            return;
        }
        if (this.isCombat && this.initiativeQueue.some(e => e.type === 'ice' && e.floorId === floor.id)) {
            await this.notify("Вы уже в бою с этим льдом.", { title: 'Сетевой бой', kind: 'warning' });
            return;
        }
        this.enterFloorWithIce(floorId);
    }
    
    async enterFloorWithIce(floorId) {
        const floor = this.findFloorById(floorId);
        if (!floor || floor.type !== FLOOR_TYPES.ICE || floor.isResolved) return;
        if (!floor.revealed) return;
        this.ensureIceData(floor);
        const ice = floor.ice;
        if (!ice) {
            await this.notify("Не удалось создать данные о чёрном льде.", { title: 'Ошибка', kind: 'error' });
            return;
        }
        const interfaceRank = this.getInterfaceRank();
        const bonuses = this.getActiveProgramBonuses();
        if (ice.isLurking) {
            const playerRoll = this.rollDice(1,10);
            const iceRoll = this.rollDice(1,10);
            const playerResult = interfaceRank + playerRoll + (bonuses.reaction || 0);
            const iceReaction = ice.reaction + iceRoll;
            if (iceReaction > playerResult) {
                this.logEvent(`Засада: ${ice.name} атакует первым!`, 'error');
                await this.notify(`${ice.name} затаился и атакует первым!`, {
                    title: 'Засада в сети',
                    kind: 'warning'
                });
                await this.iceAttack(floorId, true);
            } else {
                this.logEvent(`Обнаружен лёд: ${ice.name} (ЦЕЛ ${ice.maxHp}). Инициатива у вас.`, 'warn');
                await this.notify(`Вы заметили ${ice.name} первым и получаете инициативу.`, {
                    title: 'Инициатива',
                    kind: 'success'
                });
            }
        }
        this.initiativeQueue = [];
        this.initiativeQueue.unshift({ type: 'ice', floorId: floorId });
        this.initiativeQueue.unshift({ type: 'player' });
        this.isCombat = true;
        this.currentTurn = this.initiativeQueue[0];
        if (this.currentTurn.type === 'player') {
            this.netActionsRemaining = this.getNetActionsPerTurn();
        } else {
            this.netActionsRemaining = 0;
            await this.iceAttack(floorId, false);
        }
        this.render();
    }

    async iceAttack(floorId, isFreeAttack = false) {
        const floor = this.findFloorById(floorId);
        if (!floor || floor.type !== FLOOR_TYPES.ICE) return;
        this.ensureIceData(floor);
        const ice = floor.ice;
        if (!ice) return;
        if (!this.checkCharacterExists()) return;

        const interfaceRank = this.getInterfaceRank();
        const bonuses = this.getActiveProgramBonuses();
        const iceRoll = this.rollDice(1,10);
        const playerRoll = this.rollDice(1,10);
        const iceResult = ice.attack + iceRoll;
        const playerResult = interfaceRank + playerRoll + (bonuses.reaction || 0);

        let damage = 0;
        if (ice.effect.includes('2d6')) damage = this.rollDice(2,6);
        else if (ice.effect.includes('3d6')) damage = this.rollDice(3,6);
        else if (ice.effect.includes('1d6')) damage = this.rollDice(1,6);
        else damage = this.rollDice(2,6);

        if (bonuses.damageReduction) {
            const oldDamage = damage;
            damage = Math.max(1, damage - bonuses.damageReduction);
            if (damage !== oldDamage) {
                this.logEvent(`Доспехи: урон ${oldDamage} → ${damage}.`, 'info');
                await this.notify(`Доспехи снизили урон с ${oldDamage} до ${damage}.`, {
                    title: 'Защита программ',
                    kind: 'info'
                });
            }
        }

        if (bonuses.shieldActive && iceResult > playerResult) {
            this.logEvent(`Щит поглотил атаку ${ice.name}.`, 'success');
            await this.notify(`Щит заблокировал урон от ${ice.name}!`, {
                title: 'Щит поглотил атаку',
                kind: 'success'
            });
            this.deactivateShield();
            if (!isFreeAttack && this.isCombat) this.nextTurn();
            return;
        }

        if (iceResult > playerResult) {
            this.logEvent(`Атака ${ice.name}: ${damage} урона по мозгу.`, 'error');
            await this.notify(`${ice.name} атакует! Урон: ${damage} по мозгу.`, {
                title: 'Атака чёрного льда',
                kind: 'error'
            });
            await this.applyDamageToCharacter(damage);
        } else {
            this.logEvent(`Уклонение от ${ice.name}.`, 'success');
            await this.notify(`Вы уклонились от атаки ${ice.name}.`, {
                title: 'Уклонение',
                kind: 'success'
            });
        }
        if (!isFreeAttack && this.isCombat) this.nextTurn();
    }

    async useDischarge(floorId) {
        if (this.netActionsRemaining < 1) {
            await this.notify("Сетевых действий на этот ход не осталось.", { title: 'Недостаточно действий', kind: 'warning' });
            return;
        }
        const floor = this.findFloorById(floorId);
        if (!floor || floor.type !== FLOOR_TYPES.ICE) return;
        this.ensureIceData(floor);
        const ice = floor.ice;
        if (!ice) return;
        const interfaceRank = this.getInterfaceRank();
        const playerRoll = this.rollDice(1,10);
        const iceRoll = this.rollDice(1,10);
        const playerResult = interfaceRank + playerRoll;
        const iceDefense = ice.defense + iceRoll;
        if (playerResult > iceDefense) {
            const damage = this.rollDice(1,6);
            ice.hp -= damage;
            this.logEvent(`Разряд: ${damage} урона ${ice.name}, осталось ЦЕЛ ${Math.max(0, ice.hp)}.`, 'success');
            await this.notify(`Разряд нанёс ${damage} урона ${ice.name}. Осталось ЦЕЛ: ${Math.max(0, ice.hp)}.`, {
                title: 'Разряд · попадание',
                kind: 'success'
            });
            if (ice.hp <= 0) {
                this.logEvent(`Лёд уничтожен: ${ice.name}.`, 'success');
                await this.notify(`${ice.name} уничтожен!`, { title: 'Лёд повержен', kind: 'success' });
                floor.isResolved = true;
                this.revealNextFloor();
                this.endCombatOnFloor(floorId);
                this.render();
                return;
            }
        } else {
            this.logEvent(`Разряд: промах (${playerResult} ≤ ${iceDefense}).`, 'error');
            await this.notify(`Разряд не попал: ${interfaceRank} + d10(${playerRoll}) = ${playerResult} ≤ ${iceDefense}.`, {
                title: 'Разряд · промах',
                kind: 'error'
            });
        }
        this.netActionsRemaining--;
        this.render();
        if (this.netActionsRemaining === 0) this.nextTurn();
    }

    async useEscape(floorId) {
        if (this.netActionsRemaining < 1) {
            await this.notify("Сетевых действий на этот ход не осталось.", { title: 'Недостаточно действий', kind: 'warning' });
            return;
        }
        const floor = this.findFloorById(floorId);
        if (!floor || floor.type !== FLOOR_TYPES.ICE) return;
        this.ensureIceData(floor);
        const ice = floor.ice;
        if (!ice) return;
        const interfaceRank = this.getInterfaceRank();
        const playerRoll = this.rollDice(1,10);
        const iceRoll = this.rollDice(1,10);
        const playerResult = interfaceRank + playerRoll;
        const icePerception = ice.perception + iceRoll;
        if (playerResult > icePerception) {
            this.logEvent(`Подкат: выход из боя с ${ice.name}, шаг назад.`, 'success');
            await this.notify(`Вы ускользнули от ${ice.name} на предыдущий этаж.`, {
                title: 'Подкат · успех',
                kind: 'success'
            });
            if (this.currentFloorIndex > 0) {
                this.currentFloorIndex--;
                this.render();
            }
            this.endCombatOnFloor(floorId);
        } else {
            this.logEvent(`Подкат не удался — ${ice.name} атакует.`, 'error');
            await this.notify(`Не удалось ускользнуть. ${ice.name} атакует!`, {
                title: 'Подкат · провал',
                kind: 'error'
            });
            await this.iceAttack(floorId, false);
        }
        this.netActionsRemaining--;
        this.render();
    }

    async useProgram(floorId, programName) {
        if (this.netActionsRemaining < 1) {
            await this.notify("Сетевых действий на этот ход не осталось.", { title: 'Недостаточно действий', kind: 'warning' });
            return;
        }
        const floor = this.findFloorById(floorId);
        if (!floor || floor.type !== FLOOR_TYPES.ICE) return;
        this.ensureIceData(floor);
        const ice = floor.ice;
        if (!ice) return;
        const program = this.getActivePrograms().find(p => p.name === programName && p.type === 'атакующая');
        if (!program) {
            await this.notify("Программа не найдена или не является атакующей.", {
                title: 'Программа недоступна',
                kind: 'warning'
            });
            return;
        }
        const interfaceRank = this.getInterfaceRank();
        const playerRoll = this.rollDice(1,10);
        const iceRoll = this.rollDice(1,10);
        const playerResult = interfaceRank + (program.atk || 0) + playerRoll;
        const iceDefense = ice.defense + iceRoll;
        if (playerResult > iceDefense) {
            let damage = 0;
            if (program.damage) {
                const [count, sides] = program.damage.split('d').map(Number);
                damage = this.rollDice(count, sides);
            } else {
                damage = this.rollDice(2,6);
            }
            ice.hp -= damage;
            this.logEvent(`${program.name}: ${damage} урона ${ice.name}, осталось ЦЕЛ ${Math.max(0, ice.hp)}.`, 'success');
            await this.notify(`${program.name} нанёс ${damage} урона ${ice.name}. Осталось ЦЕЛ: ${Math.max(0, ice.hp)}.`, {
                title: 'Атака программы',
                kind: 'success'
            });
            if (ice.hp <= 0) {
                this.logEvent(`Лёд уничтожен: ${ice.name}.`, 'success');
                await this.notify(`${ice.name} уничтожен!`, { title: 'Лёд повержен', kind: 'success' });
                floor.isResolved = true;
                this.revealNextFloor();
                this.endCombatOnFloor(floorId);
                this.render();
                return;
            }
        } else {
            this.logEvent(`${program.name}: промах (${playerResult} ≤ ${iceDefense}).`, 'error');
            await this.notify(`Программа ${program.name} не попала: ${playerResult} ≤ ${iceDefense}.`, {
                title: 'Промах',
                kind: 'error'
            });
        }
        this.netActionsRemaining--;
        this.render();
        if (this.netActionsRemaining === 0) this.nextTurn();
    }

    nextTurn() {
        if (!this.initiativeQueue.length) return;
        const current = this.initiativeQueue.shift();
        this.initiativeQueue.push(current);
        this.currentTurn = this.initiativeQueue[0];
        if (this.currentTurn.type === 'player') {
            this.netActionsRemaining = this.getNetActionsPerTurn();
            this.render();
            this.updateActionButtons(true);
        } else if (this.currentTurn.type === 'ice') {
            this.netActionsRemaining = 0;
            this.render();
            this.updateActionButtons(false);
            this.iceAttack(this.currentTurn.floorId, false);
        }
    }

    endCombatOnFloor(floorId) {
        this.initiativeQueue = this.initiativeQueue.filter(e => !(e.type === 'ice' && e.floorId === floorId));
        if (this.initiativeQueue.length === 0) {
            this.isCombat = false;
            this.currentTurn = null;
        } else {
            this.currentTurn = this.initiativeQueue[0];
        }
    }

    updateActionButtons(enable) {
        const btns = this.container.querySelectorAll('.action-discharge, .action-escape, .action-program-use');
        btns.forEach(btn => {
            if (enable) btn.removeAttribute('disabled');
            else btn.setAttribute('disabled', 'disabled');
        });
    }

    // === Программы ===
    getActivePrograms() {
        const char = loadCharacter();
        if (!char?.cyberdeck?.programs) return [];
        return char.cyberdeck.programs.filter(p => p.active);
    }

    getActiveAttackPrograms() {
        const programs = this.getActivePrograms().filter(p => p.type === 'атакующая');
        if (programs.length === 0) {
            return [{
                name: "Меч (тестовая)",
                type: "атакующая",
                atk: 1,
                damage: "3d6",
                effect: "Тестовая программа, наносит 3d6 урона"
            }];
        }
        return programs;
    }

    getActiveProgramBonuses() {
        const active = this.getActivePrograms();
        let bonuses = { backdoor: 0, pathfinder: 0, cloak: 0, reaction: 0, damageReduction: 0, shieldActive: false, flakActive: false };
        for (let p of active) {
            if (p.name === "Червь") bonuses.backdoor += 2;
            if (p.name === "Увидимся") bonuses.pathfinder += 2;
            if (p.name === "Ластик") bonuses.cloak += 2;
            if (p.name === "Быстрый Гонзалес") bonuses.reaction += 2;
            if (p.name === "Доспехи") bonuses.damageReduction = 4;
            if (p.name === "Щит") bonuses.shieldActive = true;
            if (p.name === "Зенитный огонь") bonuses.flakActive = true;
        }
        return bonuses;
    }

    deactivateShield() {
        const char = loadCharacter();
        if (!char?.cyberdeck?.programs) return;
        const shieldProg = char.cyberdeck.programs.find(p => p.name === "Щит" && p.active);
        if (shieldProg) {
            shieldProg.active = false;
            saveCharacter(char);
            if (window.netrunnerInterface) window.netrunnerInterface.render();
            window.dispatchEvent(new Event('characterUpdated'));
        }
    }

    // === Иконка для этажа ===
    getFloorIcon(type) {
        if (type === FLOOR_TYPES.PASSWORD) return '🔒';
        if (type === FLOOR_TYPES.CONTROL_NODE) return '🎮';
        if (type === FLOOR_TYPES.ICE) return '💀';
        return '📄';
    }

    // === Рендер текущего этажа (с учётом скрытия) ===
    renderFloorCard(floor) {
        if (!floor) {
            return `<div class="na-floor na-floor--error">${icon('info', { size: 18 })}<div><strong>Этаж не найден</strong><p>Попробуйте вернуться на основной путь или перегенерировать архитектуру.</p></div></div>`;
        }
        if (!this.gmMode && !floor.revealed) {
            return `<div class="na-floor na-floor--locked">
                        <span class="na-floor-locked-icon">${icon('lock', { size: 22 })}</span>
                        <div>
                            <strong>Этаж скрыт</strong>
                            <p>Используйте «Следопыт» или пройдите предыдущий этаж, чтобы открыть его.</p>
                        </div>
                    </div>`;
        }
        const meta = this.getFloorTypeMeta(floor.type);
        const resolved = !!floor.isResolved;
        const floorNumber = floor.index !== undefined ? floor.index + 1 : '?';
        const chips = [];
        if ((floor.type === FLOOR_TYPES.PASSWORD || floor.type === FLOOR_TYPES.CONTROL_NODE) && floor.sl) {
            chips.push(`<span class="na-chip">СЛ ${this.escapeHtml(String(floor.sl))}</span>`);
        }
        let iceBlock = '';
        if (floor.type === FLOOR_TYPES.ICE && floor.ice) {
            const ice = floor.ice;
            const hp = Math.max(0, ice.hp ?? ice.maxHp ?? 0);
            const maxHp = ice.maxHp ?? hp;
            chips.push(`<span class="na-chip na-chip--danger">АТК ${this.escapeHtml(String(ice.attack ?? '—'))}</span>`);
            chips.push(`<span class="na-chip na-chip--danger">ЗАЩ ${this.escapeHtml(String(ice.defense ?? '—'))}</span>`);
            iceBlock = `
                <div class="na-ice">
                    <div class="na-ice-head">
                        <span class="na-ice-icon">${icon('skull', { size: 16 })}</span>
                        <div>
                            <strong>${this.escapeHtml(ice.name || 'Чёрный лёд')}</strong>
                            <span class="na-ice-hp">ЦЕЛ ${hp} / ${maxHp}</span>
                        </div>
                        <div class="na-ice-bar"><span style="width:${maxHp ? Math.round((hp / maxHp) * 100) : 0}%"></span></div>
                    </div>
                    ${ice.effect ? `<p class="na-ice-effect">${this.escapeHtml(ice.effect)}</p>` : ''}
                </div>`;
        }

        let html = `
            <article class="na-floor na-floor--${resolved ? 'resolved' : 'active'} na-floor--${meta.cls}" data-id="${floor.id}">
                <div class="na-floor-head">
                    <span class="na-floor-index">Этаж ${floorNumber}</span>
                    <span class="na-floor-type">${icon(meta.icon, { size: 14 })} ${meta.label}</span>
                    ${resolved
                        ? `<span class="na-floor-status na-floor-status--done">${icon('check', { size: 12 })} Преодолён</span>`
                        : `<span class="na-floor-status">${icon('activity', { size: 12 })} Активен</span>`}
                </div>
                <div class="na-floor-body">
                    <p class="na-floor-desc">${this.escapeHtml(floor.content)}</p>
                    <p class="na-floor-flavor">${this.escapeHtml(resolved ? 'Канал чист — можно двигаться дальше.' : (FLOOR_FLAVOR[floor.type] || ''))}</p>
                    ${chips.length ? `<div class="na-floor-chips">${chips.join('')}</div>` : ''}
                    ${iceBlock}
                </div>`;

        if (!resolved) {
            if (floor.type === FLOOR_TYPES.ICE) {
                if (!this.isCombat || !this.initiativeQueue.some(e => e.type === 'ice' && e.floorId === floor.id)) {
                    html += `<div class="na-floor-actions"><button type="button" class="na-btn na-btn--danger action-fight" data-id="${floor.id}">${icon('crosshair', { size: 14 })} Вступить в бой</button></div>`;
                } else {
                    const attackingPrograms = this.getActiveAttackPrograms();
                    let programSelectHtml = `<select class="program-select na-select" data-id="${floor.id}" aria-label="Атакующая программа">`;
                    programSelectHtml += '<option value="">— Выберите программу —</option>';
                    attackingPrograms.forEach(p => {
                        programSelectHtml += `<option value="${this.escapeHtml(p.name)}" data-atk="${p.atk || 0}">${this.escapeHtml(p.name)} (АТК ${p.atk || 0})</option>`;
                    });
                    programSelectHtml += '</select>';
                    html += `<div class="na-floor-actions na-floor-actions--combat">
                                <button type="button" class="na-btn na-btn--primary action-discharge" data-id="${floor.id}">${icon('zap', { size: 14 })} Разряд <span>1 действие</span></button>
                                <button type="button" class="na-btn na-btn--ghost action-escape" data-id="${floor.id}">${icon('rotateCcw', { size: 14 })} Подкат <span>1 действие</span></button>
                                <div class="na-program-action">
                                    ${programSelectHtml}
                                    <button type="button" class="na-btn na-btn--accent action-program-use" data-id="${floor.id}">${icon('cpu', { size: 14 })} Применить <span>1 действие</span></button>
                                </div>
                            </div>`;
                }
            } else if (floor.type === FLOOR_TYPES.PASSWORD) {
                html += `<div class="na-floor-actions"><button type="button" class="na-btn na-btn--primary action-backdoor" data-id="${floor.id}">${icon('lock', { size: 14 })} Взломать</button></div>`;
            } else if (floor.type === FLOOR_TYPES.FILE) {
                html += `<div class="na-floor-actions"><button type="button" class="na-btn na-btn--primary action-read" data-id="${floor.id}">${icon('fileText', { size: 14 })} Прочитать</button></div>`;
            } else if (floor.type === FLOOR_TYPES.CONTROL_NODE) {
                html += `<div class="na-floor-actions"><button type="button" class="na-btn na-btn--primary action-control" data-id="${floor.id}">${icon('gamepad', { size: 14 })} Захватить</button></div>`;
            }
        }
        html += `</article>`;
        return html;
    }

    renderCombatPanel(hpText, interfaceRank, netActions) {
        if (!this.isCombat) return '';
        const queueHtml = this.initiativeQueue
            .map(e => e.type === 'player'
                ? `<span class="na-queue-item na-queue-item--player">Вы</span>`
                : `<span class="na-queue-item na-queue-item--ice">${icon('skull', { size: 11 })} Лёд</span>`)
            .join('<span class="na-queue-arrow">→</span>');
        return `
            <section class="na-combat">
                <div class="na-combat-head">
                    <span class="na-combat-title">${icon('crosshair', { size: 15 })} Сетевой бой</span>
                    <span class="na-turn-badge${this.currentTurn?.type === 'player' ? ' is-player' : ' is-ice'}">
                        Ход: ${this.currentTurn?.type === 'player' ? 'Вы' : 'Чёрный лёд'}
                    </span>
                </div>
                <div class="na-combat-stats">
                    <div class="na-combat-stat"><span>Интерфейс</span><strong>${interfaceRank}</strong></div>
                    <div class="na-combat-stat"><span>Здоровье</span><strong>${hpText}</strong></div>
                    <div class="na-combat-stat na-combat-stat--accent"><span>Осталось действий</span><strong>${this.netActionsRemaining} <small>/ ${netActions}</small></strong></div>
                </div>
                <div class="na-combat-queue">
                    <span class="na-combat-label">Очередь ходов</span>
                    <div class="na-queue">${queueHtml}</div>
                </div>
            </section>`;
    }

    renderMinimap() {
        if (!this.architecture || !this.architecture.main) return '';
        const mainFloors = this.architecture.main;
        const branches = this.architecture.branches || [];
        const totalFloors = mainFloors.length + branches.reduce((sum, b) => sum + (b.floors?.length || 0), 0);

        const nodeHtml = (attrs, statusClass, hidden, type) => {
            const meta = this.getFloorTypeMeta(type);
            const iconName = hidden ? 'lock' : meta.icon;
            const title = hidden ? 'Этаж скрыт' : meta.label;
            return `<button type="button" class="na-map-node minimap-node-circle ${statusClass}" ${attrs} title="${title}" aria-label="${title}">${icon(iconName, { size: 15 })}</button>`;
        };

        const rows = mainFloors.map((floor, i) => {
            const isCurrent = (this.currentBranch === null && this.currentFloorIndex === i);
            const isResolved = !!floor.isResolved;
            const hidden = !this.gmMode && !floor.revealed;
            const meta = this.getFloorTypeMeta(floor.type);
            let statusClass = '';
            if (isCurrent) statusClass = 'current';
            else if (isResolved) statusClass = 'resolved';
            if (floor.type === FLOOR_TYPES.ICE && !isResolved) statusClass += ' ice';
            if (hidden) statusClass += ' hidden';

            const attached = branches.filter(b => b.attachAt === i);
            const subHtml = attached.map(branch => `
                <div class="na-map-subbranch">
                    <span class="na-map-subbranch-label">${icon('folder', { size: 11 })} Ответвление · ${branch.floors.length} эт.</span>
                    <div class="na-map-subnodes">
                        ${branch.floors.map((bFloor, j) => {
                            const isCurrentBranch = (this.currentBranch === branch.id && this.currentFloorIndex === j);
                            const isResolvedBranch = !!bFloor.isResolved;
                            const bHidden = !this.gmMode && !bFloor.revealed;
                            let bStatus = '';
                            if (isCurrentBranch) bStatus = 'current';
                            else if (isResolvedBranch) bStatus = 'resolved';
                            if (bFloor.type === FLOOR_TYPES.ICE && !isResolvedBranch) bStatus += ' ice';
                            if (bHidden) bStatus += ' hidden';
                            return nodeHtml(`data-type="branch" data-branch="${branch.id}" data-index="${j}"`, `na-map-node--small ${bStatus}`, bHidden, bFloor.type);
                        }).join('<span class="na-map-subarrow">→</span>')}
                    </div>
                </div>`).join('');

            return `
                <div class="na-map-row${isCurrent ? ' is-current' : ''}">
                    <div class="na-map-rail">
                        ${nodeHtml(`data-type="main" data-index="${i}"`, statusClass, hidden, floor.type)}
                        ${i < mainFloors.length - 1 ? '<span class="na-map-line"></span>' : ''}
                    </div>
                    <div class="na-map-body">
                        <div class="na-map-info">
                            <span class="na-map-floor">Этаж ${floor.index !== undefined ? floor.index + 1 : i + 1}</span>
                            <span class="na-map-type">${hidden ? 'Скрыто' : meta.label}${isResolved ? ' · пройден' : ''}</span>
                        </div>
                        ${subHtml}
                    </div>
                </div>`;
        }).join('');

        return `
            <div class="na-map minimap-network">
                <div class="na-map-head">
                    <h4>${icon('map', { size: 15 })} Карта сети</h4>
                    <span class="na-map-count">${totalFloors} эт.</span>
                </div>
                <div class="na-map-column">${rows}</div>
                <div class="na-map-legend">
                    <span class="na-legend"><i class="na-legend-dot na-legend-dot--current"></i>Текущий</span>
                    <span class="na-legend"><i class="na-legend-dot na-legend-dot--resolved"></i>Пройден</span>
                    <span class="na-legend"><i class="na-legend-dot na-legend-dot--ice"></i>Чёрный лёд</span>
                </div>
            </div>`;
    }

    render() {
        if (!this.container) return;
        if (!this.architecture || !this.architecture.main?.length) {
            this.renderEmpty();
            return;
        }
        const currentFloor = this.getCurrentFloor();
        if (!currentFloor) {
            this.renderEmpty();
            return;
        }
        const hpData = this.getCharacterHP();
        const hpText = hpData.exists ? `${hpData.current} / ${hpData.max}` : 'Нет персонажа';
        const hpLow = hpData.exists && hpData.max > 0 && hpData.current <= hpData.max * 0.25;
        const interfaceRank = this.getInterfaceRank();
        const netActions = this.getNetActionsPerTurn();
        const loc = this.getLocationParts();
        const complexityLabels = { easy: 'Лёгкая', medium: 'Средняя', hard: 'Тяжёлая' };
        const complexity = complexityLabels[this.architecture.complexity] || 'Средняя';
        const totalFloors = this.architecture.totalFloors
            || (this.architecture.main.length + (this.architecture.branches || []).reduce((sum, b) => sum + (b.floors?.length || 0), 0));

        const hud = `
            <div class="na-hud">
                <div class="na-hud-item">
                    <span class="na-hud-icon">${icon('cpu', { size: 15 })}</span>
                    <div><span>Интерфейс</span><strong>${interfaceRank}</strong></div>
                </div>
                <div class="na-hud-item na-hud-item--accent">
                    <span class="na-hud-icon">${icon('zap', { size: 15 })}</span>
                    <div><span>Сетевых действий</span><strong>${netActions} <small>за ход</small></strong></div>
                </div>
                <div class="na-hud-item${hpLow ? ' na-hud-item--danger' : ''}">
                    <span class="na-hud-icon">${icon('heart', { size: 15 })}</span>
                    <div><span>Здоровье</span><strong>${hpText}</strong></div>
                </div>
                <div class="na-hud-item">
                    <span class="na-hud-icon">${icon('map', { size: 15 })}</span>
                    <div><span>Архитектура</span><strong>${totalFloors} эт. <small>· ${complexity}</small></strong></div>
                </div>
            </div>`;

        const nav = `
            <div class="na-nav">
                <button type="button" class="na-btn na-btn--ghost nav-prev" ${this.isFirstFloor() ? 'disabled' : ''}>${icon('chevronLeft', { size: 15 })} Назад</button>
                <div class="na-nav-location">
                    <span class="na-nav-branch">${loc.branch}</span>
                    <strong class="na-nav-floor">${loc.floor}</strong>
                </div>
                <button type="button" class="na-btn na-btn--ghost nav-next" ${this.isLastFloor() ? 'disabled' : ''}>Вперёд ${icon('chevronRight', { size: 15 })}</button>
                <button type="button" class="na-btn na-btn--accent pathfinder-btn">${icon('search', { size: 14 })} Следопыт</button>
            </div>`;

        let main = nav + this.renderFloorCard(currentFloor);

        if (this.currentBranch === null) {
            const branchesHere = (this.architecture.branches || []).filter(b => b.attachAt === this.currentFloorIndex);
            if (branchesHere.length) {
                main += `
                    <div class="na-branches">
                        <h4>${icon('folder', { size: 15 })} Ответвления на этом этаже</h4>
                        <div class="na-branch-buttons">
                            ${branchesHere.map(branch => `
                                <button type="button" class="na-btn na-btn--branch enter-branch" data-branch="${branch.id}">
                                    ${icon('folder', { size: 14 })} Войти в ответвление <span>${branch.floors.length} эт.</span>
                                </button>`).join('')}
                        </div>
                    </div>`;
            }
        }

        if (this.currentBranch !== null) {
            main += `
                <div class="na-exit-branch">
                    <button type="button" class="na-btn na-btn--ghost exit-branch">${icon('chevronLeft', { size: 14 })} Вернуться на основной путь</button>
                </div>`;
        }

        main += this.renderCombatPanel(hpText, interfaceRank, netActions);
        main += this.renderSessionLog();

        this.container.innerHTML = `
            <div class="na-shell">
                ${hud}
                <div class="na-layout">
                    <div class="na-main">${main}</div>
                    <aside class="na-side">${this.renderMinimap()}</aside>
                </div>
            </div>`;
        this.attachEvents();

        const logEl = this.container.querySelector('.na-console-log');
        if (logEl) logEl.scrollTop = logEl.scrollHeight;

        // Сохраняем прогресс архитектуры игрока между перезагрузками
        if (this.container.id === 'netrunnerArchitectureContainer') {
            window.dispatchEvent(new CustomEvent('architectureUpdated', {
                detail: {
                    architecture: this.architecture,
                    currentBranch: this.currentBranch,
                    currentFloorIndex: this.currentFloorIndex,
                    gmMode: this.gmMode
                }
            }));
        }
    }
    
    attachEvents() {
        const prevBtn = this.container.querySelector('.nav-prev');
        const nextBtn = this.container.querySelector('.nav-next');
        if (prevBtn) prevBtn.addEventListener('click', () => this.movePrev());
        if (nextBtn) nextBtn.addEventListener('click', () => this.moveNext());
        
        const pathfinderBtn = this.container.querySelector('.pathfinder-btn');
        if (pathfinderBtn) pathfinderBtn.addEventListener('click', () => this.usePathfinder());
        
        this.container.querySelectorAll('.enter-branch').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const branchId = parseInt(btn.dataset.branch);
                this.enterBranch(branchId);
            });
        });
        
        const exitBtn = this.container.querySelector('.exit-branch');
        if (exitBtn) exitBtn.addEventListener('click', () => this.exitToMain());
        
        // Обработчики действий с этажами (по id)
        this.container.querySelectorAll('.action-backdoor').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const floorId = btn.dataset.id;
                this.resolvePassword(floorId);
            });
        });
        this.container.querySelectorAll('.action-read').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const floorId = btn.dataset.id;
                this.readFile(floorId);
            });
        });
        this.container.querySelectorAll('.action-control').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const floorId = btn.dataset.id;
                this.controlNode(floorId);
            });
        });
        this.container.querySelectorAll('.action-fight').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const floorId = btn.dataset.id;
                this.fightIce(floorId);
            });
        });
        this.container.querySelectorAll('.action-discharge').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const floorId = btn.dataset.id;
                this.useDischarge(floorId);
            });
        });
        this.container.querySelectorAll('.action-escape').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const floorId = btn.dataset.id;
                this.useEscape(floorId);
            });
        });
        this.container.querySelectorAll('.action-program-use').forEach(btn => {
            btn.addEventListener('click', async () => {
                const floorId = btn.dataset.id;
                const select = this.container.querySelector(`.program-select[data-id="${floorId}"]`);
                if (!select) return;
                const programName = select.value;
                if (!programName) {
                    await this.notify("Выберите атакующую программу из списка.", {
                        title: 'Программа не выбрана',
                        kind: 'warning'
                    });
                    select.focus();
                    return;
                }
                this.useProgram(floorId, programName);
            });
        });
        
        // Обработчики кликов по миникарте
        this.container.querySelectorAll('.minimap-node-circle[data-type="main"]').forEach(node => {
            node.addEventListener('click', async () => {
                const index = parseInt(node.dataset.index, 10);
                if (this.architecture.main[index] && (this.gmMode || this.architecture.main[index].revealed)) {
                    this.currentBranch = null;
                    this.currentFloorIndex = index;
                    this.render();
                } else {
                    await this.notify("Этот этаж ещё не открыт. Используйте «Следопыт» или пройдите предыдущий этаж.", {
                        title: 'Этаж скрыт',
                        kind: 'warning'
                    });
                }
            });
        });
        this.container.querySelectorAll('.minimap-node-circle[data-type="branch"]').forEach(node => {
            node.addEventListener('click', async () => {
                const branchId = parseInt(node.dataset.branch, 10);
                const index = parseInt(node.dataset.index, 10);
                const branch = this.architecture.branches.find(b => b.id === branchId);
                if (branch && branch.floors[index] && (this.gmMode || branch.floors[index].revealed)) {
                    this.currentBranch = branchId;
                    this.currentFloorIndex = index;
                    this.render();
                } else {
                    await this.notify("Этот этаж ещё не открыт. Войдите в ответвление, чтобы открыть первый этаж.", {
                        title: 'Этаж скрыт',
                        kind: 'warning'
                    });
                }
            });
        });
    }
    
    exportToJSON() {
        if (!this.architecture) return null;
        const data = {
            architecture: this.architecture,
            currentBranch: this.currentBranch,
            currentFloorIndex: this.currentFloorIndex,
            gmMode: this.gmMode,
            timestamp: Date.now()
        };
        return JSON.stringify(data, null, 2);
    }
    
    importFromJSON(jsonString) {
        try {
            const data = JSON.parse(jsonString);
            if (data.architecture && data.architecture.main && Array.isArray(data.architecture.main)) {
                this.architecture = data.architecture;
                this.currentBranch = data.currentBranch !== undefined ? data.currentBranch : null;
                this.currentFloorIndex = data.currentFloorIndex || 0;
                // Режим мастера определяется только панелью, в которую импортируют файл,
                // а не полем из JSON (иначе игрок получил бы все скрытые этажи).
                this.gmMode = this.container?.id === 'gmVisArchitectureContainer';
                // Сброс флагов боя
                this.resetCombatState();
                this.logSessionStart();
                this.render();
                return true;
            }
        } catch(e) {
            console.error('Ошибка импорта архитектуры', e);
        }
        return false;
    }

    escapeHtml(str) {
        if (!str) return '';
        return str.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
    }
}