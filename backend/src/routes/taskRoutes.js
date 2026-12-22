import { Router } from "express";

import { authenticate } from "../middleware/auth.js";
import { authorize } from "../middleware/permissions.js";
import {
  listTasks,
  exportTasks,
  getTask,
  createTask,
  updateTask,
  addTaskComment,
  deleteTask,
  getEntityTimeline,
  getTaskSummary,
} from "../controllers/taskController.js";

const router = Router();

router.use(authenticate);

// Fixed paths first, so "/:id" never swallows them.
router.get("/summary", authorize("VIEW_TEAM_ASSIGNED_TASKS"), getTaskSummary);
router.get("/timeline", getEntityTimeline);
router.get("/export", exportTasks);

router.get("/", listTasks);
router.post("/", authorize("CREATE_TASK"), createTask);

router.get("/:id", getTask);
router.patch("/:id", updateTask);
router.post("/:id/comments", addTaskComment);
router.delete("/:id", deleteTask);

export default router;