import { stdout } from "node:process";
import { writeAtomic } from "./atomic-file.js";

export async function writeOutput(outputFile: string | undefined, data: Buffer, force: boolean): Promise<void> {
  if (outputFile === undefined) {
    await new Promise<void>((resolve, reject) => {
      stdout.write(data, (error) => {
        if (error !== null && error !== undefined) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
    return;
  }
  await writeAtomic(outputFile, data, force);
}
