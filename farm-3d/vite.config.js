import { defineConfig } from 'vite';

export default defineConfig({
    // GitHub Pages 등 서브 경로(./ 또는 /repo-name/) 정적 호스팅에서도 에셋 경로가 깨지지 않도록 상대 경로 기반 사용
    base: './'
});
