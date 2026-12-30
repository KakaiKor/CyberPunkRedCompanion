// modules/gm/story-director.js
// Собирает связный сценарий: контракт -> тема -> антагонист -> ключевые NPC ->
// локации/улики/предметы -> враги -> биты -> кульминация -> развязка -> встречи.
// Все элементы одного сценария ссылаются друг на друга, а не выбираются независимо.
import { AdvancedContractGenerator } from './advanced-contract-generator.js';
import { EncounterGenerator } from './encounter-generator.js';
import { NPCGenerator } from './npc-generator.js';
import { randomPersonName } from './npc-rules.js';

import { STORY_DEVELOPMENTS } from '../../data/story-developments.js';
import { STORY_CLIFFHANGERS } from '../../data/story-cliffhangers.js';
import { STORY_CLIMAXES } from '../../data/story-climaxes.js';
import { STORY_RESOLUTIONS } from '../../data/story-resolutions.js';
import { STORY_TWISTS } from '../../data/story-twists.js';
import { STORY_NPCS } from '../../data/story-npcs.js';
import { STORY_LOCATIONS } from '../../data/story-locations.js';
import { STORY_CLUES } from '../../data/story-clues.js';
import { STORY_ITEMS } from '../../data/story-items.js';
import { STORY_ENEMIES } from '../../data/story-enemies.js';

const OBJECT_TARGET_RE = /прототип|имплант|образц|кибердек|ноутбук|архив|плат|чертеж|файл|документ|данн|оружие|артефакт|криптоключ|пароль|ключ-карт|список|отчёт|отчет|схем|груз|антиквариат|CHOOH2|труп|лаборатор|тайник|объект|баз[уы]|точк[уи] доступа|систем[уы]|сеть|караван/i;
const PERSON_TARGET_RE = /учён|учен|свидетел|предател|лидер|шпион|конкурент|киберпсих|информатор|менеджер|агент|судь|журналист|коллег|дипломат|вор|хакер|соло|человек|заложник|vip|персон|исследовател|мстител|должник|бустер|бандит|кочев|охранник|пилот|инженер|техник|член семьи/i;

const TARGET_ROLE_LABELS = {
    'похищенного учёного': 'Похищенный учёный',
    'свидетеля обвинения': 'Свидетель обвинения',
    'ценный прототип': 'Ценный прототип',
    'члена семьи': 'Член семьи',
    'предателя': 'Предатель',
    'имплант с данными': 'Имплант с данными',
    'заложника': 'Заложник',
    'исследовательские образцы': 'Исследовательские образцы',
    'кибердеку с чёрным льдом': 'Кибердека с чёрным льдом',
    'ноутбук с финансами': 'Ноутбук с финансами',
    'архивы корпорации': 'Архивы корпорации',
    'дипломата': 'Дипломат',
    'материнскую плату с чипом': 'Материнская плата с чипом',
    'корпоративного шпиона': 'Корпоративный шпион',
    'лидера банды': 'Лидер банды',
    'свидетеля': 'Свидетель',
    'цель из списка': 'Цель из списка',
    'конкурента': 'Конкурент',
    'киберпсиха': 'Киберпсих',
    'информатора': 'Информатор',
    'нелояльного менеджера': 'Нелояльный менеджер',
    'двойного агента': 'Двойной агент',
    'судью': 'Судья',
    'журналиста-расследователя': 'Журналист-расследователь',
    'бывшего коллегу': 'Бывший коллега',
    'VIP-персону': 'VIP-персона',
    'караван с грузом': 'Караван с грузом',
    'объект': 'Объект',
    'тайник с уликами': 'Тайник с уликами',
    'базу повстанцев': 'База повстанцев',
    'точку доступа к сети': 'Точка доступа к сети',
    'лабораторию': 'Лаборатория'
};

const THEME_TAGS = {
    corporate: 'корпоративный',
    street: 'уличный',
    nomad: 'кочевник',
    law: 'законник',
    tech: 'техно',
    media: 'медиа',
    horror: 'хоррор'
};

const THEME_KEYWORDS = {
    corporate: [/корпорац|arasaka|милитех|militech|biotechnica|petrochem|ziggurat|zhirafa|trauma team|офис|штаб|небоскр|лаборатор|бункер|корпорат|правительств|netwatch|европ|неосовет|посольств|совет|мегабашн/i, 1],
    street: [/улич|банда|мальстр|мальстрем|тигрин|якудза|синдикат|бустер|шест(ая|ой) улиц|фиксер|доки|склад|подворот|боевая зона|метро|рынок|клуб|посмерт|криминал|контрабанд|докер|труп|картель/i, 1],
    nomad: [/кочев|альдекальдо|пустош|караван|трасса|wast|рейдер|кларн|теллас/i, 1],
    law: [/ncpd|полиц|закон|правительств|судь|суд |max-tac|психоотряд|психоохот|свидетел|детектив|посольств|европ|неосовет/i, 1],
    tech: [/техно|хакер|нетраннер|данн|сервер|сеть|датапул|дата-|имплант|прототип|учён|учен|биотех|biotechnica|дрон|турел|робот|ии\b|чип|кибердек|электрон/i, 1],
    media: [/медиа|журналист|network 54|рокербой|политическ|репутац|слух|общественн|пропаганд|пиар|эфир/i, 1],
    horror: [/киберпсих|культ|хоррор|радиац|горяч|руин|заброш|мусорщ|эпидем|чум|тварь|аномал/i, 1]
};

const THEME_ORDER = ['corporate', 'street', 'tech', 'law', 'nomad', 'media', 'horror'];

const CODENAME_ADJ = ['Тихий', 'Стеклянный', 'Полуночный', 'Красный', 'Мёртвый', 'Слепой', 'Сломанный', 'Чёрный', 'Последний', 'Железный', 'Голодный', 'Пыльный', 'Ледяной', 'Ржавый', 'Дикий', 'Бумажный', 'Солёный', 'Огненный', 'Немой', 'Оловянный', 'Мокрый', 'Гулкий', 'Острый', 'Короткий', 'Северный', 'Костяной', 'Медный', 'Ночной', 'Пустой', 'Серый', 'Тонкий', 'Тяжёлый', 'Холодный', 'Чужой', 'Ядовитый', 'Бархатный', 'Вольный', 'Двойной', 'Каменный', 'Лишний'];
const CODENAME_NOUN = ['Гром', 'Волк', 'Конвой', 'Фонарь', 'Канал', 'Тигр', 'Компас', 'Кристалл', 'Шёпот', 'Протокол', 'Рассвет', 'Якорь', 'Мотылёк', 'Клинок', 'Дозор', 'Прилив', 'След', 'Маяк', 'Шторм', 'Предел', 'Ключ', 'Шлюз', 'Вектор', 'Свидетель', 'Обрыв', 'Ярус', 'Сектор', 'Контур', 'Двигатель', 'Пепел', 'Призрак', 'Тупик', 'Рубеж', 'Осколок', 'Глушитель', 'Пропуск', 'Разлом', 'Счёт', 'Патруль', 'Курьер'];

const TONE_TAGS = {
    'нуар': ['нуар', 'мистерия', 'детектив', 'интрига', 'напряжение'],
    'noir': ['нуар', 'мистерия', 'детектив', 'интрига', 'напряжение'],
    'кибер-экшн': ['экшн', 'бой', 'погоня', 'скорость', 'тактика', 'опасность'],
    'cyber-action': ['экшн', 'бой', 'погоня', 'скорость', 'тактика', 'опасность'],
    'хоррор': ['хоррор', 'выживание', 'напряжение', 'неожиданность', 'фанатик'],
    'horror': ['хоррор', 'выживание', 'напряжение', 'неожиданность', 'фанатик'],
    'корпоративная драма': ['корпоративный', 'интрига', 'социальный', 'драма'],
    'corporate': ['корпоративный', 'интрига', 'социальный', 'драма'],
    'уличный': ['уличный', 'криминал', 'социальный', 'экшн', 'напряжение'],
    'street': ['уличный', 'криминал', 'социальный', 'экшн', 'напряжение']
};

const THEME_LOCATION_TAGS = {
    corporate: ['корпоративный', 'интрига', 'техно'],
    street: ['уличный', 'криминал', 'экшн'],
    nomad: ['кочевник', 'приключение', 'выживание'],
    law: ['законник', 'криминал', 'корпоративный'],
    tech: ['техно', 'корпоративный', 'скрытность'],
    media: ['социальный', 'интрига', 'уличный'],
    horror: ['хоррор', 'выживание', 'исследование']
};

const CONTACT_ALTERNATES = {
    corporate: ['npc_korp_1', 'npc_korp_2', 'npc_korp_3', 'npc_korp_4', 'npc_korp_5', 'npc_korp_6', 'npc_ul_4'],
    street: ['npc_ul_1', 'npc_ul_2', 'npc_ul_4', 'npc_ul_5', 'npc_ul_6'],
    nomad: ['npc_koch_1', 'npc_koch_2', 'npc_koch_3'],
    law: ['npc_pol_1', 'npc_pol_2', 'npc_pol_3'],
    media: ['npc_med_1', 'npc_med_2', 'npc_rok_1', 'npc_rok_2', 'npc_ul_4'],
    tech: ['npc_tech_1', 'npc_tech_2', 'npc_ul_2', 'npc_korp_5'],
    horror: ['npc_ul_3', 'npc_pol_2', 'npc_naem_1', 'npc_ul_6']
};

const SAFE_SPOT_BY_THEME = {
    corporate: 'loc_bar_3',
    street: 'loc_bar_1',
    nomad: 'loc_wast_2',
    law: 'loc_bar_1',
    tech: 'loc_under_1',
    media: 'loc_bar_1',
    horror: 'loc_under_1'
};

const LOCATION_MATCHERS = [
    [/заброшенн.*arasaka|комплекс.*arasaka|завод.*arasaka/i, 'loc_ind_2'],
    [/biotechnica|лаборатор/i, 'loc_corp_2'],
    [/ziggurat|офис/i, 'loc_corp_3'],
    [/небоскр|башн|корпоративн/i, 'loc_corp_1'],
    [/док[аи]|порт|кораб/i, 'loc_ind_1'],
    [/склад/i, 'loc_ind_3'],
    [/караван/i, 'loc_wast_2'],
    [/пустош|трасс|wast/i, 'loc_wast_1'],
    [/бункер.*militech|бункер/i, 'loc_under_2'],
    [/метро|тоннел/i, 'loc_under_1'],
    [/горяч|руин|радиац/i, 'loc_dang_1'],
    [/подворот|боев.*зон|баррикад/i, 'loc_dang_2'],
    [/особняк|уэстбрук|представительск/i, 'loc_res_2'],
    [/конапт|квартир|уотсон/i, 'loc_res_1'],
    [/посмерт/i, 'loc_bar_1'],
    [/тотентанц/i, 'loc_bar_2'],
    [/атлантид/i, 'loc_bar_3']
];

