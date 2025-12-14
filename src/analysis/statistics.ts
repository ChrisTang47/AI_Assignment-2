/**
 * 統計分析模組
 * 生成數據集的詳細統計報告
 */

import { DatabaseProxy } from '../../local_modules/better-sqlite3-proxy';
import * as fs from 'fs-extra';
import * as path from 'path';

interface StyleStatistics {
  style: string;
  totalImages: number;
  validImages: number;
  invalidImages: number;
  duplicates: number;
  uniqueImages: number;
  averageQuality: number;
  averageSize: number;
  minSize: number;
  maxSize: number;
}

interface OverallStatistics {
  totalImages: number;
  validImages: number;
  invalidImages: number;
  duplicates: number;
  uniqueImages: number;
  styleBreakdown: StyleStatistics[];
  qualityDistribution: {
    excellent: number;  // 0.9-1.0
    good: number;       // 0.7-0.9
    fair: number;       // 0.5-0.7
    poor: number;       // 0.0-0.5
  };
  sizeDistribution: {
    verySmall: number;  // < 10KB
    small: number;      // 10-20KB
    medium: number;     // 20-30KB
    large: number;      // 30-40KB
    veryLarge: number;  // > 40KB
  };
}

export class StatisticsGenerator {
  private db: DatabaseProxy;
  private reportDir: string;

  constructor(dbPath: string, reportDir: string) {
    this.db = new DatabaseProxy(dbPath);
    this.reportDir = reportDir;
  }

  /**
   * 生成完整的統計報告
   */
  async generateReport(): Promise<OverallStatistics> {
    console.log('\n📊 Generating Statistical Report...\n');
    console.log('='.repeat(60));

    // 確保報告目錄存在
    await fs.ensureDir(this.reportDir);

    // 收集統計數據
    const stats = await this.collectStatistics();

    // 生成各種報告
    await this.generateTextReport(stats);
    await this.generateJSONReport(stats);
    await this.generateCSVReport(stats);

    console.log('\n✅ Statistical reports generated successfully!');
    console.log(`   Reports saved to: ${this.reportDir}`);

    return stats;
  }

