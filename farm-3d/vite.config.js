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

/**
 * 로컬 개발 서버(serve) 전용: 루트 GLB_DOWNLOAD 폴더의 .fbx/.glb/.gltf/텍스처를 서빙해
 * 3D 에셋 미리보기 페이지(preview.html)에서 운영 빌드(dist) 오염 없이 바로 볼 수 있게 한다.
 */
function localAssetPreviewPlugin() {
    const MODEL_EXTS = new Set(['.fbx', '.glb', '.gltf']);
    const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
    const MIME_TYPES = {
        '.fbx': 'application/octet-stream',
        '.glb': 'model/gltf-binary',
        '.gltf': 'model/gltf+json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.json': 'application/json; charset=utf-8'
    };

    const resolveAssetsRoot = (viteRoot) => {
        const candidates = [
            process.env.GLB_DOWNLOAD_DIR,
            path.resolve(viteRoot, '../GLB_DOWNLOAD'),
            'g:\\내 드라이브\\투자정리2\\game_farm\\GLB_DOWNLOAD'
        ].filter(Boolean);
        return candidates.find((dir) => fs.existsSync(dir)) || '';
    };

    const scanAssets = (rootDir) => {
        const models = [];
        const textures = [];
        if (!rootDir || !fs.existsSync(rootDir)) {
            return { models, textures };
        }

        const walk = (dir) => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const fullPath = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    walk(fullPath);
                } else if (entry.isFile()) {
                    const ext = path.extname(entry.name).toLowerCase();
                    const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
                    const encodedRel = relPath.split('/').map(encodeURIComponent).join('/');
                    const item = {
                        name: entry.name,
                        relPath,
                        ext,
                        sizeBytes: fs.statSync(fullPath).size,
                        url: `/__local-assets/files/${encodedRel}`
                    };
                    if (MODEL_EXTS.has(ext)) {
                        models.push(item);
                    } else if (IMAGE_EXTS.has(ext)) {
                        textures.push(item);
                    }
                }
            }
        };

        walk(rootDir);
        models.sort((a, b) => a.relPath.localeCompare(b.relPath));
        textures.sort((a, b) => a.relPath.localeCompare(b.relPath));
        return { models, textures };
    };

    return {
        name: 'dream-farm-local-asset-preview',
        apply: 'serve',
        configureServer(server) {
            server.middlewares.use('/__local-assets', (req, res, next) => {
                const reqPath = (req.url || '/').split('?')[0];
                const assetsRoot = resolveAssetsRoot(server.config.root);

                if (reqPath === '/list.json') {
                    const { models, textures } = scanAssets(assetsRoot);
                    res.setHeader('Content-Type', MIME_TYPES['.json']);
                    res.setHeader('Cache-Control', 'no-store');
                    res.end(JSON.stringify({ rootDir: assetsRoot, models, textures }));
                    return;
                }

                if (reqPath.startsWith('/files/')) {
                    if (!assetsRoot) {
                        res.statusCode = 404;
                        res.end('GLB_DOWNLOAD directory not found');
                        return;
                    }
                    const rawRel = reqPath.slice('/files/'.length);
                    let decodedRel;
                    try {
                        decodedRel = rawRel.split('/').map(decodeURIComponent).join(path.sep);
                    } catch {
                        res.statusCode = 400;
                        res.end('Invalid path');
                        return;
                    }

                    const absRoot = path.resolve(assetsRoot);
                    const absTarget = path.resolve(absRoot, decodedRel);
                    const relCheck = path.relative(absRoot, absTarget);
                    if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
                        res.statusCode = 403;
                        res.end('Forbidden');
                        return;
                    }
                    if (!fs.existsSync(absTarget) || !fs.statSync(absTarget).isFile()) {
                        res.statusCode = 404;
                        res.end('Not found');
                        return;
                    }

                    const ext = path.extname(absTarget).toLowerCase();
                    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
                    res.setHeader('Cache-Control', 'no-cache');
                    fs.createReadStream(absTarget).pipe(res);
                    return;
                }

                next();
            });
        }
    };
}

export default defineConfig({
    // GitHub Pages 등 서브 경로(./ 또는 /repo-name/) 정적 호스팅에서도 에셋 경로가 깨지지 않도록 상대 경로 기반 사용
    base: './',
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version)
    },
    plugins: [pwaServiceWorkerPlugin(), localAssetPreviewPlugin()]
});
