/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  NetUtil: "resource://gre/modules/NetUtil.sys.mjs",
});

export const METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];
export const BODY_TYPES = ["none", "json", "text", "form", "multipart"];
export const AUTH_TYPES = ["none", "basic", "bearer", "header"];

const MAX_RESPONSE = 20 * 1024 * 1024;
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
// Headers that another site gets as well after a redirect.
const PUBLIC = new Set([
  "accept",
  "accept-language",
  "content-type",
  "user-agent",
]);
const VARIABLE = /\{\{\s*([\w.-]+)\s*\}\}/g;

/**
 * @typedef {object} Field
 * @property {string} name Can be empty while it is typed.
 * @property {string} value Can hold variables.
 * @property {boolean} enabled Whether it is sent.
 */

/**
 * @typedef {object} ApiRequest
 * @property {string} method Such as "GET".
 * @property {string} url Can hold variables.
 * @property {Field[]} headers Those the user typed.
 * @property {string} bodyType One of BODY_TYPES.
 * @property {string} body The text of a "json" or "text" body.
 * @property {Field[]} form The fields of a "form" or "multipart" body.
 * @property {{type: string, name: string, value: string}} auth A user name
 *   and password, a token, or the name and value of a header.
 * @property {boolean} cookies Whether the cookies of the tab are used.
 * @property {boolean} redirects Whether redirects are followed.
 */

/** An error whose message is a Fluent ID. */
export class ApiError extends Error {
  constructor(l10nId, l10nArgs = {}) {
    super(l10nId);
    this.l10nId = l10nId;
    this.l10nArgs = l10nArgs;
  }
}

function toText(value, max = 1024 * 1024) {
  return typeof value == "string" ? value.slice(0, max) : "";
}

function toFields(fields) {
  return (Array.isArray(fields) ? fields : [])
    .slice(0, 200)
    .map(field => ({
      name: toText(field?.name),
      value: toText(field?.value),
      enabled: field?.enabled !== false,
    }))
    .filter(({ name, value }) => name || value);
}

/**
 * Turns data from a file into a complete request.
 *
 * @param {object} [data]
 * @returns {ApiRequest}
 */
export function cleanRequest(data) {
  let method = toText(data?.method).trim().toUpperCase();
  return {
    method: TOKEN.test(method) ? method : "GET",
    url: toText(data?.url),
    headers: toFields(data?.headers),
    bodyType: BODY_TYPES.includes(data?.bodyType) ? data.bodyType : "none",
    body: toText(data?.body, 5 * 1024 * 1024),
    form: toFields(data?.form),
    auth: {
      type: AUTH_TYPES.includes(data?.auth?.type) ? data.auth.type : "none",
      name: toText(data?.auth?.name),
      value: toText(data?.auth?.value),
    },
    cookies: data?.cookies === true,
    redirects: data?.redirects !== false,
  };
}

function base64(text) {
  return ChromeUtils.base64URLEncode(new TextEncoder().encode(text), {
    pad: true,
  })
    .replaceAll("-", "+")
    .replaceAll("_", "/");
}

/**
 * Replaces {{name}} in every part of a request.
 *
 * @param {ApiRequest} request
 * @param {Map<string, string>} variables
 * @returns {ApiRequest}
 */
export function resolveVariables(request, variables) {
  let missing = new Set();
  let resolve = text =>
    text.replace(VARIABLE, (match, name) => {
      if (!variables.has(name)) {
        missing.add(name);
        return match;
      }
      return variables.get(name);
    });
  let resolveFields = fields =>
    fields
      .filter(({ name, enabled }) => name && enabled)
      .map(({ name, value }) => ({
        name: resolve(name),
        value: resolve(value),
        enabled: true,
      }));
  let hasForm = ["form", "multipart"].includes(request.bodyType);
  let hasText = ["json", "text"].includes(request.bodyType);
  let hasAuth = request.auth.type != "none";
  let result = {
    ...request,
    url: resolve(request.url).trim(),
    headers: resolveFields(request.headers),
    body: hasText ? resolve(request.body) : "",
    form: hasForm ? resolveFields(request.form) : [],
    auth: {
      type: request.auth.type,
      name: hasAuth ? resolve(request.auth.name) : "",
      value: hasAuth ? resolve(request.auth.value) : "",
    },
  };
  if (missing.size) {
    throw new ApiError("pacbweb-api-error-variable", {
      names: [...missing].join(", "),
    });
  }
  return result;
}

/**
 * The headers and the body that are sent for a request without variables.
 *
 * @param {ApiRequest} request
 * @returns {{headers: Array<[string, string]>, body: ?Uint8Array}}
 */
