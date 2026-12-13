package db

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

type Database struct {
	*sql.DB
}

type User struct {
	ID           string    `json:"id"`
	Username     string    `json:"username"`
	DisplayName  string    `json:"display_name"`
	Email        string    `json:"email,omitempty"`
	PasswordHash string    `json:"-"`
	AvatarURL    string    `json:"avatar_url"`
	Bio          string    `json:"bio"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type OAuthClient struct {
	ClientID     string    `json:"client_id"`
	ClientSecret string    `json:"client_secret,omitempty"`
	Name         string    `json:"name"`
	RedirectURIs string    `json:"redirect_uris"` // comma-separated
	IsPublic     bool      `json:"is_public"`
	CreatedAt    time.Time `json:"created_at"`
}

type AuthCode struct {
	Code                string
	ClientID            string
	UserID              string
	RedirectURI         string
	CodeChallenge       string
	CodeChallengeMethod string
	ExpiresAt           time.Time
	Used                bool
}

func InitDB(dbPath string) (*Database, error) {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("failed to create db directory: %w", err)
	}

	// Enable WAL mode for high concurrency
	dsn := fmt.Sprintf("%s?_journal_mode=WAL&_busy_timeout=5000", dbPath)
	db, err := sql.Open("sqlite3", dsn)
	if err != nil {
		return nil, fmt.Errorf("failed to open sqlite database: %w", err)
	}

	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)

	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		display_name TEXT NOT NULL,
		email TEXT UNIQUE,
		password_hash TEXT NOT NULL,
		avatar_url TEXT DEFAULT '',
		bio TEXT DEFAULT '',
		created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
	);

	CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
	CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

	CREATE TABLE IF NOT EXISTS oauth_clients (
		client_id TEXT PRIMARY KEY,
		client_secret TEXT NOT NULL,
		name TEXT NOT NULL,
		redirect_uris TEXT NOT NULL,
		is_public BOOLEAN DEFAULT 0,
		created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS auth_codes (
		code TEXT PRIMARY KEY,
		client_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		redirect_uri TEXT NOT NULL,
		code_challenge TEXT DEFAULT '',
		code_challenge_method TEXT DEFAULT '',
		expires_at TIMESTAMP NOT NULL,
		used BOOLEAN DEFAULT 0
	);

	CREATE TABLE IF NOT EXISTS refresh_tokens (
		token_hash TEXT PRIMARY KEY,
		user_id TEXT NOT NULL,
		client_id TEXT NOT NULL,
		expires_at TIMESTAMP NOT NULL,
		revoked INTEGER DEFAULT 0,
		created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
	);

	CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);

	CREATE TABLE IF NOT EXISTS sessions (
		id TEXT PRIMARY KEY,
		user_id TEXT NOT NULL,
		expires_at TIMESTAMP NOT NULL,
		created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS login_tokens (
		token TEXT PRIMARY KEY,
		user_id TEXT NOT NULL,
		token_type TEXT NOT NULL,
		expires_at TIMESTAMP NOT NULL,
		used BOOLEAN DEFAULT 0,
		created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
	);

	CREATE INDEX IF NOT EXISTS idx_login_tokens_user ON login_tokens(user_id);
	`

	if _, err := db.Exec(schema); err != nil {
		return nil, fmt.Errorf("failed to run migrations: %w", err)
	}

	if err := migrateUsersNullableEmail(db); err != nil {
		return nil, fmt.Errorf("failed to migrate users table for nullable email: %w", err)
	}

	if err := migrateRefreshTokensTable(db); err != nil {
		return nil, fmt.Errorf("failed to migrate refresh_tokens table: %w", err)
	}

	return &Database{db}, nil
}

