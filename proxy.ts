import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE = "sg_session";

function getSecretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Missing SESSION_SECRET environment variable");
  return new TextEncoder().encode(secret);
}

export async function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const loginUrl = new URL("/login", request.url);

  if (!token) {
    return NextResponse.redirect(loginUrl);
  }

  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const pathname = request.nextUrl.pathname;

    if (pathname.startsWith("/users") && payload.role !== "admin") {
      return NextResponse.redirect(new URL(payload.role === "handler" ? "/repairs" : "/orders", request.url));
    }

    // Handlers only work with repairs: send them there, and to the docket (no
    // customer details) instead of any other repair page.
    if (payload.role === "handler") {
      if (pathname === "/orders" || pathname.startsWith("/orders/")) {
        return NextResponse.redirect(new URL("/repairs", request.url));
      }
      if (pathname === "/repairs/new") {
        return NextResponse.redirect(new URL("/repairs", request.url));
      }
      const repairPageMatch = pathname.match(/^\/repairs\/([^/]+)(?:\/(?:edit|print))?$/);
      if (repairPageMatch) {
        return NextResponse.redirect(new URL(`/repairs/${repairPageMatch[1]}/docket`, request.url));
      }
    }

    if (payload.role === "artisan") {
      if (pathname === "/orders/new" || pathname === "/repairs/new") {
        return NextResponse.redirect(new URL(pathname.replace("/new", ""), request.url));
      }
      // Full order-detail pages carry customer/lab/advance-payment info artisans
      // shouldn't see — send them to the docket (particulars/remarks only) instead.
      // Repairs work the same way.
      const detailMatch = pathname.match(/^\/(?:orders|repairs)\/([^/]+)$/);
      if (detailMatch) {
        return NextResponse.redirect(new URL(`${pathname}/docket`, request.url));
      }
    }

    return NextResponse.next();
  } catch {
    return NextResponse.redirect(loginUrl);
  }
}

export const config = {
  // logo.png must stay public: next/image fetches it server-side without the
  // user's cookie, so gating it here breaks the logo everywhere. icon.png is
  // the favicon, which the login page needs before anyone is signed in.
  // api/ is skipped because every route handler checks the session (and role)
  // itself — running the proxy too only adds a server hop to each API call.
  matcher: ["/((?!login|api/|_next/static|_next/image|icon.png|logo.png).*)"],
};
