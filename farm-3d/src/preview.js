import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { attachKittyEyesRig, createCampfireFireRig, loadModel, normalizeModelToGround } from './assetLoader.js';

const BASE_URL = import.meta.env.BASE_URL || '/';

let allModels = [];
let allTextures = [];
let filteredModels = [];
let activePack = 'ALL';
let activeCategory = 'ALL';
let searchText = '';
let selectedIndex = -1;

let normalizeToBox = true;
let showCabinGuide = false;
let showWireframe = false;
let autoRotate = true;
let isNightBg = false;

let scene;
let camera;
let renderer;
let controls;
let hemiLight;
let dirLight;
let fillLight;
let gridHelper;
let cabinGuideGroup;
let currentModelGroup = null;
let currentRawDims = null;
let currentModelInfo = null;
let currentMixer = null;
let bonfireFireEnabled = true;
let activeFireRig = null;
let kittyEyesEnabled = true;
let activeKittyEyesRig = null;
let loadToken = 0;

const clock = new THREE.Clock();

function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
}

function formatBytes(bytes) {
    if (!Number.isFinite(bytes)) return '-';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const FALLBACK_WHITE_TEXTURE_DATA =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function getPackFromRelPath(relPath) {
    const parts = relPath.split('/').filter(Boolean);
    if (parts.length <= 1) return '단일';
    if (parts[0] === 'low_poly_medieval_environment_pack_35_props') return '중세팩';
    if (parts[0] === 'low_poly_christams_cabin_fbx') return '크리스마스팩';
    if (parts[0] === 'assethunts_gamedev_starter_kit_farming_free_fbx_edition_v110') return '농사키트';
    return parts[0];
}

function getCategoryFromRelPath(relPath) {
    const parts = relPath.split('/').filter(Boolean);
    if (parts.length <= 1) return '루트(단일)';
    if (parts[0] === 'low_poly_medieval_environment_pack_35_props' && parts.length >= 2) {
        return `중세팩 · ${parts[1]}`;
    }
    if (parts[0] === 'low_poly_christams_cabin_fbx') {
        return '크리스마스팩';
    }
    if (parts[0] === 'assethunts_gamedev_starter_kit_farming_free_fbx_edition_v110') {
        const fbxIdx = parts.indexOf('FBX');
        if (fbxIdx >= 0 && parts[fbxIdx + 1]) {
            return `농사키트 · ${parts[fbxIdx + 1]}`;
        }
        return '농사키트';
    }
    return parts[0];
}

function createFbxTextureResolverForModel(relPath, missingOut) {
    const packRoot = relPath.split('/')[0] || '';
    return (fileName) => {
        if (!fileName) return null;
        const lower = fileName.toLowerCase();
        const samePack = allTextures.find(
            (t) => t.name.toLowerCase() === lower && t.relPath.startsWith(`${packRoot}/`)
        );
        if (samePack) return samePack.url;

        const anyPack = allTextures.find((t) => t.name.toLowerCase() === lower);
        if (anyPack) return anyPack.url;

        if (missingOut) missingOut.add(fileName);
        return FALLBACK_WHITE_TEXTURE_DATA;
    };
}

function initThreeViewer() {
    const host = document.getElementById('viewer-canvas-host');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1e293b);

    camera = new THREE.PerspectiveCamera(42, host.clientWidth / host.clientHeight, 0.05, 500);
    camera.position.set(5.2, 3.8, 5.6);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    host.appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.3;
    controls.target.set(0, 1.0, 0);

    hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.25);
    scene.add(hemiLight);

    dirLight = new THREE.DirectionalLight(0xfffbeb, 1.9);
    dirLight.position.set(8, 12, 7);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    scene.add(dirLight);

    fillLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    fillLight.position.set(-7, 5, -6);
    scene.add(fillLight);

    const floorGeo = new THREE.CircleGeometry(14, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92, metalness: 0.04 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.004;
    floor.receiveShadow = true;
    scene.add(floor);

    gridHelper = new THREE.GridHelper(16, 16, 0x64748b, 0x334155);
    scene.add(gridHelper);

    // 게임 내 Lv.1 농막(4.8m × 2.8m × 2.8m) 크기 비교용 와이어 박스
    cabinGuideGroup = new THREE.Group();
    const guideBox = new THREE.Box3(
        new THREE.Vector3(-2.4, 0, -1.4),
        new THREE.Vector3(2.4, 2.8, 1.4)
    );
    const guideHelper = new THREE.Box3Helper(guideBox, 0x34d399);
    cabinGuideGroup.add(guideHelper);
    cabinGuideGroup.visible = showCabinGuide;
    scene.add(cabinGuideGroup);

    window.addEventListener('resize', () => {
        camera.aspect = host.clientWidth / host.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(host.clientWidth, host.clientHeight);
    });
}

