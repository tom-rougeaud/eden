// build.mjs — assemble les deux scripts (three.js et le canal en direct sont embarqués : aucun CDN).
// Utilisation : node build.mjs   (écrit js/scene.js et js/remote.js). Conçu par Tom Rougeaud ; code écrit avec Claude (Sonnet 5.5).
import { build } from 'esbuild';
await build({ entryPoints: { scene: 'src/scene.js', remote: 'src/remote.js' }, outdir: 'js', bundle: true, minify: true, format: 'iife', target: ['chrome90', 'safari15'], legalComments: 'none' });
