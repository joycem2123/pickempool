// Copies the scoring engine into supabase/functions/_shared/engine so Edge Functions (Deno)
// deploy with it. Run after changing packages/engine: npm run sync:engine
import { cpSync, rmSync, writeFileSync } from 'node:fs';
const dest = 'supabase/functions/_shared/engine';
rmSync(dest, { recursive: true, force: true });
cpSync('packages/engine/src', dest, { recursive: true });
writeFileSync(`${dest}/README.md`, 'Generated copy of packages/engine/src. Do not edit here: edit the package and run `npm run sync:engine`.\n');
console.log(`engine copied to ${dest}`);
