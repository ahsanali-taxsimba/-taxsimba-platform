import { Router } from "express";
import type { AppLocals } from "../appTypes.js";
import { ChatRequestSchema } from "../models/schemas.js";
import {
  chatConcurrency,
  chatGlobalLimiter,
  chatIpLimiter,
  chatSessionLimiter,
} from "../security/ratelimit.js";
import {
  authorizeSessionAccess,
  readOwnerToken,
} from "../sessions/ownership.js";
import { zodValidate } from "./validate.js";

export function chatRouter(): Router {
  const router = Router();

  router.post("/chat", zodValidate(ChatRequestSchema), async (req, res, next) => {
    try {
      const payload = req.body as ReturnType<typeof ChatRequestSchema.parse>;
      const peer = req.ip || "unknown";

      // IP + global limits always apply (session rotation cannot bypass IP).
      chatIpLimiter.check(peer);
      chatGlobalLimiter.check("chat-global");

      const { sessions, engine } = req.app.locals as AppLocals;
      const presented = readOwnerToken(req);
      const { issuedToken } = authorizeSessionAccess(
        sessions,
        payload.session_id,
        presented,
        { allowCreate: true },
      );

      chatSessionLimiter.check(payload.session_id);

      const result = await chatConcurrency.run(() => engine.handle(payload));
      if (issuedToken) {
        (result as { session_owner_token?: string }).session_owner_token =
          issuedToken;
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
