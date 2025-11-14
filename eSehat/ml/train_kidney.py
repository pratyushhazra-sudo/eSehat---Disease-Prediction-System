# ml/train_kidney.py
from __future__ import annotations

import argparse
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, f1_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

# ---------------------------------------------------
# Paths
# ---------------------------------------------------
HERE = Path(__file__).resolve().parent  # .../ml
ROOT = HERE.parent                       # project root
DATA_DIR = ROOT / "data"
BACKEND_DIR = ROOT / "backend"
MODELS_DIR = BACKEND_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
OUT_PATH = MODELS_DIR / "kidney_model.pkl"

# ---------------------------------------------------
# Helpers
# ---------------------------------------------------
def resolve_columns(df: pd.DataFrame, aliases: Dict[str, List[str]]) -> Dict[str, str]:
    """Map canonical names -> actual DF columns, tolerant to case/underscores/spaces."""
    norm = {c: "".join(str(c).lower().split()) for c in df.columns}
    inv = {v: k for k, v in norm.items()}
    out: Dict[str, str] = {}
    for canonical, opts in aliases.items():
        for opt in opts:
            key = "".join(opt.lower().split())
            if key in inv:
                out[canonical] = inv[key]
                break
    return out

def coerce_numeric(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series.replace(["?", "NA", "N/A", "nan", "", "NULL"], np.nan), errors="coerce")

def normalize_token(x: str) -> str:
    # normalize label tokens for matching
    return "".join(str(x).strip().lower().split())

def try_detect_target(df: pd.DataFrame, preferred: Optional[str] = None) -> Tuple[str, pd.Series]:
    """Return (column_name, mapped_binary_series). Raise if impossible."""
    if preferred and preferred in df.columns:
        col = preferred
        ser = df[col]
        mapped = map_labels_to_binary(ser)
        if mapped.notna().any():
            return col, mapped
        # fall through to auto if mapping failed

    # priority: columns that look like 'class', 'classification', 'ckd', 'target', 'outcome'
    candidates_priority = []
    for c in df.columns:
        t = normalize_token(c)
        if any(k in t for k in ["class", "classification", "ckd", "target", "outcome", "label"]):
            candidates_priority.append(c)

    # general candidates: few unique values (<=10) and not all unique
    def good_candidate(s: pd.Series) -> bool:
        nunique = s.astype(str).str.strip().str.lower().nunique(dropna=True)
        return 1 < nunique <= 10

    # first, priority ones
    for c in candidates_priority:
        mapped = map_labels_to_binary(df[c])
        if mapped.notna().any():
            return c, mapped

    # otherwise any low-cardinality column we can map
    for c in df.columns:
        if good_candidate(df[c]):
            mapped = map_labels_to_binary(df[c])
            if mapped.notna().any():
                return c, mapped

    raise ValueError("Could not auto-detect a usable target column. "
                     "Pass --target <column_name> and optionally --pos/--neg.")

def map_labels_to_binary(series: pd.Series,
                         pos_labels: Optional[List[str]] = None,
                         neg_labels: Optional[List[str]] = None) -> pd.Series:
    """
    Map common CKD labels to {0,1}. Leaves unknowns as NaN (caller will drop).
    - 'ckd', 'yes', 'present', '1', 'abnormal'  => 1
    - 'notckd', 'no', 'absent', '0', 'normal'   => 0
    Can override sets via pos_labels/neg_labels.
    """
    s = series.astype(str).fillna("").map(normalize_token)

    if pos_labels is not None:
        pos = {normalize_token(x) for x in pos_labels}
    else:
        pos = {"ckd", "yes", "present", "1", "true", "abnormal", "pos", "positive"}

    if neg_labels is not None:
        neg = {normalize_token(x) for x in neg_labels}
    else:
        neg = {"notckd", "no", "absent", "0", "false", "normal", "neg", "negative", "nonckd", "non-ckd"}

    # numeric 0/1 get caught above; but ensure pure digits work
    def to_bin(tok: str) -> Optional[int]:
        if tok in pos: return 1
        if tok in neg: return 0
        # Sometimes values like "ckd\t" or "ckd?" slip through; try startswith
        if tok.startswith("ckd"): return 1
        if tok.startswith("notckd"): return 0
        # Sometimes 'normal'/'abnormal' in clinical columns
        if tok.startswith("abnorm"): return 1
        if tok.startswith("norm"): return 0
        # numeric strings
        if tok.isdigit():
            if tok == "1": return 1
            if tok == "0": return 0
        return None

    mapped = s.map(to_bin)
    return mapped

