/**
 * ค่าคงที่กลางของ CAR Flow (storage keys, process options, RPN thresholds, effort formula).
 */

export const FLOW_STORAGE_KEYS = {
  productServiceIds: 'car-flow:product-service-ids',
  selectedTechniques: 'car-flow:selected-techniques:',
  step1Meta: 'car-flow:step1-meta:',
  step4Fmea: 'car-flow:step4:fmea:',
  step4Pick: 'car-flow:step4:pick:',
  step4PrimaryTech: 'car-flow:step4:primary-tech:',
  step4ParetoThreshold: 'car-flow:step4:pareto-threshold:',
  step4Histogram: 'car-flow:step4:histogram:',
  step6Methods: 'car-flow:step6:methods:',
  step6Meta: 'car-flow:step6:meta:',
  step6Fishbone: 'car-flow:step6:fishbone-v2:',
  step6FiveWhys: 'car-flow:step6:five-whys-v2:',
  step6Fmea: 'car-flow:step6:fmea-v2:',
  step6FishboneDetails: 'car-flow:step6:fishbone-details:',
  step6FiveWhysDetails: 'car-flow:step6:five-whys-details:',
  step6CarInfo: 'car-flow:step6:car-info:',
  actionProposal: 'car-flow:ap-info-v2:',
} as const;

export const RECOMMENDED_RPN_THRESHOLD = 701;
export const MEDIUM_RPN_THRESHOLD = 301;
export const EFFORT_MINUTES_PER_MANDAY = 480; // 60 min × 8 hours

export const PROCESS_OPTIONS = ['WIP-SE', 'WIP-PM', 'WIP-MAS', 'WIP-PR', 'WIP-PPQA'] as const;
export type ProcessType = (typeof PROCESS_OPTIONS)[number];
