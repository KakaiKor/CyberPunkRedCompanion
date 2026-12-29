// js/modules/netrunning-store.js
// Единое состояние нетраннера в персонаже:
//   char.cyberdecks      — массив купленных кибердек [{ id, name, slots, programs: [] }]
//   char.activeCyberdeckId — id активной кибердеки
//   char.netPrograms     — массив купленных программ (библиотека)
//   char.cyberdeck       — зеркало активной деки (для обратной совместимости)
import { programs } from '../data/net-programs.js';
import { cyberdecks, DEFAULT_DECK_ID, findCyberdeckRecord } from '../data/net-decks.js';

export { cyberdecks, DEFAULT_DECK_ID, findCyberdeckRecord };

export function findProgramRecord(name) {
    if (!name) return null;
    const raw = String(name).trim().toLowerCase();
    return programs.find(p => String(p.name).toLowerCase() === raw) || null;
}

// Чёрный лёд занимает 2 слота кибердеки, остальные программы — 1.
export function getProgramSlotCost(program) {
    if (!program) return 1;
    const type = String(program.type || '').toLowerCase();
    return (type.includes('лёд') || type.includes('лед')) ? 2 : 1;
}

export function getUsedSlots(deck) {
    const list = Array.isArray(deck?.programs) ? deck.programs : [];
    return list.reduce((sum, p) => sum + getProgramSlotCost(p), 0);
}

export function getActiveDeck(char) {
    if (!char || !Array.isArray(char.cyberdecks)) return null;
    return char.cyberdecks.find(d => d.id === char.activeCyberdeckId) || char.cyberdecks[0] || null;
}

function normalizeInstalledProgram(raw) {
    if (!raw) return null;
    const name = typeof raw === 'string' ? raw : raw.name;
    if (!name) return null;
    const record = findProgramRecord(name);
    if (!record) {
        return typeof raw === 'object' ? { ...raw, name } : { name };
    }
    return {
        name: record.name,
        type: raw.type || record.type,
        effect: record.effect,
        active: Boolean(raw.active),
        cost: record.cost,
        atk: record.atk || 0,
        def: record.def || 0,
        hp: record.hp || 7,
        damage: record.damage || '',
        target: record.target || ''
    };
}

function syncCyberdeckMirror(char) {
    const active = getActiveDeck(char);
    if (!active) {
        if (char.cyberdeck !== null && char.cyberdeck !== undefined) {
            char.cyberdeck = null;
            return true;
        }
        return false;
    }
    if (JSON.stringify(char.cyberdeck) === JSON.stringify(active)) return false;
    char.cyberdeck = active;
    return true;
}

/**
 * Приводит нетраннерское состояние персонажа к актуальной модели.
 * Старые сохранения (char.cyberdeck без char.cyberdecks) мягко мигрируют:
 * текущая дека становится купленной, а установленные в ней программы — купленными.
 * Возвращает true, если что-то изменилось (нужно сохранить персонажа).
 */
