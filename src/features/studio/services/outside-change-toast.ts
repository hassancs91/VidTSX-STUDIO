// Plain toast messages when another program changes an open Studio project.

export const OUTSIDE_CHANGE_RELOADED =
  'Another program changed this project, so it was loaded again.';

export const OUTSIDE_CHANGE_KEPT_EDITS =
  'Another program changed this project, so it was loaded again. Your unsaved changes are kept under Versions, and undo starts over.';

export const OUTSIDE_CHANGE_UNREADABLE =
  "This project was changed by another program and can't be read. Fix it or restore a version. The Studio won't save over it.";

export function outsideChangeReloadMessage(keptVersion?: string): string {
  return keptVersion ? OUTSIDE_CHANGE_KEPT_EDITS : OUTSIDE_CHANGE_RELOADED;
}
