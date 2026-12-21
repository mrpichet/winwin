import type { FlowAnalysis, FlowDetail } from '../../../../api/flowTypes';

export interface PreviewScoreRow {
  id: string;
  name: string;
  frequency: number;
  weight: number;
  score: number;
}

export interface TechniqueOutputProps {
  flow: FlowDetail;
  scores: readonly PreviewScoreRow[];
  analysis: FlowAnalysis | null;
}
