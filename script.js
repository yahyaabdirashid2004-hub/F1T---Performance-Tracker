// ==========================================
// F1T ELITE PRO — LOCAL AI SIMULATION ENGINE
// ==========================================

let workouts = JSON.parse(localStorage.getItem('f1t_pro_workouts')) || [];
let bioFeedback = JSON.parse(localStorage.getItem('f1t_pro_bio')) || { 
    sleep: 3, sleepHrs: 7.5, stress: 3, bw: 80, rhr: 60, hrv: 65, kcal: 2500, p: 180, c: 250, f: 80 
};
let routines = JSON.parse(localStorage.getItem('f1t_pro_routines')) || {};
let appSettings = JSON.parse(localStorage.getItem('f1t_settings')) || { 
    theme: '#e3000f', unit: 'kg', haptics: true, 
    barWeight: 20, tfModel: 'lightning', startDay: 'monday', 
    notifications: false, periodization: 'accumulation', customExercises: {}
};

// Globals
let chartInstance = null;
let radarInstance = null;
let rpeChartInstance = null;
let ormChartInstance = null;
let modalChartInstance = null; // New global for modal charts
let timerInterval = null;
let timerEndTime = null;
let cameraStream = null;
let detector = null; 
let animationFrameId = null;

let calendarDate = new Date();
let selectedDateString = new Date().toISOString().split('T')[0];

const el = id => document.getElementById(id);
const escapeHtml = str => String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const motivationQuotes = [
    "The iron never lies.",
    "Discipline equals freedom.",
    "There is no overtraining, only under-recovering.",
    "Success is rented. And rent is due every day.",
    "Obsessed is just a word the lazy use to describe the dedicated."
];

function init() {
    setTimeout(() => {
        const splash = el('splash-screen');
        if (splash) splash.classList.add('fade-out');
    }, 1500);

    const today = new Date().toISOString().split('T')[0];
    el('current-date').textContent = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    el('date-input').value = today;

    if ("Notification" in window && appSettings.notifications && Notification.permission !== "granted") {
        Notification.requestPermission();
    }

    applySettings();
    displayQuote();
    setupNavigation();
    setupForms();
    setupAIFeatures();
    setupProTools();
    setupSettingsTab();
    setupMetricModals();
    updateDashboard();
    updateExerciseDatalist();
    checkBioPrompt();
}

function triggerHaptic() {
    if (appSettings.haptics && navigator.vibrate) navigator.vibrate(40);
}

function notify(message) {
    if (appSettings.notifications && "Notification" in window && Notification.permission === "granted") {
        new Notification("F1T Elite", { body: message, icon: './assets/F1T LOGO (2).png' });
    }
}

function applySettings() {
    document.documentElement.style.setProperty('--accent-primary', appSettings.theme);
    const hex = appSettings.theme.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16), g = parseInt(hex.substring(2, 4), 16), b = parseInt(hex.substring(4, 6), 16);
    document.documentElement.style.setProperty('--accent-glow', `rgba(${r}, ${g}, ${b}, 0.4)`);
    
    el('theme-toggle').value = appSettings.theme;
    el('unit-toggle').value = appSettings.unit;
    el('start-day-toggle').value = appSettings.startDay;
    el('bar-weight-toggle').value = appSettings.barWeight;
    el('tf-model-toggle').value = appSettings.tfModel;
    el('periodization-toggle').value = appSettings.periodization;
    el('haptic-toggle').checked = appSettings.haptics;
    el('notification-toggle').checked = appSettings.notifications;
    
    document.querySelectorAll('.unit-label-text').forEach(lbl => lbl.textContent = lbl.textContent.replace(/\(kg\)|\(lbs\)/i, `(${appSettings.unit})`));
    document.querySelectorAll('.unit-text-only').forEach(lbl => lbl.textContent = appSettings.unit);

    ['sleep','stress','bw','sleepHrs','hrv','rhr'].forEach(k => { if(el(`set-${k.toLowerCase()}-val`)) el(`set-${k.toLowerCase()}-val`).textContent = bioFeedback[k] || '-'; });
    
    renderCustomExercisesList();
}

function displayQuote() {
    const q = motivationQuotes[Math.floor(Math.random() * motivationQuotes.length)];
    if (el('motivational-quote')) el('motivational-quote').textContent = `"${q}"`;
}

function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const views = document.querySelectorAll('.view');
    
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            triggerHaptic();
            const targetId = e.currentTarget.closest('.nav-item').getAttribute('data-target');
            navItems.forEach(nav => nav.classList.remove('active'));
            e.currentTarget.closest('.nav-item').classList.add('active');
            
            views.forEach(view => view.classList.remove('active'));
            el(targetId).classList.add('active');
            
            let rawText = e.currentTarget.closest('.nav-item').querySelector('span').textContent;
            el('view-title').textContent = rawText.trim();
            
            if(targetId === 'dashboard') { updateDashboard(); displayQuote(); }
            if(targetId === 'metrics') updateMetrics();
            if(targetId !== 'tools' && cameraStream) stopCamera();
            
            window.scrollTo(0,0);
        });
    });

    el('quick-log-btn').addEventListener('click', () => {
        triggerHaptic();
        el('date-input').value = selectedDateString; 
        document.querySelector('[data-target="log"]').click();
    });
}

function setupSettingsTab() {
    const saveAndApply = () => { localStorage.setItem('f1t_settings', JSON.stringify(appSettings)); applySettings(); };

    el('theme-toggle').addEventListener('change', (e) => { appSettings.theme = e.target.value; saveAndApply(); });
    el('unit-toggle').addEventListener('change', (e) => { appSettings.unit = e.target.value; saveAndApply(); updateMetrics(); });
    el('start-day-toggle').addEventListener('change', (e) => { appSettings.startDay = e.target.value; saveAndApply(); renderCalendar(); });
    el('bar-weight-toggle').addEventListener('change', (e) => { appSettings.barWeight = parseFloat(e.target.value); saveAndApply(); });
    el('tf-model-toggle').addEventListener('change', (e) => { appSettings.tfModel = e.target.value; saveAndApply(); detector = null; });
    el('periodization-toggle').addEventListener('change', (e) => { appSettings.periodization = e.target.value; saveAndApply(); generateCoachAnalysis(); });
    el('haptic-toggle').addEventListener('change', (e) => { appSettings.haptics = e.target.checked; saveAndApply(); triggerHaptic(); });
    
    el('notification-toggle').addEventListener('change', (e) => {
        if(e.target.checked && "Notification" in window && Notification.permission !== "granted") {
            Notification.requestPermission().then(p => { appSettings.notifications = (p === "granted"); saveAndApply(); });
        } else {
            appSettings.notifications = e.target.checked; saveAndApply();
        }
    });

    el('add-custom-ex-btn').addEventListener('click', () => {
        const name = el('custom-ex-name').value.trim().toLowerCase();
        const group = el('custom-ex-group').value;
        if(name) {
            appSettings.customExercises[name] = group;
            saveAndApply();
            el('custom-ex-name').value = '';
            showToast(`${name} mapped to ${group}`);
            if(el('metrics').classList.contains('active')) updateMetrics();
        }
    });

    el('recalibrate-btn').addEventListener('click', () => {
        triggerHaptic();
        el('bw-input').value = bioFeedback.bw || '';
        el('sleep-slider').value = bioFeedback.sleep || 3;
        el('sleep-val').textContent = bioFeedback.sleep || 3;
        el('sleep-hrs-input').value = bioFeedback.sleepHrs || '';
        el('stress-slider').value = bioFeedback.stress || 3;
        el('stress-val').textContent = bioFeedback.stress || 3;
        el('rhr-input').value = bioFeedback.rhr || '';
        el('hrv-input').value = bioFeedback.hrv || '';
        el('kcal-input').value = bioFeedback.kcal || '';
        el('macro-p').value = bioFeedback.p || '';
        el('macro-c').value = bioFeedback.c || '';
        el('macro-f').value = bioFeedback.f || '';
        el('bio-modal').classList.remove('hidden');
    });

    el('export-btn').addEventListener('click', () => {
        triggerHaptic();
        const payload = { workouts, bioFeedback, routines, appSettings };
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(payload));
        const dl = document.createElement('a');
        dl.setAttribute("href", dataStr);
        dl.setAttribute("download", `F1T_Elite_Backup_${new Date().toISOString().split('T')[0]}.json`);
        dl.click();
        showToast("Backup exported.");
    });

    el('import-file').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if(!file) return;
        const reader = new FileReader();
        reader.onload = function(event) {
            try {
                const data = JSON.parse(event.target.result);
                if(data.workouts && data.bioFeedback) {
                    workouts = data.workouts;
                    bioFeedback = data.bioFeedback;
                    if(data.routines) routines = data.routines;
                    if(data.appSettings) appSettings = {...appSettings, ...data.appSettings};
                    saveData(); applySettings();
                    showToast("System Data Restored.");
                } else throw new Error("Invalid format");
            } catch(err) { showToast("Failed to parse backup.", true); }
        };
        reader.readAsText(file);
    });

    el('clear-logs-btn').addEventListener('click', () => {
        triggerHaptic();
        if(confirm('WARNING: Permanently delete ALL logged telemetry?')) { workouts = []; saveData(); showToast('Logs wiped.'); }
    });

    el('wipe-data-btn').addEventListener('click', () => {
        triggerHaptic();
        if(confirm('FACTORY RESET: Purge absolutely all data?')) { workouts = []; routines = {}; localStorage.clear(); location.reload(); }
    });
}

