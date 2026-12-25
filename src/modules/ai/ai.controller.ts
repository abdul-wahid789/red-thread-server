import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { executeAiWriteAction, runAiChat } from "./ai.service.ts";
import { WRITE_TOOL_NAMES } from "./ai.tools.ts";
import type { AiChatMessage, AiWriteToolName } from "./ai.types.ts";

export async function aiChatController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const rawMessages = (req.body as { messages?: unknown })?.messages;
    if (!Array.isArray(rawMessages)) {
      throw new AppError(400, "messages array is required.");
    }

    const messages: AiChatMessage[] = rawMessages
      .filter(
        (m): m is { role: unknown; content: unknown } =>
          Boolean(m) && typeof m === "object"
      )
      .map((m) => ({
        role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
        content: typeof m.content === "string" ? m.content.trim() : "",
      }))
      .filter((m) => m.content.length > 0);

    const result = await runAiChat(messages, req.user);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function aiExecuteController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const body = (req.body ?? {}) as {
      tool?: unknown;
      payload?: unknown;
    };

    const tool = typeof body.tool === "string" ? body.tool.trim() : "";
    if (!WRITE_TOOL_NAMES.has(tool)) {
      throw new AppError(400, "Invalid AI write action.");
    }

    if (!body.payload || typeof body.payload !== "object") {
      throw new AppError(400, "Action payload is required.");
    }

    const result = await executeAiWriteAction(
      tool as AiWriteToolName,
      body.payload as Record<string, unknown>,
      req.user
    );

    res.status(200).json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
