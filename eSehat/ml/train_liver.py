
from pathlib import Path
from utils import TrainSpec, train_and_export

BASE = Path(__file__).resolve().parents[1]
DATA = BASE / "data" / "indian_liver_patient.csv"
OUT = BASE / "backend" / "models"
PRE = BASE / "backend" / "preprocessors"

spec = TrainSpec(
    disease="liver",
    csv_path=DATA,
    feature_map={
        "age": "Age",
        "bilirubin": "Total_Bilirubin",
        "alk_phosphate": "Alkaline_Phosphotase",
        "sgpt": "Alamine_Aminotransferase",
        "sgot": "Aspartate_Aminotransferase",
        "total_proteins": "Total_Protiens",
        "albumin": "Albumin"
    },
    target_col="Dataset",  # 1 = patient, 2 = not
    positive_values=[1, "1", "patient"],
)

if __name__ == "__main__":
    auroc, f1, n = train_and_export(spec, OUT, PRE)
    print(f"[liver] AUROC={auroc:.3f} F1={f1:.3f} features={n}")
