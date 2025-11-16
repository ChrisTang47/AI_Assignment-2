const Database = require('better-sqlite3');
const fs = require('fs');

try {
  if (!fs.existsSync('building_images.db')) {
    console.log('Database file not found');
    process.exit(1);
  }

  const db = new Database('building_images.db');
  
  // 檢查 images 表
  const imageCount = db.prepare('SELECT COUNT(*) as count FROM images').get();
  console.log(`Total images: ${imageCount.count}`);
  
  // 檢查各建築風格的分布
  const styleStats = db.prepare(`
    SELECT 
      CASE 
        WHEN localPath LIKE '%modern%' THEN 'modern'
        WHEN localPath LIKE '%classical%' THEN 'classical'
        WHEN localPath LIKE '%gothic%' THEN 'gothic'
        WHEN localPath LIKE '%baroque%' THEN 'baroque'
        WHEN localPath LIKE '%renaissance%' THEN 'renaissance'
        WHEN localPath LIKE '%contemporary%' THEN 'contemporary'
        WHEN localPath LIKE '%minimalist%' THEN 'minimalist'
        WHEN localPath LIKE '%art-deco%' THEN 'art-deco'
        ELSE 'other'
      END as style,
      COUNT(*) as count
    FROM images 
    WHERE localPath IS NOT NULL
    GROUP BY style
    ORDER BY count DESC
  `).all();
  
  console.log('\nArchitecture style distribution:');
  styleStats.forEach(style => {
    console.log(`  ${style.style}: ${style.count} images`);
  });
  
  db.close();
  console.log('\nDatabase check completed successfully');
  
} catch (error) {
  console.error('Database check failed:', error.message);
}