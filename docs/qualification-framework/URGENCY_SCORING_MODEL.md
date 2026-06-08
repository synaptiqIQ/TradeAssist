# Urgency Scoring Model

## Purpose

Create a transparent and deterministic urgency score (0-100) to drive triage and response prioritization.

## Score Bands

- **0-34**: Low
- **35-64**: Medium
- **65-84**: High
- **85-100**: Emergency

## Input Signals

- customer-declared urgency
- trade-specific hazard flags
- operational impact severity
- deadline/time pressure
- vulnerable-customer or business-critical context (future)

## Rule Mechanics (Phase-Appropriate)

1. start from base score by declared urgency
2. apply additive/subtractive rule deltas from trade template
3. apply cap and floor to maintain 0-100 bounds
4. map final score to urgency label

## Explainability Requirements

Every score must include:

- contributing rule list
- each delta applied
- final score and label
- confidence note if key information is missing

## Output Fields

- `urgencyScore`
- `urgencyLabel`
- `urgencyRationale[]`
- `recommendedNextAction`
