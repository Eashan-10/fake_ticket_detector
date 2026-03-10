let currentMode = 'ticket';
let selectedFile = null;

// Set init timestamp
const initTsElement = document.getElementById('initTs');
if (initTsElement) initTsElement.textContent = now();

function now() {
    const d = new Date();
    return d.toLocaleTimeString('en-GB', { hour12: false }) + '.' +
        String(d.getMilliseconds()).padStart(3, '0');
}

function addLog(msg, type = 'inf') {
    const el = document.createElement('div');
    el.className = `log-entry log-${type}`;
    el.innerHTML = `<span class="ts">${now()}</span><span class="msg">${msg}</span>`;
    const container = document.getElementById('logEntries');
    if (container) {
        container.appendChild(el);
        container.scrollTop = container.scrollHeight;
    }
}

function setMode(mode) {
    currentMode = mode;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    const activeTab = document.querySelector(`[data-mode="${mode}"]`);
    if (activeTab) activeTab.classList.add('active');

    const dropZone = document.getElementById('dropZone');
    const label = dropZone.querySelector('.drop-text strong');
    const hint = dropZone.querySelector('.drop-text span');

    if (mode === 'pass') {
        label.textContent = 'Upload Pass Image';
        hint.textContent = 'OCR WILL EXTRACT ALL PASS DATA — PNG, JPG, WEBP';
        addLog('Mode switched → PASS verification (image scan)', 'inf');
    } else {
        label.textContent = 'Upload Ticket Image';
        hint.textContent = 'DRAG & DROP OR CLICK TO BROWSE — PNG, JPG, WEBP';
        addLog('Mode switched → TICKET verification', 'inf');
    }

    resetForm(true);
}

function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    loadFile(file);
}

function loadFile(file) {
    selectedFile = file;
    const reader = new FileReader();
    reader.onload = ev => {
        document.getElementById('previewImg').src = ev.target.result;
        document.getElementById('previewFilename').textContent = `FILE: ${file.name}  |  SIZE: ${(file.size / 1024).toFixed(1)} KB`;
        document.getElementById('previewWrap').style.display = 'block';
        document.getElementById('dropZone').style.display = 'none';
        addLog(`Image loaded: ${file.name}`, 'inf');
    };
    reader.readAsDataURL(file);
}

function removeFile() {
    selectedFile = null;
    document.getElementById('fileInput').value = '';
    document.getElementById('previewWrap').style.display = 'none';
    document.getElementById('dropZone').style.display = 'flex';
    addLog('Image removed.', 'inf');
}

// Drag and drop
const dz = document.getElementById('dropZone');
if (dz) {
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drag-over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
    dz.addEventListener('drop', e => {
        e.preventDefault(); dz.classList.remove('drag-over');
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) loadFile(file);
    });
}

const scanMessages = [
    'INITIALIZING OCR ENGINE...',
    'PREPROCESSING IMAGE...',
    'EXTRACTING TEXT REGIONS...',
    'PARSING TICKET ID...',
    'QUERYING DATABASE...',
    'VALIDATING ROUTE DATA...',
    'CHECKING EXPIRY...',
    'FINALIZING RESULT...',
];

function runScan() {
    if (!selectedFile) {
        const label = currentMode === 'pass' ? 'pass' : 'ticket';
        addLog(`ERROR: No image provided for ${label} scan.`, 'err');
        flashPanel();
        return;
    }

    addLog(`Scan initiated — mode: ${currentMode.toUpperCase()}`, 'inf');

    document.getElementById('formArea').style.display = 'none';
    document.getElementById('resultCard').style.display = 'none';
    const overlay = document.getElementById('scanningOverlay');
    overlay.style.display = 'flex';

    let msgIndex = 0;
    const statusEl = document.getElementById('scanStatusText');

    const msgTimer = setInterval(() => {
        if (msgIndex < scanMessages.length) {
            statusEl.textContent = scanMessages[msgIndex];
            addLog(scanMessages[msgIndex].toLowerCase(), 'inf');
            msgIndex++;
        }
    }, 350);

    const formData = new FormData();
    formData.append('image', selectedFile); 
    formData.append('mode', currentMode);

    const endpoint = 'http://127.0.0.1:5000/scan-and-verify';

    setTimeout(() => {
        clearInterval(msgTimer);

        fetch(endpoint, { method: 'POST', body: formData })
            .then(r => {
                console.log("Response Status:", r.status);
                return r.json();
            })
            .then(data => {
                console.log("Data from Backend:", data);
                showResult(data);
            })
            .catch((error) => {
                console.error('Connection Error:', error);
                addLog('ERROR: Could not connect to Python backend.', 'err');
                // Hide overlay if it fails so user isn't stuck
                overlay.style.display = 'none';
                document.getElementById('formArea').style.display = 'block';
            });

    }, (scanMessages.length * 350) + 400);
}

