import { escapeHtml, formatBytes, formatMobileDate } from '../utils/format.js';
import { mediaThumbnail } from './media-preview.js';
import { sortEntries } from './desktop-finder.js';

const folderIcon = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 7a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v10H2V7Z" fill="#49a8e8"/><path d="M2 9h20" stroke="#8fd3ff" stroke-width="1.5"/></svg>';
const moreIcon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>';
export function createMobileFinder(api) {
  const get = id => document.getElementById(id);
  const list = get('fileList');
  const sheet = get('mobileFileActions');
  let contents, entries = [], view = 'list', sort = 'name', selectMode = false, actionEntry = null;
  try {
    view = localStorage.getItem('share-mobile-view') === 'grid' ? 'grid' : 'list';
    const savedSort = localStorage.getItem('share-mobile-sort');
    if (['name','newest','oldest','size','kind'].includes(savedSort)) sort = savedSort;
  } catch {}
  get('mobileSort').value = sort;
  const key = entry => `${entry.type}:${entry.path}`;
  function save(key, value) { try { localStorage.setItem(key, value); } catch {} }

  function updateSelection(mode = selectMode) {
    selectMode = mode;
    const selected = api.getSelection();
    get('mobileDoneBtn').hidden = !mode;
    get('mobileActions').classList.toggle('selection-active', mode);
    get('mobileBrowseBtn').hidden = mode;
    get('mobileUploadBtn').hidden = mode;
    get('mobileSelectAll').hidden = !mode;
    get('mobileDeleteBtn').hidden = !mode;
    get('mobileDeleteBtn').disabled = !selected.size;
    get('mobileItemCount').textContent = mode ? `${selected.size} selected` : `${entries.length} item${entries.length === 1 ? '' : 's'}`;
    get('mobileSelectAll').textContent = entries.length && entries.every(e => selected.has(key(e))) ? 'Deselect all' : 'Select all';
    list.querySelectorAll('.ios-item').forEach(row => {
      const yes = selected.has(row.dataset.key);
      row.classList.toggle('selected', yes);
      row.classList.toggle('selection-mode', mode);
      row.querySelector('.ios-open').setAttribute('aria-label', `${mode ? yes ? 'Deselect' : 'Select' : 'Open'} ${row.dataset.name}`);
      if (mode) row.querySelector('.ios-open').setAttribute('aria-pressed',String(yes));
      else row.querySelector('.ios-open').removeAttribute('aria-pressed');
    });
    if (contents) get('mobileUploadBtn').disabled = !contents.folder;
  }
  function openEntry(entry) {
    if (entry.type === 'folder') api.onNavigate(entry.path);
    else api.onPreview(entry);
  }
  function openActions(entry) {
    actionEntry = entry;
    get('mobileSheetTitle').textContent = entry.name;
    sheet.querySelector('[data-sheet-action="copy"]').hidden = entry.type !== 'file';
    sheet.showModal();
  }
  function paint() {
    if (!contents) return;
    const query = (contents.query || '').trim().toLowerCase();
    const field = ['newest','oldest'].includes(sort) ? 'date' : sort;
    entries = sortEntries([
      ...contents.folders.map(e => ({...e,type:'folder'})),
      ...(contents.folder ? contents.files : []).map(e => ({...e,type:'file'})),
    ].filter(e => !query || e.name.toLowerCase().includes(query)),field,['newest','size'].includes(sort) ? -1 : 1);
    list.className = `file-list ios-files ios-${view}`;
    ['role','aria-label','aria-multiselectable','aria-activedescendant','tabindex'].forEach(attr=>list.removeAttribute(attr));
    list.replaceChildren();
    get('mobileLocation').textContent = contents.folder ? 'On Share' : 'Folders';
    get('fileCount').textContent = '';
    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'ios-empty';
      empty.innerHTML = `${folderIcon}<h2>${query ? 'No Results' : contents.folder ? 'Empty Folder' : 'No Folders Yet'}</h2><p>${query ? 'Try a different search.' : contents.folder ? 'Tap Upload to add media.' : 'Create a folder from the ••• menu.'}</p>`;
      list.appendChild(empty);
    }
    entries.forEach(entry => {
      const row = document.createElement('div');
      row.className = 'ios-item';
      row.dataset.key = key(entry);
      row.dataset.name = entry.name;
      const metadata = entry.type === 'folder' ? 'Folder' : `${formatBytes(entry.size || 0)} · ${formatMobileDate(entry.uploadedAt)}`;
      row.innerHTML = `<button class="ios-open" type="button"><span class="ios-check" aria-hidden="true">✓</span><span class="ios-thumbnail">${entry.type === 'folder' ? folderIcon : mediaThumbnail(entry.name,entry.url)}</span><span class="ios-info"><span class="ios-name">${escapeHtml(entry.name)}</span><span class="ios-meta">${escapeHtml(metadata)}</span></span>${entry.type === 'folder' ? '<span class="ios-chevron" aria-hidden="true">›</span>' : ''}</button><button class="ios-more" type="button" aria-label="Actions for ${escapeHtml(entry.name)}">${moreIcon}</button>`;
      row.querySelector('.ios-open').addEventListener('click',()=>{
        if (selectMode) api.onToggleSelection(entry,row);
        else openEntry(entry);
      });
      row.querySelector('.ios-more').addEventListener('click',()=>openActions(entry));
      row.addEventListener('contextmenu',event=>{event.preventDefault();openActions(entry);});
      list.appendChild(row);
    });
    updateSelection();
  }
  get('mobileSort').addEventListener('change',event=>{
    sort=event.target.value;save('share-mobile-sort',sort);paint();
  });
  get('mobileBrowseBtn').addEventListener('click',()=>api.onNavigate(''));
  get('mobileUploadBtn').addEventListener('click',()=>api.onUpload());
  get('mobileDeleteBtn').addEventListener('click',()=>api.onDelete());
  get('mobileDoneBtn').addEventListener('click',()=>api.onToggleSelectMode());
  get('mobileSelectAll').addEventListener('click',()=>{
    const selected = api.getSelection();
    api.onSelectAll(entries.length && entries.every(e=>selected.has(key(e))) ? [] : entries);
  });
  sheet.addEventListener('click',event=>{
    const button=event.target.closest('[data-sheet-action]');
    if(!button)return;
    const entry=actionEntry,action=button.dataset.sheetAction;
    sheet.close();
    if(!entry || action==='cancel')return;
    if(action==='open')openEntry(entry);
    if(action==='copy')api.onCopy(entry.url).catch(()=>{});
    if(action==='select'){
      if(!selectMode)api.onToggleSelectMode();
      const row=[...list.querySelectorAll('.ios-item')].find(item=>item.dataset.key===key(entry));
      if(row && !api.getSelection().has(key(entry)))api.onToggleSelection(entry,row);
    }
    if(action==='delete') {if(!selectMode)api.onToggleSelectMode();api.onSelectAll([entry]);api.onDelete();}
  });
  return {
    render(next) {contents=next;selectMode=next.selectMode;paint();},
    updateSelection,
    setView(mode) {view=mode;save('share-mobile-view',mode);paint();},
  };
}
