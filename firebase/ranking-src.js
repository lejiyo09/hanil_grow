// Source for lib/firebase-ranking.js (bundled with esbuild, see firebase/README).
// Exposes window.LWRanking.{get,post} which mirror the original /api/leaderboard API.
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, connectAuthEmulator } from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, serverTimestamp,
  collection, query, orderBy, limit, getDocs, getCount, where,
} from 'firebase/firestore/lite';

const PAGE_SIZE = 20;
const MAX_PAGES = 25; // top 500
const need = (l) => 60 * (l - 1) + 15 * (l - 1) * (l - 2);
const levelOf = (xp) => { let l = 1; while (l < 100 && xp >= need(l + 1)) l++; return l; };

let ready = null;
function init() {
  if (ready) return ready;
  ready = (async () => {
    const app = initializeApp(window.FIREBASE_CONFIG);
    const auth = getAuth(app);
    const db = getFirestore(app);
    const emu = window.LW_FIREBASE_EMULATOR;
    if (emu) {
      connectAuthEmulator(auth, 'http://' + emu.auth, { disableWarnings: true });
      const [h, p] = emu.firestore.split(':');
      connectFirestoreEmulator(db, h, Number(p));
    }
    await auth.authStateReady();
    if (!auth.currentUser) await signInAnonymously(auth);
    return { db, uid: auth.currentUser.uid };
  })();
  ready.catch(() => { ready = null; });
  return ready;
}

async function myRecord(db, uid) {
  const snap = await getDoc(doc(db, 'leaderboard', uid));
  if (!snap.exists()) return null;
  const r = snap.data();
  const higher = await getCount(query(collection(db, 'leaderboard'), where('xp', '>', r.xp)));
  return { rank: higher.data().count + 1, nickname: r.nickname, xp: r.xp, level: levelOf(r.xp), phase: r.phase, playerKey: r.playerKey };
}

async function get(page) {
  const { db, uid } = await init();
  const col = collection(db, 'leaderboard');
  const total = (await getCount(col)).data().count;
  const pages = Math.max(1, Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE)));
  page = Math.min(pages, Math.max(1, Number(page) || 1));
  const snap = await getDocs(query(col, orderBy('xp', 'desc'), limit(page * PAGE_SIZE)));
  const rows = snap.docs.slice((page - 1) * PAGE_SIZE).map((d, i) => {
    const r = d.data();
    return { rank: (page - 1) * PAGE_SIZE + i + 1, nickname: r.nickname, xp: r.xp, level: levelOf(r.xp), phase: r.phase, isMe: d.id === uid };
  });
  return { rows, total, page, pages, updatedAt: Date.now(), signedIn: true, signInUrl: './', signOutUrl: './', me: await myRecord(db, uid) };
}

async function post(body) {
  const { db, uid } = await init();
  const nickname = String(body.nickname || '').trim().slice(0, 20);
  if (!nickname) throw new Error('닉네임을 입력해 주세요.');
  const ref = doc(db, 'leaderboard', uid);
  const snap = await getDoc(ref);
  const old = snap.exists() ? snap.data() : null;
  if (!old && !body.join) throw new Error('먼저 랭킹에 참가해 주세요.');
  const xp = Math.min(1e8, Math.max(old ? old.xp : 0, Math.floor(Number(body.xp) || 0)));
  const phase = Math.min(10, Math.max(old ? old.phase : 0, Math.floor(Number(body.phase) || 0)));
  const playerKey = (old && old.playerKey) || String(body.playerKey || uid.slice(0, 16)).slice(0, 40);
  await setDoc(ref, { nickname, xp, phase, playerKey, updatedAt: serverTimestamp() });
  return { me: await myRecord(db, uid), savedAt: Date.now() };
}

window.LWRanking = { get, post };
