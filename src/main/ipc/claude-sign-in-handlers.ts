import { app } from 'electron';
import type { LlmClaudeSignInResponse } from '@shared/ipc/types';
import { launchClaudeSignIn } from '../services/claude-sign-in';

/** C1: AI › Providers › Claude (subscription) › Sign in. */
export async function handleLlmClaudeSignIn(): Promise<LlmClaudeSignInResponse> {
  try {
    return await launchClaudeSignIn({
      platform: process.platform,
      packaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
      appPath: app.getAppPath(),
    });
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
