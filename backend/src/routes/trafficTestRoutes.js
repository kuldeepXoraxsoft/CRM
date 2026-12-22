import { Router } from "express";

import { authenticate } from "../middleware/auth.js";
import {
  listTrafficTests,
  createTrafficTest,
  updateTrafficTest,
  deleteTrafficTest,
} from "../controllers/trafficTestController.js";

const router = Router();

router.use(authenticate);

router.get("/", listTrafficTests); // ?accountId= or ?leadId=
router.post("/", createTrafficTest);
router.patch("/:id", updateTrafficTest);
router.delete("/:id", deleteTrafficTest);

export default router;
