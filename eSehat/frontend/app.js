// frontend/app.js — Wizard + API integration with resume support
const API = "http://127.0.0.1:8000";
const DEFAULT_DISEASES = ["diabetes","heart","kidney","liver","stroke","breast_cancer"];

const DISEASE_NAMES = {
  diabetes: "Diabetes",
  heart: "Heart Disease",
  kidney: "Chronic Kidney Disease",
  breast_cancer: "Breast Cancer",
  liver: "Liver Disease",
  stroke: "Stroke",
};

const STORAGE_RESULTS_KEY   = "triageResults";
const STORAGE_FEATURES_KEY  = "triageFeatures";
const STORAGE_STEP_KEY      = "wizardStep";
const STORAGE_SELECTED_KEY  = "wizardSelected";

const state = {
  meta: {},
  selected: new Set(DEFAULT_DISEASES),
  step: 0, // 0..5
};

// ------------ helpers ------------
function el(html){
  const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild;
}
async function fetchMeta(){
  try {
    const res = await fetch(`${API}/api/v1/meta/diseases`);
    if (!res.ok) throw new Error("meta failed");
    return await res.json();
  } catch {
    return {};
  }
}
function saveState(){
  try {
    localStorage.setItem(STORAGE_STEP_KEY, String(state.step));
    localStorage.setItem(STORAGE_SELECTED_KEY, JSON.stringify(Array.from(state.selected)));
    localStorage.setItem(STORAGE_FEATURES_KEY, JSON.stringify(collectFeatures()));
  } catch {}
}
function restoreStateIfAny(){
  const params = new URL(location.href).searchParams;
  const resume = params.get("resume") === "1";

  // Restore selected diseases
  try {
    const savedSel = JSON.parse(localStorage.getItem(STORAGE_SELECTED_KEY) || "[]");
    if (Array.isArray(savedSel) && savedSel.length) {
      state.selected = new Set(savedSel);
    }
  } catch {}

  // Pre-fill inputs
  try {
    const features = JSON.parse(localStorage.getItem(STORAGE_FEATURES_KEY) || "{}");
    for (const id of Object.keys(features)){
      // segmented radio?
      const seg = document.querySelector(`input[name="${id}"][value="${features[id]}"]`);
      if (seg) { seg.checked = true; continue; }
      // numeric input?
      const node = document.getElementById(id);
      if (node) node.value = features[id];
    }
  } catch {}

  // Resume step if resume flag OR saved step exists
  const savedStep = Number(localStorage.getItem(STORAGE_STEP_KEY) || "0");
  if (resume || savedStep > 0) {
    setStep(savedStep);
  } else {
    setStep(0);
  }
}
function setStep(n){
  state.step = Math.max(0, Math.min(5, n));
  document.querySelectorAll(".step-pane").forEach(sec => {
    const s = Number(sec.dataset.step);
    sec.hidden = (s !== state.step);
  });
  // Hide results while user is still filling steps
  if (state.step < 5) {
    const rs = document.getElementById("resultsSection");
    if (rs) rs.hidden = true;
  }
  // progress UI
  const steps = document.querySelectorAll(".progress-steps .step");
  steps.forEach(st => {
    const sidx = Number(st.dataset.step);
    st.classList.toggle("active", sidx === state.step);
    st.classList.toggle("done", sidx < state.step);
  });
  const pct = (state.step / 5) * 100;
  const bar = document.getElementById("progressBar");
  if (bar) bar.style.width = `${pct}%`;

  // persist after visual update
  saveState();
}
function selectedNames(){
  return Array.from(state.selected).map(id => state.meta[id]?.name || DISEASE_NAMES[id] || id);
}

// ------------ disease selection ------------
function renderDiseaseList(){
  const list = document.getElementById("disease-list");
  if (!list) return;
  list.innerHTML = "";
  const ids = Object.keys(state.meta).length ? Object.keys(state.meta) : DEFAULT_DISEASES;
  ids.forEach(id => {
    const name = state.meta[id]?.name || DISEASE_NAMES[id] || id;
    const pill = el(`<button class="pill ${state.selected.has(id)?'active':''}" data-id="${id}" type="button">${name}</button>`);
    pill.addEventListener("click", () => {
      if (state.selected.has(id)) state.selected.delete(id);
      else state.selected.add(id);
      pill.classList.toggle("active");
      saveState();
    });
    list.appendChild(pill);
  });
}

// ------------ data collection & validation ------------
const INPUT_IDS = [
  // personal
  "age","sex","smoker",
  // vitals (step 3)
  "bmi","bp","glucose","insulin","cholesterol",
  "sodium","potassium","hemoglobin",
  "max_hr","exercise","hypertension","heart_disease",
  // labs & tumor (step 4)
  "bilirubin","alk_phosphate","sgpt","sgot","total_proteins","albumin","creatinine",
  "radius_mean","texture_mean","smoothness_mean","compactness_mean","concavity_mean"
];

function collectFeatures(){
  const f = {};
  INPUT_IDS.forEach(id => {
    const seg = document.querySelector(`input[name="${id}"]:checked`);
    if (seg) { const val = Number(seg.value); if (!Number.isNaN(val)) f[id] = val; return; }
    const node = document.getElementById(id);
    if (!node) return;
    const v = node.value?.trim?.() ?? "";
    if (v !== "") f[id] = Number(v);
  });
  return f;
}

function missingRequired(features){
  const misses = [];
  for (const d of state.selected){
    const fields = state.meta[d]?.fields || [];
    const req = fields.filter(x => x.required).map(x => x.name);
    const missing = req.filter(name => features[name] === undefined);
    if (missing.length) misses.push({ disease: d, missing });
  }
  return misses;
}

