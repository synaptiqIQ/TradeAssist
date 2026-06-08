# Structured Capture Approach

## Objective

Transform fragmented customer inputs into normalized, channel-agnostic qualification data that supports actionable outcomes.

## Capture Layers

1. **Common Layer**
   - customer identity and contact
   - location and access
   - urgency and preferred timing
   - free-text problem description

2. **Trade Layer**
   - trade-specific dynamic questions
   - service category inference
   - technical qualifiers and constraints

3. **Evidence Layer**
   - photo placeholders and guidance
   - reference files/notes
   - quality indicators for supplied evidence

4. **Qualification Layer**
   - urgency score and rationale
   - quote readiness score
   - missing-information warnings
   - recommended next action

## Data Shape Guidance

- `rawAnswers`: exact customer-provided values
- `normalizedAnswers`: standardized values where mapping exists
- `qualificationSummary`: generated intelligence output
- `auditMetadata`: timestamps, channel, source context

## Design Rules

- ask minimum high-impact questions first
- branch dynamically by trade template and risk triggers
- preserve unknown/null explicitly (never infer false)
- keep raw and normalized data side-by-side
- make missing-information detection deterministic

## Output Contract (Framework-Level)

- structured enquiry payload
- qualification summary payload
- missing-information payload
- recommended action payload
