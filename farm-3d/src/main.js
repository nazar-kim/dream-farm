import * as THREE from 'three';
import { createEnvironment } from './environment.js';
import {
    CROP_TYPES,
    SEASON_SPEED_MULTIPLIER,
    SEASON_VALUE_MULTIPLIER,
    createGarden
} from './garden.js';
import { version as PKG_VERSION } from '../package.json';
import {
    deleteFarmFromCloud,
    fetchNeighborFarms,
    getFirebaseUser,
    incrementNeighborLikes,
    initFirebaseAuth,
    loadFarmFromCloud,
    publishNeighborFarm,
    saveFarmToCloud,
    signInWithGoogleAccount,
    signOutToGuest,
    unpublishNeighborFarm
} from './firebaseClient.js';

const SEASONS = [
    { id: 'spring', name: '봄', icon: '🌸' },
    { id: 'summer', name: '여름', icon: '☀️' },
    { id: 'autumn', name: '가을', icon: '🍁' },
    { id: 'winter', name: '겨울', icon: '❄️' }
];

/* =====================================================================
   1. 게임 상태(State) 및 데이터 정의
===================================================================== */
const NAME_ADJECTIVES = [
    '포근한', '햇살가득', '푸른', '노을빛', '바람쉬는', '소박한',
    '반짝이는', '달콤한', '향기로운', '여유로운', '초록빛', '고즈넉한',
    '따뜻한', '별빛아래', '이슬맺힌', '싱그러운'
];

const NAME_NOUNS = [
    '오두막', '쉼터', '컨테이너', '아지트', '산장', '정원',
    '다락방', '별장', '농막', '마당집', '숲속집', '풍경집'
];

const BODY_COLOR_PRESETS = [
    { name: '코지 블루', hex: '#2b6cb0' },
    { name: '편백 우드', hex: '#deb382' },
    { name: '크림 아이보리', hex: '#f5f0e6' },
    { name: '세이지 그린', hex: '#3b7a57' },
    { name: '테라코타', hex: '#c05621' },
    { name: '머스타드', hex: '#d69e2e' },
    { name: '라벤더', hex: '#6b46c1' },
    { name: '슬레이트 그레이', hex: '#475569' }
];

const ROOF_COLOR_PRESETS = [
    { name: '딥 네이비', hex: '#1e4e8c' },
    { name: '다크 차콜', hex: '#28313b' },
    { name: '브릭 레드', hex: '#9b2c2c' },
    { name: '포레스트 그린', hex: '#22543d' },
    { name: '코퍼 오렌지', hex: '#d96b43' },
    { name: '초코 브라운', hex: '#5c3a21' },
    { name: '라이트 실버', hex: '#94a3b8' },
    { name: '딥 퍼플', hex: '#4c1d95' }
];

function generateRandomFarmTitle() {
    const adj = NAME_ADJECTIVES[Math.floor(Math.random() * NAME_ADJECTIVES.length)];
    const noun = NAME_NOUNS[Math.floor(Math.random() * NAME_NOUNS.length)];
    return `${adj} ${noun}`;
}

const FARM_TIERS = [
    {
        tier: 1,
        name: '파란 중고 컨테이너 농막',
        desc: '소박하지만 나만의 주말 아지트! 기본 수익 +5원/초',
        cost: 0,
        baseIncome: 5,
        badge: 'Lv.1'
    },
    {
        tier: 2,
        name: '편백나무 목조 농막',
        desc: '넓은 나무 데크와 감성 어닝! 기본 수익 4배, 수확가 1.5배!',
        cost: 6000,
        baseIncome: 20,
        badge: 'Lv.2'
    },
    {
        tier: 3,
        name: '모던 체류형 힐링 쉼터',
        desc: '태양광 패널, 굴뚝 벽난로, 통창이 있는 최종 드림 농막! 기본 수익 13배, 수확가 2배!',
        cost: 45000,
        baseIncome: 65,
        badge: 'Lv.3'
    }
];

const DECO_ITEMS = [
    {
        id: 'stringLights',
        category: 'lights',
        name: '감성 알전구',
        icon: '💡',
        desc: '농막과 마당을 잇는 따뜻한 꼬마전구 줄조명입니다.',
        buff: '초당 수익 +4원',
        cost: 1200,
        currency: 'gold',
        incomeBonus: 4
    },
    {
        id: 'firepit',
        category: 'props',
        name: '불멍 화로대',
        icon: '🔥',
        desc: '밤이 되면 타닥타닥 따뜻한 불꽃과 불티가 피어오릅니다.',
        buff: '초당 +6원 · 밤 수익 +20%',
        cost: 2200,
        currency: 'gold',
        incomeBonus: 6
    },
    {
        id: 'jangdokdae',
        category: 'props',
        name: '전통 장독대',
        icon: '🏺',
        desc: '윤기 나는 항아리들이 모인 정겨운 시골 감성 공간.',
        buff: '초당 +10원 · 작물 수확가 +30%',
        cost: 7500,
        currency: 'gold',
        incomeBonus: 10
    },
    {
        id: 'pyeongsang',
        category: 'props',
        name: '원목 평상 & 파라솔',
        icon: '⛱️',
        desc: '수박 한 통 썰어먹기 딱 좋은 그늘막 평상입니다.',
        buff: '초당 수익 +16원',
        cost: 12000,
        currency: 'gold',
        incomeBonus: 16
    },
    {
        id: 'puppy',
        category: 'props',
        name: "시고르자브종 '백구'",
        icon: '🐕',
        desc: '꼬리를 흔들며 마당을 지키는 귀여운 시골 강아지!',
        buff: '인심 포인트 전용 · 수익 +24원',
        cost: 50,
        currency: 'heart',
        incomeBonus: 24
    },
    {
        id: 'christmasTree',
        category: 'props',
        name: '크리스마스 트리',
        icon: '🎄',
        desc: '반짝이는 오색 전구와 황금 별이 밤마당을 포근하게 비추는 트리!',
        buff: '마당 꾸미기 · 야간 점등 · 수익 +14원',
        cost: 5500,
        currency: 'gold',
        incomeBonus: 14
    },
    {
        id: 'snowman',
        category: 'props',
        name: '겨울 눈사람',
        icon: '⛄',
        desc: '빨간 목도리와 중절모를 쓴 포근한 마당 눈사람입니다!',
        buff: '마당 꾸미기 · 수익 +10원',
        cost: 2800,
        currency: 'gold',
        incomeBonus: 10
    },
    {
        id: 'catBowl',
        category: 'props',
        name: '고양이 밥그릇',
        icon: '🥣',
        desc: '고소한 사료와 물그릇을 놓아두면 치즈태비 길고양이가 저절로 찾아옵니다!',
        buff: '배치 시 고양이 자동 방문 🐱 · 수익 +18원',
        cost: 3800,
        currency: 'gold',
        incomeBonus: 18
    }
];

// 복수 설치 및 개별 이동 가능한 조명 메타
const PLACED_LIGHT_META = {
    groundLights: {
        name: '볼라드 바닥 조명',
        shortLabel: '✨ 바닥등',
        icon: '✨',
        desc: '디딤돌 길 양옆에 하나씩 놓아 입구를 은은하게 밝혀주는 모던 볼라드등입니다.',
        buff: '개당 초당 수익 +2원',
        cost: 350,
        incomeBonus: 2,
        maxCount: 20
    },
    gardenLamp: {
        name: '시골 감성 가로등',
        shortLabel: '🏮 가로등',
        icon: '🏮',
        desc: '마당을 따뜻하게 밝혀주는 클래식 철제 가로등입니다.',
        buff: '개당 초당 수익 +6원',
        cost: 1800,
        incomeBonus: 6,
        maxCount: 6
    },
    campfireLantern: {
        name: '캠핑 랜턴 스탠드',
        shortLabel: '🏕️ 랜턴',
        icon: '🏕️',
        desc: '스탠드에 매단 호박색 캠핑 랜턴이 아늑한 밤을 만들어줍니다.',
        buff: '개당 초당 수익 +9원',
        cost: 3200,
        incomeBonus: 9,
        maxCount: 6
    },
    pinpointSpot: {
        name: '핀포인트 스팟 조명',
        shortLabel: '🔦 핀조명',
        icon: '🔦',
        desc: '45° 각도로 상단을 비춰 농막 외벽과 지붕·트리를 은은하게 강조해줍니다.',
        buff: '개당 초당 수익 +8원',
        cost: 2400,
        incomeBonus: 8,
        maxCount: 6
    }
};

// 이동 배치 가능한 마당 소품 메타 (감성 알전구 제외)
const MOVABLE_DECO_META = {
    firepit: { label: '🔥 화로대', width: 3.0, depth: 2.8, defaultPos: { x: -4.0, z: 1.6 } },
    jangdokdae: { label: '🏺 장독대', width: 2.6, depth: 2.3, defaultPos: { x: 4.8, z: -2.5 } },
    pyeongsang: { label: '⛱️ 평상', width: 2.8, depth: 2.4, defaultPos: { x: 4.6, z: 2.2 } },
    puppy: { label: '🐕 백구집', width: 2.0, depth: 2.4, defaultPos: { x: -4.3, z: -2.5 } },
    christmasTree: { label: '🎄 트리', width: 2.2, depth: 2.2, defaultPos: { x: 4.5, z: -0.2 } },
    snowman: { label: '⛄ 눈사람', width: 1.8, depth: 1.8, defaultPos: { x: 2.8, z: 3.4 } },
    catBowl: { label: '🥣 고양이밥', width: 1.6, depth: 1.2, defaultPos: { x: -2.2, z: -0.6 } }
};

const PATH_TILE_COST = 300;
const MAX_PATH_TILES = 44;
const INITIAL_TILE_COUNT = 6;

const BASE_FIELD_COLS = 7; // 기본 7×7칸 (14m × 14m = 196㎡)
const FIELD_CELL_METERS = 2; // 가로·세로 +1줄 확장당 +2m (반경 +1m)
const MAX_FIELD_LEVEL = 5; // 최대 12×12칸 (24m × 24m = 576㎡)
const FIELD_INCOME_PER_LEVEL = 5; // 확장 1단계당 마당 활용 초당 수익 보너스

function clampFieldLevel(level) {
    return Math.max(0, Math.min(MAX_FIELD_LEVEL, Math.floor(level || 0)));
}

function getFieldMetrics(level = 0) {
    const lv = clampFieldLevel(level);
    const cols = BASE_FIELD_COLS + lv;
    const span = cols * FIELD_CELL_METERS;
    const area = span * span;
    const halfExpand = lv * (FIELD_CELL_METERS / 2);
    return {
        level: lv,
        cols,
        span,
        area,
        yardBound: 7.1 + halfExpand,
        tileBound: 7.2 + halfExpand
    };
}

function getFieldExpansionCostInfo(curLevel = 0) {
    const lv = clampFieldLevel(curLevel);
    if (lv >= MAX_FIELD_LEVEL) return null;
    const cur = getFieldMetrics(lv);
    const next = getFieldMetrics(lv + 1);
    const addedArea = next.area - cur.area;
    // 확장할수록 ㎡당 단가가 상승 (30 → 50 → 82 → 135 → 222원/㎡)
    const pricePerSqm = Math.round(30 * Math.pow(1.65, lv));
    const cost = Math.round((addedArea * pricePerSqm) / 100) * 100;
    return {
        cur,
        next,
        addedArea,
        pricePerSqm,
        cost,
        bonusIncome: FIELD_INCOME_PER_LEVEL
    };
}

// 내 농막 저장 데이터 (농막 Lv.1과 3x3 텃밭, 기본 디딤돌 6개 제공)
const myFarmState = {
    ownerName: '나',
    farmTitle: generateRandomFarmTitle(),
    gold: 3000,
    hearts: 10,
    tier: 1,
    maxTier: 1,
    fieldLevel: 0,
    season: 'spring',
    gardenRows: ['lettuce', 'tomato', 'sweetpotato'],
    colors: {
        bodyColor: '#2b6cb0',
        roofColor: '#1e4e8c'
    },
    cabinPos: { x: 0.2, z: -2.5 },
    cabinRot: 0,
    gardenPos: { x: -3.4, z: 4.7 },
    gardenRot: 0,
    pathTiles: [
        { id: 'tile_1', pos: { x: 0.2, z: 1.6 }, rot: 0 },
        { id: 'tile_2', pos: { x: 0.5, z: 2.7 }, rot: 0.8 },
        { id: 'tile_3', pos: { x: 0.1, z: 3.8 }, rot: 1.6 },
        { id: 'tile_4', pos: { x: 0.6, z: 4.9 }, rot: 2.4 },
        { id: 'tile_5', pos: { x: 0.2, z: 6.0 }, rot: 3.2 },
        { id: 'tile_6', pos: { x: 0.4, z: 7.1 }, rot: 4.0 }
    ],
    placedLights: [],
    decoTransforms: {
        firepit: { pos: { x: -4.0, z: 1.6 }, rot: 0 },
        jangdokdae: { pos: { x: 4.8, z: -2.5 }, rot: 0 },
        pyeongsang: { pos: { x: 4.6, z: 2.2 }, rot: 0 },
        puppy: { pos: { x: -4.3, z: -2.5 }, rot: 0 },
        christmasTree: { pos: { x: 4.5, z: -0.2 }, rot: 0 },
        snowman: { pos: { x: 2.8, z: 3.4 }, rot: 0 },
        catBowl: { pos: { x: -2.2, z: -0.6 }, rot: 0 }
    },
    decorations: {
        firepit: false,
        stringLights: true,
        jangdokdae: false,
        pyeongsang: false,
        puppy: false,
        christmasTree: false,
        snowman: false,
        catBowl: false
    },
    treeTwinkle: false
};

// 이웃집 스냅샷 목업 데이터
const NEIGHBOR_SNAPSHOTS = [
    {
        id: 'neighbor_4',
        ownerName: '나자르킴',
        farmTitle: '나자르킴의 매원리 농막',
        likes: 256,
        tier: 3,
        fieldLevel: 1,
        season: 'winter',
        gardenRows: ['cabbage', 'radish', 'sweetpotato'],
        colors: { bodyColor: '#475569', roofColor: '#28313b' },
        cabinPos: { x: 0, z: -4 },
        cabinRot: 0,
        gardenPos: { x: -3.4, z: 4.7 },
        gardenRot: 0,
        pathTiles: [
            { id: 'tile_1', pos: { x: 0.25, z: 1.5 }, rot: 0 },
            { id: 'tile_2', pos: { x: 0.5, z: 2.7 }, rot: 0.8 },
            { id: 'tile_3', pos: { x: 0.1, z: 3.8 }, rot: 1.6 },
            { id: 'tile_4', pos: { x: 0.6, z: 4.9 }, rot: 2.4 },
            { id: 'tile_5', pos: { x: 0.2, z: 6 }, rot: 3.2 },
            { id: 'tile_6', pos: { x: 0.4, z: 7.1 }, rot: 4 },
            { id: 'tile_7', pos: { x: 0.75, z: 0.25 }, rot: 0 },
            { id: 'tile_8', pos: { x: -0.25, z: -1 }, rot: 0 }
        ],
        placedLights: [
            { id: 'light_1', type: 'gardenLamp', pos: { x: 4, z: 1 }, rot: 0 },
            { id: 'light_2', type: 'groundLights', pos: { x: -0.25, z: 2.5 }, rot: 0 },
            { id: 'light_3', type: 'groundLights', pos: { x: 1.25, z: 5.75 }, rot: 0 },
            { id: 'light_4', type: 'groundLights', pos: { x: 0, z: 4.5 }, rot: 0 },
            { id: 'light_5', type: 'campfireLantern', pos: { x: 1.75, z: 1.75 }, rot: 0 },
            { id: 'light_6', type: 'gardenLamp', pos: { x: -7, z: 2.75 }, rot: 0 },
            { id: 'light_7', type: 'gardenLamp', pos: { x: -1.25, z: 1.75 }, rot: 0 },
            { id: 'light_8', type: 'gardenLamp', pos: { x: -6.5, z: 6.75 }, rot: 0 }
        ],
        decoTransforms: {
            firepit: { pos: { x: 3, z: 2.5 }, rot: 1.5707963267948966 },
            jangdokdae: { pos: { x: 4.8, z: -2.5 }, rot: 0 },
            pyeongsang: { pos: { x: 4.6, z: 2.2 }, rot: 0 },
            puppy: { pos: { x: -4.5, z: -2 }, rot: 0 },
            christmasTree: { pos: { x: 3.5, z: 5.5 }, rot: 0 },
            snowman: { pos: { x: 6, z: -0.5 }, rot: 0 },
            catBowl: { pos: { x: -3, z: 1 }, rot: 0 }
        },
        decorations: {
            firepit: true,
            stringLights: true,
            jangdokdae: false,
            pyeongsang: false,
            puppy: true,
            christmasTree: true,
            snowman: true,
            catBowl: true
        },
        guestbook: '겨울 눈 내리는 매원리 농막에 트리랑 눈사람, 고양이까지 다 있어요 ⛄🎄🐱'
    },
    {
        id: 'neighbor_1',
        ownerName: '김이장님',
        farmTitle: '이장님네 황금 쉼터',
        likes: 128,
        tier: 3,
        fieldLevel: 0,
        season: 'autumn',
        gardenRows: ['sweetpotato', 'pumpkin', 'tomato'],
        colors: { bodyColor: '#f5f0e6', roofColor: '#28313b' },
        cabinPos: { x: 0.2, z: -2.5 },
        cabinRot: 0,
        gardenPos: { x: -3.4, z: 4.7 },
        gardenRot: 0,
        decorations: {
            firepit: true,
            stringLights: true,
            jangdokdae: true,
            pyeongsang: true,
            puppy: true
        },
        guestbook: '고추 농사가 아주 잘 됐네요~ 놀러 오세요!'
    },
    {
        id: 'neighbor_2',
        ownerName: '캠핑러 민수',
        farmTitle: '불멍 장인의 주말농막',
        likes: 84,
        tier: 2,
        fieldLevel: 0,
        season: 'summer',
        gardenRows: ['watermelon', 'corn', 'tomato'],
        colors: { bodyColor: '#deb382', roofColor: '#9b2c2c' },
        cabinPos: { x: 0.2, z: -2.5 },
        cabinRot: 0,
        gardenPos: { x: -3.4, z: 4.7 },
        gardenRot: 0,
        decorations: {
            firepit: true,
            stringLights: true,
            jangdokdae: false,
            pyeongsang: true,
            puppy: true
        },
        guestbook: '밤 모드로 바꾸고 화로대 구경하고 가세요 🔥'
    },
    {
        id: 'neighbor_3',
        ownerName: '도시탈출 지영',
        farmTitle: '초보 농부의 블루 컨테이너',
        likes: 42,
        tier: 1,
        fieldLevel: 0,
        season: 'spring',
        gardenRows: ['lettuce', 'strawberry', 'pea'],
        colors: { bodyColor: '#3b7a57', roofColor: '#22543d' },
        cabinPos: { x: 0.2, z: -2.5 },
        cabinRot: 0,
        gardenPos: { x: -3.4, z: 4.7 },
        gardenRot: 0,
        decorations: {
            firepit: false,
            stringLights: true,
            jangdokdae: true,
            pyeongsang: false,
            puppy: false
        },
        guestbook: '이제 막 5도 2촌 시작했어요! 품앗이 환영 ❤️'
    }
];

let activeViewState = myFarmState;
let isVisitingNeighbor = false;
let currentNeighbor = null;
let soundEnabled = true;

// 게임 진행 단계: 'title' | 'setup' | 'placing' | 'playing'
let gamePhase = 'title';
let isTitleScreen = true;
let isInitialPlacement = true;
let placementTarget = null; // null | 'cabin' | 'garden' | 'tile' | 'light' | deco id
let isFollowingCursor = false;
let selectedTileIndex = 0;
let nextTileSeq = 7;
let selectedLightIndex = 0;
let nextLightSeq = 1;
let decoDrawerTab = 'props'; // 'props' | 'lights'
let selectedGardenRow = 0; // 0 | 1 | 2
let isLightBrightnessOpen = false;
let showedDaytimeBrightnessHint = false;

const SAVE_STORAGE_KEY = 'farm3d_save_v1';
let setupCompleted = false;
let tutorialCompleted = false;
let isResettingSave = false;
let saveTickCounter = 0;

let firebaseUser = null;
let firebaseAuthError = null;
let lastCloudSavedAt = 0;
let cloudSaveInFlight = false;
const CLOUD_SAVE_THROTTLE_MS = 20000;
let liveNeighbors = [];
let liveNeighborsLoaded = false;
let liveNeighborsLoading = false;
let neighborGuestbookText = '';
let currentDrawerTab = null;
const likedNeighborUids = new Set();

function buildSavePayload() {
    return {
        version: 1,
        setupCompleted,
        tutorialCompleted,
        savedAt: Date.now(),
        soundEnabled,
        clockPos: clockWidgetPos,
        nextTileSeq,
        nextLightSeq,
        farmState: myFarmState
    };
}

function saveGameData() {
    if (isResettingSave) return;
    try {
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(buildSavePayload()));
    } catch {
        // 저장소 접근 제한(프라이빗 모드 등) 시 조용히 무시
    }
    if (setupCompleted && !isVisitingNeighbor && getFirebaseUser()) {
        syncFarmToCloud({ silent: true, force: false });
    }
}

