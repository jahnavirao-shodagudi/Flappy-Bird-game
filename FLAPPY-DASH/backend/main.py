"""
FLAPPY DASH - Python FastAPI Backend
===================================
This backend provides a REST API for saving and retrieving player scores
using a local JSON file (`scores.json`) for persistent storage.

Endpoints:
- GET  /api/health       -> Check if the backend server is running
- POST /api/scores       -> Save a completed game score
- GET  /api/scores       -> Retrieve the Top 20 leaderboard
- GET  /api/scores/best  -> Retrieve the single highest score
"""

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import List
from uuid import uuid4

from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

# ---------------------------------------------------------------------------
# 1. File Storage Setup
# ---------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
SCORES_FILE = BASE_DIR / "scores.json"
MAX_LEADERBOARD_SIZE = 20


def ensure_scores_file() -> None:
    """Create scores.json with an empty list if it does not exist yet."""
    if not SCORES_FILE.exists():
        SCORES_FILE.write_text("[]", encoding="utf-8")


def load_scores() -> List[dict]:
    """Read and parse all saved scores from scores.json."""
    ensure_scores_file()
    try:
        raw = SCORES_FILE.read_text(encoding="utf-8").strip()
        if not raw:
            return []
        data = json.loads(raw)
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to read scores database: {exc}",
        ) from exc


def save_scores(scores: List[dict]) -> None:
    """Write the list of scores back to scores.json safely."""
    try:
        SCORES_FILE.write_text(
            json.dumps(scores, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
    except OSError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to write scores database: {exc}",
        ) from exc


# ---------------------------------------------------------------------------
# 2. Request / Response Schemas (Pydantic Input Validation)
# ---------------------------------------------------------------------------
class ScoreCreate(BaseModel):
    player_name: str = Field(
        ...,
        min_length=1,
        max_length=24,
        description="Player display name (1-24 characters)",
    )
    score: int = Field(
        ...,
        ge=0,
        le=99999,
        description="Final game score (non-negative integer)",
    )

    @field_validator("player_name")
    @classmethod
    def clean_player_name(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if not cleaned:
            raise ValueError("Player name cannot be empty.")
        return cleaned


class ScoreEntry(BaseModel):
    id: str
    rank: int
    player_name: str
    score: int
    created_at: str


class BestScoreResponse(BaseModel):
    best_score: int
    player_name: str | None = None


# ---------------------------------------------------------------------------
# 3. FastAPI Application & CORS Configuration
# ---------------------------------------------------------------------------
app = FastAPI(
    title="Flappy Dash API",
    description="REST API for the Flappy Dash 2D arcade leaderboard.",
    version="1.0.0",
)

# Allow the frontend (running on VS Code Live Server, file://, or localhost)
# to communicate with this FastAPI backend using fetch().
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def sort_and_rank(scores: List[dict], limit: int = MAX_LEADERBOARD_SIZE) -> List[dict]:
    """Sort scores from highest to lowest (ties broken by earliest time)."""
    ordered = sorted(
        scores,
        key=lambda item: (-int(item.get("score", 0)), item.get("created_at", "")),
    )[:limit]

    ranked = []
    for index, entry in enumerate(ordered, start=1):
        ranked.append(
            {
                "id": entry.get("id", str(uuid4())),
                "rank": index,
                "player_name": entry.get("player_name", "Player"),
                "score": int(entry.get("score", 0)),
                "created_at": entry.get("created_at", ""),
            }
        )
    return ranked


# ---------------------------------------------------------------------------
# 4. REST API Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health_check() -> dict:
    """Check whether the backend API is healthy and reachable."""
    ensure_scores_file()
    return {
        "status": "ok",
        "service": "flappy-dash-api",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/scores", response_model=List[ScoreEntry])
def get_leaderboard() -> List[dict]:
    """Return the Top 20 highest scores sorted descending."""
    scores = load_scores()
    return sort_and_rank(scores, limit=MAX_LEADERBOARD_SIZE)


@app.get("/api/scores/best", response_model=BestScoreResponse)
def get_best_score() -> dict:
    """Return the highest score currently stored on the server."""
    scores = load_scores()
    if not scores:
        return {"best_score": 0, "player_name": None}

    top_entry = sort_and_rank(scores, limit=1)[0]
    return {
        "best_score": top_entry["score"],
        "player_name": top_entry["player_name"],
    }


@app.post("/api/scores", response_model=ScoreEntry, status_code=status.HTTP_201_CREATED)
def submit_score(payload: ScoreCreate) -> dict:
    """Validate and save a completed game score to scores.json."""
    scores = load_scores()

    new_entry = {
        "id": str(uuid4()),
        "player_name": payload.player_name,
        "score": payload.score,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    scores.append(new_entry)

    # Keep the file tidy while retaining top history
    scores.sort(key=lambda item: (-int(item.get("score", 0)), item.get("created_at", "")))
    save_scores(scores[:200])

    ranked_top = sort_and_rank(scores, limit=len(scores))
    for item in ranked_top:
        if item["id"] == new_entry["id"]:
            return item

    return {**new_entry, "rank": len(ranked_top)}
