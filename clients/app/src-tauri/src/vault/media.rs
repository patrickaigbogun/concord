use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use chacha20poly1305::aead::{Aead, KeyInit};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::PngEncoder;
use image::{ColorType, ImageEncoder};
use rand::rngs::OsRng;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

/// Bucket size for constant-bucket length padding (16 KiB).
pub const MEDIA_PADDING_BUCKET: usize = 16_384;
const JPEG_REENCODE_QUALITY: u8 = 88;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreparedMedia {
    pub ciphertext_b64: String,
    pub key_b64: String,
    pub nonce_b64: String,
    pub sha256_b64: String,
    pub sanitized_mime: String,
    pub original_len: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecryptedMedia {
    pub data_b64: String,
    pub sanitized_mime: String,
    pub size: usize,
}

/// Deterministically sanitizes supported images (JPEG, PNG, WebP) by decoding to raw
/// RGB/RGBA pixel buffers and re-encoding from scratch — stripping EXIF, GPS, XMP, ICC,
/// C2PA, comments, and parser polyglots.
pub fn sanitize_image_if_applicable(raw_bytes: &[u8], mime: &str) -> Result<(Vec<u8>, String), String> {
    let normalized = mime.trim().to_ascii_lowercase();
    match normalized.as_str() {
        "image/jpeg" | "image/jpg" => {
            let img = image::load_from_memory(raw_bytes)
                .map_err(|e| format!("failed to decode JPEG image for sanitization: {e}"))?;
            let rgb = img.to_rgb8();
            let mut out = Vec::new();
            let mut encoder = JpegEncoder::new_with_quality(&mut out, JPEG_REENCODE_QUALITY);
            encoder
                .encode(rgb.as_raw(), rgb.width(), rgb.height(), ColorType::Rgb8.into())
                .map_err(|e| format!("failed to re-encode sanitized JPEG: {e}"))?;
            Ok((out, "image/jpeg".to_string()))
        }
        "image/png" | "image/webp" => {
            let img = image::load_from_memory(raw_bytes)
                .map_err(|e| format!("failed to decode PNG/WebP image for sanitization: {e}"))?;
            let rgba = img.to_rgba8();
            let mut out = Vec::new();
            let encoder = PngEncoder::new(&mut out);
            encoder
                .write_image(
                    rgba.as_raw(),
                    rgba.width(),
                    rgba.height(),
                    ColorType::Rgba8.into(),
                )
                .map_err(|e| format!("failed to re-encode sanitized PNG: {e}"))?;
            Ok((out, "image/png".to_string()))
        }
        _ => Ok((raw_bytes.to_vec(), normalized)),
    }
}

/// Sanitizes media, frames it with a 4-byte big-endian length prefix, pads with CSPRNG
/// bytes to a 16 KiB bucket boundary, encrypts with a fresh 256-bit XChaCha20-Poly1305
/// key + 24-byte nonce, and computes SHA-256 of the ciphertext.
pub fn sanitize_and_encrypt_media(raw_bytes: &[u8], mime: &str) -> Result<PreparedMedia, String> {
    let (sanitized, sanitized_mime) = sanitize_image_if_applicable(raw_bytes, mime)?;
    let original_len = sanitized.len();
    if original_len > u32::MAX as usize {
        return Err("media payload exceeds maximum 4 GiB framing size".to_string());
    }

    // Frame: [4-byte BE original_len][sanitized payload][CSPRNG padding to 16 KiB multiple]
    let unpadded_len = 4usize
        .checked_add(original_len)
        .ok_or_else(|| "media framing length overflow".to_string())?;
    let padded_len = ((unpadded_len + MEDIA_PADDING_BUCKET - 1) / MEDIA_PADDING_BUCKET)
        * MEDIA_PADDING_BUCKET;
    let padded_len = padded_len.max(MEDIA_PADDING_BUCKET);

    let mut framed = Zeroizing::new(vec![0u8; padded_len]);
    framed[..4].copy_from_slice(&(original_len as u32).to_be_bytes());
    framed[4..4 + original_len].copy_from_slice(&sanitized);
    if padded_len > unpadded_len {
        OsRng.fill_bytes(&mut framed[unpadded_len..]);
    }

    let mut key = Zeroizing::new([0u8; 32]);
    let mut nonce_bytes = [0u8; 24];
    OsRng.fill_bytes(key.as_mut());
    OsRng.fill_bytes(&mut nonce_bytes);

    let cipher = XChaCha20Poly1305::new(key.as_slice().into());
    let nonce = XNonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, framed.as_ref())
        .map_err(|e| format!("XChaCha20Poly1305 media encryption failed: {e}"))?;

    let digest = Sha256::digest(&ciphertext);

    Ok(PreparedMedia {
        ciphertext_b64: B64.encode(&ciphertext),
        key_b64: B64.encode(&*key),
        nonce_b64: B64.encode(nonce_bytes),
        sha256_b64: B64.encode(digest),
        sanitized_mime,
        original_len,
    })
}

