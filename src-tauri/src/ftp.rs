use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;
use parking_lot::Mutex;
use suppaftp::{FtpStream, NativeTlsConnector, NativeTlsFtpStream};
use std::io::{Read, Write};
use std::time::Duration;

pub enum FtpStreamWrapper {
    Plain(FtpStream),
    Secure(NativeTlsFtpStream),
}

impl FtpStreamWrapper {
    fn cwd(&mut self, path: &str) -> Result<(), suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.cwd(path),
            FtpStreamWrapper::Secure(s) => s.cwd(path),
        }
    }

    fn pwd(&mut self) -> Result<String, suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.pwd(),
            FtpStreamWrapper::Secure(s) => s.pwd(),
        }
    }

    fn list(&mut self, path: Option<&str>) -> Result<Vec<String>, suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.list(path),
            FtpStreamWrapper::Secure(s) => s.list(path),
        }
    }

    fn retr_as_buffer(&mut self, path: &str) -> Result<std::io::Cursor<Vec<u8>>, suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.retr_as_buffer(path),
            FtpStreamWrapper::Secure(s) => s.retr_as_buffer(path),
        }
    }

    fn put_file<R: Read>(&mut self, path: &str, reader: &mut R) -> Result<u64, suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.put_file(path, reader),
            FtpStreamWrapper::Secure(s) => s.put_file(path, reader),
        }
    }

    fn rm(&mut self, path: &str) -> Result<(), suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.rm(path),
            FtpStreamWrapper::Secure(s) => s.rm(path),
        }
    }

    fn mkdir(&mut self, path: &str) -> Result<(), suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.mkdir(path),
            FtpStreamWrapper::Secure(s) => s.mkdir(path),
        }
    }

    fn rmdir(&mut self, path: &str) -> Result<(), suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.rmdir(path),
            FtpStreamWrapper::Secure(s) => s.rmdir(path),
        }
    }

    fn quit(&mut self) -> Result<(), suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.quit(),
            FtpStreamWrapper::Secure(s) => s.quit(),
        }
    }

    fn rename(&mut self, from: &str, to: &str) -> Result<(), suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.rename(from, to),
            FtpStreamWrapper::Secure(s) => s.rename(from, to),
        }
    }

    fn size(&mut self, path: &str) -> Result<usize, suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.size(path),
            FtpStreamWrapper::Secure(s) => s.size(path),
        }
    }

    fn mdtm(&mut self, path: &str) -> Result<chrono::NaiveDateTime, suppaftp::FtpError> {
        match self {
            FtpStreamWrapper::Plain(s) => s.mdtm(path),
            FtpStreamWrapper::Secure(s) => s.mdtm(path),
        }
    }
}

pub struct FtpSession {
    pub id: u32,
    pub stream: Mutex<FtpStreamWrapper>,
    pub host: String,
    pub current_dir: String,
    pub is_secure: bool,
}

pub struct FtpState {
    pub sessions: Mutex<HashMap<u32, Arc<FtpSession>>>,
    pub next_id: AtomicU32,
}

impl FtpState {
    pub fn new() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
            next_id: AtomicU32::new(1),
        }
    }
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct FtpConnectionOptions {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub secure: bool,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct FtpFileInfo {
    pub name: String,
    pub size: u64,
    pub is_dir: bool,
    pub modified: Option<String>,
    pub permissions: Option<String>,
}

#[tauri::command]
pub async fn create_ftp_session(
    state: tauri::State<'_, Arc<FtpState>>,
    options: FtpConnectionOptions,
) -> Result<u32, String> {
    let id = state.next_id.fetch_add(1, Ordering::SeqCst);

    let host = options.host.clone();
    let port = options.port;
    let username = options.username.clone();
    let password = options.password.clone();
    let secure = options.secure;

    let session = tokio::task::spawn_blocking(move || {
        if secure {
            // FTPS (FTP over TLS/SSL)
            let connector = NativeTlsConnector::from(
                native_tls::TlsConnector::new()
                    .map_err(|e| format!("Failed to create TLS connector: {}", e))?
            );
            
            let mut ftp_stream = NativeTlsFtpStream::connect(format!("{}:{}", host, port))
                .map_err(|e| format!("Failed to connect: {}", e))?;
            
            // Upgrade to secure connection
            ftp_stream = ftp_stream.into_secure(connector, &host)
                .map_err(|e| format!("Failed to establish secure connection: {}", e))?;
            
            ftp_stream.login(&username, &password)
                .map_err(|e| format!("Login failed: {}", e))?;
            
            // Note: Data channel protection is handled automatically by the FTPS stream

            let current_dir = ftp_stream.pwd()
                .map_err(|e| format!("Failed to get current directory: {}", e))?;

            Ok::<_, String>(Arc::new(FtpSession {
                id,
                stream: Mutex::new(FtpStreamWrapper::Secure(ftp_stream)),
                host: host.clone(),
                current_dir,
                is_secure: true,
            }))
        } else {
            // Plain FTP
            let mut ftp_stream = FtpStream::connect(format!("{}:{}", host, port))
                .map_err(|e| format!("Failed to connect: {}", e))?;

            ftp_stream.login(&username, &password)
                .map_err(|e| format!("Login failed: {}", e))?;

            let current_dir = ftp_stream.pwd()
                .map_err(|e| format!("Failed to get current directory: {}", e))?;

            Ok::<_, String>(Arc::new(FtpSession {
                id,
                stream: Mutex::new(FtpStreamWrapper::Plain(ftp_stream)),
                host: host.clone(),
                current_dir,
                is_secure: false,
            }))
        }
    }).await.map_err(|e| format!("Task failed: {}", e))?;

    let session = session?;
    state.sessions.lock().insert(id, session);

    Ok(id)
}

#[tauri::command]
pub async fn ftp_list_directory(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    path: Option<String>,
) -> Result<Vec<FtpFileInfo>, String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    let path_clone = path.clone();
    let files = tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        // Change to target directory if specified
        if let Some(ref path) = path_clone {
            stream.cwd(path).map_err(|e| format!("Failed to change directory: {}", e))?;
        }
        
        let list = stream.list(None).map_err(|e| format!("Failed to list directory: {}", e))?;
        
        // Parse the directory listing with improved metadata extraction
        let files: Vec<FtpFileInfo> = list.into_iter()
            .filter_map(|line| {
                // Skip . and .. entries and total line
                if line.starts_with("total ") {
                    return None;
                }
                
                // Parse Unix-style ls -l output
                // Format: drwxr-xr-x 2 user group 4096 Jan 1 12:00 filename
                let parts: Vec<&str> = line.split_whitespace().collect();
                if parts.len() < 9 {
                    // Just a filename (from nlst)
                    if line != "." && line != ".." {
                        return Some(FtpFileInfo {
                            name: line,
                            size: 0,
                            is_dir: false,
                            modified: None,
                            permissions: None,
                        });
                    }
                    return None;
                }
                
                let name = parts[8..].join(" ");
                if name == "." || name == ".." {
                    return None;
                }
                
                let is_dir = line.starts_with('d');
                let size = parts.get(4).and_then(|s| s.parse().ok()).unwrap_or(0);
                let permissions = parts.get(0).map(|s| s.to_string());
                
                // Parse date from parts 5-7 (e.g., "Jan 1 12:00")
                let modified = if parts.len() >= 8 {
                    Some(format!("{} {} {}", parts[5], parts[6], parts[7]))
                } else {
                    None
                };
                
                Some(FtpFileInfo {
                    name,
                    size,
                    is_dir,
                    modified,
                    permissions,
                })
            })
            .collect();

        Ok::<_, String>(files)
    }).await.map_err(|e| format!("Task failed: {}", e))?;

    files
}

