#!/usr/bin/env -S node --import tsx

import fs from "node:fs";
import path from "node:path";
import { buildOptionalPackCatalogFromSource } from "../src/expansion/resources/optional-pack-catalog.js";

const repoRoot = process.cwd();
const distRoot = path.resolve(repoRoot, "dist");
fs.mkdirSync(distRoot, { recursive: true });

const catalog = buildOptionalPackCatalogFromSource({
  extensionsRoot: path.resolve(repoRoot, "extensions"),
});

fs.writeFileSync(
  path.join(distRoot, "optional-pack-catalog.json"),
  `${JSON.stringify(catalog, null, 2)}\n`,
  "utf8",
);
