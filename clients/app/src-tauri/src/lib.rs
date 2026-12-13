pub mod vault;

use tauri::Emitter;

fn is_allowed_navigation(url: &tauri::Url) -> bool {
    let scheme = url.scheme();
    let host = url.host_str().unwrap_or("");

    if scheme == "tauri" {
        return true;
    }

    if (scheme == "http" || scheme == "https") && host == "tauri.localhost" {
        return true;
    }

    #[cfg(debug_assertions)]
    if scheme == "http" && host == "localhost" && url.port() == Some(7990) {
        return true;
    }

    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let navigation_guard = tauri::plugin::Builder::<tauri::Wry, ()>::new("navigation-guard")
        .on_navigation(|_webview, url| is_allowed_navigation(url))
        .build();

    tauri::Builder::default()
        .manage(vault::crypto::VaultState::default())
        .plugin(navigation_guard)
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            vault::e2ee_status,
            vault::e2ee_init_identity,
            vault::e2ee_generate_key_packages,
            vault::e2ee_create_space_group,
            vault::e2ee_add_members_to_space,
            vault::e2ee_join_space_from_welcome,
            vault::e2ee_encrypt_message,
            vault::e2ee_decrypt_message,
            vault::e2ee_export_safety_code,
            vault::e2ee_search_messages,
            vault::e2ee_prepare_media,
            vault::e2ee_decrypt_media,
            vault::e2ee_wipe_vault,
        ])
        .setup(|app| {
            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                let _ = app.deep_link().register_all();
            }

            let handle = app.handle().clone();
            use tauri_plugin_deep_link::DeepLinkExt;
            app.deep_link().on_open_url(move |event| {
                let urls: Vec<String> = event.urls().iter().map(|u| u.to_string()).collect();
                let _ = handle.emit("concord://deep-link", urls);
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Concord Tauri application");
}
