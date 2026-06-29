"""
Train a calorie-burn prediction model.

USAGE:
    python ml/train.py                  # uses real Kaggle data if present,
                                          # else falls back to synthetic

DATA:
    Put the real Kaggle CSV at ml/data/calories.csv with columns:
        Gender, Age, Height, Weight, Duration, Heart_Rate, Body_Temp, Calories
    (column names are matched case-insensitively, see load_data() below —
    if your downloaded file uses slightly different names/casing it will
    likely still work; if it has genuinely different columns, adjust
    FEATURE_COLUMNS below.)

    If that file doesn't exist yet, this script automatically falls back
    to ml/data/calories_synthetic.csv (see generate_synthetic_data.py) so
    you can verify the whole pipeline works before the real data arrives.

OUTPUT:
    ml/models/calorie_model.joblib   - the trained model + preprocessing,
                                        bundled together so main.py can
                                        load one file and call .predict()
    ml/models/metrics.json            - evaluation results, so you can see
                                        how good the model actually is and
                                        compare future retrains against it
"""

import json
import os

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from xgboost import XGBRegressor

REAL_DATA_PATH = "ml/data/calories.csv"
SYNTHETIC_DATA_PATH = "ml/data/calories_synthetic.csv"
MODEL_OUTPUT_PATH = "ml/models/calorie_model.joblib"
METRICS_OUTPUT_PATH = "ml/models/metrics.json"

NUMERIC_FEATURES = ["Age", "Height", "Weight", "Duration", "Heart_Rate", "Body_Temp"]
CATEGORICAL_FEATURES = ["Gender"]
TARGET = "Calories"


def load_data() -> tuple[pd.DataFrame, str]:
    """Loads the real dataset if present, otherwise the synthetic stand-in.
    Returns (dataframe, which_source) so train.py can report which one ran.
    """
    if os.path.exists(REAL_DATA_PATH):
        df = pd.read_csv(REAL_DATA_PATH)
        source = "real (ml/data/calories.csv)"
    elif os.path.exists(SYNTHETIC_DATA_PATH):
        df = pd.read_csv(SYNTHETIC_DATA_PATH)
        source = "synthetic (pipeline smoke test only — not real data)"
    else:
        raise FileNotFoundError(
            "No dataset found. Either place the real Kaggle CSV at "
            f"{REAL_DATA_PATH}, or run generate_synthetic_data.py first."
        )

    # Normalize column names: strip whitespace, match case-insensitively
    # against what we expect, since different Kaggle CSV exports sometimes
    # vary in casing (e.g. "Heart_Rate" vs "heart_rate" vs "HeartRate").
    df.columns = [c.strip() for c in df.columns]
    rename_map = {}
    expected = NUMERIC_FEATURES + CATEGORICAL_FEATURES + [TARGET]
    for col in df.columns:
        for exp in expected:
            if col.lower().replace(" ", "").replace("_", "") == exp.lower().replace(
                "_", ""
            ):
                rename_map[col] = exp
    df = df.rename(columns=rename_map)

    # Drop an ID column if present (the real Kaggle dataset has one).
    if "User_ID" in df.columns:
        df = df.drop(columns=["User_ID"])

    missing = [c for c in expected if c not in df.columns]
    if missing:
        raise ValueError(
            f"Dataset is missing expected columns: {missing}. "
            f"Found columns: {list(df.columns)}. "
            "Update FEATURE_COLUMNS/rename logic in train.py if your "
            "CSV uses different names."
        )

    return df, source


def clean_data(df: pd.DataFrame) -> pd.DataFrame:
    before = len(df)
    df = df.dropna(subset=NUMERIC_FEATURES + CATEGORICAL_FEATURES + [TARGET])
    df = df.drop_duplicates()

    # Normalize gender text (handles "Male"/"male"/"M" variants loosely).
    df["Gender"] = df["Gender"].astype(str).str.strip().str.lower()
    df["Gender"] = df["Gender"].replace({"m": "male", "f": "female"})

    # Drop physiologically impossible rows rather than silently keeping
    # bad data that would mislead the model.
    df = df[(df["Age"] > 0) & (df["Age"] < 100)]
    df = df[(df["Weight"] > 20) & (df["Weight"] < 250)]
    df = df[(df["Height"] > 100) & (df["Height"] < 230)]
    df = df[(df["Duration"] > 0) & (df["Duration"] < 300)]
    df = df[(df["Calories"] > 0)]

    after = len(df)
    if after < before:
        print(f"Cleaning removed {before - after} rows ({before} -> {after})")
    return df


def build_pipeline() -> Pipeline:
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", "passthrough", NUMERIC_FEATURES),
            ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
        ]
    )

    model = XGBRegressor(
        n_estimators=300,
        max_depth=5,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        random_state=42,
        n_jobs=-1,
    )

    return Pipeline(steps=[("preprocess", preprocessor), ("model", model)])


def evaluate(pipeline: Pipeline, X_test: pd.DataFrame, y_test: pd.Series) -> dict:
    preds = pipeline.predict(X_test)
    mae = mean_absolute_error(y_test, preds)
    rmse = np.sqrt(mean_squared_error(y_test, preds))
    r2 = r2_score(y_test, preds)
    return {"mae": round(float(mae), 3), "rmse": round(float(rmse), 3), "r2": round(float(r2), 4)}


def main():
    df, source = load_data()
    print(f"Loaded {len(df)} rows from {source}")

    df = clean_data(df)
    print(f"{len(df)} rows after cleaning")

    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = df[TARGET]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    pipeline = build_pipeline()
    pipeline.fit(X_train, y_train)

    metrics = evaluate(pipeline, X_test, y_test)
    metrics["data_source"] = source
    metrics["n_train_rows"] = len(X_train)
    metrics["n_test_rows"] = len(X_test)

    print("\nEvaluation on held-out test set:")
    print(f"  MAE  (avg error in kcal):        {metrics['mae']}")
    print(f"  RMSE (penalizes big misses more): {metrics['rmse']}")
    print(f"  R^2  (1.0 = perfect):             {metrics['r2']}")

    os.makedirs("ml/models", exist_ok=True)
    joblib.dump(pipeline, MODEL_OUTPUT_PATH)
    with open(METRICS_OUTPUT_PATH, "w") as f:
        json.dump(metrics, f, indent=2)

    print(f"\nSaved model to {MODEL_OUTPUT_PATH}")
    print(f"Saved metrics to {METRICS_OUTPUT_PATH}")


if __name__ == "__main__":
    main()