function renderCustomExercisesList() {
    const list = el('custom-ex-list');
    if(!list) return;
    list.innerHTML = Object.entries(appSettings.customExercises || {}).map(([name, group]) =>
        `<span class="tag outline" style="display:inline-flex; align-items:center; gap:4px;">${escapeHtml(name)} <span style="color:var(--accent-primary)">(${escapeHtml(group)})</span> <button class="btn-icon text-danger" style="font-size:14px; padding:0; border:none; background:none;" onclick="removeCustomEx('${encodeURIComponent(name)}')">&times;</button></span>`
    ).join('');
}
window.removeCustomEx = (encodedName) => {
    const name = decodeURIComponent(encodedName);
    delete appSettings.customExercises[name];
    localStorage.setItem('f1t_settings', JSON.stringify(appSettings));
    renderCustomExercisesList();
};

// --- AI & CAMERA ---
function setupAIFeatures() {
    el('ai-nlp-input').addEventListener('keypress', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            const text = this.value;
            if(!text) return;
            
            showToast("Processing logic locally...");
            setTimeout(() => {
                triggerHaptic();
                const exMatch = text.match(/^[a-zA-Z\s\-]+/);
                const weightMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kg|lbs|k|lb)/i) || text.match(/(?:for |@\s*|with\s*)(\d+(?:\.\d+)?)/i);
                
                let sets = 1, reps = 1;
                const setRepFormat1 = text.match(/(\d+)\s*(?:sets|x).*?(?:of|x)\s*(\d+)/i); 
                if(setRepFormat1) { sets = setRepFormat1[1]; reps = setRepFormat1[2]; }
                else {
                    const singleMatch = text.match(/(\d+)\s*(?:reps)/i);
                    if(singleMatch) reps = singleMatch[1];
                }

                const rpeMatch = text.match(/(?:rpe|@|r)\s*(\d+(?:\.\d+)?)/i);

                if (exMatch) el('exercise-input').value = exMatch[0].trim();
                el('sets-input').value = sets;
                el('reps-input').value = reps;
                if (weightMatch) el('weight-input').value = weightMatch[1];
                if (rpeMatch) {
                    el('rpe-input').value = Math.min(10, Math.max(1, rpeMatch[1]));
                    el('rpe-display').textContent = el('rpe-input').value;
                }
                
                this.value = '';
                showToast("Form auto-filled.");
            }, 400);
        }
    });

    el('generate-coach-btn').addEventListener('click', () => { triggerHaptic(); generateCoachAnalysis(); });
    el('start-camera-btn').addEventListener('click', () => { triggerHaptic(); toggleCamera(); });
}

function generateCoachAnalysis() {
    const textEl = el('ai-coach-text');
    textEl.innerHTML = '<span style="color:var(--text-secondary)">Synthesizing telemetry stream...</span>';
    
    setTimeout(() => {
        let msg = "";
        const recent = workouts.slice(-15).filter(w=>!w.isRest);
        const vol = recent.reduce((s, w) => s + w.sets, 0);
        const periodization = appSettings.periodization || 'accumulation';
        
        let highestRPE = { ex: '', rpe: 0 };
        recent.forEach(w => { if(w.rpe > highestRPE.rpe) { highestRPE.rpe = w.rpe; highestRPE.ex = w.exercise; }});

        if (vol === 0) {
            msg = "Awaiting initial telemetry hookup. Log your first session to establish baseline metrics.";
        } else if (highestRPE.rpe >= 9 && bioFeedback.hrv < 55) {
            msg = `WARNING: High neural cost detected on ${highestRPE.ex} (RPE ${highestRPE.rpe}) compounding with suppressed HRV (${bioFeedback.hrv}ms). Auto-Regulation applied: Cap intensity at RPE 7 today to prevent systemic overreach.`;
        } else {
            if(periodization === 'accumulation') {
                msg = `Block Focus: Accumulation. Sleep (${bioFeedback.sleepHrs}h) and Recovery vectors stable. Cleared to execute progressive overload via volume (add 1 set or 2 reps to primary compounds).`;
            } else if (periodization === 'intensification') {
                msg = `Block Focus: Intensification. Neural readiness primed. Prioritize weight on the bar over total sets. Target RPE 8-9 on main lifts.`;
            } else if (periodization === 'peaking') {
                msg = `Block Focus: Peaking. Systemic fatigue must drop. Execute prescribed heavy singles/doubles but brutally cut backdown volume to ensure supercompensation.`;
            } else {
                msg = `Block Focus: Deload. Maintain movement patterns but drop total load by 30% and volume by 50% to dissipate cumulative fatigue.`;
            }
        }

        textEl.innerHTML = '';
        let i = 0;
        const typeWriter = setInterval(() => {
            textEl.innerHTML += msg.charAt(i);
            i++;
            if (i >= msg.length) clearInterval(typeWriter);
        }, 15);
    }, 800);
}

async function toggleCamera() {
    const status = el('camera-status');
    const btn = el('start-camera-btn');
    
    if (cameraStream) { stopCamera(); return; }

    status.textContent = "LOADING AI...";
    status.className = "camera-status";
    btn.textContent = "Connecting...";

    try {
        if(!detector) {
            await tf.ready();
            const modelType = appSettings.tfModel === 'thunder' ? poseDetection.movenet.modelType.SINGLEPOSE_THUNDER : poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING;
            detector = await poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, { modelType });
        }

        cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
        const video = el('camera-feed');
        video.srcObject = cameraStream;
        
        video.onloadedmetadata = () => {
            video.play();
            status.textContent = "VISION ACTIVE";
            status.className = "camera-status active";
            el('velocity-hud').classList.remove('hidden');
            btn.textContent = "Stop AI Tracker";
            startPoseDetection(video);
        };
    } catch(err) {
        console.error(err);
        status.textContent = "AI FAILED";
        status.className = "camera-status error";
        btn.textContent = "Initialize Vision AI Engine";
        showToast("Failed to initialize camera or AI model.", true);
    }
}

