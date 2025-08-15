let isPaused = false;
function togglePause() {
  const pauseBtn = document.getElementById("pauseButton");
  if (!isPaused) {
    isPaused = true;
    document.getElementById("listeningLabel").textContent = "Paused...";
    document.getElementById("listeningLabel").style.display = "block";
    pauseBtn.textContent = "Unpause";
    giveFeedback({ text: "Paused...", speak: true });
  } else {
    isPaused = false;
    document.getElementById("listeningLabel").textContent = "Listening...";
    pauseBtn.textContent = "Pause";
    giveFeedback({ text: "Resumed listening.", speak: true });
  }
}
// 🔄 Redo Last Entry
function redoLastEntry() {
  if (entries.length === 0) {
    giveFeedback({ text: "No entries to redo.", speak: true });
    return;
  }
  const removed = entries.shift();
  renderEntries();
  giveFeedback({ text: `Last entry removed: ${removed.prefix}${String(entries.length + 1).padStart(3, '0')}, ${removed.value}`, speak: true });
}
let recognition;
let entries = [];
let pendingFeedback = null;
let isManualStop = false; // 🌐 Global flag

const outputBox = document.getElementById("output");
const statusLabel = document.getElementById("statusLabel");
let tessaVoice = null;

function initializeVoices() {
  const populateVoices = () => {
    const voices = speechSynthesis.getVoices();
    if (voices.length) {
      tessaVoice =
        voices.find(v => v.name.includes("Tessa Enhanced")) ||
        voices.find(v => v.name === "Tessa") ||
        voices.find(v => v.lang === "en-US" && v.name.toLowerCase().includes("female")) ||
        voices[0];
    } else {
      setTimeout(populateVoices, 100);
    }
  };
  populateVoices();
}

if ("speechSynthesis" in window) {
  speechSynthesis.onvoiceschanged = initializeVoices;
  setTimeout(() => {
    if (!tessaVoice) initializeVoices();
  }, 500);
}

