import type {
  ContinuityAudit,
  GenerateScriptRequest,
  SynthesizedAudioAsset,
  TtsEngineModel,
  GeminiVoiceName,
  VoiceScriptPlan,
} from '../engine/types.ts';

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (payload as { error?: string })?.error || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export async function fetchEngineHealth(): Promise<{
  ok: boolean;
  configured: boolean;
  models: { planner: string; expressiveTts: string; fastTts: string };
}> {
  const res = await fetch('/api/voice/health');
  return parseJsonOrThrow(res);
}

export async function craftContinuousScript(
  input: GenerateScriptRequest,
): Promise<{ plan: VoiceScriptPlan; audit: ContinuityAudit }> {
  const res = await fetch('/api/voice/plan-and-script', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function synthesizeVoiceMaster(
  plan: VoiceScriptPlan,
  overrides?: { ttsModel?: TtsEngineModel; voiceName?: GeminiVoiceName },
): Promise<{ asset: SynthesizedAudioAsset }> {
  const res = await fetch('/api/voice/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      plan,
      ttsModel: overrides?.ttsModel,
      voiceName: overrides?.voiceName,
    }),
  });
  return parseJsonOrThrow(res);
}
