#!/bin/bash

# AI Classification Runner with Resume Support
# 此腳本確保程序能在後台運行並自動恢復

echo "🤖 Starting AI Classification with Resume Support..."
echo "========================================================"
echo ""
echo "改進功能："
echo "  ✅ 提前創建 AI 欄位（避免中途失敗）"
echo "  ✅ 增量保存（每批次立即保存到資料庫）"
echo "  ✅ 斷點續傳（自動跳過已處理的圖片）"
echo "  ✅ 錯誤恢復（中斷後自動保存進度）"
echo ""
echo "預計處理時間："
echo "  - 單張圖片: ~700ms"
echo "  - 總計 1,549 張: ~18-20 分鐘"
echo ""
echo "建議："
echo "  1. 確保電腦已插電源"
echo "  2. 設置電腦永不休眠"
echo "  3. 保持終端開啟"
echo ""
echo "按 Ctrl+C 可隨時中斷，下次運行會自動續傳"
echo "========================================================"
echo ""

# 確保已編譯
echo "📦 Compiling TypeScript..."
npx tsc --skipLibCheck

if [ $? -ne 0 ]; then
    echo "❌ Compilation failed!"
    exit 1
fi

echo "✅ Compilation successful!"
echo ""

# 運行主程序
echo "🚀 Starting main program..."
echo ""

node dist/main-assignment2.js 2>&1 | tee ai-execution-log.txt

echo ""
echo "========================================================"
echo "✅ Program finished!"
echo "📊 Check reports in: reports/ai-analysis/"
echo "📝 Full log saved to: ai-execution-log.txt"
echo "========================================================"
