import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Flame,
  Gift,
  Leaf,
  Moon,
  Recycle,
  RefreshCcw,
  Sparkles,
  Sun,
  Trophy,
  Trash2,
  Upload,
  Utensils,
  Waves,
  X
} from "lucide-react";

const OPENAI_API_KEY = import.meta.env.VITE_OPENAI_API_KEY;

const GAME_STATE_KEY = "sortAndShore_gameState_v1";

const OPENAI_SYSTEM_PROMPT = `You are a waste sorting assistant for beach-area restaurants. When shown an image of a waste item, respond ONLY with a JSON object in this exact format — no markdown, no explanation, just raw JSON:
{
  "bin": "Compost" | "Recycling" | "Landfill" | "Reusable",
  "confidence": "high" | "medium" | "low",
  "reason": "One or two sentence plain-language explanation of why this item goes in that bin."
}`;

const tabs = [
  { id: "sort", label: "Sort", icon: Leaf },
  { id: "leaderboard", label: "Leaderboard", icon: Trophy },
  { id: "challenges", label: "Challenges", icon: Award },
  { id: "rewards", label: "Rewards", icon: Gift }
];

const binMeta = {
  Compost: {
    icon: Leaf,
    color: "var(--color-compost)",
    bg: "var(--color-compost-bg)"
  },
  Recycling: {
    icon: Recycle,
    color: "var(--color-recycling)",
    bg: "var(--color-recycling-bg)"
  },
  Landfill: {
    icon: Trash2,
    color: "var(--color-landfill)",
    bg: "var(--color-landfill-bg)"
  },
  Reusable: {
    icon: RefreshCcw,
    color: "var(--color-reusable)",
    bg: "var(--color-reusable-bg)"
  }
};

const basePointsByBin = {
  Compost: 10,
  Recycling: 8,
  Reusable: 12,
  Landfill: 2
};

const confidenceMultipliers = {
  high: 1,
  medium: 0.75,
  low: 0.5
};

const streakBonuses = {
  3: 15,
  7: 40,
  14: 100,
  30: 300
};

const demoRestaurants = [
  {
    name: "Pier Table",
    street: "Third Street Promenade",
    overall: 96,
    compost: 98,
    recycling: 94,
    landfill: 93,
    reusable: 88,
    badges: ["Compost", "Landfill"]
  },
  {
    name: "Kelp & Crust",
    street: "Third Street Promenade",
    overall: 92,
    compost: 95,
    recycling: 91,
    landfill: 89,
    reusable: 96,
    badges: ["Reusable", "Recycling"]
  },
  {
    name: "Sunset Noodle Bar",
    street: "Ocean Avenue",
    overall: 88,
    compost: 86,
    recycling: 93,
    landfill: 84,
    reusable: 91,
    badges: ["Recycling"]
  },
  {
    name: "Seaglass Taqueria",
    street: "Third Street Promenade",
    overall: 85,
    compost: 90,
    recycling: 84,
    landfill: 82,
    reusable: 87,
    badges: ["Compost"]
  },
  {
    name: "Boardwalk Bowls",
    street: "Main Street",
    overall: 82,
    compost: 88,
    recycling: 80,
    landfill: 79,
    reusable: 84,
    badges: ["Compost", "Reusable"]
  },
  {
    name: "Salt Air Deli",
    street: "Third Street Promenade",
    overall: 78,
    compost: 79,
    recycling: 77,
    landfill: 86,
    reusable: 73,
    badges: ["Landfill"]
  }
];

const leaderboardFilters = [
  { id: "overall", label: "Overall" },
  { id: "compost", label: "Compost" },
  { id: "recycling", label: "Recycling" },
  { id: "landfill", label: "Landfill" },
  { id: "reusable", label: "Reusable" }
];

const rewardMilestones = [
  { points: 50, label: "Free drink upgrade", icon: Utensils },
  { points: 100, label: "Free dessert", icon: Gift },
  { points: 150, label: "Free appetizer", icon: Sparkles },
  { points: 200, label: "Meal discount", icon: Award },
  { points: 300, label: "Free item", icon: Trophy }
];

const badgeDefinitions = [
  {
    id: "firstSort",
    name: "First Sort",
    condition: "Complete your first AI scan",
    description: "You sorted your first item with Sort & Shore.",
    icon: Leaf,
    color: "green",
    check: (state) => state.sortedTotal >= 1
  },
  {
    id: "compostKing",
    name: "Compost King",
    condition: "Sort 20 compost items",
    description: "You sorted 20 compost items correctly.",
    icon: Leaf,
    color: "green",
    check: (state) => state.sorted.Compost >= 20
  },
  {
    id: "recycleRanger",
    name: "Recycle Ranger",
    condition: "Sort 20 recycling items",
    description: "You sorted 20 recycling items.",
    icon: Recycle,
    color: "blue",
    check: (state) => state.sorted.Recycling >= 20
  },
  {
    id: "sortingStreak",
    name: "Sorting Streak",
    condition: "Reach a 7 day streak",
    description: "You kept sorting for 7 days in a row.",
    icon: Flame,
    color: "amber",
    check: (state) => state.streak.current >= 7
  },
  {
    id: "zeroWasteHero",
    name: "Zero Waste Hero",
    condition: "Sort 50 items without landfill",
    description: "You completed 50 non-landfill sorts in a row.",
    icon: Waves,
    color: "blue",
    check: (state) => state.sortedTotal >= 50 && state.noLandfillStreak >= 50
  },
  {
    id: "sustainabilityStar",
    name: "Sustainability Star",
    condition: "Earn 500 total points",
    description: "You earned 500 points from real scans.",
    icon: Sparkles,
    color: "green",
    check: (state) => state.totalPoints >= 500
  },
  {
    id: "legend",
    name: "Legend",
    condition: "Unlock every other badge",
    description: "You unlocked every other Sort & Shore badge.",
    icon: Trophy,
    color: "amber",
    check: (state) =>
      badgeDefinitions
        .filter((badge) => badge.id !== "legend")
        .every((badge) => state.earnedBadges[badge.id])
  }
];

function getInitialGameState() {
  return {
    totalPoints: 0,
    userLeaderboardScore: 74,
    history: [],
    streak: {
      current: 0,
      longest: 0,
      lastActiveDate: ""
    },
    sortedTotal: 0,
    sorted: {
      Compost: 0,
      Recycling: 0,
      Landfill: 0,
      Reusable: 0
    },
    noLandfillStreak: 0,
    earnedBadges: {},
    scansByDate: {},
    lastScan: {
      signature: "",
      timestamp: 0
    }
  };
}

function migrateGameState(raw) {
  const initial = getInitialGameState();
  if (!raw || typeof raw !== "object") return initial;

  return {
    ...initial,
    ...raw,
    streak: { ...initial.streak, ...(raw.streak || {}) },
    sorted: { ...initial.sorted, ...(raw.sorted || {}) },
    earnedBadges: raw.earnedBadges || {},
    scansByDate: raw.scansByDate || {},
    lastScan: { ...initial.lastScan, ...(raw.lastScan || {}) },
    history: Array.isArray(raw.history) ? raw.history : []
  };
}