export function encodeRequest(request) {
  let headers = request.headers.map(({ name, value }) => [name.trim(), value]);
  let has = name => headers.some(([other]) => other.toLowerCase() == name);
  let add = (name, value) => {
    if (!has(name)) {
      headers.push([name, value]);
    }
  };

  let { type, name, value } = request.auth;
  if (type == "basic") {
    add("authorization", `Basic ${base64(`${name}:${value}`)}`);
  } else if (type == "bearer") {
    add("authorization", `Bearer ${value}`);
  } else if (type == "header" && name) {
    add(name.trim(), value);
  }

  let body = null;
  switch (request.bodyType) {
    case "json":
      body = request.body;
      add("content-type", "application/json");
      break;
    case "text":
      body = request.body;
      add("content-type", "text/plain; charset=utf-8");
      break;
    case "form":
      body = new URLSearchParams(
        request.form.map(field => [field.name, field.value])
      ).toString();
      add("content-type", "application/x-www-form-urlencoded");
      break;
    case "multipart": {
      let boundary = `----${Services.uuid.generateUUID().number.slice(1, -1)}`;
      let quote = text =>
        text
          .replaceAll('"', "%22")
          .replaceAll("\r", "%0D")
          .replaceAll("\n", "%0A");
      body =
        request.form
          .map(
            field =>
              `--${boundary}\r\nContent-Disposition: form-data; name="${quote(field.name)}"\r\n\r\n${field.value}\r\n`
          )
          .join("") + `--${boundary}--\r\n`;
      headers = headers.filter(
        ([other]) => other.toLowerCase() != "content-type"
      );
      headers.push([
        "content-type",
        `multipart/form-data; boundary=${boundary}`,
      ]);
      break;
    }
  }

  for (let [header, text] of headers) {
    if (!TOKEN.test(header) || /[\r\n\0]/.test(text)) {
      throw new ApiError("pacbweb-api-error-header", { name: header });
    }
  }
  return {
    headers,
    body: body == null ? null : new TextEncoder().encode(body),
  };
}

function toBinaryString(bytes) {
  let result = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    result += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return result;
}

/** Collects the response, and answers questions about redirects. */
class Listener {
  QueryInterface = ChromeUtils.generateQI([
    "nsIStreamListener",
    "nsIRequestObserver",
    "nsIInterfaceRequestor",
    "nsIChannelEventSink",
  ]);

  #chunks = [];
  #size = 0;
  #promise = Promise.withResolvers();

  constructor(channel, followRedirects) {
    this.channel = channel;
    this.followRedirects = followRedirects;
    this.isTruncated = false;
    this.redirects = [];
  }

  get done() {
    return this.#promise.promise;
  }

  getInterface(iid) {
    return this.QueryInterface(iid);
  }

  asyncOnChannelRedirect(oldChannel, newChannel, _flags, callback) {
    if (!this.followRedirects) {
      callback.onRedirectVerifyCallback(Cr.NS_BINDING_ABORTED);
      return;
    }
    // A redirect must not reach a file or an internal page.
    if (!newChannel.URI.schemeIs("http") && !newChannel.URI.schemeIs("https")) {
      callback.onRedirectVerifyCallback(Cr.NS_ERROR_UNKNOWN_PROTOCOL);
      return;
    }
    newChannel.QueryInterface(Ci.nsIHttpChannel);
    oldChannel.QueryInterface(Ci.nsIHttpChannel);
    let isSameSite = oldChannel.URI.prePath == newChannel.URI.prePath;
    let hasBody = oldChannel.requestMethod == newChannel.requestMethod;
    for (let [name, value] of this.headers) {
      // The headers can hold a password that is only meant for the first site.
      let isKept =
        name == "content-type" ? hasBody : isSameSite || PUBLIC.has(name);
      newChannel.setRequestHeader(name, isKept ? value : "", false);
    }
    if (!isSameSite) {
      this.headers = this.headers.filter(([name]) => PUBLIC.has(name));
    }
    this.channel = newChannel;
    this.redirects.push(newChannel.URI.displaySpec);
    callback.onRedirectVerifyCallback(Cr.NS_OK);
  }

  onStartRequest(request) {
    // After a redirect this is another channel.
    this.channel = request.QueryInterface(Ci.nsIHttpChannel);
  }

  onDataAvailable(request, stream, _offset, count) {
    let bytes = lazy.NetUtil.readInputStream(stream, count);
    let room = MAX_RESPONSE - this.#size;
    this.#chunks.push(new Uint8Array(bytes, 0, Math.min(count, room)));
    this.#size += Math.min(count, room);
    if (count > room) {
      this.isTruncated = true;
      request.cancel(Cr.NS_BINDING_ABORTED);
    }
  }

  onStopRequest(_request, status) {
    let body = new Uint8Array(this.#size);
    let offset = 0;
    for (let chunk of this.#chunks) {
      body.set(chunk, offset);
      offset += chunk.length;
    }
    this.#promise.resolve({ status, body });
  }
}

/**
 * Sends a request. It does not use or change the cookies, the cache and the
 * saved passwords of the browser, unless its "cookies" option is on.
 *
 * @param {ApiRequest} request A request without variables.
 * @param {object} [options]
 * @param {object} [options.originAttributes] The container, and whether the
 *   window is private.
 * @param {AbortSignal} [options.signal]
 * @returns {Promise<object>} The response.
 */
export async function sendRequest(
  request,
  { originAttributes = {}, signal } = {}
) {
  let address = request.url;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(address)) {
    address = `http://${address}`;
  }
  let url = URL.parse(address);
  if (!url || !/^https?:$/.test(url.protocol)) {
    throw new ApiError("pacbweb-api-error-url");
  }
  url.hash = "";
  let { headers, body } = encodeRequest(request);