async function startPoseDetection(video) {
    const canvas = el('tracking-overlay');
    const ctx = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    let lastY = null;
    let lastTime = null;
    let velocities = [];

    async function detect() {
        if(!cameraStream) return;
        
        try {
            const poses = await detector.estimatePoses(video);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            
            if (poses.length > 0) {
                const keypoints = poses[0].keypoints;
                
                const adjacentKeyPoints = poseDetection.util.getAdjacentPairs(poseDetection.SupportedModels.MoveNet);
                ctx.strokeStyle = 'rgba(227, 0, 15, 0.8)';
                ctx.lineWidth = 3;

                adjacentKeyPoints.forEach(([i, j]) => {
                    const kp1 = keypoints[i], kp2 = keypoints[j];
                    if (kp1.score > 0.3 && kp2.score > 0.3) {
                        ctx.beginPath(); ctx.moveTo(kp1.x, kp1.y); ctx.lineTo(kp2.x, kp2.y); ctx.stroke();
                    }
                });

                keypoints.forEach(kp => {
                    if (kp.score > 0.3) {
                        ctx.beginPath(); ctx.arc(kp.x, kp.y, 4, 0, 2 * Math.PI); ctx.fillStyle = '#00bfff'; ctx.fill();
                    }
                });

                const wrists = keypoints.filter(k => (k.name === 'left_wrist' || k.name === 'right_wrist') && k.score > 0.4);
                if(wrists.length > 0) {
                    const avgY = wrists.reduce((s, w) => s + w.y, 0) / wrists.length;
                    const now = performance.now();
                    if(lastY !== null && lastTime !== null) {
                        const dy = lastY - avgY; 
                        const dt = (now - lastTime) / 1000;
                        if(dy > 5 && dt > 0) {
                            let vel = (dy / dt) / 300; 
                            velocities.push(vel);
                            if(velocities.length > 10) velocities.shift();
                            let avgV = velocities.reduce((a,b)=>a+b,0) / velocities.length;
                            el('vel-val').textContent = avgV.toFixed(2);
                        }
                    }
                    lastY = avgY; lastTime = now;
                }
            }
        } catch (e) { console.warn("Pose detection dropped frame."); }
        
        animationFrameId = requestAnimationFrame(detect);
    }
    detect();
}

function stopCamera() {
    if(cameraStream) { cameraStream.getTracks().forEach(track => track.stop()); cameraStream = null; }
    if(animationFrameId) cancelAnimationFrame(animationFrameId);
    
    el('camera-status').textContent = "CAMERA OFFLINE";
    el('camera-status').className = "camera-status";
    el('velocity-hud').classList.add('hidden');
    el('start-camera-btn').textContent = "Initialize Vision AI Engine";
    const canvas = el('tracking-overlay');
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}

// --- CORE FORMS & DATA ---
function updateExerciseDatalist() {
    const dl = el('exercise-list');
    if(!dl) return;
    const pastEx = [...new Set(workouts.filter(w=>!w.isRest).map(w=>w.exercise.toLowerCase()))];
    const defaults = ["Squat", "Bench Press", "Deadlift", "Overhead Press", "Pull Up", "Barbell Row", "Leg Press"];
    const combined = [...new Set([...pastEx, ...defaults.map(d=>d.toLowerCase())])];
    
    dl.innerHTML = combined.map(ex => `<option value="${ex.split(' ').map(w=>w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}">`).join('');
}

function setupForms() {
    const entriesContainer = el('exercise-entries');

    entriesContainer.addEventListener('input', e => {
        if (e.target.classList.contains('rpe-input')) {
            const display = e.target.closest('.form-group').querySelector('.rpe-display');
            if (display) display.textContent = e.target.value;
        }

        if (e.target.classList.contains('exercise-input')) {
            const ex = e.target.value.trim().toLowerCase();
            const hintEl = e.target.closest('.form-group').querySelector('.po-hint');
            if (!hintEl) return;

            if (ex.length < 3) { hintEl.classList.add('hidden'); return; }
            const prev = [...workouts].filter(w => !w.isRest && w.exercise.toLowerCase() === ex).sort((a, b) => new Date(b.date) - new Date(a.date))[0];
            if (prev) {
                hintEl.classList.remove('hidden');
                hintEl.querySelector('.po-target').textContent = `Beat ${prev.weight}${appSettings.unit} (${prev.sets}x${prev.reps})`;
            } else hintEl.classList.add('hidden');
        }
    });

    entriesContainer.addEventListener('click', e => {
        if (e.target.classList.contains('remove-exercise-btn')) {
            triggerHaptic(); e.target.closest('.exercise-entry').remove();
        }
    });

    el('add-exercise-btn').addEventListener('click', () => {
        triggerHaptic();
        const firstEntry = entriesContainer.querySelector('.exercise-entry');
        const newEntry = firstEntry.cloneNode(true);

        newEntry.querySelectorAll('[id]').forEach(elem => elem.removeAttribute('id'));
        newEntry.querySelectorAll('input').forEach(input => {
            if (input.type === 'range') input.value = 7;
            else if (input.type !== 'checkbox') input.value = '';
        });
        
        newEntry.querySelector('.rpe-display').textContent = '7';
        newEntry.querySelector('.po-hint').classList.add('hidden');
        newEntry.querySelector('.remove-exercise-btn').style.display = 'block';

        entriesContainer.appendChild(newEntry);
        newEntry.querySelector('.exercise-input').focus();
    });

    el('rest-day-toggle').addEventListener('change', e => {
        triggerHaptic();
        const isRest = e.target.checked;
        el('exercise-entries').classList.toggle('hidden', isRest);
        el('add-exercise-btn').classList.toggle('hidden', isRest);
        el('rest-day-notes-container').classList.toggle('hidden', !isRest);
        
        document.querySelectorAll('.exercise-entry input[required]').forEach(input => {
            isRest ? input.removeAttribute('required') : input.setAttribute('required', 'true');
        });
    });

    el('workout-form').addEventListener('submit', e => {
        e.preventDefault();
        triggerHaptic();
        const date = el('date-input').value;
        const isRest = el('rest-day-toggle').checked;
        const newEntries = [];

        if (isRest) {
            newEntries.push({
                id: Date.now().toString(), date, isRest: true, exercise: 'Rest Day',
                sets: 0, reps: 0, weight: 0, rpe: 0, notes: el('rest-day-notes').value.trim()
            });
        } else {
            const forms = document.querySelectorAll('#exercise-entries .exercise-entry');
            forms.forEach((form, index) => {
                const ex = form.querySelector('.exercise-input').value.trim();
                if (ex) {
                    newEntries.push({
                        id: (Date.now() + index).toString(), date, isRest: false,
                        exercise: ex,
                        sets: parseInt(form.querySelector('.sets-input').value) || 0,
                        reps: parseInt(form.querySelector('.reps-input').value) || 0,
                        weight: parseFloat(form.querySelector('.weight-input').value) || 0,
                        rpe: parseFloat(form.querySelector('.rpe-input').value) || 7,
                        notes: form.querySelector('.notes-input')?.value.trim() || ''
                    });
                }
            });
            if (!newEntries.length) return showToast('Fill out at least one exercise.');
        }

        workouts.push(...newEntries);
        selectedDateString = date;
        saveData();
        showToast(isRest ? 'Rest day logged.' : 'Telemetry committed.');

        while (entriesContainer.children.length > 1) entriesContainer.removeChild(entriesContainer.lastChild);
        el('workout-form').reset();
        entriesContainer.querySelector('.rpe-display').textContent = '7';
        if (el('rest-day-toggle').checked) { el('rest-day-toggle').checked = false; el('rest-day-toggle').dispatchEvent(new Event('change')); }
    });

    updateRoutineDropdown();
    
    el('save-routine-btn').addEventListener('click', () => {
        const routineLifts = [];
        document.querySelectorAll('#exercise-entries .exercise-entry').forEach(form => {
            const exercise = form.querySelector('.exercise-input').value.trim();
            if (exercise) routineLifts.push({ exercise, sets: form.querySelector('.sets-input').value, reps: form.querySelector('.reps-input').value, weight: form.querySelector('.weight-input').value });
        });
        if (!routineLifts.length) return showToast('Add exercises first.');
        const name = prompt('Name this template:');
        if(name) { routines[name] = routineLifts; localStorage.setItem('f1t_pro_routines', JSON.stringify(routines)); updateRoutineDropdown(); showToast('Template saved.'); }
    });

    el('routine-loader').addEventListener('change', e => {
        const name = e.target.value;
        if(!name || !routines[name]) return;
        const date = el('date-input').value;
        routines[name].forEach((ex, i) => workouts.push({ id: (Date.now() + i).toString(), date, isRest: false, exercise: ex.exercise, sets: ex.sets, reps: ex.reps, weight: ex.weight, rpe: 7 }));
        selectedDateString = date; saveData(); showToast(`Loaded ${name}.`); e.target.value = '';
    });

    el('clear-day-btn').addEventListener('click', () => {
        if(confirm(`Purge telemetry for ${selectedDateString}?`)) {
            workouts = workouts.filter(w => w.date !== selectedDateString);
            saveData(); showToast(`Purged ${selectedDateString}.`);
        }
    });
}

