/* =====================================================================
   phoneme.js — Phoneme-level Assessment (Âm học vi mô)
   Hỗ trợ: mock (demo), SpeechSuper, Speechace, Azure AI Speech (trial)
   Gọi qua backend proxy (/api/phoneme) để không expose API key client-side.
   ===================================================================== */

const PhonemeService = (() => {
  // Cấu hình API ngoài (miễn phí trial / quota giới hạn)
  const CONFIG = {
    endpoint: '/api/phoneme',      // proxy endpoint (relative)
    apiKey: '',                    //điền key khi đăng ký trial
    engine: 'mock',                // 'mock' | 'speechsuper' | 'speechace' | 'azure'
  };

  // Ánh xạ lỗi âm vị sang tiếng Việt
  const ERROR_LABELS_VI = {
    substitution: 'Đọc nhầm âm (substitution)',
    deletion: 'Nuốt âm / mất âm (deletion)',
    insertion: 'Thêm âm thừa (insertion)',
    stress: 'Nhấn trọng âm sai (word stress)',
    intonation: 'Điệu cao / intonation không tự nhiên',
  };

  // Màu sắc theo mức điểm âm vị
  function scoreColor(score) {
    if (score >= 85) return '#059669'; // xanh lá — tốt
    if (score >= 70) return '#d97706'; // vàng — cần chỉnh
    return '#dc2626'; // đỏ — sai lệch lớn
  }

  // Chuẩn hóa kết quả từ engine bên thứ ba sang cấu trúc thống nhất
  // { word, ipa, score (0-100), error_type: substitution|deletion|insertion|stress|intonation|null }
  function normalize(raw) {
    if (!raw) return [];
    const words = Array.isArray(raw.words) ? raw.words : Array.isArray(raw) ? raw : [];
    return words.map((w) => ({
      word: w.word || w.text || '',
      ipa: w.ipa || w.phoneme || '',
      score: w.score != null ? Math.round(w.score) : 0,
      error_type: w.error_type || w.error || null,
    }));
  }

  // Gọi engine âm vị qua backend proxy
  async function assess(audioBlob, referenceText) {
    // Chế độ mock (demo UI khi chưa cấu hình API thực)
    if (CONFIG.engine === 'mock') {
      await new Promise((r) => setTimeout(r, 900));
      const words = referenceText.split(/\s+/).filter(Boolean);
      return words.map((word) => ({
        word,
        ipa: mockIPA(word),
        score: 60 + Math.floor(Math.random() * 35),
        error_type: Math.random() > 0.7 ? ['substitution', 'deletion', 'insertion'][Math.floor(Math.random() * 3)] : null,
      }));
    }

    // Gọi backend proxy (Cloudflare Pages Function / Worker)
    const form = new FormData();
    form.append('audio', audioBlob, 'recording.webm');
    form.append('reference_text', referenceText);
    form.append('engine', CONFIG.engine);
    if (CONFIG.apiKey) form.append('api_key', CONFIG.apiKey);

    const res = await fetch(CONFIG.endpoint, {
      method: 'POST',
      body: form,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Phoneme API lỗi ${res.status}: ${errText}`);
    }

    const raw = await res.json();
    return normalize(raw);
  }

  function mockIPA(word) {
    const map = {
      'the': '/ðə/', 'this': '/ðɪs/', 'think': '/θɪŋk/', 'that': '/ðæt/',
      'with': '/wɪð/', 'three': '/θriː/', 'shoe': '/ʃuː/', 'measure': '/ˈmeʒə/',
      'go': '/ɡoʊ/', 'cat': '/kæt/', 'dog': '/dɒɡ/', 'phone': '/foʊn/',
      'apple': '/ˈæpəl/', 'water': '/ˈwɔːtər/', 'student': '/ˈstjuːdnt/',
      'i': '/aɪ/', 'am': '/æm/', 'are': '/ɑːr/', 'was': '/wɒz/', 'were': '/wɜːr/',
      'live': '/lɪv/', 'city': '/ˈsɪti/', 'like': '/laɪk/', 'love': '/lʌv/',
      'family': '/ˈfæməli/', 'mother': '/ˈmʌðər/', 'father': '/ˈfɑːðər/',
      'phone': '/foʊn/', 'use': '/juːz/', 'free': '/friː/', 'important': '/ɪmˈpɔːntənt/',
    };
    return map[word.toLowerCase()] || `/${word}/`;
  }

  const api = {
    setConfig: (cfg) => Object.assign(CONFIG, cfg),
    assess,
    normalize,
    ERROR_LABELS_VI,
    scoreColor,
    getEngine: () => CONFIG.engine,
  };

  window.PhonemeService = api;
  return api;
})();