function applySavePayload(parsed, { resetMissing = false } = {}) {
    if (!parsed || typeof parsed !== 'object' || !parsed.farmState) return false;

    const fs = parsed.farmState;
    if (typeof fs.ownerName === 'string' && fs.ownerName.trim()) {
        myFarmState.ownerName = fs.ownerName.trim().slice(0, 20);
    } else if (resetMissing) {
        myFarmState.ownerName = '나';
    }
    if (typeof fs.farmTitle === 'string' && fs.farmTitle.trim()) {
        myFarmState.farmTitle = fs.farmTitle.trim().slice(0, 20);
    }
    if (Number.isFinite(fs.gold) && fs.gold >= 0) myFarmState.gold = fs.gold;
    if (Number.isFinite(fs.hearts) && fs.hearts >= 0) myFarmState.hearts = fs.hearts;
    if ([1, 2, 3].includes(fs.tier)) myFarmState.tier = fs.tier;
    myFarmState.maxTier = [1, 2, 3].includes(fs.maxTier)
        ? Math.max(myFarmState.tier, fs.maxTier)
        : myFarmState.tier;
    if (Number.isFinite(fs.fieldLevel)) {
        myFarmState.fieldLevel = clampFieldLevel(fs.fieldLevel);
    } else if (resetMissing) {
        myFarmState.fieldLevel = 0;
    }

    if (fs.colors && typeof fs.colors === 'object') {
        if (typeof fs.colors.bodyColor === 'string') myFarmState.colors.bodyColor = fs.colors.bodyColor;
        if (typeof fs.colors.roofColor === 'string') myFarmState.colors.roofColor = fs.colors.roofColor;
    }
    if (fs.cabinPos && Number.isFinite(fs.cabinPos.x) && Number.isFinite(fs.cabinPos.z)) {
        myFarmState.cabinPos = { x: fs.cabinPos.x, z: fs.cabinPos.z };
    }
    if (Number.isFinite(fs.cabinRot)) myFarmState.cabinRot = fs.cabinRot;

    if (fs.gardenPos && Number.isFinite(fs.gardenPos.x) && Number.isFinite(fs.gardenPos.z)) {
        myFarmState.gardenPos = { x: fs.gardenPos.x, z: fs.gardenPos.z };
    }
    if (Number.isFinite(fs.gardenRot)) myFarmState.gardenRot = fs.gardenRot;

    if (typeof fs.treeTwinkle === 'boolean') {
        myFarmState.treeTwinkle = fs.treeTwinkle;
    } else if (resetMissing) {
        myFarmState.treeTwinkle = false;
    }
    if (fs.decorations && typeof fs.decorations === 'object') {
        Object.keys(myFarmState.decorations).forEach((k) => {
            if (typeof fs.decorations[k] === 'boolean') {
                myFarmState.decorations[k] = fs.decorations[k];
            } else if (resetMissing) {
                myFarmState.decorations[k] = k === 'stringLights';
            }
        });
    }

    if (fs.decoTransforms && typeof fs.decoTransforms === 'object') {
        Object.keys(myFarmState.decoTransforms).forEach((k) => {
            const tr = fs.decoTransforms[k];
            if (tr && tr.pos && Number.isFinite(tr.pos.x) && Number.isFinite(tr.pos.z)) {
                myFarmState.decoTransforms[k] = {
                    pos: { x: tr.pos.x, z: tr.pos.z },
                    rot: Number.isFinite(tr.rot) ? tr.rot : 0
                };
            } else if (resetMissing && MOVABLE_DECO_META[k]) {
                myFarmState.decoTransforms[k] = {
                    pos: { ...MOVABLE_DECO_META[k].defaultPos },
                    rot: 0
                };
            }
        });
    }

    if (Array.isArray(fs.pathTiles) && fs.pathTiles.length > 0) {
        const validTiles = fs.pathTiles
            .filter((t) => t && typeof t.id === 'string' && t.pos && Number.isFinite(t.pos.x) && Number.isFinite(t.pos.z))
            .slice(0, MAX_PATH_TILES)
            .map((t) => ({
                id: t.id,
                pos: { x: t.pos.x, z: t.pos.z },
                rot: Number.isFinite(t.rot) ? t.rot : 0
            }));
        if (validTiles.length > 0) {
            myFarmState.pathTiles = validTiles;
            let maxIdNum = 6;
            validTiles.forEach((t) => {
                const m = /^tile_(\d+)$/.exec(t.id);
                if (m) maxIdNum = Math.max(maxIdNum, Number(m[1]));
            });
            nextTileSeq = Math.max(
                Number.isFinite(parsed.nextTileSeq) ? parsed.nextTileSeq : 7,
                maxIdNum + 1
            );
        }
    }

    if (Array.isArray(fs.placedLights)) {
        const validLights = fs.placedLights
            .filter(
                (l) =>
                    l &&
                    typeof l.id === 'string' &&
                    PLACED_LIGHT_META[l.type] &&
                    l.pos &&
                    Number.isFinite(l.pos.x) &&
                    Number.isFinite(l.pos.z)
            )
            .map((l) => ({
                id: l.id,
                type: l.type,
                pos: { x: l.pos.x, z: l.pos.z },
                rot: Number.isFinite(l.rot) ? l.rot : 0,
                brightness: typeof l.brightness === 'number' && Number.isFinite(l.brightness)
                    ? Math.max(0, Math.min(2, l.brightness))
                    : 1
            }));
        myFarmState.placedLights = validLights;
        let maxLightId = 0;
        validLights.forEach((l) => {
            const m = /^light_(\d+)$/.exec(l.id);
            if (m) maxLightId = Math.max(maxLightId, Number(m[1]));
        });
        nextLightSeq = Math.max(
            Number.isFinite(parsed.nextLightSeq) ? parsed.nextLightSeq : 1,
            maxLightId + 1
        );
    } else if (fs.decorations && typeof fs.decorations === 'object') {
        if (resetMissing) myFarmState.placedLights = [];
        // 구버전 단일 보유 조명 데이터 마이그레이션
        const legacyDefaults = {
            groundLights: { x: 0.2, z: 3.6 },
            gardenLamp: { x: 2.8, z: 5.2 },
            campfireLantern: { x: -2.2, z: 1.2 }
        };
        Object.keys(PLACED_LIGHT_META).forEach((type) => {
            if (fs.decorations[type]) {
                const tr = fs.decoTransforms && fs.decoTransforms[type];
                const pos =
                    tr && tr.pos && Number.isFinite(tr.pos.x) && Number.isFinite(tr.pos.z)
                        ? { x: tr.pos.x, z: tr.pos.z }
                        : legacyDefaults[type];
                const rot = tr && Number.isFinite(tr.rot) ? tr.rot : 0;
                myFarmState.placedLights.push({
                    id: `light_${nextLightSeq++}`,
                    type,
                    pos,
                    rot,
                    brightness: 1
                });
            }
        });
    } else if (resetMissing) {
        myFarmState.placedLights = [];
    }

    if (typeof parsed.soundEnabled === 'boolean') {
        soundEnabled = parsed.soundEnabled;
    }
    if (parsed.clockPos && Number.isFinite(parsed.clockPos.x) && Number.isFinite(parsed.clockPos.y)) {
        clockWidgetPos = {
            x: Math.max(0.05, Math.min(0.95, parsed.clockPos.x)),
            y: Math.max(0.05, Math.min(0.95, parsed.clockPos.y))
        };
    }
    if (typeof fs.season === 'string' && SEASONS.some((s) => s.id === fs.season)) {
        myFarmState.season = fs.season;
    }
    if (Array.isArray(fs.gardenRows) && fs.gardenRows.length === 3) {
        const validIds = new Set(CROP_TYPES.map((c) => c.id));
        myFarmState.gardenRows = fs.gardenRows.map((id, idx) =>
            validIds.has(id) ? id : myFarmState.gardenRows[idx]
        );
    }
    setupCompleted = parsed.setupCompleted !== undefined ? Boolean(parsed.setupCompleted) : true;
    tutorialCompleted = parsed.tutorialCompleted !== undefined ? Boolean(parsed.tutorialCompleted) : setupCompleted;
    return true;
}

