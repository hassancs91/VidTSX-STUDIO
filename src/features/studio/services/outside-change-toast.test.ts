import { describe, expect, it } from 'vitest';
import {
  OUTSIDE_CHANGE_KEPT_EDITS,
  OUTSIDE_CHANGE_RELOADED,
  OUTSIDE_CHANGE_UNREADABLE,
  outsideChangeReloadMessage,
} from './outside-change-toast';

describe('outside-change toast messages (1.6.2 Item 2)', () => {
  it('says only that the project was loaded again when nothing was unsaved', () => {
    const msg = outsideChangeReloadMessage();
    expect(msg).toBe(OUTSIDE_CHANGE_RELOADED);
    expect(msg).not.toContain('Versions');
    expect(msg).not.toContain('project.json');
    expect(msg).not.toContain('—');
  });

  it('says unsaved changes are kept under Versions and undo starts over when a version was kept', () => {
    const msg = outsideChangeReloadMessage('project.2026-12-15T12-00-00-000Z.json');
    expect(msg).toBe(OUTSIDE_CHANGE_KEPT_EDITS);
    expect(msg).toContain('Versions');
    expect(msg).toContain('undo starts over');
    expect(msg).not.toContain('project.json');
    expect(msg).not.toContain('—');
  });

  it('error message never names project.json and tells the user what to do', () => {
    expect(OUTSIDE_CHANGE_UNREADABLE).toContain('restore a version');
    expect(OUTSIDE_CHANGE_UNREADABLE).not.toContain('project.json');
    expect(OUTSIDE_CHANGE_UNREADABLE).not.toContain('—');
  });
});
