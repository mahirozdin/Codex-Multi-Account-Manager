import fs from "node:fs/promises";
import path from "node:path";

export type Paths = {
  dataDir: string;
  vaultPath: string;
  runtimeDir: string;
  runtimeCodeHomesDir: string;
  pendingDir: string;
};

export const buildPaths = (dataDir: string): Paths => ({
  dataDir,
  vaultPath: path.join(dataDir, "vault.enc"),
  runtimeDir: path.join(dataDir, "runtime"),
  runtimeCodeHomesDir: path.join(dataDir, "runtime-codehomes"),
  pendingDir: path.join(dataDir, "pending")
});

export const ensurePaths = async (paths: Paths): Promise<void> => {
  await fs.mkdir(paths.dataDir, { recursive: true });
  await fs.mkdir(paths.runtimeDir, { recursive: true });
  await fs.mkdir(paths.runtimeCodeHomesDir, { recursive: true });
  await fs.mkdir(paths.pendingDir, { recursive: true });
};

export const atomicWriteFile = async (targetPath: string, content: string): Promise<void> => {
  const tmp = `${targetPath}.tmp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  await fs.writeFile(tmp, content, { encoding: "utf8" });
  await fs.rename(tmp, targetPath);
};
