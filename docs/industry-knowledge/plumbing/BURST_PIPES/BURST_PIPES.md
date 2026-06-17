# Burst Pipes Industry Knowledge Pack

## Source

This knowledge pack is distilled from:

- `docs/research/plumbing/BURST_PIPES_RESEARCH.md`

That research is the authoritative source for this burst-pipe scenario pack.

## Purpose

Provide structured, trade-aware burst-pipe reasoning for future intake agents so they can:

- classify likely system type from plain-English complaints
- prioritize safety and escalation before quote intent
- ask the single best follow-up question at each step
- separate urgency from quote-readiness
- collect evidence requirements consistently

## Scenario Summary

- **Scenario ID:** `plumbing_burst_pipes`
- **Scenario Name:** Plumbing Burst Pipes
- **Core principle:** system-classification and safety first, pricing second

## Typical Customer Language

- "Water is gushing from a pipe and flooding the room."
- "There is a wet patch in the yard that keeps getting bigger."
- "Our toilet and shower are backing up and it smells like sewage."
- "The hot water unit is leaking near the relief valve."
- "The meter keeps spinning even when everything is off."

## System Classification Signals

- **Potable cold water:** burst/gushing/flooding + pressure or meter clues
- **Hot water:** unit/cylinder/relief valve/no-hot-water language
- **Sewer/wastewater:** gurgling, sewage smell, overflow gully, dirty back-up
- **Stormwater:** rain-linked pit/downpipe overflow and surface flooding
- **Irrigation:** retic/solenoid/zone-keeps-running language
- **Gas-adjacent override:** gas smell or leak near gas-service corridor

## Safety and Escalation

Treat as safety-critical:

- water near electrics/switchboards
- uncontrolled flooding or structural-risk zones
- wastewater contamination exposure
- gas smell or gas-adjacent excavation
- trench instability or ground collapse

Escalate urgently when these are present, especially where isolation is not possible.

## Quote Readiness Essentials

Minimum fields before quote confidence:

- likely system type
- exact location
- isolation attempt outcome
- active flow status
- affected services
- access constraints
- evidence on hand

If these are missing, default outcome should generally be attendance/assessment required.

## Next-Best Question Strategy

Question ordering:

1. safety risk present?
2. can it be isolated?
3. what system is likely involved?
4. what location/access constraints exist?
5. what evidence can be provided now?

Use one question at a time to reduce ambiguity and improve confidence.

## Evidence Requirements

Baseline:

- one wide context photo
- one close-up leak/overflow photo
- isolation result note

Conditional:

- active flow video (if safe)
- hot-water data plate/valve photos
- CCTV/collapse evidence for suspected sewer collapse

## Confidence and Urgency Principles

- **High confidence:** symptom + context clues align to a single system
- **Medium confidence:** likely system but critical constraints missing
- **Low confidence:** multi-system ambiguity or underground/public-asset uncertainty

Urgency should be elevated immediately for flooding, sewer exposure, gas-adjacent risk, or water near electrics.

## Boundaries

- No real AI included in this pack
- No backend or pricing automation
- No DIY repair instructions
- Not legal/compliance certification advice
- Use for qualification support and safer conversational triage only
