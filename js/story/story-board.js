// js/story/story-board.js

import { getCampaign, getCampaigns } from './story-manager.js';
import { renderTree, switchStorySubTab } from './story-ui.js';
import { icon } from '../modules/ui/icons.js';

let network = null;
let currentCampaignId = null;
let toolbarBound = false;

const ico = (name, size = 14) => icon(name, { size });

const STATUS_META = {
    draft: { label: 'Черновик' },
    active: { label: 'Активна' },
    completed: { label: 'Завершена' },
    failed: { label: 'Провалена' },
    hidden: { label: 'Скрыта' }
};

const BEAT_META = {
    hook: { label: 'Крюк' },
    development: { label: 'Развитие' },
    cliffhanger: { label: 'Клиффхэнгер' },
    climax: { label: 'Кульминация' },
    resolution: { label: 'Развязка' }
};

const BOARD_COLORS = {
    font: '#e8ebf2',
    fontFace: '"Arial Narrow", "Segoe UI", sans-serif',
    arcBg: '#1b190b',
    arcBorder: '#fcee0a',
    chapterBg: '#171326',
    chapterBorder: '#a78bfa',
    sceneBg: '#0d141b',
    edge: '#2b3142',
    edgeHighlight: '#fcee0a',
    prereq: '#fbbf24',
    unlock: '#3ddc97',
    status: {
        draft: '#8a8c99',
        active: '#fcee0a',
        completed: '#3ddc97',
        failed: '#ff5c77',
        hidden: '#5a5e6b'
    }
};

function statusLabel(status) {
    return (STATUS_META[status] || STATUS_META.draft).label;
}

function beatLabel(beat) {
    return (BEAT_META[beat] || BEAT_META.development).label;
}

function emptyBoardHtml(iconName, title, text) {
    return `
        <div class="tg-empty sw-empty story-empty story-board-empty">
            <div class="tg-empty-icon">${ico(iconName, 22)}</div>
            <div>
                <strong>${title}</strong>
                <p>${text}</p>
            </div>
        </div>`;
}

export function zoomBoard(factor) {
    if (!network) return;
    try {
        const scale = network.getScale();
        network.moveTo({ scale: scale * factor, animation: false });
    } catch (e) { /* ignore */ }
}

export function fitBoard() {
    if (!network) return;
    try { network.fit({ animation: false }); } catch (e) { /* ignore */ }
}

export function refreshBoard() {
    if (currentCampaignId) renderBoard(currentCampaignId);
}

function bindBoardToolbar() {
    if (toolbarBound) return;
    toolbarBound = true;
    document.getElementById('storyBoardZoomInBtn')?.addEventListener('click', () => zoomBoard(1.2));
    document.getElementById('storyBoardZoomOutBtn')?.addEventListener('click', () => zoomBoard(1 / 1.2));
    document.getElementById('storyBoardFitBtn')?.addEventListener('click', fitBoard);
}

export function renderBoard(campaignId) {
    const container = document.getElementById('storyBoardCanvas');
    if (!container) return;

    bindBoardToolbar();

    if (!campaignId) {
        clearBoard();
        return;
    }

    const campaign = getCampaign(campaignId);
    if (!campaign) {
        if (network) { network.destroy(); network = null; }
        currentCampaignId = null;
        container.innerHTML = emptyBoardHtml('question', 'Кампания не найдена', 'Возможно, она была удалена или данные не загрузились.');
        return;
    }

    currentCampaignId = campaignId;

    if (network) {
        updateNetworkData(campaign);
    } else {
        createNetwork(container, campaign);
    }
}

