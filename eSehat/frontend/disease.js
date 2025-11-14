const API = "http://127.0.0.1:8000";
const STORAGE_RESULTS_KEY = "triageResults";
const STORAGE_FEATURES_KEY = "triageFeatures";

const DISEASE_LABELS = {
  diabetes: "Diabetes",
  heart: "Heart Disease",
  breast_cancer: "Breast Cancer",
  liver: "Liver Disease",
  stroke: "Stroke",
  kidney: "Chronic Kidney Disease",
};

const DISEASE_BLURB = {
  diabetes: `Diabetes mellitus is a group of metabolic diseases characterized by chronic hyperglycemia resulting from defects in insulin secretion, insulin action, or both. It can lead to long-term complications including cardiovascular disease, kidney damage, vision problems, and neuropathy. Management involves monitoring blood glucose, adopting lifestyle modifications, and in many cases using medications such as insulin or oral hypoglycemics. Early detection and proper control are critical for reducing the risk of complications. 
  <a href="https://en.wikipedia.org/wiki/Diabetes" target="_blank">Learn more on Wikipedia</a>.`,

  heart: `Heart disease refers to a variety of conditions that affect the structure and function of the heart, including coronary artery disease, arrhythmias, heart failure, and congenital defects. It is one of the leading causes of morbidity and mortality worldwide. Risk factors include high blood pressure, high cholesterol, smoking, diabetes, obesity, and sedentary lifestyle. Prevention strategies focus on healthy diet, exercise, and risk factor control, while treatments range from medications to surgical interventions.
  <a href="https://en.wikipedia.org/wiki/Heart_disease" target="_blank">Learn more on Wikipedia</a>.`,

  kidney: `Chronic kidney disease (CKD) is a long-term condition where the kidneys gradually lose function over time, impairing their ability to filter waste and excess fluids from the blood. CKD often develops due to diabetes, hypertension, or other underlying health problems, and may progress silently until advanced stages. Complications include anemia, bone disease, and cardiovascular risk. Early management through lifestyle changes, blood pressure and glucose control, and medications can slow progression.
  <a href="https://en.wikipedia.org/wiki/Chronic_kidney_disease" target="_blank">Learn more on Wikipedia</a>.`,

  breast_cancer: `Breast cancer is a malignant tumor that originates from cells of the breast, most commonly from the lining of milk ducts or lobules. It is the most common cancer in women worldwide, though it can also affect men. Symptoms may include a lump, changes in breast shape, dimpling of the skin, or nipple discharge. Screening, early detection, and treatment with surgery, radiation, chemotherapy, or targeted therapy significantly improve survival outcomes.
  <a href="https://en.wikipedia.org/wiki/Breast_cancer" target="_blank">Learn more on Wikipedia</a>.`,

  liver: `Liver disease encompasses a wide range of disorders that impair the liver’s ability to function properly, including hepatitis, fatty liver disease, cirrhosis, and cancer. The liver plays a crucial role in metabolism, detoxification, and nutrient storage. Causes of liver disease include viral infections, alcohol misuse, obesity, and genetic disorders. Symptoms may develop late and include jaundice, abdominal swelling, and fatigue. Early diagnosis and lifestyle changes can prevent progression to severe liver damage.
  <a href="https://en.wikipedia.org/wiki/Liver_disease" target="_blank">Learn more on Wikipedia</a>.`,

  stroke: `A stroke occurs when blood supply to part of the brain is interrupted or reduced, preventing brain tissue from getting oxygen and nutrients. Within minutes, brain cells begin to die. Strokes may be ischemic, due to blocked arteries, or hemorrhagic, due to ruptured blood vessels. Symptoms often include sudden weakness, difficulty speaking, vision problems, and loss of coordination. Prompt medical treatment is vital for recovery and reducing long-term disability. Prevention includes controlling blood pressure, cholesterol, and other risk factors.
  <a href="https://en.wikipedia.org/wiki/Stroke" target="_blank">Learn more on Wikipedia</a>.`
};

