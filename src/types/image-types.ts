export interface ImageInfo {
  id: number;
  filename: string;
  localPath: string;
  size: number;
  hash?: string;
  quality?: number;
  isValid?: boolean;
  isDuplicate?: boolean;
  duplicateOf?: number;
}

export interface CleaningResult {
  totalImages: number;
  validImages: number;
  invalidImages: number;
  duplicates: number;
  cleaned: number;
  errors: string[];
}

export interface ValidationOptions {
  checkFileSize?: boolean;
  minFileSize?: number;
  maxFileSize?: number;
  allowedExtensions?: string[];
}

export interface QualityOptions {
  sizeWeightFactor?: number;
  nameQualityHints?: {
    positive: string[];
    negative: string[];
  };
}
