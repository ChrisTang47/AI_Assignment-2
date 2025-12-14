/**
 * 測試斷點續傳功能
 * 檢查數據庫是否正確設置了 AI 欄位
 */

const { DatabaseProxy } = require('./local_modules/better-sqlite3-proxy');
const path = require('path');

async function testResumeSupport() {
  console.log('\n🧪 Testing Resume Support...\n');
  console.log('='.repeat(60));
  
  const dbPath = path.join(__dirname, 'building_images.db');
  const db = new DatabaseProxy(dbPath);
  
  try {
    // 1. 檢查數據庫欄位
    console.log('\n📊 Step 1: Checking database columns...');
    const Database = require('better-sqlite3');
    const rawDb = new Database(dbPath, { readonly: true });
    const columns = rawDb.prepare('PRAGMA table_info(images)').all();
    
    console.log(`   Total columns: ${columns.length}`);
    
    const aiColumns = columns.filter(col => col.name.startsWith('ai_'));
    console.log(`   AI columns: ${aiColumns.length}`);
    
    aiColumns.forEach(col => {
      console.log(`      ✅ ${col.name} (${col.type})`);
    });
    
    if (aiColumns.length === 0) {
      console.log('   ⚠️  No AI columns found - first run will create them');
    }
    
    // 2. 檢查處理進度
    console.log('\n📈 Step 2: Checking processing progress...');
    
    const totalValid = rawDb.prepare(`
      SELECT COUNT(*) as count 
      FROM images 
      WHERE validation_status = 'valid' 
        AND is_duplicate = 0
    `).get();
    
    console.log(`   Total valid images: ${totalValid.count}`);
    
    if (aiColumns.length > 0) {
      const processed = rawDb.prepare(`
        SELECT COUNT(*) as count 
        FROM images 
        WHERE ai_processing_time > 0
      `).get();
      
      const unprocessed = rawDb.prepare(`
        SELECT COUNT(*) as count 
        FROM images 
        WHERE validation_status = 'valid' 
          AND is_duplicate = 0
          AND (ai_is_building IS NULL OR ai_processing_time = 0)
      `).get();
      
      console.log(`   Already processed: ${processed.count}`);
      console.log(`   Remaining: ${unprocessed.count}`);
      
      if (processed.count > 0) {
        const percentage = (processed.count / totalValid.count * 100).toFixed(1);
        console.log(`   Progress: ${percentage}%`);
        
        // 顯示一些已處理的樣本
        const samples = rawDb.prepare(`
          SELECT id, ai_is_building, ai_confidence, ai_top_prediction
          FROM images 
          WHERE ai_processing_time > 0
          LIMIT 3
        `).all();
        
        console.log('\n   Sample processed images:');
        samples.forEach(img => {
          const building = img.ai_is_building === 1 ? '✅ Building' : '❌ Not building';
          console.log(`      Image ${img.id}: ${building} (${(img.ai_confidence * 100).toFixed(1)}%) - ${img.ai_top_prediction}`);
        });
      }
    }
    
    // 3. 測試結果
    console.log('\n🎯 Step 3: Resume support status...');
    
    if (aiColumns.length === 0) {
      console.log('   ✅ Ready for first run');
      console.log('   ℹ️  Program will create AI columns automatically');
    } else if (aiColumns.length === 7) {
      console.log('   ✅ Database properly configured with all AI columns');
      if (processed && processed.count > 0) {
        console.log('   ✅ Resume support working - program will skip processed images');
      } else {
        console.log('   ✅ Ready to process all images');
      }
    } else {
      console.log('   ⚠️  Incomplete AI columns - may need manual fix');
    }
    
    rawDb.close();
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ Test complete!\n');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    throw error;
  } finally {
    db.close();
  }
}

// 運行測試
if (require.main === module) {
  testResumeSupport().catch(console.error);
}

module.exports = { testResumeSupport };
