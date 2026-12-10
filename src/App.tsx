import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Compass,
  Languages,
  MoveRight,
  Pause,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  Lang,
  Mod1SubView,
  Mod3SubView,
  ModuleId,
  MotionType,
  PathPreset,
  ReferenceFrame,
  copy,
} from './i18n';
import { ProgressiveSlider } from './components/ProgressiveSlider';
import { Module1Canvas } from './components/Module1Canvas';
import { Module2Canvas } from './components/Module2Canvas';
import { FrozenVectorSnapshot, Module3Canvas } from './components/Module3Canvas';
import { Point2D, computeModule2State, formatDirectionText } from './utils/module2Math';

const DEFAULT_WAYPOINTS: [Point2D, Point2D, Point2D] = [
  { x: 18, y: 20 },
  { x: 64, y: 62 },
  { x: 82, y: 26 },
];

export default function App() {
  const [lang, setLang] = useState<Lang>('bn');
  const [activeModule, setActiveModule] = useState<ModuleId>(1);

  // Module 1 State
  const [mod1SubView, setMod1SubView] = useState<Mod1SubView>('relativity');
  const [refFrame, setRefFrame] = useState<ReferenceFrame>('observerC');
  const [trainSpeed, setTrainSpeed] = useState<number>(15);
  const [showRelVectors, setShowRelVectors] = useState<boolean>(true);
  const [motionType, setMotionType] = useState<MotionType>('linear');
  const [simSpeed, setSimSpeed] = useState<number>(1.0);
  const [mod1Playing, setMod1Playing] = useState<boolean>(true);
  const [mod1ResetToken, setMod1ResetToken] = useState<number>(0);

  // Module 2 State
  const [pathPreset, setPathPreset] = useState<PathPreset>('lpath');
  const [mod2Progress, setMod2Progress] = useState<number>(1.0); // Start showing full L-path 40-30-50 insight immediately
  const [circleRadius, setCircleRadius] = useState<number>(25);
  const [waypoints, setWaypoints] = useState<[Point2D, Point2D, Point2D]>(DEFAULT_WAYPOINTS);
  const [mod2Playing, setMod2Playing] = useState<boolean>(false);

  // Module 3 State
  const [mod3SubView, setMod3SubView] = useState<Mod3SubView>('circular');
  const [carSpeed, setCarSpeed] = useState<number>(12);
  const [trackRadius, setTrackRadius] = useState<number>(30);
  const [showAccel, setShowAccel] = useState<boolean>(true);
  const [mod3Playing, setMod3Playing] = useState<boolean>(true);
  const [frozenSnapshot, setFrozenSnapshot] = useState<FrozenVectorSnapshot | null>(null);
  const liveAngleRef = useRef<number>(0);
  const [liveVelAngleDeg, setLiveVelAngleDeg] = useState<number>(90);
  const [livePosAngleRad, setLivePosAngleRad] = useState<number>(0);
  const [roundTripTime, setRoundTripTime] = useState<number>(2.0); // Start at full 2.0 hr round-trip proof (0 avg vel!)
  const [roundTripPlaying, setRoundTripPlaying] = useState<boolean>(false);

  const t = copy[lang];

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Module 2 smooth Auto-Play animation
  useEffect(() => {
    if (!mod2Playing || activeModule !== 2) return;
    let rafId = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setMod2Progress((prev) => {
        const next = prev + dt * 0.22;
        if (next >= 1) {
          setMod2Playing(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [mod2Playing, activeModule]);

  // Module 3 Round-Trip smooth Auto-Play animation
  useEffect(() => {
    if (!roundTripPlaying || activeModule !== 3 || mod3SubView !== 'roundtrip') return;
    let rafId = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setRoundTripTime((prev) => {
        const next = prev + dt * 0.42;
        if (next >= 2.0) {
          setRoundTripPlaying(false);
          return 2.0;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [roundTripPlaying, activeModule, mod3SubView]);

  const handleLiveAngleTick = useCallback((velDeg: number, posRad: number) => {
    setLiveVelAngleDeg(velDeg);
    setLivePosAngleRad(posRad);
  }, []);

  // Global Reset button resets current active module cleanly
  const handleReset = () => {
    if (activeModule === 1) {
      setRefFrame('observerC');
      setTrainSpeed(15);
      setShowRelVectors(true);
      setSimSpeed(1.0);
      setMod1Playing(true);
      setMod1ResetToken((n) => n + 1);
    } else if (activeModule === 2) {
      setMod2Playing(false);
      setCircleRadius(25);
      setWaypoints(DEFAULT_WAYPOINTS);
      setMod2Progress(pathPreset === 'circle' ? 0.5 : 1.0);
    } else {
      setCarSpeed(12);
      setTrackRadius(30);
      setShowAccel(true);
      setFrozenSnapshot(null);
      setMod3Playing(true);
      liveAngleRef.current = 0;
      setRoundTripPlaying(false);
      setRoundTripTime(2.0);
    }
  };

  // Module 2 live computed telemetry
  const mod2Data = useMemo(
    () => computeModule2State(pathPreset, mod2Progress, circleRadius, waypoints),
    [pathPreset, mod2Progress, circleRadius, waypoints]
  );

  // Module 3 computed delta-v when frozen snapshot is present
  const mod3DeltaV = useMemo(() => {
    if (!frozenSnapshot) return null;
    const v1Rad = frozenSnapshot.posAngleRad + Math.PI / 2;
    const v2Rad = livePosAngleRad + Math.PI / 2;
    const vx1 = frozenSnapshot.speed * Math.cos(v1Rad);
    const vy1 = frozenSnapshot.speed * Math.sin(v1Rad);
    const vx2 = carSpeed * Math.cos(v2Rad);
    const vy2 = carSpeed * Math.sin(v2Rad);
    return Math.hypot(vx2 - vx1, vy2 - vy1);
  }, [frozenSnapshot, livePosAngleRad, carSpeed]);

  // Module 3 Round-Trip live computed telemetry
  const roundTripTelemetry = useMemo(() => {
    const time = Math.max(0, Math.min(2, roundTripTime));
    const isReturn = time > 1.0;
    const distKm = time * 60;
    const dispKm = Math.max(0, isReturn ? 60 - (time - 1.0) * 60 : time * 60);
    const avgSpeed = time > 0.005 ? distKm / time : 0;
    const avgVel = time > 0.005 ? dispKm / time : 0;
    return { time, isReturn, distKm, dispKm, avgSpeed, avgVel };
  }, [roundTripTime]);

  // Module 1 Relativity subject rows
  const relativityRows = useMemo(() => {
    const v = trainSpeed;
    const isC = refFrame === 'observerC';
    const subjects = t.mod1.subjects;
    return [
      { key: 'train', name: subjects.train, vRel: isC ? v : 0 },
      { key: 'passengerA', name: subjects.passengerA, vRel: isC ? v : 0 },
      { key: 'passengerB', name: subjects.passengerB, vRel: isC ? v : 0 },
      { key: 'book', name: subjects.book, vRel: isC ? v : 0 },
      { key: 'observerC', name: subjects.observerC, vRel: isC ? 0 : -v },
      { key: 'tree', name: subjects.tree, vRel: isC ? 0 : -v },
    ];
  }, [trainSpeed, refFrame, t]);

  const handleCaptureSnapshot = () => {
    const posRad = liveAngleRef.current;
    const velDeg = (((posRad + Math.PI / 2) * 180) / Math.PI + 360) % 360;
    setFrozenSnapshot({
      posAngleRad: posRad,
      velAngleDeg: velDeg,
      speed: carSpeed,
    });
  };

  const handleToggleMod2Play = () => {
    if (mod2Playing) {
      setMod2Playing(false);
    } else {
      if (mod2Progress >= 0.99) setMod2Progress(0);
      setMod2Playing(true);
    }
  };

  const handleToggleRoundTripPlay = () => {
    if (roundTripPlaying) {
      setRoundTripPlaying(false);
    } else {
      if (roundTripTime >= 1.99) setRoundTripTime(0);
      setRoundTripPlaying(true);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-sky-50 text-slate-950 overflow-x-hidden lg:overflow-hidden">
      {/* TOP NAVIGATION & BRANDING BAR */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-sky-200 px-4 py-2.5 shadow-xs">
        <div className="max-w-[1920px] mx-auto flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
          {/* Left: Dynamic Studio Title */}
          <div className="flex items-center gap-2.5 min-w-0 shrink">
            <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Compass className="w-4.5 h-4.5" />
            </div>
            <h1 className="text-[15px] sm:text-[16px] font-bold tracking-tight text-slate-950 truncate">
              {t.studioTitle}
            </h1>
          </div>

          {/* Center: 3 Interactive Lab Mode Tabs (Pill Navigation) */}
          <nav
            aria-label="Physics Lab Modules"
            className="order-3 xl:order-2 w-full xl:w-auto flex items-center gap-1 p-1 bg-sky-50 border border-sky-200 rounded-full overflow-x-auto"
          >
            {([1, 2, 3] as ModuleId[]).map((id) => {
              const active = activeModule === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveModule(id)}
                  className={`flex-1 xl:flex-none px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/80'
                  }`}
                >
                  <span className="hidden 2xl:inline">{t.tabs[id]}</span>
                  <span className="2xl:hidden">{t.tabsShort[id]}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Language Switcher, Reset Button & Bold Red Institution Badge */}
          <div className="order-2 xl:order-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-slate-900 border border-sky-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Switch Language"
            >
              <Languages className="w-3.5 h-3.5 text-sky-700" />
              {t.langToggle}
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-sky-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
              {t.reset}
            </button>

            <span className="bg-rose-50 border border-rose-300 text-rose-600 font-extrabold px-3 py-1 rounded-full text-sm whitespace-nowrap shrink-0">
              উদ্ভাস
            </span>
          </div>
        </div>
      </header>

      {/* GLOBAL 3-COLUMN SCIENTIFIC WORKBENCH */}
      <main className="flex-1 min-h-0 max-w-[1920px] w-full mx-auto grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)_330px] gap-4 p-4">
        {/* LEFT VERTICAL SIDEBAR (Fixed 340px width on desktop) */}
        <aside className="bg-white/95 backdrop-blur-sm border border-sky-200 shadow-sm rounded-2xl p-4 flex flex-col gap-4 lg:overflow-y-auto studio-scroll">
          <div className="flex items-center justify-between pb-2.5 border-b border-sky-100">
            <h2 className="text-sm font-bold text-slate-950">{t.controlsTitle}</h2>
            <span className="text-xs font-medium text-sky-700">
              {activeModule === 1 ? '01' : activeModule === 2 ? '02' : '03'} / 03
            </span>
          </div>

          {/* MODULE 1 CONTROLS */}
          {activeModule === 1 && (
            <div className="space-y-5">
              {/* Sub-View Switcher */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">{t.mod1.subViewLabel}</p>
                <div className="grid grid-cols-1 gap-1.5 p-1 bg-sky-50 border border-sky-200 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setMod1SubView('relativity')}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                      mod1SubView === 'relativity'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-800 hover:bg-white'
                    }`}
                  >
                    {t.mod1.subRelativity}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMod1SubView('motions')}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                      mod1SubView === 'motions'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-800 hover:bg-white'
                    }`}
                  >
                    {t.mod1.subMotions}
                  </button>
                </div>
              </div>

              {mod1SubView === 'relativity' ? (
                <>
                  {/* Reference Frame Camera Selector */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-600">{t.mod1.frameLabel}</p>
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setRefFrame('observerC')}
                        className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          refFrame === 'observerC'
                            ? 'bg-sky-50 border-sky-500 ring-1 ring-sky-500/30'
                            : 'bg-white border-sky-200 hover:border-sky-300'
                        }`}
                      >
                        <div className="text-[13px] font-bold text-slate-950">{t.mod1.frameObserverC}</div>
                        <div className="text-xs text-slate-600 mt-0.5">{t.mod1.frameObserverCSub}</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRefFrame('passengerA')}
                        className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          refFrame === 'passengerA'
                            ? 'bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600/30'
                            : 'bg-white border-sky-200 hover:border-sky-300'
                        }`}
                      >
                        <div className="text-[13px] font-bold text-slate-950">{t.mod1.framePassengerA}</div>
                        <div className="text-xs text-slate-600 mt-0.5">{t.mod1.framePassengerASub}</div>
                      </button>
                    </div>
                  </div>

                  {/* Train Velocity Progressive Deep-Green Slider */}
                  <ProgressiveSlider
                    label={t.mod1.trainSpeed}
                    value={trainSpeed}
                    min={0}
                    max={30}
                    step={1}
                    unit="m/s"
                    ticks={[
                      { value: 0, label: '0' },
                      { value: 10, label: '10' },
                      { value: 20, label: '20' },
                      { value: 30, label: '30 m/s' },
                    ]}
                    onChange={setTrainSpeed}
                  />

                  {/* Show Velocity Vectors Toggle */}
                  <label className="flex items-center justify-between gap-3 py-2 border-t border-sky-100 cursor-pointer">
                    <span className="text-[13px] font-medium text-slate-800">{t.mod1.showVectors}</span>
                    <input
                      type="checkbox"
                      checked={showRelVectors}
                      onChange={(e) => setShowRelVectors(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                    />
                  </label>
                </>
              ) : (
                <>
                  {/* 5 Types of Motion Selector */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-600">{t.mod1.motionTypeLabel}</p>
                    <div className="space-y-1.5">
                      {(['linear', 'rotational', 'translational', 'periodic', 'shm'] as MotionType[]).map(
                        (mKey, index) => {
                          const info = t.mod1.motions[mKey];
                          const active = motionType === mKey;
                          return (
                            <button
                              key={mKey}
                              type="button"
                              onClick={() => setMotionType(mKey)}
                              className={`w-full px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                active
                                  ? 'bg-emerald-50 border-emerald-600 text-slate-950'
                                  : 'bg-white border-sky-200 text-slate-800 hover:bg-sky-50/70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] font-bold">
                                  {index + 1}. {info.name}
                                </span>
                                <span className="font-mono-num text-[11px] font-semibold text-emerald-700">
                                  {info.formula}
                                </span>
                              </div>
                              <div className="text-xs text-slate-600 mt-0.5">{info.subtitle}</div>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>

                  {/* Animation Speed Slider */}
                  <ProgressiveSlider
                    label={t.mod1.simSpeed}
                    value={simSpeed}
                    min={0.25}
                    max={2.5}
                    step={0.25}
                    formatValue={(v) => `${v.toFixed(2)}×`}
                    onChange={setSimSpeed}
                  />
                </>
              )}

              {/* Playback Controls */}
              <div className="pt-2 border-t border-sky-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMod1Playing((p) => !p)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {mod1Playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {mod1Playing ? t.pause : t.play}
                </button>
              </div>
            </div>
          )}

          {/* MODULE 2 CONTROLS */}
          {activeModule === 2 && (
            <div className="space-y-5">
              {/* Path Preset Selector */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">{t.mod2.presetLabel}</p>
                <div className="space-y-1.5">
                  {(['lpath', 'circle', 'backforth', 'freedrag'] as PathPreset[]).map((pKey) => {
                    const active = pathPreset === pKey;
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => {
                          setPathPreset(pKey);
                          setMod2Playing(false);
                          if (pKey === 'circle') setMod2Progress(0.5); // 180 deg half circle
                          else setMod2Progress(1.0);
                        }}
                        className={`w-full px-3 py-2.5 rounded-xl border text-left text-[13px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-50 border-emerald-600 text-slate-950'
                            : 'bg-white border-sky-200 text-slate-800 hover:bg-sky-50/70'
                        }`}
                      >
                        {t.mod2.presets[pKey]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Free Drag Helper Hint */}
              {pathPreset === 'freedrag' && (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-slate-700 leading-relaxed">
                  {t.mod2.dragHint}
                </div>
              )}

              {/* Progress / Angle Progressive Slider */}
              {pathPreset === 'circle' ? (
                <>
                  <ProgressiveSlider
                    label={t.mod2.angleLabel}
                    value={Math.round(mod2Progress * 360)}
                    min={0}
                    max={360}
                    step={1}
                    formatValue={(deg) => `${deg}°`}
                    ticks={[
                      { value: 0, label: '0°' },
                      { value: 90, label: '90°' },
                      { value: 180, label: '180°' },
                      { value: 270, label: '270°' },
                      { value: 360, label: '360°' },
                    ]}
                    onChange={(deg) => {
                      setMod2Playing(false);
                      setMod2Progress(deg / 360);
                    }}
                  />

                  <ProgressiveSlider
                    label={t.mod2.radiusLabel}
                    value={circleRadius}
                    min={10}
                    max={32}
                    step={1}
                    unit="m"
                    onChange={setCircleRadius}
                  />

                  {/* Quick Jump Checkpoints for Circle */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-600">{t.mod2.quickJumps}</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { deg: 90, label: '90° (¼)' },
                        { deg: 180, label: '180° (½)' },
                        { deg: 360, label: '360° (Full)' },
                      ].map((jump) => (
                        <button
                          key={jump.deg}
                          type="button"
                          onClick={() => {
                            setMod2Playing(false);
                            setMod2Progress(jump.deg / 360);
                          }}
                          className="px-2 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-emerald-50 hover:border-emerald-400 text-xs font-semibold text-slate-800 transition-colors cursor-pointer font-mono-num"
                        >
                          {jump.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <ProgressiveSlider
                  label={t.mod2.progressLabel}
                  value={Math.round(mod2Progress * 100)}
                  min={0}
                  max={100}
                  step={1}
                  formatValue={(pct) => `${pct}%`}
                  ticks={[
                    { value: 0, label: '0%' },
                    { value: 50, label: '50%' },
                    { value: 100, label: '100%' },
                  ]}
                  onChange={(pct) => {
                    setMod2Playing(false);
                    setMod2Progress(pct / 100);
                  }}
                />
              )}

              {/* Play / Pause Rover Button */}
              <div className="pt-2 border-t border-sky-100">
                <button
                  type="button"
                  onClick={handleToggleMod2Play}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {mod2Playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {mod2Playing ? t.pause : t.play}
                </button>
              </div>
            </div>
          )}

          {/* MODULE 3 CONTROLS */}
          {activeModule === 3 && (
            <div className="space-y-5">
              {/* Sub-View Mode Selector */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">{t.mod3.modeLabel}</p>
                <div className="grid grid-cols-1 gap-1.5 p-1 bg-sky-50 border border-sky-200 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setMod3SubView('circular')}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                      mod3SubView === 'circular'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-800 hover:bg-white'
                    }`}
                  >
                    {t.mod3.modeCircular}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMod3SubView('roundtrip')}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                      mod3SubView === 'roundtrip'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-800 hover:bg-white'
                    }`}
                  >
                    {t.mod3.modeRoundTrip}
                  </button>
                </div>
              </div>

              {mod3SubView === 'circular' ? (
                <>
                  <ProgressiveSlider
                    label={t.mod3.carSpeed}
                    value={carSpeed}
                    min={2}
                    max={25}
                    step={1}
                    unit="m/s"
                    ticks={[
                      { value: 2, label: '2' },
                      { value: 12, label: '12' },
                      { value: 25, label: '25 m/s' },
                    ]}
                    onChange={setCarSpeed}
                  />

                  <ProgressiveSlider
                    label={t.mod3.trackRadius}
                    value={trackRadius}
                    min={15}
                    max={50}
                    step={1}
                    unit="m"
                    ticks={[
                      { value: 15, label: '15 m' },
                      { value: 30, label: '30 m' },
                      { value: 50, label: '50 m' },
                    ]}
                    onChange={setTrackRadius}
                  />

                  <label className="flex items-center justify-between gap-3 py-2 border-t border-sky-100 cursor-pointer">
                    <span className="text-[13px] font-medium text-slate-800">{t.mod3.showAccel}</span>
                    <input
                      type="checkbox"
                      checked={showAccel}
                      onChange={(e) => setShowAccel(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                    />
                  </label>

                  {/* Freeze Instantaneous Vector Snapshot Controls */}
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCaptureSnapshot}
                      className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-amber-700 shrink-0" />
                      {t.mod3.freezeBtn}
                    </button>

                    {frozenSnapshot && (
                      <button
                        type="button"
                        onClick={() => setFrozenSnapshot(null)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t.mod3.clearFreeze}
                      </button>
                    )}
                  </div>

                  {/* Play / Pause */}
                  <div className="pt-2 border-t border-sky-100">
                    <button
                      type="button"
                      onClick={() => setMod3Playing((p) => !p)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      {mod3Playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {mod3Playing ? t.pause : t.play}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Round Trip Time Progress Slider */}
                  <ProgressiveSlider
                    label={t.mod3.roundTripProgress}
                    value={Number(roundTripTime.toFixed(2))}
                    min={0}
                    max={2}
                    step={0.02}
                    formatValue={(hr) => `${hr.toFixed(2)} hr`}
                    ticks={[
                      { value: 0, label: '0 hr (A)' },
                      { value: 1, label: '1 hr (B)' },
                      { value: 2, label: '2 hr (A)' },
                    ]}
                    onChange={(hr) => {
                      setRoundTripPlaying(false);
                      setRoundTripTime(hr);
                    }}
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRoundTripPlaying(false);
                        setRoundTripTime(1.0);
                      }}
                      className="px-2.5 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-emerald-50 hover:border-emerald-400 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                    >
                      {t.mod3.outboundLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRoundTripPlaying(false);
                        setRoundTripTime(2.0);
                      }}
                      className="px-2.5 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-emerald-50 hover:border-emerald-400 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                    >
                      {t.mod3.returnLabel}
                    </button>
                  </div>

                  <div className="pt-2 border-t border-sky-100">
                    <button
                      type="button"
                      onClick={handleToggleRoundTripPlay}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      {roundTripPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {roundTripPlaying ? t.pause : t.play}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </aside>

        {/* CENTER CANVAS STAGE (Flexible Width, High-DPI 60 FPS) */}
        <section className="bg-white/95 backdrop-blur-sm border border-sky-200 shadow-sm rounded-2xl p-3 flex flex-col min-h-[470px] lg:min-h-0">
          {/* Minimal Clean Stage Header Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2 border-b border-sky-100 px-1">
            <div className="text-sm font-bold text-slate-950">
              {activeModule === 1
                ? mod1SubView === 'relativity'
                  ? t.mod1.subRelativity
                  : `${t.mod1.motions[motionType].name} — ${t.mod1.motions[motionType].subtitle}`
                : activeModule === 2
                ? t.mod2.presets[pathPreset]
                : mod3SubView === 'circular'
                ? t.mod3.modeCircular
                : t.mod3.modeRoundTrip}
            </div>

            {activeModule === 2 && (
              <div className="flex items-center gap-4 text-xs font-medium text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-0.5 border-t-2 border-dashed border-amber-600" />
                  {t.mod2.legendDistance}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-emerald-600" />
                  {t.mod2.legendDisplacement}
                </span>
              </div>
            )}

            {activeModule === 3 && mod3SubView === 'circular' && (
              <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                {t.mod3.statusBadgeUniformNonUniform}
              </span>
            )}
          </div>

          {/* Interactive 60 FPS HTML5 Canvas Container */}
          <div className="relative flex-1 min-h-[410px] rounded-xl overflow-hidden border border-sky-100 bg-slate-50">
            {activeModule === 1 && (
              <Module1Canvas
                lang={lang}
                subView={mod1SubView}
                frame={refFrame}
                trainSpeed={trainSpeed}
                showVectors={showRelVectors}
                motionType={motionType}
                simSpeed={simSpeed}
                isPlaying={mod1Playing}
                resetToken={mod1ResetToken}
              />
            )}

            {activeModule === 2 && (
              <Module2Canvas
                lang={lang}
                preset={pathPreset}
                progress={mod2Progress}
                circleRadius={circleRadius}
                waypoints={waypoints}
                onWaypointsChange={setWaypoints}
              />
            )}

            {activeModule === 3 && (
              <Module3Canvas
                lang={lang}
                subView={mod3SubView}
                carSpeed={carSpeed}
                trackRadius={trackRadius}
                showAccel={showAccel}
                isPlaying={mod3Playing}
                frozenSnapshot={frozenSnapshot}
                liveAngleRef={liveAngleRef}
                onLiveAngleTick={handleLiveAngleTick}
                roundTripTime={roundTripTime}
              />
            )}
          </div>
        </section>

        {/* RIGHT TELEMETRY PANEL (Fixed 330px width on desktop) */}
        <aside className="bg-white/95 backdrop-blur-sm border border-sky-200 shadow-sm rounded-2xl p-4 flex flex-col gap-4 lg:overflow-y-auto studio-scroll">
          <div className="flex items-center justify-between pb-2.5 border-b border-sky-100">
            <h2 className="text-sm font-bold text-slate-950">{t.telemetryTitle}</h2>
            <MoveRight className="w-4 h-4 text-emerald-600" />
          </div>

          {/* MODULE 1 TELEMETRY */}
          {activeModule === 1 && mod1SubView === 'relativity' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-700 mb-2">{t.mod1.relativityTableTitle}</h3>
                <div className="border border-sky-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-sky-50 text-slate-700 border-b border-sky-200">
                      <tr>
                        <th className="text-left font-semibold py-2 px-2.5">{t.mod1.subjectCol}</th>
                        <th className="text-right font-semibold py-2 px-2">{t.mod1.velCol}</th>
                        <th className="text-right font-semibold py-2 px-2.5">{t.mod1.stateCol}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100">
                      {relativityRows.map((row) => {
                        const atRest = row.vRel === 0;
                        const sign = row.vRel > 0 ? '+' : '';
                        return (
                          <tr key={row.key} className="bg-white">
                            <td className="py-2 px-2.5 font-medium text-slate-900">{row.name}</td>
                            <td className="py-2 px-2 text-right font-mono-num font-bold text-slate-900">
                              {sign}
                              {row.vRel} m/s
                            </td>
                            <td className="py-2 px-2.5 text-right font-semibold">
                              <span className={atRest ? 'text-slate-500' : 'text-emerald-700'}>
                                {atRest ? t.mod1.stateRest : t.mod1.stateMotion}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200 space-y-1.5">
                <div className="text-xs font-bold text-sky-900">{t.mod1.insightTitle}</div>
                <p className="text-[13px] text-slate-800 leading-relaxed">
                  {trainSpeed === 0
                    ? t.mod1.insightZeroSpeed
                    : refFrame === 'observerC'
                    ? t.mod1.insightObserverC
                    : t.mod1.insightPassengerA}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-1">
                <div className="text-xs font-bold text-emerald-900">{t.mod1.keyLawTitle}</div>
                <p className="text-[13px] text-emerald-950 leading-relaxed">{t.mod1.keyLawText}</p>
              </div>
            </div>
          )}

          {activeModule === 1 && mod1SubView === 'motions' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <div className="text-xs font-semibold text-emerald-800">{t.mod1.motions[motionType].subtitle}</div>
                <div className="text-base font-bold text-slate-950">{t.mod1.motions[motionType].name}</div>
                <div className="font-mono-num text-sm font-bold text-emerald-700 pt-1">
                  {t.mod1.motions[motionType].formula}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-700">
                  {lang === 'bn' ? 'বৈজ্ঞানিক সংজ্ঞা' : 'Definition'}
                </div>
                <p className="text-[13px] text-slate-800 leading-relaxed">{t.mod1.motions[motionType].desc}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-1">
                <div className="text-xs font-bold text-sky-900">
                  {lang === 'bn' ? 'বাস্তব উদাহরণ' : 'Real-World Examples'}
                </div>
                <p className="text-[13px] text-slate-800 leading-relaxed">{t.mod1.motions[motionType].example}</p>
              </div>
            </div>
          )}

          {/* MODULE 2 TELEMETRY */}
          {activeModule === 2 && (
            <div className="space-y-4">
              {/* Scalar Distance Card */}
              <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-1">
                <div className="text-xs font-semibold text-amber-900">{t.mod2.scalarLabel}</div>
                <div className="font-mono-num text-2xl font-bold text-amber-800">
                  {mod2Data.distance.toFixed(2)} <span className="text-sm font-semibold">m</span>
                </div>
                <div className="text-[11px] font-medium text-amber-800/90">{t.mod2.scalarTag}</div>
              </div>

              {/* Vector Displacement Card */}
              <div className="p-3.5 rounded-xl bg-emerald-50/85 border border-emerald-200 space-y-1.5">
                <div className="text-xs font-semibold text-emerald-900">{t.mod2.vectorLabel}</div>
                <div className="font-mono-num text-2xl font-bold text-emerald-800">
                  {mod2Data.displacement.toFixed(2)} <span className="text-sm font-semibold">m</span>
                </div>
                <div className="text-[11px] font-medium text-emerald-800/90">{t.mod2.vectorTag}</div>
                <div className="pt-1.5 mt-1 border-t border-emerald-200/80 flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium">{t.mod2.directionLabel}</span>
                  <span className="font-mono-num font-bold text-emerald-900">
                    {formatDirectionText(lang, mod2Data.displacement, mod2Data.angleDeg)}
                  </span>
                </div>
              </div>

              {/* Ratio |s| / d Proof Bar */}
              <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">{t.mod2.ratioLabel}</span>
                  <span className="font-mono-num font-bold text-sky-900">
                    {mod2Data.distance < 0.05 ? '—' : mod2Data.ratio.toFixed(3)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-sky-200/70 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-150"
                    style={{ width: `${Math.min(100, Math.max(0, mod2Data.ratio * 100))}%` }}
                  />
                </div>
                <div className="text-xs font-semibold text-slate-800 leading-snug">
                  {mod2Data.distance < 0.05
                    ? t.mod2.statusStart
                    : mod2Data.displacement < 0.05
                    ? t.mod2.statusZero
                    : Math.abs(mod2Data.displacement - mod2Data.distance) < 0.15
                    ? t.mod2.statusEqual
                    : t.mod2.statusLess}
                </div>
              </div>

              {/* Geometric Formula Breakdown */}
              <div className="p-3.5 rounded-xl bg-white border border-sky-200 space-y-1.5">
                <div className="text-xs font-bold text-slate-700">{t.mod2.formulaTitle}</div>
                <div className="font-mono-num text-xs text-slate-800 space-y-1">
                  <div>
                    Δx = {mod2Data.dx >= 0 ? '+' : ''}
                    {mod2Data.dx.toFixed(1)} m, &nbsp;Δy = {mod2Data.dy >= 0 ? '+' : ''}
                    {mod2Data.dy.toFixed(1)} m
                  </div>
                  <div className="font-bold text-emerald-700">
                    |s⃗| = √(Δx² + Δy²) = {mod2Data.displacement.toFixed(2)} m
                  </div>
                  <div className="text-[11px] text-slate-500 pt-0.5">{t.mod2.inequalityProof}</div>
                </div>
              </div>
            </div>
          )}

          {/* MODULE 3 TELEMETRY */}
          {activeModule === 3 && mod3SubView === 'circular' && (
            <div className="space-y-4">
              {/* Instantaneous Speed vs Velocity Direction */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200">
                  <div className="text-[11px] font-semibold text-amber-900">{t.mod3.instSpeedLabel}</div>
                  <div className="font-mono-num text-xl font-bold text-amber-800 mt-1">
                    {carSpeed.toFixed(1)} <span className="text-xs">m/s</span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/85 border border-emerald-200">
                  <div className="text-[11px] font-semibold text-emerald-900">{t.mod3.velAngleLabel}</div>
                  <div className="font-mono-num text-xl font-bold text-emerald-800 mt-1">
                    {liveVelAngleDeg.toFixed(0)}°
                  </div>
                </div>
              </div>

              {/* Centripetal Acceleration Readout */}
              <div className="p-3.5 rounded-xl bg-rose-50/75 border border-rose-200 space-y-1">
                <div className="text-xs font-semibold text-rose-900">{t.mod3.centripetalLabel}</div>
                <div className="font-mono-num text-lg font-bold text-rose-700">
                  {((carSpeed * carSpeed) / trackRadius).toFixed(2)}{' '}
                  <span className="text-xs font-semibold">m/s²</span>
                </div>
                <div className="font-mono-num text-[11px] text-rose-800/80">
                  = {carSpeed}² / {trackRadius} m
                </div>
              </div>

              {/* Frozen Snapshot Vector Change Proof */}
              {frozenSnapshot && mod3DeltaV !== null && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-1">
                  <div className="text-xs font-bold text-amber-950">{t.mod3.deltaVLabel}</div>
                  <div className="font-mono-num text-lg font-bold text-amber-800">
                    {mod3DeltaV.toFixed(2)} <span className="text-xs">m/s</span>
                  </div>
                  <div className="font-mono-num text-[11px] text-amber-900">
                    v⃗₁ ({frozenSnapshot.velAngleDeg.toFixed(0)}°) vs v⃗₂ ({liveVelAngleDeg.toFixed(0)}°)
                  </div>
                </div>
              )}

              {/* Conceptual Proof Card */}
              <div className="p-3.5 rounded-xl bg-sky-50/85 border border-sky-200 space-y-1.5">
                <div className="text-xs font-bold text-emerald-800">{t.mod3.statusBadgeUniformNonUniform}</div>
                <p className="text-[13px] text-slate-800 leading-relaxed">{t.mod3.statusExplain}</p>
              </div>
            </div>
          )}

          {activeModule === 3 && mod3SubView === 'roundtrip' && (
            <div className="space-y-4">
              {/* Total Distance & Net Displacement */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200">
                  <div className="text-[11px] font-semibold text-amber-900">{t.mod3.totalDistLabel}</div>
                  <div className="font-mono-num text-lg font-bold text-amber-800 mt-0.5">
                    {roundTripTelemetry.distKm.toFixed(1)} <span className="text-xs">km</span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/85 border border-emerald-200">
                  <div className="text-[11px] font-semibold text-emerald-900">{t.mod3.netDispLabel}</div>
                  <div className="font-mono-num text-lg font-bold text-emerald-800 mt-0.5">
                    {roundTripTelemetry.dispKm.toFixed(1)} <span className="text-xs">km</span>
                  </div>
                </div>
              </div>

              {/* Average Speed vs Average Velocity */}
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                <div className="text-xs font-semibold text-amber-900">{t.mod3.avgSpeedLabel}</div>
                <div className="font-mono-num text-2xl font-bold text-amber-800">
                  {roundTripTelemetry.avgSpeed.toFixed(1)} <span className="text-sm">km/h</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <div className="text-xs font-semibold text-emerald-900">{t.mod3.avgVelocityLabel}</div>
                <div className="font-mono-num text-2xl font-bold text-emerald-800">
                  {roundTripTelemetry.avgVel.toFixed(1)} <span className="text-sm">km/h</span>
                </div>
              </div>

              {/* Pedagogical Insight */}
              <div className="p-3.5 rounded-xl bg-sky-50/85 border border-sky-200 space-y-1.5">
                <div className="text-xs font-bold text-sky-900">{t.mod1.insightTitle}</div>
                <p className="text-[13px] text-slate-800 leading-relaxed">
                  {roundTripTelemetry.time >= 1.98 ? t.mod3.roundTripInsightFull : t.mod3.roundTripInsightActive}
                </p>
              </div>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
