use std::fs;
use std::path::{Path, PathBuf};

use argon2::{Algorithm, Argon2, Params, Version};
use rand::rngs::OsRng;
use rand::RngCore;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use zeroize::Zeroizing;

pub const VAULT_DB_FILENAME: &str = "concord_vault.db";
pub const VAULT_SALT_FILENAME: &str = "concord_vault.salt";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResult {
    pub msg_id: String,
    pub space_id: String,
    pub sender_id: String,
    pub body: String,
    pub epoch: u64,
    pub created_at: i64,
    pub rank: f64,
}

pub struct VaultDb {
    conn: Connection,
    db_path: PathBuf,
    salt_path: PathBuf,
}

impl VaultDb {
    /// Opens or creates the SQLCipher-encrypted local vault database inside `vault_dir`.
    /// Derives a 32-byte key from `passphrase` and a persisted 16-byte random salt via Argon2id.
    pub fn open(vault_dir: &Path, passphrase: &str) -> Result<Self, String> {
        fs::create_dir_all(vault_dir)
            .map_err(|e| format!("failed to create vault directory: {e}"))?;

        let db_path = vault_dir.join(VAULT_DB_FILENAME);
        let salt_path = vault_dir.join(VAULT_SALT_FILENAME);

        let salt = load_or_create_salt(&salt_path)?;
        let key = derive_db_key(passphrase.as_bytes(), &salt)?;
        let key_hex = Zeroizing::new(hex_encode(&*key));

        let conn = Connection::open(&db_path)
            .map_err(|e| format!("failed to open SQLCipher vault: {e}"))?;

        // Configure SQLCipher key and hardened memory/deletion pragmas on every connection open.
        let key_pragma = Zeroizing::new(format!("PRAGMA key = \"x'{}'\";", &*key_hex));
        conn.execute_batch(&key_pragma)
            .map_err(|e| format!("failed to set SQLCipher key: {e}"))?;

        conn.execute_batch(
            "PRAGMA cipher_memory_security = ON;
             PRAGMA secure_delete = ON;
             PRAGMA temp_store = MEMORY;",
        )
        .map_err(|e| format!("failed to apply SQLCipher hardening pragmas: {e}"))?;

        // Verify the database is readable with the derived key (fails fast on wrong passphrase).
        conn.query_row("SELECT count(*) FROM sqlite_master;", [], |row| {
            row.get::<_, i64>(0)
        })
        .map_err(|e| format!("failed to unlock SQLCipher vault (invalid passphrase or corrupt DB): {e}"))?;

        let db = Self {
            conn,
            db_path,
            salt_path,
        };
        db.init_schema()?;
        Ok(db)
    }

    fn init_schema(&self) -> Result<(), String> {
        self.conn
            .execute_batch(
                "CREATE TABLE IF NOT EXISTS kv_store (
                    k TEXT PRIMARY KEY,
                    v BLOB NOT NULL
                );

                CREATE TABLE IF NOT EXISTS messages_local (
                    rowid INTEGER PRIMARY KEY,
                    msg_id TEXT UNIQUE NOT NULL,
                    space_id TEXT NOT NULL,
                    sender_id TEXT NOT NULL,
                    body TEXT NOT NULL,
                    epoch INTEGER NOT NULL,
                    created_at INTEGER NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_messages_local_space_created
                    ON messages_local (space_id, created_at DESC);

                CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
                    body,
                    content='messages_local',
                    content_rowid='rowid'
                );

                CREATE TRIGGER IF NOT EXISTS messages_local_ai AFTER INSERT ON messages_local BEGIN
                    INSERT INTO messages_fts(rowid, body) VALUES (new.rowid, new.body);
                END;

                CREATE TRIGGER IF NOT EXISTS messages_local_ad AFTER DELETE ON messages_local BEGIN
                    INSERT INTO messages_fts(messages_fts, rowid, body) VALUES ('delete', old.rowid, old.body);
                END;

                CREATE TRIGGER IF NOT EXISTS messages_local_au AFTER UPDATE ON messages_local BEGIN
                    INSERT INTO messages_fts(messages_fts, rowid, body) VALUES ('delete', old.rowid, old.body);
                    INSERT INTO messages_fts(rowid, body) VALUES (new.rowid, new.body);
                END;",
            )
            .map_err(|e| format!("failed to initialize vault schema: {e}"))
    }

    pub fn kv_get(&self, key: &str) -> Result<Option<Vec<u8>>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT v FROM kv_store WHERE k = ?1")
            .map_err(|e| format!("kv_get prepare failed: {e}"))?;
        let mut rows = stmt
            .query(params![key])
            .map_err(|e| format!("kv_get query failed: {e}"))?;
        if let Some(row) = rows
            .next()
            .map_err(|e| format!("kv_get row failed: {e}"))?
        {
            let val: Vec<u8> = row.get(0).map_err(|e| format!("kv_get decode failed: {e}"))?;
            Ok(Some(val))
        } else {
            Ok(None)
        }
    }

    pub fn kv_set(&self, key: &str, value: &[u8]) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO kv_store (k, v) VALUES (?1, ?2)
                 ON CONFLICT(k) DO UPDATE SET v = excluded.v",
                params![key, value],
            )
            .map_err(|e| format!("kv_set failed: {e}"))?;
        Ok(())
    }

    #[allow(dead_code)]
    pub fn kv_delete(&self, key: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM kv_store WHERE k = ?1", params![key])
            .map_err(|e| format!("kv_delete failed: {e}"))?;
        Ok(())
    }

    pub fn index_message(
        &self,
        msg_id: &str,
        space_id: &str,
        sender_id: &str,
        body: &str,
        epoch: u64,
        created_at: i64,
    ) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO messages_local (msg_id, space_id, sender_id, body, epoch, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                 ON CONFLICT(msg_id) DO UPDATE SET
                    body = excluded.body,
                    epoch = excluded.epoch,
                    created_at = excluded.created_at",
                params![msg_id, space_id, sender_id, body, epoch as i64, created_at],
            )
            .map_err(|e| format!("index_message failed: {e}"))?;
        Ok(())
    }

    pub fn search_messages(
        &self,
        space_id: &str,
        query: &str,
        limit: usize,
    ) -> Result<Vec<SearchResult>, String> {
        let fts_query = sanitize_fts5_query(query);
        if fts_query.is_empty() {
            return Ok(Vec::new());
        }

        let capped_limit = limit.clamp(1, 200) as i64;
        let mut stmt = self
            .conn
            .prepare(
                "SELECT m.msg_id, m.space_id, m.sender_id, m.body, m.epoch, m.created_at, bm25(messages_fts) AS rank
                 FROM messages_fts
                 JOIN messages_local m ON m.rowid = messages_fts.rowid
                 WHERE m.space_id = ?1 AND messages_fts MATCH ?2
                 ORDER BY rank ASC, m.created_at DESC
                 LIMIT ?3",
            )
            .map_err(|e| format!("search_messages prepare failed: {e}"))?;

        let rows = stmt
            .query_map(params![space_id, fts_query, capped_limit], |row| {
                Ok(SearchResult {
                    msg_id: row.get(0)?,
                    space_id: row.get(1)?,
                    sender_id: row.get(2)?,
                    body: row.get(3)?,
                    epoch: row.get::<_, i64>(4)? as u64,
                    created_at: row.get(5)?,
                    rank: row.get(6)?,
                })
            })
            .map_err(|e| format!("search_messages query failed: {e}"))?;

        let mut results = Vec::new();
        for item in rows {
            results.push(item.map_err(|e| format!("search_messages row decode failed: {e}"))?);
        }
        Ok(results)
    }

    /// Securely deletes all stored data, truncates WAL, and vacuums the encrypted database.
    pub fn wipe_and_vacuum(&self) -> Result<(), String> {
        self.conn
            .execute_batch(
                "DELETE FROM kv_store;
                 DELETE FROM messages_local;
                 PRAGMA wal_checkpoint(TRUNCATE);
                 VACUUM;",
            )
            .map_err(|e| format!("wipe_and_vacuum failed: {e}"))
    }

    pub fn db_path(&self) -> &Path {
        &self.db_path
    }

    pub fn salt_path(&self) -> &Path {
        &self.salt_path
    }
}

