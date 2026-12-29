export class TabManager {
    constructor() {
        this.initMainTabs();
        this.initSubTabs();
        this.initShortcuts();
    }
    initMainTabs() {
        const btns = document.querySelectorAll('.main-tabs .tab-btn');
        const panes = document.querySelectorAll('.main-pane');
        btns.forEach(btn => btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;
            btns.forEach(b => b.classList.remove('active'));
            panes.forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            const targetPane = document.getElementById(tabId);
            if (targetPane) targetPane.classList.add('active');
            // Баланс магазина мог измениться после визарда/покупок — обновляем витрину.
            if (tabId === 'tab-market' && window.shopUI && typeof window.shopUI.render === 'function') {
                window.shopUI.render();
            }
        }));
    }
    initSubTabs() {
        document.querySelectorAll('.main-pane').forEach(container => {
            container.querySelectorAll('.sub-tab-btn').forEach(btn => btn.addEventListener('click', () => {
                const targetId = btn.dataset.sub;
                const targetPane = container.querySelector(`#${targetId}`);
                if (!targetPane) {
                    console.warn(`Подпанель с id="${targetId}" не найдена в`, container);
                    return;
                }
                // Запрашиваем списки заново: подвкладки/панели могут добавляться динамически.
                container.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.remove('active'));
                container.querySelectorAll('.sub-pane').forEach(p => p.classList.remove('active'));
                btn.classList.add('active');
                targetPane.classList.add('active');
                if (targetId === 'market-shop' && window.shopUI && typeof window.shopUI.render === 'function') {
                    window.shopUI.render();
                }
                if (targetId === 'market-cart' && window.shopUI && typeof window.shopUI.renderCartPanel === 'function') {
                    window.shopUI.renderCartPanel();
                }
                if (targetId === 'char-inventory' && window.inventoryUI && typeof window.inventoryUI.render === 'function') {
                    window.inventoryUI.render();
                }
            }));
        });
    }
    initShortcuts() {
        document.querySelectorAll('[data-goto-tab]').forEach(btn => btn.addEventListener('click', () => {
            const tabId = btn.dataset.gotoTab;
            const subId = btn.dataset.gotoSub;
            document.querySelector(`.main-tabs .tab-btn[data-tab="${tabId}"]`)?.click();
            if (subId) document.querySelector(`.sub-tab-btn[data-sub="${subId}"]`)?.click();
        }));
    }
}