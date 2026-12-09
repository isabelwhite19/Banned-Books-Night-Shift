// ==========================================
// BANNED BOOKS NIGHT SHIFT
// ==========================================

const TOTAL_BOOKS = 10;

// Game States: "START" | "PLAY" | "CENSOR_ANIM" | "WIN"
let gameState = "START";

// First-Person Camera & Shift State
let fp = {
  camX: 0,
  camY: 0,
  booksSorted: 0
};

// 10 Books in the return basket
let books = [];

// 10 Open Bookshelf Slots across rows A-H, I-P, and Q-Z
let shelfSlots = [];

// Book currently held in front of player
let heldBook = null;

// Book currently being examined via F
let examinedBook = null;

// Caution tape & final screen animation state
let tapeAnimProgress = 0;
let tapeSoundPlayed = false;
let winSoundPlayed = false;

// Status Banner
let bannerText = "Hover a basket book + E to grab, E/Click slot to place, Esc/X to return.";
let bannerTimer = 300;

// Visual Assets
let assets = {};
let bookSampleImg = null;
let bookSampleLoaded = false;
let authorImages = {}; // Keyed by authorLast (e.g., "Lee", "Huxley", "Bradbury", "Frank", etc.)

// Web Audio API context for pickup / place / miss / examine / tape wrap / final screen SFX
let audioCtx = null;

function cleanText(str, x, y, w, h) {
  noStroke();
  if (typeof w === "number" && typeof h === "number") {
    text(str, x, y, w, h);
  } else {
    text(str, x, y);
  }
}

async function ensureAudioContext() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }
    return audioCtx.state === "running" ? audioCtx : null;
  } catch (_) {
    return null;
  }
}

async function playPickupSound() {
  const ctx = await ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(340, now);
  osc.frequency.exponentialRampToValueAtTime(620, now + 0.09);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.13, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.12);
}

async function playPlaceSound() {
  const ctx = await ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const start = now + idx * 0.055;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.14, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.17);
  });
}

async function playMissSound() {
  const ctx = await ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(175, now);
  osc.frequency.linearRampToValueAtTime(110, now + 0.22);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.25);
}

async function playExamineSound(opening = true) {
  const ctx = await ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  if (opening) {
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.075);
  } else {
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(330, now + 0.075);
  }

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.11, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.1);
}

async function playTapeWrapSound() {
  const ctx = await ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const strips = [
    { offset: 0.0, startFreq: 260, endFreq: 760, dur: 0.22 },
    { offset: 0.22, startFreq: 310, endFreq: 860, dur: 0.22 },
    { offset: 0.44, startFreq: 220, endFreq: 680, dur: 0.26 }
  ];

  strips.forEach((s) => {
    const start = now + s.offset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(s.startFreq, start);
    osc.frequency.exponentialRampToValueAtTime(s.endFreq, start + s.dur);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + s.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + s.dur + 0.02);
  });
}

async function playFinalScreenSound() {
  const ctx = await ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tones = [
    { type: "sawtooth", startFreq: 196.0, endFreq: 130.81, delay: 0.0, dur: 0.42, peak: 0.1 },
    { type: "triangle", startFreq: 130.81, endFreq: 98.0, delay: 0.24, dur: 0.65, peak: 0.14 }
  ];

  tones.forEach((t) => {
    const start = now + t.delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = t.type;
    osc.frequency.setValueAtTime(t.startFreq, start);
    osc.frequency.exponentialRampToValueAtTime(t.endFreq, start + t.dur);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(t.peak, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + t.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + t.dur + 0.03);
  });
}

function isValidDrawable(img) {
  return Boolean(img) && typeof img.width === "number" && img.width > 0 && typeof img.height === "number" && img.height > 0;
}

function safeImage(img, x, y, w, h, fallbackImg = null) {
  let target = isValidDrawable(img) ? img : isValidDrawable(fallbackImg) ? fallbackImg : null;
  if (!target) return;

  if (typeof w === "number" && typeof h === "number") {
    image(target, x, y, w, h);
  } else {
    image(target, x, y);
  }
}

async function loadSinglePng(fileName) {
  try {
    const img = await loadImage(fileName);
    return isValidDrawable(img) ? img : null;
  } catch (err) {
    console.warn(fileName + " not found yet, using fallback graphic.", err);
    return null;
  }
}

async function setup() {
  createCanvas(860, 540);
  textFont("Arial, Helvetica, sans-serif");

  buildAssets();

  const loadedBook = await loadSinglePng("booksample.png");
  if (isValidDrawable(loadedBook)) {
    bookSampleImg = loadedBook;
    bookSampleLoaded = true;
  } else {
    bookSampleLoaded = false;
  }

  const authorAssetFiles = {
    Lee: "HarperLee.png",
    Huxley: "AldousHuxley.png",
    Bradbury: "RayBradbury.png",
    Orwell: "GeorgeOrwell.png",
    Twain: "MarkTwain.png",
    Morrison: "ToniMorrison.png",
    Spiegelman: "ArtSpiegelman.png",
    Atwood: "MargaretAtwood.png",
    Lowry: "LoisLowry.png",
    Frank: "AnneFrank.png"
  };

  for (const [lastKey, fileName] of Object.entries(authorAssetFiles)) {
    authorImages[lastKey] = await loadSinglePng(fileName);
  }

  setupThreeRowShelfAndBasket();
  resetShift();
}