const CLIENT_CONTACT_RULES = [
    [/biotechnica|учён|учен|исследовател/i, 'npc_korp_2'],
    [/petrochem/i, 'npc_korp_4'],
    [/arasaka/i, 'npc_korp_1'],
    [/militech|trauma team|правительств|европ|неосовет|посольств|netwatch|психоотряд/i, 'npc_korp_3'],
    [/кочев|альдекальдо/i, 'npc_koch_1'],
    [/банда|мальстр|мальстрем|тигрин|якудза|шест(ая|ой) ул/i, 'npc_ul_1'],
    [/фиксер|коллекционер|музей|бизнесмен|частн|криминал|синдикат|контрабанд|культ|эко|докер/i, 'npc_ul_4'],
    [/хакер|нетраннер/i, 'npc_ul_2'],
    [/рокербой/i, 'npc_rok_1'],
    [/медиа|журнал|network|политическ|парти/i, 'npc_med_1'],
    [/техно|ziggurat|zhirafa|оружейн/i, 'npc_tech_1']
];

const TARGET_NPC_RULES = [
    [/учён|учен|исследовател|biotechnica|лаборатор/i, 'npc_korp_2'],
    [/свидетел|журналист/i, 'npc_med_1'],
    [/караван|кочев/i, 'npc_koch_1'],
    [/лидер банды|бустер|гангстер/i, 'npc_ul_1'],
    [/информатор|хакер|нетраннер/i, 'npc_ul_2'],
    [/охранник|телохранитель/i, 'npc_korp_3'],
    [/соло|наёмник|наемник|киллер|убийца|мстител/i, 'npc_naem_1'],
    [/врач|рипердок|хирург/i, 'npc_ul_3'],
    [/фиксер|посредник/i, 'npc_ul_4'],
    [/предател|менеджер|дипломат|судь|чиновник|коллег/i, 'npc_korp_1']
];

const ALLY_POOLS = {
    corporate: ['npc_naem_1', 'npc_ul_2', 'npc_naem_2', 'npc_tech_1', 'npc_pol_1', 'npc_korp_5', 'npc_korp_6', 'npc_ul_5'],
    street: ['npc_naem_2', 'npc_ul_2', 'npc_ul_3', 'npc_tech_1', 'npc_ul_4', 'npc_ul_5', 'npc_ul_6', 'npc_rok_2'],
    nomad: ['npc_koch_2', 'npc_tech_1', 'npc_naem_1', 'npc_pol_1', 'npc_koch_3', 'npc_naem_3'],
    law: ['npc_pol_1', 'npc_ul_4', 'npc_naem_2', 'npc_ul_2', 'npc_pol_3', 'npc_ul_6', 'npc_naem_3'],
    tech: ['npc_tech_1', 'npc_ul_2', 'npc_naem_2', 'npc_korp_2', 'npc_tech_2', 'npc_korp_5', 'npc_ul_5'],
    media: ['npc_ul_4', 'npc_rok_1', 'npc_ul_2', 'npc_naem_2', 'npc_med_2', 'npc_rok_2', 'npc_ul_6'],
    horror: ['npc_naem_1', 'npc_naem_2', 'npc_ul_3', 'npc_pol_2', 'npc_ul_6', 'npc_pol_3', 'npc_tech_2', 'npc_naem_3']
};

const ANTAGONIST_ROLES = {
    corporate: {
        easy: ['Начальник охраны объекта', 'Куратор службы безопасности'],
        medium: ['Начальник службы безопасности', 'Старший инспектор корпоративной безопасности'],
        hard: ['Корпоративный убийца', 'Командир ударного отряда', 'Офицер спецопераций'],
        deadly: ['Директор по особым поручениям', 'Член совета директоров', 'Куратор чёрных проектов']
    },
    street: {
        easy: ['Лидер банды', 'Бригадир уличной шайки'],
        medium: ['Лидер банды', 'Хозяин района', 'Криминальный посредник'],
        hard: ['Криминальный авторитет', 'Глава синдиката', 'Воротила чёрного рынка'],
        deadly: ['Криминальный авторитет', 'Теневой правитель района', 'Босс организованной преступности']
    },
    nomad: {
        easy: ['Лидер рейдеров', 'Атаман дорожной шайки'],
        medium: ['Вождь конкурирующего клана', 'Хан стоянки'],
        hard: ['Вождь конкурирующего клана', 'Полевой командир клана'],
        deadly: ['Лидер рейдеров пустошей', 'Барон пустошей', 'Хан объединённых кланов']
    },
    law: {
        easy: ['Продажный офицер NCPD', 'Сержант с грязными руками'],
        medium: ['Командир спецотряда', 'Начальник смены NCPD'],
        hard: ['Командир MAX-TAC', 'Офицер психоотряда'],
        deadly: ['Начальник тайной полиции', 'Куратор программы «Чёрный занавес»', 'Комиссар NCPD']
    },
    tech: {
        easy: ['Охранник серверной', 'Сетевой администратор'],
        medium: ['Теневой нетраннер', 'Куратор дата-центра'],
        hard: ['Руководитель проекта', 'Главный архитектор сети'],
        deadly: ['Хакер-кукловод', 'Куратор ДатаПула', 'Теневой директор Ziggurat']
    },
    media: {
        easy: ['Корпоративный продюсер', 'Редактор отдела скандалов'],
        medium: ['Медиа-магнат', 'Ведущий политического шоу'],
        hard: ['Закулисный кукловод', 'Куратор информационной кампании'],
        deadly: ['Кукловод общественного мнения', 'Владелец медиаимперии', 'Теневой спонсор выборов']
    },
    horror: {
        easy: ['Лидер мусорщиков', 'Смотритель руин'],
        medium: ['Глава культа', 'Проповедник подполья'],
        hard: ['Киберпсих', 'Инквизитор культа'],
        deadly: ['Киберпсих-альфа', 'Пророк Чёрного Пламени', 'Повелитель руин']
    }
};

const ANTAGONIST_THREAT = { easy: 'Lieutenant', medium: 'Mini-Boss', hard: 'Boss', deadly: 'Boss' };

const DEV_POOLS = {
    extraction: ['dev_taynaya_vstrecha', 'dev_ulika', 'dev_skrytoe_nablyudenie', 'dev_dobycha_informatsii', 'dev_nayti_soyuznika', 'dev_predatelstvo', 'dev_podstavili', 'dev_raskrytaya_slabost', 'dev_raskrytoe_preimushchestvo', 'dev_otstuplenie', 'dev_peregovory', 'dev_rezkiy_povorot', 'dev_preduprezhdenie', 'dev_oshibka_lichnosti', 'dev_pokazanie_svidetelya', 'dev_skrytyy_klad', 'dev_strannye_soyuzniki', 'dev_spasenie', 'dev_obman_soyuznika', 'dev_taynyy_konkurent'],
    elimination: ['dev_skrytoe_nablyudenie', 'dev_ulika', 'dev_dobycha_informatsii', 'dev_nayti_soyuznika', 'dev_predvoshishchenie', 'dev_raskrytaya_slabost', 'dev_predatelstvo', 'dev_podstavili', 'dev_otstuplenie', 'dev_raskrytoe_preimushchestvo', 'dev_peregovory', 'dev_taynaya_vstrecha', 'dev_mest', 'dev_ne_to', 'dev_oshibka_lichnosti', 'dev_strannye_soyuzniki', 'dev_obvinenie_v_predatelstve', 'dev_taynyy_konkurent', 'dev_pokazanie_svidetelya', 'dev_preduprezhdenie'],
    protection: ['dev_taynaya_vstrecha', 'dev_predvoshishchenie', 'dev_predatelstvo', 'dev_podstavili', 'dev_sabotazh', 'dev_raskrytaya_slabost', 'dev_soyuz', 'dev_peregovory', 'dev_dobycha_informatsii', 'dev_ulika', 'dev_tehnologicheskiy_sboy', 'dev_nayti_soyuznika', 'dev_strannye_soyuzniki', 'dev_obvinenie_v_predatelstve', 'dev_pokazanie_svidetelya', 'dev_oshibka_lichnosti', 'dev_preduprezhdenie', 'dev_spasenie'],
    theft: ['dev_skrytoe_nablyudenie', 'dev_dobycha_informatsii', 'dev_ulika', 'dev_golovolomka', 'dev_taynaya_vstrecha', 'dev_sabotazh', 'dev_predatelstvo', 'dev_podstavili', 'dev_raskrytoe_preimushchestvo', 'dev_otstuplenie', 'dev_diversiya', 'dev_nayti_soyuznika', 'dev_tehnologicheskiy_sboy', 'dev_skrytyy_klad', 'dev_pobeg', 'dev_rezkiy_povorot', 'dev_obman_soyuznika', 'dev_taynyy_konkurent'],
    sabotage: ['dev_taynaya_vstrecha', 'dev_ulika', 'dev_diversiya', 'dev_sabotazh', 'dev_dobycha_informatsii', 'dev_raskrytaya_slabost', 'dev_predatelstvo', 'dev_podstavili', 'dev_raskrytoe_preimushchestvo', 'dev_pobeg', 'dev_tehnologicheskiy_sboy', 'dev_ekologicheskaya_katastrofa', 'dev_preduprezhdenie', 'dev_golovolomka', 'dev_rezkiy_povorot', 'dev_pokazanie_svidetelya', 'dev_skrytyy_klad'],
    transport: ['dev_taynaya_vstrecha', 'dev_ulika', 'dev_predvoshishchenie', 'dev_opasnyy_put', 'dev_sabotazh', 'dev_predatelstvo', 'dev_podstavili', 'dev_peregovory', 'dev_soyuz', 'dev_raskrytaya_slabost', 'dev_pobeg', 'dev_otstuplenie', 'dev_rezkiy_povorot', 'dev_strannye_soyuzniki', 'dev_preduprezhdenie', 'dev_spasenie', 'dev_obman_soyuznika', 'dev_oshibka_lichnosti'],
    espionage: ['dev_skrytoe_nablyudenie', 'dev_dobycha_informatsii', 'dev_ulika', 'dev_golovolomka', 'dev_taynaya_vstrecha', 'dev_lozh_raskryta', 'dev_predatelstvo', 'dev_podstavili', 'dev_raskrytoe_preimushchestvo', 'dev_otkrovenie_polnoe', 'dev_oshibka_lichnosti', 'dev_pokazanie_svidetelya', 'dev_taynyy_konkurent', 'dev_obvinenie_v_predatelstve', 'dev_skrytyy_klad', 'dev_soobshchenie_iz_proshlogo', 'dev_ne_to', 'dev_preduprezhdenie'],
    psyop: ['dev_taynaya_vstrecha', 'dev_ulika', 'dev_sluhi_i_dezinformatsiya', 'dev_peregovory', 'dev_soyuz', 'dev_podstavili', 'dev_lozh_raskryta', 'dev_predatelstvo', 'dev_raskrytoe_preimushchestvo', 'dev_oshibka_lichnosti', 'dev_novyy_zakaz', 'dev_otkrovenie_polnoe', 'dev_soyuz_s_korporatsiey', 'dev_pokazanie_svidetelya', 'dev_strannye_soyuzniki', 'dev_obvinenie_v_predatelstve', 'dev_ssora_v_komande', 'dev_obman_soyuznika', 'dev_roman', 'dev_lichnyy_interes']
};

