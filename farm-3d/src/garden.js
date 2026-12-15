import * as THREE from 'three';
import {
    MODEL_PATHS,
    createCampfireFireRig,
    createLowPolyMaterial,
    createPlaceholderCabin,
    createPlaceholderCrop,
    enableShadows,
    loadFirstAvailableGlb,
    loadGlbModel
} from './assetLoader.js';

export const SEASON_VALUE_MULTIPLIER = 1.5; // 제철 작물 수확 수익 +50%
export const SEASON_SPEED_MULTIPLIER = 1.4; // 제철 작물 생산 속도 +40%

// 텃밭 작물 10종 정의 (계절별 제철 작물 + .glb 에셋 경로 매핑 포함)
export const CROP_TYPES = [
    {
        id: 'lettuce',
        name: '유기농 상추',
        icon: '🥬',
        season: 'spring',
        shape: 'leafy',
        color: 0x52c45a,
        accent: 0x8de87d,
        value: 40,
        growTime: 35,
        modelUrl: MODEL_PATHS.cropLettuce
    },
    {
        id: 'strawberry',
        name: '달콤 딸기',
        icon: '🍓',
        season: 'spring',
        shape: 'berry',
        color: 0x3f9e49,
        accent: 0xf43f5e,
        value: 55,
        growTime: 42
    },
    {
        id: 'pea',
        name: '아삭 완두콩',
        icon: '🫛',
        season: 'spring',
        shape: 'vine',
        color: 0x45a049,
        accent: 0xa3e635,
        value: 50,
        growTime: 38
    },
    {
        id: 'tomato',
        name: '방울토마토',
        icon: '🍅',
        season: 'summer',
        shape: 'berry',
        color: 0x3b8c42,
        accent: 0xef4444,
        value: 65,
        growTime: 50,
        modelUrl: MODEL_PATHS.cropTomato
    },
    {
        id: 'corn',
        name: '초당 옥수수',
        icon: '🌽',
        season: 'summer',
        shape: 'tall',
        color: 0x4d993d,
        accent: 0xfacc15,
        value: 80,
        growTime: 58
    },
    {
        id: 'watermelon',
        name: '꿀수박',
        icon: '🍉',
        season: 'summer',
        shape: 'melon',
        color: 0x2e7d32,
        accent: 0x1b5e20,
        value: 115,
        growTime: 75
    },
    {
        id: 'sweetpotato',
        name: '꿀고구마',
        icon: '🍠',
        season: 'autumn',
        shape: 'root',
        color: 0x4ca64c,
        accent: 0xa855f7,
        value: 100,
        growTime: 70,
        modelUrl: MODEL_PATHS.cropSweetPotato
    },
    {
        id: 'pumpkin',
        name: '늙은 단호박',
        icon: '🎃',
        season: 'autumn',
        shape: 'melon',
        color: 0x4e8a3e,
        accent: 0xf97316,
        value: 110,
        growTime: 72
    },
    {
        id: 'cabbage',
        name: '아삭 배추',
        icon: '🥗',
        season: 'winter',
        shape: 'cabbage',
        color: 0x65b858,
        accent: 0xd9f99d,
        value: 75,
        growTime: 52
    },
    {
        id: 'radish',
        name: '달큰 무',
        icon: '🥕',
        season: 'winter',
        shape: 'root',
        color: 0x469e47,
        accent: 0xf8fafc,
        value: 85,
        growTime: 60
    }
];

// 티어별 농막 목표 Bounding Box 크기 (단위: Three.js 월드 미터)
const CABIN_TARGET_SIZE_BY_TIER = {
    1: { width: 5.0, height: 2.85, depth: 3.2 },
    2: { width: 5.8, height: 3.7, depth: 4.9 },
    3: { width: 6.8, height: 4.4, depth: 5.4 }
};

const DEFAULT_PATH_TILES = [
    { id: 'tile_1', pos: { x: 0.2, z: 1.6 }, rot: 0 },
    { id: 'tile_2', pos: { x: 0.5, z: 2.7 }, rot: 0.8 },
    { id: 'tile_3', pos: { x: 0.1, z: 3.8 }, rot: 1.6 },
    { id: 'tile_4', pos: { x: 0.6, z: 4.9 }, rot: 2.4 },
    { id: 'tile_5', pos: { x: 0.2, z: 6.0 }, rot: 3.2 },
    { id: 'tile_6', pos: { x: 0.4, z: 7.1 }, rot: 4.0 }
];

const CAT_COAT_PALETTES = [
    { id: 'cheese', main: 0xe89c4a, cream: 0xfff7ed, stripe: 0xb45309, nose: 0xfb7185 },
    { id: 'tuxedo', main: 0x1f2937, cream: 0xf8fafc, stripe: 0x0f172a, nose: 0xf472b6 },
    { id: 'calico', main: 0xfff7ed, cream: 0xfef3c7, stripe: 0xd97706, ear: 0x334155, nose: 0xfb7185 },
    { id: 'mackerel', main: 0x64748b, cream: 0xe2e8f0, stripe: 0x334155, nose: 0xf472b6 },
    { id: 'siamese', main: 0xf3e8d2, cream: 0xfefaf2, stripe: 0x5c4033, ear: 0x5c4033, nose: 0x4b3621 },
    { id: 'cream', main: 0xf5d0a9, cream: 0xffffff, stripe: 0xd97706, nose: 0xfb7185 }
];

const MOVABLE_DECO_IDS = [
    'firepit',
    'jangdokdae',
    'pyeongsang',
    'puppy',
    'christmasTree',
    'snowman',
    'catBowl'
];

function createSoftGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
        grad.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
        grad.addColorStop(0.42, 'rgba(255, 224, 155, 0.35)');
        grad.addColorStop(1, 'rgba(255, 210, 120, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createSpotBeamTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, 128);
        grad.addColorStop(0, 'rgba(255, 220, 150, 0)');
        grad.addColorStop(0.45, 'rgba(255, 224, 162, 0.05)');
        grad.addColorStop(0.82, 'rgba(255, 230, 178, 0.14)');
        grad.addColorStop(1, 'rgba(255, 238, 198, 0.28)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 64, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * 농막 배치, 3x3 텃밭 그리드, 마당 꾸미기 5종, 창문 발광 및 PointLight 시스템을 생성합니다.
 * @param {THREE.Group} worldGroup 월드 루트 그룹
 */
export function createGarden(worldGroup) {
    const hutGroup = new THREE.Group();
    const decoGroup = new THREE.Group();
    const gardenGroup = new THREE.Group();
    const tileGroup = new THREE.Group();
    const lightGroup = new THREE.Group();
    const guideGroup = new THREE.Group();

    worldGroup.add(hutGroup);
    worldGroup.add(decoGroup);
    worldGroup.add(gardenGroup);
    worldGroup.add(tileGroup);
    worldGroup.add(lightGroup);
    worldGroup.add(guideGroup);

    let windowMaterials = [];
    let bulbMaterials = [];
    let fireMeshes = [];
    let embers = [];
    let smokePuffs = [];
    let puppyRig = null;
    let snowmanRig = null;
    let catRig = null;
    let catMixer = null;
    let catActions = null;
    let roamingCatRoot = null;
    let roamingKittenRoot = null;
    let kittenRig = null;
    let kittenWalkPhase = 0;
    let catAI = null;
    let catBowlActive = false;
    let catVisitCount = 0;
    let lastCatPaletteId = '';
    let catBowlWorldPos = { x: -2.2, z: -0.6 };
    let firepitActive = false;
    let firepitWorldPos = { x: -4.0, z: 1.6 };
    let catFieldBounds = { yardBound: 7.1, gateZ: 7.4 };
    let catObstacleBoxes = [];
    let lastRoamingViewKey = '';
    let hutInteriorLight = null;
    let fireLight = null;
    let fireEffectRig = null;
    let stringLightPoint = null;
    let stringLightStrands = [];
    let extraLights = [];
    let groundGlowMats = [];
    let placedLightControls = [];
    let treeBulbMaterials = [];
    let treeStarMesh = null;
    let treeStarMaterial = null;
    let treePointLight = null;
    let treeGlowMaterial = null;
    let treeSparkles = [];
    let treeTwinkleEnabled = false;
    let hutBase = null;
    let gardenRoot = null;
    let decoRoots = {};
    let tileMeshes = {};
    let lightMeshes = {};
    let currentGardenPos = { x: -3.4, z: 4.7 };
    let currentSeason = 'spring';
    let currentRowCropIds = ['lettuce', 'tomato', 'sweetpotato'];
    let placementGuideRig = null;
    guideGroup.visible = false;

    const sharedTileGeo = new THREE.CylinderGeometry(0.45, 0.52, 0.12, 6);
    const sharedTileMat = createLowPolyMaterial(0xd6d3cd);
    const softGlowTex = createSoftGlowTexture();
    const spotBeamTex = createSpotBeamTexture();
    sharedTileGeo.userData.sharedResource = true;
    sharedTileMat.userData.sharedResource = true;
    softGlowTex.userData.sharedResource = true;
    spotBeamTex.userData.sharedResource = true;

    const cropPlots = [];
    const splashParticles = [];

    // 비동기 GLB 교체 시 이전 티어/작물/소품 요청이 덮어쓰지 않도록 토큰 관리
    let hutBuildToken = 0;
    let decoBuildToken = 0;
    let firepitBuildToken = 0;
    let treeBuildToken = 0;
    let snowmanBuildToken = 0;
    let cropLoadSeq = 0;

    function disposeOwnedResources(obj, insideGlb = false) {
        const isGlb = insideGlb || Boolean(obj.userData && obj.userData.isGlbAsset);
        if (!isGlb && obj.geometry && !(obj.geometry.userData && obj.geometry.userData.sharedResource)) {
            obj.geometry.dispose();
        }
        if (!isGlb && obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((mat) => {
                if (!mat || (mat.userData && mat.userData.sharedResource)) return;
                mat.dispose();
            });
        }
        if (Array.isArray(obj.children)) {
            for (const child of obj.children) {
                disposeOwnedResources(child, isGlb);
            }
        }
    }

    function clearGroup(group, { dispose = true } = {}) {
        while (group.children.length > 0) {
            const child = group.children[0];
            group.remove(child);
            if (dispose) {
                disposeOwnedResources(child);
            }
        }
    }

    /**
     * 외부 .glb 농막 모델 내부에서 창문/유리 메쉬를 찾아 발광 재질을 연결합니다.
     * @param {THREE.Object3D} root 로드된 .glb 래퍼
     */
    function attachWindowEmissiveToGlb(root) {
        root.traverse((child) => {
            if (!child.isMesh || !child.material) return;
            const meshName = (child.name || '').toLowerCase();
            const mats = Array.isArray(child.material) ? child.material : [child.material];

            mats.forEach((mat) => {
                if (!mat || !('emissive' in mat)) return;
                const matName = (mat.name || '').toLowerCase();
                const isWindow =
                    meshName.includes('win') ||
                    meshName.includes('glass') ||
                    meshName.includes('창') ||
                    matName.includes('win') ||
                    matName.includes('glass') ||
                    matName.includes('창');

                if (isWindow) {
                    mat.emissive.setHex(0xffb84d);
                    mat.emissiveIntensity = 0;
                    windowMaterials.push(mat);
                }
            });
        });
    }

    /**
     * 농막을 배치하고 창문 발광 재질, 커스텀 색상 및 실내 PointLight를 부착합니다.
     * cabin_lv{tier}.glb 또는 cabin.glb가 있으면 자동 스케일/정렬하여 교체합니다.
     * @param {object} viewState 농막 상태 객체
     * @param {number} currentTimeValue 현재 시간 값 (0~1)
     */
    function buildNongmak(viewState, currentTimeValue = 0) {
        const tier = viewState.tier || 1;
        const colors = viewState.colors || {};
        const cabinPos = viewState.cabinPos || { x: 0.2, z: -2.5 };
        const cabinRot = viewState.cabinRot || 0;

        const token = ++hutBuildToken;
        const base = new THREE.Group();
        base.position.set(cabinPos.x, 0, cabinPos.z);
        base.rotation.y = cabinRot;
        hutBase = base;

        // 창문 발광 재질 (밤이 되면 따뜻한 노란 불빛으로 빛남)
        const winMat = new THREE.MeshStandardMaterial({
            color: 0xaad8e6,
            emissive: 0xffb84d,
            emissiveIntensity: 0,
            roughness: 0.25,
            metalness: 0.1
        });
        windowMaterials.push(winMat);

        // 농막 내부에서 창문 밖으로 새어 나오는 따뜻한 포인트 라이트 (base 로컬 기준)
        hutInteriorLight = new THREE.PointLight(0xffb454, 0, 12, 1.5);
        hutInteriorLight.position.set(0, 1.8, 2.2);
        base.add(hutInteriorLight);

        // 1차로 로우폴리 Placeholder 즉시 배치 (초기 프레임 공백 방지)
        const modelSlot = new THREE.Group();
        const placeholder = createPlaceholderCabin(tier, winMat, colors);
        modelSlot.add(placeholder);
        base.add(modelSlot);
        hutGroup.add(base);

        // Lv.3 굴뚝 연기 파티클 생성 (base 로컬 기준)
        if (tier >= 3 && placeholder.userData.chimneyOrigin) {
            const origin = placeholder.userData.chimneyOrigin;
            for (let i = 0; i < 4; i++) {
                const puff = new THREE.Mesh(
                    new THREE.DodecahedronGeometry(0.24 + i * 0.05, 0),
                    createLowPolyMaterial(0xf0f4f8, { transparent: true, opacity: 0.55 })
                );
                puff.userData = {
                    originX: origin.x,
                    originY: origin.y,
                    originZ: origin.z,
                    progress: i / 4
                };
                smokePuffs.push(puff);
                base.add(puff);
            }
        }

        // 비동기로 .glb 농막 로드 시도 (파일이 없으면 조용히 Placeholder 유지)
        const targetSize = CABIN_TARGET_SIZE_BY_TIER[tier] || CABIN_TARGET_SIZE_BY_TIER[1];
        const candidateUrls = [MODEL_PATHS.cabinByTier[tier], MODEL_PATHS.cabin];

        loadFirstAvailableGlb(candidateUrls, targetSize, {
            fitMode: 'contain',
            cloneMaterials: true
        }).then((result) => {
            if (!result || token !== hutBuildToken) return;

            modelSlot.clear();
            modelSlot.add(result.object);
            attachWindowEmissiveToGlb(result.object);

            // 정규화된 모델 크기에 맞춰 창문 앞 포인트 라이트 위치 보정 (base 로컬 기준)
            const nSize = result.object.userData.normalizedSize;
            if (nSize && hutInteriorLight) {
                hutInteriorLight.position.set(
                    0,
                    Math.max(1.2, nSize.y * 0.52),
                    nSize.z * 0.5 + 0.55
                );
            }

            // 교체된 시점의 밤/낮 상태 즉시 반영
            const lightFactor = Math.min(1, Math.max(0, (currentTimeValue - 0.32) / 0.45));
            updateLighting(lightFactor, 0);
        });
    }

    /**
     * 마당 꾸미기 5종(화로대, 감성 알전구, 장독대, 평상&파라솔, 강아지 백구)을 배치합니다.
     * @param {object} decos 보유/배치 상태 객체
     * @param {{x:number, z:number}} cabinPos 농막 위치
     * @param {object} decoTransforms 꾸미기 위치/회전 정보
     */
    function buildDecorations(decos, cabinPos = { x: 0.2, z: -2.5 }, decoTransforms = {}) {
        // 1. 불멍 화로대 (Bonfire.fbx + 불꽃/불티/점광원)
        if (decos.firepit) {
            const t = decoTransforms.firepit || { pos: { x: -4.0, z: 1.6 }, rot: 0 };
            const fpGroup = new THREE.Group();
            fpGroup.position.set(t.pos.x, 0, t.pos.z);
            fpGroup.rotation.y = t.rot || 0;
            decoRoots.firepit = fpGroup;

            const hearthSlot = new THREE.Group();
            fpGroup.add(hearthSlot);

            const stoneMat = createLowPolyMaterial(0x767d85);
            for (let i = 0; i < 8; i++) {
                const angle = (i / 8) * Math.PI * 2;
                const st = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat));
                st.position.set(Math.cos(angle) * 0.62, 0.14, Math.sin(angle) * 0.62);
                st.scale.set(1.1, 0.7, 1.0);
                hearthSlot.add(st);
            }

            const logMat = createLowPolyMaterial(0x5c3a21);
            for (let i = 0; i < 3; i++) {
                const log = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.75, 6), logMat));
                log.position.set(0, 0.16, 0);
                log.rotation.z = Math.PI / 2 - 0.25;
                log.rotation.y = (i / 3) * Math.PI;
                hearthSlot.add(log);
            }

            const chairMat = createLowPolyMaterial(0x4c6b53);
            [[-1.35, -0.3, 1.3], [0.2, 1.35, -2.9]].forEach(([cx, cz, rot]) => {
                const ch = new THREE.Group();
                ch.position.set(cx, 0, cz);
                ch.rotation.y = rot;
                const seat = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 0.6), chairMat));
                seat.position.y = 0.42;
                const back = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.1), chairMat));
                back.position.set(0, 0.72, -0.26);
                back.rotation.x = -0.18;
                const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.08), createLowPolyMaterial(0x3a3f47));
                leg1.position.set(0, 0.21, 0.2);
                const leg2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.08), createLowPolyMaterial(0x3a3f47));
                leg2.position.set(0, 0.21, -0.2);
                ch.add(seat, back, leg1, leg2);
                fpGroup.add(ch);
            });

            fireEffectRig = createCampfireFireRig({
                span: 1.5,
                height: 0.78,
                emberCount: 8,
                lightDistance: 11
            });
            fpGroup.add(fireEffectRig.group);
            fireLight = fireEffectRig.pointLight;

            const fpToken = firepitBuildToken;
            loadGlbModel(
                MODEL_PATHS.bonfire,
                { width: 1.5, height: 0.78, depth: 1.45 },
                { fitMode: 'contain' }
            ).then((bonfireObj) => {
                if (!bonfireObj || fpToken !== firepitBuildToken || decoRoots.firepit !== fpGroup) return;
                clearGroup(hearthSlot);
                hearthSlot.add(bonfireObj);
            });

            decoGroup.add(fpGroup);
        }

        // 2. 감성 알전구 (농막에서 좌우 나무 기둥으로 연결된 줄조명)
        if (decos.stringLights) {
            const slGroup = new THREE.Group();
            const poleMat = createLowPolyMaterial(0x543924);
            [[-5.0, 0.2], [5.0, 0.2]].forEach(([px, pz]) => {
                const pole = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6), poleMat));
                pole.position.set(px, 1.6, pz);
                slGroup.add(pole);
            });

            const bulbMat = new THREE.MeshStandardMaterial({
                color: 0xfff8dc,
                emissive: 0xffcc55,
                emissiveIntensity: 0,
                roughness: 0.3
            });
            bulbMaterials.push(bulbMat);

            function createLightStrand(pStart, pEnd, count = 7, cabinOffset = null) {
                const points = [];
                const bulbs = [];
                for (let i = 0; i <= count + 1; i++) {
                    const t = i / (count + 1);
                    const x = pStart.x + (pEnd.x - pStart.x) * t;
                    const z = pStart.z + (pEnd.z - pStart.z) * t;
                    const sag = Math.sin(t * Math.PI) * 0.65;
                    const y = pStart.y + (pEnd.y - pStart.y) * t - sag;
                    points.push(new THREE.Vector3(x, y, z));

                    if (i > 0 && i <= count) {
                        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bulbMat);
                        bulb.position.set(x, y - 0.1, z);
                        slGroup.add(bulb);
                        bulbs.push({ mesh: bulb, t });
                    }
                }
                const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
                const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x222222 }));
                slGroup.add(line);
                if (cabinOffset) {
                    stringLightStrands.push({ line, bulbs, pEnd: pEnd.clone(), count, cabinOffset });
                }
            }

            createLightStrand(new THREE.Vector3(cabinPos.x - 2.3, 2.8, cabinPos.z + 1.2), new THREE.Vector3(-5.0, 3.05, 0.2), 6, { dx: -2.3, y: 2.8, dz: 1.2 });
            createLightStrand(new THREE.Vector3(cabinPos.x + 2.3, 2.8, cabinPos.z + 1.2), new THREE.Vector3(5.0, 3.05, 0.2), 6, { dx: 2.3, y: 2.8, dz: 1.2 });
            createLightStrand(new THREE.Vector3(-5.0, 3.05, 0.2), new THREE.Vector3(5.0, 3.05, 0.2), 11, null);

            stringLightPoint = new THREE.PointLight(0xffd27d, 0, 15, 1.5);
            stringLightPoint.position.set(0, 3.0, 0.4);
            slGroup.add(stringLightPoint);

            decoGroup.add(slGroup);
        }

        // 3. 전통 장독대
        if (decos.jangdokdae) {
            const t = decoTransforms.jangdokdae || { pos: { x: 4.8, z: -2.5 }, rot: 0 };
            const jdGroup = new THREE.Group();
            jdGroup.position.set(t.pos.x, 0, t.pos.z);
            jdGroup.rotation.y = t.rot || 0;
            decoRoots.jangdokdae = jdGroup;

            const baseSlab = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.28, 2.2), createLowPolyMaterial(0x9ca3af)));
            baseSlab.position.y = 0.14;
            jdGroup.add(baseSlab);

            const potMat = createLowPolyMaterial(0x4a2511, { roughness: 0.35, metalness: 0.18 });
            const lidMat = createLowPolyMaterial(0x361a0c, { roughness: 0.35 });
            const pots = [
                [-0.65, -0.45, 1.05], [0.25, -0.5, 0.9], [0.8, 0.2, 0.8],
                [-0.55, 0.45, 0.78], [0.15, 0.45, 0.65]
            ];
            pots.forEach(([px, pz, s]) => {
                const pot = new THREE.Group();
                pot.position.set(px, 0.28, pz);
                const body = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.22 * s, 0.65 * s, 8), potMat));
                body.position.y = 0.32 * s;
                const belly = enableShadows(new THREE.Mesh(new THREE.SphereGeometry(0.32 * s, 8, 6), potMat));
                belly.position.y = 0.34 * s;
                belly.scale.set(1, 0.85, 1);
                const lid = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.26 * s, 0.31 * s, 0.09 * s, 8), lidMat));
                lid.position.y = 0.68 * s;
                pot.add(body, belly, lid);
                jdGroup.add(pot);
            });

            decoGroup.add(jdGroup);
        }

        // 4. 원목 평상 & 파라솔
        if (decos.pyeongsang) {
            const t = decoTransforms.pyeongsang || { pos: { x: 4.6, z: 2.2 }, rot: 0 };
            const psGroup = new THREE.Group();
            psGroup.position.set(t.pos.x, 0, t.pos.z);
            psGroup.rotation.y = t.rot || 0;
            decoRoots.pyeongsang = psGroup;

            const woodMat = createLowPolyMaterial(0xc48f5a);
            const top = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 2.0), woodMat));
            top.position.y = 0.52;
            psGroup.add(top);

            [[-1.0, -0.8], [1.0, -0.8], [-1.0, 0.8], [1.0, 0.8]].forEach(([lx, lz]) => {
                const leg = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 0.18), createLowPolyMaterial(0x9e6e3e)));
                leg.position.set(lx, 0.25, lz);
                psGroup.add(leg);
            });

            const watermelon = enableShadows(new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), createLowPolyMaterial(0x2d7a36)));
            watermelon.position.set(0.45, 0.8, 0.25);
            psGroup.add(watermelon);

            const pole = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), createLowPolyMaterial(0xe2e8f0)));
            pole.position.set(-0.2, 1.75, -0.2);
            const canopy = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.65, 8), createLowPolyMaterial(0xf4efe6)));
            canopy.position.set(-0.2, 2.85, -0.2);
            psGroup.add(pole, canopy);

            decoGroup.add(psGroup);
        }

        // 5. 시고르자브종 강아지 '백구' & 강아지 집
        if (decos.puppy) {
            const t = decoTransforms.puppy || { pos: { x: -4.3, z: -2.5 }, rot: 0 };
            const dogArea = new THREE.Group();
            dogArea.position.set(t.pos.x, 0, t.pos.z);
            dogArea.rotation.y = t.rot || 0;
            decoRoots.puppy = dogArea;

            const houseBody = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.2), createLowPolyMaterial(0xe8c39e)));
            houseBody.position.set(0, 0.42, 0);
            const houseRoof = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.55, 4), createLowPolyMaterial(0xc94a4a)));
            houseRoof.position.set(0, 1.1, 0);
            houseRoof.rotation.y = Math.PI / 4;
            const entrance = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.52, 0.1), createLowPolyMaterial(0x2b1d12));
            entrance.position.set(0, 0.28, 0.58);
            dogArea.add(houseBody, houseRoof, entrance);

            const pup = new THREE.Group();
            pup.position.set(0.35, 0, 1.2);
            pup.rotation.y = 0.45;
            const furMat = createLowPolyMaterial(0xf7efe1);
            const earMat = createLowPolyMaterial(0xdcb88a);
            const noseMat = createLowPolyMaterial(0x1e2024);

            const pBody = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.68), furMat));
            pBody.position.y = 0.38;
            const pHead = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.38), furMat));
            pHead.position.set(0, 0.66, 0.32);
            const pSnout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.16), furMat);
            pSnout.position.set(0, 0.58, 0.54);
            const pNose = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.05), noseMat);
            pNose.position.set(0, 0.62, 0.63);
            const earL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.12), earMat);
            earL.position.set(-0.18, 0.85, 0.3);
            earL.rotation.z = 0.2;
            const earR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.12), earMat);
            earR.position.set(0.18, 0.85, 0.3);
            earR.rotation.z = -0.2;

            const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), noseMat);
            eyeL.position.set(-0.1, 0.72, 0.51);
            const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), noseMat);
            eyeR.position.set(0.1, 0.72, 0.51);

            [[-0.13, 0.2], [0.13, 0.2], [-0.13, -0.2], [0.13, -0.2]].forEach(([lx, lz]) => {
                const leg = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.25, 0.11), furMat));
                leg.position.set(lx, 0.125, lz);
                pup.add(leg);
            });

            const tailPivot = new THREE.Group();
            tailPivot.position.set(0, 0.48, -0.34);
            const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.09), furMat);
            tail.position.set(0, 0.12, -0.06);
            tail.rotation.x = -0.45;
            tailPivot.add(tail);
            pup.add(tailPivot);

            pup.add(pBody, pHead, pSnout, pNose, earL, earR, eyeL, eyeR);
            dogArea.add(pup);

            puppyRig = { pup, tailPivot };
            decoGroup.add(dogArea);
        }

        // 6. 크리스마스 트리 (New_Year_tree.fbx + 오색 전구·스파클 반짝이·포인트 라이트)
        if (decos.christmasTree) {
            const t = decoTransforms.christmasTree || { pos: { x: 4.5, z: -0.2 }, rot: 0 };
            const treeGroup = new THREE.Group();
            treeGroup.position.set(t.pos.x, 0, t.pos.z);
            treeGroup.rotation.y = t.rot || 0;
            decoRoots.christmasTree = treeGroup;

            const treeBodySlot = new THREE.Group();
            treeGroup.add(treeBodySlot);

            // 붉은 화분 & 흙
            const pot = enableShadows(new THREE.Mesh(
                new THREE.CylinderGeometry(0.42, 0.34, 0.44, 10),
                createLowPolyMaterial(0x9b2c2c, { roughness: 0.72 })
            ));
            pot.position.y = 0.22;
            const potRim = enableShadows(new THREE.Mesh(
                new THREE.CylinderGeometry(0.46, 0.45, 0.08, 10),
                createLowPolyMaterial(0xb83737, { roughness: 0.65 })
            ));
            potRim.position.y = 0.44;
            const trunk = enableShadows(new THREE.Mesh(
                new THREE.CylinderGeometry(0.14, 0.19, 0.55, 8),
                createLowPolyMaterial(0x5c3a21, { roughness: 0.9 })
            ));
            trunk.position.y = 0.62;
            treeBodySlot.add(pot, potRim, trunk);

            // 4단 로우폴리 전나무 잎 (Fallback)
            const tierSpecs = [
                { r: 1.02, h: 1.05, y: 1.15, color: 0x1b5e36 },
                { r: 0.82, h: 0.92, y: 1.72, color: 0x226e40 },
                { r: 0.60, h: 0.78, y: 2.24, color: 0x297f4b },
                { r: 0.38, h: 0.62, y: 2.70, color: 0x329258 }
            ];
            tierSpecs.forEach((tier, idx) => {
                const cone = enableShadows(new THREE.Mesh(
                    new THREE.ConeGeometry(tier.r, tier.h, 8),
                    createLowPolyMaterial(tier.color, { roughness: 0.85 })
                ));
                cone.position.y = tier.y;
                cone.rotation.y = idx * 0.35;
                treeBodySlot.add(cone);
            });

            // 꼭대기 황금 별 (Fallback)
            const starMat = new THREE.MeshStandardMaterial({
                color: 0xfde047,
                emissive: 0xffd700,
                emissiveIntensity: 0.15,
                roughness: 0.25,
                metalness: 0.45
            });
            treeStarMaterial = starMat;
            const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), starMat);
            star.position.y = 3.12;
            star.scale.set(1.0, 1.25, 0.65);
            treeStarMesh = star;
            treeBodySlot.add(star);

            // 트리 아래 선물 상자 3개 (Fallback)
            const gifts = [
                { x: -0.58, z: 0.45, w: 0.36, h: 0.28, d: 0.34, color: 0xd94848, ribbon: 0xfbbf24, ry: 0.3 },
                { x: 0.56, z: 0.38, w: 0.32, h: 0.24, d: 0.32, color: 0x2b6cb0, ribbon: 0xfef3c7, ry: -0.4 },
                { x: 0.12, z: 0.66, w: 0.26, h: 0.20, d: 0.26, color: 0xd97706, ribbon: 0xdc2626, ry: 0.15 }
            ];
            gifts.forEach((g) => {
                const box = enableShadows(new THREE.Mesh(
                    new THREE.BoxGeometry(g.w, g.h, g.d),
                    createLowPolyMaterial(g.color, { roughness: 0.6 })
                ));
                box.position.set(g.x, g.h / 2, g.z);
                box.rotation.y = g.ry;
                const rib = new THREE.Mesh(
                    new THREE.BoxGeometry(g.w + 0.02, g.h + 0.02, 0.06),
                    createLowPolyMaterial(g.ribbon, { roughness: 0.4 })
                );
                box.add(rib);
                treeBodySlot.add(box);
            });

            // 나선형 오색 전구 장식 (18개 — FBX 트리 외곽에도 점등되도록 treeGroup 직속 배치)
            const bulbPalette = [0xff4d6d, 0xffd166, 0x38bdf8, 0x4ade80, 0xfff3b0];
            const bulbGeom = new THREE.SphereGeometry(0.058, 8, 6);
            const totalBulbs = 18;
            for (let i = 0; i < totalBulbs; i++) {
                const u = i / (totalBulbs - 1);
                const y = 0.72 + u * 2.15;
                const radius = 0.96 * (1 - u * 0.72) + 0.05;
                const angle = u * Math.PI * 6.5;
                const c = bulbPalette[i % bulbPalette.length];
                const bMat = new THREE.MeshStandardMaterial({
                    color: c,
                    emissive: c,
                    emissiveIntensity: 0,
                    roughness: 0.25
                });
                const bulb = new THREE.Mesh(bulbGeom, bMat);
                bulb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
                treeBulbMaterials.push({ mat: bMat, mesh: bulb, phase: i * 0.72 });
                treeGroup.add(bulb);
            }

            // 반짝이 모드 전용 스파클 입자 (10개)
            const sparkleGeom = new THREE.OctahedronGeometry(0.048, 0);
            const sparkleColors = [0xfffbeb, 0xfde047, 0xfda4af, 0xbae6fd];
            for (let s = 0; s < 10; s++) {
                const u = s / 9;
                const baseY = 0.95 + u * 2.1;
                const radius = 1.08 * (1 - u * 0.62) + 0.1;
                const angle = s * 1.95;
                const sColor = sparkleColors[s % sparkleColors.length];
                const spMat = new THREE.MeshBasicMaterial({
                    color: sColor,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false,
                    blending: THREE.AdditiveBlending
                });
                const sp = new THREE.Mesh(sparkleGeom, spMat);
                sp.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
                sp.visible = false;
                treeSparkles.push({ mesh: sp, mat: spMat, baseY, phase: s * 0.91 });
                treeGroup.add(sp);
            }

            // 밤바닥 은은한 광채 & 따뜻한 포인트 라이트
            const treeGlowMat = new THREE.MeshBasicMaterial({
                map: softGlowTex,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            });
            treeGlowMaterial = treeGlowMat;
            const treeGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), treeGlowMat);
            treeGlow.rotation.x = -Math.PI / 2;
            treeGlow.position.y = 0.03;
            treeGroup.add(treeGlow);

            const treePoint = new THREE.PointLight(0xffd87a, 0, 11, 1.5);
            treePoint.position.set(0, 1.9, 0);
            treePointLight = treePoint;
            treeGroup.add(treePoint);

            const tToken = treeBuildToken;
            loadGlbModel(
                MODEL_PATHS.christmasTree,
                { width: 2.2, height: 3.35, depth: 2.2 },
                { fitMode: 'contain' }
            ).then((fbxTree) => {
                if (!fbxTree || tToken !== treeBuildToken || decoRoots.christmasTree !== treeGroup) return;
                clearGroup(treeBodySlot);
                treeStarMesh = null;
                treeStarMaterial = null;
                treeBodySlot.add(fbxTree);
            });

            decoGroup.add(treeGroup);
        }

        // 7. 겨울 눈사람 (snowman.fbx 비동기 교체 + 까딱이는 애니메이션 유지)
        if (decos.snowman) {
            const t = decoTransforms.snowman || { pos: { x: 2.8, z: 3.4 }, rot: 0 };
            const snowGroup = new THREE.Group();
            snowGroup.position.set(t.pos.x, 0, t.pos.z);
            snowGroup.rotation.y = t.rot || 0;
            decoRoots.snowman = snowGroup;

            const snowMat = createLowPolyMaterial(0xf8fbff, { roughness: 0.72 });
            const moundMat = createLowPolyMaterial(0xeaf2ff, { roughness: 0.85 });
            const coalMat = createLowPolyMaterial(0x1f2937, { roughness: 0.8 });
            const scarfMat = createLowPolyMaterial(0xdc2626, { roughness: 0.65 });
            const twigMat = createLowPolyMaterial(0x5c3a21, { roughness: 0.9 });

            const bodyPivot = new THREE.Group();
            const snowSlot = new THREE.Group();
            bodyPivot.add(snowSlot);

            const baseMound = enableShadows(new THREE.Mesh(
                new THREE.CylinderGeometry(0.68, 0.84, 0.14, 10),
                moundMat
            ), false, true);
            baseMound.position.y = 0.07;

            const belly = enableShadows(new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 8), snowMat));
            belly.position.y = 0.50;
            belly.scale.set(1.0, 0.88, 1.0);

            const head = enableShadows(new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), snowMat));
            head.position.y = 1.15;

            // 당근 코 & 눈 & 단추
            const carrot = new THREE.Mesh(
                new THREE.ConeGeometry(0.055, 0.28, 6),
                createLowPolyMaterial(0xf97316, { roughness: 0.55 })
            );
            carrot.rotation.x = Math.PI / 2;
            carrot.position.set(0, 1.14, 0.42);

            const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), coalMat);
            eyeL.position.set(-0.12, 1.24, 0.31);
            const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), coalMat);
            eyeR.position.set(0.12, 1.24, 0.31);

            [0.64, 0.50, 0.36].forEach((by, i) => {
                const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), coalMat);
                btn.position.set(0, by, 0.46 + (i === 1 ? 0.04 : 0));
                snowSlot.add(btn);
            });

            // 빨간 목도리 & 늘어진 자락
            const scarf = enableShadows(new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.068, 6, 12), scarfMat));
            scarf.rotation.x = Math.PI / 2;
            scarf.position.y = 0.89;
            const scarfTail = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.06), scarfMat));
            scarfTail.position.set(0.20, 0.72, 0.28);
            scarfTail.rotation.z = -0.18;

            // 중절모 (모자 챙 + 원통 + 빨간 띠)
            const hatGroup = new THREE.Group();
            hatGroup.position.set(0, 1.46, 0);
            hatGroup.rotation.z = -0.08;
            const hatMat = createLowPolyMaterial(0x22272e, { roughness: 0.65 });
            const brim = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 10), hatMat));
            const crown = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.34, 10), hatMat));
            crown.position.y = 0.19;
            const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.07, 10), scarfMat);
            hatBand.position.y = 0.08;
            hatGroup.add(brim, crown, hatBand);

            // 나뭇가지 양팔
            const armL = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.68, 6), twigMat));
            armL.position.set(-0.62, 0.72, 0.05);
            armL.rotation.z = 0.85;
            armL.rotation.y = 0.15;
            const armR = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.68, 6), twigMat));
            armR.position.set(0.62, 0.72, 0.05);
            armR.rotation.z = -0.85;
            armR.rotation.y = -0.15;

            snowSlot.add(baseMound, belly, head, carrot, eyeL, eyeR, scarf, scarfTail, hatGroup, armL, armR);
            snowGroup.add(bodyPivot);
            snowmanRig = { bodyPivot, armR };

            const sToken = snowmanBuildToken;
            loadGlbModel(
                MODEL_PATHS.snowman,
                { width: 1.5, height: 1.65, depth: 1.25 },
                { fitMode: 'contain' }
            ).then((fbxSnowman) => {
                if (!fbxSnowman || sToken !== snowmanBuildToken || decoRoots.snowman !== snowGroup) return;
                clearGroup(snowSlot);
                snowSlot.add(fbxSnowman);
                snowmanRig = { bodyPivot, armR: null };
            });

            decoGroup.add(snowGroup);
        }

        // 8. 고양이 밥그릇 (밥그릇만 마당에 배치되며, 고양이는 울타리 밖에서 별도로 걸어와 자유롭게 배회)
        if (decos.catBowl) {
            const t = decoTransforms.catBowl || { pos: { x: -2.2, z: -0.6 }, rot: 0 };
            const bowlArea = new THREE.Group();
            bowlArea.position.set(t.pos.x, 0, t.pos.z);
            bowlArea.rotation.y = t.rot || 0;
            decoRoots.catBowl = bowlArea;

            // 나무 매트 + 사료 그릇 + 물 그릇
            const matBase = enableShadows(new THREE.Mesh(
                new THREE.BoxGeometry(1.12, 0.04, 0.72),
                createLowPolyMaterial(0xc49563, { roughness: 0.85 })
            ), false, true);
            matBase.position.set(0, 0.02, 0);
            bowlArea.add(matBase);

            const foodBowl = enableShadows(new THREE.Mesh(
                new THREE.CylinderGeometry(0.22, 0.27, 0.14, 10),
                createLowPolyMaterial(0xf472b6, { roughness: 0.55 })
            ));
            foodBowl.position.set(-0.24, 0.09, 0);
            const kibble = enableShadows(new THREE.Mesh(
                new THREE.SphereGeometry(0.17, 8, 6),
                createLowPolyMaterial(0x9a5b13, { roughness: 0.9 })
            ));
            kibble.scale.set(1, 0.45, 1);
            kibble.position.set(-0.24, 0.14, 0);

            const waterBowl = enableShadows(new THREE.Mesh(
                new THREE.CylinderGeometry(0.20, 0.25, 0.13, 10),
                createLowPolyMaterial(0x38bdf8, { roughness: 0.45 })
            ));
            waterBowl.position.set(0.24, 0.085, 0.06);
            const waterSurface = new THREE.Mesh(
                new THREE.CylinderGeometry(0.17, 0.17, 0.02, 10),
                createLowPolyMaterial(0xbae6fd, { roughness: 0.15, transparent: true, opacity: 0.85 })
            );
            waterSurface.position.set(0.24, 0.14, 0.06);
            bowlArea.add(foodBowl, kibble, waterBowl, waterSurface);

            decoGroup.add(bowlArea);
        }
    }

    function pickNextCatPalette(excludeId = lastCatPaletteId) {
        const pool = CAT_COAT_PALETTES.filter((p) => p.id !== excludeId);
        const list = pool.length > 0 ? pool : CAT_COAT_PALETTES;
        return list[Math.floor(Math.random() * list.length)];
    }

    function createFallbackRoamingCat(palette = CAT_COAT_PALETTES[0]) {
        const cat = new THREE.Group();
        const furMain = createLowPolyMaterial(palette.main, { roughness: 0.82 });
        const furCream = createLowPolyMaterial(palette.cream, { roughness: 0.82 });
        const stripeMat = createLowPolyMaterial(palette.stripe, { roughness: 0.85 });
        const earMat = palette.ear ? createLowPolyMaterial(palette.ear, { roughness: 0.82 }) : furMain;
        const pinkMat = createLowPolyMaterial(palette.nose, { roughness: 0.6 });
        const eyeMat = createLowPolyMaterial(0x1f2937, { roughness: 0.2 });

        const bodyPivot = new THREE.Group();
        const body = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.50), furMain));
        body.position.set(0, 0.24, 0);
        const chest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.12), furCream);
        chest.position.set(0, 0.22, 0.22);
        const backStripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.26), stripeMat);
        backStripe.position.set(0, 0.39, -0.02);

        const headPivot = new THREE.Group();
        headPivot.position.set(0, 0.44, 0.22);
        const head = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.26, 0.28), furMain));
        const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.08), furCream);
        muzzle.position.set(0, -0.04, 0.15);
        const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.03), pinkMat);
        nose.position.set(0, -0.01, 0.19);
        const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.03), eyeMat);
        eyeL.position.set(-0.075, 0.03, 0.14);
        const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.03), eyeMat);
        eyeR.position.set(0.075, 0.03, 0.14);

        const earGeom = new THREE.ConeGeometry(0.075, 0.14, 4);
        const earL = enableShadows(new THREE.Mesh(earGeom, earMat));
        earL.position.set(-0.10, 0.18, 0.02);
        earL.rotation.y = Math.PI / 4;
        earL.rotation.z = 0.16;
        const earR = enableShadows(new THREE.Mesh(earGeom, earMat));
        earR.position.set(0.10, 0.18, 0.02);
        earR.rotation.y = Math.PI / 4;
        earR.rotation.z = -0.16;
        headPivot.add(head, muzzle, nose, eyeL, eyeR, earL, earR);

        const legGeo = new THREE.BoxGeometry(0.09, 0.18, 0.09);
        const makeLeg = (lx, lz) => {
            const pivot = new THREE.Group();
            pivot.position.set(lx, 0.18, lz);
            const mesh = enableShadows(new THREE.Mesh(legGeo, furCream));
            mesh.position.y = -0.09;
            pivot.add(mesh);
            bodyPivot.add(pivot);
            return pivot;
        };
        const legFL = makeLeg(-0.10, 0.17);
        const legFR = makeLeg(0.10, 0.17);
        const legBL = makeLeg(-0.10, -0.17);
        const legBR = makeLeg(0.10, -0.17);

        const tailPivot = new THREE.Group();
        tailPivot.position.set(0, 0.30, -0.24);
        const tail1 = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.07), furMain));
        tail1.position.set(0, 0.10, -0.05);
        tail1.rotation.x = -0.45;
        const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.09, 0.072), palette.ear ? earMat : furCream);
        tailTip.position.set(0, 0.21, -0.10);
        tailTip.rotation.x = -0.25;
        tailPivot.add(tail1, tailTip);

        bodyPivot.add(body, chest, backStripe, headPivot, tailPivot);
        cat.add(bodyPivot);
        return {
            cat,
            rig: { bodyPivot, headPivot, tailPivot, legFL, legFR, legBL, legBR }
        };
    }

    function clearCatMeshes() {
        if (roamingCatRoot) {
            clearGroup(roamingCatRoot);
            worldGroup.remove(roamingCatRoot);
            roamingCatRoot = null;
        }
        if (roamingKittenRoot) {
            clearGroup(roamingKittenRoot);
            worldGroup.remove(roamingKittenRoot);
            roamingKittenRoot = null;
        }
        catRig = null;
        kittenRig = null;
        kittenWalkPhase = 0;
        catMixer = null;
        catActions = null;
        decoBuildToken += 1;
    }

    function destroyRoamingCat({ resetVisitCount = true } = {}) {
        clearCatMeshes();
        catAI = null;
        if (resetVisitCount) {
            catVisitCount = 0;
        }
    }

    function isPointBlockedForCat(x, z) {
        return catObstacleBoxes.some(
            (b) => Math.abs(x - b.x) < b.hw && Math.abs(z - b.z) < b.hd
        );
    }

    function resolveCatObstacleOverlap(pos, maxPush = 0.25) {
        const lim = Math.max(2.5, catFieldBounds.yardBound - 0.35);
        for (const b of catObstacleBoxes) {
            if (Math.abs(pos.x - b.x) < b.hw && Math.abs(pos.z - b.z) < b.hd) {
                const margin = 0.08;
                const candidates = [
                    { x: b.x - b.hw - margin, z: pos.z },
                    { x: b.x + b.hw + margin, z: pos.z },
                    { x: pos.x, z: b.z - b.hd - margin },
                    { x: pos.x, z: b.z + b.hd + margin }
                ]
                    .map((c) => ({
                        x: Math.max(-lim, Math.min(lim, c.x)),
                        z: Math.max(-lim, Math.min(lim, c.z)),
                        d: Math.hypot(c.x - pos.x, c.z - pos.z)
                    }))
                    .sort((a, c) => a.d - c.d);

                const best = candidates.find((c) => !isPointBlockedForCat(c.x, c.z)) || candidates[0];
                const dx = best.x - pos.x;
                const dz = best.z - pos.z;
                const d = Math.hypot(dx, dz);
                if (d > 1e-4) {
                    const step = Math.min(d, maxPush);
                    pos.x += (dx / d) * step;
                    pos.z += (dz / d) * step;
                }
            }
        }
    }

    function hasClearCatLine(ax, az, bx, bz) {
        const dist = Math.hypot(bx - ax, bz - az);
        const steps = Math.max(2, Math.ceil(dist / 0.35));
        for (let i = 1; i < steps; i++) {
            const t = i / steps;
            if (isPointBlockedForCat(ax + (bx - ax) * t, az + (bz - az) * t)) {
                return false;
            }
        }
        return true;
    }

    function findCatPath(startX, startZ, goalX, goalZ) {
        if (hasClearCatLine(startX, startZ, goalX, goalZ) && !isPointBlockedForCat(goalX, goalZ)) {
            return [{ x: goalX, z: goalZ }];
        }

        const lim = Math.max(2.5, catFieldBounds.yardBound - 0.45);
        const cell = 0.75;
        const halfN = Math.max(3, Math.floor(lim / cell));
        const size = halfN * 2 + 1;
        const toIdx = (v) => Math.max(0, Math.min(size - 1, Math.round(v / cell) + halfN));
        const toCoord = (idx) => (idx - halfN) * cell;
        const isCellFree = (ix, iz) => {
            if (ix < 0 || iz < 0 || ix >= size || iz >= size) return false;
            return !isPointBlockedForCat(toCoord(ix), toCoord(iz));
        };

        const findNearestFreeCell = (rawIx, rawIz) => {
            if (isCellFree(rawIx, rawIz)) return [rawIx, rawIz];
            for (let r = 1; r <= 4; r++) {
                let best = null;
                let bestD = Infinity;
                for (let dz = -r; dz <= r; dz++) {
                    for (let dx = -r; dx <= r; dx++) {
                        const nx = rawIx + dx;
                        const nz = rawIz + dz;
                        if (isCellFree(nx, nz)) {
                            const d = dx * dx + dz * dz;
                            if (d < bestD) {
                                bestD = d;
                                best = [nx, nz];
                            }
                        }
                    }
                }
                if (best) return best;
            }
            return null;
        };

        const sCell = findNearestFreeCell(toIdx(startX), toIdx(startZ));
        const gCell = findNearestFreeCell(toIdx(goalX), toIdx(goalZ));
        if (!sCell || !gCell) return [{ x: goalX, z: goalZ }];

        const startKey = sCell[1] * size + sCell[0];
        const goalKey = gCell[1] * size + gCell[0];
        const visited = new Uint8Array(size * size);
        const parent = new Int32Array(size * size).fill(-1);
        const queue = [startKey];
        visited[startKey] = 1;

        const dirs = [
            [1, 0], [-1, 0], [0, 1], [0, -1],
            [1, 1], [1, -1], [-1, 1], [-1, -1]
        ];
        let found = false;
        let head = 0;
        while (head < queue.length) {
            const cur = queue[head++];
            if (cur === goalKey) {
                found = true;
                break;
            }
            const cx = cur % size;
            const cz = Math.floor(cur / size);
            for (const [dx, dz] of dirs) {
                const nx = cx + dx;
                const nz = cz + dz;
                if (!isCellFree(nx, nz)) continue;
                if (dx !== 0 && dz !== 0) {
                    if (!isCellFree(cx + dx, cz) || !isCellFree(cx, cz + dz)) continue;
                }
                const nKey = nz * size + nx;
                if (visited[nKey]) continue;
                visited[nKey] = 1;
                parent[nKey] = cur;
                queue.push(nKey);
            }
        }

        if (!found) return [{ x: goalX, z: goalZ }];

        const rawPts = [];
        let trace = goalKey;
        while (trace !== -1 && trace !== startKey) {
            const tx = toCoord(trace % size);
            const tz = toCoord(Math.floor(trace / size));
            rawPts.push({ x: tx, z: tz });
            trace = parent[trace];
        }
        rawPts.reverse();
        if (!isPointBlockedForCat(goalX, goalZ)) {
            rawPts.push({ x: goalX, z: goalZ });
        }

        if (rawPts.length <= 1) return rawPts.length ? rawPts : [{ x: goalX, z: goalZ }];

        // 시야가 트인 불필요한 중간 웨이포인트 축소
        const smoothed = [];
        let anchorX = startX;
        let anchorZ = startZ;
        let i = 0;
        while (i < rawPts.length) {
            let furthest = i;
            for (let j = rawPts.length - 1; j > i; j--) {
                if (hasClearCatLine(anchorX, anchorZ, rawPts[j].x, rawPts[j].z)) {
                    furthest = j;
                    break;
                }
            }
            const nextPt = rawPts[furthest];
            smoothed.push(nextPt);
            anchorX = nextPt.x;
            anchorZ = nextPt.z;
            i = furthest + 1;
        }
        return smoothed.length ? smoothed : [{ x: goalX, z: goalZ }];
    }

    function assignCatRoute(goalPos, usePath = true) {
        if (!catAI || !goalPos) return;
        const pos = roamingCatRoot ? roamingCatRoot.position : { x: 0.3, z: catFieldBounds.gateZ - 1.0 };
        const pts = usePath ? findCatPath(pos.x, pos.z, goalPos.x, goalPos.z) : [{ x: goalPos.x, z: goalPos.z }];
        catAI.finalTarget = { x: goalPos.x, z: goalPos.z };
        catAI.waypoints = pts;
        catAI.target = pts[0];
        catAI.legTimeout = 0;
        catAI.stuckTimer = 0;
        catAI.flippedOnStuck = false;
    }

    function pickCatRoamTarget() {
        const lim = Math.max(2.5, catFieldBounds.yardBound - 0.85);
        for (let attempt = 0; attempt < 24; attempt++) {
            const tx = (Math.random() * 2 - 1) * lim;
            const tz = (Math.random() * 2 - 1) * lim;
            if (!isPointBlockedForCat(tx, tz)) {
                return { x: tx, z: tz };
            }
        }
        return { x: 0.3, z: Math.min(lim, catFieldBounds.gateZ - 1.6) };
    }

    function getBowlStandPos() {
        const lim = Math.max(2.5, catFieldBounds.yardBound - 0.55);
        const offsets = [
            { dx: 0.62, dz: 0.32 },
            { dx: -0.62, dz: 0.32 },
            { dx: 0, dz: 0.68 },
            { dx: 0, dz: -0.68 },
            { dx: 0.62, dz: -0.32 },
            { dx: -0.62, dz: -0.32 },
            { dx: 0.85, dz: 0 },
            { dx: -0.85, dz: 0 },
            { dx: 0, dz: 0.9 },
            { dx: 0, dz: -0.9 }
        ];
        for (const o of offsets) {
            const px = Math.max(-lim, Math.min(lim, catBowlWorldPos.x + o.dx));
            const pz = Math.max(-lim, Math.min(lim, catBowlWorldPos.z + o.dz));
            if (!isPointBlockedForCat(px, pz)) return { x: px, z: pz };
        }
        return {
            x: Math.max(-lim, Math.min(lim, catBowlWorldPos.x + 0.58)),
            z: Math.max(-lim, Math.min(lim, catBowlWorldPos.z + 0.25))
        };
    }

    function getFirepitWarmSpot() {
        const lim = Math.max(2.5, catFieldBounds.yardBound - 0.6);
        const offsets = [
            { dx: 0.9, dz: 1.8 },
            { dx: -0.65, dz: 1.85 },
            { dx: 1.85, dz: 0.55 },
            { dx: 1.85, dz: -0.65 },
            { dx: 0.35, dz: -1.8 },
            { dx: -1.8, dz: 0.7 },
            { dx: -1.8, dz: -0.75 },
            { dx: -0.8, dz: -1.8 }
        ];
        // 매번 화로대 주위의 다른 따뜻한 자리를 고르기 위해 순환 오프셋 적용
        const startIdx = Math.floor(Math.random() * offsets.length);
        for (let k = 0; k < offsets.length; k++) {
            const o = offsets[(startIdx + k) % offsets.length];
            const px = Math.max(-lim, Math.min(lim, firepitWorldPos.x + o.dx));
            const pz = Math.max(-lim, Math.min(lim, firepitWorldPos.z + o.dz));
            if (!isPointBlockedForCat(px, pz)) return { x: px, z: pz };
        }
        return pickCatRoamTarget();
    }

    function spawnRoamingCatOutside() {
        clearCatMeshes();
        catVisitCount += 1;

        const palette = pickNextCatPalette();
        lastCatPaletteId = palette.id;

        const root = new THREE.Group();
        const spawnX = 0.3 + (Math.random() - 0.5) * 0.6;
        const spawnZ = catFieldBounds.gateZ + 1.05;
        root.position.set(spawnX, -0.35, spawnZ);
        root.rotation.y = Math.PI; // 안쪽(-Z)을 바라보고 입장
        worldGroup.add(root);
        roamingCatRoot = root;

        const fallback = createFallbackRoamingCat(palette);
        root.add(fallback.cat);
        catRig = fallback.rig;

        // 재방문 시(2번째 방문 확정, 이후 약 45% 확률) 아기 고양이를 데려옴
        const bringKitten = catVisitCount >= 2 && (catVisitCount === 2 || Math.random() < 0.45);
        if (bringKitten) {
            const kittenPalette = Math.random() < 0.7 ? palette : pickNextCatPalette(palette.id);
            const kRoot = new THREE.Group();
            kRoot.scale.setScalar(0.56);
            kRoot.position.set(spawnX + 0.28, -0.35, spawnZ + 0.45);
            kRoot.rotation.y = Math.PI;
            worldGroup.add(kRoot);
            roamingKittenRoot = kRoot;

            const kFallback = createFallbackRoamingCat(kittenPalette);
            kRoot.add(kFallback.cat);
            kittenRig = kFallback.rig;
            kittenWalkPhase = 0;
        }

        catAI = {
            state: 'enter_gate', // enter_gate | to_bowl | eating | roam_walk | roam_idle | leave_gate | leave_out | away
            target: { x: 0.3, z: catFieldBounds.gateZ - 1.0 },
            finalTarget: { x: 0.3, z: catFieldBounds.gateZ - 1.0 },
            waypoints: [{ x: 0.3, z: catFieldBounds.gateZ - 1.0 }],
            timer: 0,
            stayTimer: 26 + Math.random() * 12, // 마당에 머무는 시간(초) 경과 시 대문 밖으로 퇴장
            legTimeout: 0,
            stuckTimer: 0,
            flippedOnStuck: false,
            kittenStuckTimer: 0,
            mamaTrail: [{ x: spawnX, z: catFieldBounds.gateZ - 0.6 }],
            mamaExited: false,
            exitWaitTimer: 0,
            steerSign: Math.random() < 0.5 ? 1 : -1,
            walkPhase: 0,
            currentAnim: 'walk'
        };

        const token = decoBuildToken;
        loadGlbModel(MODEL_PATHS.cat, { width: 0.72, height: 0.68, depth: 0.85 }, { fitMode: 'contain' }).then((glbCat) => {
            if (!glbCat || token !== decoBuildToken || !roamingCatRoot) return;
            clearGroup(roamingCatRoot);
            roamingCatRoot.add(glbCat);
            catRig = null;
            const clips = glbCat.userData.animations;
            if (Array.isArray(clips) && clips.length > 0) {
                const mixer = new THREE.AnimationMixer(glbCat);
                const walkClip = clips.find((c) => /walk|run|trot|move/i.test(c.name)) || clips[0];
                const idleClip = clips.find((c) => /idle|sit|stand|rest/i.test(c.name)) || clips[0];
                const walkAct = mixer.clipAction(walkClip);
                const idleAct = mixer.clipAction(idleClip);
                walkAct.play();
                if (idleAct !== walkAct) {
                    idleAct.stop();
                }
                catMixer = mixer;
                catActions = { walkAct, idleAct };
            }
        });
    }

    function stepCatToward(pos, targetX, targetZ, speed, safeDt, steerSign = 1, avoidObstacles = true) {
        if (avoidObstacles) {
            resolveCatObstacleOverlap(pos, Math.max(0.12, speed * safeDt * 1.8));
        }

        const dx = targetX - pos.x;
        const dz = targetZ - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 1e-4) return { movedX: 0, movedZ: 0 };

        const step = Math.min(dist, speed * safeDt);
        const ux = dx / dist;
        const uz = dz / dist;
        let moveX = ux * step;
        let moveZ = uz * step;

        const yardLim = Math.max(2.5, catFieldBounds.yardBound - 0.35);
        const isStepBlocked = (nx, nz) => {
            if (Math.abs(nx) > yardLim || nz < -yardLim || nz > yardLim) return true;
            return isPointBlockedForCat(nx, nz);
        };

        const look = Math.min(dist, Math.max(step, 0.24));
        if (avoidObstacles && (isStepBlocked(pos.x + moveX, pos.z + moveZ) || isStepBlocked(pos.x + ux * look, pos.z + uz * look))) {
            const tryAngles = [
                steerSign * 0.55,
                -steerSign * 0.55,
                steerSign * 1.05,
                -steerSign * 1.05,
                steerSign * 1.55,
                -steerSign * 1.55,
                steerSign * 2.1,
                -steerSign * 2.1,
                steerSign * 2.65,
                -steerSign * 2.65
            ];
            let found = false;
            for (const ang of tryAngles) {
                const ca = Math.cos(ang);
                const sa = Math.sin(ang);
                const ax = ux * ca - uz * sa;
                const az = ux * sa + uz * ca;
                if (!isStepBlocked(pos.x + ax * step, pos.z + az * step) && !isStepBlocked(pos.x + ax * look, pos.z + az * look)) {
                    moveX = ax * step;
                    moveZ = az * step;
                    found = true;
                    break;
                }
            }
            // 축별 벽 슬라이딩 폴백 (X 또는 Z 한 방향만 허용될 때 미끄러져 통과)
            if (!found) {
                if (Math.abs(ux) > 0.15 && !isStepBlocked(pos.x + Math.sign(ux) * step, pos.z)) {
                    moveX = Math.sign(ux) * step;
                    moveZ = 0;
                    found = true;
                } else if (Math.abs(uz) > 0.15 && !isStepBlocked(pos.x, pos.z + Math.sign(uz) * step)) {
                    moveX = 0;
                    moveZ = Math.sign(uz) * step;
                    found = true;
                }
            }
            if (!found) {
                moveX = 0;
                moveZ = 0;
            }
        }

        pos.x += moveX;
        pos.z += moveZ;
        if (avoidObstacles) {
            pos.x = Math.max(-yardLim, Math.min(yardLim, pos.x));
            pos.z = Math.max(-yardLim, Math.min(yardLim, pos.z));
        }
        return { movedX: moveX, movedZ: moveZ };
    }

    function buildCatObstacles(viewState) {
        const list = [];
        const tier = viewState.tier || 1;
        const cabinSize = CABIN_TARGET_SIZE_BY_TIER[tier] || CABIN_TARGET_SIZE_BY_TIER[1];
        const cp = viewState.cabinPos || { x: 0.2, z: -2.5 };
        const cr = viewState.cabinRot || 0;
        const cRot = Math.round(cr / (Math.PI / 2)) % 2 !== 0;
        list.push({
            x: cp.x,
            z: cp.z,
            hw: (cRot ? cabinSize.depth : cabinSize.width) / 2 + 0.35,
            hd: (cRot ? cabinSize.width : cabinSize.depth) / 2 + 0.35
        });

        const gp = viewState.gardenPos || { x: -3.4, z: 4.7 };
        const gr = viewState.gardenRot || 0;
        const gRot = Math.round(gr / (Math.PI / 2)) % 2 !== 0;
        list.push({
            x: gp.x,
            z: gp.z,
            hw: (gRot ? 4.16 : 4.75) / 2 + 0.3,
            hd: (gRot ? 4.75 : 4.16) / 2 + 0.3
        });

        const dt = viewState.decoTransforms || {};
        const decos = viewState.decorations || {};
        const decoFootprints = {
            firepit: [3.0, 2.8],
            jangdokdae: [2.6, 2.3],
            pyeongsang: [2.8, 2.4],
            puppy: [2.0, 2.4],
            christmasTree: [2.2, 2.2],
            snowman: [1.8, 1.8]
        };
        Object.entries(decoFootprints).forEach(([id, [w, d]]) => {
            if (!decos[id] || !dt[id] || !dt[id].pos) return;
            const rot = dt[id].rot || 0;
            const r90 = Math.round(rot / (Math.PI / 2)) % 2 !== 0;
            list.push({
                x: dt[id].pos.x,
                z: dt[id].pos.z,
                hw: (r90 ? d : w) / 2 + 0.25,
                hd: (r90 ? w : d) / 2 + 0.25
            });
        });
        return list;
    }

    function syncRoamingCat(viewState) {
        const lv = Math.max(0, Math.floor(viewState.fieldLevel || 0));
        catFieldBounds = { yardBound: 7.1 + lv * 1.0, gateZ: 7.4 + lv * 1.0 };
        catObstacleBoxes = buildCatObstacles(viewState);

        const bowlTr = (viewState.decoTransforms && viewState.decoTransforms.catBowl) || { pos: { x: -2.2, z: -0.6 } };
        catBowlWorldPos = { x: bowlTr.pos.x, z: bowlTr.pos.z };

        firepitActive = Boolean(viewState.decorations && viewState.decorations.firepit);
        const fireTr = (viewState.decoTransforms && viewState.decoTransforms.firepit) || { pos: { x: -4.0, z: 1.6 } };
        firepitWorldPos = { x: fireTr.pos.x, z: fireTr.pos.z };

        const viewKey = `${viewState.ownerName || ''}|${viewState.farmTitle || ''}`;
        if (lastRoamingViewKey && lastRoamingViewKey !== viewKey) {
            destroyRoamingCat();
        }
        lastRoamingViewKey = viewKey;

        const hasBowl = Boolean(viewState.decorations && viewState.decorations.catBowl);
        catBowlActive = hasBowl;
        if (hasBowl) {
            if (!catAI) {
                spawnRoamingCatOutside();
            } else if (catAI.state === 'leave_gate' || catAI.state === 'leave_out') {
                if (roamingCatRoot) roamingCatRoot.visible = true;
                catAI.mamaExited = false;
                catAI.exitWaitTimer = 0;
                catAI.state = 'to_bowl';
                assignCatRoute(getBowlStandPos(), true);
                catAI.stayTimer = Math.max(catAI.stayTimer, 18);
            } else if (roamingCatRoot && (catAI.state === 'to_bowl' || catAI.state === 'to_firepit' || catAI.state === 'roam_walk')) {
                resolveCatObstacleOverlap(roamingCatRoot.position, 0.8);
                if (catAI.finalTarget) {
                    assignCatRoute(catAI.finalTarget, true);
                }
            }
        } else if (catAI) {
            if (catAI.state === 'away') {
                destroyRoamingCat();
            } else if (roamingCatRoot && catAI.state !== 'leave_gate' && catAI.state !== 'leave_out') {
                catAI.state = 'leave_gate';
                assignCatRoute({ x: 0.3, z: catFieldBounds.gateZ - 0.9 }, true);
            }
        }
    }

    /**
     * 복수 배치 가능한 조명(볼라드 바닥등, 가로등, 캠핑 랜턴)을 생성합니다.
     * @param {Array} placedLights 배치된 조명 목록
     */
    function buildPlacedLights(placedLights = []) {
        clearGroup(lightGroup);
        lightMeshes = {};
        placedLightControls = [];
        const MAX_EXTRA_POINT_LIGHTS = 6;
        const MAX_SPOT_LIGHTS = 4;
        let usedPointLights = 0;
        let usedSpotLights = 0;

        (placedLights || []).forEach((item) => {
            if (!item || !item.pos) return;
            const group = new THREE.Group();
            group.position.set(item.pos.x, 0, item.pos.z);
            group.rotation.y = item.rot || 0;
            const brightness = typeof item.brightness === 'number' && Number.isFinite(item.brightness)
                ? Math.max(0, Math.min(2, item.brightness))
                : 1;
            let bulbMatRef = null;
            let bulbScaleRef = 1.0;
            let glowMatRef = null;
            let glowScaleRef = 0.78;
            let beamMatRef = null;
            let pointLightRef = null;
            let spotLightRef = null;
            let maxIntensityRef = 0;

            if (item.type === 'groundLights') {
                // 레퍼런스 이미지 스타일: 아담한 1구 모던 원통형 볼라드 정원등
                const bodyMat = createLowPolyMaterial(0x262b30, { roughness: 0.65, metalness: 0.25, flatShading: false });
                const capMat = createLowPolyMaterial(0x181b1f, { roughness: 0.55, metalness: 0.3, flatShading: false });
                const diffuserMat = new THREE.MeshStandardMaterial({
                    color: 0xfefce8,
                    emissive: 0xffe8b0,
                    emissiveIntensity: 0,
                    roughness: 0.2
                });
                bulbMatRef = diffuserMat;

                const body = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.30, 14), bodyMat));
                body.position.y = 0.15;
                const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.28, 14), diffuserMat);
                diffuser.position.y = 0.44;
                const cap = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.032, 14), capMat));
                cap.position.y = 0.596;

                const glowMat = new THREE.MeshBasicMaterial({
                    map: softGlowTex,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false,
                    blending: THREE.AdditiveBlending
                });
                glowMatRef = glowMat;
                glowScaleRef = 0.39;
                bulbScaleRef = 0.5;
                const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), glowMat);
                glow.rotation.x = -Math.PI / 2;
                glow.position.y = 0.025;

                group.add(body, diffuser, cap, glow);

                if (usedPointLights < MAX_EXTRA_POINT_LIGHTS) {
                    const pt = new THREE.PointLight(0xffe6b3, 0, 5.5, 1.8);
                    pt.position.y = 0.45;
                    group.add(pt);
                    pointLightRef = pt;
                    maxIntensityRef = 0.82;
                    usedPointLights += 1;
                }
            } else if (item.type === 'gardenLamp') {
                const ironMat = createLowPolyMaterial(0x1f2937, { roughness: 0.45, metalness: 0.35 });
                const base = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.24, 8), ironMat));
                base.position.y = 0.12;
                const pole = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.35, 8), ironMat));
                pole.position.y = 1.3;
                const collar = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.1, 0.12, 6), ironMat));
                collar.position.y = 2.42;

                const glassMat = new THREE.MeshStandardMaterial({
                    color: 0xfff7d6,
                    emissive: 0xffcb70,
                    emissiveIntensity: 0,
                    roughness: 0.25
                });
                bulbMatRef = glassMat;

                const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 6), glassMat);
                glass.position.y = 2.64;
                const cap = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 6), ironMat));
                cap.position.y = 2.94;

                const glowMat = new THREE.MeshBasicMaterial({
                    map: softGlowTex,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false,
                    blending: THREE.AdditiveBlending
                });
                glowMatRef = glowMat;
                glowScaleRef = 0.95;
                bulbScaleRef = 1.35;
                const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), glowMat);
                glow.rotation.x = -Math.PI / 2;
                glow.position.y = 0.025;

                group.add(base, pole, collar, glass, cap, glow);

                if (usedPointLights < MAX_EXTRA_POINT_LIGHTS) {
                    const lampLight = new THREE.PointLight(0xffcb70, 0, 14, 1.45);
                    lampLight.position.set(0, 2.5, 0);
                    group.add(lampLight);
                    pointLightRef = lampLight;
                    maxIntensityRef = 4.8;
                    usedPointLights += 1;
                }
            } else if (item.type === 'campfireLantern') {
                const darkIron = createLowPolyMaterial(0x27272a, { roughness: 0.5, metalness: 0.3 });
                const brassMat = createLowPolyMaterial(0xb45309, { roughness: 0.35, metalness: 0.45 });

                const foot = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.08, 6), darkIron));
                foot.position.y = 0.04;
                const vPole = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.85, 6), darkIron));
                vPole.position.y = 0.96;
                const arm = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.04), darkIron));
                arm.position.set(0.18, 1.86, 0);
                const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), darkIron);
                hook.position.set(0.32, 1.78, 0);

                const lanternGlowMat = new THREE.MeshStandardMaterial({
                    color: 0xffedd5,
                    emissive: 0xffa94d,
                    emissiveIntensity: 0,
                    roughness: 0.25
                });
                bulbMatRef = lanternGlowMat;

                const lTop = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.1, 8), brassMat));
                lTop.position.set(0.32, 1.68, 0);
                const lGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 8), lanternGlowMat);
                lGlass.position.set(0.32, 1.54, 0);
                const lBot = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.08, 8), brassMat));
                lBot.position.set(0.32, 1.4, 0);

                const glowMat = new THREE.MeshBasicMaterial({
                    map: softGlowTex,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false,
                    blending: THREE.AdditiveBlending
                });
                glowMatRef = glowMat;
                const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), glowMat);
                glow.rotation.x = -Math.PI / 2;
                glow.position.set(0.2, 0.025, 0);

                group.add(foot, vPole, arm, hook, lTop, lGlass, lBot, glow);

                if (usedPointLights < MAX_EXTRA_POINT_LIGHTS) {
                    const lanternLight = new THREE.PointLight(0xffa94d, 0, 9.5, 1.6);
                    lanternLight.position.set(0.32, 1.55, 0);
                    group.add(lanternLight);
                    pointLightRef = lanternLight;
                    maxIntensityRef = 2.6;
                    usedPointLights += 1;
                }
            } else if (item.type === 'pinpointSpot') {
                // 45도 상단을 비춰 농막 외벽·지붕을 강조하는 조경 핀포인트 스팟 조명 (-Z 전방 45° 상향)
                const bodyMat = createLowPolyMaterial(0x1f2937, { roughness: 0.45, metalness: 0.35, flatShading: false });
                const hoodMat = createLowPolyMaterial(0x111827, { roughness: 0.4, metalness: 0.4, flatShading: false });
                const bronzeMat = createLowPolyMaterial(0x92400e, { roughness: 0.35, metalness: 0.5, flatShading: false });

                const base = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 12), bodyMat));
                base.position.y = 0.025;
                const stem = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.14, 10), bodyMat));
                stem.position.y = 0.11;
                const yoke = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.045), bodyMat));
                yoke.position.y = 0.19;

                const headPivot = new THREE.Group();
                headPivot.position.set(0, 0.22, 0);
                headPivot.rotation.x = -Math.PI / 4; // -Z 전방 45도 위쪽 방향

                const barrel = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.07, 0.24, 14), hoodMat));
                const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.091, 0.091, 0.024, 14), bronzeMat);
                bezel.position.y = 0.112;

                const lensMat = new THREE.MeshStandardMaterial({
                    color: 0xfef3c7,
                    emissive: 0xffd78c,
                    emissiveIntensity: 0,
                    roughness: 0.28
                });
                bulbMatRef = lensMat;

                const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.016, 14), lensMat);
                lens.position.y = 0.12;

                const beamMat = new THREE.MeshBasicMaterial({
                    map: spotBeamTex,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false,
                    blending: THREE.AdditiveBlending,
                    side: THREE.DoubleSide
                });
                beamMatRef = beamMat;
                const beamCone = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.08, 2.2, 16, 1, true), beamMat);
                beamCone.position.y = 1.225;

                headPivot.add(barrel, bezel, lens, beamCone);

                const splashMat = new THREE.MeshBasicMaterial({
                    map: softGlowTex,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false,
                    blending: THREE.AdditiveBlending
                });
                glowMatRef = splashMat;
                glowScaleRef = 0.28;
                const splash = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), splashMat);
                splash.rotation.x = -Math.PI / 2;
                splash.position.set(0, 0.025, -0.25);

                group.add(base, stem, yoke, headPivot, splash);

                if (usedSpotLights < MAX_SPOT_LIGHTS) {
                    const spot = new THREE.SpotLight(0xffdfa8, 0, 16, Math.PI / 4.2, 0.92, 1.55);
                    spot.position.set(0, 0.26, -0.05);
                    spot.target.position.set(0, 3.26, -3.05);
                    group.add(spot, spot.target);
                    spotLightRef = spot;
                    maxIntensityRef = 3.4;
                    usedSpotLights += 1;
                }
            }

            placedLightControls.push({
                id: item.id,
                brightness,
                bulbMat: bulbMatRef,
                bulbScale: bulbScaleRef,
                glowMat: glowMatRef,
                glowScale: glowScaleRef,
                beamMat: beamMatRef,
                pointLight: pointLightRef,
                spotLight: spotLightRef,
                maxIntensity: maxIntensityRef
            });
            lightGroup.add(group);
            lightMeshes[item.id] = group;
        });
    }

    function getCropTypeById(cropId) {
        return CROP_TYPES.find((c) => c.id === cropId) || CROP_TYPES[0];
    }

    function applyCropVisualToPlot(plotData, cropType) {
        plotData.type = cropType;
        plotData.markerBaseY = 0.88;
        plotData.visualSlot.clear();
        plotData.visualSlot.add(createPlaceholderCrop(cropType));

        const token = ++cropLoadSeq;
        plotData.loadToken = token;

        if (cropType.modelUrl) {
            loadGlbModel(
                cropType.modelUrl,
                { width: 0.78, height: 0.78, depth: 0.78 },
                { fitMode: 'contain' }
            ).then((glbCrop) => {
                if (!glbCrop || plotData.loadToken !== token) return;
                plotData.visualSlot.clear();
                plotData.visualSlot.add(glbCrop);
                const nSize = glbCrop.userData.normalizedSize;
                if (nSize && nSize.y > 0) {
                    plotData.markerBaseY = nSize.y + 0.28;
                }
            });
        }
    }

    /**
     * 3x3 텃밭 그리드와 작물 슬롯을 생성합니다.
     * 각 줄(row 0~2)에 설정된 작물을 배치합니다.
     */
    function buildVegetableGarden() {
        const gBase = new THREE.Group();
        gBase.position.set(currentGardenPos.x, 0, currentGardenPos.z);
        gardenRoot = gBase;

        const borderMat = createLowPolyMaterial(0x8c5c32);
        const soilBase = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.24, 3.9), createLowPolyMaterial(0x5e3c23)), false, true);
        soilBase.position.y = 0.12;
        gBase.add(soilBase);

        const bTop = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.3, 0.16), borderMat));
        bTop.position.set(0, 0.15, -2.0);
        const bBot = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.3, 0.16), borderMat));
        bBot.position.set(0, 0.15, 2.0);
        const bLeft = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 4.16), borderMat));
        bLeft.position.set(-2.3, 0.15, 0);
        const bRight = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 4.16), borderMat));
        bRight.position.set(2.3, 0.15, 0);
        gBase.add(bTop, bBot, bLeft, bRight);

        cropPlots.length = 0;

        for (let row = 0; row < 3; row++) {
            const cropType = getCropTypeById(currentRowCropIds[row]);
            for (let col = 0; col < 3; col++) {
                const px = (col - 1) * 1.35;
                const pz = (row - 1) * 1.15;

                const mound = enableShadows(
                    new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 0.85), createLowPolyMaterial(0x4a2f1b)),
                    false,
                    true
                );
                mound.position.set(px, 0.26, pz);
                gBase.add(mound);

                const cropGroup = new THREE.Group();
                cropGroup.position.set(px, 0.33, pz);

                // 실제 작물 메쉬(Placeholder 또는 .glb)가 들어가는 슬롯
                const visualSlot = new THREE.Group();
                cropGroup.add(visualSlot);

                // 수확 가능 표시용 반짝이 별
                const readyMarker = new THREE.Mesh(
                    new THREE.OctahedronGeometry(0.14, 0),
                    new THREE.MeshBasicMaterial({ color: 0xfde047 })
                );
                readyMarker.position.y = 0.85;
                readyMarker.visible = false;
                cropGroup.add(readyMarker);

                // 모바일/데스크톱 공용 터치 히트박스
                const hitBox = new THREE.Mesh(
                    new THREE.BoxGeometry(1.1, 1.1, 0.95),
                    new THREE.MeshBasicMaterial({ visible: false })
                );
                hitBox.position.y = 0.45;
                cropGroup.add(hitBox);

                const initialProgress = row === 0 ? 1.0 : Math.random() * 0.75 + 0.15;
                const plotData = {
                    row,
                    group: cropGroup,
                    visualSlot,
                    hitBox,
                    readyMarker,
                    markerBaseY: 0.88,
                    type: cropType,
                    progress: initialProgress,
                    ready: initialProgress >= 1.0,
                    loadToken: 0
                };
                hitBox.userData.plot = plotData;
                cropPlots.push(plotData);
                gBase.add(cropGroup);

                applyCropVisualToPlot(plotData, cropType);
            }
        }

        gardenGroup.add(gBase);
    }

    function setSeason(seasonId) {
        currentSeason = seasonId;
    }

    function setGardenRows(rowCropIds, { resetChangedRows = true } = {}) {
        if (!Array.isArray(rowCropIds) || rowCropIds.length < 3) return;
        const nextIds = [0, 1, 2].map((r) => getCropTypeById(rowCropIds[r]).id);

        for (let r = 0; r < 3; r++) {
            const nextCrop = getCropTypeById(nextIds[r]);
            const changed = currentRowCropIds[r] !== nextCrop.id;
            currentRowCropIds[r] = nextCrop.id;

            cropPlots.forEach((plot) => {
                if (plot.row !== r) return;
                if (changed || plot.type.id !== nextCrop.id) {
                    applyCropVisualToPlot(plot, nextCrop);
                    if (resetChangedRows) {
                        plot.progress = 0.1;
                        plot.ready = false;
                    }
                }
            });
        }
    }

    /**
     * 창문 발광, 실내 PointLight, 감성 알전구, 화로대 불빛 세기를 시간대에 맞춰 갱신합니다.
     * @param {number} lightFactor 점등 계수 (0~1)
     * @param {number} elapsed 경과 시간(초)
     */
    function updateLighting(lightFactor, elapsed = 0) {
        windowMaterials.forEach((mat) => {
            mat.emissiveIntensity = lightFactor * 1.65;
        });
        if (hutInteriorLight) {
            hutInteriorLight.intensity = lightFactor * 4.5;
        }

        bulbMaterials.forEach((mat) => {
            mat.emissiveIntensity = lightFactor * 2.2;
        });
        if (stringLightPoint) {
            stringLightPoint.intensity = lightFactor * 3.2;
        }
        extraLights.forEach(({ light, maxIntensity }) => {
            light.intensity = lightFactor * maxIntensity;
        });
        groundGlowMats.forEach((mat) => {
            mat.opacity = lightFactor * 0.78;
        });
        placedLightControls.forEach((entry) => {
            const eff = lightFactor * entry.brightness;
            if (entry.bulbMat) {
                entry.bulbMat.emissiveIntensity = eff * 2.2 * (entry.bulbScale ?? 1);
            }
            if (entry.glowMat) {
                entry.glowMat.opacity = Math.min(1, eff * (entry.glowScale || 0.78));
            }
            if (entry.beamMat) {
                entry.beamMat.opacity = Math.min(0.36, eff * 0.18);
            }
            if (entry.pointLight) {
                entry.pointLight.intensity = eff * entry.maxIntensity;
            }
            if (entry.spotLight) {
                entry.spotLight.intensity = eff * entry.maxIntensity;
            }
        });
        const treeBaseFactor = treeTwinkleEnabled ? Math.max(lightFactor, 0.42) : lightFactor;
        treeBulbMaterials.forEach(({ mat, mesh, phase }) => {
            if (treeTwinkleEnabled) {
                const wave = 0.5 + 0.5 * Math.sin(elapsed * 6.5 + phase * 1.9);
                const burst = Math.pow(wave, 2.1);
                mat.emissiveIntensity = treeBaseFactor * (0.45 + 4.4 * burst);
                if (mesh) mesh.scale.setScalar(0.9 + 0.42 * burst);
            } else {
                mat.emissiveIntensity = lightFactor * 2.2;
                if (mesh) mesh.scale.setScalar(1.0);
            }
        });
        if (treeStarMaterial) {
            treeStarMaterial.emissiveIntensity = treeTwinkleEnabled
                ? treeBaseFactor * (1.7 + 1.5 * Math.sin(elapsed * 5.4))
                : lightFactor * 2.1;
        }
        if (treeStarMesh) {
            treeStarMesh.rotation.y = elapsed * (treeTwinkleEnabled ? 2.1 : 0.9);
        }
        if (treeGlowMaterial) {
            treeGlowMaterial.opacity = treeTwinkleEnabled
                ? Math.min(1, treeBaseFactor * (0.68 + 0.25 * Math.sin(elapsed * 4.5)))
                : lightFactor * 0.78;
        }
        if (treePointLight) {
            treePointLight.intensity = treeTwinkleEnabled
                ? treeBaseFactor * (2.8 + 1.4 * Math.sin(elapsed * 4.8))
                : lightFactor * 3.4;
        }
        treeSparkles.forEach((sp) => {
            sp.mesh.visible = treeTwinkleEnabled;
            if (!treeTwinkleEnabled) return;
            const wave = 0.5 + 0.5 * Math.sin(elapsed * 7.2 + sp.phase);
            const burst = Math.pow(wave, 3.0);
            sp.mat.opacity = 0.15 + 0.85 * burst;
            sp.mesh.scale.setScalar(0.5 + 0.9 * burst);
            sp.mesh.position.y = sp.baseY + Math.sin(elapsed * 3.0 + sp.phase) * 0.06;
            sp.mesh.rotation.y = elapsed * 3.5 + sp.phase;
        });

        if (fireEffectRig) {
            fireEffectRig.updateLighting(lightFactor, elapsed, {
                baseIntensity: 0.5,
                maxNightIntensity: 5.2
            });
        } else {
            const flicker = 1 + Math.sin(elapsed * 14) * 0.12 + Math.cos(elapsed * 23) * 0.08;
            if (fireLight) {
                fireLight.intensity = (0.5 + lightFactor * 5.2) * flicker;
            }
            fireMeshes.forEach((f) => {
                const sc = (0.65 + lightFactor * 0.55) * (0.9 + Math.sin(elapsed * 12 + f.userData.phase) * 0.15);
                f.scale.set(sc, sc * 1.1, sc);
                f.rotation.y = elapsed * 2 + f.userData.phase;
            });
        }
    }

    function buildPathTiles(tiles) {
        clearGroup(tileGroup);
        tileMeshes = {};
        (tiles || DEFAULT_PATH_TILES).forEach((tile) => {
            const stone = enableShadows(
                new THREE.Mesh(sharedTileGeo, sharedTileMat),
                false,
                true
            );
            stone.position.set(tile.pos.x, 0.04, tile.pos.z);
            stone.rotation.y = tile.rot || 0;
            tileGroup.add(stone);
            tileMeshes[tile.id] = stone;
        });
    }

    /**
     * 현재 농막 상태(티어/색상/위치/꾸미기/바닥 타일)에 맞춰 3D 오브젝트를 재구성합니다.
     * @param {object} viewState 현재 표시 중인 농막 상태
     * @param {number} currentTimeValue 현재 시간 값 (0~1)
     */
    function rebuildFarmVisuals(viewState, currentTimeValue = 0) {
        firepitBuildToken += 1;
        treeBuildToken += 1;
        snowmanBuildToken += 1;
        clearGroup(hutGroup);
        clearGroup(decoGroup);
        windowMaterials = [];
        bulbMaterials = [];
        fireMeshes = [];
        embers = [];
        smokePuffs = [];
        puppyRig = null;
        snowmanRig = null;
        hutInteriorLight = null;
        fireLight = null;
        fireEffectRig = null;
        stringLightPoint = null;
        stringLightStrands = [];
        extraLights = [];
        groundGlowMats = [];
        placedLightControls = [];
        treeBulbMaterials = [];
        treeStarMesh = null;
        treeStarMaterial = null;
        treePointLight = null;
        treeGlowMaterial = null;
        treeSparkles = [];
        treeTwinkleEnabled = Boolean(viewState.treeTwinkle);
        hutBase = null;
        decoRoots = {};

        const cabinPos = viewState.cabinPos || { x: 0.2, z: -2.5 };
        const gardenPos = viewState.gardenPos || { x: -3.4, z: 4.7 };
        const gardenRot = viewState.gardenRot || 0;
        currentGardenPos = { ...gardenPos };

        if (gardenRoot) {
            gardenRoot.position.set(gardenPos.x, 0, gardenPos.z);
            gardenRoot.rotation.y = gardenRot;
        }

        buildNongmak(viewState, currentTimeValue);
        buildDecorations(viewState.decorations, cabinPos, viewState.decoTransforms || {});
        syncRoamingCat(viewState);
        buildPathTiles(viewState.pathTiles || DEFAULT_PATH_TILES);
        buildPlacedLights(viewState.placedLights || []);
        if (Array.isArray(viewState.gardenRows)) {
            setGardenRows(viewState.gardenRows, { resetChangedRows: false });
        }

        const lightFactor = Math.min(1, Math.max(0, (currentTimeValue - 0.32) / 0.45));
        updateLighting(lightFactor, 0);
    }

    /**
     * 배치 이동/회전 시 메쉬를 재생성하지 않고 위치·회전 Transform만 초경량 갱신합니다.
     */
    function updatePlacementTransforms(
        cabinPos,
        cabinRot,
        gardenPos,
        gardenRot,
        decoTransforms = null,
        pathTiles = null,
        placedLights = null
    ) {
        if (hutBase && cabinPos) {
            hutBase.position.set(cabinPos.x, 0, cabinPos.z);
            hutBase.rotation.y = cabinRot || 0;
            if (stringLightStrands.length > 0) {
                const rot = cabinRot || 0;
                const cosR = Math.cos(rot);
                const sinR = Math.sin(rot);
                stringLightStrands.forEach(({ line, bulbs, pEnd, count, cabinOffset }) => {
                    const sx = cabinPos.x + cabinOffset.dx * cosR + cabinOffset.dz * sinR;
                    const sy = cabinOffset.y;
                    const sz = cabinPos.z - cabinOffset.dx * sinR + cabinOffset.dz * cosR;
                    const posAttr = line.geometry.getAttribute('position');
                    if (posAttr) {
                        for (let i = 0; i <= count + 1; i++) {
                            const t = i / (count + 1);
                            const x = sx + (pEnd.x - sx) * t;
                            const z = sz + (pEnd.z - sz) * t;
                            const y = sy + (pEnd.y - sy) * t - Math.sin(t * Math.PI) * 0.65;
                            posAttr.setXYZ(i, x, y, z);
                        }
                        posAttr.needsUpdate = true;
                    }
                    bulbs.forEach(({ mesh, t }) => {
                        const x = sx + (pEnd.x - sx) * t;
                        const z = sz + (pEnd.z - sz) * t;
                        const y = sy + (pEnd.y - sy) * t - Math.sin(t * Math.PI) * 0.65;
                        mesh.position.set(x, y - 0.1, z);
                    });
                });
            }
        }
        if (gardenRoot && gardenPos) {
            currentGardenPos = { ...gardenPos };
            gardenRoot.position.set(gardenPos.x, 0, gardenPos.z);
            gardenRoot.rotation.y = gardenRot || 0;
        }
        if (decoTransforms) {
            MOVABLE_DECO_IDS.forEach((id) => {
                const root = decoRoots[id];
                const tr = decoTransforms[id];
                if (root && tr && tr.pos) {
                    root.position.set(tr.pos.x, 0, tr.pos.z);
                    root.rotation.y = tr.rot || 0;
                    if (id === 'catBowl') {
                        catBowlWorldPos = { x: tr.pos.x, z: tr.pos.z };
                    }
                }
            });
        }
        if (Array.isArray(pathTiles)) {
            pathTiles.forEach((tile) => {
                const mesh = tileMeshes[tile.id];
                if (mesh && tile.pos) {
                    mesh.position.set(tile.pos.x, 0.04, tile.pos.z);
                    mesh.rotation.y = tile.rot || 0;
                }
            });
        }
        if (Array.isArray(placedLights)) {
            placedLights.forEach((lightItem) => {
                const mesh = lightMeshes[lightItem.id];
                if (mesh && lightItem.pos) {
                    mesh.position.set(lightItem.pos.x, 0, lightItem.pos.z);
                    mesh.rotation.y = lightItem.rot || 0;
                }
            });
        }
    }

    function createFootprintPad(w, d) {
        const group = new THREE.Group();
        const planeMat = new THREE.MeshBasicMaterial({
            color: 0x10b981,
            transparent: true,
            opacity: 0.26,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, d + 0.4), planeMat);
        plane.rotation.x = -Math.PI / 2;
        plane.position.y = 0.03;
        group.add(plane);

        const lineMat = new THREE.LineBasicMaterial({ color: 0x10b981 });
        const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.4, 0.05, d + 0.4));
        const line = new THREE.LineSegments(edges, lineMat);
        line.position.y = 0.04;
        group.add(line);

        return { group, plane, planeMat, line, lineMat };
    }

    function buildPlacementFieldFrame(fieldLevel = 0) {
        const lv = Math.max(0, Math.floor(fieldLevel || 0));
        const fieldSpan = 14.2 + lv * 2;
        const gridDivisions = (7 + lv) * 2;
        const frameGroup = new THREE.Group();

        const fieldShade = new THREE.Mesh(
            new THREE.PlaneGeometry(fieldSpan, fieldSpan),
            new THREE.MeshBasicMaterial({
                color: 0x0f172a,
                transparent: true,
                opacity: 0.14,
                depthWrite: false,
                side: THREE.DoubleSide
            })
        );
        fieldShade.rotation.x = -Math.PI / 2;
        fieldShade.position.y = 0.015;
        frameGroup.add(fieldShade);

        const grid = new THREE.GridHelper(fieldSpan, gridDivisions, 0xffffff, 0xffffff);
        (Array.isArray(grid.material) ? grid.material : [grid.material]).forEach((m) => {
            if (m) {
                m.transparent = true;
                m.opacity = 0.14;
            }
        });
        grid.position.y = 0.02;
        frameGroup.add(grid);

        const boundEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(fieldSpan, 0.04, fieldSpan));
        const boundLine = new THREE.LineSegments(
            boundEdges,
            new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.5 })
        );
        boundLine.position.y = 0.04;
        frameGroup.add(boundLine);

        return frameGroup;
    }

    function ensurePlacementGuideRig(tier = 1, fieldLevel = 0) {
        const lv = Math.max(0, Math.floor(fieldLevel || 0));
        const cabinSize = CABIN_TARGET_SIZE_BY_TIER[tier] || CABIN_TARGET_SIZE_BY_TIER[1];
        if (!placementGuideRig) {
            // 1. 마당 전체 배치 가능 필드 음영 + 그리드 + 경계선
            const fieldFrame = buildPlacementFieldFrame(lv);
            guideGroup.add(fieldFrame);

            const cabinPad = createFootprintPad(cabinSize.width, cabinSize.depth);
            const gardenPad = createFootprintPad(4.75, 4.16);
            guideGroup.add(cabinPad.group);
            guideGroup.add(gardenPad.group);

            const decoPadSizes = {
                firepit: [3.0, 2.8],
                jangdokdae: [2.6, 2.3],
                pyeongsang: [2.8, 2.4],
                puppy: [2.0, 2.4],
                christmasTree: [2.2, 2.2],
                snowman: [1.8, 1.8],
                catBowl: [1.6, 1.2]
            };
            const decoPads = {};
            Object.entries(decoPadSizes).forEach(([id, [w, d]]) => {
                const pad = createFootprintPad(w, d);
                pad.group.visible = false;
                guideGroup.add(pad.group);
                decoPads[id] = pad;
            });

            // 선택된 바닥 타일 원형 음영 패드 (1회 생성)
            const tileGroupPad = new THREE.Group();
            const tilePlaneMat = new THREE.MeshBasicMaterial({
                color: 0x10b981,
                transparent: true,
                opacity: 0.35,
                depthWrite: false,
                side: THREE.DoubleSide
            });
            const tilePlane = new THREE.Mesh(new THREE.CircleGeometry(0.68, 16), tilePlaneMat);
            tilePlane.rotation.x = -Math.PI / 2;
            tilePlane.position.y = 0.035;
            const tileRingMat = new THREE.MeshBasicMaterial({
                color: 0x10b981,
                transparent: true,
                opacity: 0.85,
                side: THREE.DoubleSide
            });
            const tileRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 16), tileRingMat);
            tileRing.rotation.x = -Math.PI / 2;
            tileRing.position.y = 0.04;
            tileGroupPad.add(tilePlane, tileRing);
            tileGroupPad.visible = false;
            guideGroup.add(tileGroupPad);

            // 선택된 배치형 조명 원형 음영 패드 (1회 생성)
            const lightGroupPad = new THREE.Group();
            const lightPlaneMat = new THREE.MeshBasicMaterial({
                color: 0x10b981,
                transparent: true,
                opacity: 0.35,
                depthWrite: false,
                side: THREE.DoubleSide
            });
            const lightPlane = new THREE.Mesh(new THREE.CircleGeometry(0.48, 16), lightPlaneMat);
            lightPlane.rotation.x = -Math.PI / 2;
            lightPlane.position.y = 0.035;
            const lightRingMat = new THREE.MeshBasicMaterial({
                color: 0x10b981,
                transparent: true,
                opacity: 0.85,
                side: THREE.DoubleSide
            });
            const lightRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.50, 16), lightRingMat);
            lightRing.rotation.x = -Math.PI / 2;
            lightRing.position.y = 0.04;
            lightGroupPad.add(lightPlane, lightRing);
            lightGroupPad.visible = false;
            guideGroup.add(lightGroupPad);

            const tilePad = { group: tileGroupPad, planeMat: tilePlaneMat, ringMat: tileRingMat };
            const lightPad = { group: lightGroupPad, planeMat: lightPlaneMat, ringMat: lightRingMat };
            placementGuideRig = { tier, fieldLevel: lv, fieldFrame, cabinPad, gardenPad, decoPads, tilePad, lightPad };
        } else {
            if (placementGuideRig.tier !== tier) {
                guideGroup.remove(placementGuideRig.cabinPad.group);
                placementGuideRig.cabinPad = createFootprintPad(cabinSize.width, cabinSize.depth);
                guideGroup.add(placementGuideRig.cabinPad.group);
                placementGuideRig.tier = tier;
            }
            if (placementGuideRig.fieldLevel !== lv) {
                clearGroup(placementGuideRig.fieldFrame);
                guideGroup.remove(placementGuideRig.fieldFrame);
                placementGuideRig.fieldFrame = buildPlacementFieldFrame(lv);
                guideGroup.add(placementGuideRig.fieldFrame);
                placementGuideRig.fieldLevel = lv;
            }
        }
        return placementGuideRig;
    }

    /**
     * 배치 모드에서 필드 음영 및 농막·텃밭·꾸미기·바닥 타일·조명 풋프린트 가이드를 재사용 객체로 갱신합니다.
     * @param {object} opts 배치 가이드 상태
     */
    function setPlacementGuide({
        visible,
        target,
        valid,
        following = false,
        cabinPos,
        cabinRot,
        gardenPos,
        gardenRot,
        decorations = {},
        decoTransforms = {},
        selectedTile = null,
        selectedLight = null,
        tier = 1,
        fieldLevel = 0
    }) {
        guideGroup.visible = Boolean(visible);
        if (!visible) return;

        const rig = ensurePlacementGuideRig(tier, fieldLevel);

        const applyPadStyle = (pad, pos, rot, isSelected) => {
            if (!pos) return;
            pad.group.position.set(pos.x, 0, pos.z);
            pad.group.rotation.y = rot || 0;
            if (isSelected) {
                const col = valid ? 0x10b981 : 0xef4444;
                pad.planeMat.color.setHex(col);
                pad.planeMat.opacity = following ? 0.36 : 0.24;
                pad.lineMat.color.setHex(col);
            } else {
                pad.planeMat.color.setHex(0x1e293b);
                pad.planeMat.opacity = 0.2;
                pad.lineMat.color.setHex(0x94a3b8);
            }
        };

        applyPadStyle(rig.cabinPad, cabinPos, cabinRot, target === 'cabin');
        applyPadStyle(rig.gardenPad, gardenPos, gardenRot, target === 'garden');

        Object.entries(rig.decoPads).forEach(([id, pad]) => {
            const tr = decoTransforms[id];
            if (decorations[id] && tr && tr.pos) {
                pad.group.visible = true;
                applyPadStyle(pad, tr.pos, tr.rot || 0, target === id);
            } else {
                pad.group.visible = false;
            }
        });

        if (target === 'tile' && selectedTile && selectedTile.pos) {
            const col = valid ? 0x10b981 : 0xef4444;
            rig.tilePad.group.visible = true;
            rig.tilePad.group.position.set(selectedTile.pos.x, 0, selectedTile.pos.z);
            rig.tilePad.planeMat.color.setHex(col);
            rig.tilePad.planeMat.opacity = following ? 0.42 : 0.28;
            rig.tilePad.ringMat.color.setHex(col);
        } else {
            rig.tilePad.group.visible = false;
        }

        if (target === 'light' && selectedLight && selectedLight.pos) {
            const col = valid ? 0x10b981 : 0xef4444;
            rig.lightPad.group.visible = true;
            rig.lightPad.group.position.set(selectedLight.pos.x, 0, selectedLight.pos.z);
            rig.lightPad.planeMat.color.setHex(col);
            rig.lightPad.planeMat.opacity = following ? 0.42 : 0.28;
            rig.lightPad.ringMat.color.setHex(col);
        } else {
            rig.lightPad.group.visible = false;
        }
    }

    function updateCrops(dt, elapsed) {
        cropPlots.forEach((plot, idx) => {
            const isSeasonal = plot.type.season === currentSeason;
            if (!plot.ready) {
                const speedMult = isSeasonal ? SEASON_SPEED_MULTIPLIER : 1.0;
                plot.progress += (dt * speedMult) / plot.type.growTime;
                if (plot.progress >= 1.0) {
                    plot.progress = 1.0;
                    plot.ready = true;
                }
            }

            const s = 0.22 + plot.progress * 0.85;
            plot.group.scale.set(s, s, s);

            if (plot.ready) {
                plot.readyMarker.visible = true;
                plot.readyMarker.material.color.setHex(isSeasonal ? 0xfef08a : 0xfde047);
                const mScale = isSeasonal ? 1.25 : 1.0;
                plot.readyMarker.scale.set(mScale, mScale, mScale);
                plot.readyMarker.rotation.y = elapsed * 2.5 + idx;
                plot.readyMarker.position.y = plot.markerBaseY + Math.sin(elapsed * 4.5 + idx) * 0.1;
                const bounce = 1 + Math.sin(elapsed * 5 + idx) * 0.05;
                plot.group.scale.set(1.07 * bounce, 1.07 / bounce, 1.07 * bounce);
            } else {
                plot.readyMarker.visible = false;
            }
        });
    }

    function spawnWaterSplashEffect() {
        const geo = new THREE.SphereGeometry(0.11, 6, 6);
        const baseMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
        for (let i = 0; i < 18; i++) {
            const p = new THREE.Mesh(geo, baseMat.clone());
            p.position.set(
                currentGardenPos.x + (Math.random() - 0.5) * 3.5,
                2.2 + Math.random() * 1.2,
                currentGardenPos.z + (Math.random() - 0.5) * 3.0
            );
            p.userData = { vy: -0.05 - Math.random() * 0.04, life: 1.0 };
            splashParticles.push(p);
            worldGroup.add(p);
        }
    }

    function update(dt, elapsed, currentTimeValue) {
        updateCrops(dt, elapsed);

        // 화로대 불티 상승
        if (fireEffectRig) {
            fireEffectRig.updateEmbers(dt, elapsed, currentTimeValue);
        }
        embers.forEach((e) => {
            e.userData.progress += dt * 0.65;
            if (e.userData.progress > 1) e.userData.progress = 0;
            const p = e.userData.progress;
            e.position.set(
                e.userData.offsetX + Math.sin(elapsed * 5 + p * 6) * 0.12,
                0.4 + p * 1.9,
                e.userData.offsetZ + Math.cos(elapsed * 4 + p * 6) * 0.12
            );
            const s = (1 - p) * (0.6 + currentTimeValue * 0.6);
            e.scale.set(s, s, s);
        });

        // Lv.3 굴뚝 연기 피어오름
        smokePuffs.forEach((puff) => {
            puff.userData.progress += dt * 0.28;
            if (puff.userData.progress > 1) puff.userData.progress = 0;
            const p = puff.userData.progress;
            puff.position.set(
                puff.userData.originX + p * 0.9,
                puff.userData.originY + p * 2.2,
                puff.userData.originZ - p * 0.4
            );
            const s = 0.5 + p * 1.3;
            puff.scale.set(s, s, s);
            puff.material.opacity = (1 - p) * 0.55;
        });

        // 강아지 '백구' 꼬리 흔들기 & 살짝 뛰기
        if (puppyRig) {
            puppyRig.tailPivot.rotation.z = Math.sin(elapsed * 11) * 0.45;
            puppyRig.pup.position.y = Math.abs(Math.sin(elapsed * 3.5)) * 0.08;
        }

        // 눈사람 살짝 까딱이며 손 흔들기
        if (snowmanRig) {
            snowmanRig.bodyPivot.rotation.z = Math.sin(elapsed * 1.8) * 0.035;
            if (snowmanRig.armR) {
                snowmanRig.armR.rotation.z = -0.85 + Math.sin(elapsed * 3.2) * 0.14;
            }
        }

        // 필드 밖에서 찾아와 자유롭게 돌아다니고 일정 시간 후 퇴장/재방문하는 고양이 + 아기고양이 AI
        const animateCatPose = (rig, isWalking, isEating, isSitting, walkPhase, timeOffset = 0, stepDt = 0.016) => {
            if (!rig) return;
            const blend = Math.min(1, Math.max(0.08, stepDt * 8.5));
            const lerpRot = (cur, target) => cur + (target - cur) * blend;

            if (isWalking) {
                const swing = Math.sin(walkPhase) * 0.45;
                rig.legFL.rotation.x = swing;
                rig.legBR.rotation.x = swing;
                rig.legFR.rotation.x = -swing;
                rig.legBL.rotation.x = -swing;
                rig.bodyPivot.rotation.x = lerpRot(rig.bodyPivot.rotation.x, 0);
                rig.bodyPivot.position.y = Math.abs(Math.sin(walkPhase)) * 0.035;
                rig.headPivot.rotation.x = lerpRot(rig.headPivot.rotation.x, 0.04);
                rig.headPivot.rotation.z = lerpRot(rig.headPivot.rotation.z, 0);
                rig.tailPivot.rotation.x = lerpRot(rig.tailPivot.rotation.x, 0);
                rig.tailPivot.rotation.z = Math.sin(elapsed * 5.2 + timeOffset) * 0.28;
            } else if (isSitting) {
                // 엉덩이를 내리고 앞발을 세운 고양이 앉기 자세
                rig.bodyPivot.rotation.x = lerpRot(rig.bodyPivot.rotation.x, -0.46);
                rig.bodyPivot.position.y = lerpRot(rig.bodyPivot.position.y, -0.055);
                rig.legFL.rotation.x = lerpRot(rig.legFL.rotation.x, 0.46);
                rig.legFR.rotation.x = lerpRot(rig.legFR.rotation.x, 0.46);
                rig.legBL.rotation.x = lerpRot(rig.legBL.rotation.x, -0.95);
                rig.legBR.rotation.x = lerpRot(rig.legBR.rotation.x, -0.95);
                rig.headPivot.rotation.x = lerpRot(rig.headPivot.rotation.x, 0.42);
                rig.headPivot.rotation.z = Math.sin(elapsed * 1.25 + timeOffset) * 0.12;
                rig.tailPivot.rotation.x = lerpRot(rig.tailPivot.rotation.x, 0.42);
                rig.tailPivot.rotation.z = Math.sin(elapsed * 2.4 + timeOffset) * 0.42;
            } else {
                rig.bodyPivot.rotation.x = lerpRot(rig.bodyPivot.rotation.x, 0);
                rig.bodyPivot.position.y = lerpRot(rig.bodyPivot.position.y, 0);
                rig.legFL.rotation.x *= 0.82;
                rig.legFR.rotation.x *= 0.82;
                rig.legBL.rotation.x *= 0.82;
                rig.legBR.rotation.x *= 0.82;
                rig.tailPivot.rotation.x = lerpRot(rig.tailPivot.rotation.x, 0);
                if (isEating) {
                    rig.headPivot.rotation.x = lerpRot(rig.headPivot.rotation.x, 0.34 + Math.sin(elapsed * 6.5 + timeOffset) * 0.12);
                    rig.headPivot.rotation.z = Math.sin(elapsed * 2.1 + timeOffset) * 0.08;
                    rig.tailPivot.rotation.z = Math.sin(elapsed * 6.0 + timeOffset) * 0.42;
                } else {
                    rig.headPivot.rotation.x = lerpRot(rig.headPivot.rotation.x, 0);
                    rig.headPivot.rotation.z = Math.sin(elapsed * 1.5 + timeOffset) * 0.14;
                    rig.tailPivot.rotation.z = Math.sin(elapsed * 3.6 + timeOffset) * 0.34;
                }
            }
        };

        const chooseNextRoamAction = () => {
            if (!catAI) return;
            catAI.legTimeout = 0;
            catAI.faceTarget = null;
            if (catAI.stayTimer <= 0) {
                catAI.state = 'leave_gate';
                assignCatRoute({ x: 0.3, z: catFieldBounds.gateZ - 0.9 }, true);
            } else if (firepitActive && Math.random() < 0.56) {
                catAI.state = 'to_firepit';
                assignCatRoute(getFirepitWarmSpot(), true);
            } else if (Math.random() < 0.25) {
                catAI.state = 'to_bowl';
                assignCatRoute(getBowlStandPos(), true);
            } else {
                catAI.state = 'roam_walk';
                assignCatRoute(pickCatRoamTarget(), true);
            }
        };

        if (catAI) {
            const safeDt = Math.min(dt, 0.1);
            if (catAI.state === 'away') {
                catAI.timer -= safeDt;
                if (catAI.timer <= 0) {
                    if (catBowlActive) {
                        spawnRoamingCatOutside();
                    } else {
                        catAI = null;
                    }
                }
            } else if (roamingCatRoot) {
                const pos = roamingCatRoot.position;
                const isLeaving = catAI.state === 'leave_gate' || catAI.state === 'leave_out';
                if (!isLeaving && catAI.state !== 'enter_gate') {
                    catAI.stayTimer -= safeDt;
                }

                const isWalking =
                    catAI.state === 'enter_gate' ||
                    catAI.state === 'to_bowl' ||
                    catAI.state === 'to_firepit' ||
                    catAI.state === 'roam_walk' ||
                    isLeaving;

                const rimZ = catFieldBounds.gateZ + 0.55;
                const finishCatVisit = () => {
                    clearCatMeshes();
                    if (catBowlActive) {
                        catAI = {
                            state: 'away',
                            timer: 5 + Math.random() * 5,
                            stayTimer: 0,
                            legTimeout: 0,
                            mamaExited: false,
                            exitWaitTimer: 0,
                            steerSign: Math.random() < 0.5 ? 1 : -1,
                            walkPhase: 0,
                            currentAnim: 'idle'
                        };
                    } else {
                        catAI = null;
                        catVisitCount = 0;
                    }
                };

                if (isWalking && catAI.target) {
                    catAI.legTimeout += safeDt;
                    const dx = catAI.target.x - pos.x;
                    const dz = catAI.target.z - pos.z;
                    const dist = Math.hypot(dx, dz);
                    const speed = catAI.state === 'enter_gate' || catAI.state === 'leave_out' ? 1.85 : 1.45;
                    const insideYard = pos.z < catFieldBounds.gateZ - 0.25 && catAI.target.z < catFieldBounds.gateZ - 0.25;

                    if (catAI.state === 'leave_out' && catAI.mamaExited) {
                        catAI.exitWaitTimer += safeDt;
                        const kDone = !roamingKittenRoot || roamingKittenRoot.position.z >= catFieldBounds.gateZ + 0.98 || catAI.exitWaitTimer > 1.8;
                        if (kDone) {
                            finishCatVisit();
                        }
                    } else if (dist > 0.16 && catAI.legTimeout < 14) {
                        const { movedX, movedZ } = stepCatToward(
                            pos,
                            catAI.target.x,
                            catAI.target.z,
                            speed,
                            safeDt,
                            catAI.steerSign || 1,
                            insideYard
                        );

                        const movedDist = Math.hypot(movedX, movedZ);
                        if (insideYard) {
                            if (movedDist < speed * safeDt * 0.25) {
                                catAI.stuckTimer = (catAI.stuckTimer || 0) + safeDt;
                                if (catAI.stuckTimer > 0.7 && !catAI.flippedOnStuck) {
                                    catAI.steerSign = -(catAI.steerSign || 1);
                                    catAI.flippedOnStuck = true;
                                } else if (catAI.stuckTimer > 1.55) {
                                    catAI.stuckTimer = 0;
                                    catAI.flippedOnStuck = false;
                                    if (catAI.state === 'roam_walk') {
                                        assignCatRoute(pickCatRoamTarget(), true);
                                    } else if (catAI.state === 'to_firepit') {
                                        assignCatRoute(getFirepitWarmSpot(), true);
                                    } else if (catAI.finalTarget) {
                                        assignCatRoute(catAI.finalTarget, true);
                                    }
                                }
                            } else {
                                catAI.stuckTimer = Math.max(0, (catAI.stuckTimer || 0) - safeDt * 2.5);
                            }

                            if (!catAI.mamaTrail) catAI.mamaTrail = [];
                            const lastTrail = catAI.mamaTrail[catAI.mamaTrail.length - 1];
                            if (!lastTrail || Math.hypot(pos.x - lastTrail.x, pos.z - lastTrail.z) >= 0.45) {
                                catAI.mamaTrail.push({ x: pos.x, z: pos.z });
                                if (catAI.mamaTrail.length > 24) {
                                    catAI.mamaTrail.shift();
                                }
                            }
                        }

                        if (catAI.state === 'enter_gate' && pos.z > rimZ) {
                            const t = Math.max(0, Math.min(1, (catFieldBounds.gateZ + 1.05 - pos.z) / 0.5));
                            pos.y = -0.35 * (1 - t) + Math.sin(t * Math.PI) * 0.38;
                        } else if (catAI.state === 'leave_out' && pos.z > rimZ) {
                            const t = Math.max(0, Math.min(1, (pos.z - rimZ) / 0.65));
                            pos.y = Math.sin(t * Math.PI) * 0.35 - t * 0.4;
                        } else {
                            pos.y += (0 - pos.y) * Math.min(1, safeDt * 12);
                        }

                        const yawSourceX = movedDist > 0.002 ? movedX : dx;
                        const yawSourceZ = movedDist > 0.002 ? movedZ : dz;
                        const desiredYaw = Math.atan2(yawSourceX, yawSourceZ);
                        const angleDiff = Math.atan2(
                            Math.sin(desiredYaw - roamingCatRoot.rotation.y),
                            Math.cos(desiredYaw - roamingCatRoot.rotation.y)
                        );
                        roamingCatRoot.rotation.y += angleDiff * Math.min(1, safeDt * 8);
                        catAI.walkPhase += safeDt * 12;
                    } else if (Array.isArray(catAI.waypoints) && catAI.waypoints.length > 1 && catAI.legTimeout < 14) {
                        catAI.waypoints.shift();
                        catAI.target = catAI.waypoints[0];
                        catAI.stuckTimer = 0;
                        catAI.flippedOnStuck = false;
                    } else {
                        pos.y = 0;
                        catAI.legTimeout = 0;
                        catAI.stuckTimer = 0;
                        catAI.flippedOnStuck = false;
                        catAI.steerSign = Math.random() < 0.5 ? 1 : -1;
                        if (catAI.state === 'enter_gate') {
                            catAI.state = 'to_bowl';
                            assignCatRoute(getBowlStandPos(), true);
                        } else if (catAI.state === 'to_bowl') {
                            if (dist > 1.25) {
                                catAI.state = catAI.stayTimer <= 0 ? 'leave_gate' : 'roam_walk';
                                assignCatRoute(
                                    catAI.state === 'leave_gate'
                                        ? { x: 0.3, z: catFieldBounds.gateZ - 0.9 }
                                        : pickCatRoamTarget(),
                                    true
                                );
                            } else {
                                catAI.state = 'eating';
                                catAI.timer = 3.2 + Math.random() * 1.8;
                            }
                        } else if (catAI.state === 'to_firepit') {
                            // 화로대 근처 도착 시 모닥불을 바라보며 높은 확률(90%)로 넉넉히 앉아 불멍
                            if (Math.random() < 0.9) {
                                catAI.state = 'roam_sit';
                                catAI.timer = 4.8 + Math.random() * 3.0;
                                catAI.faceTarget = { x: firepitWorldPos.x, z: firepitWorldPos.z };
                            } else {
                                catAI.state = 'roam_idle';
                                catAI.timer = 2.5 + Math.random() * 1.8;
                                catAI.faceTarget = { x: firepitWorldPos.x, z: firepitWorldPos.z };
                            }
                        } else if (catAI.state === 'roam_walk') {
                            catAI.faceTarget = null;
                            if (Math.random() < 0.45) {
                                catAI.state = 'roam_sit';
                                catAI.timer = 3.2 + Math.random() * 2.2;
                            } else {
                                catAI.state = 'roam_idle';
                                catAI.timer = 2.0 + Math.random() * 2.0;
                            }
                        } else if (catAI.state === 'leave_gate') {
                            catAI.state = 'leave_out';
                            assignCatRoute({ x: 0.3, z: catFieldBounds.gateZ + 1.2 }, false);
                        } else if (catAI.state === 'leave_out') {
                            if (roamingKittenRoot && roamingKittenRoot.position.z < catFieldBounds.gateZ + 0.98) {
                                roamingCatRoot.visible = false;
                                catAI.mamaExited = true;
                                catAI.exitWaitTimer = 0;
                            } else {
                                finishCatVisit();
                            }
                        }
                    }
                } else if (catAI.state === 'eating') {
                    const dx = catBowlWorldPos.x - pos.x;
                    const dz = catBowlWorldPos.z - pos.z;
                    if (Math.hypot(dx, dz) > 0.05) {
                        const desiredYaw = Math.atan2(dx, dz);
                        const angleDiff = Math.atan2(
                            Math.sin(desiredYaw - roamingCatRoot.rotation.y),
                            Math.cos(desiredYaw - roamingCatRoot.rotation.y)
                        );
                        roamingCatRoot.rotation.y += angleDiff * Math.min(1, safeDt * 7);
                    }
                    catAI.timer -= safeDt;
                    if (catAI.timer <= 0) {
                        chooseNextRoamAction();
                    }
                } else if (catAI.state === 'roam_idle' || catAI.state === 'roam_sit') {
                    if (catAI.faceTarget) {
                        const fdx = catAI.faceTarget.x - pos.x;
                        const fdz = catAI.faceTarget.z - pos.z;
                        if (Math.hypot(fdx, fdz) > 0.05) {
                            const desiredYaw = Math.atan2(fdx, fdz);
                            const angleDiff = Math.atan2(
                                Math.sin(desiredYaw - roamingCatRoot.rotation.y),
                                Math.cos(desiredYaw - roamingCatRoot.rotation.y)
                            );
                            roamingCatRoot.rotation.y += angleDiff * Math.min(1, safeDt * 6);
                        }
                    }
                    catAI.timer -= safeDt;
                    if (catAI.timer <= 0) {
                        chooseNextRoamAction();
                    }
                }

                if (catAI && catAI.state !== 'away' && roamingCatRoot) {
                    const desiredAnim = isWalking ? 'walk' : 'idle';
                    if (catActions && catAI.currentAnim !== desiredAnim) {
                        catAI.currentAnim = desiredAnim;
                        const { walkAct, idleAct } = catActions;
                        if (walkAct !== idleAct) {
                            if (desiredAnim === 'walk') {
                                idleAct.fadeOut(0.25);
                                walkAct.reset().fadeIn(0.25).play();
                            } else {
                                walkAct.fadeOut(0.25);
                                idleAct.reset().fadeIn(0.25).play();
                            }
                        }
                    }

                    if (catMixer) {
                        catMixer.update(safeDt);
                    } else {
                        animateCatPose(
                            catRig,
                            isWalking,
                            catAI.state === 'eating',
                            catAI.state === 'roam_sit',
                            catAI.walkPhase,
                            0,
                            safeDt
                        );
                    }

                    // 아기 고양이 동행 추적 업데이트 (어미 발자취 트레일 추종 + 끼임 탈출)
                    if (roamingKittenRoot && kittenRig) {
                        const kPos = roamingKittenRoot.position;
                        let kTargetX = pos.x;
                        let kTargetZ = pos.z;
                        let stopDist = 0.68;

                        if (catAI.state === 'eating') {
                            kTargetX = pos.x + 0.42;
                            kTargetZ = pos.z + 0.22;
                            stopDist = 0.14;
                        } else if (catAI.state === 'leave_out') {
                            kTargetX = 0.3;
                            kTargetZ = catFieldBounds.gateZ + 1.2;
                            stopDist = 0.14;
                        } else if (Array.isArray(catAI.mamaTrail) && catAI.mamaTrail.length > 0 && kPos.z < catFieldBounds.gateZ - 0.25) {
                            while (catAI.mamaTrail.length > 1) {
                                const wp = catAI.mamaTrail[0];
                                if (Math.hypot(wp.x - kPos.x, wp.z - kPos.z) < 0.55) {
                                    catAI.mamaTrail.shift();
                                } else {
                                    break;
                                }
                            }
                            if (Math.hypot(pos.x - kPos.x, pos.z - kPos.z) > 1.25 && catAI.mamaTrail.length > 0) {
                                kTargetX = catAI.mamaTrail[0].x;
                                kTargetZ = catAI.mamaTrail[0].z;
                                stopDist = 0.2;
                            }
                        }

                        const kdx = kTargetX - kPos.x;
                        const kdz = kTargetZ - kPos.z;
                        const kDist = Math.hypot(kdx, kdz);
                        const kSpeed = isLeaving ? 2.0 : 1.55;
                        const kWalking = kDist > stopDist;
                        const kInsideYard = kPos.z < catFieldBounds.gateZ - 0.25 && kTargetZ < catFieldBounds.gateZ - 0.25;

                        if (kWalking) {
                            const kSign = (catAI.kittenStuckTimer || 0) > 0.8 ? (catAI.steerSign || 1) : -(catAI.steerSign || 1);
                            const { movedX, movedZ } = stepCatToward(
                                kPos,
                                kTargetX,
                                kTargetZ,
                                kSpeed,
                                safeDt,
                                kSign,
                                kInsideYard
                            );
                            const kMoved = Math.hypot(movedX, movedZ);
                            if (kInsideYard && kMoved < kSpeed * safeDt * 0.25) {
                                catAI.kittenStuckTimer = (catAI.kittenStuckTimer || 0) + safeDt;
                                if (catAI.kittenStuckTimer > 2.2) {
                                    const kPath = findCatPath(kPos.x, kPos.z, pos.x, pos.z);
                                    if (kPath.length > 0) {
                                        catAI.mamaTrail = kPath;
                                    }
                                    catAI.kittenStuckTimer = 0;
                                }
                            } else {
                                catAI.kittenStuckTimer = 0;
                            }
                            if (catAI.state === 'enter_gate' && kPos.z > rimZ) {
                                const kt = Math.max(0, Math.min(1, (catFieldBounds.gateZ + 1.25 - kPos.z) / 0.7));
                                kPos.y = -0.35 * (1 - kt) + Math.sin(kt * Math.PI) * 0.34;
                            } else if (catAI.state === 'leave_out' && kPos.z > rimZ) {
                                const kt = Math.max(0, Math.min(1, (kPos.z - rimZ) / 0.65));
                                kPos.y = Math.sin(kt * Math.PI) * 0.32 - kt * 0.4;
                            } else {
                                kPos.y += (0 - kPos.y) * Math.min(1, safeDt * 12);
                            }
                            const kYawX = kMoved > 0.002 ? movedX : kdx;
                            const kYawZ = kMoved > 0.002 ? movedZ : kdz;
                            const kYaw = Math.atan2(kYawX, kYawZ);
                            const kDiff = Math.atan2(
                                Math.sin(kYaw - roamingKittenRoot.rotation.y),
                                Math.cos(kYaw - roamingKittenRoot.rotation.y)
                            );
                            roamingKittenRoot.rotation.y += kDiff * Math.min(1, safeDt * 9);
                            kittenWalkPhase += safeDt * 17;
                        } else {
                            kPos.y += (0 - kPos.y) * Math.min(1, safeDt * 12);
                            if (catAI.state === 'eating') {
                                const bdx = catBowlWorldPos.x - kPos.x;
                                const bdz = catBowlWorldPos.z - kPos.z;
                                const kYaw = Math.atan2(bdx, bdz);
                                const kDiff = Math.atan2(
                                    Math.sin(kYaw - roamingKittenRoot.rotation.y),
                                    Math.cos(kYaw - roamingKittenRoot.rotation.y)
                                );
                                roamingKittenRoot.rotation.y += kDiff * Math.min(1, safeDt * 7);
                            } else if (catAI.state === 'roam_sit' && catAI.faceTarget) {
                                const fdx = catAI.faceTarget.x - kPos.x;
                                const fdz = catAI.faceTarget.z - kPos.z;
                                if (Math.hypot(fdx, fdz) > 0.05) {
                                    const kYaw = Math.atan2(fdx, fdz);
                                    const kDiff = Math.atan2(
                                        Math.sin(kYaw - roamingKittenRoot.rotation.y),
                                        Math.cos(kYaw - roamingKittenRoot.rotation.y)
                                    );
                                    roamingKittenRoot.rotation.y += kDiff * Math.min(1, safeDt * 6);
                                }
                            }
                        }

                        animateCatPose(
                            kittenRig,
                            kWalking,
                            catAI.state === 'eating' && !kWalking,
                            catAI.state === 'roam_sit' && !kWalking,
                            kittenWalkPhase,
                            1.4,
                            safeDt
                        );
                    }
                }
            }
        }

        // 품앗이 물방울 파티클
        for (let i = splashParticles.length - 1; i >= 0; i--) {
            const sp = splashParticles[i];
            sp.position.y += sp.userData.vy;
            sp.userData.life -= dt * 1.4;
            sp.material.opacity = Math.max(0, sp.userData.life);
            if (sp.userData.life <= 0 || sp.position.y < 0.2) {
                worldGroup.remove(sp);
                splashParticles.splice(i, 1);
            }
        }
    }

    function getCropHitBoxes() {
        return cropPlots.map((p) => p.hitBox);
    }

    function getCropPlots() {
        return cropPlots;
    }

    // 텃밭 초기화
    buildVegetableGarden();

    function setPlacedLightBrightness(lightId, brightness) {
        const entry = placedLightControls.find((c) => c.id === lightId);
        if (entry) {
            entry.brightness = Math.max(0, Math.min(2, brightness));
        }
    }

    function setTreeTwinkle(enabled) {
        treeTwinkleEnabled = Boolean(enabled);
    }

    return {
        rebuildFarmVisuals,
        updatePlacementTransforms,
        setPlacementGuide,
        setSeason,
        setGardenRows,
        updateLighting,
        setPlacedLightBrightness,
        setTreeTwinkle,
        update,
        getCropHitBoxes,
        getCropPlots,
        spawnWaterSplashEffect
    };
}
