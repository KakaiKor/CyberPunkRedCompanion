// modules/market/shop.js
import { rangedWeapons, meleeWeapons, armors, gearItems, ammoTypes, weaponAttachments, detailedCyberware } from '../../data.js';
import { loadCharacter, saveCharacter } from '../../storage.js';
import { icon } from '../ui/icons.js';

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ESC_MAP[ch]);
const fmtMoney = (value) => Number(value || 0).toLocaleString('ru-RU');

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
        if (window.characterHelper) window.characterHelper.displaySavedCharacterCard();
        if (window.inventoryUI) window.inventoryUI.render();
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
                <div class="shop-items-grid" id="shopItemsGrid">
                    ${this.renderItems()}
                </div>
            </div>
        `;
        this.container.innerHTML = html;
        this.attachEvents();
    }

    renderItems() {
        const category = this.categories.find(c => c.id === this.activeCategory);
        if (!category) return '<div class="shop-empty">Выберите категорию</div>';
        const items = this.getFilteredItems();
        if (!items.length) {
            return `<div class="shop-empty">${icon('search', { size: 22, className: 'icon' })}<strong>Ничего не найдено</strong><span>Измените запрос или выберите другую категорию.</span></div>`;
        }
        return items.map(item => this.renderItemCard(item, category)).join('');
    }

    renderItemCard(item, category) {
        const categoryId = category.id;
        let detailsHtml = '';
        let priceValue = item.cost;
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
        return `
            <article class="shop-item-card" data-price="${priceCat.key}" data-item="${payload}">
                <div class="shop-card-head">
                    <span class="shop-card-cat">${icon(category.icon, { size: 12, className: 'icon' })} ${esc(category.name)}</span>
                    <span class="item-price">${fmtMoney(priceValue)} <small>eb</small></span>
                </div>
                <h4 class="item-name">${esc(item.name)}</h4>
                <div class="item-price-row">
                    <span class="item-category ${priceCat.className}">${priceCat.label}</span>
                    ${needsFixer ? `<span class="item-fixer" title="Без фиксера недоступно">${icon('user', { size: 12, className: 'icon' })} нужен фиксер</span>` : ''}
                </div>
                <div class="item-body">${detailsHtml || '<div class="item-details">Без описания</div>'}</div>
                <button type="button" class="buy-btn" data-item="${payload}">${icon('plus', { size: 14, className: 'icon' })} Купить</button>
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

    confirmBuy(item) {
        // Убедимся, что цена число
        const cost = Number(item.cost);
        if (isNaN(cost)) {
            alert('Ошибка: неверная цена');
            return;
        }
        if (confirm(`Купить ${item.name} за ${cost} eb?`)) {
            this.buyItem(item);
        }
    }

    buyItem(item) {
        const char = this.getCharacter();
        let cost = Number(item.cost);
        let itemName = item.name;
        let quantity = 1;
        
        if (item.type === 'ammo') {
            let qty = prompt(`Сколько единиц (штук) ${item.name} купить?\nЦена за 1 шт.: ${Math.floor(cost / 10)} eb`, "10");
            if (qty === null) return;
            quantity = parseInt(qty);
            if (isNaN(quantity) || quantity <= 0) {
                alert('Некорректное количество');
                return;
            }
            const pricePerUnit = cost / 10;
            const totalCost = Math.ceil(pricePerUnit * quantity);
            if (char.money < totalCost) {
                alert(`Недостаточно средств! Нужно ${totalCost} eb, у вас ${char.money} eb`);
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
            alert(`${quantity} шт. ${item.name} куплено!`);
            return;
        }
        
        // Для не-боеприпасов
        if (char.money < cost) {
            alert(`Недостаточно средств! Нужно ${cost} eb, у вас ${char.money} eb`);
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
                    alert('У вас уже есть броня на тело и голову. Сначала продайте старую.');
                    this.saveCharacter(char);
                    this.render();
                    return;
                }
                break;
            case 'gear':
                if (!char.gear.items) char.gear.items = [];
                char.gear.items.push(itemName);
                break;
            case 'cyberware':
                if (!char.cyberware) char.cyberware = [];
                char.cyberware.push(itemName);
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
        alert(`${itemName} куплен!`);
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
                html += `
                    <div class="inventory-item">
                        <span class="item-name">${name}</span>
                        <button class="sell-btn" data-type="${type}" data-name="${name}" data-idx="${idx}">Продать (${price} eb)</button>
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
        this.container.querySelectorAll('.sell-btn').forEach(btn => {
            btn.removeEventListener('click', this._sellHandler);
            this._sellHandler = () => {
                const type = btn.dataset.type;
                const name = btn.dataset.name;
                const idx = parseInt(btn.dataset.idx);
                const price = Math.floor(this.getItemCost(name) * 0.5);
                if (confirm(`Продать ${name} за ${price} eb?`)) {
                    this.sellItem(type, name, idx);
                }
            };
            btn.addEventListener('click', this._sellHandler);
        });
    }

    sellItem(type, name, idx) {
        const char = this.getCharacter();
        const price = Math.floor(this.getItemCost(name) * 0.5);
        char.money += price;
        char.money = Number(char.money);
        switch (type) {
            case 'weapon': char.gear.weapons.splice(idx, 1); break;
            case 'armorBody': char.gear.armor.body = ''; break;
            case 'armorHead': char.gear.armor.head = ''; break;
            case 'item': char.gear.items.splice(idx, 1); break;
            case 'cyberware': char.cyberware.splice(idx, 1); break;
            case 'ammo': char.ammo.splice(idx, 1); break;
            case 'attachment': char.attachments.splice(idx, 1); break;
        }
        this.saveCharacter(char);
        this.render();
        if (window.shopUI) window.shopUI.render();
        alert(`${name} продан!`);
    }

    saveCharacter(char) {
        saveCharacter(char);
        if (window.characterHelper) window.characterHelper.displaySavedCharacterCard();
    }
}