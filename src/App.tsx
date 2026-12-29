import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import {
  ContinuousAudioEngine,
  type LiveMeterSnapshot,
} from './audio/playbackEngine.ts';
import { AgiShowcase } from './components/AgiShowcase.tsx';
import { ComposerPanel } from './components/ComposerPanel.tsx';
import { EngineOverview } from './components/EngineOverview.tsx';
import { MasteringRack } from './components/MasteringRack.tsx';
import { ScriptFlowView } from './components/ScriptFlowView.tsx';
import { WaveformStage } from './components/WaveformStage.tsx';
import { AGI_DEMOS } from './engine/agiDemos.ts';
import { analyzeContinuity } from './engine/prosody.ts';
import type {
  GenerateScriptRequest,
  MasteringSettings,
  SynthesizedAudioAsset,
  VoiceScriptPlan,
} from './engine/types.ts';
import { craftContinuousScript, synthesizeVoiceMaster } from './services/api.ts';

type StudioTab = 'showcase' | 'composer' | 'engine';

const INITIAL_METER: LiveMeterSnapshot = {
  currentTimeSec: 0,
  durationSec: 0,
  isPlaying: false,
  rmsDb: -60,
  peakDb: -60,
  spectrum: new Array<number>(24).fill(0),
};

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('showcase');
  const [customPlans, setCustomPlans] = useState<VoiceScriptPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(AGI_DEMOS[0].id);
  const [assetsByPlanId, setAssetsByPlanId] = useState<Record<string, SynthesizedAudioAsset>>({});
  const [masteringByPlanId, setMasteringByPlanId] = useState<Record<string, MasteringSettings>>({});
  const [peaksByPlanId, setPeaksByPlanId] = useState<Record<string, number[]>>({});

  const [meter, setMeter] = useState<LiveMeterSnapshot>(INITIAL_METER);
  const [isCrafting, setIsCrafting] = useState(false);
  const [synthesizingPlanId, setSynthesizingPlanId] = useState<string | null>(null);
  const [isBatchRendering, setIsBatchRendering] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const engineRef = useRef<ContinuousAudioEngine | null>(null);

  const allPlans = useMemo(() => [...AGI_DEMOS, ...customPlans], [customPlans]);
  const selectedPlan = useMemo(
    () => allPlans.find((p) => p.id === selectedPlanId) ?? AGI_DEMOS[0],
    [allPlans, selectedPlanId],
  );
  const selectedAudit = useMemo(() => analyzeContinuity(selectedPlan), [selectedPlan]);
  const selectedAsset = assetsByPlanId[selectedPlan.id] ?? null;
  const selectedPeaks = peaksByPlanId[selectedPlan.id] ?? [];
  const activeMastering = masteringByPlanId[selectedPlan.id] ?? selectedPlan.masteringPreset;

  // Boot continuous audio engine once
  useEffect(() => {
    const engine = new ContinuousAudioEngine();
    engine.setCallbacks(
      (snapshot) => setMeter(snapshot),
      () => {},
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Load audio buffer into Web Audio engine whenever active plan or its rendered asset changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    if (!selectedAsset) {
      engine.stop();
      setMeter(INITIAL_METER);
      return;
    }

    let cancelled = false;
    void engine
      .loadWavBase64(selectedAsset.wavBase64, activeMastering)
      .then(({ peaks }) => {
        if (cancelled) return;
        setPeaksByPlanId((prev) => ({ ...prev, [selectedPlan.id]: peaks }));
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to decode rendered audio.');
        }
      });

    return () => {
      cancelled = true;
    };
    // Intentionally keyed on selectedAsset identity and plan id; mastering tweaks update live without reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPlan.id, selectedAsset?.generatedAt]);

  // Apply real-time DSP changes smoothly without restarting playback
  useEffect(() => {
    engineRef.current?.updateSettings(activeMastering);
  }, [activeMastering]);

  const handleSelectPlan = (plan: VoiceScriptPlan) => {
    setErrorMessage(null);
    setSelectedPlanId(plan.id);
  };

  const handleMasteringChange = (next: MasteringSettings) => {
    setMasteringByPlanId((prev) => ({ ...prev, [selectedPlan.id]: next }));
  };

  const handleResetMastering = () => {
    setMasteringByPlanId((prev) => ({
      ...prev,
      [selectedPlan.id]: { ...selectedPlan.masteringPreset },
    }));
  };

  const handleCraftScript = async (request: GenerateScriptRequest) => {
    setErrorMessage(null);
    setIsCrafting(true);
    try {
      const { plan } = await craftContinuousScript(request);
      setCustomPlans((prev) => [plan, ...prev]);
      setSelectedPlanId(plan.id);
      setActiveTab('composer');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to craft script.');
    } finally {
      setIsCrafting(false);
    }
  };

  const synthesizePlan = async (plan: VoiceScriptPlan, autoPlay = false) => {
    setErrorMessage(null);
    setSynthesizingPlanId(plan.id);
    try {
      const { asset } = await synthesizeVoiceMaster(plan, {
        ttsModel: plan.ttsModel,
        voiceName: plan.voiceName,
      });
      setAssetsByPlanId((prev) => ({ ...prev, [plan.id]: asset }));

      if (autoPlay && plan.id === selectedPlanId && engineRef.current) {
        const { peaks } = await engineRef.current.loadWavBase64(
          asset.wavBase64,
          masteringByPlanId[plan.id] ?? plan.masteringPreset,
        );
        setPeaksByPlanId((prev) => ({ ...prev, [plan.id]: peaks }));
        await engineRef.current.play(0);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Voice synthesis failed.');
    } finally {
      setSynthesizingPlanId(null);
    }
  };

  const handleRenderAllDemos = async () => {
    setErrorMessage(null);
    setIsBatchRendering(true);
    try {
      for (const demo of AGI_DEMOS) {
        if (assetsByPlanId[demo.id]) continue;
        setSynthesizingPlanId(demo.id);
        const { asset } = await synthesizeVoiceMaster(demo, {
          ttsModel: demo.ttsModel,
          voiceName: demo.voiceName,
        });
        setAssetsByPlanId((prev) => ({ ...prev, [demo.id]: asset }));
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Batch rendering stopped due to an API error.',
      );
    } finally {
      setSynthesizingPlanId(null);
      setIsBatchRendering(false);
    }
  };

  const handleTogglePlay = async () => {
    const engine = engineRef.current;
    if (!engine || !selectedAsset) return;
    if (meter.isPlaying) {
      engine.pause();
    } else {
      await engine.play();
    }
  };

  const handleRestart = () => {
    engineRef.current?.seek(0);
  };

  const handleSeek = (sec: number) => {
    engineRef.current?.seek(sec);
  };

  const handleExportWav = async () => {
    const engine = engineRef.current;
    if (!engine || !selectedAsset) return;
    setErrorMessage(null);
    setIsExporting(true);
    try {
      const blob = await engine.renderMasteredWavBlob(
        selectedAsset.wavBase64,
        activeMastering,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = selectedPlan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      a.href = url;
      a.download = `${slug}-${selectedPlan.method}-master.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to export mastered WAV.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#111214] text-[#f3f4f6] flex flex-col">
      {/* Three-zone Top Bar Contract */}
      <header className="border-b border-[#242830] bg-[#111214]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('showcase');
            }}
            className="text-xl font-bold tracking-tight text-[#f3f4f6] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Cadence
          </a>

          <nav aria-label="Primary studio sections" className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('showcase')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'showcase'
                  ? 'text-[#f3f4f6] border-[#e5a93c]'
                  : 'text-[#8a92a3] border-transparent hover:text-[#d1d5db]'
              }`}
            >
              AGI Demos
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('composer')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'composer'
                  ? 'text-[#f3f4f6] border-[#e5a93c]'
                  : 'text-[#8a92a3] border-transparent hover:text-[#d1d5db]'
              }`}
            >
              Composer
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('engine')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'engine'
                  ? 'text-[#f3f4f6] border-[#e5a93c]'
                  : 'text-[#8a92a3] border-transparent hover:text-[#d1d5db]'
              }`}
            >
              Voice Engine
            </button>
          </nav>

          <button
            type="button"
            onClick={() => {
              setActiveTab('composer');
            }}
            className="hidden sm:inline-flex px-4 py-2 text-xs font-medium text-[#f3f4f6] bg-[#1e2127] border border-[#2a2e37] rounded-lg hover:bg-[#272b34] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Voice Piece
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1280px] w-full mx-auto px-5 sm:px-6 py-7 space-y-6">
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 p-4 rounded-xl bg-[#2a1719] border border-[#5c2b30] text-sm text-[#f8b4b4]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#f07171]" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs text-[#f8b4b4]/80 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'showcase' && (
          <>
            <AgiShowcase
              selectedPlanId={selectedPlan.id}
              assetsByPlanId={assetsByPlanId}
              synthesizingPlanId={synthesizingPlanId}
              onSelectPlan={handleSelectPlan}
              onRenderAll={() => void handleRenderAllDemos()}
              isBatchRendering={isBatchRendering}
            />

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_336px] gap-6 items-start">
              <div className="space-y-6 min-w-0">
                <WaveformStage
                  plan={selectedPlan}
                  asset={selectedAsset}
                  peaks={selectedPeaks}
                  meter={meter}
                  isSynthesizing={synthesizingPlanId === selectedPlan.id}
                  isExporting={isExporting}
                  onSynthesize={() => void synthesizePlan(selectedPlan, true)}
                  onTogglePlay={() => void handleTogglePlay()}
                  onRestart={handleRestart}
                  onSeek={handleSeek}
                  onExportWav={() => void handleExportWav()}
                />
                <ScriptFlowView
                  plan={selectedPlan}
                  audit={selectedAudit}
                  asset={selectedAsset}
                  currentTimeSec={meter.currentTimeSec}
                  onJumpToTime={handleSeek}
                />
              </div>

              <MasteringRack
                settings={activeMastering}
                onChange={handleMasteringChange}
                onReset={handleResetMastering}
              />
            </div>
          </>
        )}

        {activeTab === 'composer' && (
          <div className="space-y-6">
            <ComposerPanel isCrafting={isCrafting} onCraft={(req) => void handleCraftScript(req)} />

            {customPlans.length > 0 && (
              <section aria-label="Custom crafted scripts" className="space-y-2.5">
                <h2 className="text-sm font-medium text-[#a6acb8]">Your crafted pieces</h2>
                <div className="flex flex-wrap gap-2">
                  {customPlans.map((cp) => (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => handleSelectPlan(cp)}
                      className={`px-3 py-2 text-xs rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedPlan.id === cp.id
                          ? 'bg-[#232730] border-[#e5a93c] text-[#f3f4f6]'
                          : 'bg-[#17191d] border-[#2a2e37] text-[#a6acb8] hover:border-[#3e4452]'
                      }`}
                    >
                      {cp.title} · {cp.method}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_336px] gap-6 items-start">
              <div className="space-y-6 min-w-0">
                <WaveformStage
                  plan={selectedPlan}
                  asset={selectedAsset}
                  peaks={selectedPeaks}
                  meter={meter}
                  isSynthesizing={synthesizingPlanId === selectedPlan.id}
                  isExporting={isExporting}
                  onSynthesize={() => void synthesizePlan(selectedPlan, true)}
                  onTogglePlay={() => void handleTogglePlay()}
                  onRestart={handleRestart}
                  onSeek={handleSeek}
                  onExportWav={() => void handleExportWav()}
                />
                <ScriptFlowView
                  plan={selectedPlan}
                  audit={selectedAudit}
                  asset={selectedAsset}
                  currentTimeSec={meter.currentTimeSec}
                  onJumpToTime={handleSeek}
                />
              </div>

              <MasteringRack
                settings={activeMastering}
                onChange={handleMasteringChange}
                onReset={handleResetMastering}
              />
            </div>
          </div>
        )}

        {activeTab === 'engine' && <EngineOverview />}
      </main>
    </div>
  );
}
