// js/story/story-ui.js

import {
    getCampaigns,
    getCampaign,
    createCampaign,
    updateCampaign,
    deleteCampaign,
    addArc,
    addChapter,
    addScene,
    updateArc,
    updateChapter,
    updateScene,
    deleteArc,
    deleteChapter,
    deleteScene,
    duplicateScene,
    exportScene,
    importScene,
    loadStoryData,
    saveStoryData
} from './story-manager.js';
import { renderBoard, clearBoard } from './story-board.js';
import { loadCharacter } from '../storage.js';
import { icon } from '../modules/ui/icons.js';

// ===== Вспомогательные функции =====
function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const ico = (name, size = 14) => icon(name, { size });

const STATUS_META = {
    draft: { label: 'Черновик', tone: 'neutral' },
    active: { label: 'Активна', tone: '' },
    completed: { label: 'Завершена', tone: 'ok' },
    archived: { label: 'Архив', tone: 'neutral' },
    failed: { label: 'Провалена', tone: 'danger' },
    hidden: { label: 'Скрыта', tone: 'neutral' }
};

const BEAT_META = {
    hook: { label: 'Крюк', icon: 'lightbulb', cls: 'hook' },
    development: { label: 'Развитие', icon: 'activity', cls: '' },
    cliffhanger: { label: 'Клиффхэнгер', icon: 'target', cls: 'cliff' },
    climax: { label: 'Кульминация', icon: 'explosion', cls: 'climax' },
    resolution: { label: 'Развязка', icon: 'check', cls: 'resolution' }
};

function statusMeta(status) {
    return STATUS_META[status] || STATUS_META.draft;
}

function beatMeta(beat) {
    return BEAT_META[beat] || BEAT_META.development;
}

function statusBadgeHtml(status, extraClass = 'tree-item-status') {
    const meta = statusMeta(status);
    return `<span class="${extraClass}" data-status="${escapeHtml(status || 'draft')}">${meta.label}</span>`;
}

function emptyState(iconName, title, text) {
    return `
        <div class="tg-empty sw-empty story-empty">
            <div class="tg-empty-icon">${ico(iconName, 22)}</div>
            <div>
                <strong>${title}</strong>
                <p>${text}</p>
            </div>
        </div>`;
}

function listOrDash(items) {
    if (!items || !items.length) return '—';
    return items.map(v => escapeHtml(v)).join(', ');
}

function campaignTone(status) {
    if (status === 'completed') return 'data-tone="ok"';
    if (status === 'active') return '';
    if (status === 'failed') return 'data-tone="danger"';
    return 'data-tone="neutral"';
}

// ===== Переключение подвкладок Story =====
export function switchStorySubTab(tabId) {
    const pane = document.getElementById('tab-story');
    if (!pane) return;
    pane.querySelectorAll('.sub-pane').forEach(p => p.classList.remove('active'));
    const target = document.getElementById(tabId);
    if (target) target.classList.add('active');
    pane.querySelectorAll('.sub-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.sub === tabId);
    });
    if (tabId === 'story-campaigns') {
        renderCampaignList();
    }
    if (tabId === 'story-board') {
        const select = document.getElementById('storyBoardCampaignSelect');
        if (select && select.value) renderBoard(select.value);
        else clearBoard();
    }
    if (tabId === 'story-timeline') {
        const select = document.getElementById('storyTimelineCampaignSelect');
        if (select && select.value) renderTimeline(select.value);
        else renderTimeline('');
    }
}

// ===== Автоподстановка данных для полей =====
function getAutoCompleteData(campaignId) {
    const campaign = getCampaign(campaignId);
    if (!campaign) return { participants: [], locations: [], netArchs: [], encounters: [] };
    const participantsSet = new Set();
    const locationsSet = new Set();
    const netArchsSet = new Set();
    const encountersSet = new Set();
    (campaign.arcs || []).forEach(arc => {
        (arc.chapters || []).forEach(ch => {
            (ch.scenes || []).forEach(scene => {
                if (scene.participants) scene.participants.forEach(p => participantsSet.add(p));
                if (scene.location) locationsSet.add(scene.location);
                if (scene.netArchitectureId) netArchsSet.add(scene.netArchitectureId);
                if (scene.encounterTemplate) encountersSet.add(scene.encounterTemplate);
            });
        });
    });
    const char = loadCharacter();
    if (char && char.name) participantsSet.add(char.id || 'current_character');
    return {
        participants: Array.from(participantsSet).filter(Boolean),
        locations: Array.from(locationsSet).filter(Boolean),
        netArchs: Array.from(netArchsSet).filter(Boolean),
        encounters: Array.from(encountersSet).filter(Boolean)
    };
}

// ===== Рендер таймлайна с группировкой по аркам и главам =====
export function renderTimeline(campaignId) {
    const container = document.getElementById('storyTimelineContainer');
    if (!container) return;

    if (!campaignId) {
        container.innerHTML = emptyState('activity', 'Кампания не выбрана', 'Выберите кампанию в списке выше, чтобы увидеть хронологию её сцен.');
        return;
    }

    const campaign = getCampaign(campaignId);
    if (!campaign) {
        container.innerHTML = emptyState('question', 'Кампания не найдена', 'Возможно, она была удалена или данные не загрузились.');
        return;
    }

    // Собираем все сцены с привязкой к арке и главе
    const grouped = [];
    (campaign.arcs || []).forEach(arc => {
        (arc.chapters || []).forEach(chapter => {
            if (chapter.scenes && chapter.scenes.length > 0) {
                const sortedScenes = [...chapter.scenes].sort((a, b) => (a.order || 0) - (b.order || 0) || new Date(a.timestamp) - new Date(b.timestamp));
                grouped.push({
                    arcName: arc.name,
                    arcId: arc.id,
                    chapterName: chapter.name,
                    chapterId: chapter.id,
                    scenes: sortedScenes
                });
            }
        });
    });

    if (grouped.length === 0) {
        container.innerHTML = emptyState('activity', 'Сцен пока нет', 'Добавьте арки, главы и сцены в дереве кампании — они появятся здесь в хронологическом порядке.');
        return;
    }

    let html = `<div class="timeline story-timeline">`;
    let beatIndex = 0;

    grouped.forEach(group => {
        html += `
            <div class="timeline-group">
                <div class="timeline-group-header">
                    <span class="timeline-arc-name">${ico('folder', 13)} ${escapeHtml(group.arcName)}</span>
                    <span class="timeline-chapter-name">${ico('chevronRight', 12)} ${escapeHtml(group.chapterName)}</span>
                    <span class="timeline-group-count">${group.scenes.length} ${group.scenes.length === 1 ? 'сцена' : 'сцен'}</span>
                </div>
        `;

        group.scenes.forEach(scene => {
            beatIndex++;
            const status = statusMeta(scene.status);
            const beat = beatMeta(scene.beatType);
            const num = String(beatIndex).padStart(2, '0');

            html += `
                <article class="timeline-item sw-beat ${beat.cls ? `sw-beat--${beat.cls}` : ''}" data-status="${escapeHtml(scene.status || 'draft')}">
                    <div class="sw-beat-num timeline-marker">${num}</div>
                    <div class="sw-beat-body timeline-content">
                        <div class="timeline-header">
                            <div class="sw-beat-label timeline-beat">
                                ${ico(beat.icon, 12)} ${beat.label}
                                <span class="beat-tag">${escapeHtml(scene.beatType || 'development')}</span>
                            </div>
                            <span class="timeline-status" data-status="${escapeHtml(scene.status || 'draft')}">${status.label}</span>
                        </div>
                        <h4 class="timeline-title">${escapeHtml(scene.name)}</h4>
                        ${scene.description ? `<p class="timeline-desc sw-beat-text">${escapeHtml(scene.description)}</p>` : ''}
                        <div class="timeline-meta">
                            <span class="timeline-meta-chip">${ico('bookOpen', 12)} ${escapeHtml(scene.id)}</span>
                            ${scene.participants?.length ? `<span class="timeline-meta-chip">${ico('users', 12)} ${listOrDash(scene.participants)}</span>` : ''}
                            ${scene.location ? `<span class="timeline-meta-chip">${ico('mapPin', 12)} ${escapeHtml(scene.location)}</span>` : ''}
                        </div>
                        <div class="timeline-actions">
                            <button class="na-btn na-btn--small edit-scene-from-timeline" type="button"
                                    data-campaign="${escapeHtml(campaignId)}"
                                    data-arc="${escapeHtml(group.arcId)}"
                                    data-chapter="${escapeHtml(group.chapterId)}"
                                    data-scene="${escapeHtml(scene.id)}">
                                ${ico('pencil', 13)} Редактировать
                            </button>
                        </div>
                    </div>
                </article>
            `;
        });

        html += `</div>`;
    });

    html += `</div>`;
    container.innerHTML = html;

    // Обработчики для кнопок редактирования
    container.querySelectorAll('.edit-scene-from-timeline').forEach(btn => {
        btn.addEventListener('click', () => {
            const cId = btn.dataset.campaign;
            const sId = btn.dataset.scene;
            switchStorySubTab('story-tree');
            const treeSelect = document.getElementById('storyTreeCampaignSelect');
            if (treeSelect) {
                treeSelect.value = cId;
                treeSelect.dispatchEvent(new Event('change'));
                setTimeout(() => {
                    const treeContainer = document.getElementById('storyTreeContainer');
                    if (treeContainer) {
                        treeContainer.dataset.editingId = `scene_${sId}`;
                        renderTree(cId);
                    }
                }, 100);
            }
        });
    });
}

