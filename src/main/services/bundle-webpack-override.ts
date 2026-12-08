// The webpack config changes every render bundle gets (bundle-worker.ts): the
// app's node_modules and app-source aliases, and for a confined bundle (TSX
// source sent through the door, T122) the confine plugin, with the app's own
// packages looked up first.

import path from 'path';
import type { Configuration } from 'webpack';
import { BundleConfinePlugin, type BundleConfine } from './bundle-confine';

export interface OverrideInput {
  /** app.getAppPath(): node_modules and app-source aliases resolve from here. */
  appPath: string;
  /** Set for door source: the bundle may read only these files and packages. */
  confine?: BundleConfine;
}

export function makeWebpackOverride(input: OverrideInput): (config: Configuration) => Configuration {
  return (config) => {
    config.resolve = config.resolve || {};
    const appModules = path.join(input.appPath, 'node_modules');
    const modules = config.resolve.modules || ['node_modules'];
    config.resolve.modules = input.confine ? [appModules, ...modules] : [...modules, appModules];
    // App-source path aliases, mirroring electron.vite.config — let generated
    // render entries resolve app `@shared/...`/`@features/...` imports.
    // Harmless for Creator user-TSX bundling — user code never uses these
    // prefixes. A confined bundle may not read app source, so the plugin
    // refuses whatever they resolve to there.
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      '@shared': path.join(input.appPath, 'src', 'shared'),
      '@features': path.join(input.appPath, 'src', 'features'),
      '@renderer': path.join(input.appPath, 'src', 'renderer'),
    };
    if (input.confine) config.plugins = [...(config.plugins || []), new BundleConfinePlugin(input.confine)];
    return config;
  };
}
