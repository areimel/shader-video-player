import { useCallback, type MutableRefObject, type RefObject } from "react";
import type { EffectSettings } from "../hooks/useEffectSettings";
import type { Panels } from "../hooks/usePanels";
import type { PlayerState } from "../hooks/usePlayerState";
import type { PlayQueue } from "../hooks/usePlayQueue";
import type { SubtitleState } from "../hooks/useSubtitles";
import { videoInput } from "../shader/gl/videoInput";
import type { PlaybackPlan, ToastKind } from "../types/player";
import type { OsdState } from "../utils/osd";
import { usePerfStats } from "../hooks/usePerfStats";
import { Controls } from "./Controls";
import { EndScreen } from "./EndScreen";
import { InfoPanel } from "./InfoPanel";
import { PerfReadout } from "./PerfReadout";
import { ShaderCanvas } from "./ShaderCanvas";
import { TopBar } from "./TopBar";
import { VcrOsd } from "./VcrOsd";
import { VideoView } from "./VideoView";
import { EffectsPanel } from "./effects/EffectsPanel";

interface Props {
  videoRef: RefObject<HTMLVideoElement | null>;
  plan: PlaybackPlan;
  initialTime: number;
  visible: boolean;
  player: PlayerState;
  fullscreen: { active: boolean; toggle: () => void };
  subs: SubtitleState;
  fx: EffectSettings;
  queue: PlayQueue;
  panels: Panels;
  osd: OsdState;
  onAudio: (ordinal: number) => void;
  onPip: () => void;
  onVideoError: (absTime: number, detail?: string) => void;
  onHome: () => void;
  onSeekStep: (dir: -1 | 1) => void;
  notify: (kind: ToastKind, msg: string) => void;
  /** Performance monitor open (control-bar button or Shift+D). */
  perf: boolean;
  onTogglePerf: () => void;
  remaining: boolean;
  onToggleRemaining: () => void;
  captureRef?: MutableRefObject<(() => Promise<Blob>) | null>;
}

/** Everything shown while a file is open: picture, top bar, controls, panels and the end screen. */
export function PlayerStage(p: Props) {
  const { plan, player, fullscreen: fs, fx, queue, panels, visible, videoRef } = p;
  const makeInput = useCallback(() => (videoRef.current ? videoInput(videoRef.current) : null), [videoRef]);
  const perf = usePerfStats({ active: p.perf, videoRef, plan, effectOn: !!fx.effect });
  return (
    <>
      <VideoView
        videoRef={p.videoRef} plan={plan} initialTime={p.initialTime} subtitleUrl={p.subs.url} controlsVisible={visible}
        subtitleDelay={p.subs.delay} subtitleSize={p.subs.size} hidden={!!fx.effect}
        onToggle={player.toggle} onFullscreen={fs.toggle} onError={p.onVideoError}
      />
      <ShaderCanvas
        makeInput={makeInput} effect={fx.effect} values={fx.values} sourceKey={plan.url} startOffset={plan.startOffset} captureRef={p.captureRef} onRender={perf.onRender}
        onToggle={player.toggle} onFullscreen={fs.toggle}
        onError={(e) => { fx.setEffect(null); p.notify("error", e.message.split("\n")[0]); console.error(e); }}
      />
      {queue.ended && <EndScreen multi={queue.multi} onReplay={queue.replay} onPlayQueue={queue.playFromStart} onHome={p.onHome} />}
      <TopBar
        visible={visible} name={plan.info.name} onBack={p.onHome}
        position={queue.multi ? { index: queue.index, total: queue.items.length } : null}
      />
      <Controls
        plan={plan} player={player} visible={visible} fullscreen={fs.active} subs={p.subs}
        onAudio={p.onAudio} onFullscreen={fs.toggle} onPip={p.onPip}
        onInfo={panels.toggleInfo} effectsActive={!!fx.effect} onEffects={panels.toggleEffects} queue={queue} onSeekStep={p.onSeekStep}
        remaining={p.remaining} onToggleRemaining={p.onToggleRemaining} perf={p.perf} onTogglePerf={p.onTogglePerf}
      />
      <VcrOsd state={p.osd} time={player.time} chromeVisible={visible}>
        {p.perf && <PerfReadout lines={perf.lines} />}
      </VcrOsd>
      {panels.showInfo && <InfoPanel plan={plan} onClose={panels.closeInfo} />}
      {panels.showEffects && <EffectsPanel fx={fx} onClose={panels.closeEffects} />}
    </>
  );
}
