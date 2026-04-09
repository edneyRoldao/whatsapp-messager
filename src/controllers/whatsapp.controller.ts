import type { Request, Response } from "express";

export class WhatsappController {
  helloWorld = (_req: Request, res: Response): void => {
    res.status(200).json({ message: "Hello World" });
  };
}
