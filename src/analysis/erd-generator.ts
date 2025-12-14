/**
 * ERD 生成器
 * 使用 quick-erd 生成數據庫實體關係圖
 */

import { DatabaseProxy } from '../../local_modules/better-sqlite3-proxy';
import { generateERD } from '../../local_modules/quick-erd';
import * as fs from 'fs-extra';
import * as path from 'path';

export class ERDGenerator {
  private db: DatabaseProxy;
  private outputDir: string;

  constructor(dbPath: string, outputDir: string) {
    this.db = new DatabaseProxy(dbPath);
    this.outputDir = outputDir;
  }

  /**
   * 生成 ERD
   */
  async generate(): Promise<void> {
    console.log('\n🎨 Generating Entity Relationship Diagram...\n');
    console.log('='.repeat(60));

    await fs.ensureDir(this.outputDir);

    // 獲取數據庫結構
    const schema = await this.extractSchema();

    // 生成 ERD 定義
    const erdDefinition = this.createERDDefinition(schema);

    // 保存 ERD 定義
    const definitionPath = path.join(this.outputDir, 'database-schema.erd');
    await fs.writeFile(definitionPath, erdDefinition, 'utf-8');
    console.log(`   ✅ ERD definition saved: ${definitionPath}`);

    // 使用 quick-erd 生成圖表
    try {
      const svgPath = path.join(this.outputDir, 'database-erd.svg');
      await generateERD(erdDefinition, svgPath);
      console.log(`   ✅ ERD diagram generated: ${svgPath}`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.log(`   ⚠️  ERD generation skipped: ${errorMsg}`);
      console.log('   (This is optional - ERD definition file is still available)');
    }

    // 生成文字版本的架構說明
    await this.generateSchemaDoc(schema);

    console.log('\n✅ ERD generation completed!');
  }

  /**
   * 提取數據庫架構
   */
  private async extractSchema(): Promise<any> {
    console.log('   Extracting database schema...');

    const tables = await this.db.query(`
      SELECT name FROM sqlite_master 
      WHERE type='table' AND name NOT LIKE 'sqlite_%'
      ORDER BY name
    `);

    const schema: any = { tables: [] };

    for (const table of tables) {
      const tableName = table.name;
      
      // 獲取列信息 - 通過查詢一條記錄來獲取列名和類型
      const sampleRow = await this.db.query(`SELECT * FROM "${tableName}" LIMIT 1`);
      let columns: any[] = [];
      
      if (sampleRow.length > 0) {
        columns = Object.keys(sampleRow[0]).map(colName => ({
          name: colName,
          type: typeof sampleRow[0][colName] === 'number' ? 'INTEGER/REAL' : 'TEXT',
          notNull: false,
          defaultValue: null,
          primaryKey: colName === 'id' // 假設 id 是主鍵
        }));
      }
      
      // 統計記錄數
      const count = await this.db.query(`SELECT COUNT(*) as count FROM "${tableName}"`);

      schema.tables.push({
        name: tableName,
        columns: columns,
        indexes: [], // SQLite 的索引信息較難獲取，暫時留空
        recordCount: count[0].count
      });
    }

    return schema;
  }

  /**
   * 創建 ERD 定義
   */
  private createERDDefinition(schema: any): string {
    let erd = '# Building Images Database Schema\n\n';

    for (const table of schema.tables) {
      erd += `[${table.name}]\n`;
      
      for (const col of table.columns) {
        let line = `  ${col.name}: ${col.type}`;
        
        if (col.primaryKey) {
          line += ' PK';
        }
        if (col.notNull && !col.primaryKey) {
          line += ' NOT NULL';
        }
        if (col.defaultValue) {
          line += ` DEFAULT ${col.defaultValue}`;
        }
        
        erd += line + '\n';
      }
      
      erd += `  # Records: ${table.recordCount}\n`;
      erd += '\n';
    }

    return erd;
  }

  /**
   * 生成架構文檔
   */
  private async generateSchemaDoc(schema: any): Promise<void> {
    const docPath = path.join(this.outputDir, 'database-schema.md');
    
    let doc = '# Building Images Database Schema\n\n';
    doc += `Generated: ${new Date().toLocaleString('zh-TW')}\n\n`;
    doc += '## Tables Overview\n\n';

    for (const table of schema.tables) {
      doc += `### ${table.name}\n\n`;
      doc += `**Records:** ${table.recordCount.toLocaleString()}\n\n`;
      doc += '| Column | Type | Constraints |\n';
      doc += '|--------|------|-------------|\n';
      
      for (const col of table.columns) {
        let constraints = [];
        if (col.primaryKey) constraints.push('PRIMARY KEY');
        if (col.notNull && !col.primaryKey) constraints.push('NOT NULL');
        if (col.defaultValue) constraints.push(`DEFAULT ${col.defaultValue}`);
        
        doc += `| ${col.name} | ${col.type} | ${constraints.join(', ') || '-'} |\n`;
      }
      
      if (table.indexes.length > 0) {
        doc += '\n**Indexes:**\n\n';
        for (const idx of table.indexes) {
          doc += `- ${idx.name}${idx.unique ? ' (UNIQUE)' : ''}\n`;
        }
      }
      
      doc += '\n';
    }

    await fs.writeFile(docPath, doc, 'utf-8');
    console.log(`   ✅ Schema documentation: ${docPath}`);
  }

  /**
   * 關閉數據庫連接
   */
  close(): void {
    this.db.close();
  }
}
