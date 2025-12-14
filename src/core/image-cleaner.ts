import { DatabaseProxy } from '../../local_modules/better-sqlite3-proxy';
import * as fs from 'fs-extra';
import * as path from 'path';
import * as crypto from 'crypto';
import { ImageInfo, CleaningResult, ValidationOptions, QualityOptions } from '../types/image-types';

export class ImageCleaner {
  protected db: DatabaseProxy;
  protected results: CleaningResult;
  private validationOptions: ValidationOptions;
  private qualityOptions: QualityOptions;
  
  constructor(dbPath: string, options?: {
    validation?: ValidationOptions;
    quality?: QualityOptions;
  }) {
    this.db = new DatabaseProxy(dbPath);
    
    this.results = {
      totalImages: 0,
      validImages: 0,
      invalidImages: 0,
      duplicates: 0,
      cleaned: 0,
      errors: []
    };
    
    this.validationOptions = {
      checkFileSize: true,
      minFileSize: 1024, // 1KB minimum
      maxFileSize: 50 * 1024 * 1024, // 50MB maximum
      allowedExtensions: ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'],
      ...options?.validation
    };
    
    this.qualityOptions = {
      sizeWeightFactor: 0.3,
      nameQualityHints: {
        positive: ['high', 'hd', 'quality', 'original', 'full'],
        negative: ['thumb', 'thumbnail', 'small', 'low', 'preview']
      },
      ...options?.quality
    };
  }
  
  /**
   * 開始完整的圖像清理流程
   */
  async cleanDataset(): Promise<CleaningResult> {
    console.log('��� Starting image dataset cleaning...');
    console.log('='.repeat(50));
    
    try {
      // 1. 獲取所有圖像記錄
      console.log('��� Step 1: Loading image records from database...');
      const images = await this.getAllImages();
      this.results.totalImages = images.length;
      console.log(`   Found ${images.length} images in database`);
      
      // 2. 檢查文件有效性
      console.log('\n��� Step 2: Validating image files...');
      await this.validateImages(images);
      
      // 3. 計算文件哈希值以檢測重複
      console.log('\n��� Step 3: Detecting duplicate images...');
      await this.detectDuplicates(images);
      
      // 4. 評估圖像質量
      console.log('\n��� Step 4: Assessing image quality...');
      await this.assessImageQuality(images);
      
      // 5. 更新數據庫
      console.log('\n��� Step 5: Updating database...');
      await this.updateDatabase(images);
      
      console.log('\n✅ Image cleaning completed successfully!');
      console.log('='.repeat(50));
      
      return this.results;
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('\n❌ Image cleaning failed:', error);
      this.results.errors.push(`Critical error: ${errorMessage}`);
      throw error;
    }
  }
  
  /**
   * 從數據庫獲取所有圖像記錄
   */
  private async getAllImages(): Promise<ImageInfo[]> {
    const rows = await this.db.query(`
      SELECT id, localPath 
      FROM images 
      WHERE localPath IS NOT NULL 
      ORDER BY id
    `);
    
    return rows.map((row: any) => ({
      id: row.id,
      filename: path.basename(row.localPath),
      localPath: row.localPath,
      size: 0,
      isValid: false
    }));
  }
  
