import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

import path from "node:path";
import ts from "typescript";

const sourceRoot = path.resolve(import.meta.dirname, "src");
const fromSourceRoot = (file) => path.relative(sourceRoot, file).split(path.sep);

const boundaries = {
  meta: { type: "problem", schema: [] },
  create(context) {
    const [layer, owner, folder] = fromSourceRoot(context.filename);
    const options = context.sourceCode.parserServices.program.getCompilerOptions();

    function check(node) {
      const name = node.source?.value ?? node.argument?.value;
      if (typeof name !== "string") return;
      if (
        layer === "features" &&
        folder === "services" &&
        /^(fastify($|\/)|@fastify\/)/.test(name)
      ) {
        context.report({ node, message: "Keep Fastify in routes and controllers." });
        return;
      }
      // Resolve TypeScript paths and NodeNext .js imports to their actual source folders.
      const resolved = ts.resolveModuleName(name, context.filename, options, ts.sys).resolvedModule;
      const target =
        resolved?.resolvedFileName ??
        (name.startsWith(".")
          ? path.resolve(path.dirname(context.filename), name)
          : path.resolve(sourceRoot, name.replace(/^(?:@\/|#|src\/)/, "")));
      const [targetLayer, feature] = fromSourceRoot(target);
      if (targetLayer === "features" && (layer === "shared" || feature !== owner)) {
        context.report({
          node,
          message:
            layer === "shared"
              ? "Shared infrastructure cannot import a feature."
              : "Inject other features through container.ts.",
        });
      }
    }
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
      TSImportType: check,
    };
  },
};

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.strictTypeChecked],
    files: ["**/*.ts"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // SQL injection guard: the SQL passed to .query() must be fixed text. Values go in the
      // parameter array ($1, $2…), never into the string. Build reusable SQL as module-level
      // constants from other constants only.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name='query'] > TemplateLiteral.arguments:first-child[expressions.length>0]",
          message: "No ${} in SQL: pass values as $1, $2… parameters.",
        },
        {
          selector:
            "CallExpression[callee.property.name='query'] > BinaryExpression.arguments:first-child",
          message: "No string concatenation in SQL: pass values as $1, $2… parameters.",
        },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    },
  },
  {
    files: ["src/features/**/*.ts", "src/shared/**/*.ts"],
    plugins: { architecture: { rules: { boundaries } } },
    rules: { "architecture/boundaries": "error" },
  },
  prettier,
);
