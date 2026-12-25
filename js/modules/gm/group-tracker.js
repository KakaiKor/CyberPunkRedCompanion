// modules/gm/group-tracker.js
import { icon } from '../ui/icons.js';
import { getCyberpsychosisStage, renderPsychoStateInline, renderGroupCyberpsychosis } from './cyberpsychosis.js';

const CRIT_LIST = [
    "Оторванная рука", "Оторванная кисть", "Разрыв лёгкого", "Перелом рёбер", "Перелом руки",
    "Инородное тело", "Перелом ноги", "Разрыв мышц", "Травма позвоночника", "Раздробленные пальцы",
    "Оторванная нога", "Потеря глаза", "Травма мозга", "Повреждение глаза", "Сотрясение",
    "Перелом челюсти", "Хлыстовая травма шеи", "Трещина черепа", "Повреждение уха",
    "Травма трахеи", "Потеря уха"
];

const CRIT_PENALTIES = {
    "Оторванная рука": -1, "Оторванная кисть": -1, "Разрыв лёгкого": -2, "Травма позвоночника": -1,
    "Раздробленные пальцы": -4, "Оторванная нога": -6, "Потеря глаза": -4, "Травма мозга": -2,
    "Повреждение глаза": -2, "Сотрясение": -2, "Перелом челюсти": -4, "Хлыстовая травма шеи": -1,
    "Повреждение уха": -2, "Потеря уха": -4, "Перелом ноги": -4, "Разрыв мышц": -2
};

export class GroupTracker {
    constructor() {
        this.members = [];
        this.load();
        this.render();
        document.getElementById('addMemberBtn')?.addEventListener('click', () => this.addMember());
        document.getElementById('clearGroupBtn')?.addEventListener('click', () => this.clear());
    }

