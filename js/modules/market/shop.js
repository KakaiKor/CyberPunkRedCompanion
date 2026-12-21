// modules/market/shop.js
import { rangedWeapons, meleeWeapons, armors, gearItems, ammoTypes, weaponAttachments, detailedCyberware } from '../../data.js';
import { loadCharacter, saveCharacter } from '../../storage.js';
import { icon } from '../ui/icons.js';
import { dialogAlert, dialogConfirm, dialogPrompt } from '../ui/dialog.js';
import { installCyberware, removeCyberwareAt, getImplantRecord, getImplantHumanityLoss, getImplantMaxPenalty } from '../humanity-rules.js';
import { getRequirements, getMissingRequirements, getInstalledDependents } from '../../data/cyberware-requirements.js';
import { renderHumanityTherapyPanel, attachTherapyPanel } from '../therapy.js';

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ESC_MAP[ch]);
const fmtMoney = (value) => Number(value || 0).toLocaleString('ru-RU');

// Категории магазина, которые показываем сгруппированными
const SHOP_GROUP_FIELDS = { weapons: 'group', cyberware: 'type', gear: 'category' };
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
    'Разное': { icon: 'briefcase', hint: 'Прочие предметы' }
};

export class ShopUI {
    constructor() {
        this.container = document.getElementById('shopContainer');
        if (!this.container) return;
        this.categories = [
            { id: 'weapons', name: 'Оружие', icon: 'pistol', items: [...rangedWeapons, ...meleeWeapons] },
            { id: 'armor', name: 'Броня', icon: 'shield', items: armors },
            { id: 'cyberware', name: 'Киберимпланты', icon: 'cpu', items: detailedCyberware },
            { id: 'gear', name: 'Снаряжение', icon: 'briefcase', items: gearItems },
            { id: 'ammo', name: 'Боеприпасы', icon: 'target', items: ammoTypes },
            { id: 'attachments', name: 'Приспособления', icon: 'wrench', items: weaponAttachments }
        ];
        this.activeCategory = 'weapons';
        this.searchTerm = '';
        this.groupOpen = {};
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
            : this.activeCategory === 'cyberware' ? CYBERWARE_GROUP_ORDER : GEAR_GROUP_ORDER;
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
            // Для боеприпасов цена указана за 10 штук
            detailsHtml += `<div class="item-desc">${fmtMoney(priceValue)} eb за 10 шт.</div>`;
        } else if (categoryId === 'attachments') {
            detailsHtml = `<div class="item-details">${esc(item.effect)}</div>`;
        }
        const priceCat = this.getPriceCategory(priceValue);
        const needsFixer = priceValue > 100;
        const payload = esc(JSON.stringify({ name: item.name, cost: priceValue, type: categoryId }));
        const headLabel = group ? group.label : category.name;
        const headIcon = group ? group.icon : category.icon;
        const lockedTitle = requirementsLocked ? ` title="Сначала установите: ${esc(missingRequirements.join(', '))}"` : '';
        return `
            <article class="shop-item-card${requirementsLocked ? ' is-locked' : ''}" data-price="${priceCat.key}" data-item="${payload}"${lockedTitle}>
                <div class="shop-card-head">
                    <span class="shop-card-cat">${icon(headIcon, { size: 12, className: 'icon' })} ${esc(headLabel)}</span>
                    <span class="item-price">${fmtMoney(priceValue)} <small>eb</small></span>
                </div>
                <h4 class="item-name">${esc(item.name)}</h4>
                <div class="item-price-row">
                    <span class="item-category ${priceCat.className}">${priceCat.label}</span>
                    ${needsFixer ? `<span class="item-fixer" title="Без фиксера недоступно">${icon('user', { size: 12, className: 'icon' })} нужен фиксер</span>` : ''}
                </div>
                <div class="item-body">${detailsHtml || '<div class="item-details">Без описания</div>'}${requirementsHtml}</div>
                <button type="button" class="buy-btn${requirementsLocked ? ' is-locked' : ''}" data-item="${payload}"${requirementsLocked ? ' disabled aria-disabled="true"' : ''}>${requirementsLocked
                    ? `${icon('lock', { size: 14, className: 'icon' })} Заблокировано`
                    : `${icon('plus', { size: 14, className: 'icon' })} Купить`}</button>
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
                this.attachBuyEvents();
            });
        }
        attachTherapyPanel(this.container);
        this.attachBuyEvents();
    }

    attachBuyEvents() {
        document.querySelectorAll('.buy-btn').forEach(btn => {
            btn.removeEventListener('click', this._buyHandler);
            this._buyHandler = () => {
                const itemData = JSON.parse(btn.dataset.item);
                this.confirmBuy(itemData);
            };
            btn.addEventListener('click', this._buyHandler);
        });
    }

    async confirmBuy(item) {
        // Убедимся, что цена число
        const cost = Number(item.cost);
        if (isNaN(cost)) {
            await dialogAlert('Неверная цена товара.', { title: 'Ошибка', kind: 'error' });
            return;
        }

        let message = `Купить «${item.name}» за ${cost} eb?`;
        let title = 'Подтверждение покупки';
        let kind = 'question';
        let confirmText = 'Купить';

        if (item.type === 'cyberware') {
            const char = this.getCharacter();
            const installed = Array.isArray(char.cyberware) ? char.cyberware : [];
            if (installed.includes(item.name)) {
                await dialogAlert(`Имплант «${item.name}» уже установлен.`, { title: 'Уже установлен', kind: 'warning' });
                return;
            }
            if (!getImplantRecord(item.name)) {
                await dialogAlert(`Имплант «${item.name}» не найден в справочнике.`, { title: 'Ошибка', kind: 'error' });
                return;
            }
            const missing = getMissingRequirements(item.name, installed);
            if (missing.length) {
                await dialogAlert(
                    `Для установки «${item.name}» сначала установите: ${missing.join(', ')}.`,
                    { title: 'Не выполнены требования', kind: 'warning' }
                );
                return;
            }
            const implant = getImplantRecord(item.name);
            const loss = getImplantHumanityLoss(item.name);
            const penalty = getImplantMaxPenalty(item.name);
            title = 'Установка импланта';
            kind = 'warning';
            confirmText = 'Установить';
            message = [
                `Установить имплант «${item.name}» за ${cost} eb?`,
                '',
                `Потеря человечности: −${loss} ПЧ`,
                `Снижение максимума ЧЕЛ: −${penalty}${implant ? `\nТип: ${implant.type} · Установка: ${implant.install}` : ''}`
            ].join('\n');
        }

        const ok = await dialogConfirm(message, { title, kind, confirmText, cancelText: 'Отмена' });
        if (ok) await this.buyItem(item);
    }

    async buyItem(item) {
        const char = this.getCharacter();
        let cost = Number(item.cost);
        let itemName = item.name;
        let quantity = 1;
        
        if (item.type === 'ammo') {
            const qty = await dialogPrompt(`Цена за 1 шт.: ${Math.floor(cost / 10)} eb`, {
                title: `Сколько купить: ${item.name}?`,
                kind: 'question',
                inputLabel: 'Количество, шт.',
                inputType: 'number',
                value: '10',
                confirmText: 'Купить'
            });
            if (qty === null) return;
            quantity = parseInt(qty);
            if (isNaN(quantity) || quantity <= 0) {
                await dialogAlert('Некорректное количество. Введите целое число больше нуля.', { title: 'Ошибка', kind: 'error' });
                return;
            }
            const pricePerUnit = cost / 10;
            const totalCost = Math.ceil(pricePerUnit * quantity);
            if (char.money < totalCost) {
                await dialogAlert(`Недостаточно средств! Нужно ${totalCost} eb, у вас ${char.money} eb.`, { title: 'Не хватает денег', kind: 'error' });
                return;
            }
            char.money -= totalCost;
            char.money = Number(char.money);
            itemName = `${item.name} x${quantity}`;
            
            // Группировка: ищем существующую запись с таким же базовым именем
            if (!char.ammo) char.ammo = [];
            const baseName = item.name;
            const existingIndex = char.ammo.findIndex(entry => {
                const entryBase = entry.replace(/\s*x\d+$/i, '').trim();
                return entryBase === baseName;
            });
            if (existingIndex !== -1) {
                const oldEntry = char.ammo[existingIndex];
                const oldMatch = oldEntry.match(/x(\d+)$/i);
                const oldQty = oldMatch ? parseInt(oldMatch[1]) : 0;
                const newQty = oldQty + quantity;
                char.ammo[existingIndex] = `${baseName} x${newQty}`;
            } else {
                char.ammo.push(itemName);
            }
            this.saveCharacter(char);
            this.render();
            await dialogAlert(`${quantity} шт. «${item.name}» куплено!`, { title: 'Покупка совершена', kind: 'success' });
            return;
        }

        // Киберимпланты: установка отнимает человечность и снижает её максимум.
        if (item.type === 'cyberware') {
            if (!Array.isArray(char.cyberware)) char.cyberware = [];
            if (char.cyberware.includes(itemName)) {
                await dialogAlert(`Имплант «${itemName}» уже установлен.`, { title: 'Уже установлен', kind: 'warning' });
                return;
            }
            if (!getImplantRecord(itemName)) {
                await dialogAlert(`Имплант «${itemName}» не найден в справочнике.`, { title: 'Ошибка', kind: 'error' });
                return;
            }
            const missing = getMissingRequirements(itemName, char.cyberware);
            if (missing.length) {
                await dialogAlert(
                    `Для установки «${itemName}» сначала установите: ${missing.join(', ')}.`,
                    { title: 'Не выполнены требования', kind: 'warning' }
                );
                return;
            }
            if (char.money < cost) {
                await dialogAlert(`Недостаточно средств! Нужно ${cost} eb, у вас ${char.money} eb.`, { title: 'Не хватает денег', kind: 'error' });
                return;
            }
            char.money = Number(char.money) - cost;
            const installed = installCyberware(char, itemName);
            this.saveCharacter(char);
            this.render();
            const lossLine = installed.loss > 0 ? `−${installed.loss} ПЧ` : 'без потери ЧЕЛ';
            await dialogAlert([
                `Имплант «${itemName}» установлен.`,
                '',
                `Человечность: ${installed.currentBefore} → ${installed.currentAfter} (${lossLine})`,
                `Максимум ЧЕЛ: ${installed.maxBefore} → ${installed.maxAfter} (−${installed.maxPenalty})`,
                `Списано: ${cost} eb · Осталось: ${char.money} eb`
            ].join('\n'), { title: 'Имплант установлен', kind: 'success' });
            return;
        }
        
        // Для не-боеприпасов
        if (char.money < cost) {
            await dialogAlert(`Недостаточно средств! Нужно ${cost} eb, у вас ${char.money} eb.`, { title: 'Не хватает денег', kind: 'error' });
            return;
        }
        char.money -= cost;
        char.money = Number(char.money);
        
        switch (item.type) {
            case 'weapons':
                if (!char.gear.weapons) char.gear.weapons = [];
                char.gear.weapons.push(itemName);
                break;
            case 'armor':
                if (!char.gear.armor) char.gear.armor = { body: '', head: '' };
                if (!char.gear.armor.body) char.gear.armor.body = itemName;
                else if (!char.gear.armor.head) char.gear.armor.head = itemName;
                else {
                    char.money += cost;
                    await dialogAlert('У вас уже есть броня на тело и голову. Сначала продайте старую.', { title: 'Слоты брони заняты', kind: 'warning' });
                    this.saveCharacter(char);
                    this.render();
                    return;
                }
                break;
            case 'gear':
                if (!char.gear.items) char.gear.items = [];
                char.gear.items.push(itemName);
                break;
            case 'attachments':
                if (!char.attachments) char.attachments = [];
                char.attachments.push(itemName);
                break;
            default:
                break;
        }
        this.saveCharacter(char);
        this.render();
        await dialogAlert(`«${itemName}» куплен за ${cost} eb.`, { title: 'Покупка совершена', kind: 'success' });
    }
}

export class InventoryUI {
    constructor() {
        this.container = document.getElementById('inventoryContainer');
        if (!this.container) return;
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

    getItemCost(name) {
        const all = [...rangedWeapons, ...meleeWeapons, ...armors, ...gearItems, ...ammoTypes, ...weaponAttachments, ...detailedCyberware];
        const found = all.find(i => i.name === name);
        let cost = found ? found.cost : 0;
        if (typeof cost === 'string') {
            const match = cost.match(/\d+/);
            cost = match ? parseInt(match[0]) : 0;
        }
        return Number(cost);
    }

    render() {
        const char = this.getCharacter();
        const weapons = char.gear?.weapons || [];
        const armorBody = char.gear?.armor?.body || 'нет';
        const armorHead = char.gear?.armor?.head || 'нет';
        const items = char.gear?.items || [];
        const cyberware = char.cyberware || [];
        const ammo = char.ammo || [];
        const attachments = char.attachments || [];

        const renderSection = (title, itemsList, type, isArmorBody = false, isArmorHead = false) => {
            if (itemsList.length === 0 && !isArmorBody && !isArmorHead) return '';
            let html = `<div class="inventory-section"><h4>${title}</h4><div class="inventory-items">`;
            if (isArmorBody) {
                html += `<div class="inventory-item">🛡️ Тело: ${armorBody} ${armorBody !== 'нет' ? `<button class="sell-btn" data-type="armorBody" data-name="${armorBody}">Продать (${Math.floor(this.getItemCost(armorBody) * 0.5)} eb)</button>` : ''}</div>`;
            }
            if (isArmorHead) {
                html += `<div class="inventory-item">⛑️ Голова: ${armorHead} ${armorHead !== 'нет' ? `<button class="sell-btn" data-type="armorHead" data-name="${armorHead}">Продать (${Math.floor(this.getItemCost(armorHead) * 0.5)} eb)</button>` : ''}</div>`;
            }
            itemsList.forEach((name, idx) => {
                const price = Math.floor(this.getItemCost(name) * 0.5);
                const isCyber = type === 'cyberware';
                const cyberMeta = isCyber
                    ? `<span class="inventory-item-meta">−${getImplantHumanityLoss(name)} ЧЕЛ · макс −${getImplantMaxPenalty(name)}</span>`
                    : '';
                html += `
                    <div class="inventory-item">
                        <span class="inventory-item-label">
                            <span class="item-name">${esc(name)}</span>
                            ${cyberMeta}
                        </span>
                        <button class="sell-btn" data-type="${type}" data-name="${esc(name)}" data-idx="${idx}">Продать (${price} eb)</button>
                    </div>
                `;
            });
            html += `</div></div>`;
            return html;
        };

        let html = `
            <div class="inventory-container">
                <div class="inventory-header">
                    <h3>🎒 Инвентарь</h3>
                    <div class="shop-money">💰 Деньги: <strong>${char.money} eb</strong></div>
                </div>
                ${renderHumanityTherapyPanel(char)}
                <div class="inventory-sections">
                    ${renderSection('🔫 Оружие', weapons, 'weapon')}
                    ${renderSection('🛡️ Броня', [], null, true, true)}
                    ${renderSection('🦾 Киберимпланты', cyberware, 'cyberware')}
                    ${renderSection('🎒 Снаряжение', items, 'item')}
                    ${renderSection('💣 Боеприпасы', ammo, 'ammo')}
                    ${renderSection('🔧 Приспособления', attachments, 'attachment')}
                </div>
            </div>
        `;
        this.container.innerHTML = html;
        this.attachEvents();
    }

    attachEvents() {
        attachTherapyPanel(this.container);
        this.container.querySelectorAll('.sell-btn').forEach(btn => {
            btn.removeEventListener('click', this._sellHandler);
            this._sellHandler = async () => {
                const type = btn.dataset.type;
                const name = btn.dataset.name;
                const idx = parseInt(btn.dataset.idx);
                const price = Math.floor(this.getItemCost(name) * 0.5);
                if (type === 'cyberware') {
                    const char = this.getCharacter();
                    const dependents = getInstalledDependents(name, char.cyberware || []);
                    if (dependents.length) {
                        await dialogAlert(
                            `Нельзя продать «${name}», пока установлены зависящие от него импланты: ${dependents.join(', ')}.\n\nСначала продайте их.`,
                            { title: 'Нужны зависимые импланты', kind: 'warning' }
                        );
                        return;
                    }
                }
                const ok = await dialogConfirm(
                    type === 'cyberware'
                        ? `Продать имплант «${name}» за ${price} eb?\n\nПотерянная человечность не вернётся — только пересчитается максимум ЧЕЛ.`
                        : `Продать «${name}» за ${price} eb?`,
                    {
                        title: type === 'cyberware' ? 'Продажа импланта' : 'Подтверждение продажи',
                        kind: type === 'cyberware' ? 'warning' : 'question',
                        confirmText: 'Продать',
                        cancelText: 'Отмена'
                    }
                );
                if (ok) await this.sellItem(type, name, idx);
            };
            btn.addEventListener('click', this._sellHandler);
        });
    }

    async sellItem(type, name, idx) {
        const char = this.getCharacter();
        const price = Math.floor(this.getItemCost(name) * 0.5);
        char.money += price;
        char.money = Number(char.money);
        let saleNote = '';
        switch (type) {
            case 'weapon': char.gear.weapons.splice(idx, 1); break;
            case 'armorBody': char.gear.armor.body = ''; break;
            case 'armorHead': char.gear.armor.head = ''; break;
            case 'item': char.gear.items.splice(idx, 1); break;
            case 'cyberware': {
                const dependents = getInstalledDependents(name, char.cyberware || []);
                if (dependents.length) {
                    await dialogAlert(
                        `Нельзя продать «${name}», пока установлены зависящие от него импланты: ${dependents.join(', ')}.\n\nСначала продайте их.`,
                        { title: 'Нужны зависимые импланты', kind: 'warning' }
                    );
                    return;
                }
                const removed = removeCyberwareAt(char, idx);
                if (!removed) {
                    await dialogAlert('Не удалось продать имплант.', { title: 'Ошибка', kind: 'error' });
                    return;
                }
                // Потерянная человечность не возвращается — только пересчитывается максимум.
                if (removed.maxAfter !== removed.maxBefore) {
                    saleNote = `\nМаксимум ЧЕЛ: ${removed.maxBefore} → ${removed.maxAfter}. Потерянная человечность не возвращается.`;
                }
                break;
            }
            case 'ammo': char.ammo.splice(idx, 1); break;
            case 'attachment': char.attachments.splice(idx, 1); break;
        }
        this.saveCharacter(char);
        this.render();
        if (window.shopUI) window.shopUI.render();
        await dialogAlert(`«${name}» продан за ${price} eb.${saleNote ? `\n${saleNote.trim()}` : ''}`, {
            title: 'Продажа совершена',
            kind: 'success'
        });
    }

    saveCharacter(char) {
        saveCharacter(char);
        window.dispatchEvent(new Event('characterUpdated'));
    }
}