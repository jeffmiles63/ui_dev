/**
 * Node checks for passkey helper functions that do not need a browser.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  base64urlDecode,
  base64urlEncode,
  isPasskeySupported,
} from './passkey.js';

describe('passkey helper', () => {
  it('reports WebAuthn as unavailable in Node', () => {
    assert.equal(isPasskeySupported(), false);
  });

  it('round-trips empty input', () => {
    assert.equal(base64urlEncode(new Uint8Array()), '');
    assert.equal(base64urlDecode('').length, 0);
  });

  it('round-trips a Uint8Array', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    assert.deepEqual(base64urlDecode(base64urlEncode(bytes)), bytes);
  });

  it('round-trips an ArrayBuffer', () => {
    const bytes = new Uint8Array([9, 8, 7, 6]);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    assert.deepEqual(base64urlDecode(base64urlEncode(buffer)), bytes);
  });

  it('round-trips a typed-array view', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    const view = new Uint8Array(bytes.buffer, 1, 3);
    assert.deepEqual([...base64urlDecode(base64urlEncode(view))], [1, 2, 250]);
  });

  it('decodes standard base64 as well as base64url', () => {
    assert.deepEqual([...base64urlDecode('AQID')], [1, 2, 3]);
    assert.equal(base64urlEncode(new Uint8Array([251, 255])), '-_8');
    assert.deepEqual([...base64urlDecode('-_8')], [251, 255]);
  });
});
