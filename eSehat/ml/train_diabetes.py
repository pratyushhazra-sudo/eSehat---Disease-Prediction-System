
from pathlib import Path
from utils import TrainSpec, train_and_export

BASE = Path(__file__).resolve().parents[1]
DATA = BASE / "data" / "diabetes.csv"  # your uploaded Pima file
OUT = BASE / "backend" / "models"
PRE = BASE / "backend" / "preprocessors"

spec = TrainSpec(
    disease="diabetes",
    csv_path=DATA,
    feature_map={
        "age": "Age",
        "bmi": "BMI",
        "glucose": "Glucose",
        "bp": "BloodPressure",
        "insulin": "Insulin",
    },
    target_col="Outcome",
)

if __name__ == "__main__":
    auroc, f1, n = train_and_export(spec, OUT, PRE)
    print(f"[diabetes] AUROC={auroc:.3f} F1={f1:.3f} features={n}")
