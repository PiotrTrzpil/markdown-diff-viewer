#!/usr/bin/env node
/**
 * Browser-entry purity & cycle check (replaces dependency-cruiser for `pnpm check`).
 * Walks the import graph from browser entry points and verifies:
 *  - no circular dependencies
 *  - no Node built-in modules
 *  - no CLI, git, UI, or HTML render adapters
 */

import { existsSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, relative, resolve } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const ENTRIES = ["src/index.ts", "src/api.ts", "src/layout.ts"].map((p) => resolve(ROOT, p));
const FORBIDDEN_ADAPTERS = /^src\/(cli|git|ui|render)(\/|$)/;

function getSpecifiers(filePath) {
  const source = readFileSync(filePath, "utf8");
  const info = ts.preProcessFile(source, true, true);
  return info.importedFiles.map((f) => f.fileName);
}

function resolveLocal(fromFile, specifier) {
  const base = resolve(dirname(fromFile), specifier);
  const candidates = base.endsWith(".js")
    ? [base.slice(0, -3) + ".ts", base]
    : [base + ".ts", base + "/index.ts", base];
  return candidates.find((p) => existsSync(p)) ?? null;
}

const errors = [];
const visited = new Set();
const stack = [];
const inStack = new Set();
let edgeCount = 0;

function visit(filePath) {
  const rel = relative(ROOT, filePath).replaceAll("\\", "/");
  if (inStack.has(filePath)) {
    const cycleStart = stack.indexOf(filePath);
    const cycle = [...stack.slice(cycleStart), filePath]
      .map((p) => relative(ROOT, p).replaceAll("\\", "/"))
      .join(" -> ");
    errors.push(`[no-circular] ${cycle}`);
    return;
  }
  if (visited.has(filePath)) return;

  visited.add(filePath);
  stack.push(filePath);
  inStack.add(filePath);

  for (const spec of getSpecifiers(filePath)) {
    edgeCount++;
    if (isBuiltin(spec)) {
      errors.push(`[browser-entry-no-node-core] ${rel} -> ${spec}`);
      continue;
    }
    if (!spec.startsWith(".")) continue;

    const target = resolveLocal(filePath, spec);
    if (!target) continue;

    const targetRel = relative(ROOT, target).replaceAll("\\", "/");
    if (FORBIDDEN_ADAPTERS.test(targetRel)) {
      errors.push(`[browser-entry-no-adapters] ${rel} -> ${targetRel}`);
      continue;
    }
    visit(target);
  }

  stack.pop();
  inStack.delete(filePath);
}

for (const entry of ENTRIES) {
  visit(entry);
}

if (errors.length > 0) {
  for (const err of errors) console.error(`✖ ${err}`);
  process.exit(1);
}

console.log(`✔ browser entry clean (${visited.size} modules, ${edgeCount} imports checked)`);