function showResult(data) {
    const overlay = document.getElementById('scanningOverlay');
    overlay.style.display = 'none';

    const card = document.getElementById('resultCard');
    const isValid = data.status === 'valid';
    const isInvalid = data.status === 'invalid';

    card.className = 'result-card ' + (isValid ? 'valid' : isInvalid ? 'invalid' : 'warn');
    card.style.display = 'block';

    document.getElementById('resultIcon').textContent = isValid ? '✓' : '✕';
    document.getElementById('resultVerdict').textContent = isValid ? 'GENUINE' : 'FLAGGED';
    document.getElementById('resultMessage').textContent = data.message || '';

    const dataGrid = document.getElementById('resultData');
    dataGrid.innerHTML = '';

    if (data.extracted) {
        Object.entries(data.extracted).forEach(([k, v]) => {
            const row = document.createElement('div');
            row.className = 'data-row';
            row.innerHTML = `<label style="color:#aaa; font-size: 12px; text-transform: uppercase;">${k.replace(/_/g, ' ')}</label>
                             <div style="color:white; font-family: monospace;">${v}</div>`;
            dataGrid.appendChild(row);
        });
    }

    addLog(
        `Scan complete → ${data.status.toUpperCase()} — ${data.message}`,
        isValid ? 'ok' : 'err'
    );
}

function flashPanel() {
    const panel = document.querySelector('.panel');
    if (panel) {
        panel.style.borderColor = '#ff2d55';
        panel.style.boxShadow = '0 0 20px rgba(255,45,85,0.2)';
        setTimeout(() => {
            panel.style.borderColor = '';
            panel.style.boxShadow = '';
        }, 600);
    }
}

function resetForm(silent = false) {
    selectedFile = null;
    document.getElementById('fileInput').value = '';
    document.getElementById('previewWrap').style.display = 'none';
    document.getElementById('dropZone').style.display = 'flex';
    document.getElementById('formArea').style.display = 'block';
    document.getElementById('scanningOverlay').style.display = 'none';
    document.getElementById('resultCard').style.display = 'none';
    if (!silent) addLog('Form reset. Ready for new scan.', 'inf');
}

/* ── CAMERA LOGIC ── */
let cameraStream = null;
let capturedBlob = null;
let currentSource = 'upload';

function switchSource(src) {
    currentSource = src;
    document.getElementById('srcUploadBtn').classList.toggle('active', src === 'upload');
    document.getElementById('srcCameraBtn').classList.toggle('active', src === 'camera');
    if (src === 'camera') {
        openCamera();
    }
}

function openCamera() {
    const modal = document.getElementById('cameraModal');
    modal.classList.add('open');
    const errEl = document.getElementById('cameraErrorMsg');
    errEl.style.display = 'none';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showCameraError('Camera API not supported.');
        return;
    }

    const constraints = {
        video: { facingMode: { ideal: 'environment' } }
    };

    navigator.mediaDevices.getUserMedia(constraints)
        .then(stream => {
            cameraStream = stream;
            const video = document.getElementById('cameraVideo');
            video.srcObject = stream;
            video.style.display = 'block';
            document.getElementById('cameraCanvas').style.display = 'none';
            document.getElementById('captureBtn').style.display = '';
            document.getElementById('retakeBtn').style.display = 'none';
            document.getElementById('useCaptureBtn').style.display = 'none';
        })
        .catch(err => {
            showCameraError('Camera access denied.');
        });
}

function showCameraError(msg) {
    const errEl = document.getElementById('cameraErrorMsg');
    errEl.textContent = '⚠ ' + msg;
    errEl.style.display = 'block';
}

function captureFrame() {
    const video = document.getElementById('cameraVideo');
    const canvas = document.getElementById('cameraCanvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);

    video.style.display = 'none';
    canvas.style.display = 'block';
    document.getElementById('captureBtn').style.display = 'none';
    document.getElementById('retakeBtn').style.display = '';
    document.getElementById('useCaptureBtn').style.display = '';

    canvas.toBlob(blob => { capturedBlob = blob; }, 'image/jpeg');
}

function useCapture() {
    if (!capturedBlob) return;
    const file = new File([capturedBlob], `cam_${Date.now()}.jpg`, { type: 'image/jpeg' });
    closeCamera();
    loadFile(file);
}

function closeCamera() {
    if (cameraStream) cameraStream.getTracks().forEach(t => t.stop());
    document.getElementById('cameraModal').classList.remove('open');
}