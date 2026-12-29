// modules/market/shop.js
import { rangedWeapons, meleeWeapons, armors, gearItems, ammoTypes, weaponAttachments, detailedCyberware } from '../../data.js';
import { loadCharacter, saveCharacter } from '../../storage.js';
import { icon } from '../ui/icons.js';
import { dialogAlert, dialogConfirm, dialogPrompt } from '../ui/dialog.js';
import { installCyberware, removeCyberwareAt, getImplantRecord, getImplantHumanityLoss, getImplantMaxPenalty } from '../humanity-rules.js';
import { getRequirements, getMissingRequirements, getInstalledDependents } from '../../data/cyberware-requirements.js';
import { renderHumanityTherapyPanel, attachTherapyPanel } from '../therapy.js';
import { topUpMoney } from './money-dialog.js';
import { programs as netPrograms } from '../../data/net-programs.js';
import { cyberdecks as netDecks } from '../../data/net-decks.js';
import {
    migrateNetrunningState,
    findProgramRecord,
    findCyberdeckRecord,
    addOwnedProgram,
    addOwnedDeck,
    ownsProgram,
    ownsDeck,
    getActiveDeck,
    setActiveDeck
} from '../netrunning-store.js';

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ESC_MAP[ch]);
const fmtMoney = (value) => Number(value || 0).toLocaleString('ru-RU');

// Категории магазина, которые показываем сгруппированными
const SHOP_GROUP_FIELDS = { weapons: 'group', cyberware: 'type', gear: 'category', netrunning: 'shopGroup' };
const NETRUNNING_GROUP_ORDER = ['Кибердеки', 'Атакующие программы', 'Защитные программы', 'Усиливающие программы', 'Чёрный лёд'];
const NETRUNNING_PROGRAM_GROUPS = {
    'атакующая': 'Атакующие программы',
    'защитная': 'Защитные программы',
    'усиливающая': 'Усиливающие программы',
    'чёрный лёд': 'Чёрный лёд'
};
const WEAPONS_GROUP_ORDER = ['Огнестрельное', 'Холодное'];
const CYBERWARE_GROUP_ORDER = ['стилевые', 'нейро', 'оптика', 'аудио', 'внутренние', 'внешние', 'конечности', 'боргирование'];
const GEAR_GROUP_ORDER = [
    'Коммуникации', 'Электроника', 'Наблюдение', 'Безопасность',
    'Медицина', 'Медицина/Яд', 'Инструменты', 'Защита',
    'Походное', 'Еда', 'Личное', 'Ограничение', 'Развлечения', 'Разное'
];
const SHOP_GROUP_LABELS = {
    'стилевые': 'Стилевые', 'нейро': 'Нейро', 'оптика': 'Оптика', 'аудио': 'Аудио',
    'внутренние': 'Внутренние', 'внешние': 'Внешние', 'конечности': 'Конечности', 'боргирование': 'Боргирование'
};
const SHOP_GROUP_META = {
    // Оружие
    'Огнестрельное': { icon: 'crosshair', hint: 'Пистолеты, винтовки, луки и гранатомёты' },
    'Холодное': { icon: 'sword', hint: 'Клинки, дубины и экзотическое оружие' },
    // Киберимпланты
    'Стилевые': { icon: 'palette', hint: 'Внешность и косметика' },
    'Нейро': { icon: 'brain', hint: 'Рефлексы и нервная система' },
    'Оптика': { icon: 'eye', hint: 'Зрение и киберглаза' },
    'Аудио': { icon: 'megaphone', hint: 'Слух и внутренняя связь' },
    'Внутренние': { icon: 'heart', hint: 'Органы и скрытые системы' },
    'Внешние': { icon: 'shield', hint: 'Подкожная защита и тайники' },
    'Конечности': { icon: 'bot', hint: 'Руки, ноги и встроенные инструменты' },
    'Боргирование': { icon: 'cpu', hint: 'Полное замещение тела' },
    // Снаряжение
    'Коммуникации': { icon: 'messageSquare', hint: 'Связь и агенты' },
    'Электроника': { icon: 'cpu', hint: 'Деки, компьютеры и гаджеты' },
    'Наблюдение': { icon: 'eye', hint: 'Камеры, бинокли и запись' },
    'Безопасность': { icon: 'search', hint: 'Жучки, датчики и шифрование' },
    'Медицина': { icon: 'stethoscope', hint: 'Аптечки и диагностика' },
    'Медицина/Яд': { icon: 'pill', hint: 'Токсины и препараты' },
    'Инструменты': { icon: 'wrench', hint: 'Ремонт, взлом и наборы' },
    'Защита': { icon: 'shield', hint: 'Защита от угроз' },
    'Походное': { icon: 'map', hint: 'Снаряга для выездов' },
    'Еда': { icon: 'heart', hint: 'Питание и пайки' },
    'Личное': { icon: 'user', hint: 'Гигиена и уход' },
    'Ограничение': { icon: 'lock', hint: 'Наручники и фиксация' },
    'Развлечения': { icon: 'gamepad', hint: 'Музыка и досуг' },
    'Разное': { icon: 'briefcase', hint: 'Прочие предметы' },
    // Нетраннинг
    'Кибердеки': { icon: 'cpu', hint: 'Кибердеки со слотами под программы' },
    'Атакующие программы': { icon: 'crosshair', hint: 'Наносят урон программам и нетраннерам' },
    'Защитные программы': { icon: 'shield', hint: 'Защищают кибердеку и мозг нетраннера' },
    'Усиливающие программы': { icon: 'sparkles', hint: 'Дают бонусы к сетевым действиям' },
    'Чёрный лёд': { icon: 'skull', hint: 'Занимают 2 слота кибердеки' }
};

export class ShopUI {
    constructor() {
        this.container = document.getElementById('shopContainer');
        if (!this.container) return;
        this.categories = [
            { id: 'weapons', name: 'Оружие', icon: 'pistol', items: [...rangedWeapons, ...meleeWeapons] },
            { id: 'armor', name: 'Броня', icon: 'shield', items: armors },
            { id: 'cyberware', name: 'Киберимпланты', icon: 'cpu', items: detailedCyberware },
            { id: 'gear', name: 'Снаряжение', icon: 'briefcase', items: gearItems.filter(i => i.name !== 'Кибердека') },
            { id: 'netrunning', name: 'Нетраннинг', icon: 'cpu', items: [...netDecks.map(d => ({ ...d, shopGroup: 'Кибердеки' })), ...netPrograms.map(p => ({ ...p, shopGroup: NETRUNNING_PROGRAM_GROUPS[String(p.type || '').toLowerCase()] || 'Атакующие программы' }))] },
            { id: 'ammo', name: 'Боеприпасы', icon: 'target', items: ammoTypes },
            { id: 'attachments', name: 'Приспособления', icon: 'wrench', items: weaponAttachments }
        ];
        this.activeCategory = 'weapons';
        this.searchTerm = '';
        this.groupOpen = {};
        // Корзина: мультипокупка разных товаров и количеств одним списанием.
        this.cart = [];
        // Запоминаем состояние «свёрнуто/развёрнуто» групп при клике по заголовку
        this.container.addEventListener('click', (e) => {
            const head = e.target.closest?.('.shop-group-head');
            if (!head) return;
            const group = head.closest('.shop-group');
            if (!group) return;
            setTimeout(() => {
                this.groupOpen[`${this.activeCategory}|${group.dataset.group}`] = group.open;
            }, 0);
        });
        this.ensureCartTab();
        this.render();
    }