function buildAssets() {
  let gBookFallback = createGraphics(64, 82);
  gBookFallback.fill(218, 92, 84);
  gBookFallback.stroke(92, 34, 32);
  gBookFallback.strokeWeight(2.5);
  gBookFallback.rect(6, 6, 52, 70, 5);
  gBookFallback.fill(252, 246, 232);
  gBookFallback.noStroke();
  gBookFallback.rect(12, 14, 40, 54, 2);
  gBookFallback.fill(218, 92, 84);
  gBookFallback.rect(16, 22, 32, 8, 2);
  gBookFallback.fill(55, 62, 76);
  gBookFallback.rect(16, 38, 26, 4, 1);
  gBookFallback.rect(16, 46, 22, 4, 1);
  assets.bookFallback = gBookFallback;

  let gBasket = createGraphics(420, 112);
  gBasket.fill(186, 134, 82);
  gBasket.stroke(112, 74, 38);
  gBasket.strokeWeight(3);
  gBasket.rect(8, 20, 404, 84, 12);
  gBasket.fill(164, 114, 66);
  gBasket.rect(4, 12, 412, 15, 6);
  gBasket.stroke(134, 88, 46);
  gBasket.strokeWeight(2);
  for (let x = 28; x < 400; x += 28) {
    gBasket.line(x, 29, x, 102);
  }
  gBasket.line(10, 52, 410, 52);
  gBasket.line(10, 78, 410, 78);
  assets.returnBasket = gBasket;

  let gOpenSlot = createGraphics(54, 62);
  gOpenSlot.fill(34, 24, 16, 175);
  gOpenSlot.stroke(214, 184, 122);
  gOpenSlot.strokeWeight(2);
  gOpenSlot.rect(2, 2, 50, 58, 4);
  assets.openSlot = gOpenSlot;

  let gSortedSlot = createGraphics(54, 62);
  gSortedSlot.fill(66, 50, 36, 160);
  gSortedSlot.stroke(214, 184, 122);
  gSortedSlot.strokeWeight(2);
  gSortedSlot.rect(2, 2, 50, 58, 4);
  assets.sortedSlot = gSortedSlot;

  let gLamp = createGraphics(48, 66);
  gLamp.noStroke();
  gLamp.fill(58, 146, 104);
  gLamp.arc(24, 18, 32, 20, PI, TWO_PI);
  gLamp.fill(214, 182, 94);
  gLamp.rect(21, 18, 6, 38);
  gLamp.rect(13, 56, 22, 6, 3);
  assets.readingLamp = gLamp;

  let gHudBook = createGraphics(26, 24);
  gHudBook.fill(245, 206, 86);
  gHudBook.noStroke();
  gHudBook.rect(3, 5, 9, 14, 2);
  gHudBook.rect(14, 5, 9, 14, 2);
  gHudBook.stroke(62, 54, 42);
  gHudBook.strokeWeight(1.5);
  gHudBook.line(13, 5, 13, 19);
  assets.hudBookIcon = gHudBook;

  let gPill = createGraphics(42, 20);
  gPill.fill(38, 48, 46);
  gPill.stroke(236, 198, 92);
  gPill.strokeWeight(2);
  gPill.rect(2, 2, 38, 16, 5);
  assets.pillBadge = gPill;
}

function getFallbackBookGraphic() {
  return bookSampleLoaded && isValidDrawable(bookSampleImg) ? bookSampleImg : assets.bookFallback;
}

function getAuthorGraphic(bookObj) {
  let img = authorImages[bookObj.authorLast];
  if (isValidDrawable(img)) {
    return img;
  }
  return getFallbackBookGraphic();
}

