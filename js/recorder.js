/* =====================================================================
   recorder.js — Thu âm trình duyệt (MediaRecorder) + Web Audio waveform
   Hỗ trợ điều khiển tự động: startRecord() / stopRecord()
   ===================================================================== */

const Recorder = (() => {
  let mediaRecorder = null;
  let audioChunks = [];
  let stream = null;
  let analyser = null;
  let animationId = null;
  let audioCtx = null;
  let startTime = null;
  let timerId = null;

  const $btnRecord = document.getElementById('btn-record');
  const $recLabel = document.getElementById('rec-label');
  const $recStatus = document.getElementById('recorder-status');
  const $canvas = document.getElementById('waveform');
  const $metaDuration = document.getElementById('meta-duration');
  const $btnPlay = document.getElementById('btn-play');
  const $btnDownload = document.getElementById('btn-download');

  let recordedBlob = null;
  let audioUrl = null;

  // Callbacks bên ngoài
  let onDataReady = null;   // Gọi khi đã có blob
  let onError = null;       // Gọi khi lỗi

  function initAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }

  function isSecureContext() {
    return window.isSecureContext || location.hostname === 'localhost'
      || location.hostname === '127.0.0.1' || location.protocol === 'file:';
  }

  async function startRecord() {
    if (!isSecureContext()) {
      if (onError) onError('Ghi âm yêu cầu HTTPS hoặc localhost.');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      initAudioContext();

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
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        audioUrl = URL.createObjectURL(recordedBlob);
        stopTimer();
        stopVisualizer();
        setUIState('stopped');
        if (onDataReady) onDataReady(recordedBlob);
      };

      mediaRecorder.onerror = (e) => {
        console.error('MediaRecorder error:', e);
        if (onError) onError('Lỗi khi ghi âm.');
        stop();
      };

      mediaRecorder.start(100);
      startTime = Date.now();
      startTimer();
      startVisualizer();
      setUIState('recording');
    } catch (err) {
      console.error('Không truy cập micro:', err);
      if (onError) onError('Không thể truy cập micro. Vui lòng cho phép quyền ghi âm.');
      setUIState('idle');
    }
  }

  function stopRecord() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
  }

  function getAudioUrl() {
    if (!recordedBlob) return null;
    if (!audioUrl) audioUrl = URL.createObjectURL(recordedBlob);
    return audioUrl;
  }

  function play() {
    if (!recordedBlob) return;
    const url = getAudioUrl();
    const audio = new Audio(url);
    audio.play().catch(() => {});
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
    if (animationId) { cancelAnimationFrame(animationId); animationId = null; }
    const ctx = $canvas.getContext('2d');
    const rect = $canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
  }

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

  function setUIState(state) {
    const isRecording = state === 'recording';
    const isStopped = state === 'stopped';
    if ($btnRecord) {
      $btnRecord.classList.toggle('recording', isRecording);
      $btnRecord.disabled = false;
    }
    if ($recLabel) $recLabel.textContent = isRecording ? 'Đang ghi âm...' : isStopped ? 'Xem lại bản ghi' : 'Bắt đầu phiên';
    if ($recStatus) {
      $recStatus.textContent = isRecording ? 'MIC ON — Nói rõ ràng vào micro'
        : isStopped ? 'Đã ghi xong' : 'Chưa ghi âm';
      $recStatus.className = 'recorder-status' + (isRecording ? ' recording' : '');
    }
    if ($btnPlay) $btnPlay.disabled = !isStopped;
    if ($btnDownload) $btnDownload.disabled = !isStopped;
  }

  // ---------- Event listeners (nút dừng thủ công) ----------
  if ($btnRecord) {
    $btnRecord.addEventListener('click', () => {
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        stopRecord();
        setUIState('stopped');
      } else {
        startRecord();
      }
    });
  }

  if ($btnPlay) {
    $btnPlay.addEventListener('click', play);
  }

  if ($btnDownload) {
    $btnDownload.addEventListener('click', download);
  }

  const api = {
    getBlob: () => recordedBlob,
    getAudioUrl,
    startRecord,
    stopRecord,
    play,
    download,
    onDataReady: (cb) => { onDataReady = cb; },
    onError: (cb) => { onError = cb; },
    reset: () => {
      recordedBlob = null;
      if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = null; }
      stopVisualizer();
      const ctx = $canvas.getContext('2d');
      const rect = $canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      if ($metaDuration) $metaDuration.textContent = '00:00';
      setUIState('idle');
    },
    isRecording: () => mediaRecorder ? mediaRecorder.state === 'recording' : false,
  };

  window.Recorder = api;
  return api;
})();
