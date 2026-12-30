// modules/mobile-nav.js
// Мобильное бургер-меню: на узких экранах переносит поиск, главные вкладки
// и действия шапки в выезжающую панель, на десктопе возвращает всё на место.

const MOBILE_QUERY = '(max-width: 720px)';

export class MobileNav {
    constructor() {
        this.burger = document.getElementById('mobileMenuBtn');
        this.drawer = document.getElementById('mobileDrawer');
        this.backdrop = document.getElementById('mobileDrawerBackdrop');
        this.closeBtn = document.getElementById('mobileDrawerClose');
        this.searchSlot = document.getElementById('mobileDrawerSearchSlot');
        this.navSlot = document.getElementById('mobileDrawerNavSlot');
        this.actionsSlot = document.getElementById('mobileDrawerActionsSlot');

        if (!this.burger || !this.drawer) return;

        this.searchBar = document.querySelector('.app-header .search-bar');
        this.mainTabs = document.querySelector('.app-container .main-tabs');
        this.actions = document.querySelector('.app-header .header-actions');

        this.saved = [];
        if (this.searchBar) this.saved.push({ el: this.searchBar, parent: this.searchBar.parentNode, next: this.searchBar.nextSibling });
        if (this.mainTabs) this.saved.push({ el: this.mainTabs, parent: this.mainTabs.parentNode, next: this.mainTabs.nextSibling });
        if (this.actions) this.saved.push({ el: this.actions, parent: this.actions.parentNode, next: this.actions.nextSibling });

        this.isMobile = false;
        this.isOpen = false;

        this._bind();
        this.mql = window.matchMedia ? window.matchMedia(MOBILE_QUERY) : null;
        if (this.mql) {
            this._applyMode(this.mql.matches);
            if (this.mql.addEventListener) this.mql.addEventListener('change', (e) => this._applyMode(e.matches));
            else if (this.mql.addListener) this.mql.addListener((e) => this._applyMode(e.matches));
        } else {
            this._applyMode(window.innerWidth <= 720);
        }
    }

    _bind() {
        this.burger.addEventListener('click', () => {
            this.isOpen ? this.close() : this.open();
        });
        this.closeBtn?.addEventListener('click', () => this.close());
        this.backdrop?.addEventListener('click', () => this.close());
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isOpen) this.close();
        });
        // Клик по главной вкладке закрывает меню (переход по вкладкам остаётся)
        this.mainTabs?.addEventListener('click', (e) => {
            if (e.target.closest('.tab-btn') && this.isOpen) this.close();
        });
        // Клик по действию шапки (тема, changelog, экспорт и т.п.) тоже закрывает меню
        this.actions?.addEventListener('click', (e) => {
            if (e.target.closest('button') && this.isOpen) this.close();
        });
    }

    _applyMode(isMobile) {
        this.isMobile = isMobile;
        if (isMobile) {
            this.close();
            if (this.searchBar && this.searchSlot) this.searchSlot.appendChild(this.searchBar);
            if (this.mainTabs && this.navSlot) this.navSlot.appendChild(this.mainTabs);
            if (this.actions && this.actionsSlot) this.actionsSlot.appendChild(this.actions);
            document.body.classList.add('has-mobile-nav');
        } else {
            this.close();
            // Восстанавливаем исходное расположение элементов
            for (const item of this.saved) {
                const ref = item.next && item.next.parentNode === item.parent ? item.next : null;
                item.parent.insertBefore(item.el, ref);
            }
            document.body.classList.remove('has-mobile-nav');
        }
    }

    open() {
        if (!this.isMobile) return;
        this.isOpen = true;
        this.drawer.classList.add('is-open');
        this.drawer.setAttribute('aria-hidden', 'false');
        this.backdrop?.classList.add('is-open');
        this.burger.setAttribute('aria-expanded', 'true');
        this.burger.setAttribute('aria-label', 'Закрыть меню');
        document.body.classList.add('mobile-menu-open');
        this.closeBtn?.focus({ preventScroll: true });
    }

    close() {
        this.isOpen = false;
        this.drawer?.classList.remove('is-open');
        this.drawer?.setAttribute('aria-hidden', 'true');
        this.backdrop?.classList.remove('is-open');
        this.burger?.setAttribute('aria-expanded', 'false');
        this.burger?.setAttribute('aria-label', 'Открыть меню');
        document.body.classList.remove('mobile-menu-open');
    }
}
