/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* eslint-disable no-shadow */

/** An error whose message is a Fluent ID. */
export class ToolError extends Error {
  constructor(l10nId, l10nArgs = {}) {
    super(l10nId);
    this.l10nId = l10nId;
    this.l10nArgs = l10nArgs;
  }
}

/**
 * Parses JSON. Numbers that JavaScript would round keep their digits as a
 * JSON.rawJSON object.
 *
 * @param {string} text
 * @returns {any}
 */
export function parseJSON(text) {
  try {
    return JSON.parse(text, (_key, value, { source } = {}) =>
      typeof value == "number" && source && String(value) != source
        ? JSON.rawJSON(source)
        : value
    );
  } catch (error) {
    throw new ToolError("pacbweb-json-error", { message: error.message });
  }
}

/**
 * @param {string} text
 * @param {number} [indent] 0 for a single line.
 * @returns {string}
 */
export function formatJSON(text, indent = 2) {
  return JSON.stringify(parseJSON(text), null, indent);
}

export function isContainer(value) {
  return !!value && typeof value == "object" && !JSON.isRawJSON(value);
}

function childPath(path, parent, key) {
  if (Array.isArray(parent)) {
    return `${path}[${key}]`;
  }
  return /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(key)
    ? `${path}.${key}`
    : `${path}[${JSON.stringify(key)}]`;
}

/**
 * Compares two parsed JSON values. The order of keys does not matter.
 *
 * @param {any} left
 * @param {any} right
 * @returns {Array<{path: string, type: string, left: any, right: any}>} "type"
 *   is "added", "removed" or "changed".
 */
export function diffJSON(left, right) {
  let changes = [];
  let stack = [["$", left, right]];
  while (stack.length) {
    let [path, a, b] = stack.pop();
    let isSameKind =
      isContainer(a) && isContainer(b) && Array.isArray(a) == Array.isArray(b);
    if (!isSameKind) {
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        changes.push({ path, type: "changed", left: a, right: b });
      }
      continue;
    }
    let keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (let key of [...keys].reverse()) {
      let [x, y] = [a, b].map(value =>
        Object.hasOwn(value, key) ? value[key] : undefined
      );
      stack.push([childPath(path, a, key), x, y]);
    }
  }
  return changes.map(change => {
    if (change.left === undefined) {
      return { ...change, type: "added" };
    }
    if (change.right === undefined) {
      return { ...change, type: "removed" };
    }
    return change;
  });
}

function fromBase64URL(text) {
  if (!/^[\w-]*$/.test(text)) {
    throw new ToolError("pacbweb-jwt-error-format");
  }
  try {
    return Uint8Array.fromBase64(text, { alphabet: "base64url" });
  } catch {
    throw new ToolError("pacbweb-jwt-error-format");
  }
}

function fromBase64(text) {
  try {
    return Uint8Array.fromBase64(text);
  } catch {
    throw new ToolError("pacbweb-jwt-error-key");
  }
}

/**
 * Splits a signed JSON Web Token and decodes its parts.
 *
 * @param {string} text
 * @returns {{header: object, payload: any, headerText: string,
 *   payloadText: string, signature: Uint8Array, signed: string}}
 */
export function decodeJWT(text) {
  let token = text.trim().replace(/^Bearer\s+/i, "");
  let parts = token.split(".");
  if (parts.length == 5) {
    throw new ToolError("pacbweb-jwt-error-encrypted");
  }
  if (parts.length != 3) {
    throw new ToolError("pacbweb-jwt-error-format");
  }
  let decoder = new TextDecoder("utf-8", { fatal: true });
  let headerText, payloadText, header, payload;
  let signature = fromBase64URL(parts[2]);
  try {
    headerText = formatJSON(decoder.decode(fromBase64URL(parts[0])));
    payloadText = formatJSON(decoder.decode(fromBase64URL(parts[1])));
    header = JSON.parse(headerText);
    payload = JSON.parse(payloadText);
  } catch {
    throw new ToolError("pacbweb-jwt-error-format");
  }
  if (!isContainer(header) || Array.isArray(header)) {
    throw new ToolError("pacbweb-jwt-error-format");
  }
  return {
    header,
    payload,
    headerText,
    payloadText,
    signature,
    signed: `${parts[0]}.${parts[1]}`,
  };
}

const HASHES = { 256: "SHA-256", 384: "SHA-384", 512: "SHA-512" };
const CURVES = { 256: "P-256", 384: "P-384", 512: "P-521" };

