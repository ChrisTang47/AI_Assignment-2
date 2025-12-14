/**
 * AI Classification Types for Transfer Learning
 * Using MobileNet V2 for building detection
 */

export interface AIClassificationResult {
  imageId: number;
  imagePath: string;
  isBuilding: boolean;
  confidence: number;
  predictedStyle?: string;
  styleConfidence?: number;
  topPredictions: Array<{
    className: string;
    probability: number;
  }>;
  processingTime: number;
  error?: string;
}

export interface ModelConfig {
  modelName: 'mobilenet';
  version: 1 | 2;
  alpha: 0.25 | 0.5 | 0.75 | 1.0;
  minConfidence: number;
  batchSize: number;
  imageSize: number;
}

export interface BuildingDetectionResult {
  isBuilding: boolean;
  confidence: number;
  reason: string;
  matchedClasses: string[];
}

export interface FilteringCriteria {
  minBuildingConfidence: number;
  minQualityScore: number;
  targetImageCount: number;
  ensureStyleDiversity: boolean;
}

export interface AICleaningReport {
  totalProcessed: number;
  totalClassified: number;
  buildingImages: number;
  nonBuildingImages: number;
  buildingPercentage: number;
  averageConfidence: number;
  averageProcessingTime: number;
  styleDistribution: { [key: string]: number };
  modelInfo: {
    name: string;
    version: string;
    backend: string;
  };
  timestamp: string;
  processingDuration: number;
}

export interface BatchProcessingProgress {
  processed: number;
  total: number;
  percentage: number;
  currentBatch: number;
  totalBatches: number;
  estimatedTimeRemaining: number;
}
