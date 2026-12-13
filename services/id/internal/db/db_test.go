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
