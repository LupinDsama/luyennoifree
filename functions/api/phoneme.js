/**
 * Cloudflare Pages Function — Proxy cho Phoneme-level Assessment API
 * Hỗ trợ: SpeechSuper, Speechace, Azure AI Speech
 * API key được lưu trong biến môi trường (secret).
 * Biến môi trường: SPEECHSUPER_API_KEY, SPEECHACE_API_KEY, AZURE_SPEECH_KEY, AZURE_SPEECH_REGION
 */

export const onRequestPost = async ({ request, env }) => {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const formData = await request.formData();
    const audio = formData.get('audio');
    const referenceText = formData.get('reference_text');
    const engine = formData.get('engine') || 'speechsuper';

    if (!audio || !referenceText) {
      return new Response(JSON.stringify({ error: 'Thiếu audio hoặc reference_text' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    let result;

    switch (engine) {
      case 'speechsuper':
        result = await callSpeechSuper(audio, referenceText, env);
        break;
      case 'speechace':
        result = await callSpeechace(audio, referenceText, env);
        break;
      case 'azure':
        result = await callAzureSpeech(audio, referenceText, env);
        break;
      default:
        return new Response(JSON.stringify({ error: `Engine không hỗ trợ: ${engine}` }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
    }

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Lỗi không xác định' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};

/* ============================= SpeechSuper ============================= */
async function callSpeechSuper(audio, referenceText, env) {
  const apiKey = env.SPEECHSUPER_API_KEY;
  if (!apiKey) throw new Error('SPEECHSUPER_API_KEY chưa cấu hình');

  // SpeechSuper API endpoint (ví dụ, cần điều chỉnh theo tài liệu thực tế)
  const url = 'https://api.speechsuper.com/';

  const form = new FormData();
  form.append('audio', audio);
  form.append('reference_text', referenceText);
  form.append('api_key', apiKey);

  const res = await fetch(url, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`SpeechSuper lỗi ${res.status}`);

  const data = await res.json();
  return normalizeSpeechSuper(data);
}

/* ============================= Speechace ============================= */
async function callSpeechace(audio, referenceText, env) {
  const apiKey = env.SPEECHACE_API_KEY;
  if (!apiKey) throw new Error('SPEECHACE_API_KEY chưa cấu hình');

  const url = 'https://api.speechace.co/api/v1/json/scoring/text';

  const form = new FormData();
  form.append('audio', audio);
  form.append('text', referenceText);
  form.append('key', apiKey);
  form.append('dialect', 'general-american');
  form.append('test_type', 'pronunciation');
  form.append('mode', 'practice');

  const res = await fetch(url, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Speechace lỗi ${res.status}`);

  const data = await res.json();
  return normalizeSpeechace(data);
}

/* ============================= Azure AI Speech ============================= */
async function callAzureSpeech(audio, referenceText, env) {
  const key = env.AZURE_SPEECH_KEY;
  const region = env.AZURE_SPEECH_REGION;
  if (!key || !region) throw new Error('AZURE_SPEECH_KEY / AZURE_SPEECH_REGION chưa cấu hình');

  // Azure Speech cần audio ở dạng WAV PCM, có thể cần chuyển đổi ở đây
  // Ví dụ sử dụng Speech SDK REST API hoặc SDK
  const url = `https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'audio/webm; codecs=audio/opus; samplerate=16000',
    },
    body: audio,
  });

  if (!res.ok) throw new Error(`Azure Speech lỗi ${res.status}`);

  const data = await res.json();
  return normalizeAzure(data);
}

/* ============================= Normalizers ============================= */

function normalizeSpeechSuper(data) {
  // SpeechSuper trả về cấu trúc khác nhau tùy endpoint, chuẩn hóa về:
  // { words: [{ word, ipa, score, error_type }, ...] }
  const words = [];
  // Ví dụ cấu trúc giả định, cần điều chỉnh theo API thực tế
  if (data.words) {
    data.words.forEach((w) => {
      words.push({
        word: w.word || '',
        ipa: w.ipa || '',
        score: w.score || 0,
        error_type: w.error_type || null,
      });
    });
  }
  return { words };
}

function normalizeSpeechace(data) {
  const words = [];
  if (data.words) {
    data.words.forEach((w) => {
      words.push({
        word: w.word || '',
        ipa: w.ipa || '',
        score: w.pronunciation_score || 0,
        error_type: null,
      });
    });
  }
  return { words };
}

function normalizeAzure(data) {
  // Azure Pronunciation Assessment trả về NBest, từng từ có AccuracyScore
  const words = [];
  if (data.NBest && data.NBest[0] && data.NBest[0].Words) {
    data.NBest[0].Words.forEach((w) => {
      words.push({
        word: w.Word || '',
        ipa: w.Phoneme || '',
        score: Math.round((w.AccuracyScore || 0) * 100) / 100,
        error_type: w.ErrorType || null,
      });
    });
  }
  return { words };
}
