// js/modules/skill-check.js
// Калькулятор проверок навыков на странице «Персонаж → Основное».

import { allSkills, roleTemplates } from '../data/skills-data.js';
import { loadCharacter, saveCharacter } from '../storage.js';
import { getSoloBonuses } from './combat/solo-awareness.js';

const STAT_NAMES = {
    INT: 'ИНТ', REF: 'РЕФ', DEX: 'ЛВК', TECH: 'ТЕХ', COOL: 'КРУТ',
    WILL: 'ВОЛЯ', LUCK: 'УДЧ', MOVE: 'СКО', BODY: 'ТЕЛО', EMP: 'ЭМП'
};

const DIFFICULTY_INFO = {
    9: 'Простая',
    13: 'Обычная',
    15: 'Сложная',
    17: 'Трудная',
    21: 'Очень сложная',
    24: 'Крайне сложная',
    29: 'Почти невозможная'
};

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));

const PREFS_KEY = 'cpr_skill_check_prefs_v1';
const HISTORY_KEY = 'cpr_skill_check_history_v1';
const QUICK_SKILLS_MAX = 6;

// Группировка навыков по категориям (та же, что в wizard-step-skills.js)
const SKILL_CATEGORIES = {
    "Восприятие": ["Восприятие", "Скрытность", "Выслеживание", "Сопротивление пыткам/наркотикам", "Концентрация", "Танец", "Чтение по губам", "Скрытие/обнаружение объекта"],
    "Физические": ["Акробатика", "Атлетика", "Выносливость"],
    "Управление": ["Верховая езда", "Вождение", "Пилотирование", "Судовождение"],
    "Образование": ["Азартные игры", "Бизнес", "Бухгалтерия", "Бюрократия", "Выживание в дикой местности", "Дедукция", "Знание района", "Композиция", "Криминология", "Криптография", "Наука", "Образование", "Обращение с животными", "Поиск информации", "Тактика", "Язык (родной)"],
    "Рукопашные": ["Боевые искусства", "Драка", "Уклонение", "Холодное оружие"],
    "Творческие": ["Актёрское мастерство", "Игра на инструменте"],
    "Дальний бой": ["Автоогонь", "Длинноствольное оружие", "Короткоствольное оружие", "Луки и арбалеты", "Тяжёлое оружие"],
    "Социальные": ["Взяточничество", "Гардероб и стиль", "Допрос", "Общение", "Опыт на улицах", "Проницательность", "Торговля", "Убеждение", "Уход за собой"],
    "Технические": ["Авиатехника", "Автомеханика", "Взлом замков", "Взрывотехника", "Живопись/рисование/скульптура", "Карманная кража", "Кибертехника", "Оружейная техника", "Основы техники", "Парамедицина", "Первая помощь", "Судоремонт", "Фальсификация", "Фотография/видео", "Электроника/безопасность"]
};

