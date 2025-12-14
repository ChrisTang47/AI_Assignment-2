#!/bin/bash

# 簡化的進度監控腳本
# 每 30 秒更新一次

echo "🔍 AI 分類進度監控"
echo "======================================"
echo "⏱️  更新間隔: 30 秒"
echo "💡 按 Ctrl+C 停止監控（程序繼續運行）"
echo "======================================"
echo ""

COUNT=0

while true; do
  COUNT=$((COUNT + 1))
  clear
  
  echo "🤖 AI Transfer Learning - 實時監控 (更新 #$COUNT)"
  echo "========================================"
  echo "時間: $(date '+%H:%M:%S')"
  echo "========================================"
  echo ""
  
  # 檢查進程
  if ps aux | grep "node dist/main-assignment2" | grep -v grep > /dev/null; then
    echo "✅ 狀態: 正在運行"
  else
    echo "⚠️  狀態: 已停止"
    if tail -30 ai-execution-log.txt | grep -q "AI-powered cleaning completed"; then
      echo "🎉 程序已完成！"
      echo ""
      tail -20 ai-execution-log.txt | grep -E "✅|📊|Total"
      break
    fi
  fi
  echo ""
  
  # 最新批次
  echo "📊 最新進度:"
  echo "----------------------------------------"
  tail -200 ai-execution-log.txt | grep "Batch [0-9]*/[0-9]* ([0-9]*/1549" | tail -1
  echo ""
  
  # 處理速度
  tail -100 ai-execution-log.txt | grep "Progress:.*ETA" | tail -1
  echo ""
  
  # 建築物檢測
  tail -100 ai-execution-log.txt | grep "Buildings detected:" | tail -1
  echo ""
  
  # 批次保存確認
  SAVED_BATCHES=$(grep -c "Batch saved to database" ai-execution-log.txt)
  echo "✅ 已保存批次: $SAVED_BATCHES"
  echo "----------------------------------------"
  echo ""
  
  # 最新日誌
  echo "📝 最新輸出:"
  echo "----------------------------------------"
  tail -5 ai-execution-log.txt | sed 's/^/  /'
  echo "----------------------------------------"
  echo ""
  echo "🔄 30 秒後自動刷新... (Ctrl+C 停止監控)"
  
  sleep 30
done
