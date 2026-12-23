// modules/character-helper.js
import { getHP } from '../utils.js';
import { saveCharacter, loadCharacter } from '../storage.js';
import { detailedCyberware, armors, rangedWeapons, meleeWeapons, gearItems } from '../data.js';
import { getImplantWeapons, findImplantWeapon } from '../data/implant-weapons.js';
import { computeHumanity, syncCharacterHumanity } from './humanity-rules.js';
import { rolesData } from '../data/roles-data.js';
import { skillDescriptions } from '../data/skills-descriptions.js';   // [TIP]
import { roleTemplates } from '../data/skills-data.js';       
import { icon } from './ui/icons.js';
import { dialogAlert } from './ui/dialog.js';
import { openDamageDialog, showDamageOutcome } from './combat/damage-dialog.js';

const STAT_NAMES = {
    INT: 'ИНТ',
    REF: 'РЕФ',
    DEX: 'ЛВК',
    TECH: 'ТЕХ',
    COOL: 'КРУТ',
    WILL: 'ВОЛЯ',
    LUCK: 'УДЧ',
    MOVE: 'СКО',
    BODY: 'ТЕЛО',
    EMP: 'ЭМП'
};

export class CharacterHelper {
    constructor() {
        this.buildStatsGrid();
        document.getElementById('randomStatsBtn')?.addEventListener('click', () => this.randomStats());
        document.getElementById('calcCharBtn')?.addEventListener('click', () => this.calcDerived());
        document.getElementById('saveCharBtn')?.addEventListener('click', () => this.save());
        document.getElementById('loadCharBtn')?.addEventListener('click', () => this.load());
        document.getElementById('buildCharCardBtn')?.addEventListener('click', () => this.generateStreetRatCharacter());

        window.addEventListener('characterUpdated', () => this.displaySavedCharacterCard());
    }
    
    // НОВЫЙ МЕТОД – применяет модификаторы имплантов к базовым характеристикам
    applyCyberwareModifiers(baseStats, cyberwareList) {
        if (!baseStats) return {};
        const result = { ...baseStats };
        const implantModifiers = {
            "Керензиков": { initiative: 2 },
            "Искусственные мышцы и усиленные кости": { BODY: 2, maxBody: 10 },
            "Эндоскелет Сигма": { replaceBody: true, bodyValue: 12 },
            "Эндоскелет Бета": { replaceBody: true, bodyValue: 14 },
            "Роликовая стопа": { movement: 6 },
            // добавьте другие импланты по необходимости
        };
        let bonuses = { BODY: 0, MOVE: 0 };
        let replaceBody = null;
        for (const implant of cyberwareList) {
            const mod = implantModifiers[implant];
            if (mod) {
                if (mod.BODY) bonuses.BODY += mod.BODY;
                if (mod.movement) bonuses.MOVE += mod.movement;
                if (mod.replaceBody) replaceBody = mod;
            }
        }
        if (replaceBody) {
            result.BODY = replaceBody.bodyValue;
        } else {
            let newBody = (baseStats.BODY || 6) + bonuses.BODY;
            if (newBody > 10) newBody = 10;
            result.BODY = newBody;
        }
        let newMove = (baseStats.MOVE || 6) + bonuses.MOVE;
        if (newMove > 10) newMove = 10;
        result.MOVE = newMove;
        return result;
    }
    calculateArmorPenalty(char) {
    const gear = char.gear || { armor: { body: '', head: '' } };
    const bodyArmor = gear.armor?.body || '';
    const headArmor = gear.armor?.head || '';
    
    // Ищем штраф для каждой части брони
    let maxPenalty = 0;
    const allArmor = [...armors]; // из data.js
    
    const bodyInfo = allArmor.find(a => a.name === bodyArmor);
    const headInfo = allArmor.find(a => a.name === headArmor);
    
    if (bodyInfo && bodyInfo.penalty !== undefined && bodyInfo.penalty < maxPenalty) {
        maxPenalty = bodyInfo.penalty;
    }
    if (headInfo && headInfo.penalty !== undefined && headInfo.penalty < maxPenalty) {
        maxPenalty = headInfo.penalty;
    }
    
    // Возвращаем объект с информацией о штрафе
    return {
        penalty: maxPenalty,
        source: maxPenalty < 0 ? (bodyInfo?.name || headInfo?.name || 'броня') : null,
        bodyName: bodyArmor || 'нет',
        headName: headArmor || 'нет'
    };
}
    buildStatsGrid() {
        const container = document.getElementById('statsGrid');
        if (!container) return;
        const ids = ['statINT', 'statREF', 'statDEX', 'statTECH', 'statCOOL', 'statWILL', 'statLUCK', 'statMOVE', 'statBODY', 'statEMP'];
        const names = ['ИНТ', 'РЕФ', 'ЛВК', 'ТЕХ', 'КРУТ', 'ВОЛЯ', 'УДЧ', 'СКО', 'ТЕЛО', 'ЭМП'];
        let html = '';
        for (let i = 0; i < ids.length; i++) {
            html += `<label>${names[i]}<br><input type="number" id="${ids[i]}" min="2" max="8" value="6"></label>`;
        }
        container.innerHTML = html;
    }

