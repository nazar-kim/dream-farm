import * as THREE from 'three';
import {
    MODEL_PATHS,
    createLowPolyMaterial,
    createPlaceholderFenceSegment,
    enableShadows,
    loadGlbModel
} from './assetLoader.js';

// 낮 / 노을 / 밤 색상 테이블
const SKY_COLORS = {
    day: new THREE.Color(0x9bd7f0),
    sunset: new THREE.Color(0xf48c6b),
    night: new THREE.Color(0x111936)
};

const SUN_COLORS = {
    day: new THREE.Color(0xfff6e0),
    sunset: new THREE.Color(0xff7e3b),
    night: new THREE.Color(0x3a4d8f)
};

// 마당 외곽 울타리 구간 생성 (앞쪽 입구 x∈[-1.2, 1.8] 유지, 반경에 맞춰 확장)
function getFenceSegments(halfExtent = 7.4) {
    const h = halfExtent;
    const sidePosts = Math.max(4, Math.round((h * 2) / 1.8));
    const leftPosts = Math.max(3, Math.round((h - 1.2) / 1.6));
    const rightPosts = Math.max(3, Math.round((h - 1.8) / 1.6));
    return [
        { x1: -h, z1: -h, x2: h, z2: -h, posts: sidePosts },
        { x1: -h, z1: -h, x2: -h, z2: h, posts: sidePosts },
        { x1: h, z1: -h, x2: h, z2: h, posts: sidePosts },
        { x1: -h, z1: h, x2: -1.2, z2: h, posts: leftPosts },
        { x1: 1.8, z1: h, x2: h, z2: h, posts: rightPosts }
    ];
}

/**
 * 하늘, 태양/달/반구광 조명, 디오라마 지형, 나무/울타리/구름/별/반딧불이 및 낮·밤 전환 엔진을 생성합니다.
 * @param {THREE.Scene} scene 메인 씬
 * @param {THREE.Group} worldGroup 월드 루트 그룹
 */