function loadGameData() {
    try {
        const raw = localStorage.getItem(SAVE_STORAGE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        return applySavePayload(parsed, { resetMissing: false });
    } catch {
        return false;
    }
}

function exportFarmJson() {
    try {
        const payload = buildSavePayload();
        const jsonText = JSON.stringify(payload, null, 2);
        const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
        const safeTitle = (myFarmState.farmTitle || 'farm3d').replace(/[\\/:*?"<>|\s]+/g, '_');

        const link = document.createElement('a');
        link.href = url;
        link.download = `farm3d_${safeTitle}_${stamp}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        playBuildSound();
        showToast('💾 현재 로컬 데이터를 JSON 파일로 저장했어요!');
    } catch {
        showToast('❌ JSON 파일 내보내기에 실패했어요.');
    }
}

function applyImportedPayload(normalized, { openNeighborDrawer = false } = {}) {
    if (!applySavePayload(normalized, { resetMissing: true })) {
        return false;
    }

    isVisitingNeighbor = false;
    currentNeighbor = null;
    activeViewState = myFarmState;
    setupCompleted = true;
    tutorialCompleted = true;
    if (gamePhase === 'setup') {
        gamePhase = 'playing';
        isInitialPlacement = false;
        document.getElementById('setup-modal').classList.add('hidden');
        document.getElementById('action-footer').classList.remove('hidden');
    }

    env.setFieldLevel(myFarmState.fieldLevel || 0);
    updateCameraLimits();
    applySeason(myFarmState.season, { silent: true });
    garden.setGardenRows(myFarmState.gardenRows, { resetChangedRows: false });
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    if (isClockMode) {
        applyClockWidgetPosition();
        updateClockDisplay(env.getTimeState().currentTimeValue);
    }
    updateTitleScreenSaveBadge();
    updateHUD();
    if (openNeighborDrawer) {
        openDrawer('neighbor');
    }
    return true;
}

async function importFarmJsonFile(file) {
    if (!file) return;
    try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const normalized =
            parsed && typeof parsed === 'object' && parsed.farmState
                ? parsed
                : (parsed && typeof parsed === 'object' && typeof parsed.farmTitle === 'string' && typeof parsed.tier === 'number'
                    ? { farmState: parsed, setupCompleted: true, tutorialCompleted: true }
                    : null);

        if (!applyImportedPayload(normalized, { openNeighborDrawer: true })) {
            showToast('❌ 올바른 농막 JSON 파일 형식이 아니에요!');
            return;
        }

        saveGameData();
        playBuildSound();
        showToast(`📂 [${myFarmState.farmTitle}] JSON 데이터를 불러왔어요!`);
    } catch {
        showToast('❌ JSON 파일을 읽거나 파싱하지 못했어요.');
    }
}

function formatFirebaseErrorMsg(err, fallback = '요청 처리 중 오류가 발생했습니다.') {
    const code = err && err.code ? String(err.code) : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return '로그인 창이 닫혔습니다.';
    }
    if (code === 'auth/popup-blocked') {
        return '브라우저에서 팝업이 차단되었어요. 팝업을 허용한 뒤 다시 시도해 주세요.';
    }
    if (code === 'auth/unauthorized-domain') {
        return '현재 도메인이 Firebase 승인 도메인에 등록되지 않았습니다.';
    }
    if (code === 'permission-denied') {
        return '클라우드 접근 권한이 부족하거나 데이터 형식이 맞지 않습니다.';
    }
    if (code === 'unavailable' || code === 'network-request-failed') {
        return '네트워크 연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.';
    }
    return (err && err.message) || fallback;
}

function refreshNeighborDrawerIfOpen() {
    const panel = document.getElementById('drawer-panel');
    const contentEl = document.getElementById('drawer-content');
    if (!panel || !panel.classList.contains('open') || currentDrawerTab !== 'neighbor' || !contentEl) {
        return;
    }
    const active = document.activeElement;
    if (active && contentEl.contains(active) && active.tagName === 'INPUT') {
        return;
    }
    renderNeighborDrawer(contentEl);
}

function buildNeighborSnapshotJson() {
    const snapshot = {
        tier: Math.max(1, Math.min(3, Math.floor(myFarmState.tier || 1))),
        fieldLevel: clampFieldLevel(myFarmState.fieldLevel || 0),
        season: SEASONS.some((s) => s.id === myFarmState.season) ? myFarmState.season : 'spring',
        gardenRows: Array.isArray(myFarmState.gardenRows) ? myFarmState.gardenRows.slice(0, 3) : ['lettuce', 'tomato', 'sweetpotato'],
        colors: myFarmState.colors,
        cabinPos: myFarmState.cabinPos,
        cabinRot: myFarmState.cabinRot || 0,
        gardenPos: myFarmState.gardenPos,
        gardenRot: myFarmState.gardenRot || 0,
        pathTiles: myFarmState.pathTiles || [],
        placedLights: myFarmState.placedLights || [],
        decoTransforms: myFarmState.decoTransforms,
        decorations: myFarmState.decorations,
        treeTwinkle: Boolean(myFarmState.treeTwinkle)
    };
    return JSON.stringify(snapshot);
}

async function syncFarmToCloud({ silent = false, force = false } = {}) {
    const user = getFirebaseUser();
    if (!user || isResettingSave || !setupCompleted) return false;
    const now = Date.now();
    if (!force && now - lastCloudSavedAt < CLOUD_SAVE_THROTTLE_MS) return false;
    if (cloudSaveInFlight) return false;

    cloudSaveInFlight = true;
    try {
        const payload = buildSavePayload();
        await saveFarmToCloud(user.uid, {
            farmTitle: myFarmState.farmTitle || '나의 농막',
            tier: Math.max(1, Math.min(3, Math.floor(myFarmState.tier || 1))),
            fieldLevel: clampFieldLevel(myFarmState.fieldLevel || 0),
            gold: Math.max(0, Number(myFarmState.gold) || 0),
            hearts: Math.max(0, Math.floor(myFarmState.hearts || 0)),
            setupCompleted,
            tutorialCompleted,
            payloadJson: JSON.stringify(payload),
            savedAt: payload.savedAt
        });
        lastCloudSavedAt = Date.now();
        refreshNeighborDrawerIfOpen();
        if (!silent) {
            playBuildSound();
            showToast('☁️ 내 농막을 클라우드에 저장했어요!');
        }
        return true;
    } catch (err) {
        if (!silent) {
            showToast(`❌ 클라우드 저장 실패: ${formatFirebaseErrorMsg(err)}`);
        }
        return false;
    } finally {
        cloudSaveInFlight = false;
    }
}

async function restoreFarmFromCloud({ silentIfEmpty = false, openNeighborDrawer = false } = {}) {
    const user = getFirebaseUser();
    if (!user) {
        if (!silentIfEmpty) showToast('⏳ Firebase 연결 중입니다. 잠시 후 다시 시도해 주세요.');
        return false;
    }
    try {
        const docData = await loadFarmFromCloud(user.uid);
        if (!docData || typeof docData.payloadJson !== 'string') {
            if (!silentIfEmpty) showToast('☁️ 이 계정에 저장된 클라우드 농막이 아직 없어요.');
            return false;
        }
        const parsed = JSON.parse(docData.payloadJson);
        if (!applyImportedPayload(parsed, { openNeighborDrawer })) {
            if (!silentIfEmpty) showToast('❌ 클라우드 데이터 형식을 해석하지 못했어요.');
            return false;
        }
        lastCloudSavedAt = docData.savedAt || Date.now();
        try {
            localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(buildSavePayload()));
        } catch {
            // 무시
        }
        if (!silentIfEmpty) {
            playBuildSound();
            showToast(`☁️ [${myFarmState.farmTitle}] 클라우드 데이터를 불러왔어요!`);
        }
        refreshNeighborDrawerIfOpen();
        return true;
    } catch (err) {
        if (!silentIfEmpty) {
            showToast(`❌ 클라우드 불러오기 실패: ${formatFirebaseErrorMsg(err)}`);
        }
        return false;
    }
}

function parseFirestoreNeighborDoc(doc) {
    try {
        const snap = JSON.parse(doc.snapshotJson || '{}');
        return {
            id: `fb_${doc.id}`,
            uid: doc.uid || doc.id,
            isLive: true,
            ownerName: doc.ownerName || '이웃 농부',
            farmTitle: doc.farmTitle || '이웃 농막',
            guestbook: doc.guestbook || '',
            likes: Number.isFinite(doc.likes) ? doc.likes : 0,
            tier: Math.max(1, Math.min(3, Math.floor(doc.tier || 1))),
            fieldLevel: clampFieldLevel(doc.fieldLevel || 0),
            season: SEASONS.some((s) => s.id === doc.season) ? doc.season : 'spring',
            gardenRows: Array.isArray(snap.gardenRows) && snap.gardenRows.length === 3 ? snap.gardenRows : ['lettuce', 'tomato', 'sweetpotato'],
            colors: snap.colors || { bodyColor: '#2b6cb0', roofColor: '#1e4e8c' },
            cabinPos: snap.cabinPos || { x: 0.2, z: -2.5 },
            cabinRot: Number(snap.cabinRot) || 0,
            gardenPos: snap.gardenPos || { x: -3.4, z: 4.7 },
            gardenRot: Number(snap.gardenRot) || 0,
            pathTiles: Array.isArray(snap.pathTiles) ? snap.pathTiles : [],
            placedLights: Array.isArray(snap.placedLights) ? snap.placedLights : [],
            decoTransforms: snap.decoTransforms || myFarmState.decoTransforms,
            decorations: snap.decorations || {},
            treeTwinkle: Boolean(snap.treeTwinkle)
        };
    } catch {
        return null;
    }
}

async function refreshLiveNeighbors({ silent = false } = {}) {
    if (liveNeighborsLoading) return;
    liveNeighborsLoading = true;
    refreshNeighborDrawerIfOpen();
    try {
        const docs = await fetchNeighborFarms(20);
        liveNeighbors = docs.map(parseFirestoreNeighborDoc).filter(Boolean);
        liveNeighborsLoaded = true;
        if (!silent) {
            showToast(`🌐 실시간 이웃 농막 ${liveNeighbors.length}곳을 불러왔어요!`);
        }
    } catch (err) {
        if (!silent) {
            showToast(`❌ 이웃 목록 불러오기 실패: ${formatFirebaseErrorMsg(err)}`);
        }
    } finally {
        liveNeighborsLoading = false;
        refreshNeighborDrawerIfOpen();
    }
}

async function handleGoogleSignInClick() {
    playClickSound();
    try {
        const res = await signInWithGoogleAccount();
        firebaseUser = res.user;
        firebaseAuthError = null;
        if (res.user && res.user.displayName && (!myFarmState.ownerName || myFarmState.ownerName === '나')) {
            myFarmState.ownerName = res.user.displayName.slice(0, 20);
        }
        if (res.linked) {
            await syncFarmToCloud({ silent: true, force: true });
            showToast('✅ Google 계정이 연동되고 현재 농막을 클라우드에 저장했어요!');
        } else if (res.switched) {
            const cloudDoc = await loadFarmFromCloud(res.user.uid);
            if (cloudDoc && typeof cloudDoc.payloadJson === 'string') {
                await restoreFarmFromCloud({ silentIfEmpty: true, openNeighborDrawer: false });
                showToast(`☁️ Google 계정 [${myFarmState.farmTitle}] 농막을 불러왔어요!`);
            } else {
                await syncFarmToCloud({ silent: true, force: true });
                showToast('✅ Google 계정으로 전환하고 현재 농막을 클라우드에 저장했어요!');
            }
        }
        refreshNeighborDrawerIfOpen();
    } catch (err) {
        showToast(`❌ Google 로그인 실패: ${formatFirebaseErrorMsg(err)}`);
    }
}

async function handleGoogleSignOutClick() {
    playClickSound();
    try {
        await signOutToGuest();
        showToast('👤 게스트 모드로 전환합니다.');
    } catch (err) {
        showToast(`❌ 전환 실패: ${formatFirebaseErrorMsg(err)}`);
    }
}

async function handlePublishNeighbor() {
    playClickSound();
    const user = getFirebaseUser();
    if (!user) {
        showToast('⏳ Firebase 연결 중입니다. 잠시 후 다시 시도해 주세요.');
        return;
    }
    if (!setupCompleted) {
        showToast('먼저 내 농막 이름·배치를 완료한 뒤 공개할 수 있어요!');
        return;
    }
    try {
        const ownerName =
            myFarmState.ownerName && myFarmState.ownerName !== '나'
                ? myFarmState.ownerName
                : (user.displayName ? user.displayName.slice(0, 20) : '익명 농부');
        await publishNeighborFarm(user.uid, {
            ownerName,
            farmTitle: myFarmState.farmTitle || '나의 농막',
            guestbook: (neighborGuestbookText || '').trim().slice(0, 100),
            tier: Math.max(1, Math.min(3, Math.floor(myFarmState.tier || 1))),
            fieldLevel: clampFieldLevel(myFarmState.fieldLevel || 0),
            season: myFarmState.season || 'spring',
            snapshotJson: buildNeighborSnapshotJson()
        });
        playBuildSound();
        showToast('✨ 내 농막을 실시간 이웃 목록에 공개했어요!');
        await refreshLiveNeighbors({ silent: true });
    } catch (err) {
        showToast(`❌ 이웃 공개 실패: ${formatFirebaseErrorMsg(err)}`);
    }
}

async function handleUnpublishNeighbor() {
    playClickSound();
    const user = getFirebaseUser();
    if (!user) return;
    try {
        await unpublishNeighborFarm(user.uid);
        showToast('🙈 내 농막 공개를 내렸습니다.');
        await refreshLiveNeighbors({ silent: true });
    } catch (err) {
        showToast(`❌ 공개 내리기 실패: ${formatFirebaseErrorMsg(err)}`);
    }
}

function setupFirebaseSession() {
    initFirebaseAuth(async (user, err) => {
        firebaseUser = user;
        firebaseAuthError = err || null;
        if (!user) {
            refreshNeighborDrawerIfOpen();
            return;
        }
        let hasLocalSave = false;
        try {
            hasLocalSave = Boolean(localStorage.getItem(SAVE_STORAGE_KEY));
        } catch {
            hasLocalSave = false;
        }
        if (!hasLocalSave && !setupCompleted) {
            const restored = await restoreFarmFromCloud({ silentIfEmpty: true });
            if (restored) {
                showToast(`☁️ 클라우드에서 [${myFarmState.farmTitle}]을 복원했어요!`);
            }
        }
        refreshNeighborDrawerIfOpen();
    });
}

/* =====================================================================
   2. Web Audio API 기반 경량 효과음 시스템
===================================================================== */
let audioCtx = null;

function initAudio() {
    if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function playTone(freq, duration = 0.12, type = 'sine', volume = 0.12, slideTo = null) {
    if (!soundEnabled) return;
    try {
        initAudio();
        if (!audioCtx) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        if (slideTo) {
            osc.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + duration);
        }
        gain.gain.setValueAtTime(volume, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    } catch {
        // 브라우저 오디오 정책 제한 시 조용히 무시
    }
}

function playHarvestSound() {
    playTone(523.25, 0.08, 'triangle', 0.14, 783.99);
    setTimeout(() => playTone(880, 0.14, 'sine', 0.12, 1046.5), 60);
}

function playBuildSound() {
    playTone(330, 0.1, 'triangle', 0.14);
    setTimeout(() => playTone(440, 0.1, 'triangle', 0.14), 80);
    setTimeout(() => playTone(659.25, 0.22, 'sine', 0.15), 160);
}

function playClickSound() {
    playTone(480, 0.05, 'sine', 0.08, 600);
}

/* =====================================================================
   3. 씬, 카메라, 렌더러 및 모듈 연동
===================================================================== */
let scene;
let camera;
let renderer;
let worldGroup;
let env;
let garden;

const camControl = {
    theta: Math.PI / 4,
    phi: 1.05,
    radius: 20,
    targetTheta: Math.PI / 4,
    targetPhi: 1.05,
    targetRadius: 20,
    minRadius: 10,
    maxRadius: 34,
    minPhi: 0.42,
    maxPhi: 1.38,
    target: new THREE.Vector3(0, 1.0, 0),
    targetPos: new THREE.Vector3(0, 1.0, 0),
    isDragging: false,
    dragMode: null, // 'orbit' | 'pan'
    prevX: 0,
    prevY: 0,
    downX: 0,
    downY: 0,
    pinchStartDist: 0,
    pinchStartRadius: 20,
    pinchPrevMidX: 0,
    pinchPrevMidY: 0,
    pressedKeys: new Set()
};

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const groundHitPoint = new THREE.Vector3();
const clock = new THREE.Clock();

function initThree() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, container.clientWidth / container.clientHeight, 0.5, 160);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // 환경(하늘/조명/지형/울타리/낮밤) & 농장(농막/마당/텃밭) 모듈 초기화
    env = createEnvironment(scene, worldGroup);
    garden = createGarden(worldGroup);

    const loaded = loadGameData();
    env.setFieldLevel(myFarmState.fieldLevel || 0);
    updateCameraLimits();
    applySeason(myFarmState.season, { silent: true });
    garden.setGardenRows(myFarmState.gardenRows, { resetChangedRows: false });
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);

    setupInputEvents(renderer.domElement);
    setupUIEvents();
    initSetupModal();
    updateControlsHintText();
    window.addEventListener('resize', onWindowResize);

    updateTimeButtonsUI();
    updateHUD();
    initTitleScreen(Boolean(loaded && setupCompleted));
}

const APP_VERSION = PKG_VERSION || '1.2.1';

function updateTitleScreenSaveBadge() {
    const saveBadge = document.getElementById('title-save-badge');
    const startBtn = document.getElementById('btn-title-start');
    if (!startBtn) return;
    if (setupCompleted) {
        const tierInfo = FARM_TIERS.find((t) => t.tier === myFarmState.tier) || FARM_TIERS[0];
        if (saveBadge) {
            saveBadge.textContent = `🏡 ${myFarmState.farmTitle} · ${tierInfo.badge} · 🪙 ${formatGoldDisplay(myFarmState.gold)}`;
            saveBadge.classList.remove('hidden');
        }
        startBtn.textContent = '🏡 농막으로 들어가기';
    } else {
        if (saveBadge) saveBadge.classList.add('hidden');
        startBtn.textContent = '🌱 나만의 농막 시작하기';
    }
}

function initTitleScreen(hasSavedFarm) {
    isTitleScreen = true;
    gamePhase = 'title';
    document.body.classList.add('title-mode');

    const titleScreen = document.getElementById('title-screen');
    const startBtn = document.getElementById('btn-title-start');
    const creditEl = document.getElementById('title-credit');
    if (creditEl) {
        creditEl.textContent = `Developed by Nazar The Studio · v${APP_VERSION}`;
    }
    if (!titleScreen || !startBtn) return;

    titleScreen.classList.remove('hidden');
    if (hasSavedFarm) {
        setupCompleted = true;
    }
    updateTitleScreenSaveBadge();

    startBtn.addEventListener('click', () => {
        playBuildSound();
        isTitleScreen = false;
        document.body.classList.remove('title-mode');
        titleScreen.classList.add('hidden');

        if (setupCompleted) {
            isInitialPlacement = false;
            gamePhase = 'playing';
            document.getElementById('setup-modal').classList.add('hidden');
            document.getElementById('action-footer').classList.remove('hidden');
            showToast(`💾 [${myFarmState.farmTitle}]에 다시 오신 걸 환영해요!`);
        } else {
            isInitialPlacement = true;
            gamePhase = 'setup';
            document.getElementById('setup-modal').classList.remove('hidden');
        }
    });
}

function onWindowResize() {
    const container = document.getElementById('canvas-container');
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
    if (isClockMode) {
        applyClockWidgetPosition();
    }
}

/* =====================================================================
   4. 360도 카메라 오비트 & 작물 Raycasting 입력 처리
===================================================================== */
const CONTROLS_HINT_PC = '👆 좌드래그: 360° 회전 · ✋ 우드래그/방향키: 이동 · 🤏 휠: 확대 · 🎯 R: 시점 초기화';
const CONTROLS_HINT_TOUCH = '👆 1손가락: 드래그 회전·탭 수확 · ✌️ 2손가락: 이동·확대 (배치 시 1손가락 이동)';

let lastTouchTime = 0;
let lastInputWasTouch = isPrimaryTouchDevice();

function isPrimaryTouchDevice() {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const fine = window.matchMedia('(pointer: fine)').matches;
    return coarse || (!fine && (navigator.maxTouchPoints || 0) > 0);
}

function isTouchInputActive() {
    return lastInputWasTouch;
}

function normalizeAngleDelta(delta) {
    let d = delta;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
}

function raycastGroundPoint(dom, clientX, clientY, outVec) {
    const rect = dom.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return Boolean(raycaster.ray.intersectPlane(groundPlane, outVec));
}

function getSelectedPlacementPos() {
    if (!placementTarget) return null;
    if (placementTarget === 'tile') {
        const tile = getSelectedTile();
        return tile ? tile.pos : null;
    }
    if (placementTarget === 'light') {
        const light = getSelectedLight();
        return light ? light.pos : null;
    }
    const tr = getTargetTransform(placementTarget);
    return tr ? tr.pos : null;
}

function updateControlsHintText() {
    const el = document.getElementById('controls-hint-text');
    if (!el) return;
    const nextText = isTouchInputActive() ? CONTROLS_HINT_TOUCH : CONTROLS_HINT_PC;
    if (el.textContent !== nextText) {
        el.textContent = nextText;
    }
}

let hintHidden = false;
function hideHintOnce() {
    if (hintHidden) return;
    hintHidden = true;
    setTimeout(() => {
        const el = document.getElementById('controls-hint');
        if (el) el.style.opacity = '0';
    }, 4000);
}

function clampCameraTargetPos() {
    const panLimit = getYardBoundLimit() + 0.5;
    camControl.targetPos.x = Math.max(-panLimit, Math.min(panLimit, camControl.targetPos.x));
    camControl.targetPos.z = Math.max(-panLimit, Math.min(panLimit, camControl.targetPos.z));
}

/**
 * 지도처럼 마우스/터치 드래그 델타 방향으로 XZ 평면 위 지면을 끌어당겨 횡이동합니다.
 */
function panCameraByScreenDelta(dx, dy, speedScale = 0.0018) {
    const cosT = Math.cos(camControl.targetTheta);
    const sinT = Math.sin(camControl.targetTheta);
    const panFactor = camControl.radius * speedScale;
    const moveRight = -dx * panFactor;
    const moveForward = dy * panFactor;
    camControl.targetPos.x += cosT * moveRight - sinT * moveForward;
    camControl.targetPos.z += -sinT * moveRight - cosT * moveForward;
    clampCameraTargetPos();
}

/**
 * 키보드 방향키 입력으로 카메라 시점을 부드럽게 횡이동합니다.
 */
function panCameraByWorldAxes(rightAmount, forwardAmount) {
    const cosT = Math.cos(camControl.targetTheta);
    const sinT = Math.sin(camControl.targetTheta);
    camControl.targetPos.x += cosT * rightAmount - sinT * forwardAmount;
    camControl.targetPos.z += -sinT * rightAmount - cosT * forwardAmount;
    clampCameraTargetPos();
}

function resetCameraView({ silent = false } = {}) {
    camControl.targetPos.set(0, 1.0, 0);
    camControl.targetTheta = Math.PI / 4;
    camControl.targetPhi = 1.05;
    camControl.targetRadius = 20;
    if (!silent) {
        playClickSound();
        showToast('🎯 시점을 농막 중앙으로 초기화했어요');
    }
}

function setupInputEvents(dom) {
    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    const touchState = {
        mode: 'none', // 'none' | 'single' | 'multi'
        hadMultiTouch: false,
        prevX: 0,
        prevY: 0,
        downX: 0,
        downY: 0,
        dragActive: false,
        dragHasGroundStart: false,
        dragObjStartX: 0,
        dragObjStartZ: 0,
        dragTouchGroundStartX: 0,
        dragTouchGroundStartZ: 0,
        pinchStartDist: 0,
        pinchStartRadius: 20,
        prevMidX: 0,
        prevMidY: 0,
        startAngle: 0,
        prevAngle: 0,
        twistActive: false
    };
    const touchGroundTemp = new THREE.Vector3();

    const initTwoFingerState = (touches) => {
        const t0 = touches[0];
        const t1 = touches[1];
        touchState.mode = 'multi';
        touchState.hadMultiTouch = true;
        touchState.dragActive = false;
        touchState.pinchStartDist = Math.max(10, Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY));
        touchState.pinchStartRadius = camControl.targetRadius;
        touchState.prevMidX = (t0.clientX + t1.clientX) / 2;
        touchState.prevMidY = (t0.clientY + t1.clientY) / 2;
        const angle = Math.atan2(t1.clientY - t0.clientY, t1.clientX - t0.clientX);
        touchState.startAngle = angle;
        touchState.prevAngle = angle;
        touchState.twistActive = false;
    };

    const resetTouchState = () => {
        touchState.mode = 'none';
        touchState.hadMultiTouch = false;
        touchState.prevX = 0;
        touchState.prevY = 0;
        touchState.downX = 0;
        touchState.downY = 0;
        touchState.dragActive = false;
        touchState.dragHasGroundStart = false;
        touchState.dragObjStartX = 0;
        touchState.dragObjStartZ = 0;
        touchState.dragTouchGroundStartX = 0;
        touchState.dragTouchGroundStartZ = 0;
        touchState.pinchStartDist = 0;
        touchState.prevMidX = 0;
        touchState.prevMidY = 0;
        touchState.startAngle = 0;
        touchState.prevAngle = 0;
        touchState.twistActive = false;
    };

    const LONG_PRESS_MS = 450;
    const longPressState = {
        timer: null,
        active: false,
        triggered: false,
        isTouch: false,
        clientX: 0,
        clientY: 0
    };

    const cancelLongPress = () => {
        if (longPressState.timer) {
            clearTimeout(longPressState.timer);
            longPressState.timer = null;
        }
        longPressState.active = false;
    };

    const canStartLongPress = () => {
        if (isTitleScreen || isClockMode || gamePhase !== 'playing' || isVisitingNeighbor) return false;
        const drawerPanel = document.getElementById('drawer-panel');
        if (drawerPanel && drawerPanel.classList.contains('open')) return false;
        return true;
    };

    const scheduleLongPress = (clientX, clientY, isTouch) => {
        cancelLongPress();
        longPressState.triggered = false;
        if (!canStartLongPress()) return;

        longPressState.active = true;
        longPressState.isTouch = isTouch;
        longPressState.clientX = clientX;
        longPressState.clientY = clientY;
        longPressState.timer = setTimeout(() => {
            longPressState.timer = null;
            if (!longPressState.active || !canStartLongPress()) {
                longPressState.active = false;
                return;
            }
            longPressState.active = false;

            const picked = pickAssetAtScreenPoint(dom, longPressState.clientX, longPressState.clientY, { isTouch });
            if (!picked) return;

            longPressState.triggered = true;
            if (picked.kind === 'tile') {
                selectedTileIndex = picked.index;
            } else if (picked.kind === 'light') {
                selectedLightIndex = picked.index;
            }

            if (navigator.vibrate) {
                try {
                    navigator.vibrate(25);
                } catch {
                    // 진동 권한 미지원 브라우저 무시
                }
            }

            if (isTouch) {
                enterPlacementMode(false, picked.kind, { silentToast: true });
                isFollowingCursor = false;
                touchState.mode = 'single';
                touchState.hadMultiTouch = false;
                if (raycastGroundPoint(dom, longPressState.clientX, longPressState.clientY, touchGroundTemp)) {
                    touchState.dragTouchGroundStartX = touchGroundTemp.x;
                    touchState.dragTouchGroundStartZ = touchGroundTemp.z;
                    touchState.dragHasGroundStart = true;
                    const selPos = getSelectedPlacementPos();
                    if (selPos) {
                        touchState.dragObjStartX = selPos.x;
                        touchState.dragObjStartZ = selPos.z;
                        touchState.dragActive = true;
                    }
                }
                showToast(`📌 [${picked.label}] 배치 모드! 그대로 드래그해 이동하세요.`);
            } else {
                camControl.isDragging = false;
                camControl.dragMode = null;
                enterPlacementMode(false, picked.kind, { silentToast: true });
                isFollowingCursor = true;
                updatePlacementUI();
                showToast(`📌 [${picked.label}] 배치 모드! 마우스로 이동 후 클릭해 고정하세요.`);
            }
            playClickSound();
        }, LONG_PRESS_MS);
    };

    dom.addEventListener('mousedown', (e) => {
        if (performance.now() - lastTouchTime < 650) return;
        lastInputWasTouch = false;
        updateControlsHintText();

        if (e.button === 2 || e.button === 1 || (e.button === 0 && e.shiftKey)) {
            camControl.dragMode = 'pan';
        } else if (e.button === 0) {
            camControl.dragMode = 'orbit';
        } else {
            return;
        }
        camControl.isDragging = true;
        camControl.prevX = e.clientX;
        camControl.prevY = e.clientY;
        camControl.downX = e.clientX;
        camControl.downY = e.clientY;
        if (camControl.dragMode === 'orbit') {
            scheduleLongPress(e.clientX, e.clientY, false);
        } else {
            cancelLongPress();
        }
    });

    dom.addEventListener('mousemove', (e) => {
        if (performance.now() - lastTouchTime < 650) return;
        if (lastInputWasTouch) {
            lastInputWasTouch = false;
            updateControlsHintText();
        }
        if (gamePhase !== 'placing' || !isFollowingCursor || camControl.isDragging) return;
        if (raycastGroundPoint(dom, e.clientX, e.clientY, groundHitPoint)) {
            movePlacementTargetTo(groundHitPoint.x, groundHitPoint.z, { silent: true });
        }
    });

    window.addEventListener('mousemove', (e) => {
        if (performance.now() - lastTouchTime < 650) return;
        if (longPressState.active && !longPressState.isTouch) {
            if (Math.hypot(e.clientX - longPressState.clientX, e.clientY - longPressState.clientY) >= 6) {
                cancelLongPress();
            }
        }
        if (!camControl.isDragging) return;
        const dx = e.clientX - camControl.prevX;
        const dy = e.clientY - camControl.prevY;
        if (camControl.dragMode === 'pan') {
            panCameraByScreenDelta(dx, dy);
        } else {
            camControl.targetTheta -= dx * 0.0075;
            camControl.targetPhi = Math.max(camControl.minPhi, Math.min(camControl.maxPhi, camControl.targetPhi - dy * 0.006));
        }
        camControl.prevX = e.clientX;
        camControl.prevY = e.clientY;
        hideHintOnce();
    });

    window.addEventListener('mouseup', (e) => {
        if (performance.now() - lastTouchTime < 650) return;
        cancelLongPress();
        if (longPressState.triggered && !longPressState.isTouch) {
            longPressState.triggered = false;
            return;
        }
        if (!camControl.isDragging) return;
        const wasOrbit = camControl.dragMode === 'orbit';
        camControl.isDragging = false;
        camControl.dragMode = null;
        const moveDist = Math.hypot(e.clientX - camControl.downX, e.clientY - camControl.downY);
        if (wasOrbit && moveDist < 8) {
            handleSceneTap(e.clientX, e.clientY, { isTouch: false });
        }
    });

    dom.addEventListener('wheel', (e) => {
        cancelLongPress();
        e.preventDefault();
        camControl.targetRadius = Math.max(
            camControl.minRadius,
            Math.min(camControl.maxRadius, camControl.targetRadius + e.deltaY * 0.015)
        );
    }, { passive: false });

    dom.addEventListener('touchstart', (e) => {
        lastTouchTime = performance.now();
        lastInputWasTouch = true;
        updateControlsHintText();
        if (isTitleScreen) return;
        e.preventDefault();

        camControl.isDragging = false;
        camControl.dragMode = null;

        if (e.touches.length === 1) {
            if (touchState.hadMultiTouch) return;
            const t = e.touches[0];
            touchState.mode = 'single';
            touchState.prevX = t.clientX;
            touchState.prevY = t.clientY;
            touchState.downX = t.clientX;
            touchState.downY = t.clientY;
            touchState.dragActive = false;
            touchState.dragHasGroundStart = false;

            if (gamePhase === 'placing' && raycastGroundPoint(dom, t.clientX, t.clientY, touchGroundTemp)) {
                touchState.dragTouchGroundStartX = touchGroundTemp.x;
                touchState.dragTouchGroundStartZ = touchGroundTemp.z;
                touchState.dragHasGroundStart = true;
                const selPos = getSelectedPlacementPos();
                if (selPos) {
                    touchState.dragObjStartX = selPos.x;
                    touchState.dragObjStartZ = selPos.z;
                }
            } else {
                scheduleLongPress(t.clientX, t.clientY, true);
            }
        } else if (e.touches.length === 2) {
            cancelLongPress();
            initTwoFingerState(e.touches);
        } else if (e.touches.length > 2) {
            cancelLongPress();
            touchState.hadMultiTouch = true;
            touchState.mode = 'none';
            touchState.dragActive = false;
            touchState.pinchStartDist = 0;
            touchState.twistActive = false;
        }
    }, { passive: false });

    dom.addEventListener('touchmove', (e) => {
        lastTouchTime = performance.now();
        if (isTitleScreen) return;
        e.preventDefault();

        // 1손가락: 일반 모드(playing)에서는 자유 회전(상하+좌우), 배치 모드에서는 트랙패드식 상대 드래그 이동
        if (e.touches.length === 1 && touchState.mode === 'single' && !touchState.hadMultiTouch) {
            if (longPressState.active && longPressState.isTouch) {
                const tCheck = e.touches[0];
                if (Math.hypot(tCheck.clientX - longPressState.clientX, tCheck.clientY - longPressState.clientY) >= 10) {
                    cancelLongPress();
                }
            }
            if (gamePhase !== 'placing') {
                if (gamePhase === 'playing') {
                    const t = e.touches[0];
                    const dx = t.clientX - touchState.prevX;
                    const dy = t.clientY - touchState.prevY;
                    camControl.targetTheta -= dx * 0.0085;
                    camControl.targetPhi = Math.max(camControl.minPhi, Math.min(camControl.maxPhi, camControl.targetPhi - dy * 0.007));
                    touchState.prevX = t.clientX;
                    touchState.prevY = t.clientY;
                    hideHintOnce();
                }
                return;
            }

            const t = e.touches[0];
            const moveDist = Math.hypot(t.clientX - touchState.downX, t.clientY - touchState.downY);

            if (!touchState.dragActive && moveDist >= 8) {
                if (!getSelectedPlacementPos() && touchState.dragHasGroundStart) {
                    const picked = pickPlacementObjectAt(
                        touchState.dragTouchGroundStartX,
                        touchState.dragTouchGroundStartZ,
                        { isTouch: true }
                    );
                    if (picked) {
                        if (picked.kind === 'tile') {
                            selectedTileIndex = picked.index;
                        } else if (picked.kind === 'light') {
                            selectedLightIndex = picked.index;
                        }
                        placementTarget = picked.kind;
                        isFollowingCursor = false;
                        updatePlacementUI();
                        const selPos = getSelectedPlacementPos();
                        if (selPos) {
                            touchState.dragObjStartX = selPos.x;
                            touchState.dragObjStartZ = selPos.z;
                        }
                    }
                }
                if (getSelectedPlacementPos() && touchState.dragHasGroundStart) {
                    touchState.dragActive = true;
                }
            }

            if (touchState.dragActive && touchState.dragHasGroundStart) {
                if (raycastGroundPoint(dom, t.clientX, t.clientY, touchGroundTemp)) {
                    const rawX = touchState.dragObjStartX + (touchGroundTemp.x - touchState.dragTouchGroundStartX);
                    const rawZ = touchState.dragObjStartZ + (touchGroundTemp.z - touchState.dragTouchGroundStartZ);
                    movePlacementTargetTo(rawX, rawZ, { silent: true });
                    hideHintOnce();
                }
            }
            return;
        }

        // 2손가락: 핀치(줌) + 중심점 드래그(횡이동) + 트위스트(회전)
        if (e.touches.length === 2 && touchState.mode === 'multi' && touchState.pinchStartDist > 0) {
            const t0 = e.touches[0];
            const t1 = e.touches[1];

            const dist = Math.max(10, Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY));
            const scale = touchState.pinchStartDist / dist;
            camControl.targetRadius = Math.max(
                camControl.minRadius,
                Math.min(camControl.maxRadius, touchState.pinchStartRadius * scale)
            );

            const midX = (t0.clientX + t1.clientX) / 2;
            const midY = (t0.clientY + t1.clientY) / 2;
            panCameraByScreenDelta(midX - touchState.prevMidX, midY - touchState.prevMidY, 0.0022);
            touchState.prevMidX = midX;
            touchState.prevMidY = midY;

            const angle = Math.atan2(t1.clientY - t0.clientY, t1.clientX - t0.clientX);
            if (!touchState.twistActive) {
                const totalTwist = normalizeAngleDelta(angle - touchState.startAngle);
                if (Math.abs(totalTwist) >= 0.14) {
                    touchState.twistActive = true;
                    touchState.prevAngle = angle;
                }
            }
            if (touchState.twistActive) {
                const dAngle = normalizeAngleDelta(angle - touchState.prevAngle);
                camControl.targetTheta += dAngle * 1.15;
                touchState.prevAngle = angle;
            }

            hideHintOnce();
        }
    }, { passive: false });

    dom.addEventListener('touchend', (e) => {
        lastTouchTime = performance.now();
        cancelLongPress();

        if (!isTitleScreen && touchState.mode === 'single' && !touchState.hadMultiTouch && e.changedTouches.length === 1) {
            const touch = e.changedTouches[0];
            if (touchState.dragActive) {
                isFollowingCursor = false;
                const check = isPlacementValid();
                updatePlacementUI();
                if (check.valid) {
                    playClickSound();
                } else {
                    showToast(check.reason);
                }
            } else {
                const moveDist = Math.hypot(touch.clientX - touchState.downX, touch.clientY - touchState.downY);
                if (moveDist < 14) {
                    handleSceneTap(touch.clientX, touch.clientY, { isTouch: true });
                }
            }
        }

        if (e.touches.length === 0) {
            resetTouchState();
        } else if (e.touches.length === 1) {
            touchState.mode = 'none';
            touchState.hadMultiTouch = true;
            touchState.dragActive = false;
            touchState.pinchStartDist = 0;
            touchState.twistActive = false;
        } else if (e.touches.length === 2) {
            initTwoFingerState(e.touches);
        }
    });

    dom.addEventListener('touchcancel', () => {
        lastTouchTime = performance.now();
        cancelLongPress();
        resetTouchState();
    });

    window.addEventListener('blur', cancelLongPress);
}

const assetHitBoxTemp = new THREE.Box3();
const assetHitPointTemp = new THREE.Vector3();

/**
 * 화면 좌표 레이캐스트로 3D 바운딩 박스 기준 가장 가까운 애셋(조명·타일·소품·텃밭·농막)을 찾고,
 * 빗나갈 경우 지면 평면 좌표 판정으로 폴백합니다.
 */
function pickAssetAtScreenPoint(dom, clientX, clientY, { isTouch = false } = {}) {
    const rect = dom.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const candidates = [];
    const lightPad = isTouch ? 0.25 : 0.08;
    myFarmState.placedLights.forEach((l, idx) => {
        const hw = (l.type === 'groundLights' || l.type === 'pinpointSpot' ? 0.45 : 0.55) + lightPad;
        const maxY = l.type === 'groundLights' || l.type === 'pinpointSpot' ? 0.75 : (l.type === 'gardenLamp' ? 2.8 : 2.2);
        candidates.push({
            pick: { kind: 'light', index: idx, label: '💡 조명' },
            minX: l.pos.x - hw,
            maxX: l.pos.x + hw,
            minY: 0,
            maxY,
            minZ: l.pos.z - hw,
            maxZ: l.pos.z + hw
        });
    });

    const tileHalf = isTouch ? 0.85 : 0.65;
    myFarmState.pathTiles.forEach((t, idx) => {
        candidates.push({
            pick: { kind: 'tile', index: idx, label: '🪨 바닥 타일' },
            minX: t.pos.x - tileHalf,
            maxX: t.pos.x + tileHalf,
            minY: 0,
            maxY: 0.28,
            minZ: t.pos.z - tileHalf,
            maxZ: t.pos.z + tileHalf
        });
    });

    const decoHeights = {
        firepit: 1.0,
        jangdokdae: 1.2,
        pyeongsang: 0.9,
        puppy: 1.4,
        christmasTree: 3.4,
        snowman: 1.9,
        catBowl: 0.65
    };
    const decoPad = isTouch ? 0.3 : 0.12;
    for (const [id, meta] of Object.entries(MOVABLE_DECO_META)) {
        if (!myFarmState.decorations[id]) continue;
        const tr = getTargetTransform(id);
        const ext = getRectHalfExtents(id, tr.rot);
        candidates.push({
            pick: { kind: id, label: meta.label },
            minX: tr.pos.x - ext.hw - decoPad,
            maxX: tr.pos.x + ext.hw + decoPad,
            minY: 0,
            maxY: decoHeights[id] || 1.2,
            minZ: tr.pos.z - ext.hd - decoPad,
            maxZ: tr.pos.z + ext.hd + decoPad
        });
    }

    const gExt = getRectHalfExtents('garden', myFarmState.gardenRot);
    const gardenPad = isTouch ? 0.25 : 0.1;
    candidates.push({
        pick: { kind: 'garden', label: '🌱 텃밭' },
        minX: myFarmState.gardenPos.x - gExt.hw - gardenPad,
        maxX: myFarmState.gardenPos.x + gExt.hw + gardenPad,
        minY: 0,
        maxY: 0.75,
        minZ: myFarmState.gardenPos.z - gExt.hd - gardenPad,
        maxZ: myFarmState.gardenPos.z + gExt.hd + gardenPad
    });

    const cExt = getRectHalfExtents('cabin', myFarmState.cabinRot);
    const cabinPad = isTouch ? 0.2 : 0.08;
    const cabinMaxY = 2.8 + ((myFarmState.tier || 1) - 1) * 0.45;
    candidates.push({
        pick: { kind: 'cabin', label: '🏡 농막' },
        minX: myFarmState.cabinPos.x - cExt.hw - cabinPad,
        maxX: myFarmState.cabinPos.x + cExt.hw + cabinPad,
        minY: 0,
        maxY: cabinMaxY,
        minZ: myFarmState.cabinPos.z - cExt.hd - cabinPad,
        maxZ: myFarmState.cabinPos.z + cExt.hd + cabinPad
    });

    let bestPick = null;
    let bestDistSq = Infinity;
    for (const c of candidates) {
        assetHitBoxTemp.min.set(c.minX, c.minY, c.minZ);
        assetHitBoxTemp.max.set(c.maxX, c.maxY, c.maxZ);
        if (raycaster.ray.intersectBox(assetHitBoxTemp, assetHitPointTemp)) {
            const distSq = assetHitPointTemp.distanceToSquared(camera.position);
            if (distSq < bestDistSq) {
                bestDistSq = distSq;
                bestPick = c.pick;
            }
        }
    }
    if (bestPick) return bestPick;

    if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
        return pickPlacementObjectAt(groundHitPoint.x, groundHitPoint.z, { isTouch });
    }
    return null;
}

function isPointInsideRect(px, pz, centerPos, extents, margin = 0.25) {
    return (
        Math.abs(px - centerPos.x) <= extents.hw + margin &&
        Math.abs(pz - centerPos.z) <= extents.hd + margin
    );
}

function pickPlacementObjectAt(gx, gz, { isTouch = false } = {}) {
    const smallPickRadius = isTouch ? 1.05 : 0.72;
    const decoMargin = isTouch ? 0.45 : 0.22;
    const buildingMargin = isTouch ? 0.35 : 0.2;

    const nearLightIdx = findLightIndexNear(gx, gz, smallPickRadius);
    if (nearLightIdx >= 0) {
        return { kind: 'light', index: nearLightIdx, label: '💡 조명' };
    }

    const nearTileIdx = findTileIndexNear(gx, gz, smallPickRadius);
    if (nearTileIdx >= 0) {
        return { kind: 'tile', index: nearTileIdx, label: '🪨 바닥 타일' };
    }

    for (const [id, meta] of Object.entries(MOVABLE_DECO_META)) {
        if (!myFarmState.decorations[id]) continue;
        const tr = getTargetTransform(id);
        const ext = getRectHalfExtents(id, tr.rot);
        if (isPointInsideRect(gx, gz, tr.pos, ext, decoMargin)) {
            return { kind: id, label: meta.label };
        }
    }

    if (!placementTarget || isTouch) {
        const gExt = getRectHalfExtents('garden', myFarmState.gardenRot);
        if (isPointInsideRect(gx, gz, myFarmState.gardenPos, gExt, buildingMargin)) {
            return { kind: 'garden', label: '🌱 텃밭' };
        }
        const cExt = getRectHalfExtents('cabin', myFarmState.cabinRot);
        if (isPointInsideRect(gx, gz, myFarmState.cabinPos, cExt, buildingMargin)) {
            return { kind: 'cabin', label: '🏡 농막' };
        }
    }
    return null;
}

function handleSceneTap(clientX, clientY, { isTouch = false } = {}) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    // 배치 모드: 터치(대상 전환 탭 + 빈 곳 탭 이동) / PC(커서 이동 후 클릭 고정)
    if (gamePhase === 'placing') {
        if (!raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) return;

        if (isTouch) {
            const picked = pickPlacementObjectAt(groundHitPoint.x, groundHitPoint.z, { isTouch: true });
            const isSameSelection = Boolean(picked) && picked.kind === placementTarget && (
                (picked.kind === 'tile' && picked.index === selectedTileIndex) ||
                (picked.kind === 'light' && picked.index === selectedLightIndex) ||
                (picked.kind !== 'tile' && picked.kind !== 'light')
            );

            if (picked && !isSameSelection) {
                if (picked.kind === 'tile') {
                    selectedTileIndex = picked.index;
                } else if (picked.kind === 'light') {
                    selectedLightIndex = picked.index;
                }
                placementTarget = picked.kind;
                isFollowingCursor = false;
                playClickSound();
                updatePlacementUI();
                showToast(`${picked.label} 선택! 1손가락 드래그 또는 빈 곳 탭으로 이동하세요.`);
                return;
            }

            if (!placementTarget) {
                showToast('👆 위 버튼(농막 · 텃밭 · 조명)을 누르거나 맵의 소품·타일을 탭하세요!');
                return;
            }
            if (placementTarget === 'light' && !getSelectedLight()) {
                showToast('먼저 하단 버튼으로 조명을 추가해주세요!');
                return;
            }
            if (placementTarget === 'tile' && !getSelectedTile()) {
                showToast('이동할 바닥 타일이 없어요!');
                return;
            }

            isFollowingCursor = false;
            movePlacementTargetTo(groundHitPoint.x, groundHitPoint.z, { silent: false });
            const check = isPlacementValid();
            if (!check.valid) {
                showToast(check.reason);
            }
            return;
        }

        if (isFollowingCursor && placementTarget) {
            movePlacementTargetTo(groundHitPoint.x, groundHitPoint.z, { silent: true });
            const check = isPlacementValid();
            if (check.valid) {
                isFollowingCursor = false;
                playClickSound();
                updatePlacementUI();
            } else {
                showToast(check.reason);
            }
            return;
        }

        const picked = pickPlacementObjectAt(groundHitPoint.x, groundHitPoint.z);
        if (picked) {
            if (picked.kind === 'tile') {
                selectedTileIndex = picked.index;
            } else if (picked.kind === 'light') {
                selectedLightIndex = picked.index;
            }
            placementTarget = picked.kind;
            isFollowingCursor = true;
            playClickSound();
            updatePlacementUI();
            showToast(`${picked.label} 선택! 원하는 위치로 이동 후 클릭하세요.`);
            return;
        }

        if (!placementTarget) {
            showToast('👆 위 버튼(농막 · 텃밭 · 조명)을 누르거나 맵의 소품·타일을 직접 클릭하세요!');
            return;
        }
        if (placementTarget === 'light' && !getSelectedLight()) {
            showToast('먼저 하단 버튼으로 조명을 추가해주세요!');
            return;
        }
        if (placementTarget === 'tile' && !getSelectedTile()) {
            showToast('이동할 바닥 타일이 없어요!');
            return;
        }

        isFollowingCursor = true;
        movePlacementTargetTo(groundHitPoint.x, groundHitPoint.z, { silent: false });
        return;
    }

    if (gamePhase !== 'playing') return;

    const hitBoxes = garden.getCropHitBoxes();
    const intersects = raycaster.intersectObjects(hitBoxes, false);

    if (intersects.length > 0) {
        const plot = intersects[0].object.userData.plot;
        if (plot) {
            if (plot.ready) {
                harvestPlot(plot, clientX, clientY);
            } else {
                const pct = Math.floor(plot.progress * 100);
                const isSeasonal = plot.type.season === myFarmState.season;
                const label = isSeasonal
                    ? `🌱 ${plot.type.name} ${pct}% ✨제철(+40%속도)`
                    : `🌱 ${plot.type.name} ${pct}%`;
                spawnFloatingText(label, clientX, clientY, isSeasonal ? '#fde047' : '#ffffff');
                playClickSound();
            }
        }
    }
}

/* =====================================================================
   5. 게임 경제, 업그레이드, 꾸미기, 이웃 구경 및 안전한 DOM UI
===================================================================== */
function calculateIncomePerSec(state) {
    const effectiveTier = Math.max(state.tier || 1, state.maxTier || 1);
    const tierInfo = FARM_TIERS.find((t) => t.tier === effectiveTier) || FARM_TIERS[0];
    let income = tierInfo.baseIncome + clampFieldLevel(state.fieldLevel) * FIELD_INCOME_PER_LEVEL;
    DECO_ITEMS.forEach((item) => {
        if (state.decorations[item.id]) {
            income += item.incomeBonus;
        }
    });
    (state.placedLights || []).forEach((lightItem) => {
        const meta = PLACED_LIGHT_META[lightItem.type];
        if (meta) income += meta.incomeBonus;
    });
    const extraTiles = Math.max(0, (state.pathTiles ? state.pathTiles.length : INITIAL_TILE_COUNT) - INITIAL_TILE_COUNT);
    income += extraTiles;
    const { currentTimeValue } = env.getTimeState();
    if (state.decorations.firepit && currentTimeValue > 0.65) {
        income = Math.round(income * 1.2);
    }
    return Math.max(0.5, Number((income * 0.5).toFixed(1)));
}

function formatGoldDisplay(amount) {
    const val = Math.floor(Number(amount) || 0);
    if (val >= 100000) {
        const tenths = Math.floor(val / 1000);
        const text = (tenths / 10).toFixed(1).replace(/\.0$/, '');
        return `${text}만`;
    }
    return val.toLocaleString();
}

function updateHUD() {
    document.getElementById('farm-title').textContent = activeViewState.farmTitle;
    document.getElementById('income-rate').textContent = String(calculateIncomePerSec(activeViewState));
    const goldEl = document.getElementById('gold-display');
    goldEl.textContent = formatGoldDisplay(myFarmState.gold);
    goldEl.title = `${Math.floor(myFarmState.gold).toLocaleString()}원`;
    document.getElementById('heart-display').textContent = myFarmState.hearts.toLocaleString();

    const seasonBtn = document.getElementById('btn-season');
    if (seasonBtn) {
        const shownSeasonId = activeViewState.season || myFarmState.season;
        const seasonObj = SEASONS.find((s) => s.id === shownSeasonId) || SEASONS[0];
        seasonBtn.textContent = `${seasonObj.icon} ${seasonObj.name}`;
    }

    const banner = document.getElementById('neighbor-banner');
    if (isVisitingNeighbor && currentNeighbor) {
        banner.classList.remove('hidden');
        document.getElementById('neighbor-owner-name').textContent = currentNeighbor.ownerName;
    } else {
        banner.classList.add('hidden');
    }
}

function harvestPlot(plot, screenX, screenY) {
    if (!plot.ready) return false;

    if (isVisitingNeighbor) {
        showToast("이웃집 작물은 수확할 수 없어요! 대신 '품앗이'를 눌러보세요 💧");
        return false;
    }

    const jangdokBonus = myFarmState.decorations.jangdokdae ? 1.3 : 1.0;
    const effectiveTier = Math.max(myFarmState.tier || 1, myFarmState.maxTier || 1);
    const tierBonus = 1 + (effectiveTier - 1) * 0.5;
    const isSeasonal = plot.type.season === myFarmState.season;
    const seasonMult = isSeasonal ? SEASON_VALUE_MULTIPLIER : 1.0;
    const earned = Math.round(plot.type.value * jangdokBonus * tierBonus * seasonMult);

    myFarmState.gold += earned;
    plot.progress = 0.05;
    plot.ready = false;

    playHarvestSound();
    spawnFloatingText(
        isSeasonal ? `+${earned}원 ✨제철 (${plot.type.name})` : `+${earned}원 (${plot.type.name})`,
        screenX,
        screenY,
        '#fde047'
    );
    updateHUD();
    saveGameData();
    return true;
}

function harvestAllCrops() {
    if (isVisitingNeighbor) {
        showToast('내 농막으로 돌아가서 수확할 수 있어요 🏠');
        return;
    }

    let totalEarned = 0;
    let count = 0;
    const jangdokBonus = myFarmState.decorations.jangdokdae ? 1.3 : 1.0;
    const effectiveTier = Math.max(myFarmState.tier || 1, myFarmState.maxTier || 1);
    const tierBonus = 1 + (effectiveTier - 1) * 0.5;

    garden.getCropPlots().forEach((plot) => {
        if (plot.ready) {
            const seasonMult = plot.type.season === myFarmState.season ? SEASON_VALUE_MULTIPLIER : 1.0;
            totalEarned += Math.round(plot.type.value * jangdokBonus * tierBonus * seasonMult);
            plot.progress = 0.05;
            plot.ready = false;
            count += 1;
        }
    });

    if (count > 0) {
        myFarmState.gold += totalEarned;
        playHarvestSound();
        spawnFloatingText(`🧺 ${count}개 일괄 수확! +${totalEarned}원`, window.innerWidth / 2, window.innerHeight * 0.45, '#6ee7b7');
        updateHUD();
        saveGameData();
    } else {
        playClickSound();
        showToast('아직 작물이 쑥쑥 자라는 중이에요 🌱');
    }
}

function updateTimeButtonsUI() {
    const { timeMode, autoTimeCycle } = env.getTimeState();
    const btnMap = {
        day: { el: document.getElementById('btn-time-day'), activeClass: 'active-day' },
        sunset: { el: document.getElementById('btn-time-sunset'), activeClass: 'active-sunset' },
        night: { el: document.getElementById('btn-time-night'), activeClass: 'active-night' }
    };

    Object.entries(btnMap).forEach(([mode, cfg]) => {
        cfg.el.classList.remove('active-day', 'active-sunset', 'active-night');
        if (!autoTimeCycle && timeMode === mode) {
            cfg.el.classList.add(cfg.activeClass);
        }
    });

    const autoBtn = document.getElementById('btn-time-auto');
    autoBtn.classList.toggle('active-auto', autoTimeCycle);
}

function handleSetTimeMode(mode) {
    playClickSound();
    env.setTimeMode(mode);
    updateTimeButtonsUI();
}

function handleToggleAutoCycle() {
    playClickSound();
    const isAuto = env.toggleAutoCycle();
    updateTimeButtonsUI();
    showToast(isAuto ? '🔄 낮·노을·밤 자동 흐름이 켜졌습니다!' : '⏸️ 자동 시간 흐름이 멈췄습니다.');
}

const DEV_MODE_PASSCODE = '1206';
let isDevModeUnlocked = false;
let farmTitleTapCount = 0;
let farmTitleTapTimer = null;

function openDevAuthModal() {
    const modal = document.getElementById('dev-auth-modal');
    const input = document.getElementById('input-dev-passcode');
    const errEl = document.getElementById('dev-auth-error');
    if (!modal || !input) return;
    if (errEl) errEl.classList.add('hidden');
    input.value = '';
    modal.classList.remove('hidden');
    setTimeout(() => input.focus(), 40);
}

function closeDevAuthModal() {
    const modal = document.getElementById('dev-auth-modal');
    if (modal) modal.classList.add('hidden');
}

function openTutorialModal() {
    const modal = document.getElementById('tutorial-modal');
    if (modal) modal.classList.remove('hidden');
}

function closeTutorialModal() {
    const modal = document.getElementById('tutorial-modal');
    if (modal) modal.classList.add('hidden');
    if (!tutorialCompleted) {
        tutorialCompleted = true;
        saveGameData();
    }
}

function submitDevAuthModal() {
    const input = document.getElementById('input-dev-passcode');
    const errEl = document.getElementById('dev-auth-error');
    if (!input) return;
    if (input.value.trim() === DEV_MODE_PASSCODE) {
        isDevModeUnlocked = true;
        closeDevAuthModal();
        const devBtn = document.getElementById('btn-dev-gold');
        if (devBtn) devBtn.classList.remove('hidden');
        playBuildSound();
        showToast('🛠️ 개발자 모드가 활성화되었습니다!');
    } else {
        playClickSound();
        if (errEl) errEl.classList.remove('hidden');
        input.select();
    }
}

/* --- 안전한 DOM 생성 헬퍼 --- */
function createEl(tag, className = '', text = null) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== null) el.textContent = text;
    return el;
}

/* --- 색상 팔레트 및 이름·배치 커스터마이저 --- */
function renderColorSwatches(container, presets, currentHex, onSelect) {
    container.replaceChildren();
    presets.forEach((p) => {
        const btn = createEl('button', `swatch-btn${currentHex.toLowerCase() === p.hex.toLowerCase() ? ' selected' : ''}`);
        btn.type = 'button';
        btn.title = p.name;
        btn.style.backgroundColor = p.hex;
        btn.addEventListener('click', () => onSelect(p.hex));
        container.appendChild(btn);
    });

    const pickerWrap = createEl('label', 'color-picker-wrap', '직접선택');
    const input = document.createElement('input');
    input.type = 'color';
    input.className = 'color-input';
    input.value = currentHex;
    input.addEventListener('input', (e) => onSelect(e.target.value));
    pickerWrap.appendChild(input);
    container.appendChild(pickerWrap);
}

function applyCabinColorChange(part, hex) {
    myFarmState.colors[part] = hex;
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    saveGameData();
}

function initSetupModal() {
    const nameInput = document.getElementById('input-farm-name');
    const bodySwatches = document.getElementById('setup-body-swatches');
    const roofSwatches = document.getElementById('setup-roof-swatches');

    nameInput.value = myFarmState.farmTitle;
    updateHUD();

    const refreshSetupSwatches = () => {
        renderColorSwatches(bodySwatches, BODY_COLOR_PRESETS, myFarmState.colors.bodyColor, (hex) => {
            playClickSound();
            applyCabinColorChange('bodyColor', hex);
            refreshSetupSwatches();
        });
        renderColorSwatches(roofSwatches, ROOF_COLOR_PRESETS, myFarmState.colors.roofColor, (hex) => {
            playClickSound();
            applyCabinColorChange('roofColor', hex);
            refreshSetupSwatches();
        });
    };
    refreshSetupSwatches();

    document.getElementById('btn-random-name').addEventListener('click', () => {
        playClickSound();
        const title = generateRandomFarmTitle();
        nameInput.value = title;
        myFarmState.farmTitle = title;
        updateHUD();
        saveGameData();
    });

    nameInput.addEventListener('input', () => {
        const trimmed = nameInput.value.trim();
        myFarmState.farmTitle = trimmed || myFarmState.farmTitle;
        updateHUD();
        saveGameData();
    });

    document.getElementById('btn-go-place').addEventListener('click', () => {
        playClickSound();
        const trimmed = nameInput.value.trim();
        myFarmState.farmTitle = trimmed || generateRandomFarmTitle();
        updateHUD();
        saveGameData();
        document.getElementById('setup-modal').classList.add('hidden');
        enterPlacementMode(true);
    });
}

/* --- 농막 & 텃밭 배치 모드 --- */
function getYardBoundLimit(level = activeViewState.fieldLevel) {
    return getFieldMetrics(level).yardBound;
}

function getTileBoundLimit(level = activeViewState.fieldLevel) {
    return getFieldMetrics(level).tileBound;
}

function getMaxPathTiles(level = activeViewState.fieldLevel) {
    return 24 + clampFieldLevel(level) * 4;
}

function updateCameraLimits() {
    const lv = clampFieldLevel(activeViewState.fieldLevel);
    camControl.maxRadius = 34 + lv * 3.2;
    clampCameraTargetPos();
}

function getRectHalfExtents(kind, rot) {
    const isRotated = Math.round((rot || 0) / (Math.PI / 2)) % 2 !== 0;
    let w = 4.75;
    let d = 4.16;
    if (kind === 'cabin') {
        const byTier = {
            1: [5.0, 3.2],
            2: [5.8, 4.9],
            3: [6.8, 5.4]
        };
        const dims = byTier[myFarmState.tier] || byTier[1];
        w = dims[0];
        d = dims[1];
    } else if (MOVABLE_DECO_META[kind]) {
        w = MOVABLE_DECO_META[kind].width;
        d = MOVABLE_DECO_META[kind].depth;
    }
    return {
        hw: (isRotated ? d : w) / 2,
        hd: (isRotated ? w : d) / 2
    };
}

function getTargetTransform(kind) {
    if (kind === 'cabin') return { pos: myFarmState.cabinPos, rot: myFarmState.cabinRot };
    if (kind === 'garden') return { pos: myFarmState.gardenPos, rot: myFarmState.gardenRot };
    return myFarmState.decoTransforms[kind] || { pos: { x: 0, z: 0 }, rot: 0 };
}

function setTargetTransform(kind, pos, rot) {
    if (kind === 'cabin') {
        myFarmState.cabinPos = pos;
        myFarmState.cabinRot = rot;
    } else if (kind === 'garden') {
        myFarmState.gardenPos = pos;
        myFarmState.gardenRot = rot;
    } else if (myFarmState.decoTransforms[kind]) {
        myFarmState.decoTransforms[kind] = { pos, rot };
    }
}

function getActiveMovableKinds() {
    const decoKinds = Object.keys(MOVABLE_DECO_META).filter((id) => myFarmState.decorations[id]);
    return ['cabin', 'garden', ...decoKinds];
}

function isBoxOverlapping(posA, extA, posB, extB, pad = 0.25) {
    const overlapX = Math.abs(posA.x - posB.x) < extA.hw + extB.hw + pad;
    const overlapZ = Math.abs(posA.z - posB.z) < extA.hd + extB.hd + pad;
    return overlapX && overlapZ;
}

function clampPositionToYard(kind, pos, rot) {
    const yardLimit = getYardBoundLimit();
    const extents = getRectHalfExtents(kind, rot);
    const maxX = Math.max(1, yardLimit - extents.hw);
    const maxZ = Math.max(1, yardLimit - extents.hd);
    return {
        x: Math.max(-maxX, Math.min(maxX, pos.x)),
        z: Math.max(-maxZ, Math.min(maxZ, pos.z))
    };
}

function getSelectedTile() {
    if (!myFarmState.pathTiles.length) return null;
    if (selectedTileIndex >= myFarmState.pathTiles.length) selectedTileIndex = 0;
    return myFarmState.pathTiles[selectedTileIndex];
}

function findTileIndexNear(x, z, maxDist = 0.85) {
    let bestIdx = -1;
    let bestDist = maxDist;
    myFarmState.pathTiles.forEach((tile, idx) => {
        const d = Math.hypot(tile.pos.x - x, tile.pos.z - z);
        if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
        }
    });
    return bestIdx;
}

function clampTilePosition(pos) {
    const xLim = getYardBoundLimit() - 0.1;
    const zMin = -(getYardBoundLimit() - 0.1);
    const zMax = getTileBoundLimit();
    return {
        x: Math.max(-xLim, Math.min(xLim, pos.x)),
        z: Math.max(zMin, Math.min(zMax, pos.z))
    };
}

function isTileOverlappingOthers(targetTile) {
    if (!targetTile) return false;
    return myFarmState.pathTiles.some((other) => {
        if (other.id === targetTile.id) return false;
        return Math.hypot(other.pos.x - targetTile.pos.x, other.pos.z - targetTile.pos.z) < 0.72;
    });
}

function buyPathTile({ enterPlacement = true } = {}) {
    const maxTiles = getMaxPathTiles();
    if (myFarmState.pathTiles.length >= maxTiles) {
        showToast(`바닥 타일은 최대 ${maxTiles}개까지 놓을 수 있어요!`);
        return false;
    }
    if (myFarmState.gold < PATH_TILE_COST) {
        showToast(`골드가 부족해요! (필요: ${PATH_TILE_COST}원)`);
        return false;
    }

    myFarmState.gold -= PATH_TILE_COST;

    let spawnPos = { x: 0.0, z: 3.5 };
    const searchBound = getYardBoundLimit() - 1.5;
    const candidates = [];
    for (let z = searchBound + 1.0; z >= -searchBound; z -= 1.0) {
        for (let x = -searchBound; x <= searchBound; x += 1.0) {
            candidates.push({ x, z });
        }
    }
    candidates.sort((a, b) => (Math.abs(a.x) + Math.abs(a.z - 3.5)) - (Math.abs(b.x) + Math.abs(b.z - 3.5)));
    for (const c of candidates) {
        const clamped = clampTilePosition(c);
        const overlaps = myFarmState.pathTiles.some((t) => Math.hypot(t.pos.x - clamped.x, t.pos.z - clamped.z) < 0.8);
        if (!overlaps) {
            spawnPos = clamped;
            break;
        }
    }

    const newTile = { id: `tile_${nextTileSeq++}`, pos: spawnPos, rot: 0 };
    myFarmState.pathTiles.push(newTile);
    selectedTileIndex = myFarmState.pathTiles.length - 1;

    playBuildSound();
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    updateHUD();
    saveGameData();

    if (gamePhase === 'placing') {
        placementTarget = 'tile';
        isFollowingCursor = true;
        updatePlacementUI();
    } else if (enterPlacement) {
        enterPlacementMode(false, 'tile');
    } else {
        openDrawer('deco');
    }

    showToast(`🪨 디딤돌 타일 추가! (${myFarmState.pathTiles.length}/${maxTiles})`);
    return true;
}

function getSelectedLight() {
    if (!myFarmState.placedLights.length) return null;
    if (selectedLightIndex >= myFarmState.placedLights.length) selectedLightIndex = 0;
    return myFarmState.placedLights[selectedLightIndex];
}

function findLightIndexNear(x, z, maxDist = 0.8) {
    let bestIdx = -1;
    let bestDist = maxDist;
    myFarmState.placedLights.forEach((lightItem, idx) => {
        const d = Math.hypot(lightItem.pos.x - x, lightItem.pos.z - z);
        if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
        }
    });
    return bestIdx;
}

function isLightOverlappingOthers(targetLight) {
    if (!targetLight) return false;
    return myFarmState.placedLights.some((other) => {
        if (other.id === targetLight.id) return false;
        return Math.hypot(other.pos.x - targetLight.pos.x, other.pos.z - targetLight.pos.z) < 0.45;
    });
}

function buyPlacedLight(type, { enterPlacement = true } = {}) {
    const meta = PLACED_LIGHT_META[type];
    if (!meta) return false;

    const currentTypeCount = myFarmState.placedLights.filter((l) => l.type === type).length;
    if (currentTypeCount >= meta.maxCount) {
        showToast(`${meta.name}은(는) 최대 ${meta.maxCount}개까지 설치할 수 있어요!`);
        return false;
    }
    if (myFarmState.gold < meta.cost) {
        showToast(`골드가 부족해요! (필요: ${meta.cost.toLocaleString()}원)`);
        return false;
    }

    myFarmState.gold -= meta.cost;

    const anchorX = type === 'pinpointSpot' ? myFarmState.cabinPos.x : 0;
    const anchorZ = type === 'pinpointSpot' ? myFarmState.cabinPos.z + 2.7 : 3.5;
    let spawnPos = clampTilePosition({ x: anchorX, z: anchorZ });
    const lightSearchBound = getYardBoundLimit() - 1.5;
    const candidates = [];
    for (let z = lightSearchBound + 1.25; z >= -lightSearchBound; z -= 0.75) {
        for (let x = -lightSearchBound; x <= lightSearchBound; x += 0.75) {
            candidates.push({ x, z });
        }
    }
    candidates.sort((a, b) => (Math.abs(a.x - anchorX) + Math.abs(a.z - anchorZ)) - (Math.abs(b.x - anchorX) + Math.abs(b.z - anchorZ)));
    for (const c of candidates) {
        const clamped = clampTilePosition(c);
        const overlapsLight = myFarmState.placedLights.some(
            (l) => Math.hypot(l.pos.x - clamped.x, l.pos.z - clamped.z) < 0.6
        );
        const overlapsTile = myFarmState.pathTiles.some(
            (t) => Math.hypot(t.pos.x - clamped.x, t.pos.z - clamped.z) < 0.55
        );
        if (!overlapsLight && !overlapsTile) {
            spawnPos = clamped;
            break;
        }
    }

    const newLight = { id: `light_${nextLightSeq++}`, type, pos: spawnPos, rot: 0, brightness: 1 };
    myFarmState.placedLights.push(newLight);
    selectedLightIndex = myFarmState.placedLights.length - 1;

    playBuildSound();
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    updateHUD();
    saveGameData();

    if (gamePhase === 'placing') {
        placementTarget = 'light';
        isFollowingCursor = true;
        updatePlacementUI();
    } else if (enterPlacement) {
        enterPlacementMode(false, 'light');
    } else {
        openDrawer('deco');
    }

    showToast(`${meta.icon} [${meta.name}] 설치 완료! (${currentTypeCount + 1}/${meta.maxCount})`);
    return true;
}

function isPlacementValid() {
    const yardLimit = getYardBoundLimit();
    const tileLimit = getTileBoundLimit();
    const pointXLimit = yardLimit - 0.05;
    const kinds = getActiveMovableKinds();
    const marginLimit = yardLimit + 1e-4;

    // 모든 활성 시설의 울타리 경계 및 시설 간 겹침을 공통 검사 (타일/조명/미선택 상태에서도 우회 차단)
    for (const kind of kinds) {
        const tr = getTargetTransform(kind);
        const ext = getRectHalfExtents(kind, tr.rot);
        if (
            Math.abs(tr.pos.x) + ext.hw > marginLimit ||
            Math.abs(tr.pos.z) + ext.hd > marginLimit
        ) {
            return { valid: false, reason: '울타리 안쪽으로 배치해주세요!' };
        }
    }

    for (let i = 0; i < kinds.length; i++) {
        const trA = getTargetTransform(kinds[i]);
        const extA = getRectHalfExtents(kinds[i], trA.rot);
        for (let j = i + 1; j < kinds.length; j++) {
            const trB = getTargetTransform(kinds[j]);
            const extB = getRectHalfExtents(kinds[j], trB.rot);
            if (isBoxOverlapping(trA.pos, extA, trB.pos, extB, 0.25)) {
                return { valid: false, reason: '다른 시설과 겹쳐요!' };
            }
        }
    }

    if (placementTarget === 'tile') {
        const tile = getSelectedTile();
        if (!tile) return { valid: false, reason: '선택된 타일이 없어요!' };
        if (Math.abs(tile.pos.x) > pointXLimit || tile.pos.z < -pointXLimit || tile.pos.z > tileLimit + 0.05) {
            return { valid: false, reason: '울타리 안쪽으로 배치해주세요!' };
        }
        if (isTileOverlappingOthers(tile)) {
            return { valid: false, reason: '다른 바닥 타일과 겹쳐요!' };
        }
        return { valid: true, reason: '타일 배치 가능 ✓' };
    }

    if (placementTarget === 'light') {
        const lightItem = getSelectedLight();
        if (!lightItem) {
            return { valid: true, reason: '하단 버튼으로 조명을 추가해보세요!' };
        }
        if (Math.abs(lightItem.pos.x) > pointXLimit || lightItem.pos.z < -pointXLimit || lightItem.pos.z > tileLimit + 0.05) {
            return { valid: false, reason: '울타리 안쪽으로 배치해주세요!' };
        }
        if (isLightOverlappingOthers(lightItem)) {
            return { valid: false, reason: '다른 조명과 너무 가까워요!' };
        }
        return { valid: true, reason: '조명 배치 가능 ✓' };
    }

    if (!placementTarget) {
        return { valid: true, reason: '이동할 대상을 선택하세요 👆' };
    }

    return { valid: true, reason: '배치 가능 ✓' };
}

function findFreePositionForDeco(id) {
    const yardLimit = getYardBoundLimit();
    const tr = myFarmState.decoTransforms[id];
    const ext = getRectHalfExtents(id, tr.rot);
    const others = getActiveMovableKinds().filter((k) => k !== id);

    const isFree = (pos) => {
        if (
            Math.abs(pos.x) + ext.hw > yardLimit ||
            Math.abs(pos.z) + ext.hd > yardLimit
        ) {
            return false;
        }
        return others.every((otherKind) => {
            const otherTr = getTargetTransform(otherKind);
            const otherExt = getRectHalfExtents(otherKind, otherTr.rot);
            return !isBoxOverlapping(pos, ext, otherTr.pos, otherExt, 0.25);
        });
    };

    const clampedDefault = clampPositionToYard(id, tr.pos, tr.rot);
    if (isFree(clampedDefault)) {
        tr.pos = clampedDefault;
        return;
    }

    const searchMax = yardLimit - 1.5;
    for (let z = -searchMax; z <= searchMax; z += 1.0) {
        for (let x = -searchMax; x <= searchMax; x += 1.0) {
            const cand = clampPositionToYard(id, { x, z }, tr.rot);
            if (isFree(cand)) {
                tr.pos = cand;
                return;
            }
        }
    }
}

function getPlacementTargetLabel(target) {
    if (target === 'cabin') return '🏡 농막';
    if (target === 'garden') return '🌱 텃밭';
    if (target === 'tile') return '🪨 바닥 타일';
    if (target === 'light') return '💡 조명';
    if (MOVABLE_DECO_META[target]) return MOVABLE_DECO_META[target].label;
    return '대상';
}

function updatePlacementUI() {
    const check = isPlacementValid();
    const titleEl = document.getElementById('placement-title');
    if (titleEl) {
        if (!placementTarget) {
            titleEl.textContent = isTouchInputActive()
                ? '👆 버튼을 누르거나 맵의 소품·타일을 탭해 선택하세요!'
                : '👆 버튼을 누르거나 맵의 소품·타일을 직접 클릭해 이동하세요!';
        } else {
            const targetLabel = getPlacementTargetLabel(placementTarget);
            if (isTouchInputActive()) {
                titleEl.textContent = `📍 [${targetLabel}] 선택됨 · 1손가락 드래그/탭 이동 (2손가락 화면이동)`;
            } else {
                titleEl.textContent = isFollowingCursor
                    ? `📍 [${targetLabel}] 이동 중 · 클릭하면 고정!`
                    : `📌 [${targetLabel}] 고정됨 · 다른 소품 클릭 또는 빈곳 클릭 이동`;
            }
        }
    }
    const statusEl = document.getElementById('placement-status');
    statusEl.textContent = check.reason;
    statusEl.classList.toggle('invalid', !check.valid);

    const rotateBtn = document.getElementById('btn-place-rotate');
    if (rotateBtn) {
        rotateBtn.disabled = !placementTarget;
        rotateBtn.textContent = placementTarget === 'light' ? '↻ 45° 회전' : '↻ 90° 회전';
    }

    document.getElementById('btn-place-cabin').classList.toggle('active', placementTarget === 'cabin');
    document.getElementById('btn-place-garden').classList.toggle('active', placementTarget === 'garden');
    document.getElementById('btn-place-light').classList.toggle('active', placementTarget === 'light');

    const tileControls = document.getElementById('placement-tile-controls');
    if (tileControls) {
        tileControls.classList.toggle('hidden', placementTarget !== 'tile');
        document.getElementById('tile-index-label').textContent = `타일 ${selectedTileIndex + 1} / ${myFarmState.pathTiles.length}`;
        const buyInlineBtn = document.getElementById('btn-tile-buy-inline');
        const maxTiles = getMaxPathTiles();
        const atMax = myFarmState.pathTiles.length >= maxTiles;
        buyInlineBtn.disabled = atMax;
        buyInlineBtn.textContent = atMax ? `최대 ${maxTiles}개` : `+ 🪙 ${PATH_TILE_COST} 타일 추가`;
    }

    const lightControls = document.getElementById('placement-light-controls');
    if (lightControls) {
        lightControls.classList.toggle('hidden', placementTarget !== 'light');
        const totalLights = myFarmState.placedLights.length;
        const curLight = getSelectedLight();
        const curType = curLight ? curLight.type : 'groundLights';
        const curMeta = PLACED_LIGHT_META[curType] || PLACED_LIGHT_META.groundLights;
        const typeCount = myFarmState.placedLights.filter((l) => l.type === curType).length;
        const atMaxLights = typeCount >= curMeta.maxCount;

        document.getElementById('light-index-label').textContent = totalLights > 0
            ? `${curMeta.shortLabel} (${selectedLightIndex + 1}/${totalLights})`
            : '조명 없음 (0/0)';
        const buyLightInlineBtn = document.getElementById('btn-light-buy-inline');
        buyLightInlineBtn.disabled = atMaxLights;
        buyLightInlineBtn.textContent = atMaxLights
            ? `${curMeta.shortLabel} 최대`
            : `+ 🪙 ${curMeta.cost.toLocaleString()} ${curMeta.shortLabel} 추가`;
    }
    if (placementTarget !== 'light') {
        isLightBrightnessOpen = false;
    }
    syncLightBrightnessUI();

    const treeControls = document.getElementById('placement-tree-controls');
    if (treeControls) {
        treeControls.classList.toggle('hidden', placementTarget !== 'christmasTree');
        const twinkleBtn = document.getElementById('btn-tree-twinkle');
        if (twinkleBtn) {
            const isTwinkle = Boolean(myFarmState.treeTwinkle);
            twinkleBtn.classList.toggle('active', isTwinkle);
            twinkleBtn.textContent = isTwinkle ? '✨ 반짝이 모드 ON' : '✨ 반짝이 모드 OFF';
        }
    }

    const confirmBtn = document.getElementById('btn-confirm-placement');
    confirmBtn.disabled = !check.valid;
    confirmBtn.textContent = isInitialPlacement ? '✅ 배치 완료 · 농막 생활 시작!' : '✅ 위치 저장';

    garden.setPlacementGuide({
        visible: gamePhase === 'placing',
        target: placementTarget,
        valid: check.valid,
        following: isFollowingCursor,
        cabinPos: myFarmState.cabinPos,
        cabinRot: myFarmState.cabinRot,
        gardenPos: myFarmState.gardenPos,
        gardenRot: myFarmState.gardenRot,
        decorations: myFarmState.decorations,
        decoTransforms: myFarmState.decoTransforms,
        selectedTile: placementTarget === 'tile' ? getSelectedTile() : null,
        selectedLight: placementTarget === 'light' ? getSelectedLight() : null,
        tier: myFarmState.tier,
        fieldLevel: myFarmState.fieldLevel || 0
    });
}

function movePlacementTargetTo(rawX, rawZ, { silent = false } = {}) {
    if (!placementTarget) return;
    if (placementTarget === 'tile') {
        const tile = getSelectedTile();
        if (!tile) return;
        const snapX = Math.round(rawX * 4) / 4;
        const snapZ = Math.round(rawZ * 4) / 4;
        const clamped = clampTilePosition({ x: snapX, z: snapZ });
        if (tile.pos.x === clamped.x && tile.pos.z === clamped.z) return;
        tile.pos = clamped;
        if (!silent) playClickSound();
        garden.updatePlacementTransforms(
            myFarmState.cabinPos,
            myFarmState.cabinRot,
            myFarmState.gardenPos,
            myFarmState.gardenRot,
            myFarmState.decoTransforms,
            myFarmState.pathTiles,
            myFarmState.placedLights
        );
        updatePlacementUI();
        return;
    }

    if (placementTarget === 'light') {
        const lightItem = getSelectedLight();
        if (!lightItem) return;
        const snapX = Math.round(rawX * 4) / 4;
        const snapZ = Math.round(rawZ * 4) / 4;
        const clamped = clampTilePosition({ x: snapX, z: snapZ });
        if (lightItem.pos.x === clamped.x && lightItem.pos.z === clamped.z) return;
        lightItem.pos = clamped;
        if (!silent) playClickSound();
        garden.updatePlacementTransforms(
            myFarmState.cabinPos,
            myFarmState.cabinRot,
            myFarmState.gardenPos,
            myFarmState.gardenRot,
            myFarmState.decoTransforms,
            myFarmState.pathTiles,
            myFarmState.placedLights
        );
        updatePlacementUI();
        return;
    }

    const snapX = Math.round(rawX * 2) / 2;
    const snapZ = Math.round(rawZ * 2) / 2;
    const currentTr = getTargetTransform(placementTarget);
    const { x: clampedX, z: clampedZ } = clampPositionToYard(
        placementTarget,
        { x: snapX, z: snapZ },
        currentTr.rot
    );

    if (currentTr.pos.x === clampedX && currentTr.pos.z === clampedZ) {
        return;
    }

    setTargetTransform(placementTarget, { x: clampedX, z: clampedZ }, currentTr.rot);

    if (!silent) playClickSound();
    garden.updatePlacementTransforms(
        myFarmState.cabinPos,
        myFarmState.cabinRot,
        myFarmState.gardenPos,
        myFarmState.gardenRot,
        myFarmState.decoTransforms,
        myFarmState.pathTiles,
        myFarmState.placedLights
    );
    updatePlacementUI();
}

function enterPlacementMode(initial = false, targetKind = null, { silentToast = false } = {}) {
    if (isVisitingNeighbor) {
        returnHome();
    }
    closeDrawer();
    isInitialPlacement = initial;
    gamePhase = 'placing';
    placementTarget = targetKind;
    const isTouch = isTouchInputActive();
    isFollowingCursor = !isTouch && Boolean(targetKind) && (targetKind !== 'light' || myFarmState.placedLights.length > 0);

    document.getElementById('action-footer').classList.add('hidden');
    document.getElementById('placement-bar').classList.remove('hidden');
    updatePlacementUI();
    if (!silentToast) {
        showToast(
            placementTarget
                ? (isTouch
                    ? '📍 1손가락 드래그·빈곳 탭으로 이동하고 2손가락으로 시점을 조절하세요!'
                    : '📍 마우스를 움직여 위치를 정하고, 클릭해 고정한 뒤 확정하세요!')
                : (isTouch
                    ? '👆 농막·텃밭·조명 버튼을 누르거나 맵의 소품·타일을 탭해 선택하세요!'
                    : '👆 농막·텃밭·조명 버튼을 누르거나 맵의 소품·타일을 직접 클릭하세요!')
        );
    }
}

function getLightBrightnessPct(lightItem) {
    const val = lightItem && typeof lightItem.brightness === 'number' && Number.isFinite(lightItem.brightness)
        ? lightItem.brightness
        : 1;
    return Math.max(0, Math.min(200, Math.round(val * 100)));
}

function syncLightBrightnessUI() {
    const curLight = getSelectedLight();
    const hasLight = Boolean(curLight) && placementTarget === 'light';
    const pct = hasLight ? getLightBrightnessPct(curLight) : 100;

    const brightBtn = document.getElementById('btn-light-brightness');
    if (brightBtn) {
        brightBtn.disabled = !hasLight;
        brightBtn.classList.toggle('active', hasLight && isLightBrightnessOpen);
        brightBtn.textContent = hasLight ? `🔆 ${pct}%` : '🔆 밝기';
    }

    const panel = document.getElementById('light-brightness-panel');
    if (panel) {
        panel.classList.toggle('hidden', !(hasLight && isLightBrightnessOpen));
    }

    const slider = document.getElementById('input-light-brightness');
    if (slider && hasLight) {
        slider.value = String(pct);
    }

    const valEl = document.getElementById('light-brightness-value');
    if (valEl) {
        valEl.textContent = `${pct}%`;
    }
}

function applySelectedLightBrightness(pct, { save = false } = {}) {
    const lightItem = getSelectedLight();
    if (!lightItem) return;
    const clampedPct = Math.max(0, Math.min(200, Math.round(pct)));
    lightItem.brightness = clampedPct / 100;

    garden.setPlacedLightBrightness(lightItem.id, lightItem.brightness);
    const { currentTimeValue } = env.getTimeState();
    const lf = Math.min(1, Math.max(0, (currentTimeValue - 0.32) / 0.45));
    garden.updateLighting(lf);

    syncLightBrightnessUI();
    if (lf < 0.1 && !showedDaytimeBrightnessHint) {
        showedDaytimeBrightnessHint = true;
        showToast('💡 낮에는 조명이 꺼져 있어요. 상단 🌙 밤으로 전환하면 밝기 변화를 바로 볼 수 있어요!');
    }
    if (save) {
        saveGameData();
    }
}

function confirmPlacement() {
    const check = isPlacementValid();
    if (!check.valid) {
        showToast(check.reason);
        return;
    }

    isFollowingCursor = false;
    isLightBrightnessOpen = false;
    showedDaytimeBrightnessHint = false;
    placementTarget = null;
    playBuildSound();
    garden.setPlacementGuide({ visible: false });
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    document.getElementById('placement-bar').classList.add('hidden');
    document.getElementById('action-footer').classList.remove('hidden');

    if (isInitialPlacement) {
        isInitialPlacement = false;
        setupCompleted = true;
        gamePhase = 'playing';
        showToast(`🏡 [${myFarmState.farmTitle}] 농막 생활이 시작되었습니다!`);
        if (!tutorialCompleted) {
            openTutorialModal();
        }
    } else {
        setupCompleted = true;
        gamePhase = 'playing';
        showToast('✅ 농막과 텃밭 배치가 저장되었습니다!');
    }
    saveGameData();
}

function applySeason(seasonId, { silent = false } = {}) {
    const seasonObj = SEASONS.find((s) => s.id === seasonId) || SEASONS[0];
    myFarmState.season = seasonObj.id;
    env.setSeason(seasonObj.id);
    garden.setSeason(seasonObj.id);

    const btn = document.getElementById('btn-season');
    if (btn) btn.textContent = `${seasonObj.icon} ${seasonObj.name}`;

    if (!silent) {
        const seasonalNames = CROP_TYPES.filter((c) => c.season === seasonObj.id)
            .map((c) => `${c.icon}${c.name}`)
            .join(', ');
        showToast(`${seasonObj.icon} ${seasonObj.name} 계절 적용! 제철(${seasonalNames}) 수익 +50% · 속도 +40%`);
        saveGameData();
    }
}

function openDrawer(tab) {
    playClickSound();
    currentDrawerTab = tab;
    const titleEl = document.getElementById('drawer-title');
    const contentEl = document.getElementById('drawer-content');

    if (tab === 'garden') {
        titleEl.textContent = '🌱 텃밭 세팅 (줄별 작물 · 계절 보너스)';
        renderGardenDrawer(contentEl);
    } else if (tab === 'upgrade') {
        titleEl.textContent = '🔨 농막 확장 & 업그레이드';
        renderUpgradeDrawer(contentEl);
    } else if (tab === 'custom') {
        titleEl.textContent = '🎨 농막 색상·이름·배치';
        renderCustomDrawer(contentEl);
    } else if (tab === 'deco') {
        titleEl.textContent = '⛺ 마당 꾸미기 (인테리어 버프)';
        renderDecoDrawer(contentEl);
    } else if (tab === 'neighbor') {
        titleEl.textContent = '🏘️ 이웃집 농막 & 클라우드';
        renderNeighborDrawer(contentEl);
        if (!liveNeighborsLoaded && !liveNeighborsLoading) {
            refreshLiveNeighbors({ silent: true });
        }
    }

    document.getElementById('drawer-backdrop').classList.remove('hidden');
    document.getElementById('drawer-panel').classList.add('open');
}

function renderGardenDrawer(container) {
    container.replaceChildren();
    if (isVisitingNeighbor) {
        container.appendChild(createEl('div', 'drawer-empty', '내 농막으로 돌아가면 텃밭 작물을 설정할 수 있어요!'));
        return;
    }

    const curSeason = SEASONS.find((s) => s.id === myFarmState.season) || SEASONS[0];

    // 1. 현재 계절 배너 & 전환 / 제철 추천
    const seasonBar = createEl('div', 'garden-season-bar');
    const seasonInfo = createEl('div');
    seasonInfo.appendChild(createEl('h3', 'card-title', `${curSeason.icon} 현재 계절: ${curSeason.name}`));
    seasonInfo.appendChild(
        createEl(
            'p',
            'card-desc',
            `제철 작물 선택 시 수확 수익 +${Math.round((SEASON_VALUE_MULTIPLIER - 1) * 100)}% · 생산 속도 +${Math.round((SEASON_SPEED_MULTIPLIER - 1) * 100)}% 보너스!`
        )
    );
    seasonBar.appendChild(seasonInfo);

    const seasonActions = createEl('div', 'garden-season-actions');
    const nextSeasonBtn = createEl('button', 'game-btn garden-mini-btn secondary', '🔄 계절 변경');
    nextSeasonBtn.type = 'button';
    nextSeasonBtn.addEventListener('click', () => {
        playClickSound();
        const idx = SEASONS.findIndex((s) => s.id === myFarmState.season);
        const next = SEASONS[(idx + 1) % SEASONS.length];
        applySeason(next.id);
        renderGardenDrawer(container);
    });
    const autoSeasonBtn = createEl('button', 'game-btn garden-mini-btn', '✨ 제철 3줄 추천');
    autoSeasonBtn.type = 'button';
    autoSeasonBtn.addEventListener('click', () => {
        playBuildSound();
        const seasonalCrops = CROP_TYPES.filter((c) => c.season === myFarmState.season);
        for (let r = 0; r < 3; r++) {
            const pick = seasonalCrops[r % seasonalCrops.length] || CROP_TYPES[0];
            myFarmState.gardenRows[r] = pick.id;
        }
        garden.setGardenRows(myFarmState.gardenRows, { resetChangedRows: true });
        saveGameData();
        renderGardenDrawer(container);
        showToast(`${curSeason.icon} ${curSeason.name} 제철 작물로 3줄을 세팅했습니다!`);
    });
    seasonActions.appendChild(nextSeasonBtn);
    seasonActions.appendChild(autoSeasonBtn);
    seasonBar.appendChild(seasonActions);
    container.appendChild(seasonBar);

    // 2. 줄 선택 탭 (1번 줄 / 2번 줄 / 3번 줄)
    const rowTabs = createEl('div', 'garden-row-tabs');
    [0, 1, 2].forEach((rIdx) => {
        const crop = CROP_TYPES.find((c) => c.id === myFarmState.gardenRows[rIdx]) || CROP_TYPES[0];
        const isSeasonal = crop.season === myFarmState.season;
        const btn = createEl('button', `garden-row-btn${selectedGardenRow === rIdx ? ' active' : ''}`);
        btn.type = 'button';
        btn.appendChild(createEl('span', '', `${rIdx + 1}번 줄`));
        btn.appendChild(createEl('span', '', `${crop.icon} ${crop.name}${isSeasonal ? ' ✨' : ''}`));
        btn.addEventListener('click', () => {
            playClickSound();
            selectedGardenRow = rIdx;
            renderGardenDrawer(container);
        });
        rowTabs.appendChild(btn);
    });
    container.appendChild(rowTabs);

    // 3. 10종 작물 선택 그리드 (제철 작물 우선 정렬)
    const grid = createEl('div', 'crop-grid');
    const sortedCrops = [...CROP_TYPES].sort((a, b) => {
        const aS = a.season === myFarmState.season ? 0 : 1;
        const bS = b.season === myFarmState.season ? 0 : 1;
        return aS - bS;
    });

    sortedCrops.forEach((crop) => {
        const isSelected = myFarmState.gardenRows[selectedGardenRow] === crop.id;
        const isSeasonal = crop.season === myFarmState.season;
        const cropSeason = SEASONS.find((s) => s.id === crop.season) || SEASONS[0];

        const effectiveVal = Math.round(crop.value * (isSeasonal ? SEASON_VALUE_MULTIPLIER : 1));
        const effectiveTime = Math.round(crop.growTime / (isSeasonal ? SEASON_SPEED_MULTIPLIER : 1));

        const card = createEl(
            'button',
            `crop-card${isSeasonal ? ' seasonal' : ''}${isSelected ? ' selected' : ''}`
        );
        card.type = 'button';

        const top = createEl('div', 'crop-card-top');
        top.appendChild(createEl('span', 'crop-card-name', `${crop.icon} ${crop.name}`));
        top.appendChild(
            createEl(
                'span',
                `season-pill${isSeasonal ? ' bonus' : ''}`,
                isSeasonal ? `✨ ${cropSeason.name} 제철` : `${cropSeason.icon} ${cropSeason.name}`
            )
        );
        card.appendChild(top);

        card.appendChild(
            createEl(
                'span',
                'crop-card-meta',
                `수확 ${effectiveVal}원 · ${effectiveTime}초${isSeasonal ? ' (+50%·+40%)' : ''}`
            )
        );

        card.addEventListener('click', () => {
            playClickSound();
            myFarmState.gardenRows[selectedGardenRow] = crop.id;
            garden.setGardenRows(myFarmState.gardenRows, { resetChangedRows: true });
            saveGameData();
            renderGardenDrawer(container);
            showToast(`🌱 ${selectedGardenRow + 1}번 줄을 [${crop.icon} ${crop.name}]으로 심었습니다!`);
        });

        grid.appendChild(card);
    });
    container.appendChild(grid);
}

function renderCustomDrawer(container) {
    container.replaceChildren();
    if (isVisitingNeighbor) {
        container.appendChild(createEl('div', 'drawer-empty', '내 농막으로 돌아가면 색상과 배치를 변경할 수 있어요!'));
        return;
    }

    // 1. 이름 변경 카드
    const nameCard = createEl('div', 'drawer-card');
    const nameBody = createEl('div');
    nameBody.style.width = '100%';
    nameBody.appendChild(createEl('h3', 'card-title', '🏷️ 농막 이름 변경'));
    const row = createEl('div', 'name-input-row');
    row.style.marginTop = '8px';
    const input = createEl('input', 'text-input');
    input.type = 'text';
    input.maxLength = 20;
    input.value = myFarmState.farmTitle;
    input.addEventListener('input', () => {
        const val = input.value.trim();
        if (val) {
            myFarmState.farmTitle = val;
            updateHUD();
            saveGameData();
        }
    });
    const randBtn = createEl('button', 'game-btn random-btn', '🎲 랜덤');
    randBtn.type = 'button';
    randBtn.addEventListener('click', () => {
        playClickSound();
        const title = generateRandomFarmTitle();
        input.value = title;
        myFarmState.farmTitle = title;
        updateHUD();
        saveGameData();
    });
    row.appendChild(input);
    row.appendChild(randBtn);
    nameBody.appendChild(row);
    nameCard.appendChild(nameBody);
    container.appendChild(nameCard);

    // 2. 외벽 색상 커스텀 카드
    const bodyCard = createEl('div', 'drawer-card');
    const bodyWrap = createEl('div');
    bodyWrap.style.width = '100%';
    bodyWrap.appendChild(createEl('h3', 'card-title', '🎨 농막 외벽 색깔'));
    const bodyRow = createEl('div', 'swatch-row');
    bodyRow.style.marginTop = '8px';
    bodyWrap.appendChild(bodyRow);
    bodyCard.appendChild(bodyWrap);
    container.appendChild(bodyCard);

    // 3. 지붕 색상 커스텀 카드
    const roofCard = createEl('div', 'drawer-card');
    const roofWrap = createEl('div');
    roofWrap.style.width = '100%';
    roofWrap.appendChild(createEl('h3', 'card-title', '🏠 지붕·어닝 색깔'));
    const roofRow = createEl('div', 'swatch-row');
    roofRow.style.marginTop = '8px';
    roofWrap.appendChild(roofRow);
    roofCard.appendChild(roofWrap);
    container.appendChild(roofCard);

    const refreshDrawerSwatches = () => {
        renderColorSwatches(bodyRow, BODY_COLOR_PRESETS, myFarmState.colors.bodyColor, (hex) => {
            playClickSound();
            applyCabinColorChange('bodyColor', hex);
            refreshDrawerSwatches();
        });
        renderColorSwatches(roofRow, ROOF_COLOR_PRESETS, myFarmState.colors.roofColor, (hex) => {
            playClickSound();
            applyCabinColorChange('roofColor', hex);
            refreshDrawerSwatches();
        });
    };
    refreshDrawerSwatches();

    // 4. 위치 재배치 버튼 (초기 배치 중이 아닐 때만 표시)
    if (gamePhase !== 'placing') {
        const moveBtn = createEl('button', 'game-btn full-return-btn', '📍 농막·텃밭 위치 다시 배치하기');
        moveBtn.type = 'button';
        moveBtn.addEventListener('click', () => enterPlacementMode(false));
        container.appendChild(moveBtn);

        // 5. 저장 데이터 초기화 버튼 (2단계 클릭 안전 확인)
        container.appendChild(createSaveResetButton());
    }
}

function createSaveResetButton() {
    let resetArmed = false;
    let resetTimer = null;
    const resetBtn = createEl('button', 'game-btn full-return-btn bg-rose', '🗑️ 저장 데이터 초기화 (새로 시작)');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', async () => {
        playClickSound();
        if (!resetArmed) {
            resetArmed = true;
            resetBtn.textContent = '⚠️ 정말 초기화할까요? (다시 클릭)';
            resetTimer = setTimeout(() => {
                resetArmed = false;
                resetBtn.textContent = '🗑️ 저장 데이터 초기화 (새로 시작)';
            }, 3500);
            return;
        }
        if (resetTimer) clearTimeout(resetTimer);
        resetBtn.disabled = true;
        resetBtn.textContent = '⏳ 초기화 중...';
        isResettingSave = true;
        window.removeEventListener('beforeunload', saveGameData);
        try {
            localStorage.removeItem(SAVE_STORAGE_KEY);
        } catch {
            // 무시
        }
        const user = getFirebaseUser();
        if (user) {
            await Promise.race([
                deleteFarmFromCloud(user.uid).catch(() => {}),
                new Promise((resolve) => setTimeout(resolve, 1500))
            ]);
        }
        window.location.reload();
    });
    return resetBtn;
}

function closeDrawer() {
    currentDrawerTab = null;
    document.getElementById('drawer-backdrop').classList.add('hidden');
    document.getElementById('drawer-panel').classList.remove('open');
}

function renderUpgradeDrawer(container) {
    container.replaceChildren();
    if (isVisitingNeighbor) {
        container.appendChild(createEl('div', 'drawer-empty', '내 농막으로 돌아가면 업그레이드할 수 있어요!'));
        return;
    }

    // 1. 마당 필드 확장 카드 (가로·세로 +1줄씩, 면적 비례 + 누적 단가 상승)
    const curLv = clampFieldLevel(myFarmState.fieldLevel);
    const curMetrics = getFieldMetrics(curLv);
    const expandInfo = getFieldExpansionCostInfo(curLv);

    const fieldCard = createEl('div', 'drawer-card active-emerald');
    const fieldLeft = createEl('div');
    const fTitleRow = createEl('div', 'card-title-row');
    fTitleRow.appendChild(createEl('span', 'card-badge-indigo', `부지 Lv.${curLv}/${MAX_FIELD_LEVEL}`));
    fTitleRow.appendChild(createEl('h3', 'card-title', '🌾 농막 필드 확장 (가로·세로 +1줄)'));
    fieldLeft.appendChild(fTitleRow);

    if (expandInfo) {
        fieldLeft.appendChild(
            createEl(
                'p',
                'card-desc',
                `현재 ${curMetrics.cols}×${curMetrics.cols}칸 (${curMetrics.area}㎡) → ${expandInfo.next.cols}×${expandInfo.next.cols}칸 (${expandInfo.next.area}㎡)`
            )
        );
        fieldLeft.appendChild(
            createEl(
                'p',
                'card-desc',
                `확장 면적 +${expandInfo.addedArea}㎡ × ㎡당 ${expandInfo.pricePerSqm.toLocaleString()}원`
            )
        );
        fieldLeft.appendChild(
            createEl(
                'p',
                'card-bonus',
                `배치 공간 +${expandInfo.addedArea}㎡ · 초당 수익 +${expandInfo.bonusIncome}원`
            )
        );
    } else {
        fieldLeft.appendChild(
            createEl(
                'p',
                'card-desc',
                `최대 크기 ${curMetrics.cols}×${curMetrics.cols}칸 (${curMetrics.area}㎡) 확장 완료!`
            )
        );
        fieldLeft.appendChild(
            createEl('p', 'card-bonus', `누적 마당 활용 보너스: 초당 +${curLv * FIELD_INCOME_PER_LEVEL}원`)
        );
    }
    fieldCard.appendChild(fieldLeft);

    if (expandInfo) {
        const canExpand = myFarmState.gold >= expandInfo.cost;
        const expBtn = createEl(
            'button',
            `game-btn card-action-btn ${canExpand ? 'bg-emerald' : 'bg-muted'}`,
            `🪙 ${expandInfo.cost.toLocaleString()}`
        );
        expBtn.type = 'button';
        expBtn.addEventListener('click', buyFieldExpansion);
        fieldCard.appendChild(expBtn);
    } else {
        fieldCard.appendChild(createEl('span', 'card-action-btn bg-emerald', '최대 확장'));
    }
    container.appendChild(fieldCard);

    // 2. 농막 건물 진화 카드
    const unlockedTier = Math.max(myFarmState.tier || 1, myFarmState.maxTier || 1);
    FARM_TIERS.forEach((t) => {
        const isCurrent = myFarmState.tier === t.tier;
        const isUnlocked = unlockedTier >= t.tier;
        const canAfford = myFarmState.gold >= t.cost;

        const card = createEl('div', `drawer-card${isCurrent ? ' active-emerald' : ''}`);
        const left = createEl('div');

        const titleRow = createEl('div', 'card-title-row');
        titleRow.appendChild(createEl('span', 'card-badge-amber', t.badge));
        titleRow.appendChild(createEl('h3', 'card-title', t.name));

        left.appendChild(titleRow);
        left.appendChild(createEl('p', 'card-desc', t.desc));
        left.appendChild(createEl('p', 'card-bonus', `기본 초당 수익: +${t.baseIncome}원`));

        card.appendChild(left);

        if (isCurrent) {
            card.appendChild(createEl('span', 'card-action-btn bg-emerald', '적용 중'));
        } else if (isUnlocked) {
            const btn = createEl('button', 'game-btn card-action-btn bg-slate', '외형 변경');
            btn.type = 'button';
            btn.addEventListener('click', () => selectTier(t.tier));
            card.appendChild(btn);
        } else {
            const btn = createEl('button', `game-btn card-action-btn ${canAfford ? 'bg-amber' : 'bg-muted'}`, `🪙 ${t.cost.toLocaleString()}`);
            btn.type = 'button';
            btn.addEventListener('click', () => buyTier(t.tier));
            card.appendChild(btn);
        }

        container.appendChild(card);
    });
}

function buyFieldExpansion() {
    const info = getFieldExpansionCostInfo(myFarmState.fieldLevel);
    if (!info) {
        showToast('이미 최대 면적까지 확장했어요!');
        return;
    }
    if (myFarmState.gold < info.cost) {
        showToast(`골드가 부족해요! (필요: ${info.cost.toLocaleString()}원)`);
        return;
    }
    myFarmState.gold -= info.cost;
    myFarmState.fieldLevel = clampFieldLevel(myFarmState.fieldLevel) + 1;
    env.setFieldLevel(myFarmState.fieldLevel);
    updateCameraLimits();
    playBuildSound();
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    updateHUD();
    saveGameData();
    openDrawer('upgrade');
    showToast(`🌾 마당을 ${info.next.cols}×${info.next.cols}칸 (${info.next.area}㎡)로 확장했어요! (+${info.addedArea}㎡)`);
}

function buyTier(tierNum) {
    const target = FARM_TIERS.find((t) => t.tier === tierNum);
    if (!target) return;
    if (myFarmState.gold < target.cost) {
        showToast(`골드가 부족해요! (필요: ${target.cost.toLocaleString()}원)`);
        return;
    }
    myFarmState.gold -= target.cost;
    myFarmState.tier = tierNum;
    myFarmState.maxTier = Math.max(myFarmState.maxTier || 1, tierNum);
    myFarmState.cabinPos = clampPositionToYard('cabin', myFarmState.cabinPos, myFarmState.cabinRot);
    playBuildSound();
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    updateHUD();
    saveGameData();
    openDrawer('upgrade');
    showToast(`🎉 [${target.name}]으로 멋지게 업그레이드했어요!`);
}

function selectTier(tierNum) {
    const unlockedTier = Math.max(myFarmState.tier || 1, myFarmState.maxTier || 1);
    if (tierNum > unlockedTier) return;
    myFarmState.tier = tierNum;
    myFarmState.cabinPos = clampPositionToYard('cabin', myFarmState.cabinPos, myFarmState.cabinRot);
    playClickSound();
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    updateHUD();
    saveGameData();
    openDrawer('upgrade');
}

function renderDecoDrawer(container) {
    container.replaceChildren();
    if (isVisitingNeighbor) {
        container.appendChild(createEl('div', 'drawer-empty', '내 농막으로 돌아가면 마당을 꾸밀 수 있어요!'));
        return;
    }

    // 상단 탭 바: 마당 소품 / 조명
    const tabBar = createEl('div', 'drawer-tabs');
    const propsTabBtn = createEl('button', `drawer-tab-btn${decoDrawerTab === 'props' ? ' active' : ''}`, '⛺ 마당 소품');
    propsTabBtn.type = 'button';
    propsTabBtn.addEventListener('click', () => {
        playClickSound();
        decoDrawerTab = 'props';
        renderDecoDrawer(container);
    });
    const lightsTabBtn = createEl('button', `drawer-tab-btn${decoDrawerTab === 'lights' ? ' active-light' : ''}`, '💡 조명');
    lightsTabBtn.type = 'button';
    lightsTabBtn.addEventListener('click', () => {
        playClickSound();
        decoDrawerTab = 'lights';
        renderDecoDrawer(container);
    });
    tabBar.appendChild(propsTabBtn);
    tabBar.appendChild(lightsTabBtn);
    container.appendChild(tabBar);

    if (decoDrawerTab === 'props') {
        // 바닥 타일(디딤돌) 전용 카드
        const tileCount = myFarmState.pathTiles.length;
        const maxTiles = getMaxPathTiles();
        const atMaxTiles = tileCount >= maxTiles;
        const canBuyTile = myFarmState.gold >= PATH_TILE_COST;
        const tileCard = createEl('div', 'drawer-card active-rose');
        const tileLeft = createEl('div', 'deco-left');
        tileLeft.appendChild(createEl('span', 'deco-icon', '🪨'));
        const tileInfo = createEl('div');
        tileInfo.appendChild(createEl('h3', 'card-title', `디딤돌 바닥 타일 (${tileCount}/${maxTiles})`));
        tileInfo.appendChild(createEl('p', 'card-desc', '대문에서 농막 문 앞까지 나만의 디딤돌 길을 자유롭게 놓아보세요!'));
        tileInfo.appendChild(createEl('span', 'card-buff-tag', '추가 타일당 초당 수익 +1원'));
        tileLeft.appendChild(tileInfo);
        tileCard.appendChild(tileLeft);

        const tileActions = createEl('div', 'card-actions-row');
        const tileMoveBtn = createEl('button', 'game-btn card-action-btn bg-slate', '📍 이동');
        tileMoveBtn.type = 'button';
        tileMoveBtn.addEventListener('click', () => enterPlacementMode(false, 'tile'));
        const tileBuyBtn = createEl(
            'button',
            `game-btn card-action-btn ${atMaxTiles ? 'bg-muted' : (canBuyTile ? 'bg-rose' : 'bg-muted')}`,
            atMaxTiles ? '최대 보유' : `🪙 ${PATH_TILE_COST}`
        );
        tileBuyBtn.type = 'button';
        tileBuyBtn.disabled = atMaxTiles;
        tileBuyBtn.addEventListener('click', () => buyPathTile({ enterPlacement: true }));
        tileActions.appendChild(tileMoveBtn);
        tileActions.appendChild(tileBuyBtn);
        tileCard.appendChild(tileActions);
        container.appendChild(tileCard);
    }

    DECO_ITEMS.filter((item) => item.category === decoDrawerTab).forEach((item) => {
        const owned = Boolean(myFarmState.decorations[item.id]);
        const currencyIcon = item.currency === 'gold' ? '🪙' : '❤️';
        const balance = item.currency === 'gold' ? myFarmState.gold : myFarmState.hearts;
        const canAfford = balance >= item.cost;

        const card = createEl('div', `drawer-card${owned ? ' active-rose' : ''}`);
        const left = createEl('div', 'deco-left');
        left.appendChild(createEl('span', 'deco-icon', item.icon));

        const info = createEl('div');
        info.appendChild(createEl('h3', 'card-title', item.name));
        info.appendChild(createEl('p', 'card-desc', item.desc));
        info.appendChild(createEl('span', 'card-buff-tag', item.buff));
        left.appendChild(info);
        card.appendChild(left);

        if (owned) {
            if (MOVABLE_DECO_META[item.id]) {
                const actions = createEl('div', 'card-actions-row');
                const moveBtn = createEl('button', 'game-btn card-action-btn bg-slate', '📍 이동');
                moveBtn.type = 'button';
                moveBtn.addEventListener('click', () => enterPlacementMode(false, item.id));
                const doneBtn = createEl('button', 'game-btn card-action-btn bg-emerald', '배치됨 ✓');
                doneBtn.type = 'button';
                doneBtn.addEventListener('click', () => toggleDeco(item.id));
                actions.appendChild(moveBtn);
                actions.appendChild(doneBtn);
                card.appendChild(actions);
            } else {
                const btn = createEl('button', 'game-btn card-action-btn bg-emerald', '배치됨 ✓');
                btn.type = 'button';
                btn.addEventListener('click', () => toggleDeco(item.id));
                card.appendChild(btn);
            }
        } else {
            const btn = createEl('button', `game-btn card-action-btn ${canAfford ? 'bg-rose' : 'bg-muted'}`, `${currencyIcon} ${item.cost}`);
            btn.type = 'button';
            btn.addEventListener('click', () => buyDeco(item.id));
            card.appendChild(btn);
        }

        container.appendChild(card);
    });

    if (decoDrawerTab === 'lights') {
        Object.entries(PLACED_LIGHT_META).forEach(([type, meta]) => {
            const count = myFarmState.placedLights.filter((l) => l.type === type).length;
            const atMax = count >= meta.maxCount;
            const canBuy = myFarmState.gold >= meta.cost;

            const card = createEl('div', `drawer-card${count > 0 ? ' active-rose' : ''}`);
            const left = createEl('div', 'deco-left');
            left.appendChild(createEl('span', 'deco-icon', meta.icon));

            const info = createEl('div');
            info.appendChild(createEl('h3', 'card-title', `${meta.name} (${count}/${meta.maxCount})`));
            info.appendChild(createEl('p', 'card-desc', meta.desc));
            info.appendChild(createEl('span', 'card-buff-tag', meta.buff));
            left.appendChild(info);
            card.appendChild(left);

            const actions = createEl('div', 'card-actions-row');
            if (count > 0) {
                const moveBtn = createEl('button', 'game-btn card-action-btn bg-slate', '📍 이동');
                moveBtn.type = 'button';
                moveBtn.addEventListener('click', () => {
                    const idx = myFarmState.placedLights.findIndex((l) => l.type === type);
                    if (idx >= 0) selectedLightIndex = idx;
                    enterPlacementMode(false, 'light');
                });
                actions.appendChild(moveBtn);
            }
            const buyBtn = createEl(
                'button',
                `game-btn card-action-btn ${atMax ? 'bg-muted' : (canBuy ? 'bg-rose' : 'bg-muted')}`,
                atMax ? '최대 보유' : `🪙 ${meta.cost.toLocaleString()}`
            );
            buyBtn.type = 'button';
            buyBtn.disabled = atMax;
            buyBtn.addEventListener('click', () => buyPlacedLight(type, { enterPlacement: true }));
            actions.appendChild(buyBtn);

            card.appendChild(actions);
            container.appendChild(card);
        });
    }
}

function buyDeco(id) {
    const item = DECO_ITEMS.find((d) => d.id === id);
    if (!item) return;

    if (item.currency === 'gold') {
        if (myFarmState.gold < item.cost) {
            showToast(`골드가 부족해요! (필요: ${item.cost}원)`);
            return;
        }
        myFarmState.gold -= item.cost;
    } else {
        if (myFarmState.hearts < item.cost) {
            showToast('인심 포인트(❤️)가 부족해요! 이웃집 품앗이로 얻어보세요.');
            return;
        }
        myFarmState.hearts -= item.cost;
    }

    if (MOVABLE_DECO_META[id]) {
        findFreePositionForDeco(id);
    }
    myFarmState.decorations[id] = true;
    playBuildSound();
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    updateHUD();
    saveGameData();
    openDrawer('deco');
    if (id === 'catBowl') {
        showToast('🥣 고양이 밥그릇을 놓았어요! 잠시 후 울타리 밖에서 고양이가 걸어와 마당을 자유롭게 누빌 거예요 🐱');
        return;
    }
    showToast(
        MOVABLE_DECO_META[id]
            ? `✨ [${item.name}]을 마당에 배치했습니다! ('📍 이동'으로 위치를 옮길 수 있어요)`
            : `✨ [${item.name}]을 마당에 배치했습니다!`
    );
}

function toggleDeco(id) {
    myFarmState.decorations[id] = !myFarmState.decorations[id];
    playClickSound();
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    updateHUD();
    saveGameData();
    openDrawer('deco');
    if (id === 'catBowl') {
        showToast(
            myFarmState.decorations.catBowl
                ? '🐱 고양이 밥그릇을 꺼내놓자 울타리 밖에서 고양이가 걸어옵니다!'
                : '🥣 밥그릇을 치우자 고양이가 대문 밖으로 돌아갑니다.'
        );
    }
}

function renderNeighborCard(nb, isCurrentUser = false) {
    const isHere = isVisitingNeighbor && currentNeighbor && currentNeighbor.id === nb.id;
    const tierInfo = FARM_TIERS.find((t) => t.tier === nb.tier) || FARM_TIERS[0];

    const card = createEl('div', `drawer-card${isHere ? ' active-indigo' : ''}`);
    const left = createEl('div');

    const titleRow = createEl('div', 'card-title-row');
    titleRow.appendChild(createEl('span', 'card-badge-indigo', tierInfo.badge));
    titleRow.appendChild(createEl('h3', 'card-title', nb.farmTitle));
    if (isCurrentUser) {
        titleRow.appendChild(createEl('span', 'card-badge-amber', '내 농막'));
    }

    left.appendChild(titleRow);
    left.appendChild(createEl('p', 'card-desc', `주인: ${nb.ownerName} · ❤️ ${nb.likes}`));
    if (nb.guestbook) {
        left.appendChild(createEl('p', 'guestbook-quote', `"${nb.guestbook}"`));
    }
    card.appendChild(left);

    const btn = createEl('button', 'game-btn card-action-btn bg-indigo', isHere ? '구경 중' : '놀러가기');
    btn.type = 'button';
    btn.addEventListener('click', () => visitNeighbor(nb.id));
    card.appendChild(btn);
    return card;
}

function renderNeighborDrawer(container) {
    container.replaceChildren();
    container.appendChild(createSaveResetButton());
    container.appendChild(
        createEl(
            'p',
            'drawer-notice',
            '☁️ Firebase가 연결되었습니다! 게스트로 자동 클라우드 저장을 이용하거나 Google 로그인으로 기기 간 동기화·실시간 이웃 농막 공유를 즐겨보세요.'
        )
    );

    // 1. Firebase 계정 & 클라우드 세이브 패널
    const user = getFirebaseUser() || firebaseUser;
    const isGoogle = Boolean(user && !user.isAnonymous);
    const cloudPanel = createEl('div', 'cloud-panel');
    const cloudHeader = createEl('div', 'cloud-header-row');
    cloudHeader.appendChild(createEl('h3', 'card-title', '☁️ 클라우드 계정 & 동기화'));

    let badgeLabel = '⏳ 연결 중...';
    let badgeClass = 'cloud-badge';
    if (user) {
        if (isGoogle) {
            const labelName = user.displayName || user.email || 'Google 계정';
            badgeLabel = `🔵 ${labelName}`;
            badgeClass = 'cloud-badge google';
        } else {
            badgeLabel = `👤 게스트 (${user.uid.slice(0, 6)})`;
            badgeClass = 'cloud-badge guest';
        }
    } else if (firebaseAuthError) {
        badgeLabel = '⚠️ 오프라인';
    }
    cloudHeader.appendChild(createEl('span', badgeClass, badgeLabel));
    cloudPanel.appendChild(cloudHeader);

    const syncNoteText = lastCloudSavedAt
        ? `최근 클라우드 저장: ${new Date(lastCloudSavedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
        : (isGoogle
            ? 'Google 계정에 내 농막이 안전하게 연동됩니다. (플레이 중 자동 백업)'
            : '게스트 상태에서도 자동 저장되며, Google 로그인 시 다른 기기에서도 이어서 할 수 있어요.');
    cloudPanel.appendChild(createEl('p', 'card-desc', syncNoteText));

    const cloudBtns = createEl('div', 'cloud-btn-row');
    if (!isGoogle) {
        const googleBtn = createEl('button', 'game-btn card-action-btn bg-blue', '🔐 Google 연동·로그인');
        googleBtn.type = 'button';
        googleBtn.addEventListener('click', handleGoogleSignInClick);
        cloudBtns.appendChild(googleBtn);
    }

    const cloudSaveBtn = createEl('button', 'game-btn card-action-btn bg-indigo', '☁️ 클라우드 저장');
    cloudSaveBtn.type = 'button';
    cloudSaveBtn.addEventListener('click', () => {
        playClickSound();
        syncFarmToCloud({ silent: false, force: true });
    });
    cloudBtns.appendChild(cloudSaveBtn);

    const cloudLoadBtn = createEl('button', 'game-btn card-action-btn bg-slate', '📥 클라우드 불러오기');
    cloudLoadBtn.type = 'button';
    cloudLoadBtn.addEventListener('click', () => {
        playClickSound();
        restoreFarmFromCloud({ silentIfEmpty: false, openNeighborDrawer: true });
    });
    cloudBtns.appendChild(cloudLoadBtn);

    if (isGoogle) {
        const signOutBtn = createEl('button', 'game-btn card-action-btn bg-muted', '👤 게스트 전환');
        signOutBtn.type = 'button';
        signOutBtn.addEventListener('click', handleGoogleSignOutClick);
        cloudBtns.appendChild(signOutBtn);
    }

    cloudPanel.appendChild(cloudBtns);
    container.appendChild(cloudPanel);

    // 2. 내 농막 실시간 이웃 공개 패널
    const sharePanel = createEl('div', 'cloud-panel emerald');
    sharePanel.appendChild(createEl('h3', 'card-title', '🏡 내 농막 이웃에 공개하기'));
    sharePanel.appendChild(
        createEl('p', 'card-desc', '내 농막 배치·계절·주인 이름·방명록을 실시간 이웃 목록에 공유하고 품앗이(❤️)를 받아보세요.')
    );

    const ownerInput = document.createElement('input');
    ownerInput.type = 'text';
    ownerInput.maxLength = 20;
    ownerInput.className = 'guestbook-input';
    ownerInput.placeholder = '주인 이름 (닉네임, 최대 20자 · 미입력 시 Google 이름/익명 농부)';
    ownerInput.value =
        myFarmState.ownerName && myFarmState.ownerName !== '나'
            ? myFarmState.ownerName
            : (user && user.displayName ? user.displayName.slice(0, 20) : '');
    ownerInput.addEventListener('input', (e) => {
        const val = e.target.value.trim().slice(0, 20);
        myFarmState.ownerName = val || '나';
        saveGameData();
    });
    sharePanel.appendChild(ownerInput);

    const gbInput = document.createElement('input');
    gbInput.type = 'text';
    gbInput.maxLength = 100;
    gbInput.className = 'guestbook-input';
    gbInput.placeholder = '이웃에게 남길 한마디 방명록 (선택, 최대 100자)';
    gbInput.value = neighborGuestbookText;
    gbInput.addEventListener('input', (e) => {
        neighborGuestbookText = e.target.value;
    });
    sharePanel.appendChild(gbInput);

    const isPublishedMine = Boolean(user && liveNeighbors.some((n) => n.uid === user.uid));
    const shareBtns = createEl('div', 'cloud-btn-row');
    const publishBtn = createEl(
        'button',
        'game-btn card-action-btn bg-emerald',
        isPublishedMine ? '🔄 공개 농막 업데이트' : '✨ 내 농막 공개하기'
    );
    publishBtn.type = 'button';
    publishBtn.addEventListener('click', handlePublishNeighbor);
    shareBtns.appendChild(publishBtn);

    if (isPublishedMine) {
        const unpubBtn = createEl('button', 'game-btn card-action-btn bg-rose', '🙈 공개 내리기');
        unpubBtn.type = 'button';
        unpubBtn.addEventListener('click', handleUnpublishNeighbor);
        shareBtns.appendChild(unpubBtn);
    }
    sharePanel.appendChild(shareBtns);
    container.appendChild(sharePanel);

    // 3. 내 농막 로컬 데이터 JSON 백업 · 불러오기 카드
    const jsonCard = createEl('div', 'drawer-card');
    const jsonLeft = createEl('div');
    jsonLeft.appendChild(createEl('h3', 'card-title', '📦 내 농막 로컬 백업 (JSON)'));
    jsonLeft.appendChild(
        createEl('p', 'card-desc', '현재 내 농막 상태·배치·골드를 .json 파일로 저장하거나 백업 파일을 불러옵니다.')
    );
    jsonCard.appendChild(jsonLeft);

    const jsonActions = createEl('div', 'card-actions-row');
    const exportBtn = createEl('button', 'game-btn card-action-btn bg-emerald', '💾 JSON 저장');
    exportBtn.type = 'button';
    exportBtn.addEventListener('click', exportFarmJson);

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.className = 'hidden';
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) importFarmJsonFile(file);
        fileInput.value = '';
    });

    const importBtn = createEl('button', 'game-btn card-action-btn bg-slate', '📂 불러오기');
    importBtn.type = 'button';
    importBtn.addEventListener('click', () => {
        playClickSound();
        fileInput.click();
    });

    jsonActions.appendChild(exportBtn);
    jsonActions.appendChild(importBtn);
    jsonActions.appendChild(fileInput);
    jsonCard.appendChild(jsonActions);
    container.appendChild(jsonCard);

    // 4. 실시간 Firestore 이웃 농막 섹션
    const liveSectionRow = createEl('div', 'drawer-section-title');
    liveSectionRow.appendChild(createEl('span', '', `🌐 실시간 이웃 농막 (${liveNeighbors.length}곳)`));
    const refreshBtn = createEl('button', 'game-btn garden-mini-btn secondary', liveNeighborsLoading ? '불러오는 중...' : '🔄 새로고침');
    refreshBtn.type = 'button';
    refreshBtn.disabled = liveNeighborsLoading;
    refreshBtn.addEventListener('click', () => {
        playClickSound();
        refreshLiveNeighbors({ silent: false });
    });
    liveSectionRow.appendChild(refreshBtn);
    container.appendChild(liveSectionRow);

    if (liveNeighborsLoading && liveNeighbors.length === 0) {
        container.appendChild(createEl('p', 'card-desc', '⏳ 실시간 이웃 농막을 불러오는 중입니다...'));
    } else if (liveNeighbors.length === 0) {
        container.appendChild(createEl('p', 'card-desc', '아직 공개된 실시간 이웃 농막이 없어요. 위에서 첫 번째 이웃이 되어보세요!'));
    } else {
        liveNeighbors.forEach((nb) => {
            const isMine = Boolean(user && nb.uid === user.uid);
            container.appendChild(renderNeighborCard(nb, isMine));
        });
    }

    // 5. 기본 추천 이웃 농막 섹션
    const defaultSectionRow = createEl('div', 'drawer-section-title');
    defaultSectionRow.appendChild(createEl('span', '', `🏡 추천 이웃 농막 (${NEIGHBOR_SNAPSHOTS.length}곳)`));
    container.appendChild(defaultSectionRow);

    NEIGHBOR_SNAPSHOTS.forEach((nb) => {
        container.appendChild(renderNeighborCard(nb, false));
    });

    if (isVisitingNeighbor) {
        const retBtn = createEl('button', 'game-btn full-return-btn', '🏠 내 농막으로 돌아가기');
        retBtn.type = 'button';
        retBtn.addEventListener('click', () => {
            returnHome();
            closeDrawer();
        });
        container.appendChild(retBtn);
    }
}

function visitNeighbor(id) {
    const nb = liveNeighbors.find((n) => n.id === id) || NEIGHBOR_SNAPSHOTS.find((n) => n.id === id);
    if (!nb) return;
    isVisitingNeighbor = true;
    currentNeighbor = nb;
    activeViewState = nb;
    const visitSeason = nb.season || myFarmState.season;
    env.setSeason(visitSeason);
    garden.setSeason(visitSeason);
    env.setFieldLevel(nb.fieldLevel || 0);
    updateCameraLimits();
    playBuildSound();
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    updateHUD();
    closeDrawer();
    showToast(`🚗 ${nb.ownerName}님의 [${nb.farmTitle}]에 놀러왔어요! 360도 돌려 구경해 보세요.`);
}

function returnHome() {
    isVisitingNeighbor = false;
    currentNeighbor = null;
    activeViewState = myFarmState;
    env.setSeason(myFarmState.season);
    garden.setSeason(myFarmState.season);
    env.setFieldLevel(myFarmState.fieldLevel || 0);
    updateCameraLimits();
    playClickSound();
    garden.rebuildFarmVisuals(activeViewState, env.getTimeState().currentTimeValue);
    updateHUD();
    showToast('🏠 내 농막으로 돌아왔습니다!');
}

function helpNeighborWater() {
    if (!isVisitingNeighbor) return;
    myFarmState.hearts += 10;
    if (currentNeighbor) {
        currentNeighbor.likes += 1;
        if (currentNeighbor.isLive && currentNeighbor.uid && !likedNeighborUids.has(currentNeighbor.uid)) {
            likedNeighborUids.add(currentNeighbor.uid);
            incrementNeighborLikes(currentNeighbor.uid).catch(() => {});
        }
    }
    playHarvestSound();
    garden.spawnWaterSplashEffect();
    spawnFloatingText('💧 품앗이 완료! +10❤️', window.innerWidth / 2, window.innerHeight * 0.42, '#fb7185');
    updateHUD();
    saveGameData();
}

function showToast(msg) {
    const container = document.getElementById('toast-container');
    const el = createEl('div', 'toast-msg', msg);
    container.replaceChildren(el);
    setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
    }, 2700);
}

function spawnFloatingText(text, x, y, color = '#fde047') {
    const el = createEl('div', 'floating-text font-game', text);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    document.body.appendChild(el);
    setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
    }, 1150);
}

