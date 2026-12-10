// Parses a dotenv-style file (KEY=value lines, # comments) into a plain object.
// Used by the smoke check to start the app from `.env.example`'s values. It
// never reads the real `.env`: callers pass the example file's path.
import { readFileSync } from 'node:fs';

/**
 * @param {string} text dotenv text
 * @returns {Record<string, string>} the assignments, in file order
 */
export function parseEnvText(text) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) throw new Error(`Not a KEY=value line: "${line}"`);
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) throw new Error(`Bad variable name: "${key}"`);
    let value = line.slice(eq + 1).trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    out[key] = value;
  }
  return out;
}

/** @param {string} filePath */
export function readEnvFile(filePath) {
  return parseEnvText(readFileSync(filePath, 'utf-8'));
}
