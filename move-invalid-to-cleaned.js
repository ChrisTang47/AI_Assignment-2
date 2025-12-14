/**
 * 將不符合要求的圖片移動到 cleaned_dataset
 * - 無效的圖片（validation_status = 'invalid'）
 * - 重複的圖片（is_duplicate = 1）
 * 
 * 符合要求的圖片保留在 building_dataset/processed
 */

const Database = require('better-sqlite3');
const fs = require('fs-extra');
const path = require('path');

async function moveInvalidImages() {
  console.log('🗑️  開始移動不符合要求的圖片到 cleaned_dataset...\n');
  
  const db = new Database('building_images.db');
  
  try {
    // 查詢所有不符合要求的圖片（無效或重複）
    const invalidImages = db.prepare(`
      SELECT id, localPath, validation_status, is_duplicate
      FROM images
      WHERE (validation_status = 'invalid' OR is_duplicate = 1)
        AND localPath IS NOT NULL
    `).all();
    
    console.log(`📊 找到 ${invalidImages.length} 張不符合要求的圖片:`);
    
    const byReason = {};
    invalidImages.forEach(img => {
      const reason = img.is_duplicate === 1 ? 'duplicate' : img.validation_status;
      byReason[reason] = (byReason[reason] || 0) + 1;
    });
    
    console.log('   原因分佈:');
    Object.entries(byReason).forEach(([reason, count]) => {
      console.log(`     - ${reason}: ${count} 張`);
    });
    console.log('');
    
    if (invalidImages.length === 0) {
      console.log('✅ 沒有需要移動的圖片！');
      return;
    }
    
    // 創建 cleaned_dataset 文件夾
    const cleanedBasePath = path.join(process.cwd(), 'cleaned_dataset');
    await fs.ensureDir(cleanedBasePath);
    
    // 按原因分類移動
    let totalMoved = 0;
    let totalNotFound = 0;
    let totalErrors = 0;
    
    for (const img of invalidImages) {
      try {
        const sourcePath = img.localPath;
        
        // 檢查源文件是否存在
        if (!(await fs.pathExists(sourcePath))) {
          totalNotFound++;
          continue;
        }
        
        // 從路徑提取風格
        const match = sourcePath.match(/processed[\\/]([^\\/]+)[\\/]/);
        const style = match && match[1] ? match[1] : 'unknown';
        
        // 決定目標文件夾
        const reason = img.is_duplicate === 1 ? 'duplicates' : 'invalid';
        const targetDir = path.join(cleanedBasePath, reason, style.toLowerCase());
        await fs.ensureDir(targetDir);
        
        // 生成目標路徑
        const filename = path.basename(sourcePath);
        const targetPath = path.join(targetDir, filename);
        
        // 移動文件
        await fs.move(sourcePath, targetPath, { overwrite: false });
        totalMoved++;
        
        // 顯示進度
        if (totalMoved % 50 === 0) {
          process.stdout.write(`   處理中... ${totalMoved}/${invalidImages.length}\r`);
        }
        
      } catch (error) {
        if (error.code !== 'ENOENT') {
          console.error(`\n   ❌ 移動失敗: ${img.localPath} - ${error.message}`);
          totalErrors++;
        } else {
          totalNotFound++;
        }
      }
    }
    
    console.log('\n\n' + '='.repeat(70));
    console.log('✅ 移動完成！\n');
    console.log(`📊 統計:`);
    console.log(`   成功移動:     ${totalMoved.toLocaleString()} 張`);
    console.log(`   文件不存在:   ${totalNotFound.toLocaleString()} 張`);
    console.log(`   錯誤:         ${totalErrors.toLocaleString()} 張`);
    console.log(`   輸出路徑:     ${cleanedBasePath}`);
    
    // 檢查剩餘的符合要求的圖片
    const remaining = db.prepare(`
      SELECT COUNT(*) as count
      FROM images
      WHERE validation_status = 'valid'
        AND is_duplicate = 0
        AND localPath IS NOT NULL
    `).get();
    
    console.log('\n📊 building_dataset/processed 剩餘符合要求的圖片:');
    console.log(`   ${remaining.count.toLocaleString()} 張`);
    
    if (remaining.count >= 1000 && remaining.count <= 5000) {
      console.log('   ✅ 符合 Assignment 2 要求（1,000-5,000 張）');
    } else if (remaining.count < 1000) {
      console.log(`   ⚠️  少於 1,000 張，需要補充 ${1000 - remaining.count} 張`);
      console.log('   建議：重新爬蟲下載更多圖片');
    } else {
      console.log(`   ⚠️  超過 5,000 張，建議刪除 ${remaining.count - 5000} 張低質量圖片`);
    }
    
    console.log('='.repeat(70));
    
  } catch (error) {
    console.error('\n❌ 處理過程發生錯誤:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    db.close();
  }
}

// 執行
moveInvalidImages().catch(err => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
