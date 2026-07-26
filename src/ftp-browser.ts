import { invoke } from '@tauri-apps/api/core';
import { Connection } from './connection-tree';

interface FtpFile {
  name: string;
  size: number;
  is_dir: boolean;
  modified?: string;
  permissions?: string;
}

interface TransferProgress {
  fileName: string;
  loaded: number;
  total: number;
  speed: number;
  startTime: number;
}

export class FtpBrowser {
  private container: HTMLElement;
  private connection: Connection;
  private sessionId: number | null = null;
  private currentPath: string = '/';
  private files: FtpFile[] = [];
  private onClose: () => void;
  private isSftp: boolean;
  private transferProgress: Map<string, TransferProgress> = new Map();
  private isDragging = false;
  private sortColumn: 'name' | 'size' | 'modified' = 'name';
  private sortDirection: 'asc' | 'desc' = 'asc';
  private treeViewVisible = false;
  private treeData: Map<string, FtpFile[]> = new Map();

  constructor(containerId: string, connection: Connection, onClose: () => void) {
    this.container = document.getElementById(containerId)!;
    this.connection = connection;
    this.onClose = onClose;
    this.isSftp = connection.type === 'sftp';
    this.createUI();
    this.connect();
  }

  private createUI(): void {
    this.container.innerHTML = `
      <div class="ftp-browser" id="ftp-browser-container" style="
        display: flex;
        flex-direction: column;
        height: 100%;
        background: var(--bg-primary);
        color: var(--text-primary);
        border: 1px solid var(--border-color);
        border-radius: 8px;
        overflow: hidden;
      ">
        <div class="ftp-header" style="
          display: flex;
          align-items: center;
          padding: 12px;
          background: var(--bg-secondary);
          color: var(--text-primary);
          border-bottom: 1px solid var(--border-color);
          gap: 12px;
        ">
          <span style="font-weight: 600; color: var(--text-primary);">${this.isSftp ? '🔐' : (this.connection.secure ? '🔒' : '📂')} ${this.connection.name}</span>
          <button id="ftp-parent" title="Go to Parent Directory">⬆</button>
          <button id="ftp-home" title="Go to Home">🏠</button>
          <div id="ftp-breadcrumbs" style="flex: 1; display: flex; align-items: center; overflow: hidden; font-family: monospace; font-size: 13px;"></div>
          <span id="ftp-path" style="display: none;">${this.currentPath}</span>
          <button id="ftp-tree-toggle" title="Toggle Tree View">🌲</button>
          <button id="ftp-refresh" title="Refresh">🔄</button>
          <button id="ftp-mkdir" title="New Folder">📁+</button>
          <button id="ftp-upload" title="Upload">⬆</button>
          <button id="ftp-close" title="Close">✕</button>
        </div>
        
        <div style="display: flex; flex: 1; overflow: hidden;">
          <div id="ftp-tree-sidebar" style="
            display: none;
            width: 200px;
            min-width: 200px;
            background: var(--bg-secondary);
            color: var(--text-primary);
            border-right: 1px solid var(--border-color);
            overflow-y: auto;
            padding: 8px;
            font-size: 13px;
          ">
            <div style="font-weight: 600; color: var(--text-primary); margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid var(--border-color);">
              Directories
            </div>
            <div id="ftp-tree-content"></div>
          </div>
        
        <div id="ftp-column-headers" style="
          display: flex;
          padding: 8px 12px;
          background: var(--bg-secondary);
          color: var(--text-secondary);
          border-bottom: 1px solid var(--border-color);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          user-select: none;
        ">
          <span class="col-name" style="flex: 2;" data-sort="name">Name ${this.sortColumn === 'name' ? (this.sortDirection === 'asc' ? '▲' : '▼') : ''}</span>
          <span class="col-size" style="flex: 1; text-align: right;" data-sort="size">Size ${this.sortColumn === 'size' ? (this.sortDirection === 'asc' ? '▲' : '▼') : ''}</span>
          <span class="col-modified" style="flex: 1; text-align: right;" data-sort="modified">Modified ${this.sortColumn === 'modified' ? (this.sortDirection === 'asc' ? '▲' : '▼') : ''}</span>
        </div>
        
          <div style="display: flex; flex-direction: column; flex: 1; overflow: hidden;">
            <div id="ftp-file-list" style="
              flex: 1;
              overflow-y: auto;
              padding: 8px;
              position: relative;
              color: var(--text-primary);
            ">
              <div id="ftp-drop-overlay" style="
                display: none;
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: rgba(0, 120, 212, 0.2);
                border: 3px dashed #0078d4;
                border-radius: 4px;
                z-index: 100;
                align-items: center;
                justify-content: center;
                font-size: 18px;
                color: #0078d4;
              ">
                Drop files here to upload
              </div>
              <div style="text-align: center; padding: 40px; color: var(--text-secondary);">
                Connecting to ${this.connection.host}...
              </div>
            </div>
            
            <div id="ftp-progress-container" style="
              display: none;
              padding: 8px 12px;
              background: var(--bg-secondary);
              border-top: 1px solid var(--border-color);
              font-size: 12px;
            ">
            </div>
            
            <div class="ftp-status" style="
              padding: 8px 12px;
              background: var(--bg-secondary);
              color: var(--text-secondary);
              border-top: 1px solid var(--border-color);
              font-size: 12px;
              display: flex;
              justify-content: space-between;
              align-items: center;
            ">
              <span id="ftp-status-text" style="color: var(--text-secondary);">Ready</span>
              <span id="ftp-transfer-speed" style="color: var(--text-secondary);"></span>
            </div>
          </div>
        </div>
      </div>
    `;

    this.attachEventListeners();
    this.attachDragDropListeners();
  }

