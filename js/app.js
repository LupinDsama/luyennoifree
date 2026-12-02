/* =====================================================================
   app.js — Luồng thi IELTS: hỗ trợ 2 chế độ
   1. Thi từng part lẻ (single): chọn Part 1/2/3, làm 1 phần rồi dừng
   2. Thi full 3 phần (full): Part 1 → Part 2 → Part 3 liên tiếp
   Mỗi phần: đọc câu hỏi → bấm "Sẵn sàng" → countdown 2s → ghi âm tự động
   → dừng tự động → chấm điểm.
   ===================================================================== */

const App = (() => {
  // ---------- Dữ liệu câu hỏi ----------
  const QUESTIONS = {
    part1: {
      title: 'Part 1 — Giao lưu & Câu hỏi ngắn',
      text: 'Hãy nói về nơi bạn đang sống. Bạn thích điều gì nhất ở thành phố của mình?',
      speakTime: 60,
    },
    part2: {
      title: 'Part 2 — Bài nói theo thẻ gợi ý',
      cue: 'Hãy mô tả một cuốn sách bạn từng đọc và thích.',
      bullets: [
        'Cuốn sách đó là gì và tác giả là ai',
        'Bạn đọc cuốn sách này khi nào',
        'Nội dung chính của cuốn sách',
        'Và giải thích tại sao bạn thích cuốn sách này',
      ],
      prepTime: 60,
      speakTime: 120,
    },
    part3: {
      title: 'Part 3 — Thảo luận sâu rộng',
      text: 'Trong tương lai, công nghệ sẽ thay đổi cách chúng ta học ngôn ngữ như thế nào?',
      speakTime: 60,
    },
  };

  const PART_ORDER = ['part1', 'part2', 'part3'];

  // ---------- Trạng thái ----------
  let state = {
    mode: null, // 'single' | 'full'
    currentPart: null,
    currentPartIndex: 0,
    history: [],
    userProfile: JSON.parse(localStorage.getItem('ielts_user_profile') || null) || {
      name: '',
      targetBand: 7.0,
    },
    phonemeStats: JSON.parse(localStorage.getItem('ielts_phoneme_stats') || {}),
    currentResult: null,
    isAssessing: false,
    autoAdvance: false, // chỉ true trong full mode
  };

  // ---------- Tham chiếu DOM ----------
  const els = {
    // Screens
    screenStart: document.getElementById('screen-start'),
    screenPartSelect: document.getElementById('screen-part-select'),
    screenTest: document.getElementById('screen-test'),
    screenResult: document.getElementById('screen-result'),
    // Topbar
    progressText: document.getElementById('progress-text'),
    progressFill: document.getElementById('progress-fill'),
    // Mode selection
    btnModeSingle: document.getElementById('btn-mode-single'),
    btnModeFull: document.getElementById('btn-mode-full'),
    // Part select
    partBtns: document.querySelectorAll('.part-btn'),
    btnBackToStartSelect: document.getElementById('btn-back-to-start'),
    // Test
    partBadge: document.getElementById('part-badge'),
    questionNumber: document.getElementById('question-number'),
    questionText: document.getElementById('question-text'),
    cueInline: document.getElementById('cue-inline'),
    cueMain: document.getElementById('cue-main'),
    cueBullets: document.getElementById('cue-bullets'),
    countdownOverlay: document.getElementById('countdown-overlay'),
    countdownNumber: document.getElementById('countdown-number'),
    recorderZone: document.getElementById('recorder-zone'),
    recorderStatus: document.getElementById('recorder-status'),
    metaDuration: document.getElementById('meta-duration'),
    actionZone: document.getElementById('action-zone'),
    finishZone: document.getElementById('finish-zone'),
    nextZone: document.getElementById('next-zone'),
    btnStartTest: document.getElementById('btn-start-test'),
    btnReady: null, // tạo động
    btnAssess: document.getElementById('btn-assess'),
    btnPhoneme: document.getElementById('btn-phoneme'),
    btnViewResults: document.getElementById('btn-view-results'),
    btnNextPart: document.getElementById('btn-next-part'),
    btnExitTest: document.getElementById('btn-exit-test'),
    // Result
    resultOverallValue: document.getElementById('result-overall-value'),
    resultGrid: document.getElementById('result-grid'),
    phonemeSection: document.getElementById('phoneme-section'),
    phonemeList: document.getElementById('phoneme-list'),
    btnRestart: document.getElementById('btn-restart'),
    btnSaveProfile: document.getElementById('btn-save-profile'),
    btnBackToStartResult: document.getElementById('btn-back-to-start-result'),
    // Modal
    modalProfile: document.getElementById('modal-profile'),
    inputUserName: document.getElementById('input-user-name'),
    inputTargetBand: document.getElementById('input-target-band'),
    btnModalSave: document.getElementById('btn-modal-save'),
    btnModalCancel: document.getElementById('btn-modal-cancel'),
    btnModalClose: document.getElementById('btn-modal-close'),
  };

  // ---------- Khởi tạo ----------
  function init() {
    // Chọn chế độ
    els.btnModeSingle.addEventListener('click', () => {
      state.mode = 'single';
      state.autoAdvance = false;
      showScreen('screen-part-select');
    });
    els.btnModeFull.addEventListener('click', () => {
      state.mode = 'full';
      state.autoAdvance = true;
      state.currentPartIndex = 0;
      state.history = [];
      showScreen('screen-test');
      updateProgress(0);
      loadPart(0);
    });

    // Chọn part cụ thể
    els.partBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const part = btn.dataset.part;
        state.mode = 'single';
        state.autoAdvance = false;
        state.currentPartIndex = PART_ORDER.indexOf(part);
        state.history = [];
        showScreen('screen-test');
        updateProgress(0);
        loadPart(state.currentPartIndex);
      });
    });

    // Quay lại từ màn hình chọn part
    els.btnBackToStartSelect.addEventListener('click', () => {
      showScreen('screen-start');
    });

    // Thoát test
    els.btnExitTest.addEventListener('click', () => {
      showScreen('screen-start');
      Recorder.reset();
    });

    // Chấm điểm phần này
    els.btnAssess.addEventListener('click', () => assessCurrentPart());
    els.btnPhoneme.addEventListener('click', () => assessPhonemeCurrentPart());

    // Xem kết quả tổng hợp (full mode)
    els.btnViewResults.addEventListener('click', () => showResults());

    // Tiếp phần tiếp theo (full mode)
    els.btnNextPart.addEventListener('click', () => {
      const nextIdx = state.currentPartIndex + 1;
      if (nextIdx < PART_ORDER.length) {
        loadPart(nextIdx);
      } else {
        showFinishZone();
      }
    });

    // Làm lại
    els.btnRestart.addEventListener('click', () => restart());

    // Về trang chủ
    els.btnBackToStartResult.addEventListener('click', () => restart());

    // Modal hồ sơ
    els.btnSaveProfile.addEventListener('click', () => {
      els.inputUserName.value = state.userProfile.name || '';
      els.inputTargetBand.value = state.userProfile.targetBand || 7.0;
      els.modalProfile.showModal();
    });
    els.btnModalClose.addEventListener('click', () => els.modalProfile.close());
    els.btnModalCancel.addEventListener('click', () => els.modalProfile.close());
    els.btnModalSave.addEventListener('click', () => {
      state.userProfile.name = els.inputUserName.value.trim();
      state.userProfile.targetBand = parseFloat(els.inputTargetBand.value) || 7.0;
      localStorage.setItem('ielts_user_profile', JSON.stringify(state.userProfile));
      els.modalProfile.close();
      showToast('Đã lưu hồ sơ cá nhân.');
    });

    // Recorder callbacks
    Recorder.onDataReady((blob) => {
      if (els.actionZone) els.actionZone.style.display = 'flex';
      showToast('Đã ghi âm xong. Bạn có thể chấm điểm phần này.');
    });
    Recorder.onError((msg) => {
      showToast(msg, 'error');
      hideCountdown();
      showRecorderZone(false);
      if (els.actionZone) els.actionZone.style.display = 'flex';
    });
  }

  // ---------- Quay đổi màn hình ----------
  function showScreen(screenId) {
    [els.screenStart, els.screenPartSelect, els.screenTest, els.screenResult].forEach((s) => {
      if (s) s.style.display = 'none';
    });
    const target = document.getElementById(screenId);
    if (target) target.style.display = 'block';
  }

  // ---------- Cập nhật tiến độ ----------
  function updateProgress(pct) {
    if (els.progressFill) els.progressFill.style.width = `${pct}%`;
    if (els.progressText) {
      if (state.mode === 'full') {
        const completed = state.history.length;
        els.progressText.textContent = completed >= PART_ORDER.length
          ? 'Hoàn thành'
          : `Đang thi ${completed + 1}/${PART_ORDER.length}`;
      } else {
        els.progressText.textContent = state.currentPart ? `Đang thi ${state.currentPart.toUpperCase()}` : 'Chưa bắt đầu';
      }
    }
  }

  // ---------- Tải một phần thi ----------
  function loadPart(index) {
    if (index >= PART_ORDER.length) {
      if (state.mode === 'full') {
        showFinishZone();
      }
      return;
    }

    const partKey = PART_ORDER[index];
    state.currentPart = partKey;
    const q = QUESTIONS[partKey];

    // Header
    if (els.partBadge) els.partBadge.textContent = q.title;
    if (els.questionNumber) els.questionNumber.textContent = state.mode === 'full' ? `Câu ${index + 1}` : 'Câu 1';

    // Nội dung câu hỏi
    if (els.questionText) els.questionText.textContent = q.text || '';

    // Cue card Part 2
    if (els.cueInline && els.cueMain && els.cueBullets) {
      if (partKey === 'part2') {
        els.cueInline.style.display = 'block';
        els.cueMain.textContent = q.cue;
        els.cueBullets.innerHTML = q.bullets.map((b) => `<li>${b}</li>`).join('');
      } else {
        els.cueInline.style.display = 'none';
      }
    }

    // Reset UI phần thi
    resetPartUI();

    // Tự động hiện nút "Sẵn sàng" sau 1 giây
    setTimeout(() => {
      showReadyButton();
    }, 1000);
  }

  function resetPartUI() {
    hideCountdown();
    showRecorderZone(false);
    if (els.actionZone) els.actionZone.style.display = 'none';
    if (els.finishZone) els.finishZone.style.display = 'none';
    if (els.nextZone) els.nextZone.style.display = 'none';
    Recorder.reset();
    if (els.metaDuration) els.metaDuration.textContent = '00:00';
    hideReadyButton();
  }

  // ---------- Nút "Sẵn sàng" ----------
  function showReadyButton() {
    if (!els.btnReady) {
      els.btnReady = document.createElement('button');
      els.btnReady.className = 'btn btn-primary btn-large';
      els.btnReady.textContent = 'Sẵn sàng — bắt đầu đếm ngược';
      els.btnReady.style.marginTop = '1.5rem';
      els.btnReady.style.width = '100%';
      const questionCard = document.querySelector('.question-card');
      if (questionCard && questionCard.parentNode) {
        questionCard.parentNode.insertBefore(els.btnReady, questionCard.nextSibling);
      }
    }
    if (els.btnReady) {
      els.btnReady.style.display = 'block';
      els.btnReady.disabled = false;
      els.btnReady.onclick = () => startCountdown();
    }
  }

  function hideReadyButton() {
    if (els.btnReady) els.btnReady.style.display = 'none';
  }

  // ---------- Countdown 2 giây ----------
  let countdownTimer = null;

  function startCountdown() {
    hideReadyButton();
    if (els.countdownOverlay) els.countdownOverlay.style.display = 'flex';
    let seconds = 2;
    if (els.countdownNumber) els.countdownNumber.textContent = seconds;

    countdownTimer = setInterval(() => {
      seconds -= 1;
      if (els.countdownNumber) els.countdownNumber.textContent = seconds;
      if (seconds <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        hideCountdown();
        startRecordingCurrentPart();
      }
    }, 1000);
  }

  function hideCountdown() {
    if (els.countdownOverlay) els.countdownOverlay.style.display = 'none';
  }

  // ---------- Ghi âm ----------
  function startRecordingCurrentPart() {
    const q = QUESTIONS[state.currentPart];
    const speakTime = q.speakTime || 60;

    if (els.recorderStatus) {
      els.recorderStatus.textContent = 'MIC ON — Nói rõ ràng vào micro';
      els.recorderStatus.className = 'recorder-status recording';
    }
    showRecorderZone(true);

    Recorder.startRecord();

    // Tự động dừng sau speakTime giây
    setTimeout(() => {
      stopRecordingCurrentPart();
    }, speakTime * 1000);
  }

  function stopRecordingCurrentPart() {
    Recorder.stopRecord();
    if (els.recorderStatus) {
      els.recorderStatus.textContent = 'Đã ghi xong';
      els.recorderStatus.className = 'recorder-status';
    }
    showRecorderZone(false);
    if (els.actionZone) els.actionZone.style.display = 'flex';
    if (state.mode === 'full') {
      if (els.nextZone) els.nextZone.style.display = 'block';
    }
    showToast('Đã ghi âm xong phần này.');
  }

  function showRecorderZone(show) {
    if (els.recorderZone) els.recorderZone.style.display = show ? 'block' : 'none';
  }

  // ---------- Chấm điểm ----------
  async function assessCurrentPart() {
    if (state.isAssessing) return;
    const blob = Recorder.getBlob();
    if (!blob) {
      showToast('Vui lòng ghi âm trước khi chấm điểm.');
      return;
    }

    state.isAssessing = true;
    setAssessLoading(true);

    try {
      const partLabel = state.currentPart === 'part1' ? 'Part 1'
        : state.currentPart === 'part2' ? 'Part 2' : 'Part 3';

      const result = await GeminiService.assess(blob, partLabel, '');
      result.part = state.currentPart;
      result.demo = result.demo === undefined ? false : result.demo;

      state.currentResult = result;
      state.history.push(result);

      // Cập nhật tiến độ
      const completed = state.history.length;
      updateProgress((completed / (state.mode === 'full' ? PART_ORDER.length : 1)) * 100);

      // Hiển thị kết quả phần vừa thi ngay tại đây
      showPartResult(result);

      if (state.mode === 'single') {
        // Trong chế độ single: hiện nút về trang chủ
        if (els.actionZone) els.actionZone.style.display = 'none';
        if (els.nextZone) els.nextZone.style.display = 'none';
        showToast(`Đã chấm điểm ${partLabel}.`);
      } else {
        // Trong chế độ full: chờ 2s rồi sang phần tiếp theo
        setTimeout(() => {
          const nextIdx = state.currentPartIndex + 1;
          if (nextIdx < PART_ORDER.length) {
            loadPart(nextIdx);
          } else {
            showFinishZone();
          }
        }, 2000);
        showToast(`Đã chấm điểm ${partLabel}.`);
      }
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Không thể chấm điểm.', 'error');
    } finally {
      state.isAssessing = false;
      setAssessLoading(false);
    }
  }

  async function assessPhonemeCurrentPart() {
    const blob = Recorder.getBlob();
    if (!blob) {
      showToast('Vui lòng ghi âm trước.');
      return;
    }

    state.isAssessing = true;
    setAssessLoading(true);

    try {
      const q = QUESTIONS[state.currentPart];
      const referenceText = q.text || q.cue || '';

      const words = await PhonemeService.assess(blob, referenceText);
      renderPhonemeHint(words);
      updatePhonemeStats(words);

      showToast('Đã phân tích âm vị!');
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Không thể phân tích âm vị.', 'error');
    } finally {
      state.isAssessing = false;
      setAssessLoading(false);
    }
  }

  function setAssessLoading(loading) {
    if (els.btnAssess) {
      els.btnAssess.disabled = loading;
      els.btnAssess.textContent = loading ? 'Đang chấm điểm...' : 'Chấm điểm phần này';
    }
    if (els.btnPhoneme) {
      els.btnPhoneme.disabled = loading;
      els.btnPhoneme.textContent = loading ? 'Đang phân tích...' : 'Soi âm vị chi tiết';
    }
  }

  // ---------- Hiển thị kết quả một phần ----------
  function showPartResult(result) {
    // Tạo hoặc cập nhật thẻ kết quả ngắn gọn ngay dưới action zone
    let resultEl = document.getElementById('part-result-card');
    if (!resultEl) {
      resultEl = document.createElement('div');
      resultEl.id = 'part-result-card';
      resultEl.className = 'result-item';
      const actionZone = document.getElementById('action-zone');
      if (actionZone && actionZone.parentNode) {
        actionZone.parentNode.insertBefore(resultEl, actionZone.nextSibling);
      }
    }

    const criteria = result.criteria || [];
    const fc = criteria.find((c) => c.name === 'Fluency & Coherence');
    const lr = criteria.find((c) => c.name === 'Lexical Resource');
    const gr = criteria.find((c) => c.name === 'Grammatical Range & Accuracy');
    const pr = criteria.find((c) => c.name === 'Pronunciation');

    const partLabel = result.part === 'part1' ? 'Part 1'
      : result.part === 'part2' ? 'Part 2' : 'Part 3';

    resultEl.innerHTML = `
      <div>
        <div class="result-item-name">${partLabel} — Điểm: ${result.overall_band?.toFixed(1) || '—'}</div>
        <div style="font-size:0.8rem;color:var(--color-text-muted);">${result.demo ? 'Chế độ demo' : 'Thực'}</div>
      </div>
      <div class="result-item-bar">
        <div class="result-item-fill" style="width:${((result.overall_band||0)/9)*100}%"></div>
      </div>
      <div class="result-item-score">
        FC ${fc?.score?.toFixed(1)||'—'} · LR ${lr?.score?.toFixed(1)||'—'} ·
        GR ${gr?.score?.toFixed(1)||'—'} · PR ${pr?.score?.toFixed(1)||'—'}
      </div>
    `;
    resultEl.style.display = 'flex';
  }

  // ---------- Vùng hoàn thành (full mode) ----------
  function showFinishZone() {
    if (els.actionZone) els.actionZone.style.display = 'none';
    if (els.recorderZone) els.recorderZone.style.display = 'none';
    if (els.countdownOverlay) els.countdownOverlay.style.display = 'none';
    if (els.nextZone) els.nextZone.style.display = 'none';
    if (els.finishZone) els.finishZone.style.display = 'block';
    updateProgress(100);
  }

  // ---------- Kết quả tổng hợp ----------
  function showResults() {
    showScreen('screen-result');
    updateProgress(100);

    const bands = state.history.map((h) => h.overall_band).filter((b) => b != null);
    const overall = bands.length > 0
      ? (bands.reduce((a, b) => a + b, 0) / bands.length).toFixed(1)
      : '—';
    if (els.resultOverallValue) els.resultOverallValue.textContent = overall;

    if (els.resultGrid) {
      els.resultGrid.innerHTML = state.history.map((r, i) => {
        const partLabel = r.part === 'part1' ? 'Part 1'
          : r.part === 'part2' ? 'Part 2' : 'Part 3';
        const criteria = r.criteria || [];
        const fc = criteria.find((c) => c.name === 'Fluency & Coherence');
        const lr = criteria.find((c) => c.name === 'Lexical Resource');
        const gr = criteria.find((c) => c.name === 'Grammatical Range & Accuracy');
        const pr = criteria.find((c) => c.name === 'Pronunciation');

        return `
          <div class="result-item">
            <div>
              <div class="result-item-name">${partLabel}</div>
              <div style="font-size:0.8rem;color:var(--color-text-muted);">${r.demo ? 'Demo' : 'Thực'}</div>
            </div>
            <div class="result-item-bar">
              <div class="result-item-fill" style="width:${((r.overall_band||0)/9)*100}%"></div>
            </div>
            <div class="result-item-score">${r.overall_band?.toFixed(1) || '—'}</div>
          </div>
          <div class="result-item" style="border-top:none;">
            <div class="result-item-name">Chi tiết 4 tiêu chí</div>
            <div class="result-item-bar"></div>
            <div class="result-item-score">
              FC ${fc?.score?.toFixed(1)||'—'} · LR ${lr?.score?.toFixed(1)||'—'} ·
              GR ${gr?.score?.toFixed(1)||'—'} · PR ${pr?.score?.toFixed(1)||'—'}
            </div>
          </div>
        `;
      }).join('');
    }

    if (state.phonemeStats && Object.keys(state.phonemeStats).length > 0) {
      els.phonemeSection.style.display = 'block';
      const entries = Object.entries(state.phonemeStats)
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 5);
      if (els.phonemeList) {
        els.phonemeList.innerHTML = entries.map(([ipa, data]) => `
          <div class="phoneme-item">
            <span class="phoneme-ipa">[${ipa}]</span>
            <span>${escapeHtml(data.word)}</span>
            <span class="phoneme-count">${data.count} lần</span>
          </div>
        `).join('');
      }
    } else {
      els.phonemeSection.style.display = 'none';
    }
  }

  // ---------- Phoneme stats ----------
  function updatePhonemeStats(words) {
    if (!words || !words.length) return;
    const stats = state.phonemeStats || {};
    words.forEach((w) => {
      if (!w.error_type) return;
      const ipa = w.ipa || w.word;
      if (!stats[ipa]) {
        stats[ipa] = { word: w.word, count: 0, examples: [] };
      }
      stats[ipa].count += 1;
      if (stats[ipa].examples.length < 3) stats[ipa].examples.push(w.word);
    });
    state.phonemeStats = stats;
    localStorage.setItem('ielts_phoneme_stats', JSON.stringify(stats));
  }

  function renderPhonemeHint(words) {
    console.log('Phoneme words:', words);
  }

  // ---------- Restart / Back ----------
  function restart() {
    state.mode = null;
    state.currentPart = null;
    state.currentPartIndex = 0;
    state.history = [];
    showScreen('screen-start');
    updateProgress(0);
    Recorder.reset();
    hideReadyButton();
  }

  // ---------- Utils ----------
  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'toast show';
    if (type === 'error') toast.style.background = 'rgba(220,38,38,0.95)';
    else if (type === 'ok') toast.style.background = 'rgba(5,150,105,0.95)';
    else toast.style.background = 'rgba(17,24,39,0.9)';
    setTimeout(() => { toast.classList.remove('show'); }, 3000);
  }

  return { init };
})();

// Khởi chạy
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
