// modules/combat/auto-fire.js
import { rangedWeapons } from '../../data.js';
import { loadCharacter } from '../../storage.js';
import { getSoloBonuses } from './solo-awareness.js';

export class AutoFireUI {
    constructor() {
        this.weaponsList = this.getAutoFireWeapons();
        this.initUI();
        window.autoFireUI = this;
    }

    // Собираем всё оружие, способное к автоогню, и извлекаем множитель
    getAutoFireWeapons() {
        const weapons = [];
        for (const w of rangedWeapons) {
            if (w.notes && w.notes.includes('Автоогонь')) {
                const match = w.notes.match(/Автоогонь\((\d+)\)/);
                let multiplier = 3; // по умолчанию
                if (match) multiplier = parseInt(match[1]);
                weapons.push({
                    name: w.name,
                    multiplier: multiplier,
                    // Сохраняем тип для группировки в таблице (ПП или винтовка)
                    category: w.name.includes('ПП') ? 'smg' : (w.name.includes('винтовка') ? 'rifle' : 'other')
                });
            }
        }
        // Добавляем экзотическое оружие, если его нет в списке (например, Helix)
        const hasHelix = weapons.some(w => w.name === 'Tsunami Arms Helix');
        if (!hasHelix) {
            weapons.push({ name: 'Tsunami Arms Helix', multiplier: 5, category: 'exotic' });
        }
        return weapons;
    }

    initUI() {
        let container = document.getElementById('combat-formulas');
        if (!container) {
            console.warn('AutoFireUI: контейнер #combat-formulas не найден');
            return;
        }
        if (!document.getElementById('autoFireCard')) {
            const card = document.createElement('div');
            card.id = 'autoFireCard';
            card.className = 'card';
            card.innerHTML = this.getHTML();
            container.appendChild(card);
            this.attachEvents();
            this.syncFromCharacter(true);
            // Обновляем список оружия и данные при смене персонажа (импорт/снаряжение)
            window.addEventListener('characterUpdated', () => {
                this.syncFromCharacter(true);
            });
        }
    }

    getHTML() {
        return `
            <h3>🔥 Автоматический огонь <span class="combat-card-sub">только оружие с автоогнём</span></h3>
            <div class="auto-fire-toolbar">
                <span class="auto-fire-source" id="afWeaponHint"></span>
                <button type="button" id="afLoadFromCharBtn" class="cyber-btn small" title="Подтянуть РЕФ, навык «Автоогонь» и оружие из карточки персонажа"><span data-icon="download" data-icon-size="14"></span> Из карточки</button>
            </div>
            <div class="auto-fire-form">
                <div class="auto-fire-grid">
                    <label class="field"><span>РЕФ атакующего</span><input type="number" id="afRef" value="6" min="2" max="10" step="1"></label>
                    <label class="field"><span>Навык «Автоогонь»</span><input type="number" id="afSkill" value="6" min="0" max="10" step="1"></label>
                    <label class="field"><span>Бросок d10</span>
                        <select id="afD10">
                            <option value="0">🎲 Автоматический</option>
                            <option value="1">1</option><option value="2">2</option><option value="3">3</option>
                            <option value="4">4</option><option value="5">5</option><option value="6">6</option>
                            <option value="7">7</option><option value="8">8</option><option value="9">9</option>
                            <option value="10">10</option>
                        </select>
                    </label>
                    <label class="field auto-fire-weapon"><span>Оружие</span>
                        <select id="afWeaponSelect"></select>
                    </label>
                    <label class="field auto-fire-distance"><span>Дистанция, м <output id="afDistanceVal" class="auto-fire-distance-value">25</output></span>
                        <input type="range" id="afDistance" min="0" max="100" value="25" step="1">
                    </label>
                    <label class="field"><span>ОС брони цели</span><input type="number" id="afArmor" value="11" min="0" step="1"></label>
                </div>

                <div class="combat-check-row">
                    <label class="combat-check">
                        <input type="checkbox" id="afColdWeaponCheck">
                        <span class="combat-check-copy">
                            <strong>Холодное оружие</strong>
                            <small>игнорирует половину ОС (округление вверх)</small>
                        </span>
                    </label>
                </div>

                <!-- Таблица СЛ для автоогня (динамическая) -->
                <div class="auto-fire-table-wrap">
                    <table class="cyber-table auto-fire-table">
                        <thead>
                            <tr><th>Оружие / категория</th><th>0–6 м</th><th>7–12 м</th><th>13–25 м</th><th>26–50 м</th><th>51–100 м</th><th>Текущая СЛ</th><th>Множитель</th></tr>
                        </thead>
                        <tbody id="autoFireTableBody">
                            <!-- строки будут добавлены динамически -->
                        </tbody>
                    </table>
                    <p class="note">* Значения СЛ для автоматического огня (стр. 173 Core Rulebook).</p>
                </div>

                <button id="calcAutoFireBtn" class="cyber-btn"><span data-icon="explosion" data-icon-size="14"></span> Открыть огонь</button>
                <div id="autoFireResult" class="info-block"></div>
            </div>
        `;
    }

