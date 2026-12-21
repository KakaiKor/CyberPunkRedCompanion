import { computeHumanity } from '../humanity-rules.js';
import { icon } from '../ui/icons.js';

export function renderHumanityStep(data) {
    const emp = data.stats?.EMP || 6;
    const info = computeHumanity({ baseStats: { EMP: emp }, cyberware: data.cyberware || [] });
    const baseHumanity = info.baseMax;
    const loss = info.lossTotal;
    const finalHumanity = info.current;
    const maxHumanity = info.max;
    const riskIcon = finalHumanity <= 0
        ? icon('skull', { size: 14 })
        : finalHumanity < 50
            ? icon('info', { size: 14 })
            : icon('check', { size: 14 });
    const riskText = finalHumanity <= 0
        ? 'КИБЕРПСИХОЗ!'
        : finalHumanity < 30
            ? 'Высокий риск'
            : finalHumanity < 50
                ? 'Средний риск'
                : 'Норма';
    const risk = `${riskIcon} ${riskText}`;
    return `
        <h3>${icon('brain', { size: 20 })} Человечность и киберпсихоз</h3>
        <div class="humanity-stats">
            <div>Базовое значение: ${baseHumanity} (ЭМП = ${emp})</div>
            <div>Потеря от имплантов: -${loss}</div>
            <div>Максимум ЧЕЛ: ${maxHumanity}${info.maxPenalty > 0 ? ` (−${info.maxPenalty} за импланты)` : ''}</div>
            <div><strong>Итоговая ЧЕЛ: ${finalHumanity} / ${maxHumanity}</strong></div>
            <div class="risk-indicator ${finalHumanity <= 0 ? 'high-risk' : ''}">${risk}</div>
        </div>
        <p class="note">При ЧЕЛ ≤ 0 персонаж становится киберпсихотиком и переходит под контроль Мастера.</p>
    `;
}