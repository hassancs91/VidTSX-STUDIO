import { describe, expect, it } from 'vitest';
import { AI_RUNTIME_CATALOGUE, AI_RUNTIME_CU130_ENTRY } from './catalogue';
import type { AiRuntimeCatalogueEntry } from './catalogue';
import { chooseVariant } from './preflight';
import type { GpuFacts } from './preflight';
import {
  chooseBuild,
  isRtx50Series,
  resolveRequestedBuild,
  resolveRuntimeBuild,
  runtimeBuildCatalogue,
  runtimeFallback,
  slotOfBuild,
} from './runtime-build';

const minDriver = AI_RUNTIME_CATALOGUE.cu126.minDriver;

/** A driver above today's cu126 floor (the one the existing preflight tests use). */
const DRIVER = '592.82';

function card(name: string, vramTotalMB = 16384, driverVersion: string | null = DRIVER): GpuFacts {
  return { name, driverVersion, vramTotalMB };
}

/** TEST FIXTURE, not a real build: stands in for the entry build-stack.ps1 will print. */
const FIXTURE_CU130: AiRuntimeCatalogueEntry = {
  ...AI_RUNTIME_CATALOGUE.cu126,
  variant: 'cu130',
  urls: ['https://example.invalid/fixture-cu130.zip'],
  sha256: 'fixture',
  torch: 'fixture+cu130',
  cuda: '13.0',
  minDriver: null,
};

const ABSENT = runtimeBuildCatalogue(AI_RUNTIME_CATALOGUE, null);
const PRESENT = runtimeBuildCatalogue(AI_RUNTIME_CATALOGUE, FIXTURE_CU130);

const RTX_50 = [
  'NVIDIA GeForce RTX 5090',
  'NVIDIA GeForce RTX 5090 D',
  'NVIDIA GeForce RTX 5080',
  'NVIDIA GeForce RTX 5070 Ti',
  'NVIDIA GeForce RTX 5070',
  'NVIDIA GeForce RTX 5060 Ti',
  'NVIDIA GeForce RTX 5060',
  'NVIDIA GeForce RTX 5050',
  'NVIDIA GeForce RTX 5070 Laptop GPU',
  'NVIDIA GeForce RTX 5070 Ti Laptop GPU',
  'NVIDIA GeForce RTX 5090 Laptop GPU',
  'GeForce RTX 5080',
  'nvidia geforce rtx 5060',
  'NVIDIA RTX PRO 6000 Blackwell Workstation Edition',
];

const NOT_RTX_50 = [
  'NVIDIA GeForce RTX 4090',
  'NVIDIA GeForce RTX 3060',
  'NVIDIA RTX A3000 Laptop GPU',
  'NVIDIA GeForce GTX 1660',
  'NVIDIA GeForce GTX 1650 Ti with Max-Q Design',
  'NVIDIA RTX A5000',
  'NVIDIA RTX 5000 Ada Generation',
  'Quadro RTX 5000',
  'AMD Radeon RX 9070 XT',
  'AMD Radeon RX 7900 XTX',
  'Intel(R) Arc(TM) A770 Graphics',
  'Intel(R) UHD Graphics 630',
];

describe('isRtx50Series', () => {
  it.each(RTX_50)('%s is an RTX 50 card', (name) => {
    expect(isRtx50Series(name)).toBe(true);
  });

  it.each(NOT_RTX_50)('%s is not', (name) => {
    expect(isRtx50Series(name)).toBe(false);
  });

  it('is false without a name', () => {
    expect(isRtx50Series(null)).toBe(false);
    expect(isRtx50Series(undefined)).toBe(false);
    expect(isRtx50Series('')).toBe(false);
  });
});

describe('chooseBuild', () => {
  it.each(RTX_50)('%s wants the CUDA 13.0 build', (name) => {
    const c = chooseBuild(card(name), minDriver);
    expect(c.build).toBe('cu130');
    expect(c.reason).toContain('CUDA 13.0');
  });

  it.each(['NVIDIA GeForce RTX 4090', 'NVIDIA GeForce RTX 3060', 'NVIDIA RTX A3000 Laptop GPU', 'NVIDIA GeForce GTX 1660'])(
    '%s keeps today\'s build and today\'s reason',
    (name) => {
      const gpu = card(name, 6144);
      const today = chooseVariant(gpu, minDriver);
      expect(today.variant).toBe('cu126');
      expect(chooseBuild(gpu, minDriver)).toEqual({ build: 'cu126', reason: today.reason });
    },
  );

  it('keeps today\'s choice when there is no NVIDIA card', () => {
    const today = chooseVariant(null, minDriver);
    expect(chooseBuild(null, minDriver)).toEqual({ build: 'cpu', reason: today.reason });
    expect(chooseBuild({ name: null, driverVersion: null, vramTotalMB: null }, minDriver).build).toBe('cpu');
  });

  it('runs today\'s VRAM and driver rules first, also for an RTX 50 card', () => {
    expect(chooseBuild(card('NVIDIA GeForce MX450', 2048), minDriver).build).toBe('cpu');
    const oldDriver = chooseBuild(card('NVIDIA GeForce RTX 5090', 32768, '471.11'), minDriver);
    expect(oldDriver.build).toBe('cpu');
    expect(oldDriver.reason).toMatch(/update the driver/);
  });
});