    load() {
        try {
            const saved = localStorage.getItem('cpr_group');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) {
                    this.members = parsed.map(m => this.normalizeMember(m));
                }
            }
        } catch (e) {
            this.members = [];
        }
    }

    normalizeMember(member) {
        const maxHp = Math.max(1, parseInt(member?.maxHp, 10) || 35);
        const currentHpRaw = parseInt(member?.currentHp, 10);
        const humanityRaw = member?.humanity;
        const humanity = humanityRaw === null || humanityRaw === undefined || humanityRaw === ''
            ? null
            : (Number.isFinite(Number(humanityRaw)) ? Math.max(0, Math.round(Number(humanityRaw))) : null);
        return {
            name: member?.name || 'Безымянный',
            maxHp,
            currentHp: Number.isFinite(currentHpRaw) ? Math.max(0, Math.min(maxHp, currentHpRaw)) : maxHp,
            crits: Array.isArray(member?.crits) ? member.crits.filter(c => CRIT_LIST.includes(c)) : [],
            humanity
        };
    }

    save() { localStorage.setItem('cpr_group', JSON.stringify(this.members)); }

    addMember() {
        const name = document.getElementById('memberName')?.value.trim() || 'Безымянный';
        let maxHp = parseInt(document.getElementById('memberMaxHp')?.value, 10);
        if (!Number.isFinite(maxHp) || maxHp <= 0) maxHp = 35;
        const humanityRaw = document.getElementById('memberHumanity')?.value;
        let humanity = null;
        if (humanityRaw !== undefined && humanityRaw !== null && String(humanityRaw).trim() !== '') {
            const parsed = parseInt(humanityRaw, 10);
            if (Number.isFinite(parsed)) humanity = Math.max(0, parsed);
        }
        this.members.push({ name, maxHp, currentHp: maxHp, crits: [], humanity });
        this.save();
        this.render();
        const nameEl = document.getElementById('memberName');
        const hpEl = document.getElementById('memberMaxHp');
        const humEl = document.getElementById('memberHumanity');
        if (nameEl) nameEl.value = '';
        if (hpEl) hpEl.value = '';
        if (humEl) humEl.value = '';
    }

    clear() {
        this.members = [];
        this.save();
        this.render();
    }

    getCritList() { return CRIT_LIST.slice(); }

    getPenaltyForCrit(critName) { return CRIT_PENALTIES[critName] || 0; }

    calculateTotalPenalty(member) {
        let total = 0;
        if (member.currentHp <= Math.ceil(member.maxHp / 2)) total -= 2;
        if (member.currentHp <= 0) total -= 4;
        for (const crit of member.crits) total += this.getPenaltyForCrit(crit);
        return total;
    }

    escapeHtml(str) {
        return String(str ?? '').replace(/[&<>"']/g, m => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[m]));
    }

    renderMember(member, idx) {
        const penalty = this.calculateTotalPenalty(member);
        const severe = Math.ceil(member.maxHp / 2);
        const hpPercent = Math.max(0, Math.min(100, (member.currentHp / member.maxHp) * 100));
        const severePercent = Math.max(0, Math.min(100, (severe / member.maxHp) * 100));
        const psycho = getCyberpsychosisStage(member.humanity);
        const tone = psycho?.tone || 'neutral';
        const critCount = member.crits.length;

        const critChips = CRIT_LIST.map(crit => {
            const active = member.crits.includes(crit);
            return `<button type="button" class="crit-chip tg-skill${active ? ' active' : ''}" data-crit="${this.escapeHtml(crit)}" aria-pressed="${active}">${this.escapeHtml(crit)}</button>`;
        }).join('');

        return `
            <article class="member-card gm-member-card tg-card" data-member-index="${idx}" data-tone="${tone}">
                <header class="member-header gm-member-head">
                    <div class="gm-member-id">
                        <span class="tg-eyebrow">${icon('user', { size: 12 })} Персонаж группы</span>
                        <div class="member-name gm-member-name">${this.escapeHtml(member.name)}</div>
                        <div class="tg-badges">
                            <span class="tg-badge">ПЗ ${member.currentHp} / ${member.maxHp}</span>
                            <span class="tg-badge">ЧЕЛ ${member.humanity ?? '—'}</span>
                            ${critCount ? `<span class="tg-badge tg-badge--danger">Травм: ${critCount}</span>` : ''}
                        </div>
                    </div>
                    <button class="remove-member tg-btn tg-btn--danger" data-idx="${idx}" type="button" title="Удалить участника">${icon('trash', { size: 13 })} Удалить</button>
                </header>

                <div class="hp-progress-container tg-hpbar gm-member-hpbar" title="Тяжёлое ранение при ПЗ ≤ ${severe}">
                    <div class="hp-progress-fill tg-hpfill" style="width: ${hpPercent}%;"></div>
                    <span class="tg-hpbar-mark" style="left: ${severePercent}%;"></span>
                </div>

                <div class="member-stats gm-member-stats">
                    <label class="tg-vital">ПЗ
                        <span class="tg-vital-input">
                            <input type="number" value="${member.currentHp}" min="0" max="${member.maxHp}" step="1" data-field="hp" class="member-hp-input tg-input" data-idx="${idx}">
                            <small>/ ${member.maxHp}</small>
                        </span>
                    </label>
                    <label class="tg-vital">ЧЕЛ
                        <span class="tg-vital-input">
                            <input type="number" value="${member.humanity ?? ''}" min="0" step="1" placeholder="—" data-field="humanity" class="member-humanity-input tg-input" data-idx="${idx}">
                        </span>
                    </label>
                    <div class="tg-vital tg-vital--static"><span>Тяжёлое</span><strong>≤ ${severe}</strong></div>
                    <div class="tg-vital tg-vital--static member-penalty"><span>Штраф</span><strong>${penalty}</strong></div>
                    <div class="tg-vital tg-vital--static gm-member-psycho-cell"><span>Киберпсихоз</span>${renderPsychoStateInline(member.humanity)}</div>
                </div>

                <details class="tg-details gm-member-crits"${critCount ? ' open' : ''}>
                    <summary>Критические травмы${critCount ? ` · выбрано ${critCount}` : ''}</summary>
                    <div class="member-crits">
                        <div class="crits-label">Отметьте активные травмы — штраф учитывается автоматически</div>
                        <div class="crits-chips-container">${critChips}</div>
                    </div>
                </details>
            </article>`;
    }

    render() {
        const container = document.getElementById('groupList');
        if (!container) return;
        if (this.members.length === 0) {
            container.innerHTML = `
                <div class="tg-empty gm-group-empty">
                    <div class="tg-empty-icon">${icon('users', { size: 22 })}</div>
                    <div>
                        <strong>Группа пуста</strong>
                        <p>Добавьте персонажей, чтобы следить за ПЗ, травмами и киберпсихозом.</p>
                    </div>
                </div>`;
            renderGroupCyberpsychosis(this.members);
            return;
        }

        container.innerHTML = `<div class="group-members">${this.members.map((m, idx) => this.renderMember(m, idx)).join('')}</div>`;

        container.querySelectorAll('.member-hp-input').forEach(inp => {
            inp.addEventListener('change', (e) => {
                const idx = parseInt(e.target.dataset.idx, 10);
                const member = this.members[idx];
                if (!member) return;
                let val = parseInt(e.target.value, 10);
                if (!Number.isFinite(val)) val = member.currentHp;
                member.currentHp = Math.max(0, Math.min(member.maxHp, val));
                this.save();
                this.render();
            });
        });

        container.querySelectorAll('.member-humanity-input').forEach(inp => {
            inp.addEventListener('change', (e) => {
                const idx = parseInt(e.target.dataset.idx, 10);
                const member = this.members[idx];
                if (!member) return;
                const raw = e.target.value.trim();
                if (raw === '') {
                    member.humanity = null;
                } else {
                    const val = parseInt(raw, 10);
                    member.humanity = Number.isFinite(val) ? Math.max(0, val) : null;
                }
                this.save();
                this.render();
            });
        });

        container.querySelectorAll('.remove-member').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const idx = parseInt(e.target.dataset.idx, 10);
                if (!Number.isNaN(idx) && this.members[idx]) {
                    this.members.splice(idx, 1);
                    this.save();
                    this.render();
                }
            });
        });

        container.querySelectorAll('.crit-chip').forEach(chip => {
            chip.addEventListener('click', (e) => {
                e.stopPropagation();
                const memberCard = chip.closest('.member-card');
                if (!memberCard) return;
                const memberIdx = parseInt(memberCard.dataset.memberIndex, 10);
                if (Number.isNaN(memberIdx) || !this.members[memberIdx]) return;
                const critName = chip.dataset.crit;
                const member = this.members[memberIdx];
                const index = member.crits.indexOf(critName);
                if (index === -1) member.crits.push(critName);
                else member.crits.splice(index, 1);
                this.save();
                this.render();
            });
        });

        renderGroupCyberpsychosis(this.members);
    }
}
