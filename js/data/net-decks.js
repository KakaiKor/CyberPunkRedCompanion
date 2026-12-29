// js/data/net-decks.js
// Кибердеки для нетраннера (Cyberpunk RED).
// Базовая модель — 7 слотов за 500 eb (Core Rulebook). Остальные — расширенные
// модели с увеличенным числом слотов под программы (покупаются на рынке).

export const cyberdecks = [
    {
        id: 'standard',
        name: 'Стандартная кибердека',
        slots: 7,
        cost: 500,
        description: 'Базовая кибердека нетраннера. 7 слотов под программы.',
        effect: '7 слотов под программы. Стандарт из Core Rulebook.',
        icon: 'cpu'
    },
    {
        id: 'paraline',
        name: 'Кибердека «Militech Paraline»',
        slots: 8,
        cost: 800,
        description: 'Горожанская модель Militech с одним дополнительным слотом.',
        effect: '8 слотов под программы.',
        icon: 'cpu'
    },
    {
        id: 'raven',
        name: 'Кибердека «Raven Microcyber»',
        slots: 9,
        cost: 1200,
        description: 'Надёжная дека средней ценовой категории.',
        effect: '9 слотов под программы.',
        icon: 'cpu'
    },
    {
        id: 'rippler',
        name: 'Кибердека «Tetratronic Rippler»',
        slots: 10,
        cost: 1600,
        description: 'Быстрая дека для опытных нетраннеров.',
        effect: '10 слотов под программы.',
        icon: 'cpu'
    },
    {
        id: 'netdriver',
        name: 'Кибердека «NetWatch Netdriver»',
        slots: 12,
        cost: 2400,
        description: 'Топовая модель с максимальным запасом слотов.',
        effect: '12 слотов под программы.',
        icon: 'cpu'
    }
];

export const DEFAULT_DECK_ID = 'standard';

export function findCyberdeckRecord(nameOrId) {
    if (!nameOrId) return null;
    const raw = String(nameOrId).trim().toLowerCase();
    return cyberdecks.find(d => d.id === nameOrId || String(d.name).toLowerCase() === raw) || null;
}
