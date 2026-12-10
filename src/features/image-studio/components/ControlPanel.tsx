import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { Button } from '@shared/components';
import { useToast } from '@renderer/contexts/ToastContext';
import { NativeSelect } from '@renderer/components/NativeSelect';
import { shouldAnnounceModelSwitch } from '../services/model-switch';
import { modelsForMode, noModelsLabel } from '../services/models-for-mode';
import { imageCostHint } from '../services/cost-hint';
import type { GenerationSettings, AspectRatioPreset, ImageMode } from '../types';
import { ASPECT_RATIO_KEYS } from '../services/aspect-ratios';
import { STYLE_PRESETS as DEFAULT_STYLE_PRESETS, CONTENT_PRESETS as DEFAULT_CONTENT_PRESETS } from '../services/style-presets';
import { ImageInput } from './ImageInput';
import { ReferenceImageLibrary } from '@shared/components/ReferenceImageLibrary';
import { LocalReferenceGuard } from './LocalReferenceGuard';
import { BulkControlPanel } from './BulkControlPanel';
import { AdvancedParamsSection } from './AdvancedParamsSection';
import { LOOK } from './prism-look';
import type { ImageModelParams } from '../../../shared/presets/image-model-params';
import type { ImageModelInfoIpc, ContentPresetSetting, StylePresetSetting } from '../../../shared/ipc/types';
import type { ImageStudioEntry } from '../../../shared/ipc/types';
import { longPromptHint } from '../services/long-prompt-hint';

const NUM_OPTIONS = [1, 2, 3, 4] as const;

const MODES: { id: ImageMode; label: string }[] = [
  { id: 'generate', label: 'Generate' },
  { id: 'edit', label: 'Edit' },
  { id: 'reference', label: 'Reference' },
  { id: 'bulk', label: 'Bulk' },
];

interface EnabledProvider {
  id: string;
  name: string;
}

interface ControlPanelProps {
  models: ImageModelInfoIpc[];
  modelsLoading: boolean;
  isGenerating: boolean;
  error: string | null;
  /** Says main changed the last run to fit the graphics card; null when it did not. */
  notice?: string | null;
  inputImages: string[];
  onGenerate: (settings: GenerationSettings) => void;
  onInputImagesChange: (images: string[]) => void;
  onImageSaved: (entry: ImageStudioEntry) => void;
  contentPresets?: ContentPresetSetting[];
  stylePresets?: StylePresetSetting[];
  activeFolderId?: string | null;
  providers?: EnabledProvider[];
  activeProvider?: string | null;
  onProviderChange?: (providerId: string) => void;
  pendingUseAsInput?: { id: string; base64: string; contentType: string } | null;
  onConsumePendingUseAsInput?: () => void;
}

