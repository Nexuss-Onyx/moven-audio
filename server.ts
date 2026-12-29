import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { AGI_DEMOS } from './src/engine/agiDemos.ts';
import {
  analyzeContinuity,
  buildGeminiTtsInputBlocks,
  countWords,
  estimatePlanDurationSec,
  mapEstimatedMovementTimings,
  stripVocalTags,
} from './src/engine/prosody.ts';
import {
  DURATION_SKILLS,
  PURPOSE_SKILLS,
  RHETORICAL_SKILLS,
  VOICE_PLAN_RESPONSE_SCHEMA,
  buildMasterSystemPrompt,
} from './src/engine/skills.ts';
import type {
  DurationTarget,
  GeminiVoiceName,
  GenerateScriptRequest,
  MovementTiming,
  ProsodicMovement,
  RhetoricalMethod,
  ScriptPurpose,
  SynthesizedAudioAsset,
  SynthesizeRequest,
  TtsEngineModel,
  VoiceScriptPlan,
} from './src/engine/types.ts';
import { VOICE_PROFILES, buildDefaultMastering } from './src/engine/voices.ts';
import {
  base64ToBytes,
  bytesToBase64,
  decodeWavToFloat32,
  encodeFloat32ToWav,
  measureLoudness,
  stitchSegmentsSeamlessly,
} from './src/engine/wav.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Shared text/planning Gemini client (server-side only)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta Gemini audio client for TTS models (gemini-3.8-flash-tts / gemini-3.8-flash-lite-tts)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VALID_METHODS: RhetoricalMethod[] = ['narrative', 'descriptive', 'expository', 'persuasive'];
const VALID_PURPOSES: ScriptPurpose[] = ['product_ad', 'lesson_lecture', 'documentary', 'informative_formal'];
const VALID_DURATIONS: DurationTarget[] = ['short_45s', 'standard_105s', 'extended_240s', 'deep_330s'];
const VALID_VOICES: GeminiVoiceName[] = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
const VALID_TTS_MODELS: TtsEngineModel[] = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      const isRetryable = status === 503 || status === 500 || status === 429;
      if (!isRetryable || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
  throw lastErr;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; message?: string; error?: { message?: string } };
  const rawMessage =
    anyErr?.error?.message || anyErr?.message || 'Unexpected error communicating with Gemini API.';
  const status = typeof anyErr?.status === 'number' && anyErr.status >= 400 && anyErr.status < 600
    ? anyErr.status
    : 500;

  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage) || status === 403) {
    return {
      status: 403,
      message: 'Gemini API key is missing or invalid. Please check your key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED/i.test(rawMessage) || status === 429) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Wait a moment or check quota in Settings > Secrets.',
    };
  }
  return { status, message: rawMessage };
}

function ensureKeyConfigured(): string | null {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    return 'GEMINI_API_KEY is not configured. Please configure it in Settings > Secrets.';
  }
  return null;
}

function normalizeMovements(rawMovements: unknown): ProsodicMovement[] {
  if (!Array.isArray(rawMovements) || rawMovements.length === 0) {
    throw new Error('Planner returned no prosodic movements.');
  }
  return rawMovements.map((item, idx) => {
    const m = item as Partial<ProsodicMovement>;
    const spokenText = String(m.spokenText ?? m.displayText ?? '').trim();
    const displayText = stripVocalTags(String(m.displayText ?? spokenText));
    const pace =
      m.pace === 'measured' || m.pace === 'conversational' || m.pace === 'flowing' || m.pace === 'brisk'
        ? m.pace
        : 'conversational';
    const pauseIntent =
      m.pauseIntent === 'breath_catch' ||
      m.pauseIntent === 'thought_settle' ||
      m.pauseIntent === 'dramatic_turn' ||
      m.pauseIntent === 'scene_drift' ||
      m.pauseIntent === 'cadence_close'
        ? m.pauseIntent
        : idx === rawMovements.length - 1
          ? 'cadence_close'
          : 'thought_settle';

    return {
      id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `mov-${idx + 1}`,
      label: typeof m.label === 'string' && m.label.trim() ? m.label.trim() : `Movement ${idx + 1}`,
      spokenText,
      displayText,
      voiceStyle:
        typeof m.voiceStyle === 'string' && m.voiceStyle.trim()
          ? m.voiceStyle.trim()
          : 'Warm, grounded, natural close-mic delivery with steady forward flow.',
      emotionalIntensity: Math.max(0.1, Math.min(1, Number(m.emotionalIntensity ?? 0.5))),
      pace,
      intentionalPauseMs: Math.max(200, Math.min(1400, Math.round(Number(m.intentionalPauseMs ?? 520)))),
      pauseIntent,
      craftNote: typeof m.craftNote === 'string' ? m.craftNote.trim() : 'Natural transition breath.',
      crossfadeMs: Math.max(20, Math.min(100, Math.round(Number(m.crossfadeMs ?? 50)))),
    };
  });
}

