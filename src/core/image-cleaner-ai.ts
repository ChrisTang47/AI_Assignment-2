/**
 * AI-Powered Image Cleaner using Transfer Learning
 * Extends ImageCleaner with MobileNet classification
 */

import { ImageCleaner } from './image-cleaner';
import { ImageClassifier } from '../ai/image-classifier';
import { DatabaseProxy } from '../../local_modules/better-sqlite3-proxy';
import { 
  AIClassificationResult, 
  FilteringCriteria, 
  AICleaningReport 
} from '../types/ai-types';
import { CleaningResult } from '../types/image-types';
import * as fs from 'fs-extra';
import * as path from 'path';

export class AIImageCleaner extends ImageCleaner {
  private classifier: ImageClassifier;
  private aiResults: Map<number, AIClassificationResult>;
  
  constructor(dbPath: string, options?: any) {
    super(dbPath, options);
    
    this.classifier = new ImageClassifier({
      minConfidence: 0.6,
      batchSize: 10
    });
    
    this.aiResults = new Map();
  }
  
  /**
   * 完整的 AI 驅動清理流程（支持斷點續傳）
   */
  async cleanDatasetWithAI(criteria?: Partial<FilteringCriteria>): Promise<{
    basicCleaning: CleaningResult;
    aiReport: AICleaningReport;
  }> {
    console.log('🤖 Starting AI-powered image cleaning with Transfer Learning...');
    console.log('='.repeat(70));
    
    const filterCriteria: FilteringCriteria = {
      minBuildingConfidence: 0.6,
      minQualityScore: 0.5,
      targetImageCount: 1500,
      ensureStyleDiversity: true,
      ...criteria
    };
    
    const overallStartTime = Date.now();
    
    try {
      // Step 1: 基本清理（文件驗證、MD5 去重）
      console.log('\n📋 Step 1: Basic validation and MD5 deduplication...');
      const basicCleaning = await super.cleanDataset();
      console.log(`   ✅ Basic cleaning complete: ${basicCleaning.validImages} valid, ${basicCleaning.duplicates} duplicates`);
      
      // Step 2: 準備數據庫（提前創建 AI 欄位）
      console.log('\n💾 Step 2: Preparing database (creating AI columns)...');
      await this.prepareAIColumns();
      console.log(`   ✅ Database prepared for AI processing`);
      
      // Step 3: 載入 AI 模型
      console.log('\n🤖 Step 3: Loading AI model (MobileNet V2)...');
      await this.classifier.loadModel();
      const modelInfo = this.classifier.getModelInfo();
      console.log(`   ✅ Model loaded: ${modelInfo.name} V${modelInfo.version} (Transfer Learning)`);
      
      // Step 4: AI 分類（建築物檢測，支持斷點續傳）
      console.log('\n🔍 Step 4: AI classification (building detection with resume support)...');
      await this.classifyWithAI();
      
      // Step 5: 智能篩選
      console.log('\n✂️  Step 5: Intelligent filtering based on AI results...');
      await this.filterByAI(filterCriteria);
      
      // Step 6: 生成 AI 報告
      console.log('\n📊 Step 6: Generating AI classification report...');
      const aiReport = await this.generateAIReport(overallStartTime);
      
      // Step 7: 複製清理後的圖像到 cleaned_dataset 文件夾
      console.log('\n📁 Step 7: Copying cleaned images to cleaned_dataset...');
      await this.copyCleanedImages(filterCriteria);
      
      console.log('\n✅ AI-powered cleaning completed!');
      console.log('='.repeat(70));
      
      return {
        basicCleaning,
        aiReport
      };
      
    } catch (error: any) {
      console.error('\n❌ AI cleaning failed:', error.message);
      console.error('   Stack:', error.stack);
      
      // 保存已處理的結果
      if (this.aiResults.size > 0) {
        console.log(`\n💾 Saving ${this.aiResults.size} processed results before exit...`);
        try {
          await this.saveAIResultsIncremental();
          console.log('   ✅ Progress saved! You can resume later.');
        } catch (saveError: any) {
          console.error('   ❌ Failed to save progress:', saveError.message);
        }
      }
      
      throw error;
    } finally {
      this.classifier.dispose();
    }
  }
  
