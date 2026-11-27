"use strict";

function makeSound(readSettings) {
  let audio, master, noise, lastGrain = -Infinity;
  const voices = new Set();
  const samples = new Map();
  let generation = 0;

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
    const preset = SOUNDS[settings.sound];
    if (preset.sample) return loadSamples(preset.sample);
  }

  function loadSamples(name) {
    if (!samples.has(name)) {
      const decoded = Promise.all(['press','release'].map(async kind => {
        const bytes = Uint8Array.from(atob(SOUND_SAMPLES[name][kind]), char => char.charCodeAt(0));
        const buffer = await audio.decodeAudioData(bytes.buffer);
        let peak = 0;
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          for (const value of buffer.getChannelData(channel)) peak = Math.max(peak,Math.abs(value));
        }
        return {buffer, gain:Math.min(2,.54/Math.max(.01,peak))};
      })).then(([press,release]) => ({press,release}), () => null);
      samples.set(name,decoded);
    }
    return samples.get(name);
  }

  function connect(output, pan) {
    if (!audio.createStereoPanner) {
      output.connect(master);
      return;
    }
    const stereo = audio.createStereoPanner();
    stereo.pan.value = clamp(pan*.42,-.5,.5);
    output.connect(stereo).connect(master);
    return stereo;
  }

  function track(sources, output, stereo) {
    const voice = {sources,output};
    voices.add(voice);
    sources[0].onended = () => {
      voices.delete(voice);
      for (const source of sources) source.disconnect();
      output.disconnect();
      stereo?.disconnect();
    };
  }

  async function playSample(name, selection, kind, pitch, amplitude, pan) {
    const version = generation;
    const requestedAt = performance.now();
    const pair = await loadSamples(name);
    const settings = readSettings();
    if (!pair || generation !== version || performance.now()-requestedAt > 240 || document.hidden ||
      settings.muted || !settings.volume || settings.sound !== selection || voices.size >= 6) return;
    const clip = kind === 'release' ? pair.release : pair.press;
    const source = audio.createBufferSource();
    const output = audio.createGain();
    source.buffer = clip.buffer;
    source.playbackRate.value = pitch;
    source.connect(output);
    const stereo = connect(output,pan);
    const start = audio.currentTime;
    const length = clip.buffer.duration / pitch;
    const duration = kind === 'hold' || kind === 'drag' ? Math.min(length,.12) : length;
    const gain = clip.gain * amplitude * 2.15;
    output.gain.setValueAtTime(0,start);
    output.gain.linearRampToValueAtTime(gain,start+Math.min(.008,duration*.22));
    output.gain.setValueAtTime(gain,start+duration*.77);
    output.gain.linearRampToValueAtTime(0,start+duration);
    track([source],output,stereo);
    source.start(start);
    source.stop(start+duration);
  }

  function update() {
    if (!audio) return;
    const settings = readSettings();
    master.gain.setTargetAtTime(settings.muted || settings.sound === 'none' ? 0 : .90*settings.volume/100,audio.currentTime,.013);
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
    const amplitude = (kind === 'press' ? .29 : kind === 'release' ? .16 : .13) * clamp(intensity,.22,1);
    if (preset.sample) return playSample(preset.sample,settings.sound,kind,pitch,amplitude,pan);
    const duration = preset.duration * variation * (kind === 'hold' ? .68 : kind === 'release' ? .78 : 1);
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
    const stereo = connect(output,pan);
    const end = begin + duration;
    output.gain.setValueAtTime(0,begin);
    for (let i=0; i<preset.pulses; i++) {
      const segment = duration/preset.pulses;
      output.gain.linearRampToValueAtTime(amplitude*(1-i/preset.pulses*.6),begin+segment*(i+.19));
      output.gain.exponentialRampToValueAtTime(.0001,begin+segment*(i+.95));
    }
    output.gain.linearRampToValueAtTime(0,end);
    track([tone,air],output,stereo);
    tone.start(begin); tone.stop(end+.02);
    air.start(begin,Math.random()*.45); air.stop(end+.02);
  }

  function stop() {
    if (!audio) return;
    generation++;
    for (const {sources,output} of voices) {
      output.gain.cancelScheduledValues(audio.currentTime);
      output.gain.setValueAtTime(0,audio.currentTime);
      for (const source of sources) source.stop();
    }
    lastGrain = -Infinity;
  }
  return {unlock, update, play, stop};
}
