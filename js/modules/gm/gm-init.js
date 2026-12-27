// modules/gm/gm-init.js
import { NPCGenerator } from './npc-generator.js';
import { AdvancedContractGenerator } from './advanced-contract-generator.js';
import { checkCyberpsychosis } from './cyberpsychosis.js';
import { MookGenerator } from './mook-generator.js';
import { EncounterGenerator } from './encounter-generator.js';
import { ScreamSheetGenerator } from './scream-sheet-generator.js';
import { initNpcLibrary } from './npc-library.js';
import { registerNpcLinkHandler } from './npc-link.js';

function openSubTab(sub) {
    document.querySelector(`#tab-gm .sub-tab-btn[data-sub="${sub}"]`)?.click();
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
