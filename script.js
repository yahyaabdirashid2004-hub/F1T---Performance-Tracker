// ==========================================
// F1T ELITE — PERFORMANCE TRACKER v2.0
// ==========================================

const el = id => document.getElementById(id);

// DOM refs
const addBtn = el('add-btn');
const modal = el('workout-modal');
const bioModal = el('bio-modal');
const warmupModal = el('warmup-modal');
const bwModal = el('bw-modal');
const cancelBtn = el('cancel-btn');
const workoutForm = el('workout-form');
const workoutList = el('workout-list');
const searchInput = el('search-workouts');
const currentStreakDisplay = el('current-streak');
const selectedDateTitle = el('selected-date-title');
const shareBtn = el('share-workout-btn');
const shareImageBtn = el('share-image-btn');
const restDayCheckbox = el('rest-day-checkbox');
const standardInputs = el('standard-inputs');
const exerciseInput = el('exercise');
const setsInput = el('sets');
const repsInput = el('reps');
const weightInput = el('weight');
const dateInput = el('date');
const notesInput = el('workout-notes');
const rpeSlider = el('rpe-slider');
const rpeValDisplay = el('rpe-val');
const tabBtns = document.querySelectorAll('.tab-btn');
const viewSections = document.querySelectorAll('.view-section');
const exportBtn = el('export-btn');
const importBtn = el('import-btn');
const importFile = el('import-file');
const wipeDataBtn = el('wipe-data-btn');
const calcBtn = el('calculate-1rm');
const sfxToggle = el('sfx-toggle');
const backToTop = el('back-to-top');

// ===== SPLASH REMOVAL =====
window.addEventListener('load', () => {
    setTimeout(() => {
        const splash = el('splash-screen');
        if (splash) { splash.style.opacity = '0'; setTimeout(() => splash.style.display = 'none', 500); }
    }, 2400);
});

// ===== HEADER DATE =====
const dateDisplay = el('header-date-display');
if (dateDisplay) {
    const now = new Date();
    dateDisplay.textContent = now.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric', year:'numeric' }).toUpperCase();
}

// ===== STATE =====
let workouts = [];
let customExercises = [];
let bioFeedback = {};
let bodyWeightLog = [];
let currentTheme = { color: '#e3000f', glow: 'rgba(227, 0, 15, 0.4)', mode: 'stealth' };
let sfxMode = true;
let deloadMode = false;
let currentEditId = null;
let calendarDate = new Date();
let selectedDateString = getFormattedDate(new Date());
let chartInstance = null;
let bwChartInstance = null;
let systemReadinessScore = 100;

try {
    workouts = JSON.parse(localStorage.getItem('f1t_workouts')) || [];
    customExercises = JSON.parse(localStorage.getItem('f1t_custom_exercises')) || [];
    bioFeedback = JSON.parse(localStorage.getItem('f1t_biofeedback')) || {};
    bodyWeightLog = JSON.parse(localStorage.getItem('f1t_bodyweight')) || [];
    const savedTheme = JSON.parse(localStorage.getItem('f1t_theme'));
    if (savedTheme) currentTheme = savedTheme;
    sfxMode = localStorage.getItem('f1t_sfx') !== 'false';
} catch(e) { workouts = []; customExercises = []; bioFeedback = {}; bodyWeightLog = []; }

function getFormattedDate(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth()+1).padStart(2,'0');
    const dd = String(date.getDate()).padStart(2,'0');
    return `${yyyy}-${mm}-${dd}`;
}
if (dateInput) dateInput.max = getFormattedDate(new Date());

// ===== AUDIO =====
const AudioCtx = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioCtx();

function playUIBeep(type = 'click') {
    if (!sfxMode) return;
    try {
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain); gain.connect(audioCtx.destination);
        if (type === 'click') {
            osc.type = 'sine'; osc.frequency.setValueAtTime(700, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(350, audioCtx.currentTime + 0.06);
            gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.06);
            osc.start(); osc.stop(audioCtx.currentTime + 0.06);
        } else if (type === 'success') {
            osc.type = 'triangle'; osc.frequency.setValueAtTime(440, audioCtx.currentTime);
            osc.frequency.setValueAtTime(660, audioCtx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
            gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.35);
            osc.start(); osc.stop(audioCtx.currentTime + 0.35);
        }
    } catch(e) {}
}

function triggerHaptic(type = 'light') {
    if (!navigator.vibrate) return;
    if (type === 'light') navigator.vibrate(8);
    if (type === 'heavy') navigator.vibrate([15,30,15]);
    if (type === 'success') navigator.vibrate([8,40,15]);
}

document.querySelectorAll('.haptic-btn').forEach(btn => {
    btn.addEventListener('click', () => { triggerHaptic('light'); playUIBeep('click'); });
});

// ===== TOASTS =====
function showToast(msg, type = 'normal') {
    const c = el('toast-container');
    if (!c) return;
    const t = document.createElement('div');
    t.classList.add('toast');
    if (type === 'error') t.style.borderLeftColor = '#ff3b3b';
    if (type === 'success') t.style.borderLeftColor = '#00e676';
    t.textContent = msg;
    c.appendChild(t);
    setTimeout(() => { t.classList.add('fade-out'); setTimeout(() => t.remove(), 400); }, 3200);
}

function triggerSkeleton() {
    document.querySelectorAll('.skeleton-wrap').forEach(el => {
        el.classList.add('loading');
        setTimeout(() => el.classList.remove('loading'), 400);
    });
}

// ===== COUNTER ANIMATION =====
function animateValue(el, start, end, dur = 800) {
    if (!el) return;
    let ts = null;
    const step = (t) => {
        if (!ts) ts = t;
        const p = Math.min((t - ts) / dur, 1);
        el.innerHTML = Math.floor(p * (2 - p) * (end - start) + start);
        if (p < 1) requestAnimationFrame(step); else el.innerHTML = end;
    };
    requestAnimationFrame(step);
}

function updateCounter(element, val) {
    if (!element) return;
    const curr = parseInt(element.getAttribute('data-target')) || 0;
    if (curr !== val) { element.setAttribute('data-target', val); animateValue(element, curr, val, 700); }
}

function updateRing(pathEl, pct) {
    if (pathEl) pathEl.style.strokeDasharray = `${Math.min(pct, 100)}, 100`;
}

// ===== RPE =====
const rpeMap = { 1:'Very Light', 2:'Light', 3:'Easy', 4:'Moderate', 5:'Moderate+', 6:'Moderate Hard', 7:'Hard', 8:'Very Hard', 9:'Near Max', 10:'Max Effort' };
if (rpeSlider) {
    rpeSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value);
        if (rpeValDisplay) rpeValDisplay.textContent = `${val} — ${rpeMap[val] || 'Hard'}`;
    });
}

