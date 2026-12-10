/**
 * Licence data for the model catalogues (plan track L, L1). One constant per
 * licence; catalogue entries reference it (`licence: LICENCES.apache2`).
 *
 * Every licence, level and note here was written from a page read on
 * 2026-11-17 (which page, entry by entry, is recorded in the licence ledger
 * handed over with the 2.0 release). A note says what the licence text says
 * in plain words; it is not legal advice. Never add a licence from memory:
 * read its page first.
 */
import type { ModelLicence } from './licence';

export const LICENCES = {
  apache2: {
    id: 'apache-2.0',
    name: 'Apache-2.0',
    level: 'permissive',
    url: 'https://www.apache.org/licenses/LICENSE-2.0',
  },
  mit: {
    id: 'mit',
    name: 'MIT',
    level: 'permissive',
    url: 'https://opensource.org/license/mit',
  },
  /** Stable Diffusion 1.5 and models built on it. */
  openrailM: {
    id: 'creativeml-openrail-m',
    name: 'CreativeML OpenRAIL-M',
    level: 'conditional',
    url: 'https://github.com/CompVis/stable-diffusion/blob/main/LICENSE',
    note:
      'Free to use, with a list of uses that are not allowed (Attachment A). ' +
      'The same restrictions and a copy of the licence go with any copy of the model that is passed on.',
  },
  /** SDXL and models built on it. */
  openrailPlusPlus: {
    id: 'openrail++',
    name: 'CreativeML OpenRAIL++-M',
    level: 'conditional',
    url: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/LICENSE.md',
    note:
      'Free to use, with a list of uses that are not allowed (Attachment A). ' +
      'The same restrictions go with any copy of the model that is passed on.',
  },
  /** Stable Diffusion 3.5 (Medium, Large, Large Turbo). */
  stabilityCommunity: {
    id: 'stabilityai-ai-community',
    name: 'Stability AI Community License',
    level: 'conditional',
    url: 'https://huggingface.co/stabilityai/stable-diffusion-3.5-large/blob/main/LICENSE.md',
    note:
      'Free for research, non-commercial use, and commercial use by people or organisations with annual revenue under US $1,000,000. ' +
      'Commercial users register with Stability AI; above that revenue a licence must be requested from Stability AI.',
  },
  /**
   * SDXL Turbo. The model page names the licence `sai-nc-community`
   * (non-commercial); the LICENSE.md it links to is the Stability AI
   * Community License text. Kept at the stricter level (decision 2).
   */
  sdxlTurbo: {
    id: 'sai-nc-community',
    name: 'Stability AI Non-Commercial Community License (sai-nc-community)',
    level: 'non-commercial',
    url: 'https://huggingface.co/stabilityai/sdxl-turbo/blob/main/LICENSE.md',
    note:
      'The model page names its licence "sai-nc-community" (non-commercial). ' +
      'The licence file it links to is the Stability AI Community License, which has its own section on commercial use.',
  },
  /** FLUX.2 klein 9B. */
  fluxNonCommercial: {
    id: 'flux-non-commercial-license',
    name: 'FLUX Non-Commercial License v2.1',
    level: 'non-commercial',
    url: 'https://huggingface.co/black-forest-labs/FLUX.2-klein-9B/blob/main/LICENSE.md',
    note:
      'The model may be used for non-commercial purposes only; any other use needs a licence requested from Black Forest Labs. ' +
      'The licence has its own clause on generated outputs.',
  },
  /** FLUX.1 Dev, FLUX.1 Fill Dev, FLUX.1 Mini. */
  flux1DevNonCommercial: {
    id: 'flux-1-dev-non-commercial-license',
    name: 'FLUX.1 [dev] Non-Commercial License',
    level: 'non-commercial',
    url: 'https://huggingface.co/black-forest-labs/FLUX.1-dev/blob/main/LICENSE.md',
    note:
      'The model may be used for non-commercial purposes only; any other use needs a licence requested from Black Forest Labs. ' +
      'The licence has its own clause on generated outputs.',
  },
  /** FLUX.1 Mini: its repo carries an older copy of the FLUX.1 [dev] licence, with its own wording. */
  fluxMiniNonCommercial: {
    id: 'flux-1-dev-non-commercial-license-flux-mini',
    name: 'FLUX.1 [dev] Non-Commercial License (the copy in the FLUX.1 Mini repo)',
    level: 'non-commercial',
    url: 'https://huggingface.co/TencentARC/flux-mini/blob/main/LICENSE.md',
    note:
      'The model may be used for non-commercial purposes only. ' +
      'This copy of the licence counts a use as non-commercial only when no payment arises from the use of the model or its output.',
  },
  /** Deliberate (stated in the model page's README, not in a licence file). */
  ccByNcNd4: {
    id: 'cc-by-nc-nd-4.0',
    name: 'CC BY-NC-ND 4.0',
    level: 'non-commercial',
    url: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
    note:
      'Non-commercial use only, with credit and without changes to the model. ' +
      'The model page says to contact the author for commercial use.',
  },
  /** LTX-2.3 (Dev and Distilled) and its own companion files. */
  ltx2Community: {
    id: 'ltx-2-community-license-agreement',
    name: 'LTX-2 Community License Agreement',
    level: 'conditional',
    // `LICENSE-2` is the model licence; `LICENSE` in the same repo is Apache-2.0 for the code.
    url: 'https://github.com/Lightricks/LTX-2/blob/main/LICENSE-2',
    note:
      'Free to use within the restrictions of the licence (Attachment A). ' +
      'Entities with annual revenue of at least US $10,000,000 are required to obtain a paid commercial licence from Lightricks.',
  },
  /** Gemma 2 and Gemma 3: the local LLM entries, and the text encoder LTX-2.3 downloads. */
  gemma: {
    id: 'gemma',
    name: 'Gemma Terms of Use',
    level: 'conditional',
    url: 'https://ai.google.dev/gemma/terms',
    note:
      'Use follows the Gemma Terms of Use and their Prohibited Use Policy. ' +
      'The use restrictions go with any copy of the model that is passed on.',
  },
  /** Llama 3.1 (Meta). The text is the LICENSE of Meta's llama-models repo; the model repos are gated. */
  llama31Community: {
    id: 'llama3.1',
    name: 'Llama 3.1 Community License Agreement',
    level: 'conditional',
    url: 'https://github.com/meta-llama/llama-models/blob/main/models/llama3_1/LICENSE',
    note:
      'Use follows the Llama 3.1 Community License and its Acceptable Use Policy. ' +
      'Passing the model on requires a copy of the licence and a visible "Built with Llama"; a licensee whose ' +
      'products had more than 700 million monthly active users when the version was released must request a licence from Meta.',
  },
  /** Llama 3.2 (Meta). The text is the LICENSE of Meta's llama-models repo; the model repos are gated. */
  llama32Community: {
    id: 'llama3.2',
    name: 'Llama 3.2 Community License Agreement',
    level: 'conditional',
    url: 'https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/LICENSE',
    note:
      'Use follows the Llama 3.2 Community License and its Acceptable Use Policy. ' +
      'Passing the model on requires a copy of the licence and a visible "Built with Llama"; a licensee whose ' +
      'products had more than 700 million monthly active users when the version was released must request a licence from Meta.',
  },
  /** Llama 3.3 (Meta). The text is the LICENSE of Meta's llama-models repo; the model repos are gated. */
  llama33Community: {
    id: 'llama3.3',
    name: 'Llama 3.3 Community License Agreement',
    level: 'conditional',
    url: 'https://github.com/meta-llama/llama-models/blob/main/models/llama3_3/LICENSE',
    note:
      'Use follows the Llama 3.3 Community License and its Acceptable Use Policy. ' +
      'Passing the model on requires a copy of the licence and a visible "Built with Llama"; a licensee whose ' +
      'products had more than 700 million monthly active users when the version was released must request a licence from Meta.',
  },
  /** Qwen2.5 3B (the other Qwen2.5 sizes of the local LLM catalogue are Apache-2.0). */
  qwenResearch: {
    id: 'qwen-research',
    name: 'Qwen Research License Agreement',
    level: 'non-commercial',
    url: 'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/blob/main/LICENSE',
    note:
      'For non-commercial use only, which the licence defines as research or evaluation purposes. ' +
      'Commercial use requires a separate licence from Alibaba Cloud.',
  },
  /** eSpeak NG's data folder, which eight voice archives of the audio catalogue carry (the text is its COPYING file). */
  gpl3EspeakNg: {
    id: 'gpl-3.0-or-later',
    name: 'GNU GPL v3.0 or later (eSpeak NG data)',
    level: 'conditional',
    url: 'https://github.com/espeak-ng/espeak-ng/blob/master/COPYING',
    note:
      "The download includes eSpeak NG's pronunciation data under the GNU GPL version 3 or later: free to use, " +
      'also commercially, but anyone who passes that data on must keep it under the same licence and offer its source.',
  },
  /** SenseVoice (FunASR family). Section 3 of the text says "for reference and learning purposes only". */
  funasrModel: {
    id: 'funasr-model-license-1.1',
    name: 'FunASR Model Open Source License Agreement 1.1',
    level: 'non-commercial',
    url: 'https://github.com/modelscope/FunASR/blob/main/MODEL_LICENSE',
    note:
      'The licence text says the model is for reference and learning only, and asks you to name the source and ' +
      "its authors and keep the model's name. The project's page says commercial use is allowed when the licence " +
      'is followed, but the licence owner has not confirmed that yet.',
  },
  /** A Piper voice whose card names CC BY 4.0 as the licence of its recordings (LibriTTS-R). */
  ccBy4: {
    id: 'cc-by-4.0',
    name: 'CC BY 4.0',
    level: 'conditional',
    url: 'https://creativecommons.org/licenses/by/4.0/',
    note: 'Free to use, also commercially. If you share the voice or something built from it, credit its makers.',
  },
  /** The Piper voice Amy: its card says "License: See URL", and that URL is a CC BY-SA 4.0 repository. */
  ccBySa4: {
    id: 'cc-by-sa-4.0',
    name: 'CC BY-SA 4.0',
    level: 'conditional',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    note:
      'Free to use, also commercially. If you share the voice or something built from it, credit its makers ' +
      'and keep it under the same licence.',
  },
  /** The Piper voice Lessac, and a voice fine-tuned from it: the card names only the licence of the recordings. */
  lessacBlizzard2013: {
    id: 'blizzard-2013-lessac-research',
    name: 'Blizzard 2013 Research Licence (Lessac recordings)',
    level: 'non-commercial',
    url: 'https://www.cstr.ed.ac.uk/projects/blizzard/2013/lessac_blizzard2013/license.html',
    note:
      'The voice is built on recordings released under a research licence: for research and exploration only, ' +
      'not for any commercial purpose.',
  },
  /** The Piper voice GLaDOS: MIT in its project, whose page also says the character is Valve's. */
  gladosFanVoice: {
    id: 'mit-glados',
    name: 'MIT (GLaDOS fan project)',
    level: 'conditional',
    url: 'https://github.com/dnhkng/GlaDOS/blob/main/LICENSE.txt',
    note: 'Published under the MIT licence by a fan project. Its page states that GLaDOS and Portal belong to Valve.',
  },
} as const satisfies Record<string, ModelLicence>;

/**
 * A model shared on Civitai: the creator sets the permissions on the model
 * page, and they differ from model to model, so each page is its own licence.
 */
export function civitaiCreatorTerms(modelId: number, slug: string): ModelLicence {
  return {
    id: `civitai-${modelId}`,
    name: 'Civitai creator permissions',
    level: 'conditional',
    url: `https://civitai.com/models/${modelId}/${slug}`,
    note:
      'Shared on Civitai. The creator sets the permissions on the model page ' +
      '(commercial use of images, credit, selling the model, derivatives).',
  };
}