function loadGameState() {
  try {
    return migrateGameState(JSON.parse(localStorage.getItem(GAME_STATE_KEY)));
  } catch {
    return getInitialGameState();
  }
}

function useGameState() {
  const [gameState, setGameState] = useState(loadGameState);

  useEffect(() => {
    localStorage.setItem(GAME_STATE_KEY, JSON.stringify(gameState));
  }, [gameState]);

  function updateGameState(result, scanSignature) {
    const { nextState, outcome } = calculateGameStateUpdate(
      gameState,
      result,
      scanSignature
    );

    if (nextState !== gameState) setGameState(nextState);
    return outcome;
  }

  return { gameState, updateGameState };
}

function calculateGameStateUpdate(previous, result, scanSignature) {
  const now = new Date();
  const today = formatDate(now);
  const time = now.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit"
  });
  const timestamp = now.getTime();
  const todayScanCount = previous.scansByDate[today] || 0;
  const isDuplicate =
    previous.lastScan.signature === scanSignature &&
    timestamp - previous.lastScan.timestamp < 10_000;

  const baseOutcome = {
    id: makeId(),
    bin: result.bin,
    confidence: result.confidence,
    previousTotal: previous.totalPoints,
    newTotal: previous.totalPoints,
    previousStreak: previous.streak.current,
    newStreak: previous.streak.current,
    basePts: 0,
    bonusPts: 0,
    firstScanBonus: 0,
    streakBonus: 0,
    totalAwarded: 0,
    unlockedBadges: [],
    status: "counted"
  };

  if (isDuplicate) {
    return {
      nextState: previous,
      outcome: { ...baseOutcome, status: "duplicate" }
    };
  }

  if (todayScanCount >= 50) {
    return {
      nextState: previous,
      outcome: { ...baseOutcome, status: "dailyLimit" }
    };
  }

  const isFirstScanToday = todayScanCount === 0;
  const nextStreak = getNextStreak(previous.streak, today);
  const firstScanBonus = isFirstScanToday ? 5 : 0;
  const streakBonus =
    isFirstScanToday && streakBonuses[nextStreak] ? streakBonuses[nextStreak] : 0;
  const basePts = Math.round(
    basePointsByBin[result.bin] * confidenceMultipliers[result.confidence]
  );
  const bonusPts = firstScanBonus + streakBonus;
  const totalAwarded = basePts + bonusPts;
  const nextSorted = {
    ...previous.sorted,
    [result.bin]: previous.sorted[result.bin] + 1
  };
  const nextStateBeforeBadges = {
    ...previous,
    totalPoints: previous.totalPoints + totalAwarded,
    userLeaderboardScore: previous.userLeaderboardScore + totalAwarded,
    history: [
      {
        id: makeId(),
        action: `Sorted ${result.bin} item`,
        detail: `${result.reason} — ${result.confidence} confidence`,
        pts: basePts,
        bonusPts,
        totalPts: totalAwarded,
        date: today,
        time,
        bin: result.bin
      },
      ...previous.history
    ].slice(0, 50),
    streak: {
      current: nextStreak,
      longest: Math.max(previous.streak.longest, nextStreak),
      lastActiveDate: today
    },
    sortedTotal: previous.sortedTotal + 1,
    sorted: nextSorted,
    noLandfillStreak:
      result.bin === "Landfill" ? 0 : previous.noLandfillStreak + 1,
    scansByDate: {
      ...previous.scansByDate,
      [today]: todayScanCount + 1
    },
    lastScan: {
      signature: scanSignature,
      timestamp
    }
  };
  const { nextState, unlockedBadges } =
    applyBadgeUnlocks(nextStateBeforeBadges, today);

  return {
    nextState,
    outcome: {
      ...baseOutcome,
      previousTotal: previous.totalPoints,
      newTotal: nextState.totalPoints,
      previousStreak: previous.streak.current,
      newStreak: nextState.streak.current,
      basePts,
      bonusPts,
      firstScanBonus,
      streakBonus,
      totalAwarded,
      unlockedBadges,
      status: "counted"
    }
  };
}

function applyBadgeUnlocks(state, today) {
  const earnedBadges = { ...state.earnedBadges };
  const unlockedBadges = [];

  for (const badge of badgeDefinitions) {
    if (!earnedBadges[badge.id] && badge.check({ ...state, earnedBadges })) {
      earnedBadges[badge.id] = today;
      unlockedBadges.push({ ...badge, earnedDate: today });
    }
  }

  return {
    nextState: { ...state, earnedBadges },
    unlockedBadges
  };
}

function getNextStreak(streak, today) {
  if (streak.lastActiveDate === today) return streak.current;
  if (streak.lastActiveDate === getYesterday(today)) {
    return streak.current + 1;
  }
  return 1;
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getYesterday(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() - 1);
  return formatDate(date);
}

function makeId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : String(Date.now());
}

async function getFileSignature(file) {
  try {
    if (typeof crypto === "undefined" || !crypto.subtle) {
      throw new Error("No browser digest support");
    }
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return `${file.name}-${file.size}-${file.lastModified}`;
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.split(",")[1] || "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function stripMarkdownFences(text) {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function validateSortResult(result) {
  const validBins = ["Compost", "Recycling", "Landfill", "Reusable"];
  const validConfidence = ["high", "medium", "low"];

  if (!validBins.includes(result.bin)) throw new Error("Invalid bin");
  if (!validConfidence.includes(result.confidence)) {
    throw new Error("Invalid confidence");
  }
  if (!result.reason || typeof result.reason !== "string") {
    throw new Error("Invalid reason");
  }

  return {
    bin: result.bin,
    confidence: result.confidence,
    reason: result.reason
  };
}

function friendlyOpenAiError(error) {
  if (error?.name === "TypeError") return "No connection — check your internet.";
  if (error?.message) return error.message;
  return "Couldn't read that item — try a clearer photo.";
}

async function classifyWasteImage(file) {
  if (!OPENAI_API_KEY || OPENAI_API_KEY.includes("TODO_REPLACE")) {
    throw new Error("Invalid API key — check your OpenAI key.");
  }

  const base64 = await fileToBase64(file);
  let response;

  try {
    response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: "gpt-4o",
        temperature: 0,
        max_tokens: 300,
        messages: [
          {
            role: "system",
            content: OPENAI_SYSTEM_PROMPT
          },
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: `data:${file.type || "image/jpeg"};base64,${base64}`,
                  detail: "low"
                }
              },
              {
                type: "text",
                text: "What bin does this item belong in?"
              }
            ]
          }
        ]
      })
    });
  } catch (error) {
    throw new Error(friendlyOpenAiError(error));
  }

  if (response.status === 401) {
    throw new Error("Invalid API key — check your OpenAI key.");
  }
  if (response.status === 429) {
    throw new Error("Too many requests — please wait a moment.");
  }
  if (response.status >= 500) {
    throw new Error("OpenAI is having issues — try again shortly.");
  }
  if (!response.ok) {
    throw new Error("Couldn't read that item — try a clearer photo.");
  }

  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Couldn't read that item — try a clearer photo.");
  }

  try {
    return validateSortResult(JSON.parse(stripMarkdownFences(content)));
  } catch {
    throw new Error("Couldn't read that item — try a clearer photo.");
  }
}

