/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

do_get_profile();

const { cleanRequest, encodeRequest, resolveVariables, sendRequest } =
  ChromeUtils.importESModule(
    "moz-src:///browser/components/pacbweb/devtools/ApiRequest.sys.mjs"
  );
const { parseCurl, toCurl } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/devtools/Curl.sys.mjs"
);
const { HttpServer } = ChromeUtils.importESModule(
  "resource://testing-common/httpd.sys.mjs"
);
const { NetUtil } = ChromeUtils.importESModule(
  "resource://gre/modules/NetUtil.sys.mjs"
);

function startServer() {
  let server = new HttpServer();
  server.start(-1);
  registerCleanupFunction(() => new Promise(resolve => server.stop(resolve)));
  return [server, `http://localhost:${server.identity.primaryPort}`];
}

function echo(request, response) {
  let headers = {};
  for (let { data } of request.headers) {
    headers[data] = request.getHeader(data);
  }
  let count = request.bodyInputStream.available();
  let body = count
    ? NetUtil.readInputStreamToString(request.bodyInputStream, count)
    : "";
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Set-Cookie", "answer=1");
  response.write(JSON.stringify({ method: request.method, headers, body }));
}

const [server, address] = startServer();
const [other, otherAddress] = startServer();
server.registerPathHandler("/echo", echo);
other.registerPathHandler("/echo", echo);
function redirect(path, target) {
  server.registerPathHandler(path, (_request, response) => {
    response.setStatusLine("1.1", 302, "Found");
    response.setHeader("Location", target);
  });
}

async function send(data, options) {
  let response = await sendRequest(
    resolveVariables(cleanRequest(data), new Map()),
    options
  );
  return { response, seen: JSON.parse(response.text) };
}

add_task(async function test_body_and_headers() {
  let { response, seen } = await send({
    method: "PUT",
    url: `${address}/echo`,
    bodyType: "json",
    body: '{"a":1}',
    headers: [
      { name: "X-Test", value: "yes", enabled: true },
      { name: "X-Off", value: "no", enabled: false },
    ],
    auth: { type: "bearer", value: "abc" },
  });
  equal(response.status, 200);
  equal(seen.method, "PUT");
  equal(seen.body, '{"a":1}');
  equal(seen.headers["x-test"], "yes");
  equal(seen.headers["x-off"], undefined);
  equal(seen.headers.authorization, "Bearer abc");
  equal(seen.headers["content-type"], "application/json");
});

add_task(async function test_cookies() {
  Services.cookies.removeAll();
  await send({ url: `${address}/echo` });
  equal(Services.cookies.cookies.length, 0, "No cookie is stored");
  Services.cookies.add(
    "localhost",
    "/",
    "session",
    "secret",
    false,
    false,
    false,
    Date.now() + 1000000,
    {},
    Ci.nsICookie.SAMESITE_UNSET,
    Ci.nsICookie.SCHEME_HTTP
  );
  let { seen } = await send({ url: `${address}/echo` });
  equal(seen.headers.cookie, undefined, "Cookies are not sent by default");
  ({ seen } = await send({ url: `${address}/echo`, cookies: true }));
  equal(seen.headers.cookie, "session=secret", "They are sent when asked");
  ({ seen } = await send(
    { url: `${address}/echo`, cookies: true },
    { originAttributes: { userContextId: 2 } }
  ));
  equal(seen.headers.cookie, undefined, "Containers are kept apart");
  ({ seen } = await send(
    { url: `${address}/echo`, cookies: true },
    { originAttributes: { privateBrowsingId: 1 } }
  ));
  equal(seen.headers.cookie, undefined, "Private windows are kept apart");
  Services.cookies.removeAll();
});

add_task(async function test_redirects() {
  redirect("/same", `${address}/echo`);
  redirect("/away", `${otherAddress}/echo`);
  redirect("/file", "file:///etc/hostname");
  let auth = { type: "bearer", value: "abc" };

  let { response, seen } = await send({ url: `${address}/same`, auth });
  equal(response.redirects.length, 1);
  equal(seen.headers.authorization, "Bearer abc");

  ({ response, seen } = await send({ url: `${address}/away`, auth }));
  equal(response.url, `${otherAddress}/echo`);
  equal(seen.headers.authorization, undefined, "Another site gets no token");

  let result = await sendRequest(
    cleanRequest({ url: `${address}/away`, redirects: false })
  );
  equal(result.status, 302, "The redirect itself is shown");

  result = await sendRequest(cleanRequest({ url: `${address}/file` })).catch(
    error => error
  );
  Assert.notEqual(result.status, 200, "A redirect cannot reach a file");
});

add_task(async function test_errors() {
  for (let url of ["", "file:///etc/hostname", "chrome://browser/content/"]) {
    await Assert.rejects(
      sendRequest(cleanRequest({ url })),
      /pacbweb-api-error-url/,
      `"${url}" is refused`
    );
  }
  Assert.throws(
    () =>
      encodeRequest(
        cleanRequest({
          headers: [{ name: "X", value: "a\r\nB: c", enabled: true }],
        })
      ),
    /pacbweb-api-error-header/
  );
  let controller = new AbortController();
  let slowResponse = Promise.withResolvers();
  server.registerPathHandler("/slow", (_request, response) => {
    response.processAsync();
    slowResponse.resolve(response);
  });
  let promise = sendRequest(cleanRequest({ url: `${address}/slow` }), {
    signal: controller.signal,
  });
  // The server cannot stop before it has answered.
  let response = await slowResponse.promise;
  controller.abort();
  await Assert.rejects(promise, /AbortError/);
  response.finish();
});

add_task(function test_variables() {
  let request = cleanRequest({
    url: "https://{{host}}/{{ path }}",
    auth: { type: "bearer", value: "{{token}}" },
  });
  let resolved = resolveVariables(
    request,
    new Map([
      ["host", "example.com"],
      ["path", "{{host}}"],
      ["token", "abc"],
    ])
  );
  equal(
    resolved.url,
    "https://example.com/{{host}}",
    "Values are not resolved"
  );
  equal(resolved.auth.value, "abc");
  Assert.throws(
    () => resolveVariables(request, new Map()),
    error => error.l10nArgs.names.includes("token")
  );
});

add_task(function test_curl() {
  let { request, ignored } = parseCurl(
    `curl 'https://example.com/a?b=c' -X PATCH \\
      -H 'Accept: text/plain' -u 'me:it'\\''s' --data-raw '{"a": "b"}' --compressed --cert x.pem`
  );
  equal(request.url, "https://example.com/a?b=c");
  equal(request.method, "PATCH");
  equal(request.auth.type, "basic");
  equal(request.auth.value, "it's");
  equal(request.body, '{"a": "b"}');
  ok(ignored.includes("--cert"), "Unknown options are reported");

  let again = parseCurl(toCurl(request)).request;
  deepEqual(again, request, "Export and import are the same");

  ok(
    toCurl(
      cleanRequest({
        url: "https://example.com",
        auth: { type: "bearer", value: "{{token}}" },
      })
    ).includes("{{token}}"),
    "Variables are not filled in"
  );
  ok(
    !JSON.stringify(
      parseCurl("curl https://example.com -d @/etc/hostname")
    ).includes("artix"),
    "No file is read"
  );
  Assert.throws(() => parseCurl("wget x"), /pacbweb-api-error-curl/);
});