/// Removes the vault DB file, any SQLite WAL/SHM sidecar files, and the salt file.
pub fn remove_vault_files(vault_dir: &Path) -> Result<(), String> {
    let db_path = vault_dir.join(VAULT_DB_FILENAME);
    let wal_path = vault_dir.join(format!("{VAULT_DB_FILENAME}-wal"));
    let shm_path = vault_dir.join(format!("{VAULT_DB_FILENAME}-shm"));
    let salt_path = vault_dir.join(VAULT_SALT_FILENAME);

    for path in [&db_path, &wal_path, &shm_path, &salt_path] {
        if path.exists() {
            fs::remove_file(path)
                .map_err(|e| format!("failed to remove {}: {e}", path.display()))?;
        }
    }
    Ok(())
}

fn load_or_create_salt(salt_path: &Path) -> Result<[u8; 16], String> {
    if salt_path.exists() {
        let bytes = fs::read(salt_path)
            .map_err(|e| format!("failed to read vault salt: {e}"))?;
        if bytes.len() != 16 {
            return Err(format!(
                "corrupt vault salt length: expected 16 bytes, got {}",
                bytes.len()
            ));
        }
        let mut salt = [0u8; 16];
        salt.copy_from_slice(&bytes);
        return Ok(salt);
    }

    let mut salt = [0u8; 16];
    OsRng.fill_bytes(&mut salt);
    fs::write(salt_path, &salt).map_err(|e| format!("failed to persist vault salt: {e}"))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(salt_path, fs::Permissions::from_mode(0o600));
    }

    Ok(salt)
}

fn derive_db_key(passphrase: &[u8], salt: &[u8; 16]) -> Result<Zeroizing<[u8; 32]>, String> {
    // 64 MiB memory, 3 iterations, 1 lane (4 MiB / 1 iter under unit tests for speed).
    #[cfg(test)]
    let params = Params::new(4096, 1, 1, Some(32))
        .map_err(|e| format!("invalid Argon2id params: {e}"))?;
    #[cfg(not(test))]
    let params = Params::new(65536, 3, 1, Some(32))
        .map_err(|e| format!("invalid Argon2id params: {e}"))?;

    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut key = Zeroizing::new([0u8; 32]);
    argon2
        .hash_password_into(passphrase, salt, key.as_mut())
        .map_err(|e| format!("Argon2id key derivation failed: {e}"))?;
    Ok(key)
}

fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

/// Converts raw user input into a safe FTS5 query by double-quoting each whitespace-separated
/// token (escaping internal quotes) and adding prefix matching.
fn sanitize_fts5_query(raw: &str) -> String {
    raw.split_whitespace()
        .filter(|tok| !tok.is_empty())
        .map(|tok| {
            let escaped = tok.replace('"', "\"\"");
            format!("\"{escaped}\"*")
        })
        .collect::<Vec<_>>()
        .join(" ")
}
