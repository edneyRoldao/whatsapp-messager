import express, { type Express } from "express";
import { registerRoutes } from "./register-routes.js";

export function createApp(): Express {
  const app = express();
  app.use(express.json());
  registerRoutes(app);
  return app;
}
