import { Router } from "express";

import { authenticate } from "../middleware/auth.js";
import { authorize } from "../middleware/permissions.js";
import {
  listTasks,
  getTask,
  createTask,
  updateTask,
  addTaskComment,
  deleteTask,
  getEntityTimeline,
  getTaskSummary,
  sendTeamDigestPreview,
} from "../controllers/taskController.js";

const router = Router();

router.use(authenticate);

// Fixed paths first, so "/:id" never swallows them.
router.get("/summary", authorize("VIEW_TEAM_ASSIGNED_TASKS"), getTaskSummary);
router.get("/timeline", getEntityTimeline);
router.post("/digest/preview", authorize("VIEW_TEAM_ASSIGNED_TASKS"), sendTeamDigestPreview);

router.get("/", listTasks);
router.post("/", authorize("CREATE_TASK"), createTask);

router.get("/:id", getTask);
router.patch("/:id", updateTask);
router.post("/:id/comments", addTaskComment);
router.delete("/:id", deleteTask);

export default router;