#[tauri::command]
pub async fn ftp_change_directory(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    path: String,
) -> Result<String, String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        stream.cwd(&path).map_err(|e| format!("Failed to change directory: {}", e))?;
        
        let new_dir = stream.pwd().map_err(|e| format!("Failed to get current directory: {}", e))?;
        
        Ok(new_dir)
    }).await.map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
pub async fn ftp_download_file(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    remote_path: String,
) -> Result<Vec<u8>, String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        let cursor = stream.retr_as_buffer(&remote_path)
            .map_err(|e| format!("Failed to download file: {}", e))?;
        
        Ok(cursor.into_inner())
    }).await.map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
pub async fn ftp_upload_file(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    remote_path: String,
    data: Vec<u8>,
) -> Result<(), String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        stream.put_file(&remote_path, &mut data.as_slice())
            .map_err(|e| format!("Failed to upload file: {}", e))?;
        
        Ok(())
    }).await.map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
pub async fn ftp_delete_file(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    path: String,
) -> Result<(), String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        stream.rm(&path).map_err(|e| format!("Failed to delete file: {}", e))?;
        
        Ok(())
    }).await.map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
pub async fn ftp_make_directory(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    path: String,
) -> Result<(), String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        stream.mkdir(&path).map_err(|e| format!("Failed to create directory: {}", e))?;
        
        Ok(())
    }).await.map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
pub async fn ftp_remove_directory(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    path: String,
) -> Result<(), String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        stream.rmdir(&path).map_err(|e| format!("Failed to remove directory: {}", e))?;
        
        Ok(())
    }).await.map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
pub async fn close_ftp_session(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
) -> Result<(), String> {
    let session = {
        let mut sessions = state.sessions.lock();
        sessions.remove(&id).ok_or("FTP session not found")?
    };

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        let _ = stream.quit();
        Ok(())
    }).await.map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
pub async fn ftp_rename(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    old_path: String,
    new_path: String,
) -> Result<(), String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        stream.rename(&old_path, &new_path).map_err(|e| format!("Failed to rename: {}", e))?;
        
        Ok(())
    }).await.map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
pub async fn ftp_preview_file(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    remote_path: String,
    max_bytes: Option<usize>,
) -> Result<String, String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    let max_bytes = max_bytes.unwrap_or(4096);

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        let cursor = stream.retr_as_buffer(&remote_path)
            .map_err(|e| format!("Failed to download file: {}", e))?;
        let mut data = cursor.into_inner();
        
        // Truncate to max_bytes
        if data.len() > max_bytes {
            data.truncate(max_bytes);
        }
        
        // Try to convert to UTF-8 string
        match String::from_utf8(data) {
            Ok(text) => Ok(text),
            Err(_) => Err("File is not a valid text file".to_string()),
        }
    }).await.map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
pub async fn ftp_get_file_info(
    state: tauri::State<'_, Arc<FtpState>>,
    id: u32,
    path: String,
) -> Result<FtpFileInfo, String> {
    let session = {
        let sessions = state.sessions.lock();
        sessions.get(&id).cloned().ok_or("FTP session not found")?
    };

    tokio::task::spawn_blocking(move || {
        let mut stream = session.stream.lock();
        
        // Get file size using SIZE command if available
        let size = stream.size(&path).ok();
        
        // Get file metadata using MDTM if available
        let modified = stream.mdtm(&path).ok().map(|t| t.format("%Y-%m-%d %H:%M:%S").to_string());
        
        let file_name = std::path::Path::new(&path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(&path)
            .to_string();
        
        Ok(FtpFileInfo {
            name: file_name,
            size: size.unwrap_or(0) as u64,
            is_dir: false, // We'll assume file for now
            modified,
            permissions: None,
        })
    }).await.map_err(|e| format!("Task failed: {}", e))?
}