// ===== Рендер списка кампаний =====
export function renderCampaignList() {
    const container = document.getElementById('storyCampaignList');
    if (!container) return;

    const campaigns = getCampaigns();
    const editingId = container.dataset.editingCampaignId || null;
    const showCreateForm = container.dataset.showCreateForm === 'true';

    if (!showCreateForm && campaigns.length === 0) {
        container.innerHTML = emptyState(
            'bookOpen',
            'Кампаний пока нет',
            'Нажмите <strong>«Новая кампания»</strong>, чтобы создать первую, или сохраните сгенерированный сценарий из раздела «Мастер → Генератор сценариев».'
        );
        return;
    }

    let html = `<div class="campaign-grid">`;

    if (showCreateForm) {
        html += `
            <article class="campaign-card story-form-card campaign-create-form sw-card" data-tone="neutral">
                <div class="sw-card-head">
                    <div class="sw-card-id">
                        <span class="na-eyebrow">${ico('plus', 12)} Новая кампания</span>
                        <h4 class="sw-title">Создать кампанию</h4>
                    </div>
                </div>
                <div class="sw-card-body">
                    <div class="campaign-edit-form">
                        <label class="na-field">Название
                            <input type="text" class="create-camp-name gm-text-input" placeholder="Например, Тени Найт-Сити">
                        </label>
                        <label class="na-field">Описание
                            <textarea class="create-camp-desc gm-text-input" rows="2" placeholder="О чём кампания (необязательно)"></textarea>
                        </label>
                        <label class="na-field">Статус
                            <select class="create-camp-status gm-text-input">
                                <option value="draft">Черновик</option>
                                <option value="active" selected>Активна</option>
                                <option value="completed">Завершена</option>
                                <option value="archived">Архив</option>
                            </select>
                        </label>
                    </div>
                </div>
                <div class="sw-card-foot">
                    <span class="sw-footnote">${ico('info', 12)} Название обязательно</span>
                    <div class="sw-foot-actions edit-actions">
                        <button class="na-btn na-btn--small na-btn--primary save-create-campaign" type="button">${ico('save', 13)} Создать</button>
                        <button class="na-btn na-btn--small cancel-create-campaign" type="button">${ico('x', 13)} Отмена</button>
                    </div>
                </div>
            </article>
        `;
    }

    campaigns.forEach(c => {
        const isEditing = (editingId === c.id);
        const meta = statusMeta(c.status);

        // Подсчёт статистики
        let totalScenes = 0;
        let completedScenes = 0;
        let activeScenes = 0;
        let totalChapters = 0;
        const totalArcs = c.arcs?.length || 0;

        c.arcs?.forEach(arc => {
            arc.chapters?.forEach(ch => {
                totalChapters++;
                ch.scenes?.forEach(s => {
                    totalScenes++;
                    if (s.status === 'completed') completedScenes++;
                    if (s.status === 'active') activeScenes++;
                });
            });
        });

        const progressPercent = totalScenes > 0 ? Math.round((completedScenes / totalScenes) * 100) : 0;

        html += `<article class="campaign-card sw-card" data-id="${escapeHtml(c.id)}" ${campaignTone(c.status)}>`;

        if (isEditing) {
            html += `
                <div class="sw-card-head">
                    <div class="sw-card-id">
                        <span class="na-eyebrow">${ico('pencil', 12)} Редактирование</span>
                        <h4 class="sw-title">${escapeHtml(c.name || 'Кампания')}</h4>
                    </div>
                </div>
                <div class="sw-card-body">
                    <div class="campaign-edit-form">
                        <label class="na-field">Название
                            <input type="text" class="edit-camp-name gm-text-input" value="${escapeHtml(c.name)}" placeholder="Название кампании">
                        </label>
                        <label class="na-field">Описание
                            <textarea class="edit-camp-desc gm-text-input" rows="2" placeholder="Описание">${escapeHtml(c.description || '')}</textarea>
                        </label>
                        <label class="na-field">Статус
                            <select class="edit-camp-status gm-text-input">
                                <option value="draft" ${c.status === 'draft' ? 'selected' : ''}>Черновик</option>
                                <option value="active" ${c.status === 'active' ? 'selected' : ''}>Активна</option>
                                <option value="completed" ${c.status === 'completed' ? 'selected' : ''}>Завершена</option>
                                <option value="archived" ${c.status === 'archived' ? 'selected' : ''}>Архив</option>
                            </select>
                        </label>
                    </div>
                </div>
                <div class="sw-card-foot">
                    <span class="sw-footnote">${ico('info', 12)} Изменения сохраняются локально</span>
                    <div class="sw-foot-actions edit-actions">
                        <button class="na-btn na-btn--small na-btn--primary save-campaign-edit" type="button" data-id="${escapeHtml(c.id)}">${ico('save', 13)} Сохранить</button>
                        <button class="na-btn na-btn--small cancel-campaign-edit" type="button">${ico('x', 13)} Отмена</button>
                    </div>
                </div>
            `;
        } else {
            html += `
                <div class="sw-card-head campaign-header">
                    <div class="sw-card-id">
                        <div class="sw-badges">
                            <span class="campaign-status sw-badge" data-status="${escapeHtml(c.status || 'draft')}">${meta.label}</span>
                            ${activeScenes > 0 ? `<span class="sw-badge">${ico('activity', 12)} ${activeScenes} активны</span>` : ''}
                        </div>
                        <h4 class="sw-title">${escapeHtml(c.name)}</h4>
                    </div>
                    <div class="sw-rank-box campaign-progress-box">
                        <span class="sw-rank-label">Прогресс</span>
                        <span class="sw-rank-value">${progressPercent}<small>%</small></span>
                        <span class="sw-rank-cap">${completedScenes}/${totalScenes} сцен</span>
                    </div>
                </div>
                <div class="sw-card-body">
                    <p class="sw-text campaign-desc">${escapeHtml(c.description || 'Нет описания')}</p>
                    <div class="campaign-progress">
                        <div class="campaign-progress-bar">
                            <div class="campaign-progress-fill" style="width:${progressPercent}%;"></div>
                        </div>
                        <span class="campaign-progress-text">${completedScenes}/${totalScenes} сцен завершено (${progressPercent}%)</span>
                    </div>
                    <div class="campaign-meta">
                        <span class="campaign-meta-item">${ico('folder', 13)} Арок: ${totalArcs}</span>
                        <span class="campaign-meta-item">${ico('fileText', 13)} Глав: ${totalChapters}</span>
                        <span class="campaign-meta-item">${ico('activity', 13)} Сцен: ${totalScenes}</span>
                    </div>
                </div>
                <div class="sw-card-foot">
                    <span class="sw-footnote">${ico('bookOpen', 12)} ${escapeHtml(c.id)}</span>
                    <div class="sw-foot-actions campaign-actions">
                        <button class="na-btn na-btn--small na-btn--primary open-campaign" type="button" data-id="${escapeHtml(c.id)}">${ico('folder', 13)} Открыть</button>
                        <button class="na-btn na-btn--small na-btn--icon edit-campaign-btn" type="button" data-id="${escapeHtml(c.id)}" title="Редактировать кампанию" aria-label="Редактировать кампанию">${ico('pencil', 13)}</button>
                        <button class="na-btn na-btn--small na-btn--icon na-btn--danger delete-campaign" type="button" data-id="${escapeHtml(c.id)}" title="Удалить кампанию" aria-label="Удалить кампанию">${ico('trash', 13)}</button>
                    </div>
                </div>
            `;
        }

        html += `</article>`;
    });

    html += `</div>`;
    container.innerHTML = html;

    // --- Создание кампании ---
    container.querySelectorAll('.save-create-campaign').forEach(btn => {
        btn.addEventListener('click', () => {
            const form = btn.closest('.campaign-create-form');
            const name = form.querySelector('.create-camp-name').value.trim();
            const desc = form.querySelector('.create-camp-desc').value.trim();
            const status = form.querySelector('.create-camp-status').value;
            if (!name) return alert('Название обязательно.');
            createCampaign(name, desc);
            const campaignsNow = getCampaigns();
            const created = campaignsNow.find(c => c.name === name && c.description === desc);
            if (created && status) updateCampaign(created.id, { status });
            delete container.dataset.showCreateForm;
            renderCampaignList();
            refreshCampaignSelects();
        });
    });

    container.querySelectorAll('.cancel-create-campaign').forEach(btn => {
        btn.addEventListener('click', () => {
            delete container.dataset.showCreateForm;
            renderCampaignList();
        });
    });

    // --- Редактирование кампании ---
    container.querySelectorAll('.edit-campaign-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            container.dataset.editingCampaignId = btn.dataset.id;
            delete container.dataset.showCreateForm;
            renderCampaignList();
        });
    });

    container.querySelectorAll('.cancel-campaign-edit').forEach(btn => {
        btn.addEventListener('click', () => {
            delete container.dataset.editingCampaignId;
            renderCampaignList();
        });
    });

    container.querySelectorAll('.save-campaign-edit').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            const card = btn.closest('.campaign-card');
            const name = card.querySelector('.edit-camp-name').value.trim();
            const desc = card.querySelector('.edit-camp-desc').value.trim();
            const status = card.querySelector('.edit-camp-status').value;
            if (!name) return alert('Название не может быть пустым.');
            updateCampaign(id, { name, description: desc, status });
            delete container.dataset.editingCampaignId;
            renderCampaignList();
            refreshCampaignSelects();
        });
    });

    // --- Открытие кампании (переход в дерево) ---
    container.querySelectorAll('.open-campaign').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            switchStorySubTab('story-tree');
            const treeSelect = document.getElementById('storyTreeCampaignSelect');
            if (treeSelect) {
                treeSelect.value = id;
                treeSelect.dispatchEvent(new Event('change'));
            }
        });
    });

    // --- Удаление кампании ---
    container.querySelectorAll('.delete-campaign').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            if (confirm('Удалить кампанию и все её данные?')) {
                deleteCampaign(id);
                renderCampaignList();
                refreshCampaignSelects();
                const treeSelect = document.getElementById('storyTreeCampaignSelect');
                if (treeSelect && !treeSelect.value) renderTree('');
                const timelineSelect = document.getElementById('storyTimelineCampaignSelect');
                if (timelineSelect) renderTimeline(timelineSelect.value || '');
                const boardSelect = document.getElementById('storyBoardCampaignSelect');
                if (boardSelect) {
                    if (boardSelect.value) renderBoard(boardSelect.value);
                    else clearBoard();
                }
            }
        });
    });
}