function getBooksCatalog() {
  return [
    {
      id: "b1",
      title: "The Unapproved Apron Tale",
      authorFirst: "M.",
      authorLast: "Atwood",
      summary: "A night-shift logbook about a clerk whose duties are strictly limited by committee memos. Flagged for questioning uniform rules, yet valued for showing how control starts with small restrictions."
    },
    {
      id: "b2",
      title: "Thermostat 451",
      authorFirst: "R.",
      authorLast: "Bradbury",
      summary: "A memo from a heating-control department where reading real pages is treated as a fire hazard. Flagged for poking fun at screen-only schedules, yet prized for defending slow thought."
    },
    {
      id: "b3",
      title: "The Attic Notebook",
      authorFirst: "A.",
      authorLast: "Frank",
      summary: "Secret pages kept in a cramped hiding spot while outside notices dictate what may be said. Flagged over personal reflections, yet essential for showing quiet courage under pressure."
    },
    {
      id: "b4",
      title: "Standardized Joy Manual",
      authorFirst: "A.",
      authorLast: "Huxley",
      summary: "A glossy handbook for a society where everyone stays calm, cheerful, and identical on schedule. Flagged for satirical attitude toward conformity, yet useful for examining manufactured peace."
    },
    {
      id: "b5",
      title: "The Courtyard Verdict",
      authorFirst: "H.",
      authorLast: "Lee",
      summary: "A small-town tale about unfairness in plain sight and the people who notice it too late. Flagged for harsh language and uncomfortable truths, yet kept by readers who value moral honesty."
    },
    {
      id: "b6",
      title: "The Memory Transfer Ledger",
      authorFirst: "L.",
      authorLast: "Lowry",
      summary: "An account of a community that trades away painful memories to keep everything smooth and predictable. Flagged for raising tough questions about choice, yet valued for sparking ethical debate."
    },
    {
      id: "b7",
      title: "The Unwanted Mirror",
      authorFirst: "T.",
      authorLast: "Morrison",
      summary: "A story following a young girl hurt by narrow standards of beauty and family neglect. Flagged for painful themes and blunt truth, yet important for showing how prejudice harms young minds."
    },
    {
      id: "b8",
      title: "Ministry of Approved Facts",
      authorFirst: "G.",
      authorLast: "Orwell",
      summary: "A desk manual from an office where yesterday's records can be rewritten to match today's slogan. Flagged for sharp political satire, yet essential for spotting doublespeak and surveillance."
    },
    {
      id: "b9",
      title: "Feline & Rodent Archives",
      authorFirst: "A.",
      authorLast: "Spiegelman",
      summary: "A drawn family history told through animal stand-ins to capture survival and memory. Flagged for visual intensity and grim history, yet praised for making complex past events memorable."
    },
    {
      id: "b10",
      title: "Rafting Past the Censor",
      authorFirst: "M.",
      authorLast: "Twain",
      summary: "A river journey full of tall tales, sharp satire, and uneasy truths about society's double standards. Flagged for rough speech and social critique, yet studied for exposing hypocrisy with humor."
    }
  ];
}

function compareByAuthorLastName(a, b) {
  let lastA = a.authorLast.trim().toLowerCase();
  let lastB = b.authorLast.trim().toLowerCase();
  if (lastA < lastB) return -1;
  if (lastA > lastB) return 1;
  let firstA = a.authorFirst.trim().toLowerCase();
  let firstB = b.authorFirst.trim().toLowerCase();
  if (firstA < firstB) return -1;
  if (firstA > firstB) return 1;
  return a.title.localeCompare(b.title);
}

function getRangeForLastName(lastName) {
  let ch = (lastName || "").trim().charAt(0).toUpperCase();
  if (ch >= "A" && ch <= "H") return "A-H";
  if (ch >= "I" && ch <= "P") return "I-P";
  return "Q-Z";
}

function setupThreeRowShelfAndBasket() {
  let rawBooks = getBooksCatalog().slice(0, TOTAL_BOOKS);
  let sortedOrder = [...rawBooks].sort(compareByAuthorLastName);

  sortedOrder.forEach((bk, idx) => {
    bk.sortIndex = idx;
    bk.rangeGroup = getRangeForLastName(bk.authorLast);
    bk.state = "IN_BASKET";
  });

  books = shuffle([...sortedOrder]);

  const basketOriginX = 210;
  const basketOriginY = 414;

  books.forEach((bk, i) => {
    let col = i % 5;
    let row = floor(i / 5);
    bk.worldX = basketOriginX + 26 + col * 74;
    bk.worldY = basketOriginY - 24 + row * 34;
    bk.w = 54;
    bk.h = 62;
  });

  const rowConfigs = [
    { label: "A-H", shelfY: 194, slotY: 132, startX: 110, gapX: 165 },
    { label: "I-P", shelfY: 280, slotY: 218, startX: 110, gapX: 165 },
    { label: "Q-Z", shelfY: 366, slotY: 304, startX: 110, gapX: 165 }
  ];

  shelfSlots = [];
  let rowCounts = { "A-H": 0, "I-P": 0, "Q-Z": 0 };

  for (let i = 0; i < sortedOrder.length; i++) {
    let targetBook = sortedOrder[i];
    let grp = targetBook.rangeGroup;
    let rCfg = rowConfigs.find((r) => r.label === grp) || rowConfigs[2];
    let posInRow = rowCounts[grp]++;
    let firstLetter = targetBook.authorLast.trim().charAt(0).toUpperCase() || "?";

    shelfSlots.push({
      slotIndex: i,
      slotNumber: i + 1,
      rowLabel: rCfg.label,
      expectedLastInitial: firstLetter,
      expectedBookId: targetBook.id,
      worldX: rCfg.startX + posInRow * rCfg.gapX,
      worldY: rCfg.slotY,
      shelfY: rCfg.shelfY,
      w: 58,
      h: 62,
      filled: false,
      placedBook: null
    });
  }
}

