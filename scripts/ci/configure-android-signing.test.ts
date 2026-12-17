import { addReleaseSigning } from "./configure-android-signing";

const TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled true
        }
    }
}
`;

describe("addReleaseSigning", () => {
  test("adds an env-backed release signingConfig and uses it for release", () => {
    const patched = addReleaseSigning(TEMPLATE);

    expect(patched).toContain(
      'storeFile file(System.getenv("ANDROID_KEYSTORE_FILE"))',
    );
    expect(patched).toContain('keyAlias System.getenv("ANDROID_KEY_ALIAS")');
    expect(patched).toMatch(
      /release \{[\s\S]*signingConfig signingConfigs\.release/,
    );
    // The debug build type keeps the debug keystore.
    expect(patched).toMatch(
      /debug \{[\s\S]*signingConfig signingConfigs\.debug/,
    );
    expect(
      patched.match(/signingConfig signingConfigs\.release/g),
    ).toHaveLength(1);
  });

  test("fails when the generated gradle layout changes", () => {
    expect(() => addReleaseSigning("android {}")).toThrow(/signingConfigs/);
  });
});
