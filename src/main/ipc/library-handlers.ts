import type {
  LibraryBrandDefaultSetRequest,
  LibraryBrandDefaultSetResponse,
  LibraryBrandDeleteRequest,
  LibraryBrandDeleteResponse,
  LibraryBrandSaveRequest,
  LibraryBrandSaveResponse,
  LibraryBrandsGetResponse,
  LibraryCaptureTriggerRequest,
  LibraryCaptureTriggerResponse,
  LibraryDescriptionSetRequest,
  LibraryDescriptionSetResponse,
  LibraryIndexGetResponse,
  LibrarySizesGetResponse,
} from '@shared/ipc/types';
import { prefetchBrandFonts } from '../services/brand-fonts';
import { triggerVisibleCapture } from '../services/library/capture';
import { getDefaultBrandId, setDefaultBrandId } from '../services/library/brand-default';
import {
  createBrand,
  deleteBrand,
  listBrands,
  readBrand,
  updateBrand,
} from '../services/library/brand-store';
import { ensureLibraryRoot } from '../services/library/library-paths';
import { scanLibrary, setDescription } from '../services/library/library-store';
import { getLibrarySizes } from '../services/library/library-sizes';

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** library:index:get — scan + reconcile, return the fresh entries. */
export async function handleLibraryIndexGet(): Promise<LibraryIndexGetResponse> {
  try {
    const root = await ensureLibraryRoot();
    const entries = await scanLibrary(root);
    return { success: true, root, entries };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
}

export async function handleLibraryDescriptionSet(
  _event: Electron.IpcMainInvokeEvent,
  data: LibraryDescriptionSetRequest
): Promise<LibraryDescriptionSetResponse> {
  try {
    const root = await ensureLibraryRoot();
    await setDescription(root, data.relPath, data.description);
    return { success: true };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
}

export async function handleLibrarySizesGet(): Promise<LibrarySizesGetResponse> {
  try {
    const root = await ensureLibraryRoot();
    return { success: true, sizes: await getLibrarySizes(root) };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
}

// ─── Brands (L3/D11) ───

export async function handleLibraryBrandsGet(): Promise<LibraryBrandsGetResponse> {
  try {
    const root = await ensureLibraryRoot();
    const brands = await listBrands(root);
    const defaultBrandId = getDefaultBrandId();
    return {
      success: true,
      brands,
      // Surface the default only while it points at a real brand — a stale
      // pointer (deleted outside the app) reads as "no default".
      ...(defaultBrandId && brands.some((b) => b.id === defaultBrandId)
        ? { defaultBrandId }
        : {}),
    };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
}

export async function handleLibraryBrandSave(
  _event: Electron.IpcMainInvokeEvent,
  data: LibraryBrandSaveRequest
): Promise<LibraryBrandSaveResponse> {
  try {
    const root = await ensureLibraryRoot();
    const brand = data.brandId
      ? await updateBrand(root, data.brandId, data.input)
      : await createBrand(root, data.input);
    // Gap 10: warm the font cache now, so the first preview and an offline
    // export already have the brand's fonts. Fire and forget.
    prefetchBrandFonts(brand.fonts);
    return { success: true, brand };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
}

export async function handleLibraryBrandDelete(
  _event: Electron.IpcMainInvokeEvent,
  data: LibraryBrandDeleteRequest
): Promise<LibraryBrandDeleteResponse> {
  try {
    const root = await ensureLibraryRoot();
    await deleteBrand(root, data.brandId);
    if (getDefaultBrandId() === data.brandId) setDefaultBrandId(null);
    return { success: true };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
}

export async function handleLibraryBrandDefaultSet(
  _event: Electron.IpcMainInvokeEvent,
  data: LibraryBrandDefaultSetRequest
): Promise<LibraryBrandDefaultSetResponse> {
  try {
    if (data.brandId !== null) {
      const root = await ensureLibraryRoot();
      if (!(await readBrand(root, data.brandId))) {
        return { success: false, error: `Brand not found: ${data.brandId}` };
      }
    }
    setDefaultBrandId(data.brandId);
    return { success: true };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
}

/**
 * library:capture:trigger — the visible-capture chip's buttons. Resolves the
 * waiting capture in services/library/capture.ts; false when nothing waits
 * (the window was closed or the capture already finished).
 */
export async function handleLibraryCaptureTrigger(
  _event: Electron.IpcMainInvokeEvent,
  data: LibraryCaptureTriggerRequest
): Promise<LibraryCaptureTriggerResponse> {
  try {
    if (!triggerVisibleCapture(data.action)) {
      return { success: false, error: 'No visible capture is waiting' };
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
}