function countCorrectlyPlacedBooks() {
  let count = 0;
  for (let slot of shelfSlots) {
    if (slot.filled && slot.placedBook && slot.placedBook.id === slot.expectedBookId) {
      count++;
    }
  }
  return count;
}

function areAllSlotsFilled() {
  return shelfSlots.every((slot) => slot.filled && slot.placedBook);
}

function resetShift() {
  setupThreeRowShelfAndBasket();
  fp.camX = 0;
  fp.camY = 0;
  fp.booksSorted = 0;
  heldBook = null;
  examinedBook = null;
  tapeAnimProgress = 0;
  tapeSoundPlayed = false;
  winSoundPlayed = false;
  setBanner("Hover a basket book + E to grab, E/Click slot to place, Esc/X to return.");
}

function setBanner(msg) {
  bannerText = msg;
  bannerTimer = 300;
}

function draw() {
  if (gameState === "START") {
    drawStartScreen();
    return;
  }

  if (gameState === "WIN") {
    if (!winSoundPlayed) {
      winSoundPlayed = true;
      playFinalScreenSound();
    }
    drawWinScreen();
    return;
  }

  if (gameState === "CENSOR_ANIM") {
    if (!tapeSoundPlayed) {
      tapeSoundPlayed = true;
      playTapeWrapSound();
    }
    tapeAnimProgress += 0.012;
    renderScene();
    drawCautionTapeAnimation(constrain(tapeAnimProgress, 0, 1));
    drawHUD();
    if (tapeAnimProgress >= 1.15) {
      gameState = "WIN";
    }
    return;
  }

  updateGame();
  renderScene();
  drawHUD();
}

function drawStartScreen() {
  background(228, 234, 240);

  const cardX = 85;
  const cardY = 44;
  const cardW = 690;
  const cardH = 452;

  fill(252, 250, 246, 245);
  stroke(88, 126, 114);
  strokeWeight(2);
  rect(cardX, cardY, cardW, cardH, 16);

  fill(42, 66, 62);
  textAlign(CENTER, TOP);
  textSize(22);
  textStyle(BOLD);
  cleanText("BANNED BOOKS NIGHT SHIFT", width / 2, cardY + 24);

  fill(78, 108, 102);
  textSize(11);
  textStyle(NORMAL);
  cleanText("THREE-ROW BOOKSHELF SORTING  •  A–H, I–P, Q–Z", width / 2, cardY + 56);

  fill(58, 66, 78);
  textSize(11.5);
  textStyle(NORMAL);
  textLeading(18);
  cleanText(
    "Pick up each book from the Book Return Basket and place all " + TOTAL_BOOKS + " into open slots\n" +
    "across the A–H, I–P, and Q–Z shelf rows in alphabetical order by author last name.",
    width / 2,
    cardY + 80
  );

  const boxX = 120;
  const boxY = cardY + 132;
  const boxW = 620;
  const boxH = 216;

  fill(238, 243, 240);
  stroke(136, 166, 156);
  strokeWeight(1.5);
  rect(boxX, boxY, boxW, boxH, 12);

  textAlign(LEFT, TOP);
  fill(42, 66, 62);
  textSize(12);
  textStyle(BOLD);
  cleanText("HOW TO PLAY & CONTROLS", boxX + 20, boxY + 14);

  fill(52, 60, 72);
  textSize(11);
  textStyle(NORMAL);
  textLeading(24);
  const controlsList = [
    "• Pan Across Shelves & Basket: A / D or Left / Right Arrows (W / S or Up / Down to glance)",
    "• Grab a Book: Hover over a book in the basket when 'E to grab' appears, then press E (or Click)",
    "• Examine a Book: Press F on a hovered or held book to read its title, author & controversy",
    "• Hold & Sort: Grabbed books appear in front of you—press E (or Click) on any open shelf slot",
    "• Set Held Book Back in Basket: Press Esc or X to set a held book back into the return basket (Reset: R)"
  ].join("\n");
  cleanText(controlsList, boxX + 20, boxY + 38, boxW - 40, boxH - 48);

  fill(56, 130, 102);
  textAlign(CENTER, CENTER);
  textSize(13.5);
  textStyle(BOLD);
  cleanText("CLICK OR PRESS ENTER TO BEGIN SHIFT", width / 2, cardY + cardH - 44);
}

