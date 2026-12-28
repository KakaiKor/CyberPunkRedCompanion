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
    corporate: ['npc_naem_1', 'npc_ul_2', 'npc_naem_2', 'npc_tech_1', 'npc_pol_1'],
    street: ['npc_naem_2', 'npc_ul_2', 'npc_ul_3', 'npc_tech_1', 'npc_ul_4'],
    nomad: ['npc_koch_2', 'npc_tech_1', 'npc_naem_1', 'npc_pol_1'],
    law: ['npc_pol_1', 'npc_ul_4', 'npc_naem_2', 'npc_ul_2'],
    tech: ['npc_tech_1', 'npc_ul_2', 'npc_naem_2', 'npc_korp_2'],
    media: ['npc_ul_4', 'npc_rok_1', 'npc_ul_2', 'npc_naem_2'],
    horror: ['npc_naem_1', 'npc_naem_2', 'npc_ul_3', 'npc_pol_2']
};

const ANTAGONIST_ROLES = {
    corporate: { easy: 'Начальник охраны объекта', medium: 'Начальник службы безопасности', hard: 'Корпоративный убийца', deadly: 'Директор по особым поручениям' },
    street: { easy: 'Лидер банды', medium: 'Лидер банды', hard: 'Криминальный авторитет', deadly: 'Криминальный авторитет' },
    nomad: { easy: 'Лидер рейдеров', medium: 'Вождь конкурирующего клана', hard: 'Вождь конкурирующего клана', deadly: 'Лидер рейдеров пустошей' },
    law: { easy: 'Продажный офицер NCPD', medium: 'Командир спецотряда', hard: 'Командир MAX-TAC', deadly: 'Начальник тайной полиции' },
    tech: { easy: 'Охранник серверной', medium: 'Теневой нетраннер', hard: 'Руководитель проекта', deadly: 'Хакер-кукловод' },
    media: { easy: 'Корпоративный продюсер', medium: 'Медиа-магнат', hard: 'Закулисный кукловод', deadly: 'Кукловод общественного мнения' },
    horror: { easy: 'Лидер мусорщиков', medium: 'Глава культа', hard: 'Киберпсих', deadly: 'Киберпсих-альфа' }
};

const ANTAGONIST_THREAT = { easy: 'Lieutenant', medium: 'Mini-Boss', hard: 'Boss', deadly: 'Boss' };

const DEV_POOLS = {
    extraction: ['dev_taynaya_vstrecha', 'dev_ulika', 'dev_skrytoe_nablyudenie', 'dev_dobycha_informatsii', 'dev_nayti_soyuznika', 'dev_predatelstvo', 'dev_podstavili', 'dev_raskrytaya_slabost', 'dev_raskrytoe_preimushchestvo', 'dev_otstuplenie', 'dev_peregovory', 'dev_rezkiy_povorot'],
    elimination: ['dev_skrytoe_nablyudenie', 'dev_ulika', 'dev_dobycha_informatsii', 'dev_nayti_soyuznika', 'dev_predvoshishchenie', 'dev_raskrytaya_slabost', 'dev_predatelstvo', 'dev_podstavili', 'dev_otstuplenie', 'dev_raskrytoe_preimushchestvo', 'dev_peregovory', 'dev_taynaya_vstrecha'],
    protection: ['dev_taynaya_vstrecha', 'dev_predvoshishchenie', 'dev_predatelstvo', 'dev_podstavili', 'dev_sabotazh', 'dev_raskrytaya_slabost', 'dev_soyuz', 'dev_peregovory', 'dev_dobycha_informatsii', 'dev_ulika', 'dev_tehnologicheskiy_sboy', 'dev_nayti_soyuznika'],
    theft: ['dev_skrytoe_nablyudenie', 'dev_dobycha_informatsii', 'dev_ulika', 'dev_golovolomka', 'dev_taynaya_vstrecha', 'dev_sabotazh', 'dev_predatelstvo', 'dev_podstavili', 'dev_raskrytoe_preimushchestvo', 'dev_otstuplenie', 'dev_diversiya', 'dev_nayti_soyuznika'],
    sabotage: ['dev_taynaya_vstrecha', 'dev_ulika', 'dev_diversiya', 'dev_sabotazh', 'dev_dobycha_informatsii', 'dev_raskrytaya_slabost', 'dev_predatelstvo', 'dev_podstavili', 'dev_raskrytoe_preimushchestvo', 'dev_pobeg', 'dev_tehnologicheskiy_sboy'],
    transport: ['dev_taynaya_vstrecha', 'dev_ulika', 'dev_predvoshishchenie', 'dev_opasnyy_put', 'dev_sabotazh', 'dev_predatelstvo', 'dev_podstavili', 'dev_peregovory', 'dev_soyuz', 'dev_raskrytaya_slabost', 'dev_pobeg', 'dev_otstuplenie'],
    espionage: ['dev_skrytoe_nablyudenie', 'dev_dobycha_informatsii', 'dev_ulika', 'dev_golovolomka', 'dev_taynaya_vstrecha', 'dev_lozh_raskryta', 'dev_predatelstvo', 'dev_podstavili', 'dev_raskrytoe_preimushchestvo', 'dev_otkrovenie_polnoe', 'dev_oshibka_lichnosti'],
    psyop: ['dev_taynaya_vstrecha', 'dev_ulika', 'dev_sluhi_i_dezinformatsiya', 'dev_peregovory', 'dev_soyuz', 'dev_podstavili', 'dev_lozh_raskryta', 'dev_predatelstvo', 'dev_raskrytoe_preimushchestvo', 'dev_oshibka_lichnosti', 'dev_novyy_zakaz', 'dev_otkrovenie_polnoe']
};

