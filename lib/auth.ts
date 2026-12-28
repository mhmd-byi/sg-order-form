import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { StaffRole, City } from "./constants";
import { rolesOf } from "./roles";

export const SESSION_COOKIE = "sg_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 12; // 12h, shared shop device

function getSecretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Missing SESSION_SECRET environment variable");
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  staffId: string;
  username: string;
  name: string;
  roles: StaffRole[];
  city: City;
}

export async function createSession(payload: SessionPayload) {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getSecretKey());

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION_SECONDS,
    path: "/",
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const session = payload as unknown as SessionPayload & { role?: StaffRole };
    // Sessions from before multiple roles carry a single `role`.
    return {
      staffId: session.staffId,
      username: session.username,
      name: session.name,
      roles: rolesOf(session),
      city: session.city,
    };
  } catch {
    return null;
  }
}