async function synthesizeBlock(
  movements: ProsodicMovement[],
  voiceName: GeminiVoiceName,
  ttsModel: TtsEngineModel,
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const isFlashFlagship = ttsModel === 'gemini-3.8-flash-tts';
  const inputBlocks = buildGeminiTtsInputBlocks(movements, isFlashFlagship);

  const interaction = await withRetry(() =>
    audioAi.interactions.create({
      model: ttsModel,
      input: inputBlocks,
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice: voiceName,
          },
        ],
      },
      store: false,
    }),
  );

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error(`Gemini TTS (${ttsModel}) returned no audio data.`);
  }

  const rawBytes = base64ToBytes(audio.data);
  const decoded = decodeWavToFloat32(rawBytes, 24000);
  return { samples: decoded.samples, sampleRate: decoded.sampleRate };
}

const app = express();
app.use(express.json({ limit: '4mb' }));

app.get('/api/voice/health', (_req, res) => {
  res.json({
    ok: true,
    configured: !ensureKeyConfigured(),
    models: {
      planner: 'gemini-helium',
      expressiveTts: 'gemini-3.8-flash-tts',
      fastTts: 'gemini-3.8-flash-lite-tts',
    },
  });
});

app.get('/api/voice/catalog', (_req, res) => {
  res.json({
    voices: VOICE_PROFILES,
    methods: Object.values(RHETORICAL_SKILLS),
    purposes: Object.values(PURPOSE_SKILLS),
    durations: Object.values(DURATION_SKILLS),
  });
});

app.get('/api/voice/demos', (_req, res) => {
  res.json({
    demos: AGI_DEMOS.map((plan) => ({
      plan,
      audit: analyzeContinuity(plan),
    })),
  });
});

