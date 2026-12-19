import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

function stripWeakPrefix(tag: string) {
  return tag.trim().replace(/^W\//, "");
}

// The board polls its list every minute. With a fingerprint (ETag) of the list,
// the browser asks "has it changed?" on each poll and gets a near-empty 304
// when it hasn't, instead of downloading the whole list again. "no-cache"
// makes the browser keep its copy but check with us every time.
export function jsonWithEtag(request: Request, data: unknown): NextResponse {
  const body = JSON.stringify(data);
  const etag = `W/"${createHash("sha1").update(body).digest("base64url")}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
  const ifNoneMatch = request.headers.get("if-none-match");
  if (ifNoneMatch?.split(",").some((tag) => stripWeakPrefix(tag) === stripWeakPrefix(etag))) {
    return new NextResponse(null, { status: 304, headers });
  }
  return new NextResponse(body, { headers: { ...headers, "Content-Type": "application/json" } });
}
