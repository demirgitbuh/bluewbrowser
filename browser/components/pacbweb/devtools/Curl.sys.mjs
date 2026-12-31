/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  ApiError,
  cleanRequest,
} from "moz-src:///browser/components/pacbweb/devtools/ApiRequest.sys.mjs";

const ESCAPES = {
  n: "\n",
  r: "\r",
  t: "\t",
  a: "\x07",
  b: "\b",
  e: "\x1b",
  f: "\f",
  v: "\v",
  "\\": "\\",
  "'": "'",
  '"': '"',
  "?": "?",
};

/**
 * Splits a POSIX shell command into words. Nothing is expanded or run.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function splitShellWords(text) {
  let words = [];
  let word = null;
  let i = 0;
  while (i < text.length) {
    let char = text[i];
    if (/\s/.test(char)) {
      if (word !== null) {
        words.push(word);
        word = null;
      }
      i++;
    } else if (char == "\\") {
      let next = text[i + 1];
      if (next == "\r" && text[i + 2] == "\n") {
        i += 3;
      } else {
        if (next != "\n") {
          word = (word ?? "") + (next ?? "");
        }
        i += 2;
      }
    } else if (char == "'") {
      let end = text.indexOf("'", i + 1);
      if (end < 0) {
        throw new ApiError("pacbweb-api-error-curl");
      }
      word = (word ?? "") + text.slice(i + 1, end);
      i = end + 1;
    } else if (char == "$" && text[i + 1] == "'") {
      word ??= "";
      i += 2;
      while (text[i] != "'") {
        if (i >= text.length) {
          throw new ApiError("pacbweb-api-error-curl");
        }
        if (text[i] != "\\") {
          word += text[i++];
          continue;
        }
        let rest = text.slice(i + 1, i + 10);
        let code =
          rest.match(/^x([0-9a-f]{1,2})/i) ??
          rest.match(/^u([0-9a-f]{1,4})/i) ??
          rest.match(/^U([0-9a-f]{1,8})/i);
        let octal = rest.match(/^[0-7]{1,3}/);
        if (code) {
          let value = parseInt(code[1], 16);
          word += value <= 0x10ffff ? String.fromCodePoint(value) : "\ufffd";
          i += 1 + code[0].length;
        } else if (octal) {
          word += String.fromCharCode(parseInt(octal[0], 8));
          i += 1 + octal[0].length;
        } else {
          word += ESCAPES[rest[0]] ?? `\\${rest[0] ?? ""}`;
          i += 2;
        }
      }
      i++;
    } else if (char == '"') {
      word ??= "";
      i++;
      while (text[i] != '"') {
        if (i >= text.length) {
          throw new ApiError("pacbweb-api-error-curl");
        }
        if (text[i] == "\\" && /["\\$`\n]/.test(text[i + 1])) {
          word += text[i + 1] == "\n" ? "" : text[i + 1];
          i += 2;
        } else {
          word += text[i++];
        }
      }
      i++;
    } else {
      word = (word ?? "") + char;
      i++;
    }
  }
  if (word !== null) {
    words.push(word);
  }
  return words;
}

// Options of curl that change the request.
const WITH_VALUE = {
  "-X": "method",
  "--request": "method",
  "-H": "header",
  "--header": "header",
  "-d": "data",
  "--data": "data",
  "--data-ascii": "data",
  "--data-binary": "binary",
  "--data-raw": "raw",
  "--data-urlencode": "urlencode",
  "--json": "json",
  "-F": "form",
  "--form": "form",
  "--form-string": "form-string",
  "-u": "user",
  "--user": "user",
  "--oauth2-bearer": "bearer",
  "-b": "cookie",
  "--cookie": "cookie",
  "-A": "agent",
  "--user-agent": "agent",
  "-e": "referer",
  "--referer": "referer",
  "--url": "url",
};
const FLAGS = {
  "-G": "get",
  "--get": "get",
  "-I": "head",
  "--head": "head",
  "-L": "location",
  "--location": "location",
};
// They have a value, which must not be taken for the address.
const IGNORED_WITH_VALUE = new Set([
  "-o",
  "--output",
  "-w",
  "--write-out",
  "-m",
  "--max-time",
  "--connect-timeout",
  "--retry",
  "--retry-delay",
  "--retry-max-time",
  "--max-redirs",
  "-c",
  "--cookie-jar",
  "--limit-rate",
  "-D",
  "--dump-header",
  "--stderr",
]);
const IGNORED = new Set([
  "-s",
  "--silent",
  "-S",
  "--show-error",
  "-v",
  "--verbose",
  "-i",
  "--include",
  "-f",
  "--fail",
  "-g",
  "--globoff",
  "-N",
  "--no-buffer",
  "-#",
  "--progress-bar",
  "--compressed",
  "--http1.1",
  "--http2",
  "-O",
  "--remote-name",
]);

/**
 * Reads a curl command.
 *
 * @param {string} text
 * @returns {{request: object, ignored: string[]}} The request, and the options
 *   that have no equivalent here.
 */
