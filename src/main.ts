import { createApp } from "./express-config.js";
import { startExpressOnPort } from "./server-listen.js";

const PORT = Number(process.env.PORT) || 3000;

startExpressOnPort(createApp(), PORT).catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
