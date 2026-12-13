package db

import (
	"database/sql"
	"path/filepath"
	"testing"
	"time"
)

func TestInitDBMigratesLegacyNotNullEmail(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "legacy.db")

	// Create a legacy database with `email TEXT UNIQUE NOT NULL` and an existing user.
	rawDB, err := sql.Open("sqlite3", dbPath)
	if err != nil {
		t.Fatalf("failed to open raw sqlite db: %v", err)
	}
	legacySchema := `
	CREATE TABLE users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		display_name TEXT NOT NULL,
		email TEXT UNIQUE NOT NULL,
		password_hash TEXT NOT NULL,
		avatar_url TEXT DEFAULT '',
		bio TEXT DEFAULT '',
		created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
	);
	CREATE INDEX idx_users_username ON users(username);
	CREATE INDEX idx_users_email ON users(email);
	`
	if _, err := rawDB.Exec(legacySchema); err != nil {
		t.Fatalf("failed to create legacy schema: %v", err)
	}

	createdAt := time.Date(2025, 1, 15, 10, 30, 0, 0, time.UTC)
	updatedAt := time.Date(2025, 2, 20, 12, 0, 0, 0, time.UTC)
	_, err = rawDB.Exec(
		`INSERT INTO users (id, username, display_name, email, password_hash, avatar_url, bio, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"user-1", "alice", "Alice", "alice@example.com", "fakehash", "https://example.com/a.png", "hello bio", createdAt, updatedAt,
	)
	if err != nil {
		t.Fatalf("failed to insert legacy user: %v", err)
	}
	_ = rawDB.Close()

	// Run InitDB — should safely migrate users table to nullable email.
	database, err := InitDB(dbPath)
	if err != nil {
		t.Fatalf("InitDB failed on legacy db: %v", err)
	}
	defer database.Close()

	// Verify existing row was preserved completely.
	existing, err := database.GetUserByID("user-1")
	if err != nil {
		t.Fatalf("failed to fetch migrated user: %v", err)
	}
	if existing.Username != "alice" || existing.DisplayName != "Alice" || existing.Email != "alice@example.com" ||
		existing.AvatarURL != "https://example.com/a.png" || existing.Bio != "hello bio" {
		t.Fatalf("migrated user data mismatch: %+v", existing)
	}

	// Verify multiple users without email can now be created without violating UNIQUE.
	u2, err := database.CreateUser("bob", "Bob", "", "password123")
	if err != nil {
		t.Fatalf("failed to create first email-less user: %v", err)
	}
	if u2.Email != "" {
		t.Fatalf("expected empty email, got %q", u2.Email)
	}

	u3, err := database.CreateUser("carol", "Carol", "   ", "password456")
	if err != nil {
		t.Fatalf("failed to create second email-less user: %v", err)
	}
	if u3.Email != "" {
		t.Fatalf("expected empty email, got %q", u3.Email)
	}

	// Verify idempotency: reopening with InitDB should succeed cleanly.
	database.Close()
	database2, err := InitDB(dbPath)
	if err != nil {
		t.Fatalf("second InitDB failed: %v", err)
	}
	defer database2.Close()

	if _, err := database2.GetUserByID(u2.ID); err != nil {
		t.Fatalf("expected bob to still exist after second InitDB: %v", err)
	}
}

func TestOptionalEmailAuthAndProfile(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "fresh.db")
	database, err := InitDB(dbPath)
	if err != nil {
		t.Fatalf("InitDB failed: %v", err)
	}
	defer database.Close()

	// Create two email-less users and one user with email.
	u1, err := database.CreateUser("noemail1", "No Email 1", "", "secret123")
	if err != nil {
		t.Fatalf("CreateUser noemail1 failed: %v", err)
	}
	_, err = database.CreateUser("noemail2", "No Email 2", "", "secret456")
	if err != nil {
		t.Fatalf("CreateUser noemail2 failed: %v", err)
	}
	_, err = database.CreateUser("withemail", "With Email", "user@example.com", "secret789")
	if err != nil {
		t.Fatalf("CreateUser withemail failed: %v", err)
	}

	// Duplicate non-empty email should still fail.
	if _, err := database.CreateUser("dupemail", "Dup", "user@example.com", "secret000"); err == nil {
		t.Fatalf("expected duplicate email error, got nil")
	}

	// Authenticate by username for email-less user.
	authed, err := database.Authenticate("noemail1", "secret123")
	if err != nil || authed.ID != u1.ID || authed.Email != "" {
		t.Fatalf("Authenticate by username failed: user=%+v err=%v", authed, err)
	}

	// Authenticate by email (case-insensitive).
	authedEmail, err := database.Authenticate("USER@EXAMPLE.COM", "secret789")
	if err != nil || authedEmail.Username != "withemail" {
		t.Fatalf("Authenticate by email failed: user=%+v err=%v", authedEmail, err)
	}

	// Empty login must never match NULL-email users.
	if _, err := database.Authenticate("", "secret123"); err == nil {
		t.Fatalf("expected empty login to fail")
	}
	if _, err := database.GetUserByEmailOrUsername(""); err == nil {
		t.Fatalf("expected empty identifier lookup to fail")
	}

	// Update profile on email-less user.
	newBio := "privacy first"
	updated, err := database.UpdateUserProfile(u1.ID, nil, nil, &newBio)
	if err != nil || updated.Bio != newBio || updated.Email != "" {
		t.Fatalf("UpdateUserProfile failed: user=%+v err=%v", updated, err)
	}
}

func TestRefreshTokenLifecycleAndReplayProtection(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "refresh.db")
	database, err := InitDB(dbPath)
	if err != nil {
		t.Fatalf("InitDB failed: %v", err)
	}
	defer database.Close()

	user, err := database.CreateUser("alice", "Alice", "alice@example.com", "password123")
	if err != nil {
		t.Fatalf("CreateUser failed: %v", err)
	}

	const clientA = "concord_app"
	const clientB = "concord_other"

	// 1. Issue initial refresh tokens for clientA and clientB.
	token1, err := database.CreateRefreshToken(user.ID, clientA, 30*24*time.Hour)
	if err != nil {
		t.Fatalf("CreateRefreshToken failed: %v", err)
	}
	if token1 == "" {
		t.Fatalf("expected non-empty refresh token")
	}

	otherClientToken, err := database.CreateRefreshToken(user.ID, clientB, 30*24*time.Hour)
	if err != nil {
		t.Fatalf("CreateRefreshToken (clientB) failed: %v", err)
	}

	// Ensure raw token is NEVER stored in SQLite — only its SHA-256 hash.
	var rawMatchCount int
	if err := database.QueryRow(`SELECT COUNT(*) FROM refresh_tokens WHERE token_hash = ?`, token1).Scan(&rawMatchCount); err != nil {
		t.Fatalf("query refresh_tokens failed: %v", err)
	}
	if rawMatchCount != 0 {
		t.Fatalf("raw refresh token must not be stored in SQLite")
	}

	// 2. Client mismatch must be rejected without revoking the token.
	if _, _, err := database.RotateRefreshToken(token1, clientB, 30*24*time.Hour); err == nil {
		t.Fatalf("expected error on client_id mismatch")
	}

	// 3. Rotate token1 -> token2.
	rotatedUser, token2, err := database.RotateRefreshToken(token1, clientA, 30*24*time.Hour)
	if err != nil {
		t.Fatalf("RotateRefreshToken failed: %v", err)
	}
	if rotatedUser.ID != user.ID {
		t.Fatalf("expected user %s, got %s", user.ID, rotatedUser.ID)
	}
	if token2 == "" || token2 == token1 {
		t.Fatalf("expected fresh distinct rotated token, got %q", token2)
	}

	// 4. Replay old token1 -> must be rejected AND revoke the entire (user, clientA) family (including token2).
	if _, _, err := database.RotateRefreshToken(token1, clientA, 30*24*time.Hour); err == nil {
		t.Fatalf("expected replayed token1 to be rejected")
	}
	if _, _, err := database.RotateRefreshToken(token2, clientA, 30*24*time.Hour); err == nil {
		t.Fatalf("expected token2 to be revoked after token1 replay")
	}

	// Other client's token family for the same user should remain valid.
	otherUser, otherRotated, err := database.RotateRefreshToken(otherClientToken, clientB, 30*24*time.Hour)
	if err != nil || otherUser.ID != user.ID || otherRotated == "" {
		t.Fatalf("expected other client token to remain valid: user=%+v tok=%q err=%v", otherUser, otherRotated, err)
	}

	// 5. Explicit revocation via RevokeRefreshToken.
	if err := database.RevokeRefreshToken(otherRotated); err != nil {
		t.Fatalf("RevokeRefreshToken failed: %v", err)
	}
	if _, _, err := database.RotateRefreshToken(otherRotated, clientB, 30*24*time.Hour); err == nil {
		t.Fatalf("expected explicitly revoked token to be rejected")
	}

	// 6. Expired refresh token must be rejected.
	expiredToken, err := database.CreateRefreshToken(user.ID, clientA, -1*time.Minute)
	if err != nil {
		t.Fatalf("CreateRefreshToken (expired) failed: %v", err)
	}
	if _, _, err := database.RotateRefreshToken(expiredToken, clientA, 30*24*time.Hour); err == nil {
		t.Fatalf("expected expired refresh token to be rejected")
	}
}

func TestInitDBMigratesLegacyRefreshTokensTable(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "legacy_rt.db")

	rawDB, err := sql.Open("sqlite3", dbPath)
	if err != nil {
		t.Fatalf("failed to open raw sqlite db: %v", err)
	}
	legacySchema := `
	CREATE TABLE users (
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
	CREATE TABLE refresh_tokens (
		token TEXT PRIMARY KEY,
		client_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		expires_at TIMESTAMP NOT NULL,
		revoked BOOLEAN DEFAULT 0
	);
	`
	if _, err := rawDB.Exec(legacySchema); err != nil {
		t.Fatalf("failed to create legacy schema: %v", err)
	}
	_, err = rawDB.Exec(
		`INSERT INTO users (id, username, display_name, email, password_hash) VALUES (?, ?, ?, ?, ?)`,
		"user-1", "bob", "Bob", "bob@example.com", "fakehash",
	)
	if err != nil {
		t.Fatalf("failed to insert legacy user: %v", err)
	}
	_, err = rawDB.Exec(
		`INSERT INTO refresh_tokens (token, client_id, user_id, expires_at, revoked) VALUES (?, ?, ?, ?, 0)`,
		"rt_legacy_raw_token", "concord_app", "user-1", time.Now().UTC().Add(24*time.Hour),
	)
	if err != nil {
		t.Fatalf("failed to insert legacy refresh token: %v", err)
	}
	_ = rawDB.Close()

	database, err := InitDB(dbPath)
	if err != nil {
		t.Fatalf("InitDB failed on legacy refresh_tokens db: %v", err)
	}
	defer database.Close()

	// Legacy token should now be hashed and rotatable!
	u, nextTok, err := database.RotateRefreshToken("rt_legacy_raw_token", "concord_app", 30*24*time.Hour)
	if err != nil || u.ID != "user-1" || nextTok == "" {
		t.Fatalf("expected migrated legacy token to rotate cleanly: user=%+v next=%q err=%v", u, nextTok, err)
	}
}