// migrateUsersNullableEmail safely rebuilds the users table if the existing
// schema still enforces NOT NULL on users.email, preserving all rows.
func migrateUsersNullableEmail(db *sql.DB) error {
	rows, err := db.Query("PRAGMA table_info(users)")
	if err != nil {
		return fmt.Errorf("failed to inspect users table: %w", err)
	}

	needsMigration := false
	for rows.Next() {
		var cid int
		var name, colType string
		var notNull int
		var dfltValue sql.NullString
		var pk int
		if err := rows.Scan(&cid, &name, &colType, &notNull, &dfltValue, &pk); err != nil {
			rows.Close()
			return fmt.Errorf("failed to scan table_info(users): %w", err)
		}
		if name == "email" && notNull == 1 {
			needsMigration = true
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()

	if !needsMigration {
		return nil
	}

	ctx := context.Background()
	conn, err := db.Conn(ctx)
	if err != nil {
		return fmt.Errorf("failed to acquire db connection for migration: %w", err)
	}
	defer conn.Close()

	if _, err := conn.ExecContext(ctx, "PRAGMA foreign_keys=OFF"); err != nil {
		return fmt.Errorf("failed to disable foreign keys: %w", err)
	}
	defer func() {
		_, _ = conn.ExecContext(ctx, "PRAGMA foreign_keys=ON")
	}()

	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin migration transaction: %w", err)
	}
	defer func() {
		if tx != nil {
			_ = tx.Rollback()
		}
	}()

	stmts := []string{
		`CREATE TABLE users_new (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			display_name TEXT NOT NULL,
			email TEXT UNIQUE,
			password_hash TEXT NOT NULL,
			avatar_url TEXT DEFAULT '',
			bio TEXT DEFAULT '',
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		)`,
		`INSERT INTO users_new (id, username, display_name, email, password_hash, avatar_url, bio, created_at, updated_at)
		 SELECT id, username, display_name, NULLIF(email, ''), password_hash, avatar_url, bio, created_at, updated_at FROM users`,
		`DROP TABLE users`,
		`ALTER TABLE users_new RENAME TO users`,
		`CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)`,
		`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
	}

	for _, stmt := range stmts {
		if _, err := tx.ExecContext(ctx, stmt); err != nil {
			return fmt.Errorf("migration statement failed (%s): %w", stmt, err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit users migration: %w", err)
	}
	tx = nil

	if _, err := conn.ExecContext(ctx, "PRAGMA foreign_keys=ON"); err != nil {
		return fmt.Errorf("failed to re-enable foreign keys: %w", err)
	}

	return nil
}

// migrateRefreshTokensTable safely migrates a legacy refresh_tokens table
// (which stored raw `token` values without `token_hash` or `created_at`) to
// the hashed-token schema while preserving any existing tokens in hashed form.
func migrateRefreshTokensTable(db *sql.DB) error {
	rows, err := db.Query("PRAGMA table_info(refresh_tokens)")
	if err != nil {
		return fmt.Errorf("failed to inspect refresh_tokens table: %w", err)
	}

	hasTokenHash := false
	hasLegacyToken := false
	for rows.Next() {
		var cid int
		var name, colType string
		var notNull int
		var dfltValue sql.NullString
		var pk int
		if err := rows.Scan(&cid, &name, &colType, &notNull, &dfltValue, &pk); err != nil {
			rows.Close()
			return fmt.Errorf("failed to scan table_info(refresh_tokens): %w", err)
		}
		if name == "token_hash" {
			hasTokenHash = true
		}
		if name == "token" {
			hasLegacyToken = true
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()

	if hasTokenHash || !hasLegacyToken {
		_, err := db.Exec(`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id)`)
		return err
	}

	type legacyRow struct {
		token     string
		userID    string
		clientID  string
		expiresAt time.Time
		revoked   bool
	}

	var existing []legacyRow
	legacyRows, err := db.Query(`SELECT token, user_id, client_id, expires_at, revoked FROM refresh_tokens`)
	if err != nil {
		return fmt.Errorf("failed to read legacy refresh_tokens: %w", err)
	}
	for legacyRows.Next() {
		var r legacyRow
		if err := legacyRows.Scan(&r.token, &r.userID, &r.clientID, &r.expiresAt, &r.revoked); err != nil {
			legacyRows.Close()
			return fmt.Errorf("failed to scan legacy refresh_token: %w", err)
		}
		existing = append(existing, r)
	}
	if err := legacyRows.Err(); err != nil {
		legacyRows.Close()
		return err
	}
	legacyRows.Close()

	tx, err := db.Begin()
	if err != nil {
		return fmt.Errorf("failed to begin refresh_tokens migration tx: %w", err)
	}
	defer func() {
		if tx != nil {
			_ = tx.Rollback()
		}
	}()

	if _, err := tx.Exec(`
		CREATE TABLE refresh_tokens_new (
			token_hash TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			client_id TEXT NOT NULL,
			expires_at TIMESTAMP NOT NULL,
			revoked INTEGER DEFAULT 0,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		)
	`); err != nil {
		return fmt.Errorf("failed to create refresh_tokens_new: %w", err)
	}

	now := time.Now().UTC()
	for _, r := range existing {
		if r.token == "" {
			continue
		}
		revokedInt := 0
		if r.revoked {
			revokedInt = 1
		}
		if _, err := tx.Exec(
			`INSERT OR IGNORE INTO refresh_tokens_new (token_hash, user_id, client_id, expires_at, revoked, created_at)
			 VALUES (?, ?, ?, ?, ?, ?)`,
			hashRefreshToken(r.token), r.userID, r.clientID, r.expiresAt, revokedInt, now,
		); err != nil {
			return fmt.Errorf("failed to migrate refresh_token row: %w", err)
		}
	}

	if _, err := tx.Exec(`DROP TABLE refresh_tokens`); err != nil {
		return fmt.Errorf("failed to drop legacy refresh_tokens: %w", err)
	}
	if _, err := tx.Exec(`ALTER TABLE refresh_tokens_new RENAME TO refresh_tokens`); err != nil {
		return fmt.Errorf("failed to rename refresh_tokens_new: %w", err)
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id)`); err != nil {
		return fmt.Errorf("failed to create idx_refresh_tokens_user_id: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit refresh_tokens migration: %w", err)
	}
	tx = nil
	return nil
}

