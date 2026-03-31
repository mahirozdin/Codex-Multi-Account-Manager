import fs from "node:fs/promises";
import path from "node:path";

import { atomicWriteFile } from "./paths.js";

export const writeAuthIntoCodeHome = async (codeHome: string, authJson: string): Promise<void> => {
  await fs.mkdir(codeHome, { recursive: true });
  await atomicWriteFile(path.join(codeHome, "auth.json"), authJson);
};
