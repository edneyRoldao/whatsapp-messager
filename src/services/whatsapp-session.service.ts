import QRCode from "qrcode";
import WAWebJS from "whatsapp-web.js";
import { WhatsappNotReadyError } from "../errors/whatsapp-not-ready.error.js";

export type GroupChatSummary = {
  name: string;
  chatId: string;
};

export class WhatsappSessionService {
  private client: WAWebJS.Client | null = null;
  private qrCodeBase64: string | null = null;
  private ready = false;
  private initializing = false;

  private registerClientHandlers(client: WAWebJS.Client): void {
    client.on("qr", async (qr: string) => {
      console.log("QR updated");
      this.qrCodeBase64 = await QRCode.toDataURL(qr);
    });

    client.on("ready", () => {
      console.log("WhatsApp client ready");
      this.ready = true;
      this.initializing = false;
      this.qrCodeBase64 = null;
    });

    client.on("disconnected", () => {
      this.ready = false;
      this.initializing = false;
      this.qrCodeBase64 = null;
    });

    client.on("auth_failure", (message: string) => {
      console.error("WhatsApp auth failure:", message);
      this.ready = false;
      this.initializing = false;
      this.qrCodeBase64 = null;
    });
  }

  ensureConnecting(): void {
    if (this.client !== null || this.initializing) {
      return;
    }

    this.initializing = true;
    const client = new WAWebJS.Client({
      authStrategy: new WAWebJS.LocalAuth(),
    });

    this.registerClientHandlers(client);
    this.client = client;

    void client.initialize().catch((err: unknown) => {
      console.error("WhatsApp client failed to initialize:", err);
      this.client = null;
      this.initializing = false;
    });
  }

  getConnectionState(): { ready: boolean; qr: string | null } {
    return { ready: this.ready, qr: this.qrCodeBase64 };
  }

  isConnected(): boolean {
    return this.ready;
  }

  isInitializing(): boolean {
    return this.initializing;
  }

  async disconnect(): Promise<void> {
    const current = this.client;
    if (current === null) {
      return;
    }

    try {
      await current.destroy();
    } finally {
      this.client = null;
      this.ready = false;
      this.initializing = false;
      this.qrCodeBase64 = null;
    }
  }

  async logout(): Promise<void> {
    const current = this.client;
    if (current === null) {
      this.ready = false;
      this.initializing = false;
      this.qrCodeBase64 = null;
      return;
    }

    try {
      await current.logout();
    } catch (err: unknown) {
      console.error("WhatsApp logout:", err);
    }

    try {
      await current.destroy();
    } finally {
      this.client = null;
      this.ready = false;
      this.initializing = false;
      this.qrCodeBase64 = null;
    }
  }

  async listGroupChats(): Promise<GroupChatSummary[]> {
    if (!this.ready || this.client === null) {
      throw new WhatsappNotReadyError();
    }

    const chats = await this.client.getChats();

    return chats
      .filter((chat) => chat.isGroup)
      .map((chat) => ({
        name: chat.name,
        chatId: chat.id._serialized,
      }));
  }

  async sendTextMessage(chatId: string, text: string): Promise<void> {
    if (!this.ready || this.client === null) {
      throw new WhatsappNotReadyError();
    }

    await this.client.sendMessage(chatId, text);
  }
}
