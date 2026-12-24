import type { NextFunction, Request, Response } from "express";
import { sendContactEmail } from "./contact.service.ts";
import { validateContactInput } from "./contact.validation.ts";

export async function sendContactMessageController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = validateContactInput(req.body);
    const result = await sendContactEmail(input);

    res.status(200).json({
      success: true,
      message: "Message sent to dispatch desk.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
