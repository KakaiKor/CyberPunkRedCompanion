// modules/onboarding.js
// Онбординг при первом заходе — выбор режима "Игрок / Мастер".
// Показывается один раз (флаг в localStorage). Можно перезапустить через
// window.onboarding.reset().

const ONBOARDING_KEY = 'cpr_onboarding_done';
const MODE_KEY       = 'cpr_mode'; // 'player' | 'gm'

export class Onboarding {
    constructor() {
        this.overlay    = document.getElementById('onboardingOverlay');
        this._modeChosen = null;

        if (!this.overlay) {
            console.warn('[Onboarding] #onboardingOverlay не найден в DOM — пропускаем.');
            return;
        }

        this._bind();
        this._maybeShow();
    }

    _bind() {
        // Клик по карточке — выбираем визуально
        this.overlay.querySelectorAll('.onboarding-choice').forEach(card => {
            card.addEventListener('click', () => {
                this._modeChosen = card.dataset.mode;
                this.overlay.querySelectorAll('.onboarding-choice')
                    .forEach(c => c.classList.toggle('is-selected', c === card));
            });
        });

        // Клик по большой кнопке — сразу действуем
        this.overlay.querySelectorAll('.onboarding-actions .btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this._complete(btn.dataset.mode || this._modeChosen || 'player');
            });
        });

        // Пропустить
        const skip = document.getElementById('onboardingSkip');
        if (skip) {
            skip.addEventListener('click', () => this._complete('player'));
        }
    }

    _maybeShow() {
        if (localStorage.getItem(ONBOARDING_KEY) === 'true') return;

        this.overlay.style.display = 'flex';
        document.body.classList.add('onboarding-active');
    }

    _complete(mode) {
        if (mode !== 'player' && mode !== 'gm') mode = 'player';

        localStorage.setItem(MODE_KEY, mode);
        localStorage.setItem(ONBOARDING_KEY, 'true');

        this.overlay.style.display = 'none';
        document.body.classList.remove('onboarding-active');

        this._applyMode(mode);
        window.dispatchEvent(new CustomEvent('onboarding:completed', { detail: { mode } }));
    }

    _applyMode(mode) {
        // Переключаемся на нужную главную вкладку
        if (mode === 'gm') {
            const gmTab = document.querySelector('.tab-btn[data-tab="tab-gm"]');
            if (gmTab && !gmTab.classList.contains('active')) gmTab.click();
            return;
        }

        // player
        const charTab = document.querySelector('.tab-btn[data-tab="tab-character"]');
        if (charTab && !charTab.classList.contains('active')) charTab.click();

        // Если персонажа ещё нет — открываем существующую модалку визарда
        let char = null;
        try { char = JSON.parse(localStorage.getItem('cpr_character') || 'null'); }
        catch { char = null; }

        if (!char) {
            const openBtn = document.getElementById('openWizardModalBtn');
            if (openBtn) setTimeout(() => openBtn.click(), 250);
        }
    }

    /** Перезапустить онбординг (например, из настроек или после сброса). */
    reset() {
        localStorage.removeItem(ONBOARDING_KEY);
        localStorage.removeItem(MODE_KEY);
        this.overlay.style.display = 'flex';
        document.body.classList.add('onboarding-active');
    }
}

export function initOnboarding() {
    window.onboarding = new Onboarding();
}