    ensureCartTab() {
        const marketPane = document.getElementById('tab-market');
        if (!marketPane) return;
        const subTabs = marketPane.querySelector('.sub-tabs');
        if (subTabs && !subTabs.querySelector('.sub-tab-btn[data-sub="market-cart"]')) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sub-tab-btn';
            btn.dataset.sub = 'market-cart';
            btn.innerHTML = `${icon('briefcase', { size: 16 })} <span>Корзина</span> <span class="market-cart-tab-count" id="marketCartTabCount"></span>`;
            btn.addEventListener('click', () => this.openCartTab());
            subTabs.appendChild(btn);
        }
        if (!document.getElementById('market-cart')) {
            const pane = document.createElement('div');
            pane.id = 'market-cart';
            pane.className = 'sub-pane';
            pane.innerHTML = `<div class="card"><div id="shopCartContainer"></div></div>`;
            marketPane.appendChild(pane);
        }
        this.cartTab = subTabs ? subTabs.querySelector('.sub-tab-btn[data-sub="market-cart"]') : null;
        this.cartContainer = document.getElementById('shopCartContainer');
    }

    openCartTab() {
        const marketPane = document.getElementById('tab-market');
        if (!marketPane) return;
        marketPane.querySelectorAll('.sub-tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.sub === 'market-cart');
        });
        marketPane.querySelectorAll('.sub-pane').forEach(pane => {
            pane.classList.toggle('active', pane.id === 'market-cart');
        });
        this.renderCartPanel();
    }

    getCharacter() {
        let char = loadCharacter();
        if (!char) {
            char = { money: 1000, gear: { weapons: [], armor: { body: '', head: '' }, items: [] }, cyberware: [] };
            saveCharacter(char);
        }
        if (char.money === undefined || isNaN(char.money)) char.money = 1000;
        char.money = Number(char.money);
        return char;
    }

    saveCharacter(char) {
        saveCharacter(char);
        if (window.inventoryUI) window.inventoryUI.render();
        // Оповещаем карточку, быстрые статы, калькулятор боя и остальные модули.
        window.dispatchEvent(new Event('characterUpdated'));
    }

    // [SHOP 5.3] Категория цены — по правилам CP:R (упрощённо, 3 уровня)
    getPriceCategory(cost) {
        const num = Number(cost) || 0;
        if (num <= 20)  return { key: 'everyday',  label: 'Повседневно', className: 'cat-everyday' };
        if (num <= 100) return { key: 'premium',   label: 'Премиум',     className: 'cat-premium' };
        return                { key: 'expensive', label: 'Дорого',      className: 'cat-expensive' };
    }

    getFilteredItems() {
        const category = this.categories.find(c => c.id === this.activeCategory);
        if (!category) return [];
        const term = String(this.searchTerm || '').trim().toLowerCase();
        if (!term) return category.items;
        return category.items.filter(item =>
            String(item.name || '').toLowerCase().includes(term) ||
            String(item.description || '').toLowerCase().includes(term) ||
            String(item.effect || '').toLowerCase().includes(term) ||
            String(item.type || '').toLowerCase().includes(term) ||
            String(item.notes || '').toLowerCase().includes(term)
        );
    }

    updateResultCount() {
        const el = document.getElementById('shopResultCount');
        if (!el) return;
        const category = this.categories.find(c => c.id === this.activeCategory);
        el.textContent = `${this.getFilteredItems().length} из ${category ? category.items.length : 0}`;
    }

    render() {
        const char = this.getCharacter();
        const category = this.categories.find(c => c.id === this.activeCategory);
        const html = `
            <div class="shop-container">
                <div class="shop-header">
                    <div class="shop-heading">
                        <span class="shop-eyebrow">${icon('mapPin', { size: 12, className: 'icon' })} Рынок Найт-Сити</span>
                        <h3>${icon('briefcase', { size: 24, className: 'icon' })} Магазин</h3>
                    </div>
                    <div class="shop-money">
                        <span class="shop-money-label">${icon('coin', { size: 13, className: 'icon' })} Баланс</span>
                        <strong>${fmtMoney(char.money)} <small>eb</small></strong>
                    </div>
                </div>
                <div class="shop-meta-row">
                    <div class="shop-fixer-hint">
                        <span class="sfh-dot" aria-hidden="true"></span>
                        Без фиксера: до «Премиум» (100 eb)
                    </div>
                    <span class="shop-rule-note">Покупка сразу · продажа в инвентаре за 50%</span>
                </div>
                <div class="shop-toolbar">
                    <div class="shop-tabs" role="tablist" aria-label="Категории магазина">
                        ${this.categories.map(cat => {
                            const active = this.activeCategory === cat.id;
                            return `<button type="button" role="tab" class="shop-tab${active ? ' active' : ''}" aria-selected="${active}" data-category="${cat.id}">
                                ${icon(cat.icon, { size: 14, className: 'icon' })}<span>${esc(cat.name)}</span>
                            </button>`;
                        }).join('')}
                    </div>
                    <label class="shop-search">
                        <span class="shop-search-icon" aria-hidden="true">${icon('search', { size: 15, className: 'icon' })}</span>
                        <span class="sr-only">Поиск по магазину</span>
                        <input type="search" id="shopSearchInput" value="${esc(this.searchTerm)}" placeholder="Поиск по названию, описанию, эффекту…" autocomplete="off">
                    </label>
                </div>
                <div class="shop-results-bar">
                    <span class="shop-results-cat">${category ? `${icon(category.icon, { size: 13, className: 'icon' })} ${esc(category.name)}` : '—'}</span>
                    <span class="shop-results-count" id="shopResultCount">${this.getFilteredItems().length} из ${category ? category.items.length : 0}</span>
                </div>
                ${this.activeCategory === 'cyberware' ? renderHumanityTherapyPanel(char) : ''}
                <div class="shop-items" id="shopItemsGrid">
                    ${this.renderItems()}
                </div>
            </div>
        `;
        this.container.innerHTML = html;
        this.attachEvents();
        this.renderCartPanel();
    }

    isGroupedCategory() {
        return Boolean(SHOP_GROUP_FIELDS[this.activeCategory]);
    }

    getGroupMeta(groupName) {
        const label = SHOP_GROUP_LABELS[groupName] || groupName;
        return { label, ...(SHOP_GROUP_META[label] || { icon: 'folder', hint: '' }) };
    }

    getGroupedItems(items) {
        const field = SHOP_GROUP_FIELDS[this.activeCategory];
        const order = this.activeCategory === 'weapons'
            ? WEAPONS_GROUP_ORDER
            : this.activeCategory === 'cyberware'
                ? CYBERWARE_GROUP_ORDER
                : this.activeCategory === 'netrunning' ? NETRUNNING_GROUP_ORDER : GEAR_GROUP_ORDER;
        const map = new Map();
        for (const item of items) {
            const raw = this.activeCategory === 'weapons'
                ? (Object.prototype.hasOwnProperty.call(item, 'skill') ? 'Огнестрельное' : 'Холодное')
                : (item[field] || 'Разное');
            if (!map.has(raw)) map.set(raw, []);
            map.get(raw).push(item);
        }
        const names = [
            ...order.filter(name => map.has(name)),
            ...[...map.keys()].filter(name => !order.includes(name))
        ];
        return names.map(raw => {
            const meta = this.getGroupMeta(raw);
            return { raw, label: meta.label, icon: meta.icon, hint: meta.hint, items: map.get(raw) };
        });
    }

    renderItems() {
        const category = this.categories.find(c => c.id === this.activeCategory);
        if (!category) return '<div class="shop-empty">Выберите категорию</div>';
        const items = this.getFilteredItems();
        if (!items.length) {
            return `<div class="shop-empty">${icon('search', { size: 22, className: 'icon' })}<strong>Ничего не найдено</strong><span>Измените запрос или выберите другую категорию.</span></div>`;
        }
        if (this.isGroupedCategory()) {
            const searching = Boolean(String(this.searchTerm || '').trim());
            const groups = this.getGroupedItems(items);
            return `<div class="shop-groups">${groups.map(group => {
                const key = `${category.id}|${group.raw}`;
                const isOpen = searching || this.groupOpen[key] !== false;
                const groupContext = { label: group.label, icon: group.icon };
                return `
                    <details class="shop-group" data-group="${esc(group.raw)}"${isOpen ? ' open' : ''}>
                        <summary class="shop-group-head">
                            <span class="shop-group-icon">${icon(group.icon, { size: 16, className: 'icon' })}</span>
                            <span class="shop-group-title">
                                <strong>${esc(group.label)}</strong>
                                ${group.hint ? `<em>${esc(group.hint)}</em>` : ''}
                            </span>
                            <span class="shop-group-count">${group.items.length} поз.</span>
                            <span class="shop-group-chevron">${icon('chevronRight', { size: 15, className: 'icon' })}</span>
                        </summary>
                        <div class="shop-items-grid shop-group-grid">
                            ${group.items.map(item => this.renderItemCard(item, category, groupContext)).join('')}
                        </div>
                    </details>`;
            }).join('')}</div>`;
        }
        return `<div class="shop-items-grid">${items.map(item => this.renderItemCard(item, category)).join('')}</div>`;
    }

    renderItemCard(item, category, group = null) {
        const categoryId = category.id;
        let detailsHtml = '';
        let priceValue = item.cost;
        let requirementsHtml = '';
        let requirementsLocked = false;
        let missingRequirements = [];
        // Приводим цену к числу
        if (typeof priceValue === 'string') {
            const match = priceValue.match(/\d+/);
            priceValue = match ? parseInt(match[0]) : 0;
        }
        if (categoryId === 'weapons') {
            const isRanged = item.hasOwnProperty('skill');
            if (isRanged) {
                detailsHtml = `<div class="item-details">${esc(item.skill)} • ${esc(item.dmg)} • СКОР ${esc(item.rof)} • Маг. ${esc(item.mag)}</div>`;
            } else {
                detailsHtml = `<div class="item-details">${esc(item.type)} • ${esc(item.dmg)} • СКОР ${esc(item.rof)}</div>`;
            }
        } else if (categoryId === 'armor') {
            detailsHtml = `<div class="item-details">ОС ${esc(item.sp ?? '—')} • Штраф ${esc(item.penalty ?? 0)}</div>`;
            if (item.notes) detailsHtml += `<div class="item-desc">${esc(item.notes)}</div>`;
        } else if (categoryId === 'cyberware') {
            detailsHtml = `<div class="item-details">${esc(item.type)} • ПЧ ${esc(item.humanity)} • Установка: ${esc(item.install)}</div>`;
            if (item.effect) detailsHtml += `<div class="item-desc">${esc(item.effect.substring(0, 80))}${item.effect.length > 80 ? '…' : ''}</div>`;
            const reqs = getRequirements(item.name);
            if (reqs.length) {
                const installed = this.getCharacter().cyberware || [];
                missingRequirements = getMissingRequirements(item.name, installed);
                requirementsLocked = missingRequirements.length > 0;
                requirementsHtml = `<div class="item-req${requirementsLocked ? ' is-missing' : ' is-met'}">
                    ${icon(requirementsLocked ? 'lock' : 'check', { size: 12, className: 'icon' })}
                    ${requirementsLocked
                        ? `Сначала установите: ${esc(missingRequirements.join(', '))}`
                        : `Требует: ${esc(reqs.join(', '))}`}
                </div>`;
            }
        } else if (categoryId === 'gear') {
            if (item.description) detailsHtml = `<div class="item-desc">${esc(item.description.substring(0, 80))}${item.description.length > 80 ? '…' : ''}</div>`;
            if (item.effect) detailsHtml += `<div class="item-desc">${esc(item.effect)}</div>`;
        } else if (categoryId === 'ammo') {
            detailsHtml = `<div class="item-details">${esc(item.effect || '')}</div>`;
            // Патроны продаются по 10 шт., гранаты — поштучно.
            detailsHtml += `<div class="item-desc">${fmtMoney(priceValue)} eb ${this.isAmmoPack10(item) ? 'за 10 шт.' : 'за шт.'}</div>`;
        } else if (categoryId === 'attachments') {
            detailsHtml = `<div class="item-details">${esc(item.effect)}</div>`;
        } else if (categoryId === 'netrunning') {
            if (findCyberdeckRecord(item.id || item.name)) {
                detailsHtml = `<div class="item-details">${esc(item.slots)} слотов под программы · кибердека</div>`;
                if (item.effect) detailsHtml += `<div class="item-desc">${esc(item.effect)}</div>`;
            } else {
                const parts = [String(item.type || 'программа')];
                if (item.atk) parts.push(`АТК ${item.atk}`);
                if (item.def) parts.push(`ЗАЩ ${item.def}`);
                if (item.hp) parts.push(`ЦЕЛ ${item.hp}`);
                if (item.damage && item.damage !== '0') parts.push(`УРОН ${item.damage}`);
                const slotCost = String(item.type || '').toLowerCase().includes('лёд') ? 2 : 1;
                parts.push(`${slotCost} слот${slotCost > 1 ? 'а' : ''}`);
                detailsHtml = `<div class="item-details">${esc(parts.join(' • '))}</div>`;
                if (item.effect) detailsHtml += `<div class="item-desc">${esc(item.effect.substring(0, 110))}${item.effect.length > 110 ? '…' : ''}</div>`;
            }
        }
        let owned = false;
        if (categoryId === 'netrunning') {
            const char = this.getCharacter();
            migrateNetrunningState(char);
            owned = findCyberdeckRecord(item.id || item.name)
                ? ownsDeck(char, item.id || item.name)
                : ownsProgram(char, item.name);
        }
        const priceCat = this.getPriceCategory(priceValue);
        const needsFixer = priceValue > 100;
        const ammoUnit = categoryId === 'ammo' ? (this.isAmmoPack10(item) ? 'pack10' : 'piece') : null;
        const payloadObj = { name: item.name, cost: priceValue, type: categoryId, ...(ammoUnit ? { ammoUnit } : {}) };
        const payload = esc(JSON.stringify(payloadObj));
        const headLabel = group ? group.label : category.name;
        const headIcon = group ? group.icon : category.icon;
        const lockedTitle = requirementsLocked ? ` title="Сначала установите: ${esc(missingRequirements.join(', '))}"` : '';
        const buyControls = this.renderCardBuyControls(item, payload, owned, requirementsLocked, categoryId, ammoUnit);
        const inCart = Boolean(this.getCartEntry(`${categoryId}::${item.name}`));
        const toggleDisabled = owned || requirementsLocked;
        const toggleTitle = owned ? 'Куплено' : requirementsLocked ? 'Заблокировано' : inCart ? 'В корзине' : 'Добавить в корзину';
        return `
            <article class="shop-item-card${requirementsLocked ? ' is-locked' : ''}${owned ? ' is-owned' : ''}${inCart ? ' is-selected' : ''}" data-price="${priceCat.key}" data-item="${payload}"${lockedTitle}>
                <div class="shop-card-head">
                    <label class="shop-card-check${toggleDisabled ? ' is-disabled' : ''}" title="${toggleTitle}">
                        <input type="checkbox" class="cart-toggle" data-item="${payload}"${inCart ? ' checked' : ''}${toggleDisabled ? ' disabled' : ''} aria-label="Добавить в корзину: ${esc(item.name)}">
                    </label>
                    <span class="shop-card-cat">${icon(headIcon, { size: 12, className: 'icon' })} ${esc(headLabel)}</span>
                    <span class="item-price">${fmtMoney(priceValue)} <small>eb</small></span>
                </div>
                <h4 class="item-name">${esc(item.name)}</h4>
                <div class="item-price-row">
                    <span class="item-category ${priceCat.className}">${priceCat.label}</span>
                    ${owned ? `<span class="item-owned-badge">${icon('check', { size: 12, className: 'icon' })} Куплено</span>` : ''}
                    ${needsFixer && !owned ? `<span class="item-fixer" title="Без фиксера недоступно">${icon('user', { size: 12, className: 'icon' })} нужен фиксер</span>` : ''}
                </div>
                <div class="item-body">${detailsHtml || '<div class="item-details">Без описания</div>'}${requirementsHtml}</div>
                ${buyControls}
            </article>
        `;
    }

    attachEvents() {
        document.querySelectorAll('.shop-tab').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.activeCategory = btn.dataset.category;
                this.render();
            });
        });
        const searchInput = document.getElementById('shopSearchInput');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchTerm = e.target.value;
                const grid = document.getElementById('shopItemsGrid');
                if (grid) grid.innerHTML = this.renderItems();
                this.updateResultCount();
                this.attachItemEvents();
            });
        }
        attachTherapyPanel(this.container);
        this.attachItemEvents();
        this.attachQtyEvents(this.container);
    }

    attachItemEvents() {
        this.container.querySelectorAll('.cart-toggle').forEach(cb => {
            cb.addEventListener('change', () => {
                const itemData = JSON.parse(cb.dataset.item);
                const card = cb.closest('.shop-item-card');
                const input = card ? card.querySelector('.shop-buy-row .shop-qty-input') : null;
                if (cb.checked) {
                    this.addToCart(itemData, input ? input.value : 1);
                } else {
                    this.removeFromCart(`${itemData.type}::${itemData.name}`);
                }
            });
        });
    }

    removeFromCart(key) {
        this.cart = this.cart.filter(entry => entry.key !== key);
        this.render();
    }

    isQtyEditable(item) {
        // Броня ограничена слотами, импланты и нетраннинг покупаются по одному.
        return !['cyberware', 'netrunning', 'armor'].includes(item.type);
    }

    isAmmoPack10(item) {
        // В каталоге патроны указаны ценой за 10 шт., гранаты — за гранату.
        return !/за\s*гранату/i.test(String(item.cost || ''));
    }

    getAmmoUnit(item) {
        if (item.ammoUnit) return item.ammoUnit;
        if (item.type === 'ammo') return this.isAmmoPack10(item) ? 'pack10' : 'piece';
        return null;
    }

    getEntryTotal(entry) {
        const cost = Number(entry.cost) || 0;
        // Патроны: цена в каталоге за 10 шт. Гранаты и прочее — за штуку.
        if (entry.type === 'ammo' && entry.ammoUnit === 'pack10') return Math.ceil((cost / 10) * entry.qty);
        return cost * entry.qty;
    }

    getCartTotal() {
        return this.cart.reduce((sum, entry) => sum + this.getEntryTotal(entry), 0);
    }

    getCartEntry(key) {
        return this.cart.find(entry => entry.key === key) || null;
    }

    renderCardBuyControls(item, payload, owned, requirementsLocked, categoryId, ammoUnit) {
        const key = `${categoryId}::${item.name}`;
        const entry = this.getCartEntry(key);
        const disabled = owned || requirementsLocked;
        const qtyEditable = !disabled && this.isQtyEditable({ type: categoryId });
        const isPack10 = categoryId === 'ammo' && ammoUnit === 'pack10';
        const defaultQty = isPack10 ? 10 : 1;
        const step = isPack10 ? 10 : 1;
        const currentQty = entry ? entry.qty : defaultQty;
        if (!qtyEditable) return '';
        return `
            <div class="shop-buy-row">
                <div class="shop-qty" data-qty-widget>
                    <button type="button" class="shop-qty-btn" data-qty-step="-${step}" aria-label="Меньше">−</button>
                    <input type="number" class="shop-qty-input" value="${currentQty}" min="${step}" step="${step}" aria-label="Количество" inputmode="numeric">
                    <button type="button" class="shop-qty-btn" data-qty-step="${step}" aria-label="Больше">+</button>
                </div>
            </div>`;
    }

    renderCartPanel() {
        if (!this.cartContainer) return;
        const count = this.cart.length;
        const badge = document.getElementById('marketCartTabCount');
        if (badge) {
            badge.textContent = count ? String(count) : '';
            badge.classList.toggle('is-empty', !count);
        }
        if (this.cartTab) this.cartTab.classList.toggle('has-items', count > 0);
        if (!count) {
            this.cartContainer.innerHTML = `
                <div class="shop-cart-empty">
                    ${icon('briefcase', { size: 26, className: 'icon' })}
                    <strong>Корзина пуста</strong>
                    <span>Отметьте товары галочкой в «Магазине» — они появятся здесь, и вы сможете купить всё одним разом.</span>
                    <button type="button" class="buy-btn shop-cart-go-shop" id="shopCartGoShop">${icon('dollar', { size: 14, className: 'icon' })} В Магазин</button>
                </div>`;
        } else {
            this.cartContainer.innerHTML = this.renderCart();
        }
        this.attachQtyEvents(this.cartContainer);
        this.attachCartEvents();
    }

    renderCart() {
        if (!this.cart.length) return '';
        const char = this.getCharacter();
        const total = this.getCartTotal();
        const money = Number(char.money) || 0;
        const rows = this.cart.map(entry => {
            const editable = !['cyberware', 'netrunning', 'armor'].includes(entry.type);
            const isPack10 = entry.type === 'ammo' && entry.ammoUnit === 'pack10';
            const step = isPack10 ? 10 : 1;
            const unit = isPack10 ? 'за 10 шт.' : 'за шт.';
            const line = this.getEntryTotal(entry);
            const qtyControl = editable ? `
                <div class="shop-qty shop-qty--cart" data-qty-widget>
                    <button type="button" class="shop-qty-btn" data-cart-step="-${step}" aria-label="Меньше">−</button>
                    <input type="number" class="shop-qty-input" value="${entry.qty}" min="${step}" step="${step}" aria-label="Количество" inputmode="numeric">
                    <button type="button" class="shop-qty-btn" data-cart-step="${step}" aria-label="Больше">+</button>
                </div>` : `<span class="shop-cart-qty">×${entry.qty}</span>`;
            const meta = entry.type === 'ammo'
                ? `${fmtMoney(entry.cost)} eb ${unit} · ${entry.qty} шт.`
                : `${fmtMoney(entry.cost)} eb ${unit}`;
            return `
                <div class="shop-cart-row" data-cart-key="${esc(entry.key)}">
                    <div class="shop-cart-info">
                        <strong>${esc(entry.name)}</strong>
                        <span>${meta}</span>
                    </div>
                    ${qtyControl}
                    <span class="shop-cart-line">${fmtMoney(line)} eb</span>
                    <button type="button" class="shop-cart-remove" data-cart-remove="${esc(entry.key)}" title="Убрать из корзины" aria-label="Убрать ${esc(entry.name)}">×</button>
                </div>`;
        }).join('');
        const enough = money >= total;
        return `
            <section class="shop-cart" id="shopCart" aria-label="Корзина">
                <div class="shop-cart-head">
                    <h4>${icon('briefcase', { size: 16, className: 'icon' })} Корзина <span class="shop-cart-count">${this.cart.length} поз.</span></h4>
                    <button type="button" class="shop-cart-clear" id="shopCartClear">Очистить</button>
                </div>
                <div class="shop-cart-rows">${rows}</div>
                <div class="shop-cart-foot">
                    <div class="shop-cart-total">
                        <span>Итого</span>
                        <strong>${fmtMoney(total)} eb</strong>
                        ${enough ? '' : `<em class="shop-cart-short">Не хватает ${fmtMoney(total - money)} eb</em>`}
                    </div>
                    <button type="button" class="buy-btn shop-cart-checkout" id="shopCartCheckout"${enough ? '' : ' disabled aria-disabled="true"'}>${icon('check', { size: 14, className: 'icon' })} Купить всё (${fmtMoney(total)} eb)</button>
                </div>
            </section>`;
    }

    attachQtyEvents(root = this.container) {
        if (!root) return;
        root.querySelectorAll('.shop-qty').forEach(widget => {
            const input = widget.querySelector('.shop-qty-input');
            if (!input) return;
            const stepVal = Math.max(1, parseInt(input.getAttribute('step') || '1', 10) || 1);
            const normalize = (raw) => {
                let value = parseInt(raw, 10);
                if (isNaN(value) || value < stepVal) value = stepVal;
                if (stepVal > 1) value = Math.ceil(value / stepVal) * stepVal;
                return value;
            };
            const isCart = Boolean(widget.closest('.shop-cart'));
            const applyQty = () => {
                input.value = normalize(input.value);
                if (isCart) {
                    const key = widget.closest('.shop-cart-row')?.dataset.cartKey;
                    if (key) this.setCartQty(key, input.value);
                    return;
                }
                // Если товар отмечен галочкой, изменение количества сразу обновляет корзину.
                const card = widget.closest('.shop-item-card');
                const toggle = card?.querySelector('.cart-toggle');
                if (toggle?.checked && !toggle.disabled) {
                    const item = JSON.parse(toggle.dataset.item);
                    this.setCartQty(`${item.type}::${item.name}`, input.value);
                }
            };
            widget.querySelectorAll('.shop-qty-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const delta = parseInt(btn.dataset.qtyStep ?? btn.dataset.cartStep ?? '0', 10) || 0;
                    input.value = normalize((parseInt(input.value, 10) || 0) + delta);
                    applyQty();
                });
            });
            input.addEventListener('change', applyQty);
        });
    }

    attachCartEvents() {
        if (!this.cartContainer) return;
        const goShopBtn = document.getElementById('shopCartGoShop');
        if (goShopBtn) {
            goShopBtn.addEventListener('click', () => {
                document.querySelector('#tab-market .sub-tab-btn[data-sub="market-shop"]')?.click();
            });
        }
        const clearBtn = document.getElementById('shopCartClear');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                this.cart = [];
                this.render();
            });
        }
        this.cartContainer.querySelectorAll('[data-cart-remove]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.cart = this.cart.filter(entry => entry.key !== btn.dataset.cartRemove);
                this.render();
            });
        });
        const checkoutBtn = document.getElementById('shopCartCheckout');
        if (checkoutBtn) checkoutBtn.addEventListener('click', () => this.checkoutCart());
    }

    setCartQty(key, rawQty) {
        const entry = this.getCartEntry(key);
        if (!entry) return;
        const step = entry.type === 'ammo' && entry.ammoUnit === 'pack10' ? 10 : 1;
        let qty = parseInt(rawQty, 10);
        if (isNaN(qty) || qty < step) qty = step;
        if (step > 1) qty = Math.ceil(qty / step) * step;
        entry.qty = qty;
        this.render();
    }

    addToCart(item, rawQty) {
        const cost = Number(item.cost);
        if (isNaN(cost)) {
            dialogAlert('Неверная цена товара.', { title: 'Ошибка', kind: 'error' });
            this.render();
            return;
        }
        const qtyEditable = this.isQtyEditable(item);
        const ammoUnit = this.getAmmoUnit(item);
        const isPack10 = item.type === 'ammo' && ammoUnit === 'pack10';
        let qty = qtyEditable ? parseInt(rawQty, 10) : 1;
        if (isNaN(qty) || qty <= 0) {
            if (qtyEditable) {
                dialogAlert('Некорректное количество. Введите целое число больше нуля.', { title: 'Ошибка', kind: 'error' });
                this.render();
                return;
            }
            qty = 1;
        }
        if (isPack10 && qty % 10 !== 0) {
            // Патроны продаются пачками по 10 шт. — округляем вверх до пачки.
            qty = Math.ceil(qty / 10) * 10;
        }
        const char = this.getCharacter();
        if (item.type === 'netrunning') {
            migrateNetrunningState(char);
            const deck = findCyberdeckRecord(item.name);
            const owned = deck ? ownsDeck(char, deck.id) : ownsProgram(char, item.name);
            if (owned) {
                dialogAlert(`${deck ? 'Кибердека' : 'Программа'} «${item.name}» уже куплена.`, { title: 'Уже куплено', kind: 'warning' });
                this.render();
                return;
            }
        }
        if (item.type === 'cyberware') {
            const installed = Array.isArray(char.cyberware) ? char.cyberware : [];
            if (installed.includes(item.name) || this.cart.some(e => e.type === 'cyberware' && e.name === item.name)) {
                dialogAlert(`Имплант «${item.name}» уже установлен.`, { title: 'Уже установлен', kind: 'warning' });
                this.render();
                return;
            }
        }
        const key = `${item.type}::${item.name}`;
        const existing = this.getCartEntry(key);
        if (existing) {
            if (qtyEditable) existing.qty = qty;
            else return;
        } else {
            this.cart.push({ key, name: item.name, type: item.type, cost, qty, ammoUnit });
        }
        this.render();
    }

    async checkoutCart() {
        if (!this.cart.length) return;
        const char = this.getCharacter();
        const total = this.getCartTotal();
        const money = Number(char.money) || 0;
        if (money < total) {
            await dialogAlert(`Недостаточно средств! Нужно ${total} eb, у вас ${char.money} eb.`, { title: 'Не хватает денег', kind: 'error' });
            return;
        }

        // Проверяем импланты с учётом того, что они устанавливаются по очереди из корзины.
        const installed = Array.isArray(char.cyberware) ? [...char.cyberware] : [];
        for (const entry of this.cart.filter(e => e.type === 'cyberware')) {
            if (installed.includes(entry.name)) {
                await dialogAlert(`Имплант «${entry.name}» уже установлен.`, { title: 'Уже установлен', kind: 'warning' });
                return;
            }
            if (!getImplantRecord(entry.name)) {
                await dialogAlert(`Имплант «${entry.name}» не найден в справочнике.`, { title: 'Ошибка', kind: 'error' });
                return;
            }
            const missing = getMissingRequirements(entry.name, installed);
            if (missing.length) {
                await dialogAlert(`Для установки «${entry.name}» сначала установите: ${missing.join(', ')}.`, { title: 'Не выполнены требования', kind: 'warning' });
                return;
            }
            installed.push(entry.name);
        }

        // Слоты брони: тело и голова.
        const armorEntries = this.cart.filter(e => e.type === 'armor');
        if (armorEntries.length) {
            const armor = char.gear?.armor || { body: '', head: '' };
            const freeSlots = (!armor.body ? 1 : 0) + (!armor.head ? 1 : 0);
            const totalArmor = armorEntries.reduce((sum, e) => sum + e.qty, 0);
            if (totalArmor > freeSlots) {
                await dialogAlert(
                    freeSlots === 0
                        ? 'У вас уже есть броня на тело и голову. Сначала продайте старую.'
                        : `Свободно слотов брони: ${freeSlots}. Уберите лишнюю броню из корзины.`,
                    { title: 'Слоты брони заняты', kind: 'warning' }
                );
                return;
            }
        }

        // Нетраннинг: нельзя купить то, что уже есть, и неизвестные записи.
        migrateNetrunningState(char);
        for (const entry of this.cart.filter(e => e.type === 'netrunning')) {
            const deck = findCyberdeckRecord(entry.name);
            if (!deck && !findProgramRecord(entry.name)) {
                await dialogAlert(`«${entry.name}» не найдено в справочнике нетраннинга.`, { title: 'Ошибка', kind: 'error' });
                return;
            }
            const owned = deck ? ownsDeck(char, deck.id) : ownsProgram(char, entry.name);
            if (owned) {
                await dialogAlert(`${deck ? 'Кибердека' : 'Программа'} «${entry.name}» уже куплена.`, { title: 'Уже куплено', kind: 'warning' });
                return;
            }
        }

        const lines = this.cart.map(entry => {
            const line = this.getEntryTotal(entry);
            const suffix = entry.type === 'ammo' ? ` (${entry.qty} шт.)` : (entry.qty > 1 ? ` ×${entry.qty}` : '');
            return `• ${entry.name}${suffix} — ${fmtMoney(line)} eb`;
        });
        const cyberLines = this.cart
            .filter(e => e.type === 'cyberware')
            .map(e => `  ${e.name}: −${getImplantHumanityLoss(e.name)} ПЧ, макс. ЧЕЛ −${getImplantMaxPenalty(e.name)}`);
        const message = [
            `Купить позиции из корзины на ${fmtMoney(total)} eb?`,
            '',
            ...lines,
            ...(cyberLines.length ? ['', 'Импланты будут установлены сразу:', ...cyberLines] : []),
            '',
            `Баланс: ${fmtMoney(money)} → ${fmtMoney(money - total)} eb`
        ].join('\n');
        const ok = await dialogConfirm(message, {
            title: 'Покупка из корзины',
            kind: 'question',
            confirmText: `Купить (${fmtMoney(total)} eb)`,
            cancelText: 'Отмена'
        });
        if (!ok) return;

        char.money = money - total;
        const results = [];
        for (const entry of this.cart) {
            const qty = entry.qty;
            if (entry.type === 'weapons') {
                if (!char.gear) char.gear = {};
                if (!char.gear.weapons) char.gear.weapons = [];
                for (let i = 0; i < qty; i++) char.gear.weapons.push(entry.name);
            } else if (entry.type === 'gear') {
                if (!char.gear) char.gear = {};
                if (!char.gear.items) char.gear.items = [];
                for (let i = 0; i < qty; i++) char.gear.items.push(entry.name);
            } else if (entry.type === 'attachments') {
                if (!char.attachments) char.attachments = [];
                for (let i = 0; i < qty; i++) char.attachments.push(entry.name);
            } else if (entry.type === 'armor') {
                if (!char.gear) char.gear = {};
                if (!char.gear.armor) char.gear.armor = { body: '', head: '' };
                for (let i = 0; i < qty; i++) {
                    if (!char.gear.armor.body) char.gear.armor.body = entry.name;
                    else if (!char.gear.armor.head) char.gear.armor.head = entry.name;
                }
            } else if (entry.type === 'ammo') {
                if (!char.ammo) char.ammo = [];
                const baseName = entry.name;
                const existingIndex = char.ammo.findIndex(item =>
                    String(item).replace(/\s*x\d+$/i, '').trim() === baseName
                );
                if (existingIndex !== -1) {
                    const oldMatch = String(char.ammo[existingIndex]).match(/x(\d+)$/i);
                    const oldQty = oldMatch ? parseInt(oldMatch[1], 10) : 0;
                    char.ammo[existingIndex] = `${baseName} x${oldQty + qty}`;
                } else {
                    char.ammo.push(`${baseName} x${qty}`);
                }
            } else if (entry.type === 'cyberware') {
                if (!Array.isArray(char.cyberware)) char.cyberware = [];
                const installedInfo = installCyberware(char, entry.name);
                results.push(`«${entry.name}» установлен (−${installedInfo.loss} ПЧ)`);
            } else if (entry.type === 'netrunning') {
                const deck = findCyberdeckRecord(entry.name);
                const result = deck ? addOwnedDeck(char, deck.id) : addOwnedProgram(char, entry.name);
                if (result && result.ok) {
                    results.push(deck
                        ? `Кибердека «${deck.name}» куплена и назначена активной`
                        : `Программа «${entry.name}» куплена`);
                }
            }
        }
        this.saveCharacter(char);
        this.cart = [];
        this.render();
        await dialogAlert([
            `Покупка совершена. Списано: ${fmtMoney(total)} eb.`,
            ...(results.length ? ['', ...results.map(r => `• ${r}`)] : []),
            '',
            `Осталось: ${fmtMoney(char.money)} eb`
        ].join('\n'), { title: 'Покупка совершена', kind: 'success' });
    }

}

