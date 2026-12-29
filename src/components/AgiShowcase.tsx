import { Loader2 } from 'lucide-react';
import { AGI_DEMOS } from '../engine/agiDemos.ts';
import { RHETORICAL_SKILLS } from '../engine/skills.ts';
import type {
  RhetoricalMethod,
  SynthesizedAudioAsset,
  VoiceScriptPlan,
} from '../engine/types.ts';

interface AgiShowcaseProps {
  selectedPlanId: string;
  assetsByPlanId: Record<string, SynthesizedAudioAsset>;
  synthesizingPlanId: string | null;
  onSelectPlan: (plan: VoiceScriptPlan) => void;
  onRenderAll: () => void;
  isBatchRendering: boolean;
}

export function AgiShowcase({
  selectedPlanId,
  assetsByPlanId,
  synthesizingPlanId,
  onSelectPlan,
  onRenderAll,
  isBatchRendering,
}: AgiShowcaseProps) {
  const renderedCount = AGI_DEMOS.filter((d) => Boolean(assetsByPlanId[d.id])).length;

  return (
    <section aria-label="AGI four-method showcase" className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#f3f4f6] tracking-tight">
            AGI Across Four Writing Methods
          </h1>
          <p className="text-sm text-[#a6acb8] mt-1">
            Four complete, continuous voice pieces on Artificial General Intelligence — each crafted with its own rhetorical engine, free voice persona, breathing rhythm, and acoustic space.
          </p>
        </div>

        <button
          type="button"
          onClick={onRenderAll}
          disabled={isBatchRendering || Boolean(synthesizingPlanId)}
          className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#f3f4f6] bg-[#1e2127] border border-[#2a2e37] rounded-lg hover:bg-[#272b34] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isBatchRendering && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e5a93c]" />}
          <span>
            {isBatchRendering
              ? 'Rendering all four...'
              : renderedCount === 4
                ? 'All 4 Masters Ready'
                : `Render All 4 (${renderedCount}/4)`}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {AGI_DEMOS.map((demo) => {
          const skill = RHETORICAL_SKILLS[demo.method as RhetoricalMethod];
          const isSelected = selectedPlanId === demo.id;
          const asset = assetsByPlanId[demo.id];
          const isBusy = synthesizingPlanId === demo.id;

          return (
            <button
              key={demo.id}
              type="button"
              onClick={() => onSelectPlan(demo)}
              aria-pressed={isSelected}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between min-h-[144px] ${
                isSelected
                  ? 'bg-[#1d2027] border-[#e5a93c]'
                  : 'bg-[#17191d] border-[#2a2e37] hover:border-[#3e4452]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={isSelected ? 'text-[#e5a93c] font-semibold' : 'text-[#a6acb8] font-medium'}>
                    {skill.name}
                  </span>
                  <span className="font-mono tabular-nums text-[#8a92a3]">
                    {isBusy
                      ? 'Rendering...'
                      : asset
                        ? `${Math.round(asset.durationSec)}s ready`
                        : `~${Math.round(demo.estimatedDurationSec)}s`}
                  </span>
                </div>
                <h2 className="text-[15px] font-semibold text-[#f3f4f6] mt-2 leading-snug">
                  {demo.title}
                </h2>
                <p className="text-xs text-[#8a92a3] mt-1.5 leading-relaxed line-clamp-2">
                  {skill.coreGoal}
                </p>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#242830] flex items-center justify-between text-[11px] font-mono text-[#8a92a3]">
                <span>{demo.voiceName}</span>
                <span>{demo.masteringPreset.space.replace('_', ' ')}</span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
