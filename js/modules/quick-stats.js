// js/modules/quick-stats.js
// Мини-статус-бар, пул УДЧ, быстрые действия с ПЗ и счётчик сессии.
// Страница «Персонаж → Основное».

import { loadCharacter, saveCharacter } from '../storage.js';
import { getHP } from '../utils.js';
import { icon } from './ui/icons.js';
import { dialogAlert } from './ui/dialog.js';
import { computeHumanity } from './humanity-rules.js';
import { showDamageOutcome, openHpDialog } from './combat/damage-dialog.js';
import { topUpMoney } from './market/money-dialog.js';

const SESSION_KEY = 'cpr_session_stats';

export class QuickStats {
    constructor() {
        // Элементы чипсов
        this.hpEl = document.getElementById('cqsHp');
        this.humanityEl = document.getElementById('cqsHumanity');
        this.moneyEl = document.getElementById('cqsMoney');
        this.reputationEl = document.getElementById('cqsReputation');
        this.ipEl = document.getElementById('cqsIp');

        // Плитки-действия
        this.hpChipEl = this.hpEl?.closest('.cqs-chip');
        this.humanityChipEl = this.humanityEl?.closest('.cqs-chip');
        this.moneyChipEl = this.moneyEl?.closest('.cqs-chip');
        this.reputationChipEl = this.reputationEl?.closest('.cqs-chip');
        this.ipChipEl = this.ipEl?.closest('.cqs-chip');
        this.repStepBtns = this.reputationChipEl
            ? [...this.reputationChipEl.querySelectorAll('[data-rep-delta]')]
            : [];
        this.moneyTopUpBtn = this.moneyChipEl?.querySelector('[data-money-topup]') || null;

        // УДЧ — 6-й чипс (Шаг 3.2: вместо отдельного char-luck-bar)
        this.luckChipEl   = document.getElementById('cqsLuckChip');
        this.luckEl       = document.getElementById('cqsLuck');
        this.luckResetBtn = document.getElementById('cqsLuckResetBtn');

        // Прогресс-бары ПЗ и ЧЕЛ (Шаг 3.3)
        this.hpBarTextEl  = document.getElementById('sbHpText');
        this.hpBarFillEl  = document.getElementById('sbHpFill');
        this.humBarTextEl = document.getElementById('sbHumText');
        this.humBarFillEl = document.getElementById('sbHumFill');

        // Быстрые действия с ПЗ
        this.hpDeltaBtns = document.querySelectorAll('.qa-btn[data-hp-delta]');
        this.healFullBtn = document.getElementById('qaHealFull');

        // Кнопки карточки
        this.syncBtn = document.getElementById('syncCardBtn');
        this.editBtn = document.getElementById('editCardBtn');

        // Сессия
        this.sessionTimeEl = document.getElementById('sessionTime');
        this.sessionRollsEl = document.getElementById('sessionRolls');

        // Сессия: время и счётчик бросков
        this.session = this.loadSession();
        this.sessionTimer = null;

        // Если ничего из UI не найдено — молча выходим
        if (!this.hpEl && !this.luckEl) return;

        this.attachEvents();
        this.refresh();
        this.startSession();

        // Реакция на обновление персонажа
        window.addEventListener('characterUpdated', () => this.refresh());
    }

    // ─── Загрузка / сохранение сессии ──────────────────────────
    loadSession() {
        try {
            const raw = sessionStorage.getItem(SESSION_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                // Если сессия длится больше 12 часов — начинаем новую
                if (parsed.startedAt && (Date.now() - parsed.startedAt) < 12 * 60 * 60 * 1000) {
                    return parsed;
                }
            }
        } catch (e) { /* ignore */ }
        return { startedAt: Date.now(), rolls: 0 };
    }

    saveSession() {
        try {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
        } catch (e) { /* ignore */ }
    }

    startSession() {
        this.updateSessionUI();
        // Обновляем таймер каждые 30 секунд
        this.sessionTimer = setInterval(() => this.updateSessionUI(), 30000);
    }

    updateSessionUI() {
        if (this.sessionTimeEl) {
            const elapsed = Date.now() - this.session.startedAt;
            const totalMin = Math.floor(elapsed / 60000);
            const h = Math.floor(totalMin / 60);
            const m = totalMin % 60;
            this.sessionTimeEl.textContent = `${h}ч ${String(m).padStart(2, '0')}мин`;
        }
        if (this.sessionRollsEl) {
            this.sessionRollsEl.textContent = this.session.rolls;
        }
    }

