// js/modules/map-tab.js
// Подвкладка «Карта» в разделе «Персонаж»: собственная интерактивная карта Найт-Сити на Leaflet.
// Тайлы и стандартные метки — PureCyberpunk Interactive Map (подгружаются из сети/локального JSON).
// Свои метки, выбор слоёв и позиция карты хранятся в localStorage.

import { icon } from './ui/icons.js';

export const NIGHT_CITY_MAP_URL = 'https://cyberpunk.puredmg.com/map/';

const TILE_URL = 'https://apps.puregamemaps.com/cyberpunkmap/tiles/{z}/{y}/{x}.jpg';
const ICON_BASE = 'https://apps.puregamemaps.com/cyberpunkmap/icons/';
const MARKERS_DATA_URL = new URL('../data/night-city-markers.json', import.meta.url).href;

const STORAGE_KEYS = {
    custom: 'cpr_night_city_custom_markers',
    layers: 'cpr_night_city_map_layers',
    view: 'cpr_night_city_map_view'
};

// Категории стандартных меток (id совпадает с полем category в markers.json).
const CATEGORIES = [
    { id: '1', name: 'Ориентиры', icon: 'landmarkv5.png' },
    { id: '2', name: 'NPC', icon: 'npcv6.png' },
    { id: '3', name: 'Рипердоки', icon: 'fixerv8.png' },
    { id: '4', name: 'Оружейники', icon: 'weapons.png' },
    { id: '8', name: 'Бары и клубы', icon: 'barclubv9.png' },
    { id: '9', name: 'Еда', icon: 'food.png' },
    { id: '11', name: 'Мегабашни', icon: 'megabuilding10v2.png' },
    { id: '12', name: 'Боссы', icon: 'bossv7.png' },
    { id: '13', name: 'NCART', icon: 'ncart.png' },
    { id: '14', name: 'Нетраннеры', icon: 'netrunner.png' },
    { id: '15', name: 'Одежда', icon: 'clothing.png' },
    { id: '16', name: 'Медпункты', icon: 'medpoint.png' },
    { id: '19', name: 'Легендарная одежда', icon: 'legclothes.png' },
    { id: '20', name: 'Транспорт', icon: 'vehicles.png' },
    { id: '21', name: 'Иконическое оружие', icon: 'weapons-iconic.png' },
    { id: '22', name: 'Интересные предметы', icon: 'iterms-of-interest.png' },
    { id: '23', name: 'Таро', icon: 'tarot-card.png' },
    { id: '24', name: 'Импланты', icon: 'cyberware.png' },
    { id: '25', name: 'Эджраннеры', icon: 'wdgerunners.png' },
    { id: '26', name: 'Реликвии', icon: 'relic.png' },
    { id: '27', name: 'Автофиксеры', icon: 'autofixer.png' }
];
const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

// Типы собственных меток (цвета в духе таро-палитры приложения).
const CUSTOM_TYPES = [
    { id: 'story', label: 'Сюжет', color: '#fcee0a' },
    { id: 'contract', label: 'Контракт', color: '#ff7a1a' },
    { id: 'npc', label: 'NPC', color: '#25f0ff' },
    { id: 'location', label: 'Локация', color: '#3ddc97' },
    { id: 'danger', label: 'Опасность', color: '#ff2b52' },
    { id: 'note', label: 'Заметка', color: '#c084fc' }
];
const CUSTOM_TYPE_BY_ID = Object.fromEntries(CUSTOM_TYPES.map((t) => [t.id, t]));

const DEFAULT_VIEW = { lat: 0, lng: 0, zoom: 2 };
const MAP_OPTIONS = {
    attributionControl: false,
    minZoom: 2,
    maxZoom: 6,
    maxBounds: [[-5258, -200], [5258, 200]],
    zoomControl: true
};

const readJSON = (key, fallback) => {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
        return fallback;
    }
};
const writeJSON = (key, value) => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
        // Хранилище может быть недоступно (приватный режим) — карта продолжит работать без сохранения.
    }
};

