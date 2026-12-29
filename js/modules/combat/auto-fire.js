// modules/combat/auto-fire.js
import { rangedWeapons } from '../../data.js';

export class AutoFireUI {
    constructor() {
        this.weaponsList = this.getAutoFireWeapons();
        this.initUI();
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
            this.populateWeaponSelect();
            this.updateSLDisplay();
        }
    }

    getHTML() {
        return `
            <h3>🔥 Автоматический огонь <span class="combat-card-sub">все виды оружия</span></h3>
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

    populateWeaponSelect() {
        const select = document.getElementById('afWeaponSelect');
        if (!select) return;
        select.innerHTML = '';
        for (const w of this.weaponsList) {
            const option = document.createElement('option');
            option.value = JSON.stringify({ name: w.name, multiplier: w.multiplier, category: w.category });
            option.textContent = `${w.name} (множитель ×${w.multiplier})`;
            select.appendChild(option);
        }
        // Выбираем первый по умолчанию
        if (this.weaponsList.length > 0) select.selectedIndex = 0;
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
            weaponSelect.addEventListener('change', () => this.updateSLDisplay());
        }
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
        const attackRoll = ref + skill + d10;
        const excess = attackRoll - sl;
        const isHit = (excess > 0 && sl !== 999);

        let resultHtml = '';
        if (!isHit) {
            resultHtml = `
                <div class="combat-roll-result combat-roll-result--miss">
                    <div class="combat-roll-result__head">❌ ПРОМАХ!</div>
                    <div class="combat-roll-result__meta">Оружие: ${selectedWeapon.name}</div>
                    <div class="combat-roll-result__formula">Бросок: ${ref} (РЕФ) + ${skill} (Автоогонь) + ${d10} = ${attackRoll}</div>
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
                    <div class="combat-roll-result__formula">Бросок: ${ref}+${skill}+${d10} = ${attackRoll}</div>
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