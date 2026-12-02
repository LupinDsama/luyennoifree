/* =====================================================================
   gemini.js — Gọi Gemini API qua backend proxy (Cloudflare Pages Function)
   Tuân thủ kế hoạch Giai đoạn 1: Structured Output JSON schema
   API key lưu trên server (biến môi trường GEMINI_API_KEY), không expose client-side.
   ===================================================================== */

const GeminiService = (() => {
  // Endpoint proxy (relative), không cần API key ở client-side
  const ENDPOINT = '/api/gemini';
  const MODEL = 'gemini-2.0-flash-exp';

  // Schema JSON structured output theo 4 tiêu chí IELTS
  const RESPONSE_SCHEMA = {
    type: 'object',
    properties: {
      overall_band: { type: 'number', description: 'Điểm IELTS tổng thể ước lượng (0-9, có thể là số lẻ 0.5)' },
      transcript: { type: 'string', description: 'Bản chép lời của đoạn ghi âm' },
      criteria: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Tên tiêu chí: Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation' },
            score: { type: 'number', description: 'Điểm theo tiêu chí (0-9)' },
            comment: { type: 'string', description: 'Nhận xét ngắn về tiêu chí này' }
          },
          required: ['name', 'score', 'comment']
        }
      },
      grammar_errors: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            original: { type: 'string' },
            suggested: { type: 'string' },
            explanation: { type: 'string' }
          },
          required: ['original', 'suggested', 'explanation']
        }
      },
      upgraded_answer: { type: 'string', description: 'Bản nâng cấp câu trả lời theo mức Band 7.5–8.0+' },
      phoneme_hint: {
        type: 'object',
        properties: {
          focus_phonemes: { type: 'array', items: { type: 'string' }, description: 'Các âm vị cần tập trung sửa (vd: /θ/, /ð/, /ʃ/)' },
          drill_sentences: { type: 'array', items: { type: 'string' }, description: '2–3 câu drill luyện tập ngay' },
          articulation_tip: { type: 'string', description: 'Mẹo vị trí lưỡi / hàm / luồng hơi' }
        },
        required: ['focus_phonemes', 'drill_sentences', 'articulation_tip']
      }
    },
    required: ['overall_band', 'transcript', 'criteria', 'grammar_errors', 'upgraded_answer', 'phoneme_hint']
  };

  // Prompt hệ thống: đóng vai giám khảo IELTS
  function buildSystemPrompt(partLabel) {
    return `Bạn là giám khảo IELTS Speaking có kinh nghiệm, đánh giá theo thang Band 7.5–8.0.
Người học vừa ghi âm câu trả lời phần "${partLabel}". Nhiệm vụ của bạn:

1. CHẤP transcript chính xác từ audio (nếu không có audio thực, hãy làm việc với transcript người dùng cung cấp).
2. Chấm điểm theo 4 tiêu chí IELTS: Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation (thang 0–9).
3. Tính điểm tổng thể (overall_band).
4. Liệt kê lỗi ngữ pháp / từ vựng nổi bật với cách sửa và giải thích ngắn.
5. Viết bản nâng cấp câu trả lời (upgraded_answer) theo mức Band 7.5–8.0+.
6. Đưa ra phoneme_hint: các âm vị cần tập trung, 2–3 câu drill, mẹo khắc khẩu hình (vị trí lưỡi, độ mở hàm, luồng hơi).

Trả về DUY NHẤT đối tượng JSON tuân theo schema. Không viết văn bản thêm trước/sau JSON.`;
  }

  // Chế độ demo/mock khi không có API key trên server
  function mockAssessment(partLabel, transcriptHint) {
    return new Promise((resolve) => {
      setTimeout(() => {
        const bands = [6.0, 6.5, 7.0, 7.5, 8.0];
        const overall = bands[Math.floor(Math.random() * bands.length)];
        const criteria = [
          { name: 'Fluency & Coherence', score: Math.round((overall + (Math.random() - 0.5)) * 2) / 2, comment: 'Nói mượt mà, có kết nối ý tưởng rõ ràng.' },
          { name: 'Lexical Resource', score: Math.round((overall + (Math.random() - 0.5)) * 2) / 2, comment: 'Từ vựng đa dạng, dùng được các cụm từ phổ biến.' },
          { name: 'Grammatical Range & Accuracy', score: Math.round((overall + (Math.random() - 0.5)) * 2) / 2, comment: 'Cấu trúc câu đa dạng, ít lỗi ngữ pháp nghiêm trọng.' },
          { name: 'Pronunciation', score: Math.round((overall + (Math.random() - 0.5)) * 2) / 2, comment: 'Phát âm dễ hiểu, có thể cải thiện vài âm vị.' },
        ];
        const result = {
          overall_band: overall,
          transcript: transcriptHint || '(Chế độ demo — cần Gemini API key trên server để chấm chính xác)',
          criteria,
          grammar_errors: [
            { original: 'I am student', suggested: 'I am a student', explanation: 'Thêm mạo từ "a" trước danh từ số ít.' },
            { original: 'She like music', suggested: 'She likes music', explanation: 'Động từ chia theo ngôi thứ ba đơn số: likes.' },
          ],
          upgraded_answer: `Đây là bản nâng cấp câu trả lời của bạn theo mức Band 7.5+. Câu trả lời của bạn đã rõ ý, nhưng có thể dùng từ vựng phong phú hơn và cấu trúc câu phức tạp hơn để đạt điểm cao hơn.`,
          phoneme_hint: {
            focus_phonemes: ['/θ/', '/ð/', '/ʃ/'],
            drill_sentences: [
              'Think three times before you speak.',
              'She sells seashells by the seashore.',
              'The weather is rather cold today.',
            ],
            articulation_tip: 'Đối với âm /θ/ (think), lưỡi nhẹ nhàng đụng răng trên, hơi thở giữa khe lưỡi và răng.',
          },
        };
        resolve(result);
      }, 1500);
    });
  }

  // Gọi Gemini API qua backend proxy
  async function assess(audioBlob, partLabel, transcriptHint = '') {
    // Chuẩn bị audio base64
    const base64Audio = await blobToBase64(audioBlob);
    const audioMime = audioBlob.type || 'audio/webm';

    const contents = [
      {
        role: 'user',
        parts: [
          {
            text: buildSystemPrompt(partLabel) + '\n\nTranscript gợi ý (nếu có):\n' + transcriptHint
          },
          {
            inline_data: {
              mime_type: audioMime,
              data: base64Audio
            }
          }
        ]
      }
    ];

    const payload = {
      contents,
      generationConfig: {
        response_mime_type: 'application/json',
        response_schema: RESPONSE_SCHEMA,
        temperature: 0.3,
        top_p: 0.8,
        top_k: 20,
        max_output_tokens: 2048
      }
    };

    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      // Nếu proxy chưa cấu hình API key, fallback sang demo
      if (res.status === 500 && errText.includes('chưa cấu hình')) {
        console.warn('Gemini API key chưa cấu hình trên server — chạy chế độ demo.');
        return mockAssessment(partLabel, transcriptHint);
      }
      throw new Error(`Gemini API lỗi ${res.status}: ${errText}`);
    }

    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Không nhận được phản hồi từ Gemini.');

    try {
      return JSON.parse(text);
    } catch (e) {
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) throw new Error('Phản hồi Gemini không phải JSON hợp lệ.');
      return JSON.parse(match[0]);
    }
  }

  // Helpers
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onload = () => {
        const dataURL = reader.result;
        resolve(dataURL.split(',')[1]);
      };
      reader.onerror = reject;
    });
  }

  const api = {
    assess,
    hasKey: () => false, // Client không biết có key hay không, server sẽ quyết định
  };

  window.GeminiService = api;
  return api;
})();
