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
        .plugin(navigation_guard)
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_notification::init())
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
