import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import type { StaffRole } from "@/lib/constants";
import { canManage, canSeeOrders, hasRole, rolesOf } from "@/lib/roles";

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
    // Sessions from before multiple roles carry a single `role`.
    const user = { roles: rolesOf(payload as { roles?: StaffRole[]; role?: StaffRole }) };

    // Users and Reports are admin only.
    if ((pathname.startsWith("/users") || pathname.startsWith("/reports")) && !hasRole(user, "admin")) {
      return NextResponse.redirect(new URL(canSeeOrders(user) ? "/orders" : "/repairs", request.url));
    }

    // Handlers and artisans who aren't also admin or staff don't see customer
    // details: instead of a full order or repair page they get its docket
    // (particulars/remarks only), and they can't create either. Someone who is
    // only a handler works with repairs alone.
    if (!canManage(user)) {
      if (!canSeeOrders(user) && (pathname === "/orders" || pathname.startsWith("/orders/"))) {
        return NextResponse.redirect(new URL("/repairs", request.url));
      }
      if (pathname === "/orders/new" || pathname === "/repairs/new") {
        return NextResponse.redirect(new URL(pathname.replace("/new", ""), request.url));
      }
      const pageMatch = pathname.match(/^\/(orders|repairs)\/([^/]+)(?:\/(?:edit|print))?$/);
      if (pageMatch) {
        return NextResponse.redirect(new URL(`/${pageMatch[1]}/${pageMatch[2]}/docket`, request.url));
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
