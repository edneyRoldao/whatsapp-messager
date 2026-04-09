import type { Express } from "express";
import healthRoutes from "./routes/health.routes.js";
import whatsappRoutes from "./routes/whatsapp.routes.js";

export function registerRoutes(app: Express): void {
  app.use(healthRoutes);
  app.use("/whatsapp", whatsappRoutes);
}
