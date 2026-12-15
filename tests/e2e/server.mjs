/**
 * Starts the built app against a throwaway in-memory MongoDB with fake third-party
 * credentials, so browser tests can never reach production data or send email.
 */
import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";
import { fakeEnv, seed } from "./seed.mjs";

const port = process.env.E2E_PORT ?? "3200";
const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri("test");
await seed(uri);

const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", port], {
  stdio: "inherit",
  env: { ...process.env, ...fakeEnv, MONGO_URI: uri },
});
app.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => app.kill());