function applyThemeBackground() {
    if (!scene) return;
    if (isNightBg) {
        scene.background = new THREE.Color(0x090d16);
        hemiLight.intensity = 0.7;
        dirLight.intensity = 1.1;
        fillLight.intensity = 0.65;
    } else {
        scene.background = new THREE.Color(0x1e293b);
        hemiLight.intensity = 1.25;
        dirLight.intensity = 1.9;
        fillLight.intensity = 0.55;
    }
}

function computeModelStats(root) {
    let meshes = 0;
    let vertices = 0;
    let triangles = 0;
    const matNames = new Set();

    root.traverse((child) => {
        if (!child.isMesh || !child.geometry) return;
        meshes += 1;
        const pos = child.geometry.attributes?.position;
        if (pos) vertices += pos.count;
        const idx = child.geometry.index;
        triangles += idx ? Math.round(idx.count / 3) : (pos ? Math.round(pos.count / 3) : 0);

        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
            if (m && m.name) matNames.add(m.name);
        });
    });

    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    if (!box.isEmpty()) box.getSize(size);
    return { meshes, vertices, triangles, materials: [...matNames], size };
}

function applyWireframeToCurrent() {
    if (!currentModelGroup) return;
    currentModelGroup.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
            if (m && typeof m.wireframe === 'boolean') {
                m.wireframe = showWireframe;
            }
        });
    });
}

function disposeFireRig() {
    if (!activeFireRig) return;
    if (activeFireRig.group && activeFireRig.group.parent) {
        activeFireRig.group.parent.remove(activeFireRig.group);
    }
    activeFireRig = null;
}

function createBonfireFireRig(modelGroup) {
    const box = new THREE.Box3().setFromObject(modelGroup);
    const size = new THREE.Vector3();
    if (!box.isEmpty()) {
        box.getSize(size);
    } else {
        size.set(3, 1.5, 3);
    }
    const span = Math.max(size.x, size.z, 1);
    const height = Math.max(size.y, 0.8);
    const rig = createCampfireFireRig({
        span,
        height,
        emberCount: 10,
        lightDistance: span * 4.5
    });
    modelGroup.add(rig.group);
    return rig;
}

function updateFireRig(dt, elapsed) {
    if (!activeFireRig) return;
    activeFireRig.update(dt, elapsed, {
        lightFactor: isNightBg ? 1 : 0.6,
        baseIntensity: isNightBg ? 2.8 : 2.0,
        maxNightIntensity: 2.6
    });
}

function isBonfireAsset(info) {
    return Boolean(info && /bonfire/i.test(info.name || ''));
}

function syncBonfireFireState() {
    const fireBtn = document.getElementById('btn-bonfire-fire');
    const canLight = isBonfireAsset(currentModelInfo) && Boolean(currentModelGroup);
    if (fireBtn) {
        fireBtn.classList.toggle('hidden-input', !canLight);
        fireBtn.classList.toggle('active', bonfireFireEnabled);
        fireBtn.textContent = bonfireFireEnabled ? '🔥 불꽃 ON' : '🔥 불꽃 OFF';
    }
    disposeFireRig();
    if (canLight && bonfireFireEnabled) {
        activeFireRig = createBonfireFireRig(currentModelGroup);
    }
}

function isKittyAsset(info) {
    return Boolean(info && /kitty/i.test(info.name || ''));
}

function disposeKittyEyesRig() {
    if (!activeKittyEyesRig) return;
    activeKittyEyesRig.dispose();
    activeKittyEyesRig = null;
}

