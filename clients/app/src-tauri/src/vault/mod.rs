pub mod crypto;
pub mod db;
pub mod media;

use std::path::PathBuf;

use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use tauri::{AppHandle, Manager, State};

use crypto::{
    AddMembersResponse, DecryptMessageResponse, E2eeStatusResponse, EncryptMessageResponse,
    IdentityResponse, SpaceGroupResponse, VaultState,
};
use db::SearchResult;
use media::{DecryptedMedia, PreparedMedia};

fn resolve_vault_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("failed to resolve app data directory: {e}"))?;
    Ok(base.join("vault"))
}

#[tauri::command]
pub fn e2ee_status(state: State<'_, VaultState>) -> Result<E2eeStatusResponse, String> {
    crypto::get_status(&state)
}

#[tauri::command]
pub fn e2ee_init_identity(
    app: AppHandle,
    state: State<'_, VaultState>,
    user_id: String,
    passphrase: String,
) -> Result<IdentityResponse, String> {
    let vault_dir = resolve_vault_dir(&app)?;
    crypto::init_identity(&vault_dir, &state, &user_id, &passphrase)
}

#[tauri::command]
pub fn e2ee_generate_key_packages(
    state: State<'_, VaultState>,
    count: usize,
) -> Result<Vec<String>, String> {
    crypto::generate_key_packages(&state, count)
}

#[tauri::command]
pub fn e2ee_create_space_group(
    state: State<'_, VaultState>,
    space_id: String,
) -> Result<SpaceGroupResponse, String> {
    crypto::create_space_group(&state, &space_id)
}

#[tauri::command]
pub fn e2ee_add_members_to_space(
    state: State<'_, VaultState>,
    space_id: String,
    key_packages_b64: Vec<String>,
) -> Result<AddMembersResponse, String> {
    crypto::add_members_to_space(&state, &space_id, &key_packages_b64)
}

#[tauri::command]
pub fn e2ee_join_space_from_welcome(
    state: State<'_, VaultState>,
    space_id: String,
    welcome_b64: String,
) -> Result<SpaceGroupResponse, String> {
    crypto::join_space_from_welcome(&state, &space_id, &welcome_b64)
}

#[tauri::command]
pub fn e2ee_encrypt_message(
    state: State<'_, VaultState>,
    space_id: String,
    plaintext: String,
) -> Result<EncryptMessageResponse, String> {
    crypto::encrypt_message(&state, &space_id, &plaintext)
}

#[tauri::command]
pub fn e2ee_decrypt_message(
    state: State<'_, VaultState>,
    space_id: String,
    ciphertext_b64: String,
    msg_id_opt: Option<String>,
) -> Result<DecryptMessageResponse, String> {
    crypto::decrypt_message(&state, &space_id, &ciphertext_b64, msg_id_opt.as_deref())
}

#[tauri::command]
pub fn e2ee_export_safety_code(
    state: State<'_, VaultState>,
    space_id: String,
) -> Result<String, String> {
    crypto::export_safety_code(&state, &space_id)
}

#[tauri::command]
pub fn e2ee_search_messages(
    state: State<'_, VaultState>,
    space_id: String,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<SearchResult>, String> {
    crypto::search_messages(&state, &space_id, &query, limit.unwrap_or(50))
}

#[tauri::command]
pub fn e2ee_prepare_media(raw_b64: String, mime: String) -> Result<PreparedMedia, String> {
    let raw = B64
        .decode(raw_b64.trim())
        .map_err(|e| format!("invalid raw_b64: {e}"))?;
    media::sanitize_and_encrypt_media(&raw, &mime)
}

#[tauri::command]
pub fn e2ee_decrypt_media(
    ciphertext_b64: String,
    key_b64: String,
    nonce_b64: String,
    sha256_b64: String,
    mime: String,
) -> Result<DecryptedMedia, String> {
    media::decrypt_and_sanitize_media(&ciphertext_b64, &key_b64, &nonce_b64, &sha256_b64, &mime)
}

#[tauri::command]
pub fn e2ee_wipe_vault(app: AppHandle, state: State<'_, VaultState>) -> Result<(), String> {
    let vault_dir = resolve_vault_dir(&app)?;
    crypto::wipe_vault(&vault_dir, &state)
}
