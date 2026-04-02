/**
 * Capability Registry Tests
 * 
 * Tests for Layer 3: Expansion
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  CapabilityRegistry,
  createCapabilityRegistry,
  validateExtensionContract,
  checkExtensionBoundaries,
  type CapabilityExtension,
  type ExtensionContract,
} from "./capability-registry.js";
import {
  CapabilityClass,
  TargetType,
  InteractionMode,
  TrustClass,
  ReversibilityHint,
  StepKind,
  RiskLevel,
  ApprovalMode,
  RequiredApproverClass,
  EvidenceKind,
  type CapabilityReference,
} from "../../../core/tanther/common-space.js";

// Helper to create a full CapabilityReference
function createTestCapabilityReference(
  connectorId: string,
  overrides: Partial<CapabilityReference> = {}
): CapabilityReference {
  return {
    connectorId,
    capabilityClass: CapabilityClass.EXECUTE,
    targetClass: TargetType.SERVICE,
    interactionMode: InteractionMode.SYNCHRONOUS,
    trustClass: TrustClass.SCOPED,
    secretScope: "none",
    reversibilityHint: ReversibilityHint.FULLY_REVERSIBLE,
    workflowCompatible: true,
    subagentCompatible: true,
    allowedStepKinds: [StepKind.EXECUTE],
    resultEvidenceKinds: [EvidenceKind.LOG],
    minimumRiskLevel: RiskLevel.LOW,
    minimumApprovalMode: ApprovalMode.NONE,
    minimumRequiredApproverClass: RequiredApproverClass.NONE,
    ...overrides,
  };
}

describe("capability-registry", () => {
  let registry: CapabilityRegistry;

  beforeEach(() => {
    registry = createCapabilityRegistry();
  });

  describe("CapabilityRegistry", () => {
    it("should register an extension", () => {
      const extension: CapabilityExtension = {
        extensionId: "test-ext",
        extensionVersion: "1.0.0",
        provides: [createTestCapabilityReference("test-cap")],
        requires: [],
        sandboxConstraints: [],
      };

      const result = registry.registerExtension(extension);
      expect(result.ok).toBe(true);
      expect(registry.hasExtension("test-ext")).toBe(true);
    });

    it("should reject duplicate extension", () => {
      const extension: CapabilityExtension = {
        extensionId: "test-ext",
        extensionVersion: "1.0.0",
        provides: [createTestCapabilityReference("test-cap")],
        requires: [],
        sandboxConstraints: [],
      };

      registry.registerExtension(extension);
      const result = registry.registerExtension(extension);
      
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors).toContain("extension test-ext is already registered");
      }
    });

    it("should unregister an extension", () => {
      const extension: CapabilityExtension = {
        extensionId: "test-ext",
        extensionVersion: "1.0.0",
        provides: [createTestCapabilityReference("test-cap")],
        requires: [],
        sandboxConstraints: [],
      };

      registry.registerExtension(extension);
      const unregistered = registry.unregisterExtension("test-ext");
      
      expect(unregistered).toBe(true);
      expect(registry.hasExtension("test-ext")).toBe(false);
    });

    it("should get registered capability", () => {
      const extension: CapabilityExtension = {
        extensionId: "test-ext",
        extensionVersion: "1.0.0",
        provides: [createTestCapabilityReference("test-cap")],
        requires: [],
        sandboxConstraints: [],
      };

      registry.registerExtension(extension);
      const cap = registry.getCapability("test-cap");
      
      expect(cap).not.toBeNull();
      expect(cap?.providedBy).toBe("test-ext");
    });
  });

  describe("validateExtensionContract", () => {
    it("should validate correct contract", () => {
      const contract: ExtensionContract = {
        contractVersion: "1.0.0",
        extensions: [{
          extensionId: "test",
          extensionVersion: "1.0.0",
          provides: [],
          requires: [],
          sandboxConstraints: [],
        }],
        metadata: {
          author: "Test Author",
          license: "MIT",
        },
      };

      const result = validateExtensionContract(contract);
      expect(result.valid).toBe(true);
    });

    it("should reject contract without version", () => {
      const contract = {
        contractVersion: "",
        extensions: [],
        metadata: {
          author: "Test",
          license: "MIT",
        },
      } as ExtensionContract;

      const result = validateExtensionContract(contract);
      expect(result.valid).toBe(false);
    });

    it("should reject contract without extensions", () => {
      const contract: ExtensionContract = {
        contractVersion: "1.0.0",
        extensions: [],
        metadata: {
          author: "Test",
          license: "MIT",
        },
      };

      const result = validateExtensionContract(contract);
      expect(result.valid).toBe(false);
    });
  });

  describe("checkExtensionBoundaries", () => {
    it("should allow extension with satisfied requirements", () => {
      const provider: CapabilityExtension = {
        extensionId: "provider",
        extensionVersion: "1.0.0",
        provides: [createTestCapabilityReference("shared-cap")],
        requires: [],
        sandboxConstraints: [],
      };

      registry.registerExtension(provider);

      const consumer: CapabilityExtension = {
        extensionId: "consumer",
        extensionVersion: "1.0.0",
        provides: [],
        requires: [createTestCapabilityReference("shared-cap")],
        sandboxConstraints: [],
      };

      const result = checkExtensionBoundaries(consumer, registry);
      expect(result.allowed).toBe(true);
      expect(result.violations).toHaveLength(0);
    });

    it("should reject extension with missing requirements", () => {
      const consumer: CapabilityExtension = {
        extensionId: "consumer",
        extensionVersion: "1.0.0",
        provides: [],
        requires: [createTestCapabilityReference("missing-cap")],
        sandboxConstraints: [],
      };

      const result = checkExtensionBoundaries(consumer, registry);
      expect(result.allowed).toBe(false);
      expect(result.violations.length).toBeGreaterThan(0);
    });
  });
});
