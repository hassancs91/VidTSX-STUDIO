/**
 * The pre-flight rule for reference images with the Local provider.
 *
 * Local (on-device) image models cannot use reference images yet: main refuses
 * such a run ("Reference-image generation is not supported by local models
 * yet…"). This rule lets the panel say so BEFORE the run: a short hint, and
 * the reference picker greyed. The picker stays clickable, so the user can
 * turn the references off — the hint names that and the other way out.
 */

/** The hint shown under the reference picker. */
export const LOCAL_REFERENCE_HINT =
  'Local models cannot use reference images yet. Turn the references off, or pick a cloud model.';

export interface LocalReferenceHint {
  /** The text to show, or null when there is nothing to say. */
  hint: string | null;
  /** True when the reference picker is drawn greyed (it stays clickable). */
  greyed: boolean;
}

/**
 * @param providerIsLocal      the active image provider is the Local one
 * @param activeReferenceCount how many reference images are switched on now
 */
export function localReferenceHint(
  providerIsLocal: boolean,
  activeReferenceCount: number,
): LocalReferenceHint {
  // `> 0` is false for NaN and for a negative count: both read as "no reference".
  const blocked = providerIsLocal && activeReferenceCount > 0;
  return { hint: blocked ? LOCAL_REFERENCE_HINT : null, greyed: blocked };
}
