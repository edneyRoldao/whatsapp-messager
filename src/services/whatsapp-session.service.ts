import fs from "node:fs/promises";
import path from "node:path";
import QRCode from "qrcode";
import WAWebJS from "whatsapp-web.js";
import { WhatsappNotReadyError } from "../errors/whatsapp-not-ready.error.js";

export type GroupChatSummary = {
  name: string;
  chatId: string;
};

const LOCAL_AUTH_DATA_PATH = path.join(process.cwd(), ".wwebjs_auth");
const CHROME_RELEASE_DELAY_MS = 450;

function shouldWipeStoredSession(
  reason: WAWebJS.WAState | "LOGOUT"
): boolean {
  return (
    reason === "LOGOUT" ||
    reason === WAWebJS.WAState.UNPAIRED ||
    reason === WAWebJS.WAState.UNPAIRED_IDLE
  );
}

function makeLocalAuthClientId(): string {
  return `wa_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function getPuppeteerOptions(): WAWebJS.ClientOptions["puppeteer"] {
  const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH?.trim();
  const args = [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-accelerated-2d-canvas",
    "--no-first-run",
    "--disable-gpu",
  ];
  if (executablePath) {
    return { executablePath, headless: true, args };
  }
  return { headless: true, args };
}

export class WhatsappSessionService {
  private client: WAWebJS.Client | null = null;
  private qrCodeBase64: string | null = null;
  private ready = false;
  private initializing = false;

  /** Serializes Chromium teardown (destroy + delay) so a new userDataDir is never launched while the old process still holds a lock. */
  private pendingChromiumRelease: Promise<void> = Promise.resolve();

  /** Serializes connect attempts so two POST /connect cannot create two clients at once. */
  private connectChain: Promise<void> = Promise.resolve();

  private resetSessionFlags(): void {
    this.ready = false;
    this.initializing = false;
    this.qrCodeBase64 = null;
  }

  private async wipeStoredSession(): Promise<void> {
    await fs.rm(LOCAL_AUTH_DATA_PATH, {
      recursive: true,
      force: true,
      maxRetries: 4,
    }).catch(() => {});
  }

  private queueChromiumRelease(instance: WAWebJS.Client): void {
    this.pendingChromiumRelease = this.pendingChromiumRelease.then(async () => {
      try {
        await instance.destroy();
      } catch {
        /* browser may already be gone */
      }
      await new Promise((r) => setTimeout(r, CHROME_RELEASE_DELAY_MS));
    });
  }

  private async awaitChromiumReleased(): Promise<void> {
    await this.pendingChromiumRelease;
  }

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

    client.on("disconnected", (reason: WAWebJS.WAState | "LOGOUT") => {
      console.log("WhatsApp disconnected:", reason);
      const dead = this.client;
      this.client = null;
      this.resetSessionFlags();
      if (shouldWipeStoredSession(reason)) {
        void this.wipeStoredSession();
      }
      if (dead !== null) {
        this.queueChromiumRelease(dead);
      }
    });

    client.on("auth_failure", (message: string) => {
      console.error("WhatsApp auth failure:", message);
      const dead = this.client;
      this.client = null;
      this.resetSessionFlags();
      void this.wipeStoredSession();
      if (dead !== null) {
        this.queueChromiumRelease(dead);
      }
    });
  }

  ensureConnecting(): void {
    this.connectChain = this.connectChain.then(() => this.runConnectAfterRelease());
    void this.connectChain.catch((err: unknown) => {
      console.error("WhatsApp connect chain error:", err);
    });
  }

  private async runConnectAfterRelease(): Promise<void> {
    await this.awaitChromiumReleased();

    if (this.client !== null || this.initializing) {
      return;
    }

    this.initializing = true;

    let client: WAWebJS.Client;
    try {
      client = new WAWebJS.Client({
        authStrategy: new WAWebJS.LocalAuth({
          dataPath: LOCAL_AUTH_DATA_PATH,
          clientId: makeLocalAuthClientId(),
        }),
        puppeteer: getPuppeteerOptions(),
      });
    } catch (err: unknown) {
      this.initializing = false;
      throw err;
    }

    this.registerClientHandlers(client);
    this.client = client;

    void client.initialize().catch(async (err: unknown) => {
      console.error("WhatsApp client failed to initialize:", err);
      this.queueChromiumRelease(client);
      await this.pendingChromiumRelease;
      if (this.client === client) {
        this.client = null;
        this.initializing = false;
      }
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

  async logout(): Promise<void> {
    const current = this.client;
    this.client = null;
    this.resetSessionFlags();

    if (current !== null) {
      try {
        await current.logout();
      } catch (err: unknown) {
        console.error("WhatsApp client.logout() failed (continuing teardown):", err);
      }
      this.queueChromiumRelease(current);
    }

    await this.pendingChromiumRelease;
    await this.wipeStoredSession();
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