  /**
   * 收集統計數據
   */
  private async collectStatistics(): Promise<OverallStatistics> {
    console.log('📈 Collecting statistics...\n');

    // 獲取總體統計
    const totalStats = await this.db.query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN validation_status = 'valid' THEN 1 ELSE 0 END) as valid,
        SUM(CASE WHEN validation_status = 'invalid' THEN 1 ELSE 0 END) as invalid,
        SUM(CASE WHEN is_duplicate = 1 THEN 1 ELSE 0 END) as duplicates
      FROM images
    `);

    const total = totalStats[0].total;
    const valid = totalStats[0].valid;
    const invalid = totalStats[0].invalid;
    const duplicates = totalStats[0].duplicates;
    const unique = valid - duplicates;

    console.log(`   Total images: ${total}`);
    console.log(`   Valid images: ${valid}`);
    console.log(`   Invalid images: ${invalid}`);
    console.log(`   Duplicates: ${duplicates}`);
    console.log(`   Unique images: ${unique}\n`);

    // 獲取各風格統計
    const styleStats = await this.getStyleStatistics();

    // 獲取質量分佈
    const qualityDist = await this.getQualityDistribution();

    // 獲取大小分佈
    const sizeDist = await this.getSizeDistribution();

    return {
      totalImages: total,
      validImages: valid,
      invalidImages: invalid,
      duplicates,
      uniqueImages: unique,
      styleBreakdown: styleStats,
      qualityDistribution: qualityDist,
      sizeDistribution: sizeDist
    };
  }

  /**
   * 獲取各建築風格的統計
   */
  private async getStyleStatistics(): Promise<StyleStatistics[]> {
    const styles = ['art-deco', 'baroque', 'classical', 'contemporary', 
                   'gothic', 'minimalist', 'modern', 'renaissance'];
    
    const styleStats: StyleStatistics[] = [];

    for (const style of styles) {
      // 從 localPath 中匹配風格
      const stats = await this.db.query(`
        SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN validation_status = 'valid' THEN 1 ELSE 0 END) as valid,
          SUM(CASE WHEN validation_status = 'invalid' THEN 1 ELSE 0 END) as invalid,
          SUM(CASE WHEN is_duplicate = 1 THEN 1 ELSE 0 END) as duplicates,
          AVG(CASE WHEN quality_score > 0 THEN quality_score ELSE NULL END) as avgQuality,
          AVG(CASE WHEN file_size > 0 THEN file_size ELSE NULL END) as avgSize,
          MIN(CASE WHEN file_size > 0 THEN file_size ELSE NULL END) as minSize,
          MAX(file_size) as maxSize
        FROM images
        WHERE localPath LIKE ?
      `, [`%${style}%`]);

      const row = stats[0];
      styleStats.push({
        style,
        totalImages: row.total || 0,
        validImages: row.valid || 0,
        invalidImages: row.invalid || 0,
        duplicates: row.duplicates || 0,
        uniqueImages: (row.valid || 0) - (row.duplicates || 0),
        averageQuality: row.avgQuality || 0,
        averageSize: Math.round(row.avgSize || 0),
        minSize: Math.round(row.minSize || 0),
        maxSize: Math.round(row.maxSize || 0)
      });
    }

    return styleStats;
  }

  /**
   * 獲取質量分佈
   */
  private async getQualityDistribution() {
    const dist = await this.db.query(`
      SELECT 
        SUM(CASE WHEN quality_score >= 0.9 THEN 1 ELSE 0 END) as excellent,
        SUM(CASE WHEN quality_score >= 0.7 AND quality_score < 0.9 THEN 1 ELSE 0 END) as good,
        SUM(CASE WHEN quality_score >= 0.5 AND quality_score < 0.7 THEN 1 ELSE 0 END) as fair,
        SUM(CASE WHEN quality_score > 0 AND quality_score < 0.5 THEN 1 ELSE 0 END) as poor
      FROM images
      WHERE validation_status = 'valid' AND is_duplicate = 0
    `);

    return {
      excellent: dist[0].excellent || 0,
      good: dist[0].good || 0,
      fair: dist[0].fair || 0,
      poor: dist[0].poor || 0
    };
  }

  /**
   * 獲取文件大小分佈
   */
  private async getSizeDistribution() {
    const dist = await this.db.query(`
      SELECT 
        SUM(CASE WHEN file_size < 10240 THEN 1 ELSE 0 END) as verySmall,
        SUM(CASE WHEN file_size >= 10240 AND file_size < 20480 THEN 1 ELSE 0 END) as small,
        SUM(CASE WHEN file_size >= 20480 AND file_size < 30720 THEN 1 ELSE 0 END) as medium,
        SUM(CASE WHEN file_size >= 30720 AND file_size < 40960 THEN 1 ELSE 0 END) as large,
        SUM(CASE WHEN file_size >= 40960 THEN 1 ELSE 0 END) as veryLarge
      FROM images
      WHERE validation_status = 'valid' AND is_duplicate = 0
    `);

    return {
      verySmall: dist[0].verySmall || 0,
      small: dist[0].small || 0,
      medium: dist[0].medium || 0,
      large: dist[0].large || 0,
      veryLarge: dist[0].veryLarge || 0
    };
  }

  /**
   * 生成文字報告
   */
  private async generateTextReport(stats: OverallStatistics): Promise<void> {
    const reportPath = path.join(this.reportDir, 'statistics-report.txt');
    
    let report = '';
    report += '╔══════════════════════════════════════════════════════════╗\n';
    report += '║           圖像數據集統計分析報告                          ║\n';
    report += '╚══════════════════════════════════════════════════════════╝\n\n';
    
    report += '📊 總體統計\n';
    report += '─'.repeat(60) + '\n';
    report += `總圖像數:     ${stats.totalImages.toLocaleString()}\n`;
    report += `有效圖像:     ${stats.validImages.toLocaleString()} (${(stats.validImages/stats.totalImages*100).toFixed(1)}%)\n`;
    report += `無效圖像:     ${stats.invalidImages.toLocaleString()} (${(stats.invalidImages/stats.totalImages*100).toFixed(1)}%)\n`;
    report += `重複圖像:     ${stats.duplicates.toLocaleString()} (${(stats.duplicates/stats.totalImages*100).toFixed(1)}%)\n`;
    report += `獨特圖像:     ${stats.uniqueImages.toLocaleString()} (${(stats.uniqueImages/stats.totalImages*100).toFixed(1)}%)\n\n`;

    report += '🎨 建築風格分佈\n';
    report += '─'.repeat(60) + '\n';
    report += sprintf('%-15s %8s %8s %8s %8s %8s\n', 
      'Style', 'Total', 'Valid', 'Invalid', 'Dups', 'Unique');
    report += '─'.repeat(60) + '\n';
    
    for (const style of stats.styleBreakdown) {
      report += sprintf('%-15s %8d %8d %8d %8d %8d\n',
        style.style,
        style.totalImages,
        style.validImages,
        style.invalidImages,
        style.duplicates,
        style.uniqueImages
      );
    }
    report += '\n';

    report += '⭐ 質量分佈\n';
    report += '─'.repeat(60) + '\n';
    const qd = stats.qualityDistribution;
    const totalQuality = qd.excellent + qd.good + qd.fair + qd.poor;
    report += `優秀 (0.9-1.0):  ${qd.excellent.toLocaleString().padStart(5)} (${(qd.excellent/totalQuality*100).toFixed(1)}%)\n`;
    report += `良好 (0.7-0.9):  ${qd.good.toLocaleString().padStart(5)} (${(qd.good/totalQuality*100).toFixed(1)}%)\n`;
    report += `中等 (0.5-0.7):  ${qd.fair.toLocaleString().padStart(5)} (${(qd.fair/totalQuality*100).toFixed(1)}%)\n`;
    report += `較差 (0.0-0.5):  ${qd.poor.toLocaleString().padStart(5)} (${(qd.poor/totalQuality*100).toFixed(1)}%)\n\n`;

    report += '📏 文件大小分佈\n';
    report += '─'.repeat(60) + '\n';
    const sd = stats.sizeDistribution;
    const totalSize = sd.verySmall + sd.small + sd.medium + sd.large + sd.veryLarge;
    report += `極小 (< 10KB):   ${sd.verySmall.toLocaleString().padStart(5)} (${(sd.verySmall/totalSize*100).toFixed(1)}%)\n`;
    report += `小 (10-20KB):    ${sd.small.toLocaleString().padStart(5)} (${(sd.small/totalSize*100).toFixed(1)}%)\n`;
    report += `中 (20-30KB):    ${sd.medium.toLocaleString().padStart(5)} (${(sd.medium/totalSize*100).toFixed(1)}%)\n`;
    report += `大 (30-40KB):    ${sd.large.toLocaleString().padStart(5)} (${(sd.large/totalSize*100).toFixed(1)}%)\n`;
    report += `極大 (> 40KB):   ${sd.veryLarge.toLocaleString().padStart(5)} (${(sd.veryLarge/totalSize*100).toFixed(1)}%)\n\n`;

    report += '─'.repeat(60) + '\n';
    report += `報告生成時間: ${new Date().toLocaleString('zh-TW')}\n`;

    await fs.writeFile(reportPath, report, 'utf-8');
    console.log(`   ✅ Text report: ${reportPath}`);
  }

  /**
   * 生成 JSON 報告
   */
  private async generateJSONReport(stats: OverallStatistics): Promise<void> {
    const reportPath = path.join(this.reportDir, 'statistics-report.json');
    await fs.writeJSON(reportPath, stats, { spaces: 2 });
    console.log(`   ✅ JSON report: ${reportPath}`);
  }

  /**
   * 生成 CSV 報告
   */
  private async generateCSVReport(stats: OverallStatistics): Promise<void> {
    const reportPath = path.join(this.reportDir, 'statistics-by-style.csv');
    
    let csv = 'Style,Total,Valid,Invalid,Duplicates,Unique,Avg Quality,Avg Size (bytes),Min Size,Max Size\n';
    
    for (const style of stats.styleBreakdown) {
      csv += `${style.style},${style.totalImages},${style.validImages},${style.invalidImages},`;
      csv += `${style.duplicates},${style.uniqueImages},${style.averageQuality.toFixed(3)},`;
      csv += `${style.averageSize},${style.minSize},${style.maxSize}\n`;
    }

    await fs.writeFile(reportPath, csv, 'utf-8');
    console.log(`   ✅ CSV report: ${reportPath}`);
  }

  /**
   * 關閉數據庫連接
   */
  close(): void {
    this.db.close();
  }
}

// 簡單的字符串格式化函數
function sprintf(format: string, ...args: any[]): string {
  let i = 0;
  return format.replace(/%(-)?(\d+)?([sd])/g, (match, leftAlign, width, type) => {
    const arg = args[i++];
    let str = type === 'd' ? String(arg) : String(arg);
    
    if (width) {
      const w = parseInt(width);
      if (leftAlign) {
        str = str.padEnd(w);
      } else {
        str = str.padStart(w);
      }
    }
    
    return str;
  });
}