// ===== TABS =====
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        triggerSkeleton();
        tabBtns.forEach(b => b.classList.remove('active'));
        viewSections.forEach(v => v.classList.remove('active-view'));
        btn.classList.add('active');
        const target = el(btn.getAttribute('data-target'));
        if (target) target.classList.add('active-view');
        const id = btn.getAttribute('data-target');
        if (id === 'progress-view') { updateProgressStats(); renderMuscleHUD(); renderTrophyRoom(); renderChart(); renderYearlyHeatmap(); }
        if (id === 'bodyweight-view') { renderBodyWeightView(); }
        setTimeout(reveal, 50);
    });
});

// ===== BIO FEEDBACK =====
function checkBioFeedback() {
    const today = getFormattedDate(new Date());
    if (!bioFeedback[today]) { if (bioModal) bioModal.classList.remove('hidden'); }
    else { renderRecoveryMap(); generatePerformanceInsight(); }
}

const sleepSlider = el('sleep-slider');
const stressSlider = el('stress-slider');
const saveBioBtn = el('save-bio-btn');

if (sleepSlider) sleepSlider.addEventListener('input', e => { const v = el('sleep-val'); if (v) v.textContent = `${e.target.value} / 5`; });
if (stressSlider) stressSlider.addEventListener('input', e => { const v = el('stress-val'); if (v) v.textContent = `${e.target.value} / 5`; });
if (saveBioBtn) {
    saveBioBtn.addEventListener('click', () => {
        const today = getFormattedDate(new Date());
        bioFeedback[today] = {
            sleep: parseInt(sleepSlider?.value || 3),
            stress: parseInt(stressSlider?.value || 3)
        };
        localStorage.setItem('f1t_biofeedback', JSON.stringify(bioFeedback));
        triggerHaptic('success'); playUIBeep('success');
        if (bioModal) bioModal.classList.add('hidden');
        renderRecoveryMap(); generatePerformanceInsight();
        showToast('Bio-metrics logged ✓', 'success');
    });
}

// ===== SAVE WORKOUTS =====
function saveWorkouts() {
    localStorage.setItem('f1t_workouts', JSON.stringify(workouts));
    calculateStreak(); renderRecoveryMap(); generatePerformanceInsight();
    renderWeeklyVolumeTargets(); renderCalendar(); renderWorkouts();
    updateWeeklySessionCount();
    if (el('progress-view')?.classList.contains('active-view')) {
        updateProgressStats(); renderMuscleHUD(); renderTrophyRoom(); renderChart(); renderYearlyHeatmap();
    }
}

function updateWeeklySessionCount() {
    const el_w = el('weekly-session-count');
    if (!el_w) return;
    const today = new Date();
    const weekStart = new Date(today); weekStart.setDate(today.getDate() - today.getDay());
    const ws = getFormattedDate(weekStart);
    const sessions = new Set(workouts.filter(w => !w.isRestDay && w.date >= ws).map(w => w.date)).size;
    updateCounter(el_w, sessions);
}

function calculateStreak() {
    if (!workouts.length) return updateCounter(currentStreakDisplay, 0);
    const dates = [...new Set(workouts.map(w => w.date).filter(Boolean))].sort((a,b) => new Date(b) - new Date(a));
    let streak = 0;
    const today = new Date(); const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
    let expected = dates[0] === getFormattedDate(today) ? getFormattedDate(today) : (dates[0] === getFormattedDate(yesterday) ? getFormattedDate(yesterday) : null);
    if (!expected) return updateCounter(currentStreakDisplay, 0);
    let check = new Date(expected);
    for (let d of dates) { if (d === getFormattedDate(check)) { streak++; check.setDate(check.getDate() - 1); } else break; }
    updateCounter(currentStreakDisplay, streak);

    // Best streak (save for progress view)
    let bestStreak = 0, cur = 0;
    const allDates = [...new Set(workouts.map(w => w.date).filter(Boolean))].sort();
    for (let i = 0; i < allDates.length; i++) {
        if (i === 0) { cur = 1; }
        else {
            const prev = new Date(allDates[i-1]); const curr = new Date(allDates[i]);
            const diff = (curr - prev) / (1000*60*60*24);
            cur = diff === 1 ? cur + 1 : 1;
        }
        if (cur > bestStreak) bestStreak = cur;
    }
    const bsEl = el('prog-best-streak');
    if (bsEl) updateCounter(bsEl, bestStreak);
}

// ===== SEARCH =====
if (searchInput) {
    searchInput.addEventListener('input', e => {
        const term = e.target.value.toLowerCase();
        document.querySelectorAll('.workout-card').forEach(card => {
            const name = card.querySelector('.group-exercise')?.textContent.toLowerCase() || '';
            card.style.display = (!term || name.includes(term)) ? 'block' : 'none';
        });
    });
}

// ===== TOGGLE GROUP =====
window.toggleGroup = (id) => {
    const groupEl = el(id);
    const icon = el(`icon-${id}`);
    if (groupEl) {
        groupEl.classList.toggle('visible');
        groupEl.classList.toggle('hidden');
        if (icon) icon.classList.toggle('open');
        triggerHaptic('light'); playUIBeep('click');
    }
};

// ===== WARMUP MODAL =====
window.openWarmupModal = (targetWeight) => {
    triggerHaptic('light'); playUIBeep('click');
    const tText = el('warmup-target-text');
    const container = el('warmup-sets-container');
    const pLeft = el('plate-visual-left');
    const pRight = el('plate-visual-right');
    const pText = el('plate-text-output');
    if (!warmupModal) return;

    if (tText) tText.textContent = `Target: ${targetWeight} kg`;
    const bar = 20, ww = parseFloat(targetWeight);
    if (container) container.innerHTML = '';

    if (ww > bar) {
        const steps = [
            { pct: 0, reps: 15, label: 'Empty Bar' },
            { pct: 0.5, reps: 8, label: '50% Load' },
            { pct: 0.7, reps: 4, label: '70% Load' },
            { pct: 0.9, reps: 1, label: '90% Load' }
        ];
        steps.forEach(s => {
            let w = Math.round((ww * s.pct) / 2.5) * 2.5;
            if (w < bar) w = bar;
            if (container) container.innerHTML += `
                <div class="warmup-set-row">
                    <span class="warmup-set-label">${s.label}</span>
                    <strong class="warmup-set-load">${w}kg × ${s.reps}</strong>
                </div>`;
        });

        let plateWeight = (ww - bar) / 2;
        const plates = [25, 20, 15, 10, 5, 2.5, 1.25];
        let loaded = []; let rem = plateWeight;
        plates.forEach(p => { while (rem >= p) { loaded.push(p); rem -= p; } });

        const cls = { 25:'plate-25',20:'plate-20',15:'plate-15',10:'plate-10',5:'plate-5',2.5:'plate-2-5',1.25:'plate-1-25' };
        const html = loaded.map(p => `<div class="plate ${cls[p]}" title="${p}kg"></div>`).join('');
        if (pLeft) pLeft.innerHTML = html;
        if (pRight) pRight.innerHTML = html;
        if (pText) pText.innerHTML = `Per side: <span style="color:var(--accent)">${loaded.join('kg + ')}${loaded.length ? 'kg' : ''}</span>`;
    } else {
        if (container) container.innerHTML = '<p style="color:var(--muted);text-align:center;padding:10px;">Weight too light for plate math.</p>';
        if (pLeft) pLeft.innerHTML = '';
        if (pRight) pRight.innerHTML = '';
        if (pText) pText.innerHTML = '';
    }
    warmupModal.classList.remove('hidden');
};
el('close-warmup-btn')?.addEventListener('click', () => { warmupModal?.classList.add('hidden'); });

