import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  CompletedInteractionFixture,
  evaluateCompletedInteraction,
} from '@/data/intelligence/completedInteractionQuality';
import { COMPLETED_INTERACTION_QUALITY_FIXTURES } from './completedInteractionQuality.fixtures';

function loadFixturesFromArg(argPath: string | undefined): CompletedInteractionFixture[] {
  if (!argPath) return COMPLETED_INTERACTION_QUALITY_FIXTURES;
  const absolutePath = resolve(process.cwd(), argPath);
  const parsed = JSON.parse(readFileSync(absolutePath, 'utf8')) as
    | CompletedInteractionFixture
    | CompletedInteractionFixture[];
  return Array.isArray(parsed) ? parsed : [parsed];
}

async function main() {
  const fixtures = loadFixturesFromArg(process.argv[2]);
  const reports = [];
  for (const fixture of fixtures) {
    const report = await evaluateCompletedInteraction(fixture);
    reports.push(report);

    // Prints the requested output shape for CI/log review.
    console.log(
      JSON.stringify(
        {
          fixtureId: report.fixtureId,
          passed: report.passed,
          qualityScore: report.qualityScore,
          checks: report.checks.map((check) => ({
            check: check.name,
            passed: check.passed,
            details: check.details,
          })),
          missingFacts: report.missingFacts,
          repeatedQuestions: report.repeatedQuestions,
          unsafeStatements: report.unsafeStatements,
          summaryQualityWarnings: report.summaryQualityWarnings,
        },
        null,
        2,
      ),
    );

    assert.equal(report.passed, true, `[${fixture.id}] completed interaction quality checks failed`);
  }
  console.log(`Completed interaction quality tests passed (${reports.length} fixtures)`);
}

void main();
