"""
PathMapper pace/calorie service (FastAPI).

Three calorie estimation paths now exist, used in this priority order:

1. Walking-specific personal model (trained_model.py's
   predict_walking_calories, produced by ml/train_walking_model.py) —
   trained on personal pedometer data (steps, moderate-activity minutes,
   distance -> calories). Used only when mode is "walk" and a step count
   is supplied, since steps is the one input only this model needs.
   NOTE: trained on one person's data — see ml/README.md for caveats.

2. General trained ML model (trained_model.py's predict_calories,
   produced by ml/train.py) — an XGBoost regressor trained on a public
   dataset (age, height, weight, duration, heart rate, body temp ->
   calories). Used whenever heart rate + biometrics are supplied and
   the walking-specific model above didn't apply.

3. Formula-based (pace_model.py) — grounded in MET tables, works with
   just {mode, distance, elevation}. Default/fallback, always available.

This priority means the existing frontend keeps working unchanged, and
each upgrade tier is purely additive on top of the last.

Run locally:
    pip install -r requirements.txt
    uvicorn main:app --reload --port 8000

Deploy: this is a separate service from your Next.js app. It does NOT run
on Vercel's standard Node runtime — deploy it on Railway, Render, Fly.io,
or as a Vercel Python serverless function (see vercel.json notes below).
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pace_model import recommend_pace, ActivityMode
from trained_model import (
    predict_calories,
    is_trained_model_available,
    predict_walking_calories,
    is_walking_model_available,
)

app = FastAPI(title="PathMapper Pace Service")

# Allow your Next.js app (running on a different origin during local dev,
# and on a different deployment in production) to call this API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten this to your actual domain before going live
    allow_methods=["*"],
    allow_headers=["*"],
)


class PaceRequest(BaseModel):
    mode: ActivityMode
    weight_kg: float
    distance_km: float
    elevation_gain_m: float = 0.0
    # Optional: a target duration the user wants to hit, if any
    target_duration_min: float | None = None

    # Optional extras: when all of these are provided, the trained ML
    # model is used instead of the MET-table formula for a more
    # personalized calorie estimate.
    gender: str | None = None
    age: float | None = None
    height_cm: float | None = None
    heart_rate_bpm: float | None = None
    body_temp_c: float | None = None

    # Optional, walk-specific: when provided alongside mode="walk", the
    # personal pedometer-based model is used (see module docstring, tier 1).
    steps: float | None = None
    moderate_steps: float | None = None
    moderate_minutes: float | None = None


class PaceResponse(BaseModel):
    model_config = {"protected_namespaces": ()}

    mode: ActivityMode
    recommended_pace_min_per_km: float
    estimated_calories_burned: float
    estimated_duration_min: float
    reasoning: str
    model_used: str


@app.get("/health")
def health():
    return {
        "status": "ok",
        "trained_model_available": is_trained_model_available(),
        "walking_model_available": is_walking_model_available(),
    }


@app.post("/pace", response_model=PaceResponse)
def get_pace_recommendation(req: PaceRequest):
    # Always compute the formula-based result first — it gives us the
    # pace and duration regardless of which calorie estimate we end up
    # using, and it's the guaranteed-available fallback.
    formula_result = recommend_pace(
        mode=req.mode,
        weight_kg=req.weight_kg,
        distance_km=req.distance_km,
        elevation_gain_m=req.elevation_gain_m,
        target_duration_min=req.target_duration_min,
    )

    # Tier 1: walking-specific personal model. Only applies to walk mode,
    # and only when a step count was actually supplied.
    have_walk_inputs = (
        req.mode == "walk"
        and req.steps is not None
        and req.moderate_steps is not None
        and req.moderate_minutes is not None
    )
    if have_walk_inputs and is_walking_model_available():
        miles = req.distance_km * 0.621371
        walk_calories = predict_walking_calories(
            steps=req.steps,
            moderate_steps=req.moderate_steps,
            moderate_minutes=req.moderate_minutes,
            miles=miles,
        )
        if walk_calories is not None:
            formula_result["estimated_calories_burned"] = round(walk_calories, 1)
            formula_result["reasoning"] += (
                " Calorie estimate personalized using a model trained on your "
                "own pedometer history."
            )
            formula_result["model_used"] = "trained_walking_personal"
            return formula_result

    # Tier 2: general trained model, when biometrics + heart rate are given.
    have_biometrics = all(
        v is not None
        for v in [req.gender, req.age, req.height_cm, req.heart_rate_bpm]
    )

    if have_biometrics and is_trained_model_available():
        ml_calories = predict_calories(
            gender=req.gender,
            age=req.age,
            height_cm=req.height_cm,
            weight_kg=req.weight_kg,
            duration_min=formula_result["estimated_duration_min"],
            heart_rate_bpm=req.heart_rate_bpm,
            body_temp_c=req.body_temp_c or 37.5,
        )
        if ml_calories is not None:
            formula_result["estimated_calories_burned"] = round(ml_calories, 1)
            formula_result["reasoning"] += (
                " Calorie estimate refined using a trained ML model based on "
                "your heart rate and biometrics."
            )
            formula_result["model_used"] = "trained_xgboost"
            return formula_result

    # Tier 3: formula fallback, always available.
    formula_result["model_used"] = "formula_met_table"
    return formula_result
