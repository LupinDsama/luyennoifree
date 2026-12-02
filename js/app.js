/* =====================================================================
   app.js — Điều phối ứng dụng, trạng thái, router đơn giản
   Tuân thủ triết lý giao diện Taste Skill: rõ ràng, cân đối không gian,
   có ngữ cảnh, responsive (1440 / 768 / 390px).
   ===================================================================== */

const App = (() => {
  // ---------- Dữ liệu câu hỏi mẫu theo từng phần IELTS ----------
  const QUESTIONS = {
    part1: [
      'Hãy nói về nơi bạn đang sống. Bạn thích điều gì nhất ở thành phố của mình?',
      'Bạn thường làm gì vào thời gian rảnh? Tại sao bạn chọn hoạt động đó?',
      'Bạn có thích đọc sách không? Loại sách nào bạn yêu thích nhất?',
      'Hãy nói về gia đình của bạn. Bạn gắn bó nhất với ai trong gia đình?',
      'Bạn thường sử dụng điện thoại thông minh như thế nào trong ngày?',
      'Học ngoại ngữ có quan trọng trong nước bạn không? Tại sao?',
      'Bạn thích du lịch không? Địa điểm bạn muốn đến nhất là đâu?',
      'Hãy nói về công việc hoặc học tập hiện tại của bạn.',
    ],
    part2: [
      {
        cue: 'Hãy mô tả một cuốn sách bạn từng đọc và thích.',
        bullets: [
          'Cuốn sách đó là gì và tác giả là ai',
          'Bạn đọc cuốn sách này khi nào',
          'Nội dung chính của cuốn sách',
          'Và giải thích tại sao bạn thích cuốn sách này'
        ],
        prepTime: 60,
        speakTime: 120,
      },
      {
        cue: 'Hãy mô tả một địa điểm du lịch bạn đã đến và muốn quay lại.',
        bullets: [
          'Địa điểm đó nằm ở đâu',
          'Bạn đã đi khi nào và cùng ai',
          'Bạn đã làm gì ở đó',
          'Và giải thích tại sao bạn muốn quay lại'
        ],
        prepTime: 60,
        speakTime: 120,
      },
      {
        cue: 'Hãy nói về một người bạn cảm thấy ngưỡng mộ.',
        bullets: [
          'Người đó là ai và bạn quen họ thế nào',
          'Những đặc điểm nào của người đó',
          'Bạn đã học được gì từ người đó',
          'Và giải thích tại sao bạn ngưỡng mộ người này'
        ],
        prepTime: 60,
        speakTime: 120,
      },
      {
        cue: 'Hãy mô tả một kỹ năng quan trọng bạn đang học.',
        bullets: [
          'Kỹ năng đó là gì',
          'Bắt đầu học khi nào và tại sao',
          'Bạn học như thế nào',
          'Và giải thích tại sao kỹ năng này quan trọng với bạn'
        ],
        prepTime: 60,
        speakTime: 120,
      },
    ],
    part3: [
      'Trong tương lai, công nghệ sẽ thay đổi cách chúng ta học ngôn ngữ như thế nào?',
      'Bạn nghĩ học một ngôn ngữ ngoại ngữ có thật sự cần thiết trong thời đại có công cụ dịch thuật ngay lập tức?',
      'Nhiều người chỉ học tiếng Anh để đi làm, bạn nghĩ điều này có giới hạn không?',
      'Làm sao để giữ gìn bản địa ngôn ngữ trong bối cảnh toàn cầu hóa?',
      'Ưu và nhược điểm của học trực tuyến so với học trực tiếp là gì?',
      'Bạn nghĩ trẻ em nên bắt đầu học ngoại ngữ từ khi bao nhiêu tuổi?',
    ],
  };

  // ---------- Trạng thái ----------
  let state = {
    currentPart: 'part1',
    currentQuestionIndex: 0,
    currentQuestion: null,
    transcript: '',
    assessmentResult: null,
    apiKey: '',
    history: JSON.parse(localStorage.getItem('ielts_history') || '[]'),
    userProfile: JSON.parse(localStorage.getItem('ielts_user_profile') || null) || {
      name: '',
      targetBand: 7.0,
      nativeLanguage: 'vi',
      preferredTopics: [],
    },
    phonemeStats: JSON.parse(localStorage.getItem('ielts_phoneme_stats') || {}),
    timer: {
      active: false,
      type: null,
      remaining: 0,
      total: 0,
      intervalId: null,
    },
  };

  // ---------- Tham chiếu DOM ----------
  const els = {
    partItems: document.querySelectorAll('.part-item'),
    promptKind: document.getElementById('prompt-kind'),
    promptText: document.getElementById('prompt-text'),
    btnNext: document.getElementById('btn-next-question'),
    bandChip: document.getElementById('band-chip'),
    statusChip: document.getElementById('status-chip'),
    historyList: document.getElementById('history-list'),
    resultCard: document.getElementById('result-card'),
    btnCloseResult: document.getElementById('btn-close-result'),
    btnAssess: document.getElementById('btn-assess'),
    btnPhoneme: document.getElementById('btn-phoneme'),
    btnPlay: document.getElementById('btn-play'),
    btnDownload: document.getElementById('btn-download'),
    // Modal settings
    modalSettings: document.getElementById('modal-settings'),
    btnSettings: document.getElementById('btn-settings'),
    btnModalClose: document.getElementById('btn-modal-close'),
    btnModalCancel: document.getElementById('btn-modal-cancel'),
    btnModalSave: document.getElementById('btn-modal-save'),
    inputApiKey: document.getElementById('input-api-key'),
    // Result fields
    resultBandValue: document.getElementById('result-band-value'),
    transcriptBox: document.getElementById('transcript-box'),
    errorsBox: document.getElementById('errors-box'),
    upgradeBox: document.getElementById('upgrade-box'),
    phonemeHint: document.getElementById('phoneme-hint'),
    drillBox: document.getElementById('drill-box'),
    // Criteria fills
    fillFC: document.getElementById('fill-fc'),
    fillLR: document.getElementById('fill-lr'),
    fillGR: document.getElementById('fill-gr'),
    fillPR: document.getElementById('fill-pr'),
    scoreFC: document.getElementById('score-fc'),
    scoreLR: document.getElementById('score-lr'),
    scoreGR: document.getElementById('score-gr'),
    scorePR: document.getElementById('score-pr'),
    // Timer elements
    timerWrap: document.getElementById('timer-wrap'),
    timerLabel: document.getElementById('timer-label'),
    timerValue: document.getElementById('timer-value'),
    timerProgress: document.getElementById('timer-progress'),
    btnStartTimer: document.getElementById('btn-start-timer'),
    // Demo indicator
    demoIndicator: document.getElementById('demo-indicator'),
    // Clear history
    btnClearHistory: document.getElementById('btn-clear-history'),
    // User profile elements (được tạo động)
    userGreeting: document.getElementById('user-greeting'),
    targetBandDisplay: document.getElementById('target-band'),
  };

  // ---------- Khởi tạo ----------
  function init() {
    // Router phần thi
    els.partItems.forEach((item) => {
      item.addEventListener('click', () => {
        const part = item.dataset.part;
        selectPart(part);
      });
    });

    // Câu hỏi khác
    els.btnNext.addEventListener('click', () => {
      nextQuestion();
    });

    // Đóng kết quả
    els.btnCloseResult.addEventListener('click', () => {
      els.resultCard.style.display = 'none';
    });

    // Modal cài đặt API
    const inputUserName = document.getElementById('input-user-name');
    const inputTargetBand = document.getElementById('input-target-band');

    els.btnSettings.addEventListener('click', () => {
      els.inputApiKey.value = state.apiKey;
      if (inputUserName) inputUserName.value = state.userProfile.name || '';
      if (inputTargetBand) inputTargetBand.value = state.userProfile.targetBand || 7.0;
      els.modalSettings.showModal();
    });
    els.btnModalClose.addEventListener('click', () => els.modalSettings.close());
    els.btnModalCancel.addEventListener('click', () => els.modalSettings.close());
    els.btnModalSave.addEventListener('click', () => {
      state.apiKey = els.inputApiKey.value.trim();
      localStorage.setItem('ielts_api_key', state.apiKey);

      if (inputUserName) state.userProfile.name = inputUserName.value.trim();
      if (inputTargetBand) state.userProfile.targetBand = parseFloat(inputTargetBand.value) || 7.0;
      saveUserProfile();

      els.modalSettings.close();
      updateDemoIndicator();
      showToast(state.apiKey ? 'Đã lưu API key client-side.' : 'Đã bỏ API key — chạy theo cấu hình server.', 'ok');
    });

    // Xóa lịch sử
    if (els.btnClearHistory) {
      els.btnClearHistory.addEventListener('click', () => {
        if (confirm('Bạn chắc chắn muốn xóa toàn bộ lịch sử luyện tập?')) {
          state.history = [];
          localStorage.removeItem('ielts_history');
          renderHistory();
          showToast('Đã xóa lịch sử.');
        }
      });
    }

    // Khôi phục API key đã lưu
    const savedKey = localStorage.getItem('ielts_api_key');
    if (savedKey) {
      state.apiKey = savedKey;
      els.inputApiKey.value = savedKey;
    }

    // Khôi phục user profile
    renderUserProfile();

    updateDemoIndicator();

    // Khởi tạo phần đầu tiên
    selectPart('part1');
    renderHistory();
    renderPhonemeStats();

    // Resize canvas khi thay đổi kích thước
    window.addEventListener('resize', () => {
      // Recorder sẽ vẽ lại khi bắt đầu lần sau
    });
  }

  // ---------- Cập nhật chỉ báo chế độ demo ----------
  function updateDemoIndicator() {
    if (!els.demoIndicator) return;
    // Không biết chắc server có key hay không, hiển thị indicators dựa trên client key
    if (!state.apiKey) {
      els.demoIndicator.style.display = 'flex';
      els.demoIndicator.querySelector('.demo-text').textContent =
        'Chưa có API key — chạy chế độ demo (cần cấu hình GEMINI_API_KEY trên server).';
    } else {
      els.demoIndicator.style.display = 'none';
    }
  }

  // ---------- User Profile / Cá nhân hóa ----------
  function renderUserProfile() {
    const greeting = document.getElementById('user-greeting');
    const targetBand = document.getElementById('target-band');
    if (greeting) {
      greeting.textContent = state.userProfile.name
        ? `Xin chào, ${state.userProfile.name}!`
        : 'Xin chào! Hãy cài đặt hồ sơ cá nhân.';
    }
    if (targetBand) {
      targetBand.textContent = state.userProfile.targetBand || 7.0;
    }
  }

  function saveUserProfile() {
    localStorage.setItem('ielts_user_profile', JSON.stringify(state.userProfile));
    renderUserProfile();
  }

  // ---------- Chọn phần thi ----------
  function selectPart(part) {
    stopTimer();
    state.currentPart = part;
    state.currentQuestionIndex = 0;

    // Cập nhật UI sidebar
    els.partItems.forEach((item) => {
      const active = item.dataset.part === part;
      item.classList.toggle('active', active);
      item.setAttribute('aria-pressed', active);
    });

    loadQuestion(state.currentQuestionIndex);
    resetResultUI();
    Recorder.reset();
    updateTimerUI();
  }

  // ---------- Tải câu hỏi ----------
  function loadQuestion(index) {
    const list = QUESTIONS[state.currentPart];
    if (!list || index < 0 || index >= list.length) return;

    const q = list[index];
    state.currentQuestion = q;

    const partLabels = {
      part1: 'Part 1 — Giao lưu',
      part2: 'Part 2 — Bài nói theo thẻ gợi ý',
      part3: 'Part 3 — Thảo luận sâu rộng',
    };

    els.promptKind.textContent = partLabels[state.currentPart];
    els.btnNext.disabled = false;
    els.bandChip.textContent = '—';
    els.bandChip.className = 'band-chip';

    // Hiển thị/bỏ timer cho Part 2
    if (els.timerWrap) {
      if (state.currentPart === 'part2') {
        els.timerWrap.style.display = 'block';
      } else {
        els.timerWrap.style.display = 'none';
      }
    }

    if (state.currentPart === 'part2') {
      els.promptText.innerHTML = `
        <div class="cue-card">
          <div class="cue-title">Thẻ gợi ý (Cue Card)</div>
          <div class="cue-main">${q.cue}</div>
          <div class="cue-bullets">
            ${q.bullets.map((b) => `<div class="cue-bullet">• ${b}</div>`).join('')}
          </div>
          <div class="cue-meta">
            <span>Thời gian chuẩn bị: <strong>${q.prepTime} giây</strong></span>
            <span>Thời gian nói: <strong>${q.speakTime} giây</strong></span>
          </div>
        </div>
      `;
      if (els.btnStartTimer) {
        els.btnStartTimer.textContent = 'Bắt đầu chuẩn bị (60s)';
        els.btnStartTimer.disabled = false;
        els.btnStartTimer.onclick = () => startPart2Timer('prep', q.prepTime);
      }
    } else {
      els.promptText.textContent = q;
      if (els.btnStartTimer) {
        els.btnStartTimer.textContent = 'Bắt đầu timer';
        els.btnStartTimer.disabled = true;
      }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function nextQuestion() {
    const list = QUESTIONS[state.currentPart];
    state.currentQuestionIndex = (state.currentQuestionIndex + 1) % list.length;
    loadQuestion(state.currentQuestionIndex);
    resetResultUI();
    Recorder.reset();
  }

  // ---------- Bộ đếm thời gian Part 2 ----------
  function startPart2Timer(type, seconds) {
    stopTimer();
    state.timer = {
      active: true,
      type,
      remaining: seconds,
      total: seconds,
      intervalId: null,
    };
    updateTimerUI();

    const labelMap = {
      prep: 'Thời gian chuẩn bị',
      speak: 'Thời gian nói',
    };
    if (els.timerLabel) els.timerLabel.textContent = labelMap[type];

    state.timer.intervalId = setInterval(() => {
      state.timer.remaining -= 1;
      updateTimerUI();
      if (state.timer.remaining <= 0) {
        stopTimer();
        if (type === 'prep') {
          showToast('Hết thời gian chuẩn bị. Bắt đầu nói ngay!');
          if (els.btnStartTimer) {
            els.btnStartTimer.textContent = 'Bắt đầu nói (120s)';
            els.btnStartTimer.disabled = false;
            els.btnStartTimer.onclick = () => startPart2Timer('speak', state.currentQuestion.speakTime);
          }
        } else {
          showToast('Hết thời gian nói. Bạn có thể chấm điểm bây giờ.');
          if (els.btnStartTimer) {
            els.btnStartTimer.textContent = 'Hoàn thành';
            els.btnStartTimer.disabled = true;
          }
        }
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timer.intervalId) {
      clearInterval(state.timer.intervalId);
      state.timer.intervalId = null;
    }
    state.timer.active = false;
    updateTimerUI();
  }

  function updateTimerUI() {
    if (!els.timerWrap || !els.timerValue || !els.timerProgress) return;
    if (!state.timer.active) {
      els.timerValue.textContent = '00:00';
      els.timerProgress.style.width = '0%';
      return;
    }
    const m = Math.floor(state.timer.remaining / 60).toString().padStart(2, '0');
    const s = (state.timer.remaining % 60).toString().padStart(2, '0');
    els.timerValue.textContent = `${m}:${s}`;
    const pct = (1 - state.timer.remaining / state.timer.total) * 100;
    els.timerProgress.style.width = `${pct}%`;
    els.timerProgress.style.background = state.timer.type === 'speak' ? '#dc2626' : '#2563eb';
  }

  // ---------- Chấm điểm ----------
  async function runAssessment() {
    const blob = Recorder.getBlob();
    if (!blob) {
      showToast('Vui lòng ghi âm trước khi chấm điểm.');
      return;
    }

    setAssessLoading(true);
    try {
      const partLabel = state.currentPart === 'part1' ? 'Part 1'
        : state.currentPart === 'part2' ? 'Part 2' : 'Part 3';

      const result = await GeminiService.assess(blob, partLabel, state.transcript);
      state.assessmentResult = result;

      // Lưu lịch sử
      const historyItem = {
        id: Date.now(),
        part: state.currentPart,
        question: typeof state.currentQuestion === 'string' ? state.currentQuestion : state.currentQuestion.cue,
        overall_band: result.overall_band,
        transcript: result.transcript,
        demo: result.demo || !window.GeminiService.hasKey(),
        createdAt: new Date().toISOString(),
      };
      state.history.unshift(historyItem);
      if (state.history.length > 100) state.history.pop();
      localStorage.setItem('ielts_history', JSON.stringify(state.history));
      renderHistory();

      // Cập nhật tiến độ người dùng
      updateUserProgress(result.overall_band, state.currentPart);

      renderResult(result);
      els.resultCard.style.display = 'block';
      els.statusChip.textContent = result.demo ? 'Đã chấm (demo)' : 'Đã chấm điểm';
      els.statusChip.className = 'chip status-chip ' + (result.demo ? 'status-warning' : 'status-ok');
      els.bandChip.textContent = `Band ${result.overall_band}`;
      els.bandChip.className = 'band-chip ready';

      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(result.demo ? 'Đã chấm điểm (chế độ demo).' : 'Đã chấm điểm xong!');
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Không thể chấm điểm. Vui lòng kiểm tra kết nối và cấu hình server.', 'error');
      els.statusChip.textContent = 'Lỗi';
      els.statusChip.className = 'chip status-chip status-error';
    } finally {
      setAssessLoading(false);
    }
  }

  async function runPhoneme() {
    const blob = Recorder.getBlob();
    if (!blob) {
      showToast('Vui lòng ghi âm trước.');
      return;
    }

    setAssessLoading(true);
    try {
      const referenceText = typeof state.currentQuestion === 'string'
        ? state.currentQuestion
        : state.currentQuestion.cue;

      const words = await PhonemeService.assess(blob, referenceText);
      renderPhonemeHint(words);
      els.phonemeHint.style.display = 'block';

      // Cập nhật thống kê phoneme
      updatePhonemeStats(words);

      showToast('Đã phân tích âm vị!');
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Không thể phân tích âm vị.', 'error');
    } finally {
      setAssessLoading(false);
    }
  }

  // ---------- Cập nhật tiến độ người dùng ----------
  function updateUserProgress(band, part) {
    const key = 'user_progress';
    const progress = JSON.parse(localStorage.getItem(key) || '{}');
    progress.totalSessions = (progress.totalSessions || 0) + 1;
    progress.bands = progress.bands || [];
    progress.bands.push(band);
    progress.avgBand = progress.bands.reduce((a, b) => a + b, 0) / progress.bands.length;
    progress.bestBand = Math.max(progress.bestBand || 0, band);
    progress.parts = progress.parts || {};
    progress.parts[part] = (progress.parts[part] || 0) + 1;
    progress.lastUpdated = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify(progress));
  }

  // ---------- Cập nhật thống kê phoneme ----------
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
      if (stats[ipa].examples.length < 3) {
        stats[ipa].examples.push(w.word);
      }
    });
    state.phonemeStats = stats;
    localStorage.setItem('ielts_phoneme_stats', JSON.stringify(stats));
    renderPhonemeStats();
  }

  // ---------- Render thống kê phoneme ----------
  function renderPhonemeStats() {
    const container = document.getElementById('phoneme-stats');
    if (!container) return;
    const stats = state.phonemeStats || {};
    const entries = Object.entries(stats)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 8);

    if (entries.length === 0) {
      container.innerHTML = '<p class="empty-history">Chưa có dữ liệu âm vị sai.</p>';
      return;
    }

    container.innerHTML = `
      <h4 class="section-sub">Top âm vị hay sai nhất</h4>
      <div class="phoneme-stats-list">
        ${entries.map(([ipa, data]) => `
          <div class="phoneme-stat-item">
            <span class="phoneme-ipa">[${ipa}]</span>
            <span class="phoneme-stat-word">${escapeHtml(data.word)}</span>
            <span class="phoneme-count">${data.count} lần</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  function setAssessLoading(loading) {
    els.btnAssess.disabled = loading;
    els.btnPhoneme.disabled = loading;
    els.btnAssess.querySelector('.assess-label').textContent = loading
      ? 'Đang xử lý...'
      : 'Chấm điểm IELTS tổng thể';
    els.btnPhoneme.querySelector('.assess-label').textContent = loading
      ? 'Đang phân tích...'
      : 'Soi âm vị chi tiết (Phoneme)';
  }

  function resetResultUI() {
    els.resultCard.style.display = 'none';
    els.phonemeHint.style.display = 'none';
    els.transcriptBox.textContent = '—';
    els.errorsBox.textContent = '—';
    els.upgradeBox.textContent = '—';
    els.drillBox.textContent = '—';
    [els.fillFC, els.fillLR, els.fillGR, els.fillPR].forEach((f) => (f.style.width = '0%'));
    [els.scoreFC, els.scoreLR, els.scoreGR, els.scorePR].forEach((s) => (s.textContent = '—'));
    els.resultBandValue.textContent = '—';
    els.statusChip.textContent = 'Sẵn sàng';
    els.statusChip.className = 'chip status-chip';
  }

  // ---------- Render kết quả ----------
  function renderResult(result) {
    els.resultBandValue.textContent = result.overall_band?.toFixed(1) || '—';

    const criteriaMap = {
      'Fluency & Coherence': { fill: els.fillFC, score: els.scoreFC },
      'Lexical Resource': { fill: els.fillLR, score: els.scoreLR },
      'Grammatical Range & Accuracy': { fill: els.fillGR, score: els.scoreGR },
      Pronunciation: { fill: els.fillPR, score: els.scorePR },
    };

    (result.criteria || []).forEach((c) => {
      const target = criteriaMap[c.name];
      if (!target) return;
      const pct = Math.max(0, Math.min(100, (c.score / 9) * 100));
      target.fill.style.width = `${pct}%`;
      target.score.textContent = c.score?.toFixed(1) || '—';
      target.fill.setAttribute('title', c.comment || '');
    });

    els.transcriptBox.textContent = result.transcript || '—';

    if (result.grammar_errors && result.grammar_errors.length > 0) {
      els.errorsBox.innerHTML = result.grammar_errors
        .map((e) => `<div class="error-item"><strong>✗</strong> ${escapeHtml(e.original)} → <strong>✓</strong> ${escapeHtml(e.suggested)}<br><small>${escapeHtml(e.explanation)}</small></div>`)
        .join('');
    } else {
      els.errorsBox.textContent = 'Không phát hiện lỗi ngữ pháp nổi bật.';
    }

    els.upgradeBox.textContent = result.upgraded_answer || '—';
  }

  // ---------- Render phoneme-level chi tiết ----------
  function renderPhonemeHint(words) {
    if (!words || words.length === 0) {
      els.drillBox.textContent = 'Không có dữ liệu âm vị.';
      return;
    }

    const lowScore = words.filter((w) => w.score < 70);
    const errors = words.filter((w) => w.error_type);

    const wordMapHtml = words.map((w) => {
      const color = PhonemeService.scoreColor(w.score);
      const errorLabel = w.error_type ? `<span class="error-tag">${PhonemeService.ERROR_LABELS_VI[w.error_type] || w.error_type}</span>` : '';
      return `
        <div class="phoneme-word" style="--word-color: ${color};" title="${w.word} — IPA: ${w.ipa} — Điểm: ${w.score}">
          <span class="word-text">${escapeHtml(w.word)}</span>
          <span class="word-ipa">[${w.ipa}]</span>
          <span class="word-score">${w.score}</span>
          ${errorLabel}
        </div>
      `;
    }).join('');

    let html = `<div class="phoneme-summary">`;
    html += `<div><strong>${words.length}</strong> từ được phân tích</div>`;
    html += `<div>${lowScore.length} từ có điểm âm vị thấp (dưới 70)</div>`;
    html += `${errors.length} lỗi âm vị được phát hiện</div>`;

    if (errors.length > 0) {
      html += `<div class="phoneme-errors-label">Lỗi phát hiện:</div><ul class="phoneme-error-list">`;
      errors.forEach((w) => {
        html += `<li>${PhonemeService.ERROR_LABELS_VI[w.error_type] || w.error_type}: <strong>${escapeHtml(w.word)}</strong> [${w.ipa}] (${w.score})</li>`;
      });
      html += `</ul>`;
    }

    html += `<div class="phoneme-words-label">Bản đồ từ theo âm vị (IPA):</div><div class="phoneme-word-map">${wordMapHtml}</div>`;

    html += `<div class="phoneme-drill-label">Câu drill gợi ý:</div><ul class="phoneme-drill-list">`;
    (state.assessmentResult?.phoneme_hint?.drill_sentences || [
      'Read this sentence clearly.',
      'Think three times.',
      'She sells seashells.',
    ]).forEach((s) => {
      html += `<li>${escapeHtml(s)}</li>`;
    });
    html += `</ul></div>`;

    html += `<div class="phoneme-tip"><strong>Mẹo khắc khẩu hình:</strong> ${escapeHtml(state.assessmentResult?.phoneme_hint?.articulation_tip || 'Giữ lưỡi thả lả, hơi thở đều đặn khi phát âm phụ âm cuối.')}</div>`;

    const focusPhonemes = state.assessmentResult?.phoneme_hint?.focus_phonemes || [];
    if (focusPhonemes.length > 0) {
      html += `<div class="phoneme-focus-label">Âm vị cần tập trung:</div><div class="phoneme-focus-list">`;
      focusPhonemes.forEach((p) => {
        html += `<span class="focus-chip">${escapeHtml(p)}</span>`;
      });
      html += `</div>`;
    }

    els.drillBox.innerHTML = html;
  }

  // ---------- Lịch sử ----------
  function renderHistory() {
    if (state.history.length === 0) {
      els.historyList.innerHTML = '<p class="empty-history">Chưa có phiên luyện nào.</p>';
      return;
    }
    els.historyList.innerHTML = state.history
      .slice(0, 8)
      .map((h) => {
        const date = new Date(h.createdAt).toLocaleDateString('vi-VN');
        const partLabel = h.part === 'part1' ? 'Part 1' : h.part === 'part2' ? 'Part 2' : 'Part 3';
        const demoBadge = h.demo ? '<span class="history-demo">demo</span>' : '';
        return `
          <div class="history-item">
            <div class="history-info">
              <div class="history-title">${escapeHtml(h.question)}</div>
              <div class="history-meta">${partLabel} · ${date} · Band ${h.overall_band} ${demoBadge}</div>
            </div>
          </div>
        `;
      })
      .join('');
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
    else toast.style.background = 'rgba(31,41,55,0.85)';
    setTimeout(() => { toast.classList.remove('show'); }, 3000);
  }

  // ---------- Wire buttons ----------
  els.btnAssess.addEventListener('click', runAssessment);
  els.btnPhoneme.addEventListener('click', runPhoneme);

  return {
    init,
    saveUserProfile,
  };
})();

// Khởi chạy khi DOM sẵn sàng
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