export function createEnvironment(scene, worldGroup) {
    // 씬 배경 및 안개 초기화
    scene.background = new THREE.Color(0x9bd7f0);
    scene.fog = new THREE.FogExp2(0x9bd7f0, 0.014);

    // 1. 조명 세팅 (Three.js r155+ 물리 기반 광원 강도 보정 포함)
    const hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x6b8e4e, 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff6e0, 2.3);
    sunLight.position.set(12, 18, 10);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 50;
    const shadowBound = 14;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const moonLight = new THREE.DirectionalLight(0x7aa2f7, 0.0);
    moonLight.position.set(-10, 15, -8);
    scene.add(moonLight);

    const envGroup = new THREE.Group();
    worldGroup.add(envGroup);

    const swayTrees = [];
    const treeEntries = [];
    const rockEntries = [];
    const clouds = [];
    const fireflies = [];
    const snowLayers = [];
    let starsMesh = null;
    let isWinter = false;
    let snowBlend = 0;

    let grassTop = null;
    let dirtLayer = null;
    let rockLayer = null;
    let mailGroup = null;
    let currentFieldLevel = 0;
    let fenceBuildSeq = 0;

    const SNOW_DAY_COLOR = new THREE.Color(0xffffff);
    const SNOW_NIGHT_COLOR = new THREE.Color(0xc8dcff);
    const snowTintColor = new THREE.Color();

    let grassMat = null;
    const roundLeafMats1 = [];
    const roundLeafMats2 = [];
    const pineLeafMats = [];

    const SEASON_PALETTES = {
        spring: { grass: 0x86d162, roundLeaf1: 0xf49ac1, roundLeaf2: 0xf9b8d4, pineLeaf: 0x479957 },
        summer: { grass: 0x6ab84d, roundLeaf1: 0x4ca64c, roundLeaf2: 0x65bf5a, pineLeaf: 0x357d44 },
        autumn: { grass: 0xb6a44e, roundLeaf1: 0xd96b2b, roundLeaf2: 0xe89b3c, pineLeaf: 0x4b6e3a },
        winter: { grass: 0xdbeaf5, roundLeaf1: 0xcbd5e1, roundLeaf2: 0xe2e8f0, pineLeaf: 0x4a6b68 }
    };

    // 2. 디오라마 대지 및 디딤돌 길
    function buildDioramaIsland() {
        grassMat = createLowPolyMaterial(SEASON_PALETTES.spring.grass);
        grassTop = enableShadows(
            new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 16), grassMat),
            false,
            true
        );
        grassTop.position.y = -0.4;
        envGroup.add(grassTop);

        dirtLayer = enableShadows(
            new THREE.Mesh(new THREE.BoxGeometry(15.6, 1.4, 15.6), createLowPolyMaterial(0x8d5b3c)),
            false,
            true
        );
        dirtLayer.position.y = -1.5;
        envGroup.add(dirtLayer);

        rockLayer = enableShadows(
            new THREE.Mesh(new THREE.BoxGeometry(14.4, 1.2, 14.4), createLowPolyMaterial(0x646e78)),
            false,
            false
        );
        rockLayer.position.y = -2.8;
        envGroup.add(rockLayer);
    }

    function createLowPolyTree(x, z, scale = 1, type = 'pine') {
        const group = new THREE.Group();
        group.position.set(x, 0, z);

        const normalSlot = new THREE.Group();
        const winterSlot = new THREE.Group();
        normalSlot.visible = true;
        winterSlot.visible = false;
        group.add(normalSlot, winterSlot);

        const trunk = enableShadows(
            new THREE.Mesh(
                new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 1.3 * scale, 6),
                createLowPolyMaterial(0x7c4d32)
            )
        );
        trunk.position.y = 0.65 * scale;
        normalSlot.add(trunk);

        if (type === 'pine') {
            const pMat1 = createLowPolyMaterial(0x3a8349);
            const pMat2 = createLowPolyMaterial(0x479957);
            const pMat3 = createLowPolyMaterial(0x55b067);
            pineLeafMats.push(pMat1, pMat2, pMat3);
            const c1 = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(1.1 * scale, 1.6 * scale, 6), pMat1));
            c1.position.y = 1.6 * scale;
            const c2 = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.85 * scale, 1.4 * scale, 6), pMat2));
            c2.position.y = 2.4 * scale;
            const c3 = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.55 * scale, 1.1 * scale, 6), pMat3));
            c3.position.y = 3.1 * scale;
            normalSlot.add(c1, c2, c3);
        } else {
            const rMat1 = createLowPolyMaterial(SEASON_PALETTES.spring.roundLeaf1);
            const rMat2 = createLowPolyMaterial(SEASON_PALETTES.spring.roundLeaf2);
            roundLeafMats1.push(rMat1);
            roundLeafMats2.push(rMat2);
            const crown1 = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(1.0 * scale, 0), rMat1));
            crown1.position.set(0, 1.9 * scale, 0);
            const crown2 = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 * scale, 0), rMat2));
            crown2.position.set(0.45 * scale, 1.6 * scale, 0.25 * scale);
            normalSlot.add(crown1, crown2);
        }

        const entry = { tree: group, normalSlot, winterSlot, baseX: x, baseZ: z };
        const treeHeight = (type === 'pine' ? 3.55 : 2.85) * scale;
        const normalUrl = type === 'pine' ? MODEL_PATHS.treePine : MODEL_PATHS.treeAlt;
        const winterUrl = type === 'pine' ? MODEL_PATHS.treePineWinter : MODEL_PATHS.treeAltWinter;

        loadGlbModel(normalUrl, { height: treeHeight }, { fitMode: 'height' }).then((fbxTree) => {
            if (!fbxTree) return;
            normalSlot.clear();
            normalSlot.add(fbxTree);
        });

        loadGlbModel(winterUrl, { height: treeHeight }, { fitMode: 'height' }).then((fbxWinter) => {
            if (!fbxWinter) return;
            winterSlot.clear();
            winterSlot.add(fbxWinter);
            normalSlot.visible = !isWinter;
            winterSlot.visible = isWinter;
        });

        group.userData.swayOffset = Math.random() * Math.PI * 2;
        swayTrees.push(group);
        treeEntries.push(entry);
        envGroup.add(group);
    }

    // 울타리 그룹: 초기에는 로우폴리 Placeholder를 즉시 배치하고, fence.glb가 있으면 교체
    const fenceRoot = new THREE.Group();
    envGroup.add(fenceRoot);

    function buildPlaceholderFences(segments = getFenceSegments(7.4)) {
        fenceRoot.clear();
        segments.forEach((seg) => {
            fenceRoot.add(createPlaceholderFenceSegment(seg.x1, seg.z1, seg.x2, seg.z2, seg.posts));
        });
    }

    async function tryUpgradeFencesWithGlb(segments = getFenceSegments(7.4), reqId = 0) {
        const probe = await loadGlbModel(
            MODEL_PATHS.fence,
            { width: 2.0, height: 0.9, depth: 0.35 },
            { fitMode: 'contain' }
        );
        if (!probe || reqId !== fenceBuildSeq) return;

        const unitWidth = Math.max(0.6, probe.userData.normalizedSize?.x || 1.8);
        const glbFenceGroup = new THREE.Group();

        for (const seg of segments) {
            const dx = seg.x2 - seg.x1;
            const dz = seg.z2 - seg.z1;
            const len = Math.hypot(dx, dz);
            const count = Math.max(1, Math.round(len / unitWidth));
            const stepLen = len / count;
            // fence.glb의 정면 폭(X축)을 구간 방향에 맞춤
            const yaw = Math.atan2(-dz, dx);

            for (let i = 0; i < count; i++) {
                const t = (i + 0.5) / count;
                const tile = await loadGlbModel(
                    MODEL_PATHS.fence,
                    { width: stepLen, height: 0.9, depth: 0.35 },
                    { fitMode: 'contain' }
                );
                if (reqId !== fenceBuildSeq) return;
                if (!tile) continue;
                tile.position.set(seg.x1 + dx * t, 0, seg.z1 + dz * t);
                tile.rotation.y = yaw;
                glbFenceGroup.add(tile);
            }
        }

        if (glbFenceGroup.children.length > 0 && reqId === fenceBuildSeq) {
            fenceRoot.clear();
            fenceRoot.add(glbFenceGroup);
        }
    }

    function buildEnvironmentProps() {
        // 배경 나무 배치
        createLowPolyTree(-6.2, -5.8, 1.15, 'pine');
        createLowPolyTree(-4.4, -6.5, 0.9, 'round');
        createLowPolyTree(5.8, -6.0, 1.2, 'pine');
        createLowPolyTree(6.6, -3.8, 0.85, 'round');
        createLowPolyTree(-6.6, 1.5, 0.95, 'round');
        createLowPolyTree(6.5, 5.2, 1.0, 'pine');

        // 아기자기한 돌 (Fallback 먼저 표시 후 Rock_A_01~04.fbx로 교체)
        const rockMat = createLowPolyMaterial(0x949ba3);
        [[-5.2, -4.6, 0.4], [5.4, -4.5, 0.35], [-6.2, 6.2, 0.45], [5.6, 6.4, 0.3]].forEach(([x, z, s], idx) => {
            const rockRoot = new THREE.Group();
            rockRoot.position.set(x, 0, z);
            const rock = enableShadows(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat));
            rock.position.set(0, s * 0.5, 0);
            rock.scale.set(1.2, 0.75, 1);
            rockRoot.add(rock);
            rockEntries.push({ mesh: rockRoot, baseX: x, baseZ: z });
            envGroup.add(rockRoot);

            const rockUrl = MODEL_PATHS.rocks[idx % MODEL_PATHS.rocks.length];
            loadGlbModel(
                rockUrl,
                { width: s * 2.5, height: s * 1.45, depth: s * 2.2 },
                { fitMode: 'contain', rotationY: idx * 1.35 }
            ).then((fbxRock) => {
                if (!fbxRock) return;
                rockRoot.clear();
                rockRoot.add(fbxRock);
            });
        });

        // 울타리 (Fallback 우선 렌더링 후 비동기 .glb 확인)
        const initialSegs = getFenceSegments(7.4);
        buildPlaceholderFences(initialSegs);
        tryUpgradeFencesWithGlb(initialSegs, fenceBuildSeq);

        // 시골 감성 빨간 우체통 (입구 옆)
        mailGroup = new THREE.Group();
        mailGroup.position.set(2.1, 0, 7.1);
        const mPost = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), createLowPolyMaterial(0x6b4423)));
        mPost.position.y = 0.55;
        const mBox = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.28), createLowPolyMaterial(0xd9383a)));
        mBox.position.y = 1.15;
        const mRoof = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.34), createLowPolyMaterial(0xb8292b)));
        mRoof.position.y = 1.38;
        mailGroup.add(mPost, mBox, mRoof);
        envGroup.add(mailGroup);
    }

    function buildSkyElements() {
        // 낮에 떠다니는 로우폴리 구름 (Cloud_01~03.fbx 비동기 교체 + 밤 투명도 연동)
        const baseCloudMat = createLowPolyMaterial(0xffffff, { roughness: 1.0, transparent: true, opacity: 0.92 });
        for (let i = 0; i < 5; i++) {
            const cGroup = new THREE.Group();
            const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), baseCloudMat);
            const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), baseCloudMat);
            b2.position.set(0.95, -0.15, 0.1);
            const b3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), baseCloudMat);
            b3.position.set(-0.9, -0.2, -0.1);
            cGroup.add(b1, b2, b3);
            cGroup.position.set(-14 + i * 7, 10.5 + (i % 2) * 1.8, -10 + (i % 3) * 6);
            cGroup.scale.set(1.2, 0.7, 0.9);
            cGroup.userData.speed = 0.22 + Math.random() * 0.18;
            cGroup.userData.cloudMaterials = [baseCloudMat];
            clouds.push(cGroup);
            scene.add(cGroup);

            const cloudUrl = MODEL_PATHS.clouds[i % MODEL_PATHS.clouds.length];
            loadGlbModel(
                cloudUrl,
                { width: 3.4, height: 1.5, depth: 2.2 },
                { fitMode: 'contain', alignBottom: false, cloneMaterials: true, castShadow: false, receiveShadow: false }
            ).then((fbxCloud) => {
                if (!fbxCloud) return;
                const mats = [];
                fbxCloud.traverse((child) => {
                    if (!child.isMesh || !child.material) return;
                    const arr = Array.isArray(child.material) ? child.material : [child.material];
                    arr.forEach((m) => {
                        if (!m) return;
                        m.transparent = true;
                        m.opacity = Math.max(0.12, 0.92 - currentTimeValue * 0.78);
                        mats.push(m);
                    });
                });
                cGroup.clear();
                cGroup.scale.set(1, 1, 1);
                cGroup.add(fbxCloud);
                cGroup.userData.cloudMaterials = mats;
            });
        }

        // 밤하늘 별들
        const starGeo = new THREE.BufferGeometry();
        const starCount = 160;
        const starPos = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.random() * Math.PI * 0.45;
            const r = 42 + Math.random() * 15;
            starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
            starPos[i * 3 + 1] = r * Math.cos(phi) + 4;
            starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
        const starMat = new THREE.PointsMaterial({ color: 0xfff8d6, size: 0.45, transparent: true, opacity: 0 });
        starsMesh = new THREE.Points(starGeo, starMat);
        scene.add(starsMesh);

        // 밤에 마당을 맴도는 반딧불이
        const ffGeo = new THREE.SphereGeometry(0.06, 6, 6);
        for (let i = 0; i < 16; i++) {
            const ffMat = new THREE.MeshBasicMaterial({ color: 0xeaff7b, transparent: true, opacity: 0 });
            const ff = new THREE.Mesh(ffGeo, ffMat);
            ff.userData = {
                baseX: (Math.random() - 0.5) * 12,
                baseY: 0.8 + Math.random() * 2.2,
                baseZ: (Math.random() - 0.5) * 12,
                phase: Math.random() * Math.PI * 2,
                speed: 0.8 + Math.random() * 0.8
            };
            fireflies.push(ff);
            worldGroup.add(ff);
        }

        // 겨울철 눈송이 텍스처 & 2중 입자 레이어 (잔눈 + 함박눈)
        const snowCanvas = document.createElement('canvas');
        snowCanvas.width = 32;
        snowCanvas.height = 32;
        const sCtx = snowCanvas.getContext('2d');
        const grad = sCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
        grad.addColorStop(0.45, 'rgba(245, 250, 255, 0.88)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        sCtx.fillStyle = grad;
        sCtx.fillRect(0, 0, 32, 32);
        const snowTexture = new THREE.CanvasTexture(snowCanvas);

        const layerSpecs = [
            { count: 320, size: 0.25, maxOpacity: 0.84, minSpeed: 1.0, maxSpeed: 1.7, windX: 0.28, amp: 0.42 },
            { count: 130, size: 0.42, maxOpacity: 0.92, minSpeed: 1.4, maxSpeed: 2.2, windX: 0.42, amp: 0.58 }
        ];
        const snowSpread = 28.0;
        const snowMaxY = 13.5;

        layerSpecs.forEach((spec) => {
            const positions = new Float32Array(spec.count * 3);
            const flakes = [];
            for (let i = 0; i < spec.count; i++) {
                const bx = (Math.random() - 0.5) * snowSpread;
                const by = 0.1 + Math.random() * (snowMaxY - 0.1);
                const bz = (Math.random() - 0.5) * snowSpread;
                positions[i * 3] = bx;
                positions[i * 3 + 1] = by;
                positions[i * 3 + 2] = bz;
                flakes.push({
                    baseX: bx,
                    baseZ: bz,
                    fallSpeed: spec.minSpeed + Math.random() * (spec.maxSpeed - spec.minSpeed),
                    driftPhase: Math.random() * Math.PI * 2,
                    driftFreq: 0.7 + Math.random() * 0.8,
                    driftAmp: spec.amp * (0.6 + Math.random() * 0.7)
                });
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            const mat = new THREE.PointsMaterial({
                color: 0xffffff,
                map: snowTexture,
                size: spec.size,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                sizeAttenuation: true
            });
            const points = new THREE.Points(geo, mat);
            points.visible = false;
            points.frustumCulled = false;
            worldGroup.add(points);
            snowLayers.push({
                points,
                mat,
                geo,
                flakes,
                windX: spec.windX,
                maxOpacity: spec.maxOpacity,
                halfSpan: snowSpread / 2,
                maxY: snowMaxY
            });
        });
    }

    buildDioramaIsland();
    buildEnvironmentProps();
    buildSkyElements();

    // 3. 낮/노을/밤 전환 상태 (0: 낮, 0.5: 노을, 1: 밤)
    let currentTimeValue = 0.0;
    let targetTimeValue = 0.0;
    let timeMode = 'day';
    let autoTimeCycle = true;

    const skyColor = new THREE.Color();
    const sunColor = new THREE.Color();

    function applyDayNightVisuals(t, elapsed = 0) {
        if (t <= 0.5) {
            const k = t * 2;
            skyColor.copy(SKY_COLORS.day).lerp(SKY_COLORS.sunset, k);
            sunColor.copy(SUN_COLORS.day).lerp(SUN_COLORS.sunset, k);
        } else {
            const k = (t - 0.5) * 2;
            skyColor.copy(SKY_COLORS.sunset).lerp(SKY_COLORS.night, k);
            sunColor.copy(SUN_COLORS.sunset).lerp(SUN_COLORS.night, k);
        }

        scene.background.copy(skyColor);
        scene.fog.color.copy(skyColor);

        document.body.classList.toggle('dark-mode', t > 0.65);

        const sunAngle = (1 - t) * (Math.PI * 0.42) + 0.08;
        sunLight.position.set(
            Math.cos(sunAngle) * 18,
            Math.sin(sunAngle) * 20,
            10 - t * 6
        );
        sunLight.color.copy(sunColor);
        sunLight.intensity = Math.max(0.14, (1 - t) * 2.3);

        hemiLight.intensity = 0.32 + (1 - t) * 0.85;
        hemiLight.color.copy(skyColor);
        moonLight.intensity = Math.max(0, (t - 0.45) * 1.1);

        // 밤이 될수록 농막 불빛, 알전구, 화로대 점등 계수 상승
        const lightFactor = Math.min(1, Math.max(0, (t - 0.32) / 0.45));

        clouds.forEach((c) => {
            const cloudOpacity = Math.max(0.12, 0.92 - t * 0.78);
            const mats = c.userData.cloudMaterials;
            if (Array.isArray(mats) && mats.length > 0) {
                mats.forEach((mat) => {
                    mat.opacity = cloudOpacity;
                });
            }
        });

        if (starsMesh) {
            starsMesh.material.opacity = Math.max(0, (t - 0.52) * 2.0);
        }

        const summerPresence = 1 - snowBlend;
        fireflies.forEach((ff) => {
            const blink = 0.5 + 0.5 * Math.sin(elapsed * 3.5 + ff.userData.phase);
            ff.material.opacity = Math.max(0, (t - 0.55) * 2.2) * blink * summerPresence;
        });

        snowTintColor.copy(SNOW_DAY_COLOR).lerp(SNOW_NIGHT_COLOR, t * 0.85);
        const snowLightMul = 1 - t * 0.22;
        snowLayers.forEach((layer) => {
            layer.mat.color.copy(snowTintColor);
            layer.mat.opacity = snowBlend * layer.maxOpacity * snowLightMul;
        });

        return { lightFactor, timeValue: t };
    }

    function setTimeMode(mode) {
        timeMode = mode;
        autoTimeCycle = false;
        if (mode === 'day') targetTimeValue = 0.0;
        else if (mode === 'sunset') targetTimeValue = 0.5;
        else if (mode === 'night') targetTimeValue = 1.0;
    }

    function toggleAutoCycle() {
        autoTimeCycle = !autoTimeCycle;
        return autoTimeCycle;
    }

    function getTimeState() {
        return {
            currentTimeValue,
            targetTimeValue,
            timeMode,
            autoTimeCycle
        };
    }

    function update(dt, elapsed) {
        if (autoTimeCycle) {
            // 약 2분(125초) 주기로 낮·노을·밤 자연 순환
            targetTimeValue = (Math.sin(elapsed * 0.05 - Math.PI / 2) + 1) * 0.5;
        }
        currentTimeValue += (targetTimeValue - currentTimeValue) * 0.045;

        const lightingState = applyDayNightVisuals(currentTimeValue, elapsed);

        // 나무 산들바람 흔들림
        swayTrees.forEach((tree) => {
            tree.rotation.z = Math.sin(elapsed * 1.3 + tree.userData.swayOffset) * 0.025;
            tree.rotation.x = Math.cos(elapsed * 1.1 + tree.userData.swayOffset) * 0.015;
        });

        // 구름 이동
        clouds.forEach((c) => {
            c.position.x += c.userData.speed * dt;
            if (c.position.x > 22) c.position.x = -22;
        });

        // 밤 반딧불이 비행
        fireflies.forEach((ff) => {
            const u = ff.userData;
            ff.position.set(
                u.baseX + Math.sin(elapsed * u.speed + u.phase) * 1.2,
                u.baseY + Math.cos(elapsed * u.speed * 1.3 + u.phase) * 0.45,
                u.baseZ + Math.cos(elapsed * u.speed * 0.8 + u.phase) * 1.2
            );
        });

        // 겨울 눈송이 하강 & 바람 흔들림
        const safeDt = Math.min(dt || 0.016, 0.1);
        snowBlend += ((isWinter ? 1 : 0) - snowBlend) * Math.min(1, safeDt * 3.5);
        const snowActive = isWinter || snowBlend > 0.005;

        snowLayers.forEach((layer) => {
            layer.points.visible = snowActive;
            if (!snowActive) return;

            const posAttr = layer.geo.getAttribute('position');
            const arr = posAttr.array;
            const span = layer.halfSpan * 2;

            for (let i = 0; i < layer.flakes.length; i++) {
                const f = layer.flakes[i];
                const idx = i * 3;
                let y = arr[idx + 1] - f.fallSpeed * safeDt;

                f.baseX += layer.windX * safeDt;
                if (f.baseX > layer.halfSpan) f.baseX -= span;

                if (y < 0.05) {
                    y = layer.maxY - Math.random() * 0.8;
                    f.baseX = (Math.random() - 0.5) * span;
                    f.baseZ = (Math.random() - 0.5) * span;
                }

                const sway = Math.sin(elapsed * f.driftFreq + f.driftPhase) * f.driftAmp;
                const swayZ = Math.cos(elapsed * f.driftFreq * 0.85 + f.driftPhase) * (f.driftAmp * 0.6);
                arr[idx] = f.baseX + sway;
                arr[idx + 1] = y;
                arr[idx + 2] = f.baseZ + swayZ;
            }
            posAttr.needsUpdate = true;
        });

        return lightingState;
    }

    function setSeason(seasonId) {
        isWinter = seasonId === 'winter';
        const pal = SEASON_PALETTES[seasonId] || SEASON_PALETTES.spring;
        if (grassMat) grassMat.color.setHex(pal.grass);
        roundLeafMats1.forEach((m) => m.color.setHex(pal.roundLeaf1));
        roundLeafMats2.forEach((m) => m.color.setHex(pal.roundLeaf2));
        pineLeafMats.forEach((m) => m.color.setHex(pal.pineLeaf));
        treeEntries.forEach((entry) => {
            if (entry.winterSlot && entry.winterSlot.children.length > 0) {
                entry.normalSlot.visible = !isWinter;
                entry.winterSlot.visible = isWinter;
            } else if (entry.normalSlot) {
                entry.normalSlot.visible = true;
                if (entry.winterSlot) entry.winterSlot.visible = false;
            }
        });
    }

    function setFieldLevel(level = 0) {
        const lv = Math.max(0, Math.min(5, Math.floor(level || 0)));
        if (lv === currentFieldLevel) return;
        currentFieldLevel = lv;
        const grow = lv * 2;
        const offset = lv * 1.0;

        if (grassTop) {
            grassTop.geometry.dispose();
            grassTop.geometry = new THREE.BoxGeometry(16 + grow, 0.8, 16 + grow);
        }
        if (dirtLayer) {
            dirtLayer.geometry.dispose();
            dirtLayer.geometry = new THREE.BoxGeometry(15.6 + grow, 1.4, 15.6 + grow);
        }
        if (rockLayer) {
            rockLayer.geometry.dispose();
            rockLayer.geometry = new THREE.BoxGeometry(14.4 + grow, 1.2, 14.4 + grow);
        }

        treeEntries.forEach(({ tree, baseX, baseZ }) => {
            tree.position.set(
                baseX + Math.sign(baseX) * offset,
                0,
                baseZ + Math.sign(baseZ) * offset
            );
        });
        rockEntries.forEach(({ mesh, baseX, baseZ }) => {
            mesh.position.set(
                baseX + Math.sign(baseX) * offset,
                mesh.position.y,
                baseZ + Math.sign(baseZ) * offset
            );
        });
        if (mailGroup) {
            mailGroup.position.set(2.1, 0, 7.1 + offset);
        }

        const nextShadowBound = 14 + offset * 1.2;
        sunLight.shadow.camera.left = -nextShadowBound;
        sunLight.shadow.camera.right = nextShadowBound;
        sunLight.shadow.camera.top = nextShadowBound;
        sunLight.shadow.camera.bottom = -nextShadowBound;
        sunLight.shadow.camera.updateProjectionMatrix();

        fenceBuildSeq += 1;
        const segs = getFenceSegments(7.4 + offset);
        buildPlaceholderFences(segs);
        tryUpgradeFencesWithGlb(segs, fenceBuildSeq);
    }

    // 초기 낮 상태 반영
    applyDayNightVisuals(currentTimeValue, 0);

    return {
        setTimeMode,
        toggleAutoCycle,
        setSeason,
        setFieldLevel,
        getTimeState,
        applyDayNightVisuals,
        update
    };
}