function drawWinScreen() {
  background(34, 28, 28);

  fill(24, 20, 22, 245);
  stroke(235, 185, 45);
  strokeWeight(2.5);
  rect(115, 92, 630, 356, 16);

  fill(255, 204, 52);
  textAlign(CENTER, CENTER);
  textSize(22);
  textStyle(BOLD);
  cleanText("CENSORED - THROW OUT", width / 2, 152);

  fill(236, 232, 232);
  textSize(11.5);
  textStyle(NORMAL);
  textLeading(19);
  cleanText(
    "All " + TOTAL_BOOKS + " books were sorted onto the A–H, I–P, and Q–Z shelves—\n" +
    "only to be wrapped in caution tape and thrown away despite holding\n" +
    "so much valuable knowledge and important lessons.",
    width / 2,
    225
  );

  fill(255, 204, 52);
  textSize(11.5);
  textStyle(NORMAL);
  cleanText("Books Sorted: " + fp.booksSorted + " / " + TOTAL_BOOKS, width / 2, 305);

  fill(185, 188, 198);
  textSize(11);
  textStyle(NORMAL);
  cleanText("Click or press 'R' to play again", width / 2, 382);
}

function updateGame() {
  if (bannerTimer > 0) bannerTimer--;

  const moveLeft = keyIsDown(LEFT_ARROW) || keyIsDown(65) || (typeof key === "string" && key.toLowerCase() === "a");
  const moveRight = keyIsDown(RIGHT_ARROW) || keyIsDown(68) || (typeof key === "string" && key.toLowerCase() === "d");
  const moveUp = keyIsDown(UP_ARROW) || keyIsDown(87) || (typeof key === "string" && key.toLowerCase() === "w");
  const moveDown = keyIsDown(DOWN_ARROW) || keyIsDown(83) || (typeof key === "string" && key.toLowerCase() === "s");

  if (moveLeft) fp.camX -= 5.0;
  if (moveRight) fp.camX += 5.0;
  if (moveUp) fp.camY -= 3.0;
  if (moveDown) fp.camY += 3.0;

  fp.camX = constrain(fp.camX, -120, 160);
  fp.camY = constrain(fp.camY, -18, 18);
}

function drawBookCard(bookObj, x, y, w, h) {
  let authorGraphic = getAuthorGraphic(bookObj);
  fill(252, 248, 240);
  stroke(68, 56, 44);
  strokeWeight(2);
  rect(x, y, w, h, 5);

  safeImage(authorGraphic, x + 3, y + 3, w - 6, h - 6, getFallbackBookGraphic());
}

function drawDetailedBookcase(ox, oy) {
  const caseX = ox + 84;
  const caseY = oy + 114;
  const caseW = 696;
  const caseH = 268;

  fill(66, 42, 26);
  stroke(46, 28, 16);
  strokeWeight(3);
  rect(caseX + 10, caseY + 12, caseW - 20, caseH - 16, 4);

  stroke(52, 32, 19);
  strokeWeight(1);
  for (let px = caseX + 38; px < caseX + caseW - 20; px += 28) {
    line(px, caseY + 14, px, caseY + caseH - 6);
  }

  fill(118, 76, 44);
  stroke(58, 36, 20);
  strokeWeight(2.5);
  rect(caseX, caseY + 8, 16, caseH - 8, 2);
  rect(caseX + caseW - 16, caseY + 8, 16, caseH - 8, 2);

  fill(134, 88, 52);
  rect(caseX - 8, caseY, caseW + 16, 12, 4);
  stroke(166, 116, 72);
  strokeWeight(1.5);
  line(caseX - 4, caseY + 3, caseX + caseW + 4, caseY + 3);

  noStroke();
  fill(88, 54, 30);
  rect(caseX - 4, caseY + caseH - 6, caseW + 8, 10, 2);

  const rows = [
    { label: "A-H", shelfY: 194 },
    { label: "I-P", shelfY: 280 },
    { label: "Q-Z", shelfY: 366 }
  ];

  let fillerColors = [
    [118, 152, 186],
    [178, 128, 104],
    [108, 158, 132],
    [186, 158, 104],
    [142, 124, 168],
    [194, 118, 112]
  ];

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    let row = rows[rIdx];
    let sy = row.shelfY + oy;

    fill(38, 48, 46);
    stroke(224, 190, 96);
    strokeWeight(1.5);
    rect(ox + 22, sy - 24, 56, 24, 5);
    fill(255, 226, 112);
    textAlign(CENTER, CENTER);
    textSize(10.5);
    textStyle(BOLD);
    cleanText(row.label, ox + 50, sy - 12);

    for (let g = 0; g < 4; g++) {
      let gapStart = ox + 172 + g * 165;
      let gapEnd = gapStart + 100;
      let curX = gapStart;
      let bIdx = 0;
      while (curX + 11 <= gapEnd) {
        let c = fillerColors[(rIdx + g + bIdx) % fillerColors.length];
        let bh = 44 + ((rIdx * 5 + g * 7 + bIdx * 9) % 13);
        fill(c[0], c[1], c[2]);
        stroke(42, 34, 28, 140);
        strokeWeight(1);
        rect(curX, sy - bh, 9, bh, 1);
        noStroke();
        fill(255, 255, 255, 35);
        rect(curX + 2, sy - bh + 5, 5, 3);
        curX += 11;
        bIdx++;
      }
    }

    fill(142, 96, 58);
    stroke(58, 36, 20);
    strokeWeight(2);
    rect(caseX + 14, sy, caseW - 28, 14, 2);

    noStroke();
    fill(168, 118, 74);
    rect(caseX + 15, sy + 1, caseW - 30, 4, 1);

    stroke(102, 66, 38, 160);
    strokeWeight(1);
    line(caseX + 24, sy + 7, caseX + caseW - 24, sy + 7);
    line(caseX + 48, sy + 11, caseX + caseW - 40, sy + 11);

    fill(92, 58, 32);
    stroke(54, 34, 18);
    strokeWeight(1.5);
    for (let bx = caseX + 64; bx < caseX + caseW - 50; bx += 165) {
      triangle(bx, sy + 14, bx + 12, sy + 14, bx + 6, sy + 22);
    }
  }
}