const CLIFF_POOLS = {
    extraction: ['cliff_zasada', 'cliff_stolknovenie', 'cliff_presledovanie', 'cliff_pogonya', 'cliff_shturm_zdaniya', 'cliff_vzlom_servera', 'cliff_srazhenie_s_robotami', 'cliff_prepyatstviya', 'cliff_zastava_na_doroge', 'cliff_perestrelka_v_koridore', 'cliff_sryv_sdelki'],
    elimination: ['cliff_zasada', 'cliff_duel', 'cliff_bitva', 'cliff_shturm_zdaniya', 'cliff_perestrelka_v_koridore', 'cliff_boy_v_bar', 'cliff_poisk_krota', 'cliff_srazhenie_s_robotami', 'cliff_presledovanie', 'cliff_shturm_konvoya'],
    protection: ['cliff_zasada', 'cliff_stolknovenie', 'cliff_konfrontatsiya', 'cliff_shturm_zdaniya', 'cliff_srazhenie_s_robotami', 'cliff_osada_zdaniya', 'cliff_prepyatstviya', 'cliff_presledovanie', 'cliff_perestrelka_v_koridore', 'cliff_vzorvite_most'],
    theft: ['cliff_vzlom_servera', 'cliff_prepyatstviya', 'cliff_zasada', 'cliff_shturm_zdaniya', 'cliff_perestrelka_v_koridore', 'cliff_srazhenie_s_robotami', 'cliff_presledovanie', 'cliff_pobeg_iz_tyurmy', 'cliff_sryv_sdelki'],
    sabotage: ['cliff_srazhenie_s_robotami', 'cliff_monstr', 'cliff_prepyatstviya', 'cliff_shturm_zdaniya', 'cliff_zasada', 'cliff_vzryv_na_proizvodstve', 'cliff_obval_tunnelya', 'cliff_pobeg_iz_tyurmy', 'cliff_osada_zdaniya'],
    transport: ['cliff_gonka', 'cliff_pogonya', 'cliff_pogonya_na_trasse', 'cliff_zasada', 'cliff_zastava_na_doroge', 'cliff_obval_tunnelya', 'cliff_shturm_konvoya', 'cliff_vozdushnyy_boy', 'cliff_presledovanie', 'cliff_sryv_sdelki'],
    espionage: ['cliff_vzlom_servera', 'cliff_presledovanie', 'cliff_poisk_krota', 'cliff_zasada', 'cliff_konfrontatsiya', 'cliff_perestrelka_v_koridore', 'cliff_sryv_sdelki', 'cliff_vzorvite_most'],
    psyop: ['cliff_konfrontatsiya', 'cliff_sryv_sdelki', 'cliff_poisk_krota', 'cliff_boy_v_bar', 'cliff_presledovanie', 'cliff_zasada', 'cliff_konfrontatsiya', 'cliff_shturm_zdaniya']
};