function App() {
  const [activeTab, setActiveTab] = useState("sort");
  const [theme, setTheme] = useState(() => {
    if (typeof document === "undefined") return "light";
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  });
  const [toasts, setToasts] = useState([]);
  const [badgeQueue, setBadgeQueue] = useState([]);
  const { gameState, updateGameState } = useGameState();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("sortAndShore_theme", theme);
  }, [theme]);

  function notify(message, tone = "neutral", placement = "bottom") {
    const id = makeId();
    setToasts((items) => [...items, { id, message, tone, placement }]);
    window.setTimeout(() => {
      setToasts((items) => items.filter((toast) => toast.id !== id));
    }, 3000);
  }

  function queueBadgeUnlocks(badgesToQueue) {
    if (!badgesToQueue.length) return;
    window.setTimeout(() => {
      setBadgeQueue((current) => [...current, ...badgesToQueue]);
    }, 500);
  }

  return (
    <>
      <style>{styles}</style>
      <div className="app-frame">
        <div className="app-shell">
          <Header
            theme={theme}
            onToggleTheme={() =>
              setTheme((current) => (current === "dark" ? "light" : "dark"))
            }
          />
          <main key={activeTab} className="content page-transition">
            {activeTab === "sort" && (
              <SortWaste
                gameState={gameState}
                updateGameState={updateGameState}
                notify={notify}
                queueBadgeUnlocks={queueBadgeUnlocks}
              />
            )}
            {activeTab === "leaderboard" && <Leaderboard gameState={gameState} />}
            {activeTab === "challenges" && <Badges gameState={gameState} />}
            {activeTab === "rewards" && <Rewards gameState={gameState} />}
          </main>
          <BottomNav activeTab={activeTab} onChange={setActiveTab} />
          <ToastStack toasts={toasts} />
          {badgeQueue.length > 0 && (
            <BadgeUnlockModal
              badge={badgeQueue[0]}
              onDismiss={() => setBadgeQueue((items) => items.slice(1))}
            />
          )}
        </div>
      </div>
    </>
  );
}

function Header({ theme, onToggleTheme }) {
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <header className="app-header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          🌊
        </span>
        <h1>Sort & Shore</h1>
      </div>
      <button
        className="icon-button"
        type="button"
        onClick={onToggleTheme}
        aria-label={
          theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
        }
      >
        <Icon size={20} />
      </button>
    </header>
  );
}