function drawExamineModal(bookObj) {
  if (!bookObj) return;

  fill(16, 20, 26, 175);
  noStroke();
  rect(0, 0, width, height);

  const mw = 550;
  const mh = 254;
  const mx = width / 2 - mw / 2;
  const my = height / 2 - mh / 2;

  fill(250, 246, 238);
  stroke(58, 44, 32);
  strokeWeight(2);
  rect(mx, my, mw, mh, 12);

  drawBookCard(bookObj, mx + 22, my + 24, 92, 110);

  textAlign(LEFT, TOP);
  fill(34, 48, 46);
  textSize(14.5);
  textStyle(BOLD);
  cleanText(bookObj.title, mx + 130, my + 24, mw - 152, 26);

  fill(118, 72, 40);
  textSize(11.5);
  textStyle(NORMAL);
  cleanText("Author: " + bookObj.authorFirst + " " + bookObj.authorLast, mx + 130, my + 50);

  fill(42, 48, 58);
  textSize(11);
  textStyle(NORMAL);
  textLeading(17);
  cleanText(bookObj.summary, mx + 130, my + 76, mw - 152, 132);

  fill(88, 98, 108);
  textAlign(CENTER, CENTER);
  textSize(10);
  textStyle(NORMAL);
  cleanText("Press F or Esc to close", width / 2, my + mh - 18);
}

function renderScene() {
  background(236, 226, 210);

  let ox = -fp.camX;
  let oy = -fp.camY;

  noStroke();
  fill(255, 228, 140, 42);
  ellipse(ox + 764, oy + 132, 150, 120);
  safeImage(assets.readingLamp, ox + 740, oy + 108);

  fill(198, 172, 144);
  noStroke();
  rect(-200, oy + 482, width + 400, height);
  fill(124, 84, 50);
  rect(-200, oy + 474, width + 400, 10);

  drawDetailedBookcase(ox, oy);

  let hoveredSlot = findHoveredShelfSlot(ox, oy);

  for (let slot of shelfSlots) {
    let sx = slot.worldX + ox;
    let sy = slot.worldY + oy;

    let isHovered = hoveredSlot && hoveredSlot.slotIndex === slot.slotIndex;

    if (slot.filled && slot.placedBook) {
      safeImage(assets.sortedSlot, sx, sy, slot.w, slot.h);
      drawBookCard(slot.placedBook, sx + 3, sy + 3, slot.w - 6, slot.h - 6);
      if (isHovered && !heldBook) {
        noFill();
        stroke(245, 206, 86);
        strokeWeight(2.5);
        rect(sx - 2, sy - 2, slot.w + 4, slot.h + 4, 5);
        noStroke();
      }
    } else {
      safeImage(assets.openSlot, sx, sy, slot.w, slot.h);
      if (isHovered && heldBook) {
        noFill();
        stroke(245, 206, 86);
        strokeWeight(2.5);
        rect(sx - 2, sy - 2, slot.w + 4, slot.h + 4, 5);
        noStroke();
      }
    }
  }

  let basketX = 210 + ox;
  let basketY = 414 + oy;
  safeImage(assets.returnBasket, basketX, basketY);

  fill(46, 34, 24);
  noStroke();
  rect(basketX + 115, basketY + 72, 190, 24, 6);
  fill(255, 224, 126);
  textAlign(CENTER, CENTER);
  textSize(10.5);
  textStyle(NORMAL);
  cleanText("Book Return Basket", basketX + 210, basketY + 84);

  let hoveredBasketBook = heldBook ? null : findHoveredBasketBook(ox, oy);

  for (let b of books) {
    if (b.state !== "IN_BASKET") continue;

    let bx = b.worldX + ox;
    let by = b.worldY + oy;
    let isHovered = hoveredBasketBook && hoveredBasketBook.id === b.id;

    if (isHovered) {
      fill(255, 232, 120, 175);
      noStroke();
      rect(bx - 4, by - 4, b.w + 8, b.h + 8, 7);
    }

    drawBookCard(b, bx, by, b.w, b.h);

    if (isHovered) {
      fill(24, 32, 42, 238);
      stroke(255, 215, 70);
      strokeWeight(1.5);
      rect(bx + b.w / 2 - 54, by - 44, 108, 34, 5);

      fill(255, 225, 90);
      textAlign(CENTER, CENTER);
      textSize(9.5);
      textStyle(NORMAL);
      cleanText("E to grab", bx + b.w / 2, by - 33);
      fill(236, 242, 250);
      cleanText("F to examine", bx + b.w / 2, by - 20);
    }
  }

  // Held book shown extra-large in lower foreground without revealing which row it belongs to
  if (heldBook) {
    let hw = 244;
    let hh = 288;
    let hx = width / 2 - hw / 2;
    let hy = height - hh - 6;

    fill(24, 32, 42, 232);
    stroke(255, 215, 70);
    strokeWeight(1.5);
    rect(width / 2 - 74, hy - 26, 148, 20, 6);

    fill(255, 235, 140);
    textAlign(CENTER, CENTER);
    textSize(10);
    textStyle(NORMAL);
    cleanText("F to examine", width / 2, hy - 16);

    drawBookCard(heldBook, hx, hy, hw, hh);
  }

  if (examinedBook) {
    drawExamineModal(examinedBook);
  }
}

