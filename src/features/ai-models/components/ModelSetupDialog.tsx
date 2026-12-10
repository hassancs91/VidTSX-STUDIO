import { useState } from 'react';
import { Button, TextInput } from '@shared/components';

const FAMILIES: { id: string; label: string; note: string }[] = [
  { id: 'sd15', label: 'SD 1.5', note: '512px · 20 steps · euler_a' },
  { id: 'sdxl', label: 'SDXL', note: '1024px · 25 steps · euler' },
  { id: 'sd3', label: 'SD 3.x', note: '1024px · 28 steps · euler' },
  { id: 'flux1', label: 'FLUX.1', note: 'needs clip_l + t5xxl + VAE' },
  { id: 'flux2', label: 'FLUX.2', note: 'needs LLM encoder + VAE' },
  { id: 'moss', label: 'MOSS-Image', note: 'needs Qwen3.5 9B + VAE + tokenizer' },
];

export interface ModelSetupResult {
  family: string;
  name?: string;
  allInOne: boolean;
  mode: 'move' | 'copy';
}

interface ModelSetupDialogProps {
  fileName: string;
  /** Show the Move/Copy choice (import flow). Configure flow omits it. */
  showImportMode?: boolean;
  initialFamily?: string;
  onConfirm: (result: ModelSetupResult) => void;
  onCancel: () => void;
}

export function ModelSetupDialog({
  fileName,
  showImportMode = false,
  initialFamily = 'sd15',
  onConfirm,
  onCancel,
}: ModelSetupDialogProps) {
  const [family, setFamily] = useState(initialFamily);
  const [name, setName] = useState('');
  const [allInOne, setAllInOne] = useState(false);
  const [mode, setMode] = useState<'move' | 'copy'>('move');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim backdrop-blur-[3px]" onClick={onCancel}>
      <div
        className="w-[420px] max-w-[90vw] bg-app-surface rounded-[14px] border border-border-hover p-4 shadow-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-display text-[13px] font-semibold tracking-[-0.01em] text-text-primary mb-1">Set up model</h3>
        <p className="text-[11px] text-text-dim font-mono truncate mb-3" title={fileName}>{fileName}</p>

        {showImportMode && (
          <div className="mb-3">
            <div className="text-[11px] text-text-muted mb-1.5">Import method</div>
            <div className="flex gap-2">
              {(['move', 'copy'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`flex-1 px-2 h-[30px] rounded-[8px] text-[11px] border transition-colors ${
                    mode === m
                      ? 'border-border-hover bg-app-active font-semibold text-text-primary'
                      : 'border-border-input font-medium text-text-muted hover:bg-app-hover'
                  }`}
                >
                  {m === 'move' ? 'Move (recommended)' : 'Copy'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mb-3">
          <div className="text-[11px] text-text-muted mb-1.5">Model family (applies matching defaults)</div>
          <div className="grid grid-cols-1 gap-1">
            {FAMILIES.map((f) => (
              <button
                key={f.id}
                onClick={() => setFamily(f.id)}
                className={`flex items-center justify-between px-2.5 h-[32px] rounded-[8px] text-[11px] border transition-colors ${
                  family === f.id
                    ? 'border-border-hover bg-app-active text-text-primary shadow-fringe'
                    : 'border-border-input text-text-secondary hover:bg-app-hover'
                }`}
              >
                <span className="font-medium">{f.label}</span>
                <span className="text-[10px] text-text-dim">{f.note}</span>
              </button>
            ))}
          </div>
        </div>

        {family === 'flux1' && (
          <label className="flex items-start gap-2 mb-3 cursor-pointer">
            <input
              type="checkbox"
              checked={allInOne}
              onChange={(e) => setAllInOne(e.target.checked)}
              className="mt-0.5 accent-accent"
            />
            <span className="text-[11px] text-text-secondary">
              All-in-one checkpoint (includes text encoders &amp; VAE)
              <span className="block text-[10px] text-text-dim">
                Common for Civitai FLUX.1 files. Skips companion files and uses <code>-m</code>.
              </span>
            </span>
          </label>
        )}

        <div className="mb-4">
          <div className="text-[11px] text-text-muted mb-1.5">Display name (optional)</div>
          <TextInput
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={fileName}
            className="w-full"
          />
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>Cancel</Button>
          <Button
            variant="hero"
            size="sm"
            onClick={() =>
              onConfirm({ family, name: name.trim() || undefined, allInOne: family === 'flux1' && allInOne, mode })
            }
          >
            {showImportMode ? 'Import' : 'Save'}
          </Button>
        </div>
      </div>
    </div>
  );
}