// ===== RENDER WORKOUTS =====
function renderWorkouts() {
    if (!workoutList) return;
    workoutList.innerHTML = '';
    const dayWorkouts = workouts.filter(w => w.date === selectedDateString);

    if (selectedDateTitle) {
        selectedDateTitle.textContent = selectedDateString === getFormattedDate(new Date())
            ? "TODAY'S WORKOUTS"
            : `WORKOUTS — ${selectedDateString}`;
    }

    if (searchInput) searchInput.value = '';
    if (dayWorkouts.length === 0) {
        if (shareBtn) shareBtn.classList.add('hidden');
        if (shareImageBtn) shareImageBtn.classList.add('hidden');
        workoutList.innerHTML = '<p style="color:var(--muted);text-align:center;padding:40px 20px;font-size:13px;">No telemetry recorded for this cycle.</p>';
        return;
    }

    if (shareBtn) shareBtn.classList.remove('hidden');
    if (shareImageBtn) shareImageBtn.classList.remove('hidden');

    let groups = []; let currGroup = null;
    dayWorkouts.forEach(w => {
        if (w.isRestDay) { groups.push({ type:'rest', data:[w] }); currGroup = null; }
        else {
            if (currGroup && currGroup.exercise === w.exercise) currGroup.data.push(w);
            else { currGroup = { type:'exercise', exercise:w.exercise, data:[w] }; groups.push(currGroup); }
        }
    });

    groups.forEach((group, idx) => {
        const card = document.createElement('div');
        card.classList.add('workout-card');
        card.style.animationDelay = `${idx * 0.06}s`;
        card.style.position = 'relative';

        if (group.type === 'rest') {
            const w = group.data[0];
            card.innerHTML = `
                <div class="rest-day-card">
                    <div class="rest-day-info">
                        <span class="rest-day-badge">🧘‍♂️</span>
                        <div>
                            <div class="rest-day-text">Active Recovery</div>
                            <div class="rest-day-date">${w.date}${w.notes ? ' · ' + w.notes : ''}</div>
                        </div>
                    </div>
                    <div class="set-actions">
                        <button class="set-act-btn del haptic-btn" onclick="deleteWorkout('${w.id}')">🗑</button>
                    </div>
                </div>`;
        } else {
            const hasPR = group.data.some(w => isPersonalRecord(w));
            let totalSets = 0, topWeight = 0;
            group.data.forEach(w => {
                totalSets += parseInt(w.sets) || 0;
                const wt = parseFloat(w.weight) || 0;
                if (wt > topWeight) topWeight = wt;
            });
            const groupId = 'g' + Math.random().toString(36).substr(2, 8);

            let setsHtml = group.data.map((w, i) => `
                <div class="set-row">
                    <div>
                        <span class="set-num">SET BLOCK ${i+1}</span>
                        <span class="set-metrics">${w.sets} × ${w.reps} @ <span style="color:var(--accent)">${w.weight}kg</span> <span style="color:var(--gold);font-size:10px;margin-left:4px;">RPE ${w.rpe||7}</span></span>
                        ${isPersonalRecord(w) ? `<span class="set-pr">🏆 PERSONAL RECORD</span>` : ''}
                        ${w.notes ? `<div class="set-notes">${w.notes}</div>` : ''}
                    </div>
                    <div class="set-actions">
                        <button class="set-act-btn haptic-btn" onclick="event.stopPropagation();editWorkout('${w.id}')" title="Edit">✏</button>
                        <button class="set-act-btn haptic-btn" onclick="event.stopPropagation();duplicateWorkout('${w.id}')" title="Duplicate">⧉</button>
                        <button class="set-act-btn del haptic-btn" onclick="event.stopPropagation();deleteWorkout('${w.id}')" title="Delete">🗑</button>
                    </div>
                </div>`).join('');

            card.innerHTML = `
                ${hasPR ? `<div class="pr-badge">🏆 PR</div>` : ''}
                <div class="grouped-header" onclick="toggleGroup('${groupId}')">
                    <div class="group-meta">${group.data[0].date} · ${totalSets} SETS</div>
                    <div class="group-main">
                        <span class="group-exercise">${group.exercise}</span>
                        <div class="group-right">
                            <div class="group-load">
                                <span class="group-load-val">${topWeight}<span style="font-size:11px;color:var(--muted)">kg</span></span>
                                <span class="group-load-label">TOP LOAD</span>
                            </div>
                            <button class="warmup-trigger haptic-btn" onclick="event.stopPropagation();openWarmupModal(${topWeight})" title="Warm-up calc">🧮</button>
                            <span class="expand-icon" id="icon-${groupId}">▼</span>
                        </div>
                    </div>
                </div>
                <div class="grouped-sets hidden" id="${groupId}">${setsHtml}</div>`;
        }
        workoutList.appendChild(card);
    });
}

function isPersonalRecord(w) {
    if (w.isRestDay) return false;
    const wt = parseFloat(w.weight) || 0;
    if (wt <= 0) return false;
    const max = Math.max(0, ...workouts.filter(x => x.exercise === w.exercise && x.date <= w.date && !x.isRestDay).map(x => parseFloat(x.weight) || 0));
    return wt >= max;
}

function getMuscleGroupForExercise(name) {
    const opts = Array.from(document.querySelectorAll('optgroup option'));
    const opt = opts.find(o => o.value === name || o.textContent === name);
    return opt?.parentElement?.getAttribute('data-group') || null;
}

// ===== RECOVERY MAP =====
function hexToRgb(hex) {
    const r = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return r ? `${parseInt(r[1],16)},${parseInt(r[2],16)},${parseInt(r[3],16)}` : '227,0,15';
}

