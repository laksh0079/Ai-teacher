/* ==========================================================================
   1. API Configuration & Service Module
   Change API_BASE_URL here when deploying or moving to a different port.
   ========================================================================== */
const API_BASE_URL = "http://127.0.0.1:8000";

const api = {
    /**
     * Check whether the FastAPI backend is reachable.
     * Endpoint: GET /
     */
    async checkHealth() {
        const response = await fetch(`${API_BASE_URL}/`, {
            method: "GET"
        });

        if (!response.ok) {
            throw new Error(`Backend returned status ${response.status}`);
        }

        return response.json();
    },

    /**
     * Upload a PDF file to the backend.
     * Endpoint: POST /upload-pdf
     * Uses FormData with field name "file" (do not set Content-Type manually).
     */
    async uploadPdf(file) {
        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch(`${API_BASE_URL}/upload-pdf`, {
            method: "POST",
            body: formData
        });

        const data = await safeParseJson(response);

        if (!response.ok) {
            const errorMessage =
                (data && (data.detail || data.message)) ||
                `Upload failed (status ${response.status}).`;
            throw new Error(errorMessage);
        }

        return data;
    },

    /**
     * Submit a question to the backend.
     * Endpoint: POST /ask
     */
    async askQuestion(question) {
        const response = await fetch(`${API_BASE_URL}/ask`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ question })
        });

        const data = await safeParseJson(response);

        if (!response.ok) {
            const errorMessage =
                (data && (data.detail || data.message)) ||
                `Request failed (status ${response.status}).`;
            throw new Error(errorMessage);
        }

        return data;
    }
};

/**
 * Safely parse JSON responses so non-JSON server errors don't crash the UI.
 */
async function safeParseJson(response) {
    try {
        return await response.json();
    } catch {
        return null;
    }
}

/* ==========================================================================
   2. Application State
   ========================================================================== */
const state = {
    selectedFile: null,
    isPdfUploaded: false,
    uploadedFileName: "",
    isUploading: false,
    isAsking: false
};

/* ==========================================================================
   3. DOM Elements
   ========================================================================== */
const backendStatusEl = document.getElementById("backend-status");
const pdfStatusBadgeEl = document.getElementById("pdf-status-badge");
const pdfStatusTextEl = document.getElementById("pdf-status-text");

const dropZoneEl = document.getElementById("drop-zone");
const pdfInputEl = document.getElementById("pdf-input");
const filePreviewEl = document.getElementById("file-preview");
const selectedFileNameEl = document.getElementById("selected-file-name");
const selectedFileSizeEl = document.getElementById("selected-file-size");
const uploadBtnEl = document.getElementById("upload-btn");
const uploadBtnTextEl = document.getElementById("upload-btn-text");
const uploadSpinnerEl = document.getElementById("upload-spinner");
const uploadFeedbackEl = document.getElementById("upload-feedback");

const askFormEl = document.getElementById("ask-form");
const askHelperTextEl = document.getElementById("ask-helper-text");
const questionInputEl = document.getElementById("question-input");
const askBtnEl = document.getElementById("ask-btn");
const askBtnTextEl = document.getElementById("ask-btn-text");
const askSpinnerEl = document.getElementById("ask-spinner");
const askFeedbackEl = document.getElementById("ask-feedback");

const answerSectionEl = document.getElementById("answer-section");
const sourcePageBadgeEl = document.getElementById("source-page-badge");
const displayedQuestionEl = document.getElementById("displayed-question");
const displayedAnswerEl = document.getElementById("displayed-answer");

/* ==========================================================================
   4. Helper Functions
   ========================================================================== */
function formatFileSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isValidPdf(file) {
    if (!file) return false;
    const hasPdfMime = file.type === "application/pdf";
    const hasPdfExtension = file.name.toLowerCase().endsWith(".pdf");
    return hasPdfMime || hasPdfExtension;
}

function showFeedback(element, message, type) {
    element.textContent = message;
    element.className = `feedback feedback-${type}`;
}

function clearFeedback(element) {
    element.textContent = "";
    element.className = "feedback hidden";
}

function setUploadingState(isUploading) {
    state.isUploading = isUploading;
    uploadBtnEl.disabled = isUploading;
    uploadBtnTextEl.textContent = isUploading ? "Uploading..." : "Upload PDF";
    uploadSpinnerEl.classList.toggle("hidden", !isUploading);
}

function setAskingState(isAsking) {
    state.isAsking = isAsking;
    askBtnEl.disabled = isAsking || !state.isPdfUploaded;
    questionInputEl.disabled = isAsking || !state.isPdfUploaded;
    askBtnTextEl.textContent = isAsking ? "Thinking..." : "Ask";
    askSpinnerEl.classList.toggle("hidden", !isAsking);
}

function unlockQuestionSection(fileName) {
    state.isPdfUploaded = true;
    state.uploadedFileName = fileName;

    pdfStatusBadgeEl.className = "doc-status doc-status-ready";
    pdfStatusTextEl.textContent = `Ready: ${fileName}`;

    questionInputEl.disabled = false;
    askBtnEl.disabled = false;
    askHelperTextEl.textContent = `Ask any question based on "${fileName}".`;
}

