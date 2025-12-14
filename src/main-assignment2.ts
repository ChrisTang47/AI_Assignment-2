/**
 * AI Assignment 2 - 主程序
 * 圖像數據集清理與統計
 * 
 * 功能：
 * 1. 圖像清理（驗證、去重、質量評估）
 * 2. 統計分析（風格分佈、質量分佈、大小分佈）
 * 3. ERD 生成（數據庫架構視覺化）
 */

import { AIImageCleaner } from './core/image-cleaner-ai';
import { StatisticsGenerator } from './analysis/statistics';
import { ERDGenerator } from './analysis/erd-generator';
import * as path from 'path';
import * as fs from 'fs-extra';

class Assignment2 {
  private dbPath: string;
  private datasetPath: string;
  private outputPath: string;
  private reportsPath: string;

  constructor() {
    const baseDir = process.cwd();
    this.dbPath = path.join(baseDir, 'building_images.db');
    this.datasetPath = path.join(baseDir, 'cleaned_dataset');
    this.outputPath = path.join(baseDir, 'test_output');
    this.reportsPath = path.join(baseDir, 'reports');
  }

  async run(): Promise<void> {
    console.log('\n╔══════════════════════════════════════════════════════════╗');
    console.log('║  AI Assignment 2 - Transfer Learning Image Classification║');
    console.log('║       圖像數據集清理與統計 (使用深度學習)                ║');
    console.log('╚══════════════════════════════════════════════════════════╝\n');

    const startTime = Date.now();

    try {
      // Phase 1: AI-Powered 圖像清理（使用 Transfer Learning）
      await this.runAIImageCleaning();

      // Phase 2: 統計分析
      await this.runStatisticsAnalysis();

      // Phase 3: ERD 生成
      await this.runERDGeneration();

      // 完成總結
      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      this.printFinalSummary(duration);

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('\n❌ Assignment execution failed:', errorMsg);
      throw error;
    }
  }

  /**
   * Phase 1: AI-Powered 圖像清理（使用 Transfer Learning）
   */
  private async runAIImageCleaning(): Promise<void> {
    console.log('\n' + '='.repeat(60));
    console.log('🤖 PHASE 1: AI-POWERED IMAGE CLEANING (TRANSFER LEARNING)');
    console.log('='.repeat(60));

    const cleaner = new AIImageCleaner(this.dbPath);
    
    // 使用 AI 清理（包含基本驗證 + MobileNet 分類）
    const { basicCleaning, aiReport } = await cleaner.cleanDatasetWithAI({
      minBuildingConfidence: 0.6,
      targetImageCount: 1500,
      ensureStyleDiversity: true
    });

    console.log('\n📊 Basic Cleaning Results:');
    console.log(cleaner.generateReport());

    console.log('\n🤖 AI Classification Results:');
    console.log(`   Model: ${aiReport.modelInfo.name} ${aiReport.modelInfo.version}`);
    console.log(`   Backend: ${aiReport.modelInfo.backend}`);
    console.log(`   Transfer Learning: Yes`);
    console.log(`   Total Classified: ${aiReport.totalClassified}`);
    console.log(`   Buildings Detected: ${aiReport.buildingImages} (${aiReport.buildingPercentage.toFixed(1)}%)`);
    console.log(`   Non-Buildings: ${aiReport.nonBuildingImages}`);
    console.log(`   Avg Confidence: ${aiReport.averageConfidence.toFixed(3)}`);
    console.log(`   Processing Time: ${(aiReport.processingDuration / 60).toFixed(1)} minutes`);

    // 保存清理報告
    const cleaningReportPath = path.join(this.reportsPath, 'cleaning-logs', 'cleaning-report.txt');
    await fs.ensureDir(path.dirname(cleaningReportPath));
    await fs.writeFile(cleaningReportPath, cleaner.generateReport(), 'utf-8');
    console.log(`\n✅ Reports saved:`);
    console.log(`   Basic cleaning: ${cleaningReportPath}`);
    console.log(`   AI analysis: ${path.join(this.reportsPath, 'ai-analysis')}\n`);
  }