const CLIFF_POOLS = {
    extraction: ['cliff_zasada', 'cliff_stolknovenie', 'cliff_presledovanie', 'cliff_pogonya', 'cliff_shturm_zdaniya', 'cliff_vzlom_servera', 'cliff_srazhenie_s_robotami', 'cliff_prepyatstviya', 'cliff_zastava_na_doroge', 'cliff_perestrelka_v_koridore', 'cliff_sryv_sdelki', 'cliff_razvedka_v_zone', 'cliff_spasenie_na_av', 'cliff_sostyazanie', 'cliff_konfrontatsiya', 'cliff_osada_zdaniya'],
    elimination: ['cliff_zasada', 'cliff_duel', 'cliff_bitva', 'cliff_shturm_zdaniya', 'cliff_perestrelka_v_koridore', 'cliff_boy_v_bar', 'cliff_poisk_krota', 'cliff_srazhenie_s_robotami', 'cliff_presledovanie', 'cliff_shturm_konvoya', 'cliff_draka', 'cliff_konfrontatsiya', 'cliff_zastava_na_doroge', 'cliff_razvedka_v_zone', 'cliff_osada_zdaniya', 'cliff_obval_tunnelya'],
    protection: ['cliff_zasada', 'cliff_stolknovenie', 'cliff_konfrontatsiya', 'cliff_shturm_zdaniya', 'cliff_srazhenie_s_robotami', 'cliff_osada_zdaniya', 'cliff_prepyatstviya', 'cliff_presledovanie', 'cliff_perestrelka_v_koridore', 'cliff_vzorvite_most', 'cliff_spasenie_na_av', 'cliff_bitva', 'cliff_razvedka_v_zone', 'cliff_obval_tunnelya', 'cliff_shturm_konvoya'],
    theft: ['cliff_vzlom_servera', 'cliff_prepyatstviya', 'cliff_zasada', 'cliff_shturm_zdaniya', 'cliff_perestrelka_v_koridore', 'cliff_srazhenie_s_robotami', 'cliff_presledovanie', 'cliff_pobeg_iz_tyurmy', 'cliff_sryv_sdelki', 'cliff_razvedka_v_zone', 'cliff_osada_zdaniya', 'cliff_sostyazanie', 'cliff_vzorvite_most', 'cliff_obval_tunnelya', 'cliff_konfrontatsiya'],
    sabotage: ['cliff_srazhenie_s_robotami', 'cliff_monstr', 'cliff_prepyatstviya', 'cliff_shturm_zdaniya', 'cliff_zasada', 'cliff_vzryv_na_proizvodstve', 'cliff_obval_tunnelya', 'cliff_pobeg_iz_tyurmy', 'cliff_osada_zdaniya', 'cliff_razvedka_v_zone', 'cliff_bitva', 'cliff_konfrontatsiya', 'cliff_zastava_na_doroge', 'cliff_perestrelka_v_koridore'],
    transport: ['cliff_gonka', 'cliff_pogonya', 'cliff_pogonya_na_trasse', 'cliff_zasada', 'cliff_zastava_na_doroge', 'cliff_obval_tunnelya', 'cliff_shturm_konvoya', 'cliff_vozdushnyy_boy', 'cliff_presledovanie', 'cliff_sryv_sdelki', 'cliff_spasenie_na_av', 'cliff_bitva', 'cliff_razvedka_v_zone', 'cliff_konfrontatsiya', 'cliff_vzorvite_most'],
    espionage: ['cliff_vzlom_servera', 'cliff_presledovanie', 'cliff_poisk_krota', 'cliff_zasada', 'cliff_konfrontatsiya', 'cliff_perestrelka_v_koridore', 'cliff_sryv_sdelki', 'cliff_vzorvite_most', 'cliff_razvedka_v_zone', 'cliff_sostyazanie', 'cliff_shturm_zdaniya', 'cliff_obval_tunnelya', 'cliff_boy_v_bar', 'cliff_pobeg_iz_tyurmy'],
    psyop: ['cliff_konfrontatsiya', 'cliff_sryv_sdelki', 'cliff_poisk_krota', 'cliff_boy_v_bar', 'cliff_presledovanie', 'cliff_zasada', 'cliff_konfrontatsiya', 'cliff_shturm_zdaniya', 'cliff_razvedka_v_zone', 'cliff_sostyazanie', 'cliff_srazhenie_s_robotami', 'cliff_monstr', 'cliff_bitva', 'cliff_osada_zdaniya']
};

const CLUE_POOLS = {
    extraction: ['clue_wit_2', 'clue_wit_1', 'clue_doc_1', 'clue_phys_2', 'clue_wit_3', 'clue_doc_5'],
    elimination: ['clue_phys_1', 'clue_phys_2', 'clue_phys_3', 'clue_wit_1', 'clue_wit_3', 'clue_doc_2', 'clue_phys_4', 'clue_doc_6'],
    protection: ['clue_wit_2', 'clue_wit_1', 'clue_phys_2', 'clue_doc_1', 'clue_wit_3', 'clue_wit_4'],
    theft: ['clue_doc_1', 'clue_doc_2', 'clue_phys_2', 'clue_wit_2', 'clue_doc_4', 'clue_doc_5'],
    sabotage: ['clue_doc_4', 'clue_doc_3', 'clue_phys_2', 'clue_wit_2', 'clue_wit_1', 'clue_phys_5'],
    transport: ['clue_doc_1', 'clue_phys_1', 'clue_wit_3', 'clue_phys_2', 'clue_wit_1', 'clue_doc_6'],
    espionage: ['clue_doc_1', 'clue_doc_2', 'clue_phys_2', 'clue_wit_2', 'clue_doc_3', 'clue_wit_4', 'clue_phys_5'],
    psyop: ['clue_doc_2', 'clue_wit_2', 'clue_wit_1', 'clue_doc_1', 'clue_wit_3', 'clue_doc_5']
};

const ITEM_POOLS = {
    extraction: ['item_cyber_2', 'item_weapon_1', 'item_gear_1', 'item_tool_2', 'item_gear_4'],
    elimination: ['item_weapon_1', 'item_weapon_2', 'item_cyber_1', 'item_cyber_2', 'item_weapon_3'],
    protection: ['item_cyber_2', 'item_weapon_1', 'item_gear_1', 'item_tool_2', 'item_cyber_3'],
    theft: ['item_gear_2', 'item_tool_2', 'item_cyber_2', 'item_art_2', 'item_tool_3'],
    sabotage: ['item_tool_1', 'item_tool_2', 'item_weapon_2', 'item_cyber_2', 'item_tool_3', 'item_weapon_3'],
    transport: ['item_gear_1', 'item_weapon_2', 'item_art_1', 'item_gear_2', 'item_gear_4'],
    espionage: ['item_gear_2', 'item_art_2', 'item_tool_2', 'item_cyber_2', 'item_cyber_3'],
    psyop: ['item_gear_2', 'item_art_2', 'item_gear_3', 'item_cyber_2', 'item_art_3', 'item_gear_4']
};

const CLIMAX_POOLS = {
    extraction: ['climax_finalnyy_akt', 'climax_finalnaya_bitva', 'climax_ohota_za_golovoy', 'climax_evakuatsiya', 'climax_spasenie_goroda', 'climax_zhertva'],
    elimination: ['climax_finalnaya_bitva', 'climax_duel_s_bossom', 'climax_finalnyy_akt', 'climax_ohota_za_golovoy', 'climax_izmennik', 'climax_finalnoe_otkrovenie'],
    protection: ['climax_finalnyy_akt', 'climax_finalnaya_bitva', 'climax_evakuatsiya', 'climax_soyuz_s_vragom', 'climax_spasenie_goroda', 'climax_duel_s_bossom'],
    theft: ['climax_finalnyy_akt', 'climax_finalnaya_bitva', 'climax_raskrytie_zagovora', 'climax_ohota_za_golovoy', 'climax_finalnoe_otkrovenie', 'climax_izmennik'],
    sabotage: ['climax_finalnaya_bitva', 'climax_vzryv', 'climax_finalnyy_akt', 'climax_evakuatsiya', 'climax_spasenie_goroda', 'climax_duel_s_bossom', 'climax_zhertva'],
    transport: ['climax_finalnaya_bitva', 'climax_ohota_za_golovoy', 'climax_finalnyy_akt', 'climax_evakuatsiya', 'climax_izmennik', 'climax_spasenie_goroda'],
    espionage: ['climax_finalnyy_akt', 'climax_finalnoe_otkrovenie', 'climax_raskrytie_zagovora', 'climax_finalnaya_bitva', 'climax_vzlom_soznaniya', 'climax_izmennik'],
    psyop: ['climax_finalnoe_otkrovenie', 'climax_raskrytie_zagovora', 'climax_sudebnoe_shou', 'climax_finalnyy_akt', 'climax_obnaruzhenie', 'climax_soyuz_s_vragom']
};

const TONE_DEV_EXTRAS = [
    'dev_nochnoy_dopros', 'dev_hvost', 'dev_propavshiy_nositel', 'dev_anonimnyy_informator',
    'dev_tihaya_sdelka', 'dev_falshivyy_sled', 'dev_zasada_na_vyhode', 'dev_proryv_cherez_kordon',
    'dev_perestrelka_na_sklade', 'dev_ugon_transporta', 'dev_otvlechenie', 'dev_chernyy_hod',
    'dev_podozritelnyy_shum', 'dev_chuzhaya_krov', 'dev_pustaya_obolochka', 'dev_signal_iz_mertvoy_seti',
    'dev_kult_v_podvale', 'dev_prosba_o_pomoshchi', 'dev_sovet_direktorov', 'dev_vneplanovaya_proverka',
    'dev_novyy_kurator', 'dev_utechka_v_pressu', 'dev_peredel_rayona', 'dev_fikser_kinul',
    'dev_podpolnyy_turnir', 'dev_dolg_ulicy', 'dev_nalet_na_furgon', 'dev_peremirie_band',
    'dev_pokazanie_cenoy', 'dev_lozhnyy_zakazchik', 'dev_sliyanie_otdelov', 'dev_press_tur',
    'dev_pustoy_etazh', 'dev_tihiy_pacient'
];

const TONE_CLIFF_EXTRAS = [
    'cliff_nochnoy_dopros', 'cliff_podmena_ulik', 'cliff_lovushka_dlya_krota',
    'cliff_proryv_cherez_blokpost', 'cliff_zahvat_na_kryshe', 'cliff_perehvat_v_tonnele',
    'cliff_svet_pogas', 'cliff_dveri_zablokirovany', 'cliff_chuzhoy_v_komande',
    'cliff_slushanie_komissii', 'cliff_ultimatum_soveta', 'cliff_audit_v_ofise',
    'cliff_razborka_v_rayone', 'cliff_dolzhnik_na_poroge', 'cliff_ulichnyy_sud',
    'cliff_nochnoy_reyder', 'cliff_tihiy_kontakt'
];

const TONE_CLIMAX_EXTRAS = [
    'climax_vstrecha_naedine', 'climax_poslednee_slovo', 'climax_voyna_za_kvartal',
    'climax_razbor_na_rayone', 'climax_zasedanie_soveta', 'climax_osada_ukrytiya',
    'climax_prervannyy_ritual', 'climax_proryv'
];

