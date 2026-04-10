export class WhatsappNotReadyError extends Error {
  constructor() {
    super("WhatsApp client is not ready");
    this.name = "WhatsappNotReadyError";
  }
}