function drawCautionTapeAnimation(p) {
  let ox = -fp.camX;
  let oy = -fp.camY;

  let leftX = 20 + ox;
  let rightX = 780 + ox;
  let topY = 114 + oy;
  let botY = 382 + oy;

  let t1 = constrain(p / 0.35, 0, 1);
  let t2 = constrain((p - 0.25) / 0.35, 0, 1);
  let t3 = constrain((p - 0.5) / 0.4, 0, 1);

  if (t1 > 0) {
    drawAnimatedTapeStrip(leftX, topY + 26, lerp(leftX, rightX, t1), topY + 26, 26);
  }
  if (t2 > 0) {
    drawAnimatedTapeStrip(rightX, topY + 115, lerp(rightX, leftX, t2), topY + 115, 26);
  }
  if (t3 > 0) {
    drawAnimatedTapeStrip(leftX, botY - 12, lerp(leftX, rightX, t3), botY - 12, 26);
  }

  let bannerAlpha = constrain((p - 0.45) * 480, 0, 255);
  if (bannerAlpha > 5) {
    let bw = 580;
    let bh = 104;
    let bx = width / 2 - bw / 2;
    let by = height / 2 - bh / 2 - 10;

    fill(22, 20, 22, bannerAlpha);
    stroke(250, 198, 38, bannerAlpha);
    strokeWeight(3);
    rect(bx, by, bw, bh, 12);

    fill(255, 206, 46, bannerAlpha);
    textAlign(CENTER, CENTER);
    textSize(22);
    textStyle(BOLD);
    cleanText("CENSORED - THROW OUT", width / 2, by + 32);
  }
}

function drawAnimatedTapeStrip(x1, y1, x2, y2, h) {
  let minX = min(x1, x2);
  let w = abs(x2 - x1);
  if (w < 4) return;

  fill(246, 196, 36);
  stroke(32, 28, 22);
  strokeWeight(2);
  rect(minX, y1 - h / 2, w, h, 3);

  noStroke();
  fill(28, 26, 24);
  for (let sx = minX + 6; sx < minX + w - 10; sx += 24) {
    let segW = min(12, minX + w - sx);
    if (segW > 2) {
      quad(sx, y1 - h / 2 + 2, sx + segW, y1 - h / 2 + 2, sx + segW - 6, y1 + h / 2 - 2, sx - 6, y1 + h / 2 - 2);
    }
  }
}

function findHoveredBasketBook(ox, oy) {
  if (mouseY < 96 || mouseY > height - 15) return null;
  for (let i = books.length - 1; i >= 0; i--) {
    let b = books[i];
    if (b.state !== "IN_BASKET") continue;
    let bx = b.worldX + ox;
    let by = b.worldY + oy;
    if (mouseX >= bx && mouseX <= bx + b.w && mouseY >= by && mouseY <= by + b.h) {
      return b;
    }
  }
  return null;
}

function findHoveredShelfSlot(ox, oy) {
  if (mouseY < 104 || mouseY > height - 15) return null;
  for (let slot of shelfSlots) {
    let sx = slot.worldX + ox;
    let sy = slot.worldY + oy;
    if (mouseX >= sx - 6 && mouseX <= sx + slot.w + 6 && mouseY >= sy - 16 && mouseY <= sy + slot.h + 6) {
      return slot;
    }
  }
  return null;
}

function toggleExamineBook() {
  if (examinedBook) {
    examinedBook = null;
    playExamineSound(false);
    return;
  }

  if (heldBook) {
    examinedBook = heldBook;
    playExamineSound(true);
    return;
  }

  let ox = -fp.camX;
  let oy = -fp.camY;
  let hoveredBook = findHoveredBasketBook(ox, oy);
  if (hoveredBook) {
    examinedBook = hoveredBook;
    playExamineSound(true);
  }
}

