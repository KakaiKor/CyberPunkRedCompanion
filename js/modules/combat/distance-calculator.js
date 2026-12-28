import { RANGES, RANGE_DV } from './range-dv.js';

export class DistanceCalculator {
    constructor() {
        const distTable = {
            pistol: RANGE_DV.pistol,
            smg: RANGE_DV.smg,
            shotgun: RANGE_DV.shotgun,
            rifle: RANGE_DV.rifle,
            sniper: RANGE_DV.sniper,
            bow: RANGE_DV.bow
        };
        const weaponSelect = document.getElementById('weaponDistanceSelect');
        const slider = document.getElementById('distanceSlider');
        const update = () => {
            const weapon = weaponSelect.value;
            const dist = parseInt(slider.value);
            document.getElementById('distanceValue').innerText = dist;
            const row = distTable[weapon];
            let sl = null;
            for (let i = 0; i < RANGES.length; i++) if (dist >= RANGES[i].min && dist <= RANGES[i].max) { sl = row[i]; break; }
            document.getElementById('slValue').textContent = (sl !== null && sl !== undefined) ? sl : "вне дальности";
            let bestIdx = -1, minSL = Infinity;
            for (let i = 0; i < row.length; i++) if (row[i] !== null && row[i] < minSL) { minSL = row[i]; bestIdx = i; }
            const goldenDiv = document.getElementById('goldenZone');
            const goldenInfo = document.getElementById('goldenZoneInfo');
            if (bestIdx !== -1 && goldenDiv) {
                const left = (RANGES[bestIdx].min / 800) * 100;
                const width = (RANGES[bestIdx].max - RANGES[bestIdx].min) * (100 / 800);
                goldenDiv.style.left = `${left}%`;
                goldenDiv.style.width = `${width}%`;
                goldenDiv.style.display = 'block';
                goldenInfo.innerHTML = `✨ Золотая зона: ${RANGES[bestIdx].label} (СЛ = ${minSL})`;
            } else if (goldenDiv) goldenDiv.style.display = 'none';
        };
        weaponSelect.addEventListener('change', update);
        slider.addEventListener('input', update);
        update();
    }
}
