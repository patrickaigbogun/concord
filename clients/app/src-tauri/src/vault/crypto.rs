use std::collections::HashMap;
use std::path::Path;
use std::sync::{Mutex, RwLock};
use std::time::{SystemTime, UNIX_EPOCH};

use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use openmls::prelude::*;
use openmls_basic_credential::SignatureKeyPair;
use openmls_libcrux_crypto::CryptoProvider as LibcruxCryptoProvider;
use openmls_memory_storage::MemoryStorage;
use openmls_traits::OpenMlsProvider;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tls_codec::{Deserialize as TlsDeserialize, Serialize as TlsSerialize};
use zeroize::Zeroizing;

use super::db::{remove_vault_files, SearchResult, VaultDb};

/// Hybrid Post-Quantum MLS ciphersuite (draft-ietf-mls-pq-ciphersuites):
/// ML-KEM-768 + X25519 (XWing) KEM | AES-256-GCM | SHA-384 | Ed25519.
pub const CONCORD_CIPHERSUITE: Ciphersuite =
    Ciphersuite::MLS_128_MLKEM768X25519_AES256GCM_SHA384_Ed25519;

const KV_IDENTITY_KEY: &str = "mls_identity_v1";
const KV_MLS_STORAGE_KEY: &str = "mls_storage_snapshot_v1";

/// Custom OpenMLS provider pairing `openmls_libcrux_crypto::CryptoProvider` (ML-KEM-768 + X25519)
/// with `MemoryStorage` whose contents are atomically persisted into the SQLCipher `kv_store`.
pub struct ConcordMlsProvider {
    crypto: LibcruxCryptoProvider,
    storage: MemoryStorage,
}

impl ConcordMlsProvider {
    pub fn new(storage: MemoryStorage) -> Result<Self, String> {
        let crypto = LibcruxCryptoProvider::new()
            .map_err(|e| format!("failed to initialize libcrux crypto provider: {e:?}"))?;
        Ok(Self { crypto, storage })
    }

    /// Serializes the in-memory OpenMLS storage map into a compact binary blob for SQLCipher persistence.
    pub fn snapshot_storage(&self) -> Result<Vec<u8>, String> {
        let guard = self
            .storage
            .values
            .read()
            .map_err(|_| "MLS storage lock poisoned".to_string())?;
        let mut out = Vec::with_capacity(1024);
        out.extend_from_slice(&(guard.len() as u64).to_be_bytes());
        for (k, v) in guard.iter() {
            out.extend_from_slice(&(k.len() as u64).to_be_bytes());
            out.extend_from_slice(&(v.len() as u64).to_be_bytes());
            out.extend_from_slice(k);
            out.extend_from_slice(v);
        }
        Ok(out)
    }

    /// Restores a `MemoryStorage` instance from a previously snapshotted binary blob.
    pub fn restore_storage(blob: &[u8]) -> Result<MemoryStorage, String> {
        let mut offset = 0usize;
        let read_u64 = |buf: &[u8], off: &mut usize| -> Result<u64, String> {
            if off.saturating_add(8) > buf.len() {
                return Err("corrupt MLS storage snapshot (unexpected EOF)".to_string());
            }
            let mut b = [0u8; 8];
            b.copy_from_slice(&buf[*off..*off + 8]);
            *off += 8;
            Ok(u64::from_be_bytes(b))
        };

        let count = read_u64(blob, &mut offset)? as usize;
        let mut map = HashMap::with_capacity(count);
        for _ in 0..count {
            let k_len = read_u64(blob, &mut offset)? as usize;
            let v_len = read_u64(blob, &mut offset)? as usize;
            if offset.saturating_add(k_len).saturating_add(v_len) > blob.len() {
                return Err("corrupt MLS storage snapshot (entry out of bounds)".to_string());
            }
            let k = blob[offset..offset + k_len].to_vec();
            offset += k_len;
            let v = blob[offset..offset + v_len].to_vec();
            offset += v_len;
            map.insert(k, v);
        }
        Ok(MemoryStorage {
            values: RwLock::new(map),
        })
    }
}

