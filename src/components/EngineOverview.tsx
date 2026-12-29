import { DURATION_SKILLS, PURPOSE_SKILLS, RHETORICAL_SKILLS } from '../engine/skills.ts';
import { VOICE_PROFILES } from '../engine/voices.ts';

export function EngineOverview() {
  const methods = Object.values(RHETORICAL_SKILLS);
  const purposes = Object.values(PURPOSE_SKILLS);
  const durations = Object.values(DURATION_SKILLS);

  return (
    <div className="space-y-6">
      <section className="bg-[#17191d] border border-[#2a2e37] rounded-xl p-5 sm:p-6">
        <h1 className="text-2xl font-semibold text-[#f3f4f6] tracking-tight">
          Voice & Audio Engine Architecture
        </h1>
        <p className="text-sm text-[#a6acb8] mt-1 max-w-[70ch]">
          Every production moves through three coupled engines: a rhetorical authoring brain that replaces robotic timer-split reads with organic breathing and purposeful silence, a Gemini 3.8 TTS continuous synthesizer with native vocal metadata, and a real-time stereo broadcast mastering chain running entirely in Web Audio.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5 pt-5 border-t border-[#242830] text-sm">
          <div>
            <h2 className="font-semibold text-[#f3f4f6]">01. Authoring & Prosody Engine</h2>
            <p className="text-xs text-[#8a92a3] mt-1.5 leading-relaxed">
              Gemini Helium governed by method-specific rhetorical skills, anti-cliché validation, breath cue placement, and intentional pause mapping across all four writing methods and four broadcast formats.
            </p>
          </div>
          <div>
            <h2 className="font-semibold text-[#f3f4f6]">02. Continuous Synthesis & Stitching</h2>
            <p className="text-xs text-[#8a92a3] mt-1.5 leading-relaxed">
              Unified single-pass rendering on Gemini 3.8 Flash TTS preserves unbroken room timbre and emotional arc. Long-form pieces (&gt;360 words) stitch cleanly with equal-power cosine crossfades and shaped silence transitions.
            </p>
          </div>
          <div>
            <h2 className="font-semibold text-[#f3f4f6]">03. Broadcast DSP Mastering Chain</h2>
            <p className="text-xs text-[#8a92a3] mt-1.5 leading-relaxed">
              80 Hz HPF, 250 Hz mud cut, warmth/presence/air shelves, 6.5 kHz de-esser, optical compression, procedural convolution reverb, sidechain-ducked atmosphere bed, and -1.2 dBTP brickwall limiter with 48 kHz WAV export.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-[#17191d] border border-[#2a2e37] rounded-xl p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-[#f3f4f6] mb-4">Four Rhetorical Authoring Skills</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {methods.map((m) => (
            <div key={m.id} className="p-4 rounded-lg bg-[#111214] border border-[#242830] space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#e5a93c]">{m.name}</h3>
              </div>
              <p className="text-xs text-[#d1d5db] leading-relaxed">{m.coreGoal}</p>
              <ul className="text-xs text-[#8a92a3] space-y-1 pt-1">
                {m.hallmarks.map((h, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-[#5c6370]">·</span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-[#6e7686] pt-2 border-t border-[#1e2127]">
                Pause craft: {m.pauseArchitecture}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#17191d] border border-[#2a2e37] rounded-xl p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-[#f3f4f6] mb-4">Free Voice Persona Catalog</h2>
          <div className="divide-y divide-[#242830]">
            {VOICE_PROFILES.map((v) => (
              <div key={v.name} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-[#f3f4f6]">{v.name}</span>
                  <span className="font-mono text-xs text-[#8a92a3]">{v.register}</span>
                </div>
                <p className="text-xs text-[#a6acb8] mt-1">{v.timbre}</p>
                <p className="text-xs text-[#6e7686] mt-0.5">{v.deliveryCharacter}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#17191d] border border-[#2a2e37] rounded-xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-[#f3f4f6] mb-3">Application Formats</h2>
            <div className="divide-y divide-[#242830]">
              {purposes.map((p) => (
                <div key={p.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="text-sm font-medium text-[#f3f4f6]">{p.name}</div>
                  <p className="text-xs text-[#8a92a3] mt-0.5">{p.summary}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#242830]">
            <h2 className="text-sm font-semibold text-[#f3f4f6] mb-2">Adaptive Flow Durations</h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {durations.map((d) => (
                <div key={d.id} className="p-2.5 rounded-md bg-[#111214] border border-[#242830]">
                  <div className="font-medium text-[#f3f4f6]">{d.label}</div>
                  <div className="font-mono tabular-nums text-[#8a92a3] mt-0.5">
                    {d.minWords}–{d.maxWords} words · ~{d.targetSeconds}s
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