  /**
   * 驗證圖像文件是否存在且符合標準
   */
  private async validateImages(images: ImageInfo[]): Promise<void> {
    const batchSize = 100;
    
    for (let i = 0; i < images.length; i += batchSize) {
      const batch = images.slice(i, i + batchSize);
      
      console.log(`   Progress: ${Math.min(i + batchSize, images.length)}/${images.length} (${((Math.min(i + batchSize, images.length)/images.length)*100).toFixed(1)}%)`);
      
      await Promise.all(batch.map(async (image) => {
        try {
          // 檢查文件是否存在
          if (!(await fs.pathExists(image.localPath))) {
            image.isValid = false;
            this.results.invalidImages++;
            this.results.errors.push(`Missing file: ${image.localPath}`);
            return;
          }
          
          // 獲取文件統計信息
          const stats = await fs.stat(image.localPath);
          image.size = stats.size;
          
          // 檢查文件大小
          if (this.validationOptions.checkFileSize) {
            if (image.size < this.validationOptions.minFileSize! || 
                image.size > this.validationOptions.maxFileSize!) {
              image.isValid = false;
              this.results.invalidImages++;
              this.results.errors.push(`Invalid size (${image.size} bytes): ${image.localPath}`);
              return;
            }
          }
          
          // 檢查文件擴展名
          const extension = path.extname(image.localPath).toLowerCase();
          if (!this.validationOptions.allowedExtensions!.includes(extension)) {
            image.isValid = false;
            this.results.invalidImages++;
            this.results.errors.push(`Invalid extension (${extension}): ${image.localPath}`);
            return;
          }
          
          // 嘗試讀取文件開頭以確認它是圖像文件
          try {
            const buffer = await fs.readFile(image.localPath, { flag: 'r' });
            if (buffer.length < 10) {
              image.isValid = false;
              this.results.invalidImages++;
              this.results.errors.push(`File too small or corrupted: ${image.localPath}`);
              return;
            }
            
            // 基本的圖像文件頭檢查
            const isValidImageHeader = this.checkImageHeader(buffer);
            if (!isValidImageHeader) {
              image.isValid = false;
              this.results.invalidImages++;
              this.results.errors.push(`Invalid image header: ${image.localPath}`);
              return;
            }
          } catch (readError) {
            image.isValid = false;
            this.results.invalidImages++;
            const errorMsg = readError instanceof Error ? readError.message : String(readError);
            this.results.errors.push(`Cannot read file: ${image.localPath} - ${errorMsg}`);
            return;
          }
          
          // 如果所有檢查都通過
          image.isValid = true;
          this.results.validImages++;
          
        } catch (error) {
          image.isValid = false;
          this.results.invalidImages++;
          const errorMsg = error instanceof Error ? error.message : String(error);
          this.results.errors.push(`Validation error for ${image.localPath}: ${errorMsg}`);
        }
      }));
    }
    
    console.log(`   ✅ Validation complete: ${this.results.validImages} valid, ${this.results.invalidImages} invalid`);
  }
  
  /**
   * 檢查圖像文件頭
   */
  private checkImageHeader(buffer: Buffer): boolean {
    // JPEG
    if (buffer[0] === 0xFF && buffer[1] === 0xD8) return true;
    
    // PNG
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) return true;
    
    // GIF
    if (buffer.toString('ascii', 0, 3) === 'GIF') return true;
    
    // BMP
    if (buffer[0] === 0x42 && buffer[1] === 0x4D) return true;
    
    // WebP
    if (buffer.toString('ascii', 8, 12) === 'WEBP') return true;
    
