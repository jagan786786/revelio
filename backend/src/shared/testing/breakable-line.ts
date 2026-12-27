import { createServer, connect, type AddressInfo, type Socket } from "node:net";

/** Stands between the API and a server it talks to, so that a test can cut the line or have it go silent. */
export async function breakableLine(target: string) {
  const { hostname, port } = new URL(target);
  const open = new Set<Socket>();
  const state = { cut: false, silent: false };
  const server = createServer((near) => {
    if (state.cut) {
      near.destroy();
      return;
    }
    const far = connect(Number(port), hostname);
    for (const [from, to] of [[near, far] as const, [far, near] as const]) {
      open.add(from);
      from.on("data", (data) => {
        if (!state.silent) to.write(data);
      });
      from.on("error", () => undefined);
      from.on("close", () => {
        open.delete(from);
        to.destroy();
      });
    }
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const hangUp = () => {
    open.forEach((socket) => socket.destroy());
  };
  return {
    url: `redis://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    state,
    hangUp,
    close: () => {
      hangUp();
      server.close();
    },
  };
}
