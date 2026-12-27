// modules/gm/gm-init.js
import { NPCGenerator } from './npc-generator.js';
import { AdvancedContractGenerator } from './advanced-contract-generator.js';
import { checkCyberpsychosis } from './cyberpsychosis.js';
import { MookGenerator } from './mook-generator.js';
import { EncounterGenerator } from './encounter-generator.js';
import { ScreamSheetGenerator } from './scream-sheet-generator.js';
import { initNpcLibrary } from './npc-library.js';
import { registerNpcLinkHandler, registerEnemyLinkHandler } from './npc-link.js';
import { icon } from '../ui/icons.js';

function openSubTab(sub) {
    document.querySelector(`#tab-gm .sub-tab-btn[data-sub="${sub}"]`)?.click();
}

function ensureNpcLinkHint() {
    if (document.getElementById('npcLinkHint')) return;
    const result = document.getElementById('npcResult');
    if (!result) return;
    const hint = document.createElement('div');
    hint.id = 'npcLinkHint';
    hint.className = 'npc-link-hint';
    hint.innerHTML = `
        <span class="npc-link-hint-icon">${icon('lightbulb', { size: 16 })}</span>
        <div class="npc-link-hint-copy">
            <strong>Нужен NPC из сценария, контракта или встречи?</strong>
            <span>Создайте источник в разделе «Сюжет и мир» и нажмите «Подобрать NPC» или кнопки рядом с NPC и врагами в битах сценария — готовые роли и контекст появятся здесь.</span>
        </div>
        <div class="npc-link-hint-actions">
            <button type="button" class="gm-lib-btn" data-goto="gm-story-generator">Сценарии</button>
            <button type="button" class="gm-lib-btn" data-goto="gm-contract-advanced">Контракты</button>
            <button type="button" class="gm-lib-btn" data-goto="gm-encounters">Встречи</button>
        </div>
    `;
    hint.querySelectorAll('[data-goto]').forEach((btn) => {
        btn.addEventListener('click', () => openSubTab(btn.dataset.goto));
    });
    result.before(hint);
}

export function initGM() {
    // Персонажи
    document.getElementById('generateNpcBtn')?.addEventListener('click', () => NPCGenerator.generate());
    document.getElementById('generateMooksBtn')?.addEventListener('click', () => MookGenerator.generate());

    // Переход из сценария/контракта/встречи в генератор NPC с привязкой к источнику
    registerNpcLinkHandler((context, options) => {
        openSubTab('gm-npc');
        NPCGenerator.openContext(context, options);
    });

    // Переход из бита сценария в генератор отряда противников
    registerEnemyLinkHandler((context, options) => {
        openSubTab('gm-mooks');
        MookGenerator.openContext(context, options);
    });

    // Библиотека сохранённых NPC/противников и автосохранение карточек
    initNpcLibrary({
        onLoad(entry) {
            if (entry.kind === 'npc') {
                openSubTab('gm-npc');
                NPCGenerator.loadSnapshot(entry);
            } else {
                openSubTab('gm-mooks');
                MookGenerator.loadSnapshot(entry);
            }
        }
    });
    ensureNpcLinkHint();
    NPCGenerator.restore();
    MookGenerator.restore();

    // Сюжет и мир
    document.getElementById('generateAdvancedContractBtn')?.addEventListener('click', () => AdvancedContractGenerator.generate());
    document.getElementById('copyContractBtn')?.addEventListener('click', () => AdvancedContractGenerator.copyToClipboard());
    document.getElementById('generateEncounterBtn')?.addEventListener('click', () => EncounterGenerator.generate());
    document.getElementById('generateScreamSheetBtn')?.addEventListener('click', () => ScreamSheetGenerator.render());

    // Инструменты
    document.getElementById('calcPsychoBtn')?.addEventListener('click', () => checkCyberpsychosis());
}
