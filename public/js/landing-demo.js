import { formatBytes } from './utils/format.js';

const browse = document.getElementById('demoBrowse');
const fileInput = document.getElementById('demoFile');
const urlInput = document.getElementById('demoUrl');
const status = document.getElementById('demoStatus');
const copy = document.getElementById('demoCopy');
let resetCopy;

function selectFile(file) {
  if (!file) return;
  if (!/^(image|audio|video)\//.test(file.type)) {
    status.textContent = 'Choose an image, audio file, or video.';
    return;
  }
  document.getElementById('demoName').textContent = file.name;
  document.getElementById('demoSize').textContent = `${formatBytes(file.size)} · Local file`;
  document.getElementById('demoFileStatus').textContent = 'Selected';
  // Reserved example domain: this is never a production share link.
  urlInput.value = `https://share.example/media/${encodeURIComponent(file.name)}`;
  copy.textContent = 'Copy link';
  clearTimeout(resetCopy);
  status.textContent = 'Example link ready. Nothing uploaded.';
}

browse.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  selectFile(fileInput.files[0]);
  fileInput.value = '';
});
for (const eventName of ['dragenter', 'dragover']) {
  browse.addEventListener(eventName, event => {
    event.preventDefault();
    browse.classList.add('dragging');
  });
}
for (const eventName of ['dragleave', 'drop']) {
  browse.addEventListener(eventName, event => {
    event.preventDefault();
    browse.classList.remove('dragging');
    if (eventName === 'drop') selectFile(event.dataTransfer.files[0]);
  });
}
// Prevent a dropped file outside the demo from navigating away from the page.
window.addEventListener('dragover', event => event.preventDefault());
window.addEventListener('drop', event => event.preventDefault());
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(urlInput.value);
    copy.textContent = 'Copied';
    status.textContent = 'Example link copied. No real file is shared.';
    clearTimeout(resetCopy);
    resetCopy = setTimeout(() => { copy.textContent = 'Copy link'; }, 2000);
  } catch {
    urlInput.focus();
    urlInput.select();
    status.textContent = 'Select and copy the example link.';
  }
});