function getFatigueData() {
    const today = new Date(getFormattedDate(new Date())).getTime();
    let f = { Chest:0, Back:0, Legs:0, Shoulders:0, Arms:0, Core:0 };
    workouts.forEach(w => {
        if (w.isRestDay) return;
        const diff = Math.floor((today - new Date(w.date).getTime()) / 86400000);
        if (diff >= 0 && diff <= 3) {
            const g = getMuscleGroupForExercise(w.exercise);
            if (g && f[g] !== undefined) f[g] += (parseInt(w.sets)||0) * 15 * ((3 - diff) / 3);
        }
    });
    return f;
}

function renderRecoveryMap() {
    const fatigue = getFatigueData();
    const rgb = hexToRgb(currentTheme.color);
    let totalF = 0;

    for (const m in fatigue) {
        const fScore = Math.min(fatigue[m], 100);
        totalF += fScore;
        const intensity = fScore / 100;
        const color = intensity > 0 ? `rgba(${rgb},${intensity * 0.9 + 0.1})` : 'rgba(255,255,255,0.02)';
        document.querySelectorAll(`.map-${m}`).forEach(el => {
            el.style.fill = color;
            el.style.filter = intensity > 0 ? 'url(#glow-filter)' : 'none';
            const t = el.querySelector('title');
            if (t) t.textContent = fScore === 0 ? `${m}: Fully Recovered` : `${m}: ${Math.round(fScore)}% Fatigued`;
        });
    }

    const maxF = 600;
    let base = Math.max(1, Math.round(100 - (totalF / maxF) * 100));
    const today = getFormattedDate(new Date());
    const bio = bioFeedback[today] || { sleep:3, stress:3 };
    const mult = ((bio.sleep / 5) * 0.6) + (((6 - bio.stress) / 5) * 0.4);
    systemReadinessScore = Math.round(base * mult);
    checkAutoDeload();

    const ringFill = el('readiness-ring-fill');
    const scoreText = el('readiness-score-text');
    const statusText = el('readiness-status');
    if (ringFill && scoreText && statusText) {
        scoreText.textContent = systemReadinessScore;
        updateRing(ringFill, systemReadinessScore);
        if (systemReadinessScore >= 80) { statusText.textContent = 'Primed'; statusText.style.color = '#00e676'; }
        else if (systemReadinessScore >= 40) { statusText.textContent = 'Recovering'; statusText.style.color = '#ffd700'; }
        else { statusText.textContent = 'Fatigued'; statusText.style.color = '#ff3b3b'; }
    }
}

// ===== WEEKLY VOLUME =====
function renderWeeklyVolumeTargets() {
    const container = el('weekly-volume-bars');
    if (!container) return;
    const today = new Date(getFormattedDate(new Date())).getTime();
    let sets = { Chest:0, Back:0, Legs:0, Shoulders:0, Arms:0, Core:0 };
    workouts.forEach(w => {
        if (w.isRestDay) return;
        const diff = Math.floor((today - new Date(w.date).getTime()) / 86400000);
        if (diff >= 0 && diff < 7) {
            const g = getMuscleGroupForExercise(w.exercise);
            if (g && sets[g] !== undefined) sets[g] += parseInt(w.sets) || 0;
        }
    });
    const TARGET = 12;
    container.innerHTML = Object.entries(sets).map(([m, count]) => {
        const pct = Math.min((count / TARGET) * 100, 100);
        const done = count >= TARGET;
        return `<div class="volume-bar-row ${done ? 'vol-complete' : ''}">
            <span class="vol-label">${m}</span>
            <div class="vol-bar-bg"><div class="vol-bar-fill" style="width:${pct}%"></div></div>
            <span class="vol-count">${count}/${TARGET}</span>
        </div>`;
    }).join('');
}

// ===== AUTO DELOAD =====
function checkAutoDeload() {
    const banner = el('deload-banner');
    if (systemReadinessScore < 40) {
        deloadMode = true; document.body.classList.add('deload-mode');
        if (banner) banner.classList.remove('hidden');
    } else {
        deloadMode = false; document.body.classList.remove('deload-mode');
        if (banner) banner.classList.add('hidden');
    }
}

// ===== PERFORMANCE INSIGHT =====
function generatePerformanceInsight() {
    const module = el('ai-coach-module');
    const reasoning = el('ai-coach-reasoning');
    const injWarn = el('ai-injury-warning');
    const injText = el('injury-reasoning');
    if (!module || workouts.length < 5) { module?.classList.add('hidden'); return; }

    let pushSets = 0, pullSets = 0;
    workouts.forEach(w => {
        if (w.isRestDay) return;
        const g = getMuscleGroupForExercise(w.exercise);
        if (g === 'Chest' || g === 'Shoulders') pushSets += parseInt(w.sets) || 0;
        if (g === 'Back' || g === 'Arms') pullSets += parseInt(w.sets) || 0;
    });

    if (pushSets > pullSets * 1.5 && pushSets > 15) {
        if (injText) injText.innerHTML = `<strong>Anterior dominance detected:</strong> Push/Pull ratio skewed. Add Back/Rear Delt volume to prevent shoulder impingement.`;
        injWarn?.classList.remove('hidden');
    } else { injWarn?.classList.add('hidden'); }

    const fatigue = getFatigueData();
    const rested = Object.keys(fatigue).filter(k => fatigue[k] < 10);
    if (!rested.length || systemReadinessScore < 40) {
        if (reasoning) reasoning.innerHTML = `Systemic fatigue is high. A <strong style="color:var(--blue)">Rest Day</strong> or light mobility work is recommended.`;
        module.classList.remove('hidden'); return;
    }

    const lifetimeSets = { Chest:0, Back:0, Legs:0, Shoulders:0, Arms:0, Core:0 };
    workouts.forEach(w => {
        if (w.isRestDay) return;
        const g = getMuscleGroupForExercise(w.exercise);
        if (g) lifetimeSets[g] += parseInt(w.sets) || 0;
    });

    rested.sort((a,b) => lifetimeSets[a] - lifetimeSets[b]);
    const target = rested[0];
    const last = [...workouts].sort((a,b) => new Date(b.date) - new Date(a.date))
        .find(w => !w.isRestDay && getMuscleGroupForExercise(w.exercise) === target);

    if (last) {
        let suggested = parseFloat(last.weight) + 2.5;
        if (deloadMode) suggested = Math.round(suggested * 0.7);
        if (reasoning) reasoning.innerHTML = `<strong style="color:var(--accent)">${target}</strong> is fully recovered. Target <strong>${last.exercise}</strong> — ${deloadMode ? `deload at ${suggested}kg` : `aim for ${suggested}kg`}.`;
        module.classList.remove('hidden');
    } else { module.classList.add('hidden'); }
}