def prepare_dataset(df: pd.DataFrame,
                    target_col: Optional[str],
                    pos_labels: Optional[List[str]],
                    neg_labels: Optional[List[str]]) -> Tuple[pd.DataFrame, pd.Series, Dict[str, str]]:
    """
    Produce X with canonical features and y binary target.
    """
    # Canonical feature names expected by your API
    feature_aliases = {
        "age": ["age"],
        "bp": ["bp", "bloodpressure", "systolic", "systolicbp", "bpsystolic"],
        "sodium": ["sodium", "sod", "na"],
        "potassium": ["potassium", "pot", "k"],
        "hemoglobin": ["hemoglobin", "hemo", "hb"],
        "creatinine": ["sc", "serumcreatinine", "creatinine"],
    }
    colmap = resolve_columns(df, feature_aliases)

    needed = ["age", "bp", "sodium", "potassium", "hemoglobin", "creatinine"]
    missing = [n for n in needed if n not in colmap]
    if missing:
        print(f"WARNING: CSV missing feature columns {missing}. "
              f"We will create them as NaN so the pipeline can impute.")

    X = pd.DataFrame()
    for name in needed:
        if name in colmap:
            X[name] = coerce_numeric(df[colmap[name]])
        else:
            X[name] = np.nan

    # Target detection / mapping
    if target_col and target_col not in df.columns:
        raise ValueError(f"--target '{target_col}' not found in CSV columns: {list(df.columns)}")

    if target_col:
        y_mapped = map_labels_to_binary(df[target_col], pos_labels, neg_labels)
        chosen = target_col
    else:
        chosen, y_mapped = try_detect_target(df, preferred=None)

    # Drop rows where target couldn't be mapped
    mask = y_mapped.notna()
    if mask.sum() == 0:
        raise ValueError("Target column detected but could not map any values to {0,1}. "
                         "Try --pos and --neg to specify label tokens.")
    y = y_mapped.loc[mask].astype(int).reset_index(drop=True)
    X = X.loc[mask].reset_index(drop=True)

    print(f"\nDetected target column: '{chosen}'")
    print("Label mapping (sample counts):", y.value_counts().to_dict(), "(1=CKD, 0=non-CKD)")

    return X, y, colmap

def train_and_save(X: pd.DataFrame, y: pd.Series, out_path: Path):
    X_train, X_val, y_train, y_val = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    numeric_features = list(X.columns)
    pre = ColumnTransformer(
        transformers=[
            ("num", Pipeline(steps=[
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
            ]), numeric_features),
        ],
        remainder="drop",
        verbose_feature_names_out=False,
    )

    clf = LogisticRegression(
        max_iter=1000,
        class_weight="balanced",
        solver="liblinear"
    )

    pipe = Pipeline(steps=[
        ("pre", pre),
        ("clf", clf),
    ])

    pipe.fit(X_train, y_train)
    pred = pipe.predict(X_val)
    proba = pipe.predict_proba(X_val)[:, 1]

    auc = roc_auc_score(y_val, proba)
    f1 = f1_score(y_val, pred)
    acc = accuracy_score(y_val, pred)

    print("\nValidation metrics (Kidney):")
    print(f"AUC: {auc:.3f}  |  F1: {f1:.3f}  |  Acc: {acc:.3f}")
    print(classification_report(y_val, pred, digits=3))

    joblib.dump(pipe, out_path)
    print(f"\nSaved model -> {out_path}")

# ---------------------------------------------------
# CLI
# ---------------------------------------------------
def main():
    p = argparse.ArgumentParser()
    p.add_argument("--csv", type=str, default=str(DATA_DIR / "kidney_disease.csv"),
                   help="Path to kidney disease CSV")
    p.add_argument("--target", type=str, default=None,
                   help="Name of target/label column (auto-detect if omitted)")
    p.add_argument("--pos", type=str, default=None,
                   help="Comma-separated list of positive labels (e.g., 'ckd,yes,1')")
    p.add_argument("--neg", type=str, default=None,
                   help="Comma-separated list of negative labels (e.g., 'notckd,no,0')")
    p.add_argument("--out", type=str, default=str(OUT_PATH),
                   help="Output model path")
    args = p.parse_args()

    csv_path = Path(args.csv)
    if not csv_path.exists():
        raise FileNotFoundError(f"CSV not found: {csv_path}")

    df = pd.read_csv(csv_path)
    df.columns = [c.strip() for c in df.columns]

    pos = [s.strip() for s in args.pos.split(",")] if args.pos else None
    neg = [s.strip() for s in args.neg.split(",")] if args.neg else None

    X, y, colmap = prepare_dataset(df, target_col=args.target, pos_labels=pos, neg_labels=neg)
    print("Feature columns used:", list(X.columns))
    print("Resolved CSV column mapping:", colmap)

    train_and_save(X, y, Path(args.out))

if __name__ == "__main__":
    main()