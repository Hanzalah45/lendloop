import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // n8n Code node bodies: CommonJS-style scripts with a top-level return and n8n globals.
    files: ["n8n/code/**/*.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: {
        $input: "readonly",
        $env: "readonly",
        require: "readonly",
        Buffer: "readonly",
        console: "readonly",
      },
    },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "convex/_generated/**",
    "coverage/**",
  ]),
]);

export default eslintConfig;
