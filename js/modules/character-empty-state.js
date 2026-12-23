// js/modules/character-empty-state.js
// Пустое состояние вкладки «Персонаж», когда персонаж ещё не создан.
// Скрывает подвкладки и панели, показывая экран с CTA «Создать» / «Импортировать».

import { loadCharacter } from '../storage.js';

export function initCharacterEmptyState() {
    const root = document.getElementById('tab-character');
    const empty = document.getElementById('characterEmptyState');
    if (!root || !empty) return null;

    let wasEmpty = null;

    const sync = () => {
        const hasCharacter = !!loadCharacter();
        const isEmpty = !hasCharacter;

        root.classList.toggle('is-empty', isEmpty);
        empty.hidden = !isEmpty;

        // После создания/импорта возвращаем пользователя на «Основное»
        if (wasEmpty === true && !isEmpty) {
            const mainSub = root.querySelector('.sub-tab-btn[data-sub="char-main"]');
            if (mainSub && !mainSub.classList.contains('active')) {
                mainSub.click();
            }
            window.scrollTo({ top: 0, behavior: 'auto' });
        }

        wasEmpty = isEmpty;
        return isEmpty;
    };

    root.querySelector('#emptyCreateCharBtn')?.addEventListener('click', () => {
        const openWizardBtn = document.getElementById('openWizardModalBtn');
        if (openWizardBtn) {
            openWizardBtn.click();
        } else if (window.wizard?.renderStep) {
            document.getElementById('wizardModal').style.display = 'flex';
            window.wizard.renderStep();
        }
    });

    root.querySelector('#emptyImportCharBtn')?.addEventListener('click', () => {
        document.getElementById('importCharJsonInput')?.click();
    });

    window.addEventListener('characterUpdated', sync);
    window.addEventListener('storage', (event) => {
        if (event.key === 'cpr_character') sync();
    });

    sync();
    return { sync };
}
