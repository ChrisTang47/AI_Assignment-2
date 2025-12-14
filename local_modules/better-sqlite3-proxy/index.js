const Database = require('better-sqlite3');

class DatabaseProxy {
  constructor(dbPath, options = {}) {
    console.log(`🗄️ DatabaseProxy connecting to: ${dbPath}`);
    
    try {
      this.db = new Database(dbPath, {
        verbose: options.verbose || null,
        ...options
      });
      this.transactionDepth = 0;
      this.isConnected = true;
      this.mockMode = false;
      
      console.log('✅ Real database connection established');
    } catch (error) {
      console.error('❌ Database connection failed:', error.message);
      throw error;
    }
  }
  
  async query(sql, params = []) {
    try {
      const trimmedSql = sql.trim().toUpperCase();
      
      if (trimmedSql.startsWith('SELECT')) {
        const stmt = this.db.prepare(sql);
        const result = stmt.all(params);
        console.log(`📊 Query returned ${result.length} rows`);
        return result;
      } else {
        return this.execute(sql, params);
      }
    } catch (error) {
      console.error('❌ Query failed:', error.message);
      console.error('SQL:', sql);
      console.error('Params:', params);
      throw error;
    }
  }
  
  async execute(sql, params = []) {
    try {
      const stmt = this.db.prepare(sql);
      const result = stmt.run(params);
      
      console.log(`✅ Execute completed - changes: ${result.changes}, lastInsertRowid: ${result.lastInsertRowid}`);
      return result;
    } catch (error) {
      console.error('❌ Execute failed:', error.message);
      console.error('SQL:', sql);
      console.error('Params:', params);
      throw error;
    }
  }
  
  beginTransaction() {
    if (this.transactionDepth === 0) {
      this.transaction = this.db.transaction(() => {});
      console.log('🔄 Transaction started');
    }
    this.transactionDepth++;
    
    return {
      commit: () => {
        this.transactionDepth--;
        if (this.transactionDepth === 0) {
          console.log('✅ Transaction committed');
        }
      },
      rollback: () => {
        this.transactionDepth = 0;
        console.log('🔄 Transaction rolled back');
      }
    };
  }
  
  // 便捷方法
  async count(table, where = '') {
    const sql = `SELECT COUNT(*) as count FROM ${table} ${where}`;
    const result = await this.query(sql);
    return result[0].count;
  }
  
  async insert(table, data) {
    const columns = Object.keys(data);
    const placeholders = columns.map(() => '?').join(', ');
    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;
    const values = Object.values(data);
    
    console.log(`📝 Inserting into ${table}:`, data);
    return this.execute(sql, values);
  }
  
  async update(table, data, where, whereParams = []) {
    const setClauses = Object.keys(data).map(key => `${key} = ?`);
    const sql = `UPDATE ${table} SET ${setClauses.join(', ')} WHERE ${where}`;
    const values = [...Object.values(data), ...whereParams];
    
    console.log(`📝 Updating ${table} where ${where}`);
    return this.execute(sql, values);
  }
  
  async getAllTables() {
    const sql = `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`;
    const result = await this.query(sql);
    return result.map(row => row.name);
  }
  
  close() {
    if (this.db && this.isConnected) {
      this.db.close();
      this.isConnected = false;
      console.log('🗄️ Database connection closed');
    }
  }
}

module.exports = { DatabaseProxy };