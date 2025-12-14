# 🔧 代碼改進說明 - 解決中斷問題

## 📋 問題診斷

**昨晚中斷原因：**
1. 程序在 Step 3（AI 分類）處理時被中斷
2. AI 欄位未創建（Step 5 從未執行）
3. 處理進度未保存，重啟需從頭開始
4. 預計處理時間：18-20 分鐘（1,549 張 × 700ms）

## ✅ 改進功能

### 1. **提前創建 AI 欄位**
```
原來：Step 5 才創建欄位
現在：Step 2 就創建欄位（AI 分類前）
```

**好處：**
- 避免處理完才發現無法保存
- 即使中斷，數據庫結構已準備好

### 2. **增量保存（每批次）**
```
原來：處理完所有圖片才保存
現在：每處理 50 張就立即保存
```

**好處：**
- 隨時中斷，已處理的不會丟失
- 減少內存佔用

### 3. **斷點續傳**
```sql
-- 自動跳過已處理的圖片
SELECT id, localPath FROM images
WHERE validation_status = 'valid'
  AND is_duplicate = 0
  AND (ai_is_building IS NULL OR ai_processing_time = 0)
```

**好處：**
- 重啟後自動從斷點繼續
- 顯示已完成進度

### 4. **錯誤恢復**
```typescript
catch (error) {
  // 保存已處理的結果
  if (this.aiResults.size > 0) {
    await this.saveAIResultsIncremental();
    console.log('✅ Progress saved! You can resume later.');
  }
  throw error;
}
```

**好處：**
- 異常中斷也會保存進度
- 不會完全白費時間

## 📊 執行流程對比

### 原來（無斷點續傳）
```
Step 1: Basic cleaning      ✅
Step 2: Load model          ✅
Step 3: AI classification   ❌ 中斷（進度丟失）
Step 4: Filtering           ⏸️  未執行
Step 5: Save results        ⏸️  未執行（欄位未創建）
Step 6: Generate report     ⏸️  未執行
```

### 現在（支持斷點續傳）
```
Step 1: Basic cleaning          ✅
Step 2: Prepare database        ✅ 創建 AI 欄位
Step 3: Load model              ✅
Step 4: AI classification       
  - Batch 1/31 處理完 → 立即保存 ✅
  - Batch 2/31 處理完 → 立即保存 ✅
  - Batch 3/31 處理中 → ❌ 中斷
  [重啟後]
  - 檢測到 100 張已處理 ✅
  - Batch 3/31 繼續處理 → 保存 ✅
  - ...
Step 5: Filtering               ✅
Step 6: Generate report         ✅
```

## 🚀 使用方法

### 方法 1：直接運行
```bash
# 編譯
npx tsc --skipLibCheck

# 運行（確保電腦不休眠）
node dist/main-assignment2.js
```

### 方法 2：使用腳本
```bash
# 使用改進的運行腳本
bash run-ai-classification.sh
```

### 方法 3：後台運行（推薦）
```bash
# 在後台運行，即使關閉終端也繼續
nohup node dist/main-assignment2.js > ai-execution-log.txt 2>&1 &

# 查看進度
tail -f ai-execution-log.txt

# 查看進程
ps aux | grep node

# 停止（如需要）
kill <進程ID>
```

## 📈 進度監控

### 檢查當前進度
```bash
node test-resume.js
```

輸出示例：
```
📊 Step 2: Checking processing progress...
   Total valid images: 1549
   Already processed: 450
   Remaining: 1099
   Progress: 29.1%
```

### 查看實時日誌
```bash
tail -f ai-execution-log.txt
```

## ⚠️ 注意事項

### 運行前確認：
1. ✅ 電腦已插電源
2. ✅ 設置電腦永不休眠
3. ✅ 預留 20-30 分鐘（或使用後台運行）
4. ✅ 確保有穩定網絡（首次需下載模型）

### 如果再次中斷：
1. 不用擔心！進度已保存
2. 直接重新運行：`node dist/main-assignment2.js`
3. 程序會自動：
   - 檢測已處理的圖片
   - 從中斷點繼續
   - 顯示剩餘數量

### 如果需要重新開始：
```sql
-- 清除 AI 處理記錄
UPDATE images SET 
  ai_is_building = NULL,
  ai_confidence = 0,
  ai_processing_time = 0;
```

## 📝 改進的文件

1. **`src/core/image-cleaner-ai.ts`** - 主要改進文件
   - 添加 `prepareAIColumns()` 方法
   - 修改 `classifyWithAI()` 支持斷點續傳
   - 添加 `saveAIResultsBatch()` 增量保存
   - 添加 `saveAIResultsIncremental()` 錯誤恢復

2. **`test-resume.js`** - 測試腳本
   - 檢查數據庫結構
   - 顯示處理進度
   - 驗證斷點續傳功能

3. **`run-ai-classification.sh`** - 運行腳本
   - 自動編譯
   - 顯示改進說明
   - 保存完整日誌

## 🎯 預期結果

運行後你會看到：
```
🤖 Step 2: Preparing database (creating AI columns)...
   ✅ Created column: ai_is_building
   ✅ Created column: ai_confidence
   ...
   ✅ Database prepared for AI processing

🔍 Step 4: AI classification (building detection with resume support)...
   ℹ️  Found 0 already processed images (first run)
   Found 1549 images to classify

   Batch 1/31 (0/1549 total):
   Buildings detected: 2/50
   Avg confidence: 0.045
   ✅ Batch saved to database

   Batch 2/31 (50/1549 total):
   ...
```

如果中斷後重啟：
```
🔍 Step 4: AI classification (building detection with resume support)...
   ℹ️  Found 450 already processed images (resuming...)
   Found 1099 images to classify

   Batch 10/22 (450/1549 total):
   ...
```

## 📞 問題排查

### Q: 程序卡住不動？
A: 正在處理，每張約 700ms，等待或查看日誌

### Q: 錯誤 "no such column: ai_is_building"？
A: 使用新版代碼重新運行，會自動創建欄位

### Q: 如何確認在運行？
A: `ps aux | grep node` 查看進程

### Q: 如何停止運行？
A: Ctrl+C（進度會自動保存）

---

**最後更新：** 2025年11月26日  
**版本：** v2.1 (Resume Support)
