import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import type {
  ContinuityAudit,
  MovementTiming,
  SynthesizedAudioAsset,
  VoiceScriptPlan,
} from '../engine/types.ts';

interface ScriptFlowViewProps {
  plan: VoiceScriptPlan;
  audit: ContinuityAudit;
  asset: SynthesizedAudioAsset | null;
  currentTimeSec: number;
  onJumpToTime: (sec: number) => void;
}

const PAUSE_INTENT_LABELS: Record<string, string> = {
  breath_catch: 'Breath catch',
  thought_settle: 'Thought settle',
  dramatic_turn: 'Dramatic turn',
  scene_drift: 'Scene drift',
  cadence_close: 'Closing stillness',
};

export function ScriptFlowView({
  plan,
  audit,
  asset,
  currentTimeSec,
  onJumpToTime,
}: ScriptFlowViewProps) {
  const [viewMode, setViewMode] = useState<'movements' | 'prose'>('movements');

  const timings: MovementTiming[] = asset?.movementTimings ?? [];
  const activeIndex = timings.findIndex(
    (t) => currentTimeSec >= t.startSec && currentTimeSec < t.endSec,
  );

  return (
    <section
      aria-label="Continuous script and prosodic flow"
      className="bg-[#17191d] border border-[#2a2e37] rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#242830]">
        <div>
          <h3 className="text-base font-semibold text-[#f3f4f6]">Script & Prosodic Flow</h3>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#8a92a3] mt-1 font-mono tabular-nums">
            <span>{audit.wordCount} words</span>
            <span aria-hidden="true">·</span>
            <span>{audit.breathCueCount} breath cues</span>
            <span aria-hidden="true">·</span>
            <span>{audit.totalIntentionalPauseSec.toFixed(1)}s purposeful silence</span>
            <span aria-hidden="true">·</span>
            <span>Flow continuity {audit.continuityScore}/100</span>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#111214] border border-[#242830] rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('movements')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'movements'
                ? 'bg-[#232730] text-[#f3f4f6]'
                : 'text-[#8a92a3] hover:text-[#d1d5db]'
            }`}
          >
            Flow Movements
          </button>
          <button
            type="button"
            onClick={() => setViewMode('prose')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'prose'
                ? 'bg-[#232730] text-[#f3f4f6]'
                : 'text-[#8a92a3] hover:text-[#d1d5db]'
            }`}
          >
            Unbroken Copy
          </button>
        </div>
      </div>

      {/* Creative Direction Summary */}
      <div className="py-4 border-b border-[#242830] grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div>
          <p className="text-xs font-medium text-[#8a92a3] mb-1">Voice direction & arc</p>
          <p className="text-[#d1d5db] leading-relaxed">{plan.creativeDirection.arcSummary}</p>
          <p className="text-xs text-[#8a92a3] mt-2 leading-relaxed">
            {plan.creativeDirection.pacingStrategy}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#8a92a3] mb-1">Creative details added beyond prompt</p>
          <ul className="space-y-1 text-[#cbd0da] text-xs leading-relaxed">
            {plan.creativeDirection.detailsAddedBeyondPrompt.map((detail, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="text-[#e5a93c] shrink-0">—</span>
                <span>{detail}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Body View */}
      {viewMode === 'prose' ? (
        <div className="pt-5 max-w-[68ch] space-y-4 text-[15px] leading-[1.78] text-[#e5e7eb]">
          {plan.movements.map((m, idx) => {
            const isActive = activeIndex === idx;
            return (
              <p
                key={m.id}
                className={`transition-colors ${isActive ? 'text-[#f8e0b0]' : 'text-[#e2e5ea]'}`}
              >
                {m.displayText}
              </p>
            );
          })}
        </div>
      ) : (
        <div className="divide-y divide-[#242830]">
          {plan.movements.map((m, idx) => {
            const timing = timings[idx];
            const isActive = activeIndex === idx;
            return (
              <article
                key={m.id}
                className={`py-4 transition-colors ${
                  isActive ? 'bg-[#e5a93c]/[0.04] -mx-5 sm:-mx-6 px-5 sm:px-6' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono tabular-nums text-xs text-[#666d7c]">
                      0{idx + 1}
                    </span>
                    <h4 className={`text-sm font-semibold ${isActive ? 'text-[#e5a93c]' : 'text-[#f3f4f6]'}`}>
                      {m.label}
                    </h4>
                    <span className="text-xs text-[#8a92a3] capitalize">
                      {m.pace}
                    </span>
                    <span aria-hidden="true" className="text-[#4a505e]">·</span>
                    <span className="text-xs font-mono tabular-nums text-[#8a92a3]">
                      intensity {Math.round(m.emotionalIntensity * 100)}%
                    </span>
                  </div>

                  {timing && (
                    <button
                      type="button"
                      onClick={() => onJumpToTime(timing.startSec)}
                      className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#a6acb8] hover:text-[#e5a93c] transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>{timing.startSec.toFixed(1)}s</span>
                    </button>
                  )}
                </div>

                <p className="text-[15px] leading-[1.7] text-[#e5e7eb] max-w-[70ch]">
                  {m.displayText}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8a92a3]">
                  <span className="italic">{m.voiceStyle}</span>
                  <span aria-hidden="true" className="text-[#4a505e]">·</span>
                  <span className="font-mono tabular-nums text-[#c79948]">
                    {m.intentionalPauseMs} ms {PAUSE_INTENT_LABELS[m.pauseIntent] ?? m.pauseIntent}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6e7686]">{m.craftNote}</p>
              </article>
            );
          })}
        </div>
      )}

      {/* Continuity Alignment Notes */}
      {audit.warnings.length > 0 && (
        <div className="mt-4 pt-3 border-t border-[#242830] text-xs text-[#d9a441] space-y-1">
          {audit.warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
        </div>
      )}
    </section>
  );
}
