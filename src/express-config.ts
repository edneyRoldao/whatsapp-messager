import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Express } from "express";
import { registerRoutes } from "./register-routes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(): Express {
  const app = express();

  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json());
  app.use(express.static(path.join(__dirname, "..", "html")));
  registerRoutes(app);
  return app;
}
