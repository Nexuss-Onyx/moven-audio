import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DURATION_SKILLS, PURPOSE_SKILLS, RHETORICAL_SKILLS } from '../engine/skills.ts';
import type {
  DurationTarget,
  GeminiVoiceName,
  GenerateScriptRequest,
  RhetoricalMethod,
  ScriptPurpose,
  TtsEngineModel,
} from '../engine/types.ts';
import { VOICE_PROFILES, recommendVoice } from '../engine/voices.ts';

interface ComposerPanelProps {
  isCrafting: boolean;
  onCraft: (request: GenerateScriptRequest) => void;
}

const METHODS = Object.values(RHETORICAL_SKILLS);
const PURPOSES = Object.values(PURPOSE_SKILLS);
const DURATIONS = Object.values(DURATION_SKILLS);

export function ComposerPanel({ isCrafting, onCraft }: ComposerPanelProps) {
  const [idea, setIdea] = useState('');
  const [keyDetails, setKeyDetails] = useState('');
  const [customDirection, setCustomDirection] = useState('');
  const [method, setMethod] = useState<RhetoricalMethod>('narrative');
  const [purpose, setPurpose] = useState<ScriptPurpose>('product_ad');
  const [durationTarget, setDurationTarget] = useState<DurationTarget>('standard_105s');
  const [voiceName, setVoiceName] = useState<GeminiVoiceName>('Charon');
  const [ttsModel, setTtsModel] = useState<TtsEngineModel>('gemini-3.8-flash-tts');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleMethodChange = (nextMethod: RhetoricalMethod) => {
    setMethod(nextMethod);
    setVoiceName(recommendVoice(nextMethod, purpose));
  };

  const handlePurposeChange = (nextPurpose: ScriptPurpose) => {
    setPurpose(nextPurpose);
    setVoiceName(recommendVoice(method, nextPurpose));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!idea.trim()) {
      setValidationError('Enter an idea, product, or subject before crafting the script.');
      return;
    }
    setValidationError(null);
    onCraft({
      idea: idea.trim(),
      keyDetails: keyDetails.trim(),
      method,
      purpose,
      durationTarget,
      voiceName,
      ttsModel,
      customDirection: customDirection.trim() || undefined,
    });
  };

  const activeSkill = RHETORICAL_SKILLS[method];
  const activeVoice = VOICE_PROFILES.find((v) => v.name === voiceName) ?? VOICE_PROFILES[0];

  return (
    <section
      aria-label="Continuous voice script composer"
      className="bg-[#17191d] border border-[#2a2e37] rounded-xl p-5 sm:p-6"
    >
      <div className="mb-5">
        <h1 className="text-2xl font-semibold text-[#f3f4f6] tracking-tight">
          Craft a Custom Continuous Voice Piece
        </h1>
        <p className="text-sm text-[#a6acb8] mt-1">
          Supply the core idea and facts. The authoring engine enriches the piece with sensory context, breathing marks, emotional cadence, and purposeful silences — never rigid timer cuts.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="composer-idea" className="block text-xs font-medium text-[#d1d5db]">
              Core idea, product, or topic
            </label>
            <textarea
              id="composer-idea"
              rows={3}
              value={idea}
              onChange={(e) => {
                setIdea(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g., A quiet solar-powered bedside lamp designed to replace harsh blue phone screens before sleep"
              className="w-full bg-[#111214] border border-[#2a2e37] rounded-lg px-3.5 py-2.5 text-sm text-[#f3f4f6] placeholder:text-[#5c6370] focus:border-[#e5a93c] focus:outline-none resize-y"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="composer-details" className="block text-xs font-medium text-[#d1d5db]">
              Key information to weave in naturally
            </label>
            <textarea
              id="composer-details"
              rows={3}
              value={keyDetails}
              onChange={(e) => setKeyDetails(e.target.value)}
              placeholder="e.g., Warm 2200K linen-diffused light, hand-turned oak base, 14-day battery, silent dimming dial, ships plastic-free"
              className="w-full bg-[#111214] border border-[#2a2e37] rounded-lg px-3.5 py-2.5 text-sm text-[#f3f4f6] placeholder:text-[#5c6370] focus:border-[#e5a93c] focus:outline-none resize-y"
            />
          </div>
        </div>

        {/* Rhetorical Method */}
        <div className="space-y-2">
          <span className="block text-xs font-medium text-[#d1d5db]">Authoring method</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleMethodChange(m.id)}
                className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  method === m.id
                    ? 'bg-[#232730] border-[#e5a93c] text-[#f3f4f6]'
                    : 'bg-[#111214] border-[#242830] text-[#a6acb8] hover:border-[#3e4452]'
                }`}
              >
                <div className="text-sm font-medium">{m.name}</div>
                <div className="text-xs text-[#8a92a3] mt-1 leading-snug">{m.coreGoal}</div>
              </button>
            ))}
          </div>
          <p className="text-xs text-[#8a92a3] pt-0.5">
            Cadence: {activeSkill.vocalCadence}
          </p>
        </div>

        {/* Purpose, Duration, Voice, Engine */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="composer-purpose" className="block text-xs font-medium text-[#d1d5db]">
              Script purpose
            </label>
            <select
              id="composer-purpose"
              value={purpose}
              onChange={(e) => handlePurposeChange(e.target.value as ScriptPurpose)}
              className="w-full bg-[#111214] border border-[#2a2e37] rounded-lg px-3 py-2 text-sm text-[#f3f4f6] focus:border-[#e5a93c] focus:outline-none"
            >
              {PURPOSES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="composer-duration" className="block text-xs font-medium text-[#d1d5db]">
              Flow duration
            </label>
            <select
              id="composer-duration"
              value={durationTarget}
              onChange={(e) => setDurationTarget(e.target.value as DurationTarget)}
              className="w-full bg-[#111214] border border-[#2a2e37] rounded-lg px-3 py-2 text-sm text-[#f3f4f6] focus:border-[#e5a93c] focus:outline-none"
            >
              {DURATIONS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label} (~{d.targetSeconds}s)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="composer-voice" className="block text-xs font-medium text-[#d1d5db]">
              Free voice persona
            </label>
            <select
              id="composer-voice"
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value as GeminiVoiceName)}
              className="w-full bg-[#111214] border border-[#2a2e37] rounded-lg px-3 py-2 text-sm text-[#f3f4f6] focus:border-[#e5a93c] focus:outline-none"
            >
              {VOICE_PROFILES.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.register})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="composer-engine" className="block text-xs font-medium text-[#d1d5db]">
              Voice engine model
            </label>
            <select
              id="composer-engine"
              value={ttsModel}
              onChange={(e) => setTtsModel(e.target.value as TtsEngineModel)}
              className="w-full bg-[#111214] border border-[#2a2e37] rounded-lg px-3 py-2 text-sm text-[#f3f4f6] focus:border-[#e5a93c] focus:outline-none"
            >
              <option value="gemini-3.8-flash-tts">Gemini 3.8 Flash TTS (Expressive)</option>
              <option value="gemini-3.8-flash-lite-tts">Gemini 3.8 Flash-Lite TTS (Fast)</option>
            </select>
          </div>
        </div>

        <p className="text-xs text-[#8a92a3]">
          Voice tone ({activeVoice.name}): {activeVoice.timbre}. {activeVoice.deliveryCharacter}.
        </p>

        <div className="space-y-1.5">
          <label htmlFor="composer-direction" className="block text-xs font-medium text-[#d1d5db]">
            Optional tone or nuance note
          </label>
          <input
            id="composer-direction"
            type="text"
            value={customDirection}
            onChange={(e) => setCustomDirection(e.target.value)}
            placeholder="e.g., Speak like a calm late-night radio host; keep the closing line intimate and unhurried"
            className="w-full bg-[#111214] border border-[#2a2e37] rounded-lg px-3.5 py-2 text-sm text-[#f3f4f6] placeholder:text-[#5c6370] focus:border-[#e5a93c] focus:outline-none"
          />
        </div>

        {validationError && (
          <p role="alert" className="text-xs text-[#f07171]">
            {validationError}
          </p>
        )}

        <div className="flex items-center justify-end pt-2">
          <button
            type="submit"
            disabled={isCrafting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#111214] bg-[#e5a93c] rounded-lg hover:bg-[#f0b84f] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            {isCrafting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isCrafting ? 'Crafting Script...' : 'Craft & Flow Script'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
