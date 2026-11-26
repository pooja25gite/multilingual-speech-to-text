/* =====================================================================
   SpeechScribe — Frontend Application
   Real-time multilingual speech recognition + CRUD dashboard
   ===================================================================== */

const API = '/api/transcriptions';

// ── State ─────────────────────────────────────────────────────────────
let recognition      = null;
let isRecording      = false;
let finalTranscript  = '';
let timerInterval    = null;
let startTime        = null;
let elapsedMs        = 0;

// Gemini audio recording
let mediaRecorder    = null;
let audioChunks      = [];

// ── DOM Refs ──────────────────────────────────────────────────────────
const btnStart       = document.getElementById('btnStart');
const btnStop        = document.getElementById('btnStop');
const btnSave        = document.getElementById('btnSave');
const btnClear       = document.getElementById('btnClear');
const transcriptBox  = document.getElementById('transcriptBox');
const interimBox     = document.getElementById('interimBox');
const statusDot      = document.getElementById('statusDot');
const statusText     = document.getElementById('statusText');
const timerEl        = document.getElementById('timer');
const languageSel    = document.getElementById('language');
const titleInput     = document.getElementById('title');
const geminiCheck    = document.getElementById('geminiMode');
const geminiPanel    = document.getElementById('geminiPanel');
const historyList    = document.getElementById('historyList');
const searchInput    = document.getElementById('searchInput');
const modalOverlay   = document.getElementById('modalOverlay');
const toast          = document.getElementById('toast');

// ═════════════════════════════════════════════════════════════════════
//  TAB NAVIGATION
// ═════════════════════════════════════════════════════════════════════
document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        tab.classList.add('active');
        const target = document.getElementById('tab-' + tab.dataset.tab);
        if (target) target.classList.add('active');

        if (tab.dataset.tab === 'history')   loadHistory();
        if (tab.dataset.tab === 'dashboard') loadDashboard();
    });
});

// ═════════════════════════════════════════════════════════════════════
//  SPEECH RECOGNITION SETUP
// ═════════════════════════════════════════════════════════════════════
function setupRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        showToast('Your browser does not support Web Speech API. Use Chrome or Edge.', 'error');
        btnStart.disabled = true;
        return null;
    }

    const r = new SpeechRecognition();
    r.continuous      = true;      // keep listening
    r.interimResults  = true;      // show partial results
    r.maxAlternatives = 1;
    r.lang            = languageSel.value;

    r.onstart = () => {
        isRecording = true;
        setStatus('recording', '🔴 Recording… speak now');
        btnStart.disabled = true;
        btnStop.disabled  = false;
        btnSave.disabled  = true;
        startTimer();
    };

    r.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
                finalTranscript += transcript + ' ';
            } else {
                interim += transcript;
            }
        }
        renderTranscript();
        interimBox.textContent = interim;
    };

    r.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        if (event.error === 'no-speech') return; // ignore silence
        setStatus('idle', '⚠️ Error: ' + event.error);
        stopRecording();
    };

    r.onend = () => {
        // Auto-restart if we didn't manually stop
        if (isRecording) {
            r.lang = languageSel.value;
            try { r.start(); } catch (e) { /* already started */ }
        }
    };

    return r;
}

function renderTranscript() {
    if (finalTranscript.trim() === '') {
        transcriptBox.innerHTML = '<span class="placeholder">Your speech will appear here in real-time…<br/>You can speak in Hindi, English, or mix both!</span>';
    } else {
        transcriptBox.textContent = finalTranscript;
        transcriptBox.scrollTop = transcriptBox.scrollHeight;
    }
}

// ═════════════════════════════════════════════════════════════════════
//  START / STOP / SAVE / CLEAR
// ═════════════════════════════════════════════════════════════════════
btnStart.addEventListener('click', async () => {
    if (geminiCheck.checked) {
        await startGeminiRecording();
    } else {
        startWebSpeech();
    }
});

btnStop.addEventListener('click', () => stopRecording());

btnSave.addEventListener('click', saveTranscription);

btnClear.addEventListener('click', () => {
    finalTranscript = '';
    renderTranscript();
    interimBox.textContent = '';
    btnSave.disabled = true;
    setStatus('idle', 'Click "Start Recording" to begin');
    resetTimer();
});

// ── Web Speech API ────────────────────────────────────────────
function startWebSpeech() {
    recognition = setupRecognition();
    if (!recognition) return;
    recognition.lang = languageSel.value;
    try {
        recognition.start();
    } catch (e) {
        showToast('Could not start microphone: ' + e.message, 'error');
    }
}

// ── Gemini Audio Recording ─────────────────────────────────────
async function startGeminiRecording() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.ondataavailable = e => audioChunks.push(e.data);
        mediaRecorder.start();

        isRecording = true;
        setStatus('recording', '🔴 Recording (Gemini mode)… speak now');
        btnStart.disabled = true;
        btnStop.disabled  = false;
        startTimer();
    } catch (err) {
        showToast('Microphone access denied: ' + err.message, 'error');
    }
}

