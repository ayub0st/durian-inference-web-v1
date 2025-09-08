import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js';

/** ******************************
 * 1) Firebase config (แก้ไขค่านี้ก่อนใช้งานจริง)
 *********************************/
const firebaseConfig = {
  apiKey: 'YOUR_FIREBASE_API_KEY',
  authDomain: 'YOUR_FIREBASE_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_FIREBASE_PROJECT_ID',
  storageBucket: 'YOUR_FIREBASE_PROJECT_ID.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

// Init
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

/** ==============================
 * Helpers
 =============================== */
const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));
const ls = {
  get(k, d=''){ try{ return localStorage.getItem(k) ?? d } catch(e){ return d } },
  set(k, v){ try{ localStorage.setItem(k, v) } catch(e){} },
  rm(k){ try{ localStorage.removeItem(k) } catch(e){} },
};

function setStatus(msg){ $('#status').textContent = msg; }
function show(el, yes=true){ el.classList.toggle('hidden', !yes); }
function htmlEscape(str){ return (str||'').replace(/[&<>'"`]/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#x60;'}[s])) }

/** ==============================
 * Auth
 =============================== */
const btnSignin = $('#btn-signin');
const btnSignin2 = $('#btn-signin-2');
const btnSignout = $('#btn-signout');
const userInfo = $('#user-info');
const userPhoto = $('#user-photo');
const userName = $('#user-name');
const gate = $('#gate');
const workspace = $('#workspace');

async function signIn(){
  await signInWithPopup(auth, provider);
}
btnSignin?.addEventListener('click', signIn);
btnSignin2?.addEventListener('click', signIn);
btnSignout?.addEventListener('click', () => signOut(auth));

onAuthStateChanged(auth, (user) => {
  if(user){
    show(gate, false);
    show(workspace, true);
    show(btnSignin.closest('.auth').querySelector('#btn-signin'), false);
    show(userInfo, true);
    userPhoto.src = user.photoURL || '';
    userName.textContent = user.displayName || user.email || 'ผู้ใช้';
  }else{
    show(gate, true);
    show(workspace, false);
    show(btnSignin.closest('.auth').querySelector('#btn-signin'), true);
    show(userInfo, false);
  }
});

/** ==============================
 * Model source toggles
 =============================== */
const chips = $$('.chip[data-source]');
const paneRoboflow = $('#pane-roboflow');
const paneSystem = $('#pane-system');
const paneCustom = $('#pane-custom');

function setSource(src){
  chips.forEach(c => c.setAttribute('aria-pressed', c.dataset.source === src ? 'true' : 'false'));
  show(paneRoboflow, src === 'roboflow');
  show(paneSystem, src === 'system');
  show(paneCustom, src === 'custom');
  ls.set('model.source', src);
}
chips.forEach(c => c.addEventListener('click', () => setSource(c.dataset.source)));
setSource(ls.get('model.source', 'roboflow'));

/** ==============================
 * Roboflow form fields (persist)
 =============================== */
const rfModel = $('#rf-model');
const rfVersion = $('#rf-version');
const rfKey = $('#rf-key');
rfModel.value = ls.get('rf.model','');
rfVersion.value = ls.get('rf.version','1');
rfKey.value = ls.get('rf.key','');
rfModel.addEventListener('change', () => ls.set('rf.model', rfModel.value.trim()));
rfVersion.addEventListener('change', () => ls.set('rf.version', rfVersion.value.trim()));
rfKey.addEventListener('change', () => ls.set('rf.key', rfKey.value.trim()));

/** ==============================
 * Dropzone & preview
 =============================== */
const drop = $('#drop');
const fileInput = $('#file');
const preview = $('#preview');
const previewImg = $('#preview img');
const urlInput = $('#img-url');

function openFile(){ fileInput.click() }
function handleFiles(files){
  if(!files || !files[0]) return;
  const f = files[0];
  if(!f.type.startsWith('image/')){ alert('กรุณาเลือกไฟล์รูปภาพ'); return }
  const fr = new FileReader();
  fr.onload = () => { previewImg.src = fr.result; preview.style.display = 'block' };
  fr.readAsDataURL(f);
}
drop.addEventListener('click', openFile);
drop.addEventListener('dragover', e=>{ e.preventDefault(); drop.classList.add('drag') });
drop.addEventListener('dragleave', ()=> drop.classList.remove('drag'));
drop.addEventListener('drop', e=>{ e.preventDefault(); drop.classList.remove('drag'); handleFiles(e.dataTransfer.files) });
fileInput.addEventListener('change', e=> handleFiles(e.target.files));