func (d *Database) CreateUser(username, displayName, email, password string) (*User, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	email = strings.TrimSpace(email)
	var emailParam sql.NullString
	if email != "" {
		emailParam = sql.NullString{String: email, Valid: true}
	}

	user := &User{
		ID:           uuid.New().String(),
		Username:     username,
		DisplayName:  displayName,
		Email:        email,
		PasswordHash: string(hash),
		CreatedAt:    time.Now().UTC(),
		UpdatedAt:    time.Now().UTC(),
	}

	query := `INSERT INTO users (id, username, display_name, email, password_hash, created_at, updated_at) 
	          VALUES (?, ?, ?, ?, ?, ?, ?)`
	_, err = d.Exec(query, user.ID, user.Username, user.DisplayName, emailParam, user.PasswordHash, user.CreatedAt, user.UpdatedAt)
	if err != nil {
		return nil, err
	}

	return user, nil
}

func (d *Database) Authenticate(login, password string) (*User, error) {
	login = strings.TrimSpace(login)
	if login == "" {
		return nil, fmt.Errorf("invalid credentials")
	}

	var user User
	var email sql.NullString
	query := `SELECT id, username, display_name, email, password_hash, avatar_url, bio, created_at, updated_at 
	          FROM users WHERE LOWER(username) = LOWER(?) OR (email IS NOT NULL AND email != '' AND LOWER(email) = LOWER(?))`
	err := d.QueryRow(query, login, login).Scan(
		&user.ID, &user.Username, &user.DisplayName, &email,
		&user.PasswordHash, &user.AvatarURL, &user.Bio,
		&user.CreatedAt, &user.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("invalid credentials")
	}
	user.Email = email.String

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return nil, fmt.Errorf("invalid credentials")
	}

	return &user, nil
}

