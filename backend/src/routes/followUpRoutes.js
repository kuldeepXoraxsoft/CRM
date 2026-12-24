import { Router } from "express";

import { authenticate } from "../middleware/auth.js";
import { getDueFollowUps } from "../controllers/followUpController.js";

const router = Router();

router.use(authenticate);

router.get("/due", getDueFollowUps);

export default router;