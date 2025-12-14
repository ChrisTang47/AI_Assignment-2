/**
 * AI Image Classifier using Transfer Learning (MobileNet V2)
 * Classifies images as buildings vs non-buildings
 */

import * as tf from '@tensorflow/tfjs';
import * as mobilenet from '@tensorflow-models/mobilenet';
import * as sharp from 'sharp';
import * as fs from 'fs-extra';
import { AIClassificationResult, ModelConfig, BuildingDetectionResult } from '../types/ai-types';

export class ImageClassifier {
  private model: mobilenet.MobileNet | null = null;
  private config: ModelConfig;
  
  // Building-related ImageNet classes (1000 classes from MobileNet)
  private buildingClasses = [
    'church', 'palace', 'monastery', 'castle', 'mosque',
    'library', 'barn', 'greenhouse', 'boathouse', 'prison',
    'cliff dwelling', 'lakeside', 'seashore', 'promontory',
    'alp', 'valley', 'volcano', 'cliff', 'sandbar',
    'theatre', 'cinema', 'restaurant', 'bakery', 'bookshop',
    'toyshop', 'fountain', 'triumphal arch', 'steel arch bridge',
    'suspension bridge', 'viaduct', 'stone wall', 'picket fence',
    'worm fence', 'tile roof', 'thatch', 'dome', 'column',
    'obelisk', 'totem pole', 'bell tower', 'water tower',
    'mobile home', 'dwelling', 'tile roof', 'window',
    'sliding door', 'revolving door', 'window shade',
    'window screen', 'fire escape', 'street sign',
    'traffic light', 'lampshade', 'beacon', 'lightship'
  ];
  
  constructor(config?: Partial<ModelConfig>) {
    this.config = {
      modelName: 'mobilenet',
      version: 2,
      alpha: 1.0,
      minConfidence: 0.6,
      batchSize: 10,
      imageSize: 224,
      ...config
    };
  }
  
  /**
   * Load MobileNet pretrained model (Transfer Learning)
   */
  async loadModel(): Promise<void> {
    console.log('🤖 Loading MobileNet V2 model (Transfer Learning)...');
    console.log(`   Backend: ${tf.getBackend()}`);
    console.log(`   Version: ${this.config.version}, Alpha: ${this.config.alpha}`);
    
    try {
      const startTime = Date.now();
      
      // Load MobileNet V2 pretrained on ImageNet
      this.model = await mobilenet.load({
        version: this.config.version,
        alpha: this.config.alpha
      });
      
      const loadTime = Date.now() - startTime;
      
      console.log(`✅ MobileNet model loaded successfully (${loadTime}ms)`);
      console.log(`   Model: MobileNet V${this.config.version} (${this.config.alpha})`);
      console.log(`   Trained on: ImageNet (1000 classes)`);
      console.log(`   Transfer Learning: Using pretrained weights`);
      
    } catch (error: any) {
      throw new Error(`Failed to load MobileNet model: ${error.message}`);
    }
  }
  
  /**
   * Preprocess image for MobileNet input
   */
  private async preprocessImage(imagePath: string): Promise<tf.Tensor3D | null> {
    try {
      // Read and resize image using sharp
      const imageBuffer = await sharp.default(imagePath)
        .resize(this.config.imageSize, this.config.imageSize, {
          fit: 'cover',
          position: 'center'
        })
        .raw()
        .toBuffer({ resolveWithObject: true });
      
      // Create tensor from raw pixels
      const { data, info } = imageBuffer;
      const imageTensor = tf.tensor3d(
        new Uint8Array(data),
        [info.height, info.width, info.channels]
      );
      
      // Normalize to [0, 1] and ensure RGB (3 channels)
      const normalized = imageTensor.toFloat().div(255.0);
      imageTensor.dispose();
      
      return normalized as tf.Tensor3D;
      
    } catch (error: any) {
      console.error(`   ⚠️  Failed to preprocess ${imagePath}: ${error.message}`);
      return null;
    }
  }
  
  /**
   * Classify single image using Transfer Learning
   */
  async classifyImage(imageId: number, imagePath: string): Promise<AIClassificationResult> {
    if (!this.model) {
      throw new Error('Model not loaded. Call loadModel() first.');
    }
    
    const startTime = Date.now();
    
    try {
      // Check if file exists
      if (!await fs.pathExists(imagePath)) {
        return {
          imageId,
          imagePath,
          isBuilding: false,
          confidence: 0,
          topPredictions: [],
          processingTime: Date.now() - startTime,
          error: 'File not found'
        };
      }
      
      // 1. Preprocess image
      const imageTensor = await this.preprocessImage(imagePath);
      
      if (!imageTensor) {
        return {
          imageId,
          imagePath,
          isBuilding: false,
          confidence: 0,
          topPredictions: [],
          processingTime: Date.now() - startTime,
          error: 'Failed to preprocess image'
        };
      }
      
      // 2. Run inference using MobileNet (Transfer Learning)
      const predictions = await this.model.classify(imageTensor as any);
      
      // 3. Clean up tensor
      imageTensor.dispose();
      
      // 4. Detect if image contains building
      const buildingResult = this.detectBuilding(predictions);
      
      // 5. Predict architecture style (heuristic based on ImageNet classes)
      const styleResult = this.predictArchitectureStyle(predictions);
      
      const processingTime = Date.now() - startTime;
      
      return {
        imageId,
        imagePath,
        isBuilding: buildingResult.isBuilding,
        confidence: buildingResult.confidence,
        predictedStyle: styleResult.style,
        styleConfidence: styleResult.confidence,
        topPredictions: predictions.slice(0, 5).map(p => ({
          className: p.className,
          probability: p.probability
        })),
        processingTime
      };
      
    } catch (error: any) {
      const processingTime = Date.now() - startTime;
      
      return {
        imageId,
        imagePath,
        isBuilding: false,
        confidence: 0,
        topPredictions: [],
        processingTime,
        error: error.message
      };
    }
  }
  
