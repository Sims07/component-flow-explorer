import ts from "typescript";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export function sourceFiles(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ts|tsx|js|mjs)$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

export function importsOf(filename, content) {
  const source = ts.createSourceFile(filename, content, ts.ScriptTarget.Latest, true);
  const imports = [];
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) imports.push(node.moduleSpecifier.text);
    } else if (ts.isImportTypeNode(node)) {
      const arg = node.argument;
      imports.push(ts.isLiteralTypeNode(arg) && ts.isStringLiteral(arg.literal) ? arg.literal.text : null);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      const arg = node.arguments[0];
      imports.push(arg && ts.isStringLiteralLike(arg) ? arg.text : null);
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      const arg = node.moduleReference.expression;
      imports.push(arg && ts.isStringLiteralLike(arg) ? arg.text : null);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return imports;
}

const allowed = {
  domain: ["domain"],
  ports: ["domain", "ports"],
  application: ["domain", "ports", "application", "shared-domain"],
  adapters: ["domain", "ports", "adapters"],
  ui: ["domain", "ports", "application", "api", "ui", "design-system", "shared-domain"],
  api: ["domain", "ports", "application", "api"],
};

function layer(file) {
  const parts = file.split("/");
  if (["flow-exploration", "architecture-studio"].includes(parts[1]) && Object.hasOwn(allowed, parts[2]))
    return parts[2];
  if (parts[1] === "shared" && parts[2] === "domain") return "shared-domain";
  if (parts[1] === "shared" && parts[2] === "ui" && parts[3] === "design-system") return "design-system";
  if (file === "src/main.ts" || parts[1] === "shell") return "composition";
  return "unclassified";
}

export function validateArchitecture(files) {
  const errors = [];
  const edges = new Map();
  for (const [file, content] of Object.entries(files)) {
    const from = layer(file);
    if (from === "unclassified") errors.push(`Unclassified source: ${file}`);
    const targets = [];
    for (const specifier of importsOf(file, content)) {
      if (specifier === null) {
        errors.push(`Non-static import in ${file}`);
        continue;
      }
      if (!specifier.startsWith(".")) {
        if (["domain", "ports", "application", "api", "shared-domain"].includes(from)) {
          errors.push(`External import ${specifier} in ${file}`);
        }
        continue;
      }
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
      const candidates = [base, base + ".ts", base + ".tsx", base + ".js", base + ".mjs", base + "/index.ts"];
      const target = candidates.find((candidate) => Object.hasOwn(files, candidate));
      if (!target) {
        errors.push(`Unresolved import ${specifier} in ${file}`);
        continue;
      }
      targets.push(target);
      const context = file.split("/")[1];
      const targetContext = target.split("/")[1];
      if (from !== "composition" && targetContext !== "shared" && context !== targetContext && layer(target) !== "api")
        errors.push(`Private cross-context dependency ${file} -> ${target}`);
      const permitted =
        from === "design-system" || from === "shared-domain"
          ? layer(target) === from
          : allowed[from]?.includes(layer(target));
      if (from !== "composition" && !permitted) {
        errors.push(`Forbidden dependency ${file} -> ${target}`);
      }
    }
    edges.set(file, targets);
  }
  const done = new Set();
  const active = new Set();
  function visit(file) {
    if (active.has(file)) {
      errors.push(`Dependency cycle at ${file}`);
      return;
    }
    if (done.has(file)) return;
    active.add(file);
    for (const target of edges.get(file) ?? []) visit(target);
    active.delete(file);
    done.add(file);
  }
  for (const file of edges.keys()) visit(file);
  return errors;
}

export function readSourceTree() {
  return Object.fromEntries(
    sourceFiles("src").map((file) => [file.split(path.sep).join("/"), readFileSync(file, "utf8")]),
  );
}