function SortWaste({ gameState, updateGameState, notify, queueBadgeUnlocks }) {
  const cameraInputRef = useRef(null);
  const uploadInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState(null);
  const [scanOutcome, setScanOutcome] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("idle");
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function selectFile(nextFile) {
    if (!nextFile) return;
    if (preview) URL.revokeObjectURL(preview);
    setFile(nextFile);
    setPreview(URL.createObjectURL(nextFile));
    setResult(null);
    setScanOutcome(null);
    setError("");
    setStatus("ready");
  }

  function handleInput(event) {
    selectFile(event.target.files?.[0]);
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files?.[0]);
  }

  function clearImage() {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview("");
    setResult(null);
    setScanOutcome(null);
    setError("");
    setStatus("idle");
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (uploadInputRef.current) uploadInputRef.current.value = "";
  }

  async function analyze() {
    if (!file) {
      notify("Choose a photo first.", "warning");
      return;
    }

    setStatus("loading");
    setError("");
    setResult(null);
    setScanOutcome(null);

    try {
      const signature = await getFileSignature(file);
      const classification = await classifyWasteImage(file);
      const outcome = updateGameState(classification, signature);

      setResult(classification);
      setScanOutcome(outcome);
      setStatus("success");

      if (outcome.status === "duplicate") {
        notify("Already counted this scan", "warning");
      } else if (outcome.status === "dailyLimit") {
        notify("Daily scan limit reached — come back tomorrow!", "warning");
      } else {
        notify(`+${outcome.totalAwarded} pts for ${classification.bin}`, "success");
        if (outcome.firstScanBonus) {
          notify("First scan today! +5 bonus pts", "success", "top");
        }
        queueBadgeUnlocks(outcome.unlockedBadges);
      }
    } catch (err) {
      const message = friendlyOpenAiError(err);
      setError(message);
      setStatus("error");
      notify(message, "error");
    }
  }

  return (
    <section className="screen sort-screen">
      <StreakWidget streak={gameState.streak.current} />

      <div
        className={`upload-zone ${isDragging ? "is-dragging" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {preview ? (
          <div className="preview-wrap">
            <img src={preview} alt="Selected waste item preview" />
            <button
              className="clear-preview"
              type="button"
              onClick={clearImage}
              aria-label="Clear selected photo"
            >
              <X size={18} />
            </button>
          </div>
        ) : (
          <button
            className="upload-empty"
            type="button"
            onClick={() => uploadInputRef.current?.click()}
          >
            <Leaf size={48} />
            <span>Point camera at an item</span>
            <small>or tap to upload a photo</small>
          </button>
        )}
      </div>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleInput}
        aria-hidden="true"
        tabIndex={-1}
        className="sr-only"
      />
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        onChange={handleInput}
        aria-hidden="true"
        tabIndex={-1}
        className="sr-only"
      />

      <div className="action-grid">
        <button
          className="secondary-button"
          type="button"
          onClick={() => cameraInputRef.current?.click()}
        >
          <Camera size={18} />
          Take Photo
        </button>
        <button
          className="secondary-button"
          type="button"
          onClick={() => uploadInputRef.current?.click()}
        >
          <Upload size={18} />
          Upload Image
        </button>
      </div>

      {status === "loading" ? (
        <LoadingAnalyze />
      ) : (
        <button className="primary-button" type="button" onClick={analyze}>
          Analyze Item
        </button>
      )}

      {error && <p className="form-error">{error}</p>}
      {result && (
        <>
          <ResultCard result={result} outcome={scanOutcome} onReset={clearImage} />
          {scanOutcome && <ScanStatsRow outcome={scanOutcome} />}
        </>
      )}
      {!result && status === "idle" && <SortEmptyState />}
    </section>
  );
}

function StreakWidget({ streak }) {
  const completedDots = Math.min(streak, 7);

  return (
    <div className="streak-card">
      <div className="streak-left">
        <span className="streak-icon">
          <Flame size={18} />
        </span>
        <div>
          <strong>{streak} day streak</strong>
          <span>{streak ? "Keep your shore score alive" : "Scan today to start"}</span>
        </div>
      </div>
      <div className="dot-row" aria-label={`${completedDots} of seven days completed`}>
        {Array.from({ length: 7 }).map((_, index) => (
          <span key={index} className={index < completedDots ? "dot active" : "dot"} />
        ))}
      </div>
    </div>
  );
}

function LoadingAnalyze() {
  return (
    <div className="loading-block" aria-live="polite">
      <div className="skeleton-line wide" />
      <span>Analyzing with GPT-4o...</span>
    </div>
  );
}

function ResultCard({ result, outcome, onReset }) {
  const meta = binMeta[result.bin];
  const Icon = meta.icon;
  const confidenceClass = `confidence ${result.confidence}`;
  const shouldFloat = outcome?.status === "counted" && outcome.totalAwarded > 0;

  return (
    <article
      className="result-card"
      style={{ "--bin-color": meta.color, "--bin-bg": meta.bg }}
    >
      {shouldFloat && (
        <FloatingPoints
          key={outcome.id}
          points={outcome.totalAwarded}
          streakBonus={outcome.streakBonus}
          color={meta.color}
        />
      )}
      <div className="result-head">
        <div className="result-icon">
          <Icon size={32} />
        </div>
        <div>
          <h2>{result.bin}</h2>
          <span className={confidenceClass}>
            {result.confidence === "high"
              ? "High confidence"
              : result.confidence === "medium"
                ? "Medium confidence"
                : "Low confidence"}
          </span>
          {result.confidence === "low" && (
            <small className="confidence-note">
              Image was unclear — try better lighting for full points
            </small>
          )}
        </div>
      </div>
      <p>{result.reason}</p>
      {result.bin === "Landfill" && (
        <p className="landfill-tip">
          Tip: reduce landfill waste by choosing compostable packaging next time.
        </p>
      )}
      {outcome?.status === "duplicate" && (
        <p className="muted-tip">Already counted this scan. No points added.</p>
      )}
      {outcome?.status === "dailyLimit" && (
        <p className="muted-tip">Daily scan limit reached. No points added.</p>
      )}
      <div className="card-divider" />
      <button className="ghost-button" type="button" onClick={onReset}>
        Sort another item <ChevronRight size={18} />
      </button>
    </article>
  );
}

function FloatingPoints({ points, streakBonus, color }) {
  return (
    <>
      <span className="floating-award primary" style={{ color }}>
        +{points} pts
      </span>
      {streakBonus > 0 && (
        <span className="floating-award streak">+{streakBonus} streak bonus!</span>
      )}
    </>
  );
}

function ScanStatsRow({ outcome }) {
  return (
    <div className="scan-stats-row">
      <div>
        <span>Total points</span>
        <strong>
          <AnimatedNumber value={outcome.newTotal} start={outcome.previousTotal} />
        </strong>
      </div>
      <div>
        <span>Current streak</span>
        <strong>
          <AnimatedNumber value={outcome.newStreak} start={outcome.previousStreak} />{" "}
          days 🔥
        </strong>
      </div>
    </div>
  );
}

function AnimatedNumber({ value, start }) {
  const [display, setDisplay] = useState(start ?? value);

  useEffect(() => {
    const from = start ?? display;
    const to = value;
    const duration = 600;
    const startedAt = performance.now();
    let frame;

    function tick(now) {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, start]);

  return display.toLocaleString();
}

function SortEmptyState() {
  return (
    <div className="empty-state">
      <svg viewBox="0 0 180 120" role="img" aria-label="Sorting bins illustration">
        <rect x="24" y="44" width="34" height="48" rx="8" />
        <rect x="73" y="30" width="34" height="62" rx="8" />
        <rect x="122" y="52" width="34" height="40" rx="8" />
        <path d="M36 35h10m39-13h10m39 21h10M22 94h136" />
      </svg>
      <strong>Ready when the next item lands.</strong>
      <span>Take a photo or upload an image to get a bin recommendation.</span>
    </div>
  );
}

function Leaderboard({ gameState }) {
  const [filter, setFilter] = useState("overall");
  const [expanded, setExpanded] = useState("You");

  const ranked = useMemo(() => {
    const userEntry = {
      name: "You",
      street: "Live scan score",
      overall: gameState.userLeaderboardScore,
      compost: Math.min(100, 74 + gameState.sorted.Compost * 2),
      recycling: Math.min(100, 72 + gameState.sorted.Recycling * 2),
      landfill: Math.max(40, 86 - gameState.sorted.Landfill),
      reusable: Math.min(100, 76 + gameState.sorted.Reusable * 3),
      badges: ["Live", "You"],
      isUser: true
    };

    return [userEntry, ...demoRestaurants].sort((a, b) => b[filter] - a[filter]);
  }, [filter, gameState]);

  return (
    <section className="screen leaderboard-screen">
      <div className="section-header">
        <span>Third Street Promenade</span>
        <h2>Sustainability Rankings</h2>
      </div>

      <div className="chip-row" role="tablist" aria-label="Leaderboard filters">
        {leaderboardFilters.map((item) => (
          <button
            key={item.id}
            className={filter === item.id ? "chip active" : "chip"}
            type="button"
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="restaurant-list">
        {ranked.map((restaurant, index) => (
          <RestaurantCard
            key={restaurant.name}
            restaurant={restaurant}
            rank={index + 1}
            activeMetric={filter}
            expanded={expanded === restaurant.name}
            onToggle={() =>
              setExpanded((current) =>
                current === restaurant.name ? "" : restaurant.name
              )
            }
          />
        ))}
      </div>
    </section>
  );
}

function RestaurantCard({ restaurant, rank, activeMetric, expanded, onToggle }) {
  const rankClass = rank <= 3 ? `rank-dot rank-${rank}` : "rank-dot hidden";
  const score = restaurant[activeMetric];

  return (
    <article
      className={[
        "restaurant-card",
        expanded ? "expanded" : "",
        restaurant.isUser ? "user-card" : ""
      ].join(" ")}
    >
      <button className="restaurant-main" type="button" onClick={onToggle}>
        <div className="rank-wrap">
          <span className={rankClass} />
          <span className="rank-number">{rank}</span>
        </div>
        <div className="restaurant-info">
          <div className="restaurant-title">
            <strong>{restaurant.name}</strong>
            <ChevronDown size={18} className={expanded ? "rotate" : ""} />
          </div>
          <span>{restaurant.street}</span>
          <div className="score-track">
            <span style={{ width: `${Math.min(score, 100)}%` }} />
          </div>
        </div>
        <div className="score-value">
          <strong>{score}</strong>
          <span>{activeMetric}</span>
        </div>
      </button>

      <div className="badge-row">
        {restaurant.badges.map((badge) => (
          <MiniBadge key={badge} label={badge} />
        ))}
      </div>

      {expanded && (
        <div className="breakdown">
          {["compost", "recycling", "landfill", "reusable"].map((key) => (
            <div key={key} className="breakdown-row">
              <span>{key}</span>
              <div className="mini-track">
                <span style={{ width: `${Math.min(restaurant[key], 100)}%` }} />
              </div>
              <strong>{restaurant[key]}</strong>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

function MiniBadge({ label }) {
  const Icon =
    label === "Compost"
      ? Leaf
      : label === "Recycling"
        ? Recycle
        : label === "Landfill"
          ? Trash2
          : label === "Reusable"
            ? RefreshCcw
            : Sparkles;

  return (
    <span className="mini-badge">
      <Icon size={14} />
      {label}
    </span>
  );
}

function Badges({ gameState }) {
  const earned = badgeDefinitions.filter((badge) => gameState.earnedBadges[badge.id]);
  const progress = Math.round((earned.length / badgeDefinitions.length) * 100);

  return (
    <section className="screen badges-screen">
      <div className="badge-progress-card">
        <span>Challenges</span>
        <h2>
          {earned.length} of {badgeDefinitions.length} badges earned
        </h2>
        <div className="progress-bar">
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="badge-grid">
        {badgeDefinitions.map((badge) => (
          <BadgeCard
            key={badge.id}
            badge={badge}
            earnedDate={gameState.earnedBadges[badge.id]}
          />
        ))}
      </div>
    </section>
  );
}

function BadgeCard({ badge, earnedDate }) {
  const Icon = badge.icon;
  const classes = [
    "badge-card",
    earnedDate ? "earned" : "locked",
    badge.color ? `tone-${badge.color}` : "",
    earnedDate === formatDate(new Date()) ? "fresh" : ""
  ].join(" ");

  return (
    <article className={classes}>
      <div className="badge-icon">
        <Icon size={24} />
      </div>
      <strong>{badge.name}</strong>
      <span>{earnedDate ? `Earned ${earnedDate}` : badge.condition}</span>
    </article>
  );
}

function Rewards({ gameState }) {
  const nextMilestone =
    rewardMilestones.find((item) => item.points > gameState.totalPoints) ||
    rewardMilestones[rewardMilestones.length - 1];
  const previousMilestone = [...rewardMilestones]
    .reverse()
    .find((item) => item.points <= gameState.totalPoints);
  const start = previousMilestone?.points || 0;
  const ringProgress = Math.min(
    100,
    Math.round(
      ((gameState.totalPoints - start) / (nextMilestone.points - start || 1)) * 100
    )
  );

  return (
    <section className="screen rewards-screen">
      <div className="points-hero">
        <div
          className="ring"
          style={{ "--ring-progress": `${ringProgress * 3.6}deg` }}
        >
          <div>
            <strong>{gameState.totalPoints.toLocaleString()}</strong>
            <span>points</span>
          </div>
        </div>
        <p className="scan-only-note">Complete AI scans to earn more points.</p>
      </div>

      <div className="timeline-card">
        <h2>Reward milestones</h2>
        <div className="timeline">
          {rewardMilestones.map((milestone) => {
            const Icon = milestone.icon;
            const filled = gameState.totalPoints >= milestone.points;
            const current = nextMilestone.points === milestone.points;

            return (
              <div
                key={milestone.points}
                className={[
                  "timeline-row",
                  filled ? "filled" : "",
                  current ? "current" : ""
                ].join(" ")}
              >
                <span className="timeline-icon">
                  {filled ? <Check size={16} /> : <Icon size={16} />}
                </span>
                <div>
                  <strong>{milestone.label}</strong>
                  <span>{milestone.points} points needed</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="history-card">
        <h2>Points history</h2>
        {gameState.history.length ? (
          <div className="history-list">
            {gameState.history.map((item) => (
              <HistoryRow key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <div className="empty-history">
            <Leaf size={28} />
            <strong>No scan points yet</strong>
            <span>Your successful AI scans will appear here.</span>
          </div>
        )}
      </div>
    </section>
  );
}

function HistoryRow({ item }) {
  const meta = binMeta[item.bin] || binMeta.Compost;
  const Icon = meta.icon;
  const total = item.totalPts ?? item.pts + (item.bonusPts || 0);

  return (
    <div className="history-row" style={{ "--bin-color": meta.color, "--bin-bg": meta.bg }}>
      <span className="history-icon">
        <Icon size={16} />
      </span>
      <div>
        <strong>{item.action}</strong>
        <span>{item.detail}</span>
        <em>{item.time}</em>
      </div>
      <b>+{total}</b>
    </div>
  );
}

function BadgeUnlockModal({ badge, onDismiss }) {
  const Icon = badge.icon;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className={`badge-modal tone-${badge.color || "green"}`}>
        <div className="modal-badge-icon">
          <Icon size={64} />
        </div>
        <span>Badge unlocked!</span>
        <h2>{badge.name}</h2>
        <p>{badge.description}</p>
        <button className="primary-button compact" type="button" onClick={onDismiss}>
          Nice!
        </button>
      </div>
    </div>
  );
}

function BottomNav({ activeTab, onChange }) {
  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            className={active ? "nav-item active" : "nav-item"}
            type="button"
            onClick={() => onChange(tab.id)}
          >
            <span className="nav-icon">
              <Icon size={22} />
              <i />
            </span>
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

function ToastStack({ toasts }) {
  const topToasts = toasts.filter((toast) => toast.placement === "top");
  const bottomToasts = toasts.filter((toast) => toast.placement !== "top");

  return (
    <>
      <div className="toast-stack top" aria-live="polite" aria-atomic="true">
        {topToasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.tone}`}>
            {toast.message}
          </div>
        ))}
      </div>
      <div className="toast-stack bottom" aria-live="polite" aria-atomic="true">
        {bottomToasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.tone}`}>
            {toast.message}
          </div>
        ))}
      </div>
    </>
  );
}

const styles = `
:root {
  --color-bg-primary: #F7F9F4;
  --color-bg-surface: #FFFFFF;
  --color-bg-elevated: #FFFFFF;
  --color-bg-subtle: #EEF2E8;
  --color-text-primary: #1A1F16;
  --color-text-secondary: #5C6854;
  --color-text-muted: #9AA88E;
  --color-accent-green: #2D7A3A;
  --color-accent-green-light: #E8F5EA;
  --color-accent-blue: #1A6FA8;
  --color-accent-blue-light: #E3F0FB;
  --color-accent-amber: #B45309;
  --color-accent-amber-light: #FEF3C7;
  --color-accent-gray: #6B7280;
  --color-accent-gray-light: #F3F4F6;
  --color-border: #DDE5D4;
  --color-border-subtle: #EEF2E8;
  --color-shadow: rgba(0,0,0,0.06);
  --color-compost: #2D7A3A;
  --color-compost-bg: #E8F5EA;
  --color-recycling: #1A6FA8;
  --color-recycling-bg: #E3F0FB;
  --color-landfill: #6B7280;
  --color-landfill-bg: #F3F4F6;
  --color-reusable: #B45309;
  --color-reusable-bg: #FEF3C7;
  color: var(--color-text-primary);
  background: var(--color-bg-primary);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 16px;
  line-height: 1.6;
}

