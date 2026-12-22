import { cookies } from "next/headers";
import { addressKey, body, cookieName, handle, operatorKey, reply } from "@/src/server/http";
import { store } from "@/src/server/store";
import { TIMINGS } from "@/shared/domain";

export const POST = handle(async (req) => {
  await body(req);
  const session = await store("createSession", { addressKey: addressKey(req), operatorKey: operatorKey(req) });
  (await cookies()).set(cookieName(session.sessionId), session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(req.url).protocol === "https:",
    path: "/api",
    maxAge: TIMINGS.sessionHours * 3600,
  });
  return reply(session, 201);
});