const normText = (value) => String(value ?? '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

function parseAmmoStack(name) {
    const raw = String(name ?? '').trim();
    const match = raw.match(/^(.*?)\s*x\s*(\d+)\s*$/i);
    if (!match) return { base: raw, qty: 1 };
    return { base: match[1].trim(), qty: Math.max(1, parseInt(match[2], 10) || 1) };
}

export class InventoryUI {
    constructor() {
        this.container = document.getElementById('inventoryContainer');
        if (!this.container) return;
        this.activeFilter = 'all';
        this.searchTerm = '';
        this.render();
    }

    getCharacter() {
        let char = loadCharacter();
        if (!char) {
            char = { money: 1000, gear: { weapons: [], armor: { body: '', head: '' }, items: [] }, cyberware: [] };
            saveCharacter(char);
        }
        if (char.money === undefined || isNaN(char.money)) char.money = 1000;
        char.money = Number(char.money);
        return char;
    }

    // ─── Поиск по справочникам ────────────────────────────────
    getSourceList(type) {
        switch (type) {
            case 'weapon': return [...rangedWeapons, ...meleeWeapons];
            case 'armor':
            case 'armorBody':
            case 'armorHead': return armors;
            case 'cyberware': return detailedCyberware;
            case 'item': return gearItems;
            case 'ammo': return ammoTypes;
            case 'attachment': return weaponAttachments;
            case 'cyberdeck': return netDecks;
            case 'netprogram': return netPrograms;
            default: return [];
        }
    }

    findRecord(type, name) {
        const list = this.getSourceList(type);
        if (!list.length) return null;
        const lookup = type === 'ammo' ? parseAmmoStack(name).base : String(name ?? '');
        const exact = list.find(i => i.name === lookup);
        if (exact) return exact;
        const norm = normText(lookup);
        return list.find(i => normText(i.name) === norm) || null;
    }

    guessType(name) {
        const lookup = parseAmmoStack(name).base;
        const norm = normText(lookup);
        for (const type of ['weapon', 'armor', 'cyberware', 'item', 'ammo', 'attachment']) {
            if (this.getSourceList(type).some(i => i.name === lookup)) return type;
        }
        for (const type of ['weapon', 'armor', 'cyberware', 'item', 'ammo', 'attachment']) {
            if (this.getSourceList(type).some(i => normText(i.name) === norm)) return type;
        }
        return null;
    }

    getAmmoStack(name) {
        const { base, qty } = parseAmmoStack(name);
        const rec = this.findRecord('ammo', name);
        let unitCost = 0;
        let perTen = true;
        if (rec) {
            const raw = String(rec.cost ?? '');
            const numMatch = raw.match(/\d+/);
            const price = numMatch ? parseInt(numMatch[0], 10) : 0;
            perTen = !/за\s+гранату/i.test(raw);
            unitCost = perTen ? price / 10 : price;
        }
        const totalCost = Math.ceil(unitCost * qty);
        return {
            base: rec?.name || base,
            rawName: String(name ?? ''),
            qty,
            perTen,
            unitCost,
            totalCost,
            sellPrice: Math.floor(totalCost * 0.5)
        };
    }

    // Полная стоимость позиции (для патронов — всей стопки), без учёта 50%.
    getItemCost(name, type = null) {
        if (type === 'ammo') return this.getAmmoStack(name).totalCost;
        const resolvedType = type || this.guessType(name);
        const rec = resolvedType ? this.findRecord(resolvedType, name) : null;
        if (!rec) return 0;
        let cost = rec.cost;
        if (typeof cost === 'string') {
            const match = cost.match(/\d+/);
            cost = match ? parseInt(match[0], 10) : 0;
        }
        return Number(cost) || 0;
    }

    getSellPrice(type, name, qty = 1) {
        if (type === 'ammo') return this.getAmmoStack(name).sellPrice;
        return Math.floor(this.getItemCost(name, type) * 0.5) * Math.max(1, qty);
    }

    getStackListRef(char, type) {
        if (!char.gear) char.gear = { weapons: [], armor: { body: '', head: '' }, items: [] };
        if (!char.gear.armor) char.gear.armor = { body: '', head: '' };
        if (type === 'weapon') {
            if (!Array.isArray(char.gear.weapons)) char.gear.weapons = [];
            return char.gear.weapons;
        }
        if (type === 'item') {
            if (!Array.isArray(char.gear.items)) char.gear.items = [];
            return char.gear.items;
        }
        if (type === 'attachment') {
            if (!Array.isArray(char.attachments)) char.attachments = [];
            return char.attachments;
        }
        if (type === 'ammo') {
            if (!Array.isArray(char.ammo)) char.ammo = [];
            return char.ammo;
        }
        return null;
    }

    // ─── Сборка разделов и позиций ────────────────────────────
    buildStackEntries(list, type) {
        const map = new Map();
        (Array.isArray(list) ? list : []).forEach((rawName, idx) => {
            const name = String(rawName ?? '');
            let entry = map.get(name);
            if (!entry) {
                entry = { type, name, idx, indices: [], qty: 0 };
                map.set(name, entry);
            }
            entry.indices.push(idx);
            entry.qty += 1;
        });
        return [...map.values()].map(entry => this.enrichEntry(entry));
    }

    enrichEntry(entry) {
        const type = entry.type;
        const name = entry.name;
        const record = this.findRecord(type, name);
        const qty = Math.max(1, entry.qty || 1);
        const result = {
            ...entry,
            record,
            qty,
            indices: Array.isArray(entry.indices) && entry.indices.length ? entry.indices : [entry.idx]
        };
        let meta = '';
        let desc = '';
        let iconName = 'briefcase';
        let title = name;
        const extraSearch = [];

        if (type === 'weapon') {
            if (record) {
                const ranged = Object.prototype.hasOwnProperty.call(record, 'skill');
                iconName = ranged ? 'crosshair' : 'sword';
                meta = ranged
                    ? `${record.skill} · Урон ${record.dmg} · СКОР ${record.rof} · Маг. ${record.mag}`
                    : `${record.type} · Урон ${record.dmg} · СКОР ${record.rof} · Скрытность: ${record.conceal ?? '—'}`;
                desc = record.notes || '';
                extraSearch.push(record.skill, record.type, record.dmg);
            } else {
                meta = 'Позиция вне справочника';
            }
        } else if (type === 'armorBody' || type === 'armorHead') {
            iconName = 'shield';
            result.slotLabel = type === 'armorBody' ? 'Тело' : 'Голова';
            title = `${result.slotLabel}: ${name}`;
            if (record) {
                meta = `ОС ${record.sp ?? '—'} · Штраф ${record.penalty ?? 0}`;
                desc = record.notes || '';
                extraSearch.push(result.slotLabel, 'броня');
            } else {
                meta = `${result.slotLabel} · позиция вне справочника`;
            }
        } else if (type === 'cyberware') {
            const label = SHOP_GROUP_LABELS[record?.type] || record?.type || '';
            const groupMeta = SHOP_GROUP_META[label] || SHOP_GROUP_META['Внутренние'];
            iconName = groupMeta?.icon || 'cpu';
            const loss = getImplantHumanityLoss(name);
            const penalty = getImplantMaxPenalty(name);
            if (record) {
                meta = `${label || 'Имплант'} · −${loss} ЧЕЛ · макс −${penalty}${record.install ? ` · Установка: ${record.install}` : ''}`;
                desc = record.effect || '';
                extraSearch.push(record.type, record.effect, record.install);
            } else {
                meta = `−${loss} ЧЕЛ · макс −${penalty}`;
            }
        } else if (type === 'item') {
            iconName = 'briefcase';
            if (record) {
                meta = record.category ? `Снаряжение · ${record.category}` : 'Снаряжение';
                desc = record.effect || record.description || '';
                extraSearch.push(record.category, record.effect, record.description);
            } else {
                meta = 'Снаряжение · позиция вне справочника';
            }
        } else if (type === 'ammo') {
            iconName = 'target';
            const stack = this.getAmmoStack(name);
            result.qty = stack.qty;
            result.baseName = stack.base;
            result.ammoStack = stack;
            title = stack.base;
            if (record) {
                meta = `${stack.qty} шт. · ${record.effect || 'Боеприпас'}`;
                desc = stack.perTen
                    ? `${fmtMoney(Math.ceil(stack.unitCost * 10))} eb за 10 шт.`
                    : `${fmtMoney(Math.round(stack.unitCost))} eb за шт.`;
                extraSearch.push(record.effect, stack.base);
            } else {
                meta = `${stack.qty} шт. · позиция вне справочника`;
            }
        } else if (type === 'attachment') {
            iconName = 'wrench';
            meta = 'Приспособление для оружия';
            if (record) {
                desc = record.effect || '';
                extraSearch.push(record.effect);
            } else {
                meta = 'Приспособление · позиция вне справочника';
            }
        } else if (type === 'cyberdeck') {
            iconName = 'cpu';
            const slots = record?.slots || entry.slots || 7;
            const installed = Array.isArray(entry.programs) ? entry.programs : [];
            const usedSlots = installed.reduce((sum, p) => sum + ((String(p?.type || '').toLowerCase().includes('лёд') || String(p?.type || '').toLowerCase().includes('лед')) ? 2 : 1), 0);
            meta = `Кибердека · ${slots} слотов · занято ${usedSlots}/${slots}`;
            desc = installed.length
                ? `Установлено: ${installed.map(p => p.name || p).join(', ')}`
                : (record?.description || 'Слоты под программы');
            extraSearch.push(record?.description, 'нетраннер', 'дека', ...installed.map(p => p.name || p));
        } else if (type === 'netprogram') {
            const pType = String(record?.type || '').toLowerCase();
            iconName = pType.includes('лёд') || pType.includes('лед') ? 'skull'
                : pType.includes('атак') ? 'crosshair'
                : pType.includes('защит') ? 'shield'
                : pType.includes('усил') ? 'sparkles' : 'cpu';
            meta = `Программа · ${record?.type || 'нетраннинг'}`;
            desc = record?.effect || '';
            extraSearch.push(record?.type, record?.effect);
        }

        result.icon = iconName;
        result.title = title;
        result.meta = meta;
        result.desc = desc;
        result.searchText = normText([title, meta, desc, ...extraSearch.filter(Boolean)].join(' '));

        const unitSell = type === 'ammo'
            ? result.ammoStack.sellPrice
            : Math.floor(this.getItemCost(name, type) * 0.5);
        result.unitSell = unitSell;
        result.totalSell = type === 'ammo' ? unitSell : unitSell * qty;
        return result;
    }

    buildSections(char) {
        const gear = char.gear || {};
        const armor = gear.armor || {};
        const cyberware = Array.isArray(char.cyberware) ? char.cyberware : [];

        const armorEntries = [];
        if (armor.body) armorEntries.push(this.enrichEntry({ type: 'armorBody', name: armor.body, idx: 0, qty: 1 }));
        if (armor.head) armorEntries.push(this.enrichEntry({ type: 'armorHead', name: armor.head, idx: 0, qty: 1 }));

        const cyberEntries = cyberware.map((name, idx) => {
            const entry = this.enrichEntry({ type: 'cyberware', name, idx, qty: 1 });
            const dependents = getInstalledDependents(name, cyberware);
            entry.dependents = dependents;
            entry.locked = dependents.length > 0;
            if (dependents.length) entry.searchText = normText(`${entry.searchText} ${dependents.join(' ')}`);
            return entry;
        });

        const ammoEntries = (Array.isArray(char.ammo) ? char.ammo : []).map((name, idx) => {
            const stack = parseAmmoStack(name);
            return this.enrichEntry({ type: 'ammo', name, idx, qty: stack.qty });
        });

        migrateNetrunningState(char);
        const deckEntries = (Array.isArray(char.cyberdecks) ? char.cyberdecks : []).map((deck, idx) => this.enrichEntry({
            type: 'cyberdeck',
            name: deck?.name || 'Кибердека',
            idx,
            qty: 1,
            slots: deck?.slots,
            programs: Array.isArray(deck?.programs) ? deck.programs : []
        }));
        const programEntries = (Array.isArray(char.netPrograms) ? char.netPrograms : []).map((name, idx) => this.enrichEntry({
            type: 'netprogram',
            name,
            idx,
            qty: 1
        }));
        const netrunningEntries = [...deckEntries, ...programEntries];

        const sections = [
            { id: 'weapons', filter: 'weapons', title: 'Оружие', icon: 'pistol', entries: this.buildStackEntries(gear.weapons, 'weapon') },
            { id: 'armor', filter: 'armor', title: 'Броня', icon: 'shield', entries: armorEntries },
            { id: 'cyberware', filter: 'cyberware', title: 'Киберимпланты', icon: 'cpu', entries: cyberEntries },
            { id: 'gear', filter: 'gear', title: 'Снаряжение', icon: 'briefcase', entries: this.buildStackEntries(gear.items, 'item') },
            { id: 'ammo', filter: 'ammo', title: 'Боеприпасы', icon: 'target', entries: ammoEntries },
            { id: 'attachments', filter: 'attachments', title: 'Приспособления', icon: 'wrench', entries: this.buildStackEntries(char.attachments, 'attachment') }
        ];
        if (netrunningEntries.length) {
            sections.push({ id: 'netrunning', filter: 'netrunning', title: 'Нетраннинг', icon: 'cpu', entries: netrunningEntries });
        }
        return sections;
    }

    getVisibleSections(sections) {
        const term = normText(this.searchTerm);
        const filter = this.activeFilter;
        const visible = [];
        for (const section of sections) {
            if (filter !== 'all' && section.filter !== filter) continue;
            const entries = term ? section.entries.filter(e => e.searchText.includes(term)) : section.entries;
            if (!entries.length) continue;
            visible.push({ ...section, entries });
        }
        return visible;
    }

    // ─── Разметка ─────────────────────────────────────────────
    render() {
        const char = this.getCharacter();
        const sections = this.buildSections(char);
        const allEntries = sections.flatMap(s => s.entries);
        const totalPositions = allEntries.length;
        const totalUnits = allEntries.reduce((sum, e) => sum + (e.qty || 1), 0);
        const totalValue = allEntries.reduce((sum, e) => sum + (e.totalSell || 0), 0);
        const hasAny = totalPositions > 0;
        const visible = this.getVisibleSections(sections);
        const visibleCount = visible.reduce((sum, s) => sum + s.entries.length, 0);
        const filterDefs = [
            { id: 'all', label: 'Всё', icon: 'briefcase' },
            ...sections.map(s => ({ id: s.filter, label: s.title, icon: s.icon, count: s.entries.length }))
        ];

        const filtersHtml = filterDefs.map((filter, idx) => {
            const count = idx === 0 ? totalPositions : (filter.count || 0);
            const active = this.activeFilter === filter.id;
            return `
                <button type="button" class="inventory-filter${active ? ' active' : ''}" data-inv-filter="${filter.id}" aria-pressed="${active}">
                    ${icon(filter.icon, { size: 13, className: 'icon' })}<span>${esc(filter.label)}</span><b class="inventory-filter-count">${count}</b>
                </button>`;
        }).join('');

        const html = `
            <div class="inventory-container">
                <div class="inventory-header">
                    <div class="inventory-heading">
                        <span class="inventory-eyebrow">${icon('user', { size: 12, className: 'icon' })} Персонаж · Снаряжение</span>
                        <h3>${icon('briefcase', { size: 24, className: 'icon' })} Инвентарь</h3>
                    </div>
                    <div class="inventory-money">
                        <div class="shop-money">
                            <span class="shop-money-label">${icon('coin', { size: 13, className: 'icon' })} Баланс</span>
                            <strong>${fmtMoney(char.money)} <small>eb</small></strong>
                        </div>
                        <button type="button" class="inventory-topup-btn" data-money-topup title="Пополнить баланс эдди">${icon('plus', { size: 13, className: 'icon' })} Пополнить</button>
                    </div>
                </div>
                ${renderHumanityTherapyPanel(char)}
                <div class="inventory-summary">
                    <div class="inventory-stat">
                        <span class="inventory-stat-label">Предметов</span>
                        <strong class="inventory-stat-value">${totalUnits}</strong>
                    </div>
                    <div class="inventory-stat">
                        <span class="inventory-stat-label">Позиций</span>
                        <strong class="inventory-stat-value">${totalPositions}</strong>
                    </div>
                    <div class="inventory-stat inventory-stat--value">
                        <span class="inventory-stat-label">Ликвидная стоимость</span>
                        <strong class="inventory-stat-value">${fmtMoney(totalValue)} <small>eb</small></strong>
                    </div>
                </div>
                <div class="inventory-toolbar">
                    <div class="inventory-filters" role="tablist" aria-label="Разделы инвентаря">${filtersHtml}</div>
                    <label class="shop-search inventory-search">
                        <span class="shop-search-icon" aria-hidden="true">${icon('search', { size: 15, className: 'icon' })}</span>
                        <span class="sr-only">Поиск по инвентарю</span>
                        <input type="search" id="inventorySearchInput" value="${esc(this.searchTerm)}" placeholder="Поиск по названию, эффекту, категории…" autocomplete="off">
                    </label>
                </div>
                <div class="inventory-results-bar" id="inventoryResultsBar">
                    ${this.renderResultsBar(visibleCount, totalPositions, sections)}
                </div>
                <div id="inventoryList">${this.renderSectionsHtml(visible, hasAny, totalPositions)}</div>
            </div>
        `;
        this.container.innerHTML = html;
        this.attachEvents();
    }

    renderResultsBar(visibleCount, totalPositions, sections = null) {
        const allSections = sections || this.buildSections(this.getCharacter());
        const current = allSections.find(s => s.filter === this.activeFilter);
        const filterLabel = this.activeFilter === 'all' ? 'Все разделы' : (current?.title || 'Раздел');
        const filterIcon = this.activeFilter === 'all' ? 'briefcase' : (current?.icon || 'briefcase');
        const term = String(this.searchTerm || '').trim();
        const isFiltered = this.activeFilter !== 'all' || Boolean(term);
        return `
            <span class="inventory-results-cat">${icon(filterIcon, { size: 13, className: 'icon' })} ${esc(filterLabel)}${term ? ` · поиск: «${esc(term)}»` : ''}</span>
            <span class="inventory-results-right">
                <span class="inventory-results-count">Показано ${visibleCount} из ${totalPositions} поз.</span>
                ${isFiltered ? `<button type="button" class="inventory-reset-btn" data-inv-reset>${icon('refresh', { size: 11, className: 'icon' })} Сбросить</button>` : ''}
            </span>`;
    }

    renderSectionsHtml(visible, hasAny, totalPositions = 0) {
        if (!hasAny) {
            return `
                <div class="inventory-empty">
                    <span class="inventory-empty-icon">${icon('briefcase', { size: 26, className: 'icon' })}</span>
                    <strong>Инвентарь пуст</strong>
                    <span>Купите оружие, броню, импланты или снаряжение в магазине — покупки появятся здесь.</span>
                    <button type="button" class="inventory-empty-btn" data-inv-go-shop>${icon('dollar', { size: 13, className: 'icon' })} Перейти в магазин</button>
                </div>`;
        }
        if (!visible.length) {
            return `
                <div class="inventory-empty">
                    <span class="inventory-empty-icon">${icon('search', { size: 26, className: 'icon' })}</span>
                    <strong>Ничего не найдено</strong>
                    <span>${totalPositions > 0 ? 'Измените запрос или выберите другой раздел инвентаря.' : 'В инвентаре пока нет предметов.'}</span>
                    <button type="button" class="inventory-empty-btn" data-inv-reset>${icon('refresh', { size: 13, className: 'icon' })} Сбросить фильтры</button>
                </div>`;
        }
        return `<div class="inventory-sections">${visible.map(section => this.renderSection(section)).join('')}</div>`;
    }

    renderSection(section) {
        const units = section.entries.reduce((sum, e) => sum + (e.qty || 1), 0);
        const value = section.entries.reduce((sum, e) => sum + (e.totalSell || 0), 0);
        const qtyNote = units !== section.entries.length ? ` · ${units} шт.` : '';
        return `
            <section class="inventory-section" data-inv-section="${section.id}">
                <div class="inventory-section-head">
                    <span class="inventory-section-icon" aria-hidden="true">${icon(section.icon, { size: 16, className: 'icon' })}</span>
                    <h4>${esc(section.title)}</h4>
                    <span class="inventory-section-count">${section.entries.length} поз.${qtyNote}</span>
                    <span class="inventory-section-value" title="Сумма продажи по разделу">${icon('coin', { size: 12, className: 'icon' })} ${fmtMoney(value)} eb</span>
                </div>
                <div class="inventory-items">
                    ${section.entries.map(entry => this.renderEntry(entry)).join('')}
                </div>
            </section>`;
    }

    renderEntry(entry) {
        const type = entry.type;
        const name = entry.name;
        const title = entry.title || name;
        const idx = entry.idx;
        const qty = entry.qty || 1;
        const canStack = type === 'weapon' || type === 'item' || type === 'attachment';
        const qtyBadge = qty > 1 ? `<span class="inventory-qty" title="Количество">×${qty}</span>` : '';
        const locked = Boolean(entry.locked);
        const oneLabel = canStack && qty > 1
            ? `Продать 1 (${fmtMoney(entry.unitSell)} eb)`
            : `Продать (${fmtMoney(entry.totalSell)} eb)`;
        const oneTitle = locked
            ? ` title="Сначала продайте: ${esc(entry.dependents.join(', '))}"`
            : '';
        const oneBtn = `<button type="button" class="sell-btn${locked ? ' is-locked' : ''}" data-type="${esc(type)}" data-name="${esc(name)}" data-idx="${idx}" data-mode="one"${oneTitle}>${icon(locked ? 'lock' : 'coin', { size: 12, className: 'icon' })}<span>${oneLabel}</span></button>`;
        const allBtn = canStack && qty > 1
            ? `<button type="button" class="sell-btn sell-all-btn" data-type="${esc(type)}" data-name="${esc(name)}" data-idx="${idx}" data-mode="all" title="Продать все копии за 50% стоимости">${icon('trash', { size: 12, className: 'icon' })}<span>Продать все (${fmtMoney(entry.totalSell)} eb)</span></button>`
            : '';
        const reqWarn = locked
            ? `<span class="inventory-item-req">${icon('lock', { size: 11, className: 'icon' })} Сначала продайте: ${esc(entry.dependents.join(', '))}</span>`
            : '';
        const descHtml = entry.desc
            ? `<span class="inventory-item-desc" title="${esc(entry.desc)}">${esc(entry.desc)}</span>`
            : '';

        return `
            <div class="inventory-item${locked ? ' is-locked' : ''}" data-inv-type="${esc(type)}">
                <span class="inventory-item-icon" aria-hidden="true">${icon(entry.icon || 'briefcase', { size: 17, className: 'icon' })}</span>
                <span class="inventory-item-label">
                    <span class="inventory-item-title">
                        <span class="item-name">${esc(title)}</span>
                        ${qtyBadge}
                    </span>
                    <span class="inventory-item-meta">${esc(entry.meta)}</span>
                    ${descHtml}
                    ${reqWarn}
                </span>
                <span class="inventory-item-actions">${oneBtn}${allBtn}</span>
            </div>`;
    }

    // Частичное обновление списка при вводе в поиск — поле не теряет фокус.
    renderList() {
        const listEl = this.container?.querySelector('#inventoryList');
        const barEl = this.container?.querySelector('#inventoryResultsBar');
        if (!listEl) { this.render(); return; }
        const char = this.getCharacter();
        const sections = this.buildSections(char);
        const totalPositions = sections.reduce((sum, s) => sum + s.entries.length, 0);
        const hasAny = totalPositions > 0;
        const visible = this.getVisibleSections(sections);
        const visibleCount = visible.reduce((sum, s) => sum + s.entries.length, 0);
        listEl.innerHTML = this.renderSectionsHtml(visible, hasAny, totalPositions);
        if (barEl) barEl.innerHTML = this.renderResultsBar(visibleCount, totalPositions, sections);
    }

    attachEvents() {
        attachTherapyPanel(this.container);

        const searchInput = this.container.querySelector('#inventorySearchInput');
        searchInput?.addEventListener('input', (e) => {
            this.searchTerm = e.target.value;
            this.renderList();
        });

        this.container.removeEventListener('click', this._clickHandler);
        this._clickHandler = async (e) => {
            if (e.target.closest?.('[data-money-topup]')) {
                await topUpMoney();
                return;
            }
            const filterBtn = e.target.closest?.('[data-inv-filter]');
            if (filterBtn) {
                this.activeFilter = filterBtn.dataset.invFilter || 'all';
                this.render();
                return;
            }
            if (e.target.closest?.('[data-inv-reset]')) {
                this.activeFilter = 'all';
                this.searchTerm = '';
                this.render();
                return;
            }
            if (e.target.closest?.('[data-inv-go-shop]')) {
                document.querySelector('.main-tabs .tab-btn[data-tab="tab-market"]')?.click();
                document.querySelector('.sub-tab-btn[data-sub="market-shop"]')?.click();
                return;
            }
            const btn = e.target.closest?.('.sell-btn');
            if (!btn) return;
            await this.handleSellClick(btn);
        };
        this.container.addEventListener('click', this._clickHandler);
    }

    async handleSellClick(btn) {
        const type = btn.dataset.type;
        const name = btn.dataset.name;
        const idx = parseInt(btn.dataset.idx, 10);
        const mode = btn.dataset.mode === 'all' ? 'all' : 'one';
        const char = this.getCharacter();
        const canStack = type === 'weapon' || type === 'item' || type === 'attachment';

        if (type === 'cyberware') {
            const dependents = getInstalledDependents(name, char.cyberware || []);
            if (dependents.length) {
                await dialogAlert(
                    `Нельзя продать «${name}», пока установлены зависящие от него импланты: ${dependents.join(', ')}.\n\nСначала продайте их.`,
                    { title: 'Нужны зависимые импланты', kind: 'warning' }
                );
                return;
            }
        }

        let qty = 1;
        if (mode === 'all' && canStack) {
            const list = this.getStackListRef(char, type) || [];
            qty = list.filter(n => n === name).length;
            if (qty < 1) return;
        }

        const price = this.getSellPrice(type, name, qty);
        let message;
        if (type === 'cyberware') {
            message = `Продать имплант «${name}» за ${price} eb?\n\nПотерянная человечность не вернётся — только пересчитается максимум ЧЕЛ.`;
        } else if (type === 'ammo') {
            message = `Продать «${name}» (${this.getAmmoStack(name).qty} шт.) за ${price} eb?`;
        } else if (type === 'cyberdeck') {
            message = `Продать кибердеку «${name}» за ${price} eb?\n\nУстановленные программы останутся купленными, но деку нужно будет купить снова.`;
        } else if (type === 'netprogram') {
            message = `Продать программу «${name}» за ${price} eb?\n\nЕсли она установлена на кибердеку, она будет снята.`;
        } else if (mode === 'all' && qty > 1) {
            message = `Продать все «${name}» (${qty} шт.) за ${price} eb?`;
        } else if (canStack && qty === 1) {
            const sameCount = (this.getStackListRef(char, type) || []).filter(n => n === name).length;
            message = sameCount > 1
                ? `Продать 1 шт. «${name}» за ${price} eb?`
                : `Продать «${name}» за ${price} eb?`;
        } else {
            message = `Продать «${name}» за ${price} eb?`;
        }

        const ok = await dialogConfirm(message, {
            title: type === 'cyberware' ? 'Продажа импланта' : (mode === 'all' ? 'Продажа всех копий' : 'Подтверждение продажи'),
            kind: type === 'cyberware' ? 'warning' : (mode === 'all' ? 'warning' : 'question'),
            confirmText: 'Продать',
            cancelText: 'Отмена'
        });
        if (ok) await this.sellItem(type, name, idx, { mode, qty });
    }

    async sellItem(type, name, idx, opts = {}) {
        const char = this.getCharacter();
        const mode = opts.mode === 'all' ? 'all' : 'one';
        const canStack = type === 'weapon' || type === 'item' || type === 'attachment';
        const list = canStack || type === 'ammo' ? this.getStackListRef(char, type) : null;
        let qty = 1;

        if (mode === 'all' && canStack) {
            qty = list.filter(n => n === name).length;
            if (qty < 1) {
                await dialogAlert(`«${name}» больше нет в инвентаре.`, { title: 'Продажа не выполнена', kind: 'warning' });
                this.render();
                return;
            }
        } else if (list) {
            if (!Number.isInteger(idx) || idx < 0 || idx >= list.length || list[idx] !== name) {
                await dialogAlert(`Не удалось найти «${name}» в инвентаре. Обновите список.`, { title: 'Продажа не выполнена', kind: 'error' });
                this.render();
                return;
            }
        }

        if (type === 'cyberware') {
            const dependents = getInstalledDependents(name, char.cyberware || []);
            if (dependents.length) {
                await dialogAlert(
                    `Нельзя продать «${name}», пока установлены зависящие от него импланты: ${dependents.join(', ')}.\n\nСначала продайте их.`,
                    { title: 'Нужны зависимые импланты', kind: 'warning' }
                );
                return;
            }
        }

        const price = this.getSellPrice(type, name, qty);
        let saleNote = '';
        switch (type) {
            case 'weapon':
                if (mode === 'all') char.gear.weapons = char.gear.weapons.filter(n => n !== name);
                else char.gear.weapons.splice(idx, 1);
                break;
            case 'armorBody': char.gear.armor.body = ''; break;
            case 'armorHead': char.gear.armor.head = ''; break;
            case 'item':
                if (mode === 'all') char.gear.items = char.gear.items.filter(n => n !== name);
                else char.gear.items.splice(idx, 1);
                break;
            case 'cyberware': {
                const removed = removeCyberwareAt(char, idx);
                if (!removed) {
                    await dialogAlert('Не удалось продать имплант.', { title: 'Ошибка', kind: 'error' });
                    return;
                }
                // Потерянная человечность не возвращается — только пересчитывается максимум.
                if (removed.maxAfter !== removed.maxBefore) {
                    saleNote = `Максимум ЧЕЛ: ${removed.maxBefore} → ${removed.maxAfter}. Потерянная человечность не возвращается.`;
                }
                break;
            }
            case 'ammo':
                if (mode === 'all') char.ammo = char.ammo.filter(n => n !== name);
                else char.ammo.splice(idx, 1);
                break;
            case 'attachment':
                if (mode === 'all') char.attachments = char.attachments.filter(n => n !== name);
                else char.attachments.splice(idx, 1);
                break;
            case 'cyberdeck': {
                migrateNetrunningState(char);
                if (!Number.isInteger(idx) || idx < 0 || idx >= char.cyberdecks.length) {
                    await dialogAlert('Не удалось найти кибердеку в инвентаре. Обновите список.', { title: 'Продажа не выполнена', kind: 'error' });
                    this.render();
                    return;
                }
                const removed = char.cyberdecks.splice(idx, 1)[0];
                if (removed && char.activeCyberdeckId === removed.id) {
                    const next = getActiveDeck(char);
                    if (next) setActiveDeck(char, next.id);
                    else {
                        char.activeCyberdeckId = null;
                        char.cyberdeck = null;
                    }
                }
                break;
            }
            case 'netprogram': {
                migrateNetrunningState(char);
                if (!Number.isInteger(idx) || idx < 0 || idx >= char.netPrograms.length || char.netPrograms[idx] !== name) {
                    await dialogAlert(`Не удалось найти программу «${name}» в инвентаре. Обновите список.`, { title: 'Продажа не выполнена', kind: 'error' });
                    this.render();
                    return;
                }
                char.netPrograms.splice(idx, 1);
                char.cyberdecks.forEach(deck => {
                    if (Array.isArray(deck.programs)) deck.programs = deck.programs.filter(p => (p?.name || p) !== name);
                });
                const active = getActiveDeck(char);
                char.cyberdeck = active || null;
                break;
            }
            default:
                await dialogAlert('Неизвестный тип позиции.', { title: 'Ошибка', kind: 'error' });
                return;
        }

        char.money = Number(char.money || 0) + price;
        this.saveCharacter(char);
        this.render();
        if (window.shopUI) window.shopUI.render();
        const qtyLabel = qty > 1 ? ` (${qty} шт.)` : '';
        await dialogAlert(
            `Продано: «${name}»${qtyLabel} за ${fmtMoney(price)} eb.${saleNote ? `\n${saleNote}` : ''}`,
            { title: 'Продажа совершена', kind: 'success' }
        );
    }

    saveCharacter(char) {
        saveCharacter(char);
        window.dispatchEvent(new Event('characterUpdated'));
    }
}