function stopRecording() {
    isRecording = false;
    stopTimer();

    if (geminiCheck.checked && mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
        mediaRecorder.onstop = async () => {
            setStatus('processing', '⏳ Sending to Gemini AI…');
            const blob   = new Blob(audioChunks, { type: 'audio/webm' });
            const base64 = await blobToBase64(blob);
            await transcribeWithGemini(base64, 'audio/webm');
            mediaRecorder.stream.getTracks().forEach(t => t.stop());
        };
    } else {
        if (recognition) {
            recognition.stop();
            recognition = null;
        }
        interimBox.textContent = '';
        setStatus('idle', finalTranscript.trim() ? '✅ Recording stopped' : 'Click "Start Recording" to begin');
        if (finalTranscript.trim()) btnSave.disabled = false;
    }

    btnStart.disabled = false;
    btnStop.disabled  = true;
}

async function transcribeWithGemini(audioBase64, mimeType) {
    try {
        const res  = await fetch('/api/gemini/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType, language: languageSel.value })
        });
        const data = await res.json();
        if (data.success && data.text) {
            finalTranscript = data.text;
            renderTranscript();
            btnSave.disabled = false;
            setStatus('idle', '✅ Gemini transcription complete');
        } else {
            showToast(data.message || 'Gemini failed — falling back to Web Speech API', 'error');
            setStatus('idle', '⚠️ Gemini unavailable');
        }
    } catch (err) {
        showToast('Gemini request failed: ' + err.message, 'error');
        setStatus('idle', '⚠️ Gemini error');
    }
}

// ── Save ──────────────────────────────────────────────────────
async function saveTranscription() {
    const text = finalTranscript.trim();
    if (!text) { showToast('Nothing to save!', 'error'); return; }

    btnSave.disabled = true;
    setStatus('processing', '💾 Saving…');

    try {
        const res  = await fetch(API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title:       titleInput.value.trim() || 'Recording ' + new Date().toLocaleString(),
                content:     text,
                language:    languageSel.value,
                duration_ms: elapsedMs
            })
        });
        const data = await res.json();
        if (data.success) {
            showToast('Transcription saved!', 'success');
            setStatus('saved', '✅ Saved to database');
            finalTranscript = '';
            renderTranscript();
            titleInput.value = '';
            resetTimer();
        } else {
            showToast(data.message || 'Save failed', 'error');
            setStatus('idle', '⚠️ Save failed');
            btnSave.disabled = false;
        }
    } catch (err) {
        showToast('Network error: ' + err.message, 'error');
        btnSave.disabled = false;
    }
}

// ═════════════════════════════════════════════════════════════════════
//  HISTORY TAB
// ═════════════════════════════════════════════════════════════════════
async function loadHistory(search = '') {
    historyList.innerHTML = '<div class="loading">Loading…</div>';
    try {
        const url  = API + (search ? `?search=${encodeURIComponent(search)}` : '');
        const res  = await fetch(url);
        const data = await res.json();
        renderHistory(data.data || []);
    } catch (err) {
        historyList.innerHTML = '<div class="empty">Failed to load history.</div>';
    }
}

function renderHistory(items) {
    if (!items.length) {
        historyList.innerHTML = '<div class="empty">No transcriptions yet. Record something!</div>';
        return;
    }
    historyList.innerHTML = items.map(item => `
        <div class="history-card" id="card-${item.id}">
            <div class="history-card-top">
                <div>
                    <div class="history-card-title">${escHtml(item.title)}</div>
                    <div class="history-card-meta">
                        <span>${formatDate(item.created_at)}</span>
                        <span class="badge">${item.language}</span>
                        <span>${item.word_count || 0} words</span>
                        ${item.duration_ms ? `<span>${formatDuration(item.duration_ms)}</span>` : ''}
                    </div>
                </div>
                <div class="history-card-actions">
                    <button class="btn btn-ghost" onclick="openEditModal(${item.id}, '${escAttr(item.title)}', '${escAttr(item.content)}')">✏️ Edit</button>
                    <button class="btn btn-danger" onclick="deleteTranscription(${item.id})">🗑</button>
                </div>
            </div>
            <div class="history-card-content">${escHtml(item.content)}</div>
        </div>
    `).join('');
}

document.getElementById('btnSearch').addEventListener('click', () => {
    loadHistory(searchInput.value.trim());
});
searchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') loadHistory(searchInput.value.trim());
});

