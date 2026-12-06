# MOSS-Image SFT: measurements (T04, plan step 0 gate)

Measured 2026-12-05. One 1024×1024 image at the family defaults: 50 steps,
CFG 3, `euler`, seed 42, prompt "a red lighthouse on a rocky coast at dusk,
photo". Model `MOSS-Image-SFT-Q4_0.gguf` with `Qwen3.5-9B-Q4_K_M.gguf`
(`--llm`), `flux2-vae.safetensors` and the Qwen3.5 tokenizer. Engine: the
pinned sd-cli `master-1106-532d2c1`. Q8_0 was not measured. Every run below
produced a correct picture.

"GPU" = peak `nvidia-smi` memory.used during the run minus the card's use
before it (sampled once a second). "RAM" = peak working set of `sd-cli.exe`.

## 6 GB laptop

RTX A3000 Laptop (6 GB), i7-11800H, 64 GB RAM, Windows 11. sd-cli through the app
(`window.api.imageGenerate`; Vulkan build for T01, T02 did not record its build); the planner
put the text encoder on the CPU (`--clip-on-cpu`).

| Run | Time | GPU | RAM | Notes |
|-----|------|-----|-----|-------|
| T01, custom import | 787.5 s (13.1 min) | 3,006 MiB (5,460 peak, 2,454 used by other programs) | 9.70 GB | other sessions were loading the laptop |
| T02, fresh profile, catalogue download | **273.5 s (4.6 min)** | not sampled | not sampled | clean run |

The laptop was busy with other sessions during T04 (CPU 100 %, GPU 64-76 %),
so no third laptop run was made. T02's run recorded no GPU, RAM or sd-cli
build and predates the app's 6 GB plan (encoder on the CPU + tiled decode), so
the card no longer shows a laptop time (T80, Hasan's decision 2026-12-05; model
runs are made on the Vagon machine only).

## GPU machine (Vagon "Planet")

Tesla T4 (15,360 MiB, driver 616.92), Xeon Platinum 8259CL 4 vCPU, 16 GB RAM,
Windows Server 2025. CUDA 12 build of sd-cli (the build the app installs for
an NVIDIA card), started with the app's exact argv (copied from the app's own
"sd-cli argv" log line) at normal priority, models on the persistent C: disk.

| Run | Flags | Time | GPU | RAM |
|-----|-------|------|-----|-----|
| a | none (the app's plan for this card) | 376.2 s (first read of the files from disk) | 11,385 MiB | 1.08 GB |
| c | none, again | **330.4 s (5.5 min)** | 11,360 MiB | 1.08 GB |
| b | `--clip-on-cpu` | 419.7 s | 6,618 MiB | 5.53 GB |
| d | `--offload-to-cpu --max-vram -1` (the plan's gate setting) | 348.4 s | 4,733 MiB | 8.88 GB |
| e | `--clip-on-cpu --vae-tiling` | 365.8 s | 4,139 MiB | 5.54 GB |

Sampling is ~6.3-6.6 s per step on the T4 (~350 s of each run); the encoder
takes ~7 s on the GPU and ~45 s on the 4 CPU cores; the decode 4-6 s.

sd-cli's own buffer log (CUDA): MOSS weights 3,174 MiB + sampling compute
587 MiB; Qwen3.5 weights 4,611 MiB + 8 MiB compute; FLUX.2 VAE 95 MiB +
**2,816 MiB decode compute** (176 MiB with `--vae-tiling`). The whole-image
decode is what makes the CUDA run peak: with the encoder on the CPU it reaches
6.6 GiB, more than a 6 GB card has. The Vulkan build on the laptop peaked at
~3.0 GiB in all.

## What the app does with these numbers

- **Floors:** 6 GB GPU and 16 GB RAM (`FAMILY_REQUIREMENTS.moss`), now hard for
  this family: below either one the card reads "can't run" and Generate is
  refused with "MOSS-Image can't run on this computer: it needs …" naming the
  graphics card and/or the system memory. Why 16 GB: with the encoder on the
  CPU or the weights offloaded, sd-cli alone holds 5.5-9.7 GB.
- **Memory plan:** MOSS now has a measured compute profile (`memory-estimate.ts`:
  sampling 1.0 GiB/MP, decode 3.5 GiB/MP, tiled decode 0.5 GiB). The plan is at
  or above every measured peak (within 1.1 GiB; `memory-estimate-moss.test.ts`).
  Resulting moves: 6 GB card = encoder on the CPU + tiled decode; 8 GB =
  encoder on the CPU; 12 GB = tiled decode; 16 GB = nothing moved.
- **Card:** "~5.5 min per 1024² image on a 16 GB T4; 6 GB cards are slower"
  (T4 run c), and the Tested chip (2026-12-05) on the Q4 entry. No laptop time
  is shown (T80, Hasan's decision 2026-12-05).
- **"Needs 12 GB" label:** not applied. The plan's rule is "more than 10
  minutes on the laptop"; no laptop time is on the card now, so the rule has
  no card figure to act on. T02's clean laptop run took 4.6 minutes (T01's
  13.1 minutes was taken under other sessions' load).
- **Recommended:** no, it stays under All models (about 5-6 minutes per image).

## 12 GB plan, RAM (review T05, worker 15, 2026-12-06)

T77 waived the 16 GB RAM floor from a 12 GB card. Measured on the same T4 with
the app itself choosing the plan for a 12 GB card (`VIDTSX_FAKE_HARDWARE=12,8`,
dev app, models on C:): the planner added `--vae-tiling` only (encoder and
weights on the GPU). One 1024×1024 image at the defaults (50 steps, CFG 3,
seed 42), sampled every 0.5 s:

| Time | GPU (above idle) | sd-cli peak working set | sd-cli peak private commit | System free memory drop |
|------|------------------|-------------------------|----------------------------|-------------------------|
| 366 s | 8,661 MiB | **1,029 MB** | 9,597 MB | ≤ 1.06 GB |

Resident RAM stays near 1 GB, so the waiver holds for physical memory. sd-cli
does commit ~9.6 GB of private memory it never touches (page file peak use on
the VM: 173 MB of a system-managed 23 GB file); a machine with 8 GB of RAM and
a small fixed page file was not tested. For comparison the 15 GB card's own plan
(nothing moved) committed up to 12.5 GB with the same ~1.0 GB working set.

## Prompt length (review T05, worker 18, 2026-12-06)

Re-timed for T85 on the same T4 in the installed app (release-1.5.3 @ c0f1aaca,
standard user, normal priority), the 15 GB card's own plan (nothing moved),
1024×1024, seed 42, CFG 3, euler, warm file cache. Times are the app's
`durationMs` (sd-cli start to image).

| Prompt | 4 steps | 12 steps | Per step (12 − 4) | Fixed part | 50 steps (est.) |
|--------|---------|----------|-------------------|------------|-----------------|
| 80 characters | 38.2 s | 90.1 s | 6.5 s | ≈ 12 s | ≈ 336 s |
| 8,000 characters | 49.7 s | 120.5 s (twice) | 8.85 s | ≈ 14 s | ≈ 457 s |

An 8,000-character prompt costs about 1.4× per step (1.36× in total), not the
≈ 5× of worker 15's single run (383 s at 12 steps, 2026-12-06 morning), which
did not reproduce. The first short run on a cold file cache took 137 s at 12
steps. Since T91 (worker 19) the Image Studio hint uses this run (the 8.85 s / 6.5 s
per-step ratio, linear from 1× at a short prompt: "about 1.4×" at 8,000 characters);
worker 15's ≈ 5× run is kept above for the record only.