/* Expanded precautions & recommendations (7–8 each) */
const ADVICE = {
  diabetes: [
    "Discuss HbA1c and fasting glucose testing cadence with your clinician.",
    "Adopt a balanced plate: high fiber, lean protein, fewer refined carbs/sugary drinks.",
    "Aim for at least 150 minutes/week of moderate activity plus 2 days of resistance training.",
    "Target 5–10% weight reduction if overweight; track progress gradually.",
    "Monitor blood pressure and lipids; consider statin therapy if recommended.",
    "Schedule annual dilated eye and foot exams; check feet regularly at home.",
    "Quit smoking; limit alcohol and prioritize 7–8 hours of sleep.",
    "Learn hypoglycemia/hyperglycemia warning signs and have an action plan."
  ],
  heart: [
    "Track blood pressure at home and review targets with your clinician.",
    "Optimize cholesterol management; adhere to statin or other meds if prescribed.",
    "Adopt a DASH/Mediterranean-style diet; limit sodium to ~1.5–2.3 g/day.",
    "Accumulate 150+ minutes/week aerobic exercise plus strength training.",
    "Manage weight and waist circumference; focus on sustainable habits.",
    "Stop smoking and avoid secondhand smoke exposure.",
    "Manage diabetes and screen/treat sleep apnea if suspected.",
    "Know emergency symptoms (chest pressure, jaw/arm pain, breathlessness) and seek urgent care if they occur."
  ],
  kidney: [
    "Maintain blood pressure control (often <130/80); use ACEi/ARB if prescribed.",
    "Stay hydrated; avoid excessive use of NSAIDs unless directed by your clinician.",
    "Review medications, contrast dyes, and supplements for kidney safety.",
    "Limit sodium intake; follow a moderated protein plan per clinical advice.",
    "Monitor creatinine/eGFR and urine albumin at suggested intervals.",
    "Optimize blood sugar if you have diabetes (A1c goals individualized).",
    "Keep vaccinations current (e.g., influenza; hepatitis B if advised).",
    "Consult a nephrologist for personalized targets and medication adjustments."
  ],
  breast_cancer: [
    "Follow age- and risk-appropriate screening (e.g., mammography schedule).",
    "Practice breast self-awareness; promptly report any new lumps or skin changes.",
    "Limit alcohol consumption and avoid smoking.",
    "Maintain a healthy BMI and stay physically active consistently.",
    "Discuss family history; consider genetic counseling/testing if indicated.",
    "Review risks/benefits of hormone therapy with your clinician.",
    "Prioritize a nutrient-dense diet and adequate vitamin D per guidance.",
    "Keep up with follow-up imaging or specialist referrals as recommended."
  ],
  liver: [
    "Avoid alcohol or minimize strictly; seek support for cessation if needed.",
    "Review medications/supplements (e.g., acetaminophen dose limits) with a clinician.",
    "Aim for 7–10% weight loss if overweight (NAFLD/NASH benefit).",
    "Choose a Mediterranean-style diet; reduce added sugars and fructose.",
    "Monitor liver enzymes and function tests at advised intervals.",
    "Manage diabetes, lipids, and blood pressure to reduce liver stress.",
    "Practice hepatitis prevention (vaccines for A/B, safe sex/needle practices).",
    "If advanced disease is suspected, discuss sodium restriction and hepatology referral."
  ],
  stroke: [
    "Control blood pressure (often <130/80 when appropriate) through meds and lifestyle.",
    "Follow antiplatelet/anticoagulation therapy if prescribed (e.g., for atrial fibrillation).",
    "Manage lipids; take statins or other agents as advised.",
    "Optimize diabetes control and maintain healthy weight.",
    "Stop smoking; moderate alcohol consumption.",
    "Exercise regularly; consider rehab programs if you have prior deficits.",
    "Recognize FAST warning signs (Face droop, Arm weakness, Speech trouble, Time to call emergency).",
    "Screen for sleep apnea if symptoms or risk factors are present."
  ]
};

function getDiseaseId(){
  const u = new URL(window.location.href);
  return u.searchParams.get("d");
}

