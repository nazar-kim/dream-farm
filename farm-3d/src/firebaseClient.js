import { initializeApp } from 'firebase/app';
import {
    GoogleAuthProvider,
    getAuth,
    linkWithPopup,
    onAuthStateChanged,
    signInAnonymously,
    signInWithPopup,
    signOut
} from 'firebase/auth';
import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    getFirestore,
    increment,
    limit,
    orderBy,
    query,
    runTransaction,
    serverTimestamp,
    setDoc,
    updateDoc
} from 'firebase/firestore';

const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyBJhouIiQP_qelzBJxjCiBC40GATuTcuvk',
    authDomain: 'my-data-f2c6b.firebaseapp.com',
    projectId: 'my-data-f2c6b',
    storageBucket: 'my-data-f2c6b.firebasestorage.app',
    messagingSenderId: '958572345217',
    appId: '1:958572345217:web:ecd2d933af280911095a80'
};

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let currentUser = null;
let authInitialized = false;
let anonLoginInFlight = null;

export function getFirebaseUser() {
    return currentUser || auth.currentUser || null;
}

export function isFirebaseReady() {
    return authInitialized && Boolean(getFirebaseUser());
}

/**
 * Firebase Auth 상태를 구독하고, 비로그인 상태일 때 익명 계정으로 자동 연결합니다.
 */
export function initFirebaseAuth(onUserChanged) {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            currentUser = null;
            if (!anonLoginInFlight) {
                anonLoginInFlight = signInAnonymously(auth)
                    .catch((err) => {
                        console.warn('Firebase 익명 로그인 실패:', err);
                        authInitialized = true;
                        if (onUserChanged) onUserChanged(null, err);
                    })
                    .finally(() => {
                        anonLoginInFlight = null;
                    });
            }
            return;
        }
        currentUser = user;
        authInitialized = true;
        if (onUserChanged) onUserChanged(user, null);
    });
}

/**
 * 게스트(익명) 상태에서 Google 계정을 연동하거나 기존 Google 계정으로 전환합니다.
 */
export async function signInWithGoogleAccount() {
    const active = getFirebaseUser();
    if (active && active.isAnonymous) {
        try {
            const linked = await linkWithPopup(active, googleProvider);
            currentUser = linked.user;
            return { user: linked.user, linked: true, switched: false };
        } catch (err) {
            if (
                err &&
                (err.code === 'auth/credential-already-in-use' ||
                    err.code === 'auth/email-already-in-use' ||
                    err.code === 'auth/provider-already-linked')
            ) {
                const res = await signInWithPopup(auth, googleProvider);
                currentUser = res.user;
                return { user: res.user, linked: false, switched: true };
            }
            throw err;
        }
    }
    const res = await signInWithPopup(auth, googleProvider);
    currentUser = res.user;
    return { user: res.user, linked: false, switched: true };
}

export async function signOutToGuest() {
    await signOut(auth);
}

/**
 * 현재 농막 저장 데이터를 Firestore `dream_farm_saves/{uid}`에 업로드합니다.
 */
export async function saveFarmToCloud(uid, saveSummary) {
    if (!uid || !saveSummary || typeof saveSummary.payloadJson !== 'string') {
        throw new Error('유효하지 않은 클라우드 저장 데이터입니다.');
    }
    if (saveSummary.payloadJson.length > 32000) {
        throw new Error('저장 데이터 크기가 클라우드 허용 한도(32KB)를 초과했습니다.');
    }
    const docRef = doc(db, 'dream_farm_saves', uid);
    await setDoc(docRef, {
        uid,
        farmTitle: String(saveSummary.farmTitle || '나의 농막').slice(0, 30),
        tier: Math.max(1, Math.min(3, Math.floor(saveSummary.tier || 1))),
        fieldLevel: Math.max(0, Math.min(5, Math.floor(saveSummary.fieldLevel || 0))),
        gold: Math.max(0, Math.min(1000000000, Number(saveSummary.gold) || 0)),
        hearts: Math.max(0, Math.min(1000000, Math.floor(saveSummary.hearts || 0))),
        setupCompleted: Boolean(saveSummary.setupCompleted),
        tutorialCompleted: Boolean(saveSummary.tutorialCompleted),
        payloadJson: saveSummary.payloadJson,
        savedAt: Math.max(0, Math.floor(saveSummary.savedAt || Date.now())),
        updatedAt: serverTimestamp()
    });
}

/**
 * Firestore `dream_farm_saves/{uid}`에서 내 농막 저장 데이터를 불러옵니다.
 */
export async function loadFarmFromCloud(uid) {
    if (!uid) return null;
    const snap = await getDoc(doc(db, 'dream_farm_saves', uid));
    if (!snap.exists()) return null;
    return snap.data();
}

export async function deleteFarmFromCloud(uid) {
    if (!uid) return;
    await deleteDoc(doc(db, 'dream_farm_saves', uid));
}

/**
 * 내 농막 스냅샷을 `dream_farm_neighbors/{uid}`에 공개/갱신합니다(기존 좋아요 수 보존).
 */
export async function publishNeighborFarm(uid, neighborData) {
    if (!uid || !neighborData || typeof neighborData.snapshotJson !== 'string') {
        throw new Error('유효하지 않은 이웃 공유 데이터입니다.');
    }
    if (neighborData.snapshotJson.length > 32000) {
        throw new Error('공유 데이터 크기가 클라우드 허용 한도(32KB)를 초과했습니다.');
    }
    const docRef = doc(db, 'dream_farm_neighbors', uid);
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        const prevLikes = snap.exists() && typeof snap.data().likes === 'number' ? snap.data().likes : 0;
        const validSeasons = ['spring', 'summer', 'autumn', 'winter'];
        tx.set(docRef, {
            uid,
            ownerName: String(neighborData.ownerName || '나').slice(0, 20),
            farmTitle: String(neighborData.farmTitle || '나의 농막').slice(0, 30),
            guestbook: String(neighborData.guestbook || '').slice(0, 100),
            tier: Math.max(1, Math.min(3, Math.floor(neighborData.tier || 1))),
            fieldLevel: Math.max(0, Math.min(5, Math.floor(neighborData.fieldLevel || 0))),
            season: validSeasons.includes(neighborData.season) ? neighborData.season : 'spring',
            likes: prevLikes,
            snapshotJson: neighborData.snapshotJson,
            updatedAt: serverTimestamp()
        });
    });
}

export async function unpublishNeighborFarm(uid) {
    if (!uid) return;
    await deleteDoc(doc(db, 'dream_farm_neighbors', uid));
}

export async function fetchNeighborFarms(maxCount = 20) {
    const q = query(
        collection(db, 'dream_farm_neighbors'),
        orderBy('updatedAt', 'desc'),
        limit(maxCount)
    );
    const snap = await getDocs(q);
    const list = [];
    snap.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
    });
    return list;
}

export async function incrementNeighborLikes(ownerUid) {
    if (!ownerUid) return;
    await updateDoc(doc(db, 'dream_farm_neighbors', ownerUid), {
        likes: increment(1)
    });
}
