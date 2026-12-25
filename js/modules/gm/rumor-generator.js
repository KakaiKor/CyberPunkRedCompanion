// modules/gm/rumor-generator.js
import { icon } from '../ui/icons.js';

export class RumorGenerator {
    static generate() {
        const type = document.getElementById('rumorType')?.value || 'random';
        const rumor = this.buildRumor(type);
        this.renderRumor(rumor);
        return rumor;
    }

    static buildRumor(type) {
        // Слухи по типам
        const rumors = {
            crime: [
                "Говорят, что в Южном Найт-Сити орудует новый киллер — оставляет на жертвах метку в виде красного дракона.",
                "Кто-то грабит караваны кочевников на подступах к городу. По слухам, это бывшие соло Militech.",
                "Ходят слухи, что крупная партия синт-кока исчезла со склада, и теперь банды грызутся за остатки.",
                "В Маленьком Китае появился фальшивый фиксер — берёт предоплату и исчезает. На вид — азиат с золотым зубом."
            ],
            corporate: [
                "Arasaka тайно строит новую подземную лабораторию под Хот-зоной. Говорят, там работают над «идеальным солдатом».",
                "Militech ищет нетраннеров для взлома защищённой базы данных конкурентов. Платят хорошо, но кто заказчик — тайна.",
                "Biotechnica тестирует новый наркотик на бездомных в зоне восстановления. Препарат делает людей послушными.",
                "Petrochem собирается свернуть поставки CHOOH2 в бедные районы — цены взлетят. В профсоюзах зреет бунт."
            ],
            legend: [
                "Старики в баре шепчутся, что Джонни Сильверхенд жив — его якобы видели в боевой зоне с серебряной рукой.",
                "Говорят, где-то в руинах старого города спрятан довоенный арсенал Morgan Blackhand'а. Ключ — в старой щепке.",
                "Ходят слухи, что Альт Каннингем всё ещё существует в сети и помогает нетраннерам, которые слишком глубоко залезли.",
                "Легенда гласит: в подвалах Arasaka Tower хранится ядерный заряд, который не взорвали. Кто-то знает код."
            ],
            tech: [
                "На чёрном рынке всплыли новые киберглаза с функцией X-ray. Технология слишком хороша, чтобы быть законной.",
                "Соло из пентауза рассказывал, что есть программа-призрак, которая взламывает кибердеки через старые сетевые порты.",
                "Говорят, один техник из Zhirafa создал нейроинтерфейс, позволяющий управлять дронами без разъёмов. Корпы охотятся за ним.",
                "В пустошах якобы упал экспериментальный AV с прототипом умной брони. Кто найдёт — тот неуязвим."
            ],
            gang: [
                "Тигриные когти готовят налёт на склад оружия Шестой улицы. Скоро начнётся мясо.",
                "Мальстрём набирает киберпсихов в свои ряды — платят имплантами. Опасно связываться, но бабло пахнет.",
                "В Бозо появился новый шут — он носит чёрный грим и жонглирует гранатами. Очень нестабильный тип.",
                "Железные прицелы воюют с Альдекальдо из-за маршрута через пустоши. Кочевники ищут наёмников."
            ],
            danger: [
                "В канализации под Уотсоном завелась тварь — похожа на кибер-крокодила. Трое мусорщиков пропали.",
                "Служба экстренной помощи перегружена: по городу бродит отряд соло с боевыми имплантами, они убивают всех подряд.",
                "В Горячей зоне активировалась старая оборонная система — автотурели стреляют во всё, что движется.",
                "Кто-то распространяет заражённый брейнданс — после его просмотра у людей отказывает память. NetWatch ищет источник."
            ]
        };

        let rumorType = type;
        let rumorText = "";
        let truthLevel = "";
        let hook = "";

        if (type === 'random') {
            const types = ['crime', 'corporate', 'legend', 'tech', 'gang', 'danger'];
            rumorType = types[Math.floor(Math.random() * types.length)];
        }

        const rumorList = rumors[rumorType] || rumors.crime;
        rumorText = rumorList[Math.floor(Math.random() * rumorList.length)];

        // Достоверность слуха
        const truthRoll = Math.random();
        if (truthRoll < 0.33) truthLevel = "правда (можно использовать как факт)";
        else if (truthRoll < 0.66) truthLevel = "полуправда (что-то искажено)";
        else truthLevel = "ложь (специальная дезинформация или ошибка)";

        // Генерация сюжетного крючка на основе слуха
        hook = this.generateHook(rumorType, rumorText);

        return {
            type: rumorType,
            text: rumorText,
            truthLevel,
            hook,
            raw: rumorText
        };
    }

