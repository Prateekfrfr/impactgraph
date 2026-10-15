import { NextResponse } from "next/server";
import { clearOAuthStateCookie, createSession, exchangeGoogleCode, getAuthOrigin, getOAuthStateCookie, isValidOAuthState, upsertGoogleUser } from "@/lib/auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const expected = await getOAuthStateCookie();
  await clearOAuthStateCookie();
  if (error || !code || !state || !expected || !isValidOAuthState(state, expected)) return NextResponse.redirect(`${getAuthOrigin()}/?auth=failed`);
  try {
    const profile = await exchangeGoogleCode(code);
    const user = await upsertGoogleUser(profile);
    await createSession(user.id);
    return NextResponse.redirect(`${getAuthOrigin()}/`);
  } catch (error) {
    console.error("Google OAuth callback failed:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.redirect(`${getAuthOrigin()}/?auth=failed`);
  }
}