app.post('/api/voice/plan-and-script', async (req, res) => {
  const keyErr = ensureKeyConfigured();
  if (keyErr) {
    res.status(400).json({ error: keyErr });
    return;
  }

  const body = req.body as Partial<GenerateScriptRequest>;
  const idea = String(body.idea ?? '').trim();
  const keyDetails = String(body.keyDetails ?? '').trim();
  const customDirection = String(body.customDirection ?? '').trim();

  if (!idea) {
    res.status(400).json({ error: 'Please provide a core idea or topic for the voice piece.' });
    return;
  }

  const method: RhetoricalMethod = VALID_METHODS.includes(body.method as RhetoricalMethod)
    ? (body.method as RhetoricalMethod)
    : 'narrative';
  const purpose: ScriptPurpose = VALID_PURPOSES.includes(body.purpose as ScriptPurpose)
    ? (body.purpose as ScriptPurpose)
    : 'product_ad';
  const durationTarget: DurationTarget = VALID_DURATIONS.includes(body.durationTarget as DurationTarget)
    ? (body.durationTarget as DurationTarget)
    : 'standard_105s';
  const voiceName: GeminiVoiceName = VALID_VOICES.includes(body.voiceName as GeminiVoiceName)
    ? (body.voiceName as GeminiVoiceName)
    : 'Kore';
  const ttsModel: TtsEngineModel = VALID_TTS_MODELS.includes(body.ttsModel as TtsEngineModel)
    ? (body.ttsModel as TtsEngineModel)
    : 'gemini-3.8-flash-tts';

  try {
    const systemPrompt = buildMasterSystemPrompt(method, purpose, durationTarget, voiceName);
    const userPrompt = [
      `CORE IDEA / SUBJECT:\n${idea}`,
      keyDetails ? `KEY INFORMATION TO WEAVE IN NATURALLY:\n${keyDetails}` : '',
      customDirection ? `ADDITIONAL CREATIVE DIRECTION:\n${customDirection}` : '',
      `Craft a complete, unbroken continuous-flow audio script and creative direction sheet that goes beyond the prompt with authentic human detail, natural breathing, and purposeful pauses.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemPrompt,
        input: userPrompt,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: VOICE_PLAN_RESPONSE_SCHEMA,
        },
        store: false,
      }),
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('Script architect returned empty output.');
    }

    const parsed = JSON.parse(rawText) as {
      title: string;
      subtitle: string;
      creativeDirection: VoiceScriptPlan['creativeDirection'];
      movements: unknown;
    };

    const movements = normalizeMovements(parsed.movements);
    const plan: VoiceScriptPlan = {
      id: `prod-${Date.now()}`,
      title: parsed.title || 'Untitled Voice Piece',
      subtitle: parsed.subtitle || `${RHETORICAL_SKILLS[method].name} flow for ${PURPOSE_SKILLS[purpose].name}`,
      topic: idea,
      keyDetails,
      method,
      purpose,
      durationTarget,
      voiceName,
      ttsModel,
      creativeDirection: {
        arcSummary: parsed.creativeDirection?.arcSummary ?? '',
        vocalPersona: parsed.creativeDirection?.vocalPersona ?? '',
        pacingStrategy: parsed.creativeDirection?.pacingStrategy ?? '',
        detailsAddedBeyondPrompt: Array.isArray(parsed.creativeDirection?.detailsAddedBeyondPrompt)
          ? parsed.creativeDirection.detailsAddedBeyondPrompt
          : [],
        emotionalCurve: movements.map((m) => m.emotionalIntensity),
      },
      movements,
      masteringPreset: buildDefaultMastering(method, purpose, voiceName),
      estimatedDurationSec: Number(estimatePlanDurationSec(movements).toFixed(1)),
      createdAt: new Date().toISOString(),
    };

    const audit = analyzeContinuity(plan);
    res.json({ plan, audit });
  } catch (err) {
    const formatted = formatApiError(err);
    console.error('[plan-and-script]', formatted.message);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/voice/synthesize', async (req, res) => {
  const keyErr = ensureKeyConfigured();
  if (keyErr) {
    res.status(400).json({ error: keyErr });
    return;
  }

  const body = req.body as Partial<SynthesizeRequest>;
  const plan = body.plan;
  if (!plan || !Array.isArray(plan.movements) || plan.movements.length === 0) {
    res.status(400).json({ error: 'A valid script plan with at least one movement is required.' });
    return;
  }

  const voiceName: GeminiVoiceName = VALID_VOICES.includes((body.voiceName ?? plan.voiceName) as GeminiVoiceName)
    ? ((body.voiceName ?? plan.voiceName) as GeminiVoiceName)
    : 'Kore';
  const ttsModel: TtsEngineModel = VALID_TTS_MODELS.includes((body.ttsModel ?? plan.ttsModel) as TtsEngineModel)
    ? ((body.ttsModel ?? plan.ttsModel) as TtsEngineModel)
    : 'gemini-3.8-flash-tts';

  try {
    const totalWords = plan.movements.reduce((acc, m) => acc + countWords(m.spokenText), 0);

    let finalSamples: Float32Array;
    let sampleRate = 24000;
    let synthesisMode: SynthesizedAudioAsset['synthesisMode'] = 'unified_pass';
    let movementTimings: MovementTiming[];

    if (totalWords <= 360) {
      // Single unified pass: unbroken prosodic continuity, identical acoustic timbre across movements
      const single = await synthesizeBlock(plan.movements, voiceName, ttsModel);
      finalSamples = single.samples;
      sampleRate = single.sampleRate;
      const actualSec = finalSamples.length / sampleRate;
      movementTimings = mapEstimatedMovementTimings(plan.movements, actualSec);
    } else {
      // Long-form production (>360 words): render each movement cleanly and stitch with
      // equal-power Hann/cosine crossfading + purposeful silence injection
      synthesisMode = 'stitched_movements';
      const segs = [];
      for (let i = 0; i < plan.movements.length; i++) {
        const m = plan.movements[i];
        const rendered = await synthesizeBlock([m], voiceName, ttsModel);
        sampleRate = rendered.sampleRate;
        const isLast = i === plan.movements.length - 1;
        segs.push({
          samples: rendered.samples,
          trailingSilenceMs: isLast ? Math.min(450, m.intentionalPauseMs) : m.intentionalPauseMs,
          crossfadeMs: m.crossfadeMs,
        });
      }
      const stitched = stitchSegmentsSeamlessly(segs, sampleRate);
      finalSamples = stitched.samples;
      movementTimings = stitched.boundaries.map((b, idx) => ({
        id: plan.movements[idx].id,
        label: plan.movements[idx].label,
        startSec: b.startSec,
        endSec: b.endSec,
        pauseStartSec: b.pauseStartSec,
        pauseEndSec: b.pauseEndSec,
        pauseIntent: plan.movements[idx].pauseIntent,
      }));
    }

    const metrics = measureLoudness(finalSamples, sampleRate, 1);
    const wavBytes = encodeFloat32ToWav([finalSamples], sampleRate);

    const asset: SynthesizedAudioAsset = {
      planId: plan.id,
      mimeType: 'audio/wav',
      wavBase64: bytesToBase64(wavBytes),
      sampleRate,
      durationSec: metrics.durationSec,
      ttsModel,
      voiceName,
      synthesisMode,
      movementTimings,
      metrics,
      generatedAt: new Date().toISOString(),
    };

    res.json({ asset });
  } catch (err) {
    const formatted = formatApiError(err);
    console.error('[synthesize]', formatted.message);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Mount Vite in dev or serve static build in production
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence audio engine listening on http://localhost:${PORT}`);
  });
}

void startServer();
