import React, { useEffect, useRef } from 'react';
import {
  Activity,
  Cpu,
  Gauge,
  Power,
  Radio,
  Volume2,
  Waves,
} from 'lucide-react';
import { formatHoleLabel } from '../../engine/breadboard';
import { formatCurrent, formatFrequency } from '../../engine/colorCode';
import { DmmMode, WaveformType } from '../../engine/types';
import { useLabStore } from '../../store/labStore';

const DMM_MODES: DmmMode[] = ['OFF', 'DCV', 'ACV', 'DCA', 'OHM', 'DIODE', 'CONT', 'CAP', 'IND'];
const WAVEFORMS: WaveformType[] = ['sine', 'square', 'triangle', 'ramp'];

export const InstrumentsPanel: React.FC = () => {
  const {
    psu,
    fg,
    dmm,
    scope,
    myrio,
    simulation,
    activeTool,
    setActiveTool,
    updatePsu,
    updateFg,
    updateDmm,
    updateScope,
    updateMyRio,
    components,
  } = useLabStore();

  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasMyRio = components.some((c) => c.type === 'myrio');

  // Render live Dual-Trace CRO / X-Y Lissajous waveform on Canvas
  useEffect(() => {
    const canvas = scopeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#071312';
    ctx.fillRect(0, 0, w, h);

    // 10x8 Phosphor Graticule
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 10; i++) {
      const x = (w / 10) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let j = 1; j < 8; j++) {
      const y = (h / 8) * j;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Center crosshairs
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.32)';
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (!scope.enabled) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.font = '11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CRO STANDBY — TURN ON TO SAMPLE', w / 2, h / 2 - 4);
      return;
    }

    const { ch1, ch2, ch1Vdc, ch2Vdc } = simulation.scope;
    const pxPerDivY = h / 8;

    const mapY = (val: number, vPerDiv: number, coupling: 'DC' | 'AC' | 'GND', dc: number) => {
      if (coupling === 'GND') return h / 2;
      const v = coupling === 'AC' ? val - dc : val;
      return h / 2 - (v / Math.max(0.05, vPerDiv)) * pxPerDivY;
    };

    if (scope.xyMode) {
      // X-Y Lissajous Mode (CH1 = X, CH2 = Y)
      const pxPerDivX = w / 10;
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < ch1.length; i++) {
        const vx = scope.ch1Coupling === 'AC' ? ch1[i] - ch1Vdc : ch1[i];
        const vy = scope.ch2Coupling === 'AC' ? ch2[i] - ch2Vdc : ch2[i];
        const x = w / 2 + (vx / Math.max(0.05, scope.ch1VoltsPerDiv)) * pxPerDivX;
        const y = h / 2 - (vy / Math.max(0.05, scope.ch2VoltsPerDiv)) * pxPerDivY;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
      // Dual-Trace Time Domain
      if (scope.ch1Probe && ch1.length > 1) {
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < ch1.length; i++) {
          const x = (i / (ch1.length - 1)) * w;
          const y = mapY(ch1[i], scope.ch1VoltsPerDiv, scope.ch1Coupling, ch1Vdc);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      if (scope.ch2Probe && ch2.length > 1) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < ch2.length; i++) {
          const x = (i / (ch2.length - 1)) * w;
          const y = mapY(ch2[i], scope.ch2VoltsPerDiv, scope.ch2Coupling, ch2Vdc);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }, [scope, simulation.scope]);

  return (
    <div className="space-y-3 p-3 text-xs">
      {/* 1. DIGITAL MULTIMETER (DMM) */}
      <section className="rounded-panel border border-bench-border bg-bench-panel p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-bench-ink">
            <Gauge className="h-3.5 w-3.5 text-bench-accent" />
            Digital Multimeter
          </div>
          <span className="font-mono text-[10px] uppercase text-bench-muted">
            {dmm.mode}
          </span>
        </div>

        {/* Backlit LCD Display */}
        <div className="rounded-sharp border border-bench-border bg-[#0b1514] px-3 py-2 text-right font-mono tabular-nums">
          <div className="text-[10px] text-teal-400/70">
            {dmm.redProbe ? `+:${formatHoleLabel(dmm.redProbe)}` : '+:Unplugged'} •{' '}
            {dmm.blackProbe ? `−:${formatHoleLabel(dmm.blackProbe)}` : '−:Unplugged'}
          </div>
          <div className="mt-0.5 text-xl font-semibold tracking-tight text-teal-300">
            {simulation.dmm.display}
          </div>
        </div>

        {simulation.dmm.warning && (
          <p className="mt-1.5 rounded-sharp bg-amber-500/10 px-2 py-1 text-[11px] text-bench-amber">
            {simulation.dmm.warning}
          </p>
        )}

        {/* Mode Rotary Selector Buttons */}
        <div className="mt-2 grid grid-cols-5 gap-1">
          {DMM_MODES.map((m) => (
            <button
              key={m}
              onClick={() => updateDmm({ mode: m })}
              className={`rounded-sharp border py-1 font-mono text-[10px] font-medium transition-colors ${
                dmm.mode === m
                  ? 'border-bench-accent bg-bench-accent text-white'
                  : 'border-bench-border bg-bench-surface text-bench-muted hover:text-bench-ink'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {/* Probe placement buttons */}
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <button
            onClick={() => setActiveTool(activeTool === 'probe_red' ? 'select' : 'probe_red')}
            className={`rounded-sharp border px-2 py-1 text-[11px] font-medium transition-colors ${
              activeTool === 'probe_red'
                ? 'border-red-500 bg-red-500 text-white'
                : 'border-red-500/40 bg-red-500/10 text-red-400 hover:bg-red-500/20'
            }`}
          >
            Place Red (+)
          </button>
          <button
            onClick={() => setActiveTool(activeTool === 'probe_black' ? 'select' : 'probe_black')}
            className={`rounded-sharp border px-2 py-1 text-[11px] font-medium transition-colors ${
              activeTool === 'probe_black'
                ? 'border-slate-500 bg-slate-600 text-white'
                : 'border-bench-border bg-bench-surface text-bench-ink hover:bg-bench-elevated'
            }`}
          >
            Place Black (−)
          </button>
        </div>
      </section>

      {/* 2. DUAL DC POWER SUPPLY & AC TRANSFORMER */}
      <section className="rounded-panel border border-bench-border bg-bench-panel p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-bench-ink">
            <Power className="h-3.5 w-3.5 text-bench-accent" />
            DC Power Supply & AC
          </div>
          <button
            onClick={() => updatePsu({ enabled: !psu.enabled })}
            className={`rounded-sharp px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
              psu.enabled
                ? 'bg-emerald-600 text-white'
                : 'bg-bench-elevated text-bench-muted'
            }`}
          >
            {psu.enabled ? 'OUT ON' : 'OUT OFF'}
          </button>
        </div>

        {/* Channel A */}
        <div className="space-y-2">
          <div>
            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
              <span className="text-bench-muted">Ch A (Vs / VBB)</span>
              <span className="font-semibold text-bench-ink">
                {psu.chAVoltage.toFixed(2)} V • {formatCurrent(simulation.psuACurrent)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              step={0.1}
              value={psu.chAVoltage}
              onChange={(e) => updatePsu({ chAVoltage: parseFloat(e.target.value) })}
              className="mt-1 w-full accent-teal-500"
            />
          </div>

          {/* Channel B */}
          <div>
            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
              <span className="text-bench-muted">Ch B (VCC / VDD)</span>
              <span className="font-semibold text-bench-ink">
                {psu.chBVoltage.toFixed(2)} V • {formatCurrent(simulation.psuBCurrent)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              step={0.1}
              value={psu.chBVoltage}
              onChange={(e) => updatePsu({ chBVoltage: parseFloat(e.target.value) })}
              className="mt-1 w-full accent-teal-500"
            />
          </div>

          {/* ±15V Dual Rail & 9-0-9V Transformer Toggles */}
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              onClick={() => updatePsu({ dualRailEnabled: !psu.dualRailEnabled })}
              className={`rounded-sharp border px-2 py-1 font-mono text-[10px] font-medium ${
                psu.dualRailEnabled
                  ? 'border-bench-accent bg-bench-accent-soft text-bench-accent'
                  : 'border-bench-border bg-bench-surface text-bench-muted'
              }`}
            >
              ±15V Rail: {psu.dualRailEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => updatePsu({ acTransformerEnabled: !psu.acTransformerEnabled })}
              className={`rounded-sharp border px-2 py-1 font-mono text-[10px] font-medium ${
                psu.acTransformerEnabled
                  ? 'border-bench-accent bg-bench-accent-soft text-bench-accent'
                  : 'border-bench-border bg-bench-surface text-bench-muted'
              }`}
            >
              9-0-9V AC: {psu.acTransformerEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </section>

      {/* 3. DUAL-TRACE OSCILLOSCOPE (CRO) */}
      <section className="rounded-panel border border-bench-border bg-bench-panel p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-bench-ink">
            <Activity className="h-3.5 w-3.5 text-bench-accent" />
            Dual-Trace CRO
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => updateScope({ xyMode: !scope.xyMode })}
              className={`rounded-sharp border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                scope.xyMode
                  ? 'border-amber-500 bg-amber-500/15 text-amber-400'
                  : 'border-bench-border text-bench-muted'
              }`}
            >
              X–Y
            </button>
            <button
              onClick={() => updateScope({ enabled: !scope.enabled })}
              className={`rounded-sharp px-2 py-0.5 font-mono text-[10px] font-semibold ${
                scope.enabled ? 'bg-emerald-600 text-white' : 'bg-bench-elevated text-bench-muted'
              }`}
            >
              {scope.enabled ? 'RUN' : 'OFF'}
            </button>
          </div>
        </div>

        <canvas
          ref={scopeCanvasRef}
          width={290}
          height={156}
          className="w-full rounded-sharp border border-bench-border"
        />

        {/* Live CRO measurements */}
        <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-sharp border border-bench-border bg-bench-surface p-1.5 font-mono text-[10px] tabular-nums">
          <div className="text-teal-400">
            CH1 Vpp: <strong>{simulation.scope.ch1Vpp.toFixed(2)}V</strong>
          </div>
          <div className="text-amber-400">
            CH2 Vpp: <strong>{simulation.scope.ch2Vpp.toFixed(2)}V</strong>
          </div>
          <div className="text-bench-muted">
            CH2 Vdc: <strong className="text-bench-ink">{simulation.scope.ch2Vdc.toFixed(2)}V</strong>
          </div>
          <div className="text-bench-muted">
            CH2 Vac: <strong className="text-bench-ink">{simulation.scope.ch2VacRms.toFixed(2)}V</strong>
          </div>
          <div className="text-bench-muted">
            Freq: <strong className="text-bench-ink">{formatFrequency(simulation.scope.frequencyHz)}</strong>
          </div>
          <div className="text-bench-muted">
            Phase φ: <strong className="text-bench-accent">{simulation.scope.phaseShiftDeg.toFixed(1)}°</strong>
          </div>
        </div>

        {/* Volts/Div & Probes */}
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <label className="flex flex-col gap-0.5 text-[10px] text-bench-muted">
            CH1 V/div
            <select
              value={scope.ch1VoltsPerDiv}
              onChange={(e) => updateScope({ ch1VoltsPerDiv: Number(e.target.value) })}
              className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-1 font-mono text-[11px] text-bench-ink"
            >
              {[0.5, 1, 2, 5, 10].map((v) => (
                <option key={v} value={v}>
                  {v} V/div
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[10px] text-bench-muted">
            CH2 V/div
            <select
              value={scope.ch2VoltsPerDiv}
              onChange={(e) => updateScope({ ch2VoltsPerDiv: Number(e.target.value) })}
              className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-1 font-mono text-[11px] text-bench-ink"
            >
              {[0.5, 1, 2, 5, 10].map((v) => (
                <option key={v} value={v}>
                  {v} V/div
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button
            onClick={() => setActiveTool(activeTool === 'scope_ch1' ? 'select' : 'scope_ch1')}
            className={`rounded-sharp border px-2 py-1 text-[11px] font-medium ${
              activeTool === 'scope_ch1'
                ? 'border-teal-500 bg-teal-600 text-white'
                : 'border-teal-500/40 bg-teal-500/10 text-teal-400'
            }`}
          >
            Probe CH1
          </button>
          <button
            onClick={() => setActiveTool(activeTool === 'scope_ch2' ? 'select' : 'scope_ch2')}
            className={`rounded-sharp border px-2 py-1 text-[11px] font-medium ${
              activeTool === 'scope_ch2'
                ? 'border-amber-500 bg-amber-600 text-white'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-400'
            }`}
          >
            Probe CH2
          </button>
        </div>
      </section>

      {/* 4. FUNCTION GENERATOR */}
      <section className="rounded-panel border border-bench-border bg-bench-panel p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-bench-ink">
            <Waves className="h-3.5 w-3.5 text-bench-accent" />
            Function Generator
          </div>
          <button
            onClick={() => updateFg({ enabled: !fg.enabled })}
            className={`rounded-sharp px-2 py-0.5 font-mono text-[10px] font-semibold ${
              fg.enabled ? 'bg-emerald-600 text-white' : 'bg-bench-elevated text-bench-muted'
            }`}
          >
            {fg.enabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {WAVEFORMS.map((wf) => (
            <button
              key={wf}
              onClick={() => updateFg({ waveform: wf })}
              className={`rounded-sharp border py-1 text-[10px] capitalize ${
                fg.waveform === wf
                  ? 'border-bench-accent bg-bench-accent text-white'
                  : 'border-bench-border bg-bench-surface text-bench-muted hover:text-bench-ink'
              }`}
            >
              {wf}
            </button>
          ))}
        </div>

        <div className="mt-2 space-y-1.5 font-mono text-[11px] tabular-nums">
          <div>
            <div className="flex justify-between text-bench-muted">
              <span>Frequency</span>
              <span className="text-bench-ink">{formatFrequency(fg.frequency)}</span>
            </div>
            <input
              type="range"
              min={50}
              max={10000}
              step={50}
              value={fg.frequency}
              onChange={(e) => updateFg({ frequency: Number(e.target.value) })}
              className="w-full accent-teal-500"
            />
          </div>
          <div>
            <div className="flex justify-between text-bench-muted">
              <span>Amplitude (Vpp)</span>
              <span className="text-bench-ink">{fg.amplitudeVpp.toFixed(1)} Vpp</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={20}
              step={0.5}
              value={fg.amplitudeVpp}
              onChange={(e) => updateFg({ amplitudeVpp: Number(e.target.value) })}
              className="w-full accent-teal-500"
            />
          </div>
        </div>
      </section>

      {/* 5. VIRTUAL NI myRIO-1900 & HC-05 BLUETOOTH MODULE (Exp 12 & 13) */}
      {hasMyRio && (
        <section className="rounded-panel border border-bench-accent/40 bg-bench-panel p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-semibold text-bench-ink">
              <Cpu className="h-3.5 w-3.5 text-bench-accent" />
              NI myRIO-1900 (Virtual)
            </div>
            <span className="rounded-sharp bg-bench-accent-soft px-1.5 py-0.5 font-mono text-[9px] text-bench-accent">
              SIMULATED VI
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 rounded-sharp border border-bench-border bg-bench-surface p-2 font-mono text-[11px] tabular-nums">
            <div>
              <div className="text-[10px] text-bench-muted">AI0 Voltage</div>
              <div className="font-semibold text-bench-ink">{simulation.myrio.ai0Voltage.toFixed(3)} V</div>
            </div>
            <div>
              <div className="text-[10px] text-bench-muted">12-Bit ADC</div>
              <div className="font-semibold text-bench-accent">{simulation.myrio.ai0Adc12Bit} / 4095</div>
            </div>
            {myrio.mode === 'ldr_pwm' ? (
              <>
                <div>
                  <div className="text-[10px] text-bench-muted">PWM0 Duty</div>
                  <div className="font-semibold text-bench-amber">{simulation.myrio.pwmDutyPercent}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-bench-muted">LED Level</div>
                  <div className="font-semibold text-bench-ink">{simulation.myrio.ledBrightnessLabel}</div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="text-[10px] text-bench-muted">LM35 Temp</div>
                  <div className="font-semibold text-bench-ink">{simulation.myrio.tempC.toFixed(1)} °C</div>
                </div>
                <div className="flex items-center gap-1">
                  <Volume2 className={`h-3.5 w-3.5 ${simulation.myrio.buzzerOn ? 'text-red-500' : 'text-bench-muted'}`} />
                  <span className={simulation.myrio.buzzerOn ? 'font-bold text-red-400' : 'text-bench-muted'}>
                    {simulation.myrio.buzzerOn ? 'BUZZER ON' : 'Buzzer OFF'}
                  </span>
                </div>
              </>
            )}
          </div>

          {myrio.mode === 'temp_bt' && (
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="text-bench-muted">Threshold Temp</span>
                <span className="text-bench-ink">{myrio.thresholdTempC} °C</span>
              </div>
              <input
                type="range"
                min={20}
                max={60}
                step={1}
                value={myrio.thresholdTempC}
                onChange={(e) => updateMyRio({ thresholdTempC: Number(e.target.value) })}
                className="w-full accent-teal-500"
              />
              <div className="rounded-sharp border border-bench-border bg-[#0b1218] p-2 font-mono text-[10px]">
                <div className="mb-1 flex items-center gap-1 text-sky-400">
                  <Radio className="h-3 w-3" /> HC-05 UART Terminal (9600 bps)
                </div>
                <div className={simulation.myrio.buzzerOn ? 'font-semibold text-red-400' : 'text-emerald-400'}>
                  &gt; {simulation.myrio.btMessage} ({simulation.myrio.tempC.toFixed(1)} °C)
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
