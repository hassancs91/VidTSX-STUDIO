/**
 * Plain messages for local LLM and voice-model failures (T88). The engines' own
 * text ("Failed to load model", "Please check your config!", a full file path)
 * goes to the log; the screen gets one of these, which say what to do.
 */
export const LOCAL_MODEL_MESSAGES = {
  notDownloaded: "This model isn't downloaded yet. Download it first.",
  loadFailed: "This model couldn't be loaded. The file may be incomplete: delete it and download it again.",
  unknownModel: 'Unknown model. Pick a model from the list.',
  noVoiceModel: 'No speech-to-text model is loaded. Load one first.',
  audioUnreadable: "This audio file couldn't be read. Check that it exists and is a sound or video file.",
  transcribeFailed: 'Transcription failed. Try again, or pick another model.',
  generateFailed: 'The local model stopped with an error. Try again, or load the model again.',
  // T92: packaged builds leave the engines out (electron-builder.yml); the file itself is fine.
  voiceEngineMissing: "Local voice models aren't available in this version of VidTSX. Your downloaded files are fine: keep them.",
  llmEngineMissing: "Local language models aren't available in this version of VidTSX. Your downloaded files are fine: keep them.",
} as const;

/** T92: the engine's own "not in this build" errors (sherpa-onnx-node / node-llama-cpp could not be loaded). */
export function isEngineMissing(err: unknown): boolean {
  return /^(sherpa-onnx-node|node-llama-cpp) (is )?not available$/.test(engineDetail(err));
}

/** The engine's own text, for the log only. */
export function engineDetail(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** A request's model id, checked: a non-empty string of at most 200 characters. */
export function validModelId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200;
}