const stripHtml = (html) => {
    if (!html) return '';
    try {
        const doc = new DOMParser().parseFromString(String(html), 'text/html');
        return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    } catch (err) {
        return String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }
};

const normalizeImageUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('//')) return `https:${url}`;
    if (url.startsWith('/')) return `https://cyberpunk.puredmg.com${url}`;
    return url;
};

const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);

const normalizeCustomMarker = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const lat = Number(raw.lat);
    const lng = Number(raw.lng);
    const name = String(raw.name || '').trim();
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const type = CUSTOM_TYPE_BY_ID[raw.type] ? raw.type : 'note';
    return {
        id: String(raw.id || `cm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`),
        name: name.slice(0, 80),
        type,
        description: String(raw.description || '').slice(0, 600),
        lat,
        lng,
        createdAt: raw.createdAt || new Date().toISOString()
    };
};

const loadCustomMarkers = () => {
    const raw = readJSON(STORAGE_KEYS.custom, []);
    if (!Array.isArray(raw)) return [];
    return raw.map(normalizeCustomMarker).filter(Boolean);
};

const loadLayers = () => {
    const raw = readJSON(STORAGE_KEYS.layers, null) || {};
    const categories = {};
    for (const cat of CATEGORIES) {
        categories[cat.id] = raw.categories && raw.categories[cat.id] === false ? false : true;
    }
    return {
        showDefault: raw.showDefault !== false,
        showCustom: raw.showCustom !== false,
        categories
    };
};

const loadView = () => {
    const raw = readJSON(STORAGE_KEYS.view, null);
    if (!raw || !isFiniteNumber(raw.lat) || !isFiniteNumber(raw.lng) || !isFiniteNumber(raw.zoom)) return null;
    const zoom = Math.min(MAP_OPTIONS.maxZoom, Math.max(MAP_OPTIONS.minZoom, Math.round(raw.zoom)));
    return { lat: raw.lat, lng: raw.lng, zoom };
};

