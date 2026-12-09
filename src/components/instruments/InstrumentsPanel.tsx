import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Cpu,
  Gauge,
  Pause,
  Play,
  Power,
  Radio,
  Sparkles,
  Volume2,
  Waves,
} from 'lucide-react';
import { formatHoleLabel } from '../../engine/breadboard';
import { formatCurrent, formatFrequency } from '../../engine/colorCode';
import { DmmMode, WaveformType } from '../../engine/types';
import { useLabStore } from '../../store/labStore';

const DMM_MODES: DmmMode[] = ['OFF', 'DCV', 'ACV', 'DCA', 'ACA', 'OHM', 'DIODE', 'CONT', 'CAP', 'IND'];
const WAVEFORMS: WaveformType[] = ['sine', 'square', 'triangle', 'ramp'];
const TIME_DIVS_MS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20];
const VOLT_DIVS = [0.5, 1, 2, 5, 10];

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
  const lastFrozenScope = useRef(simulation.scope);
  const hasMyRio = components.some((c) => c.type === 'myrio');
  const [uartLog, setUartLog] = useState<{ time: string; msg: string; alert: boolean }[]>([]);

  useEffect(() => {
    if (!scope.paused) {
      lastFrozenScope.current = simulation.scope;
    }
  }, [simulation.scope, scope.paused]);

  // Append HC-05 UART packets when temperature/message updates in Exp 13
  useEffect(() => {
    if (!hasMyRio || myrio.mode !== 'temp_bt' || !psu.enabled) return;
    const msg = `${simulation.myrio.btMessage} (${simulation.myrio.tempC.toFixed(1)} °C)`;
    setUartLog((prev) => {
      if (prev[0]?.msg === msg) return prev;
      const now = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
      return [{ time: now, msg, alert: simulation.myrio.buzzerOn }, ...prev.slice(0, 9)];
    });
  }, [hasMyRio, myrio.mode, psu.enabled, simulation.myrio.btMessage, simulation.myrio.tempC, simulation.myrio.buzzerOn]);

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
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.34)';
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (!scope.enabled) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.font = '11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CRO STANDBY — TURN ON TO SAMPLE', w / 2, h / 2 - 4);
      return;
    }

    const activeData = scope.paused ? lastFrozenScope.current : simulation.scope;
    const { ch1, ch2, ch1Vdc, ch2Vdc } = activeData;
    const pxPerDivY = h / 8;

    const mapY = (val: number, vPerDiv: number, coupling: 'DC' | 'AC' | 'GND', dc: number) => {
      if (coupling === 'GND') return h / 2;
      const v = coupling === 'AC' ? val - dc : val;
      return h / 2 - (v / Math.max(0.05, vPerDiv)) * pxPerDivY;
    };

    if (scope.xyMode) {
      const pxPerDivX = w / 10;
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < ch1.length; i++) {
        const vx = scope.ch1Coupling === 'AC' ? ch1[i] - ch1Vdc : scope.ch1Coupling === 'GND' ? 0 : ch1[i];
        const vy = scope.ch2Coupling === 'AC' ? ch2[i] - ch2Vdc : scope.ch2Coupling === 'GND' ? 0 : ch2[i];
        const x = w / 2 + (vx / Math.max(0.05, scope.ch1VoltsPerDiv)) * pxPerDivX;
        const y = h / 2 - (vy / Math.max(0.05, scope.ch2VoltsPerDiv)) * pxPerDivY;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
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

  const autoScaleScope = () => {
    const { ch1Vpp, ch2Vpp, frequencyHz } = simulation.scope;
    const pickVDiv = (vpp: number) => {
      const target = Math.max(0.5, vpp / 5.5);
      return VOLT_DIVS.find((v) => v >= target) ?? 10;
    };
    const nextTime =
      frequencyHz > 0
        ? TIME_DIVS_MS.find((t) => 10 * t >= (2000 / frequencyHz)) ?? 5
        : scope.timePerDivMs;
    updateScope({
      enabled: true,
      ch1VoltsPerDiv: pickVDiv(ch1Vpp),
      ch2VoltsPerDiv: pickVDiv(ch2Vpp),
      timePerDivMs: nextTime,
    });
  };

  const rippleFactor =
    Math.abs(simulation.scope.ch2Vdc) > 0.05
      ? simulation.scope.ch2VacRms / Math.abs(simulation.scope.ch2Vdc)
      : 0;

  return (
    <div className="space-y-3 p-3 text-xs">
      {/* 1. DIGITAL MULTIMETER (DMM) */}
      <section className="rounded-panel border border-bench-border bg-bench-panel p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-bench-ink">
            <Gauge className="h-3.5 w-3.5 text-bench-accent" />
            Digital Multimeter
          </div>
          <span className="rounded-sharp bg-bench-elevated px-1.5 py-0.5 font-mono text-[10px] uppercase text-bench-ink">
            {dmm.mode}
          </span>
        </div>

        {/* Backlit LCD Display */}
        <div
          role="status"
          aria-live="polite"
          aria-label={`Multimeter reading ${simulation.dmm.display}`}
          className="rounded-sharp border border-bench-border bg-[#0b1514] px-3 py-2 text-right font-mono tabular-nums"
        >
          <div className="flex items-center justify-between text-[10px] text-teal-400/80">
            <span>SIMULATED</span>
            <span>
              {dmm.redProbe ? `+:${formatHoleLabel(dmm.redProbe)}` : '+:Open'} •{' '}
              {dmm.blackProbe ? `−:${formatHoleLabel(dmm.blackProbe)}` : '−:Open'}
            </span>
          </div>
          <div className="mt-0.5 text-xl font-semibold tracking-tight text-teal-300">
            {simulation.dmm.display}
          </div>
        </div>

        {simulation.dmm.warning && (
          <p className="mt-1.5 rounded-sharp border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-bench-amber">
            {simulation.dmm.warning}
          </p>
        )}

        {/* Mode Rotary Selector Buttons */}
        <div role="radiogroup" aria-label="Digital Multimeter Mode" className="mt-2 grid grid-cols-5 gap-1">
          {DMM_MODES.map((m) => (
            <button
              key={m}
              onClick={() => updateDmm({ mode: m })}
              aria-pressed={dmm.mode === m}
              aria-label={`DMM mode ${m}`}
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
        <div className="mt-2 flex gap-1.5">
          <button
            onClick={() => setActiveTool(activeTool === 'probe_red' ? 'select' : 'probe_red')}
            aria-pressed={activeTool === 'probe_red'}
            aria-label="Place DMM Red positive probe on breadboard"
            className={`flex-1 rounded-sharp border px-2 py-1 text-[11px] font-medium transition-colors ${
              activeTool === 'probe_red'
                ? 'border-red-600 bg-red-600 text-white'
                : 'border-red-500/40 bg-red-500/10 text-bench-danger hover:bg-red-500/20'
            }`}
          >
            Place Red (+)
          </button>
          <button
            onClick={() => setActiveTool(activeTool === 'probe_black' ? 'select' : 'probe_black')}
            aria-pressed={activeTool === 'probe_black'}
            aria-label="Place DMM Black negative probe on breadboard"
            className={`flex-1 rounded-sharp border px-2 py-1 text-[11px] font-medium transition-colors ${
              activeTool === 'probe_black'
                ? 'border-slate-600 bg-slate-700 text-white'
                : 'border-bench-border bg-bench-surface text-bench-ink hover:bg-bench-elevated'
            }`}
          >
            Place Black (−)
          </button>
          <button
            onClick={() => updateDmm({ redProbe: dmm.blackProbe, blackProbe: dmm.redProbe })}
            disabled={!dmm.redProbe || !dmm.blackProbe}
            className="rounded-sharp border border-bench-border bg-bench-surface px-2 py-1 text-bench-muted hover:text-bench-ink disabled:opacity-40"
            title="Swap Red and Black probes"
            aria-label="Swap DMM probes"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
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
            aria-pressed={psu.enabled}
            aria-label="Toggle DC Power Supply Main Output"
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
        <div className="space-y-2.5">
          <div>
            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
              <span className="text-bench-muted">Ch A (Vs / VBB)</span>
              <span className="font-semibold text-bench-ink">
                {psu.chAVoltage.toFixed(2)} V • {formatCurrent(simulation.psuACurrent)}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <button
                onClick={() => updatePsu({ chAVoltage: Math.max(0, Number((psu.chAVoltage - 0.1).toFixed(2))) })}
                className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 font-mono text-[10px] text-bench-ink hover:border-bench-accent"
                aria-label="Decrease Ch A by 0.1V"
              >
                −0.1
              </button>
              <input
                type="range"
                min={0}
                max={30}
                step={0.1}
                aria-label="Power Supply Channel A Voltage"
                value={psu.chAVoltage}
                onChange={(e) => updatePsu({ chAVoltage: parseFloat(e.target.value) })}
                className="flex-1 accent-teal-600"
              />
              <button
                onClick={() => updatePsu({ chAVoltage: Math.min(30, Number((psu.chAVoltage + 0.1).toFixed(2))) })}
                className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 font-mono text-[10px] text-bench-ink hover:border-bench-accent"
                aria-label="Increase Ch A by 0.1V"
              >
                +0.1
              </button>
            </div>
          </div>

          {/* Channel B */}
          <div>
            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
              <span className="text-bench-muted">Ch B (VCC / VDD)</span>
              <span className="font-semibold text-bench-ink">
                {psu.chBVoltage.toFixed(2)} V • {formatCurrent(simulation.psuBCurrent)}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <button
                onClick={() => updatePsu({ chBVoltage: Math.max(0, Number((psu.chBVoltage - 0.1).toFixed(2))) })}
                className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 font-mono text-[10px] text-bench-ink hover:border-bench-accent"
                aria-label="Decrease Ch B by 0.1V"
              >
                −0.1
              </button>
              <input
                type="range"
                min={0}
                max={30}
                step={0.1}
                aria-label="Power Supply Channel B Voltage"
                value={psu.chBVoltage}
                onChange={(e) => updatePsu({ chBVoltage: parseFloat(e.target.value) })}
                className="flex-1 accent-teal-600"
              />
              <button
                onClick={() => updatePsu({ chBVoltage: Math.min(30, Number((psu.chBVoltage + 0.1).toFixed(2))) })}
                className="rounded-sharp border border-bench-border bg-bench-surface px-1.5 py-0.5 font-mono text-[10px] text-bench-ink hover:border-bench-accent"
                aria-label="Increase Ch B by 0.1V"
              >
                +0.1
              </button>
            </div>
          </div>

          {/* ±15V Dual Rail & 9-0-9V Transformer Toggles */}
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              onClick={() => updatePsu({ dualRailEnabled: !psu.dualRailEnabled })}
              aria-pressed={psu.dualRailEnabled}
              aria-label="Toggle plus-minus 15 volt dual rail supply"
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
              aria-pressed={psu.acTransformerEnabled}
              aria-label="Toggle 9-0-9V 50Hz AC Transformer"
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
              onClick={autoScaleScope}
              aria-label="Auto-scale CRO vertical and timebase divisions"
              className="rounded-sharp border border-bench-border px-1.5 py-0.5 font-mono text-[10px] text-bench-muted hover:text-bench-ink"
              title="Auto-scale V/div & Time/div"
            >
              <Sparkles className="inline h-2.5 w-2.5 mr-0.5" />
              Auto
            </button>
            <button
              onClick={() => updateScope({ paused: !scope.paused })}
              aria-pressed={scope.paused}
              className={`rounded-sharp border px-1.5 py-0.5 font-mono text-[10px] ${
                scope.paused
                  ? 'border-amber-500 bg-amber-500/15 text-bench-amber'
                  : 'border-bench-border text-bench-muted hover:text-bench-ink'
              }`}
              title={scope.paused ? 'Resume waveform capture' : 'Hold/Freeze waveform'}
              aria-label={scope.paused ? 'Resume CRO' : 'Hold CRO'}
            >
              {scope.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            </button>
            <button
              onClick={() => updateScope({ xyMode: !scope.xyMode })}
              aria-pressed={scope.xyMode}
              aria-label="Toggle CRO X-Y Lissajous mode"
              className={`rounded-sharp border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                scope.xyMode
                  ? 'border-amber-500 bg-amber-500/15 text-bench-amber'
                  : 'border-bench-border text-bench-muted'
              }`}
            >
              X–Y
            </button>
            <button
              onClick={() => updateScope({ enabled: !scope.enabled })}
              aria-pressed={scope.enabled}
              aria-label="Toggle Dual-Trace CRO Power"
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
          role="img"
          aria-label={scope.enabled ? `Oscilloscope screen showing CH1 ${simulation.scope.ch1Vpp.toFixed(1)}Vpp and CH2 ${simulation.scope.ch2Vpp.toFixed(1)}Vpp` : 'Oscilloscope standby screen'}
          className="w-full rounded-sharp border border-bench-border"
        />

        {/* Live CRO measurements */}
        <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-sharp border border-bench-border bg-bench-surface p-1.5 font-mono text-[10px] tabular-nums">
          <div className="text-bench-accent">
            CH1 Vpp: <strong>{simulation.scope.ch1Vpp.toFixed(2)}V</strong>
          </div>
          <div className="text-bench-amber">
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
            {rippleFactor > 0.001 && simulation.scope.phaseShiftDeg < 1 ? (
              <>
                Ripple r: <strong className="text-bench-accent">{rippleFactor.toFixed(3)}</strong>
              </>
            ) : (
              <>
                Phase φ: <strong className="text-bench-accent">{simulation.scope.phaseShiftDeg.toFixed(1)}°</strong>
              </>
            )}
          </div>
        </div>

        {/* Volts/Div, Time/Div & Coupling */}
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <label className="flex flex-col gap-0.5 text-[10px] text-bench-muted">
            CH1 V/div
            <select
              aria-label="CH1 Volts per division"
              value={scope.ch1VoltsPerDiv}
              onChange={(e) => updateScope({ ch1VoltsPerDiv: Number(e.target.value) })}
              className="rounded-sharp border border-bench-border bg-bench-surface px-1 py-1 font-mono text-[10.5px] text-bench-ink"
            >
              {VOLT_DIVS.map((v) => (
                <option key={v} value={v}>
                  {v} V/div
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[10px] text-bench-muted">
            CH2 V/div
            <select
              aria-label="CH2 Volts per division"
              value={scope.ch2VoltsPerDiv}
              onChange={(e) => updateScope({ ch2VoltsPerDiv: Number(e.target.value) })}
              className="rounded-sharp border border-bench-border bg-bench-surface px-1 py-1 font-mono text-[10.5px] text-bench-ink"
            >
              {VOLT_DIVS.map((v) => (
                <option key={v} value={v}>
                  {v} V/div
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[10px] text-bench-muted">
            Time/div
            <select
              aria-label="Timebase ms per division"
              value={scope.timePerDivMs}
              onChange={(e) => updateScope({ timePerDivMs: Number(e.target.value) })}
              className="rounded-sharp border border-bench-border bg-bench-surface px-1 py-1 font-mono text-[10.5px] text-bench-ink"
            >
              {TIME_DIVS_MS.map((t) => (
                <option key={t} value={t}>
                  {t} ms
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Coupling + Probe placement */}
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <div className="flex gap-1">
            {(['DC', 'AC', 'GND'] as const).map((c) => (
              <button
                key={`c1-${c}`}
                onClick={() => updateScope({ ch1Coupling: c })}
                aria-pressed={scope.ch1Coupling === c}
                aria-label={`CH1 ${c} coupling`}
                className={`flex-1 rounded-sharp border py-0.5 font-mono text-[9.5px] ${
                  scope.ch1Coupling === c
                    ? 'border-bench-accent bg-bench-accent-soft text-bench-accent'
                    : 'border-bench-border bg-bench-surface text-bench-muted'
                }`}
              >
                1:{c}
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            {(['DC', 'AC', 'GND'] as const).map((c) => (
              <button
                key={`c2-${c}`}
                onClick={() => updateScope({ ch2Coupling: c })}
                aria-pressed={scope.ch2Coupling === c}
                aria-label={`CH2 ${c} coupling`}
                className={`flex-1 rounded-sharp border py-0.5 font-mono text-[9.5px] ${
                  scope.ch2Coupling === c
                    ? 'border-amber-500 bg-amber-500/15 text-bench-amber'
                    : 'border-bench-border bg-bench-surface text-bench-muted'
                }`}
              >
                2:{c}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button
            onClick={() => setActiveTool(activeTool === 'scope_ch1' ? 'select' : 'scope_ch1')}
            aria-pressed={activeTool === 'scope_ch1'}
            aria-label="Attach Oscilloscope Channel 1 probe"
            className={`rounded-sharp border px-2 py-1 text-[11px] font-medium ${
              activeTool === 'scope_ch1'
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-teal-500/40 bg-teal-500/10 text-bench-accent'
            }`}
          >
            Probe CH1
          </button>
          <button
            onClick={() => setActiveTool(activeTool === 'scope_ch2' ? 'select' : 'scope_ch2')}
            aria-pressed={activeTool === 'scope_ch2'}
            aria-label="Attach Oscilloscope Channel 2 probe"
            className={`rounded-sharp border px-2 py-1 text-[11px] font-medium ${
              activeTool === 'scope_ch2'
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-amber-500/40 bg-amber-500/10 text-bench-amber'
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
            aria-pressed={fg.enabled}
            aria-label="Toggle Function Generator Output"
            className={`rounded-sharp px-2 py-0.5 font-mono text-[10px] font-semibold ${
              fg.enabled ? 'bg-emerald-600 text-white' : 'bg-bench-elevated text-bench-muted'
            }`}
          >
            {fg.enabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div role="radiogroup" aria-label="Function Generator Waveform" className="grid grid-cols-4 gap-1">
          {WAVEFORMS.map((wf) => (
            <button
              key={wf}
              onClick={() => updateFg({ waveform: wf })}
              aria-pressed={fg.waveform === wf}
              aria-label={`Waveform ${wf}`}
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

        <div className="mt-2 space-y-2 font-mono text-[11px] tabular-nums">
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
              aria-label="Function Generator Frequency"
              value={fg.frequency}
              onChange={(e) => updateFg({ frequency: Number(e.target.value) })}
              className="w-full accent-teal-600"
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
              aria-label="Function Generator Amplitude Vpp"
              value={fg.amplitudeVpp}
              onChange={(e) => updateFg({ amplitudeVpp: Number(e.target.value) })}
              className="w-full accent-teal-600"
            />
          </div>
          <div>
            <div className="flex justify-between text-bench-muted">
              <span>DC Offset</span>
              <span className="text-bench-ink">{fg.dcOffset.toFixed(1)} V</span>
            </div>
            <input
              type="range"
              min={-5}
              max={5}
              step={0.5}
              aria-label="Function Generator DC Offset"
              value={fg.dcOffset}
              onChange={(e) => updateFg({ dcOffset: Number(e.target.value) })}
              className="w-full accent-teal-600"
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
                  <span className={simulation.myrio.buzzerOn ? 'font-bold text-bench-danger' : 'text-bench-muted'}>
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
                aria-label="myRIO Temperature Threshold"
                value={myrio.thresholdTempC}
                onChange={(e) => updateMyRio({ thresholdTempC: Number(e.target.value) })}
                className="w-full accent-teal-600"
              />
              <div className="rounded-sharp border border-bench-border bg-[#0b1218] p-2 font-mono text-[10px]">
                <div className="mb-1 flex items-center justify-between text-sky-400">
                  <span className="flex items-center gap-1">
                    <Radio className="h-3 w-3" /> HC-05 UART (9600 bps)
                  </span>
                  <button
                    onClick={() => setUartLog([])}
                    aria-label="Clear HC-05 UART terminal log"
                    className="text-[9px] text-slate-300 hover:text-white"
                  >
                    Clear
                  </button>
                </div>
                <div className={simulation.myrio.buzzerOn ? 'font-semibold text-red-400' : 'text-emerald-400'}>
                  &gt; {simulation.myrio.btMessage} ({simulation.myrio.tempC.toFixed(1)} °C)
                </div>
                {uartLog.length > 1 && (
                  <div className="mt-1 max-h-16 space-y-0.5 overflow-y-auto border-t border-slate-800 pt-1 text-[9px] text-slate-400">
                    {uartLog.slice(1, 5).map((entry, idx) => (
                      <div key={idx} className={entry.alert ? 'text-red-400/80' : 'text-slate-400'}>
                        [{entry.time}] {entry.msg}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
