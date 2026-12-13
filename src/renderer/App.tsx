import { useState, useEffect } from "react";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { CaptureChip } from "./components/CaptureChip";
import { CrashReportingPrompt } from "./components/CrashReportingPrompt";
import { UpdateInstallConfirm } from "./components/UpdateInstallConfirm";
import { LibraryFolderHost } from "./components/LibraryFolder/LibraryFolderHost";
import { HomeScreen } from "@features/home";
import { WorkspaceScreen, SelectedFileProvider } from "@features/workspace";
import { TranscriptionScreen } from "@features/transcription";
import { RenderScreen, RenderQueueProvider, useRenderQueue, CommandApprovalPrompt } from "@features/render-queue";
import { MotionScreen } from "@features/motion";
import { ImageStudioScreen } from "@features/image-studio";
import { VideoStudioScreen } from "@features/video-studio";
import { ThreeDStudioScreen } from "@features/threed-studio";
import { AssetLibraryScreen } from "@features/asset-library";
import { ToolsHubScreen } from "@features/tools";
import { AiModelsScreen } from "@features/ai-models";
import { FlowsScreen } from "@features/flows";
import { StudioScreen } from "@features/studio";
import { AgentsScreen } from "@features/agents";
import { ToastProvider } from "./contexts/ToastContext";
import { OpenProjectProvider } from "./contexts/OpenProjectContext";
import { isFeatureEnabled } from "@shared/feature-flags";

/** The screen the app opens on (V1 completion plan §2.6: Home). */
const DEFAULT_SCREEN = 'home';

const screens: Record<string, React.ComponentType> = {
  home: HomeScreen,
  files: WorkspaceScreen,
  transcribe: TranscriptionScreen,
  render: RenderScreen,
  creator: MotionScreen,
  studio: StudioScreen,
  agents: AgentsScreen,
  flows: FlowsScreen,
  'image-studio': ImageStudioScreen,
  'video-studio': VideoStudioScreen,
  'threed-studio': ThreeDStudioScreen,
  assets: AssetLibraryScreen,
  tools: ToolsHubScreen,
  'ai-models': AiModelsScreen,
};

/** The screen that claims each kind of double-clicked package. */
const PENDING_KIND_SCREEN: Record<string, string> = {
  project: 'studio',
  pack: 'studio',
  agent: 'agents',
  flow: 'flows',
  template: 'creator',
};