  private attachEventListeners(): void {
    document.getElementById('ftp-close')?.addEventListener('click', () => {
      this.disconnect();
      this.onClose();
    });

    document.getElementById('ftp-refresh')?.addEventListener('click', () => {
      this.refresh();
    });

    document.getElementById('ftp-mkdir')?.addEventListener('click', () => {
      this.createDirectory();
    });

    document.getElementById('ftp-upload')?.addEventListener('click', () => {
      this.uploadFile();
    });

    document.getElementById('ftp-parent')?.addEventListener('click', () => {
      this.navigateToParent();
    });

    document.getElementById('ftp-home')?.addEventListener('click', () => {
      this.navigateToPath(this.isSftp ? '/' : '/');
    });

    document.getElementById('ftp-tree-toggle')?.addEventListener('click', () => {
      this.toggleTreeView();
    });

    // Sorting
    document.querySelectorAll('#ftp-column-headers [data-sort]').forEach(header => {
      header.addEventListener('click', (e) => {
        const column = (e.currentTarget as HTMLElement).dataset.sort as 'name' | 'size' | 'modified';
        if (this.sortColumn === column) {
          this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
          this.sortColumn = column;
          this.sortDirection = 'asc';
        }
        this.renderFileList();
        this.updateSortHeaders();
      });
    });
  }

