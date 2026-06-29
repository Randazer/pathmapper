"""
Train a small walking-specific calorie model from personal pedometer
data (ml/data/pedometer.csv).

IMPORTANT CONTEXT — read before trusting this model's "pace" framing:
this dataset is a DAILY ACTIVITY SUMMARY (steps, moderate-intensity
minutes, distance, and calories for an entire day), not a single
continuous walk log. There's no real "minutes to walk this distance"
pace signal in it — "Min" is minutes spent at moderate-or-higher
intensity that day, which can be much less than total walking time.

So what this model actually predicts well is: given a day's total
steps, moderate-activity minutes, and distance, how many calories
did that day burn. That's still useful for "if I walk roughly this
much today, what will I burn" — just don't read more "pace science"
into it than the data supports.

Also worth being upfront about: this is only 68 rows from ONE person.
That means:
  - it can only ever be a small, personalized model — it's not safe to
    assume it generalizes to other people's stride length, fitness
    level, or step efficiency
  - with so few rows, a heavily-regularized small model beats a complex
    one — overfitting risk is real, so this intentionally uses far
    fewer trees / more conservative settings than the main calorie model

USAGE:
    python ml/train_walking_model.py

OUTPUT:
    ml/models/walking_calorie_model.joblib
    ml/models/walking_metrics.json
"""

import json
import os

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import LeaveOneOut, cross_val_predict, train_test_split

DATA_PATH = "ml/data/pedometer.csv"
MODEL_OUTPUT_PATH = "ml/models/walking_calorie_model.joblib"
METRICS_OUTPUT_PATH = "ml/models/walking_metrics.json"

FEATURES = ["Steps", "Moderate", "Min", "Mile"]
TARGET = "kcal"


def load_and_clean() -> pd.DataFrame:
    if not os.path.exists(DATA_PATH):
        raise FileNotFoundError(
            f"{DATA_PATH} not found. Save your pedometer CSV there first."
        )
    df = pd.read_csv(DATA_PATH)
    df.columns = [c.strip() for c in df.columns]

    missing = [c for c in FEATURES + [TARGET] if c not in df.columns]
    if missing:
        raise ValueError(f"Pedometer CSV is missing expected columns: {missing}")

    before = len(df)
    df = df.dropna(subset=FEATURES + [TARGET]).drop_duplicates()
    df = df[(df[TARGET] > 0) & (df["Steps"] > 0) & (df["Mile"] > 0)]
    after = len(df)
    if after < before:
        print(f"Cleaning removed {before - after} rows ({before} -> {after})")
    return df


def main():
    df = load_and_clean()
    print(f"Loaded {len(df)} rows of personal pedometer data")

    X = df[FEATURES]
    y = df[TARGET]

    # With only ~68 rows, a single train/test split throws away data we
    # can't afford to lose, and the test set would be tiny (~14 rows) —
    # too small to trust on its own. Leave-One-Out cross-validation
    # instead trains on all-but-one row repeatedly and predicts the
    # held-out row each time, giving a much more reliable error estimate
    # for a dataset this small.
    model = RandomForestRegressor(
        n_estimators=100,
        max_depth=4,  # shallow on purpose — guards against overfitting on 68 rows
        min_samples_leaf=3,
        random_state=42,
    )

    loo = LeaveOneOut()
    loo_preds = cross_val_predict(model, X, y, cv=loo)

    mae = mean_absolute_error(y, loo_preds)
    rmse = np.sqrt(mean_squared_error(y, loo_preds))
    r2 = r2_score(y, loo_preds)

    print("\nLeave-One-Out cross-validated performance (honest estimate for small data):")
    print(f"  MAE  (avg error in kcal): {mae:.2f}")
    print(f"  RMSE: {rmse:.2f}")
    print(f"  R^2:  {r2:.4f}")

    # Also report a conventional 80/20 split just for comparison — but
    # LOO above is the number to actually trust here.
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )
    holdout_model = RandomForestRegressor(
        n_estimators=100, max_depth=4, min_samples_leaf=3, random_state=42
    )
    holdout_model.fit(X_train, y_train)
    holdout_preds = holdout_model.predict(X_test)
    holdout_mae = mean_absolute_error(y_test, holdout_preds)
    print(
        f"\n(For comparison: a single 80/20 split gives MAE {holdout_mae:.2f} kcal "
        f"on just {len(X_test)} test rows — too small a sample to be the "
        "primary metric, hence relying on LOO above instead.)"
    )

    # Fit the final model on ALL the data (no held-out rows) since we
    # already got an honest performance estimate from LOO above, and
    # with this little data we want every row contributing to the
    # model that actually gets shipped.
    final_model = RandomForestRegressor(
        n_estimators=100, max_depth=4, min_samples_leaf=3, random_state=42
    )
    final_model.fit(X, y)

    os.makedirs("ml/models", exist_ok=True)
    joblib.dump(final_model, MODEL_OUTPUT_PATH)

    metrics = {
        "method": "leave_one_out_cv",
        "mae": round(float(mae), 2),
        "rmse": round(float(rmse), 2),
        "r2": round(float(r2), 4),
        "n_rows": len(df),
        "caveat": (
            "Trained on 68 days of ONE person's daily activity totals, not "
            "individual walk sessions. Predicts daily calorie burn from "
            "steps/moderate-minutes/distance; treat as personalized to that "
            "individual, not a general population model."
        ),
    }
    with open(METRICS_OUTPUT_PATH, "w") as f:
        json.dump(metrics, f, indent=2)

    print(f"\nSaved model to {MODEL_OUTPUT_PATH}")
    print(f"Saved metrics to {METRICS_OUTPUT_PATH}")


if __name__ == "__main__":
    main()
