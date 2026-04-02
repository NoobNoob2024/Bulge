/**
 * Approval UI
 * 
 * Human-facing approval interface.
 * Part of Layer 4: GNU Interact (Human-facing Interaction)
 */

import { type ExecAuthorityRecord } from "../../../core/tanther/exec-authority.js";

export interface ApprovalPrompt {
  readonly approvalId: string;
  readonly command: string;
  readonly context: {
    readonly agentId?: string;
    readonly nodeId?: string;
    readonly cwd?: string;
  };
  readonly riskLevel: string;
  readonly timeout: number;
}

export interface ApprovalDisplay {
  readonly header: string;
  readonly commandSection: string;
  readonly contextSection: string;
  readonly riskSection: string;
  readonly options: string[];
}

export interface ApprovalResponse {
  readonly decision: "allow-once" | "allow-always" | "deny" | "timeout";
  readonly respondedAt: Date;
  readonly respondedBy?: string;
}

export class ApprovalUI {
  /**
   * Generate display for approval prompt.
   */
  generateDisplay(prompt: ApprovalPrompt): ApprovalDisplay {
    const header = `Execution Approval Required (${prompt.approvalId})`;
    
    const commandSection = [
      "Command:",
      `  ${prompt.command}`,
    ].join("\n");

    const contextLines = ["Context:"];
    if (prompt.context.agentId) {
      contextLines.push(`  Agent: ${prompt.context.agentId}`);
    }
    if (prompt.context.nodeId) {
      contextLines.push(`  Node: ${prompt.context.nodeId}`);
    }
    if (prompt.context.cwd) {
      contextLines.push(`  Directory: ${prompt.context.cwd}`);
    }
    const contextSection = contextLines.join("\n");

    const riskSection = [
      "Risk Assessment:",
      `  Level: ${prompt.riskLevel}`,
    ].join("\n");

    return {
      header,
      commandSection,
      contextSection,
      riskSection,
      options: [
        "[1] Allow once",
        "[2] Allow always",
        "[3] Deny",
      ],
    };
  }

  /**
   * Format approval display for terminal output.
   */
  formatForTerminal(display: ApprovalDisplay): string {
    const lines = [
      "═".repeat(60),
      display.header,
      "═".repeat(60),
      "",
      display.commandSection,
      "",
      display.contextSection,
      "",
      display.riskSection,
      "",
      "─".repeat(60),
      ...display.options,
      "─".repeat(60),
    ];
    return lines.join("\n");
  }

  /**
   * Parse user input into approval response.
   */
  parseResponse(input: string, responderId?: string): ApprovalResponse {
    const normalized = input.trim().toLowerCase();
    
    let decision: ApprovalResponse["decision"];
    
    switch (normalized) {
      case "1":
      case "allow":
      case "allow-once":
      case "once":
        decision = "allow-once";
        break;
      case "2":
      case "allow-always":
      case "always":
        decision = "allow-always";
        break;
      case "3":
      case "deny":
      case "no":
      case "n":
        decision = "deny";
        break;
      default:
        decision = "timeout";
    }

    return {
      decision,
      respondedAt: new Date(),
      respondedBy: responderId,
    };
  }
}

export function createApprovalUI(): ApprovalUI {
  return new ApprovalUI();
}