// ===== Рендер дерева с визуализацией связей и редактированием =====
export function renderTree(campaignId) {
    const container = document.getElementById('storyTreeContainer');
    if (!container) return;

    if (!campaignId) {
        container.innerHTML = emptyState('mapPin', 'Кампания не выбрана', 'Выберите кампанию в списке выше или создайте новую во вкладке «Кампании».');
        return;
    }

    const campaign = getCampaign(campaignId);
    if (!campaign) {
        container.innerHTML = emptyState('question', 'Кампания не найдена', 'Возможно, она была удалена или данные не загрузились.');
        return;
    }

    const editingId = container.dataset.editingId || null;
    const creatingType = container.dataset.creatingType || null;
    const creatingParentId = container.dataset.creatingParentId || null;

    const searchTerm = (document.getElementById('storyTreeSearch')?.value || '').toLowerCase();
    const statusFilter = document.getElementById('storyTreeStatusFilter')?.value || 'all';

    function sceneMatches(scene) {
        if (statusFilter !== 'all' && scene.status !== statusFilter) return false;
        if (searchTerm && !scene.name.toLowerCase().includes(searchTerm) && !(scene.description || '').toLowerCase().includes(searchTerm)) return false;
        return true;
    }

    // ---- список всех глав для выпадающего списка переноса ----
    const allChapters = [];
    const arcs = campaign.arcs || [];
    arcs.forEach(arc => {
        (arc.chapters || []).forEach(ch => {
            allChapters.push({
                id: ch.id,
                name: ch.name,
                arcId: arc.id,
                arcName: arc.name
            });
        });
    });

    let totalChapters = 0;
    let totalScenes = 0;
    arcs.forEach(arc => (arc.chapters || []).forEach(ch => {
        totalChapters++;
        totalScenes += (ch.scenes || []).length;
    }));

    let html = `<div class="tree-container">`;
    html += `
        <div class="tree-topline">
            <span class="tree-summary">${ico('folder', 13)} Арок: ${arcs.length} · Глав: ${totalChapters} · Сцен: ${totalScenes}</span>
            <button class="na-btn na-btn--small na-btn--accent create-arc-btn" type="button" data-campaign="${escapeHtml(campaignId)}">${ico('plus', 13)} Арка</button>
        </div>
    `;

    arcs.forEach(arc => {
        const isEditingArc = (editingId === `arc_${arc.id}`);
        html += `<section class="tree-arc" data-arc-id="${escapeHtml(arc.id)}">`;
        if (isEditingArc) {
            html += renderEditArcForm(campaignId, arc);
        } else {
            html += `<div class="tree-item-header tree-item-header--arc">
                        <span class="tree-item-kind">${ico('folder', 15)}</span>
                        <span class="tree-item-name">${escapeHtml(arc.name)}</span>
                        ${statusBadgeHtml(arc.status)}
                        <div class="tree-item-actions">
                            <button class="na-btn na-btn--small na-btn--accent create-chapter-btn" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" title="Добавить главу в арку">${ico('plus', 13)} Глава</button>
                            <button class="na-btn na-btn--small na-btn--icon edit-arc" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" title="Редактировать арку" aria-label="Редактировать арку">${ico('pencil', 13)}</button>
                            <button class="na-btn na-btn--small na-btn--icon na-btn--danger delete-arc" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" title="Удалить арку" aria-label="Удалить арку">${ico('trash', 13)}</button>
                        </div>
                    </div>`;
            if (arc.description) {
                html += `<p class="tree-item-desc">${escapeHtml(arc.description)}</p>`;
            }
        }

        html += `<div class="tree-chapters">`;
        if (arc.chapters && arc.chapters.length > 0) {
            arc.chapters.forEach(chapter => {
                const isEditingChapter = (editingId === `chapter_${chapter.id}`);
                html += `<section class="tree-chapter" data-chapter-id="${escapeHtml(chapter.id)}">`;
                if (isEditingChapter) {
                    html += renderEditChapterForm(campaignId, arc.id, chapter);
                } else {
                    html += `<div class="tree-item-header tree-item-header--chapter">
                                <span class="tree-item-kind">${ico('fileText', 14)}</span>
                                <span class="tree-item-name">${escapeHtml(chapter.name)}</span>
                                ${statusBadgeHtml(chapter.status)}
                                <div class="tree-item-actions">
                                    <button class="na-btn na-btn--small na-btn--accent create-scene-btn" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" title="Добавить сцену в главу">${ico('plus', 13)} Сцена</button>
                                    <button class="na-btn na-btn--small na-btn--icon edit-chapter" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" title="Редактировать главу" aria-label="Редактировать главу">${ico('pencil', 13)}</button>
                                    <button class="na-btn na-btn--small na-btn--icon na-btn--danger delete-chapter" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" title="Удалить главу" aria-label="Удалить главу">${ico('trash', 13)}</button>
                                </div>
                            </div>`;
                    if (chapter.description) {
                        html += `<p class="tree-item-desc">${escapeHtml(chapter.description)}</p>`;
                    }
                }

                // Сцены внутри главы
                html += `<div class="tree-scenes">`;
                if (chapter.scenes && chapter.scenes.length > 0) {
                    const sortedScenes = [...chapter.scenes].sort((a, b) => (a.order || 0) - (b.order || 0));
                    sortedScenes.forEach((scene, index) => {
                        if (!sceneMatches(scene)) {
                            html += `<div class="tree-scene hidden-filtered" style="display:none;"></div>`;
                            return;
                        }
                        const isEditingScene = (editingId === `scene_${scene.id}`);
                        html += `<div class="tree-scene" data-scene-id="${escapeHtml(scene.id)}" data-status="${escapeHtml(scene.status || 'draft')}" data-beat="${escapeHtml(scene.beatType || 'development')}">`;
                        if (isEditingScene) {
                            html += renderEditSceneForm(campaignId, arc.id, chapter.id, scene);
                        } else {
                            const beat = beatMeta(scene.beatType);
                            // Визуализация связей
                            let linksHtml = '';
                            if (scene.unlocks && scene.unlocks.length > 0) {
                                linksHtml += `<span class="link-tag unlock-tag" title="Открывает">${ico('chevronRight', 12)} ${listOrDash(scene.unlocks)}</span>`;
                            }
                            if (scene.prerequisites && scene.prerequisites.length > 0) {
                                linksHtml += `<span class="link-tag prereq-tag" title="Зависит от">${ico('link', 12)} ${listOrDash(scene.prerequisites)}</span>`;
                            }
                            // Выпадающий список для переноса
                            const chapterOptions = allChapters.map(ch =>
                                `<option value="${escapeHtml(ch.id)}" ${ch.id === chapter.id ? 'selected' : ''}>${escapeHtml(ch.arcName)} → ${escapeHtml(ch.name)}</option>`
                            ).join('');
                            html += `
                                <div class="tree-item-header tree-item-header--scene">
                                    <span class="tree-item-kind tree-item-kind--beat">${ico(beat.icon, 14)}</span>
                                    <span class="tree-item-name">${escapeHtml(scene.name)}</span>
                                    <span class="tree-beat-tag">${beat.label}</span>
                                    ${statusBadgeHtml(scene.status)}
                                    <div class="tree-item-actions">
                                        <button class="na-btn na-btn--small na-btn--icon move-scene-up" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" data-scene="${escapeHtml(scene.id)}" data-index="${index}" title="Поднять сцену выше" aria-label="Поднять сцену выше" ${index === 0 ? 'disabled' : ''}>↑</button>
                                        <button class="na-btn na-btn--small na-btn--icon move-scene-down" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" data-scene="${escapeHtml(scene.id)}" data-index="${index}" title="Опустить сцену ниже" aria-label="Опустить сцену ниже" ${index === sortedScenes.length - 1 ? 'disabled' : ''}>↓</button>
                                        <select class="move-scene-chapter" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" data-scene="${escapeHtml(scene.id)}" title="Перенести в другую главу" aria-label="Перенести в другую главу">
                                            ${chapterOptions}
                                        </select>
                                        <button class="na-btn na-btn--small na-btn--icon move-scene-to-chapter" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" data-scene="${escapeHtml(scene.id)}" title="Перенести в выбранную главу" aria-label="Перенести в выбранную главу">${ico('chevronRight', 13)}</button>
                                        <button class="na-btn na-btn--small na-btn--icon edit-scene" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" data-scene="${escapeHtml(scene.id)}" title="Редактировать сцену" aria-label="Редактировать сцену">${ico('pencil', 13)}</button>
                                        <button class="na-btn na-btn--small na-btn--icon duplicate-scene-btn" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" data-scene="${escapeHtml(scene.id)}" title="Дублировать сцену" aria-label="Дублировать сцену">${ico('clipboard', 13)}</button>
                                        <button class="na-btn na-btn--small na-btn--icon export-scene-btn" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" data-scene="${escapeHtml(scene.id)}" title="Экспортировать сцену" aria-label="Экспортировать сцену">${ico('download', 13)}</button>
                                        <button class="na-btn na-btn--small na-btn--icon na-btn--danger delete-scene" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}" data-chapter="${escapeHtml(chapter.id)}" data-scene="${escapeHtml(scene.id)}" title="Удалить сцену" aria-label="Удалить сцену">${ico('trash', 13)}</button>
                                    </div>
                                </div>
                                ${scene.description ? `<p class="tree-item-desc">${escapeHtml(scene.description)}</p>` : ''}
                                ${linksHtml ? `<div class="scene-links">${linksHtml}</div>` : ''}
                            `;
                        }
                        html += `</div>`;
                    });
                } else if (!(creatingType === 'scene' && creatingParentId === chapter.id)) {
                    html += `<div class="tree-empty-note tree-empty-scenes">Нет сцен. Добавьте первую.</div>`;
                }
                if (creatingType === 'scene' && creatingParentId === chapter.id) {
                    html += renderCreateSceneForm(campaignId, arc.id, chapter.id);
                }
                html += `</div>`;

                html += `</section>`;
            });
        }
        if (creatingType === 'chapter' && creatingParentId === arc.id) {
            html += renderCreateChapterForm(campaignId, arc.id);
        } else if (!arc.chapters || arc.chapters.length === 0) {
            html += `<div class="tree-empty-note tree-empty-chapters">Нет глав. Добавьте первую.</div>`;
        }
        html += `</div>`;

        html += `</section>`;
    });

    if (creatingType === 'arc') {
        html += `<div class="tree-arc tree-arc--draft">${renderCreateArcForm(campaignId)}</div>`;
    }

    if (arcs.length === 0 && creatingType !== 'arc') {
        html += emptyState('folder', 'Структура пуста', 'Нажмите <strong>«Арка»</strong> выше, чтобы добавить первую арку, затем главы и сцены.');
    }

    html += `</div>`;
    container.innerHTML = html;

    if (editingId) container.dataset.editingId = editingId;
    else delete container.dataset.editingId;
    if (creatingType) container.dataset.creatingType = creatingType;
    else delete container.dataset.creatingType;
    if (creatingParentId) container.dataset.creatingParentId = creatingParentId;
    else delete container.dataset.creatingParentId;

    bindTreeEvents(campaignId);
}

