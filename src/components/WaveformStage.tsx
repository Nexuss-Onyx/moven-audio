import { useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Loader2, Download } from 'lucide-react';
import type { LiveMeterSnapshot } from '../audio/playbackEngine.ts';
import type { MovementTiming, SynthesizedAudioAsset, VoiceScriptPlan } from '../engine/types.ts';

interface WaveformStageProps {
  plan: VoiceScriptPlan;
  asset: SynthesizedAudioAsset | null;
  peaks: number[];
  meter: LiveMeterSnapshot;
  isSynthesizing: boolean;
  isExporting: boolean;
  onSynthesize: () => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (sec: number) => void;
  onExportWav: () => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${mins}:${rem.toString().padStart(2, '0')}.${tenths}`;
}

export function WaveformStage({
  plan,
  asset,
  peaks,
  meter,
  isSynthesizing,
  isExporting,
  onSynthesize,
  onTogglePlay,
  onRestart,
  onSeek,
  onExportWav,
}: WaveformStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const totalSec = asset ? asset.durationSec : plan.estimatedDurationSec;
  const currentSec = asset ? meter.currentTimeSec : 0;
  const progressRatio = totalSec > 0 ? Math.min(1, currentSec / totalSec) : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(100, Math.floor(rect.height));
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const midY = height / 2;
    const maxAmp = height * 0.42;

    // Subtle baseline hairline
    ctx.strokeStyle = '#2a2e37';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    // Draw movement boundary markers and purposeful silence regions
    const timings: MovementTiming[] = asset?.movementTimings ?? [];
    if (timings.length > 0 && totalSec > 0) {
      for (let i = 0; i < timings.length; i++) {
        const t = timings[i];
        const pStart = (t.pauseStartSec / totalSec) * width;
        const pEnd = (t.pauseEndSec / totalSec) * width;
        if (pEnd > pStart + 1) {
          ctx.fillStyle = 'rgba(229, 169, 60, 0.08)';
          ctx.fillRect(pStart, 8, pEnd - pStart, height - 16);
        }
        if (i > 0) {
          const x = (t.startSec / totalSec) * width;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(x, 6);
          ctx.lineTo(x, height - 6);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    // Draw real waveform peaks if rendered, otherwise subtle movement intensity preview contour
    if (asset && peaks.length > 0) {
      const barCount = peaks.length;
      const step = width / barCount;
      const barWidth = Math.max(1.5, step * 0.62);

      for (let i = 0; i < barCount; i++) {
        const x = i * step;
        const ratio = i / barCount;
        const amp = Math.max(2, peaks[i] * maxAmp * 1.45);
        const clampedAmp = Math.min(maxAmp, amp);
        ctx.fillStyle = ratio <= progressRatio ? '#e5a93c' : '#4a505e';
        ctx.fillRect(x, midY - clampedAmp, barWidth, clampedAmp * 2);
      }

      // Playhead line
      const px = Math.max(1, Math.min(width - 1, progressRatio * width));
      ctx.strokeStyle = '#f8e0b0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
    } else {
      // Unrendered preview: draw the planned emotional cadence contour across movements
      const curve = plan.creativeDirection.emotionalCurve.length
        ? plan.creativeDirection.emotionalCurve
        : plan.movements.map((m) => m.emotionalIntensity);
      const bars = 120;
      const step = width / bars;
      for (let i = 0; i < bars; i++) {
        const norm = i / Math.max(1, bars - 1);
        const curvePos = norm * Math.max(1, curve.length - 1);
        const lowIdx = Math.floor(curvePos);
        const highIdx = Math.min(curve.length - 1, lowIdx + 1);
        const frac = curvePos - lowIdx;
        const intensity = curve[lowIdx] * (1 - frac) + curve[highIdx] * frac;
        const wave = 0.45 + 0.55 * Math.abs(Math.sin(i * 0.41) * Math.cos(i * 0.17));
        const h = Math.max(3, intensity * wave * maxAmp * 0.72);
        ctx.fillStyle = 'rgba(130, 138, 156, 0.28)';
        ctx.fillRect(i * step, midY - h, Math.max(1.5, step * 0.52), h * 2);
      }
    }
  }, [asset, peaks, plan, progressRatio, totalSec]);

  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!asset || totalSec <= 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    onSeek(ratio * totalSec);
  };

  return (
    <section
      aria-label="Audio transport and waveform stage"
      className="bg-[#17191d] border border-[#2a2e37] rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-semibold text-[#f3f4f6] tracking-tight leading-tight">
            {plan.title}
          </h2>
          <p className="text-sm text-[#a6acb8] mt-1">
            {plan.subtitle}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#8a92a3] mt-2.5 font-mono tabular-nums">
            <span className="capitalize">{plan.method}</span>
            <span aria-hidden="true">·</span>
            <span>{plan.voiceName}</span>
            <span aria-hidden="true">·</span>
            <span>{asset ? `${asset.sampleRate / 1000} kHz WAV` : 'Planned contour'}</span>
            <span aria-hidden="true">·</span>
            <span>{asset ? `${asset.synthesisMode === 'unified_pass' ? 'Unified pass' : 'Crossfaded master'}` : `${plan.movements.length} movements`}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {asset ? (
            <>
              <button
                type="button"
                onClick={onSynthesize}
                disabled={isSynthesizing}
                className="px-3.5 py-2 text-xs font-medium text-[#d1d5db] bg-[#1e2127] border border-[#2a2e37] rounded-lg hover:bg-[#262a33] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSynthesizing ? 'Rendering...' : 'Re-render Voice'}
              </button>
              <button
                type="button"
                onClick={onExportWav}
                disabled={isExporting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111214] bg-[#e5a93c] rounded-lg hover:bg-[#f0b84f] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>{isExporting ? 'Mastering...' : 'Export WAV'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSynthesize}
              disabled={isSynthesizing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#111214] bg-[#e5a93c] rounded-lg hover:bg-[#f0b84f] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSynthesizing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSynthesizing ? 'Synthesizing Voice...' : 'Render Continuous Audio'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Waveform Canvas */}
      <div className="relative bg-[#111214] border border-[#242830] rounded-lg overflow-hidden">
        <canvas
          ref={canvasRef}
          data-testid="waveform-canvas"
          onClick={handleCanvasClick}
          className={`w-full h-[128px] block ${asset ? 'cursor-pointer' : 'cursor-default'}`}
        />
        {!asset && !isSynthesizing && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="text-xs font-medium text-[#a6acb8] bg-[#111214]/85 px-3 py-1.5 rounded-md border border-[#2a2e37]">
              Emotional cadence preview — render to synthesize real continuous voice
            </span>
          </div>
        )}
        {isSynthesizing && (
          <div className="absolute inset-0 bg-[#111214]/75 flex items-center justify-center gap-2.5 text-sm text-[#f3f4f6]">
            <Loader2 className="w-4 h-4 animate-spin text-[#e5a93c]" />
            <span>Synthesizing continuous voice performance with Gemini 3.8 TTS...</span>
          </div>
        )}
      </div>

      {/* Transport & Real-Time Loudness Metering */}
      <div className="flex flex-wrap items-center justify-between gap-4 mt-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={asset ? onTogglePlay : onSynthesize}
            disabled={isSynthesizing}
            aria-label={meter.isPlaying ? 'Pause playback' : asset ? 'Play audio' : 'Render and play audio'}
            className="w-10 h-10 rounded-full bg-[#e5a93c] text-[#111214] flex items-center justify-center hover:bg-[#f0b84f] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          >
            {isSynthesizing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : meter.isPlaying ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onRestart}
            disabled={!asset}
            aria-label="Restart from beginning"
            className="w-9 h-9 rounded-full bg-[#1e2127] border border-[#2a2e37] text-[#d1d5db] flex items-center justify-center hover:bg-[#262a33] disabled:opacity-35 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <div className="ml-1.5 font-mono tabular-nums text-sm">
            <span className="text-[#f3f4f6]">{formatTime(currentSec)}</span>
            <span className="text-[#5c6370] mx-1.5">/</span>
            <span className="text-[#8a92a3]">{formatTime(totalSec)}</span>
          </div>
        </div>

        {/* Live 24-Band Spectrum + Broadcast Metrics */}
        <div className="flex flex-wrap items-center gap-5">
          <div
            aria-hidden="true"
            className="hidden sm:flex items-end gap-[2px] h-6"
          >
            {meter.spectrum.map((val, i) => (
              <div
                key={i}
                className="w-[3px] rounded-t-[1px] transition-all duration-75"
                style={{
                  height: `${Math.max(3, Math.round((meter.isPlaying ? val : 0.08) * 24))}px`,
                  backgroundColor: meter.isPlaying && val > 0.55 ? '#e5a93c' : '#3d4350',
                }}
              />
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-[#8a92a3]">
            <div>
              <span className="text-[#666d7c] mr-1">LUFS</span>
              <span className="text-[#d1d5db]">
                {asset ? asset.metrics.estimatedLufs.toFixed(1) : '--'}
              </span>
            </div>
            <div>
              <span className="text-[#666d7c] mr-1">Peak</span>
              <span className="text-[#d1d5db]">
                {meter.isPlaying
                  ? `${meter.peakDb.toFixed(1)} dB`
                  : asset
                    ? `${asset.metrics.peakDb.toFixed(1)} dB`
                    : '--'}
              </span>
            </div>
            <div>
              <span className="text-[#666d7c] mr-1">RMS</span>
              <span className="text-[#d1d5db]">
                {meter.isPlaying
                  ? `${meter.rmsDb.toFixed(1)} dB`
                  : asset
                    ? `${asset.metrics.rmsDb.toFixed(1)} dB`
                    : '--'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
