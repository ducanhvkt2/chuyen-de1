const AudioEngine = {
      ctx: null,
      masterGain: null,
      analyser: null,
      freqData: null,

      ensureContext() {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return null;
          this.ctx = new AudioCtx();

          // Bộ phân tích phổ tần số thời gian thực (FFT 256 điểm -> 128 dải tần)
          this.analyser = this.ctx.createAnalyser();
          this.analyser.fftSize = 256;
          this.analyser.smoothingTimeConstant = 0.78;
          this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = 0.36;

          // Định tuyến: Nguồn âm -> MasterGain -> AnalyserNode -> Loa
          this.masterGain.connect(this.analyser);
          this.analyser.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return this.ctx;
      },

      // Chia phổ FFT thành 6 dải tần (từ trầm đến bổng) để trực quan hóa
      getSpectrumBands() {
        if (!this.analyser || !this.freqData) {
          return { bands: [0, 0, 0, 0, 0, 0], isActive: false };
        }
        this.analyser.getByteFrequencyData(this.freqData);

        // Gom nhóm bin tần số theo thang logarit (trầm -> trung -> cao)
        const binRanges = [
          [0, 1],    // Dải 1: Âm trầm (Trống cái, Đàn nguyệt)
          [2, 3],    // Dải 2: Trung trầm (Đàn bầu, Đàn nhị)
          [4, 6],    // Dải 3: Trung âm (Sáo trúc, Đàn tranh)
          [7, 10],   // Dải 4: Trung cao (Đàn T'rưng)
          [11, 16],  // Dải 5: Họa âm bậc cao
          [17, 26],  // Dải 6: Âm kim loại & tiếng hơi (Cồng chiêng, Sáo)
        ];

        let totalEnergy = 0;
        const bands = binRanges.map(([start, end]) => {
          let sum = 0;
          const count = end - start + 1;
          for (let i = start; i <= end; i++) {
            sum += this.freqData[i] || 0;
          }
          const avg = sum / count;
          totalEnergy += avg;
          return avg / 255; // Chuẩn hóa về [0, 1]
        });

        return {
          bands,
          isActive: totalEnergy > 4,
        };
      },

      playNote(instrument, noteObj, techOpts = {}) {
        const ctx = this.ensureContext();
        if (!ctx || !this.masterGain) {
          showToast('Trình duyệt không hỗ trợ Web Audio API.');
          return;
        }

        const now = ctx.currentTime;
        const baseFreq = noteObj.freq || 220;
        const bendCents = techOpts.bendCents || 0;
        const useVibrato = Boolean(techOpts.vibrato);
        const isHarmonic = Boolean(techOpts.harmonic);
        const type = instrument.synthType;

        const outGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        if (type === 'monochord') {
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          osc1.type = isHarmonic ? 'sine' : 'sawtooth';
          osc2.type = 'triangle';

          const startFreq = isHarmonic ? baseFreq * 2 : baseFreq;
          osc1.frequency.setValueAtTime(startFreq, now);
          osc2.frequency.setValueAtTime(startFreq, now);

          if (bendCents !== 0 && !isHarmonic) {
            const targetFreq = startFreq * Math.pow(2, bendCents / 1200);
            osc1.frequency.exponentialRampToValueAtTime(targetFreq, now + 0.24);
            osc2.frequency.exponentialRampToValueAtTime(targetFreq, now + 0.24);
            osc1.frequency.exponentialRampToValueAtTime(startFreq, now + 0.65);
            osc2.frequency.exponentialRampToValueAtTime(startFreq, now + 0.65);
          }

          if (useVibrato) {
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            lfo.frequency.setValueAtTime(5.2, now);
            lfoGain.gain.setValueAtTime(startFreq * 0.018, now);
            lfo.connect(lfoGain);
            lfoGain.connect(osc1.frequency);
            lfo.start(now + 0.12);
            lfo.stop(now + 1.15);
          }

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1450, now);
          filter.frequency.exponentialRampToValueAtTime(460, now + 1.1);
          filter.Q.setValueAtTime(2.6, now);

          outGain.gain.setValueAtTime(0.001, now);
          outGain.gain.linearRampToValueAtTime(0.75, now + 0.03);
          outGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

          osc1.connect(filter);
          osc2.connect(filter);
          filter.connect(outGain);
          outGain.connect(this.masterGain);

          osc1.start(now);
          osc2.start(now);
          osc1.stop(now + 1.22);
          osc2.stop(now + 1.22);
        } else if (type === 'zither' || type === 'lute') {
          const osc = ctx.createOscillator();
          const overtone = ctx.createOscillator();
          const overtoneGain = ctx.createGain();

          osc.type = type === 'zither' ? 'triangle' : 'sawtooth';
          overtone.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq, now);
          overtone.frequency.setValueAtTime(baseFreq * 2, now);

          if (bendCents !== 0) {
            const bent = baseFreq * Math.pow(2, bendCents / 1200);
            osc.frequency.exponentialRampToValueAtTime(bent, now + 0.18);
            osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.55);
          }

          if (useVibrato) {
            const vib = ctx.createOscillator();
            const vibGain = ctx.createGain();
            vib.frequency.setValueAtTime(6.0, now);
            vibGain.gain.setValueAtTime(baseFreq * 0.012, now);
            vib.connect(vibGain);
            vibGain.connect(osc.frequency);
            vib.start(now + 0.14);
            vib.stop(now + 0.95);
          }

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(type === 'zither' ? 2800 : 1750, now);
          filter.frequency.exponentialRampToValueAtTime(520, now + 0.95);

          overtoneGain.gain.setValueAtTime(type === 'zither' ? 0.25 : 0.14, now);
          overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

          outGain.gain.setValueAtTime(0.001, now);
          outGain.gain.linearRampToValueAtTime(0.7, now + 0.012);
          outGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);

          osc.connect(filter);
          overtone.connect(overtoneGain);
          overtoneGain.connect(filter);
          filter.connect(outGain);
          outGain.connect(this.masterGain);

          osc.start(now);
          overtone.start(now);
          osc.stop(now + 1.02);
          overtone.stop(now + 1.02);
        } else if (type === 'bamboo') {
          const osc = ctx.createOscillator();
          const woodClick = ctx.createOscillator();
          const clickGain = ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq, now);
          osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.015, now + 0.05);
          osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.35);

          woodClick.type = 'triangle';
          woodClick.frequency.setValueAtTime(baseFreq * 3.5, now);
          clickGain.gain.setValueAtTime(0.3, now);
          clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(baseFreq * 1.4, now);
          filter.Q.setValueAtTime(3.2, now);

          outGain.gain.setValueAtTime(0.001, now);
          outGain.gain.linearRampToValueAtTime(0.8, now + 0.008);
          outGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

          osc.connect(filter);
          woodClick.connect(clickGain);
          clickGain.connect(filter);
          filter.connect(outGain);
          outGain.connect(this.masterGain);

          osc.start(now);
          woodClick.start(now);
          osc.stop(now + 0.48);
          woodClick.stop(now + 0.05);
        } else if (type === 'flute') {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq, now);

          if (bendCents !== 0) {
            osc.frequency.linearRampToValueAtTime(baseFreq * Math.pow(2, bendCents / 1200), now + 0.16);
            osc.frequency.linearRampToValueAtTime(baseFreq, now + 0.45);
          }

          if (useVibrato) {
            const vib = ctx.createOscillator();
            const vibGain = ctx.createGain();
            vib.frequency.setValueAtTime(5.0, now);
            vibGain.gain.setValueAtTime(baseFreq * 0.015, now);
            vib.connect(vibGain);
            vibGain.connect(osc.frequency);
            vib.start(now + 0.15);
            vib.stop(now + 0.85);
          }

          const bufferSize = Math.floor(ctx.sampleRate * 0.7);
          const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
          const data = noiseBuffer.getChannelData(0);
          for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * 0.25;
          }
          const noise = ctx.createBufferSource();
          noise.buffer = noiseBuffer;

          const breathFilter = ctx.createBiquadFilter();
          breathFilter.type = 'bandpass';
          breathFilter.frequency.setValueAtTime(baseFreq * 2.2, now);
          breathFilter.Q.setValueAtTime(2.0, now);

          const breathGain = ctx.createGain();
          breathGain.gain.setValueAtTime(0.14, now);
          breathGain.gain.exponentialRampToValueAtTime(0.005, now + 0.65);

          outGain.gain.setValueAtTime(0.001, now);
          outGain.gain.linearRampToValueAtTime(0.65, now + 0.05);
          outGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

          osc.connect(outGain);
          noise.connect(breathFilter);
          breathFilter.connect(breathGain);
          breathGain.connect(outGain);
          outGain.connect(this.masterGain);

          osc.start(now);
          noise.start(now);
          osc.stop(now + 0.88);
          noise.stop(now + 0.7);
        } else if (type === 'drum') {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq * 1.9, now);
          osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.28);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(520, now);
          filter.frequency.exponentialRampToValueAtTime(140, now + 0.65);

          outGain.gain.setValueAtTime(0.001, now);
          outGain.gain.linearRampToValueAtTime(0.95, now + 0.01);
          outGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

          osc.connect(filter);
          filter.connect(outGain);
          outGain.connect(this.masterGain);

          osc.start(now);
          osc.stop(now + 0.72);
        } else if (type === 'gong') {
          const carrier = ctx.createOscillator();
          const mod = ctx.createOscillator();
          const modGain = ctx.createGain();

          carrier.type = 'sine';
          carrier.frequency.setValueAtTime(baseFreq, now);

          mod.type = 'triangle';
          mod.frequency.setValueAtTime(baseFreq * 1.414, now);
          modGain.gain.setValueAtTime(baseFreq * 1.6, now);
          modGain.gain.exponentialRampToValueAtTime(baseFreq * 0.12, now + 1.5);

          outGain.gain.setValueAtTime(0.001, now);
          outGain.gain.linearRampToValueAtTime(0.75, now + 0.015);
          outGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

          mod.connect(modGain);
          modGain.connect(carrier.frequency);
          carrier.connect(outGain);
          outGain.connect(this.masterGain);

          carrier.start(now);
          mod.start(now);
          carrier.stop(now + 1.85);
          mod.stop(now + 1.85);
        } else {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(baseFreq, now);

          if (bendCents !== 0) {
            osc.frequency.exponentialRampToValueAtTime(baseFreq * Math.pow(2, bendCents / 1200), now + 0.22);
            osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.65);
          }

          const vib = ctx.createOscillator();
          const vibGain = ctx.createGain();
          vib.frequency.setValueAtTime(5.6, now);
          vibGain.gain.setValueAtTime(baseFreq * (useVibrato ? 0.022 : 0.01), now);
          vib.connect(vibGain);
          vibGain.connect(osc.frequency);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(950, now);
          filter.Q.setValueAtTime(1.8, now);

          outGain.gain.setValueAtTime(0.001, now);
          outGain.gain.linearRampToValueAtTime(0.55, now + 0.08);
          outGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

          osc.connect(filter);
          filter.connect(outGain);
          outGain.connect(this.masterGain);

          osc.start(now);
          vib.start(now + 0.1);
          osc.stop(now + 1.18);
          vib.stop(now + 1.18);
        }

        updateAudioHud(instrument.name, noteObj.label, baseFreq, instrument.scaleLabel);
        if (typeof trigger3DPulse === 'function') trigger3DPulse();
      },
    };