/** ==============================
 * Resize to base64 (reduce upload)
 =============================== */
function resizeBase64(base64, max=1500){
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      let w = img.width, h = img.height;
      if(w > h && w > max){ h *= max / w; w = max }
      else if(h >= w && h > max){ w *= max / h; h = max }
      c.width = Math.round(w); c.height = Math.round(h);
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0,0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.95));
    };
    img.src = base64;
  });
}

/** ==============================
 * Inference builders
 =============================== */
async function buildRequest(){
  const src = ls.get('model.source', 'roboflow');
  let imageUrl = urlInput.value.trim();
  let dataUrl = null;

  if(!imageUrl){
    const f = fileInput.files?.[0];
    if(!f) throw new Error('กรุณาเลือกไฟล์รูป หรือใส่ Image URL');
    dataUrl = await new Promise((res, rej)=>{ const r = new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(f) });
    dataUrl = await resizeBase64(dataUrl);
  }

  if(src === 'roboflow'){
    const model = rfModel.value.trim();
    const version = rfVersion.value.trim();
    const key = rfKey.value.trim();
    if(!model || !version || !key) throw new Error('กรอก RF Model, Version, API Key ให้ครบ');
    const base = `https://classify.roboflow.com/${encodeURIComponent(model)}/${encodeURIComponent(version)}?api_key=${encodeURIComponent(key)}`;
    if(imageUrl){
      return { url: `${base}&image=${encodeURIComponent(imageUrl)}`, method:'POST', headers: { 'Content-Type':'application/x-www-form-urlencoded' } };
    }else{
      return { url: base, method:'POST', body: dataUrl, headers: { 'Content-Type':'application/x-www-form-urlencoded' } };
    }
  }

  if(src === 'system'){
    const endpoint = $('#sys-endpoint').value.trim();
    const token = $('#sys-token').value.trim();
    if(!endpoint) throw new Error('กรุณาใส่ System API Endpoint');
    const payload = imageUrl ? { image_url: imageUrl } : { image: dataUrl };
    const headers = { 'Content-Type': 'application/json' };
    if(token) headers['Authorization'] = `Bearer ${token}`;
    return { url: endpoint, method:'POST', body: JSON.stringify(payload), headers };
  }

  if(src === 'custom'){
    // Placeholder: Implement ONNX Runtime Web or send to your own worker/API
    throw new Error('โหมด Custom: โปรดเชื่อม ONNX Runtime Web หรือ API ภายในของคุณ');
  }
}

/** ==============================
 * Run & render
 =============================== */
const btnRun = $('#btn-run');
const btnReset = $('#btn-reset');
const btnCopy = $('#btn-copy');
const output = $('#output');
const result = $('#result');
const summaryEl = $('#summary');
const adviceEl = $('#advice');

btnRun.addEventListener('click', async () => {
  output.classList.remove('error');
  output.textContent = 'Inferring…';
  setStatus('กำลังประมวลผล…');
  show(result, true);
  try{
    const req = await buildRequest();
    const res = await fetch(req.url, { method: req.method, body: req.body, headers: req.headers });
    if(!res.ok){ const txt = await res.text(); throw new Error(`HTTP ${res.status}: ${txt.slice(0,500)}`); }
    const json = await res.json();
    output.textContent = JSON.stringify(json, null, 2);
    setStatus('สำเร็จ');

    const { topK, classes } = parseRoboflowLike(json);
    renderSummary(topK);
    await renderAdvice(topK);
  }catch(err){
    output.textContent = String(err.message || err);
    output.classList.add('error');
    setStatus('เกิดข้อผิดพลาด');
  }
});

btnCopy.addEventListener('click', async ()=>{
  try{ await navigator.clipboard.writeText(output.textContent || ''); btnCopy.textContent='คัดลอกแล้ว'; setTimeout(()=> btnCopy.textContent='คัดลอก JSON', 1200) }catch(e){ alert('คัดลอกไม่สำเร็จ') }
});

btnReset.addEventListener('click', ()=>{
  output.textContent = 'เริ่มต้นได้เลย…'; output.classList.remove('error');
  setStatus('พร้อมทำงาน'); preview.style.display='none'; urlInput.value='';
});