Object.values(DEV_POOLS).forEach(pool => pool.push(...TONE_DEV_EXTRAS));
Object.values(CLIFF_POOLS).forEach(pool => pool.push(...TONE_CLIFF_EXTRAS));
Object.values(CLIMAX_POOLS).forEach(pool => pool.push(...TONE_CLIMAX_EXTRAS));

const RESOLUTION_POOLS = {
    extraction: ['res_schastlivyy_konets', 'res_uspeh_s_poteryami', 'res_antagonist_sbegaet', 'res_zasluga', 'res_triumf_komandy', 'res_podarok_sudby'],
    elimination: ['res_antagonist_ubit', 'res_antagonist_svergnut', 'res_schastlivyy_konets', 'res_uspeh_s_poteryami', 'res_razoblachenie', 'res_dvoynoe_dno'],
    protection: ['res_schastlivyy_konets', 'res_uspeh_s_poteryami', 'res_primirie', 'res_antagonist_svergnut', 'res_dolg_chesti', 'res_triumf_komandy'],
    theft: ['res_schastlivyy_konets', 'res_antagonist_sbegaet', 'res_uspeh_s_poteryami', 'res_sohranenie_tayny', 'res_tihiy_uhod', 'res_podarok_sudby'],
    sabotage: ['res_schastlivyy_konets', 'res_uspeh_s_poteryami', 'res_pirrova_pobeda', 'res_bolshaya_ugroza', 'res_razoblachenie', 'res_torg_za_ulicy'],
    transport: ['res_schastlivyy_konets', 'res_uspeh_s_poteryami', 'res_novaya_ugroza', 'res_antagonist_sbegaet', 'res_triumf_komandy', 'res_dolg_chesti'],
    espionage: ['res_schastlivyy_konets', 'res_sohranenie_tayny', 'res_antagonist_sbegaet', 'res_uspeh_s_poteryami', 'res_tihiy_uhod', 'res_razoblachenie', 'res_dvoynoe_dno'],
    psyop: ['res_schastlivyy_konets', 'res_zasluga', 'res_primirie', 'res_sohranenie_tayny', 'res_razoblachenie', 'res_torg_za_ulicy', 'res_gorod_pomnir']
};

const HARD_RESOLUTION_EXTRA = ['res_pirrova_pobeda', 'res_antagonist_sbegaet', 'res_bolshaya_ugroza', 'res_finalnyy_kliffhengher', 'res_novaya_ugroza', 'res_obman', 'res_nachalo_bolshoy_igry', 'res_izgnanie', 'res_prinuzhdenie', 'res_dvoynoe_dno', 'res_podarok_sudby', 'res_triumf_komandy'];

const HOOK_TEXTS = {
    extraction: [
        { type: 'Тайный заказчик', text: '{contactName} ({contactRole}) от имени {client} выходит на команду с заказом «{title}»: нужно {objective} — {location}, срок — {timeLimit}. Заказчик платит {reward} eb и требует, чтобы цель осталась невредимой.' },
        { type: 'Похищение', text: '{contactName} от {client} собирает команду для срочной операции: {objective} — {location}. По данным разведки, к цели уже тянутся подручные противника, а {antagonistRole} {antagonistName} лично курирует операцию — у команды есть только {timeLimit}.' },
        { type: 'Спасение любой ценой', text: 'В точке сбора «{safeSpot}» {contactName} выкладывает на стол фотографию и улику «{clueName}»: {client} платит {reward} eb за то, чтобы {objective}. Место — {location}, времени — {timeLimit}. {antagonistRole} {antagonistName} уже усилил охрану.' },
        { type: 'Ночной звонок', text: 'Среди ночи {contactName} выходит на связь от имени {client}: {objective} — {location}. За работу обещано {reward} eb, срок — {timeLimit}. По слухам, за целью охотится {antagonistRole} {antagonistName}, и он не собирается уступать.' }
    ],
    elimination: [
        { type: 'Тайный заказчик', text: '{contactName} ({contactRole}) передаёт команде заказ от {client}: {objective} — {location}. Срок — {timeLimit}, гонорар — {reward} eb. Заказчик требует подтверждения выполнения и не прощает осечек.' },
        { type: 'Охота началась', text: 'Команда получает цель через своего связного: {contactName} ({client}). Задача — {objective} — {location}. {antagonistRole} {antagonistName} уже знает, что за ним пришли, и готовится к встрече.' },
        { type: 'Контракт на устранение', text: '«{title}»: {client} поручает команде {objective}. Цель находится {location}, окно — {timeLimit}. За работу платят {reward} eb. По данным {contactName}, объект охраняет {antagonistRole} {antagonistName}.' },
        { type: 'Последний аргумент', text: '{contactName} передаёт команде досье от {client}. Нужно {objective} — {location}. Заказчик не примет отказа, а {antagonistRole} {antagonistName} уже почуял слежку. На всё — {timeLimit}, гонорар — {reward} eb.' }
    ],
    protection: [
        { type: 'Срочный контракт', text: '{contactName} ({contactRole}) от {client} нанимает команду: {objective} — {location}. Главная угроза — {antagonistRole} {antagonistName}. Времени — {timeLimit}, оплата — {reward} eb.' },
        { type: 'Угроза близка', text: '{contactName} передаёт команде срочный заказ от {client}: {objective} — {location}. Разведка сообщает, что {antagonistRole} {antagonistName} уже готовит своих людей к броску на объект; у команды {timeLimit} на подготовку.' },
        { type: 'Охрана под прицелом', text: '{client} нанимает команду через {contactName}: нужно {objective} — {location}. За охрану платят {reward} eb, срок — {timeLimit}. Известно, что {antagonistRole} {antagonistName} готовит нападение.' },
        { type: 'Тревожный звонок', text: 'Связной {contactName} звонит в панике: {client} требует {objective} — {location}, и медлить нельзя. На подготовку — {timeLimit}, награда — {reward} eb. Противник — {antagonistRole} {antagonistName}.' }
    ],
    theft: [
        { type: 'Тихое дело', text: '{contactName} ({contactRole}) от {client} предлагает работу: {objective} — {location}. Нужно уложиться в {timeLimit} и не оставить следов. Награда — {reward} eb.' },
        { type: 'Тайный заказчик', text: '{client} действует через своего представителя: {contactName} передаёт команде задание — {objective} — {location}. Объект охраняет {antagonistRole} {antagonistName}, но у команды есть {timeLimit}, чтобы провернуть дело.' },
        { type: 'Работа в тени', text: '{contactName} от {client} предлагает тихую работу: {objective} — {location}. Нужно исчезнуть до того, как сработает тревога, — {timeLimit}. Гонорар {reward} eb, а на объекте крутится {antagonistRole} {antagonistName}.' },
        { type: 'Наводка фиксера', text: 'Фиксер {contactName} сводит команду с {client}: {objective} — {location}. Детали — в улике «{clueName}», срок — {timeLimit}, оплата — {reward} eb. {antagonistRole} {antagonistName} уже знает, что объект кому-то понадобился.' }
    ],
    sabotage: [
        { type: 'Заказ на диверсию', text: '{contactName} ({contactRole}) передаёт заказ от {client}: {objective} — {location}. Срок — {timeLimit}, гонорар — {reward} eb. На объекте промышляет {antagonistRole} {antagonistName}.' },
        { type: 'Кризис', text: '{contactName} получает от {client} срочное задание остановить то, что готовит {antagonistRole} {antagonistName}: команде нужно {objective} — {location}. На всё — {timeLimit}, иначе последствия будут городскими.' },
        { type: 'Подрыв изнутри', text: '{contactName} передаёт команде заказ от {client}: {objective} — {location}. Нужно сделать всё тихо и уйти до взрыва — на это {timeLimit}. Награда {reward} eb. Объект охраняет {antagonistRole} {antagonistName}.' },
        { type: 'Стоп-кран', text: '{client} платит {reward} eb, чтобы команда {objective} — {location}. Срок — {timeLimit}. {antagonistRole} {antagonistName} уже запустил то, что команда должна остановить, и не позволит вмешаться.' }
    ],
    transport: [
        { type: 'Деликатный груз', text: '{contactName} ({contactRole}) от {client} поручает перевозку: {objective} — {location}. Маршрут опасен, по следу уже идут бойцы противника, а {antagonistRole} {antagonistName} лично ведёт охоту. Срок — {timeLimit}, оплата — {reward} eb.' },
        { type: 'Срочный рейс', text: 'Команде нужно {objective} — {location}. Заказчик — {client}, связной — {contactName}. {antagonistRole} {antagonistName} твёрдо намерен перехватить груз до конца срока ({timeLimit}).' },
        { type: 'Дорога без правил', text: '{contactName} от {client} ищет надёжных водителей: нужно {objective} — {location}. Доставить груз живым и невредимым за {timeLimit} за {reward} eb. На маршруте орудует {antagonistRole} {antagonistName}.' },
        { type: 'Ценный рейс', text: 'Заказ от {client}: {objective} — {location}. Связной — {contactName}, награда — {reward} eb, срок — {timeLimit}. {antagonistRole} {antagonistName} уже выставил засаду на трассе.' }
    ],
    espionage: [
        { type: 'Секретный пакет', text: '{contactName} ({contactRole}) от {client} ставит задачу: {objective} — {location}. Операция строго конфиденциальна, срок — {timeLimit}, награда — {reward} eb. На объекте действует {antagonistRole} {antagonistName}.' },
        { type: 'Тайный заказчик', text: '{contactName} передаёт команде задание от {client}: {objective} — {location}. Система безопасности уже насторожена, а {antagonistRole} {antagonistName} лично курирует объект.' },
        { type: 'Тихий шпионаж', text: '{client} поручает команде секретное задание через {contactName}: {objective} — {location}. На всё — {timeLimit}, гонорар {reward} eb. {antagonistRole} {antagonistName} лично контролирует доступ к объекту.' },
        { type: 'Данные дороже денег', text: 'Связной {contactName} передаёт заказ от {client}: {objective} — {location}. Улика «{clueName}» уже в руках команды, но остальное придётся добывать на месте за {timeLimit}. Награда — {reward} eb. Осторожно: {antagonistRole} {antagonistName} уже настороже.' }
    ],
    psyop: [
        { type: 'Игра разума', text: '{contactName} ({contactRole}) от {client} запускает операцию «{title}»: нужно {objective} — {location}. Срок — {timeLimit}, бюджет — {reward} eb. Противостоит команде {antagonistRole} {antagonistName}.' },
        { type: 'Информационная атака', text: '{contactName} передаёт команде заказ от {client}: нужно повлиять на умы — {objective} — {location}. {antagonistRole} {antagonistName} уже готовит контрнарратив, и у команды {timeLimit}.' },
        { type: 'Война слов', text: '{client} через {contactName} запускает кампанию «{title}»: нужно {objective} — {location}. Бюджет — {reward} eb, срок — {timeLimit}. {antagonistRole} {antagonistName} будет отвечать зеркально.' },
        { type: 'Голос улиц', text: '{contactName} от {client} собирает команду для информационной операции: {objective} — {location}. На всё — {timeLimit}, оплата {reward} eb. Слухи уже расползаются, а {antagonistRole} {antagonistName} готовит опровержение.' }
    ]
};

