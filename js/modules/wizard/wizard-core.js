// js/modules/wizard/wizard-core.js
// Тонкая обёртка над шестишаговым конструктором персонажа.
// Старый 11-шаговый мастер заменён на CharacterBuilder: он рисует всё
// внутри #wizardContent и сам обрабатывает навигацию, черновик и сохранение.
// Класс сохранён ради обратной совместимости с main.js (window.wizard.renderStep()).

import { CharacterBuilder } from './character-builder.js';

export class CharacterWizard {
    constructor() {
        this.builder = null;
        this.currentStep = 1;
        this.totalSteps = 6;
    }

    /** Лениво создаёт конструктор, когда модальное окно уже есть в DOM. */
    _ensureBuilder() {
        if (this.builder) return this.builder;
        const root = document.getElementById('wizardContent');
        if (!root) return null;
        this.builder = new CharacterBuilder(root);
        return this.builder;
    }

    /** Вызывается из main.js при открытии модального окна. */
    renderStep() {
        const builder = this._ensureBuilder();
        if (!builder) return;
        builder.mount();
        this.currentStep = builder.state.step;
    }

    // Совместимость со старым API (на случай вызовов из других модулей).
    prevStep() { this.builder?.prevStep(); }
    nextStep() { this.builder?.nextStep(); }
    saveCharacter() { this.builder?.save(); }
}
