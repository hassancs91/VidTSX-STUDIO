/**
 * Guard for the engine pin: every flag the image and the video runner can send must exist in the
 * `--help` of the pinned sd-cli build. The fixture is the real `sd-cli.exe --help` output of
 * master-1106-532d2c1 (Vulkan zip, sha256 3e66222c…22ecc), with only the "Usage:" path shortened.
 * A flag goes into a runner only after it shows up there.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const help = readFileSync(path.join(__dirname, '__fixtures__', 'sd-cli-help-master-1106-532d2c1.txt'), 'utf8');
const runnerSources = [
  path.join(__dirname, 'sd-cli-runner.ts'),
  path.join(__dirname, '..', 'local-video-engine', 'video-cli-runner.ts'),
].map((file) => readFileSync(file, 'utf8'));

/** option → first line of its description, from the help's two-column layout. */
function helpOptions(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^ {2}(?:(-[A-Za-z]), )?(--[A-Za-z0-9_-]+)(?: <[^>]+>)?\s+(.*)$/);
    if (!m) continue;
    if (m[1]) out.set(m[1], m[3]);
    out.set(m[2], m[3]);
  }
  return out;
}

/** Every quoted flag literal in the runner sources ('-m', '--vae-tiling', '--clip_l', …). */
function runnerFlags(): string[] {
  const found = new Set<string>();
  for (const source of runnerSources) {
    for (const m of source.matchAll(/'(--?[A-Za-z][A-Za-z0-9_-]*)'/g)) found.add(m[1]);
  }
  return [...found].sort();
}

const options = helpOptions(help);
const flat = help.replace(/\s+/g, ' ');

/** Sent by a runner, gone from this build. Empty since E4 took `--lora-multiplier` out of the image runner. */
const PENDING_REMOVAL: string[] = [];

/** Sent today, still accepted, marked "deprecated" by this build. Kept for 2.0 (the pin is fixed). */
const DEPRECATED_IN_USE = ['--clip-on-cpu', '--diffusion-fa', '--vae-on-cpu'];

describe('sd-cli --help of the pinned build (master-1106-532d2c1)', () => {
  it('is the fixture of the pinned commit', () => {
    expect(help).toContain('commit 532d2c1');
    expect(options.size).toBeGreaterThan(100);
  });

  it('knows every flag the runners send, except the ones waiting for removal', () => {
    const flags = runnerFlags();
    expect(flags.length).toBeGreaterThan(25);
    expect(flags.filter((f) => !options.has(f))).toEqual(PENDING_REMOVAL);
  });

  it('marks as deprecated exactly the flags we know about', () => {
    const deprecated = runnerFlags().filter((f) => options.get(f)?.startsWith('deprecated'));
    expect(deprecated).toEqual(DEPRECATED_IN_USE);
    expect(options.get('--clip-on-cpu')).toBe('deprecated; use --backend te=cpu');
    expect(options.get('--vae-on-cpu')).toBe('deprecated; use --backend vae=cpu');
    expect(options.get('--diffusion-fa')).toBe('deprecated; use --flash-attn off,diffusion=on');
  });

  it('still runs video through -M vid_gen', () => {
    expect(options.get('-M')).toContain('vid_gen');
  });

  it('has --auto-fit as an on|off switch that is on by default', () => {
    expect(options.get('--auto-fit')).toMatch(/^on\|off \(default: on\)/);
    expect(flat).toContain('Disabled by explicit --params-backend');
  });

  it('reads --max-vram as a budget in GiB: 0 = live free VRAM, negative = keep that much free', () => {
    expect(options.get('--max-vram')).toContain('per-device budget in GiB');
    expect(flat).toContain('0 uses live free VRAM without an explicit budget; a negative value reserves that much free VRAM');
  });

  it('keeps --offload-to-cpu and the tiling switches the next items need', () => {
    for (const flag of ['--offload-to-cpu', '--vae-tiling', '--temporal-tiling', '--extra-tiling-args', '--lora-model-dir', '--tae', '--backend']) {
      expect(options.has(flag), flag).toBe(true);
    }
    expect(options.get('--temporal-tiling')).toBe('enable temporal tiling for supported video VAE decode');
  });

  it('has no --lora-multiplier any more', () => {
    expect(options.has('--lora-multiplier')).toBe(false);
  });
});
