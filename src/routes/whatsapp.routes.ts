import { Router } from "express";
import { WhatsappController } from "../controllers/whatsapp.controller.js";

const router = Router();
const whatsappController = new WhatsappController();

router.get("/hello", whatsappController.helloWorld);

export default router;
