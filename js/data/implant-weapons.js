// Киберимпланты, которые являются встроенным оружием.
// Используются в карточке персонажа и в калькуляторе боя,
// чтобы «Когти», «Потрошители» и «Вампиры» не терялись среди имплантов.
export const implantWeapons = {
    'Когти': {
        name: 'Когти',
        melee: true,
        type: 'среднее',
        dmg: '2d6',
        rof: 2,
        conceal: 'да',
        notes: 'Выдвижные когти'
    },
    'Потрошители': {
        name: 'Потрошители',
        melee: true,
        type: 'тяжёлое',
        dmg: '3d6',
        rof: 2,
        conceal: 'да',
        notes: 'Когти из карбостекла'
    },
    'Вампиры': {
        name: 'Вампиры',
        melee: true,
        type: 'лёгкое',
        dmg: '1d6',
        rof: 2,
        conceal: 'да',
        notes: 'Клыки, контейнер для яда'
    }
};

export function findImplantWeapon(name) {
    return implantWeapons[name] || null;
}

// Возвращает список встроенного оружия для установленных имплантов.
export function getImplantWeapons(cyberware = []) {
    const list = [];
    for (const name of cyberware || []) {
        const weapon = implantWeapons[name];
        if (weapon && !list.some(w => w.name === weapon.name)) list.push(weapon);
    }
    return list;
}
