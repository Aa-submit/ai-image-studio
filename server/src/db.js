import mysql from 'mysql2/promise';

function databaseOptionsFromEnv() {
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    return {
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.replace(/^\//, ''),
      waitForConnections: true,
      connectionLimit: 10,
      namedPlaceholders: true,
      charset: 'utf8mb4'
    };
  }

  return {
    host: process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'aiuser',
    password: process.env.MYSQL_PASSWORD || 'aipass',
    database: process.env.MYSQL_DATABASE || 'ai_image_studio',
    waitForConnections: true,
    connectionLimit: 10,
    namedPlaceholders: true,
    charset: 'utf8mb4'
  };
}

export const pool = mysql.createPool(databaseOptionsFromEnv());

export async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS image_generations (
      id CHAR(36) PRIMARY KEY,
      prompt TEXT NOT NULL,
      full_prompt TEXT NOT NULL,
      style VARCHAR(64) NOT NULL DEFAULT 'cinematic',
      size VARCHAR(24) NOT NULL DEFAULT '1024x1024',
      quality VARCHAR(24) NOT NULL DEFAULT 'medium',
      model VARCHAR(64) NOT NULL,
      image_path VARCHAR(255),
      status ENUM('processing', 'succeeded', 'failed') NOT NULL DEFAULT 'processing',
      error_message TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_created_at (created_at),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
}
