"""Guarded AI layer for SongNhat VoC Insight Engine.

Wraps optional hybrid/external AI classifiers behind Core B's deterministic
PII masking (SEC 03), prompt-injection framing (SEC 07), token/pass caps (DAT 03),
independent priority scanning (ANL 05), and RFP exclusion boundaries (ANL 08, SEC 08).
"""

from .guarded_adapter import (
    analyze_guarded,
    answer_copilot_safe,
    build_intelligence_summary_safe,
    list_providers_safe,
)

__all__ = [
    "analyze_guarded",
    "answer_copilot_safe",
    "build_intelligence_summary_safe",
    "list_providers_safe",
]
