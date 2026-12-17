/**
 * Points the generated android/app/build.gradle release build type at the
 * LumaJelly keystore, read from environment variables so the keystore and its
 * passwords never reach the repository:
 *
 *   ANDROID_KEYSTORE_FILE, ANDROID_KEYSTORE_PASSWORD,
 *   ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
 *
 * Run after `bun run prebuild`, which regenerates the ignored android/
 * directory. Without those variables the workflow skips this script and the
 * Expo template keeps signing release with its standard debug keystore.
 */

import { readFileSync, writeFileSync } from "node:fs";

const REQUIRED_ENV = [
  "ANDROID_KEYSTORE_FILE",
  "ANDROID_KEYSTORE_PASSWORD",
  "ANDROID_KEY_ALIAS",
  "ANDROID_KEY_PASSWORD",
] as const;

const RELEASE_SIGNING_CONFIG = [
  "        release {",
  '            storeFile file(System.getenv("ANDROID_KEYSTORE_FILE"))',
  '            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")',
  '            keyAlias System.getenv("ANDROID_KEY_ALIAS")',
  '            keyPassword System.getenv("ANDROID_KEY_PASSWORD")',
  "        }",
];

export function addReleaseSigning(gradle: string): string {
  const lines = gradle.split("\n");

  const signingStart = lines.findIndex(
    (line) => line.trim() === "signingConfigs {",
  );
  if (signingStart === -1) {
    throw new Error("android/app/build.gradle has no signingConfigs block");
  }
  lines.splice(signingStart + 1, 0, ...RELEASE_SIGNING_CONFIG);

  const buildTypesStart = lines.findIndex(
    (line, index) => index > signingStart && line.trim() === "buildTypes {",
  );
  if (buildTypesStart === -1) {
    throw new Error("android/app/build.gradle has no buildTypes block");
  }

  let inRelease = false;
  let replaced = false;
  for (let index = buildTypesStart + 1; index < lines.length; index++) {
    const line = lines[index].trim();
    if (line === "release {") {
      inRelease = true;
      continue;
    }
    if (inRelease && line === "signingConfig signingConfigs.debug") {
      lines[index] = lines[index].replace(
        "signingConfigs.debug",
        "signingConfigs.release",
      );
      replaced = true;
      break;
    }
  }
  if (!replaced) {
    throw new Error(
      "android/app/build.gradle release build type does not use signingConfigs.debug",
    );
  }

  return lines.join("\n");
}

const main = () => {
  for (const name of REQUIRED_ENV) {
    if (!process.env[name]) {
      throw new Error(`Missing ${name}; cannot configure release signing`);
    }
  }
  const path = "android/app/build.gradle";
  writeFileSync(path, addReleaseSigning(readFileSync(path, "utf8")), "utf8");
  console.log(`Configured release signing in ${path}`);
};

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
