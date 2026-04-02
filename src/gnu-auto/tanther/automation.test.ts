/**
 * GNU-auto Automation Tests
 * 
 * Tests for Layer 4: GNU Automation Components
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  TantherAutomationEngine,
  createTantherAutomationEngine,
  resolveAutomationSchedule,
  validateTaskConstraints,
  type AutomationTask,
  type AutomationSchedule,
  type TaskConstraint,
} from "./automation.js";

describe("automation", () => {
  let engine: TantherAutomationEngine;

  beforeEach(() => {
    engine = createTantherAutomationEngine();
  });

  describe("TantherAutomationEngine", () => {
    it("should create engine with defaults", () => {
      expect(engine).toBeDefined();
      expect(engine.getState()).toBe("IDLE");
    });

    it("should add task to queue", () => {
      const task: AutomationTask = {
        taskId: "task-1",
        name: "Test Task",
        type: "ONESHOT",
        constraints: [],
        handler: vi.fn(),
      };

      engine.addTask(task);
      const tasks = engine.getPendingTasks();
      expect(tasks).toHaveLength(1);
      expect(tasks[0]?.taskId).toBe("task-1");
    });

    it("should reject duplicate task", () => {
      const task: AutomationTask = {
        taskId: "task-1",
        name: "Test Task",
        type: "ONESHOT",
        constraints: [],
        handler: vi.fn(),
      };

      engine.addTask(task);
      expect(() => engine.addTask(task)).toThrow("Task task-1 already exists");
    });

    it("should remove task from queue", () => {
      const task: AutomationTask = {
        taskId: "task-1",
        name: "Test Task",
        type: "ONESHOT",
        constraints: [],
        handler: vi.fn(),
      };

      engine.addTask(task);
      engine.removeTask("task-1");
      expect(engine.getPendingTasks()).toHaveLength(0);
    });

    it("should schedule recurring task", () => {
      const task: AutomationTask = {
        taskId: "recurring-1",
        name: "Recurring Task",
        type: "RECURRING",
        intervalMs: 1000,
        constraints: [],
        handler: vi.fn(),
      };

      engine.addTask(task);
      engine.start();
      
      const schedules = engine.getSchedules();
      expect(schedules).toHaveLength(1);
      expect(schedules[0]?.recurring).toBe(true);
      
      engine.stop();
    });
  });

  describe("resolveAutomationSchedule", () => {
    it("should resolve oneshot schedule", () => {
      const schedule: AutomationSchedule = {
        scheduleId: "sched-1",
        taskId: "task-1",
        nextRunAt: new Date(Date.now() + 1000),
        recurring: false,
      };

      const result = resolveAutomationSchedule(schedule);
      expect(result.runnable).toBe(false); // Not yet time
    });

    it("should resolve expired schedule as runnable", () => {
      const schedule: AutomationSchedule = {
        scheduleId: "sched-1",
        taskId: "task-1",
        nextRunAt: new Date(Date.now() - 1000), // Past
        recurring: false,
      };

      const result = resolveAutomationSchedule(schedule);
      expect(result.runnable).toBe(true);
    });
  });

  describe("validateTaskConstraints", () => {
    it("should pass with no constraints", () => {
      const constraints: TaskConstraint[] = [];
      const result = validateTaskConstraints(constraints, { taskId: "t1" });
      
      expect(result.ok).toBe(true);
    });

    it("should validate time window constraint", () => {
      const now = new Date();
      const constraints: TaskConstraint[] = [{
        type: "TIME_WINDOW",
        startTime: new Date(now.getTime() - 3600000),
        endTime: new Date(now.getTime() + 3600000),
      }];

      const result = validateTaskConstraints(constraints, { taskId: "t1" });
      expect(result.ok).toBe(true);
    });

    it("should fail time window constraint when outside window", () => {
      const now = new Date();
      const constraints: TaskConstraint[] = [{
        type: "TIME_WINDOW",
        startTime: new Date(now.getTime() + 3600000), // Future
        endTime: new Date(now.getTime() + 7200000),
      }];

      const result = validateTaskConstraints(constraints, { taskId: "t1" });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain("outside time window");
      }
    });

    it("should validate resource constraint", () => {
      const constraints: TaskConstraint[] = [{
        type: "RESOURCE_LIMIT",
        maxMemoryMb: 512,
        maxCpuPercent: 50,
      }];

      const result = validateTaskConstraints(constraints, { taskId: "t1" });
      expect(result.ok).toBe(true);
    });
  });
});
