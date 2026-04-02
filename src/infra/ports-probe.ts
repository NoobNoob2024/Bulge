import net from "node:net";

export async function tryListenOnPort(params: {
  port: number;
  host?: string;
  exclusive?: boolean;
}): Promise<void> {
  const listenOptions: net.ListenOptions = { port: params.port };
  if (params.host) {
    listenOptions.host = params.host;
  }
  if (typeof params.exclusive === "boolean") {
    listenOptions.exclusive = params.exclusive;
  }
  await new Promise<void>((resolve, reject) => {
    const tester = net.createServer();
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      tester.close();
      reject(new Error(`Timed out while probing port ${params.port}.`));
    }, 1_000);

    const finishResolve = () => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      resolve();
    };

    const finishReject = (err: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      reject(err);
    };

    tester.once("error", (err) => finishReject(err));
    tester.once("listening", () => {
      tester.close((err) => {
        if (err) {
          finishReject(err);
          return;
        }
        finishResolve();
      });
    });
    tester.listen(listenOptions);
  });
}
