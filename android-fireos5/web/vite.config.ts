import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { Declaration } from 'postcss';
import { defineConfig, loadEnv, mergeConfig, type Plugin } from 'vite';
import { createAlifViteConfig } from '../../vite.config.ts';

// Use the PostCSS version declared by Vite, including when npm installs it under Vite.
const requireFromVite = createRequire(import.meta.resolve('vite'));
const postcss: typeof import('postcss') = requireFromVite('postcss');

function fireOsStyles(): Plugin {
  return {
    name: 'alif-fireos5-styles',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        for (const asset of Object.values(bundle)) {
          if (asset.type !== 'asset' || !asset.fileName.endsWith('.css')) continue;
          const css = postcss.parse(asset.source.toString());

          // Tailwind emits these defaults as a guarded fallback for engines without @property.
          css.walkAtRules('layer', (layer) => {
            if (layer.params === 'properties') {
              layer.walkAtRules('supports', (rule) => { if (rule.nodes) rule.replaceWith(...rule.nodes); });
            }
            if (layer.nodes) layer.replaceWith(...layer.nodes);
            else layer.remove();
          });

          css.walkDecls(/^overflow(?:-[xy])?$/, (declaration) => {
            if (declaration.value === 'clip') declaration.cloneBefore({ value: 'hidden' });
          });
          css.walkDecls(/^(?:min-|max-)?(?:height|width)$/, (declaration) => {
            const fallback = declaration.value.replace(/\b(\d+)dv([hw])\b/g, '$1v$2');
            if (fallback !== declaration.value) declaration.cloneBefore({ value: fallback });
          });
          css.walkDecls('translate', (declaration) => {
            if (declaration.value === 'var(--tw-translate-x) var(--tw-translate-y)') {
              declaration.cloneBefore({ prop: 'transform', value: 'translate(var(--tw-translate-x,0px),var(--tw-translate-y,0px))' });
            }
          });
          css.walkDecls('scale', (declaration) => {
            let scale = declaration.value;
            if (scale === 'var(--tw-scale-x) var(--tw-scale-y)') {
              const axisScale = declaration.parent?.nodes?.find((node): node is Declaration => node.type === 'decl' && node.prop === '--tw-scale-x');
              if (!axisScale?.value.endsWith('%')) return;
              scale = String(Number.parseFloat(axisScale.value) / 100);
            }
            if (/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(scale)) {
              declaration.cloneBefore({ prop: 'transform', value: `scale(${scale})` });
            }
          });
          asset.source = css.toString();
        }
      },
    },
  };
}

const envDir = fileURLToPath(new URL('../', import.meta.url));

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, envDir);
  if (env.VITE_FIREBASE_APPCHECK_DEBUG?.trim().toLowerCase() === 'true') {
    throw new Error('Le profil Fire OS 5 exige un fournisseur App Check de production.');
  }

  return mergeConfig(createAlifViteConfig({pwa: false}), {
    envDir,
    build: {
      target: 'chrome84',
      cssTarget: 'chrome84',
      outDir: fileURLToPath(new URL('../build/web/alif/', import.meta.url)),
      emptyOutDir: true,
    },
    plugins: [{
      name: 'alif-fireos5-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html: string) {
          const localHtml = html.replace(
            /<link\b[^>]*\bhref="https:\/\/fonts\.(?:googleapis|gstatic)\.com(?:\/[^"]*)?"[^>]*>/g,
            '',
          );
          return {
            html: localHtml,
            tags: [{
              tag: 'script',
              attrs: {type: 'module', src: '/android-fireos5/web/bootstrap.js'},
              injectTo: 'head-prepend',
            }],
          };
        },
      },
    }, fireOsStyles()],
  });
});
