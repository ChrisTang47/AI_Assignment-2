// Type definitions for better-sqlite3-proxy

interface TransactionControl {
  commit(): void;
  rollback(): void;
}

export class DatabaseProxy {
  constructor(dbPath: string, options?: any);
  
  query(sql: string, params?: any[]): Promise<any[]>;
  execute(sql: string, params?: any[]): Promise<any>;
  beginTransaction(): TransactionControl;
  count(table: string, where?: string): Promise<number>;
  insert(table: string, data: Record<string, any>): Promise<any>;
  update(table: string, data: Record<string, any>, where: string, whereParams?: any[]): Promise<any>;
  getAllTables(): Promise<string[]>;
  close(): void;
}
