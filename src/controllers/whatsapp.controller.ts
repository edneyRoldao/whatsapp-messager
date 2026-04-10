import type { Request, Response } from "express";
import { WhatsappNotReadyError } from "../errors/whatsapp-not-ready.error.js";
import type { WhatsappSessionService } from "../services/whatsapp-session.service.js";
import { formatWhatsappDestination } from "../utils/format-whatsapp-destination.js";

export class WhatsappController {
  constructor(private readonly whatsappSession: WhatsappSessionService) {}

  status = (_req: Request, res: Response): void => {
    res.status(200).json({
      connected: this.whatsappSession.isConnected(),
      initializing: this.whatsappSession.isInitializing(),
    });
  };

  connect = (_req: Request, res: Response): void => {
    if (this.whatsappSession.isConnected()) {
      res.status(200).json({ ready: true, message: "Already connected" });
      return;
    }

    if (this.whatsappSession.isInitializing()) {
      const { qr } = this.whatsappSession.getConnectionState();
      if (qr) {
        res.status(200).json({ ready: false, qr });
        return;
      }
      res.status(200).json({ message: "Already initializing" });
      return;
    }

    this.whatsappSession.ensureConnecting();

    const { qr } = this.whatsappSession.getConnectionState();
    if (qr) {
      res.status(200).json({ ready: false, qr });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Initializing connection",
      ready: false,
    });
  };

  listGroups = async (_req: Request, res: Response): Promise<void> => {
    try {
      const groups = await this.whatsappSession.listGroupChats();
      res.status(200).json({ groups });
    } catch (err) {
      if (err instanceof WhatsappNotReadyError) {
        res.status(503).json({ message: err.message });
        return;
      }
      console.error("listGroupChats:", err);
      res.status(500).json({ message: "Failed to list group chats" });
    }
  };

  sendMessage = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body as { to?: unknown; message?: unknown };
      const { to, message } = body;

      if (
        typeof to !== "string" ||
        typeof message !== "string" ||
        to.trim() === "" ||
        message.trim() === ""
      ) {
        res.status(400).json({ error: "to and message are required" });
        return;
      }

      const chatId = formatWhatsappDestination(to);
      if (chatId === null) {
        res.status(400).json({ error: "Invalid destination" });
        return;
      }

      await this.whatsappSession.sendTextMessage(chatId, message);
      res.status(200).json({ success: true, to: chatId });
    } catch (err) {
      if (err instanceof WhatsappNotReadyError) {
        res.status(503).json({ message: err.message });
        return;
      }
      console.error("sendMessage:", err);
      res.status(500).json({ error: "Failed to send message" });
    }
  };

  disconnect = async (_req: Request, res: Response): Promise<void> => {
    try {
      await this.whatsappSession.disconnect();
      res.status(200).json({
        success: true,
        message: "Connection closed (session kept)",
      });
    } catch (err) {
      console.error("disconnect:", err);
      res.status(500).json({ error: "Failed to disconnect" });
    }
  };

  logout = async (_req: Request, res: Response): Promise<void> => {
    try {
      await this.whatsappSession.logout();
      res.status(200).json({
        success: true,
        message: "Logged out (scan QR again to connect)",
      });
    } catch (err) {
      console.error("logout:", err);
      res.status(500).json({ error: "Failed to log out" });
    }
  };
}
