// Review T05 (worker 15, GPU machine 2026-12-06) -> fix task T84.
// Output of the PINNED sd-cli (master-1106-532d2c1, CUDA) for a truncated
// MOSS-Image model and a truncated tokenizer. Neither matches the corrupt-file
// patterns (written for older sd.cpp messages), so the user saw only
// "Image generation failed (sd-cli exit code 1). See details for the sd-cli output."
// Fixed by T84: the patterns know these messages and name the broken file.
import { describe, expect, it } from 'vitest';
import { SD_CLI_LOG_TAIL_CHARS, SdCliError, classifySdCliFailure, sdCliFailureLogFields } from './sd-cli-failure';

const TRUNCATED_MODEL_PINNED = `
[I] loading diffusion model from 'C:\\m\\image\\MOSS-Image-SFT-Q4_0.gguf' --- diffusion_engine.cpp:697
[I] load C:\\m\\image\\MOSS-Image-SFT-Q4_0.gguf using gguf format --- model_loader.cpp:220
[E] tensor 'model.diffusion_model.layers.3.proj.ffn_up_gate.weight' extends beyond its model file --- model_loader_files.cpp:151
[W] loading diffusion model from 'C:\\m\\image\\MOSS-Image-SFT-Q4_0.gguf' failed --- diffusion_engine.cpp:699
[E] get sd version from file failed: '' --- diffusion_engine.cpp:979
[I] sd_ctx_create failed --- main.cpp:960
`;

const TRUNCATED_TOKENIZER_PINNED = `
[E] failed to build model runners: failed to load tokenizer 'C:\\m\\image\\tokenizer_qwen3.5.json': [json.exception.parse_error.101] parse error at line 44788, column 10: syntax error while parsing object key - invalid string: missing closing quote; last read: '"G'; expected string literal --- model_builders.cpp:110
[I] sd_ctx_create failed --- main.cpp:960
`;

describe('pinned sd-cli corrupt-file output (review T05)', () => {
  it('a truncated model file is classified as corrupt-model', () => {
    expect(classifySdCliFailure(1, TRUNCATED_MODEL_PINNED).code).toBe('corrupt-model');
  });

  // The message also says which file (the tokenizer) is broken.
  it('a truncated tokenizer is classified as a corrupt file and named', () => {
    const failure = classifySdCliFailure(1, TRUNCATED_TOKENIZER_PINNED);
    expect(failure.code).toBe('corrupt-model');
    expect(`${failure.message} ${failure.hint ?? ''}`).toMatch(/tokenizer/i);
  });

  it('names the truncated model file', () => {
    expect(classifySdCliFailure(1, TRUNCATED_MODEL_PINNED).message).toContain('MOSS-Image-SFT-Q4_0.gguf');
  });

  it('keeps sd-cli output out of the message, but the log fields carry its tail', () => {
    const failure = classifySdCliFailure(1, TRUNCATED_TOKENIZER_PINNED);
    expect(failure.message).not.toContain('json.exception');
    const err = new SdCliError(failure, 'x'.repeat(SD_CLI_LOG_TAIL_CHARS) + TRUNCATED_TOKENIZER_PINNED);
    const fields = sdCliFailureLogFields(err);
    expect(fields.code).toBe('corrupt-model');
    expect(fields.outputTail).toContain('json.exception.parse_error.101');
    expect(fields.outputTail?.length).toBe(SD_CLI_LOG_TAIL_CHARS);
    expect(sdCliFailureLogFields(new Error('plain'))).toEqual({});
  });
});
