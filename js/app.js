/* =====================================================================
   app.js — Luồng thi IELTS: Part 1 → Part 2 → Part 3 (lần lượt)
   Mỗi phần: đọc câu hỏi → bấm "Sẵn sàng" → đếm ngược 2 giây → ghi âm tự động
   → dừng tự động → chấm điểm → sang phần tiếp theo.
   ===================================================================== */

const App = (() => {
  // ---------- Dữ liệu câu hỏi (1 câu mỗi phần) ----------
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
    currentPartIndex: 0,
    currentPart: null,
    history: [], // kết quả từng phần
    userProfile: JSON.parse(localStorage.getItem('ielts_user_profile') || null) || {
      name: '',
      targetBand: 7.0,
    },
    phonemeStats: JSON.parse(localStorage.getItem('ielts_phoneme_stats') || {}),
    currentResult: null,
    isAssessing: false,
  };

  // ---------- Tham chiếu DOM ----------
  const els = {
    // Screens
    screenStart: document.getElementById('screen-start'),
    screenTest: document.getElementById('screen-test'),
    screenResult: document.getElementById('screen-result'),
    // Topbar
    progressText: document.getElementById('progress-text'),
    progressFill: document.getElementById('progress-fill'),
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
    btnStartTest: document.getElementById('btn-start-test'),
    btnReady: null, // tạo động
    btnAssess: document.getElementById('btn-assess'),
    btnPhoneme: document.getElementById('btn-phoneme'),
    btnViewResults: document.getElementById('btn-view-results'),
    // Result
    resultOverallValue: document.getElementById('result-overall-value'),
    resultGrid: document.getElementById('result-grid'),
    phonemeSection: document.getElementById('phoneme-section'),
    phonemeList: document.getElementById('phoneme-list'),
    // Modal
    modalProfile: document.getElementById('modal-profile'),
    inputUserName: document.getElementById('input-user-name'),
    inputTargetBand: document.getElementById('input-target-band'),
    btnModalSave: document.getElementById('btn-modal-save'),
    btnModalCancel: document.getElementById('btn-modal-cancel'),
    btnModalClose: document.getElementById('btn-modal-close'),
    // Misc
    btnRestart: document.getElementById('btn-restart'),
    btnSaveProfile: document.getElementById('btn-save-profile'),
    btnBackToStart: document.getElementById('btn-back-to-start'),
  };

  // ---------- Khởi tạo ----------
  function init() {
    // Bắt đầu thi
    els.btnStartTest.addEventListener('click', () => startTest());

    // Chấm điểm phần này
    els.btnAssess.addEventListener('click', () => assessCurrentPart());
    els.btnPhoneme.addEventListener('click', () => assessPhonemeCurrentPart());

    // Xem kết quả tổng hợp
    els.btnViewResults.addEventListener('click', () => showResults());

    // Làm lại
    els.btnRestart.addEventListener('click', () => restart());

    // Về trang chủ
    els.btnBackToStart.addEventListener('click', () => backToStart());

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
      // Đã ghi xong, chờ người dùng bấm chấm điểm
      if (els.actionZone) els.actionZone.style.display = 'flex';
      showToast('Đã ghi âm xong. Bạn có thể chấm điểm phần này.');
    });
    Recorder.onError((msg) => {
      showToast(msg, 'error');
      hideCountdown();
      showRecorderZone(false);
      if (els.actionZone) els.actionZone.style.display = 'flex';
    });

    // Hiển thị hồ sơ nếu đã lưu
    if (state.userProfile.name) {
      // có thể hiển thị chào mừng ở đây nếu muốn
    }
  }

  // ---------- Bắt đầu thi ----------
  function startTest() {
    state.currentPartIndex = 0;
    state.history = [];
    els.screenStart.style.display = 'none';
    els.screenTest.style.display = 'block';
    els.screenResult.style.display = 'none';
    updateProgress(0);
    loadPart(0);
  }

  // ---------- Tải một phần thi ----------
  function loadPart(index) {
    if (index >= PART_ORDER.length) {
      showFinishZone();
      return;
    }

    const partKey = PART_ORDER[index];
    state.currentPart = partKey;
    const q = QUESTIONS[partKey];

    // Cập nhật header
    if (els.partBadge) els.partBadge.textContent = q.title;
    if (els.questionNumber) els.questionNumber.textContent = `Câu ${index + 1}`;

    // Cập nhật nội dung câu hỏi
    if (els.questionText) els.questionText.textContent = q.text || '';

    // Cue card cho Part 2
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

    // Tự động hiển thị nút "Sẵn sàng" sau 1 giây (để người dùng đọc câu hỏi)
    setTimeout(() => {
      showReadyButton();
    }, 1000);
  }

  function resetPartUI() {
    if (els.countdownOverlay) els.countdownOverlay.style.display = 'none';
    if (els.recorderZone) els.recorderZone.style.display = 'none';
    if (els.actionZone) els.actionZone.style.display = 'none';
    if (els.finishZone) els.finishZone.style.display = 'none';
    Recorder.reset();
    if (els.metaDuration) els.metaDuration.textContent = '00:00';
  }

  function showReadyButton() {
    // Tạo nút "Sẵn sàng" nếu chưa có
    if (!els.btnReady) {
      els.btnReady = document.createElement('button');
      els.btnReady.className = 'btn btn-primary btn-large';
      els.btnReady.textContent = 'Sẵn sàng — bắt đầu đếm ngược';
      els.btnReady.style.marginTop = '1.5rem';
      els.btnReady.style.width = '100%';
      // Chèn vào sau question card / cue card
      const questionCard = document.querySelector('.question-card');
      questionCard.parentNode.insertBefore(els.btnReady, questionCard.nextSibling);
    }
    els.btnReady.style.display = 'block';
    els.btnReady.disabled = false;
    els.btnReady.onclick = () => startCountdown();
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

  // ---------- Ghi âm phần hiện tại ----------
  function startRecordingCurrentPart() {
    const partKey = state.currentPart;
    const q = QUESTIONS[partKey];
    const speakTime = q.speakTime || 60;

    if (els.recorderStatus) {
      els.recorderStatus.textContent = 'MIC ON — Nói rõ ràng vào micro';
      els.recorderStatus.className = 'recorder-status recording';
    }
    if (els.recorderZone) els.recorderZone.style.display = 'block';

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
    if (els.actionZone) els.actionZone.style.display = 'flex';
    showToast('Đã ghi âm xong phần này.');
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
    if (els.btnAssess) {
      els.btnAssess.disabled = true;
      els.btnAssess.textContent = 'Đang chấm điểm...';
    }

    try {
      const partKey = state.currentPart;
      const partLabel = partKey === 'part1' ? 'Part 1'
        : partKey === 'part2' ? 'Part 2' : 'Part 3';

      const result = await GeminiService.assess(blob, partLabel, '');
      result.part = partKey;
      result.demo = !result.demo === undefined ? false : result.demo;

      state.currentResult = result;
      state.history.push(result);

      // Hiển thị kết quả phần vừa thi
      renderPartResult(result);

      // Cập nhật tiến độ
      const completed = state.history.length;
      updateProgress((completed / PART_ORDER.length) * 100);

      // Chuyển sang phần tiếp theo sau 2 giây
      setTimeout(() => {
        if (completed < PART_ORDER.length) {
          loadPart(completed);
        } else {
          showFinishZone();
        }
      }, 2000);

      showToast(`Đã chấm điểm ${partLabel}.`);
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Không thể chấm điểm.', 'error');
    } finally {
      state.isAssessing = false;
      if (els.btnAssess) {
        els.btnAssess.disabled = false;
        els.btnAssess.textContent = 'Chấm điểm phần này';
      }
    }
  }

  async function assessPhonemeCurrentPart() {
    const blob = Recorder.getBlob();
    if (!blob) {
      showToast('Vui lòng ghi âm trước.');
      return;
    }

    state.isAssessing = true;
    if (els.btnPhoneme) {
      els.btnPhoneme.disabled = true;
      els.btnPhoneme.textContent = 'Đang phân tích...';
    }

    try {
      const partKey = state.currentPart;
      const q = QUESTIONS[partKey];
      const referenceText = q.text || q.cue || '';

      const words = await PhonemeService.assess(blob, referenceText);
      renderPhonemeHint(words);

      // Cập nhật thống kê phoneme
      updatePhonemeStats(words);

      showToast('Đã phân tích âm vị!');
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Không thể phân tích âm vị.', 'error');
    } finally {
      state.isAssessing = false;
      if (els.btnPhoneme) {
        els.btnPhoneme.disabled = false;
        els.btnPhoneme.textContent = 'Soi âm vị chi tiết';
      }
    }
  }

  // ---------- Hiển thị kết quả một phần ----------
  function renderPartResult(result) {
    // Temporarily show a small result card or toast
    // The full result is shown at the end
    // For now, we just store and move on
  }

  // ---------- Hiển thị khu vực hoàn thành ----------
  function showFinishZone() {
    if (els.actionZone) els.actionZone.style.display = 'none';
    if (els.recorderZone) els.recorderZone.style.display = 'none';
    if (els.countdownOverlay) els.countdownOverlay.style.display = 'none';
    if (els.finishZone) els.finishZone.style.display = 'block';
    updateProgress(100);
  }

  // ---------- Hiển thị kết quả tổng hợp ----------
  function showResults() {
    els.screenTest.style.display = 'none';
    els.screenResult.style.display = 'block';
    updateProgress(100);

    // Tính điểm tổng thể (trung bình)
    const bands = state.history.map((h) => h.overall_band).filter((b) => b != null);
    const overall = bands.length > 0
      ? (bands.reduce((a, b) => a + b, 0) / bands.length).toFixed(1)
      : '—';
    if (els.resultOverallValue) els.resultOverallValue.textContent = overall;

    // Render từng phần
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

    // Phoneme insights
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

  // ---------- Progress ----------
  function updateProgress(pct) {
    if (els.progressFill) els.progressFill.style.width = `${pct}%`;
    if (els.progressText) {
      if (pct >= 100) els.progressText.textContent = 'Hoàn thành';
      else if (state.currentPart) {
        const idx = PART_ORDER.indexOf(state.currentPart);
        els.progressText.textContent = `Đang thi ${idx + 1}/${PART_ORDER.length}`;
      } else {
        els.progressText.textContent = 'Chưa bắt đầu';
      }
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
    // Hiển thị gợi ý drill ngay tại đây (có thể mở rộng)
    console.log('Phoneme words:', words);
  }

  // ---------- Restart / Back ----------
  function restart() {
    state.currentPartIndex = 0;
    state.history = [];
    els.screenResult.style.display = 'none';
    els.screenStart.style.display = 'block';
    updateProgress(0);
    Recorder.reset();
  }

  function backToStart() {
    restart();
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