  /**
   * Batch classify images with progress reporting
   */
  async classifyBatch(
    images: Array<{ id: number; path: string }>,
    onProgress?: (processed: number, total: number) => void
  ): Promise<AIClassificationResult[]> {
    console.log(`🔄 Classifying batch of ${images.length} images...`);
    
    const results: AIClassificationResult[] = [];
    let processed = 0;
    
    for (const image of images) {
      try {
        const result = await this.classifyImage(image.id, image.path);
        results.push(result);
        
        processed++;
        
        // Progress callback
        if (onProgress) {
          onProgress(processed, images.length);
        }
        
        // Log progress every 10 images
        if (processed % 10 === 0) {
          const percentage = (processed / images.length * 100).toFixed(1);
          const avgTime = results.reduce((sum, r) => sum + r.processingTime, 0) / results.length;
          const remaining = (images.length - processed) * avgTime / 1000 / 60;
          
          console.log(`   Progress: ${processed}/${images.length} (${percentage}%) | ` +
                      `Avg: ${avgTime.toFixed(0)}ms | ` +
                      `ETA: ${remaining.toFixed(1)} min`);
        }
        
      } catch (error: any) {
        console.error(`   ❌ Failed to classify image ${image.id}: ${error.message}`);
        
        results.push({
          imageId: image.id,
          imagePath: image.path,
          isBuilding: false,
          confidence: 0,
          topPredictions: [],
          processingTime: 0,
          error: error.message
        });
      }
    }
    
    return results;
  }
  
  /**
   * Detect if image contains building based on ImageNet predictions
   */
  private detectBuilding(predictions: Array<{ className: string; probability: number }>): BuildingDetectionResult {
    const matchedClasses: string[] = [];
    let maxConfidence = 0;
    
    // Check top 5 predictions
    for (const pred of predictions.slice(0, 5)) {
      const className = pred.className.toLowerCase();
      
      // Check if matches building-related classes
      for (const buildingClass of this.buildingClasses) {
        if (className.includes(buildingClass) || buildingClass.includes(className)) {
          matchedClasses.push(pred.className);
          maxConfidence = Math.max(maxConfidence, pred.probability);
        }
      }
    }
    
    const isBuilding = matchedClasses.length > 0 && maxConfidence >= this.config.minConfidence;
    
    return {
      isBuilding,
      confidence: maxConfidence,
      reason: isBuilding 
        ? `Detected building-related classes: ${matchedClasses.join(', ')}`
        : `No building classes found in top predictions`,
      matchedClasses
    };
  }
  
  /**
   * Predict architecture style based on ImageNet classes (heuristic)
   */
  private predictArchitectureStyle(predictions: Array<{ className: string; probability: number }>): {
    style: string;
    confidence: number;
  } {
    // Map ImageNet classes to architecture styles
    const styleMapping: { [key: string]: string } = {
      'church': 'gothic',
      'monastery': 'classical',
      'palace': 'baroque',
      'castle': 'gothic',
      'mosque': 'islamic',
      'greenhouse': 'modern',
      'mobile home': 'contemporary',
      'steel arch bridge': 'modern',
      'suspension bridge': 'modern',
      'dome': 'renaissance',
      'column': 'classical',
      'obelisk': 'classical',
      'theatre': 'classical',
      'fountain': 'baroque'
    };
    
    for (const pred of predictions) {
      const className = pred.className.toLowerCase();
      
      for (const [keyword, style] of Object.entries(styleMapping)) {
        if (className.includes(keyword)) {
          return {
            style,
            confidence: pred.probability
          };
        }
      }
    }
    
    return {
      style: 'unknown',
      confidence: 0
    };
  }
  
  /**
   * Get model information
   */
  getModelInfo(): any {
    return {
      name: 'MobileNet',
      version: this.config.version,
      alpha: this.config.alpha,
      backend: tf.getBackend(),
      transferLearning: true,
      pretrainedOn: 'ImageNet (1000 classes)',
      inputShape: [this.config.imageSize, this.config.imageSize, 3]
    };
  }
  
  /**
   * Clean up resources
   */
  dispose(): void {
    if (this.model) {
      // Dispose TensorFlow backend
      tf.disposeVariables();
      console.log('✅ Model resources disposed');
    }
  }
}