/// Verifies SHA-256 of the ciphertext, decrypts XChaCha20-Poly1305, strips the length-prefixed
/// 16 KiB padding, and re-sanitizes images in pure Rust before returning base64 bytes.
pub fn decrypt_and_sanitize_media(
    ciphertext_b64: &str,
    key_b64: &str,
    nonce_b64: &str,
    sha256_b64: &str,
    mime: &str,
) -> Result<DecryptedMedia, String> {
    let ciphertext = B64
        .decode(ciphertext_b64.trim())
        .map_err(|e| format!("invalid ciphertext_b64: {e}"))?;
    let key_vec = Zeroizing::new(
        B64.decode(key_b64.trim())
            .map_err(|e| format!("invalid key_b64: {e}"))?,
    );
    let nonce_vec = B64
        .decode(nonce_b64.trim())
        .map_err(|e| format!("invalid nonce_b64: {e}"))?;
    let expected_hash = B64
        .decode(sha256_b64.trim())
        .map_err(|e| format!("invalid sha256_b64: {e}"))?;

    if key_vec.len() != 32 {
        return Err(format!("invalid media key length: expected 32, got {}", key_vec.len()));
    }
    if nonce_vec.len() != 24 {
        return Err(format!("invalid media nonce length: expected 24, got {}", nonce_vec.len()));
    }
    if expected_hash.len() != 32 {
        return Err(format!("invalid sha256 length: expected 32, got {}", expected_hash.len()));
    }

    let actual_hash = Sha256::digest(&ciphertext);
    if !constant_time_eq(actual_hash.as_slice(), &expected_hash) {
        return Err("media ciphertext SHA-256 verification failed".to_string());
    }

    let cipher = XChaCha20Poly1305::new(key_vec.as_slice().into());
    let nonce = XNonce::from_slice(&nonce_vec);
    let padded = Zeroizing::new(
        cipher
            .decrypt(nonce, ciphertext.as_ref())
            .map_err(|e| format!("XChaCha20Poly1305 media decryption failed: {e}"))?,
    );

    if padded.len() < 4 {
        return Err("decrypted media frame is truncated (< 4 bytes)".to_string());
    }
    let mut len_bytes = [0u8; 4];
    len_bytes.copy_from_slice(&padded[..4]);
    let orig_len = u32::from_be_bytes(len_bytes) as usize;
    if 4usize.saturating_add(orig_len) > padded.len() {
        return Err(format!(
            "decrypted media frame length {orig_len} exceeds padded buffer {}",
            padded.len()
        ));
    }

    let payload = &padded[4..4 + orig_len];
    let (sanitized, sanitized_mime) = sanitize_image_if_applicable(payload, mime)?;
    let size = sanitized.len();

    Ok(DecryptedMedia {
        data_b64: B64.encode(&sanitized),
        sanitized_mime,
        size,
    })
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}
