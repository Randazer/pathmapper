"""
Generates a synthetic dataset that mirrors the schema of the well-known
Kaggle "Calories Burnt Prediction" dataset:

    Gender, Age, Height, Weight, Duration, Heart_Rate, Body_Temp, Calories

This exists ONLY so the training pipeline (load -> clean -> train ->
evaluate -> save) can be built and tested end-to-end before the real
Kaggle CSV is available. Once you upload the real CSV to
ml/data/calories.csv, this script is no longer used — train.py will
load the real file instead.

The relationships baked in here are deliberately realistic (grounded in
the same MET/heart-rate physiology used in pace_model.py) so the trained
model behaves sensibly, but it is NOT a substitute for real data —
treat any results from this synthetic set as a pipeline smoke test only.
"""

import numpy as np
import pandas as pd

rng = np.random.default_rng(42)

N = 5000

gender = rng.choice(["male", "female"], size=N)
age = rng.integers(18, 65, size=N)
height_cm = np.where(
    gender == "male",
    rng.normal(178, 7, size=N),
    rng.normal(165, 6, size=N),
)
weight_kg = np.where(
    gender == "male",
    rng.normal(80, 12, size=N),
    rng.normal(65, 10, size=N),
)
duration_min = rng.uniform(5, 60, size=N)

# Heart rate rises with duration/intensity and is naturally noisy.
heart_rate = 70 + duration_min * 1.2 + rng.normal(0, 8, size=N)
heart_rate = np.clip(heart_rate, 70, 180)

# Body temp rises slightly with exertion.
body_temp = 37.0 + duration_min * 0.02 + rng.normal(0, 0.3, size=N)

# Calories burned: physiologically-inspired formula (Keytel et al. style
# heart-rate-based estimate), plus noise to mimic real-world measurement
# variance. This is intentionally similar in spirit to pace_model.py's
# MET-based approach, just parameterized by heart rate instead of METs.
is_male = (gender == "male").astype(float)
calories = (
    (-55.0969 + 0.6309 * heart_rate + 0.1988 * weight_kg + 0.2017 * age) * is_male
    + (-20.4022 + 0.4472 * heart_rate - 0.1263 * weight_kg + 0.074 * age)
    * (1 - is_male)
) * (duration_min / 4.184)
calories = np.clip(calories + rng.normal(0, 15, size=N), 10, None)

df = pd.DataFrame(
    {
        "Gender": gender,
        "Age": age,
        "Height": np.round(height_cm, 1),
        "Weight": np.round(weight_kg, 1),
        "Duration": np.round(duration_min, 1),
        "Heart_Rate": np.round(heart_rate, 1),
        "Body_Temp": np.round(body_temp, 2),
        "Calories": np.round(calories, 1),
    }
)

output_path = "ml/data/calories_synthetic.csv"
df.to_csv(output_path, index=False)
print(f"Wrote {len(df)} synthetic rows to {output_path}")
print(df.head())
