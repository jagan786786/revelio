import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const fairquoteBoundary = {
  group: ["@/services/fairquote/*", "**/services/fairquote/*"],
  message: "Import FairQuote data through @/services/fairquote.",
};

/** Made-up cars and prices are for tests: nothing a buyer sees may come from there. */
const testDataBoundary = {
  group: ["**/testing/*"],
  message: "Test data stays out of the app.",
};

export default tseslint.config(
  // backend/ is a separate Node package with its own ESLint config.
  { ignores: [".next", "out", "next-env.d.ts", "backend"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  // Architecture boundaries (docs/frontend-guide.md):
  //   app → features → components / hooks / providers → services / lib / config
  // A feature is used only through its public index.ts, never by reaching into its folders.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            fairquoteBoundary,
            testDataBoundary,
            {
              group: ["@/features/*/*"],
              message:
                'Import a feature through its index ("@/features/<name>"), not its internals.',
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "src/components/ui/**",
      "src/components/shared/**",
      "src/hooks/**",
      "src/lib/**",
      "src/services/**",
      "src/config/**",
      "src/providers/**",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            fairquoteBoundary,
            testDataBoundary,
            {
              group: ["@/features", "@/features/*", "@/app/*"],
              message:
                "Shared code must not depend on a feature. Move the shared part down a layer.",
            },
          ],
        },
      ],
    },
  },
  { files: ["src/**/testing/**"], rules: { "no-restricted-imports": "off" } },
  eslintPluginPrettier,
);
