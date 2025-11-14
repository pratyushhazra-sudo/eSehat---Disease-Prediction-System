
from __future__ import annotations
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Tuple, Optional

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, f1_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
import joblib

NUM_IMPUTER = ("num_imputer", SimpleImputer(strategy="median"))
SCALER = ("scaler", StandardScaler())

@dataclass
class TrainSpec:
    disease: str
    csv_path: Path
    feature_map: Dict[str, str]  # unified_name -> csv column name
    target_col: str
    positive_values: Optional[List] = None  # for categorical targets like "M"/"B"

def _prepare_xy(df: pd.DataFrame, spec: TrainSpec) -> Tuple[pd.DataFrame, np.ndarray, List[str]]:
    # Map features
    X = pd.DataFrame()
    ordered_feats: List[str] = []
    for unified, source_col in spec.feature_map.items():
        if source_col not in df.columns:
            X[unified] = np.nan
        else:
            X[unified] = df[source_col]
        ordered_feats.append(unified)

    # Target
    y_raw = df[spec.target_col]
    if spec.positive_values is not None:
        y = y_raw.isin(spec.positive_values).astype(int).to_numpy()
    else:
        y = pd.to_numeric(y_raw, errors="coerce").fillna(0).astype(int).to_numpy()

    return X, y, ordered_feats

def train_and_export(spec: TrainSpec, out_dir: Path, preproc_out_dir: Path) -> Tuple[float, float, int]:
    df = pd.read_csv(spec.csv_path)
    X, y, feats = _prepare_xy(df, spec)

    # sklearn pipeline (impute -> scale -> logreg)
    pre = ColumnTransformer(
        transformers=[("num", Pipeline(steps=[NUM_IMPUTER, SCALER]), feats)],
        remainder="drop",
        verbose_feature_names_out=False,
    )
    est = LogisticRegression(max_iter=1000)

    pipe = Pipeline([("pre", pre), ("clf", est)])
    pipe.fit(X, y)

    # quick holdout metrics (80/20 auto split)
    n = len(X)
    idx = np.arange(n)
    np.random.seed(42)
    np.random.shuffle(idx)
    split = int(0.8 * n)
    tr, va = idx[:split], idx[split:]
    if len(va) == 0 or len(np.unique(y)) == 1:
        auroc = float("nan")
        f1 = float("nan")
    else:
        y_prob = pipe.predict_proba(X.iloc[va])[:, 1]
        y_hat = (y_prob >= 0.5).astype(int)
        try:
            auroc = float(roc_auc_score(y[va], y_prob))
        except Exception:
            auroc = float("nan")
        f1 = float(f1_score(y[va], y_hat))

    out_dir.mkdir(parents=True, exist_ok=True)
    preproc_out_dir.mkdir(parents=True, exist_ok=True)

    joblib.dump(pipe, out_dir / f"{spec.disease}_model.pkl")
    # Optionally also dump preprocess-only
    joblib.dump(pipe.named_steps["pre"], preproc_out_dir / f"{spec.disease}_pre.pkl")

    # Save the ordered feature list (helps inference & debugging)
    (out_dir / f"{spec.disease}_features.txt").write_text("\n".join(feats), encoding="utf-8")

    return auroc, f1, len(feats)


# Extra helpers for dataset-specific cleaning used by some train_*.py scripts.

import numpy as np
import pandas as pd

def map_smoking_status_to_binary(series: pd.Series) -> pd.Series:
    """
    Map smoking_status strings to a binary 'smoker' indicator for the stroke dataset.
    'formerly smoked' or 'smokes' -> 1
    'never smoked' -> 0
    'Unknown' or NaN -> NaN (let imputer handle)
    """
    if series is None:
        return series
    s = series.astype(str).str.lower()
    smoker = np.where(s.isin(["formerly smoked", "smokes"]), 1,
              np.where(s.isin(["never smoked"]), 0, np.nan))
    return pd.Series(smoker, index=series.index, dtype='float')

def coerce_numeric(df: pd.DataFrame, columns):
    """Coerce listed columns to numeric (errors -> NaN)."""
    for c in columns:
        if c in df.columns:
            df[c] = pd.to_numeric(df[c], errors="coerce")
    return df