function updateRoutineDropdown() {
    el('routine-loader').innerHTML = '<option value="">Load Template...</option>' + Object.keys(routines).map(r => `<option value="${r}">${r}</option>`).join('');
}

function saveData() {
    localStorage.setItem('f1t_pro_workouts', JSON.stringify(workouts));
    updateDashboard();
    if(el('metrics').classList.contains('active')) updateMetrics();
    calculateStreak();
    updateExerciseDatalist();
}

// --- Dashboard & Logic ---
function updateDashboard() {
    renderCalendar();
    renderRecentWorkouts();
    renderRecoverySystem();
    calculateStreak();
}

function renderCalendar() {
    const grid = el('calendar-grid');
    if (!grid) return;
    grid.innerHTML = '';
    
    const startDay = appSettings.startDay === 'monday' ? 1 : 0;
    const days = ['S','M','T','W','T','F','S'];
    el('cal-days-header').innerHTML = '';
    for(let i=0; i<7; i++) el('cal-days-header').innerHTML += `<div>${days[(i+startDay)%7]}</div>`;

    const year = calendarDate.getFullYear(), month = calendarDate.getMonth();
    const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    el('month-year-display').textContent = `${months[month]} ${year}`;

    let firstDay = new Date(year, month, 1).getDay();
    if(startDay === 1) firstDay = firstDay === 0 ? 6 : firstDay - 1; 

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = new Date().toISOString().split('T')[0];

    for (let i = 0; i < firstDay; i++) grid.appendChild(Object.assign(document.createElement('div'), {className: 'calendar-day empty'}));

    for (let i = 1; i <= daysInMonth; i++) {
        const d = document.createElement('div');
        d.className = 'calendar-day'; d.textContent = i;
        const dayString = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;

        if (dayString > todayStr) d.classList.add('future-day');
        else {
            if (workouts.some(w => w.date === dayString && !w.isRest)) d.classList.add('has-workout');
            if (workouts.some(w => w.date === dayString && w.isRest)) d.classList.add('has-rest');
            if (dayString === selectedDateString) d.classList.add('active');
            d.onclick = () => { triggerHaptic(); selectedDateString = dayString; renderCalendar(); renderRecentWorkouts(); };
        }
        grid.appendChild(d);
    }
}

el('prev-month')?.addEventListener('click', () => { calendarDate.setMonth(calendarDate.getMonth() - 1); renderCalendar(); });
el('next-month')?.addEventListener('click', () => { calendarDate.setMonth(calendarDate.getMonth() + 1); renderCalendar(); });

function getMuscleGroup(exercise) {
    const ex = exercise.toLowerCase();
    if(appSettings.customExercises && appSettings.customExercises[ex]) return appSettings.customExercises[ex];
    if(ex.includes('bench') || ex.includes('push') || ex.includes('dip') || ex.includes('fly') || ex.includes('pec')) return 'Chest';
    if(ex.includes('row') || ex.includes('pull') || ex.includes('deadlift') || ex.includes('chin') || ex.includes('lat')) return 'Back';
    if(ex.includes('squat') || ex.includes('leg') || ex.includes('lunge') || ex.includes('calf') || ex.includes('rdl')) return 'Legs';
    if(ex.includes('press') || ex.includes('raise') || ex.includes('delt')) return 'Shoulders';
    if(ex.includes('curl') || ex.includes('extension') || ex.includes('skull') || ex.includes('tri') || ex.includes('bi')) return 'Arms';
    if(ex.includes('crunch') || ex.includes('plank') || ex.includes('core') || ex.includes('ab')) return 'Core';
    return 'Other';
}

function renderRecoverySystem() {
    const now = new Date().getTime();
    const fatigue = { Chest: 0, Back: 0, Legs: 0, Shoulders: 0, Arms: 0, Core: 0 };
    
    workouts.forEach(w => {
        if(w.isRest) return;
        const diffDays = (now - new Date(w.date).getTime()) / (1000 * 3600 * 24);
        if (diffDays >= 0 && diffDays <= 3) {
            const group = getMuscleGroup(w.exercise);
            if(fatigue[group] !== undefined) fatigue[group] += (w.sets * (w.rpe/10)) * 12 * ((3 - diffDays) / 3);
        }
    });

    el('muscle-recovery-grid').innerHTML = '';
    let totalFatigue = 0;

    Object.entries(fatigue).forEach(([muscle, val]) => {
        const recoveryPct = Math.max(0, Math.round(100 - Math.min(val, 100)));
        totalFatigue += Math.min(val, 100);
        let color = recoveryPct < 40 ? 'var(--danger)' : recoveryPct < 75 ? 'var(--warning)' : 'var(--success)';
        el('muscle-recovery-grid').innerHTML += `
            <div class="muscle-row"><span class="muscle-label">${muscle}</span>
            <div class="muscle-bar-bg"><div class="muscle-bar-fill" style="width: ${recoveryPct}%; background: ${color}"></div></div>
            <span class="muscle-pct">${recoveryPct}%</span></div>`;
    });

    const rested = Object.keys(fatigue).filter(k => (100 - Math.min(fatigue[k], 100)) > 80);
    el('ai-target-muscle').textContent = rested.length ? rested[0].toUpperCase() : "ACTIVE RECOVERY";
    el('ai-target-advice').textContent = rested.length ? "Optimal recovery detected. Prime for progressive overload." : "Systemic fatigue high. Prioritize mobility.";

    let base = Math.max(0, Math.round(100 - (totalFatigue / 6)));
    let cnsScore = Math.max(0, Math.min(100, base + ((bioFeedback.sleep-3)*3) + ((3-bioFeedback.stress)*3)));
    
    el('cns-score').textContent = cnsScore;
    el('dash-hrv').textContent = bioFeedback.hrv ? `${bioFeedback.hrv}ms` : '--';
    el('dash-rhr').textContent = bioFeedback.rhr ? `${bioFeedback.rhr}bpm` : '--';
    el('dash-sleep').textContent = bioFeedback.sleepHrs ? `${bioFeedback.sleepHrs}h` : '--';

    const ring = el('cns-ring');
    ring.style.strokeDasharray = `${(cnsScore / 100) * 251.2}, 251.2`;
    
    if (cnsScore >= 80) { ring.style.stroke = 'var(--success)'; el('cns-status').textContent = 'Primed'; el('cns-status').style.color = 'var(--success)'; el('deload-banner').classList.add('hidden');}
    else if (cnsScore >= 40) { ring.style.stroke = 'var(--warning)'; el('cns-status').textContent = 'Moderate Fatigue'; el('cns-status').style.color = 'var(--warning)'; el('deload-banner').classList.add('hidden');}
    else { ring.style.stroke = 'var(--danger)'; el('cns-status').textContent = 'CNS Compromised'; el('cns-status').style.color = 'var(--danger)'; el('deload-banner').classList.remove('hidden');}
}

