
import pandas as pd
import joblib
from pathlib import Path

from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import accuracy_score, classification_report, mean_absolute_error

# 1. Load dataset
df = pd.read_csv("disasterrelief_synthetic_20000.csv")

print("Dataset shape:", df.shape)
print("\nFirst five records:")
print(df.head())

# 2. Define input features
numeric_features = [
    "people_affected",
    "people_injured",
    "people_missing",
    "displaced_households",
    "rainfall_mm_24h",
    "affected_area_sq_km",
    "infrastructure_damage_pct",
    "power_outage",
    "water_contamination_reported",
    "access_blocked",
]

categorical_features = [
    "emergency_type",
    "area",
    "damage_level",
]

features = numeric_features + categorical_features
X = df[features]

# Preprocess numeric and categorical columns
preprocessor = ColumnTransformer([
    ("numeric", SimpleImputer(strategy="median"), numeric_features),
    ("categorical", Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("encoder", OneHotEncoder(handle_unknown="ignore")),
    ]), categorical_features),
])

output_dir = Path("trained_models")
output_dir.mkdir(exist_ok=True)

# 3. Train severity classification model
y = df["severity_level"]

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.20, random_state=42, stratify=y
)

severity_model = Pipeline([
    ("preprocessing", preprocessor),
    ("model", RandomForestClassifier(
        n_estimators=200,
        min_samples_leaf=2,
        class_weight="balanced",
        random_state=42,
        n_jobs=-1,
    )),
])

print("\nTraining severity model...")
severity_model.fit(X_train, y_train)

predictions = severity_model.predict(X_test)

print("\nSEVERITY MODEL RESULTS")
print("Test accuracy:", round(accuracy_score(y_test, predictions), 4))
print(classification_report(y_test, predictions, zero_division=0))

joblib.dump(severity_model, output_dir / "severity_model.joblib")

# 4. Train models for numerical targets
targets = [
    "priority_score",
    "food_required_units",
    "water_required_liters",
    "medical_kits_required",
]

for target in targets:
    print(f"\nTraining model for {target}...")

    X_train, X_test, y_train, y_test = train_test_split(
        X, df[target], test_size=0.20, random_state=42
    )

    model = Pipeline([
        ("preprocessing", ColumnTransformer([
            ("numeric", SimpleImputer(strategy="median"), numeric_features),
            ("categorical", Pipeline([
                ("imputer", SimpleImputer(strategy="most_frequent")),
                ("encoder", OneHotEncoder(handle_unknown="ignore")),
            ]), categorical_features),
        ])),
        ("model", RandomForestRegressor(
            n_estimators=150,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=-1,
        )),
    ])

    model.fit(X_train, y_train)
    predictions = model.predict(X_test)

    print("Mean absolute error:", round(
        mean_absolute_error(y_test, predictions), 2
    ))

    joblib.dump(model, output_dir / f"{target}_model.joblib")

print("\nTraining completed!")
print("Saved models in:", output_dir.resolve())