describe('resolveRuntimeBuild', () => {
  it('no cu130 entry: an RTX 50 card gets the CPU runtime and the message', () => {
    const r = resolveRuntimeBuild(card('NVIDIA GeForce RTX 5070 Laptop GPU', 8192), ABSENT);
    expect(r.build).toBe('cpu');
    expect(r.variant).toBe('cpu');
    expect(r.entry).toBe(AI_RUNTIME_CATALOGUE.cpu);
    expect(r.fallback).toEqual({
      wanted: 'cu130',
      code: 'build-not-available',
      message:
        'Your graphics card (NVIDIA GeForce RTX 5070 Laptop GPU) needs a newer AI runtime that is not available yet. ' +
        'The CPU runtime is used for now: local AI tools work, but slowly.',
    });
    expect(r.reason).toBe(r.fallback?.message);
  });

  it('cu130 entry present: the same card installs that entry in the GPU slot', () => {
    const r = resolveRuntimeBuild(card('NVIDIA GeForce RTX 5070 Laptop GPU', 8192), PRESENT);
    expect(r.build).toBe('cu130');
    expect(r.entry).toBe(FIXTURE_CU130);
    expect(r.variant).toBe('cu126');
    expect(r.fallback).toBeNull();
  });

  it('the cu130 driver floor is the entry\'s minDriver (fixture number, not a real floor)', () => {
    const withFloor = runtimeBuildCatalogue(AI_RUNTIME_CATALOGUE, { ...FIXTURE_CU130, minDriver: '600.00' });
    const below = resolveRuntimeBuild(card('NVIDIA GeForce RTX 5080', 16384, '592.82'), withFloor);
    expect(below.build).toBe('cpu');
    expect(below.reason).toBe('NVIDIA driver 592.82 is older than 600.00; update the driver to use the GPU runtime.');
    expect(below.fallback).toBeNull();
    expect(resolveRuntimeBuild(card('NVIDIA GeForce RTX 5080', 16384, '600.00'), withFloor).build).toBe('cu130');
    expect(resolveRuntimeBuild(card('NVIDIA GeForce RTX 5080', 16384, null), withFloor).build).toBe('cu130');
  });

  it.each([ABSENT, PRESENT])('every other machine is unchanged, with or without the entry', (catalogue) => {
    const rtx40 = resolveRuntimeBuild(card('NVIDIA GeForce RTX 4090', 24564), catalogue);
    expect(rtx40).toMatchObject({ build: 'cu126', variant: 'cu126', fallback: null });
    expect(rtx40.entry).toBe(AI_RUNTIME_CATALOGUE.cu126);
    const none = resolveRuntimeBuild(null, catalogue);
    expect(none).toMatchObject({ build: 'cpu', variant: 'cpu', fallback: null });
    expect(none.entry).toBe(AI_RUNTIME_CATALOGUE.cpu);
  });

  it('reads the cu130 slot of catalogue.ts by default', () => {
    expect(runtimeBuildCatalogue(AI_RUNTIME_CATALOGUE).cu130).toBe(AI_RUNTIME_CU130_ENTRY);
    // Guards the day the real entry is pasted: it must be the cu130 build, with a real hash.
    if (AI_RUNTIME_CU130_ENTRY) {
      expect(AI_RUNTIME_CU130_ENTRY.variant).toBe('cu130');
      expect(AI_RUNTIME_CU130_ENTRY.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});

describe('resolveRequestedBuild', () => {
  const rtx50 = card('NVIDIA GeForce RTX 5090', 32768);

  it('no slot asked: the default', () => {
    expect(resolveRequestedBuild(undefined, rtx50, ABSENT)).toEqual(resolveRuntimeBuild(rtx50, ABSENT));
    expect(resolveRequestedBuild(undefined, rtx50, PRESENT).build).toBe('cu130');
  });

  it('the CPU slot is always the CPU build, without a fallback note', () => {
    expect(resolveRequestedBuild('cpu', rtx50, PRESENT)).toMatchObject({ build: 'cpu', variant: 'cpu', fallback: null });
  });

  it('the GPU slot on an RTX 50 card never installs cu126', () => {
    const absent = resolveRequestedBuild('cu126', rtx50, ABSENT);
    expect(absent.build).toBe('cpu');
    expect(absent.fallback?.code).toBe('build-not-available');
    expect(resolveRequestedBuild('cu126', rtx50, PRESENT).build).toBe('cu130');
  });

  it('the GPU slot elsewhere is cu126, not re-checked, as before', () => {
    expect(resolveRequestedBuild('cu126', card('NVIDIA GeForce RTX 3060', 12288), ABSENT).build).toBe('cu126');
    expect(resolveRequestedBuild('cu126', null, PRESENT).build).toBe('cu126');
  });
});

describe('slotOfBuild / runtimeFallback', () => {
  it('maps a build to the renderer slot', () => {
    expect(slotOfBuild('cu130')).toBe('cu126');
    expect(slotOfBuild('cu126')).toBe('cu126');
    expect(slotOfBuild('cpu')).toBe('cpu');
  });

  it('words both fallbacks, with or without a card name', () => {
    expect(runtimeFallback('build-unsupported-card', 'cu126', 'NVIDIA GeForce RTX 5080').message).toBe(
      'Your graphics card (NVIDIA GeForce RTX 5080) is not supported by the installed AI runtime build. ' +
        'The CPU runtime is used for now: local AI tools work, but slowly.',
    );
    expect(runtimeFallback('build-not-available', 'cu130', null).message).toMatch(/^Your graphics card needs a newer AI runtime/);
  });
});