func (d *Database) GetUserByID(id string) (*User, error) {
	var user User
	var email sql.NullString
	query := `SELECT id, username, display_name, email, avatar_url, bio, created_at, updated_at 
	          FROM users WHERE id = ?`
	err := d.QueryRow(query, id).Scan(
		&user.ID, &user.Username, &user.DisplayName, &email,
		&user.AvatarURL, &user.Bio,
		&user.CreatedAt, &user.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	user.Email = email.String
	return &user, nil
}

func (d *Database) UpdateUserProfile(id string, displayName, avatarURL, bio *string) (*User, error) {
	user, err := d.GetUserByID(id)
	if err != nil {
		return nil, err
	}

	if displayName != nil && *displayName != "" {
		user.DisplayName = *displayName
	}
	if avatarURL != nil {
		user.AvatarURL = *avatarURL
	}
	if bio != nil {
		user.Bio = *bio
	}
	user.UpdatedAt = time.Now().UTC()

	query := `UPDATE users SET display_name = ?, avatar_url = ?, bio = ?, updated_at = ? WHERE id = ?`
	_, err = d.Exec(query, user.DisplayName, user.AvatarURL, user.Bio, user.UpdatedAt, user.ID)
	if err != nil {
		return nil, err
	}

	return user, nil
}

func (d *Database) CreateClient(name, redirectURIs string, isPublic bool) (*OAuthClient, error) {
	clientID := "concord_" + uuid.New().String()[:12]
	clientSecret := ""
	if !isPublic {
		clientSecret = uuid.New().String() + uuid.New().String()
	}

	client := &OAuthClient{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		Name:         name,
		RedirectURIs: redirectURIs,
		IsPublic:     isPublic,
		CreatedAt:    time.Now().UTC(),
	}

	query := `INSERT INTO oauth_clients (client_id, client_secret, name, redirect_uris, is_public, created_at)
	          VALUES (?, ?, ?, ?, ?, ?)`
	_, err := d.Exec(query, client.ClientID, client.ClientSecret, client.Name, client.RedirectURIs, client.IsPublic, client.CreatedAt)
	if err != nil {
		return nil, err
	}
	return client, nil
}

func (d *Database) GetClient(clientID string) (*OAuthClient, error) {
	var client OAuthClient
	query := `SELECT client_id, client_secret, name, redirect_uris, is_public, created_at FROM oauth_clients WHERE client_id = ?`
	err := d.QueryRow(query, clientID).Scan(
		&client.ClientID, &client.ClientSecret, &client.Name, &client.RedirectURIs, &client.IsPublic, &client.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &client, nil
}

func (d *Database) SaveAuthCode(code, clientID, userID, redirectURI, codeChallenge, method string, duration time.Duration) error {
	expiresAt := time.Now().UTC().Add(duration)
	query := `INSERT INTO auth_codes (code, client_id, user_id, redirect_uri, code_challenge, code_challenge_method, expires_at)
	          VALUES (?, ?, ?, ?, ?, ?, ?)`
	_, err := d.Exec(query, code, clientID, userID, redirectURI, codeChallenge, method, expiresAt)
	return err
}

func (d *Database) ConsumeAuthCode(code, clientID string) (*AuthCode, error) {
	var ac AuthCode
	query := `SELECT code, client_id, user_id, redirect_uri, code_challenge, code_challenge_method, expires_at, used
	          FROM auth_codes WHERE code = ? AND client_id = ?`
	err := d.QueryRow(query, code, clientID).Scan(
		&ac.Code, &ac.ClientID, &ac.UserID, &ac.RedirectURI, &ac.CodeChallenge, &ac.CodeChallengeMethod, &ac.ExpiresAt, &ac.Used,
	)
	if err != nil {
		return nil, fmt.Errorf("invalid code")
	}

	if ac.Used {
		return nil, fmt.Errorf("code already used")
	}

	if time.Now().UTC().After(ac.ExpiresAt) {
		return nil, fmt.Errorf("code expired")
	}

	// Mark as used
	_, _ = d.Exec("UPDATE auth_codes SET used = 1 WHERE code = ?", code)
	return &ac, nil
}

func hashRefreshToken(rawToken string) string {
	sum := sha256.Sum256([]byte(rawToken))
	return hex.EncodeToString(sum[:])
}

func generateRefreshToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("failed to generate random refresh token: %w", err)
	}
	return "rt_" + base64.RawURLEncoding.EncodeToString(b), nil
}

func (d *Database) CreateRefreshToken(userID, clientID string, ttl time.Duration) (string, error) {
	rawToken, err := generateRefreshToken()
	if err != nil {
		return "", err
	}
	now := time.Now().UTC()
	expiresAt := now.Add(ttl)
	tokenHash := hashRefreshToken(rawToken)

	query := `INSERT INTO refresh_tokens (token_hash, user_id, client_id, expires_at, revoked, created_at)
	          VALUES (?, ?, ?, ?, 0, ?)`
	if _, err := d.Exec(query, tokenHash, userID, clientID, expiresAt, now); err != nil {
		return "", err
	}
	return rawToken, nil
}