const CLUE_POOLS = {
    extraction: ['clue_wit_2', 'clue_wit_1', 'clue_doc_1', 'clue_phys_2', 'clue_wit_3'],
    elimination: ['clue_phys_1', 'clue_phys_2', 'clue_phys_3', 'clue_wit_1', 'clue_wit_3', 'clue_doc_2'],
    protection: ['clue_wit_2', 'clue_wit_1', 'clue_phys_2', 'clue_doc_1', 'clue_wit_3'],
    theft: ['clue_doc_1', 'clue_doc_2', 'clue_phys_2', 'clue_wit_2', 'clue_doc_4'],
    sabotage: ['clue_doc_4', 'clue_doc_3', 'clue_phys_2', 'clue_wit_2', 'clue_wit_1'],
    transport: ['clue_doc_1', 'clue_phys_1', 'clue_wit_3', 'clue_phys_2', 'clue_wit_1'],
    espionage: ['clue_doc_1', 'clue_doc_2', 'clue_phys_2', 'clue_wit_2', 'clue_doc_3'],
    psyop: ['clue_doc_2', 'clue_wit_2', 'clue_wit_1', 'clue_doc_1', 'clue_wit_3']
};

const ITEM_POOLS = {
    extraction: ['item_cyber_2', 'item_weapon_1', 'item_gear_1', 'item_tool_2'],
    elimination: ['item_weapon_1', 'item_weapon_2', 'item_cyber_1', 'item_cyber_2'],
    protection: ['item_cyber_2', 'item_weapon_1', 'item_gear_1', 'item_tool_2'],
    theft: ['item_gear_2', 'item_tool_2', 'item_cyber_2', 'item_art_2'],
    sabotage: ['item_tool_1', 'item_tool_2', 'item_weapon_2', 'item_cyber_2'],
    transport: ['item_gear_1', 'item_weapon_2', 'item_art_1', 'item_gear_2'],
    espionage: ['item_gear_2', 'item_art_2', 'item_tool_2', 'item_cyber_2'],
    psyop: ['item_gear_2', 'item_art_2', 'item_gear_3', 'item_cyber_2']
};

const CLIMAX_POOLS = {
    extraction: ['climax_finalnyy_akt', 'climax_finalnaya_bitva', 'climax_ohota_za_golovoy', 'climax_evakuatsiya'],
    elimination: ['climax_finalnaya_bitva', 'climax_duel_s_bossom', 'climax_finalnyy_akt', 'climax_ohota_za_golovoy'],
    protection: ['climax_finalnyy_akt', 'climax_finalnaya_bitva', 'climax_evakuatsiya', 'climax_soyuz_s_vragom'],
    theft: ['climax_finalnyy_akt', 'climax_finalnaya_bitva', 'climax_raskrytie_zagovora', 'climax_ohota_za_golovoy'],
    sabotage: ['climax_finalnaya_bitva', 'climax_vzryv', 'climax_finalnyy_akt', 'climax_evakuatsiya'],
    transport: ['climax_finalnaya_bitva', 'climax_ohota_za_golovoy', 'climax_finalnyy_akt', 'climax_evakuatsiya'],
    espionage: ['climax_finalnyy_akt', 'climax_finalnoe_otkrovenie', 'climax_raskrytie_zagovora', 'climax_finalnaya_bitva'],
    psyop: ['climax_finalnoe_otkrovenie', 'climax_raskrytie_zagovora', 'climax_sudebnoe_shou', 'climax_finalnyy_akt']
};

