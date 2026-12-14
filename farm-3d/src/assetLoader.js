import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

const BASE_URL = import.meta.env.BASE_URL || '/';

// public/models/ 하위 에셋 경로 상수 (Vite base 설정 및 GitHub Pages 서브 경로 호환)
export const MODEL_PATHS = {
    cabin: `${BASE_URL}models/cabin.glb`,
    cabinByTier: {
        1: `${BASE_URL}models/cabin_lv1.glb`,
        2: `${BASE_URL}models/cabin_lv2.glb`,
        3: `${BASE_URL}models/cabin_lv3.glb`
    },
    cropTomato: `${BASE_URL}models/crop_tomato.glb`,
    cropLettuce: `${BASE_URL}models/crop_lettuce.glb`,
    cropSweetPotato: `${BASE_URL}models/crop_sweetpotato.glb`,
    fence: `${BASE_URL}models/fence.glb`,
    cat: `${BASE_URL}models/cat.glb`
};

// Draco 디코더 및 GLTF 로더 단일 인스턴스 구성
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath(`${BASE_URL}draco/`);

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

// 동일 URL 재요청 및 중복 파싱 방지를 위한 템플릿 캐시
const templateCache = new Map();

/**
 * 필요 시 외부에서 Draco 디코더 경로를 변경합니다.
 * @param {string} path 디코더 파일 디렉터리 경로
 */
export function configureDracoDecoderPath(path) {
    if (typeof path === 'string' && path.length > 0) {
        dracoLoader.setDecoderPath(path);
    }
}

/**
 * 아기자기한 로우폴리 감성을 위한 공통 플랫 쉐이딩 재질 생성 헬퍼
 * @param {number} color 16진수 색상값
 * @param {object} opts 추가 재질 옵션
 * @returns {THREE.MeshStandardMaterial}
 */
export function createLowPolyMaterial(color, opts = {}) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness: opts.roughness !== undefined ? opts.roughness : 0.82,
        metalness: opts.metalness !== undefined ? opts.metalness : 0.05,
        flatShading: opts.flatShading !== undefined ? opts.flatShading : true,
        emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
        emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
        transparent: opts.transparent || false,
        opacity: opts.opacity !== undefined ? opts.opacity : 1.0
    });
}

/**
 * 단일 Mesh 또는 GLB Group 전체 계층에 그림자 송수신 옵션을 일괄 적용합니다.
 * @param {THREE.Object3D} object 대상 3D 객체
 * @param {boolean} cast 그림자 생성 여부
 * @param {boolean} receive 그림자 수신 여부
 * @returns {THREE.Object3D}
 */
export function enableShadows(object, cast = true, receive = true) {
    if (!object) return object;
    object.traverse((child) => {
        if (child.isMesh) {
            child.castShadow = cast;
            child.receiveShadow = receive;
        }
    });
    return object;
}

/**
 * 로드된 .glb 모델의 크기가 제각각이더라도 목표 크기(Bounding Box 기준)에 맞춰
 * 자동 스케일링하고 바닥면(y = 0)에 정렬한 래퍼 Group을 반환합니다.
 * 외부에서 래퍼의 scale/position을 변경해도 내부 정규화 오프셋이 유지됩니다.
 *
 * @param {THREE.Object3D} model 원본 모델
 * @param {number|{width?:number, height?:number, depth?:number, maxSize?:number}} targetSize 목표 크기
 * @param {object} options 정규화 옵션
 * @returns {THREE.Group}
 */
