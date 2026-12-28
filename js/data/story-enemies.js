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
  }
];
