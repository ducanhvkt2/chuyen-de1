const STORAGE_KEY = 'web_nhac_cu_modular_v1';

const state = {
  currentTab: 'stage',
  selectedIndex: 0,
  autoRotate: true,
  exploded: false,
  viewedIds: new Set(['dan-bau']),
  masteredIds: new Set(),
  quizAnswers: {},
  xrSession: null,
  xrSupported: false,
};

try {
  const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  if (raw) {
    if (Array.isArray(raw.viewedIds)) state.viewedIds = new Set(raw.viewedIds);
    if (Array.isArray(raw.masteredIds)) state.masteredIds = new Set(raw.masteredIds);
    if (raw.quizAnswers && typeof raw.quizAnswers === 'object') state.quizAnswers = raw.quizAnswers;
    if (typeof raw.selectedIndex === 'number' && raw.selectedIndex >= 0 && raw.selectedIndex < INSTRUMENTS.length) {
      state.selectedIndex = raw.selectedIndex;
    }
  }
} catch (_) {
  // Ignore storage errors
}

function persistState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        viewedIds: Array.from(state.viewedIds),
        masteredIds: Array.from(state.masteredIds),
        quizAnswers: state.quizAnswers,
        selectedIndex: state.selectedIndex,
      })
    );
  } catch (_) {
    // Ignore storage errors
  }
}

let toastTimer = null;
function showToast(message, iconClass = 'fa-solid fa-circle-info') {
  const banner = document.getElementById('toast-banner');
  const msgEl = document.getElementById('toast-message');
  const iconEl = document.getElementById('toast-icon');
  if (!banner || !msgEl || !iconEl) return;

  msgEl.textContent = message;
  iconEl.className = iconClass;
  banner.classList.remove('is-hidden');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    banner.classList.add('is-hidden');
  }, 3400);
}

function unlockAndPingAudio() {
  const inst = INSTRUMENTS[state.selectedIndex];
  const firstNote = inst.notes[0];
  AudioEngine.playNote(inst, firstNote, {});
  showToast(`Đã kích hoạt Web Audio · ${inst.name} (${firstNote.label})`, 'fa-solid fa-volume-high');
}

let spectrumAnimId = null;

function startSpectrumLoop() {
  if (spectrumAnimId !== null) return;

  const renderFrame = () => {
    const bars = document.querySelectorAll('#audio-visualizer .wave-bar');
    const { bands, isActive } = AudioEngine.getSpectrumBands();

    bars.forEach((bar, idx) => {
      const energy = bands[idx] || 0;
      if (isActive) {
        // Chiều cao cột biến thiên từ 6px đến 24px theo biên độ FFT thật
        const heightPx = Math.round(6 + Math.pow(energy, 0.75) * 18);
        bar.style.height = `${heightPx}px`;
        bar.style.backgroundColor = energy > 0.55 ? '#c93b2b' : '#d4a359';
      } else {
        bar.style.height = `${[7, 10, 13, 11, 9, 7][idx] || 8}px`;
        bar.style.backgroundColor = 'rgba(212, 163, 89, 0.45)';
      }
    });

    if (isActive) {
      spectrumAnimId = requestAnimationFrame(renderFrame);
    } else {
      spectrumAnimId = null;
    }
  };

  spectrumAnimId = requestAnimationFrame(renderFrame);
}

function updateAudioHud(instName, noteLabel, freq, scaleLabel) {
  const readout = document.getElementById('live-audio-readout');
  const freqEl = document.getElementById('active-freq-readout');

  if (readout) readout.textContent = `${instName} · ${noteLabel}`;
  if (freqEl) freqEl.textContent = `${freq.toFixed(1)} Hz · ${scaleLabel.split('(')[0].trim()}`;

  startSpectrumLoop();
}

function switchTab(tabName) {
  state.currentTab = tabName;
  const views = {
    stage: document.getElementById('view-stage'),
    architecture: document.getElementById('view-architecture'),
    quiz: document.getElementById('view-quiz'),
  };

  Object.entries(views).forEach(([key, el]) => {
    if (!el) return;
    el.classList.toggle('hidden-view', key !== tabName);
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.id === `tab-${tabName}`);
  });

  if (tabName === 'stage') {
    setTimeout(handleResize, 40);
  } else if (tabName === 'quiz') {
    renderProgressAndQuiz();
  }
}

