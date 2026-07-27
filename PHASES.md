# Casterm Development Phases

This document outlines the strategic phases for continuing development of Casterm, building on the current implementation (v0.9.5) and aligned with the feature roadmap in README.md.

---

## Phase 1: FTP/SFTP Client Completion ✅
**Status**: **COMPLETE** (v0.9.6)
**Completed**: 2026-07-26

### Summary
Phase 1 has been fully implemented with a complete FTP/FTPS/SFTP file browser featuring secure connections, drag-and-drop transfers, file preview, and comprehensive navigation.

### Implemented Features

#### 1. Backend (`src-tauri/src/ftp.rs`, `src-tauri/src/sftp.rs`)
- ✅ **FTPS Support** - Full TLS/SSL encryption using `native-tls`
- ✅ **File Operations** - List, download, upload, delete, rename, create/remove directories
- ✅ **File Preview** - Text file preview (up to 8KB) via `ftp_preview_file` / `sftp_preview_file`
- ✅ **File Metadata** - Size, permissions, modification dates
- ✅ **Unified Stream Wrapper** - Handles both plain FTP and FTPS transparently
- ✅ **SFTP Parity** - All FTP operations available for SFTP (SSH File Transfer)

#### 2. Frontend (`src/ftp-browser.ts`)
- ✅ **File Browser UI** - Columnar layout with Name, Size, Modified columns
- ✅ **Theme-Aware Text Colors** - White text on dark themes, dark text on light themes
- ✅ **Column Sorting** - Click headers to sort by name, size, or date (asc/desc)
- ✅ **Drag-and-Drop** - Upload files by dragging into browser
- ✅ **File Preview** - Eye icon to preview text files in modal
- ✅ **File Rename** - Edit icon to rename files/directories
- ✅ **Progress Indicators** - Upload/download progress bars with speed
- ✅ **Transfer Speed** - Real-time speed display (e.g., "1.5 MB/s")
- ✅ **File Type Icons** - Visual icons based on extension (📝📄🖼🎵 etc.)
- ✅ **Batch Uploads** - Upload multiple files at once

#### 3. Navigation & UX
- ✅ **Breadcrumb Navigation** - Clickable path breadcrumbs (🏠 / home / user / docs)
- ✅ **Parent Navigation** - Up arrow to go to parent directory
- ✅ **Home Button** - Jump to root directory
- ✅ **Tree View Sidebar** - Toggleable directory tree (🌲 button)
- ✅ **Keyboard Navigation** - Double-click to open folders
- ✅ **Visual Distinction**:
  - FTP: 📂 (open folder)
  - FTPS: 🔒 📂 (lock + folder)
  - SFTP: 🔐 (closed lock with key)

#### 4. Connection Integration
- ✅ **Connection Dialog** - FTPS toggle for FTP connections
- ✅ **Connection Tree Icons** - Different icons for FTP vs FTPS vs SFTP
- ✅ **Auto-authentication** - Prompts for password if not saved

### Files Modified
- `src-tauri/src/ftp.rs` - Complete rewrite with FTPS support
- `src-tauri/src/sftp.rs` - Added rename, preview, file info
- `src-tauri/src/lib.rs` - Registered new commands
- `src-tauri/Cargo.toml` - Added `native-tls` and `chrono` dependencies
- `src/ftp-browser.ts` - Enhanced UI with theme-aware text colors
- `src/connection-tree.ts` - Icon differentiation and modal color inheritance
- `src/styles.css` - FTP browser theme styles

### Testing Checklist
- [ ] FTP connection to plain FTP server
- [ ] FTPS connection with TLS/SSL
- [ ] SFTP connection with password auth
- [ ] SFTP connection with private key
- [ ] File upload (single and multiple)
- [ ] File download
- [ ] Directory creation/deletion
- [ ] File rename
- [ ] File preview for text files
- [ ] Drag-and-drop upload
- [ ] Breadcrumb navigation
- [ ] Tree view navigation
- [ ] Parent/home navigation
- [ ] Column sorting
- [ ] Progress indicators

### Known Limitations
- Binary file preview shows "not a valid text file"
- Tree view loads only first 3 levels to prevent performance issues
- Drag-and-drop not supported for downloading (upload only)

### Next Steps (Phase 2)
Proceed to SSH tunneling and proxy jump support.