export class SkillCheckCalculator {
    constructor() {
        this.history = [];      // последние 5 бросков
        this.maxHistory = 5;
        this._suppressLuckRecalc = false;
        this._open = false;
        this._activeIndex = -1;
        this._optionEls = [];
        this.skillItems = [];
        this._prefs = this.loadPrefs();
        this.targetDv = null;
        this.currentTotal = null;
        this.currentBase = null;

        this.selectEl = document.getElementById('skillCheckSkill');
        this.formulaEl = document.getElementById('skillCheckFormula');
        this.d10El = document.getElementById('skillCheckD10');
        this.modEl = document.getElementById('skillCheckModifier');
        this.luckEl = document.getElementById('skillCheckLuck');
        this.luckMaxEl = document.getElementById('skillCheckLuckMax');
        this.totalEl = document.getElementById('skillCheckTotal');
        this.totalValueEl = this.totalEl?.querySelector('.skill-check-total-value');
        this.diffContainer = document.getElementById('skillCheckDifficulties');
        this.verdictEl = document.getElementById('skillCheckVerdict');
        this.rollBtn = document.getElementById('skillCheckRollBtn');
        this.rollNoteEl = document.getElementById('skillCheckRollNote');
        this.resetBtn = document.getElementById('skillCheckResetBtn');
        this.historyEl = document.getElementById('skillCheckHistory');
        this.pickerEl = document.getElementById('skillCheckPicker');
        this.searchEl = document.getElementById('skillCheckSearch');
        this.optionsEl = document.getElementById('skillCheckOptions');
        this.quickEl = document.getElementById('skillCheckQuick');

        if (!this.selectEl) return;   // калькулятор не на странице — молча выходим

        // Список навыков выносим в портал на body: карточка обрезает контент
        // по clip-path (augmented-ui), и выпадающий список в ней не помещался.
        if (this.optionsEl) {
            this.optionsHost = document.createElement('div');
            this.optionsHost.className = 'skill-check-card skill-check-options-portal';
            this.optionsHost.hidden = true;
            this.optionsHost.appendChild(this.optionsEl);
            document.body.appendChild(this.optionsHost);
        }

        const savedDv = Number(this._prefs?.targetDv);
        this.targetDv = Object.prototype.hasOwnProperty.call(DIFFICULTY_INFO, savedDv) ? savedDv : null;

        this.populateSkills();
        this.refreshLuckMax();
        this.attachEvents();
        this.loadHistory();
        this.recalculate();

        // Реакция на обновление персонажа (импорт, повышение навыков и т.п.)
        window.addEventListener('characterUpdated', () => {
            if (this._open) this.closePicker(false);
            this.populateSkills();
            this.refreshLuckMax();
            this.recalculate();
        });

        // Синхронизация с журналом ЮКИ: очистка общего лога сессии очищает и историю проверок.
        window.addEventListener('sessionLogCleared', () => {
            this.history = [];
            this.saveHistory();
            this.renderHistory();
        });
    }

    // ─── Сохранение настроек и истории между сессиями ──────────
    loadPrefs() {
        try {
            const raw = localStorage.getItem(PREFS_KEY);
            const data = raw ? JSON.parse(raw) : null;
            return data && typeof data === 'object' ? data : {};
        } catch (e) {
            return {};
        }
    }

    savePrefs() {
        try {
            localStorage.setItem(PREFS_KEY, JSON.stringify({
                skill: this.selectEl?.value || '',
                targetDv: this.targetDv ?? null
            }));
        } catch (e) { /* ignore */ }
    }

    loadHistory() {
        try {
            const raw = sessionStorage.getItem(HISTORY_KEY);
            const list = raw ? JSON.parse(raw) : [];
            this.history = Array.isArray(list) ? list.slice(0, this.maxHistory) : [];
        } catch (e) {
            this.history = [];
        }
        this.renderHistory();
    }

    saveHistory() {
        try {
            sessionStorage.setItem(HISTORY_KEY, JSON.stringify(this.history));
        } catch (e) { /* ignore */ }
    }

    // ─── Заполнение селекта навыками с группами ─────────────────
    populateSkills() {
        const char = loadCharacter() || {};
        const role = char.role || 'Соло';
        const template = roleTemplates[role] || {};
        const skills = char.skills || {};
        const previous = this.selectEl.value || this._prefs?.skill || '';

        // Собираем: категория → [навыки]
        const map = {};
        for (const cat of Object.keys(SKILL_CATEGORIES)) map[cat] = [];

        for (const skill of allSkills) {
            let placed = false;
            for (const [cat, names] of Object.entries(SKILL_CATEGORIES)) {
                if (names.includes(skill.name)) {
                    map[cat].push(skill);
                    placed = true;
                    break;
                }
            }
            if (!placed) map['Образование'].push(skill);
        }

        // Рендер optgroup'ами + плоская модель для поискового пикера
        let html = '<option value="">— выберите навык —</option>';
        const items = [];
        for (const [cat, list] of Object.entries(map)) {
            if (!list.length) continue;
            html += `<optgroup label="${esc(cat)}">`;
            for (const skill of list) {
                const priority = template[skill.name];
                const stars = priority === 6 ? '★★' : priority === 4 ? '★' : '';
                const lvl = skills[skill.name] ?? (skill.base ? 2 : 0);
                const statKey = this.statToKey(skill.stat);
                items.push({
                    value: skill.name,
                    name: skill.name,
                    category: cat,
                    stat: skill.stat,
                    statLabel: STAT_NAMES[statKey] || skill.stat,
                    level: lvl,
                    stars
                });
                html += `<option value="${esc(skill.name)}">${esc(skill.name)}${stars ? ` ${stars}` : ''} · ${esc(skill.stat)} · ур. ${lvl}</option>`;
            }
            html += '</optgroup>';
        }
        this.selectEl.innerHTML = html;
        if (previous && items.some(item => item.value === previous)) {
            this.selectEl.value = previous;
        }
        this.skillItems = items;
        this.syncPickerDisplay();
        this.renderQuickSkills();
    }

