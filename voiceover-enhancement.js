(() => {
  const panel = document.querySelector('.audio-choice');
  if (!panel) return;

  const style = document.createElement('style');
  style.textContent = `
    .audio-choice.voiceover-panel{display:grid;gap:12px;padding:14px;border:1px solid #303a31;border-radius:10px}
    .voiceover-panel .voice-row{display:flex;align-items:center;gap:9px;color:#eef1e7;font-size:11px;font-weight:600}
    .voiceover-panel .voice-row input{accent-color:#c9f36a;width:auto;margin:0}
    .voiceover-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .voiceover-label{display:grid;gap:6px;color:#aeb7ad;font-size:10px}
    .voiceover-label input[type=file]{width:100%;color:#b9c1bd;font:10px system-ui}
    .voiceover-buttons{display:flex;gap:7px;flex-wrap:wrap}
    .voiceover-status{font-size:10px;line-height:1.5;color:#a6b09e}
    .voiceover-hint{font-size:9px;line-height:1.5;color:#818b83}
    .voiceover-panel audio{width:100%;height:34px}
    .voiceover-slider{display:grid;grid-template-columns:1fr auto;gap:6px 10px;align-items:center;color:#aeb7ad;font-size:10px}
    .voiceover-slider input{grid-column:1/-1;width:100%;accent-color:#c9f36a}
    @media(max-width:640px){.voiceover-grid{grid-template-columns:1fr}}
  `;
  document.head.appendChild(style);

  panel.classList.add('voiceover-panel');
  panel.innerHTML = `
    <label class="voice-row"><input id="fAudio" type="checkbox" checked><span>Add the original instrumental soundtrack</span></label>
    <div class="voiceover-grid">
      <label class="voiceover-label">Upload a voiceover file
        <input id="voiceoverFile" type="file" accept="audio/*">
      </label>
      <div class="voiceover-label">Record directly in this browser
        <div class="voiceover-buttons">
          <button id="voiceoverStart" class="btn small" type="button">Record</button>
          <button id="voiceoverMark" class="btn small" type="button" disabled>Mark next beat</button>
          <button id="voiceoverStop" class="btn small ghost" type="button" disabled>Stop</button>
        </div>
      </div>
    </div>
    <div class="voiceover-slider"><label for="voiceoverMusicLevel">Music volume under narration</label><output id="voiceoverMusicValue">18%</output><input id="voiceoverMusicLevel" type="range" min="0" max="60" value="18"></div>
    <div class="voiceover-slider"><label for="voiceoverSpeechLevel">Voiceover volume</label><output id="voiceoverSpeechValue">100%</output><input id="voiceoverSpeechLevel" type="range" min="40" max="130" value="100"></div>
    <audio id="voiceoverPreview" controls hidden></audio>
    <div id="voiceoverStatus" class="voiceover-status" role="status" aria-live="polite">No narration selected. Upload or record the spoken version of the on-screen script.</div>
    <div class="voiceover-hint">For closer scene sync, read one script line at a time and tap “Mark next beat” as you begin each next line. Uploaded audio uses line-length timing. Audio stays in this browser and is not saved with drafts.</div>
  `;

  const fileInput = document.getElementById('voiceoverFile');
  const startButton = document.getElementById('voiceoverStart');
  const markButton = document.getElementById('voiceoverMark');
  const stopButton = document.getElementById('voiceoverStop');
  const preview = document.getElementById('voiceoverPreview');
  const status = document.getElementById('voiceoverStatus');
  const musicLevel = document.getElementById('voiceoverMusicLevel');
  const musicValue = document.getElementById('voiceoverMusicValue');
  const speechLevel = document.getElementById('voiceoverSpeechLevel');
  const speechValue = document.getElementById('voiceoverSpeechValue');

  let voiceoverBuffer = null;
  let voiceoverBlob = null;
  let voiceoverUrl = null;
  let voiceoverCues = null;
  let micRecorder = null;
  let micStream = null;
  let cueTimes = [];
  let recordingStartedAt = 0;

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const formatTime = (seconds) => {
    const safe = Math.max(0, Math.floor(seconds || 0));
    return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
  };

  musicLevel.addEventListener('input', () => { musicValue.value = `${musicLevel.value}%`; });
  speechLevel.addEventListener('input', () => { speechValue.value = `${speechLevel.value}%`; });

  async function setVoiceover(blob, label, cues = null) {
    voiceoverBlob = blob;
    voiceoverBuffer = null;
    voiceoverCues = cues && cues.length > 1 ? cues : null;
    if (voiceoverUrl) URL.revokeObjectURL(voiceoverUrl);
    voiceoverUrl = URL.createObjectURL(blob);
    preview.src = voiceoverUrl;
    preview.hidden = false;
    status.textContent = `Loading ${label}…`;

    if (!AudioContextClass) {
      status.textContent = 'This browser cannot decode voiceover audio for export. Try a current version of Chrome, Edge, or Safari.';
      return;
    }

    let decoder;
    try {
      decoder = new AudioContextClass();
      const bytes = await blob.arrayBuffer();
      voiceoverBuffer = await decoder.decodeAudioData(bytes.slice(0));
      const duration = voiceoverBuffer.duration;
      const cueCount = voiceoverCues ? voiceoverCues.length : 0;
      status.textContent = `${label} ready · ${formatTime(duration)}${cueCount ? ` · ${cueCount} scene timing marks` : ' · scene timing estimated from line lengths'}.`;
      if (duration > 60) status.textContent += ' The export is limited to 60 seconds; trim this narration before rendering.';
    } catch (error) {
      voiceoverBuffer = null;
      status.textContent = 'The browser could not decode this file. Try MP3, WAV, M4A, or a browser-recorded WebM file.';
      console.error('Voiceover decode failed:', error);
    } finally {
      if (decoder && decoder.state !== 'closed') decoder.close().catch(() => {});
    }
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    voiceoverCues = null;
    await setVoiceover(file, file.name || 'Uploaded voiceover');
  });

  startButton.addEventListener('click', async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      status.textContent = 'Microphone recording is not supported here. Open the app over HTTPS in a current browser, or upload an audio file.';
      return;
    }
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const choices = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const mimeType = choices.find((type) => MediaRecorder.isTypeSupported(type));
      micRecorder = new MediaRecorder(micStream, mimeType ? { mimeType } : undefined);
      const pieces = [];
      cueTimes = [0];
      recordingStartedAt = performance.now();
      micRecorder.ondataavailable = (event) => { if (event.data && event.data.size) pieces.push(event.data); };
      micRecorder.onstop = async () => {
        const blob = new Blob(pieces, { type: micRecorder.mimeType || 'audio/webm' });
        const recordedCues = [...cueTimes];
        micStream?.getTracks().forEach((track) => track.stop());
        micStream = null;
        micRecorder = null;
        startButton.disabled = false;
        markButton.disabled = true;
        stopButton.disabled = true;
        fileInput.disabled = false;
        if (blob.size) await setVoiceover(blob, 'Microphone recording', recordedCues);
        else status.textContent = 'No microphone audio was captured. Try recording again or upload a file.';
      };
      micRecorder.start();
      startButton.disabled = true;
      markButton.disabled = false;
      stopButton.disabled = false;
      fileInput.disabled = true;
      status.textContent = 'Recording. Read the script in order; tap “Mark next beat” when you start each new line.';
    } catch (error) {
      micStream?.getTracks().forEach((track) => track.stop());
      micStream = null;
      status.textContent = 'Microphone access was not granted. Allow microphone access or upload an audio file instead.';
    }
  });

  markButton.addEventListener('click', () => {
    if (!micRecorder || micRecorder.state !== 'recording') return;
    const elapsed = (performance.now() - recordingStartedAt) / 1000;
    if (elapsed > (cueTimes[cueTimes.length - 1] || 0) + 0.08) cueTimes.push(elapsed);
    status.textContent = `Marked scene beat ${cueTimes.length} at ${formatTime(elapsed)}. Keep reading the next script line.`;
  });

  stopButton.addEventListener('click', () => {
    if (micRecorder && micRecorder.state === 'recording') micRecorder.stop();
  });

  document.querySelector('#view-create .panel-note:not(.audio-choice)').textContent = 'Upload or record spoken narration for the on-screen script. The exported WebM mixes your voice with optional quiet instrumental music; no audio is sent to a server.';
  document.querySelector('#view-create .footnote').textContent = 'Voiceover audio is kept in memory and is not saved with drafts. Recording requires microphone permission. For tighter scene timing, mark each new script line while recording.';

  function lineStartTimes(lines, duration, cues) {
    if (!lines.length) return [];
    const starts = new Array(lines.length).fill(0);
    const weights = lines.map((line) => Math.max(1, line.replace(/\s/g, '').length));
    if (cues && cues.length > 1) {
      const count = Math.min(lines.length, cues.length);
      for (let i = 0; i < count; i++) starts[i] = Math.max(i ? starts[i - 1] : 0, Math.min(duration, cues[i]));
      if (count < lines.length) {
        const remainingWeight = weights.slice(count - 1).reduce((sum, value) => sum + value, 0);
        let cursor = starts[count - 1];
        for (let i = count; i < lines.length; i++) {
          cursor += (duration - starts[count - 1]) * weights[i - 1] / Math.max(1, remainingWeight);
          starts[i] = cursor;
        }
      }
      return starts;
    }
    const totalWeight = weights.reduce((sum, value) => sum + value, 0);
    let cursor = 0;
    for (let i = 0; i < lines.length; i++) {
      starts[i] = cursor;
      cursor += duration * weights[i] / totalWeight;
    }
    return starts;
  }

  renderVideo = async function () {
    const d = formData();
    if (!d.script) { toast('Draft a script before rendering'); return; }
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast('This browser does not support local WebM recording'); return; }
    if (voiceoverBlob && !voiceoverBuffer) { toast('The selected voiceover is not ready for export. Choose a supported audio file.'); return; }
    if (voiceoverBuffer && voiceoverBuffer.duration > 60) { toast('Voiceovers must be 60 seconds or shorter for this short-form export.'); return; }

    const withVoice = Boolean(voiceoverBuffer);
    const withMusic = document.getElementById('fAudio').checked;
    if ((withVoice || withMusic) && !AudioContextClass) { toast('This browser cannot mix audio into the export'); return; }

    const [w, h] = d.format === 'square' ? [720, 720] : d.format === 'landscape' ? [1280, 720] : [720, 1280];
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const lines = d.script.split(/\n+/).map((line) => line.trim()).filter(Boolean);
    if (!lines.length) { toast('Add at least one line of script'); return; }
    const selectedDuration = Number(d.duration) || 12;
    const duration = Math.max(selectedDuration, withVoice ? voiceoverBuffer.duration + 0.25 : selectedDuration);
    const fps = 30;
    const stream = canvas.captureStream(fps);
    let audioContext = null;
    let voiceSource = null;

    try {
      if (withVoice || withMusic) {
        audioContext = new AudioContextClass();
        if (audioContext.state === 'suspended') await audioContext.resume();
        const destination = audioContext.createMediaStreamDestination();
        const master = audioContext.createGain();
        master.gain.value = 0.88;
        master.connect(destination);
        stream.addTrack(destination.stream.getAudioTracks()[0]);
        const startAt = audioContext.currentTime + 0.12;

        if (withVoice) {
          voiceSource = audioContext.createBufferSource();
          voiceSource.buffer = voiceoverBuffer;
          const voiceGain = audioContext.createGain();
          voiceGain.gain.value = Number(speechLevel.value) / 100;
          voiceSource.connect(voiceGain).connect(master);
          voiceSource.start(startAt);
        }

        if (withMusic) {
          const musicBus = audioContext.createGain();
          musicBus.gain.value = withVoice ? Number(musicLevel.value) / 100 : 1;
          musicBus.connect(master);
          const palettes = [
            [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.00, 698.46],
            [493.88, 587.33, 739.99, 587.33, 554.37, 659.25, 830.61, 659.25],
            [587.33, 698.46, 880.00, 698.46, 523.25, 659.25, 783.99, 659.25],
            [440.00, 554.37, 659.25, 554.37, 493.88, 587.33, 739.99, 587.33]
          ];
          const seed = [...(d.topic || d.title)].reduce((sum, char) => sum + char.charCodeAt(0), 0);
          const notes = palettes[seed % palettes.length];
          for (let i = 0, offset = 0; offset < duration; i++, offset += 0.72) {
            const oscillator = audioContext.createOscillator();
            const envelope = audioContext.createGain();
            const at = startAt + offset;
            oscillator.type = 'sine';
            oscillator.frequency.value = notes[i % notes.length];
            envelope.gain.setValueAtTime(0.0001, at);
            envelope.gain.exponentialRampToValueAtTime(0.22, at + 0.035);
            envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.58);
            oscillator.connect(envelope).connect(musicBus);
            oscillator.start(at);
            oscillator.stop(at + 0.6);
          }
        }
      }
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      if (audioContext) audioContext.close().catch(() => {});
      toast('Audio could not be prepared. Try another audio file or browser.');
      console.error('Voiceover mixing setup failed:', error);
      return;
    }

    const mimeTypes = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type));
    let recorder;
    try { recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {}); }
    catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      if (audioContext) audioContext.close().catch(() => {});
      toast('This browser could not start the video recorder. Try a current version of Chrome.');
      return;
    }

    const chunks = [];
    const themes = [
      ['#1b2118', '#101512', '#262d1c', '#c9f36a'],
      ['#12202a', '#101317', '#1a2d35', '#85c8ff'],
      ['#211a2d', '#111017', '#30233d', '#b8a2ff'],
      ['#291b19', '#141211', '#38211e', '#fa766b']
    ];
    const theme = themes[[...(d.topic || d.title)].reduce((sum, char) => sum + char.charCodeAt(0), 0) % themes.length];
    const starts = lineStartTimes(lines, duration, voiceoverCues);

    recorder.ondataavailable = (event) => { if (event.data && event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = (d.title || 'trendpilot-video').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.webm';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      stream.getTracks().forEach((track) => track.stop());
      if (audioContext) audioContext.close().catch(() => {});
      exports++;
      localStorage.setItem('tp_exports', String(exports));
      updateStats();
      toast(withVoice ? 'Video with spoken voiceover downloaded' : (withMusic ? 'Video with instrumental soundtrack downloaded' : 'Silent video downloaded'));
    };

    recorder.start();
    const started = performance.now();
    const total = duration * 1000;
    const title = (d.topic || d.title).toUpperCase().slice(0, 44);

    function frame(now) {
      const elapsed = Math.min((now - started) / 1000, duration);
      const progress = Math.min(elapsed / duration, 1);
      let index = 0;
      for (let i = 1; i < starts.length; i++) if (elapsed >= starts[i]) index = i; else break;
      const localProgress = Math.min(1, Math.max(0, (elapsed - starts[index]) / Math.max(0.3, (index + 1 < starts.length ? starts[index + 1] : duration) - starts[index])));
      const gradient = ctx.createLinearGradient(0, 0, w, h);
      gradient.addColorStop(0, theme[0]); gradient.addColorStop(0.55, theme[1]); gradient.addColorStop(1, theme[2]);
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
      const pulse = Math.sin(progress * 15) * 10;
      ctx.fillStyle = theme[3] + '22'; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.22, Math.min(w, h) * (0.19 + pulse / 150), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = theme[3]; ctx.font = `600 ${Math.round(w * 0.028)}px monospace`; ctx.textAlign = 'center';
      ctx.fillText(title, w / 2, h * 0.11);
      ctx.fillStyle = theme[3] + '33'; ctx.fillRect(w * 0.12, h * 0.19, w * 0.76, 4);
      ctx.globalAlpha = Math.min(1, localProgress * 5, (1 - localProgress) * 5 + 0.1);
      ctx.fillStyle = '#f4f5f0';
      const fontSize = Math.round(Math.min(w * 0.079, h * 0.052));
      ctx.font = `800 ${fontSize}px Arial`;
      const wrapped = wrapText(ctx, lines[index] || '', w * 0.78);
      const lineHeight = fontSize * 1.2;
      const y = h * 0.47 - (wrapped.length * lineHeight) / 2 + lineHeight / 2;
      wrapped.slice(0, 5).forEach((line, j) => ctx.fillText(line, w / 2, y + j * lineHeight));
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#aab49c'; ctx.font = `500 ${Math.round(w * 0.022)}px monospace`; ctx.fillText(d.title.toUpperCase().slice(0, 44), w / 2, h * 0.84);
      ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(w * 0.12, h * 0.91, w * 0.76, 5);
      ctx.fillStyle = theme[3]; ctx.fillRect(w * 0.12, h * 0.91, w * 0.76 * progress, 5);
      if (progress < 1) requestAnimationFrame(frame);
      else setTimeout(() => recorder.stop(), 220);
    }

    requestAnimationFrame(frame);
    const extra = withVoice && voiceoverBuffer.duration > selectedDuration ? ` · extended to ${formatTime(duration)}` : '';
    toast(`${withVoice ? 'Rendering voiceover' : (withMusic ? 'Rendering soundtrack' : 'Rendering silent video')}${extra} — keep this tab open`);
  };
})();
