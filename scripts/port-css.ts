/** One-time port of the locked V5 stylesheet: absolute asset URLs and logical properties for RTL. */
import { readFileSync, writeFileSync } from 'node:fs';

let css = readFileSync('design-reference/styles.css', 'utf8');
function swap(from: string, to: string) {
  if (!css.includes(from)) throw new Error(`not found: ${from}`);
  css = css.replaceAll(from, to);
}

swap("url('assets/", "url('/assets/");
swap('.brand-accent{color:var(--lime);margin-left:4px}', '.brand-accent{color:var(--lime);margin-inline-start:4px}');
swap('gap:12px;text-align:left;border-radius:10px', 'gap:12px;text-align:start;border-radius:10px');
swap('.nav-link i{position:absolute;right:12px', '.nav-link i{position:absolute;inset-inline-end:12px');
swap('white-space:nowrap;text-align:left}th', 'white-space:nowrap;text-align:start}th');
swap('th:first-child{border-radius:8px 0 0 8px}', 'th:first-child{border-start-start-radius:8px;border-end-start-radius:8px}');
swap('th:last-child{border-radius:0 8px 8px 0}', 'th:last-child{border-start-end-radius:8px;border-end-end-radius:8px}');
swap('padding:4px 8px;margin-left:4px}', 'padding:4px 8px;margin-inline-start:4px}');
swap('.profile-banner .status{margin-left:auto}', '.profile-banner .status{margin-inline-start:auto}');
swap('.category{position:absolute;top:12px;left:12px', '.category{position:absolute;top:12px;inset-inline-start:12px');
swap('.category{font-size:10px;top:8px;left:8px}', '.category{font-size:10px;top:8px;inset-inline-start:8px}');
swap('margin-top:5px;text-align:left}', 'margin-top:5px;text-align:start}');
swap('.workout-row>svg{margin-right:5px', '.workout-row>svg{margin-inline-end:5px');
swap('.toast{position:fixed;z-index:120;bottom:22px;right:22px', '.toast{position:fixed;z-index:120;bottom:22px;inset-inline-end:22px');
swap('.login-tools{position:absolute;right:0', '.login-tools{position:absolute;inset-inline-end:0');
// approved correction: only the text block gets a maximum width, never the image or line layers
swap('.member-hero>div{max-width:66%}', '.member-hero>.member-hero-content{max-width:66%}');
swap('.member-hero>div{max-width:73%}', '.member-hero>.member-hero-content{max-width:73%}');

// the runtime uses individual machine images from storage, not the sprite sheet
css = css.replace(/\.sprite[^{}]*\{[^{}]*\}/g, '');

writeFileSync(
  'src/styles/v5.css',
  '/* Ported from design-reference/styles.css by scripts/port-css.ts. Additions live in app.css. */\n' + css,
);
