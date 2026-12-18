/**
 * Tunes the generated Android Gradle files for fast personal-fork CI dev
 * snapshot builds (`build-apk-on-push.yml`), leaving `app.json`, `build-apps.yml`,
 * and official release builds completely untouched.
 *
 * Run after `expo prebuild --platform android`, which regenerates the gitignored
 * `android/` directory.
 */

import { readFileSync, writeFileSync } from "node:fs";

export interface TuneOptions {
  enableMinify: boolean;
  disableSentry: boolean;
  skipHermesSourceMap: boolean;
}

const setGradleProperty = (
  lines: string[],
  key: string,
  value: string,
): void => {
  const prefix = `${key}=`;
  const idx = lines.findIndex((line) => line.startsWith(prefix));
  const entry = `${key}=${value}`;
  if (idx >= 0) {
    lines[idx] = entry;
  } else {
    lines.push(entry);
  }
};

export const tuneGradleProperties = (
  contents: string,
  options: Pick<TuneOptions, "enableMinify">,
): string => {
  const lines = contents.replace(/\r\n/g, "\n").split("\n");
  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  setGradleProperty(lines, "org.gradle.caching", "true");
  setGradleProperty(lines, "org.gradle.parallel", "true");
  setGradleProperty(lines, "org.gradle.workers.max", "4");
  setGradleProperty(lines, "org.gradle.vfs.watch", "false");
  setGradleProperty(
    lines,
    "org.gradle.jvmargs",
    "-Xmx6144m -XX:MaxMetaspaceSize=1536m -XX:+UseParallelGC",
  );
  setGradleProperty(lines, "kotlin.caching.enabled", "true");
  setGradleProperty(
    lines,
    "kotlin.daemon.jvmargs",
    "-Xmx3072m -XX:+UseParallelGC",
  );

  if (!options.enableMinify) {
    setGradleProperty(lines, "android.enableMinifyInReleaseBuilds", "false");
    setGradleProperty(
      lines,
      "android.enableShrinkResourcesInReleaseBuilds",
      "false",
    );
    setGradleProperty(lines, "android.enablePngCrunchInReleaseBuilds", "false");
    setGradleProperty(lines, "android.enableResourceOptimizations", "false");
  }

  return `${lines.join("\n")}\n`;
};

const stripBalancedBlock = (
  contents: string,
  headerPattern: RegExp,
): string => {
  const match = headerPattern.exec(contents);
  if (!match || match.index === undefined) return contents;

  const openBraceIdx = contents.indexOf("{", match.index);
  if (openBraceIdx === -1) return contents;

  let depth = 0;
  let endIdx = -1;
  for (let i = openBraceIdx; i < contents.length; i++) {
    const ch = contents[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        endIdx = i + 1;
        break;
      }
    }
  }
  if (endIdx === -1) return contents;

  const before = contents.slice(0, match.index).replace(/\n+$/, "\n");
  const after = contents.slice(endIdx).replace(/^\n+/, "\n");
  return `${before}${after}`;
};

export const tuneRootBuildGradle = (
  contents: string,
  options: Pick<TuneOptions, "disableSentry">,
): string => {
  if (!options.disableSentry) return contents;
  return contents.replace(
    /^[ \t]*classpath\(["']io\.sentry:sentry-android-gradle-plugin:[^"']+["']\)\r?\n?/gm,
    "",
  );
};

export const tuneAppBuildGradle = (
  contents: string,
  options: Pick<TuneOptions, "disableSentry" | "skipHermesSourceMap">,
): string => {
  let result = contents;

  if (options.disableSentry) {
    result = result.replace(
      /^[ \t]*apply plugin:\s*["']io\.sentry\.android\.gradle["']\r?\n?/gm,
      "",
    );
    result = result.replace(
      /^[ \t]*apply from:.*sentry\.gradle(?:\.kts)?["']\)\r?\n?/gm,
      "",
    );
    result = result.replace(
      /^[ \t]*project\.ext\.shouldSentryAutoUploadGeneral\s*=.*\r?\n?/gm,
      "",
    );
    result = stripBalancedBlock(result, /^[ \t]*sentry\s*\{/m);
  }

  if (options.skipHermesSourceMap) {
    const activeHermesFlags = /^[ \t]*hermesFlags\s*=.*$/m;
    const commentedHermesFlags =
      /^[ \t]*\/\/[ \t]*hermesFlags\s*=\s*\[[^\]]*\]$/m;

    if (activeHermesFlags.test(result)) {
      result = result.replace(activeHermesFlags, '    hermesFlags = ["-O"]');
    } else if (commentedHermesFlags.test(result)) {
      result = result.replace(commentedHermesFlags, '    hermesFlags = ["-O"]');
    } else {
      result = result.replace(
        /^([ \t]*react\s*\{\r?\n)/m,
        '$1    hermesFlags = ["-O"]\n',
      );
    }
  }

  return result;
};

export const optionsFromEnv = (
  env: Record<string, string | undefined> = process.env,
): TuneOptions => {
  const enableMinify = env.ENABLE_MINIFY !== "false";
  const hasSentryToken = Boolean(env.SENTRY_AUTH_TOKEN?.trim());
  const disableSentry = !hasSentryToken && env.KEEP_SENTRY_GRADLE !== "true";
  const skipHermesSourceMap =
    !hasSentryToken && env.KEEP_HERMES_SOURCEMAP !== "true";
  return {
    enableMinify,
    disableSentry,
    skipHermesSourceMap,
  };
};

const main = () => {
  const options = optionsFromEnv();
  const rootGradlePath = "android/build.gradle";
  const appGradlePath = "android/app/build.gradle";
  const propsPath = "android/gradle.properties";

  writeFileSync(
    rootGradlePath,
    tuneRootBuildGradle(readFileSync(rootGradlePath, "utf8"), options),
    "utf8",
  );
  writeFileSync(
    appGradlePath,
    tuneAppBuildGradle(readFileSync(appGradlePath, "utf8"), options),
    "utf8",
  );
  writeFileSync(
    propsPath,
    tuneGradleProperties(readFileSync(propsPath, "utf8"), options),
    "utf8",
  );

  console.log(
    `Tuned Android dev build (minify=${options.enableMinify}, disableSentry=${options.disableSentry}, skipHermesSourceMap=${options.skipHermesSourceMap})`,
  );
};

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
