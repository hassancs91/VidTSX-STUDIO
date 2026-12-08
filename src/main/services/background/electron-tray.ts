// The real tray icon: turns a TrayModel into an Electron Tray + Menu (T24).

import { app, Menu, nativeImage, Tray, type MenuItemConstructorOptions } from 'electron';
import path from 'path';
import type { TrayHandle } from './tray-controller';
import type { TrayAction, TrayModel } from './tray-menu-model';

function trayIconPath(): string {
  const file = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  return app.isPackaged ? path.join(process.resourcesPath, file) : path.join(app.getAppPath(), 'resources', file);
}

/** Throws when the icon image is missing or the tray cannot be made. */
export function makeElectronTray(onOpen: () => void): TrayHandle {
  const iconPath = trayIconPath();
  const image = nativeImage.createFromPath(iconPath);
  if (image.isEmpty()) throw new Error(`The tray icon image could not be loaded from ${iconPath}`);
  const tray = new Tray(image);
  // A left click opens the window; the menu is on the right click (Windows convention).
  tray.on('click', onOpen);
  return {
    show(model: TrayModel, onAction: (action: TrayAction) => void) {
      const items: MenuItemConstructorOptions[] = model.entries.map((entry) => {
        if (entry.kind === 'separator') return { type: 'separator' };
        if (entry.kind === 'status') return { label: entry.label, enabled: false };
        return { label: entry.label, click: () => onAction(entry.id) };
      });
      tray.setToolTip(model.tooltip);
      tray.setContextMenu(Menu.buildFromTemplate(items));
    },
    destroy() {
      if (!tray.isDestroyed()) tray.destroy();
    },
  };
}
