import { strict as assert } from 'node:assert';

import {
  getConsumerQuestionForField,
  inferFieldIdFromQuestionText,
  resolveQualificationFieldAnswer,
} from '@/data/intelligence/qualificationFieldRegistry';

function main() {
  const overflowQuestion = getConsumerQuestionForField('overflowStatus', {
    interpretedFields: { jobDescription: 'My toilet seems blocked' },
    confirmedFields: {},
  });
  assert.ok(
    overflowQuestion?.includes("won't drain") || overflowQuestion?.includes('won t drain'),
    'Default overflow question should use consumer-friendly language',
  );

  const sewerAnswer = resolveQualificationFieldAnswer('sewerServiceType', 'On mains sewer');
  assert.equal(sewerAnswer.resolvedFields.sewerServiceType, 'mains_sewer');

  const sanitationAnswer = resolveQualificationFieldAnswer(
    'sanitationAvailable',
    'No, all toilets are backing up',
  );
  assert.equal(sanitationAnswer.resolvedFields.sanitationAvailable, false);

  const overflowAnswer = resolveQualificationFieldAnswer(
    'overflowStatus',
    "I don't know, I just know my toilet won't flush",
  );
  assert.equal(overflowAnswer.resolvedFields.overflowStatus, 'none_or_unknown');

  const insideSewageQuestion =
    'Is there any sewage or dirty water backing up or pooling anywhere inside your home?';
  assert.equal(inferFieldIdFromQuestionText(insideSewageQuestion), 'overflowStatus');

  const consumerOverflowQuestion =
    "Can you see any water or sewage overflowing anywhere right now, or is it mainly that things just won't drain?";
  assert.equal(inferFieldIdFromQuestionText(consumerOverflowQuestion), 'overflowStatus');

  const wontDrainAnswer = resolveQualificationFieldAnswer(
    'overflowStatus',
    "Things just won't drain",
  );
  assert.equal(wontDrainAnswer.resolvedFields.overflowStatus, 'none_or_unknown');

  const partialUsabilityAnswer = resolveQualificationFieldAnswer(
    'sanitationAvailable',
    'It can be flushed but drains over hours',
  );
  assert.equal(partialUsabilityAnswer.resolvedFields.sanitationAvailable, true);

  const usabilityQuestion =
    'Is the toilet currently completely blocked and unusable, or can it still be flushed with some drainage?';
  assert.equal(inferFieldIdFromQuestionText(usabilityQuestion), 'sanitationAvailable');

  const utilityQuestion =
    'Are neighbours affected too, or is there overflow from the street, footpath, or a manhole?';
  const neighborDenial = resolveQualificationFieldAnswer(
    'utilityMainSuspected',
    "I don't believe the neighbors are affected",
    utilityQuestion,
  );
  assert.equal(neighborDenial.resolvedFields.utilityMainSuspected, false);

  const septicPump = resolveQualificationFieldAnswer('sewerServiceType', 'The septic pump seems to not be working');
  assert.equal(septicPump.resolvedFields.sewerServiceType, 'septic');

  console.log('Qualification field registry tests passed');
}

main();
