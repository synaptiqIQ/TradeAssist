# Electrician Industry Distillation

## Purpose

Define consistent qualification for electrical enquiries with strong safety-first triage and clear scope capture.

## Business Type

- Trade: Electrician
- Typical operating model: mobile field response plus planned installs/upgrades

## Common Enquiry Types

- Power outage or intermittent tripping
- Fault finding for circuits/outlets/lights
- Switchboard issues or upgrade enquiries
- New installations (lights, outlets, appliances)
- Safety checks and compliance work

## Quote Readiness Objective

Collect enough information to determine:

1. immediate electrical hazard level
2. likely fault vs installation scope
3. required skill/equipment readiness
4. whether remote quote is feasible or site inspection is mandatory

## Essential Qualification Questions

- What is the primary issue?
- Any burning smell, sparks, heat or smoke?
- Is power partially or fully out?
- Which rooms/circuits are affected?
- When did this start?
- Property type and switchboard accessibility?
- Preferred attendance window?

## Issue-Specific Qualification Questions

### Outage / Tripping
- Which breakers are tripping?
- Is issue constant or intermittent?
- Any recently installed appliances?

### Switchboard
- Is board old, overloaded, or visibly damaged?
- Any compliance/upgrade requirement known?

### New Install
- What exactly needs installation?
- Existing wiring point available?
- Indoor/outdoor and access constraints?

## Structured Data Capture Approach

- `intent`: outage, fault_find, switchboard, install, safety_check, other
- `hazard_flags`: sparks, smell, heat, smoke, exposed_wiring, water_proximity
- `impact_scope`: full_outage, partial_outage, affected_zones
- `asset_context`: switchboard_notes, appliance_context
- `timing`: issue_start, preferred_time

## Technical Subject Matter Areas

- Circuit fault behavior
- Switchboard and protection device context
- Installation planning constraints
- Electrical safety and risk indicators

## Parts/Materials Knowledge Categories

- Breakers, RCBO/RCD categories
- Outlet/switch/lighting components
- Cabling and conduit categories
- Mounting/hardware accessories

## Indicative Pricing Notes

Pricing references are placeholders only.
Actual costs vary by region, supplier pricing, compliance requirements, after-hours load and date.

Placeholder pricing categories:

- Attendance type: standard, urgent, after-hours
- Work type: fault finding, minor repair, major repair, installation
- Parts complexity: low, medium, high

Live pricing should later be powered by validated supplier and regional data.

## Urgency Rules

Elevate urgency when:

- burning smell/sparks/heat is reported
- exposed wiring is present
- water is near electrical points
- full outage impacts critical operations

## Photo Capture Instructions

- Switchboard overview with breaker positions
- Close-up of affected outlet/fitting (only if safe)
- Any visible damage indicators
- Device labels for appliance-related issues

## AI Summary Output Format

- **Headline**: core electrical issue statement
- **Safety Flags**: explicit risk indicators
- **Urgency**: low/medium/high/emergency + rationale
- **Scope**: fault vs install classification
- **Missing Information**: unresolved critical details
- **Recommended Next Action**: urgent dispatch, follow-up, site assessment, quote prep

## Missing Information Rules

Flag missing if absent:

- hazard confirmation (sparks/smell/heat)
- outage scope (partial/full/zone)
- affected circuits or fixtures
- location/access details
- safe visual evidence where feasible

## Suggested Customer Response Patterns

- Safety-critical:
  - prioritize safety instructions first
  - advise power isolation where appropriate
  - confirm urgent attendance path
- Non-critical fault:
  - confirm fault scope
  - request remaining details/photos
  - provide inspection/quote next step
- Installation:
  - acknowledge installation request
  - confirm site and requirements
  - provide quote workflow and timing
