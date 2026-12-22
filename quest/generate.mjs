// Writes the Android project of the Quest app to quest/build: a shell that opens the game's site straight in VR.
import { readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import core from '@meta-quest/bubblewrap-core';

const at = path => fileURLToPath(new URL(path, import.meta.url)), out = at('build');
// The icons and the web manifest come from this checkout, so the app can be built before the site that serves them is deployed.
core.fetchUtils.fetch = async url => {
  const name = basename(new URL(url).pathname), body = await readFile(at(`../public/${name}`));
  return { status: 200, headers: { get: () => name.endsWith('.png') ? 'image/png' : 'application/manifest+json' }, text: async () => body.toString(), arrayBuffer: async () => body, buffer: async () => body };
};
await new core.TwaGenerator().createTwaProject(out, await core.TwaManifest.fromFile(at('twa-manifest.json')), new core.ConsoleLog('quest'));

// Bubblewrap 1.24.1 generates less than Meta's store asks of an immersive app. A pattern that no longer matches fails the build.
function patch(file, ...changes) {
  let text = readFileSync(`${out}/${file}`, 'utf8');
  for (const [from, to] of changes) {
    if (!from.test(text)) throw new Error(`${file}: ${from} not found`);
    text = text.replace(from, to);
  }
  writeFileSync(`${out}/${file}`, text);
}
patch('build.gradle', [/jcenter\(\)/g, 'mavenCentral()']);
patch('app/build.gradle', [/compileSdkVersion 32/, 'compileSdkVersion 34'], [/targetSdkVersion 32/, 'targetSdkVersion 34']);
patch('app/src/main/AndroidManifest.xml',
  [/<manifest /, '<manifest android:installLocation="auto" '],
  [/(vr\.headtracking"\s+android:required=)"false"/, '$1"true"'],
  [/<uses-permission android:name="com\.oculus\.permission\.HAND_TRACKING" \/>/, ''],
  [/<uses-feature\s+android:name="oculus\.software\.handtracking"\s+android:required="false" \/>/, ''],
  [/<activity android:name="LauncherActivity"/, '<meta-data android:name="com.oculus.supportedDevices" android:value="quest2|questpro|quest3|quest3s" />\n\n        $&\n            android:excludeFromRecents="true"'],
);