export function parseCurl(text) {
  let words = splitShellWords(text.trim());
  if (words[0] == "$") {
    words.shift();
  }
  if (!/^(.*[\\/])?curl(\.exe)?$/i.test(words.shift() ?? "")) {
    throw new ApiError("pacbweb-api-error-curl");
  }

  let request = { headers: [], form: [], redirects: false };
  let ignored = [];
  let data = [];
  let isGet = false;
  let add = (name, value) => request.headers.push({ name, value });
  // curl would read a file for these.
  let isFile = (option, value) => {
    if (value.startsWith("@")) {
      ignored.push(`${option} ${value}`);
      return true;
    }
    return false;
  };

  let apply = (kind, value, option) => {
    switch (kind) {
      case "method":
        request.method = value;
        break;
      case "header": {
        let match = value.match(/^([^:;]+)(?::\s*(.*)|;)$/s);
        if (match) {
          add(match[1].trim(), match[2] ?? "");
        }
        break;
      }
      case "data":
        if (!isFile(option, value)) {
          data.push(value.replace(/[\r\n]/g, ""));
        }
        break;
      case "binary":
        if (!isFile(option, value)) {
          data.push(value);
        }
        break;
      case "raw":
        data.push(value);
        break;
      case "json":
        if (!isFile(option, value)) {
          data.push(value);
          request.isJSON = true;
        }
        break;
      case "urlencode": {
        let [, name, content] = value.match(/^(?:([^=@]*)=)?(.*)$/s);
        if (name === undefined && content.includes("@")) {
          ignored.push(`${option} ${value}`);
        } else {
          data.push(
            (name ? `${name}=` : "") +
              encodeURIComponent(content).replaceAll("%20", "+")
          );
        }
        break;
      }
      case "form":
      case "form-string": {
        let index = value.indexOf("=");
        let content = value.slice(index + 1);
        if (index < 1 || (kind == "form" && /^[@<]/.test(content))) {
          ignored.push(`${option} ${value}`);
        } else {
          request.form.push({ name: value.slice(0, index), value: content });
          request.bodyType = "multipart";
        }
        break;
      }
      case "user": {
        let index = value.indexOf(":");
        request.auth = {
          type: "basic",
          name: index < 0 ? value : value.slice(0, index),
          value: index < 0 ? "" : value.slice(index + 1),
        };
        break;
      }
      case "bearer":
        request.auth = { type: "bearer", value };
        break;
      case "cookie":
        if (value.includes("=")) {
          add("Cookie", value);
        } else {
          ignored.push(`${option} ${value}`);
        }
        break;
      case "agent":
        add("User-Agent", value);
        break;
      case "referer":
        add("Referer", value);
        break;
      case "url":
        request.url ??= value;
        break;
      case "get":
        isGet = true;
        break;
      case "head":
        request.method ??= "HEAD";
        break;
      case "location":
        request.redirects = true;
        break;
    }
  };

  while (words.length) {
    let word = words.shift();
    if (!word.startsWith("-") || word == "-") {
      apply("url", word);
      continue;
    }
    let value;
    let option = word;
    if (word.startsWith("--")) {
      let index = word.indexOf("=");
      if (index > 0 && WITH_VALUE[word.slice(0, index)]) {
        option = word.slice(0, index);
        value = word.slice(index + 1);
      }
    } else if (word.length > 2) {
      // Either -XPOST or several flags in one word, such as -sSL.
      option = word.slice(0, 2);
      if (WITH_VALUE[option] || IGNORED_WITH_VALUE.has(option)) {
        value = word.slice(2);
      } else {
        words.unshift(`-${word.slice(2)}`);
      }
    }
    if (WITH_VALUE[option]) {
      apply(WITH_VALUE[option], value ?? words.shift() ?? "", option);
    } else if (FLAGS[option]) {
      apply(FLAGS[option]);
    } else if (IGNORED_WITH_VALUE.has(option)) {
      value ?? words.shift();
    } else if (!IGNORED.has(option)) {
      ignored.push(option);
    }
  }
  if (!request.url) {
    throw new ApiError("pacbweb-api-error-curl");
  }

  let type = request.headers.find(
    ({ name }) => name.toLowerCase() == "content-type"
  )?.value;
  if (isGet) {
    if (data.length) {
      let separator = request.url.includes("?") ? "&" : "?";
      request.url += separator + data.join("&");
    }
  } else if (data.length) {
    request.method ??= "POST";
    request.body = data.join(request.isJSON ? "" : "&");
    if (request.isJSON || /\bjson\b/i.test(type)) {
      request.bodyType = "json";
      if (!type) {
        add("Accept", "application/json");
      }
    } else {
      request.bodyType = "text";
      if (!type) {
        add("Content-Type", "application/x-www-form-urlencoded");
      }
    }
  } else if (request.form.length) {
    request.method ??= "POST";
  }
  return { request: cleanRequest(request), ignored };
}

