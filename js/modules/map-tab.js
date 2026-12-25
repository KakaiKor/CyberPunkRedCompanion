// js/modules/map-tab.js
// Подвкладка «Карта» в разделе «Персонаж»: встроенная интерактивная карта Найт-Сити.
// iframe грузится лениво — только когда вкладка реально открыта.

export const NIGHT_CITY_MAP_URL = 'https://cyberpunk.puredmg.com/map/';

export function initMapTab() {
    const pane = document.getElementById('char-map');
    const frame = document.getElementById('nightCityMapFrame');
    const wrap = document.getElementById('mapFrameWrap');
    if (!pane || !frame || !wrap) return null;

    let loaded = false;

    const loadMap = () => {
        if (loaded && frame.getAttribute('src')) return;
        loaded = true;
        frame.setAttribute('src', frame.dataset.src || NIGHT_CITY_MAP_URL);
    };

    // Грузим карту при первом открытии вкладки (клик по кнопке или программное переключение).
    const ensureLoadedIfActive = () => {
        if (pane.classList.contains('active')) loadMap();
    };
    ensureLoadedIfActive();

    const observer = new MutationObserver(ensureLoadedIfActive);
    observer.observe(pane, { attributes: true, attributeFilter: ['class'] });

    document.getElementById('mapReloadBtn')?.addEventListener('click', () => {
        loaded = true;
        frame.setAttribute('src', frame.dataset.src || NIGHT_CITY_MAP_URL);
    });

    const fullscreenBtn = document.getElementById('mapFullscreenBtn');
    const setFullscreenLabel = () => {
        if (!fullscreenBtn) return;
        const active = document.fullscreenElement === wrap || wrap.classList.contains('is-pseudo-fullscreen');
        fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
        const label = fullscreenBtn.querySelector('.na-btn-label');
        if (label) label.textContent = active ? 'Свернуть' : 'На весь экран';
    };

    const togglePseudoFullscreen = () => {
        const active = !wrap.classList.contains('is-pseudo-fullscreen');
        try {
            if (document.fullscreenElement) {
                document.exitFullscreen?.();
            } else if (active && wrap.requestFullscreen) {
                const res = wrap.requestFullscreen();
                if (res && typeof res.catch === 'function') {
                    res.catch(() => {
                        wrap.classList.add('is-pseudo-fullscreen');
                        setFullscreenLabel();
                    });
                }
                return;
            }
        } catch (err) {
            // Ниже — запасной вариант на случай, если Fullscreen API недоступен.
        }
        wrap.classList.toggle('is-pseudo-fullscreen', active);
        setFullscreenLabel();
    };

    fullscreenBtn?.addEventListener('click', () => {
        loadMap();
        togglePseudoFullscreen();
    });

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) wrap.classList.remove('is-pseudo-fullscreen');
        setFullscreenLabel();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (wrap.classList.contains('is-pseudo-fullscreen')) {
            wrap.classList.remove('is-pseudo-fullscreen');
            setFullscreenLabel();
        }
    });

    return { loadMap, isLoaded: () => loaded };
}
