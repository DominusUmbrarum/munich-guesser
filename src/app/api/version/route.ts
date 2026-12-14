import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Aktuelle Build-Version; offene Geräte laden neu, wenn sie von der eigenen abweicht (useAutoUpdate). */
export function GET() {
  return NextResponse.json({ version: process.env.NEXT_PUBLIC_BUILD_ID ?? "dev" });
}
