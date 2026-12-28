// modules/gm/npc-card-parts.js
// Общие элементы карточек NPC и противников: оружие с расшифровкой атаки,
// навыки с формулой «характеристика + ранг» и кнопки броска атаки.
import { icon } from '../ui/icons.js';
import { renderRangeSelect, resolveWeaponDV } from '../combat/range-dv.js';
import {
    STAT_LABELS, escapeHtml, getWeaponAttackDetails, formatWeaponLine, getSkillStat
} from './npc-rules.js';

/** Подсказка к строке атаки: «1d10 + РЕФ 6 + Короткоствольное оружие 4 = 1d10 + 10». */
export function attackHint(details) {
    return details.breakdown
        ? `Бросок атаки: 1d10 + ${details.breakdown} = 1d10 + ${details.total}`
        : `Бросок атаки: 1d10 + ${details.total}`;
}

/**
 * Оружие NPC: название, урон, итоговая атака, расшифровка (характеристика + ранг навыка),
 * технические параметры и кнопка броска атаки.
 */
export function renderWeapons(entity) {
    if (!entity.weapons || !entity.weapons.length) {
        return '<span class="tg-muted">Без оружия</span>';
    }
    return entity.weapons.map((w, idx) => {
        const meta = formatWeaponLine(w);
        const details = getWeaponAttackDetails(w, entity.skills, entity.stats, entity.skillRanks);
        const hint = attackHint(details);
        return `<div class="tg-weapon" data-weapon-idx="${idx}">
            <div class="tg-weapon-head">
                <span class="tg-weapon-name">${icon(w.melee ? 'knife' : 'pistol', { size: 13 })} ${escapeHtml(w.name)}</span>
                <span class="tg-weapon-dmg">${escapeHtml(w.dmg)}</span>
            </div>
            <div class="tg-weapon-meta">
                <span class="tg-attack-line" title="${escapeHtml(hint)}">
                    <span class="tg-attack-total">атака +${details.total}</span>
                    ${details.breakdown ? `<span class="tg-attack-break">= ${escapeHtml(details.breakdown)}</span>` : ''}
                </span>
                ${meta ? `<span class="tg-weapon-tech">· ${escapeHtml(meta)}</span>` : ''}
                <button type="button" class="tg-roll-btn" data-roll-weapon="${idx}" title="${escapeHtml(hint)}" aria-label="Бросить атаку: ${escapeHtml(w.name)}">${icon('dice', { size: 12 })} Бросок</button>
            </div>
            ${renderRangeSelect(w, idx)}
            <div class="tg-roll-result" data-roll-result="${idx}" role="status" aria-live="polite" hidden></div>
        </div>`;
    }).join('');
}

/** Навыки NPC: база, ранг и формула в подсказке. */
export function renderSkills(entity) {
    return Object.entries(entity.skills || {})
        .sort((a, b) => b[1] - a[1])
        .map(([skill, base]) => {
            const rank = entity.skillRanks?.[skill];
            const statKey = getSkillStat(skill);
            const statValue = statKey && entity.stats ? entity.stats[statKey] : null;
            const statRu = statKey ? (STAT_LABELS[statKey]?.ru || statKey) : '';
            const formula = rank != null && statValue != null
                ? `${skill} = ${statRu} ${statValue} + ${rank} р. = ${base}`
                : skill;
            return `<span class="tg-skill" title="${escapeHtml(formula)}">${escapeHtml(skill)} <strong>+${base}</strong>${rank != null ? `<em>${rank} р.</em>` : ''}</span>`;
        })
        .join('');
}

/**
 * Бросок атаки по правилам CP RED: 1d10 + база навыка (характеристика + ранг).
 * Натуральная 10 — критический успех (бросок d10 добавляется), 1 — провал (вычитается).
 */
export function rollWeaponAttack(details, rng = Math.random) {
    const d10 = Math.floor(rng() * 10) + 1;
    const total = d10 + details.total;
    const outcome = d10 === 10
        ? { type: 'crit', label: 'Крит! Бросьте d10 ещё раз и добавьте', bonus: Math.floor(rng() * 10) + 1 }
        : d10 === 1
            ? { type: 'fumble', label: 'Провал! Бросьте d10 ещё раз и вычтите', bonus: Math.floor(rng() * 10) + 1 }
            : null;
    const final = outcome ? (outcome.type === 'crit' ? total + outcome.bonus : total - outcome.bonus) : total;
    return { d10, total, final, outcome };
}

/** Делегированный обработчик кнопок «Бросок» внутри контейнера с карточками. */
export function bindWeaponRolls(container, entity) {
    if (!container) return;
    container.querySelectorAll('.tg-roll-btn').forEach(btn => {
        btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const idx = parseInt(btn.dataset.rollWeapon, 10);
            const weapon = entity.weapons?.[idx];
            if (!weapon) return;
            const details = getWeaponAttackDetails(weapon, entity.skills, entity.stats, entity.skillRanks);
            const roll = rollWeaponAttack(details);
            const resultEl = btn.closest('.tg-weapon')?.querySelector('.tg-roll-result');
            if (!resultEl) return;
            const formula = `d10 ${roll.d10} + ${details.total}`
                + (details.breakdown ? ` (${details.breakdown})` : '');
            const outcomeText = roll.outcome
                ? ` <span class="tg-roll-note">${roll.outcome.label}: ${roll.outcome.type === 'crit' ? '+' : '−'}${roll.outcome.bonus} → ${roll.final}</span>`
                : '';
            // Попадание/промах по СЛ дистанции (если оружие дальнее или холодное).
            let verdictHtml = '';
            const weaponEl = btn.closest('.tg-weapon');
            const rangeSel = weaponEl?.querySelector('.tg-range-select');
            const dvInfo = resolveWeaponDV(weapon, rangeSel?.value || '');
            if (dvInfo.status === 'off-range') {
                verdictHtml = ` <span class="tg-roll-verdict tg-roll-verdict--off">ВНЕ ДАЛИЧНОСТИ</span>`;
            } else if (dvInfo.status === 'ranged' || dvInfo.status === 'melee') {
                const hit = roll.final >= dvInfo.dv;
                const verdictClass = hit ? 'tg-roll-verdict--hit' : 'tg-roll-verdict--miss';
                const verdictText = hit ? 'ПОПАДАНИЕ' : 'ПРОМАХ';
                verdictHtml = ` <span class="tg-roll-verdict ${verdictClass}">${verdictText} (СЛ ${dvInfo.dv}, ${dvInfo.label})</span>`;
            }
            resultEl.innerHTML = `<span class="tg-roll-formula">${escapeHtml(formula)} =</span> <strong>${roll.total}</strong>${outcomeText}${verdictHtml}`;
            resultEl.classList.toggle('is-crit', roll.outcome?.type === 'crit');
            resultEl.classList.toggle('is-fumble', roll.outcome?.type === 'fumble');
            resultEl.hidden = false;
            btn.classList.add('is-rolled');
        });
    });
}