  private attachDragDropListeners(): void {
    const fileList = document.getElementById('ftp-file-list');
    const dropOverlay = document.getElementById('ftp-drop-overlay');
    if (!fileList || !dropOverlay) return;

    // Prevent default drag behaviors
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
      fileList.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
    });

    fileList.addEventListener('dragenter', () => {
      this.isDragging = true;
      dropOverlay.style.display = 'flex';
    });

    fileList.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && !fileList.contains(e.relatedTarget as Node)) {
        this.isDragging = false;
        dropOverlay.style.display = 'none';
      }
    });

    fileList.addEventListener('drop', (e) => {
      this.isDragging = false;
      dropOverlay.style.display = 'none';

      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        this.uploadFiles(Array.from(files));
      }
    });
  }

  private navigateToParent(): void {
    if (this.currentPath === '/' || this.currentPath === '') {
      return;
    }
    const parent = this.currentPath.split('/').slice(0, -1).join('/') || '/';
    this.navigateToPath(parent);
  }

  private async navigateToPath(absolutePath: string): Promise<void> {
    if (this.sessionId === null) return;

    try {
      this.updateStatus(`Navigating to ${absolutePath}...`);
      
      if (this.isSftp) {
        // For SFTP, just update the path locally
        this.currentPath = absolutePath;
        document.getElementById('ftp-path')!.textContent = this.currentPath;
        this.updateBreadcrumbs();
        await this.refresh();
      } else {
        // For FTP, use the change directory command
        const newPath = await invoke<string>('ftp_change_directory', {
          id: this.sessionId,
          path: absolutePath,
        });
        this.currentPath = newPath;
        document.getElementById('ftp-path')!.textContent = newPath;
        this.updateBreadcrumbs();
        await this.refresh();
      }
    } catch (error) {
      this.showError(`Failed to navigate: ${error}`);
    }
  }

  private updateBreadcrumbs(): void {
    const breadcrumbContainer = document.getElementById('ftp-breadcrumbs');
    if (!breadcrumbContainer) return;

    const parts = this.currentPath.split('/').filter(p => p);
    let html = '<span class="breadcrumb-root" data-path="/" style="cursor: pointer; padding: 2px 6px; border-radius: 3px; color: var(--text-primary);">🏠</span>';
    
    let currentBuildPath = '';
    for (const part of parts) {
      currentBuildPath += '/' + part;
      html += `<span style="color: var(--text-secondary); margin: 0 4px;">/</span>`;
      html += `<span class="breadcrumb-part" data-path="${currentBuildPath}" style="cursor: pointer; padding: 2px 6px; border-radius: 3px; color: var(--text-primary);">${part}</span>`;
    }
    
    breadcrumbContainer.innerHTML = html;
    
    // Add click handlers
    breadcrumbContainer.querySelectorAll('.breadcrumb-root, .breadcrumb-part').forEach(el => {
      el.addEventListener('click', (e) => {
        const path = (e.target as HTMLElement).dataset.path || '/';
        this.navigateToPath(path);
      });
    });
  }

  private showPathInput(): void {
    const pathDisplay = document.getElementById('ftp-path');
    if (!pathDisplay) return;
    
    const currentPath = this.currentPath;
    const input = document.createElement('input');
    input.type = 'text';
    input.value = currentPath;
    input.style.cssText = `
      flex: 1;
      background: var(--bg-tertiary);
      border: 1px solid var(--accent-primary);
      border-radius: 4px;
      padding: 4px 8px;
      color: var(--text-primary);
      font-family: monospace;
      font-size: 13px;
    `;
    
    pathDisplay.parentNode?.replaceChild(input, pathDisplay);
    input.focus();
    input.select();
    
    const handleSubmit = () => {
      const newPath = input.value.trim();
      if (newPath) {
        this.navigateToPath(newPath);
      }
      input.parentNode?.replaceChild(pathDisplay!, input);
    };
    
    input.addEventListener('blur', handleSubmit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        handleSubmit();
      } else if (e.key === 'Escape') {
        input.parentNode?.replaceChild(pathDisplay!, input);
      }
    });
  }

  private toggleTreeView(): void {
    this.treeViewVisible = !this.treeViewVisible;
    const sidebar = document.getElementById('ftp-tree-sidebar');
    if (sidebar) {
      sidebar.style.display = this.treeViewVisible ? 'block' : 'none';
    }
    if (this.treeViewVisible) {
      this.loadTreeView();
    }
  }

  private async loadTreeView(): Promise<void> {
    const treeContent = document.getElementById('ftp-tree-content');
    if (!treeContent || !this.sessionId) return;

    treeContent.innerHTML = '<div style="color: var(--text-secondary); padding: 8px;">Loading...</div>';
    
    try {
      const html = await this.buildTreeNode('/', 0);
      treeContent.innerHTML = html;
      this.attachTreeEventListeners(treeContent);
    } catch (error) {
      treeContent.innerHTML = `<div style="color: #f14c4c; padding: 8px;">Error: ${error}</div>`;
    }
  }

  private async buildTreeNode(path: string, depth: number): Promise<string> {
    if (depth > 3) {
      return '<div style="padding-left: ' + (depth * 16) + 'px; color: var(--text-secondary);">...</div>';
    }

    try {
      const cmd = this.isSftp ? 'sftp_list_directory' : 'ftp_list_directory';
      const files = await invoke<FtpFile[]>(cmd, {
        id: this.sessionId,
        path: path === '/' ? (this.isSftp ? '/' : null) : path,
      });

      const dirs = files.filter(f => f.is_dir);
      
      if (dirs.length === 0 && depth === 0) {
        return '<div style="color: var(--text-secondary); padding: 8px;">No directories</div>';
      }

      let html = '';
      for (const dir of dirs) {
        const fullPath = path === '/' ? `/${dir.name}` : `${path}/${dir.name}`;
        const isExpanded = this.currentPath.startsWith(fullPath);
        
        html += `
          <div class="tree-node" data-path="${fullPath}" style="margin: 2px 0;">
            <div class="tree-item" style="
              display: flex;
              align-items: center;
              padding: 4px 8px;
              cursor: pointer;
              border-radius: 4px;
              ${this.currentPath === fullPath ? 'background: var(--accent-primary); color: white;' : 'color: var(--text-primary);'}
              padding-left: ${depth * 12 + 8}px;
            ">
              <span class="tree-expand" style="width: 16px; text-align: center; cursor: pointer; color: var(--text-secondary);" data-expanded="${isExpanded}">
                ${dirs.length > 0 ? (isExpanded ? '▼' : '▶') : '·'}
              </span>
              <span style="margin-right: 6px;">📁</span>
              <span style="flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: inherit;">${dir.name}</span>
            </div>
            <div class="tree-children" style="display: ${isExpanded ? 'block' : 'none'};">
              ${isExpanded ? await this.buildTreeNode(fullPath, depth + 1) : ''}
            </div>
          </div>
        `;
      }
      
      return html;
    } catch (error) {
      return `<div style="padding-left: ${depth * 16}px; color: #f14c4c; font-size: 11px;">Error loading</div>`;
    }
  }

  private attachTreeEventListeners(container: HTMLElement): void {
    container.querySelectorAll('.tree-item').forEach(item => {
      item.addEventListener('click', async (e) => {
        const target = e.target as HTMLElement;
        const node = item.closest('.tree-node') as HTMLElement;
        const path = node.dataset.path || '/';
        
        if (target.classList.contains('tree-expand')) {
          // Toggle expand/collapse
          const children = node.querySelector('.tree-children') as HTMLElement;
          const expandIcon = target;
          
          if (children.style.display === 'none') {
            children.style.display = 'block';
            expandIcon.textContent = '▼';
            expandIcon.dataset.expanded = 'true';
            
            // Load children if empty
            if (!children.innerHTML.trim()) {
              children.innerHTML = '<div style="padding-left: 20px; color: var(--text-secondary);">Loading...</div>';
              const childHtml = await this.buildTreeNode(path, (parseInt(node.style.marginLeft || '0') / 12) + 1);
              children.innerHTML = childHtml;
              this.attachTreeEventListeners(children);
            }
          } else {
            children.style.display = 'none';
            expandIcon.textContent = '▶';
            expandIcon.dataset.expanded = 'false';
          }
        } else {
          // Navigate to this directory
          this.navigateToPath(path);
        }
      });
    });
  }

  private updateSortHeaders(): void {
    document.querySelectorAll('#ftp-column-headers [data-sort]').forEach(header => {
      const col = (header as HTMLElement).dataset.sort;
      const indicator = this.sortColumn === col ? (this.sortDirection === 'asc' ? '▲' : '▼') : '';
      const baseText = col === 'name' ? 'Name' : col === 'size' ? 'Size' : 'Modified';
      header.textContent = `${baseText} ${indicator}`;
    });
  }

  private async connect(): Promise<void> {
    try {
      if (this.isSftp) {
        await this.connectSftp();
      } else {
        await this.connectFtp();
      }
      this.updateStatus('Connected');
      this.updateBreadcrumbs();
      await this.refresh();
    } catch (error) {
      this.showError(`Connection failed: ${error}`);
    }
  }

  private async connectFtp(): Promise<void> {
    const options = {
      host: this.connection.host || '',
      port: this.connection.port || 21,
      username: this.connection.username || 'anonymous',
      password: this.connection.password || '',
      secure: this.connection.secure || false,
    };

    // Prompt for password if not saved
    if (!options.password) {
      const password = prompt(`Enter password for ${options.username}@${options.host}:`);
      if (!password) {
        throw new Error('Connection cancelled - password required');
      }
      options.password = password;
    }

    this.sessionId = await invoke<number>('create_ftp_session', { options });
  }

  private async connectSftp(): Promise<void> {
    const options = {
      host: this.connection.host || '',
      port: this.connection.port || 22,
      username: this.connection.username || '',
      auth_type: this.connection.auth_type || 'password',
      password: this.connection.password || undefined,
      private_key: this.connection.privateKey || undefined,
    };

    // Prompt for password if using password auth and not saved
    if (options.auth_type === 'password' && !options.password) {
      const password = prompt(`Enter password for ${options.username}@${options.host}:`);
      if (!password) {
        throw new Error('Connection cancelled - password required');
      }
      options.password = password;
    }

    this.sessionId = await invoke<number>('create_sftp_session', { options });
  }

  private async disconnect(): Promise<void> {
    if (this.sessionId !== null) {
      try {
        const cmd = this.isSftp ? 'close_sftp_session' : 'close_ftp_session';
        await invoke(cmd, { id: this.sessionId });
      } catch (e) {
        // Ignore errors on disconnect
      }
      this.sessionId = null;
    }
  }

  private async refresh(): Promise<void> {
    if (this.sessionId === null) return;

    try {
      this.updateStatus('Loading...');
      const cmd = this.isSftp ? 'sftp_list_directory' : 'ftp_list_directory';
      const path = this.isSftp ? this.currentPath : null;
      this.files = await invoke<FtpFile[]>(cmd, { 
        id: this.sessionId,
        path 
      });
      this.sortFiles();
      this.renderFileList();
      this.updateStatus(`${this.files.length} items`);
    } catch (error) {
      this.showError(`Failed to list directory: ${error}`);
    }
  }

  private sortFiles(): void {
    this.files.sort((a, b) => {
      // Directories always come first
      if (a.is_dir && !b.is_dir) return -1;
      if (!a.is_dir && b.is_dir) return 1;

      let comparison = 0;
      switch (this.sortColumn) {
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'size':
          comparison = (a.size || 0) - (b.size || 0);
          break;
        case 'modified':
          comparison = (a.modified || '').localeCompare(b.modified || '');
          break;
      }
      return this.sortDirection === 'asc' ? comparison : -comparison;
    });
  }

  private renderFileList(): void {
    const listContainer = document.getElementById('ftp-file-list');
    if (!listContainer) return;

    // Keep the drop overlay
    const dropOverlay = document.getElementById('ftp-drop-overlay');

    if (this.files.length === 0) {
      listContainer.innerHTML = `
        ${dropOverlay ? dropOverlay.outerHTML : ''}
        <div style="text-align: center; padding: 40px; color: var(--text-secondary);">
          Empty directory
        </div>
      `;
      if (dropOverlay) this.attachDragDropListeners();
      return;
    }

    const fileItemsHtml = this.files.map(file => `
      <div class="ftp-file-item" data-name="${file.name}" data-is-dir="${file.is_dir}" style="
        display: flex;
        align-items: center;
        padding: 8px 12px;
        cursor: pointer;
        border-radius: 4px;
        color: #FFFFFF;
        transition: background 0.15s;
      " title="${file.permissions ? file.permissions + ' ' : ''}${file.is_dir ? 'Directory' : 'File'}">
        <span style="margin-right: 8px; flex-shrink: 0;">${file.is_dir ? '📁' : this.getFileIcon(file.name)}</span>
        <span style="flex: 2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #FFFFFF;" title="${file.name}">${file.name}</span>
        <span style="flex: 1; text-align: right; color: var(--text-secondary); font-size: 12px;">
          ${file.is_dir ? '-' : this.formatSize(file.size)}
        </span>
        <span style="flex: 1; text-align: right; color: var(--text-secondary); font-size: 12px;">
          ${file.modified || ''}
        </span>
        <div class="file-actions" style="display: none; gap: 4px; margin-left: 8px; flex-shrink: 0;">
          ${file.is_dir ? '' : '<button class="btn-preview" title="Preview">👁</button>'}
          ${file.is_dir ? '' : '<button class="btn-download" title="Download">⬇</button>'}
          <button class="btn-rename" title="Rename">✏</button>
          <button class="btn-delete" title="Delete">🗑</button>
        </div>
      </div>
    `).join('');

    listContainer.innerHTML = `
      ${dropOverlay ? dropOverlay.outerHTML : ''}
      ${fileItemsHtml}
    `;

    if (dropOverlay) this.attachDragDropListeners();

    // Add click handlers
    listContainer.querySelectorAll('.ftp-file-item').forEach(item => {
      const name = item.getAttribute('data-name')!;
      const isDir = item.getAttribute('data-is-dir') === 'true';

      item.addEventListener('mouseenter', () => {
        const actions = item.querySelector('.file-actions') as HTMLElement;
        if (actions) actions.style.display = 'flex';
      });

      item.addEventListener('mouseleave', () => {
        const actions = item.querySelector('.file-actions') as HTMLElement;
        if (actions) actions.style.display = 'none';
      });

      item.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        if (target.classList.contains('btn-download')) {
          e.stopPropagation();
          this.downloadFile(name);
        } else if (target.classList.contains('btn-preview')) {
          e.stopPropagation();
          this.previewFile(name);
        } else if (target.classList.contains('btn-rename')) {
          e.stopPropagation();
          this.renameFile(name, isDir);
        } else if (target.classList.contains('btn-delete')) {
          e.stopPropagation();
          this.deleteFile(name, isDir);
        } else if (isDir) {
          this.changeDirectory(name);
        }
      });

      // Double-click to open directories
      item.addEventListener('dblclick', () => {
        if (isDir) {
          this.changeDirectory(name);
        }
      });
    });
  }

  private getFileIcon(fileName: string): string {
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    const iconMap: Record<string, string> = {
      'txt': '📝', 'md': '📝', 'json': '📋', 'xml': '📋', 'yaml': '📋', 'yml': '📋',
      'js': '📜', 'ts': '📜', 'py': '📜', 'rs': '📜', 'java': '📜', 'c': '📜', 'cpp': '📜',
      'html': '🌐', 'htm': '🌐', 'css': '🎨',
      'jpg': '🖼', 'jpeg': '🖼', 'png': '🖼', 'gif': '🖼', 'bmp': '🖼', 'svg': '🖼',
      'pdf': '📕', 'doc': '📘', 'docx': '📘', 'xls': '📗', 'xlsx': '📗', 'ppt': '📙', 'pptx': '📙',
      'zip': '📦', 'tar': '📦', 'gz': '📦', 'bz2': '📦', '7z': '📦', 'rar': '📦',
      'mp3': '🎵', 'mp4': '🎬', 'avi': '🎬', 'mov': '🎬', 'wav': '🎵', 'flac': '🎵',
      'exe': '⚙', 'sh': '⚙', 'bat': '⚙', 'cmd': '⚙',
    };
    return iconMap[ext] || '📄';
  }

  private async changeDirectory(dirName: string): Promise<void> {
    if (this.sessionId === null) return;

    try {
      // For SFTP, just update the path locally
      if (this.isSftp) {
        this.currentPath = this.currentPath === '/' ? `/${dirName}` : `${this.currentPath}/${dirName}`;
        this.updateBreadcrumbs();
        await this.refresh();
        return;
      }
      
      // For FTP, use the change directory command
      const newPath = await invoke<string>('ftp_change_directory', {
        id: this.sessionId,
        path: dirName,
      });
      this.currentPath = newPath;
      this.updateBreadcrumbs();
      await this.refresh();
    } catch (error) {
      this.showError(`Failed to change directory: ${error}`);
    }
  }

  private async downloadFile(fileName: string): Promise<void> {
    if (this.sessionId === null) return;

    const startTime = Date.now();
    const transferId = `download-${fileName}`;
    
    try {
      this.updateStatus(`Downloading ${fileName}...`);
      this.showProgress(transferId, fileName, 0, 100, 0);
      
      const cmd = this.isSftp ? 'sftp_download_file' : 'ftp_download_file';
      const remotePath = this.isSftp ? `${this.currentPath}/${fileName}` : fileName;
      const data = await invoke<number[]>(cmd, {
        id: this.sessionId,
        remotePath,
      });

      // Convert to blob and download
      const blob = new Blob([new Uint8Array(data)]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      const duration = (Date.now() - startTime) / 1000;
      const speed = data.length / duration;
      this.updateStatus(`Downloaded ${fileName} (${this.formatSize(speed)}/s)`);
      this.hideProgress(transferId);
    } catch (error) {
      this.hideProgress(transferId);
      this.showError(`Download failed: ${error}`);
    }
  }

  private async previewFile(fileName: string): Promise<void> {
    if (this.sessionId === null) return;

    try {
      this.updateStatus(`Loading preview for ${fileName}...`);
      const cmd = this.isSftp ? 'sftp_preview_file' : 'ftp_preview_file';
      const remotePath = this.isSftp ? `${this.currentPath}/${fileName}` : fileName;
      const content = await invoke<string>(cmd, {
        id: this.sessionId,
        remotePath,
        maxBytes: 8192,
      });

      this.showPreviewModal(fileName, content);
      this.updateStatus(`Preview loaded`);
    } catch (error) {
      this.showError(`Preview failed: ${error}`);
    }
  }

  private showPreviewModal(fileName: string, content: string): void {
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.8);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 40px;
    `;

    modal.innerHTML = `
      <div style="
        background: var(--bg-primary);
        color: var(--text-primary);
        border-radius: 8px;
        max-width: 800px;
        width: 100%;
        max-height: 80vh;
        display: flex;
        flex-direction: column;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
      ">
        <div style="
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 16px 20px;
          border-bottom: 1px solid var(--border-color);
          color: var(--text-primary);
        ">
          <h3 style="margin: 0; font-size: 16px; color: var(--text-primary);">👁 ${fileName}</h3>
          <button id="preview-close" style="background: none; border: none; font-size: 20px; cursor: pointer; color: var(--text-primary);">✕</button>
        </div>
        <div style="
          flex: 1;
          overflow: auto;
          padding: 20px;
          font-family: monospace;
          font-size: 13px;
          color: var(--text-primary);
          white-space: pre-wrap;
          word-break: break-all;
        ">${this.escapeHtml(content)}</div>
        <div style="
          padding: 12px 20px;
          border-top: 1px solid var(--border-color);
          text-align: right;
          color: var(--text-secondary);
          font-size: 12px;
        ">
          ${content.length >= 8192 ? 'Showing first 8KB. File may be truncated.' : `${this.formatSize(content.length)}`}
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });

    modal.querySelector('#preview-close')?.addEventListener('click', () => {
      modal.remove();
    });
  }

  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  private async renameFile(oldName: string, isDir: boolean): Promise<void> {
    if (this.sessionId === null) return;

    const newName = prompt(`Rename ${isDir ? 'folder' : 'file'} "${oldName}" to:`, oldName);
    if (!newName || newName === oldName) return;

    try {
      this.updateStatus(`Renaming ${oldName} to ${newName}...`);
      
      const cmd = this.isSftp ? 'sftp_rename' : 'ftp_rename';
      const oldPath = this.isSftp ? `${this.currentPath}/${oldName}` : oldName;
      const newPath = this.isSftp ? `${this.currentPath}/${newName}` : newName;
      
      await invoke(cmd, {
        id: this.sessionId,
        oldPath,
        newPath,
      });

      this.updateStatus(`Renamed to ${newName}`);
      await this.refresh();
    } catch (error) {
      this.showError(`Rename failed: ${error}`);
    }
  }

  private async uploadFile(): Promise<void> {
    if (this.sessionId === null) return;

    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = async (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (!files || files.length === 0) return;
      await this.uploadFiles(Array.from(files));
    };
    input.click();
  }

  private async uploadFiles(files: File[]): Promise<void> {
    if (this.sessionId === null) return;

    for (const file of files) {
      const startTime = Date.now();
      const transferId = `upload-${file.name}`;
      
      try {
        this.updateStatus(`Uploading ${file.name}...`);
        this.showProgress(transferId, file.name, 0, file.size, 0);

        const arrayBuffer = await file.arrayBuffer();
        const data = Array.from(new Uint8Array(arrayBuffer));

        const cmd = this.isSftp ? 'sftp_upload_file' : 'ftp_upload_file';
        const remotePath = this.isSftp ? `${this.currentPath}/${file.name}` : file.name;
        await invoke(cmd, {
          id: this.sessionId,
          remotePath,
          data,
        });

        const duration = (Date.now() - startTime) / 1000;
        const speed = data.length / duration;
        this.updateStatus(`Uploaded ${file.name} (${this.formatSize(speed)}/s)`);
        this.hideProgress(transferId);
      } catch (error) {
        this.hideProgress(transferId);
        this.showError(`Upload failed for ${file.name}: ${error}`);
      }
    }

    await this.refresh();
  }

  private showProgress(id: string, fileName: string, loaded: number, total: number, speed: number): void {
    const container = document.getElementById('ftp-progress-container');
    if (!container) return;

    this.transferProgress.set(id, {
      fileName,
      loaded,
      total,
      speed,
      startTime: Date.now(),
    });

    this.updateProgressDisplay();
    container.style.display = 'block';
  }

  private hideProgress(id: string): void {
    this.transferProgress.delete(id);
    this.updateProgressDisplay();
    
    if (this.transferProgress.size === 0) {
      const container = document.getElementById('ftp-progress-container');
      if (container) container.style.display = 'none';
    }
  }

  private updateProgressDisplay(): void {
    const container = document.getElementById('ftp-progress-container');
    if (!container) return;

    const items = Array.from(this.transferProgress.entries()).map(([id, progress]) => {
      const percent = Math.round((progress.loaded / progress.total) * 100);
      const speedText = progress.speed > 0 ? ` (${this.formatSize(progress.speed)}/s)` : '';
      return `
        <div style="margin-bottom: 4px; color: var(--text-secondary);">
          <div style="display: flex; justify-content: space-between; font-size: 11px;">
            <span>${progress.fileName}</span>
            <span>${percent}%${speedText}</span>
          </div>
          <div style="background: var(--border-color); height: 4px; border-radius: 2px; overflow: hidden;">
            <div style="background: var(--accent-primary); height: 100%; width: ${percent}%; transition: width 0.3s;"></div>
          </div>
        </div>
      `;
    });

    container.innerHTML = items.join('');
  }

  private async deleteFile(name: string, isDir: boolean): Promise<void> {
    if (this.sessionId === null) return;
    if (!confirm(`Delete ${isDir ? 'folder' : 'file'} "${name}"?`)) return;

    try {
      const path = this.isSftp ? `${this.currentPath}/${name}` : name;
      if (isDir) {
        const cmd = this.isSftp ? 'sftp_remove_directory' : 'ftp_remove_directory';
        await invoke(cmd, {
          id: this.sessionId,
          path,
        });
      } else {
        const cmd = this.isSftp ? 'sftp_delete_file' : 'ftp_delete_file';
        await invoke(cmd, {
          id: this.sessionId,
          path,
        });
      }
      this.updateStatus(`Deleted ${name}`);
      await this.refresh();
    } catch (error) {
      this.showError(`Delete failed: ${error}`);
    }
  }

  private async createDirectory(): Promise<void> {
    if (this.sessionId === null) return;

    const name = prompt('New folder name:');
    if (!name) return;

    try {
      const cmd = this.isSftp ? 'sftp_make_directory' : 'ftp_make_directory';
      const path = this.isSftp ? `${this.currentPath}/${name}` : name;
      await invoke(cmd, {
        id: this.sessionId,
        path,
      });
      this.updateStatus(`Created folder ${name}`);
      await this.refresh();
    } catch (error) {
      this.showError(`Failed to create folder: ${error}`);
    }
  }

  private formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  private updateStatus(message: string): void {
    const status = this.container.querySelector('.ftp-status');
    if (status) {
      status.textContent = message;
    }
  }

  private showError(message: string): void {
    const listContainer = document.getElementById('ftp-file-list');
    if (listContainer) {
      listContainer.innerHTML = `
        <div style="text-align: center; padding: 40px; color: #f14c4c;">
          ${message}
        </div>
      `;
    }
    this.updateStatus('Error');
  }
}