  /**
   * Phase 2: 統計分析
   */
  private async runStatisticsAnalysis(): Promise<void> {
    console.log('\n' + '='.repeat(60));
    console.log('📊 PHASE 2: STATISTICAL ANALYSIS');
    console.log('='.repeat(60));

    const statsReportDir = path.join(this.reportsPath, 'statistics');
    const statsGen = new StatisticsGenerator(this.dbPath, statsReportDir);
    const stats = await statsGen.generateReport();
    statsGen.close();

    // 顯示摘要
    console.log('\n📈 Key Statistics:');
    console.log(`   Total Images:   ${stats.totalImages.toLocaleString()}`);
    console.log(`   Unique Images:  ${stats.uniqueImages.toLocaleString()} (${(stats.uniqueImages/stats.totalImages*100).toFixed(1)}%)`);
    console.log(`   Duplicates:     ${stats.duplicates.toLocaleString()} (${(stats.duplicates/stats.totalImages*100).toFixed(1)}%)`);
    console.log(`   Invalid:        ${stats.invalidImages.toLocaleString()} (${(stats.invalidImages/stats.totalImages*100).toFixed(1)}%)`);

    console.log('\n🎨 Top 5 Styles:');
    stats.styleBreakdown
      .sort((a, b) => b.uniqueImages - a.uniqueImages)
      .slice(0, 5)
      .forEach((style, idx) => {
        console.log(`   ${idx + 1}. ${style.style.padEnd(15)} ${style.uniqueImages.toString().padStart(4)} unique images`);
      });
  }

  /**
   * Phase 3: ERD 生成
   */
  private async runERDGeneration(): Promise<void> {
    console.log('\n' + '='.repeat(60));
    console.log('🎨 PHASE 3: ERD GENERATION');
    console.log('='.repeat(60));

    const erdReportDir = path.join(this.reportsPath, 'erd');
    const erdGen = new ERDGenerator(this.dbPath, erdReportDir);
    await erdGen.generate();
    erdGen.close();
  }

  /**
   * 打印最終總結
   */
  private printFinalSummary(duration: string): void {
    console.log('\n' + '='.repeat(60));
    console.log('✅ ASSIGNMENT 2 COMPLETED SUCCESSFULLY');
    console.log('='.repeat(60));
    console.log(`\n⏱️  Total execution time: ${duration} seconds`);
    console.log('\n📁 Generated Reports:');
    console.log(`   Cleaning:    ${path.join(this.reportsPath, 'cleaning-logs')}`);
    console.log(`   Statistics:  ${path.join(this.reportsPath, 'statistics')}`);
    console.log(`   ERD:         ${path.join(this.reportsPath, 'erd')}`);
    console.log('\n📊 Key Files:');
    console.log('   - cleaning-report.txt                (清理過程詳細報告)');
    console.log('   - ai-classification-report.json      (AI 分類報告 JSON)');
    console.log('   - ai-classification-report.txt       (AI 分類報告 TXT)');
    console.log('   - statistics-report.txt              (統計分析文字報告)');
    console.log('   - statistics-report.json             (統計數據 JSON 格式)');
    console.log('   - statistics-by-style.csv            (各風格統計 CSV)');
    console.log('   - database-schema.md                 (數據庫架構說明)');
    console.log('   - database-schema.erd                (ERD 定義文件)');
    console.log('\n🤖 Deep Learning Method: Transfer Learning (MobileNet V2)');
    console.log('📚 Pretrained Model: ImageNet (1000 classes)');
    console.log('🎯 Classification Task: Building vs Non-Building Detection');
    console.log('\n🎓 Assignment 2 completed with AI!\n');
  }
}

// 執行主程序
const assignment = new Assignment2();
assignment.run().catch(error => {
  console.error('\n❌ Fatal error:', error);
  process.exit(1);
});

export { Assignment2 };