    randomStats() {
        const ids = ['statINT', 'statREF', 'statDEX', 'statTECH', 'statCOOL', 'statWILL', 'statLUCK', 'statMOVE', 'statBODY', 'statEMP'];
        ids.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = Math.floor(Math.random() * 7) + 2;
        });
        this.calcDerived();
    }

    calcDerived() {
        const bodyEl = document.getElementById('statBODY');
        const willEl = document.getElementById('statWILL');
        const empEl = document.getElementById('statEMP');
        if (!bodyEl || !willEl || !empEl) return;
        const body = parseInt(bodyEl.value);
        const will = parseInt(willEl.value);
        const emp = parseInt(empEl.value);
        const hp = getHP(body, will);
        const severe = Math.ceil(hp / 2);
        const humanity = emp * 10;
        const empFrom = Math.floor(humanity / 10);
        const derivedDiv = document.getElementById('charDerived');
        if (derivedDiv) {
            derivedDiv.innerHTML = `<strong>ПЗ = ${hp}</strong> (тяж. ≤ ${severe})<br>Спасбросок = ${body}<br>Человечность = ${humanity} (ЭМП = ${empFrom})`;
        }
    }

    save() {
        const char = { name: document.getElementById('charName').value, role: document.getElementById('genRole').value };
        const stats = ['INT', 'REF', 'DEX', 'TECH', 'COOL', 'WILL', 'LUCK', 'MOVE', 'BODY', 'EMP'];
        stats.forEach(s => char[s] = document.getElementById(`stat${s}`).value);
        saveCharacter(char);
        document.getElementById('charSaveStatus').innerText = 'Сохранено!';
    }

    load() {
        const char = loadCharacter();
        if (char) {
            const nameInp = document.getElementById('charName');
            const roleSel = document.getElementById('genRole');
            if (nameInp) nameInp.value = char.name || '';
            if (roleSel) roleSel.value = char.role || 'Соло';
            const stats = ['INT', 'REF', 'DEX', 'TECH', 'COOL', 'WILL', 'LUCK', 'MOVE', 'BODY', 'EMP'];
            stats.forEach(s => {
                const inp = document.getElementById(`stat${s}`);
                if (inp && char[s] !== undefined) inp.value = char[s];
            });
            this.calcDerived();
            document.getElementById('charSaveStatus').innerText = 'Загружено!';
            this.displaySavedCharacterCard();
        } else {
            document.getElementById('charSaveStatus').innerText = 'Нет сохранений';
        }
    }

    generateStreetRatCharacter() {
        const role = document.getElementById('genRole').value;
        const name = document.getElementById('charName').value.trim() || 'Безымянный';
        const stats = this.generateStatsForRole(role);
        const skills = this.generateSkillsForRole(role);
        const gear = this.generateStartingGear(role);
        const hp = getHP(stats.BODY, stats.WILL);
        const severe = Math.ceil(hp / 2);
        const humanity = stats.EMP * 10;
        const empFrom = Math.floor(humanity / 10);
        const deathSave = stats.BODY;
        this.buildCharacterCard({
            name, role, roleRank: 4, stats, skills, gear, cyberware: [],
            currentHp: hp, maxHp: hp, severe, humanity, empFrom, deathSave, notes: '', avatar: '', money: 1000
        });
              const charData = { name, role, ...stats, money: 1000 };
        saveCharacter(charData);
        window.dispatchEvent(new Event('characterUpdated'));
        document.getElementById('charSaveStatus').innerText = 'Персонаж сгенерирован!';
    }

    generateStatsForRole(role) {
        return { INT: 6, REF: 6, DEX: 6, TECH: 6, COOL: 6, WILL: 6, LUCK: 6, MOVE: 6, BODY: 6, EMP: 6 };
    }
    generateSkillsForRole(role) { return {}; }
    generateStartingGear(role) { return { weapons: [], armor: { body: '', head: '' }, items: [], cyberware: [] }; }

    // ========== КАРТОЧКА ПЕРСОНАЖА ==========
        buildCharacterCard(cardData) {
        const { name, role, roleRank = 4, stats, skills, gear, cyberware, currentHp, maxHp, severe, humanity, empFrom, maxHumanity = null, deathSave, notes, avatar = '', money = 0, baseStats = null, ammo, armorPenalty = null, traumas = [] } = cardData;
        const container = document.getElementById('characterCardContainer');
        if (!container) return;
const cardHtml = this.buildCharacterCardHTML({ name, alias: cardData.alias || '', role, roleRank, stats, skills, gear, cyberware, currentHp, maxHp, severe, humanity, empFrom, maxHumanity, deathSave, notes, avatar, money, baseStats, ammo, reputation: cardData.reputation, armorPenalty, traumas });
        container.innerHTML = cardHtml;
        this.attachCardEventHandlers();
        const editBtn = container.querySelector('.edit-card-btn');
        const syncBtn = container.querySelector('.sync-card-btn');
        if (editBtn) editBtn.addEventListener('click', () => this.enableEditMode(container.querySelector('.character-card')));
        if (syncBtn) syncBtn.addEventListener('click', () => this.syncFromTabs());
    }

      buildCharacterCardHTML({ name, alias = '', role, roleRank, stats, skills, gear, cyberware, currentHp, maxHp, severe, humanity, empFrom, maxHumanity = null, deathSave, notes, avatar, money, baseStats, ammo = [], reputation = 0, armorPenalty = null, traumas = [] }) {
    // ===== ДЛЯ ОТЛАДКИ =====
    console.log('buildCharacterCardHTML получил armorPenalty:', armorPenalty);
    console.log('buildCharacterCardHTML получил baseStats:', baseStats);

    const baseStatsAttr = baseStats ? JSON.stringify(baseStats) : '';
    stats = stats || {};
    skills = skills || {};
    gear = gear || { weapons: [], armor: { body: '', head: '' }, items: [] };
    cyberware = cyberware || [];

    const implantModifiers = {
        "Керензиков": { initiative: 2, display: "+2 к инициативе" },
        "Сандевистан": { initiativeTemporary: "Активация: +3 к инициативе на 1 минуту", display: "Временное ускорение" },
        "Прицельный модуль": { perception: 1, display: "+1 к прицельным выстрелам" },
        "Улучшение изображения": { perception: 2, display: "+2 к Восприятию, чтению по губам" },
        "Усиленный слух": { perception: 2, display: "+2 к Восприятию (слух)" },
        "Анализатор голосового напряжения": { perception: 2, display: "+2 к Проницательности и Допросу (детектор лжи)" },
        "Искусственные мышцы и усиленные кости": { BODY: 2, maxBody: 10, display: "+2 к ТЕЛО (макс. 10)" },
        "Усиленные антитела": { recovery: "ТЕЛО×2 ПЗ в день", display: "Регенерация (ТЕЛО×2 ПЗ/день)" },
        "Связыватели токсинов": { resistance: 2, display: "+2 к Сопротивлению пыткам/наркотикам" },
        "Жабры": { special: "дыхание под водой", display: "Дыхание под водой" },
        "Назальные фильтры": { special: "иммунитет к газам", display: "Иммунитет к газам" },
        "Эндоскелет Сигма": { replaceBody: true, bodyValue: 12, display: "ТЕЛО = 12" },
        "Эндоскелет Бета": { replaceBody: true, bodyValue: 14, display: "ТЕЛО = 14" },
        "Подкожная броня": { armor: 11, display: "ОС 11 на тело и голову" },
        "Плетёная кожа": { armor: 7, special: "Регенерирует 1 ОС в день", display: "ОС 7 + регенерация брони" },
        "Роликовая стопа": { movement: 6, display: "+6 м к бегу" }
    };

    let bonuses = { BODY: 0, initiative: 0, resistance: 0 };
    let extraEffects = [];
    let replaceBody = null;
    for (const implant of cyberware) {
        const mod = implantModifiers[implant];
        if (mod) {
            if (mod.BODY) bonuses.BODY += mod.BODY;
            if (mod.initiative) bonuses.initiative += mod.initiative;
            if (mod.resistance) bonuses.resistance += mod.resistance;
            if (mod.replaceBody) {
                if (!replaceBody || mod.bodyValue > replaceBody.value) {
                    replaceBody = { value: mod.bodyValue, display: mod.display };
                }
            }
            if (mod.display) extraEffects.push(mod.display);
        }
    }
    let bodyBase = stats.BODY || 6;
    let bodyDisplay, bodyBonusText;
    if (replaceBody) {
        bodyDisplay = replaceBody.value;
        bodyBonusText = ` (замена: ${replaceBody.display})`;
    } else {
        bodyDisplay = bodyBase + bonuses.BODY;
        const maxBody = 10;
        if (bodyDisplay > maxBody) bodyDisplay = maxBody;
        bodyBonusText = bonuses.BODY !== 0 ? ` (база ${bodyBase} +${bonuses.BODY} от имплантов)` : '';
    }

    // ===== РУССКИЕ НАЗВАНИЯ ХАР =====
    const statNames = {
        INT: 'ИНТ', REF: 'РЕФ', DEX: 'ЛВК', TECH: 'ТЕХ',
        COOL: 'КРУТ', WILL: 'ВОЛЯ', LUCK: 'УДЧ',
        MOVE: 'СКО', BODY: 'ТЕЛО', EMP: 'ЭМП'
    };

    // ===== ХАРАКТЕРИСТИКИ СО СНОСКАМИ =====
    const statsHtml = Object.entries(stats).map(([k, v]) => {
        const statName = statNames[k] || k;
        let displayValue = v;
        let extraNote = '';

        // ===== ДЛЯ REF, DEX, MOVE – ДОБАВЛЯЕМ СНОСКУ =====
        if (armorPenalty && armorPenalty.penalty < 0) {
            if (k === 'REF' || k === 'DEX' || k === 'MOVE') {
                const baseValue = baseStats ? baseStats[k] : v - armorPenalty.penalty;
                if (baseValue !== undefined && baseValue !== v) {
                    extraNote = ` <span class="armor-penalty-note" title="Исходное значение: ${baseValue}, штраф брони: ${armorPenalty.penalty}" style="font-size:0.7rem; color:#ff9a3c; cursor:help;">ⓘ (было ${baseValue}, ${armorPenalty.penalty} от брони)</span>`;
                }
            }
        }

        // Обработка BODY с бонусами от имплантов
        if (k === 'BODY' && (replaceBody || bonuses.BODY !== 0)) {
            return `<div class="stat-item" data-stat="${k}"><span class="stat-name">${statName}</span><span class="stat-value">${bodyDisplay}${bodyBonusText}</span></div>`;
        }

        return `<div class="stat-item" data-stat="${k}"><span class="stat-name">${statName}</span><span class="stat-value">${displayValue}${extraNote}</span></div>`;
    }).join('');

        // ===== ОСТАЛЬНЫЕ БЛОКИ (навыки, оружие, броня, снаряжение) =====
    const skillsHtml = Object.entries(skills).filter(([_, v]) => v > 0).map(([k, v]) => `
        <div class="skill-item" data-skill="${this.escapeHtml(k)}">
            <span class="skill-name">${this.escapeHtml(k)}${this.buildSkillTooltip(k, role)}</span>
            <span class="skill-level">${v}</span>
        </div>
    `).join('');

    const getWeaponDetails = (weaponName) => {
        const ranged = rangedWeapons.find(w => w.name === weaponName);
        if (ranged) {
            return { type: 'ranged', skill: ranged.skill, dmg: ranged.dmg, mag: ranged.mag, rof: ranged.rof, hands: ranged.hands, conceal: ranged.conceal === 'да', notes: ranged.notes };
        }
        const melee = meleeWeapons.find(w => w.name === weaponName);
        if (melee) {
            return { type: 'melee', kind: melee.type, dmg: melee.dmg, rof: melee.rof, conceal: melee.conceal === 'да' };
        }
        // Встроенное оружие киберимплантов (Когти, Потрошители, Вампиры…)
        if ((cyberware || []).includes(weaponName)) {
            const implant = findImplantWeapon(weaponName);
            if (implant) {
                return { type: 'implant', kind: implant.type, dmg: implant.dmg, rof: implant.rof, conceal: implant.conceal === 'да', notes: implant.notes || '' };
            }
        }
        return null;
    };
    const weaponChip = (key, value, accent = false) => {
        if (value === undefined || value === null || value === '') return '';
        return `<span class="weapon-stat${accent ? ' weapon-stat--accent' : ''}"><span class="weapon-stat-key">${this.escapeHtml(key)}</span>${this.escapeHtml(String(value))}</span>`;
    };
    // Обычное оружие из инвентаря + встроенное оружие установленных имплантов
    const storedWeapons = (gear.weapons || []).filter(Boolean);
    const implantWeaponNames = getImplantWeapons(cyberware)
        .map(w => w.name)
        .filter(name => !storedWeapons.some(w => String(w).toLowerCase() === name.toLowerCase()));
    const allWeapons = [...storedWeapons, ...implantWeaponNames].map(name => ({
        name,
        implant: implantWeaponNames.includes(name)
    }));
    const weaponsHtml = allWeapons.map(({ name, implant }, idx) => {
        const details = getWeaponDetails(name);
        let statsWeapon;
        if (details) {
            if (details.type === 'ranged') {
                statsWeapon = [
                    weaponChip('Урон', details.dmg, true),
                    weaponChip('Навык', details.skill),
                    weaponChip('Маг.', details.mag),
                    weaponChip('СКОР', details.rof),
                    weaponChip('Рук.', details.hands),
                    weaponChip('Скрыт.', details.conceal ? 'да' : 'нет'),
                    weaponChip('Заметка', details.notes)
                ].join('');
            } else {
                statsWeapon = [
                    weaponChip('Урон', details.dmg, true),
                    weaponChip('Тип', details.kind),
                    weaponChip('СКОР', details.rof),
                    weaponChip('Скрыт.', details.conceal ? 'да' : 'нет'),
                    details.notes ? weaponChip('Заметка', details.notes) : ''
                ].join('');
            }
        } else {
            statsWeapon = `<span class="weapon-missing">Нет данных в справочнике</span>`;
        }
        const isImplantWeapon = implant || (details && details.type === 'implant');
        const badge = isImplantWeapon ? `<span class="weapon-badge">${icon('cpu', { size: 11 })} Имплант</span>` : '';
        return `<li data-weapon-idx="${idx}" data-weapon-name="${this.escapeAttr(name)}"${implant ? ' data-implant="1"' : ''} class="weapon-item"><div class="weapon-header"><strong class="weapon-name">${this.escapeHtml(name)}</strong>${badge}</div><div class="weapon-stats">${statsWeapon}</div></li>`;
    }).join('');

    const cyberHtml = (cyberware || []).map((c, idx) => `<li data-cyber-idx="${idx}">${icon('cpu', { size: 14 })} ${this.escapeHtml(c)}${this.buildCyberwareTooltip(c)}</li>`).join('');
    const gearHtmlItems = (gear.items || []).map((g, idx) => `<li data-gear-idx="${idx}">${icon('briefcase', { size: 14 })} ${this.escapeHtml(g)}</li>`).join('');
    const ammoList = this.getAmmoFromChar(ammo);
    let ammoHtml = '';
    if (ammoList.length > 0) {
        ammoHtml = `
    <div class="equipment-card" data-type="ammo">
        <h5>💣 Боеприпасы</h5>
        <ul class="compact" data-ammo-list>
            ${ammoList.map(a => {
            let typeHint = '';
            if (a.name.toLowerCase().includes('пистолет')) typeHint = ' (пистолетные)';
            else if (a.name.toLowerCase().includes('винтовочн')) typeHint = ' (винтовочные)';
            else if (a.name.toLowerCase().includes('дробь')) typeHint = ' (дробь)';
            else if (a.name.toLowerCase().includes('средний пистолет')) typeHint = ' (средний)';
            else if (a.name.toLowerCase().includes('тяжёлый пистолет')) typeHint = ' (тяжёлый)';
            else if (a.name.toLowerCase().includes('очень тяжёлый')) typeHint = ' (оч. тяжёлый)';
            let qtyText = `${a.quantity} шт.`;
            if (a.quantity === 1) qtyText = '1 шт.';
            return `<li data-ammo-name="${this.escapeHtml(a.name)}" data-ammo-qty="${a.quantity}">${icon('zap', { size: 12 })} ${this.escapeHtml(a.name)}${typeHint}: ${qtyText}</li>`;
        }).join('')}
        </ul>
    </div>
`;
    }
    const bodyArmorInfo = armors.find(a => a.name === gear.armor?.body);
    const headArmorInfo = armors.find(a => a.name === gear.armor?.head);
    const armorHtml = `<li>${icon('shield', { size: 14 })} Тело: ${this.escapeHtml(gear.armor?.body || 'нет')}${bodyArmorInfo ? ` (ОС ${bodyArmorInfo.sp}, штраф ${bodyArmorInfo.penalty})` : ''}</li><li>${icon('shield', { size: 14 })} Голова: ${this.escapeHtml(gear.armor?.head || 'нет')}${headArmorInfo ? ` (ОС ${headArmorInfo.sp}, штраф ${headArmorInfo.penalty})` : ''}</li>`;
    const notesHtml = `<div class="char-section" data-section="notes"><h4>${icon('pencil', { size: 16 })} Заметки</h4><div class="notes-preview">${this.escapeHtml(notes) || '— нет —'}</div></div>`;

    // ===== БЛОК ШТРАФА БРОНИ (ОБЩАЯ СНОСКА) =====
    let penaltyDisplay = '';
    if (armorPenalty && armorPenalty.penalty < 0) {
        penaltyDisplay = `
            <div class="armor-penalty" style="color: #ff9a3c; font-size: 0.9rem; margin-top: 4px; border-left: 2px solid #ff9a3c; padding-left: 8px;">
                ⚠️ Штраф брони: <strong>${armorPenalty.penalty}</strong> к РЕФ, ЛВК, СКО 
                (от ${armorPenalty.source || 'брони'})<br>
                <span style="font-size:0.8rem; color:#9aa4bf;">Наведите на иконку ⓘ в характеристиках для подробностей</span>
            </div>
        `;
    } else if (armorPenalty) {
        penaltyDisplay = `
            <div class="armor-penalty" style="color: #39ff14; font-size: 0.9rem; margin-top: 4px; border-left: 2px solid #39ff14; padding-left: 8px;">
                ✅ Броня без штрафа (${armorPenalty.bodyName || 'тело'}, ${armorPenalty.headName || 'голова'})
            </div>
        `;
    }

    // Максимум человечности: ЭМП×10 минус 2 за каждый имплант (4 за боргирование).
    const parsedMaxHumanity = Number(maxHumanity);
    const humanityLimit = Number.isFinite(parsedMaxHumanity) && parsedMaxHumanity > 0
        ? parsedMaxHumanity
        : Math.max(Number(humanity) || 0, (Number(empFrom) || 0) * 10, 1);
    const humanityPct = Math.min(100, Math.max(0, ((Number(humanity) || 0) / humanityLimit) * 100));

    let derivedStatsHtml = `
<div data-derived="hp">
    <span class="derived-label">${icon('heart', { size: 14 })} ПЗ</span>
    <span class="current-hp">${currentHp}</span> / ${maxHp}
    <span class="hp-threshold">(тяж. ≤ ${severe})</span>
    <div class="hp-bar-container"><div class="hp-bar" style="width:${Math.min(100, (currentHp / maxHp) * 100)}%;"></div></div>
</div>
<div data-derived="humanity">
    <span class="derived-label">${icon('brain', { size: 14 })} ЧЕЛ</span>
    ${humanity} / ${humanityLimit}
    <div class="hp-bar-container"><div class="humanity-bar" style="width:${humanityPct}%;"></div></div>
</div>
<div data-derived="deathSave">${icon('skull', { size: 14 })} Спасбросок: ${deathSave}</div>
<div data-derived="money">${icon('dollar', { size: 14 })} Деньги: <span class="char-money">${isNaN(money) ? 0 : money}</span> eb</div>
<div data-derived="reputation">${icon('megaphone', { size: 14 })} Репутация: <span class="char-reputation">${reputation ?? 0}</span> 
    ${reputation < 0 ? '<span style="color:#ff9a3c; font-size:0.7rem;"> (штраф)</span>' : ''}
    <div style="display: inline-block; margin-left: 4px;">
        <button class="reputation-inc-btn" style="background:none; border:none; color:#39ff14; cursor:pointer; font-size:0.8rem;" title="Повысить репутацию">${icon('plus', { size: 12 })}</button>
        <button class="reputation-dec-btn" style="background:none; border:none; color:#ff3c5f; cursor:pointer; font-size:0.8rem;" title="Понизить репутацию">${icon('minus', { size: 12 })}</button>
    </div>
    <button class="confrontation-btn" style="background:#1e2530; border:1px solid #2a3342; border-radius:30px; padding:2px 10px; color:#fff; cursor:pointer; font-size:0.7rem;" title="Разборка">${icon('sword', { size: 12 })}</button>
    <button class="npc-reaction-btn" style="background:#1e2530; border:1px solid #2a3342; border-radius:30px; padding:2px 10px; color:#fff; cursor:pointer; font-size:0.7rem;" title="Реакция NPC">${icon('users', { size: 12 })}</button>
</div>
${bonuses.initiative !== 0 ? `<div>⚡ Инициатива: ${stats.REF || 6} + ${bonuses.initiative}</div>` : ''}
${extraEffects.length ? `<div class="implant-effects">✨ ${extraEffects.join(', ')}</div>` : ''}
${penaltyDisplay}
`; 
// ===== АКТИВНЫЕ ТРАВМЫ =====
    const traumasList = traumas || [];
    
    const traumasHtml = traumas.length === 0 ? '' : `
        <div class="char-traumas" data-traumas>
            <h5 class="char-traumas-title">🩹 Активные травмы (${traumas.length})</h5>
            <ul class="char-traumas-list">
                ${traumas.map((t, idx) => {
                    const zoneIcon = t.zone === 'head'
                        ? icon('brain', { size: 12 })
                        : icon('heart', { size: 12 });
                    return `<li data-trauma-idx="${idx}">
                        <span class="trauma-zone-badge">${zoneIcon}</span>
                        <strong>${this.escapeHtml(t.name)}</strong>
                        <span class="trauma-effect-mini">${this.escapeHtml(t.effect || '')}</span>
                    </li>`;
                }).join('')}
            </ul>
        </div>
    `;

    const roleInfo = rolesData.find(r => r.name === role);
    const roleSkillHtml = `<div class="role-skill-badge"><span class="role-skill-name">${roleInfo ? roleInfo.skill : '—'}</span><span class="role-skill-rank">${roleRank ? ` (ранг ${roleRank})` : ''}</span></div>`;
    const aliasText = (alias && String(alias).trim()) || '';
    const avatarInitial = (name || '?').trim().charAt(0).toUpperCase() || '?';
    const avatarHtml = avatar
        ? `<div class="avatar-container"><img src="${avatar}" class="character-avatar" alt="avatar"></div>`
        : `<div class="avatar-container avatar-fallback" aria-hidden="true">${this.escapeHtml(avatarInitial)}</div>`;

    return `
        <div class="character-card" data-name="${this.escapeHtml(name)}" data-alias="${this.escapeHtml(aliasText)}" data-role="${role}" data-base-stats='${baseStatsAttr}'>
            <div class="character-card-header">
                <div class="cc-hero">
                    ${avatarHtml}
                    <div class="cc-hero-text">
                        <div class="cc-hero-kicker">Персонаж · ранг ${roleRank || 4}</div>
                        <div class="character-name" data-field="name">${this.escapeHtml(name)}</div>
                        ${aliasText ? `<div class="character-alias" data-field="alias">«${this.escapeHtml(aliasText)}»</div>` : ''}
                        <div class="cc-hero-tags">
                            <span class="character-role" data-field="role">${role}</span>
                            ${roleSkillHtml}
                        </div>
                    </div>
                </div>
                <div class="card-actions">
                    <button class="edit-card-btn" title="Редактировать">✏️</button>
                    <button class="sync-card-btn" title="Синхронизировать с вкладками">🔄</button>
                    <button class="close-card-btn" id="closeCardBtn">✖</button>
                </div>
            </div>
            <div class="character-card-body">
                <div class="cc-col cc-col-main">
                    <div class="char-section cc-stats-section" data-section="stats">
                        <h4>${icon('activity', { size: 16 })} Характеристики</h4>
                        <div class="stats-grid" data-stats-container>${statsHtml}</div>
                    </div>
                    <div class="char-section cc-skills-section" data-section="skills">
                        <h4>${icon('target', { size: 16 })} Навыки</h4>
                        <div class="skills-grid" data-skills-container>${skillsHtml || '<p>— нет —</p>'}</div>
                    </div>
                </div>
                <div class="cc-col cc-col-side">
                    <div class="char-section cc-derived-section" data-section="derived">
                        <h4>${icon('heart', { size: 16 })} Состояние</h4>
                        <div class="derived-stats">${derivedStatsHtml}</div>
                        <div class="combat-buttons">
                            <button class="heal-btn">${icon('pill', { size: 14 })} Лечение (+${stats.BODY || 6} ПЗ)</button>
                            <button class="damage-btn">${icon('explosion', { size: 14 })} Урон</button>
                        </div>
                        ${traumasHtml}
                    </div>
                </div>
                ${notesHtml}
                <div class="equipment-grid" data-equipment>
                    <div class="equipment-card" data-type="armor">
                        <h5>${icon('shield', { size: 14 })} Броня</h5>
                        <ul class="compact" data-armor-list>${armorHtml}</ul>
                    </div>
                    <div class="equipment-card" data-type="weapons">
                        <h5>${icon('pistol', { size: 14 })} Оружие</h5>
                        <ul class="compact" data-weapons-list>${weaponsHtml || '<li>— нет —</li>'}</ul>
                    </div>
                    <div class="equipment-card" data-type="cyberware">
                        <h5>${icon('cpu', { size: 14 })} Киберимпланты</h5>
                        <ul class="compact" data-cyber-list>${cyberHtml || '<li>— нет —</li>'}</ul>
                    </div>
                    <div class="equipment-card" data-type="gear">
                        <h5>${icon('briefcase', { size: 14 })} Снаряжение</h5>
                        <ul class="compact" data-gear-list>${gearHtmlItems || '<li>— нет —</li>'}</ul>
                    </div>
                    ${ammoHtml}
                </div>
            </div>
            <div class="corner top-left"></div>
            <div class="corner top-right"></div>
            <div class="corner bottom-left"></div>
            <div class="corner bottom-right"></div>
        </div>
    `;
}

    displaySavedCharacterCard() {
    let char = loadCharacter();
    if (!char) return;

    // ИНИЦИАЛИЗИРУЕМ html (для отображения IP)
    let html = '';
    const ip = char.ip || { available: 0 };
    html += `<div class="derived-stat"><span class="derived-label">💾 IP:</span> ${ip.available}</div>`;

    // Если нет baseStats, создаём из текущих характеристик
    if (!char.baseStats) {
        char.baseStats = {
            INT: char.INT || 6, REF: char.REF || 6, DEX: char.DEX || 6,
            TECH: char.TECH || 6, COOL: char.COOL || 6, WILL: char.WILL || 6,
            LUCK: char.LUCK || 6, MOVE: char.MOVE || 6, BODY: char.BODY || 6, EMP: char.EMP || 6
        };
        saveCharacter(char);
    }

    // === ГАРАНТИРУЕМ НАЛИЧИЕ ПЗ ===
    if (!char.maxHp || !char.currentHp) {
        const body = char.baseStats.BODY || 6;
        const will = char.baseStats.WILL || 6;
        const maxHp = getHP(body, will);
        char.maxHp = maxHp;
        char.currentHp = char.currentHp !== undefined ? char.currentHp : maxHp;
        saveCharacter(char);
    }

    // === ДЛЯ НЕТРАННЕРА: создаём кибердеку и интерфейс, если их нет ===
    if (char.role === "Нетраннер") {
        if (!char.cyberdeck) {
            char.cyberdeck = { slots: 7, programs: [] };
            saveCharacter(char);
        }
        if (char.interfaceRank === undefined) {
            char.interfaceRank = char.roleRank || 4;
            saveCharacter(char);
        }
    } else {
        if (char.interfaceRank === undefined) char.interfaceRank = 0;
    }

    const baseStats = char.baseStats;
    const cyberware = char.cyberware || [];

    // 1. Применяем модификаторы имплантов
    const modifiedStats = this.applyCyberwareModifiers(baseStats, cyberware);

    // 2. Рассчитываем штраф брони
    const armorPenaltyInfo = this.calculateArmorPenalty(char);

    // 3. Применяем штраф к финальным значениям РЕФ, ЛВК, СКО
    const finalStats = { ...modifiedStats };
    if (armorPenaltyInfo.penalty < 0) {
        finalStats.REF = Math.max(0, (finalStats.REF || 0) + armorPenaltyInfo.penalty);
        finalStats.DEX = Math.max(0, (finalStats.DEX || 0) + armorPenaltyInfo.penalty);
        finalStats.MOVE = Math.max(0, (finalStats.MOVE || 0) + armorPenaltyInfo.penalty);
    }

    // 4. Удаляем вспомогательные поля (если они есть)
    delete finalStats._initiativeBonus;
    delete finalStats._extraEffects;
     // Сохраняем финальные характеристики для других модулей (ЮКИ, калькулятор)
       // Сохраняем финальные характеристики для других модулей (ЮКИ, калькулятор проверок)
    window.__finalStats = { ...finalStats };
    // Бонус к инициативе от имплантов — считаем прямо здесь
    window.__initiativeBonus = (cyberware.includes('Керензиков')) ? 2 : 0;

    // 5. Собираем остальные данные для карточки
    const gear = char.gear || { weapons: [], armor: { body: '', head: '' }, items: [] };
    const skills = char.skills || {};
    const body = finalStats.BODY;  // берём итоговое ТЕЛО (уже с учётом имплантов, но без штрафа брони, так как штраф не влияет на ТЕЛО)
    const will = baseStats.WILL;   // Воля не меняется от имплантов/брони
    const maxHp = char.maxHp;
    let currentHp = char.currentHp;
    const severe = Math.ceil(maxHp / 2);

    // Человечность: единые правила (потеря от имплантов, максимум, терапия).
    const humState = syncCharacterHumanity(char);
    if (humState.changed) saveCharacter(char);
    const { current: humanity, max: maxHumanity, empFrom } = humState.info;
    const deathSave = body;
    const money = char.money !== undefined && !isNaN(char.money) ? char.money : 0;
    console.log('armorPenaltyInfo:', armorPenaltyInfo);
    console.log('baseStats:', baseStats);

    // [DASH] Заполняем hero-блок над карточкой
    this.renderHeroBlock({
        name: char.name || 'Безымянный',
        alias: char.alias || '',
        role: char.role || 'Без роли',
        roleRank: char.roleRank || 4,
        avatar: char.avatar || ''
    });

    // [DASH] Заполняем карточку «Персонаж» (сводка ХАР)
    this.renderCharacterSummary({
        name: char.name || 'Безымянный',
        alias: char.alias || '',
        role: char.role || 'Без роли',
        roleRank: char.roleRank || 4,
        avatar: char.avatar || '',
        stats: finalStats
    });

    // 6. Вызываем построение карточки с итоговыми данными
    this.buildCharacterCard({
        name: char.name || 'Безымянный',
        alias: char.alias || '',
        role: char.role || 'Без роли',
        traumas: char.traumas || [],
        roleRank: char.roleRank || 4,
        stats: finalStats,                 // финальные ХАР с учётом имплантов и штрафа брони
        baseStats: baseStats,              // базовые ХАР для редактирования
        skills: skills,
        gear: gear,
        cyberware: cyberware,
        currentHp: currentHp,
        maxHp: maxHp,
        severe: severe,
        humanity: humanity,
        maxHumanity: maxHumanity,
        empFrom: empFrom,
        deathSave: deathSave,
        notes: char.notes || '',
        avatar: char.avatar || '',
        money: money,
        ammo: char.ammo || [],
        reputation: char.reputation ?? 0,
        armorPenalty: armorPenaltyInfo   // передаём информацию о штрафе
    });
}

    // [DASH] Заполнение hero-блока на странице «Основное»
    renderHeroBlock({ name, alias = '', role, roleRank, avatar }) {
        const nameEl = document.getElementById('heroName');
        const subEl = document.getElementById('heroSub');
        const avatarEl = document.getElementById('heroAvatar');
        if (!nameEl || !subEl || !avatarEl) return;

        // Имя + прозвище
        const displayName = (name && String(name).trim()) || 'Безымянный';
        const displayAlias = (alias && String(alias).trim()) || '';
        if (displayAlias) {
            nameEl.innerHTML = `${this.escapeHtml(displayName)} <span class="hero-alias">«${this.escapeHtml(displayAlias)}»</span>`;
        } else {
            nameEl.textContent = displayName;
        }

        // Подпись
        const displayRole = role || 'Без роли';
        const displayRank = roleRank || 4;
        subEl.textContent = `${displayRole} · ранг ${displayRank} · Найт-Сити`;

        // Синхронизируем поля карточки «Состояние» с сохранённым персонажем
        const nameInput = document.getElementById('charName');
        if (nameInput && document.activeElement !== nameInput) {
            nameInput.value = displayName;
        }
        const roleSelect = document.getElementById('genRole');
        if (roleSelect && document.activeElement !== roleSelect && role) {
            const hasOption = [...roleSelect.options].some(option => option.value === role || option.textContent === role);
            if (hasOption) roleSelect.value = role;
        }

        // Аватар
        if (avatar && String(avatar).startsWith('data:image')) {
            avatarEl.innerHTML = `<img src="${avatar}" alt="avatar">`;
        } else {
            const letter = displayName.charAt(0).toUpperCase() || '?';
            avatarEl.textContent = letter;
        }
    }
 // [DASH] Заполнение карточки «Персонаж» (сводка ХАР)
    renderCharacterSummary({ name, alias = '', role, roleRank, avatar, stats }) {
        const nameEl   = document.getElementById('ccName');
        const roleEl   = document.getElementById('ccRole');
        const avatarEl = document.getElementById('ccAvatar');
        const gridEl   = document.getElementById('ccStatsGrid');
        if (!gridEl) return;   // блока нет на странице — выходим

        // Имя + прозвище
        const displayName = (name && String(name).trim()) || 'Безымянный';
        const displayAlias = (alias && String(alias).trim()) || '';
        if (nameEl) {
            nameEl.innerHTML = `${this.escapeHtml(displayName)}${displayAlias ? `<span class="cc-alias">«${this.escapeHtml(displayAlias)}»</span>` : ''}`;
        }

        // Роль + ролевой навык + ранг
        const roleInfo = rolesData.find(r => r.name === role);
        const roleSkill = roleInfo ? roleInfo.skill : null;
        const rolePart = roleSkill
            ? `${role || 'Без роли'} · ${roleSkill}`
            : (role || 'Без роли');
        const rankText = roleRank ? ` · ранг ${roleRank}` : '';
        if (roleEl) roleEl.textContent = `${rolePart}${rankText}`;

        // Аватар
        if (avatarEl) {
            const src = avatar && String(avatar).trim();
            if (src && src.startsWith('data:image')) {
                avatarEl.innerHTML = `<img src="${src}" alt="avatar">`;
            } else {
                avatarEl.textContent = displayName.charAt(0).toUpperCase() || '?';
            }
        }

        // Сетка 2×5 (порядок как в большой карточке)
        const order = ['INT', 'REF', 'DEX', 'TECH', 'COOL', 'WILL', 'LUCK', 'MOVE', 'BODY', 'EMP'];
        let html = '';
        for (const key of order) {
            const raw = stats && stats[key];
            const val = (raw !== undefined && raw !== null) ? raw : '—';
            const ru  = STAT_NAMES[key] || key;
            html += `<div class="cc-stat-row" data-stat="${key}"><span class="cc-stat-key">${ru}</span><span class="cc-stat-val">${val}</span></div>`;
        }
        gridEl.innerHTML = html;
    }

    exportCharacterToJSON() {
        const char = loadCharacter();
        if (!char) { alert('Нет сохранённого персонажа'); return; }
        const dataStr = JSON.stringify(char, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${char.name || 'character'}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
    }

    importCharacterFromJSON(file) {
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const char = JSON.parse(e.target.result);
            if (!char.name) char.name = 'Безымянный';
            if (!char.role) char.role = 'Соло';
            if (char.roleRank === undefined) char.roleRank = 4;
            if (!char.skills) char.skills = {};
            if (!char.cyberware) char.cyberware = [];
            if (!char.gear) char.gear = { weapons: [], armor: { body: '', head: '' }, items: [] };
            if (!char.style) char.style = [];
            if (!char.lifestyle) char.lifestyle = "100";
            if (!char.housing) char.housing = "500";
            if (!char.notes) char.notes = "";
            if (!char.avatar) char.avatar = "";
            if (char.money === undefined) char.money = 1000;
            if (!char.baseStats) {
                char.baseStats = {
                    INT: char.INT || 6, REF: char.REF || 6, DEX: char.DEX || 6,
                    TECH: char.TECH || 6, COOL: char.COOL || 6, WILL: char.WILL || 6,
                    LUCK: char.LUCK || 6, MOVE: char.MOVE || 6, BODY: char.BODY || 6, EMP: char.EMP || 6
                };
            }
            // Добавляем поддержку IP и roleRank
            if (!char.ip) {
                char.ip = { totalEarned: 0, spent: 0, available: 0, history: [] };
            }
            if (!char.ip.history) char.ip.history = [];
                       ['INT', 'REF', 'DEX', 'TECH', 'COOL', 'WILL', 'LUCK', 'MOVE', 'BODY', 'EMP'].forEach(s => delete char[s]);
            saveCharacter(char);
            // ✅ Оповещаем все модули (TraumaTracker, QuickStats, ЮКИ, CombatFormulas)
            window.dispatchEvent(new Event('characterUpdated'));
            const nameInp = document.getElementById('charName');
            const roleSel = document.getElementById('genRole');
            if (nameInp) nameInp.value = char.name;
            if (roleSel) roleSel.value = char.role;
            this.displaySavedCharacterCard();
            if (window.shopUI) window.shopUI.render();
            if (window.inventoryUI) window.inventoryUI.render();
            // Обновляем вкладку развития, если она открыта
            if (typeof window.renderDevelopmentTab === 'function') {
                window.renderDevelopmentTab();
            }
            await dialogAlert(`Персонаж «${char.name}» готов к игре: карточка, снаряжение и развитие обновлены.`, {
                title: 'Персонаж импортирован',
                kind: 'success'
            });
        } catch (err) {
            console.error('Ошибка разбора JSON:', err);
            await dialogAlert('Не удалось прочитать файл персонажа: ' + err.message, {
                title: 'Ошибка импорта',
                kind: 'error'
            });
        }
    };
    reader.readAsText(file);
}

    enableEditMode(card) {
    const char = loadCharacter();
    if (!char) return;
    // Репутация
    const repSpan = card.querySelector('.char-reputation');
    if (repSpan && !card.querySelector('.edit-reputation')) {
        const currentRep = parseInt(repSpan.innerText);
        repSpan.outerHTML = `<input type="number" class="edit-reputation" value="${currentRep}" min="-5" max="10" step="1">`;
    }
    // Базовые характеристики – берём из сохранённого персонажа
    const baseStats = char.baseStats || {
        INT: char.INT || 6, REF: char.REF || 6, DEX: char.DEX || 6,
        TECH: char.TECH || 6, COOL: char.COOL || 6, WILL: char.WILL || 6,
        LUCK: char.LUCK || 6, MOVE: char.MOVE || 6, BODY: char.BODY || 6, EMP: char.EMP || 6
    };

    const nameSpan = card.querySelector('[data-field="name"]');
    const roleSpan = card.querySelector('[data-field="role"]');
    if (!nameSpan || !roleSpan) return;
    if (!nameSpan.querySelector('input')) {
        const currentName = (nameSpan.textContent || '').trim();
        nameSpan.innerHTML = `<input type="text" class="edit-name" value="${this.escapeAttr(currentName)}" maxlength="60" placeholder="Имя персонажа">`;
    }
    const currentRole = roleSpan.innerText;
    roleSpan.innerHTML = `<select class="edit-select">${this.getRoleOptions(currentRole)}</select>`;

    // Характеристики – используем baseStats, но отображаем русские названия
    card.querySelectorAll('.stat-item').forEach(item => {
        const statNameElem = item.querySelector('.stat-name');
        if (statNameElem) {
            const displayName = statNameElem.innerText; // русское
            // Находим английский ключ по русскому названию
            const englishKey = Object.keys(STAT_NAMES).find(key => STAT_NAMES[key] === displayName) || displayName;
            const baseValue = baseStats[englishKey] || 6;
            const valueSpan = item.querySelector('.stat-value');
            if (valueSpan) {
                valueSpan.outerHTML = `<input type="number" class="edit-stat" data-stat="${englishKey}" value="${baseValue}" min="2" max="8">`;
            }
        }
    });

        // Навыки
    card.querySelectorAll('.skill-item').forEach(item => {
        const skillNameElem = item.querySelector('.skill-name');
        const skillLevelElem = item.querySelector('.skill-level');
        if (skillNameElem && skillLevelElem) {
            const skillName = item.dataset.skill || skillNameElem.innerText;  // [FIX] — берём из data-атрибута,
                                                                               // а не из innerText (иначе «i» сломает имя)
            const skillLevel = skillLevelElem.innerText;
            item.innerHTML = `<span class="skill-name">${skillName}</span><input type="number" class="edit-skill" data-skill="${skillName}" value="${skillLevel}" min="0" max="10">`;
        }
    });

    // ПЗ
    const hpDiv = card.querySelector('.derived-stats div:first-child');
    if (hpDiv) {
        const match = hpDiv.innerText.match(/ПЗ:\s*(\d+)\s*\/\s*(\d+)/);
        if (match) {
            const current = match[1];
            const max = match[2];
            hpDiv.innerHTML = `<label>ПЗ: <input type="number" class="edit-hp" value="${current}" min="0" max="${max}" style="width:70px"> / ${max}</label>`;
        }
    }

    // Деньги
    const existingEditMoney = card.querySelector('.edit-money');
    if (!existingEditMoney) {
        const moneySpan = card.querySelector('.char-money');
        if (moneySpan) {
            let currentMoney = parseInt(moneySpan.innerText);
            if (isNaN(currentMoney)) currentMoney = 0;
            moneySpan.innerHTML = `<input type="number" class="edit-money" value="${currentMoney}" min="0" step="100" style="width:100px">`;
        }
    }

    this.makeEquipmentEditable(card);
    const editBtn = card.querySelector('.edit-card-btn');
    if (editBtn) {
        editBtn.textContent = '💾 Сохранить';
        editBtn.classList.add('save-card-btn');
        editBtn.classList.remove('edit-card-btn');
        const oldHandler = editBtn._clickHandler;
        if (oldHandler) editBtn.removeEventListener('click', oldHandler);
        const saveHandler = () => this.disableEditMode(card);
        editBtn.addEventListener('click', saveHandler);
        editBtn._clickHandler = saveHandler;
    }
}

    getRoleOptions(selectedRole) {
        const roles = ["Рокербой", "Соло", "Нетраннер", "Техник", "Медтех", "Медиа", "Законник", "Менеджер", "Фиксер", "Кочевник"];
        return roles.map(r => `<option value="${r}" ${r === selectedRole ? 'selected' : ''}>${r}</option>`).join('');
    }

    makeEquipmentEditable(card) {
        const sections = ['weapons', 'cyber', 'gear', 'armor'];
        sections.forEach(section => {
            let listContainer;
            if (section === 'weapons') listContainer = card.querySelector('[data-weapons-list]');
            else if (section === 'cyber') listContainer = card.querySelector('[data-cyber-list]');
            else if (section === 'gear') listContainer = card.querySelector('[data-gear-list]');
            else if (section === 'armor') listContainer = card.querySelector('[data-armor-list]');
            if (!listContainer) return;
            const addBtn = document.createElement('button');
            addBtn.textContent = '+ Добавить';
            addBtn.className = 'add-item-btn';
            addBtn.addEventListener('click', () => {
                const newItem = prompt(`Введите название нового предмета (${section}):`);
                if (newItem) {
                    const newLi = document.createElement('li');
                    if (section === 'weapons') newLi.innerHTML = `🔫 ${this.escapeHtml(newItem)} <button class="remove-item">✖</button>`;
                    else if (section === 'cyber') newLi.innerHTML = `🦾 ${this.escapeHtml(newItem)} <button class="remove-item">✖</button>`;
                    else if (section === 'gear') newLi.innerHTML = `📦 ${this.escapeHtml(newItem)} <button class="remove-item">✖</button>`;
                    else if (section === 'armor') {
                        if (newItem.startsWith('Тело:')) newLi.innerHTML = `🛡️ ${this.escapeHtml(newItem)} <button class="remove-item">✖</button>`;
                        else newLi.innerHTML = `⛑️ ${this.escapeHtml(newItem)} <button class="remove-item">✖</button>`;
                    }
                    listContainer.appendChild(newLi);
                    this.attachRemoveListener(newLi);
                }
            });
            listContainer.parentElement.appendChild(addBtn);
            listContainer.querySelectorAll('li').forEach(li => {
                if (!li.querySelector('.remove-item')) {
                    const removeBtn = document.createElement('button');
                    removeBtn.textContent = '✖';
                    removeBtn.className = 'remove-item';
                    li.appendChild(removeBtn);
                    this.attachRemoveListener(li);
                }
            });
            // Добавляем кнопку для боеприпасов
            const ammoContainer = card.querySelector('[data-ammo-list]');
            if (ammoContainer) {
                const addAmmoBtn = document.createElement('button');
                addAmmoBtn.textContent = '+ Добавить боеприпасы';
                addAmmoBtn.className = 'add-item-btn';
                addAmmoBtn.addEventListener('click', () => {
                    const newItem = prompt('Введите боеприпасы (например, "Базовые пистолетные патроны x50"):');
                    if (newItem) {
                        const char = loadCharacter();
                        if (char && char.ammo) {
                            char.ammo.push(newItem);
                            saveCharacter(char);
                            this.displaySavedCharacterCard();
                        }
                    }
                });
                ammoContainer.parentElement.appendChild(addAmmoBtn);

                // Добавляем кнопки удаления для каждого боеприпаса
                ammoContainer.querySelectorAll('li').forEach(li => {
                    if (!li.querySelector('.remove-ammo')) {
                        const removeBtn = document.createElement('button');
                        removeBtn.textContent = '✖';
                        removeBtn.className = 'remove-ammo';
                        removeBtn.style.marginLeft = '8px';
                        removeBtn.style.background = 'none';
                        removeBtn.style.border = 'none';
                        removeBtn.style.color = '#ff3c5f';
                        removeBtn.style.cursor = 'pointer';
                        removeBtn.addEventListener('click', () => {
                            const ammoName = li.getAttribute('data-ammo-name');
                            if (ammoName && confirm(`Удалить все боеприпасы типа "${ammoName}"?`)) {
                                const char = loadCharacter();
                                if (char && char.ammo) {
                                    char.ammo = char.ammo.filter(item => {
                                        const parsed = this.getAmmoFromChar([item])[0];
                                        return parsed.name !== ammoName;
                                    });
                                    saveCharacter(char);
                                    this.displaySavedCharacterCard();
                                }
                            }
                        });
                        li.appendChild(removeBtn);
                    }
                });
            }
        });
    }

    attachRemoveListener(li) {
        const removeBtn = li.querySelector('.remove-item');
        if (removeBtn) removeBtn.addEventListener('click', () => li.remove());
    }

    disableEditMode(card) {
    const existingChar = loadCharacter() || {};
    // Получаем новые базовые характеристики из полей ввода
    const newBaseStats = { ...(existingChar.baseStats || {}) };
    card.querySelectorAll('.edit-stat').forEach(input => {
        const statName = input.dataset.stat; // английский
        newBaseStats[statName] = parseInt(input.value) || 6;
    });

    // Получаем остальные данные из карточки
    const cardDiv = card.closest('.character-card');
    const nameInput = card.querySelector('.edit-name');
    let newName = (nameInput?.value || '').trim();
    if (!newName) newName = cardDiv?.getAttribute('data-name') || 'Безымянный';
    const roleSelect = card.querySelector('[data-field="role"] select');
    const newRole = roleSelect ? roleSelect.value : "Соло";

    const newSkills = {};
    card.querySelectorAll('.edit-skill').forEach(input => {
        const skillName = input.dataset.skill;
        newSkills[skillName] = parseInt(input.value) || 0;
    });
    let newReputation = existingChar.reputation ?? 0;
    const editRep = card.querySelector('.edit-reputation');
    if (editRep) {
        let val = parseInt(editRep.value);
        if (isNaN(val)) val = 0;
        if (val < -5) val = -5;
        if (val > 10) val = 10;
        newReputation = val;
    }
    const newGear = { weapons: [], cyberware: [], gear: [], armor: { body: '', head: '' } };
    card.querySelectorAll('[data-weapons-list] li').forEach(li => {
        // Встроенное оружие имплантов не сохраняем в инвентарь — оно берётся из char.cyberware
        if (li.dataset.implant === '1') return;
        const storedName = li.getAttribute('data-weapon-name');
        let text = storedName || li.innerText.replace('✖', '').trim();
        if (text.startsWith('🔫')) text = text.substring(1).trim();
        if (text) newGear.weapons.push(text);
    });
    const newAmmo = [];
    card.querySelectorAll('[data-ammo-list] li').forEach(li => {
        const name = li.getAttribute('data-ammo-name');
        const qty = li.getAttribute('data-ammo-qty');
        if (name && qty) {
            newAmmo.push(`${name} × ${qty}`);
        }
    });
    newGear.cyberware = existingChar.cyberware || [];
    card.querySelectorAll('[data-gear-list] li').forEach(li => {
        let text = li.innerText.replace('✖', '').trim();
        if (text.startsWith('📦')) text = text.substring(1).trim();
        if (text) newGear.gear.push(text);
    });
    card.querySelectorAll('[data-armor-list] li').forEach(li => {
        let text = li.innerText.replace('✖', '').trim();
        if (text.includes('Тело:')) newGear.armor.body = text.replace('🛡️', '').trim();
        else if (text.includes('Голова:')) newGear.armor.head = text.replace('⛑️', '').trim();
    });

    const editHp = card.querySelector('.edit-hp');
    let newHp = null;
    if (editHp) newHp = parseInt(editHp.value);

    let newMoney = existingChar.money !== undefined && !isNaN(existingChar.money) ? existingChar.money : 0;
    const editMoney = card.querySelector('.edit-money');
    if (editMoney) {
        const rawValue = editMoney.value.trim();
        if (rawValue !== "") {
            const val = parseInt(rawValue);
            if (!isNaN(val) && val >= 0) newMoney = val;
        }
    }

    const notesDiv = card.querySelector('.notes-preview');
    const newNotes = notesDiv ? notesDiv.innerText : '';

    const cyberwareList = existingChar.cyberware || [];
    const modifiedStats = this.applyCyberwareModifiers(newBaseStats, cyberwareList);

    const charData = {
        ...existingChar,
        name: newName,
        role: newRole,
        roleRank: existingChar.roleRank || 4,
        baseStats: newBaseStats,
        INT: modifiedStats.INT,
        REF: modifiedStats.REF,
        DEX: modifiedStats.DEX,
        TECH: modifiedStats.TECH,
        COOL: modifiedStats.COOL,
        WILL: modifiedStats.WILL,
        LUCK: modifiedStats.LUCK,
        MOVE: modifiedStats.MOVE,
        BODY: modifiedStats.BODY,
        EMP: modifiedStats.EMP,
        skills: newSkills,
        gear: newGear,
        cyberware: cyberwareList,
        style: existingChar.style || [],
        lifestyle: existingChar.lifestyle || "100",
        housing: existingChar.housing || "500",
        notes: newNotes,
        money: newMoney,
        currentHp: newHp !== null ? newHp : (existingChar.currentHp || getHP(modifiedStats.BODY, modifiedStats.WILL)),
        ammo: newAmmo,
        reputation: newReputation
    };
      saveCharacter(charData);
    if (window.shopUI) window.shopUI.render();
    if (window.inventoryUI) window.inventoryUI.render();
    this.displaySavedCharacterCard();
    // ✅ Оповещаем все модули — после сохранения карточки
    window.dispatchEvent(new Event('characterUpdated'));
}

    syncFromTabs() {
        const name = document.getElementById('charName').value || 'Безымянный';
        const role = document.getElementById('genRole').value;
        const stats = {
            INT: parseInt(document.getElementById('statINT').value) || 6,
            REF: parseInt(document.getElementById('statREF').value) || 6,
            DEX: parseInt(document.getElementById('statDEX').value) || 6,
            TECH: parseInt(document.getElementById('statTECH').value) || 6,
            COOL: parseInt(document.getElementById('statCOOL').value) || 6,
            WILL: parseInt(document.getElementById('statWILL').value) || 6,
            LUCK: parseInt(document.getElementById('statLUCK').value) || 6,
            MOVE: parseInt(document.getElementById('statMOVE').value) || 6,
            BODY: parseInt(document.getElementById('statBODY').value) || 6,
            EMP: parseInt(document.getElementById('statEMP').value) || 6
        };
        let skills = {};
        if (window.idealBuilder && typeof window.idealBuilder.getCurrentSkills === 'function') {
            skills = window.idealBuilder.getCurrentSkills();
        } else {
            skills = { "Атлетика": 2, "Восприятие": 2, "Драка": 2, "Уклонение": 2 };
        }
        let gear = { weapons: [], cyberware: [], gear: [], armor: { body: "Лёгкий арморджек", head: "Лёгкий арморджек" } };
        if (window.idealShop && window.idealShop.cart) {
            window.idealShop.cart.forEach(item => {
                if (item.category === 'ranged' || item.category === 'melee') gear.weapons.push(item.item);
                else if (item.category === 'cyber') gear.cyberware.push(item.item);
                else if (item.category === 'gear' || item.category === 'style') gear.gear.push(item.item);
                else if (item.category === 'armor') {
                    if (!gear.armor.body) gear.armor.body = item.item;
                    else if (!gear.armor.head) gear.armor.head = item.item;
                }
            });
        }
        const body = stats.BODY, will = stats.WILL;
        const maxHp = getHP(body, will);
        const severe = Math.ceil(maxHp / 2);
        const humState = computeHumanity({ baseStats: stats, cyberware: gear.cyberware });
        const deathSave = body;
        const savedChar = loadCharacter() || {};
        this.buildCharacterCard({
            name, alias: savedChar.alias || '', role, roleRank: 4, stats, skills, gear, cyberware: gear.cyberware,
            currentHp: maxHp, maxHp, severe, humanity: humState.current, maxHumanity: humState.max, empFrom: humState.empFrom, deathSave, notes: '', avatar: '', money: 0
        });
    }

    attachCardEventHandlers() {
        const healBtn = document.querySelector('.heal-btn');
        const damageBtn = document.querySelector('.damage-btn');
        const closeBtn = document.getElementById('closeCardBtn');
        if (healBtn) {
            healBtn.addEventListener('click', () => {
                const hpSpan = document.querySelector('.current-hp');
                const maxHpSpan = document.querySelector('.derived-stats div:first-child');
                if (!hpSpan || !maxHpSpan) return;
                const match = maxHpSpan.innerText.match(/\d+\s*\/\s*(\d+)/);
                if (!match) return;
                const max = parseInt(match[1]);
                let current = parseInt(hpSpan.innerText);
                const body = parseInt(document.querySelector('.stats-grid .stat-item[data-stat="BODY"] .stat-value')?.innerText) || 6;
                const newHp = Math.min(current + body, max);
                hpSpan.innerText = newHp;
                const char = loadCharacter();
                if (char) {
                    char.currentHp = newHp;
                    saveCharacter(char);
                }
                window.dispatchEvent(new Event('characterUpdated'));
            });
        }
        const cardContainer = document.getElementById('characterCardContainer');
        if (cardContainer) {
            cardContainer.addEventListener('click', (e) => {
                const btn = e.target.closest('.confrontation-btn');
                if (btn) {
                    this.showConfrontationModal();
                }
            });
        }
        const reactionContainer = document.getElementById('characterCardContainer');
        if (reactionContainer) {
            reactionContainer.addEventListener('click', (e) => {
                const btn = e.target.closest('.npc-reaction-btn');
                if (btn) {
                    this.showReactionModal();
                }
            });
        }
        // Увеличение/уменьшение репутации
const repInc = document.querySelector('.reputation-inc-btn');
const repDec = document.querySelector('.reputation-dec-btn');
if (repInc) {
    repInc.addEventListener('click', () => {
        const char = loadCharacter();
        if (char) {
            let newRep = (char.reputation ?? 0) + 1;
            if (newRep > 10) newRep = 10;
            char.reputation = newRep;
            saveCharacter(char);
            this.displaySavedCharacterCard();
        }
    });
}
if (repDec) {
    repDec.addEventListener('click', () => {
        const char = loadCharacter();
        if (char) {
            let newRep = (char.reputation ?? 0) - 1;
            if (newRep < -5) newRep = -5;
            char.reputation = newRep;
            saveCharacter(char);
            this.displaySavedCharacterCard();
        }
    });
}
        if (damageBtn) {
            damageBtn.addEventListener('click', async () => {
                const char = loadCharacter();
                if (!char) {
                    await dialogAlert('Сначала загрузите или создайте персонажа.', {
                        title: 'Персонаж не найден',
                        kind: 'warning'
                    });
                    return;
                }
                const body = (char.baseStats && char.baseStats.BODY) || char.BODY || 6;
                const will = (char.baseStats && char.baseStats.WILL) || char.WILL || 6;
                const maxHp = char.maxHp || getHP(body, will);
                const currentHp = char.currentHp !== undefined ? char.currentHp : maxHp;

                const damage = await openDamageDialog({ currentHp, maxHp });
                if (damage === null) return;

                const newHp = Math.max(0, currentHp - damage);
                char.maxHp = maxHp;
                char.currentHp = newHp;
                saveCharacter(char);
                window.dispatchEvent(new Event('characterUpdated'));
                await showDamageOutcome({ previousHp: currentHp, newHp, maxHp });
            });
        }
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                document.getElementById('characterCardContainer').innerHTML = '';
            });
        }
    }

    escapeHtml(str) {
        if (!str) return '';
        return str.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
    }

    escapeAttr(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }
        // [CYBER-TIP] Тултип с описанием киберимпланта
    buildCyberwareTooltip(cyberName) {
        const info = detailedCyberware.find(i => i.name === cyberName);
        if (!info) return '';

        return `
            <span class="skill-info-icon" aria-label="Описание импланта">i<span class="skill-tooltip">
                <span class="tip-section"><span class="tip-label">Установка</span><span class="tip-text">${this.escapeTip(info.install || '—')}</span></span>
                <span class="tip-section"><span class="tip-label">Эффект</span><span class="tip-text">${this.escapeTip(info.effect || '—')}</span></span>
                <span class="tip-section"><span class="tip-label">Цена / ПЧ</span><span class="tip-text">${info.cost} eb · ПЧ ${info.humanity}</span></span>
            </span></span>`;
    }

        // [TIP] Экранирование текста тултипа — полное, включая кавычки
    escapeTip(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    // [TIP] Тултип с описанием навыка и меткой приоритета для роли
    buildSkillTooltip(skillName, role) {
        const desc = skillDescriptions[skillName];
        if (!desc) return '';
        const template = roleTemplates[role] || {};
        const priority = template[skillName];
        let priorityLabel = '';
        if (priority === 6) priorityLabel = `★ Приоритетный для роли «${role}»`;
        else if (priority === 4) priorityLabel = `☆ Вторичный для роли «${role}»`;
        else if (priority === 2) priorityLabel = `Рекомендуемый для роли «${role}»`;

        return `
            <span class="skill-info-icon" aria-label="Описание навыка">i<span class="skill-tooltip">
                ${priorityLabel ? `<span class="tip-section"><span class="tip-label">Роль</span><span class="tip-text">${this.escapeTip(priorityLabel)}</span></span>` : ''}
                <span class="tip-section"><span class="tip-label">Что это</span><span class="tip-text">${this.escapeTip(desc.what)}</span></span>
                <span class="tip-section"><span class="tip-label">Как применять</span><span class="tip-text">${this.escapeTip(desc.how)}</span></span>
            </span></span>`;
    }


    // Возвращает массив объектов { name, quantity } из массива ammo
    getAmmoFromChar(ammoArray) {
        if (!ammoArray || !ammoArray.length) return [];
        const ammoMap = new Map();
        for (const item of ammoArray) {
            let name = item;
            let quantity = 1;
            // Парсим "Базовые пистолетные патроны x50" или "Базовые пистолетные патроны 50"
            const match = item.match(/(.+)x(\d+)$/i) || item.match(/(.+)\s+(\d+)$/);
            if (match) {
                name = match[1].trim();
                quantity = parseInt(match[2]);
            } else {
                // Если нет числа, считаем 1
                name = item;
                quantity = 1;
            }
            const key = name.toLowerCase();
            if (ammoMap.has(key)) {
                ammoMap.get(key).quantity += quantity;
            } else {
                ammoMap.set(key, { name: name, quantity: quantity });
            }
        }
        return Array.from(ammoMap.values());
    }
    showConfrontationModal() {
        const char = loadCharacter();
        if (!char) {
            alert('Сначала загрузите или создайте персонажа.');
            return;
        }
        const cool = char.baseStats?.COOL || char.COOL || 6;
        const rep = char.reputation !== undefined ? char.reputation : 0;
        const myCoolSpan = document.getElementById('confrontationMyCool');
        const myRepSpan = document.getElementById('confrontationMyRep');
        if (myCoolSpan) myCoolSpan.innerText = cool;
        if (myRepSpan) myRepSpan.innerText = rep;
        const opponentCool = document.getElementById('opponentCool');
        const opponentRep = document.getElementById('opponentRep');
        if (opponentCool) opponentCool.value = 6;
        if (opponentRep) opponentRep.value = 0;
        const resultDiv = document.getElementById('confrontationResult');
        if (resultDiv) resultDiv.innerHTML = '';
        const modal = document.getElementById('confrontationModal');
        if (modal) modal.style.display = 'flex';
    }
    performConfrontation() {
        const char = loadCharacter();
        if (!char) return;
        const myCool = char.baseStats?.COOL || char.COOL || 6;
        const myRep = char.reputation !== undefined ? char.reputation : 0;
        const opponentCool = parseInt(document.getElementById('opponentCool').value) || 6;
        const opponentRep = parseInt(document.getElementById('opponentRep').value) || 0;

        const myRoll = Math.floor(Math.random() * 10) + 1;
        const opponentRoll = Math.floor(Math.random() * 10) + 1;

        const myTotal = myCool + myRep + myRoll;
        const opponentTotal = opponentCool + opponentRep + opponentRoll;

        let resultHtml = `<div><strong>Ваш бросок:</strong> ${myCool} + ${myRep} + ${myRoll} = ${myTotal}</div>`;
        resultHtml += `<div><strong>Бросок противника:</strong> ${opponentCool} + ${opponentRep} + ${opponentRoll} = ${opponentTotal}</div>`;

        if (myTotal > opponentTotal) {
            resultHtml += `<div style="color: #39ff14; margin-top: 10px;"><strong>✅ Вы побеждаете!</strong><br>Противник отступает или получает штраф.</div>`;
        } else if (opponentTotal > myTotal) {
            const choice = confirm('❌ Вы проиграли разборку!\nНажмите "OK" – отступить, "Отмена" – получить штраф -2 ко всем действиям против этого противника.');
            if (choice) {
                resultHtml += `<div style="color: #ff9a3c;"><strong>❌ Вы отступаете.</strong></div>`;
            } else {
                resultHtml += `<div style="color: #ff3c5f;"><strong>❌ Штраф -2 ко всем действиям против этого противника (до победы).</strong></div>`;
            }
        } else {
            resultHtml += `<div style="margin-top: 10px;">🤝 Ничья. Никто не получает преимущества.</div>`;
        }
        const resultDiv = document.getElementById('confrontationResult');
        if (resultDiv) resultDiv.innerHTML = resultHtml;
    }
    showReactionModal() {
        const char = loadCharacter();
        if (!char) {
            alert('Сначала загрузите или создайте персонажа.');
            return;
        }
        const rep = char.reputation !== undefined ? char.reputation : 0;
        const repSpan = document.getElementById('reputationValue');
        if (repSpan) repSpan.innerText = rep;
        const resultDiv = document.getElementById('reactionResult');
        if (resultDiv) resultDiv.innerHTML = '';
        const modal = document.getElementById('reactionModal');
        if (modal) modal.style.display = 'flex';
    }

    checkNPCReaction() {
    const char = loadCharacter();
    if (!char) return;
    const rep = char.reputation !== undefined ? char.reputation : 0;
    const d10 = Math.floor(Math.random() * 10) + 1;
    const isKnown = rep > 0 && d10 < rep;

    // Определяем цветовую тему и иконку на основе репутации
    let themeClass = 'rep-neutral';
    let repIcon = '👤';
    if (rep < 0) {
        themeClass = 'rep-negative';
        repIcon = '⚠️';
    } else if (rep > 0 && isKnown) {
        themeClass = 'rep-positive';
        repIcon = '⭐';
    } else if (rep > 0 && !isKnown) {
        themeClass = 'rep-neutral';
        repIcon = '🔍';
    }

    // Формируем результат
    let resultHtml = `
        <div class="reaction-card ${themeClass}">
            <div class="reaction-header">
                <span class="reaction-icon">${repIcon}</span>
                <span class="reaction-title">Реакция NPC</span>
                <span class="rep-badge">${rep}</span>
            </div>
            <div class="reaction-stats">
                <div class="stat-line">🎲 Бросок d10: <strong>${d10}</strong></div>
                <div class="stat-line">📢 Ваша репутация: <strong>${rep}</strong></div>
            </div>
    `;

    if (rep < 0) {
        resultHtml += `
            <div class="reaction-message negative">
                ⚠️ О вас ходят позорные слухи! NPC знает о вашем предательстве или трусости.
            </div>
        `;
        const reactionRoll = Math.floor(Math.random() * 10) + 1;
        let reactionText = '';
        if (reactionRoll <= 3) reactionText = '😒 Презрение / насмешки';
        else if (reactionRoll <= 6) reactionText = '😨 Осторожность / страх';
        else reactionText = '👎 Враждебность / желание наказать';
        resultHtml += `<div class="reaction-detail">Реакция: ${reactionText}</div>`;
    } 
    else if (rep === 0) {
        resultHtml += `
            <div class="reaction-message neutral">
                ❌ NPC не знает о вас. Вы для него обычный прохожий.
            </div>
        `;
        const reactionRoll = Math.floor(Math.random() * 10) + 1;
        let reactionText = '';
        if (reactionRoll <= 4) reactionText = '🙂 Безразлично';
        else if (reactionRoll <= 7) reactionText = '😐 Нейтрально';
        else reactionText = '😕 Небольшое недоверие';
        resultHtml += `<div class="reaction-detail">Реакция: ${reactionText}</div>`;
    }
    else if (rep > 0 && isKnown) {
        resultHtml += `
            <div class="reaction-message positive">
                ✅ NPC знает о вас! Он слышал о ваших подвигах.
            </div>
        `;
        let reactionText = '';
        const reactionRoll = Math.floor(Math.random() * 10) + 1;
        if (rep >= 8) {
            if (reactionRoll <= 3) reactionText = '🙏 Благоговение / восхищение';
            else if (reactionRoll <= 6) reactionText = '🤝 Желание помочь / услужить';
            else reactionText = '😨 Страх и уважение';
        } else if (rep >= 4) {
            if (reactionRoll <= 4) reactionText = '🙂 Дружелюбно / готов поболтать';
            else if (reactionRoll <= 7) reactionText = '😊 Заинтересованность в сотрудничестве';
            else reactionText = '😎 Восхищение';
        } else {
            if (reactionRoll <= 5) reactionText = '😐 Нейтрально / слегка заинтересован';
            else reactionText = '😉 Небольшая симпатия';
        }
        resultHtml += `<div class="reaction-detail">Реакция: ${reactionText}</div>`;
    }
    else if (rep > 0 && !isKnown) {
        resultHtml += `
            <div class="reaction-message neutral">
                ❌ NPC не слышал о вас. Ваша репутация пока не достигла его ушей.
            </div>
        `;
        const reactionRoll = Math.floor(Math.random() * 10) + 1;
        let reactionText = '';
        if (reactionRoll <= 5) reactionText = '🙂 Обычное безразличие';
        else reactionText = '😐 Нейтрально';
        resultHtml += `<div class="reaction-detail">Реакция: ${reactionText}</div>`;
    }

    resultHtml += `</div>`;
    document.getElementById('reactionResult').innerHTML = resultHtml;
}
}