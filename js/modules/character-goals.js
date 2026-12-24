// js/modules/character-goals.js
// Виджет «Цели» на странице «Персонаж → Основное».
// Список целей хранится в самом персонаже (char.goals), чтобы переживать
// перезагрузку и переключаться вместе с активным персонажем.

import { loadCharacter, saveCharacter } from '../storage.js';
import { icon } from './ui/icons.js';

const MAX_GOAL_LENGTH = 160;

function normalizeGoals(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((goal) => goal && typeof goal.text === 'string' && goal.text.trim())
        .map((goal, index) => ({
            id: String(goal.id || `legacy-${index}`),
            text: goal.text.trim().slice(0, MAX_GOAL_LENGTH),
            done: !!goal.done
        }));
}

function makeGoalId() {
    return `goal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export class CharacterGoals {
    constructor() {
        this.form = document.getElementById('charGoalsForm');
        this.input = document.getElementById('charGoalsInput');
        this.addBtn = document.getElementById('charGoalsAddBtn');
        this.listEl = document.getElementById('charGoalsList');
        this.emptyEl = document.getElementById('charGoalsEmpty');
        this.progressEl = document.getElementById('charGoalsProgress');
        this.barEl = document.getElementById('charGoalsBar');
        this.countEl = document.getElementById('charGoalsCount');

        if (!this.form || !this.input || !this.listEl) return;

        this.bindEvents();
        this.refresh();

        window.addEventListener('characterUpdated', () => this.refresh());
        window.addEventListener('storage', (event) => {
            if (event.key === 'cpr_character') this.refresh();
        });
    }

    bindEvents() {
        this.form.addEventListener('submit', (event) => {
            event.preventDefault();
            this.addGoal();
        });

        this.listEl.addEventListener('click', (event) => {
            const row = event.target.closest('[data-goal-id]');
            if (!row) return;
            const id = row.dataset.goalId;
            if (event.target.closest('[data-goal-delete]')) {
                this.deleteGoal(id);
            } else if (event.target.closest('[data-goal-toggle]')) {
                this.toggleGoal(id);
            }
        });
    }

    getGoals(char) {
        return normalizeGoals(char?.goals);
    }

    persist(char, goals) {
        char.goals = goals;
        saveCharacter(char);
    }

    addGoal() {
        const char = loadCharacter();
        if (!char) return;
        const text = this.input.value.trim().slice(0, MAX_GOAL_LENGTH);
        if (!text) {
            this.input.focus();
            return;
        }
        const goals = this.getGoals(char);
        goals.push({ id: makeGoalId(), text, done: false });
        this.persist(char, goals);
        this.input.value = '';
        this.refresh();
        this.input.focus();
    }

    toggleGoal(id) {
        const char = loadCharacter();
        if (!char) return;
        const goals = this.getGoals(char);
        const goal = goals.find((item) => item.id === id);
        if (!goal) return;
        goal.done = !goal.done;
        this.persist(char, goals);
        this.refresh();
    }

    deleteGoal(id) {
        const char = loadCharacter();
        if (!char) return;
        const goals = this.getGoals(char);
        const next = goals.filter((item) => item.id !== id);
        if (next.length === goals.length) return;
        this.persist(char, next);
        this.refresh();
    }

    buildGoalRow(goal) {
        const li = document.createElement('li');
        li.className = `goal-item${goal.done ? ' is-done' : ''}`;
        li.dataset.goalId = goal.id;

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'goal-check';
        toggle.dataset.goalToggle = '';
        toggle.setAttribute('role', 'checkbox');
        toggle.setAttribute('aria-checked', goal.done ? 'true' : 'false');
        toggle.setAttribute('aria-label', goal.done ? `Отметить цель невыполненной: ${goal.text}` : `Отметить цель выполненной: ${goal.text}`);
        toggle.title = goal.done ? 'Вернуть в работу' : 'Отметить выполненной';
        if (goal.done) toggle.innerHTML = icon('check', { size: 12 });

        const text = document.createElement('span');
        text.className = 'goal-text';
        text.textContent = goal.text;

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'goal-del';
        del.dataset.goalDelete = '';
        del.title = 'Удалить цель';
        del.setAttribute('aria-label', `Удалить цель: ${goal.text}`);
        del.innerHTML = icon('trash', { size: 13 });

        li.append(toggle, text, del);
        return li;
    }

    refresh() {
        const char = loadCharacter();
        const hasCharacter = !!char;
        const goals = this.getGoals(char);
        const doneCount = goals.filter((goal) => goal.done).length;
        const total = goals.length;

        if (this.input) {
            this.input.disabled = !hasCharacter;
            this.input.placeholder = hasCharacter ? 'Новая цель…' : 'Сначала создайте персонажа';
        }
        if (this.addBtn) this.addBtn.disabled = !hasCharacter;

        if (this.listEl) {
            this.listEl.textContent = '';
            const fragment = document.createDocumentFragment();
            goals.forEach((goal) => fragment.appendChild(this.buildGoalRow(goal)));
            this.listEl.appendChild(fragment);
        }

        if (this.emptyEl) {
            this.emptyEl.hidden = total > 0;
            this.emptyEl.textContent = hasCharacter
                ? 'Целей пока нет — добавьте первую.'
                : 'Создайте персонажа, чтобы вести список целей.';
        }

        if (this.progressEl) this.progressEl.hidden = total === 0;
        if (this.countEl) this.countEl.textContent = `${doneCount} / ${total}`;
        if (this.barEl) {
            const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;
            this.barEl.style.width = `${percent}%`;
        }
    }
}