export function initMapTab() {
    const pane = document.getElementById('char-map');
    const mapEl = document.getElementById('nightCityMap');
    const wrap = document.getElementById('mapFrameWrap');
    if (!pane || !mapEl || !wrap) return null;

    const refs = {
        addBtn: document.getElementById('mapAddMarkerBtn'),
        addHint: document.getElementById('mapAddHint'),
        addCancelBtn: document.getElementById('mapAddCancelBtn'),
        reloadBtn: document.getElementById('mapReloadBtn'),
        fullscreenBtn: document.getElementById('mapFullscreenBtn'),
        customToggle: document.getElementById('mapCustomToggle'),
        customCount: document.getElementById('mapCustomCount'),
        customList: document.getElementById('mapCustomList'),
        customStatus: document.getElementById('mapCustomStatus'),
        exportBtn: document.getElementById('mapExportBtn'),
        importBtn: document.getElementById('mapImportBtn'),
        importInput: document.getElementById('mapImportInput'),
        defaultToggle: document.getElementById('mapDefaultToggle'),
        showAllCatsBtn: document.getElementById('mapShowAllCats'),
        hideAllCatsBtn: document.getElementById('mapHideAllCats'),
        categoryList: document.getElementById('mapCategoryList'),
        mapStatus: document.getElementById('mapStatus'),
        modal: document.getElementById('mapMarkerModal'),
        modalTitle: document.getElementById('mapMarkerModalTitle'),
        modalCloseBtn: document.getElementById('mapMarkerCloseBtn'),
        form: document.getElementById('mapMarkerForm'),
        idInput: document.getElementById('mapMarkerId'),
        nameInput: document.getElementById('mapMarkerName'),
        typeSelect: document.getElementById('mapMarkerType'),
        descInput: document.getElementById('mapMarkerDesc'),
        cancelBtn: document.getElementById('mapMarkerCancelBtn')
    };

    let map = null;
    let tileLayer = null;
    let customLayer = null;
    const categoryLayers = {};
    const customMarkerLayers = new Map();

    let markersData = null;
    let customMarkers = loadCustomMarkers();
    const layersState = loadLayers();
    const savedView = loadView();

    let initialized = false;
    let initPromise = null;
    let adding = false;
    let editingId = '';
    let pendingLatLng = null;
    let statusTimer = null;
    let customStatusTimer = null;
    let tileErrors = 0;

    // Заполняем выпадающий список типов собственных меток.
    if (refs.typeSelect) {
        refs.typeSelect.innerHTML = '';
        for (const type of CUSTOM_TYPES) {
            const opt = document.createElement('option');
            opt.value = type.id;
            opt.textContent = type.label;
            refs.typeSelect.append(opt);
        }
    }

    const setMapStatus = (text, isError = false) => {
        if (!refs.mapStatus) return;
        if (!text) {
            refs.mapStatus.hidden = true;
            refs.mapStatus.textContent = '';
            refs.mapStatus.classList.remove('is-error');
            return;
        }
        refs.mapStatus.hidden = false;
        refs.mapStatus.textContent = text;
        refs.mapStatus.classList.toggle('is-error', isError);
    };

    const setMapStatusAuto = (text, isError = false, ms = 1600) => {
        clearTimeout(statusTimer);
        setMapStatus(text, isError);
        if (text) statusTimer = setTimeout(() => setMapStatus(''), ms);
    };

    const setCustomStatus = (text) => {
        if (!refs.customStatus) return;
        clearTimeout(customStatusTimer);
        if (!text) {
            refs.customStatus.hidden = true;
            refs.customStatus.textContent = '';
            return;
        }
        refs.customStatus.hidden = false;
        refs.customStatus.textContent = text;
        customStatusTimer = setTimeout(() => {
            refs.customStatus.hidden = true;
        }, 4000);
    };

    // ── Иконки ────────────────────────────────────────────────
    const categoryIcon = (catId) => {
        const cat = CATEGORY_BY_ID[catId];
        return L.icon({
            iconUrl: `${ICON_BASE}${cat ? cat.icon : 'default-icon.png'}`,
            iconSize: [32, 32],
            iconAnchor: [16, 32],
            popupAnchor: [0, -30]
        });
    };

    const customIcon = (typeId) => {
        const type = CUSTOM_TYPE_BY_ID[typeId] || CUSTOM_TYPE_BY_ID.note;
        return L.divIcon({
            className: 'char-map-pin-wrap',
            html: `<span class="char-map-pin" style="--pin-color:${type.color}"><span class="char-map-pin-core"></span></span>`,
            iconSize: [28, 36],
            iconAnchor: [14, 34],
            popupAnchor: [0, -30]
        });
    };

    // ── Попапы ────────────────────────────────────────────────
    const buildDefaultPopup = (marker) => {
        const cat = CATEGORY_BY_ID[marker.category];
        const root = document.createElement('div');
        root.className = 'char-map-popup';

        const badge = document.createElement('span');
        badge.className = 'char-map-popup-cat';
        badge.textContent = cat ? cat.name : 'Метка';
        root.append(badge);

        const title = document.createElement('h3');
        title.textContent = marker.name || 'Без названия';
        root.append(title);

        const text = stripHtml(marker.description);
        if (text) {
            const p = document.createElement('p');
            p.textContent = text;
            root.append(p);
        }

        const imgUrl = normalizeImageUrl(marker.imageUrl);
        if (imgUrl) {
            const img = document.createElement('img');
            img.className = 'char-map-popup-img';
            img.src = imgUrl;
            img.alt = '';
            img.loading = 'lazy';
            img.addEventListener('error', () => img.remove());
            root.append(img);
        }

        const actions = document.createElement('div');
        actions.className = 'char-map-popup-actions';
        const ownBtn = document.createElement('button');
        ownBtn.type = 'button';
        ownBtn.className = 'na-btn na-btn--ghost na-btn--small';
        ownBtn.textContent = 'Своя метка здесь';
        ownBtn.addEventListener('click', () => {
            map?.closePopup();
            openMarkerModal({ latlng: marker.latlng });
        });
        actions.append(ownBtn);
        root.append(actions);

        return root;
    };

    const buildCustomPopup = (marker) => {
        const type = CUSTOM_TYPE_BY_ID[marker.type] || CUSTOM_TYPE_BY_ID.note;
        const root = document.createElement('div');
        root.className = 'char-map-popup char-map-popup--custom';

        const badge = document.createElement('span');
        badge.className = 'char-map-popup-type';
        badge.style.setProperty('--pin-color', type.color);
        badge.textContent = type.label;
        root.append(badge);

        const title = document.createElement('h3');
        title.textContent = marker.name;
        root.append(title);

        if (marker.description) {
            const p = document.createElement('p');
            p.textContent = marker.description;
            root.append(p);
        }

        const actions = document.createElement('div');
        actions.className = 'char-map-popup-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'na-btn na-btn--ghost na-btn--small';
        editBtn.textContent = 'Изменить';
        editBtn.addEventListener('click', () => {
            map?.closePopup();
            openMarkerModal({ marker });
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'na-btn na-btn--danger na-btn--small';
        delBtn.textContent = 'Удалить';
        delBtn.addEventListener('click', () => {
            map?.closePopup();
            deleteCustomMarker(marker.id);
        });

        actions.append(editBtn, delBtn);
        root.append(actions);
        return root;
    };

    // ── Слои и отрисовка меток ───────────────────────────────
    const applyLayers = () => {
        if (!map) return;
        for (const cat of CATEGORIES) {
            const layer = categoryLayers[cat.id];
            if (!layer) continue;
            const visible = layersState.showDefault && layersState.categories[cat.id] !== false;
            if (visible && !map.hasLayer(layer)) map.addLayer(layer);
            if (!visible && map.hasLayer(layer)) map.removeLayer(layer);
        }
        if (customLayer) {
            if (layersState.showCustom && !map.hasLayer(customLayer)) map.addLayer(customLayer);
            if (!layersState.showCustom && map.hasLayer(customLayer)) map.removeLayer(customLayer);
        }
        if (refs.defaultToggle) refs.defaultToggle.checked = layersState.showDefault;
        if (refs.customToggle) refs.customToggle.checked = layersState.showCustom;
    };

    const saveLayers = () => writeJSON(STORAGE_KEYS.layers, layersState);
    const saveCustom = () => writeJSON(STORAGE_KEYS.custom, customMarkers);

    const renderCustomMarkers = () => {
        if (!customLayer) return;
        customLayer.clearLayers();
        customMarkerLayers.clear();
        for (const marker of customMarkers) {
            const layer = L.marker([marker.lat, marker.lng], {
                icon: customIcon(marker.type),
                title: marker.name,
                riseOnHover: true
            });
            layer.bindPopup(buildCustomPopup(marker), { maxWidth: 300, className: 'char-map-leaflet-popup' });
            const customTip = document.createElement('span');
            customTip.textContent = marker.name;
            layer.bindTooltip(customTip, {
                direction: 'top',
                offset: [0, -26],
                opacity: 0.95,
                className: 'char-map-tooltip'
            });
            layer.addTo(customLayer);
            customMarkerLayers.set(marker.id, layer);
        }
    };

    const focusCustomMarker = (id) => {
        const marker = customMarkers.find((m) => m.id === id);
        if (!marker || !map) return;
        if (!layersState.showCustom) {
            layersState.showCustom = true;
            applyLayers();
            saveLayers();
        }
        map.setView([marker.lat, marker.lng], Math.max(map.getZoom(), 4));
        const layer = customMarkerLayers.get(id);
        if (layer) layer.openPopup();
    };

    const deleteCustomMarker = (id) => {
        const before = customMarkers.length;
        customMarkers = customMarkers.filter((m) => m.id !== id);
        if (customMarkers.length === before) return;
        saveCustom();
        renderCustomMarkers();
        renderCustomList();
    };

    // ── Списки в боковой панели ──────────────────────────────
    const renderCustomList = () => {
        if (refs.customCount) refs.customCount.textContent = String(customMarkers.length);
        if (!refs.customList) return;
        refs.customList.innerHTML = '';
        if (!customMarkers.length) {
            const empty = document.createElement('div');
            empty.className = 'char-map-empty';
            empty.innerHTML = `<span class="char-map-empty-icon">${icon('mapPin', { size: 16 })}</span><span>Пока нет своих меток. Нажмите «Добавить метку» и кликните по карте.</span>`;
            refs.customList.append(empty);
            return;
        }
        for (const marker of customMarkers) {
            const type = CUSTOM_TYPE_BY_ID[marker.type] || CUSTOM_TYPE_BY_ID.note;
            const item = document.createElement('div');
            item.className = 'char-map-custom-item';
            item.dataset.markerId = marker.id;

            const main = document.createElement('button');
            main.type = 'button';
            main.className = 'char-map-custom-main';
            main.title = 'Показать на карте';
            main.addEventListener('click', () => focusCustomMarker(marker.id));

            const dot = document.createElement('span');
            dot.className = 'char-map-custom-dot';
            dot.style.setProperty('--pin-color', type.color);

            const copy = document.createElement('span');
            copy.className = 'char-map-custom-copy';
            const name = document.createElement('span');
            name.className = 'char-map-custom-name';
            name.textContent = marker.name;
            const meta = document.createElement('span');
            meta.className = 'char-map-custom-meta';
            meta.textContent = type.label;
            copy.append(name, meta);
            main.append(dot, copy);

            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'char-map-custom-del';
            del.title = 'Удалить метку';
            del.setAttribute('aria-label', `Удалить метку «${marker.name}»`);
            del.textContent = '×';
            del.addEventListener('click', () => deleteCustomMarker(marker.id));

            item.append(main, del);
            refs.customList.append(item);
        }
    };

    const renderCategoryList = () => {
        if (!refs.categoryList) return;
        const counts = {};
        for (const marker of markersData || []) {
            counts[marker.category] = (counts[marker.category] || 0) + 1;
        }
        refs.categoryList.innerHTML = '';
        for (const cat of CATEGORIES) {
            const row = document.createElement('label');
            row.className = 'char-map-cat';
            row.dataset.cat = cat.id;

            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = layersState.categories[cat.id] !== false;
            cb.addEventListener('change', () => {
                layersState.categories[cat.id] = cb.checked;
                applyLayers();
                saveLayers();
            });

            const img = document.createElement('img');
            img.src = `${ICON_BASE}${cat.icon}`;
            img.alt = '';
            img.loading = 'lazy';
            img.width = 20;
            img.height = 20;
            img.addEventListener('error', () => img.remove());

            const name = document.createElement('span');
            name.className = 'char-map-cat-name';
            name.textContent = cat.name;

            const count = document.createElement('span');
            count.className = 'char-map-cat-count';
            count.textContent = String(counts[cat.id] || 0);

            row.append(cb, img, name, count);
            refs.categoryList.append(row);
        }
    };

    // ── Модалка метки ────────────────────────────────────────
    const openMarkerModal = ({ marker = null, latlng = null } = {}) => {
        if (!refs.modal) return;
        editingId = marker ? marker.id : '';
        pendingLatLng = latlng ? { lat: latlng.lat, lng: latlng.lng } : null;
        if (refs.modalTitle) refs.modalTitle.textContent = marker ? 'Редактировать метку' : 'Новая метка';
        if (refs.idInput) refs.idInput.value = editingId;
        if (refs.nameInput) refs.nameInput.value = marker ? marker.name : '';
        if (refs.typeSelect) refs.typeSelect.value = marker ? marker.type : 'story';
        if (refs.descInput) refs.descInput.value = marker ? marker.description : '';
        refs.modal.hidden = false;
        setAdding(false);
        requestAnimationFrame(() => refs.nameInput?.focus());
    };

    const closeMarkerModal = () => {
        if (!refs.modal) return;
        refs.modal.hidden = true;
        editingId = '';
        pendingLatLng = null;
    };

    const submitMarkerForm = (e) => {
        e.preventDefault();
        const name = (refs.nameInput?.value || '').trim();
        if (!name) {
            refs.nameInput?.focus();
            return;
        }
        const type = refs.typeSelect?.value || 'story';
        const description = (refs.descInput?.value || '').trim();
        let targetId = editingId;

        if (editingId) {
            const existing = customMarkers.find((m) => m.id === editingId);
            if (existing) {
                existing.name = name.slice(0, 80);
                existing.type = type;
                existing.description = description.slice(0, 600);
            }
        } else if (pendingLatLng) {
            const created = normalizeCustomMarker({
                id: `cm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
                name,
                type,
                description,
                lat: pendingLatLng.lat,
                lng: pendingLatLng.lng
            });
            if (created) {
                customMarkers.push(created);
                targetId = created.id;
            }
        }

        saveCustom();
        renderCustomMarkers();
        renderCustomList();
        closeMarkerModal();

        if (targetId) {
            if (!layersState.showCustom) {
                layersState.showCustom = true;
                applyLayers();
                saveLayers();
            }
            const layer = customMarkerLayers.get(targetId);
            if (layer) layer.openPopup();
        }
    };

    // ── Режим добавления метки ───────────────────────────────
    const setAdding = (on) => {
        adding = !!on;
        wrap.classList.toggle('is-adding', adding);
        if (refs.addHint) refs.addHint.hidden = !adding;
        if (refs.addBtn) {
            refs.addBtn.setAttribute('aria-pressed', adding ? 'true' : 'false');
            refs.addBtn.classList.toggle('na-btn--accent', adding);
            refs.addBtn.classList.toggle('na-btn--primary', !adding);
            const label = refs.addBtn.querySelector('.na-btn-label');
            if (label) label.textContent = adding ? 'Выберите место на карте' : 'Добавить метку';
        }
    };

    // ── Полноэкранный режим ──────────────────────────────────
    const setFullscreenLabel = () => {
        if (!refs.fullscreenBtn) return;
        const active = document.fullscreenElement === wrap || wrap.classList.contains('is-pseudo-fullscreen');
        refs.fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
        const label = refs.fullscreenBtn.querySelector('.na-btn-label');
        if (label) label.textContent = active ? 'Свернуть' : 'На весь экран';
    };

    const toggleFullscreen = () => {
        const active = !wrap.classList.contains('is-pseudo-fullscreen') && document.fullscreenElement !== wrap;
        try {
            if (document.fullscreenElement) {
                document.exitFullscreen?.();
                return;
            }
            if (active && wrap.requestFullscreen) {
                const res = wrap.requestFullscreen();
                if (res && typeof res.catch === 'function') {
                    res.catch(() => {
                        wrap.classList.add('is-pseudo-fullscreen');
                        setFullscreenLabel();
                        setTimeout(() => map?.invalidateSize(), 120);
                    });
                }
                return;
            }
        } catch (err) {
            // Ниже — запасной вариант, если Fullscreen API недоступен.
        }
        wrap.classList.toggle('is-pseudo-fullscreen', active);
        setFullscreenLabel();
        setTimeout(() => map?.invalidateSize(), 120);
    };

    // ── Инициализация карты ──────────────────────────────────
    const initMap = async () => {
        if (initialized) return;
        if (map) {
            initialized = true;
            return;
        }
        if (initPromise) return initPromise;

        initPromise = (async () => {
            setMapStatus('Загрузка карты Найт-Сити…');
            if (typeof window.L === 'undefined') {
                throw new Error('Библиотека Leaflet не загрузилась');
            }

            const response = await fetch(MARKERS_DATA_URL);
            if (!response.ok) throw new Error(`Не удалось загрузить метки (${response.status})`);
            const data = await response.json();
            markersData = Array.isArray(data) ? data : [];

            const startView = savedView || DEFAULT_VIEW;
            map = L.map(mapEl, MAP_OPTIONS);
            map.setView([startView.lat, startView.lng], startView.zoom);

            tileLayer = L.tileLayer(TILE_URL, {
                minZoom: MAP_OPTIONS.minZoom,
                maxZoom: MAP_OPTIONS.maxZoom,
                continuousWorld: false,
                noWrap: true,
                tileSize: 256,
                bounds: [[-85.0511, -180], [85.0511, 180]]
            });
            tileErrors = 0;
            tileLayer.on('tileerror', () => {
                tileErrors += 1;
                if (tileErrors === 6) {
                    setMapStatus('Не удалось загрузить часть тайлов. Проверьте подключение к интернету или откройте карту на сайте.', true);
                }
            });
            tileLayer.on('load', () => {
                if (tileErrors < 6 && refs.mapStatus?.classList.contains('is-error')) setMapStatus('');
            });
            tileLayer.addTo(map);

            for (const cat of CATEGORIES) categoryLayers[cat.id] = L.layerGroup();

            for (const raw of markersData) {
                const lat = Number(raw?.latlng?.lat);
                const lng = Number(raw?.latlng?.lng);
                if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
                const catId = String(raw.category || '');
                const layerGroup = categoryLayers[catId];
                if (!layerGroup) continue;

                const marker = L.marker([lat, lng], {
                    icon: categoryIcon(catId),
                    title: String(raw.name || ''),
                    riseOnHover: true
                });
                marker.bindPopup(buildDefaultPopup({ ...raw, latlng: { lat, lng } }), {
                    maxWidth: 320,
                    className: 'char-map-leaflet-popup'
                });
                const title = String(raw.name || '').trim();
                if (title) {
                    const tip = document.createElement('span');
                    tip.textContent = title;
                    marker.bindTooltip(tip, {
                        direction: 'top',
                        offset: [0, -28],
                        opacity: 0.95,
                        className: 'char-map-tooltip'
                    });
                }
                marker.addTo(layerGroup);
            }

            customLayer = L.layerGroup();
            renderCustomMarkers();
            applyLayers();
            renderCategoryList();

            map.on('click', (e) => {
                if (!adding) return;
                openMarkerModal({ latlng: e.latlng });
            });
            map.on('moveend zoomend', () => {
                if (!map) return;
                const c = map.getCenter();
                writeJSON(STORAGE_KEYS.view, { lat: c.lat, lng: c.lng, zoom: map.getZoom() });
            });

            initialized = true;
            clearTimeout(statusTimer);
            setMapStatus('');
            setTimeout(() => map?.invalidateSize(), 60);
        })();

        try {
            await initPromise;
        } catch (err) {
            initPromise = null;
            setMapStatus(`Карта не загрузилась: ${err?.message || 'неизвестная ошибка'}. Откройте её на сайте по кнопке выше.`, true);
        }
    };

    const ensureLoadedIfActive = () => {
        if (!pane.classList.contains('active')) return;
        if (!initialized && !initPromise) initMap();
        if (map) setTimeout(() => map.invalidateSize(), 80);
    };
    ensureLoadedIfActive();

    const observer = new MutationObserver(ensureLoadedIfActive);
    observer.observe(pane, { attributes: true, attributeFilter: ['class'] });

    // ── Обработчики UI ───────────────────────────────────────
    refs.addBtn?.addEventListener('click', () => {
        if (!initialized) {
            initMap().then(() => { if (initialized) setAdding(true); });
            return;
        }
        setAdding(!adding);
    });
    refs.addCancelBtn?.addEventListener('click', () => setAdding(false));
    refs.addHint?.addEventListener('click', (e) => {
        if (e.target === refs.addHint) setAdding(false);
    });

    refs.reloadBtn?.addEventListener('click', () => {
        if (!initialized) {
            initMap();
            return;
        }
        map.invalidateSize();
        tileErrors = 0;
        // redraw() снимает все тайлы и запрашивает их заново (включая кэш браузера)
        tileLayer?.redraw();
        renderCustomMarkers();
        applyLayers();
        setMapStatusAuto('Карта обновлена');
    });

    refs.fullscreenBtn?.addEventListener('click', () => {
        if (!initialized) initMap();
        toggleFullscreen();
    });

    refs.customToggle?.addEventListener('change', () => {
        layersState.showCustom = refs.customToggle.checked;
        applyLayers();
        saveLayers();
    });

    refs.defaultToggle?.addEventListener('change', () => {
        layersState.showDefault = refs.defaultToggle.checked;
        applyLayers();
        saveLayers();
    });

    const setAllCategories = (value) => {
        for (const cat of CATEGORIES) layersState.categories[cat.id] = value;
        for (const cb of refs.categoryList?.querySelectorAll('input[type="checkbox"]') || []) cb.checked = value;
        applyLayers();
        saveLayers();
    };
    refs.showAllCatsBtn?.addEventListener('click', () => setAllCategories(true));
    refs.hideAllCatsBtn?.addEventListener('click', () => setAllCategories(false));

    refs.modalCloseBtn?.addEventListener('click', closeMarkerModal);
    refs.cancelBtn?.addEventListener('click', closeMarkerModal);
    refs.modal?.addEventListener('click', (e) => {
        if (e.target === refs.modal) closeMarkerModal();
    });
    refs.form?.addEventListener('submit', submitMarkerForm);

    // Экспорт / импорт своих меток
    refs.exportBtn?.addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(customMarkers, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'night-city-custom-markers.json';
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setCustomStatus(customMarkers.length ? `Экспортировано меток: ${customMarkers.length}` : 'Своих меток пока нет — экспортировать нечего.');
    });

    refs.importBtn?.addEventListener('click', () => refs.importInput?.click());
    refs.importInput?.addEventListener('change', async () => {
        const file = refs.importInput.files?.[0];
        if (!file) return;
        try {
            const parsed = JSON.parse(await file.text());
            const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.markers) ? parsed.markers : null);
            if (!list) throw new Error('bad format');
            const valid = list.map(normalizeCustomMarker).filter(Boolean);
            const byId = new Map(customMarkers.map((m) => [m.id, m]));
            let added = 0;
            for (const m of valid) {
                if (!byId.has(m.id)) added += 1;
                byId.set(m.id, m);
            }
            customMarkers = [...byId.values()];
            saveCustom();
            renderCustomMarkers();
            renderCustomList();
            applyLayers();
            setCustomStatus(`Импортировано меток: ${valid.length} (новых: ${added})`);
        } catch (err) {
            setCustomStatus('Не удалось импортировать файл: нужен JSON со списком меток.');
        }
        refs.importInput.value = '';
    });

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) wrap.classList.remove('is-pseudo-fullscreen');
        setFullscreenLabel();
        setTimeout(() => map?.invalidateSize(), 120);
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (refs.modal && !refs.modal.hidden) {
            closeMarkerModal();
            return;
        }
        if (adding) {
            setAdding(false);
            return;
        }
        if (wrap.classList.contains('is-pseudo-fullscreen')) {
            wrap.classList.remove('is-pseudo-fullscreen');
            setFullscreenLabel();
            setTimeout(() => map?.invalidateSize(), 120);
        }
    });

    // Начальная отрисовка списков (без карты).
    renderCustomList();
    if (refs.defaultToggle) refs.defaultToggle.checked = layersState.showDefault;
    if (refs.customToggle) refs.customToggle.checked = layersState.showCustom;

    return {
        loadMap: () => { ensureLoadedIfActive(); return initMap(); },
        isLoaded: () => initialized,
        getMap: () => map,
        getCustomMarkers: () => customMarkers.map((m) => ({ ...m })),
        getLayersState: () => ({ ...layersState, categories: { ...layersState.categories } })
    };
}