    bumpRolls() {
        this.session.rolls += 1;
        this.saveSession();
        this.updateSessionUI();
    }

    // ─── Обработчики ───────────────────────────────────────────
    attachEvents() {
        // Быстрые действия с ПЗ
        this.hpDeltaBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const delta = parseInt(btn.dataset.hpDelta) || 0;
                this.applyHpDelta(delta);
            });
        });

        // Полное лечение
        this.healFullBtn?.addEventListener('click', () => {
            const char = loadCharacter();
            if (!char) return;
            const body = (char.baseStats && char.baseStats.BODY) || char.BODY || 6;
            this.applyHpDelta(body);
        });

        // Плитки vitals: каждая ведёт к своему действию/разделу
        this.hpChipEl?.addEventListener('click', () => this.openHpTileDialog());
        this.humanityChipEl?.addEventListener('click', () => this.openTherapy());
        this.moneyChipEl?.addEventListener('click', (e) => {
            if (e.target.closest('[data-money-topup]')) return;
            this.openInventory();
        });
        this.moneyChipEl?.addEventListener('keydown', (e) => {
            if (e.target !== this.moneyChipEl) return;
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                this.openInventory();
            }
        });
        this.moneyTopUpBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            void topUpMoney();
        });
        this.ipChipEl?.addEventListener('click', () => this.openDevelopment());

        // Репутация: клик по плитке открывает реакцию NPC, кнопки ± меняют значение
        this.reputationChipEl?.addEventListener('click', (e) => {
            if (e.target.closest('[data-rep-delta]')) return;
            this.openNpcReaction();
        });
        this.reputationChipEl?.addEventListener('keydown', (e) => {
            if (e.target !== this.reputationChipEl) return;
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                this.openNpcReaction();
            }
        });
        this.repStepBtns.forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const delta = parseInt(btn.dataset.repDelta, 10) || 0;
                this.adjustReputation(delta);
            });
        });

        // Синхронизация карточки
        this.syncBtn?.addEventListener('click', () => {
            if (window.characterHelper) {
                window.characterHelper.displaySavedCharacterCard();
            }
        });

        // Программный клик по ✏️ в карточке
        this.editBtn?.addEventListener('click', () => {
            // Сначала убеждаемся, что карточка есть
            if (window.characterHelper && !document.querySelector('.character-card')) {
                window.characterHelper.displaySavedCharacterCard();
            }
            // Даём карточке отрисоваться
            setTimeout(() => {
                const card = document.querySelector('.character-card');
                if (!card) {
                    void dialogAlert('Сначала создайте персонажа.', { title: 'Персонаж не найден', kind: 'warning' });
                    return;
                }
                // Скроллим к карточке
                card.scrollIntoView({ behavior: 'smooth', block: 'start' });
                // Программно открываем режим редактирования
                const editBtnInCard = card.querySelector('.edit-card-btn');
                if (editBtnInCard) editBtnInCard.click();
            }, 80);
        });

        // Счётчик бросков из калькулятора
        window.addEventListener('skillCheckRolled', () => this.bumpRolls());

        // ─── УДЧ: клик по чипсу = потратить 1, кнопка ↺ = восстановить ─
        this.luckChipEl?.addEventListener('click', (e) => {
            // клик по кнопке ↺ не должен срабатывать как «потратить»
            if (e.target.closest('.cqs-luck-reset')) return;
            this.spendLuck(1);
        });
        this.luckResetBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.resetLuck();
        });
    }

    // ─── Действия плиток vitals ────────────────────────────────
    requireCharacter() {
        const char = loadCharacter();
        if (!char) {
            void dialogAlert('Сначала создайте или загрузите персонажа.', {
                title: 'Персонаж не найден',
                kind: 'warning'
            });
            return null;
        }
        return char;
    }

    getHpData(char) {
        const body = (char.baseStats && char.baseStats.BODY) || char.BODY || 6;
        const will = (char.baseStats && char.baseStats.WILL) || char.WILL || 6;
        const maxHp = char.maxHp || getHP(body, will);
        const currentHp = char.currentHp !== undefined ? char.currentHp : maxHp;
        return { currentHp, maxHp };
    }

    prefersReducedMotion() {
        return !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    }

    navigateTo(tabId, subId) {
        document.querySelector(`.main-tabs .tab-btn[data-tab="${tabId}"]`)?.click();
        const pane = document.getElementById(tabId);
        if (subId) {
            pane?.querySelector(`.sub-tab-btn[data-sub="${subId}"]`)?.click();
        }
    }

    scrollTargetIntoView(target, block = 'start') {
        if (!target) {
            window.scrollTo({ top: 0, behavior: this.prefersReducedMotion() ? 'auto' : 'smooth' });
            return;
        }
        target.scrollIntoView({
            behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
            block
        });
    }

    pulseTarget(target) {
        if (!target) return;
        target.classList.remove('cqs-target-pulse');
        void target.offsetWidth;
        target.classList.add('cqs-target-pulse');
        const clear = () => target.classList.remove('cqs-target-pulse');
        target.addEventListener('animationend', clear, { once: true });
        setTimeout(clear, 2200);
    }

    async openHpTileDialog() {
        const char = this.requireCharacter();
        if (!char) return;
        const { currentHp, maxHp } = this.getHpData(char);
        const result = await openHpDialog({ currentHp, maxHp, initialMode: 'damage', allowHeal: true });
        if (!result) return;
        const delta = result.mode === 'heal' ? result.amount : -result.amount;
        this.applyHpDelta(delta);
    }

    openTherapy() {
        if (!this.requireCharacter()) return;
        this.navigateTo('tab-character', 'char-inventory');
        // Инвентарь перерисовывается по клику на под-вкладку — ищем панель после рендера.
        setTimeout(() => {
            const panel = document.querySelector('#inventoryContainer [data-therapy-panel]')
                || document.querySelector('#shopContainer [data-therapy-panel]');
            this.scrollTargetIntoView(panel, 'center');
            this.pulseTarget(panel);
        }, 60);
    }

    openInventory() {
        if (!this.requireCharacter()) return;
        this.navigateTo('tab-character', 'char-inventory');
        setTimeout(() => {
            const header = document.querySelector('#char-inventory .inventory-header');
            this.scrollTargetIntoView(header || document.getElementById('char-inventory'), 'start');
        }, 60);
    }

    openDevelopment() {
        if (!this.requireCharacter()) return;
        this.navigateTo('tab-character', 'char-development');
        setTimeout(() => {
            const container = document.getElementById('developmentContainer');
            if (container && !container.children.length && typeof window.renderDevelopmentTab === 'function') {
                window.renderDevelopmentTab();
            }
            this.scrollTargetIntoView(container, 'start');
        }, 60);
    }

    openNpcReaction() {
        if (!this.requireCharacter()) return;
        if (window.characterHelper && typeof window.characterHelper.showReactionModal === 'function') {
            window.characterHelper.showReactionModal();
        }
    }

    adjustReputation(delta) {
        const char = this.requireCharacter();
        if (!char) return;
        const current = Number.isFinite(Number(char.reputation)) ? Number(char.reputation) : 0;
        const next = Math.max(-5, Math.min(10, current + delta));
        if (next === current) return;
        char.reputation = next;
        saveCharacter(char);
        // characterUpdated обновит плитку, карточку и ЮКИ
        window.dispatchEvent(new Event('characterUpdated'));
    }

    // ─── Трата УДЧ ─────────────────────────────────────────
    spendLuck(amount = 1) {
        const char = loadCharacter();
        if (!char) return;
        const maxLuck = (char.baseStats && char.baseStats.LUCK) || char.LUCK || 6;
        let current = char.currentLuck !== undefined ? char.currentLuck : maxLuck;
        const prevCurrent = current;
        current = Math.max(0, current - amount);

        // Если пул и так 0 — ничего не делаем (не эмитим событие)
        if (current === prevCurrent) return;

        char.currentLuck = current;
        saveCharacter(char);
        this.refreshLuck(char);

        // Калькулятор проверок пересчитает допустимый максимум УДЧ
        window.dispatchEvent(new Event('luckChanged'));

        // [ЮКИ] Оповещаем о реальной трате УДЧ
        window.dispatchEvent(new CustomEvent('luckSpent', {
            detail: {
                amount: prevCurrent - current,
                remaining: current,
                max: maxLuck
            }
        }));
    }

        // ─── Восстановление УДЧ до максимума ───────────────────
    resetLuck() {
        const char = loadCharacter();
        if (!char) return;
        const maxLuck = (char.baseStats && char.baseStats.LUCK) || char.LUCK || 6;
        const prev = char.currentLuck !== undefined ? char.currentLuck : 0;

        // Уже на максимуме — ничего не делаем
        if (prev === maxLuck) return;

        char.currentLuck = maxLuck;
        saveCharacter(char);
        this.refreshLuck(char);
        window.dispatchEvent(new Event('luckChanged'));

        // [ЮКИ] Оповещаем о восстановлении УДЧ
        window.dispatchEvent(new CustomEvent('luckRestored', {
            detail: { newValue: maxLuck, prevValue: prev }
        }));
    }

        // ─── Изменение ПЗ ──────────────────────────────────────────
    applyHpDelta(delta) {
        const char = loadCharacter();
        if (!char) {
            void dialogAlert('Сначала создайте или загрузите персонажа.', { title: 'Персонаж не найден', kind: 'warning' });
            return;
        }

        // Определяем maxHp
        const body = (char.baseStats && char.baseStats.BODY) || char.BODY || 6;
        const will = (char.baseStats && char.baseStats.WILL) || char.WILL || 6;
        const maxHp = char.maxHp || getHP(body, will);
        if (!char.maxHp) char.maxHp = maxHp;

        const current = char.currentHp !== undefined ? char.currentHp : maxHp;
        const severe = Math.ceil(maxHp / 2);
        const wasAboveSevere = current > severe;
        let newHp = Math.max(0, Math.min(maxHp, current + delta));
        char.currentHp = newHp;

        saveCharacter(char);

        // Уведомляем всё приложение — карточка и чипсы обновятся
        window.dispatchEvent(new Event('characterUpdated'));

        // [ЮКИ] Оповещаем о реальном изменении ПЗ
        window.dispatchEvent(new CustomEvent('hpChanged', {
            detail: {
                delta: newHp - current,   // реальное изменение (могло быть обрезано)
                newHp: newHp,
                maxHp: maxHp,
                wasAboveSevere: wasAboveSevere
            }
        }));

        // Предупреждения по порогам — фирменное окно вместо нативного alert
        if (delta < 0) {
            void showDamageOutcome({ previousHp: current, newHp, maxHp });
        }
    }

    // ─── Обновление чипсов и УДЧ ───────────────────────────────
    refresh() {
        const char = loadCharacter();
        if (!char) {
            this.setEmpty();
            return;
        }

        const body = (char.baseStats && char.baseStats.BODY) || char.BODY || 6;
        const will = (char.baseStats && char.baseStats.WILL) || char.WILL || 6;
        const maxHp = char.maxHp || getHP(body, will);
        const currentHp = char.currentHp !== undefined ? char.currentHp : maxHp;

        // ── ПЗ: чипс ──
        if (this.hpEl) {
            this.hpEl.textContent = `${currentHp}/${maxHp}`;
            const hpChip = this.hpEl.closest('.cqs-chip');
            if (hpChip) {
                const severe = Math.ceil(maxHp / 2);
                hpChip.classList.toggle('cqs-critical', currentHp <= severe);
            }
        }

        // ── ПЗ: прогресс-бар ──
        const severeHp = Math.ceil(maxHp / 2);
        if (this.hpBarTextEl) {
            this.hpBarTextEl.textContent = `${currentHp} / ${maxHp}`;
        }
        if (this.hpBarFillEl) {
            const pct = maxHp > 0 ? (currentHp / maxHp) * 100 : 0;
            this.hpBarFillEl.style.width = `${pct}%`;
            this.hpBarFillEl.classList.toggle('csb-critical', currentHp <= severeHp);
        }

        // ── Человечность: расчёт один раз (единые правила) ──
        const hum = computeHumanity(char);
        const maxHumanity = hum.max;
        const currentHumanity = hum.current;

        // ── Человечность: чипс ──
        if (this.humanityEl) {
            this.humanityEl.textContent = `${currentHumanity}/${maxHumanity}`;
            const chip = this.humanityEl.closest('.cqs-chip');
            if (chip) {
                chip.classList.toggle('cqs-critical', currentHumanity <= 0);
            }
        }

        // ── Человечность: прогресс-бар ──
        if (this.humBarTextEl) {
            this.humBarTextEl.textContent = `${currentHumanity} / ${maxHumanity}`;
        }
        if (this.humBarFillEl) {
            const pct = maxHumanity > 0 ? (currentHumanity / maxHumanity) * 100 : 0;
            this.humBarFillEl.style.width = `${pct}%`;
            this.humBarFillEl.classList.toggle('csb-critical', currentHumanity <= 0);
        }

        // ── Деньги ──
        if (this.moneyEl) {
            const money = (char.money !== undefined && !isNaN(char.money)) ? char.money : 0;
            this.moneyEl.textContent = `${money}`;
            if (this.moneyChipEl) {
                this.moneyChipEl.setAttribute('aria-label', `Деньги: ${money} eb. Открыть инвентарь`);
            }
        }

        // ── Репутация ──
        if (this.reputationEl) {
            const rep = Number.isFinite(Number(char.reputation)) ? Number(char.reputation) : 0;
            this.reputationEl.textContent = `${rep}`;
            if (this.reputationChipEl) {
                this.reputationChipEl.setAttribute('aria-label', `Репутация ${rep}. Открыть реакцию NPC`);
            }
            this.repStepBtns.forEach((btn) => {
                const delta = parseInt(btn.dataset.repDelta, 10) || 0;
                btn.disabled = delta > 0 ? rep >= 10 : rep <= -5;
            });
        }

        // ── IP ──
        if (this.ipEl) {
            const available = (char.ip && char.ip.available) || 0;
            this.ipEl.textContent = `${available}`;
        }

        // ── УДЧ ──
        this.refreshLuck(char);
    }

    refreshLuck(char) {
        if (!this.luckEl) return;
        const luckStat = (char.baseStats && char.baseStats.LUCK) || char.LUCK || 6;

        // Инициализируем currentLuck при первом запуске
        if (char.currentLuck === undefined) {
            char.currentLuck = luckStat;
            saveCharacter(char);
        }
        const current = Math.min(char.currentLuck, luckStat);
        const max = luckStat;

        // Текст 6/6
        this.luckEl.textContent = `${current}/${max}`;

        // Состояния чипса
        const chip = this.luckChipEl;
        if (chip) {
            chip.classList.remove('luck-low', 'luck-mid', 'cqs-critical');
            const ratio = max > 0 ? current / max : 0;
            if (current === 0) chip.classList.add('cqs-critical');
            else if (ratio <= 0.25) chip.classList.add('luck-low');
            else if (ratio <= 0.6)  chip.classList.add('luck-mid');
        }
    }

    setEmpty() {
        if (this.hpEl) this.hpEl.textContent = '—';
        if (this.humanityEl) this.humanityEl.textContent = '—';
        if (this.moneyEl) this.moneyEl.textContent = '—';
        if (this.reputationEl) this.reputationEl.textContent = '—';
        if (this.ipEl) this.ipEl.textContent = '—';
        if (this.luckEl) this.luckEl.textContent = '—';
        if (this.luckChipEl) {
            this.luckChipEl.classList.remove('luck-low', 'luck-mid', 'cqs-critical');
        }
        this.repStepBtns.forEach((btn) => { btn.disabled = false; });
        if (this.reputationChipEl) {
            this.reputationChipEl.setAttribute('aria-label', 'Репутация. Открыть реакцию NPC');
        }
        if (this.moneyChipEl) {
            this.moneyChipEl.setAttribute('aria-label', 'Деньги. Открыть инвентарь');
        }

        // Прогресс-бары (Шаг 3.3)
        if (this.hpBarTextEl)  this.hpBarTextEl.textContent = '—';
        if (this.humBarTextEl) this.humBarTextEl.textContent = '—';
        if (this.hpBarFillEl) {
            this.hpBarFillEl.style.width = '0%';
            this.hpBarFillEl.classList.remove('csb-critical');
        }
        if (this.humBarFillEl) {
            this.humBarFillEl.style.width = '0%';
            this.humBarFillEl.classList.remove('csb-critical');
        }
    }
}