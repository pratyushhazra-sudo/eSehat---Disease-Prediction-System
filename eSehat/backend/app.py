"""
FastAPI backend for Multi-Disease Triage
- Predicts risk for: diabetes, heart, kidney, breast_cancer, liver, stroke
- Loads sklearn Pipelines from backend/models/{disease}_model.pkl
- Uses backend/meta/diseases.json to determine feature names and order
- Returns probability, risk label, reasons, and next steps
"""

from __future__ import annotations
import json
import logging
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np
import pandas as pd
import joblib
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# ---------------------------- Paths & Logging ----------------------------
BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
META_DIR = BASE_DIR / "meta"

logger = logging.getLogger("disease-triage")
logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

# --------------------------- Load JSON Helpers ---------------------------
def load_json_safe(path: Path, fallback):
    try:
        with path.open("r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        logger.warning(f"Failed loading {path.name}: {e}. Using fallback.")
        return fallback

DISEASE_META: Dict = load_json_safe(META_DIR / "diseases.json", {})
THRESHOLDS: Dict[str, float] = load_json_safe(
    META_DIR / "thresholds.json", {"low": 0.33, "medium": 0.66}
)

LOW = float(THRESHOLDS.get("low", 0.33))
MED = float(THRESHOLDS.get("medium", 0.66))

# ------------------------------ Model Load ------------------------------
ALL_DISEASES = ["diabetes", "heart", "kidney", "breast_cancer", "liver", "stroke"]
LOADED: Dict[str, object] = {}


def load_models():
    loaded = 0
    for d in ALL_DISEASES:
        p = MODELS_DIR / f"{d}_model.pkl"
        if p.exists():
            try:
                LOADED[d] = joblib.load(p)
                loaded += 1
            except Exception as e:
                logger.error(f"Failed to load model for {d}: {e}")
        else:
            logger.info(f"No model found for {d} at {p}")
    logger.info(f"Models loaded: {loaded} / {len(ALL_DISEASES)}")


load_models()

# ----------------------------- Pydantic I/O -----------------------------
class PredictionRequest(BaseModel):
    diseases: Optional[List[str]] = Field(default=None, description="Subset to score; defaults to all loaded")
    features: Dict[str, float] = Field(default_factory=dict)


class SingleResult(BaseModel):
    disease: str
    prob: float
    label: str
    reasons: List[str]
    next_steps: List[str]


class PredictionResponse(BaseModel):
    results: List[SingleResult]


# ------------------------------ Utilities -------------------------------
def extract_fields(disease: str) -> List[str]:
    return [f["name"] for f in DISEASE_META.get(disease, {}).get("fields", [])]


def get_risk_label(prob: float) -> str:
    if prob < LOW:
        return "low"
    if prob < MED:
        return "medium"
    return "high"


DEFAULT_NEXT_STEPS: Dict[str, List[str]] = {
    "diabetes": ["Consult a physician", "Consider HbA1c test", "Lifestyle and diet changes"],
    "heart": ["Consult a cardiologist", "ECG/Stress test if advised", "Improve activity & diet"],
    "kidney": ["Consult a nephrologist", "Serum creatinine/eGFR test", "Hydration & BP control"],
    "breast_cancer": ["Consult a specialist", "Diagnostic imaging as advised", "Follow screening guidance"],
    "liver": ["Consult a physician", "LFT (liver function tests)", "Avoid alcohol, monitor meds"],
    "stroke": ["Seek clinical evaluation", "Manage BP, glucose, lipids", "Lifestyle risk reduction"],
}


def rule_reasons(disease: str, f: Dict[str, float]) -> List[str]:
    """Simple human-friendly reason phrases as a safe fallback."""
    r: List[str] = []
    g = f.get("glucose")
    if g is not None and g >= 126 and disease in ("diabetes", "stroke"):
        r.append("High fasting glucose")
    bmi = f.get("bmi")
    if bmi is not None and bmi >= 30 and disease in ("diabetes", "heart", "stroke"):
        r.append("Elevated BMI")
    bp = f.get("bp")
    if bp is not None and bp >= 140 and disease in ("heart", "kidney", "stroke"):
        r.append("High blood pressure")
    chol = f.get("cholesterol")
    if chol is not None and chol >= 240 and disease == "heart":
        r.append("High cholesterol")
    crt = f.get("creatinine")
    if crt is not None and crt >= 1.3 and disease == "kidney":
        r.append("Elevated creatinine")
    if disease == "liver":
        bilirubin = f.get("bilirubin")
        if bilirubin is not None and bilirubin > 1.2:
            r.append("Elevated bilirubin")
    return (r[:3] or ["Multiple risk factors suspected"])


def linear_top_contributors(pipeline, names: List[str], row_vector: np.ndarray, top_k: int = 3):
    """If final estimator exposes coef_, estimate standardized contributions = coef * value."""
    try:
        est = pipeline[-1]
        if not hasattr(est, "coef_"):
            return None
        coefs = np.ravel(est.coef_)
        vals = np.ravel(row_vector)
        scores = coefs * vals
        idx = np.argsort(-scores)[:top_k]
        phrases = []
        for i in idx:
            name = names[i] if i < len(names) else f"f{i}"
            direction = "high" if vals[i] >= 0 else "low"
            phrases.append(f"{name.replace('_',' ').title()} ({direction})")
        return phrases
    except Exception:
        return None


# --------------------------------- App ----------------------------------
app = FastAPI(title="Disease Triage API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"status": "ok", "docs": "/docs", "health": "/health"}


@app.get("/debug/models")
def debug_models():
    return {"loaded": list(LOADED.keys()), "thresholds": THRESHOLDS, "meta_keys": list(DISEASE_META.keys())}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/v1/meta/diseases")
def meta_diseases():
    return DISEASE_META


@app.post("/api/v1/predict", response_model=PredictionResponse)
def predict(req: PredictionRequest):
    diseases = req.diseases or list(LOADED.keys())
    results: List[Dict] = []
    errors: List[Dict] = []

    if not diseases:
        raise HTTPException(status_code=400, detail="No diseases requested and no models loaded.")

    for d in diseases:
        model = LOADED.get(d)
        if model is None:
            errors.append({"disease": d, "error": "model_not_loaded"})
            continue

        fields = extract_fields(d)
        ordered = [req.features.get(name, None) for name in fields]
        df = pd.DataFrame([ordered], columns=fields)

        try:
            prob = float(model.predict_proba(df)[0][1])
        except Exception as e:
            errors.append({"disease": d, "error": str(e)})
            continue

        label = get_risk_label(prob)

        contrib = None
        try:
            if hasattr(model, "named_steps") and "pre" in model.named_steps:
                Z = model.named_steps["pre"].transform(df)
                contrib = linear_top_contributors(model, fields, Z)
        except Exception:
            pass

        reasons = contrib or rule_reasons(d, req.features)

        results.append({
            "disease": d,
            "prob": prob,
            "label": label,
            "reasons": reasons[:3],
            "next_steps": DEFAULT_NEXT_STEPS.get(d, []),
        })

    if not results:
        raise HTTPException(status_code=400, detail={"msg": "No predictions produced", "errors": errors})

    return {"results": results}

#uvicorn backend.app:app --reload