// ===== Формы создания и редактирования =====
function renderCreateArcForm(campaignId) {
    return `
        <div class="tree-edit-form">
            <div class="form-row">
                <label class="na-field">Название арки
                    <input type="text" class="create-arc-name gm-text-input" placeholder="Например, Пропавший курьер">
                </label>
            </div>
            <div class="form-row">
                <label class="na-field">Описание
                    <textarea class="create-arc-desc gm-text-input" rows="2" placeholder="Необязательно"></textarea>
                </label>
            </div>
            <div class="edit-actions">
                <button class="na-btn na-btn--small na-btn--primary save-create-arc" type="button" data-campaign="${escapeHtml(campaignId)}">${ico('save', 13)} Создать</button>
                <button class="na-btn na-btn--small cancel-create" type="button">${ico('x', 13)} Отмена</button>
            </div>
        </div>
    `;
}

function renderCreateChapterForm(campaignId, arcId) {
    return `
        <div class="tree-edit-form">
            <div class="form-row">
                <label class="na-field">Название главы
                    <input type="text" class="create-chapter-name gm-text-input" placeholder="Например, Глава 1. Крюк">
                </label>
            </div>
            <div class="form-row">
                <label class="na-field">Описание
                    <textarea class="create-chapter-desc gm-text-input" rows="2" placeholder="Необязательно"></textarea>
                </label>
            </div>
            <div class="edit-actions">
                <button class="na-btn na-btn--small na-btn--primary save-create-chapter" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arcId)}">${ico('save', 13)} Создать</button>
                <button class="na-btn na-btn--small cancel-create" type="button">${ico('x', 13)} Отмена</button>
            </div>
        </div>
    `;
}