function parseRoboflowLike(resp){
  // Support common formats {predictions:[{class,confidence}] } or {top:[{class,confidence}]} or {confidences:{label:score}}
  let list = [];
  if(Array.isArray(resp?.predictions)) list = resp.predictions;
  else if(Array.isArray(resp?.top)) list = resp.top;
  else if(resp?.confidences && typeof resp.confidences === 'object'){
    list = Object.entries(resp.confidences).map(([k,v]) => ({ class: k, confidence: v }));
  }
  list = list.map(x => ({ class: x.class || x.label || x.name || 'Unknown', confidence: Number(x.confidence ?? x.score ?? 0) }));
  list.sort((a,b)=> b.confidence - a.confidence);
  const topK = list.slice(0,5);
  const classes = list.map(x=>x.class);
  return { topK, classes };
}

function renderSummary(topK){
  summaryEl.innerHTML = topK.length
    ? `<ol>${topK.map(i => `<li><strong>${htmlEscape(i.class)}</strong> — ${(i.confidence*100).toFixed(1)}%</li>`).join('')}</ol>`
    : '<em>ไม่มีผลลัพธ์</em>';
}

async function renderAdvice(topK){
  const lines = [];
  for(const item of topK){
    const docRef = doc(db, 'disease_advice', item.class);
    let got = await getDoc(docRef);
    if(!got.exists()){
      // fallback local tips (demo)
      const local = LOCAL_TIPS[item.class];
      if(local){
        lines.push(renderAdviceCard(item.class, local));
      }else{
        lines.push(`<div class="panel"><strong>${htmlEscape(item.class)}</strong><br><em>ยังไม่มีคำแนะนำในฐานข้อมูล</em></div>`);
      }
    }else{
      const data = got.data();
      lines.push(renderAdviceCard(item.class, data));
    }
  }
  adviceEl.innerHTML = lines.join('\n');
}

function renderAdviceCard(cls, data){
  const tips = (data.tips||[]).map(t => `<li>${htmlEscape(t)}</li>`).join('');
  const fert = (data.fertilizer||[]).map(t => `<li>${htmlEscape(t)}</li>`).join('');
  return `<div class="panel">
    <strong>${htmlEscape(cls)}</strong>
    ${tips ? `<p><u>คำแนะนำ</u></p><ul>${tips}</ul>` : ''}
    ${fert ? `<p><u>ปุ๋ย/ธาตุอาหาร</u></p><ul>${fert}</ul>` : ''}
  </div>`;
}

/** ==============================
 * Import CSV/JSON to Firestore
 =============================== */
const btnImport = $('#btn-import');
const csvFile = $('#csv-file');

btnImport.addEventListener('click', async ()=>{
  const f = csvFile.files?.[0];
  if(!f){ alert('เลือกไฟล์ .csv หรือ .json ก่อน'); return }
  const text = await f.text();
  let rows = [];
  try{
    if(f.name.endsWith('.json')){
      rows = JSON.parse(text);
    }else{
      rows = parseCSV(text);
    }
  }catch(e){
    alert('อ่านไฟล์ไม่สำเร็จ: ' + e.message);
    return;
  }
  if(!Array.isArray(rows) || rows.length === 0){ alert('ไม่พบข้อมูลนำเข้า'); return }
  const batch = writeBatch(db);
  rows.forEach(r => {
    if(!r.class) return;
    const ref = doc(db, 'disease_advice', r.class);
    batch.set(ref, { tips: r.tips || [], fertilizer: r.fertilizer || [] }, { merge: true });
  });
  await batch.commit();
  alert('อัปโหลดฐานข้อมูลสำเร็จ');
});

function parseCSV(text){
  // very simple CSV: class,tips (| separated),fertilizer (| separated)
  const lines = text.split(/\r?\n/).filter(Boolean);
  const header = lines.shift().split(',').map(h => h.trim());
  const idxClass = header.indexOf('class');
  const idxTips = header.indexOf('tips');
  const idxFert = header.indexOf('fertilizer');
  const out = [];
  for(const line of lines){
    const parts = line.split(','); // naive split; for robust use a CSV library
    out.push({
      class: (parts[idxClass]||'').trim(),
      tips: (parts[idxTips]||'').split('|').map(s=>s.trim()).filter(Boolean),
      fertilizer: (parts[idxFert]||'').split('|').map(s=>s.trim()).filter(Boolean),
    });
  }
  return out;
}

/** ==============================
 * Local fallback advice
 =============================== */
const LOCAL_TIPS = {
  'Anthracnose': { tips:['ตัดแต่งใบที่เป็นโรค','พ่นคอปเปอร์','ลดความชื้น'], fertilizer:['NPK 15-15-15','โพแทสเซียมซัลเฟต'] },
  'LeafBlight': { tips:['กำจัดเศษใบ','พ่นแมนโคเซบ'], fertilizer:['NPK 13-13-21'] },
};
