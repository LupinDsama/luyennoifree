/* =====================================================================
   recorder.js — Thu âm trình duyệt (MediaRecorder) + Web Audio waveform
   Tuân thủ kế hoạch Giai đoạn 1: MediaRecorder API + Web Audio API
   ===================================================================== */

const Recorder = (() => {
  // Trạng thái
  let mediaRecorder = null;
  let audioChunks = [];
  let stream = null;
  let analyser = null;
  let animationId = null;
  let audioCtx = null;
  let startTime = null;
  let timerId = null;

  // Các phần tử DOM
  const $btnRecord = document.getElementById('btn-record');
  const $recLabel = document.getElementById('rec-label');
  const $recStatus = document.getElementById('recorder-status');
  const $canvas = document.getElementById('waveform');
  const $metaDuration = document.getElementById('meta-duration');
  const $btnPlay = document.getElementById('btn-play');
  const $btnDownload = document.getElementById('btn-download');
  const $btnAssess = document.getElementById('btn-assess');
  const $btnPhoneme = document.getElementById('btn-phoneme');

  let recordedBlob = null; // Blob ghi âm hiện tại
  let audioUrl = null;     // URL lưu trữ để phát lại (không bị revoke sớm)

  // Khởi tạo AudioContext cho vẽ waveform
  function initAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  // Kiểm tra secure context (MediaRecorder yêu cầu HTTPS hoặc localhost)
  function isSecureContext() {
    return window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:';
  }

  // Bắt đầu ghi âm
  async function start() {
    if (!isSecureContext()) {
      showToast('Ghi âm yêu cầu kết nối bảo mật (HTTPS), localhost hoặc mở file trực tiếp.');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      initAudioContext();

      // Tiết lập analyser để vẽ waveform thời gian thực
      const source = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      audioChunks = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        recordedBlob = new Blob(audioChunks, { type: 'audio/webm' });
        audioChunks = [];
        // Tạo URL duy trì cho phát lại
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        audioUrl = URL.createObjectURL(recordedBlob);
        stopTimer();
        stopVisualizer();
        setUIState('stopped');
        enableAssessButtons();
        showToast('Đã ghi âm xong. Bạn có thể phát lại hoặc chấm điểm.');
      };

      mediaRecorder.onerror = (e) => {
        console.error('Lỗi MediaRecorder:', e);
        showToast('Lỗi khi ghi âm. Vui lòng thử lại.');
        stop();
      };

      mediaRecorder.start(100); // lấy dữ liệu mỗi 100ms
      startTime = Date.now();
      startTimer();
      startVisualizer();
      setUIState('recording');
      showToast('Đang ghi âm... Nói rõ ràng vào micro.')
    } catch (err) {
      console.error('Không truy cập được micro:', err);
      showToast('Không thể truy cập micro. Vui lòng cho phép quyền ghi âm.');
      setUIState('idle');
    }
  }

  // Dừng ghi âm
  function stop() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
  }

  // Tạo URL để phát lại / tải
  function getAudioUrl() {
    if (!recordedBlob) return null;
    if (!audioUrl) {
      audioUrl = URL.createObjectURL(recordedBlob);
    }
    return audioUrl;
  }

  // Phát lại bản ghi (fix: không revoke URL ngay lập tức)
  function play() {
    if (!recordedBlob) return;
    const url = getAudioUrl();
    const audio = new Audio(url);
    audio.play().catch(() => {});
    // Revoke URL sau khi phát xong hoặc có lỗi để tránh rò rỉ bộ nhớ
    audio.onended = () => URL.revokeObjectURL(audio);
    audio.onerror = () => URL.revokeObjectURL(audio);
  }

  function download() {
    if (!recordedBlob) return;
    const url = getAudioUrl();
    const a = document.createElement('a');
    a.href = url;
    a.download = `ielts-speaking-${new Date().toISOString().slice(0,16).replace(/[:]/g,'-')}.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // ---------- Visualizer ----------
  function startVisualizer() {
    if (!analyser) return;
    const ctx = $canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = $canvas.getBoundingClientRect();
    $canvas.width = rect.width * dpr;
    $canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    const width = rect.width;
    const height = rect.height;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    function draw() {
      animationId = requestAnimationFrame(draw);
      analyser.getByteTimeDomainData(dataArray);

      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2563eb';
      ctx.beginPath();

      const sliceWidth = width * 1.0 / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * height) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.lineTo(width, height / 2);
      ctx.stroke();
    }
    draw();
  }

  function stopVisualizer() {
    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
    const ctx = $canvas.getContext('2d');
    const rect = $canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
  }

  // ---------- Timer ----------
  function startTimer() {
    timerId = setInterval(() => {
      const ms = Date.now() - startTime;
      $metaDuration.textContent = formatTime(ms);
    }, 100);
  }

  function stopTimer() {
    if (timerId) clearInterval(timerId);
    timerId = null;
  }

  function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const s = (totalSeconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  // ---------- UI state ----------
  function setUIState(state) {
    const isRecording = state === 'recording';
    const isStopped = state === 'stopped';
    const isIdle = state === 'idle';

    $btnRecord.classList.toggle('recording', isRecording);
    $recLabel.textContent = isRecording ? 'Đang ghi âm...' : isStopped ? 'Xem lại bản ghi' : 'Bắt đầu phiên';
    $recStatus.textContent = isRecording ? 'MIC ON — Ghi âm trực tiếp' : isStopped ? 'Đã ghi xong' : 'Chưa ghi âm';
    $btnRecord.disabled = false;

    $btnPlay.disabled = !isStopped;
    $btnDownload.disabled = !isStopped;
    $btnAssess.disabled = !isStopped;
    $btnPhoneme.disabled = !isStopped;
  }

  function enableAssessButtons() {
    $btnAssess.disabled = false;
    $btnPhoneme.disabled = false;
  }

  function disableAssessButtons() {
    $btnAssess.disabled = true;
    $btnPhoneme.disabled = true;
  }

  // ---------- Event listeners ----------
  $btnRecord.addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      stop();
      setUIState('stopped');
    } else {
      disableAssessButtons();
      start();
    }
  });

  $btnPlay.addEventListener('click', play);
  $btnDownload.addEventListener('click', download);

  // Trả về API public (gán vào window để app.js truy cập)
  const api = {
    getBlob: () => recordedBlob,
    getAudioUrl: getAudioUrl,
    reset: () => {
      recordedBlob = null;
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        audioUrl = null;
      }
      stopVisualizer();
      const ctx = $canvas.getContext('2d');
      const rect = $canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      $metaDuration.textContent = '00:00';
      setUIState('idle');
    },
    isRecording: () => mediaRecorder ? mediaRecorder.state === 'recording' : false,
  };

  window.Recorder = api;
  return api;
})();