func (d *Database) RotateRefreshToken(rawToken, clientID string, ttl time.Duration) (*User, string, error) {
	if rawToken == "" {
		return nil, "", fmt.Errorf("invalid refresh token")
	}

	tokenHash := hashRefreshToken(rawToken)

	tx, err := d.Begin()
	if err != nil {
		return nil, "", fmt.Errorf("failed to begin refresh rotation tx: %w", err)
	}
	defer func() {
		if tx != nil {
			_ = tx.Rollback()
		}
	}()

	var userID string
	var storedClientID string
	var expiresAt time.Time
	var revoked int
	err = tx.QueryRow(
		`SELECT user_id, client_id, expires_at, revoked FROM refresh_tokens WHERE token_hash = ?`,
		tokenHash,
	).Scan(&userID, &storedClientID, &expiresAt, &revoked)
	if err != nil {
		return nil, "", fmt.Errorf("invalid refresh token")
	}

	if storedClientID != clientID {
		return nil, "", fmt.Errorf("invalid refresh token")
	}

	if revoked != 0 {
		// Replay detected: revoke the entire refresh token family for this (user_id, client_id).
		_, _ = tx.Exec(`UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ? AND client_id = ?`, userID, clientID)
		if commitErr := tx.Commit(); commitErr == nil {
			tx = nil
		}
		return nil, "", fmt.Errorf("refresh token revoked")
	}

	now := time.Now().UTC()
	if now.After(expiresAt) {
		return nil, "", fmt.Errorf("refresh token expired")
	}

	res, err := tx.Exec(`UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ? AND revoked = 0`, tokenHash)
	if err != nil {
		return nil, "", fmt.Errorf("failed to revoke previous refresh token: %w", err)
	}
	affected, _ := res.RowsAffected()
	if affected == 0 {
		// Concurrent replay detected: revoke the entire family.
		_, _ = tx.Exec(`UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ? AND client_id = ?`, userID, clientID)
		if commitErr := tx.Commit(); commitErr == nil {
			tx = nil
		}
		return nil, "", fmt.Errorf("refresh token revoked")
	}

	var user User
	var email sql.NullString
	err = tx.QueryRow(
		`SELECT id, username, display_name, email, avatar_url, bio, created_at, updated_at FROM users WHERE id = ?`,
		userID,
	).Scan(
		&user.ID, &user.Username, &user.DisplayName, &email,
		&user.AvatarURL, &user.Bio, &user.CreatedAt, &user.UpdatedAt,
	)
	if err != nil {
		return nil, "", fmt.Errorf("user not found")
	}
	user.Email = email.String

	newRawToken, err := generateRefreshToken()
	if err != nil {
		return nil, "", err
	}
	newHash := hashRefreshToken(newRawToken)
	newExpiresAt := now.Add(ttl)

	if _, err := tx.Exec(
		`INSERT INTO refresh_tokens (token_hash, user_id, client_id, expires_at, revoked, created_at)
		 VALUES (?, ?, ?, ?, 0, ?)`,
		newHash, userID, clientID, newExpiresAt, now,
	); err != nil {
		return nil, "", fmt.Errorf("failed to issue rotated refresh token: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, "", fmt.Errorf("failed to commit refresh rotation: %w", err)
	}
	tx = nil

	return &user, newRawToken, nil
}

func (d *Database) RevokeRefreshToken(rawToken string) error {
	if rawToken == "" {
		return nil
	}
	_, err := d.Exec(`UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?`, hashRefreshToken(rawToken))
	return err
}

func (d *Database) CreateSession(userID string, duration time.Duration) (string, error) {
	sessionID := "sess_" + uuid.New().String()
	expiresAt := time.Now().UTC().Add(duration)
	query := `INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)`
	_, err := d.Exec(query, sessionID, userID, expiresAt)
	if err != nil {
		return "", err
	}
	return sessionID, nil
}

func (d *Database) RefreshOrCreateSession(existingSessionID, userID string, duration time.Duration) (string, error) {
	if existingSessionID != "" {
		var existingUserID string
		var expiresAt time.Time
		err := d.QueryRow(`SELECT user_id, expires_at FROM sessions WHERE id = ?`, existingSessionID).Scan(&existingUserID, &expiresAt)
		if err == nil {
			if existingUserID == userID && time.Now().UTC().Before(expiresAt) {
				newExpiry := time.Now().UTC().Add(duration)
				_, _ = d.Exec(`UPDATE sessions SET expires_at = ? WHERE id = ?`, newExpiry, existingSessionID)
				return existingSessionID, nil
			}
			_, _ = d.Exec(`DELETE FROM sessions WHERE id = ?`, existingSessionID)
		}
	}
	return d.CreateSession(userID, duration)
}

func (d *Database) GetSessionUser(sessionID string) (*User, error) {
	var userID string
	var expiresAt time.Time
	query := `SELECT user_id, expires_at FROM sessions WHERE id = ?`
	err := d.QueryRow(query, sessionID).Scan(&userID, &expiresAt)
	if err != nil {
		return nil, fmt.Errorf("session not found")
	}

	if time.Now().UTC().After(expiresAt) {
		_, _ = d.Exec("DELETE FROM sessions WHERE id = ?", sessionID)
		return nil, fmt.Errorf("session expired")
	}

	return d.GetUserByID(userID)
}

func (d *Database) DeleteSession(sessionID string) error {
	_, err := d.Exec("DELETE FROM sessions WHERE id = ?", sessionID)
	return err
}

func (d *Database) DeleteSessionsByUserID(userID string) error {
	_, err := d.Exec("DELETE FROM sessions WHERE user_id = ?", userID)
	return err
}

func (d *Database) GetActiveSessionsCount(userID string) int {
	var count int
	_ = d.QueryRow("SELECT COUNT(*) FROM sessions WHERE user_id = ? AND expires_at > CURRENT_TIMESTAMP", userID).Scan(&count)
	return count
}

func (d *Database) GetUserByEmailOrUsername(identifier string) (*User, error) {
	identifier = strings.TrimSpace(identifier)
	if identifier == "" {
		return nil, fmt.Errorf("user not found")
	}

	var user User
	var email sql.NullString
	query := `SELECT id, username, display_name, email, password_hash, avatar_url, bio, created_at, updated_at 
	          FROM users WHERE LOWER(username) = LOWER(?) OR (email IS NOT NULL AND email != '' AND LOWER(email) = LOWER(?))`
	err := d.QueryRow(query, identifier, identifier).Scan(
		&user.ID, &user.Username, &user.DisplayName, &email,
		&user.PasswordHash, &user.AvatarURL, &user.Bio,
		&user.CreatedAt, &user.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("user not found")
	}
	user.Email = email.String
	return &user, nil
}

func (d *Database) CreateToken(userID, tokenType string, duration time.Duration) (string, error) {
	token := "tok_" + uuid.New().String()
	expiresAt := time.Now().UTC().Add(duration)
	query := `INSERT INTO login_tokens (token, user_id, token_type, expires_at) VALUES (?, ?, ?, ?)`
	_, err := d.Exec(query, token, userID, tokenType, expiresAt)
	if err != nil {
		return "", err
	}
	return token, nil
}

func (d *Database) ValidateToken(token, tokenType string) (*User, error) {
	var userID string
	var expiresAt time.Time
	var used bool
	query := `SELECT user_id, expires_at, used FROM login_tokens WHERE token = ? AND token_type = ?`
	err := d.QueryRow(query, token, tokenType).Scan(&userID, &expiresAt, &used)
	if err != nil {
		return nil, fmt.Errorf("invalid or expired link")
	}
	if used {
		return nil, fmt.Errorf("link has already been used")
	}
	if time.Now().UTC().After(expiresAt) {
		return nil, fmt.Errorf("link has expired")
	}
	return d.GetUserByID(userID)
}

func (d *Database) ConsumeToken(token, tokenType string) (*User, error) {
	user, err := d.ValidateToken(token, tokenType)
	if err != nil {
		return nil, err
	}
	_, _ = d.Exec("UPDATE login_tokens SET used = 1 WHERE token = ?", token)
	return user, nil
}

func (d *Database) UpdatePassword(userID, newPassword string) error {
	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	_, err = d.Exec("UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", string(hash), userID)
	return err
}

func (d *Database) ChangePassword(userID, oldPassword, newPassword string) error {
	var hash string
	err := d.QueryRow("SELECT password_hash FROM users WHERE id = ?", userID).Scan(&hash)
	if err != nil {
		return fmt.Errorf("user not found")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(oldPassword)); err != nil {
		return fmt.Errorf("current password is incorrect")
	}

	return d.UpdatePassword(userID, newPassword)
}