function syncKittyEyesState() {
    const eyesBtn = document.getElementById('btn-kitty-eyes');
    const canAttach = isKittyAsset(currentModelInfo) && Boolean(currentModelGroup);
    if (eyesBtn) {
        eyesBtn.classList.toggle('hidden-input', !canAttach);
        eyesBtn.classList.toggle('active', kittyEyesEnabled);
        eyesBtn.textContent = kittyEyesEnabled ? '👀 눈 붙이기 ON' : '👀 눈 붙이기 OFF';
    }
    disposeKittyEyesRig();
    if (canAttach && kittyEyesEnabled) {
        activeKittyEyesRig = attachKittyEyesRig(currentModelGroup);
    }
}

function clearCurrentModel() {
    disposeFireRig();
    disposeKittyEyesRig();
    if (currentMixer) {
        currentMixer.stopAllAction();
        currentMixer = null;
    }
    if (currentModelGroup) {
        scene.remove(currentModelGroup);
        currentModelGroup = null;
    }
}

function resetCameraToCurrent() {
    if (!currentModelGroup) {
        camera.position.set(5.2, 3.8, 5.6);
        controls.target.set(0, 1.0, 0);
        controls.update();
        return;
    }
    const box = new THREE.Box3().setFromObject(currentModelGroup);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    if (!box.isEmpty()) {
        box.getSize(size);
        box.getCenter(center);
    } else {
        size.set(2, 2, 2);
        center.set(0, 1, 0);
    }
    const maxDim = Math.max(size.x, size.y, size.z, 1.2);
    const dist = maxDim * 1.85;
    controls.target.copy(center);
    camera.position.set(center.x + dist * 0.72, center.y + dist * 0.55, center.z + dist * 0.78);
    controls.update();
}

function presentLoadedObject(rawObject, info) {
    clearCurrentModel();

    const rawBox = new THREE.Box3().setFromObject(rawObject);
    const rawSize = new THREE.Vector3();
    if (!rawBox.isEmpty()) rawBox.getSize(rawSize);
    currentRawDims = rawSize;
    currentModelInfo = info;

    let displayGroup;
    if (normalizeToBox) {
        displayGroup = normalizeModelToGround(rawObject, 3.0, { fitMode: 'contain' });
    } else {
        // 일반 FBX(cm)인 경우 0.01m 변환 참고 스케일
        const maxAxis = Math.max(rawSize.x, rawSize.y, rawSize.z);
        const unitScale = maxAxis > 30 ? 0.01 : 1;
        rawObject.scale.multiplyScalar(unitScale);
        displayGroup = normalizeModelToGround(
            rawObject,
            Math.max(rawSize.x, rawSize.y, rawSize.z) * unitScale || 2.0,
            { fitMode: 'contain' }
        );
    }

    currentModelGroup = displayGroup;
    applyWireframeToCurrent();
    scene.add(currentModelGroup);
    syncBonfireFireState();
    syncKittyEyesState();

    const anims = rawObject.userData?.animations || info.animations || [];
    if (anims.length > 0) {
        currentMixer = new THREE.AnimationMixer(currentModelGroup);
        const action = currentMixer.clipAction(anims[0]);
        action.play();
    }

    const stats = computeModelStats(currentModelGroup);
    document.getElementById('current-model-title').textContent = `${info.name} (${info.relPath})`;
    document.getElementById('inspector-stats').textContent =
        `메시 ${stats.meshes} · 정점 ${stats.vertices.toLocaleString()} · 삼각형 ${stats.triangles.toLocaleString()} · ` +
        `원본 치수 [${rawSize.x.toFixed(1)} × ${rawSize.y.toFixed(1)} × ${rawSize.z.toFixed(1)}]` +
        (anims.length > 0 ? ` · 애니메이션 ${anims.length}종` : '');

    resetCameraToCurrent();
}

