import tseslint from "typescript-eslint";

export default [
  { ignores: ["dist/**", "src-tauri/**"] },
  {
    files: ["**/*.{js,cjs,mjs,ts,tsx}"],
    languageOptions: { parser: tseslint.parser },
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "FunctionDeclaration",
          message: "Use an arrow function instead.",
        },
        {
          selector:
            "FunctionExpression:not(MethodDefinition > FunctionExpression)",
          message: "Use an arrow function instead.",
        },
      ],
    },
  },
];
