import { BusinessIntelligenceConfig, IndustryId } from '@/types/intelligence';

import { electricianIntelligenceConfig } from './electrician';
import { landscaperIntelligenceConfig } from './landscaper';
import { plumberIntelligenceConfig } from './plumber';

export {
  plumberIntelligenceConfig,
  electricianIntelligenceConfig,
  landscaperIntelligenceConfig,
};

export const BUSINESS_INTELLIGENCE_CONFIGS: BusinessIntelligenceConfig[] = [
  plumberIntelligenceConfig,
  electricianIntelligenceConfig,
 landscaperIntelligenceConfig,
];

export const BUSINESS_INTELLIGENCE_BY_ID: Record<
  IndustryId,
  BusinessIntelligenceConfig
> = BUSINESS_INTELLIGENCE_CONFIGS.reduce(
  (acc, config) => {
    acc[config.businessTypeId] = config;
    return acc;
  },
  {} as Record<IndustryId, BusinessIntelligenceConfig>,
);
