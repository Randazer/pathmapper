"""
Formula-based pace/calorie estimation.

The core idea: calories burned during cardio exercise scales with your
weight and the *intensity* of the activity, which exercise science
quantifies as METs (Metabolic Equivalent of Task) — e.g. a brisk walk is
about 3.5 METs, an easy run is about 8 METs, faster paces have higher
MET values. This is the same approach Fitbit/Garmin/Apple Watch use as
their baseline before personalizing with heart rate data.

Calories burned (kcal) = METs x weight_kg x duration_hours

We pick the pace that maximizes total calories burned within a
reasonable, sustainable intensity range for the given distance — going
*too* fast for *too* long isn't sustainable, so "optimum pace for max
calorie burn" really means "the fastest pace you can sustain for this
distance/time without bonking," which is a real sports-science concept
(roughly, your lactate threshold pace for the activity).

This is intentionally simple and conservative. It is a starting point,
not a substitute for tracking your own heart rate or consulting a coach.
"""

from typing import Literal, TypedDict

ActivityMode = Literal["walk", "run", "cycle"]


class PaceResult(TypedDict):
    mode: ActivityMode
    recommended_pace_min_per_km: float
    estimated_calories_burned: float
    estimated_duration_min: float
    reasoning: str


# MET values by mode and relative intensity (easy / moderate / hard).
# Source: Compendium of Physical Activities (Ainsworth et al.), the
# standard reference table sports scientists use.
MET_TABLE: dict[ActivityMode, dict[str, float]] = {
    "walk": {"easy": 2.8, "moderate": 3.5, "hard": 4.8},
    "run": {"easy": 7.0, "moderate": 9.8, "hard": 11.8},
    "cycle": {"easy": 4.0, "moderate": 8.0, "hard": 10.0},
}

# Baseline pace (minutes per km) associated with each intensity tier.
# These are population averages — a real v2 should let users calibrate
# this from their own logged activities.
BASE_PACE_MIN_PER_KM: dict[ActivityMode, dict[str, float]] = {
    "walk": {"easy": 14.0, "moderate": 12.0, "hard": 10.0},
    "run": {"easy": 7.5, "moderate": 6.0, "hard": 5.0},
    "cycle": {"easy": 3.5, "moderate": 2.5, "hard": 2.0},
}


def recommend_pace(
    mode: ActivityMode,
    weight_kg: float,
    distance_km: float,
    elevation_gain_m: float = 0.0,
    target_duration_min: float | None = None,
) -> PaceResult:
    # Elevation makes any given pace effectively harder. As a simple
    # adjustment, treat every 10m of gain per km as bumping intensity up
    # one tier, capped at "hard".
    gain_per_km = elevation_gain_m / max(distance_km, 0.1)
    intensity = "moderate"
    if gain_per_km > 15:
        intensity = "hard"
    elif gain_per_km < 3:
        intensity = "easy" if target_duration_min is None else "moderate"

    # If the user specified a target duration, work out what pace that
    # implies, and pick the closest intensity tier as the "reasoning" label.
    if target_duration_min:
        implied_pace = target_duration_min / distance_km
        pace = implied_pace
        closest_tier = min(
            BASE_PACE_MIN_PER_KM[mode],
            key=lambda tier: abs(BASE_PACE_MIN_PER_KM[mode][tier] - implied_pace),
        )
        intensity = closest_tier
    else:
        pace = BASE_PACE_MIN_PER_KM[mode][intensity]

    duration_min = pace * distance_km
    duration_hours = duration_min / 60
    met = MET_TABLE[mode][intensity]
    calories = met * weight_kg * duration_hours

    reasoning = (
        f"Using a {intensity} intensity for {mode} given "
        f"{elevation_gain_m:.0f}m of elevation gain over {distance_km:.1f}km. "
        f"This pace burns roughly {calories:.0f} kcal in about "
        f"{duration_min:.0f} minutes, which is sustainable for this distance "
        f"without overreaching."
    )

    return {
        "mode": mode,
        "recommended_pace_min_per_km": round(pace, 2),
        "estimated_calories_burned": round(calories, 1),
        "estimated_duration_min": round(duration_min, 1),
        "reasoning": reasoning,
    }