function quote(text) {
  if (/^[\w@%+=:,./-]+$/.test(text)) {
    return text;
  }
  return `'${text.replaceAll("'", "'\\''")}'`;
}

/**
 * Writes a request as a curl command for a POSIX shell.
 *
 * @param {object} request Variables that are left in it stay as {{name}}.
 * @returns {string}
 */
export function toCurl(request) {
  let parts = [];
  let enabled = fields => fields.filter(field => field.enabled && field.name);
  let hasForm = ["form", "multipart"].includes(request.bodyType);
  let hasText = ["json", "text"].includes(request.bodyType);
  let implied = hasForm || hasText ? "POST" : "GET";
  if (request.method == "HEAD") {
    parts.push("--head");
  } else if (request.method != implied) {
    parts.push(`--request ${quote(request.method)}`);
  }
  parts.push(quote(request.url));
  let headers = enabled(request.headers);
  let hasType = headers.some(
    ({ name }) => name.toLowerCase() == "content-type"
  );
  for (let { name, value } of headers) {
    parts.push(`--header ${quote(value ? `${name}: ${value}` : `${name};`)}`);
  }
  let { type, name, value } = request.auth;
  if (type == "basic") {
    parts.push(`--user ${quote(`${name}:${value}`)}`);
  } else if (type == "bearer") {
    parts.push(`--header ${quote(`Authorization: Bearer ${value}`)}`);
  } else if (type == "header" && name) {
    parts.push(`--header ${quote(`${name}: ${value}`)}`);
  }
  if (hasText) {
    if (!hasType) {
      let mime = request.bodyType == "json" ? "application/json" : "text/plain";
      parts.push(`--header ${quote(`Content-Type: ${mime}`)}`);
    }
    parts.push(`--data-raw ${quote(request.body)}`);
  } else if (hasForm) {
    let option =
      request.bodyType == "form" ? "--data-urlencode" : "--form-string";
    for (let field of enabled(request.form)) {
      parts.push(`${option} ${quote(`${field.name}=${field.value}`)}`);
    }
  }
  if (request.redirects) {
    parts.push("--location");
  }
  return `curl ${parts.join(" \\\n  ")}`;
}