// 🎧 Dictation Start
function startDictation() {

  const startBtn = document.getElementById("startButton");
  const stopBtn = document.getElementById("stopButton");

  startBtn.textContent = "Listening...";
  startBtn.style.color = "#aaa";
  stopBtn.style.color = "#007BFF";

  // If recognition exists and is running, abort before starting a new one
  if (recognition) {
    try {
      recognition.abort();
    } catch (e) {
      console.warn('Recognition abort error:', e);
    }
    recognition = null;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = false;

  recognition.onstart = () => {
    console.log('Speech recognition started');
    giveFeedback({ text: "Listening..." });
  };

  recognition.onend = () => {
    console.log('Speech recognition ended');
    // If paused, restart recognition to keep listening for unpause
    if (isPaused) {
      setTimeout(() => {
        if (recognition) recognition.start();
        document.getElementById("listeningLabel").textContent = "Paused...";
      }, 300);
      return;
    }
    giveFeedback({ text: "Stopped", speak: false });
    pendingFeedback = null;
  };

  recognition.onresult = function(event) {
    console.log('Speech recognition result:', event);
    var raw = event.results[event.results.length - 1][0].transcript.trim().toLowerCase();
    if (isPaused) {
      // Voice command to unpause
      const unpauseCommands = ["unpause", "resume", "continue"];
      if (unpauseCommands.includes(raw)) {
        isPaused = false;
        document.getElementById("listeningLabel").textContent = "Listening...";
        document.getElementById("pauseButton").textContent = "Pause";
        giveFeedback({ text: "Resumed listening.", speak: true });
        return;
      }
      // Ignore all other input while paused
      return;
    }

    // Voice command for Redo Last Value
    const redoCommands = [
      "redo last value",
      "redo",
      "undo",
      "remove last"
    ];
    if (redoCommands.includes(raw)) {
      redoLastEntry();
      giveFeedback({ text: "Redo Last Value activated by voice.", speak: true });
      return;
    }

    const wordMap = {
      "zero": "0", "one": "1", "two": "2", "three": "3", "four": "4",
      "five": "5", "six": "6", "seven": "7", "eight": "8", "nine": "9"
    };
    if (wordMap[raw]) raw = wordMap[raw];

    const num = parseFloat(raw);
    if (!isNaN(num)) {
      const prefix = getPrefix();
      entries.unshift({ prefix, value: num });
      renderEntries();
      console.log("✅ Logged value:", num);
      setTimeout(() => {
        giveFeedback({ text: `Captured ${num}`, speak: true });
      }, 500);
    } else {
      console.log("❌ Unrecognized:", raw);
      giveFeedback({ text: `Unrecognized input: ${raw}`, speak: true });
    }
  };

  recognition.onerror = function(event) {
    console.error('Speech recognition error:', event);
    if (event.error === "aborted" && isManualStop) {
      isManualStop = false;
      return;
    }
    giveFeedback({ text: `Error: ${event.error}`, speak: true });
  };

  recognition.start();

  const unit = document.getElementById("unitSelect").value;
  giveFeedback({ text: `Units set to ${unit}.`, speak: true });

}

// 🛑 Dictation Stop
function stopDictation() {
  isManualStop = true;

  const startBtn = document.getElementById("startButton");
  const stopBtn = document.getElementById("stopButton");

  startBtn.textContent = "Start Voice Entry";
  startBtn.style.color = "#007BFF";    // Reset to blue
  stopBtn.style.color = "#aaa";        // Reset to light gray

  if (recognition) {
    recognition.abort();
    recognition = null;
    pendingFeedback = null;
  }
}

// 📋 Render Entries (🔥 fixed!)
function renderEntries() {
  const lines = entries.map((entry, i) =>
    `${entry.prefix}${String(entries.length - i).padStart(3, '0')}, ${entry.value}`);
  outputBox.value = lines.join("\n");
}

// 📎 Copy to Clipboard
function copyToClipboard() {
  const units = document.getElementById("unitSelect").value;
  const raw = outputBox.value;
  const header = document.getElementById("headerField").value || "";
  const notes = document.getElementById("notesBox").value || "";

  const timestamp = new Date().toLocaleString("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).replace(",", "");

  const sanitized = raw
    .replace(/https?:\/\/\S+/gi, "[link removed]")
    .replace(/:/g, "꞉")
    .replace(/,/g, ", ");

  const output =
    header.trim() + "\n\n" +
    `Timestamp꞉ ${timestamp} EDT\n` +
    `Units꞉ ${units}\n\n` +
    (notes ? "Notes꞉ " + notes.trim() + "\n\n" : "") +
    "--- Measurements ---\n" +
    sanitized;

  navigator.clipboard.writeText(output)
    .then(() => alert("Copied with timestamp, header, and notes"))
    .catch(err => alert("Failed to copy: " + err));
}

// 🗑️ Reset Entries
function resetText() {
  const confirmReset = confirm("Are you sure you want to clear all entries?");
  if (confirmReset) {
    entries = [];
    pendingFeedback = null;
    outputBox.value = "";
    giveFeedback({ text: "Entries cleared", speak: true });
  }
}

// 🔊 Feedback Synth
function giveFeedback({ text = "", speak = false }) {
  console.log("🔊 Feedback triggered:", text, "Speak:", speak);

  if (!speak || !window.speechSynthesis) return;

  if (!tessaVoice) {
    console.warn("⚠️ Tessa voice not ready, retrying...");
    setTimeout(() => giveFeedback({ text, speak }), 250);
    return;
  }

  if (speechSynthesis.speaking || speechSynthesis.pending) {
    console.log("🛑 Cancelling previous speech...");
    speechSynthesis.cancel();
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = tessaVoice;
  utterance.rate = 1.1;

  console.log("🗣️ Using voice:", tessaVoice.name);
  speechSynthesis.speak(utterance);
}

// 🧪 Voice Test
function testVoice() {
  giveFeedback({ text: "Test voice is now working.", speak: true });
}

// ⚙️ Get Prefix
function getPrefix() {
  const input = document.getElementById("prefixField");
  return input && input.value ? input.value.trim().toUpperCase() : "D";
}

window.addEventListener("DOMContentLoaded", () => {
  document.getElementById("prefixField").addEventListener("change", () => {
    const newPrefix = getPrefix();
    giveFeedback({ text: `Prefix updated to ${newPrefix}`, speak: true });
  });
});

document.addEventListener("DOMContentLoaded", () => {
  const stopBtn = document.getElementById("stopButton");
  stopBtn.style.color = "#aaa";
});

//Create Email
document.getElementById("emailButton").addEventListener("click", function() {
  const subject = encodeURIComponent("Voice Log Entry");
  const body = encodeURIComponent(pendingFeedback?.text || "No log captured.");
  
  const mailtoLink = `mailto:?subject=${subject}&body=${body}`;
  window.location.href = mailtoLink;
});