// The WebCrypto names for the "alg" of a token.
function getAlgorithm(alg) {
  let [, family, size] = /^(HS|RS|PS|ES)(256|384|512)$/.exec(String(alg)) ?? [];
  let hash = HASHES[size];
  switch (family) {
    case "HS":
      return { kty: "oct", key: { name: "HMAC", hash }, verify: "HMAC" };
    case "RS":
      return {
        kty: "RSA",
        key: { name: "RSASSA-PKCS1-v1_5", hash },
        verify: "RSASSA-PKCS1-v1_5",
      };
    case "PS":
      return {
        kty: "RSA",
        key: { name: "RSA-PSS", hash },
        verify: { name: "RSA-PSS", saltLength: size / 8 },
      };
    case "ES":
      return {
        kty: "EC",
        key: { name: "ECDSA", namedCurve: CURVES[size] },
        verify: { name: "ECDSA", hash },
      };
  }
  if (alg == "EdDSA" || alg == "Ed25519") {
    return { kty: "OKP", key: { name: "Ed25519" }, verify: "Ed25519" };
  }
  throw new ToolError("pacbweb-jwt-error-algorithm", { name: String(alg) });
}

function derLength(length) {
  if (length < 128) {
    return [length];
  }
  let bytes = [];
  for (; length; length >>= 8) {
    bytes.unshift(length & 255);
  }
  return [128 | bytes.length, ...bytes];
}

// Wraps an "RSA PUBLIC KEY" the way WebCrypto wants it.
function wrapRSA(key) {
  // rsaEncryption, without parameters
  let algorithm = [
    0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01,
    0x01, 0x05, 0x00,
  ];
  let bits = [0x03, ...derLength(key.length + 1), 0, ...key];
  return new Uint8Array([
    0x30,
    ...derLength(algorithm.length + bits.length),
    ...algorithm,
    ...bits,
  ]);
}

function pickJWK(data, header, kty) {
  let keys = Array.isArray(data.keys) ? data.keys : [data];
  let matching = keys.filter(key => key?.kty == kty);
  let key =
    matching.find(({ kid }) => header.kid && kid == header.kid) ??
    (matching.length == 1 ? matching[0] : null);
  if (!key) {
    throw new ToolError("pacbweb-jwt-error-key");
  }
  // Only what the key is made of; "use" and "key_ops" could forbid the check.
  let { crv, x, y, n, e, k } = key;
  return Object.fromEntries(
    Object.entries({ kty, crv, x, y, n, e, k }).filter(([, value]) => value)
  );
}

/**
 * Checks the signature of a decoded token. It never leaves this device.
 *
 * @param {object} token The result of decodeJWT.
 * @param {string} keyText A secret, a public key as PEM, a JWK or a JWK set.
 * @param {boolean} [isBase64] Whether a secret is written as Base64.
 * @returns {Promise<boolean>}
 */
export async function verifyJWT(token, keyText, isBase64 = false) {
  let { subtle } = globalThis.crypto;
  let { kty, key: params, verify } = getAlgorithm(token.header.alg);
  let text = keyText.trim();
  let format, material;
  let pem = /-----BEGIN ([A-Z ]+)-----([\s\S]+?)-----END \1-----/.exec(text);
  let jwk;
  try {
    jwk = text.startsWith("{") ? JSON.parse(text) : null;
  } catch {}
  if (jwk && (jwk.kty || jwk.keys)) {
    format = "jwk";
    material = pickJWK(jwk, token.header, kty);
  } else if (kty == "oct") {
    // A public key used as a secret is a known attack, never a real token.
    if (pem) {
      throw new ToolError("pacbweb-jwt-error-key");
    }
    format = "raw";
    material = isBase64
      ? fromBase64(text.replaceAll("-", "+").replaceAll("_", "/"))
      : new TextEncoder().encode(keyText);
    if (!material.length) {
      throw new ToolError("pacbweb-jwt-error-key");
    }
  } else {
    format = "spki";
    material = pem && fromBase64(pem[2].replace(/\s/g, ""));
    if (pem?.[1] == "RSA PUBLIC KEY" && kty == "RSA") {
      material = wrapRSA(material);
    } else if (pem?.[1] != "PUBLIC KEY") {
      throw new ToolError("pacbweb-jwt-error-key");
    }
  }
  let key;
  try {
    key = await subtle.importKey(format, material, params, false, ["verify"]);
  } catch {
    throw new ToolError("pacbweb-jwt-error-key");
  }
  return subtle.verify(
    verify,
    key,
    token.signature,
    new TextEncoder().encode(token.signed)
  );
}

/**
 * The dates in a token.
 *
 * @param {object} payload
 * @param {number} [now] In milliseconds.
 * @returns {{dates: Array<{name: string, date: Date}>, state: string}} "state"
 *   is "expired", "early", "valid" or "" when the token has no dates.
 */
export function getValidity(payload, now = Date.now()) {
  let dates = ["iat", "nbf", "exp"]
    .filter(name => Number.isFinite(payload?.[name]))
    .map(name => ({ name, date: new Date(payload[name] * 1000) }))
    .filter(({ date }) => !isNaN(date));
  let find = name => dates.find(item => item.name == name)?.date;
  let state = "";
  if (find("exp") <= now) {
    state = "expired";
  } else if (find("nbf") > now) {
    state = "early";
  } else if (find("exp") || find("nbf")) {
    state = "valid";
  }
  return { dates, state };
}
