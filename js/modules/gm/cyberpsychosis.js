// modules/gm/cyberpsychosis.js
// Киберпсихоз по человечности (ЧЕЛ) для трекера группы.
// Источник данных — поле humanity в карточках участников (без дублирующих полей).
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

function renderPsychoCard(name, stage) {
    const scale = PSYCHO_STAGES.map(s =>
        `<span class="gm-psycho-step${s.key === stage.key ? ' is-active' : ''}" data-tone="${s.tone}">${escapeHtml(s.label)}</span>`
    ).join('');

    return `
        <article class="gm-psycho-card" data-tone="${stage.tone}" data-stage="${stage.key}">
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
 * Рисует проверку киберпсихоза для всех участников группы.
 * ЧЕЛ берётся из карточек участников — дублировать ввод не нужно.
 * @param {Array<{name?:string, humanity?:number|null}>} [members]
 */
export function renderGroupCyberpsychosis(members) {
    const resultDiv = document.getElementById('psychoResult');
    if (!resultDiv) return;
    const list = Array.isArray(members)
        ? members
        : (Array.isArray(window.groupTracker?.members) ? window.groupTracker.members : []);

    if (!list.length) {
        resultDiv.innerHTML = `
            <div class="tg-empty gm-psycho-empty">
                <div class="tg-empty-icon">${icon('brain', { size: 22 })}</div>
                <div>
                    <strong>Пока некого проверять</strong>
                    <p>Добавьте участников в группу и укажите ЧЕЛ в их карточках — здесь сразу появится стадия киберпсихоза.</p>
                </div>
            </div>`;
        return;
    }

    const checked = [];
    const missing = [];
    for (const member of list) {
        const name = member?.name || 'Безымянный';
        const stage = getCyberpsychosisStage(member?.humanity);
        if (stage) checked.push({ name, stage });
        else missing.push(name);
    }

    let html = '';
    if (checked.length) {
        html += `<div class="gm-psycho-list">${checked.map(item => renderPsychoCard(item.name, item.stage)).join('')}</div>`;
    }
    if (missing.length) {
        const names = missing.map(escapeHtml).join(', ');
        html += `
            <div class="gm-psycho-missing">
                ${icon('activity', { size: 13 })}
                <span><strong>Без ЧЕЛ:</strong> ${names}. Укажите человечность в карточке участника — стадия появится здесь автоматически.</span>
            </div>`;
    }
    if (!checked.length) {
        html = `
            <div class="tg-empty gm-psycho-empty">
                <div class="tg-empty-icon">${icon('brain', { size: 22 })}</div>
                <div>
                    <strong>ЧЕЛ не указана</strong>
                    <p>Заполните поле ЧЕЛ в карточках участников, чтобы увидеть стадию киберпсихоза.</p>
                </div>
            </div>` + html;
    }
    resultDiv.innerHTML = html;
}

/**
 * Кнопка «Проверить группу»: пересчитывает стадии по текущим участникам.
 */
export function checkCyberpsychosis() {
    renderGroupCyberpsychosis(window.groupTracker?.members || []);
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
