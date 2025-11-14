
from pathlib import Path
import pandas as pd
from utils import TrainSpec, train_and_export, map_smoking_status_to_binary, coerce_numeric

BASE = Path(__file__).resolve().parents[1]
DATA = BASE / "data" / "healthcare-dataset-stroke-data.csv"
OUT = BASE / "backend" / "models"
PRE = BASE / "backend" / "preprocessors"

# Minimal cleaning/feature engineering
if DATA.exists():
    df = pd.read_csv(DATA)
    # Create 'smoker' from smoking_status
    df["smoker"] = map_smoking_status_to_binary(df.get("smoking_status"))
    # Coerce numeric columns that can be messy
    df = coerce_numeric(df, ["bmi", "avg_glucose_level", "age"])
    df.to_csv(DATA, index=False)

spec = TrainSpec(
    disease="stroke",
    csv_path=DATA,
    feature_map={
        "age": "age",
        "hypertension": "hypertension",
        "heart_disease": "heart_disease",
        "bmi": "bmi",
        "glucose": "avg_glucose_level",
        "smoker": "smoker",
    },
    target_col="stroke",
)

if __name__ == "__main__":
    auroc, f1, n = train_and_export(spec, OUT, PRE)
    print(f"[stroke] AUROC={auroc:.3f} F1={f1:.3f} features={n}")
