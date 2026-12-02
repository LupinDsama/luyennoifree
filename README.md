# Luyện nói IELTS - Website Thực Hành Nói Trực Tuyến

Dự án xây dựng website luyện nói IELTS trực tiếp trên trình duyệt, có nhận xét giọng nói và đo lường âm học vi mô (Phoneme-level Assessment) sử dụng các API miễn phí.

## Kiến trúc

| Thành phần | Công cụ đề xuất | Vai trò |
|---|---|---|
| Đánh giá IELTS & Phản hồi | **Gemini API** (Google AI Studio) | Chấm 4 tiêu chí IELTS, gợi ý câu trả lời Band 7.5–8.0+ |
| Phoneme-level Assessment | **SpeechSuper** / **Speechace** / Azure AI Speech (trial) | Điểm chính xác theo từng phoneme IPA, phát hiện lỗi substitution/deletion/insertion |
| Thu âm & trực quan hóa | **MediaRecorder API** + **Web Audio API** | Ghi âm từ mic, hiển thị sóng âm thời gian thực |
| Backend Proxy | **Cloudflare Pages Functions** | Proxy API, không expose API key client-side |

## Cấu trúc thư mục

```
luyennoifree/
├── index.html                 # Giao diện chính
├── 404.html                   # SPA fallback
├── README.md
├── Thiết kế web IELTS.md      # Kế hoạch gốc
├── wrangler.toml              # Cấu hình Cloudflare Pages
├── .gitignore
├── css/
│   └── style.css              # Giao diện theo triết lý Taste Skill
├── js/
│   ├── app.js                 # Điều phối ứng dụng, câu hỏi, timer, tiến độ, thống kê
│   ├── recorder.js            # MediaRecorder + Web Audio waveform
│   ├── gemini.js              # Gọi Gemini qua proxy, Structured Output JSON
│   └── phoneme.js             # Kết nối engine âm vị qua proxy
└── functions/
    └── api/
        ├── gemini.js          # Proxy Gemini API (Cloudflare Pages Function)
        └── phoneme.js         # Proxy Phoneme API (SpeechSuper/Speechace/Azure)
```

## Tính năng đã triển khai

### 1. Luyện tập 3 phần thi IELTS
- **Part 1** — Giao lưu & câu hỏi ngắn (4–5 phút)
- **Part 2** — Cue Card với bộ đếm thời gian chuẩn bị (60s) và nói (120s)
- **Part 3** — Thảo luận sâu rộng (4–5 phút)

### 2. Thu âm & trực quan hóa
- MediaRecorder API, waveform thời gian thực qua Web Audio API
- Phát lại bản ghi, tải xuống `.webm`

### 3. Chấm điểm IELTS (Gemini API qua proxy)
- Điểm tổng thể + 4 tiêu chí, transcript, lỗi ngữ pháp, bản nâng cấp Band 7.5+
- Chế độ demo khi chưa có API key

### 4. Phoneme-level Assessment
- Bản đồ từ theo IPA với màu sắc (xanh/vàng/đỏ)
- Phân loại lỗi substitution/deletion/insertion/stress/intonation
- Câu drill, mẹo khắc khẩu hình

### 5. Tiến độ tài khoản & cá nhân hóa
- Hồ sơ cá nhân: tên, band mục tiêu
- Lưu tiến độ: tổng số phiên, điểm trung bình, điểm cao nhất
- Thống kê top âm vị hay sai nhất
- Lưu vào localStorage

### 6. Giao diện thân thiện (Taste Skill)
- 3 vùng rõ ràng, cân đối lề, responsive (1440/768/390px)

## Cách chạy cục bộ

```bash
# Mở file index.html trực tiếp trong trình duyệt
# Lưu ý: MediaRecorder yêu cầu localhost hoặc HTTPS
```

## Triển khai lên Cloudflare Pages

### Bước 1: Push code lên GitHub

```bash
git init
git add .
git commit -m "Init: IELTS speaking practice website"
git branch -M main
git remote add origin https://github.com/LupinDsama/luyennoifree.git
git push -u origin main
```

### Bước 2: Kết nối với Cloudflare Pages

1. Vào [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Pages**
2. Click **Create a project** → **Connect to Git**
3. Chọn repository `LupinDsama/luyennoifree`
4. Cài đặt build:
   - **Framework preset:** None
   - **Build command:** (để trống)
   - **Build output directory:** `/` (gốc repository)
5. Kích hoạt **Pages Functions** (thư mục `functions/`)

### Bước 3: Cấu hình biến môi trường (Secrets)

Trong Cloudflare Pages → **Settings** → **Variables** → **Production variables**, thêm:

| Biến | Giá trị |
|---|---|
| `GEMINI_API_KEY` | API key Gemini từ Google AI Studio |
| `SPEECHSUPER_API_KEY` | API key SpeechSuper (tùy chọn) |
| `SPEECHACE_API_KEY` | API key Speechace (tùy chọn) |
| `AZURE_SPEECH_KEY` | API key Azure Speech (tùy chọn) |
| `AZURE_SPEECH_REGION | Vùng Azure (ví dụ: `southeastasia`) |

### Bước 4: Triển khai

Cloudflare sẽ tự động build và deploy khi có push mới lên `main`.

## Lưu ý bảo mật

- **Không commit API key** vào repository. Sử dụng Cloudflare Pages Environment Variables.
- File `.env` đã được đưa vào `.gitignore`.
- API key chỉ lưu ở server-side (Cloudflare Functions), client-side chỉ gọi relative endpoint `/api/*`.

## Roadmap

- [x] Giai đoạn 1: MVP thu âm + chấm IELTS bằng Gemini
- [x] Backend proxy (Cloudflare Pages Functions)
- [x] Tiến độ tài khoản & thống kê phoneme
- [ ] Giai đoạn 2: Gắn API âm vị thực (SpeechSuper/Speechace/Azure)
- [ ] Giai đoạn 3: Lưu tiến độ tài khoản đám mây, tối ưu chi phí free tier