export function ControlPanel({
  models,
  modelsLoading,
  isGenerating,
  error,
  notice,
  inputImages,
  onGenerate,
  onInputImagesChange,
  onImageSaved,
  contentPresets = DEFAULT_CONTENT_PRESETS,
  stylePresets = DEFAULT_STYLE_PRESETS,
  activeFolderId,
  providers = [],
  activeProvider,
  onProviderChange,
  pendingUseAsInput = null,
  onConsumePendingUseAsInput,
}: ControlPanelProps) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<ImageMode>('generate');
  // T82: Edit lists only image-to-image models; the other modes keep the full list.
  const modeModels = useMemo(() => modelsForMode(models, mode), [models, mode]);
  const [pendingBulkImport, setPendingBulkImport] = useState<{ prompts: string[]; aspectRatio?: AspectRatioPreset } | null>(null);

  // Listen for bulk-import events from other screens (e.g. Thumbnail Generator)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ prompts: string[]; aspectRatio?: AspectRatioPreset }>).detail;
      if (detail.prompts?.length > 0) {
        setPendingBulkImport({ prompts: detail.prompts, aspectRatio: detail.aspectRatio });
        setMode('bulk');
      }
    };
    window.addEventListener('vidtsx:bulk-import', handler);
    return () => window.removeEventListener('vidtsx:bulk-import', handler);
  }, []);

  // When a gallery image is flagged for "use as input", switch to Edit mode.
  // ReferenceImageLibrary handles enabling the entry once it mounts.
  useEffect(() => {
    if (pendingUseAsInput && mode !== 'edit' && mode !== 'reference') {
      setMode('edit');
    }
  }, [pendingUseAsInput, mode]);

  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState(models[0]?.id || '');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioPreset>('1:1');
  // Advanced (per-request) parameters; cleared whenever the model changes,
  // since the fields belong to that model's schema.
  const [params, setParams] = useState<ImageModelParams>({});
  const selectModel = (id: string) => {
    setModel(id);
    setParams({});
  };

  // X43: every visited screen stays mounted, and the list also reloads when
  // another screen changes the providers. The picked model always moves to a
  // valid one; the toast is only for a provider change made in this panel.
  const userSwitchedProviderAt = useRef<number | null>(null);
  const changeProvider = (providerId: string) => {
    userSwitchedProviderAt.current = Date.now();
    onProviderChange?.(providerId);
  };

  // Reset model when models list changes (e.g., after provider switch)
  useEffect(() => {
    if (modeModels.length > 0 && !modeModels.find((m) => m.id === model)) {
      setModel(modeModels[0].id);
      const announce = shouldAnnounceModelSwitch({
        modelIds: modeModels.map((m) => m.id),
        pickedId: model,
        userSwitchedAt: userSwitchedProviderAt.current,
        now: Date.now(),
      });
      userSwitchedProviderAt.current = null;
      if (announce) showToast(`Model switched to ${modeModels[0].name}`, 'info');
    }
  }, [modeModels]); // eslint-disable-line react-hooks/exhaustive-deps
  const [numImages, setNumImages] = useState(1);
  const [contentPreset, setContentPreset] = useState<string | undefined>();
  const [stylePreset, setStylePreset] = useState<string | undefined>();

  const applyContentPreset = (presetId: string | undefined) => {
    if (presetId === contentPreset) return;
    if (contentPreset) {
      const oldPreset = contentPresets.find((p) => p.id === contentPreset);
      if (oldPreset) setPrompt((p) => p.replace(`, ${oldPreset.promptSuffix}`, ''));
    }
    if (presetId) {
      const newPreset = contentPresets.find((p) => p.id === presetId);
      if (newPreset) {
        setPrompt((p) => `${p}, ${newPreset.promptSuffix}`);
        setAspectRatio(newPreset.aspectRatio as AspectRatioPreset);
      }
    }
    setContentPreset(presetId);
  };

  const applyStylePreset = (presetId: string | undefined) => {
    if (presetId === stylePreset) return;
    if (stylePreset) {
      const oldPreset = stylePresets.find((p) => p.id === stylePreset);
      if (oldPreset) setPrompt((p) => p.replace(`, ${oldPreset.promptSuffix}`, ''));
    }
    if (presetId) {
      const newPreset = stylePresets.find((p) => p.id === presetId);
      if (newPreset) setPrompt((p) => `${p}, ${newPreset.promptSuffix}`);
    }
    setStylePreset(presetId);
  };

  const handleGenerate = () => {
    if (!prompt.trim() || isGenerating) return;
    onGenerate({
      mode,
      prompt: prompt.trim(),
      model,
      aspectRatio,
      numImages,
      sourceImage: mode === 'edit' ? inputImages[0] : undefined,
      referenceImages: mode === 'reference' ? inputImages : undefined,
      params: Object.keys(params).length > 0 ? params : undefined,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleGenerate();
    }
  };

  const handleAspectRatioChange = (ratio: AspectRatioPreset) => {
    setAspectRatio(ratio);
    if (contentPreset) {
      const preset = contentPresets.find((p) => p.id === contentPreset);
      if (preset && preset.aspectRatio !== ratio) setContentPreset(undefined);
    }
  };

  const handleAddImages = useCallback((base64Images: string[]) => {
    if (mode === 'edit') {
      onInputImagesChange(base64Images.slice(0, 1));
    } else {
      onInputImagesChange([...inputImages, ...base64Images]);
    }
  }, [mode, inputImages, onInputImagesChange]);

  const handleRemoveImage = useCallback((index: number) => {
    onInputImagesChange(inputImages.filter((_, i) => i !== index));
  }, [inputImages, onInputImagesChange]);

  const handleModeChange = (newMode: ImageMode) => {
    setMode(newMode);
    if (newMode === 'generate') onInputImagesChange([]);
  };

  // T85: a long prompt makes some local models (MOSS-Image) much slower; say so before Generate.
  const promptHint = longPromptHint(prompt, modeModels.find((m) => m.id === model)?.slowWithLongPrompt);
  const canGenerate = prompt.trim() && !isGenerating && (mode !== 'edit' || modeModels.length > 0) && (
    mode === 'generate' ||
    (mode === 'edit' && inputImages.length > 0) ||
    (mode === 'reference' && inputImages.length > 0)
  );

  return (
    <div
      className={`h-full shrink-0 bg-app-surface ${LOOK.pinRoot}`}
      style={{ borderRight: '0.5px solid var(--color-border)' }}
    >
      <div className={`p-3 flex flex-col gap-3 ${mode === 'bulk' ? LOOK.bulkHost : LOOK.pinScroll}`}>
        {/* Mode tabs — always visible */}
        <div className="flex gap-1">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`flex-1 py-1.5 text-[11px] ${LOOK.modeTab} ${
                mode === m.id ? LOOK.modeTabOn : LOOK.modeTabOff
              }`}
              onClick={() => handleModeChange(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Bulk mode renders its own panel */}
        {mode === 'bulk' ? (
          <BulkControlPanel
            models={models}
            modelsLoading={modelsLoading}
            onImageSaved={onImageSaved}
            contentPresets={contentPresets}
            stylePresets={stylePresets}
            activeFolderId={activeFolderId}
            providers={providers}
            activeProvider={activeProvider}
            onProviderChange={onProviderChange && changeProvider}
            pendingImport={pendingBulkImport}
            onImportConsumed={() => setPendingBulkImport(null)}
          />
        ) : (
          <>
            {/* Content presets */}
            <div>
              <div className={`text-[10px] mb-1 ${LOOK.label}`}>Preset</div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  className={`px-2 py-0.5 text-[10px] ${LOOK.chip} ${
                    !contentPreset ? LOOK.chipOn : LOOK.chipOff
                  }`}
                  onClick={() => applyContentPreset(undefined)}
                >
                  None
                </button>
                {contentPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`px-2 py-0.5 text-[10px] ${LOOK.chip} ${
                      contentPreset === preset.id ? LOOK.chipOn : LOOK.chipOff
                    }`}
                    onClick={() => applyContentPreset(preset.id)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Prompt */}
            <div>
              <div className={`text-[10px] mb-1 ${LOOK.label}`}>Prompt</div>
              <textarea
                className={`w-full h-[100px] px-2.5 py-2 text-[12px] resize-none ${LOOK.textarea}`}
                placeholder={
                  mode === 'edit'
                    ? 'Describe how to transform the image...'
                    : mode === 'reference'
                    ? 'Describe what to create from references...'
                    : 'Describe the image you want to create...'
                }
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              {promptHint && (
                <div role="status" data-long-prompt-hint className="mt-1 text-[10px] text-accent-amber">{promptHint}</div>
              )}
            </div>

            {/* Style presets */}
            <div>
              <div className={`text-[10px] mb-1 ${LOOK.label}`}>Style</div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  className={`px-2 py-0.5 text-[10px] ${LOOK.chip} ${
                    !stylePreset ? LOOK.chipOn : LOOK.chipOff
                  }`}
                  onClick={() => applyStylePreset(undefined)}
                >
                  None
                </button>
                {stylePresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`px-2 py-0.5 text-[10px] ${LOOK.chip} ${
                      stylePreset === preset.id ? LOOK.chipOn : LOOK.chipOff
                    }`}
                    onClick={() => applyStylePreset(preset.id)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Image input (edit mode) */}
            {mode === 'edit' && (
              <ReferenceImageLibrary
                onEnabledImagesChange={onInputImagesChange}
                singleSelect
                label="Source Image"
                pendingEnable={pendingUseAsInput}
                onConsumePendingEnable={onConsumePendingUseAsInput}
              />
            )}

            {/* Reference image library (reference mode) */}
            {mode === 'reference' && (
              <LocalReferenceGuard activeProvider={activeProvider} activeReferenceCount={inputImages.length}>
                <ReferenceImageLibrary
                  onEnabledImagesChange={onInputImagesChange}
                  pendingEnable={pendingUseAsInput}
                  onConsumePendingEnable={onConsumePendingUseAsInput}
                />
              </LocalReferenceGuard>
            )}

            {/* Provider */}
            {providers.length > 1 && (
              <div>
                <div className={`text-[10px] mb-1 ${LOOK.label}`}>Provider</div>
                <NativeSelect
                  className="text-[12px]"
                  wrapperClassName="w-full"
                  value={activeProvider || ''}
                  onChange={(e) => changeProvider(e.target.value)}
                  disabled={isGenerating}
                >
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </NativeSelect>
              </div>
            )}

            {/* Model */}
            <div>
              <div className={`text-[10px] mb-1 ${LOOK.label}`}>Model</div>
              <NativeSelect
                className="text-[12px]"
                wrapperClassName="w-full"
                value={model}
                onChange={(e) => selectModel(e.target.value)}
                disabled={modelsLoading}
              >
                {modeModels.length > 0 ? modeModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.credits ? `${m.name} · ${m.credits} cr` : m.name}
                  </option>
                )) : (
                  <option value="" disabled>{noModelsLabel(mode)}</option>
                )}
              </NativeSelect>
            </div>

            {/* Aspect Ratio */}
            <div>
              <div className={`text-[10px] mb-1 ${LOOK.label}`}>Aspect Ratio</div>
              <div className={LOOK.seg}>
                {ASPECT_RATIO_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`flex-1 py-1 text-[11px] ${LOOK.segItem} ${
                      aspectRatio === key ? LOOK.segOn : LOOK.segOff
                    }`}
                    onClick={() => handleAspectRatioChange(key)}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>

            {/* Number of Images */}
            <div>
              <div className={`text-[10px] mb-1 ${LOOK.label}`}>Images</div>
              <div className={LOOK.seg}>
                {NUM_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`flex-1 py-1 text-[11px] ${LOOK.segItem} ${
                      numImages === n ? LOOK.segOn : LOOK.segOff
                    }`}
                    onClick={() => setNumImages(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Advanced (schema-driven per-model parameters) */}
            <AdvancedParamsSection
              model={modeModels.find((m) => m.id === model)}
              values={params}
              onChange={setParams}
              disabled={isGenerating}
            />

          </>
        )}
      </div>

      {/* Generate button — hidden in bulk mode, BulkControlPanel has its own */}
      {mode !== 'bulk' && (
        <div className={`p-3 ${LOOK.panelFoot}`}>
          {/* Error: beside the button it answers, so it stays in view now the button is pinned */}
          {error && (
            <div className={`text-[11px] px-2 py-1.5 mb-2 max-h-[96px] overflow-auto ${LOOK.noteError}`}>
              {error}
            </div>
          )}
          {/* Main changed the run to fit the graphics card: a quiet line, not an error */}
          {notice && (
            <div
              className="text-[11px] px-2 py-1.5 mb-2 rounded-[6px] border border-border-input bg-app-deep text-text-muted"
              data-auto-memory-notice
            >
              {notice}
            </div>
          )}
          <Button
            variant="hero"
            onClick={handleGenerate}
            disabled={!canGenerate}
            className="w-full"
          >
            {isGenerating ? 'Generating...' : mode === 'edit' ? 'Edit Image' : mode === 'reference' ? 'Generate from References' : 'Generate'}
          </Button>
          <div className={`text-[9px] mt-1.5 ${LOOK.footHint}`} data-image-cost-hint>
            {imageCostHint(activeProvider, model, numImages)}
          </div>
        </div>
      )}
    </div>
  );
}