    // ─── Оружие с автоогнём из инвентаря персонажа ───────────
    getInventoryAutoFireWeapons() {
        const char = loadCharacter();
        const stored = ((char && char.gear && char.gear.weapons) || [])
            .map(name => String(name || '').trim())
            .filter(Boolean);
        const result = [];
        const seen = new Set();
        for (const name of stored) {
            const found = this.weaponsList.find(w => w.name.toLowerCase() === name.toLowerCase());
            if (found && !seen.has(found.name)) {
                seen.add(found.name);
                result.push(found);
            }
        }
        return result;
    }

    getFinalStat(statKey, fallback = 6) {
        if (window.__finalStats && window.__finalStats[statKey] !== undefined) {
            return window.__finalStats[statKey];
        }
        const char = loadCharacter();
        if (char && char.baseStats && char.baseStats[statKey] !== undefined) {
            return char.baseStats[statKey];
        }
        return fallback;
    }

    hasSkill(char, skillKey) {
        if (!char || !char.skills) return false;
        const lower = skillKey.toLowerCase();
        return Object.keys(char.skills).some(k => k.toLowerCase() === lower || k.toLowerCase().includes(lower));
    }

    findSkillLevel(char, skillKey) {
        if (!char || !char.skills) return 0;
        if (char.skills[skillKey] !== undefined) return char.skills[skillKey];
        const lower = skillKey.toLowerCase();
        const found = Object.keys(char.skills).find(k => k.toLowerCase() === lower || k.toLowerCase().includes(lower));
        return found ? char.skills[found] : 0;
    }

    populateWeaponSelect(preferredName = null) {
        const select = document.getElementById('afWeaponSelect');
        if (!select) return;

        let prevName = null;
        try {
            prevName = select.value ? JSON.parse(select.value).name : null;
        } catch (e) { prevName = null; }

        const inventory = this.getInventoryAutoFireWeapons();
        const invNames = new Set(inventory.map(w => w.name));
        const catalogRest = this.weaponsList.filter(w => !invNames.has(w.name));

        select.innerHTML = '';
        const addGroup = (label, list) => {
            if (!list.length) return;
            const group = document.createElement('optgroup');
            group.label = label;
            list.forEach(w => {
                const option = document.createElement('option');
                option.value = JSON.stringify({ name: w.name, multiplier: w.multiplier, category: w.category });
                option.textContent = `${w.name} (множитель ×${w.multiplier})`;
                group.appendChild(option);
            });
            select.appendChild(group);
        };
        if (inventory.length) addGroup('Из инвентаря', inventory);
        addGroup(inventory.length ? 'Каталог (нет в инвентаре)' : 'Каталог оружия с автоогнём', catalogRest);

        // Приоритет: явно переданное оружие → прежний выбор → первое из инвентаря → первое из каталога
        const desired = preferredName || prevName;
        const desiredName = desired && this.weaponsList.some(w => w.name === desired)
            ? desired
            : (inventory[0]?.name || this.weaponsList[0]?.name);
        if (desiredName) {
            const option = [...select.options].find(o => {
                try { return JSON.parse(o.value).name === desiredName; } catch (e) { return false; }
            });
            if (option) select.value = option.value;
        }
    }

    // ─── Подтянуть РЕФ, навык и оружие из карточки персонажа ──
    syncFromCharacter(repopulate = true, preferredName = null) {
        const char = loadCharacter();
        if (repopulate) this.populateWeaponSelect(preferredName);
        if (!char) {
            this.updateSLDisplay();
            this.updateSourceHint();
            return;
        }
        const refInput = document.getElementById('afRef');
        const skillInput = document.getElementById('afSkill');
        if (refInput) refInput.value = this.getFinalStat('REF', 6);
        if (skillInput && (this.hasSkill(char, 'Автоогонь') || this.findSkillLevel(char, 'Автоогонь') > 0)) {
            skillInput.value = this.findSkillLevel(char, 'Автоогонь');
        }
        this.updateSLDisplay();
        this.updateSourceHint();
    }