  /**
   * 提前創建 AI 欄位（避免中途失敗）
   */
  private async prepareAIColumns(): Promise<void> {
    const newColumns = [
      { name: 'ai_is_building', type: 'INTEGER', default: '0' },
      { name: 'ai_confidence', type: 'REAL', default: '0.0' },
      { name: 'ai_predicted_style', type: 'TEXT', default: 'NULL' },
      { name: 'ai_style_confidence', type: 'REAL', default: '0.0' },
      { name: 'ai_top_prediction', type: 'TEXT', default: 'NULL' },
      { name: 'ai_processing_time', type: 'INTEGER', default: '0' },
      { name: 'ai_rejection_reason', type: 'TEXT', default: 'NULL' }
    ];
    
    for (const column of newColumns) {
      try {
        await this.db.execute(`
          ALTER TABLE images ADD COLUMN ${column.name} ${column.type} DEFAULT ${column.default}
        `);
        console.log(`   ✅ Created column: ${column.name}`);
      } catch (e: any) {
        // Column already exists
        if (!e.message.includes('duplicate column name')) {
          console.log(`   ℹ️  Column ${column.name} already exists`);
        }
      }
    }
  }
  
  /**
   * 使用 AI 分類所有有效圖像（支持斷點續傳）
   */
  private async classifyWithAI(): Promise<void> {
    // 獲取未處理的圖像（支持斷點續傳）
    const images = await this.db.query(`
      SELECT id, localPath
      FROM images
      WHERE validation_status = 'valid'
        AND is_duplicate = 0
        AND localPath IS NOT NULL
        AND (ai_is_building IS NULL OR ai_processing_time = 0)
      ORDER BY id
    `);
    
    // 獲取已處理的數量
    const processedCount = await this.db.query(`
      SELECT COUNT(*) as count
      FROM images
      WHERE validation_status = 'valid'
        AND is_duplicate = 0
        AND ai_processing_time > 0
    `);
    
    const alreadyProcessed = processedCount[0]?.count || 0;
    
    if (alreadyProcessed > 0) {
      console.log(`   ℹ️  Found ${alreadyProcessed} already processed images (resuming...)`);
    }
    
    console.log(`   Found ${images.length} images to classify`);
    
    if (images.length === 0) {
      if (alreadyProcessed > 0) {
        console.log('   ✅ All images already classified!');
        
        // 載入已處理的結果到內存
        const processed = await this.db.query(`
          SELECT id, ai_is_building, ai_confidence, ai_predicted_style, 
                 ai_style_confidence, ai_top_prediction, ai_processing_time
          FROM images
          WHERE ai_processing_time > 0
        `);
        
        processed.forEach((img: any) => {
          this.aiResults.set(img.id, {
            imageId: img.id,
            imagePath: '',
            isBuilding: img.ai_is_building === 1,
            confidence: img.ai_confidence,
            predictedStyle: img.ai_predicted_style,
            styleConfidence: img.ai_style_confidence,
            topPredictions: img.ai_top_prediction ? [{ className: img.ai_top_prediction, probability: img.ai_confidence }] : [],
            processingTime: img.ai_processing_time
          });
        });
      } else {
        console.log('   ⚠️  No images to classify!');
      }
      return;
    }
    
    // 批量處理
    const batchSize = 50;
    let totalProcessed = 0;
    const startTime = Date.now();
    
    for (let i = 0; i < images.length; i += batchSize) {
      const batch = images.slice(i, i + batchSize);
      
      const batchData = batch.map(img => ({
        id: img.id,
        path: img.localPath
      }));
      
      const currentBatch = Math.floor(i / batchSize) + 1;
      const totalBatches = Math.ceil(images.length / batchSize);
      
      console.log(`\n   Batch ${currentBatch}/${totalBatches} (${alreadyProcessed + totalProcessed}/${alreadyProcessed + images.length} total):`);
      
      try {
        const results = await this.classifier.classifyBatch(batchData);
        
        // 保存結果到內存
        results.forEach(result => {
          this.aiResults.set(result.imageId, result);
        });
        
        // 立即保存到數據庫（增量保存，避免中斷丟失進度）
        await this.saveAIResultsBatch(results);
        
        totalProcessed += results.length;
        
        // 統計當前批次
        const batchBuildings = results.filter(r => r.isBuilding).length;
        const batchAvgConfidence = results.reduce((sum, r) => sum + r.confidence, 0) / results.length;
        
        console.log(`   Buildings detected: ${batchBuildings}/${results.length}`);
        console.log(`   Avg confidence: ${batchAvgConfidence.toFixed(3)}`);
        console.log(`   ✅ Batch saved to database`);
        
      } catch (error: any) {
        console.error(`   ❌ Batch ${currentBatch} failed: ${error.message}`);
        console.log(`   ℹ️  Continuing with next batch...`);
      }
    }
    
    const totalTime = (Date.now() - startTime) / 1000 / 60;
    console.log(`\n   ✅ AI classification complete:`);
    console.log(`      Total processed: ${totalProcessed}/${images.length}`);
    console.log(`      Overall total: ${alreadyProcessed + totalProcessed} images`);
    console.log(`      Total time: ${totalTime.toFixed(1)} minutes`);
    console.log(`      Avg time per image: ${((Date.now() - startTime) / totalProcessed).toFixed(0)}ms`);
  }
  
