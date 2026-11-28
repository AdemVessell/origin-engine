import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import net from "node:net";
import { nodeSatisfies, nodeVersionMessage } from "./node-version.mjs";

const require = createRequire(import.meta.url);

if (!nodeSatisfies(process.versions.node)) {
  console.error(nodeVersionMessage(process.versions.node));
  process.exit(1);
}

const demo = process.argv.includes("--demo");
const port = process.env.PORT || "4317";
const free = await portIsFree(Number(port));
if (!free) {
  console.error(`Port ${port} is already in use.`);
  console.error("Stop the other process, or start on another port: PORT=4318 npm start");
  process.exit(1);
}

const nextBin = require.resolve("next/dist/bin/next");
const env = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: "1",
  ORIGIN_DEMO: demo ? "1" : "",
};

console.log(`Origin Engine — http://127.0.0.1:${port}`);
if (demo) {
  console.log(`Demo reset — http://127.0.0.1:${port}/?demo=1`);
  console.log("Reload that address to load the example shipment again. Nothing is sent off this machine.");
} else {
  console.log("Mock model is the default. Pass --demo to open on the example shipment: npm start -- --demo");
}

const child = spawn(process.execPath, [nextBin, "dev", "-p", port], {
  stdio: "inherit",
  env,
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});

function portIsFree(target) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(target, "0.0.0.0");
  });
}
