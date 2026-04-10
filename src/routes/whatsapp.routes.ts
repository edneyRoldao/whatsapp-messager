import { Router } from "express";
import { WhatsappController } from "../controllers/whatsapp.controller.js";
import { WhatsappSessionService } from "../services/whatsapp-session.service.js";

const router = Router();
const whatsappSession = new WhatsappSessionService();
const whatsappController = new WhatsappController(whatsappSession);

router.get("/status", whatsappController.status);
router.post("/connect", whatsappController.connect);
router.get("/groups", whatsappController.listGroups);
router.post("/send", whatsappController.sendMessage);
router.post("/disconnect", whatsappController.disconnect);
router.post("/logout", whatsappController.logout);

export default router;