export function migrateNetrunningState(char) {
    if (!char || typeof char !== 'object') return false;
    let changed = false;

    if (!Array.isArray(char.netPrograms)) {
        char.netPrograms = [];
        changed = true;
    }
    if (!Array.isArray(char.cyberdecks)) {
        char.cyberdecks = [];
        changed = true;
        const legacy = char.cyberdeck;
        if (legacy && typeof legacy === 'object') {
            const rec = findCyberdeckRecord(legacy.name) || findCyberdeckRecord(legacy.id)
                || cyberdecks.find(d => d.id === DEFAULT_DECK_ID) || cyberdecks[0];
            const deck = {
                id: rec ? rec.id : (legacy.id || 'standard'),
                name: (rec && rec.name) || legacy.name || 'Стандартная кибердека',
                slots: Math.max(1, Number(legacy.slots) || (rec ? rec.slots : 7)),
                programs: (Array.isArray(legacy.programs) ? legacy.programs : [])
                    .map(normalizeInstalledProgram)
                    .filter(Boolean)
            };
            char.cyberdecks.push(deck);
            char.activeCyberdeckId = deck.id;
        } else if (char.activeCyberdeckId === undefined) {
            char.activeCyberdeckId = null;
        }
    }

    // Нормализуем записи дек и наполняем библиотеку купленных программ.
    char.cyberdecks.forEach(deck => {
        if (!deck || typeof deck !== 'object') return;
        if (!deck.id) {
            const rec = findCyberdeckRecord(deck.name);
            deck.id = rec ? rec.id : 'deck-' + Math.random().toString(36).slice(2, 8);
            changed = true;
        }
        if (!Array.isArray(deck.programs)) {
            deck.programs = [];
            changed = true;
        }
        const normalized = deck.programs.map(normalizeInstalledProgram).filter(Boolean);
        if (JSON.stringify(normalized) !== JSON.stringify(deck.programs)) {
            deck.programs = normalized;
            changed = true;
        }
        deck.programs.forEach(p => {
            if (p?.name && !char.netPrograms.includes(p.name)) {
                char.netPrograms.push(p.name);
                changed = true;
            }
        });
    });

    // Старые персонажи из мастера: кибердека лежала в обычном снаряжении, хотя была
    // оплачена из стартовых 2550 eb. Переносим её в купленные деки.
    if (!char.cyberdecks.length && Array.isArray(char.gear?.items)) {
        const gearDeckIdx = char.gear.items.indexOf('Кибердека');
        const rec = gearDeckIdx >= 0 ? findCyberdeckRecord('Кибердека') : null;
        if (rec) {
            char.gear.items.splice(gearDeckIdx, 1);
            const deck = { id: rec.id, name: rec.name, slots: rec.slots, programs: [] };
            char.cyberdecks.push(deck);
            char.activeCyberdeckId = deck.id;
            changed = true;
        }
    }

    if (!char.activeCyberdeckId || !char.cyberdecks.some(d => d.id === char.activeCyberdeckId)) {
        const next = char.cyberdecks[0] || null;
        const nextId = next ? next.id : null;
        if (char.activeCyberdeckId !== nextId) {
            char.activeCyberdeckId = nextId;
            changed = true;
        }
    }

    if (syncCyberdeckMirror(char)) changed = true;
    return changed;
}

export function ownsProgram(char, name) {
    return Boolean(char && Array.isArray(char.netPrograms) && char.netPrograms.includes(name));
}

export function ownsDeck(char, nameOrId) {
    const rec = findCyberdeckRecord(nameOrId);
    if (!char || !Array.isArray(char.cyberdecks)) return false;
    return char.cyberdecks.some(d => d.id === nameOrId || (rec && d.id === rec.id) || d.name === nameOrId);
}

/** Покупка программы: добавляет в купленные. */
export function addOwnedProgram(char, name) {
    if (!char) return { ok: false, reason: 'no-character' };
    migrateNetrunningState(char);
    const rec = findProgramRecord(name);
    if (!rec) return { ok: false, reason: 'unknown' };
    if (char.netPrograms.includes(rec.name)) return { ok: false, reason: 'owned' };
    char.netPrograms.push(rec.name);
    return { ok: true, program: rec };
}

/** Покупка кибердеки: добавляет деку и делает её активной. */
export function addOwnedDeck(char, nameOrId) {
    if (!char) return { ok: false, reason: 'no-character' };
    migrateNetrunningState(char);
    const rec = findCyberdeckRecord(nameOrId);
    if (!rec) return { ok: false, reason: 'unknown' };
    if (char.cyberdecks.some(d => d.id === rec.id)) return { ok: false, reason: 'owned' };
    const deck = { id: rec.id, name: rec.name, slots: rec.slots, programs: [] };
    char.cyberdecks.push(deck);
    char.activeCyberdeckId = deck.id;
    char.cyberdeck = deck;
    return { ok: true, deck };
}

export function setActiveDeck(char, deckId) {
    if (!char || !Array.isArray(char.cyberdecks)) return false;
    const deck = char.cyberdecks.find(d => d.id === deckId);
    if (!deck) return false;
    char.activeCyberdeckId = deck.id;
    char.cyberdeck = deck;
    return true;
}