function createNetwork(container, campaign) {
    container.innerHTML = '';
    const { nodes, edges } = buildGraphData(campaign);

    const options = {
        nodes: {
            shape: 'box',
            margin: 12,
            font: { color: BOARD_COLORS.font, size: 14, face: BOARD_COLORS.fontFace },
            borderWidth: 2,
            shadow: { enabled: true, color: 'rgba(0,0,0,.45)', size: 8, x: 0, y: 3 },
            widthConstraint: { maximum: 210 }
        },
        edges: {
            arrows: { to: { enabled: true, scaleFactor: 0.8 } },
            color: { color: BOARD_COLORS.edge, highlight: BOARD_COLORS.edgeHighlight },
            font: { color: '#8a8c99', size: 10, face: BOARD_COLORS.fontFace, strokeWidth: 0, align: 'middle' },
            smooth: { type: 'cubicBezier', roundness: 0.2 }
        },
        physics: {
            enabled: true,
            stabilization: { iterations: 100 },
            barnesHut: { gravitationalConstant: -2000, centralGravity: 0.3, springLength: 150, springConstant: 0.04, damping: 0.09 }
        },
        interaction: { dragNodes: true, dragView: true, zoomView: true, hover: true, tooltipDelay: 300 },
        layout: { improvedLayout: true, hierarchical: { enabled: true, levelSeparation: 150, nodeSpacing: 100, treeSpacing: 200, direction: 'UD', sortMethod: 'directed' } }
    };

    network = new vis.Network(container, { nodes, edges }, options);

    network.once('stabilizationIterationsDone', () => {
        try { network.fit({ animation: false }); } catch (e) { /* ignore */ }
    });

    network.on('click', function(params) {
        if (params.nodes.length > 0) {
            const nodeId = params.nodes[0];
            const node = nodes.get(nodeId);
            if (node && node.data) {
                showSceneInfoModal(node.data);
            }
        }
    });

    network.on('doubleClick', function(params) {
        if (params.nodes.length > 0) {
            const nodeId = params.nodes[0];
            const node = nodes.get(nodeId);
            if (node && node.data) {
                switchStorySubTab('story-tree');
                const treeSelect = document.getElementById('storyTreeCampaignSelect');
                if (treeSelect) {
                    treeSelect.value = currentCampaignId;
                    treeSelect.dispatchEvent(new Event('change'));
                    setTimeout(() => {
                        const treeContainer = document.getElementById('storyTreeContainer');
                        if (treeContainer) {
                            const data = node.data;
                            const id = data.type === 'scene' ? `scene_${data.id}` :
                                       data.type === 'chapter' ? `chapter_${data.id}` :
                                       `arc_${data.id}`;
                            treeContainer.dataset.editingId = id;
                            renderTree(currentCampaignId);
                        }
                    }, 100);
                }
            }
        }
    });

    addBoardControls(container);
}

function updateNetworkData(campaign) {
    if (!network) return;
    const { nodes, edges } = buildGraphData(campaign);
    network.setData({ nodes, edges });
    network.setOptions({ physics: { enabled: true, stabilization: { iterations: 50 } } });
}

function nodeColor(background, border) {
    return {
        background,
        border,
        highlight: { background, border: '#fff9a3' },
        hover: { background, border: '#fff9a3' }
    };
}