// ===== 365-DAY HEATMAP =====
function renderYearlyHeatmap() {
    const grid = el('yearly-heatmap');
    if (!grid) return;
    grid.innerHTML = '';
    const today = new Date();
    const volByDate = {};
    workouts.forEach(w => { if (!w.isRestDay) volByDate[w.date] = (volByDate[w.date] || 0) + (parseInt(w.sets) || 0); });

    for (let i = 364; i >= 0; i--) {
        const d = new Date(today); d.setDate(today.getDate() - i);
        const ds = getFormattedDate(d);
        const cell = document.createElement('div');
        cell.classList.add('heatmap-cell');
        const vol = volByDate[ds] || 0;
        if (vol > 0 && vol <= 5) cell.classList.add('level-1');
        else if (vol > 5 && vol <= 10) cell.classList.add('level-2');
        else if (vol > 10 && vol <= 18) cell.classList.add('level-3');
        else if (vol > 18) cell.classList.add('level-4');
        cell.title = `${ds}: ${vol} sets`;
        cell.addEventListener('click', () => {
            selectedDateString = ds;
            calendarDate = new Date(d.getFullYear(), d.getMonth(), 1);
            renderCalendar(); renderWorkouts();
            tabBtns.forEach(b => b.classList.remove('active'));
            viewSections.forEach(v => v.classList.remove('active-view'));
            el('dashboard-view')?.classList.add('active-view');
            document.querySelector('[data-target="dashboard-view"]')?.classList.add('active');
            showToast(`Jumped to ${ds}`);
        });
        grid.appendChild(cell);
    }
}

// ===== CHARTS =====
function renderChart() {
    const canvas = el('volumeChart');
    if (!canvas) return;
    if (chartInstance) chartInstance.destroy();
    const activeDates = [...new Set(workouts.filter(w => !w.isRestDay).map(w => w.date))].sort().slice(-7);
    const labels = activeDates.map(d => d.slice(5).replace('-', '/'));
    const data = activeDates.map(d => workouts.filter(w => w.date === d && !w.isRestDay).reduce((s,w) => s + (parseInt(w.sets)||0), 0));
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0,0,0,300);
    grad.addColorStop(0, currentTheme.color); grad.addColorStop(1, 'transparent');
    try {
        chartInstance = new Chart(ctx, {
            type:'line',
            data: { labels: labels.length ? labels : ['No Data'], datasets: [{ data: data.length ? data : [0], borderColor:currentTheme.color, backgroundColor:grad, fill:true, tension:0.4, pointRadius:5, pointBackgroundColor:currentTheme.color, pointBorderColor:'#fff', pointBorderWidth:2 }] },
            options: { responsive:true, maintainAspectRatio:false, plugins:{ legend:{display:false} }, scales:{ y:{beginAtZero:true, grid:{color:'rgba(255,255,255,0.04)'}, ticks:{color:'#505050'}}, x:{grid:{display:false}, ticks:{color:'#505050'}} } }
        });
    } catch(e) {}
}

function renderBodyWeightChart() {
    const canvas = el('bwChart');
    if (!canvas) return;
    if (bwChartInstance) bwChartInstance.destroy();
    const sorted = [...bodyWeightLog].sort((a,b) => a.date.localeCompare(b.date)).slice(-30);
    const labels = sorted.map(e => e.date.slice(5).replace('-','/'));
    const data = sorted.map(e => e.weight);
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0,0,0,280);
    grad.addColorStop(0, currentTheme.color); grad.addColorStop(1, 'transparent');
    try {
        bwChartInstance = new Chart(ctx, {
            type:'line',
            data:{ labels, datasets:[{ data, borderColor:currentTheme.color, backgroundColor:grad, fill:true, tension:0.3, pointRadius:4, pointBackgroundColor:currentTheme.color, pointBorderColor:'#fff', pointBorderWidth:2 }] },
            options:{ responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{ y:{grid:{color:'rgba(255,255,255,0.04)'},ticks:{color:'#505050'}}, x:{grid:{display:false},ticks:{color:'#505050'}} } }
        });
    } catch(e) {}
}

// ===== BODY WEIGHT VIEW =====
function renderBodyWeightView() {
    const sorted = [...bodyWeightLog].sort((a,b) => a.date.localeCompare(b.date));
    const currentEl = el('bw-current');
    const startEl = el('bw-start');
    const changeEl = el('bw-change');
    const entriesEl = el('bw-entries');
    const listEl = el('bw-log-list');

    if (sorted.length > 0) {
        const current = sorted[sorted.length - 1].weight;
        const start = sorted[0].weight;
        const change = +(current - start).toFixed(1);
        if (currentEl) currentEl.innerHTML = `${current}<small>kg</small>`;
        if (startEl) startEl.innerHTML = `${start}<small>kg</small>`;
        if (changeEl) {
            const sign = change > 0 ? '+' : '';
            changeEl.innerHTML = `${sign}${change}<small>kg</small>`;
            changeEl.style.color = change > 0 ? '#ff6b6b' : change < 0 ? '#00e676' : 'var(--text)';
        }
    } else {
        if (currentEl) currentEl.innerHTML = '—';
        if (startEl) startEl.innerHTML = '—';
        if (changeEl) changeEl.innerHTML = '—';
    }
    if (entriesEl) entriesEl.textContent = sorted.length;

    if (listEl) {
        if (sorted.length === 0) {
            listEl.innerHTML = '<p style="color:var(--muted);text-align:center;padding:20px;font-size:13px;">No weight entries yet.</p>';
        } else {
            listEl.innerHTML = [...sorted].reverse().map(e => `
                <div class="bw-entry">
                    <div>
                        <div class="bw-entry-date">${e.date}</div>
                        ${e.notes ? `<div class="bw-entry-note">${e.notes}</div>` : ''}
                    </div>
                    <div style="display:flex;align-items:center;gap:10px;">
                        <span class="bw-entry-weight">${e.weight}kg</span>
                        <button class="bw-entry-del haptic-btn" onclick="deleteBodyWeight('${e.id}')">✕</button>
                    </div>
                </div>`).join('');
        }
    }
    renderBodyWeightChart();
}

