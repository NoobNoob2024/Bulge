/**
 * GNU-interact Interaction Tests
 * 
 * Tests for Layer 4: GNU Interaction Components
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  TantherInteractionSurface,
  createTantherInteractionSurface,
  formatPromptForChannel,
  validateResponseFormat,
  type InteractionPrompt,
  type InteractionResponse,
  type ChannelConfig,
} from "./interaction.js";

describe("interaction", () => {
  let surface: TantherInteractionSurface;

  beforeEach(() => {
    surface = createTantherInteractionSurface();
  });

  describe("TantherInteractionSurface", () => {
    it("should create surface with defaults", () => {
      expect(surface).toBeDefined();
      expect(surface.getActivePromptCount()).toBe(0);
    });

    it("should create prompt", () => {
      const prompt: InteractionPrompt = {
        promptId: "prompt-1",
        type: "CONFIRM",
        message: "Confirm action?",
        priority: "NORMAL",
        timeoutSeconds: 30,
      };

      const promptId = surface.createPrompt(prompt);
      expect(promptId).toBe("prompt-1");
      expect(surface.getActivePromptCount()).toBe(1);
    });

    it("should get prompt by id", () => {
      const prompt: InteractionPrompt = {
        promptId: "prompt-1",
        type: "CONFIRM",
        message: "Confirm action?",
        priority: "NORMAL",
        timeoutSeconds: 30,
      };

      surface.createPrompt(prompt);
      const retrieved = surface.getPrompt("prompt-1");
      
      expect(retrieved).toBeDefined();
      expect(retrieved?.message).toBe("Confirm action?");
    });

    it("should resolve prompt with response", async () => {
      const prompt: InteractionPrompt = {
        promptId: "prompt-1",
        type: "CONFIRM",
        message: "Confirm action?",
        priority: "NORMAL",
        timeoutSeconds: 30,
      };

      surface.createPrompt(prompt);
      
      const response: InteractionResponse = {
        promptId: "prompt-1",
        responseType: "CONFIRM",
        confirmed: true,
        timestamp: new Date(),
      };

      await surface.resolvePrompt("prompt-1", response);
      expect(surface.getActivePromptCount()).toBe(0);
    });

    it("should cancel prompt", () => {
      const prompt: InteractionPrompt = {
        promptId: "prompt-1",
        type: "CONFIRM",
        message: "Confirm action?",
        priority: "NORMAL",
        timeoutSeconds: 30,
      };

      surface.createPrompt(prompt);
      surface.cancelPrompt("prompt-1", "user_cancelled");
      
      expect(surface.getActivePromptCount()).toBe(0);
      const cancelled = surface.getPrompt("prompt-1");
      expect(cancelled?.cancelledAt).toBeDefined();
    });

    it("should reject duplicate prompt", () => {
      const prompt: InteractionPrompt = {
        promptId: "prompt-1",
        type: "CONFIRM",
        message: "Confirm action?",
        priority: "NORMAL",
        timeoutSeconds: 30,
      };

      surface.createPrompt(prompt);
      expect(() => surface.createPrompt(prompt)).toThrow("Prompt prompt-1 already exists");
    });

    it("should get prompts by priority", () => {
      const urgent: InteractionPrompt = {
        promptId: "urgent-1",
        type: "CONFIRM",
        message: "Urgent!",
        priority: "URGENT",
        timeoutSeconds: 30,
      };

      const normal: InteractionPrompt = {
        promptId: "normal-1",
        type: "CONFIRM",
        message: "Normal",
        priority: "NORMAL",
        timeoutSeconds: 30,
      };

      surface.createPrompt(normal);
      surface.createPrompt(urgent);

      const urgentPrompts = surface.getPromptsByPriority("URGENT");
      expect(urgentPrompts).toHaveLength(1);
      expect(urgentPrompts[0]?.promptId).toBe("urgent-1");
    });
  });

  describe("formatPromptForChannel", () => {
    it("should format for CLI channel", () => {
      const prompt: InteractionPrompt = {
        promptId: "p1",
        type: "CONFIRM",
        message: "Continue?",
        priority: "NORMAL",
        timeoutSeconds: 30,
      };

      const config: ChannelConfig = {
        channel: "CLI",
        supportsRichText: false,
        supportsAttachments: false,
        maxMessageLength: 2000,
      };

      const formatted = formatPromptForChannel(prompt, config);
      expect(formatted.channel).toBe("CLI");
      expect(formatted.content).toContain("Continue?");
    });

    it("should format for WEB channel with rich text", () => {
      const prompt: InteractionPrompt = {
        promptId: "p1",
        type: "MULTI_CHOICE",
        message: "Select option",
        priority: "NORMAL",
        timeoutSeconds: 30,
        options: [{ id: "a", label: "Option A" }, { id: "b", label: "Option B" }],
      };

      const config: ChannelConfig = {
        channel: "WEB",
        supportsRichText: true,
        supportsAttachments: true,
        maxMessageLength: 10000,
      };

      const formatted = formatPromptForChannel(prompt, config);
      expect(formatted.channel).toBe("WEB");
      expect(formatted.richContent).toBeDefined();
    });

    it("should truncate long messages", () => {
      const prompt: InteractionPrompt = {
        promptId: "p1",
        type: "CONFIRM",
        message: "A".repeat(5000),
        priority: "NORMAL",
        timeoutSeconds: 30,
      };

      const config: ChannelConfig = {
        channel: "SMS",
        supportsRichText: false,
        supportsAttachments: false,
        maxMessageLength: 160,
      };

      const formatted = formatPromptForChannel(prompt, config);
      expect(formatted.content.length).toBeLessThanOrEqual(163); // 160 + "..."
    });
  });

  describe("validateResponseFormat", () => {
    it("should validate confirm response", () => {
      const response: InteractionResponse = {
        promptId: "p1",
        responseType: "CONFIRM",
        confirmed: true,
        timestamp: new Date(),
      };

      const result = validateResponseFormat(response, "CONFIRM");
      expect(result.valid).toBe(true);
    });

    it("should validate choice response", () => {
      const response: InteractionResponse = {
        promptId: "p1",
        responseType: "CHOICE",
        selectedOption: "option-a",
        timestamp: new Date(),
      };

      const result = validateResponseFormat(response, "MULTI_CHOICE");
      expect(result.valid).toBe(true);
    });

    it("should reject mismatched response type", () => {
      const response: InteractionResponse = {
        promptId: "p1",
        responseType: "CONFIRM",
        confirmed: true,
        timestamp: new Date(),
      };

      const result = validateResponseFormat(response, "MULTI_CHOICE");
      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.error).toContain("Expected MULTI_CHOICE");
      }
    });

    it("should reject missing required field", () => {
      const response = {
        promptId: "p1",
        responseType: "CHOICE",
        // missing selectedOption
        timestamp: new Date(),
      } as InteractionResponse;

      const result = validateResponseFormat(response, "MULTI_CHOICE");
      expect(result.valid).toBe(false);
    });
  });
});
