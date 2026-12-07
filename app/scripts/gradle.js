import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

/** Крос-платформен повик на Gradle wrapper: gradlew.bat на Windows, ./gradlew инаку. */
const task = process.argv[2] ?? "assembleDebug";
const isWindows = process.platform === "win32";
const androidDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "android");

const result = spawnSync(isWindows ? "gradlew.bat" : "./gradlew", [task], {
  stdio: "inherit",
  cwd: androidDir,
  shell: isWindows,
});

process.exit(result.status ?? 1);