const HOOK_OPENINGS = {
    extraction: [
        'Команда встречается с {contactName} в точке сбора «{safeSpot}». На столе — досье с уликой «{clueName}» и фотографией цели: {target}.',
        'В точке сбора «{safeSpot}» {contactName} раскладывает улику «{clueName}» и кадры с камер: цель — {target}, место операции — {location}.'
    ],
    elimination: [
        'В точке сбора «{safeSpot}» {contactName} кладёт перед командой папку с уликой «{clueName}» и данными на {antagonistName} ({antagonistRole}).',
        'В точке сбора «{safeSpot}» {contactName} передаёт досье с уликой «{clueName}»: цель — {antagonistName} ({antagonistRole}), действовать нужно {location}.'
    ],
    protection: [
        'В точке сбора «{safeSpot}» {contactName} знакомит команду с деталями охраны и передаёт улику «{clueName}»: объект — {target}.',
        'В точке сбора «{safeSpot}» {contactName} торопливо объясняет задачу: защитить {target} {location} и не подпустить {antagonistName}. Улика «{clueName}» уже у команды.'
    ],
    theft: [
        'В точке сбора «{safeSpot}» {contactName} показывает план объекта и улику «{clueName}»: цель — {target}.',
        'В точке сбора «{safeSpot}» {contactName} разворачивает голограмму объекта {location} и передаёт улику «{clueName}»: добыча — {target}.'
    ],
    sabotage: [
        'В точке сбора «{safeSpot}» {contactName} раскладывает схему объекта и улику «{clueName}»: задача — {objective}.',
        'В точке сбора «{safeSpot}» {contactName} показывает схему {location} и улику «{clueName}»: нужно {objective}, пока никто не заподозрил.'
    ],
    transport: [
        'В точке сбора «{safeSpot}» {contactName} передаёт маршрут и улику «{clueName}»: груз — {target}.',
        'В точке сбора «{safeSpot}» {contactName} вручает команде маршрутный лист до {location}, улику «{clueName}» и напоминает: груз — {target}.'
    ],
    espionage: [
        'В точке сбора «{safeSpot}» {contactName} передаёт зашифрованный чип с уликой «{clueName}» и легенду для внедрения.',
        'В точке сбора «{safeSpot}» {contactName} передаёт команде зашифрованный чип с уликой «{clueName}» и легенду для работы {location}.'
    ],
    psyop: [
        'В точке сбора «{safeSpot}» {contactName} показывает подборку компромата (улика «{clueName}») и план информационной операции.',
        'В точке сбора «{safeSpot}» {contactName} показывает подборку компромата с уликой «{clueName}» и план операции {location}.'
    ]
};