  /**
   * 增量保存單批次結果
   */
  private async saveAIResultsBatch(results: AIClassificationResult[]): Promise<void> {
    for (const result of results) {
      try {
        await this.db.update('images', {
          ai_is_building: result.isBuilding ? 1 : 0,
          ai_confidence: result.confidence,
          ai_predicted_style: result.predictedStyle || null,
          ai_style_confidence: result.styleConfidence || 0,
          ai_top_prediction: result.topPredictions[0]?.className || null,
          ai_processing_time: result.processingTime
        }, 'id = ?', [result.imageId]);
      } catch (error: any) {
        console.error(`      ⚠️  Failed to save image ${result.imageId}: ${error.message}`);
      }
    }
  }
  
  /**
   * 根據 AI 結果進行智能篩選
   */
  private async filterByAI(criteria: FilteringCriteria): Promise<void> {
    console.log(`   Filtering criteria:`);
    console.log(`      Min building confidence: ${criteria.minBuildingConfidence}`);
    console.log(`      Target image count: ${criteria.targetImageCount}`);
    
    let kept = 0;
    let removed = 0;
    const styleCount: { [key: string]: number } = {};
    const removalReasons: { [key: string]: number } = {};
    
    for (const [imageId, result] of this.aiResults.entries()) {
      const shouldKeep = 
        result.isBuilding &&
        result.confidence >= criteria.minBuildingConfidence &&
        !result.error;
      
      if (shouldKeep) {
        kept++;
        
        // 統計風格分佈
        if (result.predictedStyle && result.predictedStyle !== 'unknown') {
          styleCount[result.predictedStyle] = (styleCount[result.predictedStyle] || 0) + 1;
        }
        
        // 更新為 AI 驗證通過
        await this.db.update('images', {
          validation_status: 'ai_validated',
          ai_is_building: 1,
          ai_confidence: result.confidence
        }, 'id = ?', [imageId]);
        
      } else {
        removed++;
        
        // 確定移除原因
        let reason = 'Unknown';
        if (result.error) {
          reason = `Error: ${result.error}`;
        } else if (!result.isBuilding) {
          reason = 'Not a building';
        } else if (result.confidence < criteria.minBuildingConfidence) {
          reason = `Low confidence (${result.confidence.toFixed(2)})`;
        }
        
        removalReasons[reason] = (removalReasons[reason] || 0) + 1;
        
        // 標記為 AI 移除
        await this.db.update('images', {
          validation_status: 'removed_by_ai',
          ai_is_building: 0,
          ai_confidence: result.confidence,
          ai_rejection_reason: reason
        }, 'id = ?', [imageId]);
      }
    }
    
    console.log(`\n   ✅ Filtering complete:`);
    console.log(`      Kept (AI validated): ${kept} images`);
    console.log(`      Removed by AI: ${removed} images`);
    
    if (Object.keys(styleCount).length > 0) {
      console.log(`\n      Style distribution:`);
      Object.entries(styleCount)
        .sort((a, b) => b[1] - a[1])
        .forEach(([style, count]) => {
          console.log(`         ${style}: ${count}`);
        });
    }
    
    if (Object.keys(removalReasons).length > 0) {
      console.log(`\n      Removal reasons:`);
      Object.entries(removalReasons)
        .sort((a, b) => b[1] - a[1])
        .forEach(([reason, count]) => {
          console.log(`         ${reason}: ${count}`);
        });
    }
  }
  
  /**
   * 保存 AI 分類結果到數據庫（已在 classifyWithAI 中增量保存）
   */
  private async saveAIResults(): Promise<void> {
    console.log(`   ℹ️  AI results already saved incrementally during classification`);
    console.log(`   Total results in memory: ${this.aiResults.size}`);
  }
  
  /**
   * 增量保存結果（用於錯誤恢復）
   */
  private async saveAIResultsIncremental(): Promise<void> {
    let updated = 0;
    for (const [imageId, result] of this.aiResults.entries()) {
      try {
        await this.db.update('images', {
          ai_is_building: result.isBuilding ? 1 : 0,
          ai_confidence: result.confidence,
          ai_predicted_style: result.predictedStyle || null,
          ai_style_confidence: result.styleConfidence || 0,
          ai_top_prediction: result.topPredictions[0]?.className || null,
          ai_processing_time: result.processingTime
        }, 'id = ?', [imageId]);
        
        updated++;
      } catch (error: any) {
        console.error(`      ⚠️  Failed to update image ${imageId}: ${error.message}`);
      }
    }
    
    console.log(`   ✅ Saved ${updated} results`);
  }
  