function tryGrabOrSortAction() {
  if (gameState !== "PLAY" || examinedBook) return;
  let ox = -fp.camX;
  let oy = -fp.camY;

  if (heldBook) {
    let hoveredSlot = findHoveredShelfSlot(ox, oy);

    if (hoveredSlot && !hoveredSlot.filled) {
      hoveredSlot.filled = true;
      hoveredSlot.placedBook = heldBook;
      heldBook.state = "SHELVED";
      heldBook = null;
      playPlaceSound();

      fp.booksSorted = countCorrectlyPlacedBooks();

      if (fp.booksSorted >= TOTAL_BOOKS) {
        tapeAnimProgress = 0;
        tapeSoundPlayed = false;
        winSoundPlayed = false;
        gameState = "CENSOR_ANIM";
      } else if (areAllSlotsFilled()) {
        setBanner("All slots full, but only " + fp.booksSorted + "/" + TOTAL_BOOKS + " are right. Grab a book to fix.");
      } else {
        setBanner("Placed book. (" + fp.booksSorted + "/" + TOTAL_BOOKS + " in right spots)");
      }
    } else if (hoveredSlot && hoveredSlot.filled) {
      playMissSound();
      setBanner("Slot is already filled. Pick an open slot or grab a book.");
    } else {
      setBanner("Hover an open slot + E/Click to place, or Esc/X to return.");
    }
    return;
  }

  let hoveredSlot = findHoveredShelfSlot(ox, oy);
  if (hoveredSlot && hoveredSlot.filled && hoveredSlot.placedBook) {
    let grabbedFromShelf = hoveredSlot.placedBook;
    hoveredSlot.placedBook = null;
    hoveredSlot.filled = false;
    grabbedFromShelf.state = "HELD";
    heldBook = grabbedFromShelf;
    fp.booksSorted = countCorrectlyPlacedBooks();
    playPickupSound();
    setBanner("Grabbed from shelf. Place in another slot or Esc/X to return.");
    return;
  }

  let targetBook = findHoveredBasketBook(ox, oy);
  if (targetBook && targetBook.state === "IN_BASKET") {
    heldBook = targetBook;
    targetBook.state = "HELD";
    playPickupSound();
    setBanner("Grabbed book. F to examine, E/Click slot to place, Esc/X to return.");
  } else {
    setBanner("Hover a basket book + E to grab, E/Click slot to place, Esc/X to return.");
  }
}

function drawHUD() {
  fill(26, 34, 46, 255);
  noStroke();
  rect(0, 0, width, 60);

  safeImage(assets.hudBookIcon, 16, 12);
  fill(245, 206, 86);
  textAlign(LEFT, CENTER);
  textSize(11.5);
  textStyle(BOLD);
  cleanText("BOOKS SORTED: " + fp.booksSorted + " / " + TOTAL_BOOKS, 48, 21);

  let barX = 48;
  let barY = 38;
  let barW = 160;
  let barH = 10;
  fill(56, 68, 84);
  rect(barX, barY, barW, barH, 5);
  fill(88, 214, 141);
  rect(barX, barY, barW * (fp.booksSorted / TOTAL_BOOKS), barH, 5);

  fill(236, 242, 248);
  textAlign(LEFT, CENTER);
  textSize(10.5);
  textStyle(NORMAL);
  cleanText(bannerText, 232, 30, width - 252, 34);
}

function mousePressed() {
  ensureAudioContext();

  if (gameState === "START") {
    gameState = "PLAY";
    return;
  }

  if (gameState === "WIN") {
    resetShift();
    gameState = "PLAY";
    return;
  }

  if (gameState === "PLAY" && !examinedBook) {
    tryGrabOrSortAction();
  }
}

function keyPressed() {
  ensureAudioContext();

  if (gameState === "START") {
    if (keyCode === ENTER || keyCode === RETURN || key === " ") {
      gameState = "PLAY";
    }
    return;
  }

  if (key === "r" || key === "R") {
    resetShift();
    gameState = "PLAY";
    return;
  }

  if (keyCode === ESCAPE) {
    if (examinedBook) {
      examinedBook = null;
      playExamineSound(false);
    } else if (heldBook) {
      heldBook.state = "IN_BASKET";
      heldBook = null;
      setBanner("Set held book back into the Book Return Basket.");
    }
    return;
  }

  if (gameState !== "PLAY") return;

  if (key === "f" || key === "F") {
    toggleExamineBook();
    return;
  }

  if (examinedBook) return;

  if (key === "e" || key === "E") {
    tryGrabOrSortAction();
  } else if ((key === "x" || key === "X") && heldBook) {
    heldBook.state = "IN_BASKET";
    heldBook = null;
    setBanner("Set held book back into the Book Return Basket.");
  }
}