function setupUIEvents() {
    document.getElementById('btn-season').addEventListener('click', () => {
        playClickSound();
        if (isVisitingNeighbor) {
            showToast('내 농막으로 돌아가면 계절을 바꿀 수 있어요 🏠');
            return;
        }
        const idx = SEASONS.findIndex((s) => s.id === myFarmState.season);
        const next = SEASONS[(idx + 1) % SEASONS.length];
        applySeason(next.id);
    });
    document.getElementById('btn-time-day').addEventListener('click', () => handleSetTimeMode('day'));
    document.getElementById('btn-time-sunset').addEventListener('click', () => handleSetTimeMode('sunset'));
    document.getElementById('btn-time-night').addEventListener('click', () => handleSetTimeMode('night'));
    document.getElementById('btn-time-auto').addEventListener('click', handleToggleAutoCycle);
    document.getElementById('btn-clock').addEventListener('click', () => setClockMode(true));
    document.getElementById('btn-reset-view').addEventListener('click', () => resetCameraView());
    document.getElementById('btn-exit-clock').addEventListener('click', () => setClockMode(false));
    document.getElementById('btn-clock-format').addEventListener('click', () => {
        playClickSound();
        clockUse24Hour = !clockUse24Hour;
        document.getElementById('btn-clock-format').textContent = clockUse24Hour ? '🕒 12시간제' : '🕒 24시간제';
        updateClockDisplay(env.getTimeState().currentTimeValue);
    });
    document.getElementById('btn-clock-wakelock').addEventListener('click', async () => {
        playClickSound();
        if (!('wakeLock' in navigator)) {
            updateClockWakeLockButton();
            showToast('⚠️ 이 브라우저는 화면 꺼짐 방지(Wake Lock)를 지원하지 않아요');
            return;
        }
        clockKeepAwake = !clockKeepAwake;
        if (clockKeepAwake) {
            await acquireClockWakeLock();
            showToast('🔆 시계 모드 화면 꺼짐 방지를 켰어요');
        } else {
            await releaseClockWakeLock();
            showToast('🌙 시계 모드 화면 꺼짐 방지를 껐어요');
        }
    });
    const clockRotateBtn = document.getElementById('btn-clock-rotate');
    if (clockRotateBtn) {
        clockRotateBtn.addEventListener('click', () => {
            playClickSound();
            clockAutoRotate = !clockAutoRotate;
            updateClockRotateButton();
            showToast(
                clockAutoRotate
                    ? '🔄 시계 모드 천천히 회전이 켜졌어요'
                    : '⏸️ 시계 모드 회전이 멈췄어요'
            );
        });
    }
    document.getElementById('farm-name-card').addEventListener('click', () => {
        farmTitleTapCount += 1;
        if (farmTitleTapTimer) clearTimeout(farmTitleTapTimer);
        farmTitleTapTimer = setTimeout(() => {
            farmTitleTapCount = 0;
        }, 2500);

        if (farmTitleTapCount >= 5) {
            farmTitleTapCount = 0;
            clearTimeout(farmTitleTapTimer);
            if (isDevModeUnlocked) {
                document.getElementById('btn-dev-gold').classList.remove('hidden');
                showToast('🛠️ 개발자 모드가 이미 활성화되어 있어요!');
            } else {
                playClickSound();
                openDevAuthModal();
            }
        }
    });
    document.getElementById('btn-dev-auth-submit').addEventListener('click', submitDevAuthModal);
    document.getElementById('btn-dev-auth-cancel').addEventListener('click', () => {
        playClickSound();
        closeDevAuthModal();
    });
    document.getElementById('btn-tutorial-close').addEventListener('click', () => {
        playClickSound();
        closeTutorialModal();
    });
    document.getElementById('tutorial-modal').addEventListener('click', (e) => {
        if (e.target && e.target.id === 'tutorial-modal') {
            closeTutorialModal();
        }
    });
    document.getElementById('dev-auth-modal').addEventListener('click', (e) => {
        if (e.target && e.target.id === 'dev-auth-modal') {
            closeDevAuthModal();
        }
    });
    document.getElementById('input-dev-passcode').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            submitDevAuthModal();
        }
    });
    document.getElementById('btn-dev-gold').addEventListener('click', () => {
        if (!isDevModeUnlocked) return;
        myFarmState.gold += 2000;
        playHarvestSound();
        updateHUD();
        saveGameData();
        spawnFloatingText('🛠️ +2,000원', window.innerWidth / 2, 90, '#fde047');
    });

    document.getElementById('btn-help-water').addEventListener('click', helpNeighborWater);
    document.getElementById('btn-return-home').addEventListener('click', returnHome);

    document.getElementById('btn-harvest-all').addEventListener('click', harvestAllCrops);
    document.getElementById('btn-open-garden').addEventListener('click', () => openDrawer('garden'));
    document.getElementById('btn-open-upgrade').addEventListener('click', () => openDrawer('upgrade'));
    document.getElementById('btn-open-custom').addEventListener('click', () => {
        playClickSound();
        enterPlacementMode(false, null);
    });
    document.getElementById('btn-open-deco').addEventListener('click', () => openDrawer('deco'));
    document.getElementById('btn-open-neighbor').addEventListener('click', () => openDrawer('neighbor'));

    // 배치 모드 컨트롤 바 이벤트
    document.getElementById('btn-place-cabin').addEventListener('click', () => {
        playClickSound();
        placementTarget = 'cabin';
        isFollowingCursor = !isTouchInputActive();
        updatePlacementUI();
    });
    document.getElementById('btn-place-garden').addEventListener('click', () => {
        playClickSound();
        placementTarget = 'garden';
        isFollowingCursor = !isTouchInputActive();
        updatePlacementUI();
    });
    document.getElementById('btn-place-light').addEventListener('click', () => {
        playClickSound();
        placementTarget = 'light';
        isFollowingCursor = !isTouchInputActive() && myFarmState.placedLights.length > 0;
        updatePlacementUI();
    });
    document.getElementById('btn-tile-prev').addEventListener('click', () => {
        playClickSound();
        if (!myFarmState.pathTiles.length) return;
        selectedTileIndex = (selectedTileIndex - 1 + myFarmState.pathTiles.length) % myFarmState.pathTiles.length;
        isFollowingCursor = false;
        updatePlacementUI();
    });
    document.getElementById('btn-tile-next').addEventListener('click', () => {
        playClickSound();
        if (!myFarmState.pathTiles.length) return;
        selectedTileIndex = (selectedTileIndex + 1) % myFarmState.pathTiles.length;
        isFollowingCursor = false;
        updatePlacementUI();
    });
    document.getElementById('btn-tile-buy-inline').addEventListener('click', () => {
        buyPathTile({ enterPlacement: true });
    });
    document.getElementById('btn-light-prev').addEventListener('click', () => {
        playClickSound();
        if (!myFarmState.placedLights.length) return;
        selectedLightIndex = (selectedLightIndex - 1 + myFarmState.placedLights.length) % myFarmState.placedLights.length;
        isFollowingCursor = false;
        updatePlacementUI();
    });
    document.getElementById('btn-light-next').addEventListener('click', () => {
        playClickSound();
        if (!myFarmState.placedLights.length) return;
        selectedLightIndex = (selectedLightIndex + 1) % myFarmState.placedLights.length;
        isFollowingCursor = false;
        updatePlacementUI();
    });
    document.getElementById('btn-light-buy-inline').addEventListener('click', () => {
        const curLight = getSelectedLight();
        const type = curLight ? curLight.type : 'groundLights';
        buyPlacedLight(type, { enterPlacement: true });
    });

    const handleLightBrightnessWheel = (e) => {
        const curLight = getSelectedLight();
        if (!curLight || placementTarget !== 'light') return;
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? 5 : 10;
        const delta = e.deltaY < 0 ? step : -step;
        applySelectedLightBrightness(getLightBrightnessPct(curLight) + delta, { save: true });
    };

    const lightBrightBtn = document.getElementById('btn-light-brightness');
    if (lightBrightBtn) {
        lightBrightBtn.addEventListener('click', () => {
            if (!getSelectedLight()) {
                showToast('먼저 조명을 추가하거나 선택해주세요!');
                return;
            }
            playClickSound();
            isLightBrightnessOpen = !isLightBrightnessOpen;
            syncLightBrightnessUI();
        });
        lightBrightBtn.addEventListener('wheel', handleLightBrightnessWheel, { passive: false });
    }

    const lightBrightPanel = document.getElementById('light-brightness-panel');
    if (lightBrightPanel) {
        lightBrightPanel.addEventListener('wheel', handleLightBrightnessWheel, { passive: false });
    }

    const lightBrightSlider = document.getElementById('input-light-brightness');
    if (lightBrightSlider) {
        lightBrightSlider.addEventListener('input', (e) => {
            applySelectedLightBrightness(Number(e.target.value), { save: false });
        });
        lightBrightSlider.addEventListener('change', () => {
            saveGameData();
        });
    }

    const treeTwinkleBtn = document.getElementById('btn-tree-twinkle');
    if (treeTwinkleBtn) {
        treeTwinkleBtn.addEventListener('click', () => {
            myFarmState.treeTwinkle = !myFarmState.treeTwinkle;
            garden.setTreeTwinkle(myFarmState.treeTwinkle);
            const { currentTimeValue } = env.getTimeState();
            const lf = Math.min(1, Math.max(0, (currentTimeValue - 0.32) / 0.45));
            garden.updateLighting(lf);
            if (myFarmState.treeTwinkle) {
                playBuildSound();
            } else {
                playClickSound();
            }
            updatePlacementUI();
            saveGameData();
            showToast(
                myFarmState.treeTwinkle
                    ? '🎄✨ 트리 반짝이 모드가 켜졌어요!'
                    : '🎄 트리 반짝이 모드가 꺼졌어요.'
            );
        });
    }
    document.getElementById('btn-place-rotate').addEventListener('click', () => {
        if (!placementTarget) {
            showToast('먼저 회전할 대상을 선택해주세요!');
            return;
        }
        playClickSound();
        if (placementTarget === 'tile') {
            const tile = getSelectedTile();
            if (tile) {
                tile.rot = (tile.rot + Math.PI / 6) % (Math.PI * 2);
                garden.updatePlacementTransforms(
                    myFarmState.cabinPos,
                    myFarmState.cabinRot,
                    myFarmState.gardenPos,
                    myFarmState.gardenRot,
                    myFarmState.decoTransforms,
                    myFarmState.pathTiles,
                    myFarmState.placedLights
                );
                updatePlacementUI();
            }
            return;
        }
        if (placementTarget === 'light') {
            const lightItem = getSelectedLight();
            if (lightItem) {
                lightItem.rot = (lightItem.rot + Math.PI / 4) % (Math.PI * 2);
                garden.updatePlacementTransforms(
                    myFarmState.cabinPos,
                    myFarmState.cabinRot,
                    myFarmState.gardenPos,
                    myFarmState.gardenRot,
                    myFarmState.decoTransforms,
                    myFarmState.pathTiles,
                    myFarmState.placedLights
                );
                updatePlacementUI();
            }
            return;
        }
        const cur = getTargetTransform(placementTarget);
        const nextRot = (cur.rot + Math.PI / 2) % (Math.PI * 2);
        const nextPos = clampPositionToYard(placementTarget, cur.pos, nextRot);
        setTargetTransform(placementTarget, nextPos, nextRot);
        garden.updatePlacementTransforms(
            myFarmState.cabinPos,
            myFarmState.cabinRot,
            myFarmState.gardenPos,
            myFarmState.gardenRot,
            myFarmState.decoTransforms,
            myFarmState.pathTiles,
            myFarmState.placedLights
        );
        updatePlacementUI();
    });
    document.getElementById('btn-place-color').addEventListener('click', () => openDrawer('custom'));
    document.getElementById('btn-confirm-placement').addEventListener('click', confirmPlacement);

    document.getElementById('drawer-backdrop').addEventListener('click', closeDrawer);
    document.getElementById('btn-close-drawer').addEventListener('click', closeDrawer);
    window.addEventListener('keydown', (e) => {
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
        const tutorialModal = document.getElementById('tutorial-modal');
        if (e.key === 'Escape' && tutorialModal && !tutorialModal.classList.contains('hidden')) {
            closeTutorialModal();
            return;
        }
        const devAuthModal = document.getElementById('dev-auth-modal');
        if (e.key === 'Escape' && devAuthModal && !devAuthModal.classList.contains('hidden')) {
            closeDevAuthModal();
            return;
        }
        if (e.key === 'Escape' && isClockMode) {
            setClockMode(false);
            return;
        }
        if (isTyping || isTitleScreen || gamePhase === 'setup') return;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault();
            camControl.pressedKeys.add(e.key);
            hideHintOnce();
        } else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey) {
            resetCameraView();
        }
    });
    window.addEventListener('keyup', (e) => {
        camControl.pressedKeys.delete(e.key);
    });
    window.addEventListener('blur', () => {
        camControl.pressedKeys.clear();
    });
    initClockDrag();
}

