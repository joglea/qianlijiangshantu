import { preview } from "vite";
import { spawn } from "node:child_process";
const app = await preview({
  configFile: false,
  build: { outDir: "dist-scroll" },
  preview: { port: 5284, strictPort: true, host: "127.0.0.1" },
  logLevel: "error",
});
const url = "http://127.0.0.1:5284/index.html";
try {
  const run = (args) =>
    new Promise((ok, fail) => {
      const child = spawn(process.execPath, args, { stdio: "inherit" });
      child.on("error", fail);
      child.on("exit", (code) =>
        code ? fail(Error("Test failed " + code)) : ok(),
      );
    });
  await run(["checks/v43/review.mjs", url, "standalone", "--full"]);
  await run(["checks/v44/sweep.mjs", url, "peaks"]);
} finally {
  await app.close();
}
