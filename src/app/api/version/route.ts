import { NextResponse } from "next/server";
import { FORCE_RELOAD } from "@/lib/forceReload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Aktuelle Build-Version; offene Geräte laden neu, wenn sie von der eigenen abweicht (useAutoUpdate). `force`: siehe forceReload.ts. */
export function GET() {
  return NextResponse.json({ version: process.env.NEXT_PUBLIC_BUILD_ID ?? "dev", force: FORCE_RELOAD });
}
