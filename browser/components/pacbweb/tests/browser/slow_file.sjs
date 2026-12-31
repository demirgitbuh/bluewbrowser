/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

// A file of ?size bytes that can be resumed.
function handleRequest(request, response) {
  let size = Number(new URLSearchParams(request.queryString).get("size"));
  let start = 0;
  if (request.hasHeader("Range")) {
    start = Number(request.getHeader("Range").match(/bytes=(\d+)-/)[1]);
    response.setStatusLine(request.httpVersion, 206, "Partial Content");
    response.setHeader("Content-Range", `bytes ${start}-${size - 1}/${size}`);
  }
  response.setHeader("Accept-Ranges", "bytes");
  response.setHeader("ETag", '"file"');
  response.setHeader("Content-Type", "application/octet-stream");
  response.setHeader(
    "Content-Disposition",
    'attachment; filename="slow_file.bin"'
  );
  response.setHeader("Content-Length", String(size - start));
  response.write("x".repeat(size - start));
}