function renderCreateSceneForm(campaignId, arcId, chapterId) {
    const beatOptions = Object.keys(BEAT_META).map(key =>
        `<option value="${key}" ${key === 'development' ? 'selected' : ''}>${BEAT_META[key].label}</option>`
    ).join('');

    return `
        <div class="tree-edit-form scene-create-form">
            <div class="form-row">
                <label class="na-field">Название сцены
                    <input type="text" class="create-scene-name gm-text-input" placeholder="Например, Ночной звонок">
                </label>
                <label class="na-field">Тип бита
                    <select class="create-scene-beat gm-text-input">${beatOptions}</select>
                </label>
            </div>
            <div class="form-row">
                <label class="na-field">Описание
                    <textarea class="create-scene-desc gm-text-input" placeholder="Что происходит в сцене" rows="2"></textarea>
                </label>
            </div>
            <details class="form-details">
                <summary>Дополнительные параметры</summary>
                <div class="form-row">
                    <label class="na-field">Участники (ID через запятую)
                        <input type="text" class="create-participants gm-text-input" placeholder="char_1, ally_fixer">
                    </label>
                </div>
                <div class="form-row">
                    <label class="na-field">Локация (ID)
                        <input type="text" class="create-location gm-text-input" placeholder="loc_bar_1">
                    </label>
                    <label class="na-field">Архитектура сети (ID)
                        <input type="text" class="create-net gm-text-input" placeholder="net_arch_1">
                    </label>
                    <label class="na-field">Шаблон встречи (ID)
                        <input type="text" class="create-encounter gm-text-input" placeholder="enc_1">
                    </label>
                </div>
                <div class="form-row">
                    <label class="na-field">Предыдущие сцены (ID через запятую)
                        <input type="text" class="create-prereqs gm-text-input" placeholder="sc_1, sc_2">
                    </label>
                    <label class="na-field">Открывает сцены (ID через запятую)
                        <input type="text" class="create-unlocks gm-text-input" placeholder="sc_4">
                    </label>
                </div>
                <div class="form-row">
                    <label class="na-field">Ветвления (JSON)
                        <textarea class="create-choices gm-text-input" placeholder="[]" rows="2"></textarea>
                    </label>
                </div>
                <div class="form-row">
                    <label class="na-field">Заметки ГМ
                        <textarea class="create-gmnotes gm-text-input" placeholder="Скрытые детали, подсказки, таймеры" rows="2"></textarea>
                    </label>
                </div>
            </details>
            <div class="edit-actions">
                <button class="na-btn na-btn--small na-btn--primary save-create-scene" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arcId)}" data-chapter="${escapeHtml(chapterId)}">${ico('save', 13)} Создать</button>
                <button class="na-btn na-btn--small cancel-create" type="button">${ico('x', 13)} Отмена</button>
            </div>
        </div>
    `;
}

function renderEditArcForm(campaignId, arc) {
    return `
        <div class="tree-edit-form">
            <div class="form-row">
                <label class="na-field">Название арки
                    <input type="text" class="edit-name gm-text-input" value="${escapeHtml(arc.name)}" placeholder="Название арки">
                </label>
            </div>
            <div class="form-row">
                <label class="na-field">Описание
                    <textarea class="edit-desc gm-text-input" rows="2" placeholder="Описание">${escapeHtml(arc.description || '')}</textarea>
                </label>
            </div>
            <div class="edit-actions">
                <button class="na-btn na-btn--small na-btn--primary save-edit" type="button" data-type="arc" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arc.id)}">${ico('save', 13)} Сохранить</button>
                <button class="na-btn na-btn--small cancel-edit" type="button">${ico('x', 13)} Отмена</button>
            </div>
        </div>
    `;
}

function renderEditChapterForm(campaignId, arcId, chapter) {
    return `
        <div class="tree-edit-form">
            <div class="form-row">
                <label class="na-field">Название главы
                    <input type="text" class="edit-name gm-text-input" value="${escapeHtml(chapter.name)}" placeholder="Название главы">
                </label>
            </div>
            <div class="form-row">
                <label class="na-field">Описание
                    <textarea class="edit-desc gm-text-input" rows="2" placeholder="Описание">${escapeHtml(chapter.description || '')}</textarea>
                </label>
            </div>
            <div class="edit-actions">
                <button class="na-btn na-btn--small na-btn--primary save-edit" type="button" data-type="chapter" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arcId)}" data-chapter="${escapeHtml(chapter.id)}">${ico('save', 13)} Сохранить</button>
                <button class="na-btn na-btn--small cancel-edit" type="button">${ico('x', 13)} Отмена</button>
            </div>
        </div>
    `;
}

