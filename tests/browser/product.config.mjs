import { fileURLToPath } from "node:url";
import product from "./playwright.config.mjs";

process.env.MEDORA_PUBLIC_DIR ??= fileURLToPath(
  new URL("../../apps/web/dist", import.meta.url),
);

export default {
  ...product,
  testDir: "..",
  testIgnore: ["**/.local/**"],
  testMatch: ["**/tests/browser/*.spec.mjs", "**/tests/product/*.spec.mjs"],
  outputDir: "../../test-results/product",
  webServer: {
    ...product.webServer,
    env: {
      ...product.webServer.env,
      MEDORA_PUBLIC_DIR: process.env.MEDORA_PUBLIC_DIR,
    },
  },
};
