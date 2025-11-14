
from pathlib import Path
from utils import TrainSpec, train_and_export

BASE = Path(__file__).resolve().parents[1]
DATA = BASE / "data" / "heart_cleveland_upload.csv"  # your uploaded heart file
OUT = BASE / "backend" / "models"
PRE = BASE / "backend" / "preprocessors"

spec = TrainSpec(
    disease="heart",
    csv_path=DATA,
    feature_map={
        "age": "age",
        "sex": "sex",
        "bp": "trestbps",
        "cholesterol": "chol",
        "max_hr": "thalach",
        "exercise": "exang",
    },
    # many uploads label as 'condition' 0/1 or 'target' 0/1
    target_col="condition",
)

if __name__ == "__main__":
    auroc, f1, n = train_and_export(spec, OUT, PRE)
    print(f"[heart] AUROC={auroc:.3f} F1={f1:.3f} features={n}")
