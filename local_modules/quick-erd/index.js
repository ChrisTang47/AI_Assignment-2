const fs = require('fs');
const path = require('path');

class ERDGenerator {
  constructor() {
    this.tables = {};
    this.relationships = [];
  }
  
  addTable(name, columns) {
    this.tables[name] = { name: name, columns: columns };
    console.log(`Ì≥ã Added table: ${name}`);
    return this;
  }
  
  addRelationship(fromTable, toTable, type = 'many-to-one') {
    this.relationships.push({ from: fromTable, to: toTable, type: type });
    console.log(`Ì¥ó Added relationship: ${fromTable} ${type} ${toTable}`);
    return this;
  }
  
  async generate(outputPath) {
    console.log(`ÌøóÔ∏è Generating ERD to ${outputPath}...`);
    
    const outputDir = path.dirname(outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    const sqlContent = this.generateSQL();
    fs.writeFileSync(`${outputPath}.sql`, sqlContent);
    
    const erdContent = this.generateERDDescription();
    fs.writeFileSync(`${outputPath}_erd.md`, erdContent);
    
    console.log('‚úÖ ERD files generated successfully');
    
    return {
      sqlFile: `${outputPath}.sql`,
      erdFile: `${outputPath}_erd.md`
    };
  }
  
  generateSQL() {
    let sql = '-- Database Schema for AI Assignment 2\n';
    sql += `-- Generated at: ${new Date().toISOString()}\n\n`;
    
    for (const [tableName, table] of Object.entries(this.tables)) {
      sql += `CREATE TABLE IF NOT EXISTS ${tableName} (\n`;
      const columnDefs = [];
      for (const [columnName, columnType] of Object.entries(table.columns)) {
        columnDefs.push(`  ${columnName} ${columnType}`);
      }
      sql += columnDefs.join(',\n');
      sql += '\n);\n\n';
    }
    
    return sql;
  }
  
  generateERDDescription() {
    let erd = '# Database Entity Relationship Diagram\n\n';
    erd += `Generated: ${new Date().toISOString()}\n\n`;
    erd += '## Tables\n\n';
    
    for (const [tableName, table] of Object.entries(this.tables)) {
      erd += `### ${tableName}\n\n`;
      erd += '| Column | Type |\n|--------|------|\n';
      
      for (const [columnName, columnType] of Object.entries(table.columns)) {
        erd += `| ${columnName} | ${columnType} |\n`;
      }
      erd += '\n';
    }
    
    return erd;
  }
}

class SchemaDesigner {
  constructor() {
    this.erd = new ERDGenerator();
  }
  
  addTable(name, columns) {
    this.erd.addTable(name, columns);
    return this;
  }
  
  addRelationship(from, to, type) {
    this.erd.addRelationship(from, to, type);
    return this;
  }
  
  async generate(outputPath) {
    return await this.erd.generate(outputPath);
  }
}

module.exports = { ERDGenerator, SchemaDesigner };