async function selectModelByIndex(idx) {
    if (idx < 0 || idx >= filteredModels.length) return;
    selectedIndex = idx;
    renderAssetList();

    const item = filteredModels[idx];
    const token = ++loadToken;
    document.getElementById('current-model-title').textContent = `⏳ ${item.name} 불러오는 중...`;

    const missingTextures = new Set();
    const fbxTextureResolver = item.ext === '.fbx' ? createFbxTextureResolverForModel(item.relPath, missingTextures) : null;
    const loaded = await loadModel(item.url, 3.0, {
        fitMode: 'contain',
        fbxTextureResolver
    });
    if (token !== loadToken) return;

    if (!loaded) {
        document.getElementById('current-model-title').textContent = `❌ ${item.name} 로드 실패`;
        document.getElementById('inspector-stats').textContent = '파일 형식이 손상되었거나 지원되지 않는 에셋입니다.';
        return;
    }

    // loadModel이 이미 3m 정규화를 적용하므로 원본 치수 추출을 위해 unscaled 크기 확인
    const anims = loaded.userData?.animations || [];
    const innerObj = loaded.children[0] || loaded;
    const rawScale = innerObj.scale.x || 1;
    const normalizedSize = loaded.userData?.normalizedSize || new THREE.Vector3();
    const rawApprox = normalizedSize.clone().divideScalar(rawScale);

    clearCurrentModel();
    if (!normalizeToBox) {
        // 원본 cm 추정 비율(약 1/100)로 되돌려 보기
        const maxApprox = Math.max(rawApprox.x, rawApprox.y, rawApprox.z);
        const unitScale = maxApprox > 30 ? 0.01 : 1;
        const target = maxApprox * unitScale;
        if (target > 0) {
            const ratio = target / Math.max(normalizedSize.x, normalizedSize.y, normalizedSize.z, 1e-4);
            loaded.scale.setScalar(ratio);
        }
    }

    currentModelGroup = loaded;
    currentRawDims = rawApprox;
    currentModelInfo = item;
    applyWireframeToCurrent();
    scene.add(currentModelGroup);
    syncBonfireFireState();
    syncKittyEyesState();

    if (anims.length > 0) {
        currentMixer = new THREE.AnimationMixer(currentModelGroup);
        currentMixer.clipAction(anims[0]).play();
    }

    const stats = computeModelStats(currentModelGroup);
    document.getElementById('current-model-title').textContent = `${item.name} (${item.relPath})`;
    const missingNote = missingTextures.size > 0
        ? ` · ⚠️ 텍스처 미포함(${[...missingTextures].join(', ')})`
        : '';
    document.getElementById('inspector-stats').textContent =
        `크기 ${formatBytes(item.sizeBytes)} · 메시 ${stats.meshes} · 정점 ${stats.vertices.toLocaleString()} · 삼각형 ${stats.triangles.toLocaleString()} · ` +
        `원본 치수 [${rawApprox.x.toFixed(1)} × ${rawApprox.y.toFixed(1)} × ${rawApprox.z.toFixed(1)}]` +
        (anims.length > 0 ? ` · 애니메이션 ${anims.length}종` : '') +
        missingNote;

    resetCameraToCurrent();
}

async function openDroppedLocalFiles(fileList) {
    const files = [...(fileList || [])];
    if (files.length === 0) return;

    const modelFile = files.find((f) => /\.(fbx|glb|gltf)$/i.test(f.name));
    if (!modelFile) {
        document.getElementById('inspector-stats').textContent = '❌ .fbx, .glb 또는 .gltf 파일을 포함해 선택해 주세요.';
        return;
    }

    const blobMap = new Map();
    files.forEach((f) => {
        blobMap.set(f.name.toLowerCase(), URL.createObjectURL(f));
    });

    const mgr = new THREE.LoadingManager();
    mgr.setURLModifier((url) => {
        const clean = url.replace(/\\/g, '/').split('?')[0].split('/').pop().toLowerCase();
        return blobMap.get(clean) || url;
    });

    const buffer = await modelFile.arrayBuffer();
    const ext = modelFile.name.split('.').pop().toLowerCase();
    document.getElementById('current-model-title').textContent = `⏳ ${modelFile.name} 여는 중...`;

    if (ext === 'fbx') {
        const loader = new FBXLoader(mgr);
        try {
            const obj = loader.parse(buffer, '');
            presentLoadedObject(obj, {
                name: modelFile.name,
                relPath: '로컬 파일 직접 열기',
                animations: obj.animations || []
            });
        } catch {
            document.getElementById('current-model-title').textContent = `❌ ${modelFile.name} 파싱 실패`;
        }
        return;
    }

    const draco = new DRACOLoader();
    draco.setDecoderPath(`${BASE_URL}draco/`);
    const gltf = new GLTFLoader(mgr);
    gltf.setDRACOLoader(draco);
    gltf.parse(
        buffer,
        '',
        (res) => {
            presentLoadedObject(res.scene, {
                name: modelFile.name,
                relPath: '로컬 파일 직접 열기',
                animations: res.animations || []
            });
        },
        () => {
            document.getElementById('current-model-title').textContent = `❌ ${modelFile.name} 파싱 실패`;
        }
    );
}

