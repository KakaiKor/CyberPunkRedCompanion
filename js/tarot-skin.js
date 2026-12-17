/* ============================================================
   TAROT SKIN — таро-стилистика для основного приложения.
   Добавляет data-augmented-ui срезанные углы к карточкам и
   модальным окнам (в т.ч. отрисованным динамически).
   Разметка и логика приложения не меняются.
   ============================================================ */
(function () {
    'use strict';

    var AUG = 'tl-clip br-clip both';
    var SELECTOR = '.card, .character-card, .modal-content';

    function decorate(el) {
        if (!el || el.nodeType !== 1) return;
        if (el.matches && el.matches(SELECTOR) && !el.hasAttribute('data-augmented-ui')) {
            el.setAttribute('data-augmented-ui', AUG);
        }
    }

    function decorateTree(root) {
        if (!root || root.nodeType !== 1) return;
        decorate(root);
        if (root.querySelectorAll) {
            var nodes = root.querySelectorAll(SELECTOR + ':not([data-augmented-ui])');
            for (var i = 0; i < nodes.length; i++) decorate(nodes[i]);
        }
    }

    function init() {
        decorateTree(document.body);

        if (window.MutationObserver) {
            var observer = new MutationObserver(function (mutations) {
                for (var i = 0; i < mutations.length; i++) {
                    var added = mutations[i].addedNodes;
                    for (var j = 0; j < added.length; j++) {
                        if (added[j].nodeType === 1) decorateTree(added[j]);
                    }
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }

        /* Синхронизируем подпись кнопки темы после отрисовки DOM */
        if (window.crTheme) {
            window.crTheme.apply(window.crTheme.get());
            document.body.classList.remove('cyberpunk-theme');
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
