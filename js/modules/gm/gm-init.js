// modules/gm/gm-init.js
import { NPCGenerator } from './npc-generator.js';
import { AdvancedContractGenerator } from './advanced-contract-generator.js';
import { checkCyberpsychosis } from './cyberpsychosis.js';
import { MookGenerator } from './mook-generator.js';
import { EncounterGenerator } from './encounter-generator.js';
import { ScreamSheetGenerator } from './scream-sheet-generator.js';

export function initGM() {
    // Персонажи
    document.getElementById('generateNpcBtn')?.addEventListener('click', () => NPCGenerator.generate());
    document.getElementById('generateMooksBtn')?.addEventListener('click', () => MookGenerator.generate());

    // Сюжет и мир
    document.getElementById('generateAdvancedContractBtn')?.addEventListener('click', () => AdvancedContractGenerator.generate());
    document.getElementById('copyContractBtn')?.addEventListener('click', () => AdvancedContractGenerator.copyToClipboard());
    document.getElementById('generateEncounterBtn')?.addEventListener('click', () => EncounterGenerator.generate());
    document.getElementById('generateScreamSheetBtn')?.addEventListener('click', () => ScreamSheetGenerator.render());

    // Инструменты
    document.getElementById('calcPsychoBtn')?.addEventListener('click', () => checkCyberpsychosis());
}