impl OpenMlsProvider for ConcordMlsProvider {
    type CryptoProvider = LibcruxCryptoProvider;
    type RandProvider = LibcruxCryptoProvider;
    type StorageProvider = MemoryStorage;

    fn storage(&self) -> &Self::StorageProvider {
        &self.storage
    }

    fn crypto(&self) -> &Self::CryptoProvider {
        &self.crypto
    }

    fn rand(&self) -> &Self::RandProvider {
        &self.crypto
    }
}

#[derive(Serialize, Deserialize)]
struct PersistedIdentity {
    user_id: String,
    public_key: Vec<u8>,
}

pub struct UnlockedVault {
    pub user_id: String,
    pub fingerprint: String,
    pub db: VaultDb,
    pub provider: ConcordMlsProvider,
    pub credential_with_key: CredentialWithKey,
    pub signer: SignatureKeyPair,
}

impl UnlockedVault {
    pub fn persist_mls_storage(&self) -> Result<(), String> {
        let blob = Zeroizing::new(self.provider.snapshot_storage()?);
        self.db.kv_set(KV_MLS_STORAGE_KEY, &blob)
    }

    fn load_group(&self, space_id: &str) -> Result<MlsGroup, String> {
        let group_id = GroupId::from_slice(space_id.as_bytes());
        MlsGroup::load(self.provider.storage(), &group_id)
            .map_err(|e| format!("failed to load MLS group '{space_id}': {e:?}"))?
            .ok_or_else(|| format!("MLS group not found for space '{space_id}'"))
    }

    fn export_sas(&self, group: &MlsGroup, space_id: &str) -> Result<String, String> {
        let secret = group
            .export_secret(
                self.provider.crypto(),
                "concord-sas-v1",
                space_id.as_bytes(),
                32,
            )
            .map_err(|e| format!("failed to export MLS safety code: {e:?}"))?;
        Ok(format_safety_code(secret.as_slice()))
    }
}