/* =====================================================================
   5-1. 배경 어울림 시계 모드 (기본 상단 25% · 드래그 이동)
===================================================================== */
let isClockMode = false;
let clockUse24Hour = false;
let clockAutoRotate = false;
let clockWidgetPos = { x: 0.5, y: 0.25 }; // 가로 중앙(50%), 상단 25% 기본 위치
let clockKeepAwake = true;
let clockWakeLock = null;

function updateClockRotateButton() {
    const btn = document.getElementById('btn-clock-rotate');
    if (!btn) return;
    btn.classList.toggle('active', clockAutoRotate);
    btn.textContent = clockAutoRotate ? '🔄 회전 ON' : '🔄 회전 OFF';
}

function updateClockWakeLockButton() {
    const btn = document.getElementById('btn-clock-wakelock');
    if (!btn) return;
    if (!('wakeLock' in navigator)) {
        btn.textContent = '⚠️ 켜짐유지 미지원';
        btn.disabled = true;
        return;
    }
    btn.disabled = false;
    if (!clockKeepAwake) {
        btn.textContent = '🌙 켜짐유지 OFF';
    } else if (clockWakeLock) {
        btn.textContent = '🔆 켜짐유지 ON';
    } else {
        btn.textContent = '🔆 켜짐유지 대기';
    }
}