function renderCategories() {
    const bar = document.getElementById('category-bar');
    bar.replaceChildren();

    const packs = ['ALL', ...new Set(allModels.map((m) => m.pack))];
    packs.forEach((pack) => {
        const count = pack === 'ALL'
            ? allModels.length
            : allModels.filter((m) => m.pack === pack).length;
        const label = pack === 'ALL' ? `전체 (${count})` : `${pack} (${count})`;
        const chip = createEl('button', `cat-chip${activePack === pack ? ' active' : ''}`, label);
        chip.type = 'button';
        chip.addEventListener('click', () => {
            activePack = pack;
            activeCategory = 'ALL';
            renderCategories();
            applyFilter();
        });
        bar.appendChild(chip);
    });

    const selectEl = document.getElementById('subcategory-select');
    if (selectEl) {
        selectEl.replaceChildren();
        const packModels = activePack === 'ALL'
            ? allModels
            : allModels.filter((m) => m.pack === activePack);

        const allOpt = document.createElement('option');
        allOpt.value = 'ALL';
        allOpt.textContent = `세부 폴더: 전체 (${packModels.length})`;
        selectEl.appendChild(allOpt);

        const cats = [...new Set(packModels.map((m) => m.category))];
        cats.forEach((cat) => {
            const count = packModels.filter((m) => m.category === cat).length;
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = `${cat} (${count})`;
            selectEl.appendChild(opt);
        });
        selectEl.value = cats.includes(activeCategory) ? activeCategory : 'ALL';
    }
}

function applyFilter() {
    const q = searchText.trim().toLowerCase();
    const curSelectedUrl = selectedIndex >= 0 && filteredModels[selectedIndex] ? filteredModels[selectedIndex].url : null;

    filteredModels = allModels.filter((m) => {
        if (activePack !== 'ALL' && m.pack !== activePack) return false;
        if (activeCategory !== 'ALL' && m.category !== activeCategory) return false;
        if (!q) return true;
        return m.name.toLowerCase().includes(q) || m.relPath.toLowerCase().includes(q);
    });

    selectedIndex = curSelectedUrl ? filteredModels.findIndex((m) => m.url === curSelectedUrl) : -1;
    renderAssetList();
}

function renderAssetList() {
    const listEl = document.getElementById('asset-list');
    listEl.replaceChildren();
    document.getElementById('asset-count-label').textContent = `표시 ${filteredModels.length} / 전체 ${allModels.length}개`;

    if (filteredModels.length === 0) {
        listEl.appendChild(
            createEl('div', 'empty-note', '조건에 맞는 모델이 없습니다.\nGLB_DOWNLOAD 폴더를 확인하거나 우측 상단 "📂 열기"를 이용해 주세요.')
        );
        return;
    }

    filteredModels.forEach((item, idx) => {
        const btn = createEl('button', `asset-item${idx === selectedIndex ? ' active' : ''}`);
        btn.type = 'button';

        const meta = createEl('div', 'asset-meta');
        meta.appendChild(createEl('div', 'asset-name', item.name));
        meta.appendChild(createEl('div', 'asset-sub', `${item.category} · ${formatBytes(item.sizeBytes)}`));
        btn.appendChild(meta);

        const extName = item.ext.replace('.', '').toLowerCase();
        btn.appendChild(createEl('span', `ext-badge ${extName === 'fbx' ? 'ext-fbx' : 'ext-glb'}`, extName));

        btn.addEventListener('click', () => selectModelByIndex(idx));
        listEl.appendChild(btn);
    });
}