// ── Delete ────────────────────────────────────────────────────
async function deleteTranscription(id) {
    if (!confirm('Delete this transcription?')) return;
    try {
        const res  = await fetch(`${API}/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.success) {
            document.getElementById('card-' + id)?.remove();
            showToast('Deleted successfully', 'success');
            if (!historyList.querySelector('.history-card')) {
                historyList.innerHTML = '<div class="empty">No transcriptions yet. Record something!</div>';
            }
        } else {
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Delete failed', 'error');
    }
}

// ── Edit Modal ────────────────────────────────────────────────
function openEditModal(id, title, content) {
    document.getElementById('editId').value      = id;
    document.getElementById('editTitle').value   = title;
    document.getElementById('editContent').value = content;
    modalOverlay.style.display = 'flex';
}

document.getElementById('btnCancelEdit').addEventListener('click', () => {
    modalOverlay.style.display = 'none';
});
modalOverlay.addEventListener('click', e => {
    if (e.target === modalOverlay) modalOverlay.style.display = 'none';
});

document.getElementById('btnSaveEdit').addEventListener('click', async () => {
    const id      = document.getElementById('editId').value;
    const title   = document.getElementById('editTitle').value.trim();
    const content = document.getElementById('editContent').value.trim();

    if (!content) { showToast('Content cannot be empty', 'error'); return; }

    try {
        const res  = await fetch(`${API}/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, content })
        });
        const data = await res.json();
        if (data.success) {
            modalOverlay.style.display = 'none';
            showToast('Updated successfully', 'success');
            loadHistory(searchInput.value.trim());
        } else {
            showToast(data.message, 'error');
        }
    } catch (err) {
        showToast('Update failed', 'error');
    }
});

// ═════════════════════════════════════════════════════════════════════
//  DASHBOARD TAB
// ═════════════════════════════════════════════════════════════════════
async function loadDashboard() {
    try {
        const res  = await fetch(`${API}/stats/summary`);
        const data = await res.json();
        if (!data.success) return;
        const s = data.data;

        document.getElementById('statTotal').textContent = s.total       || 0;
        document.getElementById('statToday').textContent = s.today       || 0;
        document.getElementById('statWords').textContent = s.total_words || 0;

        renderLanguageBreakdown(s.by_language || [], s.total);
    } catch (err) {
        console.error('Dashboard load error:', err);
    }
}

function renderLanguageBreakdown(langs, total) {
    const el = document.getElementById('langBreakdown');
    if (!langs.length) { el.innerHTML = ''; return; }

    el.innerHTML = '<h3>Transcriptions by Language</h3>' +
        langs.map(l => {
            const pct = total > 0 ? Math.round((l.count / total) * 100) : 0;
            return `
            <div class="lang-row">
                <span class="lang-name">${l.language}</span>
                <div class="lang-bar-bg">
                    <div class="lang-bar-fill" style="width:${pct}%"></div>
                </div>
                <span class="lang-count">${l.count}</span>
            </div>`;
        }).join('');
}

// ═════════════════════════════════════════════════════════════════════
//  TIMER
// ═════════════════════════════════════════════════════════════════════
function startTimer() {
    startTime = Date.now() - elapsedMs;
    timerInterval = setInterval(() => {
        elapsedMs = Date.now() - startTime;
        timerEl.textContent = formatDuration(elapsedMs);
    }, 500);
}
function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
}
function resetTimer() {
    stopTimer();
    elapsedMs = 0;
    timerEl.textContent = '00:00';
}
function formatDuration(ms) {
    const s   = Math.floor(ms / 1000);
    const min = String(Math.floor(s / 60)).padStart(2, '0');
    const sec = String(s % 60).padStart(2, '0');
    return `${min}:${sec}`;
}

// ═════════════════════════════════════════════════════════════════════
//  HELPERS
// ═════════════════════════════════════════════════════════════════════
function setStatus(type, text) {
    statusDot.className  = 'status-dot ' + type;
    statusText.textContent = text;
}

function showToast(msg, type = '') {
    toast.textContent  = msg;
    toast.className    = 'toast show ' + type;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toast.className = 'toast'; }, 3500);
}

function formatDate(iso) {
    const d = new Date(iso);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit' });
}

function escHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function escAttr(str) {
    return String(str)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\n/g, '\\n');
}

function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result.split(',')[1]);
        reader.onerror   = reject;
        reader.readAsDataURL(blob);
    });
}

// ── Gemini mode toggle ────────────────────────────────────────
geminiCheck.addEventListener('change', () => {
    geminiPanel.style.display = geminiCheck.checked ? 'block' : 'none';
});

// ═════════════════════════════════════════════════════════════════════
//  INIT
// ═════════════════════════════════════════════════════════════════════
(function init() {
    renderTranscript();
    // Check browser support
    if (!window.SpeechRecognition && !window.webkitSpeechRecognition) {
        setStatus('idle', '⚠️ Web Speech API not supported — use Chrome or Edge');
    }
})();