// Body weight modal
el('log-bw-btn')?.addEventListener('click', () => {
    triggerHaptic('light'); playUIBeep('click');
    const bwDateInput = el('bw-date');
    if (bwDateInput) bwDateInput.value = getFormattedDate(new Date());
    if (bwModal) bwModal.classList.remove('hidden');
});
el('cancel-bw-btn')?.addEventListener('click', () => { bwModal?.classList.add('hidden'); });
el('save-bw-btn')?.addEventListener('click', () => {
    const date = el('bw-date')?.value;
    const weight = parseFloat(el('bw-weight-input')?.value);
    const notes = el('bw-notes-input')?.value.trim() || '';
    if (!date || !weight || weight <= 0) { showToast('Please enter valid date and weight.', 'error'); return; }
    const existing = bodyWeightLog.findIndex(e => e.date === date);
    if (existing >= 0) { bodyWeightLog[existing] = { id:bodyWeightLog[existing].id, date, weight, notes }; }
    else bodyWeightLog.push({ id: Date.now().toString(), date, weight, notes });
    localStorage.setItem('f1t_bodyweight', JSON.stringify(bodyWeightLog));
    bwModal?.classList.add('hidden');
    renderBodyWeightView();
    showToast('Weight logged ✓', 'success'); triggerHaptic('success'); playUIBeep('success');
});
window.deleteBodyWeight = (id) => {
    bodyWeightLog = bodyWeightLog.filter(e => e.id !== id);
    localStorage.setItem('f1t_bodyweight', JSON.stringify(bodyWeightLog));
    renderBodyWeightView(); showToast('Entry removed.');
};

// ===== PROGRESS STATS =====
function updateProgressStats() {
    let lifetimeSets = 0, totalWorkouts = 0, totalVolume = 0;
    workouts.forEach(w => {
        if (!w.isRestDay) {
            lifetimeSets += parseInt(w.sets) || 0;
            totalVolume += (parseInt(w.sets)||0) * (parseInt(w.reps)||0) * (parseFloat(w.weight)||0);
        }
    });
    totalWorkouts = new Set(workouts.filter(w => !w.isRestDay).map(w => w.date)).size;
    updateCounter(el('prog-lifetime-sets'), lifetimeSets);
    updateCounter(el('prog-total-workouts'), totalWorkouts);
    const volEl = el('prog-total-volume');
    if (volEl) volEl.innerHTML = `${Math.round(totalVolume/1000)}k<small>kg</small>`;
}

// ===== MUSCLE HUD =====
function renderMuscleHUD() {
    const hud = el('muscle-hud');
    if (!hud) return;
    const totals = { Chest:0, Back:0, Legs:0, Shoulders:0, Arms:0, Core:0, Custom:0 };
    let max = 1;
    workouts.forEach(w => {
        if (w.isRestDay) return;
        const g = getMuscleGroupForExercise(w.exercise);
        const sets = parseInt(w.sets) || 0;
        if (g && totals[g] !== undefined) totals[g] += sets; else totals.Custom += sets;
    });
    Object.values(totals).forEach(v => { if (v > max) max = v; });
    hud.innerHTML = Object.entries(totals).filter(([m,c]) => c > 0 || m !== 'Custom').map(([m,c]) => `
        <div class="muscle-bar-row">
            <span class="muscle-label">${m}</span>
            <div class="muscle-bar-bg"><div class="muscle-bar-fill" style="width:${(c/max)*100}%"></div></div>
            <span class="muscle-count">${c}</span>
        </div>`).join('');
}

// ===== PR BOARD =====
function renderTrophyRoom() {
    const prList = el('pr-list');
    if (!prList) return;
    const exercises = [...new Set(workouts.filter(w => !w.isRestDay).map(w => w.exercise))];
    if (!exercises.length) {
        prList.innerHTML = '<p style="color:var(--muted);font-size:12px;text-align:center;width:100%;">No PRs yet. Go lift heavy.</p>';
        return;
    }
    prList.innerHTML = exercises.map(ex => {
        const max = Math.max(0, ...workouts.filter(w => w.exercise === ex && !w.isRestDay).map(w => parseFloat(w.weight)||0));
        return max > 0 ? `<div class="pr-card"><span class="pr-ex">${ex}</span><span class="pr-wt">${max}<small style="font-size:11px;color:var(--muted)">kg</small></span></div>` : '';
    }).join('');
}

// ===== CALENDAR =====
function renderCalendar() {
    const grid = el('calendar-grid');
    const display = el('month-year-display');
    if (!grid) return;
    grid.innerHTML = '';
    const year = calendarDate.getFullYear(), month = calendarDate.getMonth();
    const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    if (display) display.textContent = `${months[month]} ${year}`;

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month+1, 0).getDate();
    const todayStr = getFormattedDate(new Date());

    for (let i = 0; i < firstDay; i++) {
        const d = document.createElement('div'); d.classList.add('calendar-day','empty'); grid.appendChild(d);
    }
    for (let i = 1; i <= daysInMonth; i++) {
        const d = document.createElement('div'); d.classList.add('calendar-day');
        d.textContent = i;
        const ds = `${year}-${String(month+1).padStart(2,'0')}-${String(i).padStart(2,'0')}`;
        if (ds > todayStr) { d.classList.add('future-day'); }
        else {
            if (workouts.some(w => w.date === ds && !w.isRestDay)) d.classList.add('has-workout');
            if (workouts.some(w => w.date === ds && w.isRestDay)) d.classList.add('has-rest');
            if (ds === selectedDateString) d.classList.add('active');
            d.addEventListener('click', () => {
                triggerHaptic('light'); playUIBeep('click');
                selectedDateString = ds; renderCalendar(); renderWorkouts();
            });
        }
        grid.appendChild(d);
    }
}

el('prev-month')?.addEventListener('click', () => { calendarDate.setMonth(calendarDate.getMonth()-1); renderCalendar(); });
el('next-month')?.addEventListener('click', () => { calendarDate.setMonth(calendarDate.getMonth()+1); renderCalendar(); });

// ===== CUSTOM EXERCISES =====
function renderCustomExercises() {
    const optgroup = el('custom-optgroup');
    if (!optgroup) return;
    optgroup.innerHTML = '';
    if (!customExercises.length) { optgroup.style.display = 'none'; return; }
    optgroup.style.display = '';
    customExercises.forEach(ex => {
        const o = document.createElement('option'); o.value = ex; o.textContent = ex;
        optgroup.appendChild(o);
    });
}

exerciseInput?.addEventListener('change', e => {
    if (e.target.value === 'ADD_CUSTOM') {
        const name = prompt('Name your custom movement:');
        if (name?.trim()) {
            const clean = name.trim();
            if (!customExercises.includes(clean)) {
                customExercises.push(clean);
                localStorage.setItem('f1t_custom_exercises', JSON.stringify(customExercises));
                renderCustomExercises();
            }
            exerciseInput.value = clean;
        } else { exerciseInput.value = ''; }
    }
});

// ===== THEMES =====
function applyTheme(color, glow, mode) {
    document.documentElement.style.setProperty('--accent', color);
    document.documentElement.style.setProperty('--accent-glow', glow);
    document.documentElement.style.setProperty('--accent-dim', glow.replace(/[\d.]+\)$/, '0.12)'));
    document.querySelectorAll('.swatch').forEach(s => s.classList.toggle('active', s.getAttribute('data-color') === color));
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
    if (!deloadMode) { document.body.className = mode === 'deepsea' ? 'deepsea' : 'stealth-mode'; }
    currentTheme = { color, glow, mode };
    localStorage.setItem('f1t_theme', JSON.stringify(currentTheme));
    if (chartInstance) renderChart();
    if (bwChartInstance && el('bodyweight-view')?.classList.contains('active-view')) renderBodyWeightChart();
    renderRecoveryMap(); renderWeeklyVolumeTargets();
}

