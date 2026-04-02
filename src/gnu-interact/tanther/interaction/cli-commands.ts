/**
 * CLI Commands
 * 
 * Command-line interface commands.
 * Part of Layer 4: GNU Interact (Human-facing Interaction)
 */

export interface CLICommand {
  readonly name: string;
  readonly description: string;
  readonly usage: string;
  readonly args: Array<{ name: string; required: boolean; description: string }>;
  readonly handler: (context: CLICommandContext) => Promise<CLICommandResult>;
}

export interface CLICommandContext {
  readonly args: string[];
  readonly flags: Map<string, string | boolean>;
  readonly stdin: NodeJS.ReadStream;
  readonly stdout: NodeJS.WriteStream;
  readonly stderr: NodeJS.WriteStream;
}

export interface CLICommandResult {
  readonly success: boolean;
  readonly exitCode: number;
  readonly message?: string;
}

export class CLICommandRegistry {
  private commands: Map<string, CLICommand> = new Map();

  register(command: CLICommand): void {
    this.commands.set(command.name, command);
  }

  unregister(name: string): boolean {
    return this.commands.delete(name);
  }

  get(name: string): CLICommand | null {
    return this.commands.get(name) ?? null;
  }

  list(): Array<{ name: string; description: string; usage: string }> {
    return Array.from(this.commands.values()).map((cmd) => ({
      name: cmd.name,
      description: cmd.description,
      usage: cmd.usage,
    }));
  }

  async execute(
    name: string,
    context: CLICommandContext,
  ): Promise<CLICommandResult> {
    const command = this.commands.get(name);
    if (!command) {
      return {
        success: false,
        exitCode: 1,
        message: `Unknown command: ${name}`,
      };
    }

    try {
      return await command.handler(context);
    } catch (error) {
      return {
        success: false,
        exitCode: 1,
        message: String(error),
      };
    }
  }
}

export function createCLICommandRegistry(): CLICommandRegistry {
  return new CLICommandRegistry();
}