// ------------ results rendering ------------
function renderResults(payload){
  const rs = document.getElementById("resultsSection");
  const box = document.getElementById("results");
  if (!box || !rs) return;

  box.innerHTML = "";
  (payload.results || []).forEach(r => {
    const pct = Math.round(r.prob * 100);
    const a = document.createElement("a");
    a.className = "result-link";
    a.href = `disease.html?d=${encodeURIComponent(r.disease)}`;
    a.innerHTML = `
      <div class="result">
        <div class="title">${DISEASE_NAMES[r.disease] || r.disease}</div>
        <div class="bar ${r.label}"><span style="width:${pct}%"></span></div>
        <div class="kv">Probability: ${pct}% • <span class="badge ${r.label}">${r.label}</span></div>
        <div class="kv">Reasons: ${r.reasons.join(", ")}</div>
        <div class="kv">Next steps: ${r.next_steps.join("; ")}</div>
      </div>
    `;
    box.appendChild(a);
  });

  if ((payload.results || []).length === 0){
    box.innerHTML = `<div class="kv" style="color:var(--muted)">No results produced.</div>`;
  }

  rs.hidden = false;
  rs.scrollIntoView({ behavior: "smooth" });
  saveState();
}

// ------------ event wiring ------------
function wireNav(){
  const startBtn = document.getElementById("startBtn");
  if (startBtn) {
    startBtn.addEventListener("click", (e) => { e.preventDefault(); setStep(1); });
  }

  document.querySelectorAll("[data-action='back']").forEach(b => {
    b.addEventListener("click", (e) => { e.preventDefault(); setStep(state.step - 1); });
  });

  document.querySelectorAll("[data-action='next']").forEach(b => {
    b.addEventListener("click", (e) => {
      e.preventDefault();
      if (state.step === 1 && state.selected.size === 0){
        alert("Pick at least one disease to continue.");
        return;
      }
      if (state.step === 4){ // moving to Review
        const features = collectFeatures();
        buildReview(features);
      }
      setStep(state.step + 1);
    });
  });

  const submit = document.getElementById("submitBtn");
  if (submit) submit.addEventListener("click", async (e) => {
    e.preventDefault();
    const diseases = Array.from(state.selected);
    const features = collectFeatures();

    const misses = missingRequired(features);
    if (misses.length){
      const lines = misses.map(m => {
        const name = state.meta[m.disease]?.name || DISEASE_NAMES[m.disease] || m.disease;
        return `• ${name}: ${m.missing.join(", ")}`;
      }).join("\n");
      alert("Missing required inputs for:\n" + lines + "\n\nPlease fill them in the previous steps.");
      return;
    }

    try {
      const res = await fetch(`${API}/api/v1/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diseases, features })
      });
      const json = await res.json();
      if (!res.ok){
        console.error("Prediction error:", json);
        alert("Prediction error. See console for details.");
        return;
      }
      // persist for details page + resume
      localStorage.setItem(STORAGE_RESULTS_KEY, JSON.stringify(json.results || []));
      localStorage.setItem(STORAGE_FEATURES_KEY, JSON.stringify(features || {}));
      saveState();

      renderResults(json);
    } catch (err){
      console.error(err);
      alert("Network error. Is the backend running at 127.0.0.1:8000?");
    }
  });

  // Keep state if user navigates away (e.g., to disease.html)
  window.addEventListener("beforeunload", saveState);
}

// ------------ init (after DOM ready) ------------
document.addEventListener("DOMContentLoaded", async () => {
  try {
    state.meta = await fetchMeta();
  } catch {
    state.meta = {};
  }

  // Try preloading selected set before rendering pills
  try {
    const savedSel = JSON.parse(localStorage.getItem(STORAGE_SELECTED_KEY) || "[]");
    if (Array.isArray(savedSel) && savedSel.length) {
      state.selected = new Set(savedSel);
    }
  } catch {}

  renderDiseaseList();
  wireNav();
  restoreStateIfAny();
});

// ------------ pretty review ------------
function prettyValue(name, value){
  if (["sex","smoker","exercise","hypertension","heart_disease"].includes(name)){
    if (name === "sex") return value === 1 ? "Male" : "Female";
    return value === 1 ? "Yes" : "No";
  }
  return String(value);
}

function prettyLabel(k){
  return k.replaceAll('_',' ').replace(/\b\w/g, c => c.toUpperCase());
}
function unitForField(name){
  const skip = ["sex","smoker","exercise","hypertension","heart_disease"];
  if (skip.includes(name)) return "";
  for (const d of Object.keys(state.meta || {})){
    const f = (state.meta[d]?.fields || []).find(x => x.name === name);
    if (f && f.unit) return ` ${f.unit}`;
  }
  return "";
}

function buildReview(features){
  const rd = document.getElementById("reviewDiseases");
  const tbody = document.getElementById("reviewTbody");
  if (rd) rd.innerHTML = `<strong>Diseases:</strong> ${selectedNames().join(", ") || "None"}`;
  if (!tbody) return;

  const entries = Object.entries(features);
  entries.sort((a,b) => prettyLabel(a[0]).localeCompare(prettyLabel(b[0])));

  const rows = entries.map(([k,v]) => {
    const show = prettyValue(k, v);
    const unit = unitForField(k);
    return `<tr><td>${prettyLabel(k)}</td><td>${show}${unit}</td></tr>`;
  });

  tbody.innerHTML = rows.length
    ? rows.join("")
    : `<tr><td colspan="2" style="color:var(--muted)">No inputs provided yet.</td></tr>`;

  saveState();
}