function renderRecentWorkouts() {
    const list = el('recent-workouts');
    el('recent-telemetry-title').textContent = selectedDateString === new Date().toISOString().split('T')[0] ? "Today's Telemetry" : `Telemetry — ${selectedDateString}`;
    const dayData = [...workouts].filter(w => w.date === selectedDateString).reverse();
    
    if(!dayData.length) return list.innerHTML = '<p class="text-muted">No telemetry logged.</p>';

    list.innerHTML = dayData.map(w => w.isRest ?
        `<div class="workout-item"><div class="workout-main"><span class="workout-name text-blue">Active Recovery</span><span class="workout-meta">${escapeHtml(w.notes)}</span></div><button class="btn-icon text-danger" style="border:none;" onclick="deleteWorkout('${w.id}')">&times;</button></div>` :
        `<div class="workout-item"><div class="workout-main"><span class="workout-name">${escapeHtml(w.exercise)}</span><span class="workout-meta">RPE ${w.rpe} ${w.notes ? ` • ${escapeHtml(w.notes)}` : ''}</span></div><div style="display:flex; align-items:center; gap:16px;"><div class="workout-load">${w.sets}×${w.reps} @ ${w.weight}${appSettings.unit}</div><button class="btn-icon text-danger" style="border:none;" onclick="deleteWorkout('${w.id}')">&times;</button></div></div>`
    ).join('');
}

window.deleteWorkout = (id) => {
    if(confirm('Delete entry?')) { workouts = workouts.filter(w => w.id !== id); saveData(); showToast('Entry removed.'); }
};

function calculateStreak() {
    if (!workouts.length) return el('streak-display').textContent = 'Streak: 0 Days';
    const dates = [...new Set(workouts.map(w => w.date))].sort((a,b) => new Date(b) - new Date(a));
    let streak = 0;
    const todayStr = new Date().toISOString().split('T')[0];
    const yest = new Date(); yest.setDate(yest.getDate() - 1);
    const yestStr = yest.toISOString().split('T')[0];
    
    let checkDate = dates[0] === todayStr ? todayStr : (dates[0] === yestStr ? yestStr : null);
    if (!checkDate) return el('streak-display').textContent = 'Streak: 0 Days';
    
    let dObj = new Date(checkDate);
    for (let d of dates) {
        if (d === dObj.toISOString().split('T')[0]) { streak++; dObj.setDate(dObj.getDate() - 1); } else break;
    }
    el('streak-display').textContent = `Streak: ${streak} Days`;
}

// --- Metrics & Analytics ---
function updateMetrics() {
    let vol = 0, sets = 0, totalSq = 0, totalBn = 0, totalDl = 0;
    workouts.forEach(w => {
        if(w.isRest) return;
        vol += (w.sets * w.reps * w.weight); sets += w.sets;
        const ex = w.exercise.toLowerCase();
        if(ex.includes('squat') && w.weight > totalSq) totalSq = w.weight;
        if(ex.includes('bench') && w.weight > totalBn) totalBn = w.weight;
        if(ex.includes('deadlift') && w.weight > totalDl) totalDl = w.weight;
    });

    el('stat-vol').textContent = `${(vol/1000).toFixed(1)}k`;
    el('stat-sets').textContent = sets;

    const total = totalSq + totalBn + totalDl;
    if(total > 0 && bioFeedback.bw) {
        const bwKg = appSettings.unit === 'lbs' ? bioFeedback.bw * 0.453592 : bioFeedback.bw;
        const totalKg = appSettings.unit === 'lbs' ? total * 0.453592 : total;
        
        const bw2=bwKg*bwKg, bw3=bw2*bwKg, bw4=bw3*bwKg;
        const coeffDots = 500 / (-307.75 + 24.09*bwKg - 0.19*bw2 + 0.00073*bw3 - 0.000001*bw4);
        el('stat-dots').textContent = (totalKg * coeffDots).toFixed(1);

        const coeffGL = 100 / (1199.728 * Math.pow(Math.E, -0.02250 * bwKg));
        el('stat-gl').textContent = (totalKg * coeffGL).toFixed(1);

        const coeffWilks = 500 / (-216.0475144 + 16.2606339*bwKg - 0.002388645*bw2 - 0.00113732*bw3 + 0.00000701863*bw4 - 0.00000001291*bw4*bwKg);
        el('stat-wilks').textContent = (totalKg * coeffWilks).toFixed(1);

        const A = 0.751945030, B = 175.508;
        let coeffSinclair = 1;
        if(bwKg <= B) { const X = Math.log10(bwKg/B); coeffSinclair = Math.pow(10, A * Math.pow(X, 2)); }
        el('stat-sinclair').textContent = (totalKg * coeffSinclair).toFixed(1);
    }

    calculateACRatio();
    calculateMEVMRV();
    renderPRBoard();
    updateChartFilter();
    renderCharts();
}

function calculateACRatio() {
    const now = new Date().getTime();
    let acuteSets = 0, chronicSets = 0;
    
    workouts.forEach(w => {
        if(w.isRest) return;
        const diffDays = (now - new Date(w.date).getTime()) / (1000 * 3600 * 24);
        if (diffDays <= 7) acuteSets += w.sets;
        if (diffDays <= 28) chronicSets += w.sets;
    });

    if(chronicSets === 0) return;
    const avgChronic = chronicSets / 4;
    const ratio = avgChronic > 0 ? (acuteSets / avgChronic).toFixed(2) : 0;
    
    el('stat-ac-ratio').textContent = ratio;
    const status = el('ac-ratio-status');
    if (ratio < 0.8) { status.textContent = "Under-training. Ramp up volume."; status.style.color = "var(--warning)"; }
    else if (ratio <= 1.3) { status.textContent = "Optimal 'Sweet Spot' Zone."; status.style.color = "var(--success)"; }
    else if (ratio <= 1.5) { status.textContent = "Overreaching. Monitor fatigue."; status.style.color = "var(--warning)"; }
    else { status.textContent = "Danger Zone. High injury risk."; status.style.color = "var(--danger)"; }
}

function calculateMEVMRV() {
    const grid = el('mev-mrv-grid');
    grid.innerHTML = '';
    const now = new Date().getTime();
    const mVol = { Chest:0, Back:0, Legs:0, Shoulders:0, Arms:0 };
    
    workouts.forEach(w => {
        if(w.isRest) return;
        if((now - new Date(w.date).getTime()) / (1000*3600*24) <= 7) {
            const grp = getMuscleGroup(w.exercise);
            if(mVol[grp] !== undefined) mVol[grp] += w.sets;
        }
    });

    const bounds = { Chest: {mev:10, mrv:20}, Back: {mev:12, mrv:22}, Legs: {mev:10, mrv:18}, Shoulders: {mev:8, mrv:16}, Arms: {mev:6, mrv:14} };

    Object.entries(mVol).forEach(([m, v]) => {
        const b = bounds[m];
        let color = 'var(--text-primary)';
        if(v >= b.mrv) color = 'var(--danger)'; 
        else if (v >= b.mev) color = 'var(--success)';
        else if (v > 0) color = 'var(--warning)'; 

        grid.innerHTML += `
            <div style="display:flex; justify-content:space-between; align-items:center; padding: 8px 0; border-bottom:1px solid var(--border-color);">
                <div style="font-family:var(--font-mono); font-size:12px; text-transform:uppercase;">${m}</div>
                <div style="display:flex; gap:16px; align-items:center;">
                    <span style="color:var(--text-secondary); font-size:10px;">MEV:${b.mev} | MRV:${b.mrv}</span>
                    <span style="font-weight:bold; color:${color}; font-family:var(--font-mono);">${v} Sets</span>
                </div>
            </div>`;
    });
}