    // Вызывается из калькулятора атаки при выборе оружия из инвентаря
    onAttackWeaponChange(weaponName, isRanged = true) {
        if (!isRanged || !weaponName) return;
        const weapon = this.weaponsList.find(w => w.name.toLowerCase() === String(weaponName).toLowerCase());
        if (!weapon) return;
        const select = document.getElementById('afWeaponSelect');
        if (!select) return;
        const option = [...select.options].find(o => {
            try { return JSON.parse(o.value).name === weapon.name; } catch (e) { return false; }
        });
        if (!option) return;
        select.value = option.value;
        this.updateSLDisplay();
        this.updateSourceHint();
    }

    updateSourceHint() {
        const hint = document.getElementById('afWeaponHint');
        if (!hint) return;
        const char = loadCharacter();
        if (!char) {
            hint.textContent = 'Персонаж не загружен — выберите оружие из каталога вручную.';
            return;
        }
        let selected = null;
        try {
            const raw = document.getElementById('afWeaponSelect')?.value;
            if (raw) selected = JSON.parse(raw);
        } catch (e) { selected = null; }
        const invNames = new Set(this.getInventoryAutoFireWeapons().map(w => w.name));
        const ref = document.getElementById('afRef')?.value ?? '—';
        const skill = document.getElementById('afSkill')?.value ?? '—';
        let weaponPart = '';
        if (selected) {
            weaponPart = invNames.has(selected.name)
                ? ` Оружие: ${selected.name} (из инвентаря).`
                : ` Оружие: ${selected.name} (из каталога — в инвентаре нет оружия с автоогнём).`;
        }
        hint.textContent = `📥 Из карточки: РЕФ ${ref}, «Автоогонь» ${skill}.${weaponPart}`;
    }

    // Определяем СЛ для конкретной категории оружия
    getSL(category, distance) {
        if (category === 'smg') {
            if (distance <= 6) return 20;
            if (distance <= 12) return 17;
            if (distance <= 25) return 20;
            if (distance <= 50) return 25;
            if (distance <= 100) return 30;
            return 999;
        } else { // rifle, exotic (используем таблицу винтовки)
            if (distance <= 6) return 22;
            if (distance <= 12) return 20;
            if (distance <= 25) return 17;
            if (distance <= 50) return 20;
            if (distance <= 100) return 25;
            return 999;
        }
    }

    // Обновляет таблицу СЛ и отображает текущую СЛ для выбранного оружия
    updateSLDisplay() {
        const tbody = document.getElementById('autoFireTableBody');
        if (!tbody) return;
        // Группируем оружие для отображения в таблице (чтобы не было дубликатов)
        const groups = new Map();
        for (const w of this.weaponsList) {
            const key = `${w.category}_${w.multiplier}`;
            if (!groups.has(key)) {
                groups.set(key, { names: [], category: w.category, multiplier: w.multiplier });
            }
            groups.get(key).names.push(w.name);
        }
        // Преобразуем в массив и сортируем
        const groupArray = Array.from(groups.values());
        const distance = parseInt(document.getElementById('afDistance')?.value || '25');
        let html = '';
        for (const grp of groupArray) {
            const sl = this.getSL(grp.category, distance);
            const namesStr = grp.names.join(', ');
            html += `
                <tr>
                    <td><strong>${namesStr}</strong></td>
                    <td>${this.getSL(grp.category, 6)}</td>
                    <td>${this.getSL(grp.category, 12)}</td>
                    <td>${this.getSL(grp.category, 25)}</td>
                    <td>${this.getSL(grp.category, 50)}</td>
                    <td>${this.getSL(grp.category, 100)}</td>
                    <td>${sl >= 999 ? '—' : sl}</td>
                    <td>×${grp.multiplier}</td>
                </tr>
            `;
        }
        tbody.innerHTML = html;

        // Подсветка строки выбранного оружия
        const selectedStr = document.getElementById('afWeaponSelect')?.value;
        if (selectedStr) {
            const selected = JSON.parse(selectedStr);
            const rows = tbody.querySelectorAll('tr');
            rows.forEach(row => {
                const nameCell = row.cells[0];
                if (nameCell && nameCell.innerText.includes(selected.name)) {
                    row.classList.add('active-row');
                } else {
                    row.classList.remove('active-row');
                }
            });
        }
    }

    attachEvents() {
        const distanceSlider = document.getElementById('afDistance');
        const distanceSpan = document.getElementById('afDistanceVal');
        const weaponSelect = document.getElementById('afWeaponSelect');
        if (distanceSlider && distanceSpan) {
            distanceSlider.addEventListener('input', (e) => {
                distanceSpan.innerText = e.target.value;
                this.updateSLDisplay();
            });
        }
        if (weaponSelect) {
            weaponSelect.addEventListener('change', () => {
                this.updateSLDisplay();
                this.updateSourceHint();
            });
        }
        document.getElementById('afLoadFromCharBtn')?.addEventListener('click', () => {
            const attackName = document.getElementById('attackWeaponSelect')?.value;
            const preferred = attackName && this.weaponsList.some(w => w.name === attackName) ? attackName : null;
            this.syncFromCharacter(true, preferred);
        });
        const calcBtn = document.getElementById('calcAutoFireBtn');
        if (calcBtn) calcBtn.addEventListener('click', () => this.calculate());
    }

