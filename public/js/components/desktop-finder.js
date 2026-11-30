import { escapeHtml, formatBytes, formatDate } from '../utils/format.js';
import { mediaThumbnail, mediaPreview } from './media-preview.js';

const folderIcon = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 7a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v10H2V7Z" fill="#49a8e8"/><path d="M2 9h20" stroke="#8fd3ff" stroke-width="1.5"/></svg>';
export function fileKind(entry) {
  if (entry.type === 'folder') return 'Folder';
  const ext = entry.name.split('.').pop().toLowerCase();
  if (/^(jpg|jpeg|png|gif|webp|avif|apng)$/.test(ext)) return `${ext.toUpperCase()} image`;
  if (/^(mp4|mov|webm|ogg|ogv)$/.test(ext)) return `${ext.toUpperCase()} video`;
  if (/^(mp3|wav|aac|flac|m4a)$/.test(ext)) return `${ext.toUpperCase()} audio`;
  return `${ext.toUpperCase()} file`;
}
export function sortEntries(entries, field, direction) {
  return [...entries].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    let result;
    if (field === 'size') result = (a.size || 0) - (b.size || 0);
    else if (field === 'date') result = (Date.parse(a.uploadedAt) || 0) - (Date.parse(b.uploadedAt) || 0);
    else result = (field === 'kind' ? fileKind(a) : a.name).localeCompare(field === 'kind' ? fileKind(b) : b.name, undefined, { numeric: true, sensitivity: 'base' });
    return result * direction;
  });
}
export function createDesktopFinder(api) {
  const get = id => document.getElementById(id);
  const list = get('fileList');
  const menu = get('fileContextMenu');
  const quickLook = get('quickLook');
  const panel = get('previewPanel');
  const explorer = get('explorerBody');
  const mediaQuery = window.matchMedia('(min-width: 641px)');
  const search = get('searchInput');
  let contents = { folder: '', folders: [], files: [], query: '' };
  let entries = [], selection = new Set(), anchor = 0;
  let sortField = 'name', direction = 1, view = 'list', inspector = true;
  let lastFolder = null, sidebarRequest = 0, activeQuickLook = null, menuTrigger = null;
  try { view = localStorage.getItem('share-finder-view') === 'icons' ? 'icons' : 'list'; } catch {}
  const key = e => `${e.type}:${e.path}`;
  const selected = () => entries.filter(e => selection.has(key(e)));

  function syncSelection() {
    const chosen = selected();
    api.onSelection(chosen);
    const singleFile = chosen.length === 1 && chosen[0].type === 'file';
    get('copySelectedBtn').disabled = !singleFile;
    get('quickLookBtn').disabled = !singleFile;
    list.querySelectorAll('.finder-item').forEach(row => {
      const yes = selection.has(row.dataset.key);
      row.classList.toggle('selected', yes);
      row.setAttribute('aria-selected', String(yes));
    });
    get('finderStatus').textContent = `${entries.length} item${entries.length === 1 ? '' : 's'}${chosen.length ? ` · ${chosen.length} selected` : ''}${contents.query ? ' matching search' : ''}`;
    if (chosen.length === 1 && chosen[0].type === 'file') api.onPreview(chosen[0]);
    else if (chosen.length === 1) {
      get('previewFrame').innerHTML = `<div class="inspector-folder">${folderIcon}</div>`;
      get('previewName').textContent = chosen[0].name;
      get('previewMeta').textContent = `Folder · /${chosen[0].path}`;
    } else {
      api.onClearPreview();
      if (chosen.length > 1) {
        get('previewName').textContent = `${chosen.length} items selected`;
        get('previewMeta').textContent = `${formatBytes(chosen.reduce((sum, entry) => sum + (entry.size || 0), 0))} in selected files`;
      }
    }
    explorer.classList.toggle('preview-open', inspector);
    panel.classList.toggle('open', inspector);
  }

  function choose(index, event = {}) {
    const entry = entries[index];
    if (!entry) return;
    if (event.shiftKey) {
      if (!event.metaKey && !event.ctrlKey) selection.clear();
      entries.slice(Math.min(anchor, index), Math.max(anchor, index) + 1).forEach(e => selection.add(key(e)));
    } else if (event.metaKey || event.ctrlKey) {
      if (selection.has(key(entry))) selection.delete(key(entry)); else selection.add(key(entry));
      anchor = index;
    } else { selection = new Set([key(entry)]); anchor = index; }
    list.dataset.activeKey = key(entry);
    syncSelection();
    const rows = [...list.querySelectorAll('.finder-item')];
    rows.forEach(row => row.removeAttribute('id'));
    if (rows[index]) { rows[index].id = 'finder-active-item'; list.setAttribute('aria-activedescendant', 'finder-active-item'); }
  }

  function openEntry(entry) {
    if (!entry) return;
    if (entry.type === 'folder') api.onNavigate(entry.path);
    else showQuickLook(entry);
  }
  function showQuickLook(entry = selected()[0]) {
    if (!entry || entry.type !== 'file') return;
    activeQuickLook = entry;
    get('quickLookTitle').textContent = entry.name;
    get('quickLookMedia').innerHTML = mediaPreview(entry.name, entry.url);
    get('quickLookSize').textContent = `${fileKind(entry)} · ${formatBytes(entry.size || 0)}`;
    if (!quickLook.open) quickLook.showModal();
  }
  function closeQuickLook() { quickLook.close(); }
  quickLook.addEventListener('close', () => { get('quickLookMedia').replaceChildren(); activeQuickLook = null; });
  get('closeQuickLook').addEventListener('click', closeQuickLook);
  get('quickLookBtn').addEventListener('click', () => showQuickLook());
  get('copySelectedBtn').addEventListener('click', () => { const entry = selected()[0]; if (entry?.url) api.onCopy(entry.url).catch(() => {}); });
  get('quickLookShare').addEventListener('click', async () => {
    if (!activeQuickLook) return;
    try {
      if (navigator.share) await navigator.share({ title: activeQuickLook.name, url: activeQuickLook.url });
      else await api.onCopy(activeQuickLook.url);
    } catch (error) { if (error.name !== 'AbortError') api.onStatus('Could not share. Try Copy link.', 'error'); }
  });
  get('quickLookCopy').addEventListener('click', () => { if (activeQuickLook) api.onCopy(activeQuickLook.url).catch(() => {}); });

  async function updateSidebar() {
    const request = ++sidebarRequest;
    try {
      const response = await fetch('/folders', { headers: { Authorization: `Bearer ${api.token}` } });
      if (!response.ok) return;
      const folders = await response.json();
      if (request !== sidebarRequest) return;
      const target = get('sidebarFolders');
      target.replaceChildren();
      for (const folder of [...folders].sort((a,b) => String(a).localeCompare(String(b), undefined, {numeric:true}))) {
        const path = typeof folder === 'string' ? folder : folder.path;
        if (!path) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'sidebar-folder';
        button.style.paddingLeft = `${12 + Math.min(path.split('/').length - 1, 4) * 12}px`;
        button.innerHTML = `${folderIcon}<span>${escapeHtml(path.split('/').pop())}</span>`;
        button.title = path;
        if (path === contents.folder) button.setAttribute('aria-current', 'page');
        button.addEventListener('click', () => api.onNavigate(path));
        target.appendChild(button);
      }
    } catch { /* Folder browsing remains available in the main pane. */ }
  }

  function paint() {
    const query = (contents.query || '').trim().toLowerCase();
    entries = sortEntries([
      ...contents.folders.map(e => ({ ...e, type: 'folder' })),
      ...(contents.folder ? contents.files : []).map(e => ({ ...e, type: 'file' })),
    ].filter(e => !query || e.name.toLowerCase().includes(query)), sortField, direction);
    selection = new Set([...selection].filter(k => entries.some(e => key(e) === k)));
    list.className = `file-list finder-files view-${view}`;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Files and folders');
    list.setAttribute('aria-multiselectable', 'true');
    list.tabIndex = 0;
    list.removeAttribute('aria-activedescendant');
    list.replaceChildren();
    if (view === 'list') {
      const header = document.createElement('div');
      header.className = 'finder-columns';
      for (const [field, label] of [['name','Name'],['kind','Kind'],['size','Size'],['date','Date added']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = `${label}${sortField === field ? direction === 1 ? ' ⌃' : ' ⌄' : ''}`;
        button.setAttribute('aria-label', `Sort by ${label}${sortField === field ? direction === 1 ? ', ascending' : ', descending' : ''}`);
        button.addEventListener('click', () => { direction = sortField === field ? -direction : 1; sortField = field; paint(); list.focus(); });
        header.appendChild(button);
      }
      list.appendChild(header);
    }
    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `<p>${query ? 'No matching items' : contents.folder ? 'This folder is empty' : 'Your library starts here'}</p><span>${query ? 'Try another search.' : contents.folder ? 'Drop media here or choose Upload.' : 'Choose New Folder to get started.'}</span>`;
      list.appendChild(empty);
    }
    entries.forEach((entry, index) => {
      const row = document.createElement('div');
      row.className = 'finder-item';
      row.dataset.key = key(entry);
      row.tabIndex = -1;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-label', `${entry.name}, ${fileKind(entry)}`);
      row.innerHTML = `<div class="finder-name"><span class="finder-thumbnail">${entry.type === 'folder' ? folderIcon : mediaThumbnail(entry.name, entry.url)}</span><span class="finder-filename">${escapeHtml(entry.name)}</span></div><span class="finder-kind">${escapeHtml(fileKind(entry))}</span><span class="finder-size">${entry.type === 'folder' ? '—' : formatBytes(entry.size || 0)}</span><span class="finder-date">${entry.type === 'folder' ? '—' : formatDate(entry.uploadedAt)}</span>`;
      row.addEventListener('click', event => { choose(index,event); list.focus({preventScroll:true}); });
      row.addEventListener('dblclick', () => openEntry(entry));
      row.addEventListener('contextmenu', event => {
        event.preventDefault();
        if (!selection.has(key(entry))) choose(index);
        menuTrigger = list;
        menu.hidden = false;
        const singleFile = selected().length === 1 && entry.type === 'file';
        menu.querySelector('[data-file-action="open"]').disabled = selected().length !== 1;
        menu.querySelector('[data-file-action="copy"]').disabled = !singleFile;
        menu.querySelector('[data-file-action="quicklook"]').disabled = !singleFile;
        menu.style.left = `${Math.max(8, Math.min(event.clientX, window.innerWidth - 208))}px`;
        menu.style.top = `${Math.max(8, Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 8))}px`;
        menu.querySelector('button:not(:disabled)').focus();
      });
      list.appendChild(row);
    });
    get('fileCount').textContent = '';
    get('listViewBtn').setAttribute('aria-pressed', String(view === 'list'));
    get('iconViewBtn').setAttribute('aria-pressed', String(view === 'icons'));
    get('libraryHome').setAttribute('aria-current', contents.folder ? 'false' : 'page');
    syncSelection();
  }

  list.addEventListener('click', event => {
    if (event.target === list) { selection.clear(); syncSelection(); }
  });
  list.addEventListener('keydown', event => {
    if (!mediaQuery.matches || event.target !== list) return;
    const chosen = selected();
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault(); selection = new Set(entries.map(key)); syncSelection();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || (view === 'icons' && ['ArrowLeft','ArrowRight'].includes(event.key))) {
      event.preventDefault();
      const current = entries.findIndex(e => key(e) === list.dataset.activeKey);
      const next = current < 0 ? 0 : Math.max(0,Math.min(entries.length-1,current + (['ArrowDown','ArrowRight'].includes(event.key) ? 1 : -1)));
      choose(next,event); list.dataset.activeKey = entries[next] ? key(entries[next]) : '';
      const row = [...list.querySelectorAll('.finder-item')][next];
      if (row) { row.scrollIntoView({block:'nearest'}); row.id='finder-active-item'; list.querySelectorAll('.finder-item').forEach(other=>{if(other!==row)other.removeAttribute('id');});list.setAttribute('aria-activedescendant',row.id); }
    } else if (event.key === 'Enter' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'o')) {
      event.preventDefault(); if(chosen.length===1)openEntry(chosen[0]);
    } else if (event.code === 'Space') { event.preventDefault(); event.stopPropagation(); if(chosen.length===1)showQuickLook(); }
    else if (event.key === 'Escape') { selection.clear(); syncSelection(); }
    else if ((event.metaKey || event.ctrlKey) && event.key === 'Backspace') { event.preventDefault(); api.onDelete(); }
  });
  function hideMenu() { menu.hidden = true; }
  document.addEventListener('click', event => { if(!menu.contains(event.target))hideMenu(); });
  window.addEventListener('resize', hideMenu);
  menu.addEventListener('keydown', event => {
    const items=[...menu.querySelectorAll('button:not(:disabled)')];const index=items.indexOf(document.activeElement);
    if (event.key==='Escape') { hideMenu(); menuTrigger?.focus(); }
    if (['ArrowDown','ArrowUp'].includes(event.key)) {event.preventDefault();items[(index+(event.key==='ArrowDown'?1:items.length-1))%items.length].focus();}
    if(event.key==='Tab')hideMenu();
  });
  menu.addEventListener('click', event => {
    const action = event.target.closest('[data-file-action]');
    if (!action || action.disabled) return;
    hideMenu(); const entry=selected()[0];
    if(action.dataset.fileAction==='open')openEntry(entry);
    if(action.dataset.fileAction==='quicklook')showQuickLook(entry);
    if(action.dataset.fileAction==='copy' && entry?.url)api.onCopy(entry.url).catch(()=>{});
    if(action.dataset.fileAction==='delete')api.onDelete();
  });
  document.addEventListener('keydown', event => {
    if (!mediaQuery.matches || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable) return;
    if (quickLook.open) { if(event.code==='Space'){event.preventDefault();closeQuickLook();} return; }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase()==='f') {event.preventDefault();search.focus();}
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase()==='n') {event.preventDefault();api.onNewFolder();}
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase()==='c') {const entry=selected()[0];if(selected().length===1&&entry?.url){event.preventDefault();api.onCopy(entry.url).catch(()=>{});}}
    if ((event.metaKey || event.ctrlKey) && event.key==='[') {event.preventDefault();api.onBack();}
    if ((event.metaKey || event.ctrlKey) && event.key===']') {event.preventDefault();api.onForward();}
  });
  for (const [id,mode] of [['listViewBtn','list'],['iconViewBtn','icons']]) get(id).addEventListener('click',()=>{
    view=mode;try{localStorage.setItem('share-finder-view',mode);}catch{}paint();
  });
  get('inspectorBtn').addEventListener('click',()=>{inspector=!inspector;get('inspectorBtn').setAttribute('aria-pressed',String(inspector));syncSelection();});
  get('libraryHome').addEventListener('click',()=>api.onNavigate(''));
  get('sidebarNewFolder').addEventListener('click',()=>api.onNewFolder());
  mediaQuery.addEventListener('change',()=>{hideMenu();if(quickLook.open)closeQuickLook();});
  return {
    quickLook: showQuickLook,
    render(next) {
      if(lastFolder!==next.folder){selection.clear();anchor=0;delete list.dataset.activeKey;lastFolder=next.folder;hideMenu();if(quickLook.open)closeQuickLook();}
      const refreshSidebar = contents.folders !== next.folders || contents.folder !== next.folder || sidebarRequest === 0;
      contents=next;paint();if(refreshSidebar)updateSidebar();
    },
  };
}
