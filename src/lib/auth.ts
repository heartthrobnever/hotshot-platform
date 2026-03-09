import jwt from "jsonwebtoken";
import { hash as bcryptHash, compare as bcryptCompare } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import type { User, UserRole } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";

const SECRET_KEY = process.env.JWT_SECRET_KEY || "your-secret-key-change-in-production";
const ALGORITHM = "HS256";
const ACCESS_TOKEN_EXPIRE_MINUTES = 30;
const REFRESH_TOKEN_EXPIRE_DAYS = 7;

// ============ Password Hashing ============

export async function hashPassword(password: string): Promise<string> {
  return bcryptHash(password, 12);
}

export async function verifyPassword(
  plainPassword: string,
  hashedPassword: string
): Promise<boolean> {
  return bcryptCompare(plainPassword, hashedPassword);
}

// ============ JWT Tokens ============

interface TokenPayload {
  sub: string;
  email: string;
  role: string;
  type: "access" | "refresh";
  exp: number;
}

export function createAccessToken(data: {
  sub: string;
  email: string;
  role: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    ...data,
    type: "access",
    exp: now + ACCESS_TOKEN_EXPIRE_MINUTES * 60,
  };
  return jwt.sign(payload, SECRET_KEY, { algorithm: ALGORITHM });
}

export function createRefreshToken(data: {
  sub: string;
  email: string;
  role: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    ...data,
    type: "refresh",
    exp: now + REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
  };
  return jwt.sign(payload, SECRET_KEY, { algorithm: ALGORITHM });
}

export function createTokens(userId: string, email: string, role: string) {
  const tokenData = { sub: userId, email, role };
  return {
    access_token: createAccessToken(tokenData),
    refresh_token: createRefreshToken(tokenData),
    token_type: "bearer",
  };
}

export function decodeToken(token: string): TokenPayload {
  try {
    return jwt.verify(token, SECRET_KEY, {
      algorithms: [ALGORITHM],
    }) as TokenPayload;
  } catch {
    throw new Error("Invalid token");
  }
}

// ============ Auth Middleware ============

export async function getCurrentUser(
  request: NextRequest
): Promise<User | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.split(" ")[1];

  try {
    const payload = decodeToken(token);

    if (payload.type !== "access") {
      return null;
    }

    const supabase = createAdminClient();
    const { data: user, error } = await supabase
      .from("users")
      .select("*")
      .eq("id", payload.sub)
      .single();

    if (error || !user || !user.is_active) {
      return null;
    }

    return user as User;
  } catch {
    return null;
  }
}

export function requireAuth(handler: (request: NextRequest, user: User) => Promise<NextResponse>) {
  return async (request: NextRequest) => {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }
    return handler(request, user);
  };
}

export function requireRole(...roles: UserRole[]) {
  return (handler: (request: NextRequest, user: User) => Promise<NextResponse>) => {
    return async (request: NextRequest) => {
      const user = await getCurrentUser(request);
      if (!user) {
        return NextResponse.json(
          { error: "Not authenticated" },
          { status: 401 }
        );
      }
      if (!roles.includes(user.role)) {
        return NextResponse.json(
          { error: `Role '${user.role}' not authorized for this action` },
          { status: 403 }
        );
      }
      return handler(request, user);
    };
  };
}