function renderEditSceneForm(campaignId, arcId, chapterId, scene) {
    const beatOptions = Object.keys(BEAT_META)
        .map(b => `<option value="${b}" ${scene.beatType === b ? 'selected' : ''}>${BEAT_META[b].label}</option>`).join('');

    const autoData = getAutoCompleteData(campaignId);
    const datalistId = `scene_edit_datalist_${scene.id}`;

    function datalistOptions(items, id) {
        if (!items || items.length === 0) return '';
        return `<datalist id="${id}">${items.map(v => `<option value="${escapeHtml(v)}">`).join('')}</datalist>`;
    }

    return `
        <div class="tree-edit-form scene-edit-form" data-scene-id="${escapeHtml(scene.id)}">
            <div class="form-row">
                <label class="na-field">Название сцены
                    <input type="text" class="edit-name gm-text-input" value="${escapeHtml(scene.name)}" placeholder="Название сцены">
                </label>
                <label class="na-field">Тип бита
                    <select class="edit-beat gm-text-input">${beatOptions}</select>
                </label>
                <label class="na-field">Статус
                    <select class="edit-status gm-text-input">
                        <option value="draft" ${scene.status === 'draft' ? 'selected' : ''}>Черновик</option>
                        <option value="active" ${scene.status === 'active' ? 'selected' : ''}>Активна</option>
                        <option value="completed" ${scene.status === 'completed' ? 'selected' : ''}>Завершена</option>
                        <option value="failed" ${scene.status === 'failed' ? 'selected' : ''}>Провалена</option>
                        <option value="hidden" ${scene.status === 'hidden' ? 'selected' : ''}>Скрыта</option>
                    </select>
                </label>
            </div>
            <div class="form-row">
                <label class="na-field">Описание
                    <textarea class="edit-desc gm-text-input" placeholder="Описание" rows="2">${escapeHtml(scene.description || '')}</textarea>
                </label>
            </div>
            <details class="form-details" open>
                <summary>Дополнительные параметры</summary>
                <div class="form-row">
                    <label class="na-field">Участники (ID через запятую)
                        <input type="text" class="edit-participants gm-text-input" value="${escapeHtml((scene.participants || []).join(', '))}" placeholder="char_1, ally_fixer" list="${datalistId}_participants">
                    </label>
                    ${datalistOptions(autoData.participants, `${datalistId}_participants`)}
                </div>
                <div class="form-row">
                    <label class="na-field">Локация (ID)
                        <input type="text" class="edit-location gm-text-input" value="${escapeHtml(scene.location || '')}" placeholder="loc_bar_1" list="${datalistId}_locations">
                    </label>
                    ${datalistOptions(autoData.locations, `${datalistId}_locations`)}
                    <label class="na-field">Архитектура сети (ID)
                        <input type="text" class="edit-net gm-text-input" value="${escapeHtml(scene.netArchitectureId || '')}" placeholder="net_arch_1" list="${datalistId}_net">
                    </label>
                    ${datalistOptions(autoData.netArchs, `${datalistId}_net`)}
                    <label class="na-field">Шаблон встречи (ID)
                        <input type="text" class="edit-encounter gm-text-input" value="${escapeHtml(scene.encounterTemplate || '')}" placeholder="enc_1" list="${datalistId}_encounters">
                    </label>
                    ${datalistOptions(autoData.encounters, `${datalistId}_encounters`)}
                </div>
                <div class="form-row">
                    <label class="na-field">Предыдущие сцены (ID через запятую)
                        <input type="text" class="edit-prereqs gm-text-input" value="${escapeHtml((scene.prerequisites || []).join(', '))}" placeholder="sc_1">
                    </label>
                    <label class="na-field">Открывает сцены (ID через запятую)
                        <input type="text" class="edit-unlocks gm-text-input" value="${escapeHtml((scene.unlocks || []).join(', '))}" placeholder="sc_4">
                    </label>
                </div>
                <div class="form-row">
                    <label class="na-field">Ветвления (JSON)
                        <textarea class="edit-choices gm-text-input" placeholder="[]" rows="2">${escapeHtml(JSON.stringify(scene.choices || [], null, 2))}</textarea>
                    </label>
                </div>
                <div class="form-row">
                    <label class="na-field">Заметки ГМ
                        <textarea class="edit-gmnotes gm-text-input" placeholder="Скрытые детали, подсказки, таймеры" rows="2">${escapeHtml(scene.gmNotes || '')}</textarea>
                    </label>
                </div>
            </details>
            <div class="edit-actions">
                <button class="na-btn na-btn--small na-btn--primary save-edit" type="button" data-type="scene" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arcId)}" data-chapter="${escapeHtml(chapterId)}" data-scene="${escapeHtml(scene.id)}">${ico('save', 13)} Сохранить</button>
                <button class="na-btn na-btn--small duplicate-scene" type="button" data-campaign="${escapeHtml(campaignId)}" data-arc="${escapeHtml(arcId)}" data-chapter="${escapeHtml(chapterId)}" data-scene="${escapeHtml(scene.id)}">${ico('clipboard', 13)} Дублировать</button>
                <button class="na-btn na-btn--small cancel-edit" type="button">${ico('x', 13)} Закрыть</button>
            </div>
        </div>
    `;
}

function readSceneExtras(form, prefix) {
    const q = sel => form.querySelector(sel);
    const splitList = value => value.split(',').map(s => s.trim()).filter(Boolean);
    const choicesRaw = q(`.${prefix}-choices`)?.value.trim() || '';
    let choices = [];
    try {
        if (choicesRaw) choices = JSON.parse(choicesRaw);
    } catch (e) {
        choices = [];
    }
    return {
        participants: splitList(q(`.${prefix}-participants`)?.value || ''),
        location: q(`.${prefix}-location`)?.value.trim() || '',
        netArchitectureId: q(`.${prefix}-net`)?.value.trim() || '',
        encounterTemplate: q(`.${prefix}-encounter`)?.value.trim() || '',
        prerequisites: splitList(q(`.${prefix}-prereqs`)?.value || ''),
        unlocks: splitList(q(`.${prefix}-unlocks`)?.value || ''),
        choices,
        gmNotes: q(`.${prefix}-gmnotes`)?.value.trim() || ''
    };
}

