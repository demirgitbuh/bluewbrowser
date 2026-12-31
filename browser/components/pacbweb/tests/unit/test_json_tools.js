/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { decodeJWT, diffJSON, formatJSON, getValidity, parseJSON, verifyJWT } =
  ChromeUtils.importESModule(
    "chrome://browser/content/pacbweb/devtools/json-tools.mjs"
  );

add_task(function test_format() {
  equal(formatJSON('{"b":1,"a":[]}'), '{\n  "b": 1,\n  "a": []\n}');
  equal(formatJSON("[ 1, 2 ]", 0), "[1,2]");
  equal(
    formatJSON("[12345678901234567890, 1.10, 1e400]", 0),
    "[12345678901234567890,1.10,1e400]",
    "Numbers keep their digits"
  );
  equal(formatJSON('{"__proto__":1}', 0), '{"__proto__":1}');
  Assert.throws(() => formatJSON("{a}"), /pacbweb-json-error/);
});

add_task(function test_diff() {
  let diff = (a, b) =>
    diffJSON(parseJSON(a), parseJSON(b)).map(({ path, type }) => [path, type]);
  deepEqual(diff('{"a":1,"b":2}', '{"b":2,"a":1}'), [], "Order is ignored");
  deepEqual(diff('{"a":1,"b":[1,2],"c":null}', '{"b":[1,3,4],"c":0,"d e":1}'), [
    ["$.a", "removed"],
    ["$.b[1]", "changed"],
    ["$.b[2]", "added"],
    ["$.c", "changed"],
    ['$["d e"]', "added"],
  ]);
  deepEqual(diff("[]", "{}"), [["$", "changed"]]);
  deepEqual(diff("12345678901234567890", "12345678901234567891"), [
    ["$", "changed"],
  ]);
  deepEqual(diff('{"a":1}', '{"a":1,"toString":1}'), [["$.toString", "added"]]);
});

function encode(data) {
  let bytes =
    data instanceof Uint8Array
      ? data
      : new TextEncoder().encode(JSON.stringify(data));
  return bytes.toBase64({ alphabet: "base64url", omitPadding: true });
}

async function makeToken(alg, key, params, header = {}) {
  let signed = `${encode({ alg, ...header })}.${encode({ sub: "1", exp: 2 })}`;
  let signature = await crypto.subtle.sign(
    params,
    key,
    new TextEncoder().encode(signed)
  );
  return `${signed}.${encode(new Uint8Array(signature))}`;
}

function toPEM(buffer, label = "PUBLIC KEY") {
  let text = new Uint8Array(buffer).toBase64().replace(/.{64}/g, "$&\n");
  return `-----BEGIN ${label}-----\n${text}\n-----END ${label}-----\n`;
}

add_task(async function test_known_token() {
  // The example of RFC 7515, A.1
  let token = decodeJWT(
    "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
  );
  equal(token.payload.iss, "joe");
  let key =
    "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow";
  ok(await verifyJWT(token, key, true));
  ok(await verifyJWT(token, JSON.stringify({ kty: "oct", k: key })));
  ok(!(await verifyJWT(token, "wrong")));
  equal(getValidity(token.payload).state, "expired");
  equal(getValidity(token.payload, 1300819379000).state, "valid");
});

add_task(async function test_public_keys() {
  for (let [alg, create, sign] of [
    ["RS256", { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }],
    ["PS384", { name: "RSA-PSS", hash: "SHA-384" }, { saltLength: 48 }],
    ["ES256", { name: "ECDSA", namedCurve: "P-256" }, { hash: "SHA-256" }],
    ["ES512", { name: "ECDSA", namedCurve: "P-521" }, { hash: "SHA-512" }],
    ["EdDSA", { name: "Ed25519" }],
  ]) {
    if (create.name.startsWith("RSA")) {
      create.modulusLength = 2048;
      create.publicExponent = new Uint8Array([1, 0, 1]);
    }
    let make = () =>
      crypto.subtle.generateKey(create, true, ["sign", "verify"]);
    let pair = await make();
    let wrong = await make();
    let token = decodeJWT(
      await makeToken(
        alg,
        pair.privateKey,
        { name: create.name, ...sign },
        { kid: "two" }
      )
    );
    let spki = await crypto.subtle.exportKey("spki", pair.publicKey);
    ok(await verifyJWT(token, toPEM(spki)), `${alg} with PEM`);
    let jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    ok(await verifyJWT(token, JSON.stringify(jwk)), `${alg} with JWK`);
    let wrongJWK = await crypto.subtle.exportKey("jwk", wrong.publicKey);
    ok(
      await verifyJWT(
        token,
        JSON.stringify({
          keys: [
            { ...wrongJWK, kid: "one" },
            { ...jwk, kid: "two" },
          ],
        })
      ),
      `${alg} with a key set`
    );
    ok(!(await verifyJWT(token, JSON.stringify(wrongJWK))), `${alg} wrong key`);
    if (alg == "RS256") {
      // The header of a 2048 bit SPKI key has 24 bytes.
      let pem = toPEM(spki.slice(24), "RSA PUBLIC KEY");
      ok(await verifyJWT(token, pem), "RSA PUBLIC KEY");
    }
  }
});

add_task(async function test_refused() {
  for (let text of ["", "a.b", "a.b.c", "%.%.%"]) {
    Assert.throws(() => decodeJWT(text), /pacbweb-jwt-error-format/);
  }
  Assert.throws(() => decodeJWT("a.b.c.d.e"), /pacbweb-jwt-error-encrypted/);

  let none = decodeJWT(`${encode({ alg: "none" })}.${encode({})}.`);
  await Assert.rejects(verifyJWT(none, "x"), /pacbweb-jwt-error-algorithm/);

  // A token that was signed with the text of a public key as its secret
  let pem = toPEM(new Uint8Array(32));
  let key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pem),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  let confused = decodeJWT(await makeToken("HS256", key, "HMAC"));
  await Assert.rejects(verifyJWT(confused, pem), /pacbweb-jwt-error-key/);
});