---

## Phase 2: SSH Enhancement & Secure Access
**Status**: Steps 1-2 **COMPLETE** (v0.9.7), Steps 3-4 pending
**Completed**: 2026-07-26

### Summary
Phase 2 Steps 1-2 have been completed with SSH tunneling/port forwarding and proxy jump (bastion host) support.

### Implemented (Steps 1-2)

#### 1. SSH Tunnels/Port Forwarding ✅
- Local port forwarding (local → remote)
- Remote port forwarding (remote → local)  
- Dynamic SOCKS proxy
- Tunnel management UI
- Multiple tunnels per connection

#### 2. SSH Proxy Jump (Bastion Hosts) ✅
- Connect through intermediate SSH jump hosts
- Configure bastion host in connection dialog
- Jump host authentication (password/key)
- Visual indicators for proxy connections

### Pending (Steps 3-4)

#### 3. RDP/VNC Integration 🔄
- RDP client support
- VNC viewer integration
- Remote desktop window

#### 4. Expect Scripting 🔄
- Pre/post connection commands
- Automated responses
- Script editor UI

### Implementation Details

**Backend (`src-tauri/src/ssh.rs`)**
- ✅ `SshTunnel` structure with task handles
- ✅ `TunnelType` enum (Local, Remote, Dynamic)
- ✅ `create_ssh_tunnel`, `close_ssh_tunnel`, `list_ssh_tunnels` commands
- ✅ `ProxyJumpConfig` for bastion configuration
- ✅ Extended `SshConnectionOptions` with proxy and tunnel support

**Frontend (`src/connection-dialog.ts`)**
- ✅ SSH Tunnels UI section
- ✅ Proxy Jump (Bastion) UI section
- ✅ Tunnel type selector
- ✅ Host/port configuration
- ✅ Toggle for enabling proxy jump

**Files Modified**
- `src-tauri/src/ssh.rs` - Added tunnel and proxy support
- `src/connection-dialog.ts` - UI for configuration
- `src/connection-tree.ts` - Added `TunnelConfig` and `ProxyJumpConfig`
- `src-tauri/src/lib.rs` - Registered new commands

### Next Steps (Phase 2 Steps 3-4)
- RDP/VNC remote desktop support
- Expect scripting automation

---

## Phase 2 Original Planning

### Objectives
- Enable secure SSH tunneling and proxy jumping
- Add advanced connection management

### Implementation Steps
1. **Backend Extension** (`src-tauri/src/lib.rs`)
   - Add `russh` tunnel configuration for dynamic port forwarding
   - Implement SSH proxy protocol support
   - Add connection chaining (jump hosts)

2. **UI Configuration**
   - Add proxy settings panel in connection dialog
   - Configure tunnel endpoints UI
   - Add advanced authentication options (agent forwarding)

3. **Testing & Validation**
   - Test with common SSH jump services (AWS Session Manager, corporate proxies)
   - Add unit tests for tunnel configuration parsing
   - Performance testing for large file transfers

### Success Metrics
- Successful tunnel establishment to target hosts
- Proxy authentication support (username/password, key)
- Failover handling for dropped tunnels
- Documentation updates with usage examples

---

## Phase 3: Session Recording & Automation
**Status**: Session saving feature exists but no recording capability

### Objectives
- Implement terminal session recording and playback
- Add scripting automation capabilities

### Implementation Steps
1. **Recording Engine** (`src/terminal-manager.ts`)
   - Add persistent buffer with time-stamped events
   - Implement frame-rate configurable recording
   - Add export to plaintext, markdown, or binary formats

2. **Playback System**
   - Add session replay UI with speed control
   - Implement keyboard navigation through recorded events
   - Add search/filter within recorded sessions

3. **Scripting Integration**
   - Add Expect-like scripting language for automating connection sequences
   - Build script editor UI with syntax highlighting
   - Implement script execution scheduler

4. **Security & Permissions**
   - Add encryption option for recorded sessions
   - Implement access control for shared sessions
   - Add audit logging for script execution

### Success Metrics
- Session replay functionality with <5% latency
- Scripting language supports common automation patterns
- Export formats validated for accuracy
- Security features reviewed and approved

---

## Phase 4: KeePassXC Integration & Credential Management
**Status**: No credential manager integration yet