const RESOLUTION_POOLS = {
    extraction: ['res_schastlivyy_konets', 'res_uspeh_s_poteryami', 'res_antagonist_sbegaet', 'res_zasluga'],
    elimination: ['res_antagonist_ubit', 'res_antagonist_svergnut', 'res_schastlivyy_konets', 'res_uspeh_s_poteryami'],
    protection: ['res_schastlivyy_konets', 'res_uspeh_s_poteryami', 'res_primirie', 'res_antagonist_svergnut'],
    theft: ['res_schastlivyy_konets', 'res_antagonist_sbegaet', 'res_uspeh_s_poteryami', 'res_sohranenie_tayny'],
    sabotage: ['res_schastlivyy_konets', 'res_uspeh_s_poteryami', 'res_pirrova_pobeda', 'res_bolshaya_ugroza'],
    transport: ['res_schastlivyy_konets', 'res_uspeh_s_poteryami', 'res_novaya_ugroza', 'res_antagonist_sbegaet'],
    espionage: ['res_schastlivyy_konets', 'res_sohranenie_tayny', 'res_antagonist_sbegaet', 'res_uspeh_s_poteryami'],
    psyop: ['res_schastlivyy_konets', 'res_zasluga', 'res_primirie', 'res_sohranenie_tayny']
};

const HARD_RESOLUTION_EXTRA = ['res_pirrova_pobeda', 'res_antagonist_sbegaet', 'res_bolshaya_ugroza', 'res_finalnyy_kliffhengher', 'res_novaya_ugroza', 'res_obman', 'res_nachalo_bolshoy_igry', 'res_izgnanie', 'res_prinuzhdenie'];

const HOOK_TEXTS = {
    extraction: [
        { type: 'Тайный заказчик', text: '{contactName} ({contactRole}) от имени {client} выходит на команду с заказом «{title}»: нужно {objective} — {location}, срок — {timeLimit}. Заказчик платит {reward} eb и требует, чтобы цель осталась невредимой.' },
        { type: 'Похищение', text: '{contactName} от {client} собирает команду для срочной операции: {objective} — {location}. По данным разведки, к цели уже тянутся подручные противника, а {antagonistRole} {antagonistName} лично курирует операцию — у команды есть только {timeLimit}.' }
    ],
    elimination: [
        { type: 'Тайный заказчик', text: '{contactName} ({contactRole}) передаёт команде заказ от {client}: {objective} — {location}. Срок — {timeLimit}, гонорар — {reward} eb. Заказчик требует подтверждения выполнения и не прощает осечек.' },
        { type: 'Охота началась', text: 'Команда получает цель через своего связного: {contactName} ({client}). Задача — {objective} — {location}. {antagonistRole} {antagonistName} уже знает, что за ним пришли, и готовится к встрече.' }
    ],
    protection: [
        { type: 'Срочный контракт', text: '{contactName} ({contactRole}) от {client} нанимает команду: {objective} — {location}. Главная угроза — {antagonistRole} {antagonistName}. Времени — {timeLimit}, оплата — {reward} eb.' },
        { type: 'Угроза близка', text: '{contactName} передаёт команде срочный заказ от {client}: {objective} — {location}. Разведка сообщает, что {antagonistRole} {antagonistName} уже готовит своих людей к броску на объект; у команды {timeLimit} на подготовку.' }
    ],
    theft: [
        { type: 'Тихое дело', text: '{contactName} ({contactRole}) от {client} предлагает работу: {objective} — {location}. Нужно уложиться в {timeLimit} и не оставить следов. Награда — {reward} eb.' },
        { type: 'Тайный заказчик', text: '{client} действует через своего представителя: {contactName} передаёт команде задание — {objective} — {location}. Объект охраняет {antagonistRole} {antagonistName}, но у команды есть {timeLimit}, чтобы провернуть дело.' }
    ],
    sabotage: [
        { type: 'Заказ на диверсию', text: '{contactName} ({contactRole}) передаёт заказ от {client}: {objective} — {location}. Срок — {timeLimit}, гонорар — {reward} eb. На объекте промышляет {antagonistRole} {antagonistName}.' },
        { type: 'Кризис', text: '{contactName} получает от {client} срочное задание остановить то, что готовит {antagonistRole} {antagonistName}: команде нужно {objective} — {location}. На всё — {timeLimit}, иначе последствия будут городскими.' }
    ],
    transport: [
        { type: 'Деликатный груз', text: '{contactName} ({contactRole}) от {client} поручает перевозку: {objective} — {location}. Маршрут опасен, по следу уже идут бойцы противника, а {antagonistRole} {antagonistName} лично ведёт охоту. Срок — {timeLimit}, оплата — {reward} eb.' },
        { type: 'Срочный рейс', text: 'Команде нужно {objective} — {location}. Заказчик — {client}, связной — {contactName}. {antagonistRole} {antagonistName} твёрдо намерен перехватить груз до конца срока ({timeLimit}).' }
    ],
    espionage: [
        { type: 'Секретный пакет', text: '{contactName} ({contactRole}) от {client} ставит задачу: {objective} — {location}. Операция строго конфиденциальна, срок — {timeLimit}, награда — {reward} eb. На объекте действует {antagonistRole} {antagonistName}.' },
        { type: 'Тайный заказчик', text: '{contactName} передаёт команде задание от {client}: {objective} — {location}. Система безопасности уже насторожена, а {antagonistRole} {antagonistName} лично курирует объект.' }
    ],
    psyop: [
        { type: 'Игра разума', text: '{contactName} ({contactRole}) от {client} запускает операцию «{title}»: нужно {objective} — {location}. Срок — {timeLimit}, бюджет — {reward} eb. Противостоит команде {antagonistRole} {antagonistName}.' },
        { type: 'Информационная атака', text: '{contactName} передаёт команде заказ от {client}: нужно повлиять на умы — {objective} — {location}. {antagonistRole} {antagonistName} уже готовит контрнарратив, и у команды {timeLimit}.' }
    ]
};

