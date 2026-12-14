import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

/**
 * 프로덕션 빌드 시 dist/ 산출물 전체를 스캔해 sw.js 프리캐시 목록과 버전 해시를 주입한다.
 */
function pwaServiceWorkerPlugin() {
    let resolvedOutDir = 'dist';
    let resolvedRoot = process.cwd();

    const walkFiles = (dir, baseDir) => {
        const results = [];
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                results.push(...walkFiles(fullPath, baseDir));
            } else if (entry.isFile()) {
                const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
                if (rel !== 'sw.js') {
                    results.push(rel);
                }
            }
        }
        return results;
    };

    return {
        name: 'dream-farm-pwa-sw',
        apply: 'build',
        configResolved(config) {
            resolvedRoot = config.root;
            resolvedOutDir = config.build.outDir;
        },
        closeBundle() {
            const outDir = path.resolve(resolvedRoot, resolvedOutDir);
            const swPath = path.join(outDir, 'sw.js');
            if (!fs.existsSync(swPath)) return;

            const files = walkFiles(outDir, outDir).sort();
            const hash = crypto.createHash('sha256');
            for (const rel of files) {
                hash.update(rel);
                hash.update(fs.readFileSync(path.join(outDir, rel)));
            }
            const buildHash = hash.digest('hex').slice(0, 10);
            const precacheUrls = ['./', ...files.map((rel) => `./${rel}`)];

            let swSource = fs.readFileSync(swPath, 'utf8');
            swSource = swSource.replace('__DREAM_FARM_CACHE_NAME__', `dream-farm-${buildHash}`);
            swSource = swSource.replace(
                /\/\*__PRECACHE_ASSETS__\*\/\s*\[[\s\S]*?\];/,
                `/*__PRECACHE_ASSETS__*/ ${JSON.stringify(precacheUrls, null, 4)};`
            );
            fs.writeFileSync(swPath, swSource, 'utf8');
        }
    };
}

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
    // GitHub Pages 등 서브 경로(./ 또는 /repo-name/) 정적 호스팅에서도 에셋 경로가 깨지지 않도록 상대 경로 기반 사용
    base: './',
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version)
    },
    plugins: [pwaServiceWorkerPlugin()]
});