function renderPRBoard() {
    const board = el('pr-board');
    const exercises = [...new Set(workouts.filter(w=>!w.isRest).map(w=>w.exercise))];
    if(!exercises.length) return board.innerHTML = '<p class="text-muted">No PRs yet.</p>';
    
    board.innerHTML = exercises.map(ex => {
        const max = Math.max(...workouts.filter(w=>w.exercise === ex).map(w=>w.weight));
        return `<div class="pr-card"><span class="pr-ex">${escapeHtml(ex)}</span><span class="pr-wt">${max}</span></div>`;
    }).join('');
}

function updateChartFilter() {
    const sel = el('chart-lift-filter');
    const exList = [...new Set(workouts.filter(w=>!w.isRest).map(w=>w.exercise))];
    const currentVal = sel.value;
    sel.innerHTML = '<option value="all">All Volume</option>' + exList.map(e => `<option value="${e}">${e}</option>`).join('');
    sel.value = currentVal || 'all';
}

el('chart-lift-filter')?.addEventListener('change', renderCharts);
el('chart-1rm-filter')?.addEventListener('change', renderCharts);
el('radar-metric-toggle')?.addEventListener('change', renderCharts);

function renderCharts() {
    Chart.defaults.color = '#9aa0a6';
    Chart.defaults.font.family = "'JetBrains Mono', monospace";

    const lineCanvas = el('volumeChart');
    if(lineCanvas) {
        if(chartInstance) chartInstance.destroy();
        const dates = [...new Set(workouts.map(w => w.date))].sort().slice(-7);
        const filterEx = el('chart-lift-filter').value;
        const data = dates.map(d => workouts.filter(w => w.date === d && !w.isRest && (filterEx === 'all' || w.exercise === filterEx)).reduce((s, w) => s + w.sets, 0));

        chartInstance = new Chart(lineCanvas.getContext('2d'), {
            type: 'line',
            data: { labels: dates.map(d => d.slice(5).replace('-', '/')), datasets: [{ data: data, borderColor: appSettings.theme, backgroundColor: `${appSettings.theme}22`, fill: true, tension: 0.4 }] },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { display: false }, x: { grid: { color: 'rgba(255,255,255,0.05)' } } } }
        });
    }

    const radarCanvas = el('muscleRadarChart');
    if(radarCanvas) {
        if(radarInstance) radarInstance.destroy();
        const mode = el('radar-metric-toggle').value;
        const now = new Date().getTime();
        const mData = { Chest:0, Back:0, Legs:0, Shoulders:0, Arms:0, Core:0 };
        workouts.forEach(w => {
            if(w.isRest) return;
            if((now - new Date(w.date).getTime()) / (1000*3600*24) <= 7) {
                const grp = getMuscleGroup(w.exercise);
                if(mData[grp] !== undefined) mData[grp] += mode === 'sets' ? w.sets : (w.sets * w.reps * w.weight);
            }
        });

        radarInstance = new Chart(radarCanvas.getContext('2d'), {
            type: 'radar',
            data: {
                labels: Object.keys(mData),
                datasets: [{ data: Object.values(mData), backgroundColor: 'rgba(0, 191, 255, 0.2)', borderColor: 'rgba(0, 191, 255, 1)', pointBackgroundColor: 'rgba(0, 191, 255, 1)' }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
                scales: { r: { ticks: { display: false }, grid: { color: 'rgba(255,255,255,0.1)' }, angleLines: { color: 'rgba(255,255,255,0.1)' } } }
            }
        });
    }

    const rpeCanvas = el('rpeChart');
    if(rpeCanvas) {
        if(rpeChartInstance) rpeChartInstance.destroy();
        const rpeCounts = { '5':0, '6':0, '7':0, '8':0, '9':0, '10':0 };
        const now = new Date().getTime();
        workouts.forEach(w => {
            if(w.isRest) return;
            if((now - new Date(w.date).getTime()) / (1000*3600*24) <= 30) {
                let rpe = Math.round(w.rpe).toString();
                if(rpeCounts[rpe] !== undefined) rpeCounts[rpe] += w.sets;
            }
        });

        rpeChartInstance = new Chart(rpeCanvas.getContext('2d'), {
            type: 'bar',
            data: { labels: Object.keys(rpeCounts).map(k=>`RPE ${k}`), datasets: [{ data: Object.values(rpeCounts), backgroundColor: appSettings.theme, borderRadius: 4 }] },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { display: false }, x: { grid: { display: false } } } }
        });
    }

    const ormCanvas = el('ormChart');
    if(ormCanvas) {
        if(ormChartInstance) ormChartInstance.destroy();
        const liftFilter = el('chart-1rm-filter').value.toLowerCase();
        
        let ormData = {};
        workouts.forEach(w => {
            if(w.isRest) return;
            if(w.exercise.toLowerCase().includes(liftFilter)) {
                let epley = w.weight * (1 + (w.reps / 30));
                if(!ormData[w.date] || epley > ormData[w.date]) ormData[w.date] = epley;
            }
        });

        const sortedDates = Object.keys(ormData).sort();
        const dataVals = sortedDates.map(d => ormData[d]);

        ormChartInstance = new Chart(ormCanvas.getContext('2d'), {
            type: 'line',
            data: { labels: sortedDates.map(d => d.slice(5).replace('-', '/')), datasets: [{ data: dataVals, borderColor: '#ffd700', backgroundColor: 'rgba(255,215,0,0.1)', fill: true, tension: 0.1, pointRadius: 4 }] },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { color: 'rgba(255,255,255,0.05)' } } } }
        });
    }
}

// --- EXPANDED INTERACTIVE METRIC MODALS WITH CHARTS ---
function setupMetricModals() {
    document.addEventListener('click', e => {
        // Prevent opening if they clicked a select dropdown inside the card header
        if(e.target.tagName.toLowerCase() === 'select' || e.target.tagName.toLowerCase() === 'option') return;

        const card = e.target.closest('.clickable-card');
        if(card && el('metrics').classList.contains('active')) {
            const type = card.getAttribute('data-metric');
            if(type) openMetricModal(type);
        }
    });
}

