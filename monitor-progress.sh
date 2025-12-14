#!/bin/bash

# AI 分類進度監控腳本
# 每 30 秒自動更新一次進度

echo "🔍 AI Classification Progress Monitor"
echo "======================================"
echo "監控間隔: 30 秒"
echo "按 Ctrl+C 停止監控（不影響程序運行）"
echo "======================================"
echo ""

# 記錄開始時間
START_TIME=$(date +%s)

# 監控循環
while true; do
  clear
  echo "🤖 AI Transfer Learning - 實時進度監控"
  echo "======================================"
  echo "開始時間: $(date -d @$START_TIME '+%H:%M:%S' 2>/dev/null || date -r $START_TIME '+%H:%M:%S' 2>/dev/null || echo 'N/A')"
  echo "當前時間: $(date '+%H:%M:%S')"
  
  # 計算運行時間
  CURRENT_TIME=$(date +%s)
  ELAPSED=$((CURRENT_TIME - START_TIME))
  ELAPSED_MIN=$((ELAPSED / 60))
  ELAPSED_SEC=$((ELAPSED % 60))
  echo "已運行: ${ELAPSED_MIN} 分 ${ELAPSED_SEC} 秒"
  echo "======================================"
  echo ""
  
  # 檢查進程是否運行
  if ps aux | grep "node dist/main-assignment2" | grep -v grep > /dev/null; then
    echo "✅ 程序狀態: 正在運行"
  else
    echo "❌ 程序狀態: 已停止或完成"
    echo ""
    echo "檢查完成狀態..."
    if tail -20 ai-execution-log.txt | grep -q "AI-powered cleaning completed"; then
      echo "🎉 程序已成功完成！"
      echo ""
      echo "查看完整結果："
      echo "  cat ai-execution-log.txt | tail -50"
      echo ""
      echo "查看報告："
      echo "  ls -lh reports/ai-analysis/"
      break
    else
      echo "⚠️  程序可能異常退出，請檢查日誌"
      echo "  tail -50 ai-execution-log.txt"
      break
    fi
  fi
  echo ""
  
  # 獲取最新批次信息
  echo "📊 處理進度："
  echo "----------------------------------------"
  
  LAST_BATCH=$(tail -100 ai-execution-log.txt | grep "Batch [0-9]*/31" | tail -1)
  if [ ! -z "$LAST_BATCH" ]; then
    echo "$LAST_BATCH"
  else
    echo "⏳ 等待批次信息..."
  fi
  echo ""
  
  # 獲取最新處理速度
  LAST_PROGRESS=$(tail -100 ai-execution-log.txt | grep "Progress:" | tail -1)
  if [ ! -z "$LAST_PROGRESS" ]; then
    echo "⚡ $LAST_PROGRESS"
  fi
  echo ""
  
  # 獲取最新建築物檢測
  LAST_DETECTION=$(tail -100 ai-execution-log.txt | grep "Buildings detected:" | tail -1)
  if [ ! -z "$LAST_DETECTION" ]; then
    echo "🏢 $LAST_DETECTION"
  fi
  echo ""
  
  # 統計已完成批次
  COMPLETED_BATCHES=$(grep -c "Batch saved to database" ai-execution-log.txt)
  echo "✅ 已完成批次: $COMPLETED_BATCHES / 31"
  
  # 計算進度百分比
  if [ $COMPLETED_BATCHES -gt 0 ]; then
    PROGRESS=$((COMPLETED_BATCHES * 100 / 31))
    PROCESSED_IMAGES=$((COMPLETED_BATCHES * 50))
    echo "📈 總體進度: ${PROGRESS}% (約 ${PROCESSED_IMAGES}/1549 張)"
    
    # 預估剩餘時間
    if [ $ELAPSED -gt 60 ]; then
      AVG_TIME_PER_BATCH=$((ELAPSED / COMPLETED_BATCHES))
      REMAINING_BATCHES=$((31 - COMPLETED_BATCHES))
      REMAINING_TIME=$((REMAINING_BATCHES * AVG_TIME_PER_BATCH))
      REMAINING_MIN=$((REMAINING_TIME / 60))
      
      if [ $REMAINING_MIN -gt 0 ]; then
        FINISH_TIME=$((CURRENT_TIME + REMAINING_TIME))
        echo "⏱️  預估剩餘: ${REMAINING_MIN} 分鐘"
        echo "🎯 預計完成: $(date -d @$FINISH_TIME '+%H:%M:%S' 2>/dev/null || date -r $FINISH_TIME '+%H:%M:%S' 2>/dev/null || echo 'N/A')"
      fi
    fi
  fi
  
  echo ""
  echo "----------------------------------------"
  
  # 顯示最新幾行日誌
  echo ""
  echo "📝 最新日誌（最後 3 行）："
  echo "----------------------------------------"
  tail -3 ai-execution-log.txt | sed 's/^/  /'
  echo "----------------------------------------"
  
  echo ""
  echo "🔄 30 秒後自動刷新..."
  echo "💡 提示: 按 Ctrl+C 停止監控（程序繼續運行）"
  
  # 等待 30 秒
  sleep 30
done
