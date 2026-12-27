// modules/gm/encounter-generator.js
import { icon } from '../ui/icons.js';
import { escapeHtml } from './npc-rules.js';
import { openNpcLink, buildEncounterContext } from './npc-link.js';

const TIME_LABELS = { day: 'День', evening: 'Вечер', night: 'Ночь' };
const ZONE_LABELS = {
    corporate: 'Корпоративная',
    moderate: 'Умеренная',
    combat: 'Боевая',
    hot: 'Горячая'
};
const THREAT_TONES = {
    'Нет': 'neutral',
    'Низкая': 'ok',
    'Средняя': 'warn',
    'Высокая': 'high',
    'Очень высокая': 'extreme'
};

// Пул встреч: у записи может быть ограничение по времени суток (time).
const POOLS = {
    corporate: [
        { title: 'Патруль NCPD', threat: 'Низкая', time: ['day', 'evening', 'night'], description: 'Патруль из {pc} офицеров в кевларе: штурмовые винтовки, очень тяжёлые пистолеты, тяжёлые дубинки. Остановят, проверят документы и прогонят с территории.' },
        { title: 'Корпоративная охрана', threat: 'Низкая', time: ['day', 'evening', 'night'], description: '{pc} охранников в лёгком арморджеке с ПП. Патрулируют периметр и вежливо, но твёрдо просят покинуть частную территорию.' },
        { title: 'Техники', threat: 'Нет', time: ['day', 'evening'], description: 'Бригада из {pc} техников с дробовиками в кевларовых жилетах чинит городскую инфраструктуру. Могут подсказать, где что сломано.' },
        { title: 'Частный детектив', threat: 'Низкая', time: ['day', 'evening', 'night'], description: 'Вооружён очень тяжёлым пистолетом и дубинкой, в среднем арморджеке. Следит за кем-то и не любит лишних свидетелей.' },
        { title: 'Корпораты', threat: 'Низкая', time: ['day', 'evening'], description: '{pc} сотрудников в костюмах с кевларом и средними пистолетами. Ловят такси и обсуждают слияния — лёгкая добыча для уличных банд.' },
        { title: 'Медиа', threat: 'Низкая', time: ['day', 'evening'], description: 'Съёмочная группа из 2 человек снимает сюжет о жизни корпоратов. Могут втянуть прохожих в конфликт ради кадра.' },
        { title: 'Trauma Team', threat: 'Средняя', time: ['day', 'evening', 'night'], description: 'AV-4 садится рядом, медики в броне помогают раненым. Могут принять отряд за участников перестрелки.' },
        { title: 'Курьер капсульной почты', threat: 'Нет', time: ['day', 'evening'], description: 'Дрон-курьер сбивается с маршрута и застревает в толпе. В посылке — что-то дорогое и явно не для чужих глаз.' },
        { title: 'Ночная смена уборщиков', threat: 'Нет', time: ['evening', 'night'], description: 'Несколько уборщиков в корпоративных комбинезонах вывозят мусор из башни. Болтливы, если предложить им выпить.' },
        { title: 'Пьяные топ-менеджеры', threat: 'Низкая', time: ['evening', 'night'], description: 'Компания корпоратов выходит из дорогого бара. Охрана рядом, но кошельки и чипы остаются без присмотра.' },
        { title: 'Корпоративный патруль AV', threat: 'Средняя', time: ['night'], description: 'Боевой AV с прожектором кружит над кварталом. Один из {pc} охранников на борту сканирует улицы в поисках нарушителей комендантского часа.' },
        { title: 'Нетраннер-одиночка', threat: 'Средняя', time: ['night'], description: 'Хакер в капюшоне подключается к уличному терминалу. За ним уже идут корпоративные ищейки — и вас могут принять за соучастников.' }
    ],
    moderate: [
        { title: 'Местные жители', threat: 'Низкая', time: ['day', 'evening'], description: 'Двое молодых спорят о ценах на CHOOH2. Их могут ограбить бандиты ({pc} чел) или пристать уличные проповедники.' },
        { title: 'Уличный торговец', threat: 'Нет', time: ['day', 'evening'], description: 'Лоток с едой из синтетики и контрабандными стимуляторами. Знает все слухи района и охотно ими торгует.' },
        { title: 'Мусорщики', threat: 'Средняя', time: ['day', 'evening', 'night'], description: '{pc} мусорщиков с ножами и очень тяжёлыми пистолетами. Клянчат деньги или пытаются ограбить зазевавшегося прохожего.' },
        { title: 'Банда бустеров (Пираньи)', threat: 'Средняя', time: ['evening', 'night'], description: '{pc} бустеров с очень тяжёлыми пистолетами и царапками. Прессуют лёгкую добычу и ищут повод для драки.' },
        { title: 'Уличные панки', threat: 'Средняя', time: ['day', 'evening', 'night'], description: '{pc} панков с ножами и дубинками, без брони. Громкие, наглые и нападают первыми, если видят численный перевес.' },
        { title: 'Культисты', threat: 'Средняя', time: ['day', 'evening', 'night'], description: '{pc} культистов с ножами, дубинками и тяжёлыми пистолетами. Проповедуют на углу, а при отказе послушать могут напасть.' },
        { title: 'Восстановители', threat: 'Низкая', time: ['day', 'evening'], description: '{pc} рабочих и бригадир подключают здание к городской сети. У них есть инструменты, схемы и доступ к распределительному щиту.' },
        { title: 'Кочевнический фургон', threat: 'Низкая', time: ['day', 'evening'], description: 'Семья кочевников торгует очищенной водой и запчастями. Подозрительны к чужакам, но уважают честную сделку.' },
        { title: 'Ночной таксист', threat: 'Нет', time: ['evening', 'night'], description: 'Старый водитель такси колесит по району в поисках клиентов. За небольшую плату знает, где искать нужных людей.' },
        { title: 'Скавенджеры', threat: 'Средняя', time: ['evening', 'night'], description: 'Шайка из {pc} мародёров разбирает брошенный корпус на запчасти. Не любят конкурентов и нападают без лишних слов.' },
        { title: 'Пьяная драка у бара', threat: 'Средняя', time: ['evening', 'night'], description: '{pc} посетителей бара выясняют отношения на улице. Через пару минут к ним присоединяются все, кто был внутри.' },
        { title: 'Похищение человека', threat: 'Высокая', time: ['evening', 'night'], description: 'Группа из {pc} вымогателей затаскивает должника в фургон. Вмешательство может спасти человека или сделать вас следующей целью.' }
    ],
    combat: [
        { title: 'Банда бустеров (Железные прицелы)', threat: 'Высокая', time: ['day', 'evening', 'night'], description: '{pc} бустеров с ПП, кибероптикой и имплантами-ускорителями. Ищут драки и не отступают без крови.' },
        { title: 'Боевая группа кочевников', threat: 'Средняя', time: ['day', 'evening', 'night'], description: '{pc} кочевников в коже, с арбалетами, ножами и очень тяжёлыми пистолетами. Защищают караван и не доверяют горожанам.' },
        { title: 'Торговцы оружием', threat: 'Средняя', time: ['day', 'evening', 'night'], description: 'Двое посредников с кейсом стволов ждут покупателя в подворотне. Сделка вот-вот сорвётся из-за лишних свидетелей.' },
        { title: 'Наёмники без контракта', threat: 'Высокая', time: ['day', 'evening', 'night'], description: '{pc} соло в тяжёлом арморджеке с дробовиками и винтовками. Скучают между заказами и легко берутся за грязную работу.' },
        { title: 'Караван с контрабандой', threat: 'Высокая', time: ['day', 'evening', 'night'], description: '{pc} соло с очень тяжёлыми пистолетами и дробовиками разгружают контрабанду в старом гараже.' },
        { title: 'Уличная перестрелка', threat: 'Высокая', time: ['evening', 'night'], description: 'Две банды численностью по {pc} перестреливаются из-за угла. Городские службы уже едут, но случайным пулям всё равно.' },
        { title: 'Скавенджеры с техникой', threat: 'Средняя', time: ['day', 'evening'], description: '{pc} мародёров тащат украденный генератор. Их прикрывает старый боевой дрон, который вот-вот сядет.' },
        { title: 'Патруль NCPD', threat: 'Средняя', time: ['day', 'evening', 'night'], description: 'Вооружённый отряд из {pc} офицеров в тяжёлом арморджеке. Проверяют всех, кто выглядит слишком вооружённым.' },
        { title: 'Охрана склада', threat: 'Средняя', time: ['day', 'evening', 'night'], description: '{pc} охранников с ПП патрулируют склад с дорогим товаром. У них есть связь с хозяином и право применять оружие.' },
        { title: 'Засада у моста', threat: 'Высокая', time: ['night'], description: 'Группа из {pc} налётчиков перекрыла мост и обирает всех, кто едет в этот час. Стреляют первыми.' },
        { title: 'Киберпсих-одиночка', threat: 'Очень высокая', time: ['evening', 'night'], description: 'Перегруженный имплантами человек громит машины посередине улицы. У него боевая рука и полное отсутствие тормозов.' },
        { title: 'Ночной рейд MAX-TAC', threat: 'Очень высокая', time: ['night'], description: 'Отряд психоохотников из {pc} бойцов зачищает квартал от киберпсихов. Всё, что движется без опознавательного сигнала, для них цель.' }
    ],
    hot: [
        { title: 'Киберпсих', threat: 'Очень высокая', time: ['day', 'evening', 'night'], description: 'Бывший соло с боевыми имплантами идёт по улице, разговаривая с невидимыми голосами. Любая искра может превратить его в машину для убийства.' },
        { title: 'Группа MAX-TAC', threat: 'Очень высокая', time: ['day', 'evening', 'night'], description: 'Отряд из {pc} психоохотников в полной броне идёт по следу киберпсиха. Не советуем оказываться на линии огня.' },
        { title: 'Банда Мальстрём', threat: 'Высокая', time: ['evening', 'night'], description: '{pc} киберпсихов с цепными клинками и имплантами-ускорителями. В их рядах свои правила, и чужакам там не место.' },
        { title: 'Старые турели', threat: 'Высокая', time: ['day', 'evening', 'night'], description: 'Активировалась довоенная оборонная система: автотурели стреляют во всё, что движется в радиусе квартала.' },
        { title: 'Скавенджеры с дронами', threat: 'Средняя', time: ['day', 'evening', 'night'], description: '{pc} мародёров с самодельными дронами разбирают руины. Дроны вооружены и настроены стрелять без предупреждения.' },
        { title: 'Контрабандисты', threat: 'Высокая', time: ['day', 'evening', 'night'], description: 'Вооружённый конвой из {pc} человек перевозит ящики с CHOOH2 через развалины. За грузом уже идёт охота.' },
        { title: 'Беглый корпорат с охраной', threat: 'Высокая', time: ['day', 'evening', 'night'], description: 'Менеджер Arasaka с чемоданом данных и {pc} телохранителями пытается выбраться из города. Его ищут и коллеги, и банды.' },
        { title: 'Свалка тел', threat: 'Средняя', time: ['day', 'evening'], description: 'Бригада из {pc} мусорщиков находит свежие тела в канаве. На трупах — метки корпоративных убийц.' },
        { title: 'Вооружённые ополченцы', threat: 'Средняя', time: ['day', 'evening', 'night'], description: '{pc} местных с дробовиками и самодельной бронёй патрулируют руины. Они защищают свои дома и не любят незнакомцев.' },
        { title: 'Охота на тварь', threat: 'Высокая', time: ['night'], description: 'Группа из {pc} охотников с огнемётами идёт в канализацию за кибер-крокодилом. С ними можно пойти или перехватить добычу.' },
        { title: 'Киберпсихи-налётчики', threat: 'Очень высокая', time: ['night'], description: '{pc} бойцов на боевых имплантах громят аптеку и всё вокруг. Похоже, у них уже нет никаких тормозов.' },
        { title: 'Ночной патруль Militech', threat: 'Очень высокая', time: ['night'], description: 'Бронемашина и {pc} солдат Militech зачищают сектор от чужих. На предупреждение не отвечают — только огнём.' }
    ]
};

