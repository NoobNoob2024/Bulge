declare module "qrcode-terminal/vendor/QRCode/index.js" {
  type QRCodeInstance = {
    addData(data: string): void;
    make(): void;
    getModuleCount(): number;
    isDark(row: number, col: number): boolean;
  };

  type QRCodeConstructor = new (typeNumber: number, errorCorrectLevel: unknown) => QRCodeInstance;

  const QRCode: QRCodeConstructor;
  export default QRCode;
}

declare module "qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js" {
  const QRErrorCorrectLevel: {
    L: unknown;
    M?: unknown;
    Q?: unknown;
    H?: unknown;
  };
  export default QRErrorCorrectLevel;
}

declare module "@lydell/node-pty" {
  export type IPtyExitEvent = { exitCode: number; signal?: number };
  export type IDisposable = { dispose(): void };
  export type IPty = {
    pid: number;
    write(data: string | Buffer): void;
    onData(listener: (value: string) => void): IDisposable | void;
    onExit(listener: (event: IPtyExitEvent) => void): IDisposable | void;
    kill(signal?: string): void;
  };

  export type IWindowsPtyForkOptions = {
    name?: string;
    cols?: number;
    rows?: number;
    cwd?: string;
    env?: Record<string, string>;
  };

  export function spawn(
    file: string,
    args: string[] | string,
    options: IWindowsPtyForkOptions,
  ): IPty;

  const defaultExport: {
    spawn: typeof spawn;
  };

  export default defaultExport;
}
