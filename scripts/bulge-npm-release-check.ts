#!/usr/bin/env -S node --import tsx

import { pathToFileURL } from "node:url";
import * as releaseCheck from "./openclaw-npm-release-check.ts";

export const {
  collectReleasePackageMetadataErrors,
  collectReleaseTagErrors,
  main,
  parseReleaseTagVersion,
  parseReleaseVersion,
  utcCalendarDayDistance,
} = releaseCheck;

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main());
}
