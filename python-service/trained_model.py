"""
Loads the trained calorie-burn model produced by ml/train.py, if it
exists. If no trained model is found (e.g. a fresh clone of the repo
where train.py hasn't been run yet), predict_calories() returns None,
and callers should fall back to the formula-based estimate in
pace_model.py instead of crashing.
"""

import os
from typing import Literal

import joblib
import pandas as pd

MODEL_PATH = os.path.join(os.path.dirname(__file__), "ml", "models", "calorie_model.joblib")
WALKING_MODEL_PATH = os.path.join(
    os.path.dirname(__file__), "ml", "models", "walking_calorie_model.joblib"
)

_model = None
_model_load_attempted = False

_walking_model = None
_walking_model_load_attempted = False


def _get_model():
    global _model, _model_load_attempted
    if not _model_load_attempted:
        _model_load_attempted = True
        if os.path.exists(MODEL_PATH):
            _model = joblib.load(MODEL_PATH)
        else:
            _model = None
    return _model


def _get_walking_model():
    global _walking_model, _walking_model_load_attempted
    if not _walking_model_load_attempted:
        _walking_model_load_attempted = True
        if os.path.exists(WALKING_MODEL_PATH):
            _walking_model = joblib.load(WALKING_MODEL_PATH)
        else:
            _walking_model = None
    return _walking_model


def is_trained_model_available() -> bool:
    return _get_model() is not None


def is_walking_model_available() -> bool:
    return _get_walking_model() is not None


def predict_walking_calories(
    steps: float,
    moderate_steps: float,
    moderate_minutes: float,
    miles: float,
) -> float | None:
    """Returns predicted calories burned for a walk, using the small
    model trained on personal pedometer data. Returns None if that
    model hasn't been trained yet — caller should fall back to the
    general model or formula instead.

    NOTE: this model was trained on ONE person's daily activity totals
    (see ml/train_walking_model.py), so treat it as a personalized
    estimate for that individual rather than a general-population model.
    """
    model = _get_walking_model()
    if model is None:
        return None

    row = pd.DataFrame(
        [
            {
                "Steps": steps,
                "Moderate": moderate_steps,
                "Min": moderate_minutes,
                "Mile": miles,
            }
        ]
    )
    prediction = model.predict(row)[0]
    return float(max(prediction, 0))


def predict_calories(
    gender: Literal["male", "female"],
    age: float,
    height_cm: float,
    weight_kg: float,
    duration_min: float,
    heart_rate_bpm: float,
    body_temp_c: float = 37.5,
) -> float | None:
    """Returns predicted calories burned, or None if no trained model is
    available yet (caller should fall back to the formula-based estimate).
    """
    model = _get_model()
    if model is None:
        return None

    row = pd.DataFrame(
        [
            {
                "Age": age,
                "Height": height_cm,
                "Weight": weight_kg,
                "Duration": duration_min,
                "Heart_Rate": heart_rate_bpm,
                "Body_Temp": body_temp_c,
                "Gender": gender.lower(),
            }
        ]
    )
    prediction = model.predict(row)[0]
    return float(max(prediction, 0))
