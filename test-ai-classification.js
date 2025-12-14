/**
 * Test AI Classification功能
 * 測試 Transfer Learning (MobileNet) 圖像分類
 */

console.log('🧪 Testing AI Image Classification...\n');

const { ImageClassifier } = require('./dist/ai/image-classifier');
const { DatabaseProxy } = require('./local_modules/better-sqlite3-proxy');
const fs = require('fs');

async function testAIClassification() {
  try {
    // 1. 測試模型載入
    console.log('📦 Step 1: Loading MobileNet model...');
    const classifier = new ImageClassifier({
      minConfidence: 0.6
    });
    
    await classifier.loadModel();
    const modelInfo = classifier.getModelInfo();
    
    console.log('✅ Model loaded successfully!');
    console.log(`   Name: ${modelInfo.name}`);
    console.log(`   Version: ${modelInfo.version}`);
    console.log(`   Backend: ${modelInfo.backend}`);
    console.log(`   Transfer Learning: ${modelInfo.transferLearning}`);
    console.log(`   Pretrained on: ${modelInfo.pretrainedOn}\n`);
    
    // 2. 從數據庫獲取測試圖片
    console.log('📊 Step 2: Getting test images from database...');
    const db = new DatabaseProxy('building_images.db');
    
    const testImages = await db.query(`
      SELECT id, localPath
      FROM images
      WHERE localPath IS NOT NULL
      LIMIT 5
    `);
    
    console.log(`✅ Found ${testImages.length} test images\n`);
    
    // 3. 測試分類
    console.log('🔍 Step 3: Testing AI classification...\n');
    
    for (const image of testImages) {
      if (fs.existsSync(image.localPath)) {
        console.log(`   Classifying: ${image.localPath}`);
        
        const result = await classifier.classifyImage(image.id, image.localPath);
        
        console.log(`      Result: ${result.isBuilding ? '✅ Building' : '❌ Not Building'}`);
        console.log(`      Confidence: ${result.confidence.toFixed(3)}`);
        console.log(`      Processing time: ${result.processingTime}ms`);
        
        if (result.topPredictions && result.topPredictions.length > 0) {
          console.log(`      Top predictions:`);
          result.topPredictions.slice(0, 3).forEach((pred, idx) => {
            console.log(`         ${idx + 1}. ${pred.className} (${(pred.probability * 100).toFixed(1)}%)`);
          });
        }
        
        console.log('');
      } else {
        console.log(`   ⚠️  File not found: ${image.localPath}\n`);
      }
    }
    
    // 4. 清理
    console.log('🧹 Step 4: Cleanup...');
    classifier.dispose();
    db.close();
    
    console.log('\n✅ AI Classification test completed successfully!');
    console.log('🤖 Transfer Learning (MobileNet V2) is working!\n');
    
  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    console.error('Stack:', error.stack);
    process.exit(1);
  }
}

// Run test
testAIClassification();