applyTheme(currentTheme.color, currentTheme.glow, currentTheme.mode || 'stealth');

document.querySelectorAll('.swatch').forEach(s => s.addEventListener('click', () => {
    applyTheme(s.getAttribute('data-color'), s.getAttribute('data-glow'), currentTheme.mode);
    triggerHaptic('light'); playUIBeep('click');
}));
document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => {
    applyTheme(currentTheme.color, currentTheme.glow, b.dataset.mode);
    triggerHaptic('light'); playUIBeep('click');
}));

if (sfxToggle) {
    sfxToggle.checked = sfxMode;
    sfxToggle.addEventListener('change', e => { sfxMode = e.target.checked; localStorage.setItem('f1t_sfx', sfxMode); });
}

// ===== DATA MANAGEMENT =====
exportBtn?.addEventListener('click', () => {
    triggerHaptic('light'); playUIBeep('click');
    const data = { workouts, customExercises, theme: currentTheme, bioFeedback, bodyWeightLog };
    const a = document.createElement('a');
    a.setAttribute('href', 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data)));
    a.setAttribute('download', `F1T_${getFormattedDate(new Date())}.json`);
    document.body.appendChild(a); a.click(); a.remove();
    showToast('Telemetry exported ✓', 'success');
});

importBtn?.addEventListener('click', () => { triggerHaptic('light'); importFile?.click(); });
importFile?.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
        try {
            const d = JSON.parse(ev.target.result);
            if (d.workouts && Array.isArray(d.workouts)) workouts = d.workouts;
            if (d.customExercises && Array.isArray(d.customExercises)) { customExercises = d.customExercises; localStorage.setItem('f1t_custom_exercises', JSON.stringify(customExercises)); renderCustomExercises(); }
            if (d.bioFeedback) { bioFeedback = d.bioFeedback; localStorage.setItem('f1t_biofeedback', JSON.stringify(bioFeedback)); }
            if (d.bodyWeightLog) { bodyWeightLog = d.bodyWeightLog; localStorage.setItem('f1t_bodyweight', JSON.stringify(bodyWeightLog)); }
            if (d.theme) applyTheme(d.theme.color, d.theme.glow, d.theme.mode || 'stealth');
            saveWorkouts(); showToast('Telemetry imported! 🚀', 'success'); playUIBeep('success');
        } catch(err) { showToast('Error reading file.', 'error'); }
    };
    reader.readAsText(file);
});

wipeDataBtn?.addEventListener('click', () => {
    triggerHaptic('heavy');
    if (confirm('This purges your entire database. Are you sure?')) {
        if (confirm('Final confirmation: Purge all data?')) {
            workouts = []; customExercises = []; bioFeedback = {}; bodyWeightLog = [];
            ['f1t_workouts','f1t_custom_exercises','f1t_biofeedback','f1t_bodyweight'].forEach(k => localStorage.removeItem(k));
            renderCustomExercises(); saveWorkouts();
            if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
            if (bwChartInstance) { bwChartInstance.destroy(); bwChartInstance = null; }
            showToast('Database purged.'); playUIBeep('click');
        }
    }
});

// ===== MODAL OPEN/CLOSE =====
addBtn?.addEventListener('click', () => {
    playUIBeep('click'); triggerHaptic('light');
    workoutForm?.reset();
    if (dateInput) dateInput.value = selectedDateString;
    if (restDayCheckbox) restDayCheckbox.checked = false;
    if (standardInputs) standardInputs.classList.remove('hidden');
    if (rpeSlider) { rpeSlider.value = 7; rpeSlider.dispatchEvent(new Event('input')); }
    const badge = el('modal-mode-badge');
    const title = el('modal-title');
    if (badge) badge.textContent = 'LOG TELEMETRY';
    if (title) title.textContent = 'New Entry';
    if (modal) modal.classList.remove('hidden');
    currentEditId = null;
});
cancelBtn?.addEventListener('click', () => { modal?.classList.add('hidden'); playUIBeep('click'); });

restDayCheckbox?.addEventListener('change', e => {
    const hide = e.target.checked;
    if (standardInputs) { hide ? standardInputs.classList.add('hidden') : standardInputs.classList.remove('hidden'); }
    ['exercise','sets','reps','weight'].forEach(id => {
        const input = el(id);
        if (input) hide ? input.removeAttribute('required') : input.setAttribute('required','true');
    });
});

workoutForm?.addEventListener('submit', e => {
    e.preventDefault(); triggerHaptic('success');
    const date = dateInput?.value || selectedDateString;
    const isRest = restDayCheckbox?.checked || false;
    const w = {
        id: currentEditId || Date.now().toString(), date, isRestDay: isRest,
        exercise: isRest ? 'Rest' : (exerciseInput?.value || 'Rest'),
        sets: isRest ? '0' : (setsInput?.value || '0'),
        reps: isRest ? '0' : (repsInput?.value || '0'),
        weight: isRest ? '0' : (weightInput?.value || '0'),
        notes: isRest ? '' : (notesInput?.value.trim() || ''),
        rpe: isRest ? '0' : (rpeSlider?.value || 7)
    };

    if (currentEditId) workouts = workouts.map(x => x.id === currentEditId ? w : x);
    else workouts.push(w);

    saveWorkouts(); selectedDateString = date;

    if (!currentEditId && isPersonalRecord(w)) {
        confetti?.({ particleCount:150, spread:80, origin:{y:0.6}, colors:[currentTheme.color,'#ffd700'] });
        showToast('🏆 NEW PERSONAL RECORD!', 'success'); playUIBeep('success');
    } else {
        showToast(currentEditId ? 'Entry updated.' : 'Telemetry logged.'); playUIBeep('click');
    }

    modal?.classList.add('hidden'); currentEditId = null;
});

window.deleteWorkout = (id) => {
    triggerHaptic('heavy');
    if (confirm('Delete this entry?')) {
        workouts = workouts.filter(w => w.id !== id);
        saveWorkouts(); showToast('Entry deleted.');
    }
};