  /**
   * 生成 AI 分析報告
   */
  private async generateAIReport(startTime: number): Promise<AICleaningReport> {
    const buildingImages = Array.from(this.aiResults.values()).filter(r => r.isBuilding);
    const nonBuildingImages = this.aiResults.size - buildingImages.length;
    
    const avgConfidence = this.aiResults.size > 0
      ? Array.from(this.aiResults.values()).reduce((sum, r) => sum + r.confidence, 0) / this.aiResults.size
      : 0;
    
    const avgProcessingTime = this.aiResults.size > 0
      ? Array.from(this.aiResults.values()).reduce((sum, r) => sum + r.processingTime, 0) / this.aiResults.size
      : 0;
    
    // 風格分佈統計
    const styleDistribution: { [key: string]: number } = {};
    buildingImages.forEach(result => {
      if (result.predictedStyle && result.predictedStyle !== 'unknown') {
        styleDistribution[result.predictedStyle] = 
          (styleDistribution[result.predictedStyle] || 0) + 1;
      }
    });
    
    const modelInfo = this.classifier.getModelInfo();
    const totalDuration = (Date.now() - startTime) / 1000;
    
    const report: AICleaningReport = {
      totalProcessed: this.aiResults.size,
      totalClassified: this.aiResults.size,
      buildingImages: buildingImages.length,
      nonBuildingImages,
      buildingPercentage: this.aiResults.size > 0 
        ? (buildingImages.length / this.aiResults.size * 100) 
        : 0,
      averageConfidence: avgConfidence,
      averageProcessingTime: avgProcessingTime,
      styleDistribution,
      modelInfo: {
        name: modelInfo.name,
        version: `V${modelInfo.version} (Alpha ${modelInfo.alpha})`,
        backend: modelInfo.backend
      },
      timestamp: new Date().toISOString(),
      processingDuration: totalDuration
    };
    
    // 保存 JSON 報告
    const reportDir = path.join(process.cwd(), 'reports', 'ai-analysis');
    await fs.ensureDir(reportDir);
    
    await fs.writeJson(
      path.join(reportDir, 'ai-classification-report.json'), 
      report, 
      { spaces: 2 }
    );
    
    // 保存文本報告
    const textReport = this.formatTextReport(report);
    await fs.writeFile(
      path.join(reportDir, 'ai-classification-report.txt'),
      textReport
    );
    
    // 打印摘要
    console.log(`\n   📊 AI Classification Summary:`);
    console.log(`      Total classified: ${report.totalClassified}`);
    console.log(`      Building images: ${report.buildingImages} (${report.buildingPercentage.toFixed(1)}%)`);
    console.log(`      Non-building: ${report.nonBuildingImages}`);
    console.log(`      Avg confidence: ${report.averageConfidence.toFixed(3)}`);
    console.log(`      Avg processing time: ${report.averageProcessingTime.toFixed(0)}ms`);
    console.log(`      Total duration: ${(report.processingDuration / 60).toFixed(1)} minutes`);
    console.log(`      Model: ${report.modelInfo.name} ${report.modelInfo.version}`);
    console.log(`      Transfer Learning: Yes (pretrained on ImageNet)`);
    
    return report;
  }
  
