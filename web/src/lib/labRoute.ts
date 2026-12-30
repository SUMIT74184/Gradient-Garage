import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api";

const NO_STORE = { "Cache-Control": "private, no-store" };

export const labJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/** Runs an API call for a Lab route and turns its errors into `{ error }`. */
export async function labRoute(fn: () => Promise<unknown>) {
  try {
    return labJson(await fn());
  } catch (e) {
    if (e instanceof ApiError) return labJson({ error: typeof e.body.detail === "string" ? e.body.detail : "That didn't look right; check what you entered." }, e.status);
    throw e;
  }
}
