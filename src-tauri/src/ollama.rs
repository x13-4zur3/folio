use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr},
    time::Duration,
};
use tauri::ipc::Channel;
use url::{Host, Url};

const MAX_REPLY: usize = 1024 * 1024;

fn endpoint(input: &str, route: &str) -> Result<Url, String> {
    let mut url = Url::parse(input.trim()).map_err(|_| "Enter a valid local Ollama URL.")?;
    let local = match url.host() {
        Some(Host::Domain(name)) => name.eq_ignore_ascii_case("localhost"),
        Some(Host::Ipv4(address)) => address.is_loopback(),
        Some(Host::Ipv6(address)) => address.is_loopback(),
        None => false,
    };
    if input.len() > 512
        || !local
        || !matches!(url.scheme(), "http" | "https")
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || url.path() != "/"
    {
        return Err("Use a loopback Ollama URL, such as http://localhost:11434.".into());
    }
    url.set_path(route);
    Ok(url)
}

fn client(timeout: Duration) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(timeout)
        .resolve_to_addrs(
            "localhost",
            &[
                SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 0),
                SocketAddr::new(IpAddr::V6(Ipv6Addr::LOCALHOST), 0),
            ],
        )
        .build()
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub async fn discover_ollama(endpoint_url: String) -> Result<Value, String> {
    let url = endpoint(&endpoint_url, "/api/tags")?;
    let response = client(Duration::from_millis(1500))?
        .get(url)
        .send()
        .await
        .map_err(|err| err.to_string())?;
    if !response.status().is_success() {
        return Err("Ollama did not return its installed models.".into());
    }
    let mut body = response.bytes_stream();
    let mut data = Vec::new();
    while let Some(chunk) = body.next().await {
        let chunk = chunk.map_err(|err| err.to_string())?;
        if data.len() + chunk.len() > MAX_REPLY {
            return Err("The model list exceeded 1 MiB.".into());
        }
        data.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&data).map_err(|_| "Ollama returned an invalid model list.".into())
}

#[derive(Deserialize)]
pub struct Chat {
    endpoint: String,
    model: String,
    system: String,
    prompt: String,
    format: Value,
}

#[tauri::command]
pub async fn stream_ollama(request: Chat, on_chunk: Channel<Vec<u8>>) -> Result<(), String> {
    if request.model.trim().is_empty()
        || request.model.len() > 256
        || request.system.len() > 80_000
        || request.prompt.len() > 12_000
        || !request.format.is_object()
        || request.format.to_string().len() > 16_384
    {
        return Err("Invalid local model request.".into());
    }
    let response = client(Duration::from_secs(90))?
        .post(endpoint(&request.endpoint, "/api/chat")?)
        .header("Content-Type", "application/json")
        .body(
            json!({
                "model": request.model,
                "messages": [
                    {"role": "system", "content": request.system},
                    {"role": "user", "content": request.prompt}
                ],
                "format": request.format,
                "stream": true
            })
            .to_string(),
        )
        .send()
        .await
        .map_err(|err| err.to_string())?;
    if !response.status().is_success() {
        return Err(format!(
            "Ollama request failed (HTTP {}).",
            response.status().as_u16()
        ));
    }
    let mut stream = response.bytes_stream();
    let mut total = 0;
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|err| err.to_string())?;
        total += chunk.len();
        if total > MAX_REPLY {
            return Err("The local reply exceeded 1 MiB.".into());
        }
        if !chunk.is_empty() {
            on_chunk
                .send(chunk.to_vec())
                .map_err(|err| err.to_string())?;
        }
    }
    // An empty message signals the end in channel order, after every data chunk.
    on_chunk.send(Vec::new()).map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restricts_transport_to_loopback_and_fixed_routes() {
        assert_eq!(
            endpoint("http://localhost:11434/", "/api/tags")
                .unwrap()
                .as_str(),
            "http://localhost:11434/api/tags"
        );
        assert!(endpoint("http://[::1]:11434", "/api/chat").is_ok());
        for address in [
            "https://example.org",
            "http://localhost:1234/api",
            "http://x@127.0.0.1",
            "http://localhost?query=1",
        ] {
            assert!(endpoint(address, "/api/tags").is_err());
        }
    }
}
