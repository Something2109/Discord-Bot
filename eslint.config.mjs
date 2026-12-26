import babelParser from "@babel/eslint-parser";
import reactHooks from "eslint-plugin-react-hooks";

// TypeScript checks the types; this checks only the rules of React in the web panel
export default [
  {
    ...reactHooks.configs.flat.recommended,
    files: ["web/src/**/*.{ts,tsx}"],
    languageOptions: {
      // typescript-eslint does not support TypeScript 7 yet
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: { parserOpts: { plugins: ["typescript", "jsx"] } },
      },
    },
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
];