function selectInstrument(index) {
  if (index < 0 || index >= INSTRUMENTS.length) return;
  state.selectedIndex = index;
  const inst = INSTRUMENTS[index];
  state.viewedIds.add(inst.id);
  persistState();

  if (state.currentTab !== 'stage') {
    switchTab('stage');
  }

  renderInstrumentStrip();
  renderDossier(inst);
  renderSoundLab(inst);
  buildInstrumentGeometry(inst);
  updateProgressBadges();
  renderInstrumentQR(inst.id);
}

function selectInstrumentById(instrumentId) {
  if (typeof INSTRUMENTS === 'undefined') return;
  const idx = INSTRUMENTS.findIndex((item) => item.id === instrumentId);
  if (idx !== -1) {
    selectInstrument(idx);
  }
}
window.selectInstrumentById = selectInstrumentById;

function stepInstrument(delta) {
  const next = (state.selectedIndex + delta + INSTRUMENTS.length) % INSTRUMENTS.length;
  selectInstrument(next);
}

function toggleMasteredCurrent() {
  const inst = INSTRUMENTS[state.selectedIndex];
  if (state.masteredIds.has(inst.id)) {
    state.masteredIds.delete(inst.id);
    showToast(`Đã bỏ đánh dấu hoàn tất "${inst.name}".`);
  } else {
    state.masteredIds.add(inst.id);
    state.viewedIds.add(inst.id);
    showToast(`Đã ghi nhận hoàn tất tìm hiểu "${inst.name}"!`, 'fa-solid fa-circle-check');
  }
  persistState();
  renderDossier(inst);
  updateProgressBadges();
  renderInstrumentStrip();
  if (state.currentTab === 'quiz') renderProgressAndQuiz();
}

function renderInstrumentStrip() {
  const strip = document.getElementById('instrument-strip');
  if (!strip) return;

  strip.innerHTML = INSTRUMENTS.map((inst, idx) => {
    const active = idx === state.selectedIndex;
    const done = state.masteredIds.has(inst.id);
    return `
      <button
        type="button"
        role="tab"
        aria-selected="${active}"
        class="inst-pill ${active ? 'is-selected' : ''}"
        onclick="selectInstrument(${idx})"
      >
        <span class="font-mono" style="font-size: 11px; color: var(--accent-bronze);">${inst.indexLabel}</span>
        <span>${inst.name}</span>
        ${done ? '<i class="fa-solid fa-check" style="color: var(--accent-emerald); font-size: 10px;"></i>' : ''}
      </button>
    `;
  }).join('');
}

function renderDossier(inst) {
  document.getElementById('stage-category-pill').textContent = inst.category;
  document.getElementById('stage-region-text').innerHTML =
    `<i class="fa-solid fa-location-dot" style="color: var(--accent-bronze); margin-right: 4px;"></i>${inst.region}`;
  document.getElementById('hud-instrument-name').textContent = inst.name;
  document.getElementById('hud-instrument-alt').textContent = `(${inst.altName})`;

  document.getElementById('dossier-index').textContent = `NHẠC CỤ ${inst.indexLabel} / 08`;
  document.getElementById('dossier-heritage-badge').textContent = inst.heritage;
  document.getElementById('dossier-title').textContent = inst.name;
  document.getElementById('dossier-subtitle').textContent = `${inst.altName} · ${inst.shortDesc}`;

  document.getElementById('meta-classification').textContent = inst.category;
  document.getElementById('meta-region').textContent = inst.region;
  document.getElementById('meta-materials').textContent = inst.materials;
  document.getElementById('meta-context').textContent = inst.context;

  document.getElementById('dossier-culture').textContent = inst.culture;
  document.getElementById('dossier-structure').textContent = inst.structure;
  document.getElementById('dossier-synth-tag').textContent = inst.synthTag;
  document.getElementById('dossier-ai-note').textContent = inst.aiNote;

  const isMastered = state.masteredIds.has(inst.id);
  const btn = document.getElementById('btn-mark-mastered');
  const btnText = document.getElementById('mastered-btn-text');
  if (btn && btnText) {
    btn.classList.toggle('is-on', isMastered);
    btnText.textContent = isMastered ? 'Đã hoàn tất' : 'Đánh dấu xong';
  }
}