/// Thread-safe Tauri managed state holding the optional unlocked E2EE vault.
#[derive(Default)]
pub struct VaultState {
    pub inner: Mutex<Option<UnlockedVault>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct E2eeStatusResponse {
    pub unlocked: bool,
    pub user_id: Option<String>,
    pub ciphersuite: String,
    pub fingerprint: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IdentityResponse {
    pub user_id: String,
    pub ciphersuite: String,
    pub fingerprint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpaceGroupResponse {
    pub space_id: String,
    pub epoch: u64,
    pub safety_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddMembersResponse {
    pub commit_b64: String,
    pub welcome_b64: String,
    pub epoch: u64,
    pub safety_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EncryptMessageResponse {
    pub ciphertext_b64: String,
    pub epoch: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecryptMessageResponse {
    pub kind: String,
    pub plaintext: Option<String>,
    pub sender_id: Option<String>,
    pub epoch: u64,
    pub safety_code: Option<String>,
}

pub fn ciphersuite_name() -> String {
    format!("{CONCORD_CIPHERSUITE:?}")
}

pub fn get_status(state: &VaultState) -> Result<E2eeStatusResponse, String> {
    let guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    match guard.as_ref() {
        Some(v) => Ok(E2eeStatusResponse {
            unlocked: true,
            user_id: Some(v.user_id.clone()),
            ciphersuite: ciphersuite_name(),
            fingerprint: Some(v.fingerprint.clone()),
        }),
        None => Ok(E2eeStatusResponse {
            unlocked: false,
            user_id: None,
            ciphersuite: ciphersuite_name(),
            fingerprint: None,
        }),
    }
}

pub fn init_identity(
    vault_dir: &Path,
    state: &VaultState,
    user_id: &str,
    passphrase: &str,
) -> Result<IdentityResponse, String> {
    if user_id.trim().is_empty() {
        return Err("user_id cannot be empty".to_string());
    }
    if passphrase.is_empty() {
        return Err("passphrase cannot be empty".to_string());
    }

    let db = VaultDb::open(vault_dir, passphrase)?;

    let storage = match db.kv_get(KV_MLS_STORAGE_KEY)? {
        Some(blob) => ConcordMlsProvider::restore_storage(&blob)?,
        None => MemoryStorage::default(),
    };
    let provider = ConcordMlsProvider::new(storage)?;

    let (stored_user_id, signer) = match db.kv_get(KV_IDENTITY_KEY)? {
        Some(raw) => {
            let raw = Zeroizing::new(raw);
            let persisted: PersistedIdentity = serde_json::from_slice(&raw)
                .map_err(|e| format!("failed to decode persisted MLS identity: {e}"))?;
            let kp = SignatureKeyPair::read(
                provider.storage(),
                &persisted.public_key,
                CONCORD_CIPHERSUITE.signature_algorithm(),
            )
            .ok_or_else(|| "persisted MLS signature keypair missing from storage".to_string())?;
            (persisted.user_id, kp)
        }
        None => {
            let kp = SignatureKeyPair::generate(
                provider.crypto(),
                CONCORD_CIPHERSUITE.signature_algorithm(),
            )
            .map_err(|e| format!("failed to generate MLS signature keypair: {e:?}"))?;
            kp.store(provider.storage())
                .map_err(|e| format!("failed to store MLS signature keypair: {e:?}"))?;

            let persisted = PersistedIdentity {
                user_id: user_id.to_string(),
                public_key: kp.to_public_vec(),
            };
            let encoded = Zeroizing::new(
                serde_json::to_vec(&persisted)
                    .map_err(|e| format!("failed to serialize MLS identity: {e}"))?,
            );
            db.kv_set(KV_IDENTITY_KEY, &encoded)?;
            (user_id.to_string(), kp)
        }
    };

    let credential = BasicCredential::new(stored_user_id.as_bytes().to_vec());
    let credential_with_key = CredentialWithKey {
        credential: credential.into(),
        signature_key: signer.to_public_vec().into(),
    };
    let fingerprint = format_fingerprint(signer.public());

    let unlocked = UnlockedVault {
        user_id: stored_user_id.clone(),
        fingerprint: fingerprint.clone(),
        db,
        provider,
        credential_with_key,
        signer,
    };
    unlocked.persist_mls_storage()?;

    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    *guard = Some(unlocked);

    Ok(IdentityResponse {
        user_id: stored_user_id,
        ciphersuite: ciphersuite_name(),
        fingerprint,
    })
}

pub fn generate_key_packages(state: &VaultState, count: usize) -> Result<Vec<String>, String> {
    let count = count.clamp(1, 100);
    let guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    let vault = guard
        .as_ref()
        .ok_or_else(|| "E2EE vault is locked; call e2ee_init_identity first".to_string())?;

    let mut out = Vec::with_capacity(count);
    for _ in 0..count {
        let bundle = KeyPackage::builder()
            .build(
                CONCORD_CIPHERSUITE,
                &vault.provider,
                &vault.signer,
                vault.credential_with_key.clone(),
            )
            .map_err(|e| format!("failed to build MLS KeyPackage: {e:?}"))?;

        let serialized = bundle
            .key_package()
            .tls_serialize_detached()
            .map_err(|e| format!("failed to TLS-serialize KeyPackage: {e:?}"))?;
        out.push(B64.encode(serialized));
    }

    vault.persist_mls_storage()?;
    Ok(out)
}

pub fn create_space_group(state: &VaultState, space_id: &str) -> Result<SpaceGroupResponse, String> {
    if space_id.trim().is_empty() {
        return Err("space_id cannot be empty".to_string());
    }

    let guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    let vault = guard
        .as_ref()
        .ok_or_else(|| "E2EE vault is locked; call e2ee_init_identity first".to_string())?;

    // Strictly enforce PURE_CIPHERTEXT (PrivateMessage only — NEVER PublicMessage).
    let config = MlsGroupCreateConfig::builder()
        .ciphersuite(CONCORD_CIPHERSUITE)
        .wire_format_policy(PURE_CIPHERTEXT_WIRE_FORMAT_POLICY)
        .use_ratchet_tree_extension(true)
        .build();

    let group_id = GroupId::from_slice(space_id.as_bytes());
    let group = MlsGroup::new_with_group_id(
        &vault.provider,
        &vault.signer,
        &config,
        group_id,
        vault.credential_with_key.clone(),
    )
    .map_err(|e| format!("failed to create MLS group for space '{space_id}': {e:?}"))?;

    let epoch = group.epoch().as_u64();
    let safety_code = vault.export_sas(&group, space_id)?;
    vault.persist_mls_storage()?;

    Ok(SpaceGroupResponse {
        space_id: space_id.to_string(),
        epoch,
        safety_code,
    })
}

pub fn add_members_to_space(
    state: &VaultState,
    space_id: &str,
    key_packages_b64: &[String],
) -> Result<AddMembersResponse, String> {
    if key_packages_b64.is_empty() {
        return Err("key_packages_b64 cannot be empty".to_string());
    }

    let guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    let vault = guard
        .as_ref()
        .ok_or_else(|| "E2EE vault is locked; call e2ee_init_identity first".to_string())?;

    let mut group = vault.load_group(space_id)?;

    let mut validated_kps = Vec::with_capacity(key_packages_b64.len());
    for kp_b64 in key_packages_b64 {
        let bytes = B64
            .decode(kp_b64.trim())
            .map_err(|e| format!("invalid KeyPackage base64: {e}"))?;
        let kp_in = KeyPackageIn::tls_deserialize_exact(bytes)
            .map_err(|e| format!("failed to TLS-deserialize KeyPackage: {e:?}"))?;
        let kp = kp_in
            .validate(vault.provider.crypto(), ProtocolVersion::Mls10)
            .map_err(|e| format!("KeyPackage validation failed: {e:?}"))?;
        validated_kps.push(kp);
    }

    let (commit_msg, welcome_msg, _group_info) = group
        .add_members(&vault.provider, &vault.signer, &validated_kps)
        .map_err(|e| format!("MLS add_members failed: {e:?}"))?;

    group
        .merge_pending_commit(&vault.provider)
        .map_err(|e| format!("MLS merge_pending_commit failed: {e:?}"))?;

    let commit_bytes = commit_msg
        .tls_serialize_detached()
        .map_err(|e| format!("failed to serialize MLS Commit: {e:?}"))?;
    let welcome_bytes = welcome_msg
        .tls_serialize_detached()
        .map_err(|e| format!("failed to serialize MLS Welcome: {e:?}"))?;

    let epoch = group.epoch().as_u64();
    let safety_code = vault.export_sas(&group, space_id)?;
    vault.persist_mls_storage()?;

    Ok(AddMembersResponse {
        commit_b64: B64.encode(commit_bytes),
        welcome_b64: B64.encode(welcome_bytes),
        epoch,
        safety_code,
    })
}

pub fn join_space_from_welcome(
    state: &VaultState,
    space_id: &str,
    welcome_b64: &str,
) -> Result<SpaceGroupResponse, String> {
    let guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    let vault = guard
        .as_ref()
        .ok_or_else(|| "E2EE vault is locked; call e2ee_init_identity first".to_string())?;

    let bytes = B64
        .decode(welcome_b64.trim())
        .map_err(|e| format!("invalid Welcome base64: {e}"))?;
    let msg_in = MlsMessageIn::tls_deserialize_exact(bytes)
        .map_err(|e| format!("failed to TLS-deserialize Welcome message: {e:?}"))?;

    let welcome = match msg_in.extract() {
        MlsMessageBodyIn::Welcome(w) => w,
        _ => return Err("expected MLS Welcome message".to_string()),
    };

    let join_config = MlsGroupJoinConfig::builder()
        .wire_format_policy(PURE_CIPHERTEXT_WIRE_FORMAT_POLICY)
        .use_ratchet_tree_extension(true)
        .build();

    let staged = StagedWelcome::new_from_welcome(&vault.provider, &join_config, welcome, None)
        .map_err(|e| format!("failed to stage MLS Welcome: {e:?}"))?;
    let group = staged
        .into_group(&vault.provider)
        .map_err(|e| format!("failed to join MLS group from Welcome: {e:?}"))?;

    let joined_space_id = String::from_utf8(group.group_id().as_slice().to_vec())
        .unwrap_or_else(|_| space_id.to_string());
    let epoch = group.epoch().as_u64();
    let safety_code = vault.export_sas(&group, &joined_space_id)?;
    vault.persist_mls_storage()?;

    Ok(SpaceGroupResponse {
        space_id: joined_space_id,
        epoch,
        safety_code,
    })
}

pub fn encrypt_message(
    state: &VaultState,
    space_id: &str,
    plaintext: &str,
) -> Result<EncryptMessageResponse, String> {
    let guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    let vault = guard
        .as_ref()
        .ok_or_else(|| "E2EE vault is locked; call e2ee_init_identity first".to_string())?;

    let mut group = vault.load_group(space_id)?;
    let mls_msg_out = group
        .create_message(&vault.provider, &vault.signer, plaintext.as_bytes())
        .map_err(|e| format!("MLS create_message failed: {e:?}"))?;

    let wire_bytes = mls_msg_out
        .tls_serialize_detached()
        .map_err(|e| format!("failed to serialize MLS PrivateMessage: {e:?}"))?;

    let epoch = group.epoch().as_u64();
    vault.persist_mls_storage()?;

    Ok(EncryptMessageResponse {
        ciphertext_b64: B64.encode(wire_bytes),
        epoch,
    })
}

pub fn decrypt_message(
    state: &VaultState,
    space_id: &str,
    ciphertext_b64: &str,
    msg_id_opt: Option<&str>,
) -> Result<DecryptMessageResponse, String> {
    let guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    let vault = guard
        .as_ref()
        .ok_or_else(|| "E2EE vault is locked; call e2ee_init_identity first".to_string())?;

    let mut group = vault.load_group(space_id)?;

    let wire_bytes = B64
        .decode(ciphertext_b64.trim())
        .map_err(|e| format!("invalid ciphertext_b64: {e}"))?;
    let mls_msg_in = MlsMessageIn::tls_deserialize_exact(wire_bytes)
        .map_err(|e| format!("failed to TLS-deserialize MLS message: {e:?}"))?;

    // Strictly enforce PURE_CIPHERTEXT: reject any PublicMessage on the wire.
    let protocol_msg: ProtocolMessage = match mls_msg_in.extract() {
        MlsMessageBodyIn::PrivateMessage(pm) => pm.into(),
        MlsMessageBodyIn::PublicMessage(_) => {
            return Err(
                "rejected PublicMessage: Concord enforces PURE_CIPHERTEXT PrivateMessage mode only"
                    .to_string(),
            );
        }
        _ => return Err("expected MLS PrivateMessage".to_string()),
    };

    let processed = group
        .process_message(&vault.provider, protocol_msg)
        .map_err(|e| format!("MLS process_message failed: {e:?}"))?;

    let sender_id = extract_sender_id(processed.credential());
    let msg_epoch = processed.epoch().as_u64();

    match processed.into_content() {
        ProcessedMessageContent::ApplicationMessage(app_msg) => {
            let bytes = app_msg.into_bytes();
            let plaintext = String::from_utf8(bytes)
                .map_err(|e| format!("decrypted MLS application message is not valid UTF-8: {e}"))?;

            let now_secs = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs() as i64)
                .unwrap_or(0);
            let msg_id = match msg_id_opt {
                Some(id) if !id.trim().is_empty() => id.to_string(),
                _ => {
                    let h = Sha256::digest(ciphertext_b64.as_bytes());
                    format!("mls-{}", hex_short(&h, 16))
                }
            };

            vault
                .db
                .index_message(&msg_id, space_id, &sender_id, &plaintext, msg_epoch, now_secs)?;
            vault.persist_mls_storage()?;

            Ok(DecryptMessageResponse {
                kind: "application".to_string(),
                plaintext: Some(plaintext),
                sender_id: Some(sender_id),
                epoch: msg_epoch,
                safety_code: None,
            })
        }
        ProcessedMessageContent::StagedCommitMessage(staged_commit) => {
            group
                .merge_staged_commit(&vault.provider, *staged_commit)
                .map_err(|e| format!("MLS merge_staged_commit failed: {e:?}"))?;
            let new_epoch = group.epoch().as_u64();
            let safety_code = vault.export_sas(&group, space_id)?;
            vault.persist_mls_storage()?;

            Ok(DecryptMessageResponse {
                kind: "commit".to_string(),
                plaintext: None,
                sender_id: Some(sender_id),
                epoch: new_epoch,
                safety_code: Some(safety_code),
            })
        }
        ProcessedMessageContent::ProposalMessage(proposal) => {
            group
                .store_pending_proposal(vault.provider.storage(), *proposal)
                .map_err(|e| format!("MLS store_pending_proposal failed: {e:?}"))?;
            vault.persist_mls_storage()?;

            Ok(DecryptMessageResponse {
                kind: "proposal".to_string(),
                plaintext: None,
                sender_id: Some(sender_id),
                epoch: msg_epoch,
                safety_code: None,
            })
        }
        ProcessedMessageContent::ExternalJoinProposalMessage(proposal) => {
            group
                .store_pending_proposal(vault.provider.storage(), *proposal)
                .map_err(|e| format!("MLS store_pending_proposal (external) failed: {e:?}"))?;
            vault.persist_mls_storage()?;

            Ok(DecryptMessageResponse {
                kind: "external_proposal".to_string(),
                plaintext: None,
                sender_id: Some(sender_id),
                epoch: msg_epoch,
                safety_code: None,
            })
        }
        _ => Ok(DecryptMessageResponse {
            kind: "own_message".to_string(),
            plaintext: None,
            sender_id: Some(vault.user_id.clone()),
            epoch: msg_epoch,
            safety_code: None,
        }),
    }
}

pub fn export_safety_code(state: &VaultState, space_id: &str) -> Result<String, String> {
    let guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    let vault = guard
        .as_ref()
        .ok_or_else(|| "E2EE vault is locked; call e2ee_init_identity first".to_string())?;
    let group = vault.load_group(space_id)?;
    vault.export_sas(&group, space_id)
}

pub fn search_messages(
    state: &VaultState,
    space_id: &str,
    query: &str,
    limit: usize,
) -> Result<Vec<SearchResult>, String> {
    let guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;
    let vault = guard
        .as_ref()
        .ok_or_else(|| "E2EE vault is locked; call e2ee_init_identity first".to_string())?;
    vault.db.search_messages(space_id, query, limit)
}

pub fn wipe_vault(vault_dir: &Path, state: &VaultState) -> Result<(), String> {
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "vault state lock poisoned".to_string())?;

    if let Some(vault) = guard.take() {
        // Clear in-memory MLS key material before closing DB.
        if let Ok(mut map) = vault.provider.storage.values.write() {
            for (_, v) in map.iter_mut() {
                for b in v.iter_mut() {
                    *b = 0;
                }
            }
            map.clear();
        }
        let _ = vault.db.wipe_and_vacuum();
        drop(vault);
    }

    remove_vault_files(vault_dir)
}

fn extract_sender_id(credential: &Credential) -> String {
    if let Ok(basic) = BasicCredential::try_from(credential.clone()) {
        if let Ok(s) = String::from_utf8(basic.identity().to_vec()) {
            return s;
        }
    }
    "unknown".to_string()
}

/// Formats a 32-byte exported MLS secret as 6 groups of 5 decimal digits (30-digit SAS).
fn format_safety_code(secret: &[u8]) -> String {
    let digest = Sha256::digest(secret);
    let mut groups = Vec::with_capacity(6);
    for chunk in digest.chunks(5).take(6) {
        let mut acc: u64 = 0;
        for &b in chunk {
            acc = (acc << 8) | (b as u64);
        }
        groups.push(format!("{:05}", acc % 100_000));
    }
    groups.join(" ")
}

fn format_fingerprint(public_key: &[u8]) -> String {
    let digest = Sha256::digest(public_key);
    let hex = hex_short(&digest, 16);
    hex.as_bytes()
        .chunks(4)
        .map(|c| std::str::from_utf8(c).unwrap_or(""))
        .collect::<Vec<_>>()
        .join(":")
}

fn hex_short(bytes: &[u8], byte_len: usize) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let n = byte_len.min(bytes.len());
    let mut out = String::with_capacity(n * 2);
    for &b in &bytes[..n] {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}