export class EncounterGenerator {
    static generate() {
        const timeEl = document.getElementById('encounterTime');
        const zoneEl = document.getElementById('encounterZone');
        const time = timeEl?.value || 'day';
        const zone = zoneEl?.value || 'corporate';
        const roll = Math.floor(Math.random() * 100) + 1;

        let pc = 4;
        const playerInput = document.getElementById('playerCountForEncounter');
        if (playerInput) {
            const parsed = parseInt(playerInput.value, 10);
            if (Number.isFinite(parsed)) pc = Math.max(1, Math.min(20, parsed));
        }

        const encounter = this.pickEncounter(zone, time, roll, pc) || {
            title: 'Обычная встреча',
            description: 'Ничего особенного.',
            threat: 'Нет'
        };
        encounter.time = time;
        encounter.zone = zone;
        encounter.pc = pc;
        this.renderEncounter(encounter, roll);
        return encounter;
    }

    static pickEncounter(zone, time, roll, pc) {
        const pool = (POOLS[zone] || POOLS.corporate).filter(item => !item.time || item.time.includes(time));
        const list = pool.length ? pool : POOLS.corporate;
        const index = Math.max(0, Math.min(list.length - 1, Math.floor(((roll - 1) / 100) * list.length)));
        const raw = list[index];
        const safePc = Math.max(1, parseInt(pc, 10) || 4);
        return {
            title: raw.title,
            description: raw.description.replace(/\{pc\}/g, safePc),
            threat: raw.threat
        };
    }

