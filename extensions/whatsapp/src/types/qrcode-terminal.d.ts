declare module "qrcode-terminal/vendor/QRCode/index.js" {
  type QRCodeConstructor = new (
    typeNumber: number,
    errorCorrectLevel: unknown,
  ) => {
    addData: (data: string) => void;
    make: () => void;
    getModuleCount: () => number;
    isDark: (row: number, col: number) => boolean;
  };
  const QRCode: QRCodeConstructor;
  export default QRCode;
}

declare module "qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js" {
  const QRErrorCorrectLevel: {
    L: unknown;
    M: unknown;
    Q: unknown;
    H: unknown;
  };
  export default QRErrorCorrectLevel;
}