[data-theme="dark"] {
  --color-bg-primary: #0F1410;
  --color-bg-surface: #1A1F1B;
  --color-bg-elevated: #222822;
  --color-bg-subtle: #1F261F;
  --color-text-primary: #E8F0E4;
  --color-text-secondary: #A8B89E;
  --color-text-muted: #6B7D62;
  --color-accent-green: #4CAF64;
  --color-accent-green-light: #1A2E1C;
  --color-accent-blue: #4BA3D4;
  --color-accent-blue-light: #112233;
  --color-accent-amber: #F59E0B;
  --color-accent-amber-light: #2D1F07;
  --color-accent-gray: #9CA3AF;
  --color-accent-gray-light: #1F2937;
  --color-border: #2A3528;
  --color-border-subtle: #1F261F;
  --color-shadow: rgba(0,0,0,0.3);
  --color-compost: #4CAF64;
  --color-compost-bg: #1A2E1C;
  --color-recycling: #4BA3D4;
  --color-recycling-bg: #112233;
  --color-landfill: #9CA3AF;
  --color-landfill-bg: #1F2937;
  --color-reusable: #F59E0B;
  --color-reusable-bg: #2D1F07;
}

* {
  box-sizing: border-box;
}

html,
body,
#root {
  min-height: 100%;
}