    // Совместимость с прежними вызовами
    static getCorporateDay(roll, pc) { return this.pickEncounter('corporate', 'day', roll, pc); }
    static getCorporateEvening(roll, pc) { return this.pickEncounter('corporate', 'evening', roll, pc); }
    static getCorporateNight(roll, pc) { return this.pickEncounter('corporate', 'night', roll, pc); }
    static getModerateDay(roll, pc) { return this.pickEncounter('moderate', 'day', roll, pc); }
    static getModerateEvening(roll, pc) { return this.pickEncounter('moderate', 'evening', roll, pc); }
    static getModerateNight(roll, pc) { return this.pickEncounter('moderate', 'night', roll, pc); }
    static getCombatDay(roll, pc) { return this.pickEncounter('combat', 'day', roll, pc); }
    static getCombatEvening(roll, pc) { return this.pickEncounter('combat', 'evening', roll, pc); }
    static getCombatNight(roll, pc) { return this.pickEncounter('combat', 'night', roll, pc); }
    static getHotDay(roll, pc) { return this.pickEncounter('hot', 'day', roll, pc); }
    static getHotEvening(roll, pc) { return this.pickEncounter('hot', 'evening', roll, pc); }
    static getHotNight(roll, pc) { return this.pickEncounter('hot', 'night', roll, pc); }