/* ==========================================================================
   5. Event Handlers
   ========================================================================== */
function handleFileSelection(file) {
    clearFeedback(uploadFeedbackEl);

    if (!file) return;

    if (!isValidPdf(file)) {
        state.selectedFile = null;
        filePreviewEl.classList.add("hidden");
        showFeedback(
            uploadFeedbackEl,
            "Please select a valid PDF file (.pdf).",
            "error"
        );
        return;
    }

    state.selectedFile = file;
    selectedFileNameEl.textContent = file.name;
    selectedFileSizeEl.textContent = formatFileSize(file.size);
    filePreviewEl.classList.remove("hidden");
}

async function handlePdfUpload() {
    if (!state.selectedFile || state.isUploading) return;

    clearFeedback(uploadFeedbackEl);
    setUploadingState(true);

    try {
        await api.uploadPdf(state.selectedFile);
        showFeedback(
            uploadFeedbackEl,
            `"${state.selectedFile.name}" uploaded and indexed successfully.`,
            "success"
        );
        unlockQuestionSection(state.selectedFile.name);
    } catch (error) {
        const message =
            error.message === "Failed to fetch"
                ? "Could not reach the backend server. Make sure FastAPI is running on http://127.0.0.1:8000."
                : error.message;
        showFeedback(uploadFeedbackEl, message, "error");
    } finally {
        setUploadingState(false);
    }
}

async function handleQuestionSubmit(event) {
    event.preventDefault();

    if (!state.isPdfUploaded || state.isAsking) return;

    const question = questionInputEl.value.trim();
    clearFeedback(askFeedbackEl);

    if (!question) {
        showFeedback(
            askFeedbackEl,
            "Please enter a question before submitting.",
            "error"
        );
        questionInputEl.focus();
        return;
    }

    setAskingState(true);
    showFeedback(
        askFeedbackEl,
        "Searching your PDF for the best answer...",
        "info"
    );

    try {
        const data = await api.askQuestion(question);
        clearFeedback(askFeedbackEl);

        const answerText =
            data && typeof data.answer === "string" ? data.answer.trim() : "";

        if (!answerText) {
            answerSectionEl.classList.add("hidden");
            showFeedback(
                askFeedbackEl,
                "No relevant answer was found in the uploaded PDF. Try rephrasing your question.",
                "error"
            );
            return;
        }

        displayedQuestionEl.textContent = data.question || question;
        const html = marked.parse(answerText);
        displayedAnswerEl.innerHTML = DOMPurify.sanitize(html);

        renderMathInElement(displayedAnswerEl, {
            delimiters: [
                { left: "$$", right: "$$", display: true },
                { left: "$", right: "$", display: false },
                { left: "\\(", right: "\\)", display: false },
                { left: "\\[", right: "\\]", display: true }
            ],
            throwOnError: false
        });

        if (data.source_page !== undefined && data.source_page !== null) {
            sourcePageBadgeEl.textContent = `Source: Page ${data.source_page}`;
            sourcePageBadgeEl.classList.remove("hidden");
        } else {
            sourcePageBadgeEl.classList.add("hidden");
        }

        answerSectionEl.classList.remove("hidden");
    } catch (error) {
        const message =
            error.message === "Failed to fetch"
                ? "Could not connect to the backend. Check that FastAPI is running and CORS is enabled."
                : error.message;
        showFeedback(askFeedbackEl, message, "error");
    } finally {
        setAskingState(false);
    }
}

/* ==========================================================================
   6. Initialization & Event Listeners
   ========================================================================== */

async function initBackendCheck() {
    try {
        await api.checkHealth();
        backendStatusEl.textContent = "API Online";
        backendStatusEl.className = "status-pill status-online";
    } catch {
        backendStatusEl.textContent = "API Offline";
        backendStatusEl.className = "status-pill status-offline";
    }
}

// Click or keyboard activation on drop zone opens file picker
dropZoneEl.addEventListener("click", () => pdfInputEl.click());
dropZoneEl.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        pdfInputEl.click();
    }
});

// File input change (mobile & desktop picker)
pdfInputEl.addEventListener("change", event => {
    const file = event.target.files[0];
    handleFileSelection(file);
});

// Drag-and-drop events
["dragenter", "dragover"].forEach(eventName => {
    dropZoneEl.addEventListener(eventName, event => {
        event.preventDefault();
        dropZoneEl.classList.add("drag-over");
    });
});

["dragleave", "drop"].forEach(eventName => {
    dropZoneEl.addEventListener(eventName, event => {
        event.preventDefault();
        dropZoneEl.classList.remove("drag-over");
    });
});

dropZoneEl.addEventListener("drop", event => {
    const file = event.dataTransfer.files[0];
    handleFileSelection(file);
});

// Upload and Ask actions
uploadBtnEl.addEventListener("click", handlePdfUpload);
askFormEl.addEventListener("submit", handleQuestionSubmit);

// Run health check on load
initBackendCheck();