body {
  margin: 0;
  background: var(--color-bg-primary);
  color: var(--color-text-primary);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 16px;
  line-height: 1.6;
}

button,
input {
  font: inherit;
}

button {
  border: 0;
  cursor: pointer;
}

button:focus-visible,
input:focus-visible {
  outline: 2px solid var(--color-accent-green);
  outline-offset: 2px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.app-frame {
  min-height: 100vh;
  min-height: 100dvh;
  background:
    radial-gradient(circle at top left, var(--color-accent-green-light), transparent 34%),
    var(--color-bg-primary);
}

.app-shell {
  position: relative;
  display: grid;
  grid-template-rows: 56px minmax(0, 1fr) 64px;
  width: min(100%, 430px);
  min-height: 100vh;
  min-height: 100dvh;
  margin: 0 auto;
  background: var(--color-bg-primary);
  border-inline: 1px solid var(--color-border-subtle);
}

.app-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  padding: 0 16px;
  background: color-mix(in srgb, var(--color-bg-surface) 94%, transparent);
  border-bottom: 1px solid var(--color-border);
  backdrop-filter: blur(12px);
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
}

.brand-mark {
  font-size: 20px;
}

.brand h1 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: 0;
}

.icon-button {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 9999px;
  color: var(--color-text-secondary);
  background: var(--color-bg-subtle);
}

.content {
  min-height: 0;
  overflow-y: auto;
  padding: 20px 16px 24px;
}

.screen {
  display: grid;
  gap: 16px;
}

.bottom-nav {
  position: sticky;
  bottom: 0;
  z-index: 20;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  height: 64px;
  background: color-mix(in srgb, var(--color-bg-surface) 96%, transparent);
  border-top: 1px solid var(--color-border);
  backdrop-filter: blur(12px);
}

.nav-item {
  display: grid;
  place-items: center;
  align-content: center;
  gap: 2px;
  min-width: 0;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 600;
}

.nav-icon {
  position: relative;
  display: grid;
  place-items: center;
}

.nav-icon i {
  position: absolute;
  bottom: -4px;
  width: 4px;
  height: 4px;
  border-radius: 9999px;
  background: transparent;
}

.nav-item.active {
  color: var(--color-accent-green);
}

.nav-item.active .nav-icon i {
  background: var(--color-accent-green);
}

.streak-card,
.result-card,
.restaurant-card,
.badge-progress-card,
.badge-card,
.timeline-card,
.history-card,
.points-hero,
.empty-state,
.scan-stats-row {
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border);
  border-radius: 16px;
}

:root:not([data-theme="dark"]) .streak-card,
:root:not([data-theme="dark"]) .result-card,
:root:not([data-theme="dark"]) .restaurant-card,
:root:not([data-theme="dark"]) .badge-progress-card,
:root:not([data-theme="dark"]) .badge-card,
:root:not([data-theme="dark"]) .timeline-card,
:root:not([data-theme="dark"]) .history-card,
:root:not([data-theme="dark"]) .points-hero,
:root:not([data-theme="dark"]) .empty-state,
:root:not([data-theme="dark"]) .scan-stats-row,
:root:not([data-theme="dark"]) .upload-zone {
  box-shadow: 0 2px 8px var(--color-shadow);
}

.streak-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  border-radius: 9999px;
}

.streak-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.streak-icon,
.history-icon,
.timeline-icon {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  color: var(--color-accent-green);
  background: var(--color-accent-green-light);
}

.streak-icon {
  width: 32px;
  height: 32px;
  border-radius: 9999px;
}

.streak-left strong,
.history-row strong,
.timeline-row strong,
.restaurant-title strong {
  display: block;
  color: var(--color-text-primary);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
}

.streak-left span:not(.streak-icon),
.history-row span,
.timeline-row span,
.restaurant-info span,
.section-header span,
.badge-card span,
.badge-progress-card span {
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 500;
}

.dot-row {
  display: flex;
  gap: 4px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  background: var(--color-border);
}

.dot.active {
  background: var(--color-accent-amber);
}

.upload-zone {
  min-height: 252px;
  padding: 12px;
  border: 1.5px dashed color-mix(in srgb, var(--color-accent-green) 40%, transparent);
  border-radius: 24px;
  background: var(--color-bg-surface);
}

.upload-zone:hover,
.upload-zone:focus-within,
.upload-zone.is-dragging {
  border-style: solid;
  border-color: var(--color-accent-green);
  background: var(--color-accent-green-light);
}

.upload-empty {
  display: grid;
  place-items: center;
  align-content: center;
  width: 100%;
  min-height: 226px;
  padding: 24px;
  border-radius: 18px;
  background: transparent;
  color: var(--color-accent-green);
  text-align: center;
}

.upload-empty span {
  margin-top: 12px;
  color: var(--color-text-primary);
  font-size: 20px;
  font-weight: 600;
}

.upload-empty small {
  margin-top: 2px;
  color: var(--color-text-secondary);
  font-size: 14px;
  font-weight: 500;
}

.preview-wrap {
  position: relative;
}

.preview-wrap img {
  display: block;
  width: 100%;
  max-height: 240px;
  object-fit: cover;
  border-radius: 16px;
}

.clear-preview {
  position: absolute;
  top: 8px;
  right: 8px;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 9999px;
  color: white;
  background: rgba(0, 0, 0, 0.58);
}

.action-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.primary-button,
.secondary-button,
.ghost-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
  border-radius: 12px;
  font-size: 16px;
  font-weight: 600;
}

