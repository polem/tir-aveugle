// Run by the build: a track the game cannot read would leave every level without sound.
import { Glob } from 'bun';
import { readScore } from './src/audio/score';

for await (const path of new Glob('public/tracks/*.mid').scan()) {
  try { readScore(await Bun.file(path).bytes()); } catch (error) { throw new Error(path, { cause: error }); }
}