    static generateHook(type, rumorText) {
        const hooks = {
            crime: [
                "Игроки могут попытаться выследить киллера, нанявшись к фиксеру, или сами стать следующей целью.",
                "Караван нуждается в охране; кочевники заплатят за помощь и информацию о грабителях.",
                "Фиксер просит вычислить мошенника, представившись потенциальной жертвой.",
                "Банды нанимают соло для силовой разборки — или можно предупредить мирных жителей."
            ],
            corporate: [
                "Корпорация ищет «независимых подрядчиков» для разведки лаборатории.",
                "Militech предлагает контракт на проникновение в систему конкурента (или это ловушка).",
                "Журналист просит помочь разоблачить эксперименты. Взамен — деньги и защита.",
                "Активисты хотят сорвать поставки топлива. Можно устроить диверсию или предотвратить её."
            ],
            legend: [
                "Поиски артефакта приводят в заброшенный бункер. Там ловушки, монстры или другие искатели.",
                "Кто-то объявляет награду за голову живого «призрака» из слуха. Герои могут спасти или убить.",
                "Запись с координатами тайника продаётся на чёрном рынке. Но это может быть ловушка.",
                "Старый нетраннер просит помочь связаться с Альт. Нужно войти в опасный участок сети."
            ],
            tech: [
                "Разработчика ищут корпоративные киллеры. Игроки могут спрятать его или сдать.",
                "Нетраннер хочет заполучить программу-призрак и заплатит за помощь в охоте.",
                "Место крушения AV известно только по слухам. Другие охотники уже в пути — гонка за технологией.",
                "Умная броня может считывать мысли владельца. Старые владельцы хотят её вернуть любой ценой."
            ],
            gang: [
                "Игроки могут встать на одну из сторон в войне банд, либо организовать перемирие.",
                "Банда нанимает соло для показательной акции устрашения.",
                "Главаря Мальстрёма нужно либо устранить, либо договориться о союзе.",
                "Кочевники просят найти предателей в своих рядах, которые сливают маршруты бандам."
            ],
            danger: [
                "Охота на тварь в канализации — опасная, но оплачиваемая работа от района.",
                "Психоотряд MAX-TAC просит помощи в захвате опасных киберпсихов (или они же и есть цель).",
                "Старые турели можно отключить через взлом или взрыв, но системы безопасности активны.",
                "Заражённый брейнданс может быть оружием конкурентов. Нужно найти распространителя."
            ]
        };
        const hookList = hooks[type] || hooks.crime;
        return hookList[Math.floor(Math.random() * hookList.length)];
    }

    static renderRumor(rumor) {
        const container = document.getElementById('rumorResult');
        if (!container) return;

        const level = String(rumor.truthLevel || '');
        let tone = 'danger';
        let truthLabel = 'Ложь';
        let truthClass = 'truth-false';
        let truthNote = level.replace(/^[^(]*\(?/, '').replace(/\)$/, '').trim();
        if (level.includes('полуправда')) {
            tone = 'warn';
            truthLabel = 'Полуправда';
            truthClass = 'truth-half';
        } else if (level.includes('правда')) {
            tone = 'ok';
            truthLabel = 'Правда';
            truthClass = 'truth-true';
        }
        if (!truthNote) truthNote = level;
        const typeMeta = {
            crime: { icon: 'search', label: 'Криминал' },
            corporate: { icon: 'briefcase', label: 'Корпорации' },
            legend: { icon: 'scrollText', label: 'Легенды улиц' },
            tech: { icon: 'cpu', label: 'Технологии' },
            gang: { icon: 'skull', label: 'Банды' },
            danger: { icon: 'zap', label: 'Опасности' }
        }[rumor.type] || { icon: 'messageSquare', label: this.translateType(rumor.type) };

        const html = `
            <article class="sw-card sw-rumor" data-tone="${tone}">
                <header class="sw-card-head">
                    <div class="sw-card-id">
                        <span class="tg-eyebrow">${icon('messageSquare', { size: 12 })} Уличный слух · ${this.escapeHtml(typeMeta.label)}</span>
                        <h4 class="sw-title sw-rumor-title">«${this.escapeHtml(rumor.text)}»</h4>
                    </div>
                    <div class="sw-rumor-side">
                        <span class="sw-badge sw-badge--tone sw-badge--truth ${truthClass}">${icon('mask', { size: 11 })} ${this.escapeHtml(truthLabel)}</span>
                        <span class="sw-badge">${icon(typeMeta.icon, { size: 11 })} ${this.escapeHtml(typeMeta.label)}</span>
                    </div>
                </header>
                <div class="sw-card-body">
                    <p class="sw-rumor-truth-note">${icon(tone === 'ok' ? 'check' : tone === 'warn' ? 'info' : 'zap', { size: 12 })} <span><strong>Достоверность:</strong> ${this.escapeHtml(truthNote)}</span></p>
                    <section class="sw-hook">
                        <h5 class="sw-panel-label">${icon('lightbulb', { size: 13 })} Сюжетный крючок</h5>
                        <p>${this.escapeHtml(rumor.hook)}</p>
                    </section>
                </div>
                <footer class="sw-card-foot">
                    <span class="sw-footnote">${icon('messageSquare', { size: 11 })} Слушайте, о чём шепчутся в барах Найт-Сити</span>
                </footer>
            </article>
        `;
        container.innerHTML = html;
    }

    static translateType(type) {
        const map = {
            crime: "🕵️ Криминал",
            corporate: "🏢 Корпорации",
            legend: "📜 Легенды улиц",
            tech: "🔧 Технологии",
            gang: "💀 Банды",
            danger: "⚠️ Опасности"
        };
        return map[type] || type;
    }

    static copyToClipboard() {
        const container = document.getElementById('rumorResult');
        if (!container || !container.innerText) return;
        const text = container.innerText;
        navigator.clipboard.writeText(text).then(() => alert('Слух скопирован в буфер обмена!'));
    }

    static escapeHtml(str) {
        if (!str) return '';
        return str.replace(/[&<>]/g, function(m) {
            if (m === '&') return '&amp;';
            if (m === '<') return '&lt;';
            if (m === '>') return '&gt;';
            return m;
        });
    }
}