function renderSoundLab(inst) {
  document.getElementById('scale-label').textContent = inst.scaleLabel;

  const notesContainer = document.getElementById('note-pads-container');
  if (notesContainer) {
    notesContainer.innerHTML = inst.notes
      .map(
        (n, idx) => `
      <button type="button" class="note-pad-btn" onclick="triggerNotePad(${idx})">
        <span class="font-display" style="font-size: 13px; font-weight: 700; color: var(--text-primary);">${n.label}</span>
        <span class="font-mono" style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${n.freq.toFixed(1)} Hz</span>
      </button>
    `
      )
      .join('');
  }

  const techContainer = document.getElementById('techniques-container');
  if (techContainer) {
    techContainer.innerHTML = inst.techniques
      .map(
        (t, idx) => `
      <button type="button" class="tech-card-btn" onclick="triggerTechnique(${idx})">
        <div style="font-size: 12px; font-weight: 700; color: var(--accent-bronze);">
          <i class="fa-solid fa-music" style="font-size: 11px; margin-right: 5px;"></i>
          <span>${t.name}</span>
        </div>
        <p style="font-size: 11px; color: var(--text-secondary); margin-top: 4px;">${t.desc}</p>
      </button>
    `
      )
      .join('');
  }
}

function triggerNotePad(noteIndex) {
  const inst = INSTRUMENTS[state.selectedIndex];
  const noteObj = inst.notes[noteIndex];
  if (!noteObj) return;
  state.viewedIds.add(inst.id);
  persistState();
  AudioEngine.playNote(inst, noteObj, {});
  updateProgressBadges();
}

function triggerTechnique(techIndex) {
  const inst = INSTRUMENTS[state.selectedIndex];
  const tech = inst.techniques[techIndex];
  if (!tech) return;
  state.viewedIds.add(inst.id);
  persistState();

  if (tech.glissando) {
    playScaleSequence();
  } else {
    AudioEngine.playNote(inst, inst.notes[1] || inst.notes[0], tech);
  }
  updateProgressBadges();
}

function playScaleSequence() {
  const inst = INSTRUMENTS[state.selectedIndex];
  inst.notes.forEach((n, i) => {
    setTimeout(() => {
      AudioEngine.playNote(inst, n, {});
    }, i * 190);
  });
}

function updateProgressBadges() {
  const doneCount = state.masteredIds.size;
  const viewedCount = state.viewedIds.size;

  const navBadge = document.getElementById('nav-progress-badge');
  if (navBadge) navBadge.textContent = `${doneCount}/8`;

  const exploredCounter = document.getElementById('explored-counter');
  if (exploredCounter) {
    exploredCounter.textContent = `Đã xem: ${viewedCount}/8 · Hoàn tất: ${doneCount}/8`;
  }
}

function renderProgressAndQuiz() {
  const doneCount = state.masteredIds.size;
  const pct = Math.round((doneCount / INSTRUMENTS.length) * 100);

  const pctText = document.getElementById('progress-percent-text');
  const barFill = document.getElementById('progress-bar-fill');
  if (pctText) pctText.textContent = `${pct}%`;
  if (barFill) barFill.style.width = `${pct}%`;

  const checklistEl = document.getElementById('progress-checklist');
  if (checklistEl) {
    checklistEl.innerHTML = INSTRUMENTS.map((inst, idx) => {
      const isDone = state.masteredIds.has(inst.id);
      const isViewed = state.viewedIds.has(inst.id);
      return `
        <div class="meta-tile" style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px;">
          <button
            type="button"
            style="display: flex; align-items: center; gap: 8px; text-align: left; font-size: 13px; font-weight: 600;"
            onclick="selectInstrument(${idx})"
          >
            <span class="font-mono" style="font-size: 11px; color: var(--accent-bronze);">${inst.indexLabel}</span>
            <span>${inst.name}</span>
            <span style="font-size: 11px; color: var(--text-muted);">(${isViewed ? 'Đã xem' : 'Chưa mở'})</span>
          </button>
          <button
            type="button"
            class="btn-tool ${isDone ? 'is-on' : ''}"
            onclick="toggleMasteredById('${inst.id}')"
          >
            ${isDone ? 'Hoàn tất' : 'Đánh dấu'}
          </button>
        </div>
      `;
    }).join('');
  }

  // Gọi bộ gợi ý lộ trình thích ứng (Mục 3.2)
  renderAdaptiveRecommendations();

  let score = 0;
  const qContainer = document.getElementById('quiz-questions-container');
  if (qContainer) {
    qContainer.innerHTML = QUIZ_QUESTIONS.map((q, qIdx) => {
      const chosen = state.quizAnswers[q.id];
      const answered = typeof chosen === 'number';
      const isCorrect = answered && chosen === q.correctIndex;
      if (isCorrect) score += 1;

      return `
        <div class="quiz-card" style="display: flex; flex-direction: column; gap: 10px;">
          <p style="font-size: 13px; font-weight: 700; color: var(--text-primary);">
            <span class="font-mono" style="color: var(--accent-bronze); margin-right: 6px;">Câu ${qIdx + 1}.</span>${q.question}
          </p>
          <div class="quiz-options-grid">
            ${q.options
              .map((opt, optIdx) => {
                let stateClass = '';
                if (answered) {
                  if (optIdx === q.correctIndex) stateClass = 'is-correct';
                  else if (optIdx === chosen) stateClass = 'is-wrong';
                }
                return `
                  <button
                    type="button"
                    class="quiz-option-btn ${stateClass}"
                    onclick="answerQuiz('${q.id}', ${optIdx})"
                  >
                    ${opt}
                  </button>
                `;
              })
              .join('')}
          </div>
          ${
            answered
              ? `<p style="font-size: 12px; color: ${isCorrect ? 'var(--accent-emerald)' : 'var(--accent-bronze)'};">
                  <i class="fa-solid fa-lightbulb" style="margin-right: 5px;"></i>${q.explanation}
                </p>`
              : ''
          }
        </div>
      `;
    }).join('');
  }

  const scorePill = document.getElementById('quiz-score-pill');
  if (scorePill) {
    scorePill.textContent = `Điểm: ${score} / ${QUIZ_QUESTIONS.length}`;
  }
}