  /**
   * 格式化文本報告
   */
  private formatTextReport(report: AICleaningReport): string {
    let text = '';
    text += '='.repeat(70) + '\n';
    text += 'AI IMAGE CLASSIFICATION REPORT (Transfer Learning)\n';
    text += '='.repeat(70) + '\n\n';
    
    text += 'Model Information:\n';
    text += '-'.repeat(70) + '\n';
    text += `Model: ${report.modelInfo.name} ${report.modelInfo.version}\n`;
    text += `Backend: ${report.modelInfo.backend}\n`;
    text += `Transfer Learning: Yes (pretrained on ImageNet 1000 classes)\n`;
    text += `Timestamp: ${report.timestamp}\n\n`;
    
    text += 'Classification Results:\n';
    text += '-'.repeat(70) + '\n';
    text += `Total Images Classified: ${report.totalClassified}\n`;
    text += `Building Images: ${report.buildingImages} (${report.buildingPercentage.toFixed(1)}%)\n`;
    text += `Non-Building Images: ${report.nonBuildingImages}\n`;
    text += `Average Confidence: ${report.averageConfidence.toFixed(3)}\n\n`;
    
    text += 'Performance Metrics:\n';
    text += '-'.repeat(70) + '\n';
    text += `Average Processing Time: ${report.averageProcessingTime.toFixed(0)}ms per image\n`;
    text += `Total Processing Duration: ${(report.processingDuration / 60).toFixed(1)} minutes\n\n`;
    
    if (Object.keys(report.styleDistribution).length > 0) {
      text += 'Architecture Style Distribution:\n';
      text += '-'.repeat(70) + '\n';
      Object.entries(report.styleDistribution)
        .sort((a, b) => b[1] - a[1])
        .forEach(([style, count]) => {
          const percentage = (count / report.buildingImages * 100).toFixed(1);
          text += `${style.padEnd(20)}: ${count.toString().padStart(5)} (${percentage}%)\n`;
        });
      text += '\n';
    }
    
    text += '='.repeat(70) + '\n';
    text += 'Transfer Learning Method: MobileNet V2 with ImageNet weights\n';
    text += 'Classification Approach: Building vs Non-Building Detection\n';
    text += '='.repeat(70) + '\n';
    
    return text;
  }
  
  /**
   * 複製清理後的有效圖像到 cleaned_dataset 文件夾
   */
  private async copyCleanedImages(criteria: FilteringCriteria): Promise<void> {
    // 查詢所有符合條件的有效圖像
    const images = await this.db.query(`
      SELECT id, localPath, ai_predicted_style as style, src, alt
      FROM images
      WHERE validation_status = 'valid'
        AND is_duplicate = 0
        AND quality_score >= ?
        AND localPath IS NOT NULL
      ORDER BY quality_score DESC, id
    `, [criteria.minQualityScore]);
    
    if (images.length === 0) {
      console.log('   ⚠️  No valid images to copy!');
      return;
    }
    
    console.log(`   Found ${images.length} valid images to copy`);
    
    // 創建 cleaned_dataset 文件夾結構
    const cleanedBasePath = path.join(process.cwd(), 'cleaned_dataset');
    await fs.ensureDir(cleanedBasePath);
    
    // 按風格分組（從 localPath 提取風格）
    const imagesByStyle: { [style: string]: any[] } = {};
    for (const img of images) {
      // 從路徑提取風格：building_dataset/processed/modern/xxx.jpg -> modern
      let style = 'unknown';
      const match = img.localPath.match(/processed[\\/]([^\\/]+)[\\/]/);
      if (match && match[1]) {
        style = match[1];
      } else if (img.style) {
        style = img.style;
      }
      
      if (!imagesByStyle[style]) {
        imagesByStyle[style] = [];
      }
      imagesByStyle[style].push(img);
    }
    
    // 創建各風格文件夾並複製圖片
    let totalCopied = 0;
    let totalErrors = 0;
    
    for (const [style, styleImages] of Object.entries(imagesByStyle)) {
      const stylePath = path.join(cleanedBasePath, style.toLowerCase());
      await fs.ensureDir(stylePath);
      
      console.log(`   Copying ${styleImages.length} images to ${style}/...`);
      
      for (const img of styleImages) {
        try {
          const sourcePath = img.localPath;
          
          // 檢查源文件是否存在
          if (!(await fs.pathExists(sourcePath))) {
            console.warn(`     ⚠️  Source file not found: ${sourcePath}`);
            totalErrors++;
            continue;
          }
          
          // 生成目標文件名（保持原始文件名）
          const filename = path.basename(sourcePath);
          const targetPath = path.join(stylePath, filename);
          
          // 如果目標文件已存在，跳過（避免重複複製）
          if (await fs.pathExists(targetPath)) {
            continue;
          }
          
          // 複製文件
          await fs.copy(sourcePath, targetPath, { overwrite: false });
          totalCopied++;
          
          // 每100張顯示進度
          if (totalCopied % 100 === 0) {
            console.log(`     Progress: ${totalCopied}/${images.length} (${((totalCopied/images.length)*100).toFixed(1)}%)`);
          }
          
        } catch (error: any) {
          console.error(`     ❌ Failed to copy ${img.localPath}: ${error.message}`);
          totalErrors++;
        }
      }
      
      console.log(`     ✅ ${style}: ${styleImages.length} images copied`);
    }
    
    console.log(`\n   ✅ Copy complete:`);
    console.log(`      Total copied: ${totalCopied} images`);
    console.log(`      Errors: ${totalErrors}`);
    console.log(`      Output: ${cleanedBasePath}`);
  }
}