function openMetricModal(type) {
    const modal = el('metric-modal');
    const title = el('metric-modal-title');
    const body = el('metric-modal-body');
    triggerHaptic();

    if(modalChartInstance) { modalChartInstance.destroy(); modalChartInstance = null; }

    let htmlList = '';
    let chartConfig = null;
    const now = new Date().getTime();
    Chart.defaults.color = '#9aa0a6';
    Chart.defaults.font.family = "'JetBrains Mono', monospace";

    switch(type) {
        case 'lifetime':
            title.textContent = 'Lifetime System Totals';
            let totSets=0, totReps=0, totTonnage=0;
            const totalWorkouts = new Set(workouts.map(w=>w.date)).size;
            workouts.forEach(w => { if(!w.isRest) { totSets+=w.sets; totReps+=w.reps*w.sets; totTonnage+=(w.weight*w.reps*w.sets); }});
            htmlList = `
                <div class="metric-detail-row"><span class="metric-detail-label">Active Training Days</span><span class="metric-detail-val">${totalWorkouts}</span></div>
                <div class="metric-detail-row"><span class="metric-detail-label">Total Working Sets</span><span class="metric-detail-val">${totSets}</span></div>
                <div class="metric-detail-row"><span class="metric-detail-label">Total Reps Logged</span><span class="metric-detail-val">${totReps}</span></div>
                <div class="metric-detail-row"><span class="metric-detail-label">Total Tonnage Lifted</span><span class="metric-detail-val">${totTonnage.toLocaleString()} <span class="metric-detail-sub">${appSettings.unit}</span></span></div>
            `;
            body.innerHTML = `<div class="modal-data-list" style="max-height: 60vh;">${htmlList}</div>`;
            modal.classList.remove('hidden');
            return; // No chart for lifetime

        case 'ac-ratio':
            title.textContent = 'Acute to Chronic Workload';
            let acute=0, chronic=0;
            workouts.forEach(w => {
                if(w.isRest) return;
                const d = (now - new Date(w.date).getTime()) / (1000 * 3600 * 24);
                if(d <= 7) acute += w.sets;
                if(d <= 28) chronic += w.sets;
            });
            const avgC = chronic/4;
            htmlList = `
                <div class="metric-detail-row"><span class="metric-detail-label">Acute Load (Last 7 Days)</span><span class="metric-detail-val">${acute} Sets</span></div>
                <div class="metric-detail-row"><span class="metric-detail-label">Chronic Base (28 Day Avg)</span><span class="metric-detail-val">${avgC.toFixed(1)} Sets/Wk</span></div>
                <div class="metric-detail-row"><span class="metric-detail-label">Current TSB Ratio</span><span class="metric-detail-val" style="color:var(--accent-primary)">${avgC>0 ? (acute/avgC).toFixed(2) : 0}</span></div>
            `;
            body.innerHTML = `<p class="text-muted mb-4">The A:C Ratio divides your recent 7-day fatigue (Acute) by your 28-day fitness base (Chronic).</p><div class="modal-data-list">${htmlList}</div>`;
            modal.classList.remove('hidden');
            return; // No chart 

        case 'mev-mrv':
            title.textContent = 'Volume Landmarks (Last 7 Days)';
            const mv = { Chest:0, Back:0, Legs:0, Shoulders:0, Arms:0, Core:0 };
            workouts.forEach(w => { if(!w.isRest && (now - new Date(w.date).getTime()) / (1000*3600*24) <= 7) mv[getMuscleGroup(w.exercise)] += w.sets; });
            Object.entries(mv).forEach(([m, s]) => { htmlList += `<div class="metric-detail-row"><span class="metric-detail-label">${m}</span><span class="metric-detail-val">${s} <span class="metric-detail-sub">Sets</span></span></div>`; });
            body.innerHTML = `<p class="text-muted mb-4">Estimated sets required to grow (MEV) vs Maximum sets you can recover from (MRV).</p><div class="modal-data-list">${htmlList}</div>`;
            modal.classList.remove('hidden');
            return; // No chart

        case 'prs':
            title.textContent = 'Absolute PR Leaderboard';
            let prs = {};
            workouts.forEach(w => { if(!w.isRest) { if(!prs[w.exercise] || w.weight > prs[w.exercise]) prs[w.exercise] = w.weight; } });
            Object.entries(prs).sort((a,b)=>b[1]-a[1]).forEach(([ex, wt]) => {
                htmlList += `<div class="metric-detail-row"><span class="metric-detail-label">${escapeHtml(ex)}</span><span class="metric-detail-val" style="color:var(--warning);">${wt} <span class="metric-detail-sub">${appSettings.unit}</span></span></div>`;
            });
            body.innerHTML = `<div class="modal-data-list" style="max-height: 60vh;">${htmlList}</div>`;
            modal.classList.remove('hidden');
            return; // No chart

        // --- CHARTS BELOW ---
        case 'radar':
            title.textContent = 'Detailed Muscle Volume (Last 7 Days)';
            const rData = { Chest:{s:0, t:0}, Back:{s:0, t:0}, Legs:{s:0, t:0}, Shoulders:{s:0, t:0}, Arms:{s:0, t:0}, Core:{s:0, t:0} };
            workouts.forEach(w => {
                if(!w.isRest && (now - new Date(w.date).getTime()) / (1000*3600*24) <= 7) {
                    const g = getMuscleGroup(w.exercise);
                    rData[g].s += w.sets; rData[g].t += (w.sets*w.reps*w.weight);
                }
            });
            Object.entries(rData).forEach(([m, d]) => {
                htmlList += `<div class="metric-detail-row"><span class="metric-detail-label">${m}</span><span class="metric-detail-val">${d.s} <span class="metric-detail-sub">Sets</span><br><span style="font-size:12px; color:var(--text-secondary);">${d.t.toLocaleString()} ${appSettings.unit}</span></span></div>`;
            });
            chartConfig = {
                type: 'radar',
                data: { labels: Object.keys(rData), datasets: [{ data: Object.values(rData).map(d=>d.s), backgroundColor: 'rgba(0, 191, 255, 0.3)', borderColor: '#00bfff', pointBackgroundColor: '#fff', pointRadius: 4 }] },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { r: { ticks: { display: false }, grid: { color: 'rgba(255,255,255,0.1)' }, angleLines: { color: 'rgba(255,255,255,0.2)' }, pointLabels: { color: '#fff', font: {size: 14} } } } }
            };
            break;

        case 'rpe':
            title.textContent = 'Intensity Breakdown (Last 30 Days)';
            const rpeC = { '1-4':0, '5-6':0, '7':0, '8':0, '9':0, '10':0 };
            workouts.forEach(w => {
                if(!w.isRest && (now - new Date(w.date).getTime()) / (1000*3600*24) <= 30) {
                    let r = w.rpe;
                    if(r<5) rpeC['1-4'] += w.sets; else if(r<7) rpeC['5-6'] += w.sets; else if(r<8) rpeC['7'] += w.sets; else if(r<9) rpeC['8'] += w.sets; else if(r<10) rpeC['9'] += w.sets; else rpeC['10'] += w.sets;
                }
            });
            Object.entries(rpeC).forEach(([r, s]) => { htmlList += `<div class="metric-detail-row"><span class="metric-detail-label">RPE ${r}</span><span class="metric-detail-val">${s} <span class="metric-detail-sub">Sets</span></span></div>`; });
            chartConfig = {
                type: 'bar',
                data: { labels: Object.keys(rpeC).map(k=>`RPE ${k}`), datasets: [{ data: Object.values(rpeC), backgroundColor: appSettings.theme, borderRadius: 6 }] },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { grid: { color: 'rgba(255,255,255,0.05)' } }, x: { grid: { display: false } } } }
            };
            break;

        case 'volume':
            title.textContent = 'Recent Session Volume (Total Sets)';
            const recentDates = [...new Set(workouts.map(w => w.date))].sort().slice(-14);
            let vols = recentDates.map(d => workouts.filter(w => !w.isRest && w.date===d).reduce((s,w)=>s+w.sets, 0));
            [...recentDates].reverse().forEach((d, i) => {
                htmlList += `<div class="metric-detail-row"><span class="metric-detail-label">${d}</span><span class="metric-detail-val">${[...vols].reverse()[i]} <span class="metric-detail-sub">Sets</span></span></div>`;
            });
            chartConfig = {
                type: 'line',
                data: { labels: recentDates.map(d=>d.slice(5).replace('-','/')), datasets: [{ data: vols, borderColor: appSettings.theme, backgroundColor: appSettings.theme+'33', fill: true, tension: 0.3, pointRadius: 4, pointBackgroundColor: '#fff' }] },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { grid: { color: 'rgba(255,255,255,0.05)' } }, x: { grid: { display: false } } } }
            };
            break;

        case 'orm':
            title.textContent = 'Top Est. 1RM Comparison';
            let tops = {};
            workouts.forEach(w => {
                if(!w.isRest) {
                    let ep = Math.round(w.weight * (1 + (w.reps/30)));
                    if(!tops[w.exercise] || ep > tops[w.exercise]) tops[w.exercise] = ep;
                }
            });
            const sortedEx = Object.keys(tops).sort((a,b)=>tops[b]-tops[a]).slice(0, 8);
            sortedEx.forEach(ex => {
                htmlList += `<div class="metric-detail-row"><span class="metric-detail-label">${escapeHtml(ex)}</span><span class="metric-detail-val" style="color:#ffd700">${tops[ex]} <span class="metric-detail-sub">${appSettings.unit}</span></span></div>`;
            });
            chartConfig = {
                type: 'bar',
                data: { labels: sortedEx.map(e => e.split(' ')[0]), datasets: [{ data: sortedEx.map(ex=>tops[ex]), backgroundColor: '#ffd700', borderRadius: 4 }] },
                options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { grid: { color: 'rgba(255,255,255,0.05)' } }, y: { grid: { display: false } } } }
            };
            break;
    }

    // Inject Split Layout with Chart
    body.innerHTML = `
        <div class="modal-split">
            <div class="modal-chart-wrapper">
                <canvas id="modalChartCanvas"></canvas>
            </div>
            <div class="modal-data-list">
                ${htmlList}
            </div>
        </div>
    `;

    modal.classList.remove('hidden');

    setTimeout(() => {
        const canvas = el('modalChartCanvas');
        if(canvas && chartConfig) {
            modalChartInstance = new Chart(canvas.getContext('2d'), chartConfig);
        }
    }, 50);
}