function toggleMasteredById(id) {
  if (state.masteredIds.has(id)) {
    state.masteredIds.delete(id);
  } else {
    state.masteredIds.add(id);
    state.viewedIds.add(id);
  }
  persistState();
  updateProgressBadges();
  renderInstrumentStrip();
  renderProgressAndQuiz();
}

function answerQuiz(questionId, optionIndex) {
  state.quizAnswers[questionId] = optionIndex;
  const q = QUIZ_QUESTIONS.find((item) => item.id === questionId);
  if (q && optionIndex === q.correctIndex && q.instrumentId) {
    state.viewedIds.add(q.instrumentId);
  }
  persistState();
  updateProgressBadges();
  renderProgressAndQuiz();
}

function resetQuiz() {
  state.quizAnswers = {};
  persistState();
  renderProgressAndQuiz();
  showToast('Đã đặt lại bài trắc nghiệm.');
}

// Điền IPv4:port của máy tính nếu muốn quét từ điện thoại cùng Wi-Fi (VD: '192.168.1.25:5500')
const DEFAULT_LAN_HOST = '192.168.2.182:5500';

function buildDirectInstrumentUrl(instrumentId) {
  const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
  const cleanHost = DEFAULT_LAN_HOST.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const origin = cleanHost ? `${protocol}//${cleanHost}` : window.location.origin;
  const basePath = window.location.pathname.replace(/[^/]*$/, '');
  const url = new URL(`${origin}${basePath}index.html`);

  if (instrumentId) {
    url.searchParams.set('instrument', instrumentId);
  }
  return url.toString();
}

function renderInstrumentQR(instrumentId) {
  const container = document.getElementById('qr-canvas');
  if (!container || typeof QRCode === 'undefined') return;

  container.innerHTML = '';
  new QRCode(container, {
    text: buildDirectInstrumentUrl(instrumentId),
    width: 128,
    height: 128,
    correctLevel: QRCode.CorrectLevel.M,
  });
}

window.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const instParam = params.get('instrument');
  if (instParam) {
    const foundIdx = INSTRUMENTS.findIndex((item) => item.id === instParam);
    if (foundIdx !== -1) {
      state.selectedIndex = foundIdx;
      state.viewedIds.add(instParam);
      persistState();
    }
  }

  const currentInst = INSTRUMENTS[state.selectedIndex];
  renderInstrumentStrip();
  renderDossier(currentInst);
  renderSoundLab(currentInst);
  updateProgressBadges();
  initThreeStage();
  renderInstrumentQR(currentInst.id);
});

