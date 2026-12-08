import { describe, expect, it } from 'vitest';
import { checkInstallRequest } from './install-request';

describe('install request check', () => {
  it('accepts nothing, an empty object and a yes/no force', () => {
    expect(checkInstallRequest(undefined)).toEqual({ ok: true, force: false });
    expect(checkInstallRequest({})).toEqual({ ok: true, force: false });
    expect(checkInstallRequest({ force: true })).toEqual({ ok: true, force: true });
    expect(checkInstallRequest({ force: false })).toEqual({ ok: true, force: false });
  });
  it('refuses other shapes, values and fields in plain words', () => {
    expect(checkInstallRequest({ force: 'yes' })).toEqual({ ok: false, error: '"Install now" must be yes or no.' });
    expect(checkInstallRequest('force')).toMatchObject({ ok: false });
    expect(checkInstallRequest([true])).toMatchObject({ ok: false });
    expect(checkInstallRequest({ force: true, path: "C:\\x'; DROP TABLE" })).toEqual({ ok: false, error: 'The install request is not valid.' });
  });
});