window.editWorkout = (id) => {
    triggerHaptic('light'); playUIBeep('click');
    const w = workouts.find(x => x.id === id);
    if (!w) return;
    if (dateInput) dateInput.value = w.date || '';
    if (w.isRestDay) {
        restDayCheckbox && (restDayCheckbox.checked = true);
        standardInputs?.classList.add('hidden');
        ['exercise','sets','reps','weight'].forEach(k => el(k)?.removeAttribute('required'));
    } else {
        restDayCheckbox && (restDayCheckbox.checked = false);
        standardInputs?.classList.remove('hidden');
        ['exercise','sets','reps','weight'].forEach(k => el(k)?.setAttribute('required','true'));
        if (exerciseInput) exerciseInput.value = w.exercise || '';
        if (setsInput) setsInput.value = w.sets || '';
        if (repsInput) repsInput.value = w.reps || '';
        if (weightInput) weightInput.value = w.weight || '';
        if (notesInput) notesInput.value = w.notes || '';
        if (rpeSlider) { rpeSlider.value = w.rpe || 7; rpeSlider.dispatchEvent(new Event('input')); }
    }
    const badge = el('modal-mode-badge');
    const title = el('modal-title');
    if (badge) badge.textContent = 'EDIT ENTRY';
    if (title) title.textContent = 'Update Entry';
    currentEditId = id;
    modal?.classList.remove('hidden');
};

window.duplicateWorkout = (id) => {
    triggerHaptic('light'); playUIBeep('click');
    const w = workouts.find(x => x.id === id);
    if (w) { workouts.push({...w, id:Date.now().toString(), date:selectedDateString}); saveWorkouts(); showToast('Entry duplicated.'); }
};

// ===== SHARE WORKOUT =====
shareBtn?.addEventListener('click', () => {
    triggerHaptic('light'); playUIBeep('click');
    const day = workouts.filter(w => w.date === selectedDateString);
    const lines = day.filter(w => !w.isRestDay).map(w => `${w.exercise}: ${w.sets}×${w.reps} @ ${w.weight}kg`).join('\n');
    const text = `F1T Telemetry — ${selectedDateString}\n\n${lines}\n\nReadiness: ${systemReadinessScore}%`;
    if (navigator.share) { navigator.share({ title:'F1T Workout', text }); }
    else { navigator.clipboard.writeText(text).then(() => showToast('Copied to clipboard!')); }
});

shareImageBtn?.addEventListener('click', () => {
    triggerHaptic('light'); playUIBeep('click');
    const receipt = el('social-receipt');
    const workoutsDiv = el('receipt-workouts');
    const prsDiv = el('receipt-prs');
    if (!receipt || !workoutsDiv || !prsDiv) return;

    el('receipt-date').textContent = selectedDateString;
    el('receipt-readiness-score').textContent = `${systemReadinessScore}%`;
    const day = workouts.filter(w => w.date === selectedDateString);
    workoutsDiv.innerHTML = ''; prsDiv.innerHTML = '';
    let hasPr = false;
    day.forEach(w => {
        if (!w.isRestDay) {
            workoutsDiv.innerHTML += `<div class="log-line"><span>${w.exercise}</span><span style="color:var(--accent)">${w.sets}×${w.reps} @ ${w.weight}kg</span></div>`;
            if (isPersonalRecord(w)) { hasPr = true; prsDiv.innerHTML += `<h3>🏆 NEW PR: ${w.exercise} — ${w.weight}kg</h3>`; }
        } else { workoutsDiv.innerHTML += `<div class="log-line"><span style="color:#00e676">Active Recovery</span></div>`; }
    });
    if (!hasPr) prsDiv.innerHTML = '';

    html2canvas(receipt, { backgroundColor:'#050505', scale:2 }).then(canvas => {
        const a = document.createElement('a');
        a.download = `F1T_${selectedDateString}.png`; a.href = canvas.toDataURL();
        a.click(); showToast('Story exported! 📸', 'success');
    }).catch(() => showToast('Export failed.', 'error'));
});

// ===== 1RM CALCULATOR =====
calcBtn?.addEventListener('click', () => {
    triggerHaptic('light'); playUIBeep('click');
    const w = parseFloat(el('calc-weight')?.value || 0);
    const r = parseFloat(el('calc-reps')?.value || 0);
    if (w > 0 && r > 0) {
        const orm = Math.round(w * (1 + r / 30));
        const val = document.querySelector('#calc-result .calc-value');
        if (val) { val.textContent = `${orm} kg/lb`; val.style.color = 'var(--accent)'; }
    }
});

// ===== REST TIMER =====
let timerInterval, timeRemaining = 0, timerTotal = 0;
const timerText = el('timer-text');

function startTimer(secs) {
    clearInterval(timerInterval);
    timeRemaining = secs; timerTotal = secs;
    el('rest-timer')?.classList.remove('hidden');
    playUIBeep('click'); triggerHaptic('light');
    timerInterval = setInterval(() => {
        timeRemaining--;
        const m = Math.floor(timeRemaining/60).toString().padStart(2,'0');
        const s = (timeRemaining%60).toString().padStart(2,'0');
        if (timerText) timerText.textContent = `${m}:${s}`;
        updateRing(el('timer-ring-fill'), (timeRemaining/timerTotal)*100);
        if (timeRemaining <= 0) {
            clearInterval(timerInterval);
            triggerHaptic('success'); playUIBeep('success');
            if (timerText) timerText.textContent = '00:00';
            showToast('Rest complete — GO!', 'success');
            setTimeout(() => el('rest-timer')?.classList.add('hidden'), 2000);
        }
    }, 1000);
}

document.querySelectorAll('.timer-preset').forEach(b => b.addEventListener('click', () => startTimer(parseInt(b.dataset.time))));
el('stop-timer-btn')?.addEventListener('click', () => { clearInterval(timerInterval); el('rest-timer')?.classList.add('hidden'); playUIBeep('click'); });

// ===== SCROLL / REVEAL =====
function reveal() {
    document.querySelectorAll('.reveal').forEach(el => {
        if (el.getBoundingClientRect().top < window.innerHeight - 40) el.classList.add('active');
    });
}

window.addEventListener('scroll', () => {
    reveal();
    if (backToTop) backToTop.style.display = window.scrollY > 300 ? 'block' : 'none';
});

backToTop?.addEventListener('click', () => {
    triggerHaptic('light'); playUIBeep('click');
    window.scrollTo({ top:0, behavior:'smooth' });
});

// ===== INIT =====
renderCustomExercises();
calculateStreak();
renderCalendar();
renderWorkouts();
renderWeeklyVolumeTargets();
updateWeeklySessionCount();
checkBioFeedback();
if (typeof renderMuscleHUD === 'function') renderMuscleHUD();
if (typeof renderTrophyRoom === 'function') renderTrophyRoom();
if (typeof renderChart === 'function') renderChart();
if (typeof renderYearlyHeatmap === 'function') renderYearlyHeatmap();
setTimeout(reveal, 100);

console.log('%cF1T ELITE v2.0 — Performance Tracker Online', 'color:#e3000f;font-family:monospace;font-size:14px;font-weight:bold;');

