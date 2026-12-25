// modules/gm/cyberpsychosis.js
// Проверка киберпсихоза по человечности (ЧЕЛ) для трекера группы.
import { icon } from '../ui/icons.js';

// Стадии по ЭМП = floor(ЧЕЛ / 10)
export const PSYCHO_STAGES = [
    { key: 'stable', label: 'Стабильная', tone: 'ok' },
    { key: 'light', label: 'Лёгкая', tone: 'ok' },
    { key: 'borderline', label: 'Пограничная', tone: 'warn' },
    { key: 'severe', label: 'Тяжёлая', tone: 'warn' },
    { key: 'cyber', label: 'Киберпсихоз', tone: 'danger' }
];

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
}

/**
 * Возвращает стадию киберпсихоза по значению человечности.
 * @param {number|string} value
 * @returns {null|{humanity:number, emp:number, key:string, state:string, effect:string, tone:string}}
 */
export function getCyberpsychosisStage(value) {
    if (value === '' || value === null || value === undefined) return null;
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return null;
    const humanity = Math.max(0, Math.round(parsed));
    const emp = Math.floor(humanity / 10);

    if (emp >= 5) {
        return { humanity, emp, key: 'stable', state: 'Стабильная психика', effect: 'Эмпатия в норме', tone: 'ok' };
    }
    if (emp >= 3) {
        return { humanity, emp, key: 'light', state: 'Лёгкая степень', effect: 'Небольшая отстранённость, контроль сохранён', tone: 'ok' };
    }
    if (emp === 2) {
        return { humanity, emp, key: 'borderline', state: 'Пограничное расстройство', effect: 'Цинизм, холодность', tone: 'warn' };
    }
    if (emp === 1) {
        return { humanity, emp, key: 'severe', state: 'Тяжёлая степень', effect: 'Почти полная потеря эмпатии', tone: 'warn' };
    }
    return { humanity, emp, key: 'cyber', state: 'Киберпсихоз', effect: 'Полная потеря эмпатии и контроля. Персонаж переходит под управление Мастера.', tone: 'danger' };
}

/**
 * Короткая разметка стадии для карточки участника группы.
 */
export function renderPsychoStateInline(humanity) {
    const stage = getCyberpsychosisStage(humanity);
    if (!stage) return '<span class="gm-member-psycho gm-member-psycho--muted">ЧЕЛ не указана</span>';
    return `<span class="gm-member-psycho" data-tone="${stage.tone}">${icon('brain', { size: 12 })} ЭМП ${stage.emp} · ${escapeHtml(stage.state)}</span>`;
}

/**
 * Проверка киберпсихоза на панели трекера группы.
 */
export function checkCyberpsychosis() {
    const name = document.getElementById('psychoName')?.value.trim() || 'Персонаж';
    const rawValue = document.getElementById('psychoHumanity')?.value;
    const resultDiv = document.getElementById('psychoResult');
    if (!resultDiv) return;

    const stage = getCyberpsychosisStage(rawValue);
    if (!stage) {
        resultDiv.innerHTML = `
            <div class="gm-psycho-card gm-psycho-card--error" data-tone="danger">
                <div class="gm-psycho-card-head">
                    <div class="gm-psycho-id">
                        <span class="tg-eyebrow">${icon('brain', { size: 12 })} Проверка человечности</span>
                        <h5>${escapeHtml(name)}</h5>
                    </div>
                    <span class="gm-psycho-badge">Нет данных</span>
                </div>
                <p class="gm-psycho-error">Укажите человечность числом (ЧЕЛ), чтобы определить стадию киберпсихоза.</p>
            </div>`;
        return;
    }

    const scale = PSYCHO_STAGES.map(s =>
        `<span class="gm-psycho-step${s.key === stage.key ? ' is-active' : ''}" data-tone="${s.tone}">${escapeHtml(s.label)}</span>`
    ).join('');

    resultDiv.innerHTML = `
        <article class="gm-psycho-card" data-tone="${stage.tone}">
            <div class="gm-psycho-card-head">
                <div class="gm-psycho-id">
                    <span class="tg-eyebrow">${icon('brain', { size: 12 })} Проверка человечности</span>
                    <h5>${escapeHtml(name)}</h5>
                </div>
                <span class="gm-psycho-badge">${escapeHtml(stage.state)}</span>
            </div>
            <div class="gm-psycho-metrics">
                <div class="gm-metric"><span>Человечность</span><strong>${stage.humanity}</strong></div>
                <div class="gm-metric"><span>ЭМП</span><strong>${stage.emp}</strong></div>
                <div class="gm-metric gm-metric--effect"><span>Эффект</span><strong>${escapeHtml(stage.effect)}</strong></div>
            </div>
            <div class="gm-psycho-scale" aria-label="Шкала стадий киберпсихоза">${scale}</div>
        </article>`;
}

/**
 * Привязка кнопки проверки (совместимость с прежней инициализацией).
 */
export function initCyberpsychosis() {
    const btn = document.getElementById('calcPsychoBtn');
    if (btn) {
        btn.removeEventListener('click', checkCyberpsychosis);
        btn.addEventListener('click', checkCyberpsychosis);
    }
}