async function acquireClockWakeLock({ silent = false } = {}) {
    if (!isClockMode || !clockKeepAwake || document.visibilityState !== 'visible') {
        updateClockWakeLockButton();
        return;
    }
    if (!('wakeLock' in navigator)) {
        updateClockWakeLockButton();
        return;
    }
    if (clockWakeLock) {
        updateClockWakeLockButton();
        return;
    }
    try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (!isClockMode || !clockKeepAwake) {
            sentinel.release().catch(() => {});
            updateClockWakeLockButton();
            return;
        }
        clockWakeLock = sentinel;
        sentinel.addEventListener('release', () => {
            if (clockWakeLock === sentinel) {
                clockWakeLock = null;
                updateClockWakeLockButton();
            }
        });
        updateClockWakeLockButton();
    } catch (err) {
        clockWakeLock = null;
        updateClockWakeLockButton();
        if (!silent) {
            console.warn('Screen Wake Lock 요청 실패:', err);
        }
    }
}

async function releaseClockWakeLock() {
    const sentinel = clockWakeLock;
    clockWakeLock = null;
    if (sentinel) {
        try {
            await sentinel.release();
        } catch {
            // 이미 해제된 경우 무시
        }
    }
    updateClockWakeLockButton();
}

function applyClockWidgetPosition() {
    const widget = document.getElementById('clock-widget');
    if (!widget) return;

    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const halfW = (widget.offsetWidth || 300) / 2;
    const halfH = (widget.offsetHeight || 180) / 2;
    const margin = 14;

    const minX = Math.min(vw / 2, halfW + margin);
    const maxX = Math.max(vw / 2, vw - halfW - margin);
    const minY = Math.min(vh / 2, halfH + margin);
    const maxY = Math.max(vh / 2, vh - halfH - margin);

    const cx = Math.max(minX, Math.min(maxX, clockWidgetPos.x * vw));
    const cy = Math.max(minY, Math.min(maxY, clockWidgetPos.y * vh));

    widget.style.left = `${cx}px`;
    widget.style.top = `${cy}px`;
}