.primary-button {
  width: 100%;
  height: 52px;
  color: white;
  background: var(--color-accent-green);
}

.primary-button.compact {
  width: auto;
  padding: 0 20px;
}

.secondary-button {
  height: 48px;
  color: var(--color-text-primary);
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border);
}

.ghost-button {
  height: 44px;
  padding: 0;
  color: var(--color-accent-green);
  background: transparent;
}

.loading-block {
  display: grid;
  gap: 8px;
  padding: 8px 0;
}

.loading-block span {
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 500;
  text-align: center;
}

.skeleton-line {
  height: 52px;
  border-radius: 12px;
  background: linear-gradient(
    90deg,
    var(--color-bg-subtle) 0%,
    var(--color-border) 50%,
    var(--color-bg-subtle) 100%
  );
  background-size: 200% 100%;
}

.form-error {
  margin: 0;
  color: #dc2626;
  font-size: 14px;
  font-weight: 500;
}

.result-card {
  position: relative;
  overflow: visible;
  padding: 16px;
  background: var(--bin-bg);
  border-color: color-mix(in srgb, var(--bin-color) 45%, var(--color-border));
}

.result-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.result-icon {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 16px;
  color: var(--bin-color);
  background: var(--color-bg-surface);
}

.result-card h2 {
  margin: 0 0 4px;
  color: var(--bin-color);
  font-size: 24px;
  font-weight: 600;
  line-height: 1.2;
}

.confidence {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
}

.confidence.high {
  color: var(--color-accent-green);
  background: var(--color-accent-green-light);
}

.confidence.medium {
  color: var(--color-accent-amber);
  background: var(--color-accent-amber-light);
}

.confidence.low {
  color: #dc2626;
  background: #fee2e2;
}

.confidence-note {
  display: block;
  margin-top: 4px;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 500;
}

.result-card p {
  margin: 14px 0 0;
  color: var(--color-text-secondary);
  font-size: 14px;
}

.landfill-tip,
.muted-tip {
  color: var(--color-accent-amber) !important;
}

.muted-tip {
  color: var(--color-text-muted) !important;
}

.card-divider {
  height: 1px;
  margin: 16px 0 4px;
  background: color-mix(in srgb, var(--bin-color) 28%, transparent);
}

.floating-award {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 3;
  transform: translate(-50%, -50%);
  font-size: 22px;
  font-weight: 600;
  line-height: 1;
  pointer-events: none;
  white-space: nowrap;
}

.floating-award.streak {
  color: var(--color-accent-amber);
}

.scan-stats-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  padding: 14px;
}

.scan-stats-row span {
  display: block;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 600;
}

.scan-stats-row strong {
  display: block;
  color: var(--color-text-primary);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.25;
}

.empty-state {
  display: grid;
  place-items: center;
  gap: 6px;
  padding: 20px 16px;
  text-align: center;
}

.empty-state svg {
  width: 160px;
  height: auto;
  fill: var(--color-bg-subtle);
  stroke: var(--color-accent-green);
  stroke-width: 4;
  stroke-linecap: round;
}

.empty-state strong {
  color: var(--color-text-primary);
  font-size: 16px;
  font-weight: 600;
}

.empty-state span {
  max-width: 280px;
  color: var(--color-text-secondary);
  font-size: 14px;
}

.section-header h2,
.timeline-card h2,
.history-card h2,
.badge-progress-card h2 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
}

.section-header {
  display: grid;
  gap: 2px;
}

.chip-row {
  display: flex;
  gap: 8px;
  margin: 0 -16px;
  padding: 0 16px 4px;
  overflow-x: auto;
}

.chip {
  flex: 0 0 auto;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 9999px;
  color: var(--color-text-secondary);
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border);
  font-size: 14px;
  font-weight: 600;
}

.chip.active {
  color: white;
  background: var(--color-accent-green);
  border-color: var(--color-accent-green);
}

.restaurant-list {
  display: grid;
  gap: 12px;
}

.restaurant-card {
  padding: 12px;
}

.restaurant-card.user-card {
  border-color: var(--color-accent-green);
  background: var(--color-accent-green-light);
}

.restaurant-card:hover {
  border-color: color-mix(in srgb, var(--color-accent-green) 45%, var(--color-border));
}

.restaurant-main {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 0;
  text-align: left;
  background: transparent;
}

.rank-wrap {
  position: relative;
  display: grid;
  place-items: center;
}

.rank-number {
  color: var(--color-text-muted);
  font-size: 32px;
  font-weight: 600;
  line-height: 1;
}

.rank-dot {
  position: absolute;
  left: 0;
  top: 2px;
  width: 8px;
  height: 8px;
  border-radius: 9999px;
}

.rank-dot.hidden {
  display: none;
}

.rank-1 {
  background: #f59e0b;
}

.rank-2 {
  background: #94a3b8;
}

.rank-3 {
  background: #b45309;
}

.restaurant-info {
  min-width: 0;
}

.restaurant-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.restaurant-title svg {
  color: var(--color-text-muted);
}

.score-track,
.mini-track,
.progress-bar {
  overflow: hidden;
  height: 5px;
  border-radius: 9999px;
  background: var(--color-bg-subtle);
}

.score-track {
  margin-top: 10px;
}

.score-track span,
.mini-track span,
.progress-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--color-accent-green);
}

.score-value {
  text-align: right;
}

.score-value strong {
  display: block;
  color: var(--color-text-primary);
  font-size: 24px;
  font-weight: 600;
  line-height: 1;
}

.score-value span {
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 600;
  text-transform: capitalize;
}

.badge-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
  padding-left: 54px;
}

.mini-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--color-text-secondary);
  background: var(--color-bg-subtle);
  font-size: 12px;
  font-weight: 600;
}

.breakdown {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  padding: 12px;
  border-radius: 12px;
  background: var(--color-bg-subtle);
}

.breakdown-row {
  display: grid;
  grid-template-columns: 68px minmax(0, 1fr) 30px;
  align-items: center;
  gap: 8px;
}

.breakdown-row span {
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 600;
  text-transform: capitalize;
}

.breakdown-row strong {
  color: var(--color-text-primary);
  font-size: 12px;
  font-weight: 600;
  text-align: right;
}

.badge-progress-card {
  display: grid;
  gap: 10px;
  padding: 16px;
  border-radius: 24px;
}

.badge-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.badge-card {
  display: grid;
  gap: 8px;
  min-height: 154px;
  align-content: start;
  padding: 14px;
}

.badge-card.earned {
  background: var(--color-accent-green-light);
}

.badge-card.tone-blue {
  background: var(--color-accent-blue-light);
}

.badge-card.tone-amber {
  background: var(--color-accent-amber-light);
}

.badge-card.tone-gray {
  background: var(--color-accent-gray-light);
}

.badge-card.locked {
  background: var(--color-bg-subtle);
}

.badge-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 9999px;
  color: var(--color-accent-green);
  background: var(--color-bg-surface);
}

