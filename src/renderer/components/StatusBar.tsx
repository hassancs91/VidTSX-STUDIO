import { useState, useEffect, useRef } from 'react';
import { Settings } from 'lucide-react';
import { createRendererLogger } from '../utils/logger';
import { useSystemMonitor } from '../hooks/useSystemMonitor';
import { SettingsModal } from './SettingsModal';
import { UpdateChip } from './UpdateChip';

const log = createRendererLogger('StatusBar');

// ─── Tiny inline sparkline (no axis, no labels) ──────────────────

/** One quiet line color for every metric (Prism), read from the token. */
const SPARKLINE_TOKEN = '--color-sparkline';
const SPARKLINE_FALLBACK = '#6c7489';

function TinySparkline({
  data,
  max = 100,
  width = 72,
  height = 24,
}: {
  data: number[];
  max?: number;
  width?: number;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length < 2) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // A canvas needs a real color, not a var(): read the token off the element.
    const color = getComputedStyle(canvas).getPropertyValue(SPARKLINE_TOKEN).trim() || SPARKLINE_FALLBACK;

    // Fill
    const stepX = width / (data.length - 1);
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i < data.length; i++) {
      const y = height - (Math.min(data[i], max) / max) * (height - 1);
      ctx.lineTo(i * stepX, y);
    }
    ctx.lineTo((data.length - 1) * stepX, height);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.12;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Line
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const y = height - (Math.min(data[i], max) / max) * (height - 1);
      if (i === 0) ctx.moveTo(0, y);
      else ctx.lineTo(i * stepX, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
  }, [data, max, width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height, display: 'block' }}
    />
  );
}

// ─── StatusBar ──────────���─────────────────────────────────────────

// Below 1024 px wide the sparklines hide, so the bar fits the 800 px minimum
// window (T103) with every number still shown.
export function StatusBar() {
  const [version, setVersion] = useState<string>('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { current, cpuHistory, ramHistory, appRamHistory, gpuHistory } = useSystemMonitor();

  useEffect(() => {
    const loadAppInfo = async () => {
      try {
        const info = await window.api.appGetInfo();
        setVersion(info.version);
      } catch (error) {
        log.error('Failed to load app info', error);
      }
    };
    loadAppInfo();
  }, []);

  const appRamMB = current ? Math.round(current.appRamBytes / 1024 / 1024) : 0;
  const ramPercent = current && current.ramTotalBytes > 0
    ? Math.round((current.ramUsedBytes / current.ramTotalBytes) * 100)
    : 0;
  const gpuAvailable = current?.gpu.available === true && current.gpu.usagePercent !== undefined;

  return (
    <div
      className="h-12 bg-app-deep flex items-center px-3 gap-4 min-w-0 overflow-hidden"
      style={{ borderTop: '0.5px solid var(--color-border)' }}
    >
      <span className="text-text-muted font-mono" style={{ fontSize: '12px' }}>
        v{version}
      </span>
      <span
        className="text-text-secondary font-mono"
        style={{
          fontSize: '11px',
          fontWeight: 600,
          letterSpacing: '0.5px',
          padding: '2px 7px',
          borderRadius: '5px',
          border: '0.5px solid var(--color-border-hover)',
          lineHeight: 1,
        }}
      >
        BETA
      </span>

      {/* CPU metric */}
      {current && (
        <div className="flex items-center gap-1.5">
          <span className="text-text-muted" style={{ fontSize: '11px' }}>CPU</span>
          <span className="hidden lg:block"><TinySparkline data={cpuHistory} /></span>
          <span className="text-text-secondary font-mono" style={{ fontSize: '12px', minWidth: '34px', textAlign: 'right' }}>
            {current.cpuPercent}%
          </span>
        </div>
      )}

      {/* System RAM metric */}
      {current && (
        <div className="flex items-center gap-1.5">
          <span className="text-text-muted" style={{ fontSize: '11px' }}>RAM</span>
          <span className="hidden lg:block"><TinySparkline data={ramHistory} /></span>
          <span className="text-text-secondary font-mono" style={{ fontSize: '12px', minWidth: '34px', textAlign: 'right' }}>
            {ramPercent}%
          </span>
        </div>
      )}

      {/* App Memory metric */}
      {current && (
        <div className="flex items-center gap-1.5">
          <span className="text-text-muted" style={{ fontSize: '11px' }}>MEM</span>
          <span className="hidden lg:block"><TinySparkline data={appRamHistory} max={Math.max(512, ...appRamHistory)} /></span>
          <span className="text-text-secondary font-mono" style={{ fontSize: '12px', minWidth: '52px', textAlign: 'right' }}>
            {appRamMB} MB
          </span>
        </div>
      )}

      {/* GPU metric */}
      {gpuAvailable && (
        <div className="flex items-center gap-1.5">
          <span className="text-text-muted" style={{ fontSize: '11px' }}>GPU</span>
          <span className="hidden lg:block"><TinySparkline data={gpuHistory} /></span>
          <span className="text-text-secondary font-mono" style={{ fontSize: '12px', minWidth: '34px', textAlign: 'right' }}>
            {current!.gpu.usagePercent}%
          </span>
        </div>
      )}

      <div className="flex-1" />

      <UpdateChip />

      <button
        onClick={() => setSettingsOpen(true)}
        title="Settings"
        className="text-text-muted hover:text-text-primary transition-colors flex items-center"
      >
        <Settings size={17} strokeWidth={1.5} />
      </button>

      <span
        className="text-text-muted"
        style={{ fontSize: '12px' }}
      >
        VidTSX
      </span>

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