function initClockDrag() {
    const face = document.getElementById('clock-face');
    const widget = document.getElementById('clock-widget');
    if (!face || !widget) return;

    let dragging = false;
    let startClientX = 0;
    let startClientY = 0;
    let startCenterX = 0;
    let startCenterY = 0;

    face.addEventListener('pointerdown', (e) => {
        if (!isClockMode || e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        const rect = widget.getBoundingClientRect();
        dragging = true;
        startClientX = e.clientX;
        startClientY = e.clientY;
        startCenterX = rect.left + rect.width / 2;
        startCenterY = rect.top + rect.height / 2;
        widget.classList.add('dragging');
    });

    window.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const vw = window.innerWidth || 1024;
        const vh = window.innerHeight || 768;
        const nextX = startCenterX + (e.clientX - startClientX);
        const nextY = startCenterY + (e.clientY - startClientY);
        clockWidgetPos = {
            x: nextX / vw,
            y: nextY / vh
        };
        applyClockWidgetPosition();
    });

    const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        widget.classList.remove('dragging');
        const rect = widget.getBoundingClientRect();
        const vw = window.innerWidth || 1024;
        const vh = window.innerHeight || 768;
        clockWidgetPos = {
            x: (rect.left + rect.width / 2) / vw,
            y: (rect.top + rect.height / 2) / vh
        };
        saveGameData();
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    face.addEventListener('dblclick', (e) => {
        if (!isClockMode) return;
        e.stopPropagation();
        clockWidgetPos = { x: 0.5, y: 0.25 };
        applyClockWidgetPosition();
        saveGameData();
        showToast('🕰️ 시계 위치를 기본(상단 25%)으로 되돌렸어요');
    });
}

