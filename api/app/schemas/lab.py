"""Payloads for the Lab (camelCase on the wire)."""

import uuid
from datetime import datetime
from typing import Annotated, Literal, Optional, Union

from pydantic import Field, field_validator

from app.schemas.content import CamelModel, ShortStr, Slug, _http_url

# Postgres JSON can't hold NaN or infinity, and a chart can't draw them
Number = Annotated[float, Field(allow_inf_nan=False)]
MetricName = Annotated[str, Field(min_length=1, max_length=60)]
Percent = Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)]


class RunIn(CamelModel):
    title: Annotated[str, Field(min_length=1, max_length=200)]
    description: Annotated[str, Field(max_length=2000)] = ""
    model_slug: Optional[Slug] = None
    hardware: ShortStr = ""
    config: Annotated[dict[str, Union[bool, int, Number, str]], Field(max_length=60)] = Field(default_factory=dict)
    total_steps: Optional[Annotated[int, Field(ge=1, le=2_000_000_000)]] = None
    metric_name: Annotated[str, Field(min_length=1, max_length=100)]
    metric_unit: Annotated[str, Field(max_length=20)] = ""
    lower_is_better: bool = False
    # Announce it before it starts, so people can guess early; the first logged point makes it live
    scheduled: bool = False


class SystemLoad(CamelModel):
    cpu: Optional[Percent] = None
    gpu: Optional[Annotated[list[Percent], Field(max_length=64)]] = None
    gpu_memory: Optional[Annotated[list[Percent], Field(max_length=64)]] = None


class PointIn(CamelModel):
    step: Annotated[int, Field(ge=0, le=2_000_000_000)]
    metrics: Annotated[dict[MetricName, Number], Field(max_length=30)]
    system: Optional[SystemLoad] = None
    at: Optional[datetime] = None


class PointsIn(CamelModel):
    points: Annotated[list[PointIn], Field(min_length=1, max_length=500)]


class NoteIn(CamelModel):
    kind: Literal["worked", "failed", "note"] = "note"
    text: Annotated[str, Field(min_length=1, max_length=1000)]
    step: Optional[Annotated[int, Field(ge=0, le=2_000_000_000)]] = None


class FinishIn(CamelModel):
    score: Optional[Number] = None
    status: Literal["finished", "failed", "stopped"] = "finished"


class GuessIn(CamelModel):
    visitor: Annotated[str, Field(min_length=16, max_length=100)]
    value: Annotated[float, Field(allow_inf_nan=False, ge=-1e9, le=1e9)]


class ReproductionIn(CamelModel):
    model: Slug
    benchmark: Annotated[str, Field(min_length=1, max_length=100)]
    score: Annotated[float, Field(allow_inf_nan=False, ge=-1e9, le=1e9)]
    hardware: ShortStr = ""
    outputs_url: Optional[Annotated[str, Field(max_length=1000)]] = None
    notes: Annotated[str, Field(max_length=1000)] = ""

    @field_validator("outputs_url")
    @classmethod
    def _outputs_url(cls, v: Optional[str]) -> Optional[str]:
        return _http_url(v)


class ReviewIn(CamelModel):
    status: Literal["accepted", "rejected", "pending"]


class PairIn(CamelModel):
    base_slug: Slug
    tuned_slug: Slug
    question: Annotated[str, Field(min_length=1, max_length=300)] = "Which answer is better?"
    prompt: Annotated[str, Field(min_length=1, max_length=4000)]
    base_output: Annotated[str, Field(min_length=1, max_length=8000)]
    tuned_output: Annotated[str, Field(min_length=1, max_length=8000)]


class PairsIn(CamelModel):
    pairs: Annotated[list[PairIn], Field(min_length=1, max_length=200)]


class PairPatch(CamelModel):
    active: bool


class VoteIn(CamelModel):
    visitor: Annotated[str, Field(min_length=16, max_length=100)]
    choice: Literal["left", "right", "tie"]


PairId = uuid.UUID