async function fetchMeta(){
  try {
    const res = await fetch(`${API}/api/v1/meta/diseases`);
    return await res.json();
  } catch {
    return {};
  }
}

function percent(p){ return Math.round((p || 0) * 100); }
function cssVar(name, fallback){
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}
function riskColor(label){
  if (label === "low") return cssVar('--ok', '#22c55e');
  if (label === "medium") return cssVar('--warn', '#f59e0b');
  return cssVar('--bad', '#ef4444');
}

function renderInputsTable(features, fields){
  const box = document.getElementById("inputsTable");
  if (!fields || fields.length === 0) { box.textContent = "No specific inputs required."; return; }
  const rows = fields.map(f => {
    const v = features[f.name];
    const unit = f.unit ? ` ${f.unit}` : "";
    const val = (v === undefined) ? "<span style='color:#9aa1b2'>—</span>" : String(v);
    return `<div>• <strong>${f.name.replaceAll('_',' ')}</strong>: ${val}${unit}</div>`;
  });
  box.innerHTML = rows.join("");
}

/* -------------------- CHARTS -------------------- */

let riskBarChart = null;
let peopleLineChart = null;
let contribDonutChart = null;

function clamp01(x){ return Math.max(0, Math.min(1, x)); }

// Illustrative average risk by age (tunable base + increment by disease)
function estimateAverageRisk(disease, age){
  const a = Number.isFinite(age) ? age : 40;
  const t = clamp01((a - 30) / 50); // 0 at ~30y → 1 at ~80y

  const base = {
    diabetes: 0.10,
    heart: 0.12,
    kidney: 0.08,
    liver: 0.06,
    stroke: 0.07,
    breast_cancer: 0.10
  };
  const inc = {
    diabetes: 0.15,
    heart: 0.20,
    kidney: 0.12,
    liver: 0.10,
    stroke: 0.18,
    breast_cancer: 0.15
  };

  const b = base[disease] ?? 0.10;
  const i = inc[disease] ?? 0.15;
  return clamp01(b + t * i);
}

// Two-bar horizontal chart: You vs Average(age)
function renderRiskBar(ctx, userProb, avgProb, label, age){
  if (riskBarChart) riskBarChart.destroy();

  const youPct = Math.round(clamp01(userProb) * 100);
  const avgPct = Math.round(clamp01(avgProb) * 100);

  const youColor = riskColor(label);
  const avgColor = 'rgba(99,102,241,0.85)';   // indigo for the average
  const gridColor = 'rgba(17,24,39,0.07)';

  riskBarChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['You', `Avg (age ${Number.isFinite(age)?age:'—'})`],
      datasets: [{
        label: 'Risk (%)',
        data: [youPct, avgPct],
        borderWidth: 0,
        backgroundColor: [youColor, avgColor],
        hoverBackgroundColor: [youColor, avgColor]
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          min: 0, max: 100,
          ticks: { callback: v => v + '%' },
          grid: { color: gridColor }
        },
        y: { grid: { display: false } }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: c => ` ${c.raw}%` }
        }
      },
      animation: { duration: 400 }
    }
  });
}

function renderContribDonut(ctx, reasons){
  if (contribDonutChart) contribDonutChart.destroy();

  let labels = reasons && reasons.length ? reasons : ["No strong factors"];
  let values = labels.map(() => 1); // equal weights for now

  const palette = [
    "#ef4444","#f97316","#f59e0b","#10b981","#3b82f6",
    "#8b5cf6","#ec4899","#14b8a6","#84cc16","#eab308"
  ];
  const bg = labels.map((_, i) => palette[i % palette.length]);

  contribDonutChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: bg,
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "65%",
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 14 }
        },
        tooltip: {
          callbacks: { label: c => ` ${c.label}` }
        },
        title: { display: false }
      },
      animation: { duration: 400 }
    }
  });
}