    return false;
  }
  
  /**
   * 檢測重複圖像
   */
  private async detectDuplicates(images: ImageInfo[]): Promise<void> {
    const validImages = images.filter(img => img.isValid);
    const hashMap = new Map<string, ImageInfo>();
    const batchSize = 50;
    
    console.log(`   Processing ${validImages.length} valid images for duplicates...`);
    
    for (let i = 0; i < validImages.length; i += batchSize) {
      const batch = validImages.slice(i, i + batchSize);
      
      console.log(`   Hashing progress: ${Math.min(i + batchSize, validImages.length)}/${validImages.length} (${((Math.min(i + batchSize, validImages.length)/validImages.length)*100).toFixed(1)}%)`);
      
      await Promise.all(batch.map(async (image) => {
        try {
          // 計算文件的 MD5 哈希值
          const fileBuffer = await fs.readFile(image.localPath);
          const hash = crypto.createHash('md5').update(fileBuffer).digest('hex');
          image.hash = hash;
          
          // 檢查是否是重複文件
          if (hashMap.has(hash)) {
            const originalImage = hashMap.get(hash)!;
            image.isDuplicate = true;
            image.duplicateOf = originalImage.id;
            this.results.duplicates++;
            
            console.log(`     ��� Duplicate: ${image.filename} → ${originalImage.filename}`);
          } else {
            hashMap.set(hash, image);
            image.isDuplicate = false;
          }
          
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          this.results.errors.push(`Hashing error for ${image.localPath}: ${errorMsg}`);
        }
      }));
    }
    
    console.log(`   ✅ Duplicate detection complete: ${this.results.duplicates} duplicates found`);
  }
  
  /**
   * 評估圖像質量
   */
  private async assessImageQuality(images: ImageInfo[]): Promise<void> {
    const validUniqueImages = images.filter(img => img.isValid && !img.isDuplicate);
    
    console.log(`   Assessing quality for ${validUniqueImages.length} unique images...`);
    
    // 計算文件大小的統計信息用於標準化
    const sizes = validUniqueImages.map(img => img.size);
    const avgSize = sizes.reduce((sum, size) => sum + size, 0) / sizes.length;
    const maxSize = Math.max(...sizes);
    const minSize = Math.min(...sizes);
    
    console.log(`   Size stats: min=${Math.round(minSize/1024)}KB, avg=${Math.round(avgSize/1024)}KB, max=${Math.round(maxSize/1024)}KB`);
    
    for (const image of validUniqueImages) {
      try {
        let qualityScore = 0.5; // 基礎分數
        
        // 基於文件大小的評分 (0.0 - 0.4)
        const sizeScore = Math.min(0.4, (image.size / maxSize) * 0.4);
        qualityScore += sizeScore * this.qualityOptions.sizeWeightFactor!;
        
        // 基於文件名的啟發式評分 (±0.2)
        const filename = image.filename.toLowerCase();
        
        // 正面指標
        for (const hint of this.qualityOptions.nameQualityHints!.positive) {
          if (filename.includes(hint)) {
            qualityScore += 0.1;
            break;
          }
        }
        
        // 負面指標
        for (const hint of this.qualityOptions.nameQualityHints!.negative) {
          if (filename.includes(hint)) {
            qualityScore -= 0.2;
            break;
          }
        }
        
        // 基於文件擴展名的評分
        const extension = path.extname(image.filename).toLowerCase();
        if (extension === '.jpg' || extension === '.jpeg') {
          qualityScore += 0.05; // JPEG 通常是好的平衡
        } else if (extension === '.png') {
          qualityScore += 0.1; // PNG 通常品質較好
        } else if (extension === '.gif') {
          qualityScore -= 0.1; // GIF 通常品質較低
        }
        
        // 限制在 0-1 範圍內
        image.quality = Math.max(0, Math.min(1, qualityScore));
        
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        this.results.errors.push(`Quality assessment error for ${image.localPath}: ${errorMsg}`);
        image.quality = 0.5; // 默認分數
      }
    }
    
    console.log('   ✅ Quality assessment complete');
  }
  
  /**
   * 更新數據庫中的清理結果
   */
  private async updateDatabase(images: ImageInfo[]): Promise<void> {
    console.log('   Preparing database schema...');
    
    // 添加新列（如果不存在）
    const newColumns = [
      { name: 'file_size', type: 'INTEGER', default: '0' },
      { name: 'file_hash', type: 'TEXT', default: 'NULL' },
      { name: 'quality_score', type: 'REAL', default: '0.5' },
      { name: 'is_duplicate', type: 'INTEGER', default: '0' },
      { name: 'duplicate_of', type: 'INTEGER', default: 'NULL' },
      { name: 'validation_status', type: 'TEXT', default: "'unknown'" },
      { name: 'last_cleaned', type: 'TEXT', default: 'NULL' }
    ];
    
    for (const column of newColumns) {
      try {
        await this.db.execute(`
          ALTER TABLE images ADD COLUMN ${column.name} ${column.type} DEFAULT ${column.default}
        `);
        console.log(`   ✅ Added column: ${column.name}`);
      } catch (e) {
        // 列可能已存在，忽略錯誤
      }
    }
    
    console.log('   Updating image records...');
    
    // 批量更新記錄
    const transaction = this.db.beginTransaction();
    const batchSize = 100;
    
    try {
      for (let i = 0; i < images.length; i += batchSize) {
        const batch = images.slice(i, i + batchSize);
        
        console.log(`   Update progress: ${Math.min(i + batchSize, images.length)}/${images.length} (${((Math.min(i + batchSize, images.length)/images.length)*100).toFixed(1)}%)`);
        
        for (const image of batch) {
          if (image.isValid !== undefined) {
            const updateData: any = {
              file_size: image.size || 0,
              file_hash: image.hash || null,
              quality_score: image.quality || 0.5,
              is_duplicate: image.isDuplicate ? 1 : 0,
              duplicate_of: image.duplicateOf || null,
              validation_status: image.isValid ? 'valid' : 'invalid',
              last_cleaned: new Date().toISOString()
            };
            
            await this.db.update('images', updateData, 'id = ?', [image.id]);
            this.results.cleaned++;
          }
        }
      }
      
      transaction.commit();
      console.log(`   ✅ Database updated: ${this.results.cleaned} records processed`);
      
    } catch (error) {
      transaction.rollback();
      console.error('   ❌ Database update failed, rolling back...');
      throw error;
    }
  }
  
  /**
   * 生成詳細的清理報告
   */
  generateReport(): string {
    const validPercentage = ((this.results.validImages / this.results.totalImages) * 100).toFixed(1);
    const invalidPercentage = ((this.results.invalidImages / this.results.totalImages) * 100).toFixed(1);
    const duplicatePercentage = ((this.results.duplicates / this.results.totalImages) * 100).toFixed(1);
    
    const report = `
╔════════════════════════════════════════════════════════════╗
║               圖像數據集清理報告                            ║
╚════════════════════════════════════════════════════════════╝

��� 總計統計:
   ├─ 總圖像數: ${this.results.totalImages.toLocaleString()}
   ├─ 有效圖像: ${this.results.validImages.toLocaleString()} (${validPercentage}%)
   ├─ 無效圖像: ${this.results.invalidImages.toLocaleString()} (${invalidPercentage}%)
   └─ 重複圖像: ${this.results.duplicates.toLocaleString()} (${duplicatePercentage}%)

��� 清理效果:
   ├─ 處理記錄: ${this.results.cleaned.toLocaleString()}
   ├─ 錯誤數量: ${this.results.errors.length}
   └─ 成功率: ${this.results.errors.length === 0 ? '100%' : ((this.results.cleaned / this.results.totalImages) * 100).toFixed(1) + '%'}

��� 數據庫改進:
   ├─ 新增文件大小記錄
   ├─ 新增重複檢測標記
   ├─ 新增質量評分系統
   └─ 新增驗證狀態追蹤

${this.results.errors.length > 0 ? `
⚠️  錯誤詳情 (顯示前 10 個):
${this.results.errors.slice(0, 10).map((err, index) => `   ${index + 1}. ${err}`).join('\n')}
${this.results.errors.length > 10 ? `   ... 和 ${this.results.errors.length - 10} 個其他錯誤` : ''}
` : '✅ 無錯誤發生'}

��� 建議:
${this.results.duplicates > 0 ? `   • 考慮刪除 ${this.results.duplicates} 個重複圖像以節省空間\n` : ''}${this.results.invalidImages > 0 ? `   • 檢查並修復 ${this.results.invalidImages} 個無效的圖像文件\n` : ''}   • 定期運行清理流程以維護數據質量
   • 考慮設置自動化清理排程
   • 監控數據庫大小和性能

報告生成時間: ${new Date().toLocaleString()}
`;
    
    return report;
  }
  
  /**
   * 獲取清理結果統計
   */
  getResults(): CleaningResult {
    return { ...this.results };
  }
  
  /**
   * 關閉數據庫連接
   */
  close(): void {
    this.db.close();
  }
}