export function normalizeModelToGround(model, targetSize, options = {}) {
    const {
        fitMode = 'contain',
        centerXZ = true,
        alignBottom = true,
        rotationY = 0,
        castShadow = true,
        receiveShadow = true
    } = options;

    const wrapper = new THREE.Group();
    wrapper.add(model);

    if (rotationY !== 0) {
        model.rotation.y += rotationY;
    }

    wrapper.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    if (box.isEmpty()) {
        enableShadows(wrapper, castShadow, receiveShadow);
        wrapper.userData.normalizedSize = new THREE.Vector3(0, 0, 0);
        wrapper.userData.isGlbAsset = true;
        return wrapper;
    }

    const size = new THREE.Vector3();
    box.getSize(size);

    const safeX = size.x > 1e-6 ? size.x : 1;
    const safeY = size.y > 1e-6 ? size.y : 1;
    const safeZ = size.z > 1e-6 ? size.z : 1;

    if (typeof targetSize === 'number' && targetSize > 0) {
        const maxDim = Math.max(size.x, size.y, size.z);
        if (maxDim > 1e-6) {
            model.scale.multiplyScalar(targetSize / maxDim);
        }
    } else if (targetSize && typeof targetSize === 'object') {
        if (fitMode === 'height' && targetSize.height > 0 && size.y > 1e-6) {
            model.scale.multiplyScalar(targetSize.height / size.y);
        } else if (fitMode === 'stretch') {
            const sx = targetSize.width > 0 ? targetSize.width / safeX : 1;
            const sy = targetSize.height > 0 ? targetSize.height / safeY : 1;
            const sz = targetSize.depth > 0 ? targetSize.depth / safeZ : 1;
            model.scale.set(
                model.scale.x * sx,
                model.scale.y * sy,
                model.scale.z * sz
            );
        } else {
            // 비율 유지 contain: 지정된 축들 중 가장 엄격한 배율 적용
            const ratios = [];
            if (targetSize.width > 0 && size.x > 1e-6) ratios.push(targetSize.width / size.x);
            if (targetSize.height > 0 && size.y > 1e-6) ratios.push(targetSize.height / size.y);
            if (targetSize.depth > 0 && size.z > 1e-6) ratios.push(targetSize.depth / size.z);
            if (targetSize.maxSize > 0) {
                const maxDim = Math.max(size.x, size.y, size.z);
                if (maxDim > 1e-6) ratios.push(targetSize.maxSize / maxDim);
            }
            if (ratios.length > 0) {
                model.scale.multiplyScalar(Math.min(...ratios));
            }
        }
    }

    wrapper.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const scaledCenter = new THREE.Vector3();
    const scaledSize = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    scaledBox.getSize(scaledSize);

    if (centerXZ) {
        model.position.x -= scaledCenter.x;
        model.position.z -= scaledCenter.z;
    }
    if (alignBottom) {
        model.position.y -= scaledBox.min.y;
    }

    wrapper.updateMatrixWorld(true);
    enableShadows(model, castShadow, receiveShadow);

    wrapper.userData.normalizedSize = scaledSize;
    wrapper.userData.isGlbAsset = true;
    return wrapper;
}

/**
 * GLB/GLTF 바이너리 시그니처를 확인하여 Vite SPA fallback(HTML 응답) 등 잘못된 응답을 걸러냅니다.
 * @param {ArrayBuffer} buffer 응답 바이트 버퍼
 * @param {string} url 요청 경로
 * @returns {boolean}
 */
function isValidGltfBuffer(buffer, url) {
    if (!buffer || buffer.byteLength < 12) return false;
    const bytes = new Uint8Array(buffer, 0, 4);
    // GLB 매직 헤더: "glTF" (0x67, 0x6C, 0x54, 0x46)
    const isGlbMagic = bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46;
    if (isGlbMagic) return true;

    // .gltf(JSON) 확장자인 경우 첫 공백 제외 문자가 '{'인지 확인
    if (url.toLowerCase().endsWith('.gltf')) {
        const head = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(64, buffer.byteLength))).trimStart();
        return head.startsWith('{');
    }
    return false;
}

/**
 * 단일 URL에서 GLB/GLTF 씬을 fetch + 파싱합니다. 파일이 없거나 파싱에 실패해도 에러를 던지지 않고 null을 반환합니다.
 * @param {string} url 모델 URL
 * @returns {Promise<THREE.Group|null>}
 */
async function fetchAndParseGlb(url) {
    try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) return null;

        // Vite 개발 서버는 존재하지 않는 경로에 index.html(text/html)을 200으로 반환할 수 있으므로 차단
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('text/html')) return null;

        const buffer = await res.arrayBuffer();
        if (!isValidGltfBuffer(buffer, url)) return null;

        const lastSlash = url.lastIndexOf('/');
        const basePath = lastSlash >= 0 ? url.slice(0, lastSlash + 1) : '/';

        return await new Promise((resolve) => {
            gltfLoader.parse(
                buffer,
                basePath,
                (gltf) => resolve(gltf?.scene ? { scene: gltf.scene, animations: gltf.animations || [] } : null),
                () => resolve(null)
            );
        });
    } catch {
        return null;
    }
}

function getCachedTemplate(url) {
    if (!url) return Promise.resolve(null);
    if (!templateCache.has(url)) {
        templateCache.set(url, fetchAndParseGlb(url));
    }
    return templateCache.get(url);
}

