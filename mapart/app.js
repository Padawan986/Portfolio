(function () {
  const MAX_BYTES = 4 * 1024 * 1024;
  const MAX_DIMENSION = 2048;
  const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/bmp'];
  const UPLOAD_URL = 'https://litterbox.catbox.moe/resources/internals/api.php';
  const EXPIRY = '12h';

  const drop = document.getElementById('drop');
  const fileInput = document.getElementById('fileInput');
  const previewBox = document.getElementById('previewBox');
  const previewImg = document.getElementById('previewImg');
  const previewName = document.getElementById('previewName');
  const previewSize = document.getElementById('previewSize');
  const message = document.getElementById('message');
  const uploadBtn = document.getElementById('uploadBtn');
  const result = document.getElementById('result');
  const commandText = document.getElementById('commandText');
  const resultInfo = document.getElementById('resultInfo');
  const copyBtn = document.getElementById('copyBtn');
  const resetBtn = document.getElementById('resetBtn');

  document.getElementById('year').textContent = new Date().getFullYear();

  let selectedFile = null;
  let objectUrl = null;

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  }

  function showError(text) {
    message.textContent = text;
    message.className = 'message error';
    message.hidden = false;
  }

  function clearError() {
    message.hidden = true;
    message.textContent = '';
  }

  function reset() {
    selectedFile = null;
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
    fileInput.value = '';
    previewBox.hidden = true;
    previewImg.src = '';
    result.hidden = true;
    uploadBtn.disabled = true;
    uploadBtn.textContent = 'Bild hochladen';
    clearError();
  }

  async function selectFile(file) {
    reset();
    if (!file) return;
    clearError();
    result.hidden = true;

    if (!ALLOWED_TYPES.includes(file.type)) {
      showError('Nur PNG, JPG, GIF oder BMP sind erlaubt.');
      return;
    }
    if (file.size > MAX_BYTES) {
      showError('Die Bilddatei ist zu groß (maximal 4 MB).');
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const w = bitmap.width;
      const h = bitmap.height;
      bitmap.close();
      if (w > MAX_DIMENSION || h > MAX_DIMENSION) {
        showError('Bild zu groß! Maximal 2048 × 2048 Pixel.');
        return;
      }
    } catch {
      showError('Die Datei ist kein gültiges Bild.');
      return;
    }

    selectedFile = file;
    objectUrl = URL.createObjectURL(file);
    previewImg.src = objectUrl;
    previewName.textContent = file.name;
    previewSize.textContent = formatSize(file.size);
    previewBox.hidden = false;
    uploadBtn.disabled = false;
  }

  drop.addEventListener('click', () => fileInput.click());
  drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('drag');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      selectFile(e.dataTransfer.files[0]);
    }
  });
  fileInput.addEventListener('change', () => selectFile(fileInput.files && fileInput.files[0]));

  uploadBtn.addEventListener('click', async () => {
    if (!selectedFile) return;
    clearError();
    result.hidden = true;
    uploadBtn.disabled = true;
    uploadBtn.innerHTML = '<span class="loader"></span>Wird hochgeladen ...';

    try {
      const form = new FormData();
      form.append('reqtype', 'fileupload');
      form.append('time', EXPIRY);
      form.append('fileToUpload', selectedFile, 'mapart.png');

      const response = await fetch(UPLOAD_URL, { method: 'POST', body: form });
      if (!response.ok) {
        throw new Error('Upload fehlgeschlagen (HTTP ' + response.status + ').');
      }
      const url = (await response.text()).trim();
      if (!/^https:\/\/\S+$/.test(url)) {
        throw new Error('Ungültige Antwort des Upload-Dienstes. Bitte erneut versuchen.');
      }

      commandText.textContent = '/getmap url ' + url;
      resultInfo.textContent = 'Direktlink: ' + url + ' · gültig für 12 Stunden';
      result.hidden = false;
      copyBtn.textContent = 'Kopieren';
    } catch (err) {
      showError(err.message || 'Upload fehlgeschlagen. Bitte erneut versuchen.');
    } finally {
      uploadBtn.disabled = false;
      uploadBtn.textContent = 'Bild hochladen';
    }
  });

  copyBtn.addEventListener('click', async () => {
    const text = commandText.textContent;
    try {
      await navigator.clipboard.writeText(text);
      copyBtn.textContent = 'Kopiert ✓';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(commandText);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copyBtn.textContent = 'Markiert – Strg+C';
    }
    setTimeout(() => { copyBtn.textContent = 'Kopieren'; }, 2500);
  });

  resetBtn.addEventListener('click', reset);
})();
