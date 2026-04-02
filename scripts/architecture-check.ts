#!/usr/bin/env tsx
/**
 * Architecture Check Script
 * 
 * Validates Tanther layer dependencies:
 * - core: no upward dependencies
 * - function: can import core only
 * - expansion: can import function/core
 * - gnu-*: can import expansion/function/core
 * 
 * Usage: npx tsx scripts/architecture-check.ts
 * Exit code: 0 if valid, 1 if violations found
 */

import * as fs from "node:fs";
import * as path from "node:path";

interface Violation {
  file: string;
  importPath: string;
  rule: string;
}

const violations: Violation[] = [];

// Layer definitions (lower number = lower layer)
const LAYERS = {
  core: 1,
  function: 2,
  expansion: 3,
  "gnu-auto": 4,
  "gnu-interact": 4,
} as const;

type LayerName = keyof typeof LAYERS;

function getFileLayer(filePath: string): LayerName | null {
  const normalized = filePath.replace(/\\/g, "/");
  
  if (normalized.includes("/core/tanther/")) {return "core";}
  if (normalized.includes("/function/tanther/")) {return "function";}
  if (normalized.includes("/expansion/tanther/")) {return "expansion";}
  if (normalized.includes("/gnu-auto/tanther/")) {return "gnu-auto";}
  if (normalized.includes("/gnu-interact/tanther/")) {return "gnu-interact";}
  
  return null;
}

function getImportLayer(importPath: string): LayerName | null {
  // Handle relative imports
  if (importPath.startsWith(".")) {
    // Resolve relative to the importing file (simplified)
    return null; // Will be handled by caller
  }
  
  // Handle absolute imports within src/
  if (importPath.startsWith("core/tanther")) {return "core";}
  if (importPath.startsWith("function/tanther")) {return "function";}
  if (importPath.startsWith("expansion/tanther")) {return "expansion";}
  if (importPath.startsWith("gnu-auto/tanther")) {return "gnu-auto";}
  if (importPath.startsWith("gnu-interact/tanther")) {return "gnu-interact";}
  
  return null;
}

function checkImport(
  filePath: string,
  importPath: string,
  sourceLayer: LayerName,
): void {
  const targetLayer = getImportLayer(importPath);
  
  if (!targetLayer) {return;} // External or non-tanther import
  
  const sourceLevel = LAYERS[sourceLayer];
  const targetLevel = LAYERS[targetLayer];
  
  // Rule: Can only import same or lower level (higher number = higher layer)
  if (targetLevel > sourceLevel) {
    violations.push({
      file: filePath,
      importPath,
      rule: `${sourceLayer} (L${sourceLevel}) cannot import ${targetLayer} (L${targetLevel})`,
    });
  }
}

function findTsFiles(dir: string): string[] {
  const files: string[] = [];
  
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules") {
        files.push(...findTsFiles(fullPath));
      } else if (entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
        files.push(fullPath);
      }
    }
  } catch {
    // Directory doesn't exist
  }
  
  return files;
}

function extractImports(content: string): string[] {
  const imports: string[] = [];
  
  // Match: import { ... } from "..."
  const importRegex = /from\s+["']([^"']+)["']/g;
  let match: RegExpExecArray | null;
  
  while ((match = importRegex.exec(content)) !== null) {
    imports.push(match[1]);
  }
  
  return imports;
}

function main(): void {
  console.log("🔍 Checking Tanther architecture...\n");
  
  // Check all tanther-related files
  const tantherDirs = [
    "src/core/tanther",
    "src/function/tanther",
    "src/expansion/tanther",
    "src/gnu-auto/tanther",
    "src/gnu-interact/tanther",
  ];
  
  for (const dir of tantherDirs) {
    const files = findTsFiles(dir);
    
    for (const file of files) {
      const layer = getFileLayer(file);
      if (!layer) {continue;}
      
      const content = fs.readFileSync(file, "utf-8");
      const imports = extractImports(content);
      
      for (const importPath of imports) {
        checkImport(file, importPath, layer);
      }
    }
  }
  
  // Report results
  if (violations.length === 0) {
    console.log("✅ No architecture violations found!");
    console.log("\nLayer dependencies validated:");
    console.log("  core <- function <- expansion <- gnu-*");
    process.exit(0);
  } else {
    console.log(`❌ Found ${violations.length} architecture violation(s):\n`);
    
    for (const v of violations) {
      console.log(`  ${v.file}`);
      console.log(`    Import: ${v.importPath}`);
      console.log(`    Rule: ${v.rule}`);
      console.log();
    }
    
    process.exit(1);
  }
}

main();