/**
 * 복제 시 재질 독립성을 보장하기 위해 필요 시 Mesh 재질을 복제합니다.
 * @param {THREE.Object3D} root 대상 루트 객체
 */
function cloneObjectMaterials(root) {
    root.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        if (Array.isArray(child.material)) {
            child.material = child.material.map((mat) => (mat && typeof mat.clone === 'function' ? mat.clone() : mat));
        } else if (typeof child.material.clone === 'function') {
            child.material = child.material.clone();
        }
    });
}

/**
 * 지정된 URL의 .glb 모델을 로드하고 목표 크기에 맞춰 정규화합니다.
 * 파일이 없거나 유효하지 않으면 에러 없이 null을 반환합니다.
 *
 * @param {string} url .glb 파일 경로
 * @param {number|object} targetSize 목표 크기
 * @param {object} normalizeOptions 정규화 및 복제 옵션
 * @returns {Promise<THREE.Group|null>}
 */
export async function loadGlbModel(url, targetSize, normalizeOptions = {}) {
    const template = await getCachedTemplate(url);
    if (!template || !template.scene) return null;

    const instance = skeletonClone(template.scene);
    if (normalizeOptions.cloneMaterials) {
        cloneObjectMaterials(instance);
    }
    const wrapper = normalizeModelToGround(instance, targetSize, normalizeOptions);
    if (template.animations && template.animations.length > 0) {
        wrapper.userData.animations = template.animations;
    }
    return wrapper;
}

/**
 * 후보 URL 목록을 순서대로 시도해 가장 먼저 사용 가능한 .glb 모델을 로드합니다.
 *
 * @param {string[]} urls 우선순위별 모델 경로 배열
 * @param {number|object} targetSize 목표 크기
 * @param {object} normalizeOptions 정규화 옵션
 * @returns {Promise<{object: THREE.Group, url: string, isGlb: true}|null>}
 */
export async function loadFirstAvailableGlb(urls, targetSize, normalizeOptions = {}) {
    if (!Array.isArray(urls)) return null;
    for (const url of urls) {
        if (!url) continue;
        const object = await loadGlbModel(url, targetSize, normalizeOptions);
        if (object) {
            return { object, url, isGlb: true };
        }
    }
    return null;
}

/**
 * .glb 로드를 시도하고, 파일이 없을 경우 에러 없이 createFallback() 도형을 대신 반환합니다.
 *
 * @param {object} params
 * @param {string} [params.url] 단일 모델 경로
 * @param {string[]} [params.urls] 우선순위별 모델 경로 목록
 * @param {number|object} params.targetSize 목표 크기
 * @param {object} [params.normalizeOptions] 정규화 옵션
 * @param {Function} params.createFallback 대체 로우폴리 도형 생성 함수
 * @returns {Promise<{object: THREE.Object3D, isGlb: boolean, url: string|null}>}
 */
export async function loadModelOrFallback({
    url,
    urls,
    targetSize,
    normalizeOptions = {},
    createFallback
}) {
    const candidates = Array.isArray(urls) && urls.length > 0 ? urls : [url];
    const loaded = await loadFirstAvailableGlb(candidates, targetSize, normalizeOptions);
    if (loaded) return loaded;

    const fallbackObj = typeof createFallback === 'function' ? createFallback() : new THREE.Group();
    return {
        object: fallbackObj,
        isGlb: false,
        url: null
    };
}

/* =====================================================================
   로우폴리 기본 도형(Placeholder) 빌더
   - .glb 파일이 아직 준비되지 않았을 때 대체 렌더링됩니다.
===================================================================== */

/**
 * hex 색상값의 밝기를 조절합니다. (shadeRatio < 0 이면 어둡게, > 0 이면 밝게)
 * @param {number|string} hex 16진수 숫자 또는 '#rrggbb' 문자열
 * @param {number} factor -1 ~ 1 비율
 * @returns {number}
 */
export function shadeHexColor(hex, factor = 0) {
    const col = new THREE.Color(hex);
    if (factor < 0) {
        col.multiplyScalar(Math.max(0, 1 + factor));
    } else if (factor > 0) {
        col.lerp(new THREE.Color(0xffffff), Math.min(1, factor));
    }
    return col.getHex();
}

