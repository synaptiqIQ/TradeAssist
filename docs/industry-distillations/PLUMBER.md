# Plumber Industry Distillation

## Purpose

Define how plumbing enquiries are qualified into structured, quote-ready and triage-ready job intelligence.

## Business Type

- Trade: Plumber
- Typical operating model: mobile field service with emergency and non-emergency work

## Common Enquiry Types

- Burst pipes and active leaks
- Blocked drains, toilets and sewer issues
- Hot water service faults
- Tap, shower, toilet or mixer replacement
- New fixture installation or upgrades

## Quote Readiness Objective

Collect enough detail to determine:

1. emergency dispatch vs planned attendance
2. likely scope category (repair, replacement, install)
3. first-visit readiness (tools, parts category, access)
4. whether quote can be preliminary or requires site inspection

## Essential Qualification Questions

- What is the main issue in one sentence?
- Is water currently leaking or overflowing?
- When did the issue start?
- Is the water supply isolated/shut off?
- Property type (house/apartment/commercial)?
- Job location and access constraints?
- Preferred attendance window?

## Issue-Specific Qualification Questions

### Burst Pipe / Leak
- Is leak active right now?
- Is leak internal or external?
- Any flooding or property damage?

### Blocked Drain
- Which fixture is affected (sink, toilet, stormwater, sewer)?
- Is there slow drainage, complete blockage, or backflow?
- Any recurring history of blockages?

### Hot Water
- No hot water, low temperature, noise, or leak?
- System type known? (gas/electric/heat pump/solar)
- Approximate age of unit if known?

## Structured Data Capture Approach

- `intent`: leak, blockage, hot_water, fixture_install, other
- `severity_flags`: active_leak, overflow, backflow, no_hot_water
- `property_context`: property_type, access_notes
- `timing`: issue_start, preferred_time
- `assets`: unit_type, fixture_type (if applicable)

## Technical Subject Matter Areas

- Water supply and isolation logic
- Wastewater and drainage behavior
- Hot water system diagnostics
- Fixture compatibility and compliance context

## Parts/Materials Knowledge Categories

- Pipe and fitting categories
- Seals, valves, tapware components
- Hot water unit categories and accessories
- Drain clearing consumables and replacement components

## Indicative Pricing Notes

Pricing must be treated as indicative ranges only.
Final pricing varies by region, supplier availability, callout timing, compliance requirements and date.

Placeholder pricing categories:

- Callout category: standard, urgent, after-hours
- Work complexity: minor repair, moderate repair, major repair/replacement
- Parts band: low, medium, high

Live price computation should be connected later to validated supplier and regional pricing data.

## Urgency Rules

Elevate urgency when:

- active leak/flooding is present
- sewage backflow or contamination risk exists
- water cannot be isolated safely
- vulnerable occupants are impacted by no hot water (contextual)

## Photo Capture Instructions

- Wide shot of affected area
- Close-up of leak/blockage source
- Hot water unit label/plate if relevant
- Shut-off valve/meter area if visible
- Any property damage progression areas

## AI Summary Output Format

- **Headline**: concise issue statement
- **Intent**: primary plumbing job category
- **Urgency**: low/medium/high/emergency + rationale
- **Scope Signals**: repair vs replacement indicators
- **Missing Information**: blocking details still required
- **Recommended Next Action**: dispatch, follow-up, site visit, quote prep

## Missing Information Rules

Flag missing if absent:

- active status (is it occurring now?)
- affected system/fixture
- address and access details
- preferred time window
- at least one useful photo for visual triage (where feasible)

## Suggested Customer Response Patterns

- Emergency:
  - acknowledge urgency
  - provide immediate safety guidance
  - confirm earliest attendance window
- Standard repair:
  - confirm issue understanding
  - request any missing details/photos
  - provide next-step ETA for quote/visit
- Quote/installation:
  - confirm requested service
  - outline quote pathway (remote estimate vs site visit)