window.closeMetricModal = () => { el('metric-modal').classList.add('hidden'); };

// --- PRO TOOLS (GLOBAL TIMER) ---
function setupProTools() {
    el('calc-1rm-btn').addEventListener('click', () => {
        const w = parseFloat(el('calc-w').value), r = parseFloat(el('calc-r').value);
        if(w > 0 && r > 0) el('calc-result').textContent = Math.round(w * (1 + r / 30));
    });

    const tickTimer = () => {
        if(!timerEndTime) return;
        const now = Date.now();
        const diff = Math.max(0, Math.ceil((timerEndTime - now) / 1000));
        
        const m = Math.floor(diff/60).toString().padStart(2,'0');
        const s = (diff%60).toString().padStart(2,'0');
        
        if(el('topbar-timer-display')) el('topbar-timer-display').textContent = `${m}:${s}`;
        
        if(diff <= 0) {
            clearInterval(timerInterval);
            timerEndTime = null;
            triggerHaptic(); setTimeout(triggerHaptic, 200);
            notify('Rest Protocol Complete. Back to work.');
            showToast('Rest Complete! Time to work.');
        }
    };

    document.querySelectorAll('.timer-btn').forEach(btn => {
        btn.addEventListener('click', e => {
            triggerHaptic();
            let addSeconds = parseInt(e.target.getAttribute('data-time'));
            if(timerEndTime && timerEndTime > Date.now()) {
                timerEndTime += addSeconds * 1000;
            } else {
                timerEndTime = Date.now() + (addSeconds * 1000);
                clearInterval(timerInterval);
                timerInterval = setInterval(tickTimer, 1000);
            }
            tickTimer();
        });
    });
    
    const stopTimer = () => {
        triggerHaptic(); clearInterval(timerInterval); timerEndTime = null; 
        if(el('topbar-timer-display')) el('topbar-timer-display').textContent = '00:00';
    };
    
    if(el('topbar-timer-stop')) el('topbar-timer-stop').addEventListener('click', stopTimer);
    if(el('timer-stop')) el('timer-stop').addEventListener('click', stopTimer);

    el('calc-plates-btn').addEventListener('click', () => {
        const target = parseFloat(el('plate-target').value);
        const barWeight = appSettings.barWeight || 20;
        if(!target || target < barWeight) return el('plate-result').innerHTML = `<p class="text-danger">Weight must be > ${barWeight} for configured bar.</p>`;
        
        let sideWeight = (target - barWeight) / 2;
        const availablePlates = appSettings.unit === 'lbs' ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25];
        let platesUsed = {};
        
        availablePlates.forEach(p => {
            let count = Math.floor(sideWeight / p);
            if(count > 0) { platesUsed[p] = count; sideWeight -= (count * p); }
        });

        let output = `<p class="mb-2"><strong>Load per side (Bar: ${barWeight}${appSettings.unit}):</strong></p><div style="display:flex; gap:8px; flex-wrap:wrap;">`;
        Object.entries(platesUsed).forEach(([p, count]) => {
            for(let i=0; i<count; i++) output += `<span style="background:var(--accent-glow); border:1px solid var(--accent-primary); padding:4px 8px; border-radius:4px; font-family:var(--font-mono); font-weight:bold;">${p}</span>`;
        });
        output += `</div>`;
        if(sideWeight > 0.1) output += `<p class="mt-2 text-warning" style="font-size:12px;">Remaining: ${sideWeight.toFixed(2)} (microplates needed)</p>`;
        el('plate-result').innerHTML = output;
    });

    el('calc-warmup-btn').addEventListener('click', () => {
        const target = parseFloat(el('warmup-target').value);
        const barWeight = appSettings.barWeight || 20;
        if(!target || target <= barWeight) return;
        
        const steps = [
            { pct: 'Bar', reps: 10, wt: barWeight },
            { pct: '50%', reps: 5, wt: target * 0.5 },
            { pct: '70%', reps: 3, wt: target * 0.7 },
            { pct: '80%', reps: 2, wt: target * 0.8 },
            { pct: '90%', reps: 1, wt: target * 0.9 },
            { pct: 'Working', reps: 'Set', wt: target }
        ];

        el('warmup-result').innerHTML = `<div class="warmup-list">` + steps.map(s => `
            <div style="display:flex; justify-content:space-between; padding:8px; border-bottom:1px solid var(--border-color);">
                <span>${s.pct}</span>
                <span>${s.reps} reps @ ${Math.round(s.wt/2.5)*2.5}${appSettings.unit}</span>
            </div>
        `).join('') + `</div>`;
    });

    el('save-bio-btn').addEventListener('click', () => {
        triggerHaptic();
        bioFeedback = {
            bw: parseFloat(el('bw-input').value) || bioFeedback.bw,
            sleep: parseInt(el('sleep-slider').value),
            sleepHrs: parseFloat(el('sleep-hrs-input').value) || bioFeedback.sleepHrs,
            stress: parseInt(el('stress-slider').value),
            rhr: parseInt(el('rhr-input').value) || bioFeedback.rhr,
            hrv: parseInt(el('hrv-input').value) || bioFeedback.hrv,
            kcal: parseInt(el('kcal-input').value) || bioFeedback.kcal,
            p: parseInt(el('macro-p').value) || bioFeedback.p,
            c: parseInt(el('macro-c').value) || bioFeedback.c,
            f: parseInt(el('macro-f').value) || bioFeedback.f
        };
        localStorage.setItem('f1t_pro_bio', JSON.stringify(bioFeedback));
        el('bio-modal').classList.add('hidden');
        applySettings(); updateDashboard();
        showToast('Telemetry & Macros calibrated.');
    });

    el('trigger-bio-btn').addEventListener('click', () => el('bio-modal').classList.remove('hidden'));
}

function checkBioPrompt() {
    const today = new Date().toISOString().split('T')[0];
    if(localStorage.getItem('f1t_last_bio') !== today) {
        el('bio-modal').classList.remove('hidden');
        localStorage.setItem('f1t_last_bio', today);
    }
}

function showToast(msg, isError=false) {
    const c = el('toast-container');
    const t = document.createElement('div');
    t.className = `toast ${isError ? 'error' : ''}`; t.textContent = msg;
    c.appendChild(t);
    setTimeout(() => {
        t.style.animation = 'toastIn 0.3s ease reverse forwards';
        setTimeout(() => t.remove(), 300);
    }, 3000);
}

document.addEventListener('DOMContentLoaded', init);