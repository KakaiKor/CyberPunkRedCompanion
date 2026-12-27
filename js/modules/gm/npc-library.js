// modules/gm/npc-library.js
// Библиотека сохранённых NPC/противников, автосохранение отряда и текущего NPC,
// экспорт статблока в буфер обмена и печать карточек.
import { icon } from '../ui/icons.js';
import {
    STAT_ORDER, STAT_LABELS, escapeHtml, getThreatMeta,
    getWeaponAttackDetails, formatWeaponLine
} from './npc-rules.js';
import { dialogAlert, dialogConfirm } from '../ui/dialog.js';

export const LIBRARY_KEY = 'cpr_gm_npc_library_v1';
export const ENEMY_ROSTER_KEY = 'cpr_gm_enemy_roster_v1';
export const CURRENT_NPC_KEY = 'cpr_gm_current_npc_v1';
const MAX_LIBRARY = 60;

function readJson(key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function writeJson(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (e) {
        console.warn('Не удалось сохранить данные Мастера:', e);
        return false;
    }
}

function removeKey(key) {
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
}

/**
 * Приводит NPC (с template) или противника (плоский объект) к единому снимку,
 * пригодному для localStorage и библиотеки.
 */
export function toSnapshot(entity, kind = 'enemy') {
    if (!entity) return null;
    const t = entity.template || entity;
    const stats = { ...(entity.stats || t.stats || {}) };
    const skills = { ...(entity.skills || t.skills || {}) };
    const skillRanks = { ...(entity.skillRanks || t.skillRanks || {}) };
    const derived = { ...(entity.derived || t.derived || {}) };
    const armor = { ...(entity.armor || t.armor || { head: 0, body: 0 }) };
    const currentArmor = {
        head: Number.isFinite(Number(entity.currentArmor?.head)) ? Number(entity.currentArmor.head) : armor.head,
        body: Number.isFinite(Number(entity.currentArmor?.body)) ? Number(entity.currentArmor.body) : armor.body
    };
    const hp = Number.isFinite(Number(derived.hp)) ? Number(derived.hp) : 1;
    const currentHp = Number.isFinite(Number(entity.currentHp)) ? Number(entity.currentHp) : hp;
    const rawSource = entity.source || t.source || null;
    const source = rawSource?.title ? {
        kind: rawSource.kind || '',
        kindLabel: rawSource.kindLabel || 'Источник',
        title: rawSource.title,
        summary: rawSource.summary || ''
    } : null;
    return {
        kind,
        id: String(entity.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
        name: entity.name || t.name || 'Без имени',
        role: entity.role || t.name || '',
        type: entity.type || '',
        threat: entity.threat || t.threat || '',
        stats,
        skills,
        skillRanks,
        derived,
        armor,
        weapons: (entity.weapons || t.weapons || []).map(w => ({ ...w })),
        gear: [...(entity.gear || t.gear || [])],
        cyberware: [...(entity.cyberware || t.cyberware || [])],
        description: entity.description ?? t.description ?? '',
        currentHp: Math.max(0, Math.min(hp, currentHp)),
        currentArmor,
        ...(source ? { source } : {}),
        savedAt: Number(entity.savedAt) || Date.now()
    };
}

/** Восстанавливает объект NPC для NPCGenerator.render(). */
export function npcFromSnapshot(snapshot) {
    if (!snapshot) return null;
    const s = snapshot;
    return {
        id: s.id || (Date.now() + Math.random()),
        name: s.name,
        role: s.role,
        type: s.type,
        template: {
            name: s.role,
            threat: s.threat,
            stats: { ...s.stats },
            skills: { ...s.skills },
            skillRanks: { ...s.skillRanks },
            derived: { ...s.derived },
            armor: { ...s.armor },
            weapons: (s.weapons || []).map(w => ({ ...w })),
            gear: [...(s.gear || [])],
            cyberware: [...(s.cyberware || [])],
            description: s.description
        },
        currentHp: s.currentHp,
        currentArmor: { ...s.currentArmor },
        source: s.source ? { ...s.source } : null
    };
}

/** Восстанавливает объект противника для MookGenerator.render(). */
export function enemyFromSnapshot(snapshot) {
    if (!snapshot) return null;
    const s = snapshot;
    return {
        id: s.id || (Date.now() + Math.random()),
        name: s.name,
        role: s.role,
        type: s.type,
        threat: s.threat,
        stats: { ...s.stats },
        skills: { ...s.skills },
        skillRanks: { ...s.skillRanks },
        derived: { ...s.derived },
        armor: { ...s.armor },
        weapons: (s.weapons || []).map(w => ({ ...w })),
        gear: [...(s.gear || [])],
        cyberware: [...(s.cyberware || [])],
        description: s.description,
        currentHp: s.currentHp,
        currentArmor: { ...s.currentArmor },
        source: s.source ? { ...s.source } : null,
        savedAt: s.savedAt
    };
}

// ========== Библиотека сохранённых карточек ==========

export function loadLibrary() {
    const data = readJson(LIBRARY_KEY);
    if (!Array.isArray(data)) return [];
    return data.filter(item => item && item.name && (item.kind === 'npc' || item.kind === 'enemy'));
}

function saveLibrary(entries) {
    writeJson(LIBRARY_KEY, entries.slice(0, MAX_LIBRARY));
}

/** Добавляет карточку в библиотеку; одинаковая карточка обновляется, а не дублируется. */
export function addToLibrary(snapshot) {
    if (!snapshot) return null;
    const entry = { ...snapshot, savedAt: Date.now() };
    const entries = loadLibrary();
    const signature = item => `${item.kind}|${item.name}|${item.role}|${item.threat}`;
    const sig = signature(entry);
    const rest = entries.filter(item => signature(item) !== sig);
    rest.unshift(entry);
    saveLibrary(rest);
    renderLibrary();
    return entry;
}

export function removeFromLibrary(id) {
    const entries = loadLibrary().filter(item => String(item.id) !== String(id));
    saveLibrary(entries);
    renderLibrary();
}

export function clearLibrary() {
    removeKey(LIBRARY_KEY);
    renderLibrary();
}

// ========== Автосохранение отряда и текущего NPC ==========

export function saveEnemyRoster(enemies, config = {}) {
    if (!Array.isArray(enemies) || enemies.length === 0) {
        removeKey(ENEMY_ROSTER_KEY);
        return;
    }
    writeJson(ENEMY_ROSTER_KEY, {
        config,
        enemies: enemies.map(e => toSnapshot(e, 'enemy')),
        savedAt: Date.now()
    });
}

export function loadEnemyRoster() {
    const data = readJson(ENEMY_ROSTER_KEY);
    if (!data || !Array.isArray(data.enemies) || data.enemies.length === 0) return null;
    return {
        config: data.config && typeof data.config === 'object' ? data.config : {},
        enemies: data.enemies.map(enemyFromSnapshot)
    };
}

export function saveCurrentNpc(npc) {
    const snapshot = toSnapshot(npc, 'npc');
    if (snapshot) writeJson(CURRENT_NPC_KEY, snapshot);
}

export function loadCurrentNpc() {
    const snapshot = readJson(CURRENT_NPC_KEY);
    if (!snapshot || !snapshot.name) return null;
    return npcFromSnapshot(snapshot);
}

// ========== Экспорт статблока ==========

/**
 * Текстовый статблок карточки для буфера обмена / печати.
 * Принимает как живой объект NPC/противника, так и снимок из библиотеки.
 */
export function buildStatblock(entity) {
    let snap;
    if (entity?.kind === 'npc' || entity?.kind === 'enemy') {
        snap = entity;
    } else {
        const kind = entity?.template ? 'npc' : 'enemy';
        snap = toSnapshot(entity, kind);
    }
    if (!snap) return '';
    const threat = getThreatMeta(snap.threat);
    const lines = [];
    lines.push(`${threat.label.toUpperCase()} · ${snap.name}${snap.role ? ` — ${snap.role}` : ''}`);

    const hpMax = snap.derived?.hp ?? snap.currentHp;
    const severe = snap.derived?.severe ?? Math.ceil(hpMax / 2);
    const deathSave = snap.derived?.deathSave ?? snap.stats?.BODY ?? 0;
    const initiative = snap.derived?.initiative ?? snap.stats?.REF ?? 0;
    lines.push(`ПЗ: ${snap.currentHp}/${hpMax} · Тяжёлое: ≤ ${severe} · Спасбросок: d10 < ${deathSave} · Инициатива: +${initiative}`);

    const armorHead = snap.currentArmor?.head ?? snap.armor?.head ?? 0;
    const armorBody = snap.currentArmor?.body ?? snap.armor?.body ?? 0;
    lines.push(`Броня: голова ${armorHead} ОС · тело ${armorBody} ОС`);

    const stats = STAT_ORDER
        .filter(key => key in (snap.stats || {}))
        .map(key => `${STAT_LABELS[key]?.ru || key} ${snap.stats[key]}`)
        .join(' · ');
    if (stats) lines.push(`Характеристики: ${stats}`);

    if (snap.weapons?.length) {
        lines.push('Оружие:');
        snap.weapons.forEach(w => {
            const details = getWeaponAttackDetails(w, snap.skills, snap.stats, snap.skillRanks);
            const meta = formatWeaponLine(w);
            const breakdown = details.breakdown ? ` (${details.breakdown})` : '';
            lines.push(`- ${w.name} — ${w.dmg}, атака +${details.total}${breakdown}${meta ? ` · ${meta}` : ''}`);
        });
    } else {
        lines.push('Оружие: —');
    }

    const skills = Object.entries(snap.skills || {})
        .sort((a, b) => b[1] - a[1])
        .map(([skill, base]) => {
            const rank = snap.skillRanks?.[skill];
            return `${skill} +${base}${rank != null ? ` (${rank} р.)` : ''}`;
        })
        .join(', ');
    lines.push(`Навыки: ${skills || '—'}`);
    lines.push(`Снаряжение: ${snap.gear?.length ? snap.gear.join(', ') : '—'}`);
    lines.push(`Импланты: ${snap.cyberware?.length ? snap.cyberware.join(', ') : '—'}`);
    if (snap.description) {
        lines.push('', snap.description);
    }
    return lines.join('\n');
}

/** Статблок всего отряда противников. */
export function buildRosterStatblock(enemies) {
    if (!Array.isArray(enemies) || enemies.length === 0) return '';
    return enemies
        .map(enemy => buildStatblock(toSnapshot(enemy, 'enemy')))
        .join(`\n\n${'─'.repeat(28)}\n\n`);
}

/** Копирует текст в буфер обмена; возвращает true при успехе. */
export async function copyText(text) {
    if (!text) return false;
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch (e) { /* переходим к запасному способу */ }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
    } catch (e) {
        return false;
    }
}

/** Открывает окно печати с карточками (статблоками). */
export function printEntities(entities) {
    const list = (Array.isArray(entities) ? entities : [entities]).filter(Boolean);
    if (!list.length) return false;
    const blocks = list.map(entity => {
        const snap = entity.kind ? entity : toSnapshot(entity, entity.template ? 'npc' : 'enemy');
        return `<article class="print-card"><pre>${escapeHtml(buildStatblock(snap))}</pre></article>`;
    }).join('');
    const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Cyberpunk RED — карточки</title>
<style>
  @page { margin: 12mm; }
  body { margin: 0; padding: 16px; background: #fff; color: #111; font-family: "Segoe UI", Arial, sans-serif; }
  .print-card { border: 1px solid #333; padding: 12px 14px; margin: 0 0 12px; break-inside: avoid; page-break-inside: avoid; }
  .print-card pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-family: "Consolas", "Courier New", monospace; font-size: 11px; line-height: 1.5; }
  h1 { font-size: 16px; margin: 0 0 12px; letter-spacing: .08em; text-transform: uppercase; }
</style>
</head>
<body>
<h1>Cyberpunk RED · Карточки Мастера</h1>
${blocks}
</body>
</html>`;
    const win = window.open('', '_blank', 'width=900,height=1100');
    if (!win) return false;
    win.document.open();
    win.document.write(html);
    win.document.close();
    const triggerPrint = () => {
        try { win.focus(); win.print(); } catch (e) { /* ignore */ }
    };
    win.onload = triggerPrint;
    setTimeout(triggerPrint, 150);
    return true;
}

/** Копирует статблок и при блокировке печати сообщает пользователю. */
export async function copyStatblockWithFeedback(text) {
    const ok = await copyText(text);
    if (ok) {
        await dialogAlert('Статблок скопирован в буфер обмена.', { title: 'Готово', kind: 'success' });
    } else {
        await dialogAlert('Не удалось скопировать статблок. Выделите текст карточки вручную.', { title: 'Буфер недоступен', kind: 'error' });
    }
    return ok;
}

export async function printEntitiesWithFallback(entities) {
    const list = (Array.isArray(entities) ? entities : [entities]).filter(Boolean);
    if (!list.length) return false;
    if (printEntities(list)) return true;
    const ok = await copyText(buildStatblock(list[0]));
    await dialogAlert(ok
        ? 'Окно печати заблокировано браузером. Статблок скопирован в буфер обмена.'
        : 'Окно печати заблокировано браузером. Разрешите всплывающие окна для печати.', {
        title: 'Печать недоступна',
        kind: 'warning'
    });
    return false;
}

// ========== Панель библиотеки в интерфейсе ==========

let loadHandler = null;

function formatSavedDate(ts) {
    if (!ts) return '';
    try {
        return new Date(ts).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' });
    } catch (e) {
        return '';
    }
}

function renderLibrary() {
    const entries = loadLibrary();
    document.querySelectorAll('[data-npc-library]').forEach(panel => {
        const list = panel.querySelector('[data-lib-list]');
        const count = panel.querySelector('[data-lib-count]');
        const clearBtn = panel.querySelector('[data-lib-clear]');
        if (count) count.textContent = String(entries.length);
        if (clearBtn) clearBtn.disabled = entries.length === 0;
        if (!list) return;
        if (!entries.length) {
            list.innerHTML = `<div class="gm-lib-empty">
                <span class="gm-lib-empty-icon">${icon('folder', { size: 18 })}</span>
                <p>Пока пусто. Сгенерируйте NPC или отряд противников и нажмите <strong>«Сохранить»</strong> — карточка останется здесь даже после перезагрузки страницы.</p>
            </div>`;
            return;
        }
        list.innerHTML = entries.map(entry => {
            const threat = getThreatMeta(entry.threat);
            const hpMax = entry.derived?.hp ?? entry.currentHp;
            const kindLabel = entry.kind === 'npc' ? 'NPC' : 'Противник';
            const date = formatSavedDate(entry.savedAt);
            const sourceLabel = entry.source?.title
                ? `<span class="gm-lib-source" title="${escapeHtml([entry.source.kindLabel, entry.source.title, entry.source.summary].filter(Boolean).join(' · '))}">${icon('link', { size: 10 })} ${escapeHtml(entry.source.kindLabel || 'Источник')}: ${escapeHtml(entry.source.title)}</span>`
                : '';
            return `<article class="gm-lib-item gm-lib-item--${entry.kind}" data-lib-id="${escapeHtml(entry.id)}" data-kind="${entry.kind}">
                <div class="gm-lib-main">
                    <span class="gm-lib-meta">
                        <span class="gm-lib-kind">${kindLabel}</span>
                        <span class="tg-badge tg-badge--threat">${escapeHtml(threat.label)}</span>
                        <span class="gm-lib-role">${escapeHtml(entry.role || '')}</span>
                        ${sourceLabel}
                    </span>
                    <strong class="gm-lib-name">${escapeHtml(entry.name)}</strong>
                    <small class="gm-lib-sub">ПЗ ${entry.currentHp}/${hpMax} · ОС ${entry.currentArmor?.head ?? entry.armor?.head ?? 0}/${entry.currentArmor?.body ?? entry.armor?.body ?? 0}${date ? ` · ${date}` : ''}</small>
                </div>
                <div class="gm-lib-actions">
                    <button type="button" class="gm-lib-btn gm-lib-btn--load" data-lib-load title="Открыть карточку в генераторе">${icon('rotateCcw', { size: 12 })} Загрузить</button>
                    <button type="button" class="gm-lib-btn gm-lib-btn--danger" data-lib-delete title="Удалить из библиотеки" aria-label="Удалить ${escapeHtml(entry.name)}">${icon('trash', { size: 12 })}</button>
                </div>
            </article>`;
        }).join('');

        list.querySelectorAll('.gm-lib-item').forEach(item => {
            const id = item.dataset.libId;
            item.querySelector('[data-lib-load]')?.addEventListener('click', () => {
                const entry = loadLibrary().find(e => String(e.id) === String(id));
                if (!entry) return;
                loadHandler?.(entry);
            });
            item.querySelector('[data-lib-delete]')?.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                removeFromLibrary(id);
            });
        });
    });
}

function ensureLibraryPanel(page, resultSel) {
    if (!page) return;
    if (page.querySelector('[data-npc-library]')) return;
    const section = document.createElement('section');
    section.className = 'gm-library';
    section.setAttribute('data-npc-library', '');
    section.setAttribute('aria-label', 'Библиотека сохранённых NPC и противников');
    section.innerHTML = `
        <header class="gm-library-head">
            <div class="gm-library-title">
                <span class="na-eyebrow">${icon('folder', { size: 12 })} Сохранённые карточки</span>
                <h4>Библиотека NPC и противников <span class="gm-lib-count" data-lib-count>0</span></h4>
            </div>
            <button type="button" class="gm-lib-btn gm-lib-btn--danger" data-lib-clear>${icon('trash', { size: 12 })} Очистить</button>
        </header>
        <div class="gm-library-list" data-lib-list></div>
    `;
    const result = page.querySelector(resultSel);
    if (result && result.parentElement === page) {
        page.insertBefore(section, result.nextSibling);
    } else {
        page.appendChild(section);
    }
    section.querySelector('[data-lib-clear]')?.addEventListener('click', async () => {
        if (!loadLibrary().length) return;
        const ok = await dialogConfirm('Удалить все сохранённые карточки из библиотеки? Текущие карточки в генераторах останутся.', {
            title: 'Очистить библиотеку',
            kind: 'warning'
        });
        if (ok) clearLibrary();
    });
}

/** Инициализация панелей библиотеки; onLoad вызывается при нажатии «Загрузить». */
export function initNpcLibrary({ onLoad } = {}) {
    loadHandler = typeof onLoad === 'function' ? onLoad : null;
    ensureLibraryPanel(document.querySelector('#gm-npc .na-page'), '#npcResult');
    ensureLibraryPanel(document.querySelector('#gm-mooks .na-page'), '#mookResult');
    renderLibrary();
}
