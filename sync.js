// 家庭同步：Firebase Firestore。数据放在 families/<家庭码>/weeks/<周一日期>
// 这份配置本来就是公开给浏览器用的；安全靠 Firestore 规则（家庭码要够长）
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { initializeFirestore, persistentLocalCache, doc, collection, setDoc, getDoc, onSnapshot, updateDoc, deleteField, arrayUnion, arrayRemove, FieldPath } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyA-f7_-Ls6insUaL3z0OQm16ZsA_TjcRV8",
  authDomain: "cook-d4214.firebaseapp.com",
  projectId: "cook-d4214",
  storageBucket: "cook-d4214.firebasestorage.app",
  messagingSenderId: "367370452834",
  appId: "1:367370452834:web:18848df8c24112ed4ef63b",
});
let db;
try { db = initializeFirestore(app, { localCache: persistentLocalCache() }); }  // 没网时先存手机里，有网自动传
catch { db = initializeFirestore(app, {}); }

const clean = o => JSON.parse(JSON.stringify(o));
const weekFields = w => clean({ sel: w.sel, cands: w.cands, rolls: w.rolls || 0, choices: w.choices || {}, got: w.got || [] });

export async function exists(code) { return (await getDoc(doc(db, 'families', code))).exists(); }

export function connect(code, { onWeek, onSettings, onStatus }) {
  const fam = doc(db, 'families', code), wk = m => doc(db, 'families', code, 'weeks', m);
  const u1 = onSnapshot(collection(db, 'families', code, 'weeks'), { includeMetadataChanges: true }, snap => {
    snap.docChanges().forEach(c => { if (c.type !== 'removed') onWeek(c.doc.id, c.doc.data()); });
    onStatus(snap.metadata.fromCache ? '暂时没连上，改动先存在手机里，有网会自动同步' : snap.metadata.hasPendingWrites ? '正在上传…' : '已同步');
  }, e => onStatus('同步出错：' + (e.code || e.message)));
  const u2 = onSnapshot(fam, s => { const d = s.data(); if (d?.settings) onSettings(d.settings); }, () => {});
  return {
    upload: (weeks, settings) => Promise.all([
      setDoc(fam, clean({ created: Date.now(), settings }), { merge: true }),
      ...Object.entries(weeks).filter(([, w]) => w.cands || w.sel).map(([m, w]) => setDoc(wk(m), weekFields(w), { merge: true })),
    ]),
    week: (m, data) => setDoc(wk(m), clean(data), { merge: true }),
    choice: (m, date, id) => id ? setDoc(wk(m), { choices: { [date]: id } }, { merge: true }) : updateDoc(wk(m), new FieldPath('choices', date), deleteField()),
    got: (m, key, on) => setDoc(wk(m), { got: on ? arrayUnion(key) : arrayRemove(key) }, { merge: true }),
    settings: s => setDoc(fam, { settings: clean(s) }, { merge: true }),
    stop: () => { u1(); u2(); },
  };
}