    // ─── Быстрые навыки персонажа (до 6 чипов) ─────────────────
    renderQuickSkills() {
        if (!this.quickEl) return;
        const char = loadCharacter() || {};
        const skills = char.skills || {};
        const role = char.role || 'Соло';
        const template = roleTemplates[role] || {};
        const selected = this.selectEl?.value || '';

        const list = [];
        for (const skill of allSkills) {
            const level = Math.max(0, Number(skills[skill.name]) || 0);
            if (level <= 0) continue;
            list.push({
                name: skill.name,
                level,
                priority: Number(template[skill.name]) || 0
            });
        }
        list.sort((a, b) =>
            b.level - a.level ||
            b.priority - a.priority ||
            a.name.localeCompare(b.name, 'ru')
        );
        const quick = list.slice(0, QUICK_SKILLS_MAX);

        if (!quick.length) {
            this.quickEl.innerHTML = '';
            this.quickEl.hidden = true;
            return;
        }

        this.quickEl.hidden = false;
        this.quickEl.innerHTML = `
            <span class="skill-quick-label">Быстрые</span>
            ${quick.map(item => {
                const active = item.name === selected;
                return `
                    <button type="button" class="skill-quick-chip${active ? ' is-active' : ''}"
                            data-skill="${esc(item.name)}"
                            aria-pressed="${active ? 'true' : 'false'}"
                            title="${esc(item.name)} · уровень ${item.level}">
                        <span class="skill-quick-name">${esc(item.name)}</span>
                        <span class="skill-quick-level">${item.level}</span>
                    </button>`;
            }).join('')}`;
    }

