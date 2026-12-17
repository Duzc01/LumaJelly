import {
  optionsFromEnv,
  tuneAppBuildGradle,
  tuneGradleProperties,
  tuneRootBuildGradle,
} from "./tune-android-dev-build";

const SAMPLE_ROOT_GRADLE = `buildscript {
  dependencies {
        classpath("io.sentry:sentry-android-gradle-plugin:6.26.0")
        classpath 'com.google.gms:google-services:4.4.4'
    classpath('com.android.tools.build:gradle')
  }
}
`;

const SAMPLE_APP_GRADLE = `apply plugin: "io.sentry.android.gradle"
apply plugin: "com.android.application"
apply plugin: "com.facebook.react"

react {
    bundleCommand = "export:embed"
    // hermesFlags = ["-O", "-output-source-map"]
    autolinkLibrariesWithApp()
}

apply from: new File(["node", "--print", "require('path').dirname(require.resolve('@sentry/react-native/package.json'))"].execute(null, rootDir).text.trim(), "sentry.gradle.kts")
project.ext.shouldSentryAutoUploadGeneral = { -> return false }

android {
    namespace 'com.fredrikburmester.streamyfin'
}

  sentry {
      autoUploadProguardMapping = shouldSentryAutoUpload()
      tracingInstrumentation {
          enabled = false
      }
      autoInstallation {
          enabled = false
      }
  }
`;

const SAMPLE_GRADLE_PROPS = `org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m
android.enablePngCrunchInReleaseBuilds=true
android.enableMinifyInReleaseBuilds=true
android.enableShrinkResourcesInReleaseBuilds=true`;

describe("tune-android-dev-build", () => {
  it("strips Sentry AGP classpath from root build.gradle when disableSentry is true", () => {
    const out = tuneRootBuildGradle(SAMPLE_ROOT_GRADLE, {
      disableSentry: true,
    });
    expect(out).not.toContain("sentry-android-gradle-plugin");
    expect(out).toContain("com.google.gms:google-services");
    expect(out).toContain("com.android.tools.build:gradle");
  });

  it("keeps root build.gradle unchanged when disableSentry is false", () => {
    expect(
      tuneRootBuildGradle(SAMPLE_ROOT_GRADLE, { disableSentry: false }),
    ).toBe(SAMPLE_ROOT_GRADLE);
  });

  it("strips Sentry plugins/blocks and drops -output-source-map from hermesFlags", () => {
    const out = tuneAppBuildGradle(SAMPLE_APP_GRADLE, {
      disableSentry: true,
      skipHermesSourceMap: true,
    });
    expect(out).not.toContain("io.sentry.android.gradle");
    expect(out).not.toContain("sentry.gradle.kts");
    expect(out).not.toContain("shouldSentryAutoUploadGeneral");
    expect(out).not.toContain("autoUploadProguardMapping");
    expect(out).toContain('hermesFlags = ["-O"]');
    expect(out).not.toContain("-output-source-map");
    expect(out).toContain('apply plugin: "com.android.application"');
    expect(out).toContain("namespace 'com.fredrikburmester.streamyfin'");
  });

  it("updates gradle.properties cleanly with trailing newline when minify is disabled", () => {
    const out = tuneGradleProperties(SAMPLE_GRADLE_PROPS, {
      enableMinify: false,
    });
    expect(out.endsWith("\n")).toBe(true);
    expect(out).toContain("org.gradle.caching=true");
    expect(out).toContain("org.gradle.vfs.watch=false");
    expect(out).toContain("kotlin.caching.enabled=true");
    expect(out).toContain("android.enableMinifyInReleaseBuilds=false");
    expect(out).toContain("android.enableShrinkResourcesInReleaseBuilds=false");
    expect(out).toContain("android.enablePngCrunchInReleaseBuilds=false");
    expect(out).toContain("android.enableResourceOptimizations=false");
  });

  it("preserves minify flags when enableMinify is true", () => {
    const out = tuneGradleProperties(SAMPLE_GRADLE_PROPS, {
      enableMinify: true,
    });
    expect(out).toContain("android.enableMinifyInReleaseBuilds=true");
    expect(out).toContain("android.enableShrinkResourcesInReleaseBuilds=true");
    expect(out).toContain("android.enablePngCrunchInReleaseBuilds=true");
  });

  it("derives safe defaults from environment variables", () => {
    expect(optionsFromEnv({})).toEqual({
      enableMinify: false,
      disableSentry: true,
      skipHermesSourceMap: true,
    });
    expect(
      optionsFromEnv({ ENABLE_MINIFY: "true", SENTRY_AUTH_TOKEN: "tok" }),
    ).toEqual({
      enableMinify: true,
      disableSentry: false,
      skipHermesSourceMap: false,
    });
  });
});