function pick(arr) {
    if (!Array.isArray(arr) || !arr.length) return null;
    return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
    const result = [...arr];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

function asArray(value) {
    return Array.isArray(value) ? value : [];
}

function toneMatches(tags, tone) {
    if (!tone || tone === 'all') return true;
    const list = asArray(tags);
    if (list.includes(tone)) return true;
    const mapped = TONE_TAGS[String(tone).toLowerCase()] || TONE_TAGS[tone] || [];
    return mapped.some(tag => list.includes(tag));
}

function isMachineEnemy(enemy) {
    return /турел|дрон/i.test(`${enemy?.name || ''} ${enemy?.role || ''}`);
}

function selectSecondaryLocations(contract, theme, primary, safe, count) {
    if (!count || count <= 0) return [];
    const excludeIds = new Set([primary?.id, safe?.id].filter(Boolean));
    const excludeNames = new Set([primary?.name, safe?.name].filter(Boolean));
    const preferredTags = THEME_LOCATION_TAGS[theme] || ['уличный'];
    const available = STORY_LOCATIONS.filter(loc => loc && !excludeIds.has(loc.id) && !excludeNames.has(loc.name));
    const preferred = shuffle(available.filter(loc => asArray(loc.tags).some(tag => preferredTags.includes(tag))));
    const rest = shuffle(available.filter(loc => !preferred.includes(loc)));
    const themeTag = THEME_TAGS[theme] || 'уличный';
    return [...preferred, ...rest].slice(0, count).map(loc => ({
        ...loc,
        storyRole: 'secondary',
        tags: Array.from(new Set([...asArray(loc.tags), themeTag]))
    }));
}

function selectFromPools(preferred, all, count) {
    const result = [];
    const pref = shuffle(preferred || []);
    const fallback = shuffle(all || []);
    const take = (list, pool) => {
        for (const item of list) {
            if (!item || result.some(r => r.id === item.id)) continue;
            result.push(item);
            return true;
        }
        return false;
    };
    while (result.length < count) {
        const wantPreferred = result.length === 0 || Math.random() < 0.7;
        const picked = (wantPreferred && take(pref, 'pref')) || take(fallback, 'fallback') || take(pref, 'pref');
        if (!picked) break;
    }
    return result.slice(0, count);
}

function findNpc(id) {
    return STORY_NPCS.find(npc => npc.id === id) || null;
}

function findLocation(id) {
    return STORY_LOCATIONS.find(loc => loc.id === id) || null;
}

function findClue(id) {
    return STORY_CLUES.find(clue => clue.id === id) || null;
}

function findItem(id) {
    return STORY_ITEMS.find(item => item.id === id) || null;
}

function findEnemy(id) {
    return STORY_ENEMIES.find(enemy => enemy.id === id) || null;
}

function roleLabelForTarget(target) {
    const key = String(target || '').trim();
    if (TARGET_ROLE_LABELS[key]) return TARGET_ROLE_LABELS[key];
    const lower = key.toLowerCase();
    const hit = Object.keys(TARGET_ROLE_LABELS).find(k => k.toLowerCase() === lower);
    if (hit) return TARGET_ROLE_LABELS[hit];
    const cleaned = key.replace(/^[а-яё]/, ch => ch.toUpperCase());
    return cleaned || 'Цель контракта';
}

function isPersonTarget(contract) {
    const target = String(contract?.target || '');
    if (!target) return false;
    if (contract.type === 'elimination') return true;
    if (['extraction', 'protection'].includes(contract.type)) {
        if (OBJECT_TARGET_RE.test(target)) return false;
        return PERSON_TARGET_RE.test(target);
    }
    return false;
}

function resolveTheme(contract) {
    const client = String(contract?.client || '');
    const location = String(contract?.location || '');
    const text = `${client} ${location} ${contract?.title || ''}`;
    const scores = {};
    THEME_ORDER.forEach(theme => {
        let score = 0;
        (THEME_KEYWORDS[theme] || []).forEach(re => {
            if (!re || typeof re.test !== 'function') return;
            if (re.test(client)) score += 2;
            if (re.test(location)) score += 2;
            if (re.test(text)) score += 1;
        });
        scores[theme] = score;
    });
    const best = Math.max(...Object.values(scores));
    if (best <= 0) {
        const typeDefault = { extraction: 'corporate', elimination: 'street', protection: 'corporate', theft: 'corporate', sabotage: 'corporate', transport: 'nomad', espionage: 'corporate', psyop: 'media' };
        return typeDefault[contract?.type] || 'corporate';
    }
    const top = THEME_ORDER.filter(theme => scores[theme] === best);
    return pick(top) || 'corporate';
}

function resolvePrimaryLocation(contract, theme) {
    const raw = String(contract?.location || '').trim();
    const lower = raw.toLowerCase();
    let matched = null;
    for (const [re, id] of LOCATION_MATCHERS) {
        if (re.test(lower)) {
            matched = findLocation(id);
            if (matched) break;
        }
    }
    const themeTag = THEME_TAGS[theme] || 'уличный';
    if (matched) {
        return {
            ...matched,
            storyRole: 'primary',
            description: `${matched.description} (${raw.charAt(0).toUpperCase() + raw.slice(1)})`,
            tags: Array.from(new Set([...asArray(matched.tags), themeTag]))
        };
    }
    let name = raw.replace(/^(в|на|во)\s+/i, '');
    name = name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Объект контракта';
    return {
        id: 'loc_contract_primary',
        name,
        description: `Место операции по контракту: ${raw || name}. Охрана настороже, пути отхода ограничены.`,
        atmosphere: 'Напряжённая, под контролем противника.',
        tags: [themeTag],
        storyRole: 'primary'
    };
}

function resolveSafeSpot(theme, primary) {
    const safe = findLocation(SAFE_SPOT_BY_THEME[theme] || 'loc_bar_1');
    if (!safe) return primary;
    if (primary && safe.name === primary.name) return primary;
    return {
        ...safe,
        storyRole: 'safe',
        tags: Array.from(new Set([...asArray(safe.tags), THEME_TAGS[theme] || 'уличный']))
    };
}

function resolveZone(contract, theme) {
    const text = `${contract.location || ''} ${contract.title || ''}`.toLowerCase();
    if (theme === 'horror' || /горяч|руин|радиац|пустош|wast|свалк|заброшен/.test(text)) return 'hot';
    if (['corporate', 'tech', 'media'].includes(theme) || /корпорац|офис|башн|небоскр|лаборатор|биотех|ziggurat|arasaka|militech|отель|банк/.test(text)) return 'corporate';
    if (['street', 'law', 'nomad'].includes(theme) || /улич|банда|боев|доки|склад|метро|тоннел|трасс|рынок|клуб|бар/.test(text)) return 'combat';
    return 'moderate';
}

function resolveTime(contract, theme, tone) {
    if (tone === 'нуар' || tone === 'noir' || tone === 'хоррор' || tone === 'horror') return 'night';
    const byTheme = { corporate: 'day', street: 'night', nomad: 'day', law: 'day', tech: 'night', media: 'evening', horror: 'night' };
    return byTheme[theme] || 'day';
}

function objectivePhrase(contract) {
    const target = contract.target || 'цель';
    switch (contract.type) {
        case 'extraction': return `извлечь ${target}`;
        case 'elimination': return `устранить ${target}`;
        case 'protection': return `защитить ${target}`;
        case 'theft': return `выкрасть ${target}`;
        case 'sabotage': return `уничтожить ${target}`;
        case 'transport': return `доставить ${target}`;
        case 'espionage': return `раздобыть ${target}`;
        case 'psyop': return target;
        default: return `выполнить задачу: ${target}`;
    }
}

function fillTemplate(text, tokens) {
    return String(text || '').replace(/\{(\w+)\}/g, (match, key) => (tokens[key] !== undefined && tokens[key] !== null ? String(tokens[key]) : match));
}

function makeClone(base, appendRole) {
    const clone = {
        ...base,
        tags: asArray(base.tags).slice()
    };
    if (appendRole && !String(clone.role || '').includes(appendRole)) {
        clone.role = `${base.role} · ${appendRole}`;
    }
    return clone;
}

function uniqueName(used, options = { nicknameChance: 0.25 }) {
    let name = randomPersonName(options);
    for (let i = 0; i < 20 && used.has(name); i++) {
        name = randomPersonName(options);
    }
    used.add(name);
    return name;
}

function selectCoreCast(contract, theme, complexity) {
    const usedIds = new Set();
    const usedNames = new Set();
    const desired = complexity === 'long' ? 7 : complexity === 'short' ? 3 : 5;
    const client = String(contract.client || '');

    let contactId = null;
    for (const [re, id] of CLIENT_CONTACT_RULES) {
        if (re.test(client)) { contactId = id; break; }
    }
    if (!contactId || !findNpc(contactId)) {
        const themeFallback = { corporate: 'npc_korp_1', street: 'npc_ul_4', nomad: 'npc_koch_1', law: 'npc_pol_1', tech: 'npc_tech_1', media: 'npc_med_1', horror: 'npc_ul_3' };
        contactId = themeFallback[theme] || 'npc_ul_4';
    }
    if (Math.random() < 0.55) {
        const alternates = (CONTACT_ALTERNATES[theme] || []).filter(id => id !== contactId && findNpc(id));
        if (alternates.length) contactId = pick(alternates) || contactId;
    }
    const contactBase = findNpc(contactId) || STORY_NPCS[0];
    const clientContact = makeClone(contactBase, 'контакт заказчика');
    clientContact.storyFunction = 'Контакт заказчика';
    usedIds.add(clientContact.id);
    usedNames.add(clientContact.name);

    const personTarget = isPersonTarget(contract) && contract.type !== 'elimination';
    let targetNpc = null;
    if (personTarget) {
        const targetText = String(contract.target || '');
        let targetId = null;
        for (const [re, id] of TARGET_NPC_RULES) {
            if (re.test(targetText)) { targetId = id; break; }
        }
        const candidate = targetId && targetId !== contactId ? findNpc(targetId) : null;
        if (candidate) {
            targetNpc = makeClone(candidate, 'цель контракта');
            targetNpc.storyFunction = 'Цель контракта';
        } else {
            targetNpc = {
                id: 'target_persona',
                name: uniqueName(usedNames, { nicknameChance: 0.15 }),
                role: `${roleLabelForTarget(targetText)} · цель контракта`,
                description: `Цель контракта «${contract.title}». ${contract.client} хочет, чтобы команда ${objectivePhrase(contract)}.`,
                motivation: contract.type === 'protection'
                    ? 'Выжить и дождаться конца операции, не доверяя даже нанятой охране.'
                    : 'Выбраться из передряги живым и не потерять то, что знает.',
                tags: [THEME_TAGS[theme] || 'уличный'],
                storyFunction: 'Цель контракта'
            };
            targetNpc.role = `${roleLabelForTarget(targetText)} · цель контракта`;
        }
        usedIds.add(targetNpc.id || 'target_persona');
        usedNames.add(targetNpc.name);
    }

    const core = [clientContact];
    if (targetNpc) core.push(targetNpc);

    const allyPool = (ALLY_POOLS[theme] || ALLY_POOLS.street).filter(id => !usedIds.has(id));
    const allOthers = shuffle(STORY_NPCS.map(n => n.id).filter(id => !usedIds.has(id)));
    const allyCandidates = [...shuffle(allyPool), ...allOthers];
    let allyIndex = 0;
    for (const id of allyCandidates) {
        if (core.length >= desired) break;
        if (usedIds.has(id)) continue;
        const base = findNpc(id);
        if (!base) continue;
        const fn = allyIndex === 0 ? 'союзник' : 'информатор';
        const ally = makeClone(base, fn);
        ally.storyFunction = allyIndex === 0 ? 'Союзник' : 'Информатор';
        core.push(ally);
        usedIds.add(id);
        usedNames.add(ally.name);
        allyIndex += 1;
    }

    return { core, clientContact, targetNpc, usedIds, usedNames };
}

function buildAntagonist(contract, theme, difficulty, usedNames) {
    const diff = ['easy', 'medium', 'hard', 'deadly'].includes(difficulty) ? difficulty : 'medium';
    const threat = ANTAGONIST_THREAT[diff] || 'Mini-Boss';
    const elimination = contract.type === 'elimination';
    const roles = ANTAGONIST_ROLES[theme] || ANTAGONIST_ROLES.corporate;
    const roleChoices = roles[diff] || roles.medium;
    const role = elimination
        ? roleLabelForTarget(contract.target)
        : (pick(Array.isArray(roleChoices) ? roleChoices : [roleChoices]) || roleChoices);
    const name = uniqueName(usedNames, { nicknameChance: 0.3 });
    const descriptions = elimination
        ? [
            `${role} ${name} — цель контракта «${contract.title}». Вооружён, охраняется и знает, что находится в списке.`,
            `${role} ${name} давно превратил свою паранойю в крепость: личная охрана, тайные выходы и приказ стрелять первым.`,
            `На ${role} ${name} открыта охота: он знает о контракте и готов дорого продать свою жизнь.`
        ]
        : [
            `${role} ${name} — главный противник сценария «${contract.title}». Мешает команде ${objectivePhrase(contract)} ${contract.location}.`,
            `За операцией стоит ${role} ${name}: именно он контролирует объект и не собирается отдавать его без боя.`,
            `${role} ${name} — человек, которого боятся даже союзники. Его цель — сорвать операцию «${contract.title}».`
        ];
    const motivations = elimination
        ? [
            'Выжить любой ценой и не дать команде завершить контракт.',
            'Уничтожить наёмников до того, как они доберутся до него.',
            'Сбежать из города с награбленным, оставив преследователей с носом.'
        ]
        : [
            `Не дать команде ${objectivePhrase(contract)} и сохранить контроль над объектом.`,
            'Доказать, что с ним нельзя не считаться: провал команды станет его пропуском наверх.',
            'Замести следы: если операция удастся, всплывут старые грехи.'
        ];
    const description = pick(descriptions) || descriptions[0];
    const motivation = pick(motivations) || motivations[0];
    return {
        id: 'story_antagonist',
        name,
        role,
        threat,
        description,
        motivation,
        themes: [theme],
        tags: [THEME_TAGS[theme] || 'уличный', 'антагонист'],
        fixedName: true,
        isAntagonist: true
    };
}

function selectClues(contract, count) {
    const pool = (CLUE_POOLS[contract.type] || CLUE_POOLS.extraction)
        .map(findClue).filter(Boolean);
    return selectFromPools(pool, STORY_CLUES, count);
}

function selectItems(contract, count) {
    const pool = (ITEM_POOLS[contract.type] || ITEM_POOLS.extraction)
        .map(findItem).filter(Boolean);
    return selectFromPools(pool, STORY_ITEMS, count);
}

// ============================================================
// Экспортируемый класс-постановщик
// ============================================================

export class StoryDirector {
    static generate(params = {}) {
        const {
            type = 'random',
            difficulty = 'medium',
            tone = 'all',
            complexity = 'medium',
            playerCount = 4,
            zone = null,
            includeTwist = false,
            time = null
        } = params;

        const contractType = type === 'random' ? StoryDirector.randomType() : type;
        const contract = AdvancedContractGenerator.buildContract(contractType, difficulty);
        contract.typeLabel = AdvancedContractGenerator.translateType(contract.type);
        contract.difficultyLabel = AdvancedContractGenerator.translateDifficulty(difficulty);

        const theme = resolveTheme(contract);
        const resolvedZone = zone || resolveZone(contract, theme);
        const resolvedTime = time || resolveTime(contract, theme, tone);
        const primaryLocation = resolvePrimaryLocation(contract, theme);
        const safeSpot = resolveSafeSpot(theme, primaryLocation);
        const extraLocations = selectSecondaryLocations(contract, theme, primaryLocation, safeSpot, complexity === 'short' ? 0 : complexity === 'long' ? 2 : 1);
        const operationName = `${pick(CODENAME_ADJ)} ${pick(CODENAME_NOUN)}`;
        const castInfo = selectCoreCast(contract, theme, complexity);
        const antagonist = buildAntagonist(contract, theme, difficulty, castInfo.usedNames);
        const plan = {
            contract,
            theme,
            difficulty,
            complexity,
            tone,
            operationName,
            primaryLocation,
            safeSpot,
            extraLocations,
            coreCast: castInfo.core,
            clientContact: castInfo.clientContact,
            targetNpc: castInfo.targetNpc,
            antagonist,
            clues: selectClues(contract, complexity === 'long' ? 3 : complexity === 'short' ? 1 : 2),
            items: selectItems(contract, complexity === 'short' ? 1 : 2),
            usedEnemies: new Map(),
            enemyGroups: [],
            usedLocations: [],
            usedClues: [],
            usedItems: [],
            beatCount: StoryDirector.getBeatCount(complexity)
        };

        const hook = StoryDirector.buildHookFromContract(contract, tone, plan);
        const beatCount = plan.beatCount;
        const beats = StoryDirector.buildBeats(contract, beatCount, tone, plan);

        if (includeTwist && beats.length > 1) {
            const twist = pick(STORY_TWISTS);
            if (twist) {
                const clue = plan.clues[0] || null;
                const twistText = fillTemplate(twist.text, {
                    client: contract.client,
                    target: contract.target,
                    antagonistName: antagonist.name,
                    antagonistRole: antagonist.role,
                    clueName: clue?.name || 'досье',
                    location: contract.location,
                    contactName: plan.clientContact?.name || 'связной'
                });
                const candidates = beats.filter(b => b.beatType === 'Развитие');
                const beat = pick(candidates.length ? candidates : beats.slice(1)) || beats[1];
                if (beat) {
                    beat.twist = twistText;
                    beat.twistId = twist.id;
                    const marker = beat.text.search(/\n\n(?:👤|📍|🔍|📦|💀)\s/);
                    const twistBlock = `\n\n🔄 НЕОЖИДАННЫЙ ПОВОРОТ: ${twistText}`;
                    beat.text = marker >= 0
                        ? `${beat.text.slice(0, marker)}${twistBlock}${beat.text.slice(marker)}`
                        : `${beat.text}${twistBlock}`;
                }
            }
        }

        const climax = StoryDirector.buildClimax(contract, plan);
        const resolution = StoryDirector.buildResolution(contract, plan, climax);
        const npcs = StoryDirector.buildNPCs(contract, playerCount, plan);
        const encounters = StoryDirector.buildEncounters(resolvedZone, resolvedTime, playerCount, { complexity });

        return {
            title: contract.title,
            operationName,
            contract,
            theme,
            antagonist: {
                id: antagonist.id,
                name: antagonist.name,
                role: antagonist.role,
                threat: antagonist.threat,
                description: antagonist.description,
                motivation: antagonist.motivation
            },
            hook,
            beats,
            climax,
            resolution,
            npcs,
            encounters,
            meta: {
                type: contract.type,
                difficulty,
                tone,
                complexity,
                playerCount,
                zone: resolvedZone,
                time: resolvedTime,
                theme,
                operationName,
                generatedAt: new Date().toISOString(),
                timeLimit: contract.timeLimit,
                reward: contract.reward
            }
        };
    }

    static randomType() {
        const types = ['extraction', 'elimination', 'protection', 'theft', 'sabotage', 'transport', 'espionage', 'psyop'];
        return pick(types) || 'extraction';
    }

    static getBeatCount(complexity) {
        const map = { short: 2, medium: 4, long: 6 };
        return map[complexity] || 4;
    }

    static buildHookFromContract(contract, tone, plan) {
        const variants = HOOK_TEXTS[contract.type] || HOOK_TEXTS.extraction;
        const template = pick(variants) || variants[0];
        const contact = plan.clientContact;
        const antagonist = plan.antagonist;
        const clue = plan.clues[0] || null;
        const tokens = {
            title: contract.title,
            client: contract.client,
            target: contract.target,
            location: contract.location,
            timeLimit: contract.timeLimit,
            reward: contract.reward,
            contactName: contact?.name || 'связной',
            contactRole: contact?.role ? contact.role.replace(/ · .*$/, '') : 'связной',
            antagonistName: antagonist.name,
            antagonistRole: antagonist.role,
            objective: objectivePhrase(contract),
            safeSpot: plan.safeSpot?.name || plan.primaryLocation?.name || 'Найт-Сити',
            clueName: clue?.name || 'досье',
            operationName: plan.operationName || contract.title
        };
        const text = fillTemplate(template.text, tokens);
        const openingPool = HOOK_OPENINGS[contract.type] || HOOK_OPENINGS.extraction;
        const opening = Array.isArray(openingPool) ? pick(openingPool) : openingPool;
        const example = fillTemplate(opening || '', tokens);
        return {
            id: `hook_${contract.type}`,
            type: template.type,
            text,
            example,
            tags: [plan.theme]
        };
    }

    static buildBeats(contract, count, tone, plan) {
        const beats = [];
        const devPool = StoryDirector._selectTemplates(STORY_DEVELOPMENTS, DEV_POOLS[contract.type], tone, Math.ceil(count / 2));
        const cliffPool = StoryDirector._selectTemplates(STORY_CLIFFHANGERS, CLIFF_POOLS[contract.type], tone, Math.floor(count / 2));
        const devIter = devPool[Symbol.iterator]();
        const cliffIter = cliffPool[Symbol.iterator]();
        const clueByBeat = new Map();
        const itemByBeat = new Map();
        const clues = plan.clues || [];
        const items = plan.items || [];

        const devIndices = [];
        const cliffIndices = [];
        for (let i = 0; i < count; i++) {
            if (i % 2 === 0) devIndices.push(i);
            else cliffIndices.push(i);
        }
        devIndices.forEach((idx, order) => {
            const clue = clues[order] || null;
            if (clue) clueByBeat.set(idx, clue);
        });
        if (items.length) {
            const itemTargetIndex = count <= 2 ? 0 : (cliffIndices[0] !== undefined ? cliffIndices[0] : 0);
            items.forEach((item, order) => {
                const idx = order === 0 ? itemTargetIndex : (devIndices[devIndices.length - 1 - order] ?? itemTargetIndex);
                if (!itemByBeat.has(idx)) itemByBeat.set(idx, item);
            });
        }

        let cliffOrder = 0;
        let devOrder = 0;
        const totalCliffs = cliffIndices.length;
        const coreCast = plan.coreCast || [];
        const extraLocations = plan.extraLocations || [];
        const n = coreCast.length;
        const totalDevs = Math.ceil(count / 2);
        const cliffNpcIndexes = [];
        const pickCliffNpcIndex = (cIdx) => {
            if (n <= 1) return 0;
            const neighbor = new Set();
            const addDevPair = (d) => {
                if (d < 0 || d >= totalDevs) return;
                neighbor.add((d * 2) % n);
                neighbor.add((d * 2 + 1) % n);
            };
            addDevPair(cIdx);
            addDevPair(cIdx + 1);
            const earlierCliffs = new Set(cliffNpcIndexes);
            const earlierDevs = new Set();
            for (let d = 0; d < cIdx; d++) {
                earlierDevs.add((d * 2) % n);
                earlierDevs.add((d * 2 + 1) % n);
            }
            let best = (cIdx * 2) % n;
            let bestScore = Infinity;
            for (let offset = 0; offset < n; offset++) {
                const idx = (cIdx * 2 + offset) % n;
                let score = 0;
                if (neighbor.has(idx)) score += 10;
                if (earlierCliffs.has(idx)) score += 5;
                if (earlierDevs.has(idx)) score += 1;
                if (score < bestScore) {
                    bestScore = score;
                    best = idx;
                }
            }
            cliffNpcIndexes.push(best);
            return best;
        };

        for (let i = 0; i < count; i++) {
            const isDev = i % 2 === 0;
            const iterator = isDev ? devIter : cliffIter;
            let template = iterator.next().value;
            if (!template) {
                const pool = isDev ? STORY_DEVELOPMENTS : STORY_CLIFFHANGERS;
                template = pick(pool.filter(t => !beats.some(b => b.id === t.id))) || pool[0];
            }
            const beatType = isDev ? 'Развитие' : 'Клиффхэнгер';
            const beat = {
                ...template,
                beatType,
                text: StoryDirector.customizeBeatText(template.text, contract)
            };

            const devIndex = devOrder;
            const cliffIndex = cliffOrder;
            const isFinalCliff = !isDev && cliffOrder === totalCliffs - 1;
            let loc;
            if (isDev) {
                const secondary = extraLocations.length && devOrder > 0
                    ? extraLocations[(devOrder - 1) % extraLocations.length]
                    : null;
                loc = secondary || plan.safeSpot || plan.primaryLocation;
                devOrder += 1;
            } else if (isFinalCliff) {
                loc = plan.primaryLocation || plan.safeSpot;
            } else {
                loc = (extraLocations.length ? extraLocations[cliffOrder % extraLocations.length] : null)
                    || plan.primaryLocation || plan.safeSpot;
            }
            const beatNpcs = [];
            if (n > 0) {
                if (isDev) {
                    const start = (devIndex * 2) % n;
                    beatNpcs.push(coreCast[start]);
                    if (n > 1) beatNpcs.push(coreCast[(start + 1) % n]);
                } else {
                    beatNpcs.push(coreCast[pickCliffNpcIndex(cliffIndex)]);
                }
            }
            const beatClue = clueByBeat.get(i) || null;
            const beatItem = itemByBeat.get(i) || null;
            const details = {
                npcs: beatNpcs,
                locations: loc ? [loc] : [],
                clues: beatClue ? [beatClue] : [],
                items: beatItem ? [beatItem] : [],
                enemies: []
            };

            if (isDev) {
                const npcLine = beatNpcs.length
                    ? beatNpcs.map(npc => `${npc.name} — ${npc.role}`).join('; ')
                    : 'связной команды';
                const clueLine = beatClue
                    ? `Здесь можно добыть улику «${beatClue.name}»: ${String(beatClue.description || '').replace(/[.!?]+$/, '')}.`
                    : `Персонажи делятся тем, что знают о цели контракта: ${contract.target}.`;
                const itemLine = beatItem
                    ? ` Рядом обнаруживается «${beatItem.name}»: ${String(beatItem.description || '').replace(/[.!?]+$/, '')}.`
                    : '';
                beat.scene = `В локации «${loc?.name || 'Найт-Сити'}» ключевую роль играют ${npcLine}. ${clueLine}${itemLine}`;
            } else {
                const enemies = StoryDirector._pickBeatEnemies(contract, plan, { isFinalCliff, cliffOrder });
                details.enemies = enemies;
                enemies.forEach(enemy => {
                    const key = enemy.id || enemy.name;
                    if (key && !plan.usedEnemies.has(key)) plan.usedEnemies.set(key, enemy);
                });
                const enemyNames = enemies.map(e => {
                    const label = e.fixedName ? `${e.role} ${e.name}` : e.name;
                    return `${label} (${e.threat})`;
                }).join(', ');
                const itemLine = beatItem
                    ? ` В эпицентре событий — «${beatItem.name}»: ${String(beatItem.description || '').replace(/[.!?]+$/, '')}.`
                    : '';
                const bossLine = isFinalCliff && plan.antagonist
                    ? ` Нападением лично руководит ${plan.antagonist.role} ${plan.antagonist.name}.`
                    : '';
                beat.scene = `Столкновение разворачивается в локации «${loc?.name || 'Найт-Сити'}». Против команды — ${enemyNames}.${bossLine}${itemLine}`;
                cliffOrder += 1;
            }
            plan.enemyGroups.push(details.enemies);

            // Текст для копирования/кампании: сцена + прежние строки деталей.
            let extraText = `\n\n${beat.scene}`;
            if (details.npcs.length) extraText += '\n\n👤 NPC: ' + details.npcs.map(n => `${n.name} (${n.role})`).join(', ');
            if (details.locations.length) extraText += '\n\n📍 Локация: ' + details.locations.map(l => l.name).join(', ');
            if (details.clues.length) extraText += '\n\n🔍 Улики: ' + details.clues.map(c => c.name).join(', ');
            if (details.items.length) extraText += '\n\n📦 Предметы: ' + details.items.map(it => it.name).join(', ');
            if (details.enemies.length) extraText += '\n\n💀 Враги: ' + details.enemies.map(e => `${e.fixedName ? `${e.role} ${e.name}` : e.name} (${e.threat})`).join(', ');
            beat.text += extraText;
            beat.details = details;

            if (loc) plan.usedLocations.push(loc);
            if (beatClue) plan.usedClues.push(beatClue);
            if (beatItem) plan.usedItems.push(beatItem);
            beats.push(beat);
        }

        return beats;
    }

    static _selectTemplates(source, preferredIds, tone, needed) {
        const preferred = asArray(preferredIds).map(id => source.find(t => t.id === id)).filter(Boolean);
        const matchesTone = (t) => toneMatches(t.tags, tone);
        const ordered = [];
        const add = (list) => {
            list.forEach(t => {
                if (t && !ordered.some(o => o.id === t.id)) ordered.push(t);
            });
        };
        add(shuffle(preferred.filter(matchesTone)));
        add(shuffle(source.filter(matchesTone)));
        add(shuffle(preferred.filter(t => !matchesTone(t))));
        add(shuffle(source));
        return ordered;
    }

    static _pickBeatEnemies(contract, plan, { isFinalCliff, cliffOrder }) {
        const theme = plan.theme;
        const pool = STORY_ENEMIES.filter(enemy => enemy && enemy.threat !== '—' && asArray(enemy.themes).includes(theme));
        const usable = pool.length ? pool : STORY_ENEMIES.filter(e => e.threat !== '—');
        const machines = usable.filter(isMachineEnemy);
        const humanMooks = usable.filter(e => e.threat === 'Mook' && !machines.includes(e));
        const lieutenants = usable.filter(e => e.threat === 'Lieutenant');
        const miniBosses = usable.filter(e => e.threat === 'Mini-Boss');
        const bosses = usable.filter(e => e.threat === 'Boss');

        const cloneEnemy = (base) => ({
            ...base,
            tags: asArray(base.tags).slice(),
            themes: asArray(base.themes).slice(),
            role: base.role || base.name
        });
        const pickDistinct = (list, taken) => {
            const candidates = shuffle(list).filter(e => !taken.some(t => t.id === e.id));
            return candidates[0] || null;
        };
        const group = [];
        const taken = [];
        const add = (enemy) => {
            if (!enemy || taken.some(t => t.id === enemy.id)) return;
            taken.push(enemy);
            group.push(enemy);
        };

        const antagonist = plan.antagonist;
        if (isFinalCliff) {
            const bossEnemy = {
                ...antagonist,
                id: antagonist.id || 'story_antagonist',
                name: antagonist.name,
                role: antagonist.role,
                threat: antagonist.threat,
                quantity: '1',
                fixedName: true,
                tags: asArray(antagonist.tags).slice(),
                themes: asArray(antagonist.themes).slice()
            };
            add(bossEnemy);
            const guardPool = ['easy', 'medium'].includes(plan.difficulty)
                ? [...lieutenants.filter(e => e.id !== 'enemy_lieut_2'), ...humanMooks]
                : [...lieutenants, ...humanMooks];
            const guard = pickDistinct(guardPool.length ? guardPool : humanMooks, taken);
            if (guard) add(cloneEnemy(guard));
            return group;
        }

        const canUseMachines = ['tech', 'corporate', 'law', 'horror', 'street'].includes(theme);
        if (cliffOrder === 0) {
            const mook = pickDistinct(humanMooks.length ? humanMooks : usable.filter(e => e.threat === 'Mook'), taken);
            if (mook) add(cloneEnemy(mook));
            if (canUseMachines && machines.length && Math.random() < 0.65) {
                const machine = pickDistinct(machines, taken);
                if (machine) add(cloneEnemy(machine));
            } else if (group.length < 2 && humanMooks.length > 1) {
                const extra = pickDistinct(humanMooks, taken);
                if (extra) add(cloneEnemy(extra));
            }
        } else {
            const mook = pickDistinct(humanMooks.length ? humanMooks : usable.filter(e => e.threat === 'Mook'), taken);
            if (mook) add(cloneEnemy(mook));
            if (canUseMachines && machines.length && Math.random() < 0.45) {
                const machine = pickDistinct(machines, taken);
                if (machine) add(cloneEnemy(machine));
            }
            const elitePool = [...lieutenants, ...(plan.difficulty === 'hard' || plan.difficulty === 'deadly' ? [...miniBosses, ...bosses] : [])];
            const elite = pickDistinct(elitePool, taken);
            if (elite) add(cloneEnemy(elite));
        }
        if (group.length === 0) {
            const fallback = usable.find(e => e.threat === 'Mook') || usable[0];
            if (fallback) group.push(cloneEnemy(fallback));
        }
        return group;
    }

    static customizeBeatText(text, contract) {
        return String(text || '')
            .replace(/(?<![а-яё])цель(?![а-яё])/gi, contract.target || 'цель')
            .replace(/(?<![а-яё])заказчик(?![а-яё])/gi, contract.client || 'заказчик')
            .replace(/(?<![а-яё])локация(?![а-яё])/gi, contract.location || 'город')
            .replace(/(?<![а-яё])контракт(?![а-яё])/gi, 'задание');
    }

    static buildClimax(contract, plan) {
        const pool = CLIMAX_POOLS[contract.type] || CLIMAX_POOLS.extraction;
        let templates = pool.map(id => STORY_CLIMAXES.find(t => t.id === id)).filter(Boolean);
        const toneMatched = templates.filter(t => toneMatches(t.tags, plan.tone));
        if (toneMatched.length) {
            templates = toneMatched;
        } else {
            const globalTone = STORY_CLIMAXES.filter(t => toneMatches(t.tags, plan.tone));
            if (globalTone.length) templates = globalTone;
        }
        const template = pick(templates.length ? templates : STORY_CLIMAXES) || STORY_CLIMAXES[0];
        const antagonist = plan.antagonist;
        const clue = plan.usedClues?.[plan.usedClues.length - 1] || plan.clues?.[0] || null;
        const item = plan.usedItems?.[0] || plan.items?.[0] || null;
        const base = StoryDirector.customizeBeatText(template.text, contract);
        const openers = [
            `Финал разворачивается ${contract.location}.`,
            `Последний акт разыгрывается ${contract.location}.`,
            `Всё сходится ${contract.location}.`
        ];
        const lastBids = [
            `${antagonist.role} ${antagonist.name} делает последнюю ставку.`,
            `${antagonist.role} ${antagonist.name} выходит из тени, чтобы остановить команду.`,
            `Команда наконец сталкивается с ${antagonist.role} ${antagonist.name} лицом к лицу.`
        ];
        const sceneParts = [
            pick(openers),
            pick(lastBids),
            `Команда должна ${objectivePhrase(contract)}.`
        ];
        if (clue) sceneParts.push(`Решающую роль играет улика «${clue.name}».`);
        if (item) sceneParts.push(`На кону — «${item.name}».`);
        return {
            ...template,
            text: `${base}\n\n${sceneParts.join(' ')}`,
            scene: sceneParts.join(' '),
            details: {
                locations: plan.primaryLocation ? [plan.primaryLocation] : [],
                clues: clue ? [clue] : [],
                items: item ? [item] : [],
                enemies: antagonist ? [{
                    ...antagonist,
                    quantity: '1',
                    fixedName: true
                }] : []
            }
        };
    }

    static buildResolution(contract, plan, climax) {
        const difficulty = plan.difficulty || contract.difficulty || 'medium';
        const poolIds = [...(RESOLUTION_POOLS[contract.type] || RESOLUTION_POOLS.extraction)];
        if (difficulty === 'hard' || difficulty === 'deadly') {
            poolIds.push(...HARD_RESOLUTION_EXTRA);
        }
        const templates = Array.from(new Set(poolIds))
            .map(id => STORY_RESOLUTIONS.find(r => r.id === id))
            .filter(Boolean);
        const template = pick(templates.length ? templates : STORY_RESOLUTIONS) || STORY_RESOLUTIONS[0];
        const antagonist = plan.antagonist;
        const base = StoryDirector.customizeBeatText(template.text, contract);
        const tags = asArray(template.tags);
        const positive = tags.some(t => ['победа', 'финал', 'оптимизм', 'перемирие', 'эпилог', 'нейтральный', 'огласка'].includes(t));
        const positiveVariants = [
            `Итог для команды: гонорар ${contract.reward} eb выплачен, а «${contract.title}» закрывает дело в пользу ${contract.client}.`,
            `После операции ${contract.client} переводит ${contract.reward} eb и обещает команде новые заказы.`,
            `Дело «${contract.title}» закрыто: ${contract.client} доволен, а по городу расходится молва о команде.`
        ];
        const negativeVariants = [
            `Итог для команды: «${contract.title}» оставляет после себя последствия, с которыми придётся жить дальше.${antagonist ? ` ${antagonist.role} ${antagonist.name} всё ещё в игре.` : ''}`,
            `Победа далась недёшево: ${contract.client} получает своё, но тень прошлого ещё напомнит о себе.${antagonist ? ` ${antagonist.role} ${antagonist.name} не исчез бесследно.` : ''}`,
            `Формально «${contract.title}» завершён, но цена и последствия ещё аукнутся команде.${antagonist ? ` ${antagonist.role} ${antagonist.name} успел оставить зацепку.` : ''}`
        ];
        const consequence = positive
            ? (pick(positiveVariants) || positiveVariants[0])
            : (pick(negativeVariants) || negativeVariants[0]);
        return {
            ...template,
            text: `${base}\n\n${consequence}`
        };
    }

    static buildNPCs(contract, playerCount, plan) {
        const npcs = { allies: [], enemies: [], neutral: [] };
        if (!plan) {
            // Минимальный резервный путь, если метод вызван вне generate.
            const templates = NPCGenerator.getTemplates ? NPCGenerator.getTemplates() : {};
            const keys = Object.keys(templates).filter(k => !templates[k].machine && templates[k].threat === 'Mook');
            const count = Math.max(2, Math.floor((playerCount || 4) / 2));
            const usedNames = new Set();
            for (let i = 0; i < count; i++) {
                const key = pick(keys) || keys[0];
                if (!key) break;
                const template = templates[key];
                npcs.enemies.push({ ...template, name: uniqueName(usedNames, { nicknameChance: 0.25 }), role: template.roles?.[0] || template.name });
            }
            return npcs;
        }

        // Союзники — только ключевые NPC сюжета (а не случайные шаблоны).
        (plan.coreCast || []).forEach(npc => {
            if (!npc || npc.storyFunction === 'Контакт заказчика' || npc.storyFunction === 'Цель контракта') return;
            npcs.allies.push({
                ...npc,
                name: npc.name,
                role: npc.role,
                description: npc.description || '',
                motivation: npc.motivation || '',
                tags: asArray(npc.tags).slice()
            });
            npcs.neutral.push({
                ...npc,
                name: npc.name,
                role: npc.role,
                description: npc.description || '',
                motivation: npc.motivation || '',
                tags: asArray(npc.tags).slice()
            });
        });

        // Враги — все уникальные противники, реально встречавшиеся в битах.
        const usedNames = new Set();
        const roster = [];
        const seen = new Set();
        plan.usedEnemies.forEach(enemy => {
            const key = enemy.id || `${enemy.name}|${enemy.role}`;
            if (seen.has(key)) return;
            seen.add(key);
            const isMachine = isMachineEnemy(enemy);
            const isAntagonist = !!enemy.isAntagonist || !!enemy.fixedName;
            const roleLabel = enemy.role || enemy.name;
            const displayName = isAntagonist
                ? enemy.name
                : (isMachine
                    ? (enemy.name || enemy.role || 'Машина')
                    : uniqueName(usedNames, { nicknameChance: enemy.threat === 'Mook' ? 0.35 : 0.2 }));
            roster.push({
                ...enemy,
                roles: [roleLabel],
                role: roleLabel,
                name: displayName,
                description: enemy.description || `Противник по сценарию «${contract.title}».`,
                tags: asArray(enemy.tags).slice(),
                threat: enemy.threat
            });
        });
        // Порядок: от пешек к боссу, чтобы состав читался как эскалация.
        const order = { 'Mook': 0, 'Lieutenant': 1, 'Mini-Boss': 2, 'Boss': 3 };
        roster.sort((a, b) => (order[a.threat] ?? 9) - (order[b.threat] ?? 9));
        npcs.enemies = roster;
        return npcs;
    }

    static buildEncounters(zone, time, playerCount, options = {}) {
        const safeZone = ['corporate', 'moderate', 'combat', 'hot'].includes(zone) ? zone : 'moderate';
        const safeTime = ['day', 'evening', 'night'].includes(time) ? time : 'day';
        const pc = Math.max(1, parseInt(playerCount, 10) || 4);
        const complexity = options.complexity || 'medium';
        const count = complexity === 'short' ? 1 : complexity === 'long' ? 2 : 1 + (Math.random() < 0.5 ? 1 : 0);
        const usedTitles = new Set();
        const result = [];
        for (let i = 0; i < count; i++) {
            let encounter = null;
            for (let attempt = 0; attempt < 12; attempt++) {
                const roll = Math.floor(Math.random() * 100) + 1;
                const candidate = EncounterGenerator.pickEncounter(safeZone, safeTime, roll, pc);
                if (!candidate || usedTitles.has(candidate.title)) continue;
                encounter = {
                    title: candidate.title,
                    description: candidate.description,
                    threat: candidate.threat,
                    time: safeTime,
                    zone: safeZone,
                    pc
                };
                break;
            }
            if (encounter) {
                usedTitles.add(encounter.title);
                result.push(encounter);
            }
        }
        return result;
    }
}