function buildGraphData(campaign) {
    const nodes = [];
    const edges = [];
    const nodeMap = new Map();

    const arcs = campaign.arcs || [];
    arcs.forEach(arc => {
        const arcId = `arc_${arc.id}`;
        nodes.push({
            id: arcId,
            label: arc.name,
            data: { type: 'arc', id: arc.id, campaignId: campaign.id },
            color: nodeColor(BOARD_COLORS.arcBg, BOARD_COLORS.arcBorder),
            shape: 'box',
            title: `Арка: ${arc.name}\nСтатус: ${statusLabel(arc.status)}\nГлав: ${(arc.chapters || []).length}`
        });
        nodeMap.set(arc.id, { id: arcId, type: 'arc' });

        const chapters = arc.chapters || [];
        chapters.forEach(chapter => {
            const chapterId = `chapter_${chapter.id}`;
            nodes.push({
                id: chapterId,
                label: chapter.name,
                data: { type: 'chapter', id: chapter.id, arcId: arc.id, campaignId: campaign.id },
                color: nodeColor(BOARD_COLORS.chapterBg, BOARD_COLORS.chapterBorder),
                shape: 'box',
                title: `Глава: ${chapter.name}\nСтатус: ${statusLabel(chapter.status)}\nСцен: ${(chapter.scenes || []).length}`
            });
            nodeMap.set(chapter.id, { id: chapterId, type: 'chapter' });

            edges.push({ from: arcId, to: chapterId, arrows: 'to', color: { color: BOARD_COLORS.edge, highlight: BOARD_COLORS.edgeHighlight } });

            const scenes = chapter.scenes || [];
            scenes.forEach(scene => {
                const sceneId = `scene_${scene.id}`;
                const statusColor = BOARD_COLORS.status[scene.status] || BOARD_COLORS.status.draft;

                nodes.push({
                    id: sceneId,
                    label: scene.name,
                    data: { type: 'scene', id: scene.id, chapterId: chapter.id, arcId: arc.id, campaignId: campaign.id },
                    color: nodeColor(BOARD_COLORS.sceneBg, statusColor),
                    shape: 'box',
                    title: `Сцена: ${scene.name}\nТип: ${beatLabel(scene.beatType)}\nСтатус: ${statusLabel(scene.status)}\nУчастников: ${(scene.participants || []).length}`
                });
                nodeMap.set(scene.id, { id: sceneId, type: 'scene' });

                edges.push({
                    from: chapterId,
                    to: sceneId,
                    arrows: 'to',
                    color: { color: scene.status === 'active' ? BOARD_COLORS.edgeHighlight : BOARD_COLORS.edge, highlight: BOARD_COLORS.edgeHighlight }
                });

                if (scene.prerequisites && scene.prerequisites.length > 0) {
                    scene.prerequisites.forEach(prereqId => {
                        const prereqNode = nodeMap.get(prereqId);
                        if (prereqNode && prereqNode.type === 'scene') {
                            edges.push({
                                from: `scene_${prereqId}`,
                                to: sceneId,
                                arrows: 'to',
                                color: { color: BOARD_COLORS.prereq, highlight: BOARD_COLORS.edgeHighlight },
                                dashes: true,
                                label: 'требует'
                            });
                        }
                    });
                }

                if (scene.unlocks && scene.unlocks.length > 0) {
                    scene.unlocks.forEach(unlockId => {
                        const unlockNode = nodeMap.get(unlockId);
                        if (unlockNode && unlockNode.type === 'scene') {
                            edges.push({
                                from: sceneId,
                                to: `scene_${unlockId}`,
                                arrows: 'to',
                                color: { color: BOARD_COLORS.unlock, highlight: BOARD_COLORS.edgeHighlight },
                                dashes: true,
                                label: 'открывает'
                            });
                        }
                    });
                }
            });
        });
    });

    return { nodes: new vis.DataSet(nodes), edges: new vis.DataSet(edges) };
}

function addBoardControls(container) {
    const shell = container.parentElement;
    if (!shell) return;
    shell.classList.add('story-board-shell');

    let controls = shell.querySelector('.board-controls');
    if (!controls) {
        controls = document.createElement('div');
        controls.className = 'board-controls';
        controls.innerHTML = `
            <button class="na-btn na-btn--small na-btn--icon" type="button" id="boardZoomIn" title="Приблизить" aria-label="Приблизить">${ico('plus', 14)}</button>
            <button class="na-btn na-btn--small na-btn--icon" type="button" id="boardZoomOut" title="Отдалить" aria-label="Отдалить">${ico('minus', 14)}</button>
            <button class="na-btn na-btn--small na-btn--icon" type="button" id="boardFit" title="Вписать" aria-label="Вписать">${ico('target', 14)}</button>
            <button class="na-btn na-btn--small na-btn--icon" type="button" id="boardRefresh" title="Обновить доску" aria-label="Обновить доску">${ico('refresh', 14)}</button>
        `;
        shell.appendChild(controls);

        controls.querySelector('#boardZoomIn').addEventListener('click', () => zoomBoard(1.2));
        controls.querySelector('#boardZoomOut').addEventListener('click', () => zoomBoard(1 / 1.2));
        controls.querySelector('#boardFit').addEventListener('click', fitBoard);
        controls.querySelector('#boardRefresh').addEventListener('click', refreshBoard);
    }
}

