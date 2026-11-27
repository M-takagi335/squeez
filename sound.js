"use strict";

function makeSound(readSettings) {
  let audio, master, noise, lastGrain = -Infinity;
  const voices = new Set();

  function unlock() {
    const settings = readSettings();
    if (settings.muted || settings.sound === 'none' || !settings.volume) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audio) {
      audio = new Audio();
      noise = audio.createBuffer(1,audio.sampleRate,audio.sampleRate);
      const data = noise.getChannelData(0);
      let low = 0;
      for (let i=0; i<data.length; i++) {
        const white = Math.random()*2-1;
        low = white*.23 + low*.77;
        data[i] = white*.34 + low*.66;
      }
      master = audio.createGain();
      const compressor = audio.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.ratio.value = 7;
      master.connect(compressor).connect(audio.destination);
      update();
    }
    if (audio.state !== 'running') audio.resume().catch(() => {});
  }

  function update() {
    if (!audio) return;
    const settings = readSettings();
    master.gain.setTargetAtTime(settings.muted || settings.sound === 'none' ? 0 : .72*settings.volume/100,audio.currentTime,.013);
  }

  function play(kind, intensity, pan = 0) {
    if (!audio || audio.state === 'closed' || document.hidden || voices.size >= 6) return;
    const settings = readSettings();
    const preset = SOUNDS[settings.sound];
    if (settings.muted || !settings.volume || settings.sound === 'none') return;
    const begin = audio.currentTime;
    if (kind === 'hold' || kind === 'drag') {
      if (begin - lastGrain < (kind === 'drag' ? .10 : .26)) return;
      lastGrain = begin;
    }
    const variation = .92 + Math.random() * .16;
    const pitch = settings.pitch/100 * variation * (kind === 'release' ? 1.17 : .95 + intensity*.11);
    const duration = preset.duration * variation * (kind === 'hold' ? .68 : kind === 'release' ? .78 : 1);
    const amplitude = (kind === 'press' ? .29 : kind === 'release' ? .16 : .13) * clamp(intensity,.22,1);
    const output = audio.createGain();
    const tone = audio.createOscillator();
    const air = audio.createBufferSource();
    const toneGain = audio.createGain(), airGain = audio.createGain();
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = preset.cut * pitch;
    filter.Q.value = .56;
    air.buffer = noise;
    airGain.gain.value = preset.noise;
    toneGain.gain.value = preset.tone;
    tone.type = 'sine';
    tone.frequency.setValueAtTime(preset.from*pitch,begin);
    tone.frequency.exponentialRampToValueAtTime(preset.to*pitch,begin+duration*.86);
    tone.connect(toneGain).connect(output);
    air.connect(filter).connect(airGain).connect(output);
    let stereo;
    if (audio.createStereoPanner) {
      stereo = audio.createStereoPanner();
      stereo.pan.value = clamp(pan*.42,-.5,.5);
      output.connect(stereo).connect(master);
    } else output.connect(master);
    const end = begin + duration;
    output.gain.setValueAtTime(0,begin);
    for (let i=0; i<preset.pulses; i++) {
      const segment = duration/preset.pulses;
      output.gain.linearRampToValueAtTime(amplitude*(1-i/preset.pulses*.6),begin+segment*(i+.19));
      output.gain.exponentialRampToValueAtTime(.0001,begin+segment*(i+.95));
    }
    output.gain.linearRampToValueAtTime(0,end);
    const voice = {tone,air,output,stereo};
    voices.add(voice);
    tone.onended = () => {
      voices.delete(voice);
      tone.disconnect(); air.disconnect(); output.disconnect();
      stereo?.disconnect();
    };
    tone.start(begin); tone.stop(end+.02);
    air.start(begin,Math.random()*.45); air.stop(end+.02);
  }

  function stop() {
    if (!audio) return;
    for (const {tone,air,output} of voices) {
      output.gain.cancelScheduledValues(audio.currentTime);
      output.gain.setValueAtTime(0,audio.currentTime);
      tone.stop(); air.stop();
    }
    lastGrain = -Infinity;
  }
  return {unlock, update, play, stop};
}