    updateQuickSkillsState() {
        if (!this.quickEl) return;
        const selected = this.selectEl?.value || '';
        this.quickEl.querySelectorAll('.skill-quick-chip').forEach(chip => {
            const active = chip.dataset.skill === selected;
            chip.classList.toggle('is-active', active);
            chip.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    }

    normStr(value) {
        return String(value || '').toLowerCase().replace(/ё/g, 'е').trim();
    }

    // ─── Поисковый пикер навыка ────────────────────────────────
    syncPickerDisplay() {
        if (!this.searchEl) return;
        this.searchEl.value = this.selectEl.value || '';
    }

    positionOptions() {
        if (!this.optionsHost || !this.searchEl || !this.optionsEl) return;
        const rect = this.searchEl.getBoundingClientRect();
        const margin = 8;
        const gap = 6;
        const viewportW = window.innerWidth;
        const viewportH = window.innerHeight;
        const width = Math.max(160, Math.min(rect.width, viewportW - margin * 2));
        let left = rect.left;
        if (left + width > viewportW - margin) left = Math.max(margin, viewportW - margin - width);

        const spaceBelow = viewportH - rect.bottom - gap - margin;
        const spaceAbove = rect.top - gap - margin;
        const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
        const maxHeight = Math.max(140, Math.min(310, openUp ? spaceAbove : spaceBelow));

        this.optionsHost.style.left = `${Math.round(left)}px`;
        this.optionsHost.style.width = `${Math.round(width)}px`;
        this.optionsHost.style.maxHeight = 'none';
        if (openUp) {
            this.optionsHost.style.top = `${Math.round(rect.top - gap)}px`;
            this.optionsHost.style.transform = 'translateY(-100%)';
        } else {
            this.optionsHost.style.top = `${Math.round(rect.bottom + gap)}px`;
            this.optionsHost.style.transform = 'none';
        }
        this.optionsEl.style.maxHeight = `${Math.round(maxHeight)}px`;
    }

    openPicker(query = '') {
        if (!this.optionsEl || !this.searchEl) return;
        this._open = true;
        if (this.optionsHost) this.optionsHost.hidden = false;
        this.optionsEl.hidden = false;
        this.searchEl.setAttribute('aria-expanded', 'true');
        this.pickerEl?.classList.add('is-open');
        this.renderOptions(query);
        this.positionOptions();

        const selectedValue = this.selectEl.value;
        let idx = this._optionEls.findIndex(el => el.dataset.value === selectedValue);
        if (idx < 0) idx = this._optionEls.length ? 0 : -1;
        this.setActiveOption(idx, false);
    }

    closePicker(restoreDisplay = true) {
        if (!this.optionsEl || !this.searchEl) return;
        this._open = false;
        this.optionsEl.hidden = true;
        if (this.optionsHost) this.optionsHost.hidden = true;
        this.searchEl.setAttribute('aria-expanded', 'false');
        this.pickerEl?.classList.remove('is-open');
        this._optionEls = [];
        this._activeIndex = -1;
        if (restoreDisplay) this.syncPickerDisplay();
    }

    renderOptions(query = '') {
        if (!this.optionsEl) return;
        const q = this.normStr(query);
        const items = q
            ? this.skillItems.filter(item => this.normStr(
                `${item.name} ${item.category} ${item.statLabel} ${item.stat}`
            ).includes(q))
            : this.skillItems;

        this._optionEls = [];
        this._activeIndex = -1;

        if (!items.length) {
            this.optionsEl.innerHTML = `
                <div class="skill-option-empty">
                    <strong>Ничего не найдено</strong>
                    <span>Попробуйте другое название или категорию</span>
                </div>`;
            return;
        }

        const groups = new Map();
        for (const item of items) {
            if (!groups.has(item.category)) groups.set(item.category, []);
            groups.get(item.category).push(item);
        }

        let html = '';
        for (const [category, list] of groups) {
            html += `<div class="skill-option-group" role="group" aria-label="${esc(category)}">`;
            html += `<div class="skill-option-group-title">${esc(category)}</div>`;
            for (const item of list) {
                const selected = item.value === this.selectEl.value;
                html += `
                    <button type="button" class="skill-option${selected ? ' is-selected' : ''}" role="option" aria-selected="${selected}" data-value="${esc(item.value)}">
                        <span class="skill-option-main">
                            <span class="skill-option-name">${esc(item.name)}${item.stars ? ` <span class="skill-option-stars">${item.stars}</span>` : ''}</span>
                            <span class="skill-option-meta">${esc(item.category)} · ${esc(item.statLabel)}</span>
                        </span>
                        <span class="skill-option-level" title="Уровень навыка">${item.level}</span>
                    </button>`;
            }
            html += '</div>';
        }
        this.optionsEl.innerHTML = html;
        this._optionEls = [...this.optionsEl.querySelectorAll('.skill-option')];
    }

    setActiveOption(index, scroll = true) {
        this._optionEls.forEach(el => el.classList.remove('is-active'));
        if (index < 0 || !this._optionEls.length) {
            this._activeIndex = -1;
            return;
        }
        this._activeIndex = ((index % this._optionEls.length) + this._optionEls.length) % this._optionEls.length;
        const el = this._optionEls[this._activeIndex];
        el.classList.add('is-active');
        if (scroll) el.scrollIntoView({ block: 'nearest' });
    }

    chooseSkill(value) {
        this.closePicker(false);
        this.selectEl.value = value;
        this.syncPickerDisplay();
        this.selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // ─── Обновить пул УДЧ ──────────────────────────────────────
    refreshLuckMax() {
        if (!this.luckMaxEl) return;
        const char = loadCharacter() || {};
        const luckStat = (char.baseStats && char.baseStats.LUCK) || char.LUCK || 6;
        // Текущий пул — то, что осталось на сессию
        const currentLuck = char.currentLuck !== undefined ? char.currentLuck : luckStat;
        this.luckMaxEl.textContent = currentLuck;
        if (this.luckEl) {
            this.luckEl.max = currentLuck;
            // Если в поле ввода УДЧ больше текущего пула — обрезаем
            const v = parseInt(this.luckEl.value) || 0;
            if (v > currentLuck) this.luckEl.value = currentLuck;
        }
        this.updateRollNote();
    }

    // ─── Обработчики ───────────────────────────────────────────
    attachEvents() {
        this.selectEl.addEventListener('change', () => {
            this.syncPickerDisplay();
            this.updateQuickSkillsState();
            this.savePrefs();
            this.recalculate();
        });

        // Быстрые навыки: клик по чипу сразу выбирает навык
        this.quickEl?.addEventListener('click', (e) => {
            const chip = e.target.closest?.('.skill-quick-chip');
            if (!chip) return;
            const value = chip.dataset.skill;
            if (value && value !== this.selectEl.value) {
                this.chooseSkill(value);
            }
        });

        // Поисковый пикер
        this.searchEl?.addEventListener('focus', () => {
            this.searchEl.select?.();
            this.openPicker('');
        });
        this.searchEl?.addEventListener('click', () => {
            // Фокус мог уже быть на поле (например, после Escape) — открываем по клику.
            if (!this._open) this.openPicker('');
        });
        this.searchEl?.addEventListener('input', () => {
            this.openPicker(this.searchEl.value);
        });
        this.searchEl?.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!this._open) this.openPicker('');
                this.setActiveOption(this._activeIndex + 1);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!this._open) this.openPicker('');
                this.setActiveOption(this._activeIndex - 1);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (!this._open) { this.openPicker(''); return; }
                if (this._activeIndex >= 0 && this._optionEls[this._activeIndex]) {
                    this.chooseSkill(this._optionEls[this._activeIndex].dataset.value);
                }
            } else if (e.key === 'Escape') {
                if (this._open) {
                    e.preventDefault();
                    this.closePicker(true);
                }
            } else if (e.key === 'Tab') {
                this.closePicker(true);
            }
        });
        this.optionsEl?.addEventListener('mousedown', (e) => {
            // Не даём инпуту потерять фокус до обработки клика
            e.preventDefault();
        });
        this.optionsEl?.addEventListener('click', (e) => {
            const option = e.target.closest?.('.skill-option');
            if (!option) return;
            this.chooseSkill(option.dataset.value);
        });
        this.pickerEl?.addEventListener('focusout', (e) => {
            if (!this._open) return;
            if (this.pickerEl.contains(e.relatedTarget) || this.optionsEl?.contains(e.relatedTarget)) return;
            this.closePicker(true);
        });
        document.addEventListener('click', (e) => {
            if (this._skipDocClose) return;
            if (this._open && !this.pickerEl?.contains(e.target) && !this.optionsEl?.contains(e.target)) {
                this.closePicker(true);
            }
        });
        const reposition = (e) => {
            if (!this._open) return;
            if (e && e.type === 'scroll' && this.optionsEl?.contains(e.target)) return;
            this.positionOptions();
        };
        window.addEventListener('resize', reposition);
        window.addEventListener('scroll', reposition, true);

        this.d10El?.addEventListener('input', () => {
            this.sanitizeD10();
            this.recalculate();
        });
        this.d10El?.addEventListener('blur', () => {
            this.sanitizeD10(true);
            this.recalculate();
        });
        this.modEl?.addEventListener('input', () => this.recalculate());
        this.modEl?.addEventListener('blur', () => {
            if (this.modEl.value.trim() === '') this.modEl.value = 0;
            this.recalculate();
        });
        this.luckEl?.addEventListener('input', () => {
            // Ограничиваем УДЧ сверху
            const max = parseInt(this.luckEl.max) || 0;
            if (this.luckEl.value.trim() === '') { this.recalculate(); return; }
            let v = parseInt(this.luckEl.value, 10);
            if (!Number.isFinite(v)) v = 0;
            if (v < 0) v = 0;
            if (v > max) v = max;
            this.luckEl.value = v;
            this.recalculate();
        });
        this.luckEl?.addEventListener('blur', () => {
            if (this.luckEl.value.trim() === '') this.luckEl.value = 0;
            this.recalculate();
        });

        this.rollBtn?.addEventListener('click', () => this.roll());

        [this.d10El, this.modEl, this.luckEl].forEach(input => {
            input?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.roll();
                }
            });
        });

        this.resetBtn?.addEventListener('click', () => this.resetFields());

        // Клик/клавиатура по чипу сложности — выбрать цель проверки
        this.diffContainer?.addEventListener('click', (e) => {
            const row = e.target.closest?.('.skill-check-diff-row');
            if (!row) return;
            this.toggleTarget(parseInt(row.dataset.dv, 10));
        });
        this.diffContainer?.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const row = e.target.closest?.('.skill-check-diff-row');
            if (!row) return;
            e.preventDefault();
            this.toggleTarget(parseInt(row.dataset.dv, 10));
        });

        // Реакция на изменение пула УДЧ (клик в баре)
        window.addEventListener('luckChanged', () => {
            this.refreshLuckMax();
            if (!this._suppressLuckRecalc) this.recalculate();
        });
    }

    sanitizeD10(final = false) {
        if (!this.d10El) return;
        const raw = this.d10El.value.trim();
        if (raw === '') {
            if (final) this.d10El.value = 5;
            return;
        }
        let v = Math.round(Number(raw));
        if (!Number.isFinite(v)) return;
        v = Math.min(10, Math.max(1, v));
        if (String(v) !== raw) this.d10El.value = v;
    }

    toggleTarget(dv) {
        if (!Number.isFinite(dv)) return;
        this.targetDv = this.targetDv === dv ? null : dv;
        this.savePrefs();
        this.recalculate();
    }

    // ─── Бросок d10 ────────────────────────────────────────────
    roll() {
        const skillName = this.selectEl.value;
        if (!skillName) {
            this.showRollWarning();
            return;
        }

        const d10 = Math.floor(Math.random() * 10) + 1;
        if (this.d10El) this.d10El.value = d10;

        // УДЧ, введённая в поле, тратится именно в момент броска.
        const requested = Math.max(0, parseInt(this.luckEl?.value, 10) || 0);
        const char = loadCharacter() || {};
        const maxLuck = (char.baseStats && char.baseStats.LUCK) || char.LUCK || 6;
        const currentLuck = Math.min(
            char.currentLuck !== undefined ? Math.max(0, Number(char.currentLuck) || 0) : maxLuck,
            maxLuck
        );
        const spend = Math.min(requested, currentLuck);
        if (this.luckEl && spend !== requested) this.luckEl.value = spend;

        // Считаем итог и записываем бросок в историю до обнуления поля УДЧ.
        this.recalculate();

        const mod = parseInt(this.modEl?.value, 10) || 0;
        this.addHistory({
            skill: skillName,
            total: this.currentTotal,
            base: this.currentBase,
            d10,
            mod,
            luck: spend,
            targetDv: this.targetDv,
            success: this.targetDv ? (this.currentTotal >= this.targetDv) : null
        });
        this.pulseRoll();

        if (spend > 0) {
            if (this.luckEl) this.luckEl.value = 0;
            if (window.quickStats && typeof window.quickStats.spendLuck === 'function') {
                // Не пересчитываем итог броска после списания пула — он уже показан.
                this._suppressLuckRecalc = true;
                try { window.quickStats.spendLuck(spend); }
                finally { this._suppressLuckRecalc = false; }
            } else {
                char.currentLuck = currentLuck - spend;
                saveCharacter(char);
                window.dispatchEvent(new Event('luckChanged'));
            }
            this.refreshLuckMax();
        }
        // [QUICK-STATS] сообщаем системе о броске (и в журнал ЮКИ)
        window.dispatchEvent(new CustomEvent('skillCheckRolled', {
            detail: {
                kind: 'skill',
                skill: skillName,
                total: this.currentTotal,
                base: this.currentBase,
                d10,
                mod,
                luck: spend,
                targetDv: this.targetDv,
                success: this.targetDv ? (this.currentTotal >= this.targetDv) : null,
                luckSpent: spend
            }
        }));
    }

    showRollWarning() {
        if (this.formulaEl) {
            this.formulaEl.textContent = 'Сначала выберите навык — затем бросьте d10';
            this.formulaEl.classList.add('is-warning');
        }
        if (this.pickerEl) {
            this.pickerEl.classList.remove('is-attention');
            void this.pickerEl.offsetWidth;
            this.pickerEl.classList.add('is-attention');
        }
        // Клик по кнопке броска не должен сразу закрыть только что открытый пикер.
        this._skipDocClose = true;
        setTimeout(() => { this._skipDocClose = false; }, 0);
        this.searchEl?.focus();
        if (!this._open) this.openPicker('');
    }

    pulseRoll() {
        if (!this.totalEl) return;
        this.totalEl.classList.remove('is-rolled');
        void this.totalEl.offsetWidth;
        this.totalEl.classList.add('is-rolled');
        clearTimeout(this._pulseTimer);
        this._pulseTimer = setTimeout(() => this.totalEl?.classList.remove('is-rolled'), 700);
    }

    resetFields() {
        if (this.d10El) this.d10El.value = 5;
        if (this.modEl) this.modEl.value = 0;
        if (this.luckEl) this.luckEl.value = 0;
        this.targetDv = null;
        this.totalEl?.classList.remove('is-rolled');
        this.savePrefs();
        this.recalculate();
    }

    // ─── Основной расчёт ───────────────────────────────────────
    recalculate() {
        const skillName = this.selectEl.value;
        const totalValue = this.totalValueEl;

        if (this.formulaEl) this.formulaEl.classList.remove('is-warning');

        if (!skillName) {
            if (this.formulaEl) {
                this.formulaEl.textContent = 'Выберите навык, чтобы увидеть формулу';
            }
            if (totalValue) {
                totalValue.textContent = '—';
                totalValue.classList.add('is-empty');
            }
            if (this.totalEl) delete this.totalEl.dataset.state;
            this.currentTotal = null;
            this.currentBase = null;
            this.clearDifficulties();
            this.updateVerdict(null);
            this.updateRollNote();
            return;
        }

        const char = loadCharacter() || {};
        const skills = char.skills || {};
        const baseStats = char.baseStats || {};
        const role = char.role || 'Соло';
        const template = roleTemplates[role] || {};

        // Находим данные навыка
        const skillData = allSkills.find(s => s.name === skillName);
        const statKey = skillData ? this.statToKey(skillData.stat) : 'INT';
        const statValue = baseStats[statKey] || char[statKey] || 6;
        const skillLevel = skills[skillName] ?? (skillData?.base ? 2 : 0);
        const base = statValue + skillLevel;
        this.currentBase = base;

        // Формула: база навыка + разбивка броска
        const priority = template[skillName];
        const star = priority === 6 ? ' <span class="formula-priority">★★</span>'
                    : priority === 4 ? ' <span class="formula-priority">★</span>'
                    : '';
        const statLabel = STAT_NAMES[statKey] || statKey;

        // Слагаемые
        const d10 = parseInt(this.d10El.value) || 0;
        const mod = parseInt(this.modEl.value) || 0;
        const luck = parseInt(this.luckEl.value) || 0;
        // «Боевое чутьё» Соло: «Обнаружение угроз» даёт +N к проверкам Восприятия
        const soloPerception = skillName === 'Восприятие' ? getSoloBonuses(char).perception : 0;
        const total = base + d10 + mod + luck + soloPerception;
        this.currentTotal = total;

        if (this.formulaEl) {
            this.formulaEl.innerHTML = `
                <span class="formula-line"><strong>${esc(statLabel)} ${statValue}</strong> + <strong>${esc(skillName)} ${skillLevel}</strong> = база <strong>${base}</strong>${star}</span>
                <span class="formula-parts">
                    <span>d10 ${d10}</span>
                    <span>мод ${mod}</span>
                    <span>УДЧ ${luck}</span>
                    ${soloPerception > 0 ? `<span title="Боевое чутьё: Обнаружение угроз">БЧ +${soloPerception}</span>` : ''}
                    <span class="formula-eq">=</span>
                    <strong>${total}</strong>
                </span>`;
        }

        // Итог
        if (totalValue) {
            totalValue.textContent = total;
            totalValue.classList.remove('is-empty');
        }
        if (this.totalEl) {
            if (this.targetDv) {
                this.totalEl.dataset.state = total >= this.targetDv ? 'success' : 'fail';
            } else {
                delete this.totalEl.dataset.state;
            }
        }

        // Сложности
        this.renderDifficulties(total);
        this.updateVerdict(total);
        this.updateRollNote();
    }

    // ─── Отрисовка СЛ ──────────────────────────────────────────
    renderDifficulties(total) {
        if (!this.diffContainer) return;
        const rows = this.diffContainer.querySelectorAll('.skill-check-diff-row');
        rows.forEach(row => {
            const dv = parseInt(row.dataset.dv, 10);
            const resultEl = row.querySelector('.dv-result');
            const isTarget = this.targetDv === dv;
            row.classList.remove('is-success', 'is-fail', 'is-empty');
            row.classList.toggle('is-target', isTarget);
            row.setAttribute('aria-pressed', isTarget ? 'true' : 'false');
            if (total === null || total === undefined) {
                row.classList.add('is-empty');
                if (resultEl) resultEl.textContent = '—';
            } else if (total >= dv) {
                row.classList.add('is-success');
                if (resultEl) resultEl.textContent = '✓';
            } else {
                row.classList.add('is-fail');
                if (resultEl) resultEl.textContent = '✕';
            }
        });
    }

    clearDifficulties() {
        if (!this.diffContainer) return;
        const rows = this.diffContainer.querySelectorAll('.skill-check-diff-row');
        rows.forEach(row => {
            const dv = parseInt(row.dataset.dv, 10);
            const isTarget = this.targetDv === dv;
            row.classList.remove('is-success', 'is-fail');
            row.classList.add('is-empty');
            row.classList.toggle('is-target', isTarget);
            row.setAttribute('aria-pressed', isTarget ? 'true' : 'false');
            const resultEl = row.querySelector('.dv-result');
            if (resultEl) resultEl.textContent = '—';
        });
    }

    updateVerdict(total) {
        if (!this.verdictEl) return;
        if (total === null || total === undefined || !this.targetDv) {
            this.verdictEl.hidden = true;
            this.verdictEl.textContent = '';
            this.verdictEl.className = 'skill-check-verdict';
            return;
        }
        const target = this.targetDv;
        const label = DIFFICULTY_INFO[target] || 'Проверка';
        const ok = total >= target;
        const margin = total - target;
        const detail = ok
            ? (margin > 0 ? `запас +${margin}` : 'ровно в порог')
            : `не хватает ${Math.abs(margin)}`;
        this.verdictEl.hidden = false;
        this.verdictEl.className = `skill-check-verdict is-${ok ? 'success' : 'fail'}`;
        this.verdictEl.innerHTML = `<strong>${ok ? 'Успех' : 'Провал'}</strong> · СЛ ${target} (${esc(label.toLowerCase())}) — ${detail}`;
    }

    updateRollNote() {
        if (!this.rollNoteEl) return;
        const skillName = this.selectEl?.value;
        if (!skillName) {
            this.rollNoteEl.textContent = 'Сначала выберите навык';
            this.rollNoteEl.classList.remove('is-luck');
            return;
        }
        const pool = parseInt(this.luckMaxEl?.textContent, 10) || 0;
        const requested = Math.max(0, parseInt(this.luckEl?.value, 10) || 0);
        if (requested > 0) {
            this.rollNoteEl.textContent = `При броске спишется ${requested} УДЧ из ${pool}`;
            this.rollNoteEl.classList.add('is-luck');
        } else if (pool > 0) {
            this.rollNoteEl.textContent = `Запас УДЧ: ${pool} — тратится только при броске`;
            this.rollNoteEl.classList.remove('is-luck');
        } else {
            this.rollNoteEl.textContent = 'Запас УДЧ исчерпан';
            this.rollNoteEl.classList.remove('is-luck');
        }
    }

    // ─── История ───────────────────────────────────────────────
    addHistory(entry) {
        this.history.unshift({ ...entry, time: Date.now() });
        if (this.history.length > this.maxHistory) this.history.pop();
        this.saveHistory();
        this.renderHistory();
    }

    renderHistory() {
        if (!this.historyEl) return;
        if (!this.history.length) {
            this.historyEl.innerHTML = '';
            return;
        }
        this.historyEl.innerHTML = `
            <div class="history-title">Последние броски</div>
            ${this.history.map(h => {
                const state = h.success === true
                    ? '<span class="hi-state is-success" title="Успех против выбранной СЛ">✓</span>'
                    : h.success === false
                        ? '<span class="hi-state is-fail" title="Провал против выбранной СЛ">✕</span>'
                        : '';
                const tip = `d10 ${h.d10} + база ${h.base} + мод ${h.mod} + УДЧ ${h.luck} = ${h.total}${h.targetDv ? ` · СЛ ${h.targetDv}` : ''}`;
                return `
                    <span class="history-item" title="${esc(tip)}">
                        <span>${esc(h.skill)}</span>
                        <span class="hi-result">${h.total}</span>
                        ${state}
                    </span>`;
            }).join('')}
        `;
    }

    // ─── Хелпер: русская ХАР → ключ ────────────────────────────
    statToKey(statRu) {
        for (const [key, val] of Object.entries(STAT_NAMES)) {
            if (val === statRu) return key;
        }
        return statRu;   // если уже ключ — вернуть как есть
    }
}