/**
 * 티어별(Lv.1~3) 로우폴리 농막 기본 도형을 생성합니다.
 * @param {number} tier 농막 티어 (1 | 2 | 3)
 * @param {THREE.MeshStandardMaterial} winMat 밤에 발광할 창문 공유 재질
 * @param {{bodyColor?: string|number, roofColor?: string|number}} [colors] 커스텀 색상
 * @returns {THREE.Group}
 */
export function createPlaceholderCabin(tier, winMat, colors = {}) {
    const group = new THREE.Group();

    if (tier === 1) {
        // [Lv.1] 한국형 중고 컨테이너 농막 (커스텀 색상 적용)
        const bodyHex = colors.bodyColor ? new THREE.Color(colors.bodyColor).getHex() : 0x2b6cb0;
        const ribHex = shadeHexColor(bodyHex, -0.15);
        const roofHex = colors.roofColor ? new THREE.Color(colors.roofColor).getHex() : shadeHexColor(bodyHex, -0.28);

        const blockMat = createLowPolyMaterial(0x9aa0a6);
        [[-2.1, -1.2], [2.1, -1.2], [-2.1, 1.2], [2.1, 1.2]].forEach(([bx, bz]) => {
            const blk = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.45), blockMat));
            blk.position.set(bx, 0.15, bz);
            group.add(blk);
        });

        const body = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.4, 2.8), createLowPolyMaterial(bodyHex)));
        body.position.y = 1.5;
        group.add(body);

        const ribMat = createLowPolyMaterial(ribHex);
        for (let x = -2.1; x <= 2.1; x += 0.42) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.25, 2.86), ribMat);
            rib.position.set(x, 1.5, 0);
            group.add(rib);
        }

        const roof = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.18, 3.0), createLowPolyMaterial(roofHex)));
        roof.position.y = 2.75;
        group.add(roof);

        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.9, 0.14), createLowPolyMaterial(0xe2e8f0));
        doorFrame.position.set(-1.1, 1.35, 1.42);
        const doorInner = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.74, 0.16), createLowPolyMaterial(0x4a5568));
        doorInner.position.set(-1.1, 1.35, 1.43);
        const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.18), winMat);
        doorGlass.position.set(-1.1, 1.65, 1.44);
        group.add(doorFrame, doorInner, doorGlass);

        const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 0.15), createLowPolyMaterial(0xf1f5f9));
        winFrame.position.set(1.0, 1.65, 1.42);
        const winGlass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 0.18), winMat);
        winGlass.position.set(1.0, 1.65, 1.44);
        const winCross = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.98, 0.2), createLowPolyMaterial(0xf1f5f9));
        winCross.position.set(1.0, 1.65, 1.45);
        group.add(winFrame, winGlass, winCross);

        const step = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.9), createLowPolyMaterial(0xb07d4f)));
        step.position.set(-1.1, 0.11, 1.85);
        group.add(step);
        return group;
    }

    if (tier === 2) {
        // [Lv.2] 편백나무 목조 농막 + 넓은 원목 데크 + 어닝
        const bodyHex = colors.bodyColor ? new THREE.Color(colors.bodyColor).getHex() : 0xdeb382;
        const gableHex = shadeHexColor(bodyHex, -0.08);
        const roofHex = colors.roofColor ? new THREE.Color(colors.roofColor).getHex() : 0x3a4756;

        const deck = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.32, 4.8), createLowPolyMaterial(0xba8450)));
        deck.position.set(0, 0.16, 0.95);
        group.add(deck);

        const step = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 0.55), createLowPolyMaterial(0xa37141)));
        step.position.set(0, 0.08, 3.55);
        group.add(step);

        const body = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.55, 3.0), createLowPolyMaterial(bodyHex)));
        body.position.set(0, 1.55, -0.1);
        group.add(body);

        const roofLeft = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.22, 2.25), createLowPolyMaterial(roofHex)));
        roofLeft.position.set(0, 3.3, -0.95);
        roofLeft.rotation.x = -0.42;
        const roofRight = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.22, 2.25), createLowPolyMaterial(roofHex)));
        roofRight.position.set(0, 3.3, 0.75);
        roofRight.rotation.x = 0.42;

        const gableGeo = new THREE.ConeGeometry(1.52, 0.95, 4);
        const gable = enableShadows(new THREE.Mesh(gableGeo, createLowPolyMaterial(gableHex)));
        gable.scale.set(2.3, 1, 1.4);
        gable.rotation.y = Math.PI / 4;
        gable.position.set(0, 3.25, -0.1);
        group.add(roofLeft, roofRight, gable);

        const awning = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.1, 1.65), createLowPolyMaterial(shadeHexColor(roofHex, 0.2))));
        awning.position.set(0, 2.5, 2.15);
        awning.rotation.x = 0.24;
        group.add(awning);

        const frameMat = createLowPolyMaterial(0x3d352e);
        const bigFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.85, 0.14), frameMat);
        bigFrame.position.set(0, 1.4, 1.42);
        const bigGlass = new THREE.Mesh(new THREE.BoxGeometry(2.96, 1.65, 0.18), winMat);
        bigGlass.position.set(0, 1.4, 1.44);
        const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.2), frameMat);
        midBar.position.set(0, 1.4, 1.45);
        group.add(bigFrame, bigGlass, midBar);

        const sideFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 1.2), frameMat);
        sideFrame.position.set(2.52, 1.65, -0.1);
        const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.84, 1.04), winMat);
        sideGlass.position.set(2.53, 1.65, -0.1);
        group.add(sideFrame, sideGlass);
        return group;
    }

    // [Lv.3] 모던 체류형 힐링 쉼터 (확장 데크 + 퍼걸러 + 태양광 패널 + 굴뚝)
    const bodyHex = colors.bodyColor ? new THREE.Color(colors.bodyColor).getHex() : 0xf5f0e6;
    const roofHex = colors.roofColor ? new THREE.Color(colors.roofColor).getHex() : 0x28313b;

    const deck = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.36, 5.4), createLowPolyMaterial(0xa87246)));
    deck.position.set(0, 0.18, 1.0);
    group.add(deck);

    const body = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.9, 3.3), createLowPolyMaterial(bodyHex)));
    body.position.set(0, 1.78, -0.15);
    group.add(body);

    const woodAccent = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.88, 3.36), createLowPolyMaterial(shadeHexColor(bodyHex, -0.32))));
    woodAccent.position.set(-1.85, 1.78, -0.15);
    group.add(woodAccent);

    const roof = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.24, 4.3), createLowPolyMaterial(roofHex)));
    roof.position.set(0, 3.45, 0.05);
    roof.rotation.x = 0.14;
    group.add(roof);

    const solarMat = createLowPolyMaterial(0x1a365d, { roughness: 0.25, metalness: 0.5 });
    [-1.3, 0.7].forEach((sx) => {
        const panel = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 1.15), solarMat));
        panel.position.set(sx, 3.62, -0.2);
        panel.rotation.x = 0.14;
        group.add(panel);
    });

    const chimney = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.5, 8), createLowPolyMaterial(0x3a4047)));
    chimney.position.set(2.1, 3.9, -0.7);
    group.add(chimney);
    // base 그룹 로컬 좌표 기준 굴뚝 끝 위치
    group.userData.chimneyOrigin = { x: 2.1, y: 4.75, z: -0.7 };

    const frameMat = createLowPolyMaterial(0x22262b);
    const panoFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.1, 0.14), frameMat);
    panoFrame.position.set(0.3, 1.55, 1.52);
    const panoGlass = new THREE.Mesh(new THREE.BoxGeometry(4.15, 1.9, 0.18), winMat);
    panoGlass.position.set(0.3, 1.55, 1.54);
    group.add(panoFrame, panoGlass);

    [-0.7, 1.3].forEach((bx) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.92, 0.2), frameMat);
        bar.position.set(bx, 1.55, 1.55);
        group.add(bar);
    });

    const pergMat = createLowPolyMaterial(0x383d42);
    [[-3.1, 3.4], [3.1, 3.4]].forEach(([px, pz]) => {
        const col = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.16), pergMat));
        col.position.set(px, 1.65, pz);
        group.add(col);
    });
    const frontBeam = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.16, 0.18), pergMat));
    frontBeam.position.set(0, 2.95, 3.4);
    group.add(frontBeam);
    for (let x = -2.8; x <= 2.8; x += 0.7) {
        const slat = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.0), pergMat));
        slat.position.set(x, 2.98, 2.45);
        group.add(slat);
    }

    return group;
}