// ===== Модальное окно для просмотра сцены =====
function showSceneInfoModal(data) {
    const campaign = getCampaign(data.campaignId);
    if (!campaign) return;

    let scene = null, arc = null, chapter = null;
    if (data.type === 'scene') {
        campaign.arcs.forEach(a => {
            a.chapters.forEach(ch => {
                ch.scenes.forEach(s => {
                    if (s.id === data.id) {
                        scene = s;
                        arc = a;
                        chapter = ch;
                    }
                });
            });
        });
    }

    if (!scene) {
        alert('Сцена не найдена.');
        return;
    }

    let modal = document.getElementById('storySceneModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'storySceneModal';
        modal.className = 'modal-overlay';
        modal.style.display = 'none';
        modal.innerHTML = `
            <div class="modal-content story-scene-modal">
                <div class="modal-header">
                    <span class="modal-title">${ico('activity', 16)} Сцена</span>
                    <button class="modal-close" id="closeSceneModalBtn" type="button" title="Закрыть" aria-label="Закрыть">&times;</button>
                </div>
                <div class="modal-body story-scene-modal-body" id="sceneModalBody"></div>
                <div class="modal-footer story-scene-modal-foot">
                    <button class="na-btn na-btn--small na-btn--primary" id="editSceneFromModalBtn" type="button">${ico('pencil', 13)} Редактировать</button>
                    <button class="na-btn na-btn--small" id="closeSceneModalFooterBtn" type="button">Закрыть</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        document.getElementById('closeSceneModalBtn').addEventListener('click', () => modal.style.display = 'none');
        document.getElementById('closeSceneModalFooterBtn').addEventListener('click', () => modal.style.display = 'none');
        modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });

        document.getElementById('editSceneFromModalBtn').addEventListener('click', () => {
            const sceneId = modal.dataset.sceneId;
            const campaignId = modal.dataset.campaignId;
            modal.style.display = 'none';
            switchStorySubTab('story-tree');
            const treeSelect = document.getElementById('storyTreeCampaignSelect');
            if (treeSelect) {
                treeSelect.value = campaignId;
                treeSelect.dispatchEvent(new Event('change'));
                setTimeout(() => {
                    const container = document.getElementById('storyTreeContainer');
                    if (container) {
                        container.dataset.editingId = `scene_${sceneId}`;
                        renderTree(campaignId);
                    }
                }, 100);
            }
        });
    }

    fillSceneModal(modal, scene, arc, chapter, data.campaignId);
}

function fillSceneModal(modal, scene, arc, chapter, campaignId) {
    const body = document.getElementById('sceneModalBody');
    const status = STATUS_META[scene.status] || STATUS_META.draft;
    const beat = BEAT_META[scene.beatType] || BEAT_META.development;
    const participants = (scene.participants || []).length ? scene.participants.join(', ') : '—';
    const prerequisites = (scene.prerequisites || []).length ? scene.prerequisites.join(', ') : '—';
    const unlocks = (scene.unlocks || []).length ? scene.unlocks.join(', ') : '—';

    body.innerHTML = `
        <div class="story-modal-head">
            <div class="story-modal-badges">
                <span class="story-badge" data-status="${escapeHtml(scene.status || 'draft')}">${status.label}</span>
                <span class="story-badge">${beat.label}</span>
            </div>
            <h4 class="story-modal-title">${escapeHtml(scene.name)}</h4>
            <p class="story-modal-context">${escapeHtml(arc.name)} ${ico('chevronRight', 12)} ${escapeHtml(chapter.name)}</p>
        </div>
        <p class="sw-text">${scene.description ? escapeHtml(scene.description) : 'Описание не заполнено.'}</p>
        <dl class="sw-facts">
            <div class="sw-fact sw-fact--wide"><dt>Участники</dt><dd>${escapeHtml(participants)}</dd></div>
            <div class="sw-fact"><dt>Локация</dt><dd>${escapeHtml(scene.location || '—')}</dd></div>
            <div class="sw-fact"><dt>Архитектура сети</dt><dd>${escapeHtml(scene.netArchitectureId || '—')}</dd></div>
            <div class="sw-fact"><dt>Шаблон встречи</dt><dd>${escapeHtml(scene.encounterTemplate || '—')}</dd></div>
            <div class="sw-fact"><dt>Предыдущие сцены</dt><dd>${escapeHtml(prerequisites)}</dd></div>
            <div class="sw-fact sw-fact--wide"><dt>Открывает сцены</dt><dd>${escapeHtml(unlocks)}</dd></div>
        </dl>
        ${scene.gmNotes ? `
        <div class="sw-callout sw-callout--warn">
            ${ico('lock', 15)}
            <div>
                <span>Заметки мастера</span>
                <p>${escapeHtml(scene.gmNotes)}</p>
            </div>
        </div>` : ''}
    `;
    modal.dataset.sceneId = scene.id;
    modal.dataset.campaignId = campaignId;
    modal.style.display = 'flex';
}

function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function clearBoard() {
    if (network) {
        network.destroy();
        network = null;
    }
    currentCampaignId = null;
    const container = document.getElementById('storyBoardCanvas');
    if (container) {
        container.innerHTML = emptyBoardHtml('map', 'Кампания не выбрана', 'Выберите кампанию в списке выше — доска построит граф арок, глав и сцен.');
    }
}