.tone-blue .badge-icon {
  color: var(--color-accent-blue);
}

.tone-amber .badge-icon {
  color: var(--color-accent-amber);
}

.tone-gray .badge-icon,
.locked .badge-icon {
  color: var(--color-text-muted);
}

.badge-card strong {
  color: var(--color-text-primary);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
}

.badge-card.locked strong,
.badge-card.locked span {
  color: var(--color-text-muted);
}

.points-hero {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 24px 16px;
  border-radius: 24px;
}

.ring {
  display: grid;
  place-items: center;
  width: 172px;
  height: 172px;
  border-radius: 9999px;
  background: conic-gradient(
    var(--color-accent-green) var(--ring-progress),
    var(--color-bg-subtle) 0
  );
}

.ring > div {
  display: grid;
  place-items: center;
  width: 138px;
  height: 138px;
  border-radius: 9999px;
  background: var(--color-bg-surface);
}

.ring strong {
  color: var(--color-text-primary);
  font-size: 48px;
  font-weight: 600;
  line-height: 1;
}

.ring span,
.scan-only-note {
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
}

.scan-only-note {
  margin: 0;
}

.timeline-card,
.history-card {
  display: grid;
  gap: 14px;
  padding: 16px;
}

.timeline {
  display: grid;
  gap: 2px;
}

.timeline-row {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  gap: 10px;
  padding: 10px 0 10px 12px;
  border-left: 3px solid transparent;
}

.timeline-row.current {
  border-left-color: var(--color-accent-green);
  background: var(--color-accent-green-light);
  border-radius: 0 12px 12px 0;
}

.timeline-icon {
  width: 28px;
  height: 28px;
  border-radius: 9999px;
}

.timeline-row.filled .timeline-icon {
  color: white;
  background: var(--color-accent-green);
}

.history-list {
  display: grid;
  gap: 10px;
  max-height: 420px;
  overflow: auto;
}

.history-row {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 12px;
  background: var(--color-bg-subtle);
}

.history-icon {
  width: 36px;
  height: 36px;
  border-radius: 9999px;
  color: var(--bin-color);
  background: var(--bin-bg);
}

.history-row b {
  color: var(--color-accent-green);
  font-size: 14px;
  font-weight: 600;
}

.history-row em {
  display: block;
  color: var(--color-text-muted);
  font-size: 12px;
  font-style: normal;
  font-weight: 500;
}

.empty-history {
  display: grid;
  justify-items: center;
  gap: 4px;
  padding: 24px;
  border-radius: 12px;
  color: var(--color-text-muted);
  background: var(--color-bg-subtle);
  text-align: center;
}

.empty-history strong {
  color: var(--color-text-primary);
  font-size: 14px;
  font-weight: 600;
}

.empty-history span {
  color: var(--color-text-secondary);
  font-size: 12px;
}

.toast-stack {
  position: fixed;
  left: 50%;
  z-index: 50;
  display: grid;
  gap: 8px;
  width: min(calc(100% - 32px), 398px);
  transform: translateX(-50%);
  pointer-events: none;
}

.toast-stack.bottom {
  bottom: 80px;
}

.toast-stack.top {
  top: 68px;
}

.toast {
  justify-self: center;
  width: fit-content;
  max-width: 100%;
  padding: 10px 14px;
  border-radius: 9999px;
  color: var(--color-text-primary);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  font-size: 14px;
  font-weight: 600;
}

:root:not([data-theme="dark"]) .toast {
  box-shadow: 0 4px 16px var(--color-shadow);
}

.toast.success {
  color: var(--color-accent-green);
}

.toast.warning {
  color: var(--color-accent-amber);
}

.toast.error {
  color: #dc2626;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.68);
}

.badge-modal {
  display: grid;
  justify-items: center;
  gap: 10px;
  width: min(100%, 340px);
  padding: 28px 22px 22px;
  border-radius: 24px;
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  text-align: center;
}

:root:not([data-theme="dark"]) .badge-modal {
  box-shadow: 0 4px 16px var(--color-shadow);
}

.modal-badge-icon {
  display: grid;
  place-items: center;
  width: 92px;
  height: 92px;
  border-radius: 9999px;
  color: var(--color-accent-green);
  background: var(--color-accent-green-light);
}

.badge-modal.tone-blue .modal-badge-icon {
  color: var(--color-accent-blue);
  background: var(--color-accent-blue-light);
}

.badge-modal.tone-amber .modal-badge-icon {
  color: var(--color-accent-amber);
  background: var(--color-accent-amber-light);
}

.badge-modal > span {
  color: var(--color-accent-green);
  font-size: 14px;
  font-weight: 600;
}

.badge-modal h2 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 24px;
  font-weight: 600;
  line-height: 1.25;
}

.badge-modal p {
  margin: 0 0 8px;
  color: var(--color-text-secondary);
  font-size: 14px;
}

.rotate {
  transform: rotate(180deg);
}

@media (prefers-reduced-motion: no-preference) {
  body,
  .app-shell,
  .app-header,
  .bottom-nav,
  .icon-button,
  .nav-item,
  .nav-icon,
  .upload-zone,
  .primary-button,
  .secondary-button,
  .ghost-button,
  .chip,
  .restaurant-card,
  .badge-card,
  .toast,
  .score-track span,
  .mini-track span,
  .progress-bar span {
    transition:
      background-color 0.2s ease,
      border-color 0.15s ease,
      color 0.2s ease,
      box-shadow 0.15s ease,
      opacity 0.15s ease,
      transform 0.15s ease,
      width 0.5s ease;
  }

  .page-transition {
    animation: pageFade 150ms ease both;
  }

  .nav-item.active .nav-icon {
    transform: scale(1.1);
  }

  .primary-button:active,
  .secondary-button:active,
  .ghost-button:active,
  .icon-button:active,
  .chip:active,
  .nav-item:active {
    transform: scale(0.97);
  }

  .skeleton-line {
    animation: shimmer 1.15s ease-in-out infinite;
  }

  .toast {
    animation: toastIn 220ms ease both;
  }

  .badge-card.fresh {
    animation: badgeEarned 280ms ease both;
  }

  .floating-award.primary {
    animation: floatPoints 800ms ease-out both;
  }

  .floating-award.streak {
    animation: floatPoints 800ms ease-out 300ms both;
  }

  .badge-modal {
    animation: modalIn 300ms ease both;
  }
}

@keyframes pageFade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes shimmer {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}

@keyframes toastIn {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes badgeEarned {
  from {
    opacity: 0;
    transform: scale(0.8);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes floatPoints {
  from {
    opacity: 0;
    transform: translate(-50%, -40%);
  }
  12% {
    opacity: 1;
  }
  to {
    opacity: 0;
    transform: translate(-50%, calc(-50% - 40px));
  }
}

@keyframes modalIn {
  from {
    opacity: 0;
    transform: scale(0.7);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
`;

export default App;
