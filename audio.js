'use strict';

(function attachMobileAudio(global) {
  let ctx = null;

  function getContext() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlockAudio() {
    const audio = getContext();
    if (!audio) return;
    if (audio.state === 'suspended') {
      audio.resume().catch(() => {});
    }
  }

  function playTone(freq, startOffsetSec, durationSec, gainPeak, type = 'sine') {
    const audio = getContext();
    if (!audio) return;

    const now = audio.currentTime + startOffsetSec;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, gainPeak), now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(audio.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  function playIncrement(volume = 0.6) {
    const v = Math.max(0, Math.min(1, volume)) * 0.22;
    if (v <= 0) return;
    playTone(587.33, 0, 0.11, v, 'sine');
    playTone(1174.66, 0, 0.06, v * 0.25, 'triangle');
  }

  function playMistake(volume = 0.6) {
    const v = Math.max(0, Math.min(1, volume)) * 0.18;
    if (v <= 0) return;
    playTone(261.63, 0, 0.09, v, 'triangle');
    playTone(196.0, 0.075, 0.14, v * 0.9, 'sine');
  }

  function playGoal(volume = 0.6) {
    const v = Math.max(0, Math.min(1, volume)) * 0.22;
    if (v <= 0) return;
    playTone(523.25, 0, 0.18, v, 'sine');
    playTone(659.25, 0.07, 0.2, v, 'sine');
    playTone(783.99, 0.14, 0.24, v, 'sine');
    playTone(1046.5, 0.22, 0.36, v * 0.9, 'sine');
  }

  function vibrate(pattern) {
    try {
      if (global.navigator && typeof global.navigator.vibrate === 'function') {
        global.navigator.vibrate(pattern);
      }
    } catch (_err) {
      // Ignore unsupported environments
    }
  }

  global.PracticeAudio = {
    unlockAudio,
    playIncrement,
    playMistake,
    playGoal,
    vibrate,
  };
})(window);
