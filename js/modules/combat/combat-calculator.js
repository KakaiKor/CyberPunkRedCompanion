// modules/combat/combat-calculator.js
import { critBody, critHead } from '../../data.js';
import { loadCharacter } from '../../storage.js';
import { getSoloBonuses } from './solo-awareness.js';
import { icon } from '../ui/icons.js';

export class CombatCalculatorUI {
    constructor() {
        this.attachDamageHandler();
        this.attachCritHandlers();
    }

    // ─── Урон и броня ────────────────────────────────────────
    attachDamageHandler() {
        const rollDamageBtn = document.getElementById('rollDamageBtn');
        const damageDiceSelect = document.getElementById('damageDice');
        const armorInput = document.getElementById('armorInput');
        const coldCheck = document.getElementById('coldWeaponCheck');
        const weaknessCheck = document.getElementById('soloWeaknessCheck');
        const damageResultDiv = document.getElementById('damageResult');

        if (!rollDamageBtn) return;

        rollDamageBtn.addEventListener('click', () => {
            const diceString = damageDiceSelect?.value || '2d6';
            const { total, rolls, sixes } = this.rollDice(diceString);
            const armorOriginal = parseInt(armorInput?.value) || 0;
            const cold = coldCheck?.checked || false;
            const armorEffective = cold ? Math.ceil(armorOriginal / 2) : armorOriginal;

            const solo = getSoloBonuses(loadCharacter());
            const weaknessActive = !!(weaknessCheck && weaknessCheck.checked && !weaknessCheck.disabled);
            const weaknessBonus = weaknessActive ? Math.max(0, Number(solo.weakness) || 0) : 0;
            const totalBeforeArmor = total + weaknessBonus;
            const absorbed = Math.min(totalBeforeArmor, armorEffective);
            const finalDamage = Math.max(0, totalBeforeArmor - armorEffective);

            const isCrit = sixes >= 2;

            let html = `
                <div class="damage-roll-result">
                    <div class="damage-roll-step">
                        <span class="damage-roll-label">1 · Бросок урона</span>
                        <div class="damage-roll-formula">
                            <strong>${diceString}</strong> → [${rolls.join(', ')}] = <strong>${total}</strong> урона
                            ${weaknessBonus > 0
                                ? `<br><span class="damage-solo-bonus">${icon('target', { size: 12 })} Выявление слабости: +${weaknessBonus} → <strong>${totalBeforeArmor}</strong> урона до брони</span>`
                                : ''}
                        </div>
                    </div>
                    <div class="damage-roll-step">
                        <span class="damage-roll-label">2 · Броня цели</span>
                        <div class="damage-roll-armor">
                            ${cold
                                ? `⚔️ Холодное оружие: ОС ${armorOriginal} → половина ОС (округление вверх) = <strong>${armorEffective}</strong><br>`
                                : `ОС брони цели: <strong>${armorOriginal}</strong><br>`}
                            Броня поглощает <strong>${absorbed}</strong> из ${totalBeforeArmor} урона
                        </div>
                    </div>
                    <div class="damage-roll-step">
                        <span class="damage-roll-label">3 · Расчёт</span>
                        <div class="damage-roll-calc">${totalBeforeArmor}${weaknessBonus > 0 ? ` (${total} + ${weaknessBonus})` : ''} (урон) − ${absorbed} (поглотила броня) = <strong>${finalDamage} ПЗ</strong></div>
                    </div>
                    <div class="damage-roll-final">
                        💥 Итоговый урон: <strong>${finalDamage} ПЗ</strong>
                        <span class="damage-roll-final-note">${finalDamage > 0
                            ? `Цель теряет ${finalDamage} ПЗ.`
                            : 'Броня поглотила весь удар — цель не теряет ПЗ.'}</span>
                    </div>
            `;

            if (isCrit) {
                html += `
                    <div class="damage-roll-crit">
                        💀 <strong>КРИТИЧЕСКАЯ ТРАВМА!</strong> (${sixes} шестёрки на кубах)
                        <br><span style="font-size:0.85em; color:#9aa4bf;">→ Перейди во вкладку «🩹 Травмы» и брось крит</span>
                    </div>
                `;
            }

                        html += `</div>`;
            if (damageResultDiv) damageResultDiv.innerHTML = html;
            if (weaknessActive && weaknessCheck) weaknessCheck.checked = false;

            // ─── [ЮКИ] Оповещаем о броске урона ────────────────
            const weaponName = document.getElementById('attackWeaponSelect')?.value || null;
            window.dispatchEvent(new CustomEvent('skillCheckRolled', {
                detail: {
                    skill: weaponName ? `Урон: ${weaponName}` : 'Урон',
                    total: finalDamage,
                    d10: total,       // сумма кубов урона
                    mod: -absorbed + weaknessBonus, // бонус к урону и поглощение бронёй
                    success: isCrit,  // критическая травма
                    kind: 'damage',
                    sixes: sixes,
                    rawTotal: totalBeforeArmor,
                    soloWeaknessBonus: weaknessBonus,
                    armor: armorOriginal,
                    effectiveArmor: armorEffective
                }
            }));
        });
    }

    // ─── Критические травмы ──────────────────────────────────
    attachCritHandlers() {
               document.getElementById('rollCritBtn')?.addEventListener('click', () => {
            const r = Math.floor(Math.random() * 11) + 2;
            const crit = critBody.find(c => c.roll === r);
            document.getElementById('critResult').innerHTML = `
                <div class="crit-roll-result">
                    <div><strong>По телу:</strong> 2d6 → <strong>${r}</strong></div>
                    <div class="crit-name">${crit ? crit.name : '— не найдено —'}</div>
                    <div class="crit-effect">${crit ? crit.effect : ''}</div>
                    ${crit && crit.treat ? `<div class="crit-treat">Лечение: ${crit.treat}</div>` : ''}
                </div>
            `;

            // ─── [ЮКИ] Логируем полученную критическую травму ──
            if (crit) {
                window.dispatchEvent(new CustomEvent('skillCheckRolled', {
                    detail: {
                        skill: `Травма (тело): ${crit.name}`,
                        total: r,
                        success: false,
                        kind: 'trauma'
                    }
                }));
            }
        });

               document.getElementById('rollCritHeadBtn')?.addEventListener('click', () => {
            const r = Math.floor(Math.random() * 11) + 2;
            const crit = critHead.find(c => c.roll === r);
            document.getElementById('critResult').innerHTML = `
                <div class="crit-roll-result">
                    <div><strong>По голове:</strong> 2d6 → <strong>${r}</strong></div>
                    <div class="crit-name">${crit ? crit.name : '— не найдено —'}</div>
                    <div class="crit-effect">${crit ? crit.effect : ''}</div>
                    ${crit && crit.treat ? `<div class="crit-treat">Лечение: ${crit.treat}</div>` : ''}
                </div>
            `;

            // ─── [ЮКИ] Логируем полученную критическую травму ──
            if (crit) {
                window.dispatchEvent(new CustomEvent('skillCheckRolled', {
                    detail: {
                        skill: `Травма (голова): ${crit.name}`,
                        total: r,
                        success: false,
                        kind: 'trauma'
                    }
                }));
            }
        });
    }

    // ─── Бросок кубиков ──────────────────────────────────────
    rollDice(diceString) {
        const [count, sides] = diceString.split('d').map(Number);
        let total = 0;
        const rolls = [];
        let sixes = 0;
        for (let i = 0; i < count; i++) {
            const roll = Math.floor(Math.random() * sides) + 1;
            rolls.push(roll);
            total += roll;
            if (roll === 6) sixes++;
        }
        return { total, rolls, sixes };
    }
}