
from pathlib import Path
import pandas as pd
from utils import TrainSpec, train_and_export

BASE = Path(__file__).resolve().parents[1]
DATA = BASE / "data" / "data.csv"  # Wisconsin breast cancer
OUT = BASE / "backend" / "models"
PRE = BASE / "backend" / "preprocessors"

# Clean file (drop unnamed column) before training
if DATA.exists():
    df = pd.read_csv(DATA)
    # drop the extra unnamed column if present
    bad_cols = [c for c in df.columns if c.lower().startswith("unnamed")]
    if bad_cols:
        df = df.drop(columns=bad_cols)
        df.to_csv(DATA, index=False)

spec = TrainSpec(
    disease="breast_cancer",
    csv_path=DATA,
    feature_map={
        "radius_mean": "radius_mean",
        "texture_mean": "texture_mean",
        "smoothness_mean": "smoothness_mean",
        "compactness_mean": "compactness_mean",
        "concavity_mean": "concavity_mean",
    },
    target_col="diagnosis",  # "M"/"B"
    positive_values=["M", 1, "1"],
)

if __name__ == "__main__":
    auroc, f1, n = train_and_export(spec, OUT, PRE)
    print(f"[breast_cancer] AUROC={auroc:.3f} F1={f1:.3f} features={n}")