// ================= MODULE GỢI Ý LỘ TRÌNH THÍCH ỨNG (Mục 3.3) =================
function computeAdaptiveRecommendations() {
  const instruments = typeof INSTRUMENTS !== 'undefined' ? INSTRUMENTS : [];
  const questions = typeof QUIZ_QUESTIONS !== 'undefined' ? QUIZ_QUESTIONS : [];
  const viewedSet = state.viewedIds || new Set();
  const masteredSet = state.masteredIds || new Set();
  const quizAnswers = state.quizAnswers || {};

  const wrongByInstrument = {};
  const unansweredByInstrument = {};

  questions.forEach((q, idx) => {
    const key = q.id ?? idx;
    const targetInstId = q.instrumentId;
    if (!targetInstId) return;

    const chosen = quizAnswers[key];
    if (chosen === undefined || chosen === null) {
      unansweredByInstrument[targetInstId] = (unansweredByInstrument[targetInstId] || 0) + 1;
    } else if (chosen !== q.correctIndex) {
      wrongByInstrument[targetInstId] = (wrongByInstrument[targetInstId] || 0) + 1;
    }
  });

  // Đếm số nhạc cụ đã hoàn tất theo từng nhóm phân loại âm học
  const categoryMasteredCount = {};
  instruments.forEach((inst) => {
    const cat = inst.category || 'khac';
    if (masteredSet.has(inst.id)) {
      categoryMasteredCount[cat] = (categoryMasteredCount[cat] || 0) + 1;
    }
  });

  // Tính hàm trọng số ưu tiên S(i) cho từng nhạc cụ
  const ranked = instruments.map((inst) => {
    let score = 0;
    const reasons = [];

    const isMastered = masteredSet.has(inst.id);
    const isViewed = viewedSet.has(inst.id);
    const wrongCount = wrongByInstrument[inst.id] || 0;
    const unansweredCount = unansweredByInstrument[inst.id] || 0;
    const cat = inst.category || 'khac';

    if (!isMastered) {
      score += 40;
      reasons.push('chưa đánh dấu hoàn tất (+40)');
    } else {
      score -= 30;
    }

    if (!isViewed) {
      score += 25;
      reasons.push('chưa tương tác mô hình 3D & âm thanh (+25)');
    }

    if (wrongCount > 0) {
      const penalty = wrongCount * 35;
      score += penalty;
      reasons.push(`trả lời sai ${wrongCount} câu trắc nghiệm (+${penalty})`);
    }

    if (unansweredCount > 0) {
      const bonus = unansweredCount * 10;
      score += bonus;
      reasons.push(`còn ${unansweredCount} câu chưa làm (+${bonus})`);
    }

    if ((categoryMasteredCount[cat] || 0) === 0 && !isMastered) {
      score += 12;
      reasons.push('nhóm nhạc cụ mới chưa khám phá (+12)');
    }

    return {
      instrument: inst,
      score,
      reasons,
    };
  });

  ranked.sort((a, b) => b.score - a.score);
  return ranked;
}

function renderAdaptiveRecommendations() {
  const textEl = document.getElementById('ai-recommendation-text');
  const reasonsEl = document.getElementById('ai-recommendation-reasons');
  const applyBtn = document.getElementById('btn-apply-ai-rec');
  if (!textEl) return;

  const instruments = typeof INSTRUMENTS !== 'undefined' ? INSTRUMENTS : [];
  if (!instruments.length) return;

  const ranked = computeAdaptiveRecommendations();
  const top = ranked[0];
  const second = ranked[1];

  if (!top || top.score <= 0) {
    textEl.textContent =
      'Bạn đã khám phá và hoàn tất cả 8 nhạc cụ. Có thể bật chế độ Tách cấu trúc hoặc nghe lại thang âm để ôn tập sâu hơn.';
    if (reasonsEl) reasonsEl.innerHTML = '';
    if (applyBtn) {
      applyBtn.onclick = () => {
        selectInstrumentById(instruments[0].id);
        switchTab('stage');
      };
    }
    return;
  }

  const topReasonText = top.reasons.length ? top.reasons.join(', ') : 'cần ôn tập thêm';
  textEl.innerHTML = `Ưu tiên học <strong>${top.instrument.name}</strong> (Trọng số ưu tiên: <span class="font-mono" style="color: var(--accent-bronze);">${top.score} điểm</span>) do ${topReasonText}.`;

  if (reasonsEl) {
    const topList = [top, second].filter((item) => item && item.score > 0).map((item, index) => {
      const tag = index === 0 ? '• Đề xuất #1' : '• Đề xuất #2';
      const detail = item.reasons.length ? item.reasons.join(' · ') : 'nên ôn tập thêm';
      return `<div>${tag}: <strong>${item.instrument.name}</strong> (${item.score}đ) — ${detail}</div>`;
    });
    reasonsEl.innerHTML = topList.join('');
  }

  if (applyBtn) {
    applyBtn.onclick = () => {
      selectInstrumentById(top.instrument.id);
      switchTab('stage');
    };
  }
}   