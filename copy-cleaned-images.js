/**
 * 複製清理後的圖片到 cleaned_dataset 文件夾
 * 不依賴 AI 建築物判斷，複製所有 valid 且非重複的圖片
 */

const Database = require('better-sqlite3');
const fs = require('fs-extra');
const path = require('path');

async function copyCleanedImages() {
  console.log('🖼️  開始複製清理後的圖片...\n');
  
  const db = new Database('building_images.db');
  
  try {
    // 查詢所有有效（valid 或 removed_by_ai）且非重複的圖片
    // removed_by_ai 表示 AI 說不是建築物，但檔案本身是有效的
    const images = db.prepare(`
      SELECT id, localPath
      FROM images
      WHERE (validation_status = 'valid' OR validation_status = 'removed_by_ai')
        AND is_duplicate = 0
        AND localPath IS NOT NULL
        AND quality_score >= 0.5
      ORDER BY quality_score DESC, id
    `).all();
    
    console.log(`📊 找到 ${images.length} 張符合條件的圖片`);
    console.log(`   條件：valid 或 removed_by_ai + 非重複 + 質量>=0.5\n`);
    
    if (images.length === 0) {
      console.log('⚠️  沒有圖片可以複製！');
      return;
    }
    
    // 創建 cleaned_dataset 文件夾
    const cleanedBasePath = path.join(process.cwd(), 'cleaned_dataset');
    await fs.ensureDir(cleanedBasePath);
    
    // 按風格分組（從路徑提取）
    const imagesByStyle = {};
    for (const img of images) {
      // 從路徑提取風格：building_dataset/processed/modern/xxx.jpg -> modern
      const match = img.localPath.match(/processed[\\/]([^\\/]+)[\\/]/);
      const style = match && match[1] ? match[1] : 'unknown';
      
      if (!imagesByStyle[style]) {
        imagesByStyle[style] = [];
      }
      imagesByStyle[style].push(img);
    }
    
    // 複製圖片到各風格文件夾
    let totalCopied = 0;
    let totalErrors = 0;
    let totalSkipped = 0;
    
    console.log('📁 按風格複製圖片:\n');
    
    for (const [style, styleImages] of Object.entries(imagesByStyle)) {
      const stylePath = path.join(cleanedBasePath, style.toLowerCase());
      await fs.ensureDir(stylePath);
      
      console.log(`   ${style.padEnd(20)} (${styleImages.length} 張):`);
      
      let styleCopied = 0;
      
      for (const img of styleImages) {
        try {
          const sourcePath = img.localPath;
          
          // 檢查源文件是否存在
          if (!(await fs.pathExists(sourcePath))) {
            totalErrors++;
            continue;
          }
          
          // 生成目標文件名
          const filename = path.basename(sourcePath);
          const targetPath = path.join(stylePath, filename);
          
          // 如果目標文件已存在，跳過
          if (await fs.pathExists(targetPath)) {
            totalSkipped++;
            continue;
          }
          
          // 複製文件
          await fs.copy(sourcePath, targetPath, { overwrite: false });
          totalCopied++;
          styleCopied++;
          
          // 顯示進度
          if (styleCopied % 50 === 0) {
            process.stdout.write(`     已複製 ${styleCopied}/${styleImages.length}...\r`);
          }
          
        } catch (error) {
          console.error(`     ❌ 複製失敗: ${img.localPath} - ${error.message}`);
          totalErrors++;
        }
      }
      
      console.log(`     ✅ 成功複製 ${styleCopied} 張                    `);
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ 複製完成！\n');
    console.log(`📊 統計資料:`);
    console.log(`   總共複製:   ${totalCopied.toLocaleString()} 張`);
    console.log(`   已存在跳過: ${totalSkipped.toLocaleString()} 張`);
    console.log(`   錯誤:       ${totalErrors.toLocaleString()} 張`);
    console.log(`   輸出路徑:   ${cleanedBasePath}`);
    console.log('='.repeat(60));
    
    // 顯示各風格文件夾的圖片數量
    console.log('\n📂 cleaned_dataset 文件夾結構:');
    for (const [style, styleImages] of Object.entries(imagesByStyle)) {
      const stylePath = path.join(cleanedBasePath, style.toLowerCase());
      const files = await fs.readdir(stylePath);
      const imageFiles = files.filter(f => /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(f));
      console.log(`   ${style.toLowerCase().padEnd(20)} ${imageFiles.length.toString().padStart(4)} 張`);
    }
    
  } catch (error) {
    console.error('\n❌ 複製過程發生錯誤:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    db.close();
  }
}

// 執行
copyCleanedImages().catch(err => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