const HOOK_OPENINGS = {
    extraction: 'Команда встречается с {contactName} в точке сбора «{safeSpot}». На столе — досье с уликой «{clueName}» и фотографией цели: {target}.',
    elimination: 'В точке сбора «{safeSpot}» {contactName} кладёт перед командой папку с уликой «{clueName}» и данными на {antagonistName} ({antagonistRole}).',
    protection: 'В точке сбора «{safeSpot}» {contactName} знакомит команду с деталями охраны и передаёт улику «{clueName}»: объект — {target}.',
    theft: 'В точке сбора «{safeSpot}» {contactName} показывает план объекта и улику «{clueName}»: цель — {target}.',
    sabotage: 'В точке сбора «{safeSpot}» {contactName} раскладывает схему объекта и улику «{clueName}»: задача — {objective}.',
    transport: 'В точке сбора «{safeSpot}» {contactName} передаёт маршрут и улику «{clueName}»: груз — {target}.',
    espionage: 'В точке сбора «{safeSpot}» {contactName} передаёт зашифрованный чип с уликой «{clueName}» и легенду для внедрения.',
    psyop: 'В точке сбора «{safeSpot}» {contactName} показывает подборку компромата (улика «{clueName}») и план информационной операции.'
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
    const desired = complexity === 'long' ? 4 : 3;
    const client = String(contract.client || '');

    let contactId = null;
    for (const [re, id] of CLIENT_CONTACT_RULES) {
        if (re.test(client)) { contactId = id; break; }
    }
    if (!contactId || !findNpc(contactId)) {
        const themeFallback = { corporate: 'npc_korp_1', street: 'npc_ul_4', nomad: 'npc_koch_1', law: 'npc_pol_1', tech: 'npc_tech_1', media: 'npc_med_1', horror: 'npc_ul_3' };
        contactId = themeFallback[theme] || 'npc_ul_4';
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
    const role = elimination
        ? roleLabelForTarget(contract.target)
        : (roles[diff] || roles.medium);
    const name = uniqueName(usedNames, { nicknameChance: 0.3 });
    const description = elimination
        ? `${role} ${name} — цель контракта «${contract.title}». Вооружён, охраняется и знает, что находится в списке.`
        : `${role} ${name} — главный противник сценария «${contract.title}». Мешает команде ${objectivePhrase(contract)} ${contract.location}.`;
    const motivation = elimination
        ? 'Выжить любой ценой и не дать команде завершить контракт.'
        : `Не дать команде ${objectivePhrase(contract)} и сохранить контроль над объектом.`;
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
    const fallback = STORY_CLUES.filter(c => !pool.includes(c));
    const result = [];
    for (const clue of [...pool, ...fallback]) {
        if (result.length >= count) break;
        if (clue && !result.some(c => c.id === clue.id)) result.push(clue);
    }
    return result;
}

function selectItems(contract, count) {
    const pool = (ITEM_POOLS[contract.type] || ITEM_POOLS.extraction)
        .map(findItem).filter(Boolean);
    const fallback = STORY_ITEMS.filter(i => !pool.includes(i));
    const result = [];
    for (const item of [...pool, ...fallback]) {
        if (result.length >= count) break;
        if (item && !result.some(i => i.id === item.id)) result.push(item);
    }
    return result;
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
        const castInfo = selectCoreCast(contract, theme, complexity);
        const antagonist = buildAntagonist(contract, theme, difficulty, castInfo.usedNames);
        const plan = {
            contract,
            theme,
            difficulty,
            complexity,
            primaryLocation,
            safeSpot,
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
                const candidates = beats.filter(b => b.beatType === 'Развитие');
                const beat = pick(candidates.length ? candidates : beats.slice(1)) || beats[1];
                if (beat) {
                    beat.twist = twist.text;
                    const marker = beat.text.search(/\n\n(?:👤|📍|🔍|📦|💀)\s/);
                    const twistBlock = `\n\n🔄 НЕОЖИДАННЫЙ ПОВОРОТ: ${twist.text}`;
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
            clueName: clue?.name || 'досье'
        };
        const text = fillTemplate(template.text, tokens);
        const example = fillTemplate(HOOK_OPENINGS[contract.type] || HOOK_OPENINGS.extraction, tokens);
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
        const totalCliffs = cliffIndices.length;
        const coreCast = plan.coreCast || [];
        const n = coreCast.length;
        let castCursor = 0;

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

            const loc = isDev ? (plan.safeSpot || plan.primaryLocation) : (plan.primaryLocation || plan.safeSpot);
            const beatNpcs = [];
            if (n > 0) {
                beatNpcs.push(coreCast[castCursor % n]);
                castCursor += 1;
                if (isDev) {
                    beatNpcs.push(coreCast[castCursor % n]);
                    castCursor += 1;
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
                const isFinalCliff = cliffOrder === totalCliffs - 1;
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
        const matchesTone = (t) => tone === 'all' || !tone || asArray(t.tags).includes(tone);
        const ordered = [];
        const add = (list) => {
            list.forEach(t => {
                if (t && !ordered.some(o => o.id === t.id)) ordered.push(t);
            });
        };
        add(shuffle(preferred.filter(matchesTone)));
        add(shuffle(preferred.filter(t => !matchesTone(t))));
        add(shuffle(source.filter(matchesTone)));
        add(shuffle(source));
        return ordered;
    }

    static _pickBeatEnemies(contract, plan, { isFinalCliff, cliffOrder }) {
        const theme = plan.theme;
        const pool = STORY_ENEMIES.filter(enemy => enemy && enemy.threat !== '—' && asArray(enemy.themes).includes(theme));
        const usable = pool.length ? pool : STORY_ENEMIES.filter(e => e.threat !== '—');
        const machines = usable.filter(e => /турел|дрон/i.test(`${e.name} ${e.description}`));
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
        const templates = pool.map(id => STORY_CLIMAXES.find(t => t.id === id)).filter(Boolean);
        const template = pick(templates.length ? templates : STORY_CLIMAXES) || STORY_CLIMAXES[0];
        const antagonist = plan.antagonist;
        const clue = plan.usedClues?.[plan.usedClues.length - 1] || plan.clues?.[0] || null;
        const item = plan.usedItems?.[0] || plan.items?.[0] || null;
        const base = StoryDirector.customizeBeatText(template.text, contract);
        const sceneParts = [
            `Финал разворачивается ${contract.location}.`,
            `${antagonist.role} ${antagonist.name} делает последнюю ставку.`,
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
        const positive = tags.some(t => ['победа', 'финал', 'оптимизм', 'перемирие', 'эпилог', 'нейтральный'].includes(t));
        const consequence = positive
            ? `Итог для команды: гонорар ${contract.reward} eb выплачен, а «${contract.title}» закрывает дело в пользу ${contract.client}.`
            : `Итог для команды: «${contract.title}» оставляет после себя последствия, с которыми придётся жить дальше.${antagonist ? ` ${antagonist.role} ${antagonist.name} всё ещё в игре.` : ''}`;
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
            const isMachine = /турел|дрон/i.test(`${enemy.name} ${enemy.role || ''} ${enemy.description || ''}`);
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