/**
 * 로우폴리 작물 기본 도형을 생성합니다. (바닥 y = 0 기준)
 * @param {{color: number, accent: number, shape?: string}} cropType 작물 속성
 * @returns {THREE.Group}
 */
export function createPlaceholderCrop(cropType) {
    const group = new THREE.Group();
    const shape = cropType.shape || 'leafy';
    const leafMat = createLowPolyMaterial(cropType.color);
    const accentMat = createLowPolyMaterial(cropType.accent);

    if (shape === 'melon') {
        const vine1 = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), leafMat));
        vine1.position.set(-0.2, 0.12, -0.1);
        const vine2 = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), leafMat));
        vine2.position.set(0.22, 0.11, 0.14);
        const melon = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.27, 0), accentMat));
        melon.position.set(0, 0.23, 0);
        melon.scale.set(1.12, 0.9, 1.12);
        group.add(vine1, vine2, melon);
        return group;
    }

    if (shape === 'tall') {
        [-0.14, 0.14].forEach((ox, idx) => {
            const stalk = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.72, 6), leafMat));
            stalk.position.set(ox, 0.36, idx === 0 ? -0.08 : 0.08);
            const cob = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.26, 6), accentMat));
            cob.position.set(ox + (idx === 0 ? 0.07 : -0.07), 0.48, idx === 0 ? -0.05 : 0.05);
            cob.rotation.z = idx === 0 ? -0.35 : 0.35;
            group.add(stalk, cob);
        });
        return group;
    }

    if (shape === 'vine') {
        const pole = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.68, 5), createLowPolyMaterial(0x8c5c32)));
        pole.position.y = 0.34;
        const bush = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), leafMat));
        bush.position.y = 0.36;
        bush.scale.set(1.0, 1.35, 1.0);
        const pod1 = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.06), accentMat));
        pod1.position.set(0.18, 0.42, 0.08);
        pod1.rotation.z = -0.3;
        const pod2 = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.06), accentMat));
        pod2.position.set(-0.17, 0.32, -0.08);
        pod2.rotation.z = 0.25;
        group.add(pole, bush, pod1, pod2);
        return group;
    }

    if (shape === 'root') {
        const rootBody = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 7), accentMat));
        rootBody.position.y = 0.16;
        rootBody.rotation.x = Math.PI;
        const top1 = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), leafMat));
        top1.position.set(0, 0.4, 0);
        top1.scale.set(1.2, 0.8, 1.2);
        const top2 = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), leafMat));
        top2.position.set(0.14, 0.46, 0.08);
        group.add(rootBody, top1, top2);
        return group;
    }

    if (shape === 'cabbage') {
        const outer = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), leafMat));
        outer.position.y = 0.22;
        outer.scale.set(1.2, 0.78, 1.2);
        const core = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), accentMat));
        core.position.y = 0.27;
        core.scale.set(0.95, 0.9, 0.95);
        group.add(outer, core);
        return group;
    }

    // 기본 'leafy' / 'berry' 형태
    const leaf = enableShadows(new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.32, 0),
        leafMat
    ));
    leaf.position.y = 0.24;
    leaf.scale.set(1.15, 0.85, 1.15);
    group.add(leaf);

    const fruit1 = enableShadows(new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.12, 0),
        accentMat
    ));
    fruit1.position.set(0.16, 0.36, 0.12);

    const fruit2 = enableShadows(new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.11, 0),
        accentMat
    ));
    fruit2.position.set(-0.15, 0.32, -0.1);

    group.add(fruit1, fruit2);
    return group;
}

/**
 * 두 좌표 (x1, z1) ~ (x2, z2) 사이의 로우폴리 나무 울타리 구간을 생성합니다.
 * @param {number} x1 시작 X
 * @param {number} z1 시작 Z
 * @param {number} x2 끝 X
 * @param {number} z2 끝 Z
 * @param {number} posts 기둥 수
 * @returns {THREE.Group}
 */
export function createPlaceholderFenceSegment(x1, z1, x2, z2, posts = 4) {
    const group = new THREE.Group();
    const fenceMat = createLowPolyMaterial(0xb88652);

    for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        const px = x1 + (x2 - x1) * t;
        const pz = z1 + (z2 - z1) * t;
        const post = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.16), fenceMat));
        post.position.set(px, 0.425, pz);
        group.add(post);
    }

    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    [0.28, 0.62].forEach((h) => {
        const rail = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, len), fenceMat));
        rail.position.set((x1 + x2) / 2, h, (z1 + z2) / 2);
        rail.rotation.y = angle;
        group.add(rail);
    });

    return group;
}
