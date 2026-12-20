from pathlib import Path
import csv

from sklearn.feature_extraction import DictVectorizer
from sklearn.ensemble import RandomForestRegressor
from sklearn.pipeline import Pipeline


BASE_DIR = Path(__file__).resolve().parent
DATASET = BASE_DIR / "dataset" / "disaster_relief_needs.csv"


def train_model():
    X = []
    y = []

    with DATASET.open("r", newline="") as f:
        reader = csv.DictReader(f)

        for row in reader:
            X.append({
                "population": float(row["population"]),
                "food": float(row["food"]),
                "water": float(row["water"]),
                "medical": float(row["medical"]),
                "emergency_type": row["emergency_type"],
            })
            y.append(float(row["need_score"]))

    model = Pipeline(
        steps=[
            ("vectorizer", DictVectorizer(sparse=False)),
            (
                "regressor",
                RandomForestRegressor(
                    n_estimators=150,
                    random_state=42,
                    max_depth=8,
                ),
            ),
        ]
    )

    model.fit(X, y)

    return model


MODEL = train_model()


def predict_need_score(population, food, water, medical, emergency_type):
    sample = [{
        "population": float(population),
        "food": float(food),
        "water": float(water),
        "medical": float(medical),
        "emergency_type": emergency_type,
    }]

    score = float(MODEL.predict(sample)[0])

    return max(0, min(100, round(score)))