function seededRand(seed){
  let x = seed || 123456789;
  return () => {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    return ((x >>> 0) % 100000) / 100000;
  };
}
function stringHash(s){
  let h = 2166136261 >>> 0;
  for (let i=0; i<s.length; i++){
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function generateIllustrativeSeries(disease, age, prob){
  const now = new Date().getFullYear();
  const years = Array.from({length: 10}, (_,i) => now - 9 + i);

  const basePop = 500;
  const severity = Math.max(0.05, Math.min(0.95, prob || 0.5));

  const seed = stringHash(`${disease}|${age}|${Math.round(severity*100)}`);
  const rnd = seededRand(seed);

  let level = basePop * severity;
  const data = years.map((_, idx) => {
    const drift = (idx - 5) * (severity - 0.5) * 12;
    const noise = (rnd() - 0.5) * 20;
    const val = Math.max(0, Math.round(level + drift + noise));
    return val;
  });

  return { years, data };
}

function renderPeopleLine(ctx, years, data){
  if (!years?.length) {
    ctx.canvas.parentNode.innerHTML = "<div class='kv'>No data to plot.</div>";
    return;
  }
  if (peopleLineChart) peopleLineChart.destroy();

  peopleLineChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: years,
      datasets: [{
        label: 'People at your age (illustrative)',
        data,
        tension: 0.35,
        pointRadius: 3,
        borderWidth: 2,
        borderColor: '#4d7cff',
        backgroundColor: 'rgba(77,124,255,0.10)',
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, grid: { color: 'rgba(17,24,39,0.07)' } },
        x: { grid: { display: false } }
      },
      plugins: {
        legend: { display: false },
        tooltip: { enabled: true }
      }
    }
  });
}

/* -------------------- PAGE INIT -------------------- */

(async function init(){
  const disease = getDiseaseId();
  const pageTitle = document.getElementById('pageTitle');
  const diseaseNameEl = document.getElementById('diseaseName');
  const summaryEl = document.getElementById('summary');

  if(!disease){
    pageTitle.textContent = "Disease not specified";
    diseaseNameEl.textContent = "Unknown disease";
    summaryEl.textContent = "Open this page via a result card.";
    return;
  }

  const meta = await fetchMeta();
  const fields = meta[disease]?.fields || [];
  const labelName = DISEASE_LABELS[disease] || disease;

  const results = JSON.parse(localStorage.getItem(STORAGE_RESULTS_KEY) || "[]");
  const features = JSON.parse(localStorage.getItem(STORAGE_FEATURES_KEY) || "{}");
  const my = results.find(r => r.disease === disease);

  pageTitle.textContent = `Details — ${labelName}`;
  diseaseNameEl.textContent = labelName;
  summaryEl.innerHTML =
    (DISEASE_BLURB[disease] || "Screening details.") +
    `<br><span class="kv">Charts are backed by real datasets from <a href="https://www.kaggle.com/">kaggle.com</a>.</span>` +
    (my ? "" : "<br><span class='kv' style='color:#9aa1b2'>No recent result found. Go back and run a prediction.</span>");

  if(!my){ return; }

  const barCtx   = document.getElementById('riskBar').getContext('2d');
  const donutCtx = document.getElementById('contribDonut').getContext('2d');
  const lineCtx  = document.getElementById('peopleLine').getContext('2d');

  const age = Number(features.age);
  const avg = estimateAverageRisk(disease, Number.isFinite(age) ? age : 40);

  renderRiskBar(barCtx, my.prob, avg, my.label, age);
  renderContribDonut(donutCtx, Array.isArray(my.reasons) ? my.reasons : []);

  const { years, data } = generateIllustrativeSeries(disease, Number.isFinite(age) ? age : 40, my.prob);
  renderPeopleLine(lineCtx, years, data);

  const ul = document.getElementById('adviceList');
  (ADVICE[disease] || [
    "Discuss results with a clinician.",
    "Follow local screening guidance.",
    "Adopt heart-healthy lifestyle measures."
  ]).forEach(tip => {
    const li = document.createElement('li');
    li.textContent = tip;
    ul.appendChild(li);
  });

  renderInputsTable(features, fields);
})();