function setClockMode(active) {
    isClockMode = Boolean(active);
    playClickSound();
    if (isClockMode) {
        closeDrawer();
    }
    document.body.classList.toggle('clock-mode', isClockMode);
    const overlay = document.getElementById('clock-overlay');
    if (overlay) {
        overlay.classList.toggle('hidden', !isClockMode);
    }
    if (isClockMode) {
        updateClockDisplay(env.getTimeState().currentTimeValue);
        applyClockWidgetPosition();
        updateClockWakeLockButton();
        updateClockRotateButton();
        acquireClockWakeLock();
        const wakeNote = ('wakeLock' in navigator && clockKeepAwake) ? ' · 화면 꺼짐 방지 ON' : '';
        showToast(`🕰️ 시계를 드래그해 이동 가능 · ESC로 돌아가기${wakeNote}`);
    } else {
        releaseClockWakeLock();
    }
}

function updateClockDisplay(timeValue = 0) {
    const overlay = document.getElementById('clock-overlay');
    if (!overlay || !isClockMode) return;

    const themeClass =
        timeValue > 0.68 ? 'clock-theme-night' : (timeValue > 0.32 ? 'clock-theme-sunset' : 'clock-theme-day');
    overlay.classList.remove('clock-theme-day', 'clock-theme-sunset', 'clock-theme-night');
    overlay.classList.add(themeClass);

    const now = new Date();
    const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
    const dateStr = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일 ${weekdays[now.getDay()]}요일`;

    const hours24 = now.getHours();
    const mins = String(now.getMinutes()).padStart(2, '0');
    const secs = String(now.getSeconds()).padStart(2, '0');
    const periodEl = document.getElementById('clock-period');

    if (clockUse24Hour) {
        periodEl.classList.add('hidden');
        document.getElementById('clock-digits').textContent = `${String(hours24).padStart(2, '0')}:${mins}`;
    } else {
        periodEl.classList.remove('hidden');
        periodEl.textContent = hours24 < 12 ? '오전' : '오후';
        const hours12 = hours24 % 12 || 12;
        document.getElementById('clock-digits').textContent = `${String(hours12).padStart(2, '0')}:${mins}`;
    }

    document.getElementById('clock-seconds').textContent = `:${secs}`;
    document.getElementById('clock-date').textContent = dateStr;

    const seasonObj = SEASONS.find((s) => s.id === (activeViewState.season || myFarmState.season)) || SEASONS[0];
    const timeLabel = timeValue > 0.68 ? '🌙 밤' : (timeValue > 0.32 ? '🌅 노을' : '☀️ 낮');
    document.getElementById('clock-meta').textContent = `${seasonObj.icon} ${activeViewState.farmTitle} · ${seasonObj.name} · ${timeLabel}`;

    const secPct = ((now.getSeconds() + now.getMilliseconds() / 1000) / 60) * 100;
    document.getElementById('clock-sec-bar').style.width = `${secPct.toFixed(1)}%`;
}

/* =====================================================================
   6. 메인 애니메이션 루프 및 방치 수익 정산
===================================================================== */
function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    // 1. 타이틀 화면 / 시계 모드(절반 속도) 부드러운 회전 및 키보드 방향키 횡이동 / 카메라 오비트 보간
    if (isTitleScreen) {
        camControl.targetTheta += dt * 0.09;
    } else {
        if (isClockMode && clockAutoRotate) {
            camControl.targetTheta += dt * 0.045;
        }
        if (camControl.pressedKeys.size > 0) {
            let rightMove = 0;
            let forwardMove = 0;
            if (camControl.pressedKeys.has('ArrowRight')) rightMove += 1;
            if (camControl.pressedKeys.has('ArrowLeft')) rightMove -= 1;
            if (camControl.pressedKeys.has('ArrowUp')) forwardMove += 1;
            if (camControl.pressedKeys.has('ArrowDown')) forwardMove -= 1;
            if (rightMove !== 0 || forwardMove !== 0) {
                const len = Math.hypot(rightMove, forwardMove);
                const panSpeed = Math.max(6, camControl.radius * 0.55) * dt;
                panCameraByWorldAxes((rightMove / len) * panSpeed, (forwardMove / len) * panSpeed);
            }
        }
    }

    camControl.target.lerp(camControl.targetPos, 0.12);
    camControl.theta += (camControl.targetTheta - camControl.theta) * 0.1;
    camControl.phi += (camControl.targetPhi - camControl.phi) * 0.1;
    camControl.radius += (camControl.targetRadius - camControl.radius) * 0.1;

    camera.position.x = camControl.target.x + camControl.radius * Math.sin(camControl.phi) * Math.sin(camControl.theta);
    camera.position.y = camControl.target.y + camControl.radius * Math.cos(camControl.phi);
    camera.position.z = camControl.target.z + camControl.radius * Math.sin(camControl.phi) * Math.cos(camControl.theta);
    camera.lookAt(camControl.target);

    // 2. 하늘/조명/낮밤 전환 업데이트 및 농막 불빛 반영
    const { lightFactor, timeValue } = env.update(dt, elapsed);
    garden.updateLighting(lightFactor, elapsed);
    if (isClockMode) {
        updateClockDisplay(timeValue);
    }

    // 3. 작물 성장, 불티, 굴뚝 연기, 백구, 물방울 파티클 업데이트
    garden.update(dt, elapsed, timeValue);

    renderer.render(scene, camera);
}

window.addEventListener('beforeunload', saveGameData);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
        saveGameData();
    } else if (document.visibilityState === 'visible' && isClockMode && clockKeepAwake) {
        acquireClockWakeLock({ silent: true });
    }
});

function initPWA() {
    const installBtn = document.getElementById('btn-install-pwa');
    let deferredInstallPrompt = null;

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        if (installBtn && !isStandalone) {
            installBtn.classList.remove('hidden');
        }
    });

    if (installBtn) {
        installBtn.addEventListener('click', async () => {
            if (!deferredInstallPrompt) return;
            playClickSound();
            deferredInstallPrompt.prompt();
            const choice = await deferredInstallPrompt.userChoice;
            deferredInstallPrompt = null;
            if (choice && choice.outcome === 'accepted') {
                installBtn.classList.add('hidden');
            }
        });
    }

    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        if (installBtn) installBtn.classList.add('hidden');
        showToast('📲 앱이 설치되었습니다! 홈 화면에서 바로 실행해 보세요.');
    });

    const isSwSupported = 'serviceWorker' in navigator;
    const isSecureHost = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (isSwSupported && isSecureHost) {
        const registerSW = () => {
            navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((err) => {
                console.warn('Service Worker 등록 건너뜀:', err);
            });
        };
        if (document.readyState === 'complete') {
            registerSW();
        } else {
            window.addEventListener('load', registerSW, { once: true });
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    initThree();
    initPWA();
    setupFirebaseSession();
    animate();

    // 1초마다 방치형 자동 수익 정산 (5초마다 자동 저장)
    setInterval(() => {
        if (gamePhase !== 'playing' || isTitleScreen) return;

        const rate = calculateIncomePerSec(myFarmState);
        myFarmState.gold += rate;
        updateHUD();

        saveTickCounter = (saveTickCounter + 1) % 5;
        if (saveTickCounter === 0) {
            saveGameData();
        }
    }, 1000);
});