    calculate() {
        const ref = parseInt(document.getElementById('afRef')?.value || '6');
        const skill = parseInt(document.getElementById('afSkill')?.value || '6');
        let d10 = parseInt(document.getElementById('afD10')?.value || '0');
        if (d10 === 0) d10 = Math.floor(Math.random() * 10) + 1;

        const weaponSelect = document.getElementById('afWeaponSelect');
        let selectedWeapon = null;
        if (weaponSelect && weaponSelect.value) {
            selectedWeapon = JSON.parse(weaponSelect.value);
        } else if (this.weaponsList.length > 0) {
            selectedWeapon = { name: this.weaponsList[0].name, multiplier: this.weaponsList[0].multiplier, category: this.weaponsList[0].category };
        }
        if (!selectedWeapon) return;

        const multiplier = selectedWeapon.multiplier;
        const category = selectedWeapon.category;
        const distance = parseInt(document.getElementById('afDistance')?.value || '25');
        const armor = parseInt(document.getElementById('afArmor')?.value || '0');
        const armorOriginal = armor;
        const cold = document.getElementById('afColdWeaponCheck')?.checked || false;
        if (cold) armor = Math.ceil(armor / 2);

        const sl = this.getSL(category, distance);
        const soloBonus = getSoloBonuses(loadCharacter()).attack;
        const attackRoll = ref + skill + d10 + soloBonus;
        const excess = attackRoll - sl;
        const isHit = (excess > 0 && sl !== 999);
        const soloFormula = soloBonus > 0 ? ` + ${soloBonus} (Точная атака)` : '';

        let resultHtml = '';
        if (!isHit) {
            resultHtml = `
                <div class="combat-roll-result combat-roll-result--miss">
                    <div class="combat-roll-result__head">❌ ПРОМАХ!</div>
                    <div class="combat-roll-result__meta">Оружие: ${selectedWeapon.name}</div>
                    <div class="combat-roll-result__formula">Бросок: ${ref} (РЕФ) + ${skill} (Автоогонь) + ${d10}${soloFormula} = ${attackRoll}</div>
                    <div class="combat-roll-result__meta">СЛ: ${sl} (дистанция ${distance} м)</div>
                </div>
            `;
        } else {
            let effectiveExcess = Math.min(excess, multiplier);
            const r1 = Math.floor(Math.random() * 6) + 1;
            const r2 = Math.floor(Math.random() * 6) + 1;
            const damageRoll = r1 + r2;
            let rawDamage = damageRoll * effectiveExcess;
            const absorbed = Math.min(rawDamage, armor);
            let finalDamage = Math.max(0, rawDamage - armor);
            const isCritical = (r1 === 6 && r2 === 6);
            resultHtml = `
                <div class="combat-roll-result combat-roll-result--hit">
                    <div class="combat-roll-result__head">✅ ПОПАДАНИЕ!</div>
                    <div class="combat-roll-result__meta">Оружие: ${selectedWeapon.name} (множитель ×${multiplier})</div>
                    <div class="combat-roll-result__formula">Бросок: ${ref}+${skill}+${d10}${soloFormula} = ${attackRoll}</div>
                    <div class="combat-roll-result__meta">СЛ: ${sl}, превышение: ${excess} (ограничено ×${multiplier} → ${effectiveExcess})</div>
                    <div class="combat-roll-result__formula">Урон 2d6: [${r1},${r2}] = ${damageRoll} × ${effectiveExcess} = ${rawDamage}</div>
                    <div class="combat-roll-result__meta">Броня цели: ${cold ? `ОС ${armorOriginal} → ½ для холодного оружия = ${armor}` : `ОС ${armorOriginal}`} → поглощено ${absorbed} из ${rawDamage}; итог: ${rawDamage} − ${absorbed} = <strong>${finalDamage} ПЗ</strong>${finalDamage > 0 ? '' : ' (броня поглотила весь урон)'}</div>
                    ${isCritical ? '<div class="combat-roll-result__crit">💥 КРИТИЧЕСКАЯ ТРАВМА! (две шестёрки)</div>' : ''}
                </div>
            `;
        }
        const resultDiv = document.getElementById('autoFireResult');
        if (resultDiv) resultDiv.innerHTML = resultHtml;
    }
}