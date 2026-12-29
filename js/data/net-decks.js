// js/data/net-decks.js
// Кибердеки для нетраннера (Cyberpunk RED Core Rulebook).
// В базовых правилах есть одна кибердека: 7 слотов под программы, 500 eb.
// Данные совпадают с предметом «Кибердека» в js/data.js.

export const cyberdecks = [
    {
        id: 'standard',
        name: 'Кибердека',
        slots: 7,
        cost: 500,
        description: 'Стандартная дека для нетраннера. 7 слотов.',
        effect: 'См. правила нетраннинга.',
        icon: 'cpu'
    }
];

export const DEFAULT_DECK_ID = 'standard';

export function findCyberdeckRecord(nameOrId) {
    if (!nameOrId) return null;
    const raw = String(nameOrId).trim().toLowerCase();
    if (raw === 'standard' || raw === 'стандартная кибердека' || raw === 'кибердека') {
        return cyberdecks.find(d => d.id === DEFAULT_DECK_ID) || null;
    }
    return cyberdecks.find(d => d.id === nameOrId || String(d.name).toLowerCase() === raw) || null;
}