function AppContent({ activeScreen, setActiveScreen }: {
  activeScreen: string;
  setActiveScreen: (screen: string) => void;
}) {
  const { activeCount } = useRenderQueue();
  const [visitedScreens, setVisitedScreens] = useState<Set<string>>(new Set([DEFAULT_SCREEN]));

  // Listen for cross-screen navigation events
  useEffect(() => {
    const handler = (e: Event) => {
      const { screen } = (e as CustomEvent<{ screen: string }>).detail;
      if (screen && screens[screen] && isFeatureEnabled(screen)) {
        setActiveScreen(screen);
      }
    };
    window.addEventListener('vidtsx:navigate', handler);
    return () => window.removeEventListener('vidtsx:navigate', handler);
  }, [setActiveScreen]);

  // A double-clicked .vidtsx: main parks the path and says "a package is
  // waiting". All this listener does is put the Studio screen on — the project
  // browser claims the path once it is mounted.
  useEffect(() => {
    return window.api.onStudioPackageOpenFile(() => {
      if (isFeatureEnabled('studio')) setActiveScreen('studio');
    });
  }, [setActiveScreen]);

  // A double-clicked .vidtsxpack / .vidtsxtransition / .vidtsxfilter — the
  // Studio screen claims it and opens the import dialog (TRANSITION_PACKS_DESIGN.md
  // P5, FILTER_PACKS_DESIGN.md P5).
  useEffect(() => {
    return window.api.onStudioPackPackageOpenFile(() => {
      if (isFeatureEnabled('studio')) setActiveScreen('studio');
    });
  }, [setActiveScreen]);

  // The same hand-off for a double-clicked .vidtsxagent — the gallery claims
  // the path once it is mounted (agents plan §1.6).
  useEffect(() => {
    return window.api.onAgentsPackageOpenFile(() => {
      if (isFeatureEnabled('agents')) setActiveScreen('agents');
    });
  }, [setActiveScreen]);

  // And for a double-clicked .vidtsxflow — the Flows screen claims the path on
  // mount and again on every 'vidtsx:screen-active' (flows plan §1.7).
  useEffect(() => {
    return window.api.onFlowsPackageOpenFile(() => {
      if (isFeatureEnabled('flows')) setActiveScreen('flows');
    });
  }, [setActiveScreen]);

  // And for a double-clicked .vidtsxtemplate — the Creator claims it the same
  // way and opens Templates mode (templates plan §7).
  useEffect(() => {
    return window.api.onTemplatesPackageOpenFile(() => {
      if (isFeatureEnabled('creator')) setActiveScreen('creator');
    });
  }, [setActiveScreen]);

  // The nudges above can be lost on a cold start: main sends them on
  // `ready-to-show`, and on a slow machine that can come before these
  // listeners exist (V2-F, 1.5.1 test run). So ask once now as well; the
  // target screen still claims the path itself.
  useEffect(() => {
    let cancelled = false;
    const ask = async () => {
      try {
        const { kind } = await window.api.appPendingPackageKind();
        const screen = kind ? PENDING_KIND_SCREEN[kind] : null;
        if (!cancelled && screen && isFeatureEnabled(screen)) setActiveScreen(screen);
      } catch {
        // Nothing to do: the nudge path still works when it arrives.
      }
    };
    void ask();
    return () => { cancelled = true; };
  }, [setActiveScreen]);

  const resolvedActive = (isFeatureEnabled(activeScreen) ? activeScreen : DEFAULT_SCREEN);

  useEffect(() => {
    setVisitedScreens(prev => {
      if (prev.has(resolvedActive)) return prev;
      return new Set(prev).add(resolvedActive);
    });
    // Every visited screen stays mounted, so a screen cannot tell from its own
    // lifecycle that the user came back to it. Home re-reads its summary on
    // this (W6); any screen may listen.
    window.dispatchEvent(new CustomEvent('vidtsx:screen-active', { detail: { screen: resolvedActive } }));
  }, [resolvedActive]);

  return (
    <div className="flex flex-col h-screen w-screen bg-app-base">
      <div className="flex flex-1 min-h-0">
        <Sidebar
          activeScreen={activeScreen}
          onScreenChange={setActiveScreen}
          renderBadgeCount={activeCount}
        />
        <main className="flex-1 bg-app-base overflow-auto">
          {Array.from(visitedScreens).map(screenId => {
            const Screen = screens[screenId];
            if (!Screen) return null;
            const isActive = screenId === resolvedActive;
            return (
              <div
                key={screenId}
                style={{ display: isActive ? 'contents' : 'none' }}
              >
                <Screen />
              </div>
            );
          })}
        </main>
      </div>
      <StatusBar />
      <CaptureChip />
      <CrashReportingPrompt />
      <UpdateInstallConfirm />
      <LibraryFolderHost />
      <CommandApprovalPrompt />
    </div>
  );
}

export function App() {
  const [activeScreen, setActiveScreen] = useState(DEFAULT_SCREEN);

  return (
    <ToastProvider>
      <RenderQueueProvider>
        <SelectedFileProvider>
          {/* Studio publishes the open project here; Assets reads it so AI
              organize can refuse to move what a live session references. */}
          <OpenProjectProvider>
            <AppContent
              activeScreen={activeScreen}
              setActiveScreen={setActiveScreen}
            />
          </OpenProjectProvider>
        </SelectedFileProvider>
      </RenderQueueProvider>
    </ToastProvider>
  );
}
