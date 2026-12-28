// data/story-enemies.js
// База шаблонов врагов для генератора историй.
// themes — тематические направления сценария, к которым подходит противник.

export const STORY_ENEMIES = [
  {
    id: 'enemy_mook_1',
    name: 'Уличный бандит',
    role: 'Уличный бандит',
    threat: 'Mook',
    quantity: '2d6',
    description: 'Обычные гангстеры с дешёвым оружием и кожаными жилетами.',
    tags: ['уличный', 'лёгкий'],
    themes: ['street', 'horror', 'media', 'law', 'tech']
  },
  {
    id: 'enemy_mook_2',
    name: 'Охранник корпорации',
    role: 'Охранник корпорации',
    threat: 'Mook',
    quantity: '1d6+2',
    description: 'Обученные охранники в лёгком арморджеке, вооружены ПП или штурмовыми винтовками.',
    tags: ['корпоративный', 'средний'],
    themes: ['corporate', 'tech', 'law', 'media']
  },
  {
    id: 'enemy_mook_3',
    name: 'Кочевник-налётчик',
    role: 'Кочевник-налётчик',
    threat: 'Mook',
    quantity: '1d6',
    description: 'Вооружённые налётчики на мотоциклах и багги: дробовики, арбалеты и самодельная броня.',
    tags: ['кочевник', 'средний'],
    themes: ['nomad', 'street']
  },
  {
    id: 'enemy_mook_4',
    name: 'Патрульный NCPD',
    role: 'Патрульный NCPD',
    threat: 'Mook',
    quantity: '2d3',
    description: 'Офицеры в тяжёлом арморджеке с пистолетами и дубинками. Проверяют документы и не любят вооружённых чужаков.',
    tags: ['законник', 'средний'],
    themes: ['law', 'corporate', 'street']
  },
  {
    id: 'enemy_mook_5',
    name: 'Мусорщик-мародёр',
    role: 'Мусорщик-мародёр',
    threat: 'Mook',
    quantity: '2d4',
    description: 'Оборванные обитатели руин с ножами, ломами и старыми пистолетами. Сначала стреляют, потом спрашивают.',
    tags: ['уличный', 'хоррор'],
    themes: ['horror', 'street', 'nomad']
  },
  {
    id: 'enemy_mook_6',
    name: 'Охранник серверной',
    role: 'Охранник серверной',
    threat: 'Mook',
    quantity: '1d4+1',
    description: 'Техники с электрошокерами и ПП, знающие каждый кабель на объекте. При тревоге блокируют двери.',
    tags: ['техно', 'средний'],
    themes: ['tech', 'corporate']
  },
  {
    id: 'enemy_lieut_1',
    name: 'Лидер банды',
    role: 'Лидер банды',
    threat: 'Lieutenant',
    quantity: '1',
    description: 'Опытный боец с кибероружием и усиленными рефлексами.',
    tags: ['уличный', 'сложный'],
    themes: ['street', 'horror']
  },
  {
    id: 'enemy_lieut_2',
    name: 'Соло-наёмник',
    role: 'Соло-наёмник',
    threat: 'Lieutenant',
    quantity: '1d3',
    description: 'Профессиональные убийцы с лучшим снаряжением и имплантами.',
    tags: ['наёмник', 'сложный'],
    themes: ['corporate', 'street', 'law', 'media', 'tech', 'nomad', 'horror']
  },
  {
    id: 'enemy_lieut_3',
    name: 'Офицер спецотряда',
    role: 'Офицер спецотряда',
    threat: 'Lieutenant',
    quantity: '1',
    description: 'Командир штурмовой группы в полной броне: тактика, связь и тяжёлое оружие.',
    tags: ['корпоративный', 'законник'],
    themes: ['corporate', 'law', 'tech', 'media']
  },
  {
    id: 'enemy_lieut_4',
    name: 'Кочевник-ветеран',
    role: 'Кочевник-ветеран',
    threat: 'Lieutenant',
    quantity: '1',
    description: 'Закалённый в дорожных войнах боец клана с трофейной винтовкой и кибероптикой.',
    tags: ['кочевник', 'сложный'],
    themes: ['nomad', 'horror']
  },
  {
    id: 'enemy_boss_1',
    name: 'Киберпсих',
    role: 'Киберпсих',
    threat: 'Mini-Boss',
    quantity: '1',
    description: 'Опасный киберпсих с несколькими имплантами и боевым безумием.',
    tags: ['хоррор', 'опасный'],
    themes: ['horror', 'street', 'tech']
  },
  {
    id: 'enemy_boss_2',
    name: 'Корпоративный убийца',
    role: 'Корпоративный убийца',
    threat: 'Mini-Boss',
    quantity: '1',
    description: 'Элитный боец корпорации, готовый на всё ради выполнения задачи.',
    tags: ['корпоративный', 'опасный'],
    themes: ['corporate', 'tech', 'law', 'media']
  },
  {
    id: 'enemy_boss_3',
    name: 'Криминальный авторитет',
    role: 'Криминальный авторитет',
    threat: 'Mini-Boss',
    quantity: '1',
    description: 'Хозяин района с личной охраной, связями в NCPD и арсеналом в каждом тайнике.',
    tags: ['уличный', 'опасный'],
    themes: ['street', 'media']
  },
  {
    id: 'enemy_boss_4',
    name: 'Вождь рейдеров',
    role: 'Вождь рейдеров',
    threat: 'Mini-Boss',
    quantity: '1',
    description: 'Предводитель дорожной банды, который держит клан железной рукой и не прощает вторжения.',
    tags: ['кочевник', 'опасный'],
    themes: ['nomad']
  },
  {
    id: 'enemy_boss_5',
    name: 'Глава культа',
    role: 'Глава культа',
    threat: 'Mini-Boss',
    quantity: '1',
    description: 'Лидер фанатиков с имплантами и преданными телохранителями, готовыми умереть по слову.',
    tags: ['хоррор', 'опасный'],
    themes: ['horror', 'media']
  },
  {
    id: 'enemy_vehicle_1',
    name: 'Автоматическая турель',
    role: 'Автоматическая турель',
    threat: 'Mook',
    quantity: '1d4',
    description: 'Стационарная турель с автоматическим огнём. Неподвижна, но очень точна.',
    tags: ['техно', 'оборона'],
    themes: ['corporate', 'tech', 'law', 'horror', 'street']
  },
  {
    id: 'enemy_vehicle_2',
    name: 'Дрон-наблюдатель',
    role: 'Дрон-наблюдатель',
    threat: 'Mook',
    quantity: '1d6',
    description: 'Небольшие летающие дроны с камерами, могут вызывать подкрепление.',
    tags: ['техно', 'разведка'],
    themes: ['corporate', 'tech', 'law', 'horror', 'street']
  },
  {
    id: 'enemy_vehicle_3',
    name: 'Боевой дрон',
    role: 'Боевой дрон',
    threat: 'Mook',
    quantity: '1d3',
    description: 'Вооружённый летающий дрон с подвесным ПП. Держит дистанцию и бьёт очередями, пока цель не перестанет двигаться.',
    tags: ['техно', 'оборона'],
    themes: ['corporate', 'tech', 'law', 'street', 'horror']
  },
  {
    id: 'enemy_trap_1',
    name: 'Лазерная ловушка',
    role: 'Лазерная ловушка',
    threat: '—',
    quantity: '—',
    description: 'Смертельная лазерная сетка, наносящая серьёзный урон при касании.',
    tags: ['ловушка', 'оборона'],
    themes: ['corporate', 'tech', 'horror']
  },
  {
    id: 'enemy_mook_7',
    name: 'Курьер синдиката',
    role: 'Курьер синдиката',
    threat: 'Mook',
    quantity: '1d4',
    description: 'Быстрые и скользкие посыльные с пистолетами-пулемётами и зашифрованными кейсами. При опасности вызывают подмогу.',
    tags: ['криминал', 'лёгкий'],
    themes: ['corporate', 'street', 'media', 'tech']
  },
  {
    id: 'enemy_mook_8',
    name: 'Телохранитель-контрактник',
    role: 'Телохранитель-контрактник',
    threat: 'Mook',
    quantity: '1d3',
    description: 'Наёмные охранники в бронежилетах с дробовиками. Работают по контракту и не задают вопросов.',
    tags: ['корпоративный', 'средний'],
    themes: ['corporate', 'media', 'law', 'nomad']
  },
  {
    id: 'enemy_mook_9',
    name: 'Байкер-рейдер',
    role: 'Байкер-рейдер',
    threat: 'Mook',
    quantity: '1d6',
    description: 'Вооружённые налётчики на мотоциклах: обрезы, цепи и самодельная броня из дорожных знаков.',
    tags: ['кочевник', 'уличный'],
    themes: ['nomad', 'street', 'horror']
  },
  {
    id: 'enemy_mook_10',
    name: 'Сектант-фанатик',
    role: 'Сектант-фанатик',
    threat: 'Mook',
    quantity: '2d4',
    description: 'Одержимые последователи культа с мачете, шокерами и горящими глазами. Не боятся боли и смерти.',
    tags: ['хоррор', 'фанатик'],
    themes: ['horror', 'media']
  },
  {
    id: 'enemy_lieut_5',
    name: 'Куратор проекта',
    role: 'Куратор проекта',
    threat: 'Lieutenant',
    quantity: '1',
    description: 'Менеджер среднего звена с боевым имплантом и личной охраной. Предпочитает решать проблемы чужими руками.',
    tags: ['корпоративный', 'техно'],
    themes: ['corporate', 'tech', 'media']
  },
  {
    id: 'enemy_lieut_6',
    name: 'Кибер-самурай',
    role: 'Кибер-самурай',
    threat: 'Lieutenant',
    quantity: '1',
    description: 'Элитный телохранитель с мононитью и усиленными рефлексами. Держит слово и не отступает.',
    tags: ['корпоративный', 'экшн'],
    themes: ['corporate', 'street', 'law']
  },
  {
    id: 'enemy_lieut_7',
    name: 'Полевой командир кочевников',
    role: 'Полевой командир кочевников',
    threat: 'Lieutenant',
    quantity: '1',
    description: 'Ветеран дорожных войн с трофейной винтовкой и связью с разведкой клана.',
    tags: ['кочевник', 'экшн'],
    themes: ['nomad', 'street', 'horror']
  },
  {
    id: 'enemy_lieut_8',
    name: 'Инквизитор культа',
    role: 'Инквизитор культа',
    threat: 'Lieutenant',
    quantity: '1',
    description: 'Фанатик с кибернетическими имплантами и тяжёлым цепным оружием. Ведёт за собой десятки сектантов.',
    tags: ['хоррор', 'фанатик'],
    themes: ['horror', 'media']
  },
  {
    id: 'enemy_mini_1',
    name: 'Теневой нетраннер',
    role: 'Теневой нетраннер',
    threat: 'Mini-Boss',
    quantity: '1',
    description: 'Хакер, управляющий сетью дронов и турелей из защищённого узла. Без него система рушится.',
    tags: ['техно', 'опасный'],
    themes: ['tech', 'corporate', 'media']
  },
  {
    id: 'enemy_mini_2',
    name: 'Директор по особым поручениям',
    role: 'Директор по особым поручениям',
    threat: 'Mini-Boss',
    quantity: '1',
    description: 'Влиятельный корпорат с личным отрядом и доступом к спутниковой разведке. Его не запугать.',
    tags: ['корпоративный', 'опасный'],
    themes: ['corporate', 'law', 'media']
  },
  {
    id: 'enemy_mini_3',
    name: 'Глава синдиката',
    role: 'Глава синдиката',
    threat: 'Mini-Boss',
    quantity: '1',
    description: 'Хозяин чёрного рынка с сетью осведомителей и отрядом наёмников на посылках.',
    tags: ['уличный', 'опасный'],
    themes: ['street', 'media', 'corporate']
  },
  {
    id: 'enemy_mini_4',
    name: 'Хан дорожных баронов',
    role: 'Хан дорожных баронов',
    threat: 'Mini-Boss',
    quantity: '1',
    description: 'Правитель пустошей, под чьим началом десятки машин и хорошо укреплённая стоянка.',
    tags: ['кочевник', 'опасный'],
    themes: ['nomad', 'street']
  },
  {
    id: 'enemy_boss_6',
    name: 'Корпоративный директор',
    role: 'Корпоративный директор',
    threat: 'Boss',
    quantity: '1',
    description: 'Верхушка корпорации: личная армия, бронированный транспорт и связи на самом верху.',
    tags: ['корпоративный', 'босс'],
    themes: ['corporate', 'media', 'tech']
  },
  {
    id: 'enemy_boss_7',
    name: 'Психо-охотник MAX-TAC',
    role: 'Психо-охотник MAX-TAC',
    threat: 'Boss',
    quantity: '1',
    description: 'Элитный оперативник MAX-TAC в тяжёлой броне, заточенный под охоту на киберпсихов.',
    tags: ['законник', 'опасный'],
    themes: ['law', 'horror', 'street']
  },
  {
    id: 'enemy_boss_8',
    name: 'Барон пустошей',
    role: 'Барон пустошей',
    threat: 'Boss',
    quantity: '1',
    description: 'Легендарный вождь кочевников, объединивший несколько кланов под своей рукой.',
    tags: ['кочевник', 'опасный'],
    themes: ['nomad', 'street']
  },
  {
    id: 'enemy_boss_9',
    name: 'Проповедник Чёрного Пламени',
    role: 'Проповедник Чёрного Пламени',
    threat: 'Boss',
    quantity: '1',
    description: 'Харизматичный лидер культа с имплантами и фанатиками, готовыми умереть по одному слову.',
    tags: ['хоррор', 'фанатик'],
    themes: ['horror', 'media']
  }
];
