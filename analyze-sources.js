/**
 * 來源分析工具
 * 分析圖像來源網域和爬取統計
 */

const { DatabaseProxy } = require('./local_modules/better-sqlite3-proxy');
const path = require('path');
const fs = require('fs-extra');

async function analyzeImageSources() {
  console.log('\n🔍 Analyzing Image Sources...\n');
  console.log('='.repeat(60));
  
  const dbPath = path.join(__dirname, 'building_images.db');
  const db = new DatabaseProxy(dbPath);
  
  try {
    // 1. 獲取所有圖像的來源 URL
    console.log('📊 Step 1: Extracting source URLs...');
    const images = await db.query('SELECT src FROM images WHERE src IS NOT NULL');
    console.log(`   Found ${images.length} images with source URLs\n`);
    
    // 2. 提取唯一域名
    console.log('🌐 Step 2: Analyzing unique domains...');
    const domains = new Map();
    
    for (const img of images) {
      try {
        const url = new URL(img.src);
        const domain = url.hostname;
        
        if (domains.has(domain)) {
          domains.set(domain, domains.get(domain) + 1);
        } else {
          domains.set(domain, 1);
        }
      } catch (e) {
        // 跳過無效 URL
      }
    }
    
    console.log(`   Unique domains: ${domains.size}\n`);
    
    // 3. 按圖片數量排序域名
    const sortedDomains = Array.from(domains.entries())
      .sort((a, b) => b[1] - a[1]);
    
    // 4. 統計各建築風格的來源
    console.log('🎨 Step 3: Analyzing sources by style...');
    const styles = ['art-deco', 'baroque', 'classical', 'contemporary', 
                   'gothic', 'minimalist', 'modern', 'renaissance'];
    
    const styleSourceStats = {};
    
    for (const style of styles) {
      const styleImages = await db.query(`
        SELECT src FROM images 
        WHERE localPath LIKE ? AND src IS NOT NULL
      `, [`%${style}%`]);
      
      const styleDomains = new Set();
      for (const img of styleImages) {
        try {
          const url = new URL(img.src);
          styleDomains.add(url.hostname);
        } catch (e) {
          // 跳過無效 URL
        }
      }
      
      styleSourceStats[style] = {
        totalImages: styleImages.length,
        uniqueDomains: styleDomains.size
      };
    }
    
    // 5. 生成報告
    console.log('\n📝 Generating source analysis report...\n');
    
    let report = '';
    report += '╔══════════════════════════════════════════════════════════╗\n';
    report += '║            圖像來源分析報告                               ║\n';
    report += '╚══════════════════════════════════════════════════════════╝\n\n';
    
    report += '📊 總體來源統計\n';
    report += '─'.repeat(60) + '\n';
    report += `總圖像數:          ${images.length.toLocaleString()}\n`;
    report += `唯一網域數量:      ${domains.size.toLocaleString()}\n`;
    report += `平均每域圖像數:    ${Math.round(images.length / domains.size)}\n\n`;
    
    report += '🌐 主要來源網域 (Top 10)\n';
    report += '─'.repeat(60) + '\n';
    report += sprintf('%-45s %10s %8s\n', 'Domain', 'Images', 'Share');
    report += '─'.repeat(60) + '\n';
    
    sortedDomains.slice(0, 10).forEach((entry, idx) => {
      const [domain, count] = entry;
      const share = (count / images.length * 100).toFixed(1);
      report += sprintf('%-45s %10d %7s%%\n', domain, count, share);
    });
    report += '\n';
    
    report += '🎨 各建築風格來源統計\n';
    report += '─'.repeat(60) + '\n';
    report += sprintf('%-15s %12s %15s\n', 'Style', 'Images', 'Unique Domains');
    report += '─'.repeat(60) + '\n';
    
    for (const [style, stats] of Object.entries(styleSourceStats)) {
      report += sprintf('%-15s %12d %15d\n', 
        style, stats.totalImages, stats.uniqueDomains);
    }
    report += '\n';
    
    // 爬取頁數估算 (基於 Assignment 1 的數據)
    // 假設每頁約 20-30 張圖片
    const estimatedPages = Math.ceil(images.length / 25);
    
    report += '📄 爬取統計估算\n';
    report += '─'.repeat(60) + '\n';
    report += `估計爬取頁數:      約 ${estimatedPages.toLocaleString()} 頁\n`;
    report += `平均每頁圖像數:    約 25 張\n`;
    report += `爬取效率:          ${((images.length / (estimatedPages * 30)) * 100).toFixed(1)}%\n\n`;
    
    report += '🔗 來源多樣性分析\n';
    report += '─'.repeat(60) + '\n';
    const top5Share = sortedDomains.slice(0, 5)
      .reduce((sum, entry) => sum + entry[1], 0);
    const top5Percentage = (top5Share / images.length * 100).toFixed(1);
    
    report += `Top 5 域名佔比:    ${top5Percentage}%\n`;
    report += `來源集中度:        ${top5Percentage > 50 ? '高' : top5Percentage > 30 ? '中' : '低'}\n`;
    report += `來源多樣性:        ${domains.size > 10 ? '優秀' : domains.size > 5 ? '良好' : '一般'}\n\n`;
    
    report += '─'.repeat(60) + '\n';
    report += `報告生成時間: ${new Date().toLocaleString('zh-TW')}\n`;
    
    // 保存報告
    const reportPath = path.join(__dirname, 'reports', 'statistics', 'source-analysis.txt');
    await fs.ensureDir(path.dirname(reportPath));
    await fs.writeFile(reportPath, report, 'utf-8');
    
    // 保存 JSON 格式
    const jsonData = {
      totalImages: images.length,
      uniqueDomains: domains.size,
      estimatedPages: estimatedPages,
      topDomains: sortedDomains.slice(0, 20).map(([domain, count]) => ({
        domain,
        imageCount: count,
        percentage: (count / images.length * 100).toFixed(2)
      })),
      styleSourceStats,
      sourceDiversity: {
        top5Share: top5Percentage,
        concentration: top5Percentage > 50 ? 'high' : top5Percentage > 30 ? 'medium' : 'low',
        diversity: domains.size > 10 ? 'excellent' : domains.size > 5 ? 'good' : 'fair'
      }
    };
    
    const jsonPath = path.join(__dirname, 'reports', 'statistics', 'source-analysis.json');
    await fs.writeJSON(jsonPath, jsonData, { spaces: 2 });
    
    // 顯示報告
    console.log(report);
    
    console.log('='.repeat(60));
    console.log('✅ Source analysis completed!');
    console.log('='.repeat(60));
    console.log(`\n📁 Reports saved to:`);
    console.log(`   ${reportPath}`);
    console.log(`   ${jsonPath}\n`);
    
    // 顯示摘要
    console.log('📈 Summary:');
    console.log(`   Total images:     ${images.length}`);
    console.log(`   Unique domains:   ${domains.size}`);
    console.log(`   Estimated pages:  ~${estimatedPages}`);
    console.log(`   Top domain:       ${sortedDomains[0][0]} (${sortedDomains[0][1]} images)\n`);
    
    db.close();
    
  } catch (error) {
    console.error('\n❌ Analysis failed:', error);
    console.error('Stack trace:', error.stack);
    db.close();
    process.exit(1);
  }
}

// 簡單的字符串格式化函數
function sprintf(format, ...args) {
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

// 執行分析
analyzeImageSources().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
