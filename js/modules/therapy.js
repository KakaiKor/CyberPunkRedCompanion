// js/modules/therapy.js
// Панель «Человечность и терапия» + покупка курсов терапии.
// Используется в магазине (категория «Киберимпланты») и в инвентаре.
import { loadCharacter, saveCharacter } from '../storage.js';
import { computeHumanity, useTherapy, THERAPY_MODES } from './humanity-rules.js';
import { icon } from './ui/icons.js';
import { dialogAlert, dialogConfirm } from './ui/dialog.js';

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
const fmtMoney = (value) => Number(value || 0).toLocaleString('ru-RU');

export function renderHumanityTherapyPanel(char) {
    if (!char) return '';
    const info = computeHumanity(char);
    const money = Number.isFinite(Number(char.money)) ? Number(char.money) : 0;
    const pct = info.max > 0 ? Math.max(0, Math.min(100, (info.current / info.max) * 100)) : 0;
    const isFull = info.current >= info.max;

    const button = (mode) => {
        const affordable = money >= mode.cost;
        const shortfall = Math.max(0, mode.cost - money);
        const classes = [
            'therapy-btn',
            isFull ? 'is-full' : '',
            (!affordable && !isFull) ? 'is-poor' : ''
        ].filter(Boolean).join(' ');
        const title = isFull
            ? `${mode.name}: человечность уже на максимуме`
            : !affordable
                ? `${mode.name}: нужно ${mode.cost} eb, не хватает ${shortfall} eb`
                : `${mode.name}: +${mode.dice} ЧЕЛ за ${mode.cost} eb`;
        return `
            <button type="button" class="${classes}" data-therapy="${mode.id}" title="${esc(title)}">
                <span class="therapy-btn-name">${icon('pill', { size: 14 })} ${esc(mode.short)}</span>
                <span class="therapy-btn-meta">+${esc(mode.dice)} ЧЕЛ · ${fmtMoney(mode.cost)} eb</span>
                ${(!affordable && !isFull)
                    ? `<span class="therapy-btn-shortfall">${icon('lock', { size: 10 })} Не хватает ${fmtMoney(shortfall)} eb</span>`
                    : ''}
            </button>`;
    };

    const metaBits = [`ЭМП ${info.emp} × 10 = ${info.baseMax}`];
    if (info.lossTotal > 0) metaBits.push(`потеря от имплантов −${info.lossTotal}`);
    if (info.maxPenalty > 0) metaBits.push(`максимум −${info.maxPenalty}`);

    return `
        <div class="therapy-panel${isFull ? ' is-full' : ''}" data-therapy-panel>
            <div class="therapy-head">
                <span class="therapy-title">${icon('brain', { size: 16 })} Человечность и терапия</span>
                <span class="therapy-value"><strong>${info.current}</strong> / ${info.max}</span>
            </div>
            <div class="therapy-bar" role="presentation"><i style="width:${pct}%"></i></div>
            <div class="therapy-meta">${metaBits.map(esc).join(' · ')}</div>
            <div class="therapy-actions">
                ${button(THERAPY_MODES.standard)}
                ${button(THERAPY_MODES.extreme)}
            </div>
            <div class="therapy-note">${isFull
                ? 'Человечность на максимуме — терапия пока не нужна.'
                : 'Курс восстанавливает ЧЕЛ по броску, но не выше максимума. Каждый имплант снижает максимум на 2 (боргирование — на 4).'}</div>
        </div>
    `;
}

export function attachTherapyPanel(root) {
    if (!root) return;
    root.querySelectorAll('[data-therapy]').forEach((btn) => {
        btn.addEventListener('click', () => {
            applyTherapy(btn.dataset.therapy);
        });
    });
}

export async function applyTherapy(modeId) {
    const mode = THERAPY_MODES[modeId];
    if (!mode) return null;

    let char = loadCharacter();
    if (!char) {
        await dialogAlert('Сначала создайте или загрузите персонажа.', { title: 'Терапия', kind: 'info' });
        return null;
    }

    const info = computeHumanity(char);
    if (info.current >= info.max) {
        await dialogAlert(`Человечность уже на максимуме: ${info.current} / ${info.max}. Терапия не требуется.`, {
            title: 'Терапия не нужна', kind: 'info'
        });
        return null;
    }

    const money = Number.isFinite(Number(char.money)) ? Number(char.money) : 0;
    if (money < mode.cost) {
        await dialogAlert(`Недостаточно средств: курс «${mode.name}» стоит ${mode.cost} eb, а на счету ${money} eb.`, {
            title: 'Не хватает денег', kind: 'error'
        });
        return null;
    }

    const confirmed = await dialogConfirm(
        `${mode.name}: ${mode.cost} eb.\nВосстанавливает ${mode.dice} человечности, но не выше максимума (${info.max}).\n\nТекущая ЧЕЛ: ${info.current} / ${info.max}.`,
        { title: 'Курс терапии', kind: 'question', confirmText: 'Пройти курс', cancelText: 'Отмена' }
    );
    if (!confirmed) return null;

    // Перечитываем персонажа: за время диалога он мог измениться.
    char = loadCharacter();
    if (!char) return null;

    const result = useTherapy(char, modeId);
    if (!result.ok) {
        if (result.reason === 'full') {
            await dialogAlert(`Человечность уже на максимуме: ${result.info.current} / ${result.info.max}.`, {
                title: 'Терапия не нужна', kind: 'info'
            });
        } else if (result.reason === 'funds') {
            await dialogAlert(`Недостаточно средств: нужно ${mode.cost} eb, на счету ${result.money ?? 0} eb.`, {
                title: 'Не хватает денег', kind: 'error'
            });
        }
        return null;
    }

    saveCharacter(char);
    window.dispatchEvent(new Event('characterUpdated'));
    if (window.shopUI && typeof window.shopUI.render === 'function') window.shopUI.render();
    if (window.inventoryUI && typeof window.inventoryUI.render === 'function') window.inventoryUI.render();

    await dialogAlert(
        `Курс «${mode.name}» завершён.\nБросок ${mode.dice}: ${result.roll}.\nВосстановлено ${result.restored} ЧЕЛ (${result.currentBefore} → ${result.currentAfter} / ${result.max}).\nСписано ${result.cost} eb. Осталось ${result.moneyAfter} eb.`,
        { title: 'Терапия завершена', kind: 'success' }
    );
    return result;
}