// ===== Привязка событий дерева =====
function bindTreeEvents(campaignId) {
    const container = document.getElementById('storyTreeContainer');
    if (!container) return;

    // ---- Редактирование ----
    container.querySelectorAll('.edit-arc, .edit-chapter, .edit-scene').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            let id;
            if (btn.classList.contains('edit-arc')) id = `arc_${btn.dataset.arc}`;
            else if (btn.classList.contains('edit-chapter')) id = `chapter_${btn.dataset.chapter}`;
            else if (btn.classList.contains('edit-scene')) id = `scene_${btn.dataset.scene}`;
            container.dataset.editingId = id;
            delete container.dataset.creatingType;
            delete container.dataset.creatingParentId;
            renderTree(campaignId);
        });
    });

    container.querySelectorAll('.cancel-edit').forEach(btn => {
        btn.addEventListener('click', () => {
            delete container.dataset.editingId;
            renderTree(campaignId);
        });
    });

    container.querySelectorAll('.save-edit').forEach(btn => {
        btn.addEventListener('click', () => {
            const type = btn.dataset.type;
            const form = btn.closest('.tree-edit-form');
            const name = form.querySelector('.edit-name').value.trim();
            const desc = form.querySelector('.edit-desc').value.trim();
            if (!name) return alert('Название не может быть пустым.');

            const patch = { name, description: desc };

            if (type === 'arc') {
                updateArc(campaignId, btn.dataset.arc, patch);
                delete container.dataset.editingId;
                renderTree(campaignId);
            } else if (type === 'chapter') {
                updateChapter(campaignId, btn.dataset.arc, btn.dataset.chapter, patch);
                delete container.dataset.editingId;
                renderTree(campaignId);
            } else if (type === 'scene') {
                const arcId = btn.dataset.arc;
                const chapterId = btn.dataset.chapter;
                const sceneId = btn.dataset.scene;
                const beat = form.querySelector('.edit-beat').value;
                const status = form.querySelector('.edit-status').value;
                const extras = readSceneExtras(form, 'edit');

                const scenePatch = {
                    name, description: desc, beatType: beat, status,
                    ...extras
                };
                updateScene(campaignId, arcId, chapterId, sceneId, scenePatch);
                delete container.dataset.editingId;
                renderTree(campaignId);
                refreshCampaignSelects();
            }
        });
    });

    // ---- Создание ----
    container.querySelectorAll('.create-arc-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            container.dataset.creatingType = 'arc';
            delete container.dataset.creatingParentId;
            delete container.dataset.editingId;
            renderTree(campaignId);
        });
    });

    container.querySelectorAll('.create-chapter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            container.dataset.creatingType = 'chapter';
            container.dataset.creatingParentId = btn.dataset.arc;
            delete container.dataset.editingId;
            renderTree(campaignId);
        });
    });

    container.querySelectorAll('.create-scene-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            container.dataset.creatingType = 'scene';
            container.dataset.creatingParentId = btn.dataset.chapter;
            delete container.dataset.editingId;
            renderTree(campaignId);
        });
    });

    container.querySelectorAll('.cancel-create').forEach(btn => {
        btn.addEventListener('click', () => {
            delete container.dataset.creatingType;
            delete container.dataset.creatingParentId;
            renderTree(campaignId);
        });
    });

    container.querySelectorAll('.save-create-arc').forEach(btn => {
        btn.addEventListener('click', () => {
            const form = btn.closest('.tree-edit-form');
            const name = form.querySelector('.create-arc-name').value.trim();
            const desc = form.querySelector('.create-arc-desc').value.trim();
            if (!name) return alert('Название обязательно.');
            addArc(campaignId, { name, description: desc });
            delete container.dataset.creatingType;
            renderTree(campaignId);
        });
    });

    container.querySelectorAll('.save-create-chapter').forEach(btn => {
        btn.addEventListener('click', () => {
            const form = btn.closest('.tree-edit-form');
            const name = form.querySelector('.create-chapter-name').value.trim();
            const desc = form.querySelector('.create-chapter-desc').value.trim();
            const arcId = btn.dataset.arc;
            if (!name) return alert('Название обязательно.');
            addChapter(campaignId, arcId, { name, description: desc });
            delete container.dataset.creatingType;
            delete container.dataset.creatingParentId;
            renderTree(campaignId);
        });
    });

    container.querySelectorAll('.save-create-scene').forEach(btn => {
        btn.addEventListener('click', () => {
            const form = btn.closest('.tree-edit-form');
            const name = form.querySelector('.create-scene-name').value.trim();
            const desc = form.querySelector('.create-scene-desc').value.trim();
            const beat = form.querySelector('.create-scene-beat').value;
            const arcId = btn.dataset.arc;
            const chapterId = btn.dataset.chapter;
            if (!name) return alert('Название обязательно.');
            const extras = readSceneExtras(form, 'create');
            addScene(campaignId, arcId, chapterId, {
                name, description: desc, beatType: beat, ...extras
            });
            delete container.dataset.creatingType;
            delete container.dataset.creatingParentId;
            renderTree(campaignId);
            refreshCampaignSelects();
        });
    });

    // ---- Удаление ----
    container.querySelectorAll('.delete-arc').forEach(btn => {
        btn.addEventListener('click', () => {
            if (confirm('Удалить арку и все её главы и сцены?')) {
                deleteArc(campaignId, btn.dataset.arc);
                renderTree(campaignId);
                refreshCampaignSelects();
            }
        });
    });

    container.querySelectorAll('.delete-chapter').forEach(btn => {
        btn.addEventListener('click', () => {
            if (confirm('Удалить главу и все её сцены?')) {
                deleteChapter(campaignId, btn.dataset.arc, btn.dataset.chapter);
                renderTree(campaignId);
                refreshCampaignSelects();
            }
        });
    });

    container.querySelectorAll('.delete-scene').forEach(btn => {
        btn.addEventListener('click', () => {
            if (confirm('Удалить сцену?')) {
                deleteScene(campaignId, btn.dataset.arc, btn.dataset.chapter, btn.dataset.scene);
                renderTree(campaignId);
                refreshCampaignSelects();
            }
        });
    });

    // ---- Дублирование сцены ----
    container.querySelectorAll('.duplicate-scene-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const { campaign, arc, chapter, scene } = btn.dataset;
            duplicateScene(campaign, arc, chapter, scene);
            renderTree(campaignId);
            refreshCampaignSelects();
        });
    });

    // ---- Экспорт сцены ----
    container.querySelectorAll('.export-scene-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const { campaign, arc, chapter, scene } = btn.dataset;
            const json = exportScene(campaign, arc, chapter, scene);
            if (json) {
                const blob = new Blob([json], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `scene_${scene}_${new Date().toISOString().slice(0,10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
            }
        });
    });

    // ---- Перемещение сцены вверх/вниз ----
    container.querySelectorAll('.move-scene-up, .move-scene-down').forEach(btn => {
        btn.addEventListener('click', () => {
            const { campaign, arc, chapter, scene } = btn.dataset;
            const direction = btn.classList.contains('move-scene-up') ? -1 : 1;
            const campaignObj = getCampaign(campaign);
            if (!campaignObj) return;
            const arcObj = campaignObj.arcs.find(a => a.id === arc);
            if (!arcObj) return;
            const chapterObj = arcObj.chapters.find(ch => ch.id === chapter);
            if (!chapterObj) return;
            const scenes = chapterObj.scenes;
            const currentIndex = scenes.findIndex(s => s.id === scene);
            if (currentIndex === -1) return;
            const newIndex = currentIndex + direction;
            if (newIndex < 0 || newIndex >= scenes.length) return;
            // меняем местами
            [scenes[currentIndex], scenes[newIndex]] = [scenes[newIndex], scenes[currentIndex]];
            // обновляем порядок
            scenes.forEach((s, i) => s.order = i);
            // сохраняем
            const data = loadStoryData();
            saveStoryData(data);
            renderTree(campaignId);
        });
    });

    // ---- Перемещение сцены в другую главу ----
    container.querySelectorAll('.move-scene-to-chapter').forEach(btn => {
        btn.addEventListener('click', () => {
            const { campaign, arc, chapter, scene } = btn.dataset;
            const select = btn.closest('.tree-item-header').querySelector('.move-scene-chapter');
            const targetChapterId = select.value;
            if (targetChapterId === chapter) {
                alert('Сцена уже в этой главе.');
                return;
            }
            const data = loadStoryData();
            const camp = data.campaigns.find(c => c.id === campaign);
            if (!camp) return;
            const srcArc = camp.arcs.find(a => a.id === arc);
            const srcChapter = srcArc?.chapters.find(ch => ch.id === chapter);
            const targetChapter = camp.arcs.flatMap(a => a.chapters).find(ch => ch.id === targetChapterId);
            if (!srcChapter || !targetChapter) {
                alert('Ошибка: не найдена целевая глава.');
                return;
            }
            const sceneIndex = srcChapter.scenes.findIndex(s => s.id === scene);
            if (sceneIndex === -1) return;
            const [movedScene] = srcChapter.scenes.splice(sceneIndex, 1);
            targetChapter.scenes.push(movedScene);
            // перенумеровываем порядок в обеих главах
            srcChapter.scenes.forEach((s, i) => s.order = i);
            targetChapter.scenes.forEach((s, i) => s.order = i);
            saveStoryData(data);
            renderTree(campaignId);
        });
    });
}

// ===== Привязки: выбор сцены и досье связей =====
export function refreshIntegrationSceneSelect() {
    const sel = document.getElementById('storyIntegrationSceneSelect');
    if (!sel) return;
    const current = sel.value;
    const campaigns = getCampaigns();
    let options = '<option value="">— выберите сцену —</option>';
    campaigns.forEach(c => {
        (c.arcs || []).forEach(a => (a.chapters || []).forEach(ch => (ch.scenes || []).forEach(s => {
            options += `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} · ${escapeHtml(c.name)}</option>`;
        })));
    });
    sel.innerHTML = options;
    if (current && Array.from(sel.options).some(o => o.value === current)) {
        sel.value = current;
    } else {
        sel.value = '';
    }
    renderIntegrationDetails(sel.value);
}

export function renderIntegrationDetails(sceneId) {
    const details = document.getElementById('storyIntegrationDetails');
    if (!details) return;

    if (!sceneId) {
        details.innerHTML = emptyState('link', 'Сцена не выбрана', 'Выберите сцену в списке выше, чтобы увидеть её связи с персонажами, локациями, сетями и встречами.');
        return;
    }

    let found = null;
    let campaignId = null;
    getCampaigns().forEach(c => {
        (c.arcs || []).forEach(a => (a.chapters || []).forEach(ch => (ch.scenes || []).forEach(s => {
            if (s.id === sceneId) {
                found = { scene: s, arc: a, chapter: ch, campaign: c };
                campaignId = c.id;
            }
        })));
    });

    if (!found) {
        details.innerHTML = emptyState('question', 'Сцена не найдена', 'Возможно, она была удалена. Обновите список сцен или выберите другую.');
        return;
    }

    const s = found.scene;
    const meta = statusMeta(s.status);
    const beat = beatMeta(s.beatType);

    details.innerHTML = `
        <article class="sw-card integration-card" ${campaignTone(s.status)}>
            <div class="sw-card-head">
                <div class="sw-card-id">
                    <div class="sw-badges">
                        <span class="sw-badge sw-badge--tone">${meta.label}</span>
                        <span class="sw-badge">${ico(beat.icon, 12)} ${beat.label}</span>
                        <span class="sw-badge">${ico('bookOpen', 12)} ${escapeHtml(found.campaign.name)}</span>
                    </div>
                    <h4 class="sw-title">${escapeHtml(s.name)}</h4>
                </div>
                <div class="na-page-actions">
                    <button class="na-btn na-btn--small na-btn--accent integration-edit-scene" type="button"
                            data-campaign="${escapeHtml(campaignId)}"
                            data-arc="${escapeHtml(found.arc.id)}"
                            data-chapter="${escapeHtml(found.chapter.id)}"
                            data-scene="${escapeHtml(s.id)}">
                        ${ico('pencil', 13)} Открыть в дереве
                    </button>
                </div>
            </div>
            <div class="sw-card-body">
                <section class="sw-panel">
                    <h5 class="sw-panel-label">${ico('fileText', 13)} Описание</h5>
                    <p class="sw-text">${s.description ? escapeHtml(s.description) : 'Описание не заполнено.'}</p>
                </section>

                <section class="sw-panel">
                    <h5 class="sw-panel-label">${ico('folder', 13)} Место в кампании</h5>
                    <dl class="sw-facts">
                        <div class="sw-fact"><dt>Кампания</dt><dd>${escapeHtml(found.campaign.name)}</dd></div>
                        <div class="sw-fact"><dt>Арка</dt><dd>${escapeHtml(found.arc.name)}</dd></div>
                        <div class="sw-fact"><dt>Глава</dt><dd>${escapeHtml(found.chapter.name)}</dd></div>
                        <div class="sw-fact"><dt>Тип бита</dt><dd>${beat.label} <small>(${escapeHtml(s.beatType || 'development')})</small></dd></div>
                    </dl>
                </section>

                <section class="sw-panel">
                    <h5 class="sw-panel-label">${ico('link', 13)} Привязки к игре</h5>
                    <dl class="sw-facts">
                        <div class="sw-fact sw-fact--wide"><dt>Участники</dt><dd>${listOrDash(s.participants)}</dd></div>
                        <div class="sw-fact"><dt>Локация</dt><dd>${s.location ? escapeHtml(s.location) : '—'}</dd></div>
                        <div class="sw-fact"><dt>Архитектура сети</dt><dd>${s.netArchitectureId ? escapeHtml(s.netArchitectureId) : '—'}</dd></div>
                        <div class="sw-fact"><dt>Шаблон встречи</dt><dd>${s.encounterTemplate ? escapeHtml(s.encounterTemplate) : '—'}</dd></div>
                        <div class="sw-fact"><dt>Предыдущие сцены</dt><dd>${listOrDash(s.prerequisites)}</dd></div>
                        <div class="sw-fact sw-fact--wide"><dt>Открывает</dt><dd>${listOrDash(s.unlocks)}</dd></div>
                    </dl>
                </section>

                ${s.gmNotes ? `
                <section class="sw-callouts">
                    <div class="sw-callout sw-callout--warn">
                        ${ico('lock', 15)}
                        <div>
                            <span>Заметки мастера</span>
                            <p>${escapeHtml(s.gmNotes)}</p>
                        </div>
                    </div>
                </section>` : ''}
            </div>
            <div class="sw-card-foot">
                <span class="sw-footnote">${ico('bookOpen', 12)} ${escapeHtml(s.id)}</span>
            </div>
        </article>
    `;

    details.querySelectorAll('.integration-edit-scene').forEach(btn => {
        btn.addEventListener('click', () => {
            const cId = btn.dataset.campaign;
            const sId = btn.dataset.scene;
            switchStorySubTab('story-tree');
            const treeSelect = document.getElementById('storyTreeCampaignSelect');
            if (treeSelect) {
                treeSelect.value = cId;
                treeSelect.dispatchEvent(new Event('change'));
                setTimeout(() => {
                    const treeContainer = document.getElementById('storyTreeContainer');
                    if (treeContainer) {
                        treeContainer.dataset.editingId = `scene_${sId}`;
                        delete treeContainer.dataset.creatingType;
                        delete treeContainer.dataset.creatingParentId;
                        renderTree(cId);
                    }
                }, 100);
            }
        });
    });
}

// ===== Обновление селектов кампаний =====
export function refreshCampaignSelects() {
    const campaigns = getCampaigns();
    const selects = document.querySelectorAll('#storyBoardCampaignSelect, #storyTreeCampaignSelect, #storyTimelineCampaignSelect');
    selects.forEach(sel => {
        const currentVal = sel.value;
        sel.innerHTML = '<option value="">— выберите кампанию —</option>';
        campaigns.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name;
            sel.appendChild(opt);
        });
        if (currentVal && campaigns.some(c => c.id === currentVal)) sel.value = currentVal;
    });
    refreshIntegrationSceneSelect();
}
