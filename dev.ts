import { $ } from 'bun';
import index from './index.html';

await $`bun run faust`;

// Bun bundles the page on the fly; the textures the game fetches by URL come from public/, as in the build.
Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  development: true,
  routes: { '/': index },
  async fetch(req) {
    const file = Bun.file(`public${new URL(req.url).pathname}`);
    return await file.exists() ? new Response(file) : new Response('Not found', { status: 404 });
  },
});