### Objectives
- Integrate with KeePassXC for secure credential storage
- Implement auto-fill and secure credential retrieval

### Implementation Steps
1. **KeePassXC API Bridge**
   - Implement DBus or socket-based communication
   - Parse KeePassXC database format
   - Handle master key decryption

2. **Credential UI**
   - Add KeePassXC credentials tab in Settings
   - Implement secure credential import/storage
   - Add auto-fill triggers based on context

3. **Secure Integration**
   - Add biometric unlock option (via OS integration)
   - Implement keychain sync with KeePassXC
   - Add secure credential sharing capabilities

4. **Testing & UX**
   - Conduct security audit of credential handling
   - Usability testing with password manager users
   - Performance testing with large credential databases

### Success Metrics
- Integration approved by security review
- 80%+ user adoption for credential entry
- Zero security incidents in audit
- Performance overhead <10ms per retrieval

---

## Phase 5: Cluster Connections & Advanced Management
**Status**: Basic connection management implemented (folders, tree view)

### Objectives
- Enable cluster operations and advanced connection management

### Implementation Steps
1. **Cluster View**
   - Add cluster abstraction in connection tree
   - Implement synchronized terminal sessions across clusters
   - Add shared settings for cluster members

2. **Advanced Operations**
   - Implement load balancing across cluster members
   - Add distributed command execution framework
   - Add cluster-wide update/management capabilities

3. **UI Enhancements**
   - Add drag-reorder functionality for connectivity diagrams
   - Implement cluster health monitoring dashboard
   - Add notification system for cluster-wide events

### Success Metrics
- Cluster operations functional with <2s synchronization latency
- Health monitoring dashboard shows real-time status
- Distributed command execution success rate >95%

---

## Cross-Phase Considerations

### Technical Dependencies
- **Database Layer**: All phases require persistent storage improvements
  - Currently using JSON for connection storage
  - Future phases need encrypted storage abstraction
- **Authentication**: SSO and credential manager integrations require secure token handling
- **Network Layer**: FTPS/SFTP and SSH enhancements need robust error recovery
- **Performance**: Large file transfers and session recordings require streaming architecture

### Resource Allocation
| Phase | Estimated Effort | Key Roles | Dependencies |
|-------|------------------|-----------|--------------|
| Phase 1 | 2-3 weeks | Frontend: 1, Backend: 1 | None |
| Phase 2 | 3-4 weeks | Backend: 2, Frontend: 1 | Phase 1 completion |
| Phase 3 | 4-5 weeks | Full-stack: 2 | Phase 2 security review |
| Phase 4 | 2-3 weeks | Security: 1, Full-stack: 1 | Phase 3 audit |
| Phase 5 | 3-4 weeks | Full-stack: 2 | Phase 4 infrastructure |

### Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|-----------|
| FTP implementation delays | Medium | High | Prioritize core file ops before FTPS |
| SSH tunnel compatibility issues | High | Medium | Test with multiple SSH servers early |
| Security vulnerabilities in credential handling | Low | Critical | Conduct third-party security review |
| Performance bottlenecks in session recording | Medium | Medium | Implement streaming buffers early |
| Integration conflicts between phases | Medium | High | Modular architecture with clear interfaces |

---

## Verification Process
1. **Branch Strategy**: Create feature branches for each phase (`phase-1-ftp`, `phase-2-ssh-tunnels`, etc.)
2. **Testing Framework**: 
   - Unit tests for backend components
   - E2E tests for frontend UI
   - Security scanning with Trivy and Bandit
3. **Code Review Requirements**:
   - All PRs require 2 approvals
   - Security-sensitive changes require security lead review
   - Documentation must be updated for all new features
4. **Release Criteria**:
   - Each phase must pass functional testing checklist
   - Performance benchmarks must be met
   - Documentation must be complete and reviewed

---

## Future Roadmap (Post-Phase 5)
- **Plugin System**: Enable third-party extensions
- **Multi-User Collaboration**: Real-time shared sessions
- **AI Assistant**: Context-aware terminal help and suggestions
- **Hardware Integration**: Terminal multitouch gestures, specialized keyboards
- **Embedded Documentation**: Contextual help within terminal interface

</details>

*Document maintained at `/home/csharp2a/work/casterm/PHASES.md`*  
*Last updated: 2026-07-26*
*Current Version: v0.9.7*