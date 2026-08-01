import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: "./tsconfig.test.json",
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      "@typescript-eslint/no-non-null-assertion": "error"
    }
  },
  {
    ignores: ["dist/**", "coverage/**", "node_modules/**", "eslint.config.js", "build.mjs"]
  }
);