  let channel = lazy.NetUtil.newChannel({
    uri: url.href,
    loadUsingSystemPrincipal: true,
    securityFlags:
      Ci.nsILoadInfo.SEC_ALLOW_CROSS_ORIGIN_SEC_CONTEXT_IS_NULL |
      (request.cookies
        ? Ci.nsILoadInfo.SEC_COOKIES_INCLUDE
        : Ci.nsILoadInfo.SEC_COOKIES_OMIT),
    contentPolicyType: Ci.nsIContentPolicy.TYPE_OTHER,
  }).QueryInterface(Ci.nsIHttpChannel);
  channel.loadInfo.originAttributes = {
    ...channel.loadInfo.originAttributes,
    ...originAttributes,
  };
  if (originAttributes.privateBrowsingId) {
    channel.QueryInterface(Ci.nsIPrivateBrowsingChannel).setPrivate(true);
  }
  // An address that starts with http: is sent as it was typed.
  channel.loadInfo.httpsOnlyStatus |= Ci.nsILoadInfo.HTTPS_ONLY_EXEMPT;
  channel.loadFlags |=
    Ci.nsIRequest.LOAD_BYPASS_CACHE | Ci.nsIRequest.INHIBIT_CACHING;
  if (request.cookies) {
    // The user is the one who visits the site here.
    channel.QueryInterface(
      Ci.nsIHttpChannelInternal
    ).forceAllowThirdPartyCookie = true;
    // Without a page, a request would get rules that block every cookie.
    let settings = Cc["@mozilla.org/cookieJarSettings;1"].createInstance(
      Ci.nsICookieJarSettings
    );
    settings.initWithURI(channel.URI, !!originAttributes.privateBrowsingId);
    channel.loadInfo.cookieJarSettings = settings;
  } else {
    channel.loadFlags |= Ci.nsIRequest.LOAD_ANONYMOUS;
  }

  if (body) {
    let stream = Cc["@mozilla.org/io/string-input-stream;1"].createInstance(
      Ci.nsIStringInputStream
    );
    stream.setByteStringData(toBinaryString(body));
    let type = headers.find(([name]) => name.toLowerCase() == "content-type");
    channel
      .QueryInterface(Ci.nsIUploadChannel2)
      .explicitSetUploadStream(
        stream,
        type?.[1] ?? "",
        body.length,
        request.method,
        false
      );
  }
  channel.requestMethod = request.method;
  headers = headers.map(([name, value]) => [
    name.toLowerCase(),
    toBinaryString(new TextEncoder().encode(value)),
  ]);
  for (let [name, value] of headers) {
    channel.setRequestHeader(name, value, false);
  }

  let listener = new Listener(channel, request.redirects);
  listener.headers = headers;
  channel.notificationCallbacks = listener;
  let abort = () => listener.channel.cancel(Cr.NS_BINDING_ABORTED);
  signal?.throwIfAborted();
  signal?.addEventListener("abort", abort);

  let started = ChromeUtils.now();
  channel.asyncOpen(listener);
  let { status, body: bytes } = await listener.done;
  let duration = ChromeUtils.now() - started;
  signal?.removeEventListener("abort", abort);
  signal?.throwIfAborted();
  ({ channel } = listener);

  let response;
  try {
    response = {
      status: channel.responseStatus,
      statusText: channel.responseStatusText,
    };
  } catch {
    throw new ApiError("pacbweb-api-error-network", {
      code: errorName(status),
    });
  }
  let responseHeaders = [];
  channel.visitOriginalResponseHeaders({
    visitHeader: (name, value) => responseHeaders.push([name, value]),
  });
  return {
    ...response,
    url: channel.URI.displaySpec,
    redirects: listener.redirects,
    headers: responseHeaders,
    contentType: getContentType(channel),
    body: bytes,
    text: decode(bytes, channel),
    isTruncated: listener.isTruncated,
    duration,
  };
}

function errorName(status) {
  try {
    return ChromeUtils.getXPCOMErrorName(status);
  } catch {
    return `0x${status.toString(16)}`;
  }
}

function getContentType(channel) {
  try {
    return channel.contentType;
  } catch {
    return "";
  }
}

/**
 * The text of a response, or null when it is binary.
 *
 * @param {Uint8Array} bytes
 * @param {nsIChannel} channel
 * @returns {?string}
 */
function decode(bytes, channel) {
  let charset = "utf-8";
  try {
    charset = channel.contentCharset || charset;
  } catch {}
  let decoder;
  try {
    decoder = new TextDecoder(charset);
  } catch {
    decoder = new TextDecoder();
  }
  let text = decoder.decode(bytes);
  return text.slice(0, 2000).includes("\0") ? null : text;
}
