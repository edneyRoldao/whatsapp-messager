import type { Express } from "express";
import net from "node:net";

function validatePortAvailability(port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const portProbe = net.createServer();

    portProbe.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        reject(new Error(`Port ${port} is already in use`));
        return;
      }
      reject(error);
    });

    portProbe.once("listening", () => {
      portProbe.close(() => resolve());
    });

    portProbe.listen(port);
  });
}

export async function startExpressOnPort(app: Express, port: number): Promise<void> {
  await validatePortAvailability(port);

  await new Promise<void>((resolve, reject) => {
    const server = app.listen(port, () => {
      console.log(`Server listening on http://localhost:${port}`);
      resolve();
    });

    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        reject(new Error(`Port ${port} is already in use`));
        return;
      }
      reject(error);
    });
  });
}
