// modules/mode-switch.js
// Переключатель «Игрок / Мастер» в шапке.
// Скрывает/показывает вкладки с [data-gm-only].
// Режим хранится в localStorage под ключом cpr_mode.

const MODE_KEY = 'cpr_mode';
const VALID_MODES = ['player', 'gm'];

export class ModeSwitch {
    constructor() {
        this.root = document.getElementById('modeSwitch');
        this.currentMode = this._readMode();

        if (!this.root) {
            console.warn('[ModeSwitch] #modeSwitch не найден в DOM — пропускаем.');
            return;
        }

        this._bind();
        this.apply(this.currentMode, /* silent */ true);

        // Онбординг уже пишет localStorage и вызывает _applyMode, но мы
        // дополнительно слушаем событие — это держит state в синхроне, если
        // пользователь выбрал режим в онбординге.
        window.addEventListener('onboarding:completed', (e) => {
            const mode = e?.detail?.mode;
            if (VALID_MODES.includes(mode)) this.apply(mode);
        });
    }

    _readMode() {
        const saved = localStorage.getItem(MODE_KEY);
        return VALID_MODES.includes(saved) ? saved : 'player';
    }

    _bind() {
        this.root.querySelectorAll('.mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.apply(btn.dataset.mode);
            });
        });
    }

    /**
     * Применить режим.
     * @param {'player'|'gm'} mode
     * @param {boolean} [silent] — не эмитить mode:changed и не дёргать клик по вкладкам
     *                            (используется при первичной инициализации)
     */
    apply(mode, silent = false) {
        if (!VALID_MODES.includes(mode)) mode = 'player';
        this.currentMode = mode;
        localStorage.setItem(MODE_KEY, mode);

        // Подсветка кнопок
        if (this.root) {
            this.root.querySelectorAll('.mode-btn').forEach(btn => {
                btn.classList.toggle('is-active', btn.dataset.mode === mode);
            });
        }

        // data-атрибут на body — пригодится для CSS
        document.body.dataset.mode = mode;

        // Подпись режима на странице «Персонаж → Основное»
        const modeLabel = document.getElementById('modeLabel');
        if (modeLabel) modeLabel.textContent = mode === 'gm' ? 'Мастер' : 'Игрок';

        // Прячем/показываем GM-вкладки
        document.querySelectorAll('[data-gm-only]').forEach(el => {
            el.style.display = (mode === 'gm') ? '' : 'none';
        });

        // Если пользователь уходит из GM-режима, а активная вкладка — GM-вкладка,
        // мягко переключаемся на «Персонаж». При silent (init) не трогаем.
        if (!silent && mode === 'player') {
            const activeTab = document.querySelector('.main-tabs .tab-btn.active');
            if (activeTab && activeTab.hasAttribute('data-gm-only')) {
                const charTab = document.querySelector('.tab-btn[data-tab="tab-character"]');
                if (charTab) charTab.click();
            }
        }

        if (!silent) {
            window.dispatchEvent(new CustomEvent('mode:changed', { detail: { mode } }));
        }
    }

    /** Быстрое переключение — удобно для консоли и шорткатов. */
    toggle() {
        this.apply(this.currentMode === 'player' ? 'gm' : 'player');
    }
}

export function initModeSwitch() {
    window.modeSwitch = new ModeSwitch();
}