async function fetchLocalAssetList() {
    try {
        const res = await fetch('/__local-assets/list.json', { cache: 'no-store' });
        if (!res.ok) throw new Error('list fetch failed');
        const data = await res.json();
        allTextures = Array.isArray(data.textures) ? data.textures : [];
        allModels = (Array.isArray(data.models) ? data.models : []).map((m) => ({
            ...m,
            pack: getPackFromRelPath(m.relPath),
            category: getCategoryFromRelPath(m.relPath)
        }));
        renderCategories();
        applyFilter();
        if (filteredModels.length > 0) {
            selectModelByIndex(0);
        }
    } catch {
        const listEl = document.getElementById('asset-list');
        listEl.replaceChildren(
            createEl('div', 'empty-note', '로컬 개발 서버(`vite`)에서 실행 중이 아니거나 GLB_DOWNLOAD 폴더를 찾지 못했습니다.\n"📂 열기" 또는 드래그 앤 드롭으로 파일을 직접 열 수 있습니다.')
        );
    }
}

function setupPreviewUI() {
    const layoutEl = document.getElementById('preview-layout');
    const sidebarEl = document.getElementById('preview-sidebar');
    const filterPanelEl = document.getElementById('filter-panel');
    const toggleFiltersBtn = document.getElementById('btn-toggle-filters');
    const collapseSidebarBtn = document.getElementById('btn-collapse-sidebar');
    const toggleSidebarBtn = document.getElementById('btn-toggle-sidebar');

    const syncSidebarState = (collapsed) => {
        if (sidebarEl) sidebarEl.classList.toggle('collapsed', collapsed);
        if (layoutEl) layoutEl.classList.toggle('sidebar-hidden', collapsed);
        if (toggleSidebarBtn) {
            toggleSidebarBtn.classList.toggle('active', collapsed);
            toggleSidebarBtn.textContent = collapsed ? '📦 목록 열기' : '📦 목록';
        }
        window.dispatchEvent(new Event('resize'));
    };

    if (collapseSidebarBtn) {
        collapseSidebarBtn.addEventListener('click', () => syncSidebarState(true));
    }
    if (toggleSidebarBtn) {
        toggleSidebarBtn.addEventListener('click', () => {
            const isCollapsed = sidebarEl ? sidebarEl.classList.contains('collapsed') : false;
            syncSidebarState(!isCollapsed);
        });
    }

    if (toggleFiltersBtn && filterPanelEl) {
        toggleFiltersBtn.addEventListener('click', () => {
            const collapsed = filterPanelEl.classList.toggle('collapsed');
            toggleFiltersBtn.classList.toggle('active', !collapsed);
            toggleFiltersBtn.textContent = collapsed ? '🔽 필터' : '🔼 필터';
        });
    }

    document.getElementById('asset-search').addEventListener('input', (e) => {
        searchText = e.target.value;
        applyFilter();
    });

    const subcatSelect = document.getElementById('subcategory-select');
    if (subcatSelect) {
        subcatSelect.addEventListener('change', (e) => {
            activeCategory = e.target.value || 'ALL';
            applyFilter();
            if (filteredModels.length > 0 && selectedIndex < 0) {
                selectModelByIndex(0);
            }
        });
    }

    const picker = document.getElementById('local-file-picker');
    document.getElementById('btn-pick-files').addEventListener('click', () => picker.click());
    picker.addEventListener('change', (e) => {
        if (e.target.files?.length) openDroppedLocalFiles(e.target.files);
        picker.value = '';
    });

    document.getElementById('btn-prev').addEventListener('click', () => {
        if (filteredModels.length === 0) return;
        const nextIdx = selectedIndex <= 0 ? filteredModels.length - 1 : selectedIndex - 1;
        selectModelByIndex(nextIdx);
    });

    document.getElementById('btn-next').addEventListener('click', () => {
        if (filteredModels.length === 0) return;
        const nextIdx = (selectedIndex + 1) % filteredModels.length;
        selectModelByIndex(nextIdx);
    });

    document.getElementById('btn-copy-path').addEventListener('click', async () => {
        if (!currentModelInfo) return;
        try {
            await navigator.clipboard.writeText(currentModelInfo.relPath);
            document.getElementById('btn-copy-path').textContent = '✅ 복사됨!';
            setTimeout(() => {
                document.getElementById('btn-copy-path').textContent = '📋 경로 복사';
            }, 1400);
        } catch {
            // 클립보드 권한 미지원 시 무시
        }
    });

    const fireBtn = document.getElementById('btn-bonfire-fire');
    if (fireBtn) {
        fireBtn.addEventListener('click', () => {
            bonfireFireEnabled = !bonfireFireEnabled;
            syncBonfireFireState();
        });
    }

    const eyesBtn = document.getElementById('btn-kitty-eyes');
    if (eyesBtn) {
        eyesBtn.addEventListener('click', () => {
            kittyEyesEnabled = !kittyEyesEnabled;
            syncKittyEyesState();
        });
    }

    const scaleBtn = document.getElementById('btn-scale-mode');
    scaleBtn.addEventListener('click', () => {
        normalizeToBox = !normalizeToBox;
        scaleBtn.classList.toggle('active', normalizeToBox);
        scaleBtn.textContent = normalizeToBox ? '📐 크기: 3m 맞춤' : '📐 크기: 원본 비율';
        if (selectedIndex >= 0) selectModelByIndex(selectedIndex);
    });

    const guideBtn = document.getElementById('btn-cabin-guide');
    guideBtn.addEventListener('click', () => {
        showCabinGuide = !showCabinGuide;
        if (cabinGuideGroup) cabinGuideGroup.visible = showCabinGuide;
        guideBtn.classList.toggle('active', showCabinGuide);
    });

    const wireBtn = document.getElementById('btn-wireframe');
    wireBtn.addEventListener('click', () => {
        showWireframe = !showWireframe;
        wireBtn.classList.toggle('active', showWireframe);
        applyWireframeToCurrent();
    });

    const rotBtn = document.getElementById('btn-autorotate');
    rotBtn.addEventListener('click', () => {
        autoRotate = !autoRotate;
        if (controls) controls.autoRotate = autoRotate;
        rotBtn.classList.toggle('active', autoRotate);
        rotBtn.textContent = autoRotate ? '🔄 회전 ON' : '🔄 회전 OFF';
    });

    const themeBtn = document.getElementById('btn-theme');
    themeBtn.addEventListener('click', () => {
        isNightBg = !isNightBg;
        themeBtn.classList.toggle('active', isNightBg);
        themeBtn.textContent = isNightBg ? '☀️ 낮 배경' : '🌙 밤 배경';
        applyThemeBackground();
    });

    document.getElementById('btn-reset-cam').addEventListener('click', resetCameraToCurrent);

    window.addEventListener('keydown', (e) => {
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        if (e.key === 'ArrowRight') {
            document.getElementById('btn-next').click();
        } else if (e.key === 'ArrowLeft') {
            document.getElementById('btn-prev').click();
        }
    });

    const wrap = document.getElementById('viewport-wrap');
    const dropOverlay = document.getElementById('drop-overlay');
    wrap.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropOverlay.classList.add('visible');
    });
    wrap.addEventListener('dragleave', () => {
        dropOverlay.classList.remove('visible');
    });
    wrap.addEventListener('drop', (e) => {
        e.preventDefault();
        dropOverlay.classList.remove('visible');
        if (e.dataTransfer?.files?.length) {
            openDroppedLocalFiles(e.dataTransfer.files);
        }
    });
}

function animate() {
    requestAnimationFrame(animate);
    const dt = clock.getDelta();
    const elapsed = clock.elapsedTime;
    if (currentMixer) currentMixer.update(dt);
    updateFireRig(dt, elapsed);
    if (activeKittyEyesRig) activeKittyEyesRig.update(dt, elapsed);
    if (controls) controls.update();
    if (renderer && scene && camera) renderer.render(scene, camera);
}

window.addEventListener('DOMContentLoaded', () => {
    initThreeViewer();
    setupPreviewUI();
    fetchLocalAssetList();
    animate();
});