    static renderEncounter(encounter, roll) {
        const container = document.getElementById('encounterResult');
        if (!container) return;
        const tone = THREAT_TONES[encounter.threat] || 'neutral';
        const time = encounter.time || 'day';
        const zone = encounter.zone || 'corporate';
        const pc = encounter.pc || 4;
        const timeLabel = TIME_LABELS[time] || time;
        const zoneLabel = ZONE_LABELS[zone] || zone;
        const title = escapeHtml(encounter.title);
        const description = escapeHtml(encounter.description);
        const threat = escapeHtml(encounter.threat);

        container.innerHTML = `
            <article class="sw-card sw-encounter" data-tone="${tone}">
                <header class="sw-card-head">
                    <div class="sw-card-id">
                        <span class="tg-eyebrow">${icon('mapPin', { size: 12 })} Случайная встреча</span>
                        <h4 class="sw-title">${title}</h4>
                        <div class="sw-badges">
                            <span class="sw-badge">${icon('eye', { size: 11 })} ${escapeHtml(timeLabel)}</span>
                            <span class="sw-badge">${icon('map', { size: 11 })} ${escapeHtml(zoneLabel)} зона</span>
                            <span class="sw-badge">${icon('users', { size: 11 })} Игроков: ${pc}</span>
                        </div>
                    </div>
                    <div class="sw-encounter-side">
                        <span class="sw-badge sw-badge--threat">${icon('target', { size: 11 })} Угроза: ${threat}</span>
                        <span class="sw-roll" title="Результат броска d100">d100 = ${roll}</span>
                    </div>
                </header>
                <div class="sw-card-body">
                    <p class="sw-lead">${description}</p>
                </div>
                <footer class="sw-card-foot">
                    <span class="sw-footnote">Бросок d100: ${roll} · ${escapeHtml(zoneLabel)} зона, ${escapeHtml(timeLabel.toLowerCase())}</span>
                    <div class="sw-foot-actions">
                        <button type="button" class="na-btn na-btn--small na-btn--ghost sw-btn npc-link-btn" title="Открыть генератор NPC с участниками этой встречи">${icon('link', { size: 13 })} NPC из встречи</button>
                        <button type="button" class="na-btn na-btn--small na-btn--accent sw-btn reroll-encounter-btn">${icon('refresh', { size: 13 })} Другая встреча</button>
                    </div>
                </footer>
            </article>
        `;
        container.querySelector('.reroll-encounter-btn')?.addEventListener('click', () => this.generate());
        container.querySelector('.npc-link-btn')?.addEventListener('click', () => {
            openNpcLink(buildEncounterContext(encounter));
        });
    }
}
