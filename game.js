// ===== Lesson 11: anti-cheat =====
// All the game is wrapped inside this function (an IIFE = a function that runs right away).
// Variables inside it live in its own Scope, so typing "score = 999999" in the Console
// can't reach the real score anymore!
(function () {
  // ===== Game settings =====
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d"); // ctx = the "pen" we draw with

  // The game world is always drawn as 800 x 450, even when the screen shows it bigger
  const GAME_WIDTH = 800;
  const GAME_HEIGHT = 450;

  // ===== Big and sharp screen (after Lesson 15) =====
  // The CSS makes the game as big as the window. Then the canvas gets more real pixels,
  // so it looks sharp and not blurry (High Resolution). pixelScale = real pixels per game pixel.
  let pixelScale = 1;
  function fitCanvas() {
    const shownWidth = canvas.clientWidth;          // how wide the game looks on the screen (no border)
    const sharpness = window.devicePixelRatio || 1; // good screens have more pixels
    pixelScale = Math.min(4, Math.max(1, shownWidth * sharpness / GAME_WIDTH));
    canvas.width = Math.round(GAME_WIDTH * pixelScale);
    canvas.height = Math.round(GAME_HEIGHT * pixelScale);
    // (a new canvas size resets the pen, so we set the scale again right away)
    ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
  }
  fitCanvas();
  window.addEventListener("resize", fitCanvas);

  const GROUND_HEIGHT = 60;       // how tall the ground is (in pixels)
  const GROUND_TOP = GAME_HEIGHT - GROUND_HEIGHT; // the y where the ground starts

  // Lesson 10: the world has 2 levels side by side. Level 1 is on the left,
  // level 2 (sunset!) is on the right. The palace gate takes you from 1 to 2.
  const LEVEL1_END = 6900;        // the right wall of level 1
  const LEVEL2_START = 7000;      // the left wall of level 2
  const WORLD_WIDTH = 10000;      // the world is much wider than the screen!
  const DOOR_X = 6650;            // the big mysterious palace gate at the end of level 1
  let currentLevel = 1;
  const START_X = 40;             // the start point, on the left side
  const SHOP_X = 110;             // the skin shop stall, right next to the start
  const SHOP_WIDTH = 150;
  const CAVE_START = 1500;        // the cave in the middle of the world
  const CAVE_END = 2600;
  const CAVE_CEILING = 150;       // about how high the cave ceiling is
  const WEAPON_SHOP_X = 4950;     // weapon stall, right before the prison
  const JAIL_X = 5470;            // the prison where our friend is stuck
  const JAIL_WIDTH = 300;
  const FINISH_X = 9700;          // the finish line, at the end of level 2

  // The left and right walls of the level we are in now
  function levelLeft() {
    return currentLevel === 1 ? 0 : LEVEL2_START;
  }
  function levelRight() {
    return currentLevel === 1 ? LEVEL1_END : WORLD_WIDTH;
  }

  // ===== Our hearts and the game summary numbers =====
  const MAX_HEARTS = 5; // Noam chose 5 (Lesson 8)
  let playerHearts = MAX_HEARTS;
  let hitsTaken = 0;     // how many times something hit us
  let timesOut = 0;      // how many times we ran out of hearts
  let jumpsCount = 0;
  let guardHits = 0;     // how many times we hit the knights with a weapon
  const journey = [];    // where we were during the game (for the map at the end)
  const hitSpots = [];   // where in the journey we got hit
  let endingTimer = 0;   // counts frames in the ending scene

  // ===== Physics settings (try changing these!) =====
  let gravity = 0.6;     // how hard the world pulls down. Moon: 0.1, heavy planet: 1.5
  let jumpForce = 10.1;  // how strong the jump is (10.1 = about 2.5 slimes high)
  let friction = 0.8;    // how fast the slime stops (smaller = stops faster)
  let moveSpeed = 1.2;   // how fast the slime speeds up when you hold an arrow
  let maxSpeed = 6;      // the fastest the slime can walk

  let frameCount = 0;    // counts every frame, used for animations
  let worldTime = 0;     // counts frames only while playing (obstacles use it)
  let timerFrames = 0;   // how long this run has taken
  let cameraX = 0;       // how far right the camera has moved in the world
  let gameState = "start"; // "start", "shop", "play", "paused", "door", "gameover" or "won"
  let finishTime = 0;
  let coinCount = 0;     // how many gold coins we have

  // ===== Score (Lesson 9) =====
  // Points for good things: coin 10, bat or knight 100, chest 50, freeing the friend 500
  const POINTS = { coin: 10, enemy: 100, chest: 50, friend: 500, boss: 1000 };
  let score = 0;
  const scorePops = []; // the "+100" that floats up where we got the points

  function addScore(points, x, y) {
    score += points;
    if (score > highScore) { // a new record!
      highScore = score;
      saveHighScore();
    }
    if (points > POINTS.coin) { // coins already show "+1", so only big points float up
      scorePops.push({ x: x, y: y, text: "+" + points, life: 60 });
    }
  }

  function updateScorePops() {
    for (const pop of scorePops) {
      pop.y -= 0.7;
      pop.life--;
    }
    for (let i = scorePops.length - 1; i >= 0; i--) {
      if (scorePops[i].life <= 0) scorePops.splice(i, 1);
    }
  }

  function drawScorePops() {
    for (const pop of scorePops) {
      ctx.globalAlpha = Math.min(1, pop.life / 30);
      drawText(pop.text, pop.x, pop.y, 20, "#fff27a", "rgba(80, 50, 0, 0.85)");
      ctx.globalAlpha = 1;
    }
  }
  let message = "";      // a short message on the screen (like "You bought a sword!")
  let messageTimer = 0;

  function showMessage(text) {
    message = text;
    messageTimer = 150; // 2.5 seconds
  }

  // ===== High Score with a secret signature (Lesson 11) =====
  // The best score is saved in the browser (Local Storage), next to a Checksum:
  // a number calculated from the score. Change the score without fixing the Checksum = caught!
  const HIGH_SCORE_KEY = "slimeHighScore";
  const CHECKSUM_KEY = "slimeHighScoreChecksum";
  let highScore = 0;

  function makeChecksum(value) {
    const text = "blue-slime-" + value + "-gold-crown";
    let sum = 7;
    for (const letter of text) {
      sum = (sum * 31 + letter.charCodeAt(0)) % 1000000007; // mix every letter in
    }
    return String(sum);
  }

  function saveHighScore() {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
      localStorage.setItem(CHECKSUM_KEY, makeChecksum(highScore));
    } catch (error) { /* can't save in this browser: the game still works */ }
  }

  // Validation: believe the saved score only if its Checksum is right.
  // Gives back true if it's OK, false if somebody cheated (then it goes back to 0)
  function loadHighScore() {
    highScore = 0;
    try {
      const saved = localStorage.getItem(HIGH_SCORE_KEY);
      if (saved === null) return true; // no high score yet
      const value = Number(saved);
      if (Number.isInteger(value) && value >= 0 &&
          localStorage.getItem(CHECKSUM_KEY) === makeChecksum(saved)) {
        highScore = value;
        return true;
      }
      saveHighScore(); // a fake! save 0 instead
      return false;
    } catch (error) {
      return true;
    }
  }

  if (!loadHighScore()) {
    showMessage("!תפסתי רמאי! השיא חזר ל-0");
    messageTimer = 480; // 8 seconds, so we have time to read it
  }

  // Pick a random number between min and max
  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  // Pick a random item from a list
  function randomItem(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  // Write text on the canvas (Hebrew goes right-to-left)
  function drawText(text, x, y, size, color, outline) {
    ctx.font = "bold " + size + "px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = /[֐-׿]/.test(text) ? "rtl" : "ltr"; // Hebrew letters? right-to-left
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = Math.max(3, size / 6);
      ctx.lineJoin = "round";
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  // ===== Sky =====
  // A real sky is dark blue at the top and pale near the horizon
  function drawSky() {
    // World 2, Lava Land: a dark smoky sky that glows red near the hot ground
    if (currentLevel === 2) {
      const lavaSky = ctx.createLinearGradient(0, 0, 0, GROUND_TOP);
      lavaSky.addColorStop(0, "#160505");    // almost black smoke (top)
      lavaSky.addColorStop(0.45, "#4a0f0a"); // dark red
      lavaSky.addColorStop(0.8, "#9c2a0e");  // red
      lavaSky.addColorStop(1, "#ff7a1f");    // orange glow (horizon)
      ctx.fillStyle = lavaSky;
      ctx.fillRect(0, 0, GAME_WIDTH, GROUND_TOP);
      return;
    }
    const gradient = ctx.createLinearGradient(0, 0, 0, GROUND_TOP);
    gradient.addColorStop(0, "#2f7fd6");   // deep blue (top)
    gradient.addColorStop(0.6, "#7fbcef"); // lighter blue
    gradient.addColorStop(1, "#dcecf7");   // almost white (horizon)
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, GAME_WIDTH, GROUND_TOP);
  }

  // ===== Sun =====
  // The sun is very far away, so it doesn't move when the camera moves
  const sun = {
    x: 110,            // top-left part of the sky
    y: 90,
    radius: 32,
    rayCount: 16,
    rayLength: 70,
    angle: 0,          // how much the rays are turned
    spinSpeed: 0.002   // the rays slowly spin
  };

  function drawSun() {
    // Big soft glow around the sun
    const glow = ctx.createRadialGradient(sun.x, sun.y, sun.radius, sun.x, sun.y, sun.radius * 5);
    glow.addColorStop(0, "rgba(255, 245, 200, 0.7)");
    glow.addColorStop(1, "rgba(255, 245, 200, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - sun.radius * 5, sun.y - sun.radius * 5, sun.radius * 10, sun.radius * 10);

    // Soft rays: thin see-through triangles that fade out
    for (let i = 0; i < sun.rayCount; i++) {
      const rayAngle = sun.angle + (i / sun.rayCount) * Math.PI * 2;
      const length = sun.radius + sun.rayLength * (i % 2 === 0 ? 1 : 0.6); // long, short, long...
      const spread = 0.06;
      const tipX = sun.x + Math.cos(rayAngle) * length;
      const tipY = sun.y + Math.sin(rayAngle) * length;

      const rayGradient = ctx.createLinearGradient(sun.x, sun.y, tipX, tipY);
      rayGradient.addColorStop(0, "rgba(255, 240, 170, 0.8)");
      rayGradient.addColorStop(1, "rgba(255, 240, 170, 0)");
      ctx.fillStyle = rayGradient;
      ctx.beginPath();
      ctx.moveTo(sun.x + Math.cos(rayAngle - spread) * sun.radius, sun.y + Math.sin(rayAngle - spread) * sun.radius);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(sun.x + Math.cos(rayAngle + spread) * sun.radius, sun.y + Math.sin(rayAngle + spread) * sun.radius);
      ctx.closePath();
      ctx.fill();
    }

    // Sun body: white-hot in the middle, yellow at the edge
    const body = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sun.radius);
    body.addColorStop(0, "#fffef0");
    body.addColorStop(0.7, "#fff3a0");
    body.addColorStop(1, "#ffd84a");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, sun.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // ===== Mountains =====
  // Real mountains are bumpy, not perfect triangles.
  // We make a bumpy line ("ridge") by starting with a few peaks and adding
  // random bumps in the middle again and again, smaller each time.
  function makeRidge(minHeight, maxHeight, bumpiness) {
    const count = 128;  // how many points along the ridge
    const firstStep = 16; // start with a few big peaks, 16 points apart
    const heights = new Array(count + 1);
    for (let i = 0; i <= count; i += firstStep) {
      heights[i] = Math.random();
    }
    // The end is the same height as the start, so we can repeat the mountains
    // one after another with no gap
    heights[count] = heights[0];

    let step = firstStep;
    let bump = 0.35;
    while (step > 1) {
      const half = step / 2;
      for (let i = half; i < count; i += step) {
        heights[i] = (heights[i - half] + heights[i + half]) / 2 + randomBetween(-bump, bump);
      }
      bump *= bumpiness;
      step = half;
    }

    // Stretch the heights so the lowest is minHeight and the highest is maxHeight
    const low = Math.min(...heights);
    const high = Math.max(...heights);
    for (let i = 0; i <= count; i++) {
      heights[i] = minHeight + (heights[i] - low) / (high - low) * (maxHeight - minHeight);
    }

    // Turn heights into points on the screen
    return heights.map((height, i) => ({
      x: (i / count) * GAME_WIDTH,
      y: GROUND_TOP - height
    }));
  }

  // 3 rows of mountains. Far mountains look paler and bluer (because of the air!)
  // "parallax": far things move slower than near things when the camera moves
  const mountainLayers = [
    { // far: hazy gray-blue, tallest, with snow on top
      points: makeRidge(90, 250, 0.55),
      topColor: "#a9a9b2", bottomColor: "#c9ccd4",
      snow: true,
      parallax: 0.1
    },
    { // middle: gray-brown
      points: makeRidge(50, 160, 0.5),
      topColor: "#7d7166", bottomColor: "#9b8f80",
      snow: false,
      parallax: 0.25
    },
    { // near: light brown, lowest
      points: makeRidge(15, 75, 0.5),
      topColor: "#b08a5f", bottomColor: "#c9a57a",
      snow: false,
      parallax: 0.4
    }
  ];

  // Draw the mountain shape (the ridge line down to the ground)
  function traceRidge(points) {
    ctx.beginPath();
    ctx.moveTo(0, GROUND_TOP);
    for (const point of points) {
      ctx.lineTo(point.x, point.y);
    }
    ctx.lineTo(GAME_WIDTH, GROUND_TOP);
    ctx.closePath();
  }

  function drawMountainShape(layer) {
    const highest = Math.min(...layer.points.map(p => p.y));

    // Fill: a bit darker at the top, lighter at the bottom
    const gradient = ctx.createLinearGradient(0, highest, 0, GROUND_TOP);
    gradient.addColorStop(0, layer.topColor);
    gradient.addColorStop(1, layer.bottomColor);
    ctx.fillStyle = gradient;
    traceRidge(layer.points);
    ctx.fill();

    // Snow: paint white, but only inside the mountain shape ("clip")
    if (layer.snow) {
      ctx.save();
      traceRidge(layer.points);
      ctx.clip();
      const snowLine = highest + 60;
      const snow = ctx.createLinearGradient(0, highest, 0, snowLine);
      snow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      snow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = snow;
      ctx.fillRect(0, highest, GAME_WIDTH, snowLine - highest);
      ctx.restore();
    }
  }

  // Draw a mountain row twice, side by side, so it never runs out when the camera moves
  function drawMountainLayer(layer) {
    const shift = Math.round(cameraX * layer.parallax) % GAME_WIDTH;
    // The second copy overlaps by 1 pixel, so no thin line shows between them
    for (const offset of [-shift, GAME_WIDTH - shift - 1]) {
      ctx.save();
      ctx.translate(offset, 0);
      drawMountainShape(layer);
      ctx.restore();
    }
  }

  // ===== Clouds =====
  const CLOUD_COUNT = 5;
  const CLOUD_PARALLAX = 0.15; // clouds move a little when the camera moves

  // Each cloud is made of many round "puffs". We choose them ONE time,
  // when the game starts (if we chose every frame, the clouds would jump around!)
  const clouds = [];
  while (clouds.length < CLOUD_COUNT) {
    const x = randomBetween(80, GAME_WIDTH - 80);
    const y = randomBetween(50, 190);   // only in the top part of the sky

    // Don't cover the sun: if too close, pick another place
    if (Math.hypot(x - sun.x, y - sun.y) < 130) continue;

    const size = randomBetween(0.6, 1.2); // some clouds are bigger, some smaller
    const width = randomBetween(120, 180) * size;
    const puffs = [];

    // Bottom row: small puffs side by side (the bottom of a cloud is flat)
    const bottomCount = Math.floor(randomBetween(6, 9));
    for (let p = 0; p < bottomCount; p++) {
      puffs.push({
        dx: (p / (bottomCount - 1) - 0.5) * width,
        dy: randomBetween(-4, 2),
        r: randomBetween(13, 18) * size
      });
    }
    // Top: a few big puffs that make the cloud "fluffy"
    const topCount = Math.floor(randomBetween(3, 6));
    for (let p = 0; p < topCount; p++) {
      puffs.push({
        dx: randomBetween(-0.35, 0.35) * width,
        dy: randomBetween(-26, -10) * size,
        r: randomBetween(20, 32) * size
      });
    }

    clouds.push({ x: x, y: y, size: size, puffs: puffs });
  }

  // Draw one cloud: all the puffs as ONE white shape, with a flat bottom,
  // white on top and a little gray at the bottom (like a real shadow)
  function drawCloud(cloud, x) {
    const flatBottom = cloud.y + 10 * cloud.size;
    const top = cloud.y - 60 * cloud.size;

    ctx.save();
    // Only draw above the flat bottom line
    ctx.beginPath();
    ctx.rect(x - 200, 0, 400, flatBottom);
    ctx.clip();

    // One path with all the puffs, so we don't see the circles inside
    ctx.beginPath();
    for (const puff of cloud.puffs) {
      ctx.moveTo(x + puff.dx + puff.r, cloud.y + puff.dy);
      ctx.arc(x + puff.dx, cloud.y + puff.dy, puff.r, 0, Math.PI * 2);
    }
    const shade = ctx.createLinearGradient(0, top, 0, flatBottom);
    shade.addColorStop(0, "#ffffff");
    shade.addColorStop(0.55, "#f4f6fa");
    shade.addColorStop(1, "#c3ccd9");
    ctx.fillStyle = shade;
    ctx.shadowColor = "rgba(255, 255, 255, 0.8)"; // soft fuzzy edges
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.restore();
  }

  function drawClouds() {
    // When a cloud leaves one side of the screen, it comes back on the other side
    const loop = GAME_WIDTH + 300;
    for (const cloud of clouds) {
      const x = ((cloud.x - cameraX * CLOUD_PARALLAX) % loop + loop) % loop - 150;
      drawCloud(cloud, x);
    }
  }

  // ===== Grass =====
  const GRASS_COLORS = ["#2d6e1f", "#3a8a26", "#4b9e2f", "#5db33a", "#6fc246"];
  const FLOWER_COLORS = ["#ff5c8a", "#ffe14d", "#ffffff", "#b57bff"];

  // Is this x inside the cave? (no grass grows in a cave!)
  function isInCave(x) {
    return x > CAVE_START && x < CAVE_END;
  }

  // ===== Pits (deep holes!) =====
  // Fall in = lose a heart and go back to the edge of the pit
  const pits = [
    { x1: 610,  x2: 700 },
    { x1: 3660, x2: 3760 },
    { x1: 4375, x2: 4445 },
    { x1: 5950, x2: 6050 },   // between the prison and the finish line
    { x1: 6280, x2: 6390 },
    { x1: 7700, x2: 8000 }    // level 2: too wide to jump! ride the moving platform
  ];

  function isPitAt(x) {
    return pits.some(pit => x > pit.x1 && x < pit.x2);
  }

  // ===== Platforms (Lesson 4) =====
  // Stone ledges to jump on. Like stairs: each one is a little higher.
  // height = how high the top is above the ground (one slime = 32 pixels)
  const PLATFORM_THICKNESS = 14;
  const platforms = [
    // 3 at the start: stairs up over the rolling fireball
    { x: 840,  width: 60,  height: 50 },
    { x: 920,  width: 70,  height: 105 },
    { x: 1060, width: 100, height: 160 },
    // 3 near the end (after the prison): a bridge over the pit
    { x: 5840, width: 70,  height: 50 },
    { x: 5960, width: 80,  height: 105 },
    { x: 6090, width: 80,  height: 160 }
  ];
  for (const platform of platforms) {
    platform.top = GROUND_TOP - platform.height; // the y of the top of the platform
  }

  // ===== Moving platform (Lesson 10) =====
  // Goes left and right over the wide pit in level 2, and carries the slime!
  const movingPlatforms = [
    { x: 7700, width: 90, height: 40, minX: 7700, maxX: 8000 - 90, speed: 1.3, dir: 1, dx: 0 }
  ];
  for (const platform of movingPlatforms) {
    platform.top = GROUND_TOP - platform.height;
    platform.startX = platform.x;
  }

  function updateMovingPlatforms() {
    for (const p of movingPlatforms) {
      const oldX = p.x;
      p.x += p.speed * p.dir;
      if (p.x >= p.maxX) { p.x = p.maxX; p.dir = -1; } // turn around at the end
      if (p.x <= p.minX) { p.x = p.minX; p.dir = 1; }
      p.dx = p.x - oldX;
      // Standing on it? Then the slime rides along
      if (player.standingOn === p) player.x += p.dx;
    }
  }

  function resetMovingPlatforms() {
    for (const p of movingPlatforms) {
      p.x = p.startX;
      p.dir = 1;
      p.dx = 0;
    }
    player.standingOn = null;
  }

  function drawPlatforms() {
    for (const p of platforms.concat(movingPlatforms)) {
      if (!isAreaVisible(p.x - 10, p.x + p.width + 10)) continue;
      // Soft shadow on the ground below
      ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
      ctx.beginPath();
      ctx.ellipse(p.x + p.width / 2, GROUND_TOP + 3, p.width / 2, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Stone slab
      const stone = ctx.createLinearGradient(0, p.top, 0, p.top + PLATFORM_THICKNESS);
      if (p.x >= LEVEL2_START) {
        // World 2, Lava Land: black volcanic stone
        stone.addColorStop(0, "#5a4440");
        stone.addColorStop(1, "#1e1412");
      } else {
        stone.addColorStop(0, "#9a9187");
        stone.addColorStop(1, "#5e574f");
      }
      ctx.fillStyle = stone;
      ctx.beginPath();
      ctx.roundRect(p.x, p.top, p.width, PLATFORM_THICKNESS, 4);
      ctx.fill();
      // Cracks between the stones
      ctx.strokeStyle = "rgba(40, 35, 30, 0.5)";
      ctx.lineWidth = 1;
      for (let x = p.x + 22; x < p.x + p.width - 8; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, p.top + 5);
        ctx.lineTo(x + 2, p.top + PLATFORM_THICKNESS);
        ctx.stroke();
      }
      if (p.x >= LEVEL2_START) {
        // Lava Land: no grass, a hot glowing crack on top instead
        ctx.fillStyle = "rgba(255, 120, 30, " + (0.55 + Math.sin(frameCount * 0.06 + p.x) * 0.25) + ")";
        ctx.fillRect(p.x + 4, p.top, p.width - 8, 2);
      } else {
        // Grass on top
        ctx.fillStyle = "#4b9e2f";
        ctx.fillRect(p.x + 1, p.top - 2, p.width - 2, 5);
        ctx.fillStyle = "#3a8a24";
        for (let x = p.x + 3; x < p.x + p.width - 3; x += 5) {
          ctx.fillRect(x, p.top - 5 - (x % 3), 2, 5);
        }
      }
      // A moving platform has glowing arrows: "I move!"
      if (p.speed) {
        ctx.fillStyle = "rgba(255, 200, 90, " + (0.6 + Math.sin(frameCount * 0.1) * 0.3) + ")";
        const mid = p.top + PLATFORM_THICKNESS / 2;
        for (const side of [-1, 1]) {
          const tip = p.x + p.width / 2 + side * 30;
          ctx.beginPath();
          ctx.moveTo(tip, mid);
          ctx.lineTo(tip - side * 8, mid - 5);
          ctx.lineTo(tip - side * 8, mid + 5);
          ctx.fill();
        }
      }
    }
  }

  // Is the slime falling onto a platform right now? (only from above)
  function platformUnderPlayer() {
    const bottom = player.y + player.height;
    const lastBottom = bottom - player.vy; // where the bottom was one frame ago
    return platforms.concat(movingPlatforms).find(p =>
      player.vy >= 0 &&
      lastBottom <= p.top + 0.01 && bottom >= p.top &&
      player.x + player.width - 8 > p.x && player.x + 8 < p.x + p.width  // 8 pixels of mercy
    ) || null;
  }

  // ===== Golden treasure chest + shield (Lesson 9, Noam's design) =====
  // The chest sits on the floor at the end of the cave (Noam moved it here).
  // Touch it: it opens and gives a glowing shield for 8 seconds. Nothing can hurt you!
  const SHIELD_TIME = 8 * 60; // 8 seconds (60 frames every second)
  const chest = {
    x: CAVE_END - 15, // middle-bottom of the chest
    y: GROUND_TOP,
    width: 30,
    height: 22,
    opened: false,
    openTimer: 0  // counts frames after opening (for the lid and the light)
  };
  let shieldTimer = 0; // frames of shield left (0 = no shield)

  function updateChestAndShield() {
    if (shieldTimer > 0) shieldTimer--;
    if (chest.opened) {
      chest.openTimer++;
      return;
    }
    const touching = player.x + player.width > chest.x - chest.width / 2 &&
                     player.x < chest.x + chest.width / 2 &&
                     player.y + player.height > chest.y - chest.height &&
                     player.y < chest.y;
    if (touching) {
      chest.opened = true;
      shieldTimer = SHIELD_TIME;
      showMessage("!מגן זוהר ל-8 שניות");
      addScore(POINTS.chest, chest.x, chest.y - 40);
      // A happy treasure sound: 4 notes going up
      playTone(523, 523, 0.12, "square", 0.06, 0);
      playTone(659, 659, 0.12, "square", 0.06, 0.12);
      playTone(784, 784, 0.12, "square", 0.06, 0.24);
      playTone(1047, 1047, 0.35, "square", 0.06, 0.36);
    }
  }

  function drawChest() {
    if (!isVisible(chest.x, 60)) return;
    const left = chest.x - chest.width / 2;
    const bottom = chest.y;
    const w = chest.width;
    const boxH = 14; // the bottom part of the chest
    const gold = ctx.createLinearGradient(left, 0, left + w, 0);
    gold.addColorStop(0, "#fff0a0");
    gold.addColorStop(0.4, "#ffc81e");
    gold.addColorStop(1, "#a06a00");

    // A soft golden glow around it (before opening)
    if (!chest.opened) {
      ctx.fillStyle = "rgba(255, 210, 60, " + (0.18 + Math.sin(frameCount * 0.08) * 0.08) + ")";
      ctx.beginPath();
      ctx.ellipse(chest.x, bottom - 12, 30, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Light shining out of the open chest
    if (chest.opened && chest.openTimer < 120) {
      const fade = 1 - chest.openTimer / 120;
      ctx.fillStyle = "rgba(255, 240, 150, " + (0.6 * fade) + ")";
      ctx.beginPath();
      ctx.moveTo(left + 3, bottom - boxH);
      ctx.lineTo(chest.x - 30, bottom - boxH - 90);
      ctx.lineTo(chest.x + 30, bottom - boxH - 90);
      ctx.lineTo(left + w - 3, bottom - boxH);
      ctx.closePath();
      ctx.fill();
    }

    // Bottom box
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.roundRect(left, bottom - boxH, w, boxH, 2);
    ctx.fill();
    ctx.strokeStyle = "#6b4500";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Lid: closed = round top on the box, open = tipped back
    ctx.save();
    ctx.translate(left, bottom - boxH); // the hinge at the back-left
    if (chest.opened) ctx.rotate(-Math.min(1.9, chest.openTimer * 0.15));
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -5);
    ctx.quadraticCurveTo(w / 2, -14, w, -5);
    ctx.lineTo(w, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Dark metal bands and a lock
    ctx.fillStyle = "rgba(90, 55, 0, 0.8)";
    ctx.fillRect(left + 6, bottom - boxH, 3, boxH);
    ctx.fillRect(left + w - 9, bottom - boxH, 3, boxH);
    if (!chest.opened) {
      ctx.fillStyle = "#5a3a00";
      ctx.beginPath();
      ctx.roundRect(chest.x - 3, bottom - boxH - 2, 6, 7, 1);
      ctx.fill();
    }

    // Sparkles ✨
    if (!chest.opened) {
      for (let i = 0; i < 3; i++) {
        const t = (frameCount * 0.03 + i * 2.1) % (Math.PI * 2);
        const size = Math.max(0, Math.sin(t)) * 3;
        const sx = chest.x + Math.cos(i * 2.5) * 16;
        const sy = bottom - 18 + Math.sin(i * 1.7) * 8;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx - size, sy); ctx.lineTo(sx + size, sy);
        ctx.moveTo(sx, sy - size); ctx.lineTo(sx, sy + size);
        ctx.stroke();
      }
    }
  }

  // ===== Hearts to collect (Lesson 9, Noam chose: easier with 5 hearts) =====
  // A floating heart gives back 1 lost heart. If all hearts are full, it waits for later.
  const heartPickups = [
    { x: 1420 }, // before the cave
    { x: 2660 }, // after the cave (after the bat)
    { x: 4940 }  // before the knights
  ];
  for (const h of heartPickups) h.taken = false;

  function collectHeartPickups() {
    for (const h of heartPickups) {
      if (h.taken || playerHearts >= MAX_HEARTS) continue;
      const touching = Math.abs(player.x + player.width / 2 - h.x) < 26 &&
                       player.y < GROUND_TOP - 20 && player.y + player.height > GROUND_TOP - 55;
      if (touching) {
        h.taken = true;
        playerHearts++;
        showMessage("!קיבלת לב ❤️");
        playTone(660, 1320, 0.25, "triangle", 0.08); // "bling!"
        playTone(990, 1980, 0.3, "triangle", 0.05, 0.1);
      }
    }
  }

  function drawHeartPickups() {
    for (const h of heartPickups) {
      if (h.taken || !isVisible(h.x, 40)) continue;
      const bob = Math.sin(frameCount * 0.06 + h.x) * 4; // floats up and down
      const y = GROUND_TOP - 50 + bob;
      // Pink glow behind it
      ctx.fillStyle = "rgba(255, 90, 120, " + (0.2 + Math.sin(frameCount * 0.1) * 0.08) + ")";
      ctx.beginPath();
      ctx.arc(h.x, y + 12, 22, 0, Math.PI * 2);
      ctx.fill();
      const beat = 1 + Math.max(0, Math.sin(frameCount * 0.12)) * 0.08;
      drawRealHeart(h.x, y, 13 * beat, true);
    }
  }

  // The glowing shield bubble around the slime
  function drawShield(centerX, bottom) {
    if (shieldTimer <= 0) return;
    // Blinks in the last 2 seconds, so you know it's ending
    if (shieldTimer < 120 && Math.floor(shieldTimer / 8) % 2 === 0) return;
    const r = 34 + Math.sin(frameCount * 0.15) * 2;
    const cy = bottom - 18;
    const bubble = ctx.createRadialGradient(centerX - 8, cy - 10, 4, centerX, cy, r);
    bubble.addColorStop(0, "rgba(255, 255, 255, 0.05)");
    bubble.addColorStop(0.75, "rgba(120, 220, 255, 0.18)");
    bubble.addColorStop(1, "rgba(120, 220, 255, 0.55)");
    ctx.fillStyle = bubble;
    ctx.beginPath();
    ctx.arc(centerX, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = "#7fe0ff";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = "rgba(190, 240, 255, 0.85)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    // A shine on the bubble
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centerX, cy, r - 6, Math.PI * 1.1, Math.PI * 1.4);
    ctx.stroke();
  }

  // Make lots of grass blades ONE time, along the whole world.
  // Back blades are darker (in shadow), front blades are lighter (in the sun).
  const grassBlades = [];
  for (let row = 0; row < 2; row++) {
    for (let x = 0; x < WORLD_WIDTH; x += 2.5) {
      if (isInCave(x) || isPitAt(x)) continue;
      grassBlades.push({
        x: x + randomBetween(-1.5, 1.5),
        baseY: GROUND_TOP + 6 + row * 4,
        height: randomBetween(8, 20),
        bend: randomBetween(-6, 6),  // blades bend a bit left or right
        width: randomBetween(1.5, 3),
        color: row === 0 ? randomItem(GRASS_COLORS.slice(0, 3)) : randomItem(GRASS_COLORS.slice(2))
      });
    }
  }

  // Little flowers poking out of the grass
  const flowers = [];
  while (flowers.length < 70) {
    const x = randomBetween(20, WORLD_WIDTH - 20);
    if (isInCave(x) || isPitAt(x)) continue;
    flowers.push({ x: x, y: GROUND_TOP - randomBetween(4, 12), color: randomItem(FLOWER_COLORS) });
  }

  // Little dark spots in the dirt to make it look like soil
  const soilSpots = [];
  for (let i = 0; i < 450; i++) {
    soilSpots.push({
      x: randomBetween(0, WORLD_WIDTH),
      y: randomBetween(GROUND_TOP + 22, GAME_HEIGHT),
      r: randomBetween(1, 3)
    });
  }

  // Is this x on the screen right now? (no need to draw things we can't see)
  function isVisible(x, margin) {
    return x > cameraX - margin && x < cameraX + GAME_WIDTH + margin;
  }

  // Is any part of the area from left to right on the screen?
  function isAreaVisible(left, right) {
    return right > cameraX && left < cameraX + GAME_WIDTH;
  }

  // The ground is drawn in "world" position (the camera moves it)
  function drawGround() {
    // World 2, Lava Land: black rock and lava cracks instead of grass and flowers
    if (currentLevel === 2) {
      drawLavaGround();
      for (const pit of pits) {
        if (isAreaVisible(pit.x1 - 10, pit.x2 + 10)) drawPit(pit);
      }
      return;
    }
    // Grass field on top
    const grassGradient = ctx.createLinearGradient(0, GROUND_TOP, 0, GROUND_TOP + 22);
    grassGradient.addColorStop(0, "#4b9e2f");
    grassGradient.addColorStop(1, "#2d6e1f");
    ctx.fillStyle = grassGradient;
    ctx.fillRect(cameraX, GROUND_TOP, GAME_WIDTH, 22);

    // Dirt (soil) under the grass
    const dirtGradient = ctx.createLinearGradient(0, GROUND_TOP + 18, 0, GAME_HEIGHT);
    dirtGradient.addColorStop(0, "#6b4a2b");
    dirtGradient.addColorStop(1, "#3e2a17");
    ctx.fillStyle = dirtGradient;
    ctx.fillRect(cameraX, GROUND_TOP + 18, GAME_WIDTH, GROUND_HEIGHT - 18);

    ctx.fillStyle = "rgba(30, 18, 8, 0.5)";
    for (const spot of soilSpots) {
      if (!isVisible(spot.x, 5)) continue;
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stone floor inside the cave
    if (isAreaVisible(CAVE_START, CAVE_END)) {
      drawCaveFloor();
    }

    // Pits: deep, dark holes in the ground
    for (const pit of pits) {
      if (isAreaVisible(pit.x1 - 10, pit.x2 + 10)) drawPit(pit);
    }

    // Grass blades: thin curved leaves, wide at the bottom and pointy at the top
    for (const blade of grassBlades) {
      if (!isVisible(blade.x, 10)) continue;
      const tipX = blade.x + blade.bend;
      const tipY = blade.baseY - blade.height;
      ctx.fillStyle = blade.color;
      ctx.beginPath();
      ctx.moveTo(blade.x - blade.width / 2, blade.baseY);
      ctx.quadraticCurveTo(blade.x, blade.baseY - blade.height * 0.6, tipX, tipY);
      ctx.quadraticCurveTo(blade.x + blade.width / 2, blade.baseY - blade.height * 0.5, blade.x + blade.width / 2, blade.baseY);
      ctx.closePath();
      ctx.fill();
    }

    // Flowers: a green stem, 5 petals and a yellow middle
    for (const flower of flowers) {
      if (!isVisible(flower.x, 10)) continue;
      ctx.strokeStyle = "#2d6e1f";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(flower.x, flower.y);
      ctx.lineTo(flower.x, GROUND_TOP + 8);
      ctx.stroke();

      ctx.fillStyle = flower.color;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(flower.x + Math.cos(a) * 3, flower.y + Math.sin(a) * 3, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#ffb300";
      ctx.beginPath();
      ctx.arc(flower.x, flower.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw one pit: dark and deep, with rocky walls
  function drawPit(pit) {
    const width = pit.x2 - pit.x1;

    // The deep darkness (gets black further down)
    const deep = ctx.createLinearGradient(0, GROUND_TOP, 0, GROUND_TOP + 50);
    deep.addColorStop(0, "#3a2616");
    deep.addColorStop(1, "#000000");
    ctx.fillStyle = deep;
    ctx.fillRect(pit.x1, GROUND_TOP - 1, width, GAME_HEIGHT - GROUND_TOP + 1);

    // Rocky walls on both sides (bumpy edges)
    for (const side of [-1, 1]) {
      const edge = side < 0 ? pit.x1 : pit.x2;
      const wall = ctx.createLinearGradient(0, GROUND_TOP, 0, GAME_HEIGHT);
      wall.addColorStop(0, "#5a3d22");
      wall.addColorStop(1, "#140c06");
      ctx.fillStyle = wall;
      ctx.beginPath();
      ctx.moveTo(edge, GROUND_TOP);
      for (let y = GROUND_TOP; y <= GAME_HEIGHT; y += 8) {
        const bump = 4 + Math.sin(y * 0.7 + edge) * 3;
        ctx.lineTo(edge - side * bump, y);
      }
      ctx.lineTo(edge, GAME_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }

    // Grass edge hanging over the hole
    ctx.fillStyle = currentLevel === 2 ? "#3b2622" : "#3a8a26"; // (Lava Land: black rock, no grass)
    ctx.beginPath();
    ctx.roundRect(pit.x1 - 6, GROUND_TOP - 2, 10, 7, 3);
    ctx.roundRect(pit.x2 - 4, GROUND_TOP - 2, 10, 7, 3);
    ctx.fill();

    // A little warning sign before the pit
    const signX = pit.x1 - 22;
    ctx.fillStyle = "#6b4423";
    ctx.fillRect(signX - 1.5, GROUND_TOP - 30, 3, 30);
    ctx.fillStyle = "#ffcc00";
    ctx.beginPath();
    ctx.moveTo(signX, GROUND_TOP - 46);
    ctx.lineTo(signX + 11, GROUND_TOP - 28);
    ctx.lineTo(signX - 11, GROUND_TOP - 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#222";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawText("!", signX, GROUND_TOP - 33, 12, "#222");
  }

  // ===== Cave =====
  // The cave is a big rock hill with a tunnel through it

  // Bumpy cave ceiling (made ONE time)
  const caveCeiling = [];
  for (let x = CAVE_START + 70; x < CAVE_END - 70; x += 25) {
    caveCeiling.push({ x: x, y: CAVE_CEILING + randomBetween(-18, 18) });
  }
  caveCeiling.push({ x: CAVE_END - 70, y: CAVE_CEILING });

  // How low is the ceiling at this x? (we use it to hang things from the ceiling)
  function ceilingYAt(x) {
    for (let i = 0; i < caveCeiling.length - 1; i++) {
      const a = caveCeiling[i];
      const b = caveCeiling[i + 1];
      if (x >= a.x && x <= b.x) {
        return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
      }
    }
    return CAVE_CEILING;
  }

  // The top of the rock hill (bumpy)
  const hillTop = [];
  for (let x = CAVE_START - 40; x <= CAVE_END + 40; x += 40) {
    hillTop.push({ x: x, y: randomBetween(22, 55) });
  }

  // Rock texture spots on the hill and inside the cave
  const rockSpots = [];
  for (let i = 0; i < 260; i++) {
    rockSpots.push({
      x: randomBetween(CAVE_START - 150, CAVE_END + 150),
      y: randomBetween(30, GROUND_TOP),
      r: randomBetween(3, 14),
      light: Math.random() < 0.3 // some spots are lighter (bumps that catch the light)
    });
  }

  // Lava drips hang from these spots (they get long stalactites)
  const LAVA_DRIP_SPOTS = [2160, 2460];

  // Stalactites: pointy rocks hanging from the ceiling
  const stalactites = [];
  for (let x = CAVE_START + 90; x < CAVE_END - 90; x += randomBetween(35, 70)) {
    if (LAVA_DRIP_SPOTS.some(d => Math.abs(d - x) < 25)) continue;
    stalactites.push({ x: x, length: randomBetween(12, 38), width: randomBetween(10, 20) });
  }
  for (const x of LAVA_DRIP_SPOTS) {
    stalactites.push({ x: x, length: 42, width: 20, dripping: true });
  }

  function traceCaveHill() {
    ctx.beginPath();
    ctx.moveTo(CAVE_START - 170, GROUND_TOP);
    ctx.quadraticCurveTo(CAVE_START - 120, hillTop[0].y, hillTop[0].x, hillTop[0].y);
    for (const point of hillTop) {
      ctx.lineTo(point.x, point.y);
    }
    const last = hillTop[hillTop.length - 1];
    ctx.quadraticCurveTo(CAVE_END + 120, last.y, CAVE_END + 170, GROUND_TOP);
    ctx.closePath();
  }

  // The tunnel shape: round arches at the entrances, bumpy ceiling inside
  function traceCaveInside() {
    ctx.beginPath();
    ctx.moveTo(CAVE_START, GROUND_TOP);
    ctx.quadraticCurveTo(CAVE_START, caveCeiling[0].y, caveCeiling[0].x, caveCeiling[0].y);
    for (const point of caveCeiling) {
      ctx.lineTo(point.x, point.y);
    }
    const last = caveCeiling[caveCeiling.length - 1];
    ctx.quadraticCurveTo(CAVE_END, last.y, CAVE_END, GROUND_TOP);
    ctx.closePath();
  }

  function drawCaveBackground() {
    if (!isAreaVisible(CAVE_START - 170, CAVE_END + 170)) return;

    // 1. The rock hill
    const rock = ctx.createLinearGradient(0, 20, 0, GROUND_TOP);
    rock.addColorStop(0, "#8f7f70");
    rock.addColorStop(1, "#5a4c40");
    ctx.fillStyle = rock;
    traceCaveHill();
    ctx.fill();

    ctx.save();
    traceCaveHill();
    ctx.clip();
    for (const spot of rockSpots) {
      if (!isVisible(spot.x, 20)) continue;
      ctx.fillStyle = spot.light ? "rgba(255, 240, 220, 0.08)" : "rgba(40, 30, 25, 0.18)";
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Moss on top of the hill
    ctx.strokeStyle = "#4b7f2f";
    ctx.lineWidth = 6;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(hillTop[0].x, hillTop[0].y + 2);
    for (const point of hillTop) ctx.lineTo(point.x, point.y + 2);
    ctx.stroke();

    // 2. The dark tunnel inside
    const inside = ctx.createLinearGradient(0, CAVE_CEILING - 20, 0, GROUND_TOP);
    inside.addColorStop(0, "#3a2e27");
    inside.addColorStop(1, "#1c1511");
    ctx.fillStyle = inside;
    traceCaveInside();
    ctx.fill();

    ctx.save();
    traceCaveInside();
    ctx.clip();

    // Rock texture on the back wall
    for (const spot of rockSpots) {
      if (!isInCave(spot.x) || !isVisible(spot.x, 20)) continue;
      ctx.fillStyle = spot.light ? "rgba(255, 220, 190, 0.05)" : "rgba(0, 0, 0, 0.22)";
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lavafall: lava pouring down the back wall into the lava pool
    for (const pool of lavaPools) {
      if (isVisible(pool.center, 40)) drawLavafall(pool.center);
    }

    // Stalactites
    for (const s of stalactites) {
      if (!isVisible(s.x, 30)) continue;
      const top = ceilingYAt(s.x) - 4;
      const stone = ctx.createLinearGradient(s.x - s.width / 2, 0, s.x + s.width / 2, 0);
      stone.addColorStop(0, "#6e5e52");
      stone.addColorStop(1, "#3a2f28");
      ctx.fillStyle = stone;
      ctx.beginPath();
      ctx.moveTo(s.x - s.width / 2, top);
      ctx.quadraticCurveTo(s.x - s.width * 0.2, top + s.length * 0.6, s.x, top + s.length);
      ctx.quadraticCurveTo(s.x + s.width * 0.2, top + s.length * 0.6, s.x + s.width / 2, top);
      ctx.closePath();
      ctx.fill();

      // A glowing lava tip on the dripping stalactites
      if (s.dripping) {
        ctx.fillStyle = "rgba(255, 140, 20, 0.9)";
        ctx.beginPath();
        ctx.arc(s.x, top + s.length - 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawLavafall(x) {
    const top = ceilingYAt(x) + 2;
    const bottom = GROUND_TOP + 2;
    const width = 16;

    // The lava stream
    ctx.save();
    ctx.shadowColor = "rgba(255, 120, 0, 0.9)";
    ctx.shadowBlur = 20;
    const stream = ctx.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
    stream.addColorStop(0, "#c92a00");
    stream.addColorStop(0.5, "#ffb000");
    stream.addColorStop(1, "#c92a00");
    ctx.fillStyle = stream;
    ctx.beginPath();
    ctx.moveTo(x - width / 2 + 2, top);
    ctx.lineTo(x + width / 2 - 2, top);
    ctx.lineTo(x + width / 2 + 2, bottom);
    ctx.lineTo(x - width / 2 - 2, bottom);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Bright streaks flowing down, so it looks like it's moving
    ctx.fillStyle = "rgba(255, 245, 170, 0.75)";
    const length = bottom - top;
    for (let i = 0; i < 6; i++) {
      const y = top + ((frameCount * 3 + i * 40) % length);
      const wobble = Math.sin(frameCount * 0.2 + i) * 2;
      ctx.fillRect(x - 1.5 + wobble, y, 3, 14);
    }
  }

  function drawCaveFloor() {
    const floor = ctx.createLinearGradient(0, GROUND_TOP, 0, GAME_HEIGHT);
    floor.addColorStop(0, "#5a4a3e");
    floor.addColorStop(1, "#2e241d");
    ctx.fillStyle = floor;
    ctx.fillRect(CAVE_START, GROUND_TOP, CAVE_END - CAVE_START, GROUND_HEIGHT);
    ctx.fillStyle = "#7a6858"; // light edge on top of the stone floor
    ctx.fillRect(CAVE_START, GROUND_TOP, CAVE_END - CAVE_START, 2);
  }

  // The cave is dark inside, but the lava glows!
  function drawCaveDarkness() {
    if (!isAreaVisible(CAVE_START, CAVE_END)) return;

    ctx.save();
    traceCaveInside();
    ctx.rect(CAVE_START, GROUND_TOP, CAVE_END - CAVE_START, GROUND_HEIGHT);
    ctx.clip();

    // Darker in the middle, lighter near the entrances (where daylight comes in)
    const dark = ctx.createLinearGradient(CAVE_START, 0, CAVE_END, 0);
    dark.addColorStop(0, "rgba(8, 4, 12, 0.05)");
    dark.addColorStop(0.15, "rgba(8, 4, 12, 0.45)");
    dark.addColorStop(0.85, "rgba(8, 4, 12, 0.45)");
    dark.addColorStop(1, "rgba(8, 4, 12, 0.05)");
    ctx.fillStyle = dark;
    ctx.fillRect(CAVE_START, 0, CAVE_END - CAVE_START, GAME_HEIGHT);

    // Warm lava light ("lighter" adds light on top)
    ctx.globalCompositeOperation = "lighter";
    for (const pool of lavaPools) {
      const flicker = 1 + Math.sin(frameCount * 0.1) * 0.05;
      const light = ctx.createRadialGradient(pool.center, GROUND_TOP, 10, pool.center, GROUND_TOP, 200 * flicker);
      light.addColorStop(0, "rgba(255, 120, 30, 0.35)");
      light.addColorStop(1, "rgba(255, 120, 30, 0)");
      ctx.fillStyle = light;
      ctx.fillRect(pool.center - 220, 0, 440, GAME_HEIGHT);
    }
    for (const drip of lavaDrips) {
      const light = ctx.createRadialGradient(drip.x, drip.y, 2, drip.x, drip.y, 45);
      light.addColorStop(0, "rgba(255, 140, 30, 0.35)");
      light.addColorStop(1, "rgba(255, 140, 30, 0)");
      ctx.fillStyle = light;
      ctx.fillRect(drip.x - 50, drip.y - 50, 100, 100);
    }
    ctx.restore();
  }

  // ===== Skins (slime colors) =====
  const skins = [
    { name: "כחול",  light: "#bfe3ff", mid: "#4aa3ff", dark: "#1f5fd6", edge: "#163f9e", line: "rgba(10, 40, 110, 0.6)", mouth: "#0b2a66" },
    { name: "ירוק",  light: "#d4ffc4", mid: "#5fd95a", dark: "#249b3a", edge: "#14662a", line: "rgba(10, 70, 20, 0.6)",  mouth: "#0d3d14" },
    { name: "ורוד",  light: "#ffe0f0", mid: "#ff7fc0", dark: "#d63e8f", edge: "#9a1f60", line: "rgba(110, 20, 60, 0.6)", mouth: "#5a0f36" },
    { name: "סגול",  light: "#ecd9ff", mid: "#a66bff", dark: "#6a2fd0", edge: "#45198f", line: "rgba(50, 15, 100, 0.6)", mouth: "#2a0d59" },
    { name: "זהב",   light: "#fff6c9", mid: "#ffd23f", dark: "#d99a00", edge: "#9a6400", line: "rgba(110, 70, 0, 0.6)",  mouth: "#5a3a00" },
    { name: "אדום",  light: "#ffd0c9", mid: "#ff5a4a", dark: "#c92a1e", edge: "#86150d", line: "rgba(100, 15, 10, 0.6)", mouth: "#4a0905" },
    { name: "כתום",  light: "#ffe5c4", mid: "#ff9d3a", dark: "#d9650a", edge: "#8f3d00", line: "rgba(110, 50, 0, 0.6)",  mouth: "#4d2000" },
    { name: "צל",    light: "#9a9aae", mid: "#4a4a5e", dark: "#22222e", edge: "#0e0e16", line: "rgba(0, 0, 0, 0.7)",     mouth: "#000000" }
  ];
  let currentSkin = skins[0];
  let shopIndex = 0; // which skin is selected in the shop

  // Remember the chosen skin, even after closing the browser ("localStorage")
  try {
    const saved = Number(localStorage.getItem("slimeSkin"));
    if (skins[saved]) currentSkin = skins[saved];
  } catch (error) { /* if the browser doesn't allow it, just use blue */ }

  function equipSkin(index) {
    currentSkin = skins[index];
    try { localStorage.setItem("slimeSkin", index); } catch (error) { }
  }

  // ===== Player: the slime =====
  const SLIME_WIDTH = 40;
  const SLIME_HEIGHT = 32;
  const player = {
    x: START_X,      // left side of the slime
    y: GROUND_TOP - SLIME_HEIGHT, // top of the slime
    width: SLIME_WIDTH,
    height: SLIME_HEIGHT,
    vx: 0,           // velocity x: how fast it moves left/right
    vy: 0,           // velocity y: how fast it moves up/down
    onGround: true,
    squash: 0,       // how squished the slime is after landing (0 = not at all)
    hurtTimer: 0,    // after a hit: the slime blinks and is safe for a moment
    knockback: 0,    // when a knight hits us, we fly back a little
    facing: 1,       // 1 = looking right, -1 = looking left
    attackTimer: 0,  // counts down while swinging the weapon
    walkTime: 0      // counts frames while walking (for the walking animation)
  };

  // Lesson 5: what is the slime doing right now? (picks the animation)
  function getAnimationState() {
    if (!player.onGround) return player.vy < 0 ? "jump" : "fall";
    if (Math.abs(player.vx) > 0.5) return "walk";
    return "idle";
  }

  // ===== Keyboard =====
  // Remember which keys are pressed right now
  const keys = { left: false, right: false, jump: false };

  function setKey(event, isDown) {
    if (event.code === "ArrowLeft")  keys.left = isDown;
    if (event.code === "ArrowRight") keys.right = isDown;
    if (event.code === "Space" || event.code === "ArrowUp") keys.jump = isDown;
  }

  // Skip to the next part of the ending, or play again at the end
  function nextEndingPart() {
    const part = endingPart(endingTimer);
    if (part === "party") endingTimer = PARTY_TIME;
    else if (part === "map") endingTimer = PARTY_TIME + MAP_TIME;
    else restartGame();
  }

  function handleKeyDown(event) {
    const code = event.code;
    // Stop the arrows and space from scrolling the web page
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "Enter"].includes(code)) {
      event.preventDefault();
    }

    // M: sound off / on (but not on the start screen)
    if (code === "KeyM") {
      if (!event.repeat && gameState !== "start") toggleMute();
      return;
    }

    // Start screen: only Enter / Space works (= the Start button)
    if (gameState === "start") {
      if (code === "Enter" || code === "Space") startGame();
      return;
    }

    if (gameState === "shop") {
      if (code === "Tab") {
        event.preventDefault();
        if (shopTabs().length < 2) return; // only one tab in this shop
        switchShopTab(shopTab === "skins" ? "weapons" : "skins");
        return;
      }
      if (code === "Escape") {
        closeShop();
        return;
      }
      if (shopTab === "skins") {
        if (code === "ArrowRight") shopIndex = (shopIndex + 1) % skins.length;
        if (code === "ArrowLeft")  shopIndex = (shopIndex - 1 + skins.length) % skins.length;
        if (code === "ArrowDown")  shopIndex = (shopIndex + 4) % skins.length;
        if (code === "ArrowUp")    shopIndex = (shopIndex - 4 + skins.length) % skins.length;
        if (code === "Enter" || code === "Space") {
          equipSkin(shopIndex);
          closeShop();
        }
      } else {
        if (code === "ArrowRight") shopIndex = (shopIndex + 1) % weapons.length;
        if (code === "ArrowLeft")  shopIndex = (shopIndex - 1 + weapons.length) % weapons.length;
        if (code === "Enter" || code === "Space") buyOrEquipWeapon(shopIndex);
      }
      return;
    }

    if (gameState === "won") {
      if (code === "Enter" || code === "Space") nextEndingPart();
      return;
    }

    // Game Over: only Enter / Space works (= the Restart button)
    if (gameState === "gameover") {
      if (code === "Enter" || code === "Space") restartGame();
      return;
    }

    // Pause: P stops and continues. While paused, the other keys do nothing
    if (code === "KeyP") {
      if (!event.repeat) togglePause(); // (holding the key down counts only once)
      return;
    }
    if (gameState === "paused") {
      if (code === "Enter" || code === "Space" || code === "Escape") togglePause();
      return;
    }

    if (code === "ArrowDown" && isNearShop()) {
      openShop("skins");
      return;
    }
    if (code === "ArrowDown" && isNearWeaponShop()) {
      openShop("weapons");
      return;
    }
    if (code === "KeyX") {
      startAttack();
      return;
    }
    setKey(event, true);
  }
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", event => setKey(event, false));

  // ===== Sound (Lesson 7) =====
  // Retro sounds made by the computer itself (no MP3 files!) with the Web Audio API.
  // Browsers only allow sound after the player presses something, so we turn it on
  // at the first key press.
  let audioCtx = null;
  let soundsMuted = false; // true while the tests run, so they stay quiet
  let soundsPlayed = 0;    // counts sounds (the tests use it)
  let playerMuted = false; // did the player turn the sound off? (Lesson 12)
  try { playerMuted = localStorage.getItem("slimeMuted") === "yes"; } catch (error) { }

  function canPlaySound(testsRunning) {
    return !playerMuted && !testsRunning;
  }

  function startAudio() {
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume();
  }
  window.addEventListener("keydown", startAudio);
  window.addEventListener("click", startAudio); // (a click on Start turns the sound on too)

  // One "beep": the pitch slides from startFreq to endFreq and fades out
  function playTone(startFreq, endFreq, duration, wave, volume, delay = 0) {
    soundsPlayed++;
    if (!canPlaySound(soundsMuted)) return;
    if (!audioCtx) return; // no key pressed yet: no sound allowed
    const now = audioCtx.currentTime + delay; // delay = wait a little before playing
    const osc = audioCtx.createOscillator(); // makes the sound wave
    const gain = audioCtx.createGain();      // the volume knob
    osc.type = wave;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination); // to the speakers
    osc.start(now);
    osc.stop(now + duration);
  }

  // Jump: a quick "boing" that goes up
  function playJumpSound() {
    playTone(260, 720, 0.16, "square", 0.07);
  }

  // Landing: a soft low "plop". Harder landing = louder
  function playLandSound(speed) {
    playTone(170, 55, 0.12, "triangle", Math.min(0.35, 0.08 + speed * 0.02));
  }

  // Coin: a bright "ding-DING!" (2 quick notes going up) (Lesson 9)
  function playCoinSound() {
    playTone(988, 988, 0.07, "square", 0.05, 0);
    playTone(1319, 1319, 0.22, "square", 0.05, 0.07);
  }

  // Game Over: a sad "wah wah wahhh" going down (Lesson 8)
  function playGameOverSound() {
    playTone(392, 370, 0.35, "square", 0.06, 0);
    playTone(349, 330, 0.35, "square", 0.06, 0.4);
    playTone(311, 220, 0.9, "square", 0.06, 0.8);
  }

  // ===== More sounds (Noam's list, after Lesson 15) =====
  // Hurt: a low "ouch" buzz going down
  function playHurtSound() {
    playTone(320, 90, 0.25, "sawtooth", 0.07);
  }

  // Weapon swing: a quick "whoosh"
  function playSwingSound() {
    playTone(1400, 300, 0.12, "triangle", 0.06);
  }

  // A knight is beaten: "ta-da-DAM!"
  function playKnightDefeatSound() {
    playTone(392, 392, 0.1, "square", 0.06, 0);
    playTone(523, 523, 0.1, "square", 0.06, 0.1);
    playTone(784, 784, 0.3, "square", 0.06, 0.2);
  }

  // Buying in the shop: "cha-ching!"
  function playBuySound() {
    playTone(1568, 1568, 0.06, "square", 0.05, 0);
    playTone(2093, 2093, 0.25, "square", 0.05, 0.07);
    playTone(1319, 1319, 0.25, "triangle", 0.04, 0.07);
  }

  // The friend is free: a happy little song
  function playFriendFreeSound() {
    const notes = [659, 784, 988, 1319];
    notes.forEach((n, i) => playTone(n, n, 0.18, "sine", 0.08, i * 0.15));
  }

  // You won the game: a big fanfare "ta-ta-ta-TAAAM!"
  function playVictorySound() {
    const notes = [523, 523, 523, 659, 784];
    const times = [0, 0.12, 0.24, 0.4, 0.6];
    notes.forEach((n, i) => playTone(n, n, i === 4 ? 0.9 : 0.12, "square", 0.06, times[i]));
    playTone(392, 392, 0.9, "triangle", 0.05, 0.6); // a deep note under the last one
  }

  // ===== Move the player (runs every frame) =====
  function updatePlayer() {
    // 1. Walking: arrows push the slime left or right
    if (keys.left)  player.vx -= moveSpeed;
    if (keys.right) player.vx += moveSpeed;
    player.vx = Math.max(-maxSpeed, Math.min(maxSpeed, player.vx));

    // 2. Friction: slows the slime down, so it stops when you let go
    player.vx *= friction;
    if (Math.abs(player.vx) < 0.05) player.vx = 0;

    // 3. Jump: only when standing on the ground
    if (keys.jump && player.onGround) {
      player.vy = -jumpForce; // minus = up (on the screen, y grows downward!)
      player.onGround = false;
      jumpsCount++;
      playJumpSound();
    }

    // 4. Gravity: always pulls down a little more every frame
    player.vy += gravity;

    // 5. Move by the velocity (plus knockback if a knight hit us)
    player.x += player.vx + player.knockback;
    player.y += player.vy;
    player.knockback *= 0.85;
    if (Math.abs(player.knockback) < 0.1) player.knockback = 0;

    // Which way is the slime looking?
    if (player.vx > 0.1) player.facing = 1;
    if (player.vx < -0.1) player.facing = -1;

    // The walking animation clock: ticks only while walking
    if (getAnimationState() === "walk") player.walkTime++;
    else player.walkTime = 0;

    // 6. Pits: if the slime is all the way over a hole, there's no ground under it!
    const pit = pitUnderPlayer();
    if (pit) {
      player.onGround = false;
      // Inside the hole: the rock walls stop us from going sideways
      if (player.y + player.height > GROUND_TOP + 2) {
        player.x = Math.max(pit.x1, Math.min(pit.x2 - player.width, player.x));
      }
      // Fell all the way down
      if (player.y > GAME_HEIGHT + 40) {
        fallIntoPit(pit);
      }
    }

    // 6b. Platforms: land on top of them (you can jump up through them from below)
    if (player.y + player.height < GROUND_TOP) player.onGround = false; // in the air
    const platform = platformUnderPlayer();
    player.standingOn = platform; // remember it, so a moving platform can carry us
    if (platform) {
      if (!player.onGround && player.vy > 3) {
        player.squash = Math.min(1, player.vy / 12);
        spawnDust(player.x + player.width / 2, platform.top, player.vy);
        playLandSound(player.vy);
      }
      player.y = platform.top - player.height;
      player.vy = 0;
      player.onGround = true;
    }

    // 7. Landing: don't fall through the ground
    if (!pit && player.y + player.height >= GROUND_TOP) {
      // Just landed (was in the air and falling fast)? Squish and make dust!
      if (!player.onGround && player.vy > 3) {
        player.squash = Math.min(1, player.vy / 12);
        spawnDust(player.x + player.width / 2, GROUND_TOP, player.vy);
        playLandSound(player.vy);
      }
      player.y = GROUND_TOP - player.height;
      player.vy = 0;
      player.onGround = true;
    }

    // 8. Ceiling: don't fly out of the top of the screen
    if (player.y < 0 && player.vy < 0) { // (only going up: after Start we fall in from above)
      player.y = 0;
      player.vy = 0; // bonk! start falling down
    }

    // 9. Walls: stay inside the level we are in
    if (player.x < levelLeft()) {
      player.x = levelLeft();
      player.vx = 0;
    }
    if (player.x + player.width > levelRight()) {
      player.x = levelRight() - player.width;
      player.vx = 0;
    }

    // The squish slowly goes away
    player.squash *= 0.85;
  }

  // Which pit is the slime over right now? (null = none)
  // The slime falls only if ALL of it is over the hole (8 pixels of mercy on each side)
  function pitUnderPlayer() {
    return pits.find(pit => player.x + 8 > pit.x1 && player.x + player.width - 8 < pit.x2) || null;
  }

  // Something hit us: lose one heart.
  // fromX = where the danger is (we get pushed away from it)
  // safeX = if given, we jump to this safe place (used for lava and pits)
  function hurtPlayer(fromX, safeX) {
    // The shield from the treasure chest: nothing can hurt us! (Lesson 9)
    if (shieldTimer > 0) {
      if (safeX !== undefined) { // (fell into a pit: still come back up, but no heart lost)
        player.x = safeX - player.width / 2;
        player.y = GROUND_TOP - player.height;
        player.vx = 0;
        player.vy = 0;
        player.onGround = true;
      }
      return;
    }
    playerHearts--;
    hitsTaken++;
    hitSpots.push(journey.length); // remember where, for the map at the end
    hitFlash = 0.7;
    playHurtSound();

    // No hearts left: GAME OVER! (Lesson 8)
    if (playerHearts <= 0) {
      playerHearts = 0;
      timesOut++;
      gameState = "gameover";
      playGameOverSound();
      return;
    }

    player.hurtTimer = 120; // 2 seconds of blinking = safe
    if (safeX !== undefined) {
      player.x = safeX - player.width / 2;
      player.y = GROUND_TOP - player.height;
      player.vx = 0;
      player.vy = 0;
      player.knockback = 0;
      player.onGround = true;
    } else {
      player.knockback = player.x + player.width / 2 < fromX ? -8 : 8; // pushed away
      player.vy = -5;
      player.onGround = false;
    }
  }

  function fallIntoPit(pit) {
    hurtPlayer(pit.x1, pit.x1 - 28); // come back right before the pit
  }

  // Draw a slime with any skin. (x, bottom) is the bottom-middle of the slime.
  // mood: "happy" (smile), "angry" (frown + angry eyebrows) or "sad" (sad eyebrows + tear)
  function drawSlime(x, bottom, scaleX, scaleY, skin, look, blinking, mood = "happy") {
    const w = SLIME_WIDTH;
    const h = SLIME_HEIGHT;
    const hw = w / 2; // half width

    ctx.save();
    ctx.translate(x, bottom);
    ctx.scale(scaleX, scaleY);

    // Body: a jelly drop, round on top and flat on the bottom
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.bezierCurveTo(-hw - 2, -h * 0.55, -hw * 0.6, -h, 0, -h);
    ctx.bezierCurveTo(hw * 0.6, -h, hw + 2, -h * 0.55, hw, 0);
    ctx.quadraticCurveTo(0, 3, -hw, 0);
    ctx.closePath();

    // Light comes from the top-left, so that side is brighter
    const jelly = ctx.createRadialGradient(-hw * 0.35, -h * 0.65, 2, 0, -h * 0.4, h * 1.1);
    jelly.addColorStop(0, skin.light);
    jelly.addColorStop(0.35, skin.mid);
    jelly.addColorStop(0.8, skin.dark);
    jelly.addColorStop(1, skin.edge);
    ctx.fillStyle = jelly;
    ctx.fill();
    ctx.strokeStyle = skin.line;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Light glowing inside the bottom of the jelly
    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    ctx.beginPath();
    ctx.ellipse(0, -4, hw * 0.6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shine: the shiny reflections that make it look wet
    ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
    ctx.beginPath();
    ctx.ellipse(-hw * 0.5, -h * 0.7, 4, 7, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.beginPath();
    ctx.arc(-hw * 0.15, -h * 0.88, 2, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    const eyeY = -h * 0.55;
    for (const side of [-1, 1]) {
      const eyeX = side * 7 + look;
      if (blinking) {
        ctx.strokeStyle = skin.mouth === "#000000" ? "#ddd" : skin.mouth;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(eyeX - 4, eyeY);
        ctx.lineTo(eyeX + 4, eyeY);
        ctx.stroke();
      } else {
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(eyeX, eyeY, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#111";
        ctx.beginPath();
        ctx.arc(eyeX + look * 0.4, eyeY + 0.5, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "white"; // tiny sparkle in the eye
        ctx.beginPath();
        ctx.arc(eyeX + look * 0.4 - 1, eyeY - 0.8, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const faceColor = skin.mouth === "#000000" ? "#ddd" : skin.mouth;

    // Eyebrows: angry = pointing down to the middle, sad = pointing up to the middle
    if (mood !== "happy") {
      ctx.strokeStyle = faceColor;
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      for (const side of [-1, 1]) {
        const eyeX = side * 7 + look;
        const outerY = mood === "angry" ? eyeY - 8 : eyeY - 5;
        const innerY = mood === "angry" ? eyeY - 4 : eyeY - 8;
        ctx.beginPath();
        ctx.moveTo(eyeX + side * 5, outerY);
        ctx.lineTo(eyeX - side * 3, innerY);
        ctx.stroke();
      }
    }

    // Cheeks: pink when happy, red when angry
    ctx.fillStyle = mood === "angry" ? "rgba(255, 40, 40, 0.55)" : "rgba(255, 120, 170, 0.45)";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 13 + look, -h * 0.36, 3.5, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mouth: a smile, or a frown (upside-down smile)
    ctx.strokeStyle = faceColor;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (mood === "happy") {
      ctx.arc(look * 0.7, -h * 0.42, 5, 0.15 * Math.PI, 0.85 * Math.PI);
    } else {
      ctx.arc(look * 0.7, -h * 0.18, 5, 1.2 * Math.PI, 1.8 * Math.PI);
    }
    ctx.stroke();

    // A tear when sad
    if (mood === "sad") {
      const tearY = eyeY + 6 + (frameCount % 60) * 0.15;
      ctx.fillStyle = "rgba(150, 210, 255, 0.9)";
      ctx.beginPath();
      ctx.arc(-7 + look, tearY, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // An angry mark on the head when angry
    if (mood === "angry") {
      ctx.strokeStyle = "#ff2a2a";
      ctx.lineWidth = 2;
      const mx = hw * 0.55;
      const my = -h * 0.95;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.arc(mx + dx * 3.5, my + dy * 3.5, 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  // Lesson 5: a golden crown 👑 (x, y) is the bottom-middle of the crown
  function drawCrown(x, y) {
    const w = 24;  // width
    const h = 15;  // height (with the points)
    const band = 6; // the round band at the bottom

    ctx.save();
    ctx.translate(x, y);

    // The crown shape: a band with 5 points on top
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(-w / 2, -h);          // left point
    ctx.lineTo(-w * 3 / 8, -band - 2);
    ctx.lineTo(-w / 4, -h + 2);
    ctx.lineTo(-w / 8, -band - 2);
    ctx.lineTo(0, -h - 3);           // the tall middle point
    ctx.lineTo(w / 8, -band - 2);
    ctx.lineTo(w / 4, -h + 2);
    ctx.lineTo(w * 3 / 8, -band - 2);
    ctx.lineTo(w / 2, -h);           // right point
    ctx.lineTo(w / 2, 0);
    ctx.closePath();
    const gold = ctx.createLinearGradient(-w / 2, -h, w / 2, 0);
    gold.addColorStop(0, "#fff3b0");
    gold.addColorStop(0.35, "#ffd23f");
    gold.addColorStop(0.7, "#e0a800");
    gold.addColorStop(1, "#9a6a00");
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.strokeStyle = "#7a5200";
    ctx.lineWidth = 1;
    ctx.stroke();

    // The band: a little darker, with a shiny line
    ctx.fillStyle = "rgba(150, 100, 0, 0.35)";
    ctx.fillRect(-w / 2, -band, w, band);
    ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
    ctx.fillRect(-w / 2 + 1, -band, w - 2, 1);

    // Little gold balls on the tips
    ctx.fillStyle = "#ffe680";
    for (const [bx, by] of [[-w / 2, -h], [-w / 4, -h + 2], [0, -h - 3], [w / 4, -h + 2], [w / 2, -h]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Jewels: a red ruby in the middle, blue sapphires on the sides
    for (const [jx, color, r] of [[0, "#e0182d", 2.6], [-7, "#1e6fe0", 1.8], [7, "#1e6fe0", 1.8]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(jx, -band / 2, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)"; // sparkle on the jewel
      ctx.beginPath();
      ctx.arc(jx - r * 0.35, -band / 2 - r * 0.35, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // A shiny twinkle that blinks once in a while ✨
    if (frameCount % 120 < 12) {
      const t = (frameCount % 120) / 12; // 0 to 1
      const size = Math.sin(t * Math.PI) * 4;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 3 - size, -h + 4);
      ctx.lineTo(-w / 2 + 3 + size, -h + 4);
      ctx.moveTo(-w / 2 + 3, -h + 4 - size);
      ctx.lineTo(-w / 2 + 3, -h + 4 + size);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Where are the eyes looking? (+ = right, - = left)
  // Walking: look hard that way. Stopped: keep looking a little to where we went last.
  function eyeLook() {
    if (player.vx > 0.1) return 3;
    if (player.vx < -0.1) return -3;
    return player.facing * 2;
  }

  // Draw the player's slime, with its shadow, squash and stretch
  function drawPlayer() {
    const centerX = player.x + player.width / 2;
    const bottom = player.y + player.height;

    // Shadow on the ground: smaller and lighter when the slime is high up
    const heightAboveGround = GROUND_TOP - bottom;
    const shadowSize = Math.max(0.3, 1 - heightAboveGround / 250);
    ctx.fillStyle = "rgba(0, 0, 0, " + (0.25 * shadowSize) + ")";
    ctx.beginPath();
    ctx.ellipse(centerX, GROUND_TOP + 3, player.width * 0.6 * shadowSize, 5 * shadowSize, 0, 0, Math.PI * 2);
    ctx.fill();

    // Blinking after a hit: skip drawing every few frames
    if (player.hurtTimer > 0 && Math.floor(player.hurtTimer / 5) % 2 === 0) return;

    // Squash and stretch: wide and flat when landing, tall and thin when flying
    const stretch = player.onGround ? 0 : Math.min(1, Math.abs(player.vy) / 12);
    const wobble = player.onGround ? Math.sin(frameCount * 0.08) * 0.03 : 0; // "breathing"
    // Lesson 5: walking animation. A slime has no legs, so it hops like jelly!
    // Squished at the bottom of each hop, stretched at the top, leaning forward.
    let hop = 0, walkSquish = 0, lean = 0;
    if (getAnimationState() === "walk") {
      const phase = player.walkTime * 0.3;
      hop = Math.abs(Math.sin(phase)) * 5;     // little hops, 5 pixels high
      walkSquish = Math.cos(phase * 2) * 0.08; // + = squished, - = stretched
      lean = player.facing * 0.12;             // lean into the walk
    }
    const bodyBottom = bottom - hop;

    const scaleX = 1 + 0.35 * player.squash - 0.15 * stretch - wobble + walkSquish;
    const scaleY = 1 - 0.35 * player.squash + 0.2 * stretch + wobble - walkSquish;

    // Eyes look where the slime is walking, and blink once in a while
    const look = eyeLook();
    const blinking = frameCount % 220 < 7;

    // Lean: tip the slime forward, turning around its bottom
    ctx.save();
    ctx.translate(centerX, bodyBottom);
    ctx.rotate(lean);
    ctx.translate(-centerX, -bodyBottom);

    const mood = isSlimeAngry() ? "angry" : "happy";
    drawSlime(centerX, bodyBottom, scaleX, scaleY, currentSkin, look, blinking && mood === "happy", mood);

    // The crown sits on top of the head and squishes together with the slime
    ctx.save();
    ctx.translate(centerX, bodyBottom);
    ctx.scale(scaleX, scaleY);
    drawCrown(look * 0.5, -SLIME_HEIGHT + 4);
    ctx.restore();
    ctx.restore();

    // The weapon in the slime's hand. When attacking, it swings forward!
    if (currentWeapon) {
      let angle = 0.5; // resting: tilted forward a little
      if (player.attackTimer > 0) {
        const swing = 1 - player.attackTimer / ATTACK_TIME; // 0 at start, 1 at the end
        angle = -1.2 + swing * 2.8;
      }
      ctx.save();
      ctx.translate(centerX + player.facing * 18, bodyBottom - 12);
      ctx.scale(player.facing, 1);
      ctx.rotate(angle);
      drawWeapon(currentWeapon.id, 1);
      ctx.restore();
    }

    drawShield(centerX, bodyBottom);
  }

  // ===== Dust cloud when landing =====
  const dustParticles = [];

  function spawnDust(x, y, landingSpeed) {
    const power = Math.max(1, landingSpeed / 10); // higher fall = stronger dust cloud!
    const count = Math.floor((10 + Math.min(8, landingSpeed)) * power);
    for (let i = 0; i < count; i++) {
      const direction = i % 2 === 0 ? 1 : -1; // half go left, half go right
      const life = randomBetween(30, 45);
      dustParticles.push({
        x: x + randomBetween(-10, 10),
        y: y - randomBetween(0, 4),
        vx: direction * randomBetween(0.8, 2.6) * power,
        vy: -randomBetween(0.2, 1.0) * power,
        size: randomBetween(3, 6) * Math.sqrt(power),
        life: life,
        maxLife: life
      });
    }
  }

  function updateDust() {
    for (const dust of dustParticles) {
      dust.x += dust.vx;
      dust.y += dust.vy;
      dust.vx *= 0.92;  // slow down
      dust.vy *= 0.92;
      dust.size *= 1.015; // dust spreads out and gets a bit bigger
      dust.life--;
    }
    // Remove dust that has faded away
    for (let i = dustParticles.length - 1; i >= 0; i--) {
      if (dustParticles[i].life <= 0) dustParticles.splice(i, 1);
    }
  }

  function drawDust() {
    for (const dust of dustParticles) {
      const fade = dust.life / dust.maxLife; // 1 = new, 0 = gone
      ctx.fillStyle = "rgba(205, 185, 150, " + (0.7 * fade) + ")";
      ctx.beginPath();
      ctx.arc(dust.x, dust.y, dust.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ===== Obstacles =====

  // --- Fireballs (outside) ---
  // "jump": jumps up out of a lava hole and falls back
  // "roll": rolls left and right along the ground
  const fireballs = [
    { type: "jump", x: 500,  radius: 14, jumpHeight: 150, speed: 0.026, phase: 0 },
    { type: "jump", x: 800,  radius: 16, jumpHeight: 200, speed: 0.022, phase: 1.5 },
    { type: "roll", minX: 1000, maxX: 1300, radius: 15, speed: 1.8 },
    { type: "jump", x: 2800, radius: 14, jumpHeight: 170, speed: 0.03,  phase: 0.7 },
    { type: "jump", x: 2950, radius: 14, jumpHeight: 170, speed: 0.03,  phase: 2.2 },
    { type: "roll", minX: 3100, maxX: 3400, radius: 16, speed: 2.4 },
    { type: "jump", x: 3550, radius: 18, jumpHeight: 230, speed: 0.021, phase: 0.3 },
    // The new, harder part before the prison
    { type: "jump", x: 3850, radius: 15, jumpHeight: 180, speed: 0.034, phase: 1.0 },
    { type: "roll", minX: 4050, maxX: 4350, radius: 16, speed: 2.8 },
    { type: "jump", x: 4500, radius: 15, jumpHeight: 190, speed: 0.03,  phase: 0.2 },
    { type: "jump", x: 4620, radius: 15, jumpHeight: 190, speed: 0.03,  phase: 1.8 },
    { type: "roll", minX: 4700, maxX: 4850, radius: 14, speed: 2.1 }
  ];
  for (const fireball of fireballs) {
    if (fireball.type === "roll") {
      fireball.x = fireball.minX;
      fireball.direction = 1;
    }
    fireball.y = GROUND_TOP - fireball.radius;
    fireball.trail = []; // last few places, for a fire trail
  }

  // --- Cave obstacles ---
  // Lava pool on the cave floor: touching the lava sends you back!
  const lavaPools = [
    { x1: 1850, x2: 1940 }
  ];
  for (const pool of lavaPools) {
    pool.center = (pool.x1 + pool.x2) / 2;
  }

  // Spinning knives: 4 blades turning around a bolt
  const spinningBlades = [
    { x: 2050, radius: 20 },
    { x: 2540, radius: 20 }
  ];
  for (const blade of spinningBlades) {
    blade.y = GROUND_TOP - blade.radius - 6; // center of the blade
    blade.angle = 0;
  }

  // Falling knives: hang on a chain, shake, fall, get stuck in the floor, go back up.
  // Two knives next to each other take turns ("offset")
  const KNIFE_CYCLE = 240; // frames for one full up-fall-up
  const KNIFE_BLADE = 50;  // blade length
  const fallingKnives = [
    { x: 1620, offset: 0 },
    { x: 1720, offset: 120 },
    { x: 2280, offset: 60 },
    { x: 2370, offset: 180 }
  ];
  for (const knife of fallingKnives) {
    knife.topTip = ceilingYAt(knife.x) + 70; // where the tip is when the knife is up
    knife.tip = knife.topTip;
    knife.shake = 0;
    knife.landed = false;
  }

  // Lava drips: a drop grows at a stalactite, then falls
  const lavaDrips = LAVA_DRIP_SPOTS.map((x, i) => ({
    x: x,
    startY: ceilingYAt(x) + 38,
    y: ceilingYAt(x) + 38,
    vy: 0,
    size: 0,
    falling: false,
    wait: i * 40
  }));

  const lavaSparks = []; // little hot drops flying when lava splashes

  // ===== The bat in the cave (Lesson 8, Noam's idea) =====
  // Flies back and forth and swoops up and down. It has 3 hearts (Noam's idea).
  // Hit it with a weapon (X), or jump on it from above (takes 1 heart).
  // Touch it any other way = lose a heart.
  // Noam took the bat out of the game (no weapon shop before the cave). true = bring it back!
  let batInGame = false;
  const BAT_SCALE = 1.8; // Noam wanted a bigger bat!
  const bat = { minX: 2090, maxX: 2250, width: 34 * BAT_SCALE, height: 18 * BAT_SCALE, maxHearts: 3 };
  resetBat();

  function resetBat() {
    bat.x = (bat.minX + bat.maxX) / 2;
    bat.direction = 1;
    bat.time = 0;
    bat.alive = true;
    bat.hearts = bat.maxHearts;
    bat.hurtTimer = 0; // after a hit: flashes, and can't hurt us for a moment
    bat.deathTimer = 0;
    bat.y = batFlyingY();
    bat.fallSpeed = 0;
  }

  // Can our weapon reach the bat?
  function batInReach() {
    const distance = Math.abs((player.x + player.width / 2) - bat.x);
    return bat.alive && distance < bat.width / 2 + 45 &&
      bat.y + bat.height / 2 > player.y - 40 &&            // not too high above us
      bat.y - bat.height / 2 < player.y + player.height;   // not below us
  }

  function damageBat(damage) {
    bat.hearts = Math.max(0, bat.hearts - damage);
    bat.hurtTimer = 30;
    playTone(1400, 2200, 0.12, "sawtooth", 0.05); // squeak!
    if (bat.hearts === 0) {
      bat.alive = false;
      showMessage("!ניצחת את העטלף");
      addScore(POINTS.enemy, bat.x, bat.y - 30);
    }
  }

  // Swoops between low (easy to jump on) and high
  function batFlyingY() {
    return GROUND_TOP - 68 + Math.sin(bat.time * 0.035) * 32;
  }

  function updateBat() {
    if (!bat.alive) {
      // Beaten: falls down to the floor, then fades away
      bat.deathTimer++;
      bat.fallSpeed += 0.4;
      bat.y = Math.min(GROUND_TOP - 6, bat.y + bat.fallSpeed);
      return;
    }
    if (bat.hurtTimer > 0) bat.hurtTimer--;
    bat.time++;
    bat.x += bat.direction * 1.6;
    if (bat.x < bat.minX) { bat.x = bat.minX; bat.direction = 1; }
    if (bat.x > bat.maxX) { bat.x = bat.maxX; bat.direction = -1; }
    bat.y = batFlyingY();

    // Is the slime touching the bat?
    const top = bat.y - bat.height / 2;
    const bottom = player.y + player.height;
    const touching = player.x + player.width - 6 > bat.x - bat.width / 2 &&
                     player.x + 6 < bat.x + bat.width / 2 &&
                     bottom > top && player.y < bat.y + bat.height / 2;
    if (!touching || bat.hurtTimer > 0) return; // (just got hit: it can't hurt us now)

    const lastBottom = bottom - player.vy;
    if (player.vy > 0 && lastBottom <= top + 10) {
      // Landed on top of it: it loses 1 heart, and we bounce up
      player.vy = -8;
      player.onGround = false;
      damageBat(1);
    } else if (player.hurtTimer === 0) {
      hurtPlayer(bat.x);
    }
  }

  function drawBat() {
    if (!isVisible(bat.x, 60)) return;
    if (!bat.alive && bat.deathTimer > 90) return; // gone
    ctx.save();
    ctx.translate(bat.x, bat.y);
    if (!bat.alive) {
      ctx.rotate(Math.min(Math.PI, bat.deathTimer * 0.15)); // flips upside down
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, bat.deathTimer - 50) / 40);
    } else if (bat.hurtTimer > 0 && bat.hurtTimer % 6 < 3) {
      ctx.globalAlpha = 0.35; // flashing after a hit
    }
    ctx.scale(bat.direction * BAT_SCALE, BAT_SCALE);

    // Wings flap fast (they stop when beaten)
    const flap = bat.alive ? Math.sin(frameCount * 0.45) : 0.3;
    ctx.fillStyle = "#2a1f26";
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(4, -2);
      ctx.quadraticCurveTo(14, -12 - flap * 10, 26, -6 - flap * 12); // top edge of the wing
      // Bottom edge: bumpy, like a real bat wing
      ctx.quadraticCurveTo(22, 2 - flap * 4, 18, 1 - flap * 6);
      ctx.quadraticCurveTo(14, 5 - flap * 3, 10, 2 - flap * 3);
      ctx.quadraticCurveTo(7, 6, 4, 4);
      ctx.closePath();
      ctx.fill();
      // Thin wing bones
      ctx.strokeStyle = "rgba(120, 90, 100, 0.6)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(4, -1);
      ctx.lineTo(18, 1 - flap * 6);
      ctx.moveTo(4, -1);
      ctx.lineTo(10, 2 - flap * 3);
      ctx.stroke();
      ctx.restore();
    }

    // Furry body
    const fur = ctx.createRadialGradient(-2, -3, 1, 0, 0, 9);
    fur.addColorStop(0, "#6b4f45");
    fur.addColorStop(1, "#2e2025");
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pointy ears
    ctx.fillStyle = "#3a2a30";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 2, -7);
      ctx.lineTo(side * 5, -14);
      ctx.lineTo(side * 6, -6);
      ctx.closePath();
      ctx.fill();
    }

    // Glowing red eyes (you can see them in the dark cave!)
    ctx.save();
    ctx.shadowColor = "#ff2020";
    ctx.shadowBlur = 6;
    ctx.fillStyle = bat.alive ? "#ff4040" : "#552222";
    ctx.beginPath();
    ctx.arc(-2.5, -3, 1.6, 0, Math.PI * 2);
    ctx.arc(2.5, -3, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Tiny white fangs
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.moveTo(-2, 1); ctx.lineTo(-1.2, 3.5); ctx.lineTo(-0.4, 1);
    ctx.moveTo(0.4, 1); ctx.lineTo(1.2, 3.5); ctx.lineTo(2, 1);
    ctx.fill();
    ctx.restore();

    // Its hearts, above its head
    if (bat.alive) {
      for (let i = 0; i < bat.maxHearts; i++) {
        const hx = bat.x - (bat.maxHearts - 1) * 6 + i * 12;
        drawHeart(hx, bat.y - bat.height / 2 - 22, 5, i < bat.hearts);
      }
    }
  }

  function moveObstacles() {
    // Fireballs
    for (const fireball of fireballs) {
      if (fireball.type === "jump") {
        // Up and down like a bouncing ball (sin makes a smooth wave)
        const wave = Math.abs(Math.sin(worldTime * fireball.speed + fireball.phase));
        fireball.y = GROUND_TOP - fireball.radius - wave * fireball.jumpHeight;
      } else {
        // Roll to one end, then turn around
        fireball.x += fireball.speed * fireball.direction;
        if (fireball.x > fireball.maxX) fireball.direction = -1;
        if (fireball.x < fireball.minX) fireball.direction = 1;
        fireball.y = GROUND_TOP - fireball.radius - Math.abs(Math.sin(worldTime * 0.15)) * 6; // small hops
      }
      fireball.trail.push({ x: fireball.x, y: fireball.y });
      if (fireball.trail.length > 10) fireball.trail.shift();
    }

    // Spinning blades
    for (const blade of spinningBlades) {
      blade.angle += 0.2;
    }

    // Falling knives
    const groundTip = GROUND_TOP + 8; // the tip goes a little into the floor
    for (const knife of fallingKnives) {
      const phase = (worldTime + knife.offset) % KNIFE_CYCLE;
      knife.shake = 0;
      if (phase < 70) {
        knife.tip = knife.topTip;                // waiting up high
        knife.landed = false;
      } else if (phase < 120) {
        knife.tip = knife.topTip;                // shaking = warning!
        knife.shake = Math.sin(phase * 1.5) * 2;
      } else {
        const t = phase - 120;
        const fallTip = knife.topTip + 0.6 * t * t; // falls faster and faster (gravity)
        if (fallTip < groundTip && !knife.landed) {
          knife.tip = fallTip;
        } else if (phase < 180) {
          if (!knife.landed) spawnDust(knife.x, GROUND_TOP, 6); // thunk!
          knife.landed = true;
          knife.tip = groundTip;                 // stuck in the floor
        } else {
          knife.tip = groundTip - (groundTip - knife.topTip) * ((phase - 180) / (KNIFE_CYCLE - 180)); // back up
        }
      }
    }

    // Lava drips
    for (const drip of lavaDrips) {
      if (drip.wait > 0) {
        drip.wait--;
      } else if (!drip.falling) {
        drip.size += 0.07;                       // the drop grows
        if (drip.size >= 5.5) {
          drip.falling = true;
          drip.vy = 0;
        }
      } else {
        drip.vy += 0.45;                         // gravity
        drip.y += drip.vy;
        if (drip.y >= GROUND_TOP - 3) {
          spawnLavaSplash(drip.x, GROUND_TOP - 2);
          drip.falling = false;
          drip.y = drip.startY;
          drip.size = 0;
          drip.wait = Math.floor(randomBetween(10, 40));
        }
      }
    }
  }

  function spawnLavaSplash(x, y) {
    for (let i = 0; i < 12; i++) {
      lavaSparks.push({
        x: x, y: y,
        vx: randomBetween(-2.2, 2.2),
        vy: -randomBetween(1, 3.5),
        life: randomBetween(20, 35),
        maxLife: 35
      });
    }
  }

  function updateLavaSparks() {
    for (const spark of lavaSparks) {
      spark.x += spark.vx;
      spark.y += spark.vy;
      spark.vy += 0.2;
      spark.life--;
    }
    for (let i = lavaSparks.length - 1; i >= 0; i--) {
      if (lavaSparks[i].life <= 0) lavaSparks.splice(i, 1);
    }
  }

  // --- Collisions ---
  // Does a circle touch the slime?
  function circleHitsPlayer(x, y, radius) {
    const closestX = Math.max(player.x, Math.min(x, player.x + player.width));
    const closestY = Math.max(player.y, Math.min(y, player.y + player.height));
    return Math.hypot(x - closestX, y - closestY) < radius;
  }

  // Does a box touch the slime?
  function boxHitsPlayer(left, top, right, bottom) {
    return player.x + 3 < right && player.x + player.width - 3 > left &&
           player.y + 3 < bottom && player.y + player.height > top;
  }

  function checkHits() {
    if (player.hurtTimer > 0) {
      player.hurtTimer--;
      return; // still blinking = safe
    }

    let hitX = null;     // where the thing that hit us is
    let safeX;           // for lava: a safe place to jump back to
    for (const fireball of fireballs) {
      if (circleHitsPlayer(fireball.x, fireball.y, fireball.radius * 0.65)) hitX = fireball.x; // 0.65 = forgiving
    }
    for (const pool of lavaPools) {
      const onFloor = player.y + player.height >= GROUND_TOP - 1;
      if (onFloor && player.x + player.width - 10 > pool.x1 && player.x + 10 < pool.x2) {
        hitX = pool.center;
        safeX = pool.x1 - 30; // out of the lava, right before the pool
      }
    }
    for (const blade of spinningBlades) {
      if (circleHitsPlayer(blade.x, blade.y, blade.radius * 0.7)) hitX = blade.x;
    }
    for (const knife of fallingKnives) {
      if (boxHitsPlayer(knife.x - 3, knife.tip - KNIFE_BLADE, knife.x + 3, knife.tip - 4)) hitX = knife.x;
    }
    for (const drip of lavaDrips) {
      if (drip.falling && circleHitsPlayer(drip.x, drip.y, 6)) hitX = drip.x;
    }

    if (hitX !== null) hurtPlayer(hitX, safeX);
  }

  // --- Drawing obstacles ---
  function drawFireballs() {
    for (const fireball of fireballs) {
      if (!isVisible(fireball.x, 60)) continue;

      // Lava hole on the ground under jumping fireballs
      if (fireball.type === "jump") {
        const pool = ctx.createRadialGradient(fireball.x, GROUND_TOP + 4, 2, fireball.x, GROUND_TOP + 4, 30);
        pool.addColorStop(0, "#fff1a8");
        pool.addColorStop(0.3, "#ff9d00");
        pool.addColorStop(0.75, "#d43a00");
        pool.addColorStop(1, "rgba(120, 20, 0, 0)");
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.ellipse(fireball.x, GROUND_TOP + 4, 30, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fire trail: fading, shrinking circles where the fireball just was
      for (let i = 0; i < fireball.trail.length; i++) {
        const point = fireball.trail[i];
        const fade = i / fireball.trail.length;
        ctx.fillStyle = "rgba(255, " + Math.floor(80 + 100 * fade) + ", 0, " + (0.35 * fade) + ")";
        ctx.beginPath();
        ctx.arc(point.x, point.y, fireball.radius * (0.3 + 0.6 * fade), 0, Math.PI * 2);
        ctx.fill();
      }

      // The fireball: white-hot in the middle, then yellow, orange and red
      const flicker = 1 + Math.sin(frameCount * 0.5 + fireball.x) * 0.07; // fire flickers
      const r = fireball.radius * flicker;
      ctx.save();
      ctx.shadowColor = "rgba(255, 120, 0, 0.9)"; // orange glow
      ctx.shadowBlur = 25;
      const fire = ctx.createRadialGradient(fireball.x - r * 0.25, fireball.y - r * 0.25, 1, fireball.x, fireball.y, r);
      fire.addColorStop(0, "#fffbe0");
      fire.addColorStop(0.35, "#ffd23f");
      fire.addColorStop(0.7, "#ff7b00");
      fire.addColorStop(1, "#d42a00");
      ctx.fillStyle = fire;
      ctx.beginPath();
      ctx.arc(fireball.x, fireball.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Little flames dancing around the edge
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + frameCount * 0.1;
        ctx.fillStyle = "rgba(255, 170, 0, 0.6)";
        ctx.beginPath();
        ctx.arc(fireball.x + Math.cos(a) * r * 0.85, fireball.y + Math.sin(a) * r * 0.85, r * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawLavaPools() {
    for (const pool of lavaPools) {
      if (!isVisible(pool.center, 80)) continue;
      const width = pool.x2 - pool.x1;

      // Dark rocky edge around the pool
      ctx.fillStyle = "#24180f";
      ctx.beginPath();
      ctx.roundRect(pool.x1 - 8, GROUND_TOP - 4, width + 16, 20, 8);
      ctx.fill();

      // The lava: bright on top, dark red deeper down, glowing
      ctx.save();
      ctx.shadowColor = "rgba(255, 110, 0, 1)";
      ctx.shadowBlur = 25;
      const lava = ctx.createLinearGradient(0, GROUND_TOP - 1, 0, GROUND_TOP + 14);
      lava.addColorStop(0, "#fff0a0");
      lava.addColorStop(0.35, "#ff9a00");
      lava.addColorStop(1, "#b52200");
      ctx.fillStyle = lava;
      ctx.beginPath();
      ctx.roundRect(pool.x1, GROUND_TOP - 1, width, 14, 6);
      ctx.fill();
      ctx.restore();

      // Dark crust floating slowly on the lava
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(pool.x1, GROUND_TOP - 1, width, 14, 6);
      ctx.clip();
      ctx.fillStyle = "rgba(110, 20, 0, 0.55)";
      for (let i = 0; i < 3; i++) {
        const x = pool.x1 + ((i * 37 + frameCount * 0.4) % (width + 30)) - 15;
        ctx.beginPath();
        ctx.ellipse(x, GROUND_TOP + 3 + i * 3, 12, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Bubbles that grow and pop
      for (let i = 0; i < 4; i++) {
        const bubble = Math.sin(frameCount * 0.05 + i * 1.7);
        if (bubble > 0) {
          ctx.strokeStyle = "rgba(255, 240, 160, " + bubble + ")";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(pool.x1 + 12 + i * (width - 24) / 3, GROUND_TOP + 1, bubble * 4, Math.PI, 0);
          ctx.stroke();
        }
      }
    }
  }

  // A shiny steel blade, pointing to the right, from the middle (0, 0)
  function traceBlade(length, width) {
    ctx.beginPath();
    ctx.moveTo(0, -width / 2);
    ctx.lineTo(length * 0.7, -width / 2);
    ctx.lineTo(length, 0);              // sharp tip
    ctx.lineTo(length * 0.7, width / 2);
    ctx.lineTo(0, width / 2);
    ctx.closePath();
  }

  function drawSpinningBlades() {
    for (const blade of spinningBlades) {
      if (!isVisible(blade.x, 40)) continue;

      // Metal post holding the blade
      const post = ctx.createLinearGradient(blade.x - 3, 0, blade.x + 3, 0);
      post.addColorStop(0, "#9aa3aa");
      post.addColorStop(1, "#4c545a");
      ctx.fillStyle = post;
      ctx.fillRect(blade.x - 3, blade.y, 6, GROUND_TOP - blade.y);
      ctx.fillStyle = "#3d4347";
      ctx.fillRect(blade.x - 10, GROUND_TOP - 4, 20, 5); // base plate

      // Blur circle: it spins so fast you see a blur
      ctx.fillStyle = "rgba(210, 220, 230, 0.15)";
      ctx.beginPath();
      ctx.arc(blade.x, blade.y, blade.radius, 0, Math.PI * 2);
      ctx.fill();

      // 4 knife blades
      ctx.save();
      ctx.translate(blade.x, blade.y);
      ctx.rotate(blade.angle);
      for (let k = 0; k < 4; k++) {
        const steel = ctx.createLinearGradient(0, -4, 0, 4);
        steel.addColorStop(0, "#f4f8fb");
        steel.addColorStop(0.5, "#a9b4bd");
        steel.addColorStop(1, "#5d6870");
        ctx.fillStyle = steel;
        traceBlade(blade.radius, 8);
        ctx.fill();
        ctx.strokeStyle = "rgba(40, 45, 50, 0.6)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.rotate(Math.PI / 2);
      }
      ctx.restore();

      // Bolt in the middle
      const bolt = ctx.createRadialGradient(blade.x - 1, blade.y - 1, 0, blade.x, blade.y, 5);
      bolt.addColorStop(0, "#e0e4e8");
      bolt.addColorStop(1, "#33393d");
      ctx.fillStyle = bolt;
      ctx.beginPath();
      ctx.arc(blade.x, blade.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFallingKnives() {
    for (const knife of fallingKnives) {
      if (!isVisible(knife.x, 30)) continue;
      const x = knife.x + knife.shake;
      const bladeTop = knife.tip - KNIFE_BLADE;
      const handleTop = bladeTop - 22;
      const ceiling = ceilingYAt(knife.x);

      // Chain from the ceiling (only while it hangs, the chain is loose when falling)
      ctx.strokeStyle = "#6b6f73";
      ctx.lineWidth = 2;
      for (let y = ceiling; y < handleTop; y += 7) {
        ctx.beginPath();
        ctx.ellipse(x, y + 3, 2, 3.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Handle (dark wood) with metal rings
      ctx.fillStyle = "#4a2c17";
      ctx.beginPath();
      ctx.roundRect(x - 4, handleTop, 8, 20, 3);
      ctx.fill();
      ctx.fillStyle = "#b0b6ba";
      ctx.fillRect(x - 4, handleTop + 4, 8, 2);
      ctx.fillRect(x - 4, handleTop + 13, 8, 2);

      // Guard
      ctx.fillStyle = "#8d959b";
      ctx.fillRect(x - 11, bladeTop - 3, 22, 5);

      // Blade: shiny steel with a sharp tip pointing down
      const steel = ctx.createLinearGradient(x - 6, 0, x + 6, 0);
      steel.addColorStop(0, "#f4f8fb");
      steel.addColorStop(0.45, "#b3bec6");
      steel.addColorStop(1, "#5d6870");
      ctx.fillStyle = steel;
      ctx.beginPath();
      ctx.moveTo(x - 6, bladeTop);
      ctx.lineTo(x + 6, bladeTop);
      ctx.lineTo(x + 6, knife.tip - 14);
      ctx.lineTo(x, knife.tip);
      ctx.lineTo(x - 6, knife.tip - 14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(40, 45, 50, 0.6)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // Groove down the middle
      ctx.strokeStyle = "rgba(80, 90, 100, 0.6)";
      ctx.beginPath();
      ctx.moveTo(x, bladeTop + 3);
      ctx.lineTo(x, knife.tip - 16);
      ctx.stroke();
    }
  }

  function drawLavaDrips() {
    for (const drip of lavaDrips) {
      if (!isVisible(drip.x, 30) || drip.size <= 0) continue;
      const r = drip.size;
      ctx.save();
      ctx.shadowColor = "rgba(255, 120, 0, 1)";
      ctx.shadowBlur = 12;
      const glow = ctx.createRadialGradient(drip.x - 1, drip.y - 1, 0, drip.x, drip.y, r * 1.6);
      glow.addColorStop(0, "#fff3b0");
      glow.addColorStop(0.5, "#ff9a00");
      glow.addColorStop(1, "#c92a00");
      ctx.fillStyle = glow;
      // A drop shape: round at the bottom, pointy on top
      ctx.beginPath();
      ctx.moveTo(drip.x, drip.y - r * 2.2);
      ctx.quadraticCurveTo(drip.x + r * 1.1, drip.y - r * 0.4, drip.x + r, drip.y);
      ctx.arc(drip.x, drip.y, r, 0, Math.PI);
      ctx.quadraticCurveTo(drip.x - r * 1.1, drip.y - r * 0.4, drip.x, drip.y - r * 2.2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawLavaSparks() {
    for (const spark of lavaSparks) {
      const fade = spark.life / spark.maxLife;
      ctx.fillStyle = "rgba(255, " + Math.floor(120 + 100 * fade) + ", 30, " + fade + ")";
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, 1.5 + fade * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ===== Gold coins =====
  // Coins are placed along the path, but not on top of obstacles
  function isNearObstacle(x) {
    return fireballs.some(f => f.type === "jump" && Math.abs(f.x - x) < 50) ||
           lavaPools.some(p => x > p.x1 - 40 && x < p.x2 + 40) ||
           spinningBlades.some(b => Math.abs(b.x - x) < 40) ||
           fallingKnives.some(k => Math.abs(k.x - x) < 30) ||
           pits.some(p => x > p.x1 - 40 && x < p.x2 + 40);
  }

  const coins = [];
  for (let x = 330, i = 0; x < 4850; x += 95, i++) {
    if (isNearObstacle(x)) continue;
    const high = i % 3 === 2; // every third coin is up high: jump to get it!
    coins.push({ x: x, y: GROUND_TOP - (high ? 75 : 18), collected: false });
  }
  const coinPops = []; // the "+1" that floats up when you take a coin

  function collectCoins() {
    for (const coin of coins) {
      if (!coin.collected && circleHitsPlayer(coin.x, coin.y, 11)) {
        coin.collected = true;
        coinCount++;
        playCoinSound();
        coinPops.push({ x: coin.x, y: coin.y, life: 40 });
        addScore(POINTS.coin, coin.x, coin.y);
      }
    }
    for (const pop of coinPops) {
      pop.y -= 0.8;
      pop.life--;
    }
    for (let i = coinPops.length - 1; i >= 0; i--) {
      if (coinPops[i].life <= 0) coinPops.splice(i, 1);
    }
  }

  function drawCoin(x, y, radius) {
    // Spinning: the coin looks thin when it's sideways
    const spin = Math.cos(frameCount * 0.08 + x * 0.01);
    const width = Math.max(1.5, radius * Math.abs(spin));

    // Edge of the coin (darker gold, a little to the side = thickness)
    ctx.fillStyle = "#9a6a00";
    ctx.beginPath();
    ctx.ellipse(x + 1.5, y, width, radius, 0, 0, Math.PI * 2);
    ctx.fill();

    // Face of the coin: shiny gold
    const gold = ctx.createRadialGradient(x - width * 0.4, y - radius * 0.4, 1, x, y, radius);
    gold.addColorStop(0, spin > 0 ? "#fff6c9" : "#ffe08a");
    gold.addColorStop(0.5, spin > 0 ? "#ffd23f" : "#e6b422");
    gold.addColorStop(1, "#c98f00");
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.ellipse(x, y, width, radius, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ring inside the coin
    ctx.strokeStyle = "rgba(150, 100, 0, 0.6)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y, width * 0.65, radius * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();

    // A sparkle once in a while
    if ((frameCount + Math.floor(x)) % 100 < 10) {
      ctx.fillStyle = "white";
      ctx.beginPath();
      ctx.moveTo(x - 3, y - radius + 2);
      ctx.lineTo(x - 2, y - radius - 3);
      ctx.lineTo(x - 1, y - radius + 2);
      ctx.lineTo(x + 4, y - radius + 3);
      ctx.lineTo(x - 1, y - radius + 4);
      ctx.lineTo(x - 2, y - radius + 9);
      ctx.lineTo(x - 3, y - radius + 4);
      ctx.lineTo(x - 8, y - radius + 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawCoins() {
    for (const coin of coins) {
      if (coin.collected || !isVisible(coin.x, 20)) continue;
      const bob = Math.sin(frameCount * 0.05 + coin.x) * 2; // floating gently
      drawCoin(coin.x, coin.y + bob, 9);
    }
    for (const pop of coinPops) {
      ctx.globalAlpha = pop.life / 40;
      drawText("+1", pop.x, pop.y - 14, 14, "#ffe14d", "rgba(90, 60, 0, 0.8)");
      ctx.globalAlpha = 1;
    }
  }

  // ===== Weapons =====
  const weapons = [
    { id: "sword",  name: "חרב",  damage: 1, price: 5 },
    { id: "hammer", name: "פטיש", damage: 2, price: 10 },
    { id: "axe",    name: "גרזן", damage: 4, price: 15 }
  ];
  const ownedWeapons = [];    // weapons we bought
  let currentWeapon = null;   // the weapon in our hand (null = no weapon)
  const ATTACK_TIME = 20;     // frames for one swing

  function buyOrEquipWeapon(index) {
    const weapon = weapons[index];
    if (ownedWeapons.includes(weapon)) {
      currentWeapon = weapon;
      showMessage("!" + weapon.name + " ביד");
      return true;
    }
    if (coinCount >= weapon.price) {
      coinCount -= weapon.price;
      ownedWeapons.push(weapon);
      currentWeapon = weapon;
      showMessage("!קנית " + weapon.name);
      playBuySound();
      return true;
    }
    showMessage("אין מספיק מטבעות");
    return false;
  }

  // Draw a weapon. The handle is at (0, 0) and it points up.
  function drawWeapon(id, scale) {
    ctx.save();
    ctx.scale(scale, scale);
    const steel = ctx.createLinearGradient(-6, 0, 6, 0);
    steel.addColorStop(0, "#f4f8fb");
    steel.addColorStop(0.5, "#aab5be");
    steel.addColorStop(1, "#5d6870");
    const wood = ctx.createLinearGradient(-2, 0, 2, 0);
    wood.addColorStop(0, "#8a5a2e");
    wood.addColorStop(1, "#4a2c17");

    if (id === "sword") {
      ctx.fillStyle = "#4a2c17";                // handle
      ctx.fillRect(-2, 0, 4, 11);
      ctx.fillStyle = "#e6b422";                // round end
      ctx.beginPath();
      ctx.arc(0, 13, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-9, -3, 18, 4);              // guard
      ctx.fillStyle = steel;                    // blade
      ctx.beginPath();
      ctx.moveTo(-3, -3);
      ctx.lineTo(-3, -32);
      ctx.lineTo(0, -40);
      ctx.lineTo(3, -32);
      ctx.lineTo(3, -3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(70, 80, 90, 0.7)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(0, -32);
      ctx.stroke();
    } else if (id === "hammer") {
      ctx.fillStyle = wood;                     // handle
      ctx.fillRect(-2, -30, 4, 42);
      ctx.fillStyle = steel;                    // heavy head
      ctx.beginPath();
      ctx.roundRect(-13, -44, 26, 15, 3);
      ctx.fill();
      ctx.strokeStyle = "rgba(50, 55, 60, 0.8)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "rgba(40, 45, 50, 0.5)";  // metal bands
      ctx.fillRect(-7, -44, 2, 15);
      ctx.fillRect(5, -44, 2, 15);
    } else if (id === "axe") {
      ctx.fillStyle = wood;                     // long handle
      ctx.fillRect(-2, -38, 4, 52);
      ctx.fillStyle = steel;                    // big curved blade
      ctx.beginPath();
      ctx.moveTo(1, -40);
      ctx.quadraticCurveTo(14, -46, 22, -50);
      ctx.quadraticCurveTo(28, -33, 22, -14);
      ctx.quadraticCurveTo(13, -20, 1, -24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(50, 55, 60, 0.8)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.8)"; // sharp shiny edge
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(22, -48);
      ctx.quadraticCurveTo(27, -33, 22, -16);
      ctx.stroke();
      ctx.fillStyle = "#5d6870";                // small spike on the back
      ctx.beginPath();
      ctx.moveTo(-1, -36);
      ctx.lineTo(-9, -32);
      ctx.lineTo(-1, -28);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ===== The knights who guard the prison (Lesson 8) =====
  // Noam's design: 2 knights walk back and forth in front of the prison.
  // Jump on a knight's head = he is beaten! Touch him from the side = lose a heart.
  // A weapon (X) also works: sword 1, hammer 2, axe 4 hearts.
  const KNIGHT_SCALE = 0.45; // the knights are smaller than the old guard, so we can jump on them
  const knights = [
    { startX: 5180, minX: 5110, maxX: 5270 },
    { startX: 5380, minX: 5310, maxX: 5440 }
  ];
  for (const k of knights) {
    k.width = 56 * KNIGHT_SCALE;
    k.height = 130 * KNIGHT_SCALE; // about 1.8 slimes: low enough to jump on
    k.maxHearts = 3;
    resetKnight(k);
  }

  function resetKnight(k) {
    k.x = k.startX;
    k.hearts = k.maxHearts;
    k.alive = true;
    k.facing = -1;    // -1 = walking left, 1 = walking right
    k.hurtTimer = 0;  // flashes when we hit him
    k.deathTimer = 0; // counts up after he is beaten
    k.walk = 0;       // for the walking animation
  }

  function allKnightsBeaten() {
    return knights.every(k => !k.alive);
  }

  // Is the slime close to a knight? Then it gets angry!
  function isSlimeAngry() {
    const centerX = player.x + player.width / 2;
    return knights.some(k => k.alive && k.x - centerX < 300 && k.x - centerX > -150);
  }

  // Which knight can our weapon reach? (null = none)
  function knightInReach() {
    const centerX = player.x + player.width / 2;
    return knights.find(k => k.alive &&
      Math.abs(centerX - k.x) < k.width / 2 + 45 &&
      player.y + player.height > GROUND_TOP - k.height) || null;
  }

  function startAttack() {
    if (player.attackTimer > 0) return;
    if (!currentWeapon) {
      showMessage("!צריך נשק. אפשר לקנות בחנות");
      return;
    }
    player.attackTimer = ATTACK_TIME;
    playSwingSound();
  }

  function updateAttack() {
    if (player.attackTimer <= 0) return;
    player.attackTimer--;
    // The hit happens in the middle of the swing
    if (player.attackTimer !== ATTACK_TIME / 2) return;
    const k = knightInReach();
    if (k) {
      guardHits++;
      damageKnight(k, currentWeapon.damage);
    } else if (batInGame && batInReach()) {
      damageBat(currentWeapon.damage);
    } else if (dragonInReach()) {
      damageDragon();
    }
  }

  function damageKnight(k, damage) {
    k.hearts = Math.max(0, k.hearts - damage);
    k.hurtTimer = 15;
    // Metal sparks: CLANG!
    for (let i = 0; i < 10; i++) {
      lavaSparks.push({
        x: k.x, y: GROUND_TOP - k.height / 2,
        vx: randomBetween(-3, 3), vy: -randomBetween(1, 4),
        life: randomBetween(12, 22), maxLife: 22
      });
    }
    playTone(900, 600, 0.08, "square", 0.05); // clang
    if (k.hearts === 0) defeatKnight(k);
  }

  function defeatKnight(k) {
    k.alive = false;
    k.hearts = 0;
    k.deathTimer = 0;
    showMessage(allKnightsBeaten() ? "!ניצחת את שני האבירים" : "!ניצחת אביר");
    playKnightDefeatSound();
    key.fromX = k.x;                       // (the key will fly out from here)
    key.fromY = GROUND_TOP - k.height;
    addScore(POINTS.enemy, k.x, GROUND_TOP - k.height - 40);
  }

  // Jump on his head: BONK! He is beaten and we bounce up
  function stompKnight(k) {
    defeatKnight(k);
    player.vy = -8;          // bounce!
    player.onGround = false;
    spawnDust(k.x, GROUND_TOP - k.height, 4);
    playTone(520, 140, 0.18, "square", 0.08); // bonk
  }

  function updateKnights() {
    for (const k of knights) {
      if (!k.alive) {
        k.deathTimer++;
        continue;
      }
      if (k.hurtTimer > 0) k.hurtTimer--;

      // Walk back and forth (patrol)
      k.x += k.facing * 1.1;
      if (k.x < k.minX) { k.x = k.minX; k.facing = 1; }
      if (k.x > k.maxX) { k.x = k.maxX; k.facing = -1; }
      k.walk += 0.15;

      // Is the slime touching this knight?
      const left = k.x - k.width / 2;
      const right = k.x + k.width / 2;
      const top = GROUND_TOP - k.height;
      const bottom = player.y + player.height;
      const touching = player.x + player.width - 6 > left && player.x + 6 < right &&
                       bottom > top && player.y < GROUND_TOP;
      if (!touching) continue;

      const lastBottom = bottom - player.vy; // where our bottom was one frame ago
      if (player.vy > 0 && lastBottom <= top + 12) {
        stompKnight(k);              // came down from above: we win!
      } else if (player.hurtTimer === 0) {
        hurtPlayer(k.x);             // walked into him: ouch
      }
    }
  }

  function drawHeart(x, y, size, full) {
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.3);
    ctx.bezierCurveTo(x, y - size * 0.2, x - size, y - size * 0.2, x - size, y + size * 0.25);
    ctx.bezierCurveTo(x - size, y + size * 0.6, x, y + size * 0.8, x, y + size);
    ctx.bezierCurveTo(x, y + size * 0.8, x + size, y + size * 0.6, x + size, y + size * 0.25);
    ctx.bezierCurveTo(x + size, y - size * 0.2, x, y - size * 0.2, x, y + size * 0.3);
    ctx.fillStyle = full ? "#e8202a" : "rgba(40, 20, 20, 0.6)";
    ctx.fill();
    ctx.strokeStyle = full ? "#7a0d12" : "rgba(0, 0, 0, 0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
    if (full) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.6)"; // shine
      ctx.beginPath();
      ctx.arc(x - size * 0.45, y + size * 0.15, size * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawKnight(k) {
    if (!isVisible(k.x, 120)) return;
    if (!k.alive && k.deathTimer > 100) return; // gone

    ctx.save();
    ctx.translate(k.x, GROUND_TOP);

    // When beaten: falls over and fades away
    if (!k.alive) {
      const fall = Math.min(1, k.deathTimer / 40);
      ctx.rotate(fall * Math.PI / 2);
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k.deathTimer - 50) / 50);
    } else if (k.hurtTimer > 0 && k.hurtTimer % 4 < 2) {
      ctx.globalAlpha = 0.5; // flashing when hit
    }

    ctx.scale(k.facing * KNIGHT_SCALE, KNIGHT_SCALE); // smaller knight, looking where he walks

    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.beginPath();
    ctx.ellipse(0, 3, 32, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const armor = ctx.createLinearGradient(-26, 0, 26, 0);
    armor.addColorStop(0, "#d9dfe4");
    armor.addColorStop(0.45, "#9aa5ae");
    armor.addColorStop(1, "#4e575e");

    // Legs (they swing when walking)
    const legSwing = Math.sin(k.walk) * 0.25;
    for (const [side, swing] of [[-1, legSwing], [1, -legSwing]]) {
      ctx.save();
      ctx.translate(side * 10, -40);
      ctx.rotate(swing);
      ctx.fillStyle = armor;
      ctx.fillRect(-7, 0, 14, 34);
      ctx.fillStyle = "#2b2b2b"; // boots
      ctx.beginPath();
      ctx.roundRect(-8, 30, 20, 10, 3);
      ctx.fill();
      ctx.restore();
    }

    // Back arm
    ctx.fillStyle = "#6e7880";
    ctx.beginPath();
    ctx.roundRect(-30, -92, 12, 40, 5);
    ctx.fill();

    // Body armor
    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.roundRect(-24, -98, 48, 60, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(30, 35, 40, 0.6)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Red cloth with a golden key (he guards the prison!)
    ctx.fillStyle = "#a3161d";
    ctx.fillRect(-13, -92, 26, 50);
    ctx.strokeStyle = "#e6b422";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -76, 5, 0, Math.PI * 2);
    ctx.moveTo(0, -71);
    ctx.lineTo(0, -54);
    ctx.moveTo(0, -60);
    ctx.lineTo(5, -60);
    ctx.moveTo(0, -55);
    ctx.lineTo(5, -55);
    ctx.stroke();

    // Belt
    ctx.fillStyle = "#4a2c17";
    ctx.fillRect(-24, -45, 48, 7);
    ctx.fillStyle = "#e6b422";
    ctx.fillRect(-4, -45, 8, 7);

    // Shoulder plates
    ctx.fillStyle = armor;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 24, -94, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Helmet with a dark slit and glowing red eyes
    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.roundRect(-17, -132, 34, 36, [14, 14, 6, 6]);
    ctx.fill();
    ctx.strokeStyle = "rgba(30, 35, 40, 0.6)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.fillRect(-12, -118, 24, 6);
    ctx.save();
    ctx.shadowColor = "#ff2020";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#ff3030";
    ctx.fillRect(-8, -117, 4, 3);
    ctx.fillRect(4, -117, 4, 3);
    ctx.restore();

    // Red feather on the helmet
    ctx.fillStyle = "#c8202a";
    ctx.beginPath();
    ctx.moveTo(-2, -130);
    ctx.bezierCurveTo(-20, -150, -30, -140, -34, -128);
    ctx.bezierCurveTo(-22, -136, -12, -134, 2, -128);
    ctx.closePath();
    ctx.fill();

    // Spear: held up, swaying a little while he walks
    const spearAngle = -0.15 + Math.sin(k.walk) * 0.05;
    ctx.save();
    ctx.translate(24, -62);
    ctx.rotate(spearAngle);
    ctx.fillStyle = "#6b4423";
    ctx.fillRect(-2, -70, 4, 110);
    const tip = ctx.createLinearGradient(-6, 0, 6, 0);
    tip.addColorStop(0, "#f4f8fb");
    tip.addColorStop(1, "#5d6870");
    ctx.fillStyle = tip;
    ctx.beginPath();
    ctx.moveTo(-6, -70);
    ctx.lineTo(0, -92);
    ctx.lineTo(6, -70);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Front arm (holding the spear)
    ctx.fillStyle = "#8a959d";
    ctx.beginPath();
    ctx.roundRect(16, -92, 12, 36, 5);
    ctx.fill();
    ctx.restore();

    // Name and hearts above his head
    if (k.alive) {
      const top = GROUND_TOP - k.height;
      drawText("אביר", k.x, top - 34, 13, "white", "rgba(0, 0, 0, 0.7)");
      for (let i = 0; i < k.maxHearts; i++) {
        const hx = k.x - (k.maxHearts - 1) * 7 + i * 14;
        drawHeart(hx, top - 22, 6, i < k.hearts);
      }
    }
  }

  // ===== The prison and our friend =====
  const jail = { doorOpen: 0 }; // 0 = closed, 1 = fully open
  const CELL_LEFT = JAIL_X + 70;
  const CELL_RIGHT = JAIL_X + 230;
  const CELL_HEIGHT = 110;

  const friend = {
    x: (CELL_LEFT + CELL_RIGHT) / 2, // middle-bottom of the friend
    state: "jailed",                 // "jailed" or "free"
    hop: 0,
    look: 0,
    thanksTimer: 0
  };
  // The friend has a different color than us
  function friendSkin() {
    return currentSkin === skins[2] ? skins[1] : skins[2];
  }

  // ===== The key to the prison (Noam's idea) =====
  // After both knights fall, a gold key flies onto the middle platform of the bridge.
  // Jump up and take it, then bring it to the prison and the bars go up.
  const KEY_PLATFORM = platforms[4]; // the middle step of the bridge after the prison
  const KEY_FLY_TIME = 70;           // frames the key flies in the air
  const key = {
    state: "hidden", // "hidden" -> "flying" -> "waiting" -> "carried" -> "used"
    fromX: JAIL_X - 100, fromY: GROUND_TOP - 60, // where it starts flying (the last knight)
    x: 0, y: 0,      // the middle of the key
    flyTimer: 0
  };
  const KEY_LAND_X = KEY_PLATFORM.x + KEY_PLATFORM.width / 2;
  const KEY_LAND_Y = KEY_PLATFORM.top - 18;

  function resetKey() {
    key.state = "hidden";
    key.flyTimer = 0;
  }

  function updateKey() {
    // Both knights are beaten: the key jumps out and flies!
    if (key.state === "hidden" && knights.every(k => !k.alive && k.deathTimer > 40)) {
      key.state = "flying";
      key.flyTimer = 0;
      showMessage("!המפתח לכלא עף לגשר 🔑");
      playTone(500, 1500, 0.4, "triangle", 0.06); // "fwiiip!"
    }
    if (key.state === "flying") {
      key.flyTimer++;
      const t = Math.min(1, key.flyTimer / KEY_FLY_TIME);
      key.x = key.fromX + (KEY_LAND_X - key.fromX) * t;
      key.y = key.fromY + (KEY_LAND_Y - key.fromY) * t - Math.sin(Math.PI * t) * 140; // a big arc
      if (t >= 1) key.state = "waiting";
    }
    if (key.state === "waiting") {
      key.x = KEY_LAND_X;
      key.y = KEY_LAND_Y;
      const touching = player.x < key.x + 14 && player.x + player.width > key.x - 14 &&
                       player.y < key.y + 14 && player.y + player.height > key.y - 14;
      if (touching) {
        key.state = "carried";
        showMessage("!לקחת את המפתח. עכשיו לכלא 🔑");
        playTone(1047, 1568, 0.2, "square", 0.05); // "kling!"
      }
    }
    // Bring the key to the prison: click, it opens!
    if (key.state === "carried") {
      const middle = player.x + player.width / 2;
      if (middle > JAIL_X && middle < JAIL_X + JAIL_WIDTH) {
        key.state = "used";
        showMessage("!פתחת את הכלא 🔓");
        playTone(300, 300, 0.06, "square", 0.07, 0);    // "click..."
        playTone(450, 450, 0.08, "square", 0.07, 0.08); // "...clack!"
      }
    }
  }

  // A shiny gold key (it bobs up and down while it waits)
  function drawKey() {
    if (key.state !== "flying" && key.state !== "waiting") return;
    const bob = key.state === "waiting" ? Math.sin(frameCount * 0.08) * 3 : 0;
    ctx.save();
    ctx.translate(key.x, key.y + bob);
    if (key.state === "flying") ctx.rotate(key.flyTimer * 0.25); // it spins in the air
    // Glow
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    glow.addColorStop(0, "rgba(255, 230, 120, 0.7)");
    glow.addColorStop(1, "rgba(255, 230, 120, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    // Gold
    const gold = ctx.createLinearGradient(-12, -8, 12, 8);
    gold.addColorStop(0, "#fff3a8");
    gold.addColorStop(0.5, "#f2b705");
    gold.addColorStop(1, "#9a6a00");
    ctx.fillStyle = gold;
    ctx.strokeStyle = "#6b4700";
    ctx.lineWidth = 1.5;
    // The ring (the part you hold)
    ctx.beginPath();
    ctx.arc(-7, 0, 7, 0, Math.PI * 2);
    ctx.arc(-7, 0, 3, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
    ctx.stroke();
    // The long part and the teeth
    ctx.fillRect(-1, -2, 15, 4);
    ctx.strokeRect(-1, -2, 15, 4);
    ctx.fillRect(9, 2, 3, 5);
    ctx.fillRect(4, 2, 3, 4);
    // A little shine
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    ctx.beginPath();
    ctx.arc(-9, -3, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function updateJailAndFriend() {
    updateKey();
    // The key is used: the prison bars go up
    if (key.state === "used") {
      jail.doorOpen = Math.min(1, jail.doorOpen + 0.015);
    }
    if (jail.doorOpen >= 1 && friend.state === "jailed") {
      friend.state = "free";
      friend.thanksTimer = 180;
      addScore(POINTS.friend, friend.x, GROUND_TOP - 80);
      playFriendFreeSound();
    }
    if (friend.thanksTimer > 0) friend.thanksTimer--;

    // A free friend follows us (a little behind)
    if (friend.state === "free") {
      const target = player.x + player.width / 2 - player.facing * 55;
      const dx = target - friend.x;
      if (Math.abs(dx) > 6) {
        friend.x += Math.max(-5, Math.min(5, dx * 0.08));
        friend.hop = Math.abs(Math.sin(frameCount * 0.25)) * 8;
        friend.look = Math.sign(dx) * 3;
      } else {
        friend.hop *= 0.8;
        friend.look = 0;
      }
      // Over a pit: the friend jumps high over it
      if (isPitAt(friend.x)) {
        const pit = pits.find(p => friend.x > p.x1 && friend.x < p.x2);
        const across = (friend.x - pit.x1) / (pit.x2 - pit.x1); // 0 to 1
        friend.hop = Math.max(friend.hop, 40 + Math.sin(across * Math.PI) * 50);
      }
    }
  }

  function drawSpeechBubble(x, y, text) {
    ctx.font = "bold 14px Arial";
    const width = ctx.measureText(text).width + 20;
    ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - 14, width, 28, 10);
    ctx.moveTo(x - 6, y + 14);
    ctx.lineTo(x, y + 22);
    ctx.lineTo(x + 6, y + 14);
    ctx.fill();
    drawText(text, x, y, 14, "#222");
  }

  function drawTorch(x, y) {
    ctx.fillStyle = "#4a2c17";
    ctx.fillRect(x - 3, y, 6, 22);
    const flicker = Math.sin(frameCount * 0.3 + x) * 2;
    ctx.save();
    ctx.shadowColor = "rgba(255, 150, 0, 1)";
    ctx.shadowBlur = 20;
    const flame = ctx.createRadialGradient(x, y - 4, 1, x, y - 6, 10 + flicker);
    flame.addColorStop(0, "#fffbe0");
    flame.addColorStop(0.4, "#ffc93f");
    flame.addColorStop(1, "rgba(255, 90, 0, 0)");
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 7, 12 + flicker, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawJail() {
    if (!isAreaVisible(JAIL_X - 40, JAIL_X + JAIL_WIDTH + 40)) return;
    const top = GROUND_TOP - 200;

    // Stone walls
    const stone = ctx.createLinearGradient(0, top, 0, GROUND_TOP);
    stone.addColorStop(0, "#8d8d92");
    stone.addColorStop(1, "#5e5e63");
    ctx.fillStyle = stone;
    ctx.fillRect(JAIL_X, top, JAIL_WIDTH, 200);

    // Stone blocks (every row is shifted, like real bricks)
    ctx.strokeStyle = "rgba(40, 40, 45, 0.45)";
    ctx.lineWidth = 1.5;
    for (let row = 0; row * 20 < 200; row++) {
      const y = top + row * 20;
      ctx.beginPath();
      ctx.moveTo(JAIL_X, y);
      ctx.lineTo(JAIL_X + JAIL_WIDTH, y);
      ctx.stroke();
      for (let x = JAIL_X + (row % 2) * 20; x < JAIL_X + JAIL_WIDTH; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 20);
        ctx.stroke();
      }
    }

    // Castle top (battlements)
    ctx.fillStyle = "#77777c";
    for (let x = JAIL_X - 6; x < JAIL_X + JAIL_WIDTH; x += 36) {
      ctx.fillRect(x, top - 22, 24, 24);
    }
    ctx.fillRect(JAIL_X - 6, top - 4, JAIL_WIDTH + 12, 8);

    // Sign
    ctx.fillStyle = "#2b2b30";
    ctx.beginPath();
    ctx.roundRect(JAIL_X + 110, top + 14, 80, 28, 6);
    ctx.fill();
    drawText("כלא", JAIL_X + 150, top + 28, 18, "#ff5050");

    // Torches on both sides
    drawTorch(JAIL_X + 40, top + 70);
    drawTorch(JAIL_X + JAIL_WIDTH - 40, top + 70);

    // The dark cell
    ctx.fillStyle = "#141216";
    ctx.fillRect(CELL_LEFT, GROUND_TOP - CELL_HEIGHT, CELL_RIGHT - CELL_LEFT, CELL_HEIGHT);

    // The friend inside (sad), or the empty cell after he's free
    if (friend.state === "jailed") {
      const tremble = Math.sin(frameCount * 0.6) * 0.6;
      drawSlime(friend.x + tremble, GROUND_TOP, 1, 1, friendSkin(), 0, false, "sad");
    }

    // Iron bars (they slide up when the door opens)
    const barsUp = jail.doorOpen * CELL_HEIGHT;
    ctx.save();
    ctx.beginPath();
    ctx.rect(CELL_LEFT, GROUND_TOP - CELL_HEIGHT, CELL_RIGHT - CELL_LEFT, CELL_HEIGHT);
    ctx.clip();
    for (let x = CELL_LEFT + 10; x < CELL_RIGHT; x += 18) {
      const bar = ctx.createLinearGradient(x - 3, 0, x + 3, 0);
      bar.addColorStop(0, "#9aa3aa");
      bar.addColorStop(1, "#3a4045");
      ctx.fillStyle = bar;
      ctx.fillRect(x - 3, GROUND_TOP - CELL_HEIGHT - barsUp, 6, CELL_HEIGHT);
    }
    ctx.fillStyle = "#3a4045";
    ctx.fillRect(CELL_LEFT, GROUND_TOP - CELL_HEIGHT + 30 - barsUp, CELL_RIGHT - CELL_LEFT, 6);
    ctx.fillRect(CELL_LEFT, GROUND_TOP - 30 - barsUp, CELL_RIGHT - CELL_LEFT, 6);
    ctx.restore();

    // Stone frame around the cell
    ctx.strokeStyle = "#4a4a50";
    ctx.lineWidth = 6;
    ctx.strokeRect(CELL_LEFT - 3, GROUND_TOP - CELL_HEIGHT - 3, CELL_RIGHT - CELL_LEFT + 6, CELL_HEIGHT + 6);

    if (friend.state === "jailed") {
      drawSpeechBubble(friend.x, GROUND_TOP - 62, "!הצילו");
    }
  }

  function drawFriend() {
    if (friend.state !== "free") return;
    drawSlime(friend.x, GROUND_TOP - friend.hop, 1, 1, friendSkin(), friend.look, frameCount % 260 < 7, "happy");
    if (friend.thanksTimer > 0) {
      drawSpeechBubble(friend.x, GROUND_TOP - 62 - friend.hop, "!תודה שהצלת אותי");
    }
  }

  // ===== Skin shop stall (at the start) =====
  function isNearShop() {
    const centerX = player.x + player.width / 2;
    return player.onGround && centerX > SHOP_X - 10 && centerX < SHOP_X + SHOP_WIDTH + 10;
  }

  function drawShopStall() {
    if (!isVisible(SHOP_X, 200)) return;
    const x = SHOP_X;
    const w = SHOP_WIDTH;

    // Back wall made of wooden planks
    ctx.fillStyle = "#9c6b3c";
    ctx.fillRect(x + 4, GROUND_TOP - 118, w - 8, 72);
    ctx.strokeStyle = "rgba(60, 35, 15, 0.5)";
    ctx.lineWidth = 1;
    for (let py = GROUND_TOP - 118; py < GROUND_TOP - 46; py += 12) {
      ctx.beginPath();
      ctx.moveTo(x + 4, py);
      ctx.lineTo(x + w - 4, py);
      ctx.stroke();
    }

    // Two wooden posts
    for (const px of [x, x + w - 10]) {
      const wood = ctx.createLinearGradient(px, 0, px + 10, 0);
      wood.addColorStop(0, "#8a5a2e");
      wood.addColorStop(1, "#5a3a1c");
      ctx.fillStyle = wood;
      ctx.fillRect(px, GROUND_TOP - 140, 10, 140);
    }

    // Striped awning (roof) with round edges at the bottom
    const awningTop = GROUND_TOP - 150;
    const stripes = 8;
    const stripeWidth = (w + 20) / stripes;
    for (let i = 0; i < stripes; i++) {
      const sx = x - 10 + i * stripeWidth;
      ctx.fillStyle = i % 2 === 0 ? "#d93a3a" : "#f5f1e8";
      ctx.beginPath();
      ctx.moveTo(sx, awningTop);
      ctx.lineTo(sx + stripeWidth, awningTop);
      ctx.lineTo(sx + stripeWidth, awningTop + 24);
      ctx.arc(sx + stripeWidth / 2, awningTop + 24, stripeWidth / 2, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    }
    // Shadow under the awning
    ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
    ctx.fillRect(x + 4, awningTop + 30, w - 8, 10);

    // Sign above the awning
    ctx.fillStyle = "#3b2414";
    ctx.beginPath();
    ctx.roundRect(x + 5, awningTop - 34, w - 10, 30, 6);
    ctx.fill();
    ctx.strokeStyle = "#d9a441";
    ctx.lineWidth = 2;
    ctx.stroke();
    drawText("חנות סקינים", x + w / 2, awningTop - 19, 16, "#ffe08a");

    // Counter
    const counter = ctx.createLinearGradient(0, GROUND_TOP - 48, 0, GROUND_TOP);
    counter.addColorStop(0, "#9c6534");
    counter.addColorStop(1, "#5e3a19");
    ctx.fillStyle = counter;
    ctx.fillRect(x - 6, GROUND_TOP - 48, w + 12, 48);
    ctx.fillStyle = "#c08a52"; // top board
    ctx.fillRect(x - 8, GROUND_TOP - 52, w + 16, 6);

    // Little slimes for sale on the counter, bouncing
    for (let i = 0; i < 4; i++) {
      const bounce = Math.abs(Math.sin(frameCount * 0.06 + i)) * 4;
      drawSlime(x + 25 + i * 33, GROUND_TOP - 52 - bounce, 0.5, 0.5, skins[(i * 2 + 1) % skins.length], 0, false);
    }
  }

  // ===== Weapon shop stall (before the prison) =====
  function isNearWeaponShop() {
    const centerX = player.x + player.width / 2;
    return player.onGround && centerX > WEAPON_SHOP_X - 10 && centerX < WEAPON_SHOP_X + SHOP_WIDTH + 10;
  }

  function drawWeaponStall() {
    if (!isVisible(WEAPON_SHOP_X, 200)) return;
    const x = WEAPON_SHOP_X;
    const w = SHOP_WIDTH;

    // Dark stone back wall
    ctx.fillStyle = "#5b5f66";
    ctx.fillRect(x + 4, GROUND_TOP - 118, w - 8, 72);

    // Weapons hanging on the wall
    for (let i = 0; i < weapons.length; i++) {
      ctx.save();
      ctx.translate(x + 35 + i * 40, GROUND_TOP - 62);
      drawWeapon(weapons[i].id, 1);
      ctx.restore();
    }

    // Posts
    for (const px of [x, x + w - 10]) {
      const wood = ctx.createLinearGradient(px, 0, px + 10, 0);
      wood.addColorStop(0, "#6e4a2a");
      wood.addColorStop(1, "#3e2714");
      ctx.fillStyle = wood;
      ctx.fillRect(px, GROUND_TOP - 140, 10, 140);
    }

    // Striped awning (gray and dark red)
    const awningTop = GROUND_TOP - 150;
    const stripes = 8;
    const stripeWidth = (w + 20) / stripes;
    for (let i = 0; i < stripes; i++) {
      const sx = x - 10 + i * stripeWidth;
      ctx.fillStyle = i % 2 === 0 ? "#7a1c1c" : "#9aa0a6";
      ctx.beginPath();
      ctx.moveTo(sx, awningTop);
      ctx.lineTo(sx + stripeWidth, awningTop);
      ctx.lineTo(sx + stripeWidth, awningTop + 24);
      ctx.arc(sx + stripeWidth / 2, awningTop + 24, stripeWidth / 2, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    }

    // Sign
    ctx.fillStyle = "#2b2b30";
    ctx.beginPath();
    ctx.roundRect(x + 5, awningTop - 34, w - 10, 30, 6);
    ctx.fill();
    ctx.strokeStyle = "#9aa0a6";
    ctx.lineWidth = 2;
    ctx.stroke();
    drawText("חנות נשקים", x + w / 2, awningTop - 19, 16, "#ffd0d0");

    // Counter
    const counter = ctx.createLinearGradient(0, GROUND_TOP - 48, 0, GROUND_TOP);
    counter.addColorStop(0, "#6e4a2a");
    counter.addColorStop(1, "#3e2714");
    ctx.fillStyle = counter;
    ctx.fillRect(x - 6, GROUND_TOP - 48, w + 12, 48);
    ctx.fillStyle = "#8a6a4a";
    ctx.fillRect(x - 8, GROUND_TOP - 52, w + 16, 6);
  }

  function drawHint(x, text) {
    const y = GROUND_TOP - 215 + Math.sin(frameCount * 0.1) * 3;
    ctx.font = "bold 15px Arial";
    const width = ctx.measureText(text).width + 24;
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - 16, width, 32, 10);
    ctx.fill();
    drawText(text, x, y, 15, "#3b2414");
  }

  function drawShopHint() {
    if (gameState !== "play") return;
    if (isNearShop()) drawHint(SHOP_X + SHOP_WIDTH / 2, touchMode ? "גע בדוכן כדי להיכנס לחנות" : "לחץ ↓ כדי להיכנס לחנות");
    if (isNearWeaponShop()) drawHint(WEAPON_SHOP_X + SHOP_WIDTH / 2, touchMode ? "גע בדוכן כדי להיכנס לחנות הנשקים" : "לחץ ↓ כדי להיכנס לחנות הנשקים");
  }

  // ===== Shop screen =====
  let shopTab = "skins"; // "skins" or "weapons"
  let inWeaponShop = false; // which shop are we in? (the first one sells only skins)

  function shopTabs() {
    return inWeaponShop ? ["skins", "weapons"] : ["skins"];
  }

  function openShop(tab) {
    gameState = "shop";
    inWeaponShop = tab === "weapons";
    switchShopTab(tab);
    keys.left = false;
    keys.right = false;
    keys.jump = false;
  }

  function switchShopTab(tab) {
    shopTab = tab;
    if (tab === "skins") {
      shopIndex = skins.indexOf(currentSkin);
    } else {
      shopIndex = currentWeapon ? weapons.indexOf(currentWeapon) : 0;
    }
  }

  // Where is weapon card number i on the screen?
  function weaponCard(i) {
    const width = 190;
    const gap = 20;
    const startX = (GAME_WIDTH - (3 * width + 2 * gap)) / 2;
    return { x: startX + i * (width + gap), y: 130, width: width, height: 230 };
  }

  // The two tab buttons at the top of the shop
  function tabButton(tab) {
    if (shopTabs().length === 1) return { x: GAME_WIDTH / 2 - 60, y: 55, width: 120, height: 34 };
    return { x: tab === "skins" ? 410 : 270, y: 55, width: 120, height: 34 };
  }

  const shopCloseButton = { x: 688, y: 52, width: 40, height: 40 };

  function closeShop() {
    gameState = "play";
  }

  // Where is skin card number i on the screen?
  function shopCard(i) {
    const width = 140;
    const height = 115;
    const gap = 16;
    const startX = (GAME_WIDTH - (4 * width + 3 * gap)) / 2;
    return {
      x: startX + (i % 4) * (width + gap),
      y: 130 + Math.floor(i / 4) * (height + 14),
      width: width,
      height: height
    };
  }

  function drawShop() {
    // Darken the game behind the shop
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Wooden panel
    const panel = ctx.createLinearGradient(0, 40, 0, 410);
    panel.addColorStop(0, "#4a3424");
    panel.addColorStop(1, "#24180f");
    ctx.fillStyle = panel;
    ctx.beginPath();
    ctx.roundRect(60, 40, 680, 375, 18);
    ctx.fill();
    ctx.strokeStyle = "#d9a441";
    ctx.lineWidth = 4;
    ctx.stroke();

    // Tabs: skins / weapons
    for (const tab of shopTabs()) {
      const button = tabButton(tab);
      const active = tab === shopTab;
      ctx.fillStyle = active ? "#d9a441" : "rgba(255, 255, 255, 0.08)";
      ctx.beginPath();
      ctx.roundRect(button.x, button.y, button.width, button.height, 10);
      ctx.fill();
      drawText(tab === "skins" ? "סקינים" : "נשקים", button.x + button.width / 2, button.y + button.height / 2 + 1, 18,
        active ? "#3b2414" : "#f3e3c3");
    }

    // The X button closes the shop (fingers have no Esc key)
    const close = shopCloseButton;
    ctx.fillStyle = "#b5402f";
    ctx.beginPath();
    ctx.roundRect(close.x, close.y, close.width, close.height, 10);
    ctx.fill();
    drawText("✕", close.x + close.width / 2, close.y + close.height / 2 + 1, 20, "white");

    // How many coins we have
    drawCoin(115, 72, 10);
    drawText(String(coinCount), 145, 73, 20, "#ffe08a");

    if (shopTab === "skins") {
      drawText("בחר את הצבע של הסליים שלך", GAME_WIDTH / 2, 112, 16, "#f3e3c3");
    } else {
      drawText("קנה נשק כדי לנצח את שומר הכלא", GAME_WIDTH / 2, 112, 16, "#f3e3c3");
      drawWeaponCards();
      drawText(touchMode ? "גע בנשק כדי לקנות" : "Tab להחליף   •   ← → לבחור   •   Enter לקנות   •   Esc לצאת", GAME_WIDTH / 2, 395, 14, "#f3e3c3");
      return;
    }

    for (let i = 0; i < skins.length; i++) {
      const card = shopCard(i);
      const selected = i === shopIndex;

      ctx.fillStyle = selected ? "rgba(255, 215, 100, 0.25)" : "rgba(255, 255, 255, 0.06)";
      ctx.beginPath();
      ctx.roundRect(card.x, card.y, card.width, card.height, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? "#ffd56a" : "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.stroke();

      // Shadow and slime (the selected one jumps!)
      const bounce = selected ? Math.abs(Math.sin(frameCount * 0.12)) * 12 : 0;
      ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
      ctx.beginPath();
      ctx.ellipse(card.x + card.width / 2, card.y + 80, 26 - bounce, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawSlime(card.x + card.width / 2, card.y + 78 - bounce, 1.4, 1.4, skins[i], 0, false);

      drawText(skins[i].name, card.x + card.width / 2, card.y + 100, 15, "white");
      if (skins[i] === currentSkin) {
        drawText("✓", card.x + 16, card.y + 16, 16, "#7dff7d");
      }
    }

    drawText(touchMode ? "גע בסליים כדי לבחור" : (inWeaponShop ? "Tab להחליף   •   " : "") + "← → לבחור   •   Enter לאשר   •   Esc לצאת", GAME_WIDTH / 2, 395, 14, "#f3e3c3");
  }

  function drawWeaponCards() {
    for (let i = 0; i < weapons.length; i++) {
      const weapon = weapons[i];
      const card = weaponCard(i);
      const selected = i === shopIndex;
      const owned = ownedWeapons.includes(weapon);

      ctx.fillStyle = selected ? "rgba(255, 215, 100, 0.25)" : "rgba(255, 255, 255, 0.06)";
      ctx.beginPath();
      ctx.roundRect(card.x, card.y, card.width, card.height, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? "#ffd56a" : "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.stroke();

      // The weapon, big (and swinging a little when selected)
      ctx.save();
      ctx.translate(card.x + card.width / 2 - 8, card.y + 120);
      ctx.rotate(selected ? Math.sin(frameCount * 0.08) * 0.15 : 0);
      drawWeapon(weapon.id, 2);
      ctx.restore();

      drawText(weapon.name, card.x + card.width / 2, card.y + 160, 20, "white");
      drawText("נזק: " + weapon.damage, card.x + card.width / 2, card.y + 185, 14, "#ffb0b0");

      if (weapon === currentWeapon) {
        drawText("✓ ביד", card.x + card.width / 2, card.y + 210, 16, "#7dff7d");
      } else if (owned) {
        drawText("שלך", card.x + card.width / 2, card.y + 210, 16, "#7dff7d");
      } else {
        drawCoin(card.x + card.width / 2 + 22, card.y + 210, 8);
        drawText(String(weapon.price), card.x + card.width / 2 - 4, card.y + 210, 17,
          coinCount >= weapon.price ? "#ffe08a" : "#ff7070");
      }
    }
  }

  // Click with the mouse: tabs, skin cards and weapon cards
  canvas.addEventListener("click", event => {
    if (gameState !== "shop") return;
    const box = canvas.getBoundingClientRect();
    const mouseX = (event.clientX - box.left) * GAME_WIDTH / box.width;
    const mouseY = (event.clientY - box.top) * GAME_HEIGHT / box.height;
    function inside(r) {
      return mouseX > r.x && mouseX < r.x + r.width && mouseY > r.y && mouseY < r.y + r.height;
    }

    if (inside(shopCloseButton)) {
      closeShop();
      return;
    }
    for (const tab of shopTabs()) {
      if (inside(tabButton(tab))) {
        switchShopTab(tab);
        return;
      }
    }
    if (shopTab === "skins") {
      for (let i = 0; i < skins.length; i++) {
        if (inside(shopCard(i))) {
          shopIndex = i;
          equipSkin(i);
          closeShop();
        }
      }
    } else {
      for (let i = 0; i < weapons.length; i++) {
        if (inside(weaponCard(i))) {
          shopIndex = i;
          buyOrEquipWeapon(i);
        }
      }
    }
  });

  // ===== Finish line =====
  function drawCheckeredFlag(poleX, top, flip) {
    const cols = 6;
    const rows = 4;
    const size = 7;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        // The flag waves more at the end that is far from the pole
        const wave = Math.sin(frameCount * 0.12 + c * 0.7) * 3 * (c / cols);
        const x = poleX + flip * (4 + c * size) - (flip < 0 ? size : 0);
        const y = top + r * size + wave;
        ctx.fillStyle = (c + r) % 2 === 0 ? "#111" : "#f5f5f5";
        ctx.fillRect(x, y, size + 0.5, size + 0.5);
      }
      // Folds in the cloth: some columns are darker
      const fold = Math.cos(frameCount * 0.12 + c * 0.7) * 0.15;
      if (fold > 0) {
        const x = poleX + flip * (4 + c * size) - (flip < 0 ? size : 0);
        const wave = Math.sin(frameCount * 0.12 + c * 0.7) * 3 * (c / cols);
        ctx.fillStyle = "rgba(0, 0, 0, " + fold + ")";
        ctx.fillRect(x, top + wave, size + 0.5, rows * size);
      }
    }
  }

  function drawFinishLine() {
    if (!isVisible(FINISH_X, 150)) return;
    const left = FINISH_X - 70;
    const right = FINISH_X + 70;
    const poleTop = GROUND_TOP - 200;

    // Checkered line on the ground
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "rgba(20, 20, 20, 0.85)" : "rgba(245, 245, 245, 0.85)";
        ctx.fillRect(FINISH_X - 8 + c * 8, GROUND_TOP + r * 8, 8, 8);
      }
    }

    // Metal poles with golden balls on top
    for (const px of [left, right]) {
      const metal = ctx.createLinearGradient(px - 4, 0, px + 4, 0);
      metal.addColorStop(0, "#e8ecef");
      metal.addColorStop(0.5, "#9aa3aa");
      metal.addColorStop(1, "#5b636a");
      ctx.fillStyle = metal;
      ctx.fillRect(px - 4, poleTop, 8, GROUND_TOP - poleTop);
      const ball = ctx.createRadialGradient(px - 2, poleTop - 8, 1, px, poleTop - 6, 7);
      ball.addColorStop(0, "#fff6c9");
      ball.addColorStop(1, "#b07d00");
      ctx.fillStyle = ball;
      ctx.beginPath();
      ctx.arc(px, poleTop - 6, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Checkered flags on top of the poles
    drawCheckeredFlag(left, poleTop + 2, -1);
    drawCheckeredFlag(right, poleTop + 2, 1);

    // Red banner that waves a little
    const bannerTop = poleTop + 40;
    const bannerHeight = 36;
    ctx.beginPath();
    ctx.moveTo(left + 4, bannerTop);
    for (let x = left + 4; x <= right - 4; x += 4) {
      ctx.lineTo(x, bannerTop + Math.sin(frameCount * 0.08 + x * 0.05) * 2.5);
    }
    for (let x = right - 4; x >= left + 4; x -= 4) {
      ctx.lineTo(x, bannerTop + bannerHeight + Math.sin(frameCount * 0.08 + x * 0.05) * 2.5);
    }
    ctx.closePath();
    const cloth = ctx.createLinearGradient(left, 0, right, 0);
    for (let i = 0; i <= 6; i++) {
      const shade = Math.sin(frameCount * 0.08 + i * 1.2) * 0.5 + 0.5;
      cloth.addColorStop(i / 6, "rgb(" + Math.floor(180 + 50 * shade) + ", " + Math.floor(25 + 25 * shade) + ", 30)");
    }
    ctx.fillStyle = cloth;
    ctx.fill();
    drawText("סיום", FINISH_X, bannerTop + bannerHeight / 2 + 1, 22, "white", "rgba(80, 0, 0, 0.8)");

    // Blinking light bulbs on the banner
    for (let i = 0; i <= 9; i++) {
      const x = left + 8 + i * ((right - left - 16) / 9);
      for (const y of [bannerTop - 3, bannerTop + bannerHeight + 3]) {
        const on = (i + Math.floor(frameCount / 15)) % 2 === 0;
        ctx.save();
        if (on) {
          ctx.shadowColor = "#ffe066";
          ctx.shadowBlur = 10;
        }
        ctx.fillStyle = on ? "#fff59d" : "#8d6e63";
        ctx.beginPath();
        ctx.arc(x, y + Math.sin(frameCount * 0.08 + x * 0.05) * 2.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // ===== The mysterious palace gate (Lesson 10, Noam's design) =====
  // A huge, dark, fancy gate at the end of level 1. Walk into it:
  // the doors open, the screen shakes, fog covers everything... and you are in level 2!
  const GATE_WIDTH = 150;
  const GATE_HEIGHT = 220;
  const DOOR_OPEN_TIME = 70;   // frames: doors open, shaking and fog grow
  const DOOR_TOTAL_TIME = 170; // frames: the whole trip through the gate
  let doorTimer = 0;           // counts frames while we go through the gate
  let levelTitleTimer = 0;     // shows the big "Level 2" title for a while

  // Happy sounds for the trip to level 2 (Noam's mom asked for it!)
  const MAGIC_NOTES = [523, 659, 784, 1047, 1319, 1568]; // each note is higher than the one before

  // While the gate opens: magic sparkles going up
  function playGateSound() {
    MAGIC_NOTES.forEach((note, i) => playTone(note, note * 1.01, 0.3, "triangle", 0.09, i * 0.16));
  }

  // Arriving at level 2: a winner's trumpet, "ta-ta-ta-TAAA!"
  function playLevelUpSound() {
    playTone(523, 523, 0.13, "square", 0.05, 0);
    playTone(523, 523, 0.13, "square", 0.05, 0.15);
    playTone(659, 659, 0.13, "square", 0.05, 0.3);
    for (const note of [523, 659, 784, 1047]) { // the big happy chord at the end
      playTone(note, note, 1.1, "triangle", 0.08, 0.47);
    }
  }

  function checkGate() {
    if (currentLevel === 1 && player.x + player.width / 2 >= DOOR_X) {
      gameState = "door";
      doorTimer = 0;
      keys.left = false; keys.right = false; keys.jump = false;
      player.vx = 0;
      playGateSound();
    }
  }

  // Runs every frame while we go through the gate
  function updateGate() {
    doorTimer++;
    if (doorTimer === DOOR_OPEN_TIME) goToLevel2(); // hidden by the fog!
    if (doorTimer >= DOOR_TOTAL_TIME) gameState = "play";
  }

  function goToLevel2() {
    currentLevel = 2;
    player.x = LEVEL2_START + 80;
    player.y = GROUND_TOP - player.height;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.knockback = 0;
    if (friend.state === "free") friend.x = player.x - 50; // our friend comes with us
    levelTitleTimer = 180;
    playLevelUpSound();
    updateCamera();
  }

  // How strong is the shaking and the fog right now? (0 = none, 1 = full)
  function gateShake() {
    if (gameState !== "door") return 0;
    if (doorTimer < DOOR_OPEN_TIME) return doorTimer / DOOR_OPEN_TIME;
    return Math.max(0, 1 - (doorTimer - DOOR_OPEN_TIME) / 40);
  }
  function gateFog() {
    if (gameState !== "door") return 0;
    if (doorTimer < DOOR_OPEN_TIME) return Math.min(1, doorTimer / (DOOR_OPEN_TIME - 10));
    return Math.max(0, 1 - (doorTimer - DOOR_OPEN_TIME - 20) / 80);
  }
  // How open are the gate doors? (0 = closed, 1 = open)
  function gateOpen() {
    if (gameState === "door" && currentLevel === 1) return Math.min(1, doorTimer / 50);
    return 0;
  }

  function drawGate() {
    if (!isVisible(DOOR_X, GATE_WIDTH)) return;
    const left = DOOR_X - GATE_WIDTH / 2;
    const right = DOOR_X + GATE_WIDTH / 2;
    const top = GROUND_TOP - GATE_HEIGHT;
    const archTop = top + 20;

    // Purple mist creeping out at the bottom
    for (let i = 0; i < 6; i++) {
      const mx = DOOR_X + Math.sin(frameCount * 0.01 + i * 1.3) * 90;
      const mist = ctx.createRadialGradient(mx, GROUND_TOP - 6, 2, mx, GROUND_TOP - 6, 60);
      mist.addColorStop(0, "rgba(150, 110, 200, 0.22)");
      mist.addColorStop(1, "rgba(150, 110, 200, 0)");
      ctx.fillStyle = mist;
      ctx.fillRect(mx - 60, GROUND_TOP - 66, 120, 80);
    }

    // Two dark stone pillars with gold tops
    for (const px of [left - 16, right + 16]) {
      const stone = ctx.createLinearGradient(px - 16, 0, px + 16, 0);
      stone.addColorStop(0, "#3a3446");
      stone.addColorStop(0.5, "#5a5168");
      stone.addColorStop(1, "#211d29");
      ctx.fillStyle = stone;
      ctx.fillRect(px - 16, top - 10, 32, GATE_HEIGHT + 10);
      ctx.fillStyle = "rgba(0, 0, 0, 0.25)"; // grooves
      for (let g = -8; g <= 8; g += 8) ctx.fillRect(px + g - 1, top + 10, 2, GATE_HEIGHT - 20);
      const goldTop = ctx.createLinearGradient(px - 20, 0, px + 20, 0);
      goldTop.addColorStop(0, "#fff0a0");
      goldTop.addColorStop(0.5, "#d4a017");
      goldTop.addColorStop(1, "#6b4a00");
      ctx.fillStyle = goldTop;
      ctx.fillRect(px - 20, top - 18, 40, 10);
      ctx.fillRect(px - 20, GROUND_TOP - 8, 40, 8);
      // A blue ghost-fire torch on each pillar
      const flicker = Math.sin(frameCount * 0.3 + px) * 3;
      ctx.save();
      ctx.shadowColor = "#6fd0ff";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "rgba(120, 210, 255, 0.9)";
      ctx.beginPath();
      ctx.moveTo(px - 6, top - 18);
      ctx.quadraticCurveTo(px - 4, top - 34 - flicker, px, top - 44 - flicker);
      ctx.quadraticCurveTo(px + 4, top - 34 - flicker, px + 6, top - 18);
      ctx.fill();
      ctx.restore();
    }

    // The arch frame (dark stone with a gold edge)
    ctx.fillStyle = "#2a2433";
    ctx.beginPath();
    ctx.moveTo(left - 4, GROUND_TOP);
    ctx.lineTo(left - 4, archTop + 30);
    ctx.quadraticCurveTo(DOOR_X, top - 40, right + 4, archTop + 30);
    ctx.lineTo(right + 4, GROUND_TOP);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#c9951a";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Behind the doors: a swirling purple darkness (you see it when they open)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(left + 6, GROUND_TOP);
    ctx.lineTo(left + 6, archTop + 34);
    ctx.quadraticCurveTo(DOOR_X, top - 24, right - 6, archTop + 34);
    ctx.lineTo(right - 6, GROUND_TOP);
    ctx.closePath();
    ctx.clip();
    const voidGlow = ctx.createRadialGradient(DOOR_X, GROUND_TOP - 90, 5, DOOR_X, GROUND_TOP - 90, 140);
    voidGlow.addColorStop(0, "#b07cff");
    voidGlow.addColorStop(0.4, "#40206e");
    voidGlow.addColorStop(1, "#07030f");
    ctx.fillStyle = voidGlow;
    ctx.fillRect(left, top - 40, GATE_WIDTH, GATE_HEIGHT + 40);

    // The two heavy doors (they swing open = get thinner)
    const open = gateOpen();
    const doorW = (GATE_WIDTH / 2 - 6) * (1 - open * 0.85);
    for (const side of [-1, 1]) {
      const hinge = side === -1 ? left + 6 : right - 6;
      const dx = side === -1 ? hinge : hinge - doorW;
      const wood = ctx.createLinearGradient(dx, 0, dx + doorW, 0);
      wood.addColorStop(0, side === -1 ? "#1c1424" : "#2e2340");
      wood.addColorStop(1, side === -1 ? "#2e2340" : "#1c1424");
      ctx.fillStyle = wood;
      ctx.fillRect(dx, top - 40, doorW, GATE_HEIGHT + 40);
      // Gold frames on the door (fancy palace style)
      ctx.strokeStyle = "rgba(212, 160, 23, 0.85)";
      ctx.lineWidth = 2;
      if (doorW > 20) {
        ctx.strokeRect(dx + 8, GROUND_TOP - 95, doorW - 16, 80);
        ctx.strokeRect(dx + 8, GROUND_TOP - 175, doorW - 16, 70);
      }
      // Glowing purple runes
      ctx.save();
      ctx.shadowColor = "#c08cff";
      ctx.shadowBlur = 8;
      ctx.strokeStyle = "rgba(200, 150, 255, " + (0.6 + Math.sin(frameCount * 0.05 + side) * 0.3) + ")";
      ctx.lineWidth = 1.5;
      const rx = dx + doorW / 2;
      if (doorW > 20) {
        ctx.beginPath();
        ctx.arc(rx, GROUND_TOP - 140, 9, 0, Math.PI * 2);
        ctx.moveTo(rx, GROUND_TOP - 154); ctx.lineTo(rx, GROUND_TOP - 126);
        ctx.moveTo(rx - 7, GROUND_TOP - 60); ctx.lineTo(rx, GROUND_TOP - 72); ctx.lineTo(rx + 7, GROUND_TOP - 60);
        ctx.stroke();
      }
      ctx.restore();
      // Gold ring handles
      if (open < 0.3) {
        ctx.strokeStyle = "#e6b422";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(side === -1 ? dx + doorW - 10 : dx + 10, GROUND_TOP - 100, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // A thin line of eerie light between the closed doors
    if (open === 0) {
      ctx.fillStyle = "rgba(190, 140, 255, " + (0.5 + Math.sin(frameCount * 0.08) * 0.3) + ")";
      ctx.fillRect(DOOR_X - 1, top, 2, GATE_HEIGHT);
    }
    ctx.restore();

    // A gold crown-shaped ornament on top of the arch
    ctx.fillStyle = "#d4a017";
    ctx.beginPath();
    ctx.moveTo(DOOR_X - 22, top - 18);
    ctx.lineTo(DOOR_X - 22, top - 34);
    ctx.lineTo(DOOR_X - 11, top - 26);
    ctx.lineTo(DOOR_X, top - 42);
    ctx.lineTo(DOOR_X + 11, top - 26);
    ctx.lineTo(DOOR_X + 22, top - 34);
    ctx.lineTo(DOOR_X + 22, top - 18);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.shadowColor = "#ff3355";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#ff3355";
    ctx.beginPath();
    ctx.arc(DOOR_X, top - 26, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Thick fog that covers the whole screen while we go through the gate
  function drawFog() {
    const fog = gateFog();
    if (fog <= 0) return;
    ctx.fillStyle = "rgba(70, 60, 90, " + (0.85 * fog) + ")";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    // Big soft clouds of fog drifting by
    for (let i = 0; i < 9; i++) {
      const fx = ((i * 140 + frameCount * (0.6 + (i % 3) * 0.3)) % (GAME_WIDTH + 300)) - 150;
      const fy = 60 + (i * 97) % 340;
      const puff = ctx.createRadialGradient(fx, fy, 10, fx, fy, 170);
      puff.addColorStop(0, "rgba(200, 195, 215, " + (0.55 * fog) + ")");
      puff.addColorStop(1, "rgba(200, 195, 215, 0)");
      ctx.fillStyle = puff;
      ctx.fillRect(fx - 170, fy - 170, 340, 340);
    }
  }

  // Level 2: the sun is low, big and orange (sunset!)
  function drawSunsetSun() {
    const x = 560, y = 300, r = 46;
    const glow = ctx.createRadialGradient(x, y, r, x, y, r * 5);
    glow.addColorStop(0, "rgba(255, 170, 80, 0.6)");
    glow.addColorStop(1, "rgba(255, 120, 60, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
    const body = ctx.createRadialGradient(x, y, 0, x, y, r);
    body.addColorStop(0, "#fff3c4");
    body.addColorStop(0.6, "#ffb347");
    body.addColorStop(1, "#ff7b39");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // ===== World 2: Lava Land (Noam's worlds) =====
  // A big volcano far away. It erupts: lava runs down and smoke goes up.
  function drawVolcano() {
    const x = 560, top = 150, baseY = GROUND_TOP, half = 230;
    // Red glow behind the volcano
    const glow = ctx.createRadialGradient(x, top, 10, x, top, 260);
    glow.addColorStop(0, "rgba(255, 120, 30, 0.55)");
    glow.addColorStop(1, "rgba(255, 60, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 260, top - 260, 520, 520);
    // Smoke going up from the top (big dark puffs that slowly rise)
    for (let i = 0; i < 6; i++) {
      const rise = (frameCount * 0.25 + i * 40) % 240;
      const r = 26 + rise * 0.22;
      ctx.fillStyle = "rgba(40, 25, 25, " + (0.55 * (1 - rise / 240)).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(x + Math.sin(i * 1.7 + frameCount * 0.01) * 20 - rise * 0.15, top - 10 - rise, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // The mountain itself (dark rock)
    const rock = ctx.createLinearGradient(0, top, 0, baseY);
    rock.addColorStop(0, "#3a1c16");
    rock.addColorStop(1, "#140808");
    ctx.fillStyle = rock;
    ctx.beginPath();
    ctx.moveTo(x - half, baseY);
    ctx.lineTo(x - 38, top);
    ctx.lineTo(x + 38, top);
    ctx.lineTo(x + half, baseY);
    ctx.closePath();
    ctx.fill();
    // Lava rivers running down the sides
    const flow = 0.6 + Math.sin(frameCount * 0.05) * 0.2;
    ctx.strokeStyle = "rgba(255, 110, 20, " + flow.toFixed(3) + ")";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + side * 20, top + 2);
      ctx.quadraticCurveTo(x + side * 50, top + 70, x + side * 75, top + 140);
      ctx.quadraticCurveTo(x + side * 95, top + 200, x + side * 140, baseY - 10);
      ctx.stroke();
    }
    // The crater: glowing hot
    const crater = ctx.createRadialGradient(x, top, 2, x, top, 40);
    crater.addColorStop(0, "#fff2a0");
    crater.addColorStop(0.4, "#ff9a1f");
    crater.addColorStop(1, "rgba(255, 60, 0, 0)");
    ctx.fillStyle = crater;
    ctx.beginPath();
    ctx.ellipse(x, top, 40, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hot embers (little sparks) float up all over the sky
  const embers = [];
  for (let i = 0; i < 40; i++) {
    embers.push({ x: Math.random() * GAME_WIDTH, y: Math.random() * GROUND_TOP,
                  speed: 0.3 + Math.random() * 0.8, size: 1 + Math.random() * 2,
                  wiggle: Math.random() * Math.PI * 2 });
  }
  function drawEmbers() {
    for (const e of embers) {
      e.y -= e.speed;
      e.wiggle += 0.03;
      if (e.y < -5) { e.y = GROUND_TOP + 5; e.x = Math.random() * GAME_WIDTH; }
      const x = e.x + Math.sin(e.wiggle) * 6;
      ctx.fillStyle = "rgba(255, " + Math.round(140 + e.size * 30) + ", 40, 0.85)";
      ctx.beginPath();
      ctx.arc(x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The ground of Lava Land: black rock with glowing cracks (instead of grass)
  const lavaCracks = [];
  for (let x = LEVEL2_START; x < WORLD_WIDTH; x += 35 + Math.random() * 60) {
    lavaCracks.push({ x: x, len: 14 + Math.random() * 30, tilt: (Math.random() - 0.5) * 0.8,
                      phase: Math.random() * Math.PI * 2 });
  }
  function drawLavaGround() {
    const rock = ctx.createLinearGradient(0, GROUND_TOP, 0, GAME_HEIGHT);
    rock.addColorStop(0, "#3b2622");
    rock.addColorStop(0.15, "#24160f");
    rock.addColorStop(1, "#0e0806");
    ctx.fillStyle = rock;
    ctx.fillRect(cameraX, GROUND_TOP, GAME_WIDTH, GROUND_HEIGHT);
    // Hot orange edge on top, like the rock is warm
    ctx.fillStyle = "rgba(255, 110, 30, 0.35)";
    ctx.fillRect(cameraX, GROUND_TOP, GAME_WIDTH, 2);
    // Glowing lava cracks
    ctx.lineCap = "round";
    for (const c of lavaCracks) {
      if (!isVisible(c.x, 40)) continue;
      const glow = 0.55 + Math.sin(frameCount * 0.06 + c.phase) * 0.3;
      ctx.strokeStyle = "rgba(255, 120, 20, " + glow.toFixed(3) + ")";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(c.x, GROUND_TOP + 4);
      ctx.lineTo(c.x + c.len * c.tilt, GROUND_TOP + 4 + c.len * 0.5);
      ctx.lineTo(c.x + c.len * (c.tilt + 0.4), GROUND_TOP + 4 + c.len);
      ctx.stroke();
    }
  }

  // The big "Level 2" title when we arrive
  function drawLevelTitle() {
    if (levelTitleTimer <= 0 || gameState !== "play") return;
    levelTitleTimer--;
    ctx.globalAlpha = Math.min(1, levelTitleTimer / 40);
    drawText("World 2", GAME_WIDTH / 2, 170, 54, "#ffb347", "rgba(60, 10, 0, 0.85)");
    drawText("!עולם 2: ארץ הלבה 🌋", GAME_WIDTH / 2, 220, 24, "white", "rgba(60, 10, 0, 0.85)");
    ctx.globalAlpha = 1;
  }

  // ===== The fire dragon boss (Lesson 10 part B, Noam's design) =====
  // It flies and spits fireballs, then lands and breathes fire.
  // After the fire it rests (tired!): that's the time to hit it with a weapon.
  // 3 hits and it's beaten. Until then, a wall of fire blocks the way to the finish.
  const ARENA_LEFT = 9000;               // the dragon wakes up when we get here
  const FIRE_WALL_X = 9620;              // can't pass this while the dragon lives
  const DRAGON_MAX_HITS = 3;
  const DRAGON_HOME_X = 9450;
  const DRAGON_FLY_Y = GROUND_TOP - 170; // where its feet are while flying
  const FLAME_LENGTH = 170;              // how far the fire breath reaches
  const DRAGON_TIMES = { up: 50, fly: 300, down: 50, breathe: 100, rest: 150 };
  const dragon = {};
  const dragonFireballs = [];

  function resetDragon() {
    Object.assign(dragon, {
      x: DRAGON_HOME_X, y: GROUND_TOP, facing: -1, flyDir: -1,
      hits: DRAGON_MAX_HITS, alive: true,
      phase: "sleep", timer: 0, hurtTimer: 0, deathTimer: 0
    });
    dragonFireballs.length = 0;
  }
  resetDragon();

  function startDragonPhase(phase) {
    dragon.phase = phase;
    dragon.timer = 0;
  }

  function dragonOnGround() {
    return dragon.y >= GROUND_TOP - 1;
  }

  // Is the slime touching a box? (left, top, right, bottom)
  function playerTouchesBox(left, top, right, bottom) {
    return player.x + player.width - 4 > left && player.x + 4 < right &&
           player.y + player.height > top && player.y < bottom;
  }

  // Where the fire breath is right now (null = no fire)
  function flameBox() {
    if (!dragon.alive || dragon.phase !== "breathe" || dragon.timer < 15) return null;
    const start = dragon.x + dragon.facing * 60;
    const end = start + dragon.facing * FLAME_LENGTH;
    return { left: Math.min(start, end), right: Math.max(start, end), top: GROUND_TOP - 55, bottom: GROUND_TOP };
  }

  function spitFireball() {
    const x = dragon.x + dragon.facing * 55;
    const y = dragon.y - 62;
    const dx = (player.x + player.width / 2) - x;
    const dy = (player.y + player.height / 2) - y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    dragonFireballs.push({ x: x, y: y, vx: dx / distance * 3.6, vy: dy / distance * 3.6 });
    playTone(500, 150, 0.25, "sawtooth", 0.05); // fwoosh
  }

  function playDragonRoar() {
    playTone(180, 55, 0.8, "sawtooth", 0.09);
    playTone(120, 45, 0.9, "square", 0.05, 0.05);
  }

  function updateDragon() {
    if (currentLevel !== 2) return;
    if (dragon.hurtTimer > 0) dragon.hurtTimer--;
    updateDragonFireballs();

    if (!dragon.alive) {
      dragon.deathTimer++;
      dragon.y = Math.min(GROUND_TOP, dragon.y + 4); // falls down to the ground
      return;
    }

    // The wall of fire: no passing while the dragon lives!
    if (player.x + player.width > FIRE_WALL_X) {
      player.x = FIRE_WALL_X - player.width;
      player.vx = 0;
      if (messageTimer === 0) showMessage("!נצח את הדרקון כדי לעבור");
    }

    const centerX = player.x + player.width / 2;
    dragon.timer++;
    const t = dragon.timer;
    if (dragon.phase === "sleep") {
      if (centerX > ARENA_LEFT) {
        startDragonPhase("up");
        playDragonRoar();
        showMessage("!דרקון האש התעורר");
      }
    } else if (dragon.phase === "up") {
      dragon.y = GROUND_TOP + (DRAGON_FLY_Y - GROUND_TOP) * (t / DRAGON_TIMES.up);
      if (t >= DRAGON_TIMES.up) startDragonPhase("fly");
    } else if (dragon.phase === "fly") {
      dragon.x += dragon.flyDir * 2;
      if (dragon.x < ARENA_LEFT + 100) dragon.flyDir = 1;
      if (dragon.x > FIRE_WALL_X - 90) dragon.flyDir = -1;
      dragon.facing = dragon.flyDir;
      dragon.y = DRAGON_FLY_Y + Math.sin(t * 0.08) * 12;
      if (t % 75 === 40) spitFireball();
      if (t >= DRAGON_TIMES.fly) startDragonPhase("down");
    } else if (dragon.phase === "down") {
      dragon.y = Math.min(GROUND_TOP, dragon.y + (GROUND_TOP - DRAGON_FLY_Y) / DRAGON_TIMES.down);
      if (t >= DRAGON_TIMES.down) {
        dragon.y = GROUND_TOP;
        dragon.facing = centerX < dragon.x ? -1 : 1; // turn to look at the slime
        startDragonPhase("breathe");
        playTone(260, 70, 1.4, "sawtooth", 0.06); // roaring fire
      }
    } else if (dragon.phase === "breathe") {
      if (t >= DRAGON_TIMES.breathe) startDragonPhase("rest");
    } else if (dragon.phase === "rest") {
      if (t >= DRAGON_TIMES.rest) startDragonPhase("up");
    }

    // Does the dragon hurt the slime? (its body, or the fire breath)
    if (player.hurtTimer === 0) {
      const flame = flameBox();
      const touchesBody = playerTouchesBox(dragon.x - 55, dragon.y - 90, dragon.x + 55, dragon.y - 5);
      const touchesFire = flame && playerTouchesBox(flame.left, flame.top, flame.right, flame.bottom);
      if (touchesBody || touchesFire) hurtPlayer(dragon.x);
    }
  }

  function updateDragonFireballs() {
    for (let i = dragonFireballs.length - 1; i >= 0; i--) {
      const fb = dragonFireballs[i];
      fb.x += fb.vx;
      fb.y += fb.vy;
      const hitsSlime = player.hurtTimer === 0 &&
        Math.abs(fb.x - (player.x + player.width / 2)) < 20 &&
        Math.abs(fb.y - (player.y + player.height / 2)) < 20;
      if (hitsSlime) hurtPlayer(fb.x);
      if (hitsSlime || fb.y >= GROUND_TOP) {
        for (let j = 0; j < 8; j++) { // splash of sparks
          lavaSparks.push({
            x: fb.x, y: Math.min(fb.y, GROUND_TOP),
            vx: randomBetween(-2.5, 2.5), vy: -randomBetween(1, 4),
            life: randomBetween(10, 20), maxLife: 20
          });
        }
        dragonFireballs.splice(i, 1);
      }
    }
  }

  // Can our weapon reach the dragon? Only when it's on the ground!
  function dragonInReach() {
    const centerX = player.x + player.width / 2;
    return currentLevel === 2 && dragon.alive && dragonOnGround() &&
      Math.abs(centerX - dragon.x) < 100 &&
      player.y + player.height > GROUND_TOP - 110;
  }

  // Any weapon = 1 hit. 3 hits and the dragon is beaten!
  function damageDragon() {
    if (!dragon.alive || dragon.hurtTimer > 0) return;
    dragon.hits--;
    dragon.hurtTimer = 40;
    for (let i = 0; i < 14; i++) {
      lavaSparks.push({
        x: dragon.x, y: dragon.y - 50,
        vx: randomBetween(-4, 4), vy: -randomBetween(1, 5),
        life: randomBetween(12, 24), maxLife: 24
      });
    }
    playTone(700, 300, 0.15, "square", 0.06); // ouch!
    if (dragon.hits <= 0) {
      dragon.hits = 0;
      dragon.alive = false;
      dragonFireballs.length = 0;
      playDragonRoar();
      showMessage("!ניצחת את דרקון האש");
      addScore(POINTS.boss, dragon.x, dragon.y - 120);
    } else {
      startDragonPhase("up"); // angry: it flies away again
      playDragonRoar();
    }
  }

  // ===== A free sword in a stone (so nobody gets stuck at the dragon without a weapon) =====
  const SWORD_STONE_X = 8500;
  function updateSwordStone() {
    if (currentLevel !== 2 || currentWeapon) return;
    if (Math.abs(player.x + player.width / 2 - SWORD_STONE_X) < 25) {
      if (!ownedWeapons.includes(weapons[0])) ownedWeapons.push(weapons[0]);
      currentWeapon = weapons[0];
      showMessage("!מצאת חרב בסלע");
      playTone(600, 1200, 0.2, "triangle", 0.06);
    }
  }

  function drawSwordStone() {
    if (!isVisible(SWORD_STONE_X, 60)) return;
    const x = SWORD_STONE_X;
    // The rock
    const rock = ctx.createLinearGradient(0, GROUND_TOP - 26, 0, GROUND_TOP);
    rock.addColorStop(0, "#c98a62");
    rock.addColorStop(1, "#7a4434");
    ctx.fillStyle = rock;
    ctx.beginPath();
    ctx.moveTo(x - 26, GROUND_TOP);
    ctx.quadraticCurveTo(x - 24, GROUND_TOP - 22, x - 6, GROUND_TOP - 26);
    ctx.quadraticCurveTo(x + 20, GROUND_TOP - 26, x + 26, GROUND_TOP);
    ctx.fill();
    if (currentWeapon) return; // we have a weapon: the sword stays hidden
    // The sword stuck in it, with a glow
    const glow = 0.35 + Math.sin(frameCount * 0.08) * 0.15;
    ctx.fillStyle = "rgba(255, 230, 140, " + glow + ")";
    ctx.beginPath();
    ctx.arc(x, GROUND_TOP - 48, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#dfe6ec";
    ctx.fillRect(x - 3, GROUND_TOP - 62, 6, 40);   // blade
    ctx.fillStyle = "#e6b422";
    ctx.fillRect(x - 12, GROUND_TOP - 66, 24, 5);  // guard
    ctx.fillStyle = "#6b4423";
    ctx.fillRect(x - 2.5, GROUND_TOP - 80, 5, 14); // handle
    ctx.fillStyle = "#e6b422";
    ctx.beginPath();
    ctx.arc(x, GROUND_TOP - 81, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // ===== Drawing the dragon =====
  function drawFireWall() {
    if (!dragon.alive || !isVisible(FIRE_WALL_X, 80)) return;
    for (let i = 0; i < 14; i++) {
      const flicker = Math.sin(frameCount * 0.3 + i * 1.7) * 6;
      const y = GROUND_TOP - i * 11;
      const size = 22 - i * 0.8 + flicker * 0.4;
      const flame = ctx.createRadialGradient(FIRE_WALL_X + 10, y, 1, FIRE_WALL_X + 10, y, size);
      flame.addColorStop(0, "rgba(255, 250, 200, 0.95)");
      flame.addColorStop(0.4, "rgba(255, 170, 40, 0.85)");
      flame.addColorStop(1, "rgba(220, 40, 0, 0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.arc(FIRE_WALL_X + 10 + flicker * 0.5, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDragonFireballs() {
    for (const fb of dragonFireballs) {
      const glow = ctx.createRadialGradient(fb.x, fb.y, 1, fb.x, fb.y, 16);
      glow.addColorStop(0, "#fff6c0");
      glow.addColorStop(0.4, "#ffae2a");
      glow.addColorStop(1, "rgba(230, 50, 0, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFlames() {
    const flame = flameBox();
    if (!flame) return;
    const mouthX = dragon.x + dragon.facing * 60;
    for (let i = 0; i < 26; i++) {
      const along = ((i * 37 + frameCount * 5) % FLAME_LENGTH);
      const x = mouthX + dragon.facing * along;
      const y = GROUND_TOP - 40 + along * 0.12 + Math.sin(frameCount * 0.5 + i) * 6;
      const size = 8 + along * 0.12;
      const fire = ctx.createRadialGradient(x, y, 1, x, y, size);
      fire.addColorStop(0, "rgba(255, 250, 210, 0.95)");
      fire.addColorStop(0.45, "rgba(255, 150, 30, 0.8)");
      fire.addColorStop(1, "rgba(200, 30, 0, 0)");
      ctx.fillStyle = fire;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDragon() {
    if (currentLevel !== 2 || !isVisible(dragon.x, 200)) return;
    if (!dragon.alive && dragon.deathTimer > 150) return; // gone in a puff of smoke

    ctx.save();
    if (!dragon.alive) ctx.globalAlpha = Math.max(0, 1 - dragon.deathTimer / 150);
    else if (dragon.hurtTimer > 0 && Math.floor(dragon.hurtTimer / 4) % 2 === 0) ctx.globalAlpha = 0.45;

    // Shadow on the ground
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.beginPath();
    ctx.ellipse(dragon.x, GROUND_TOP + 2, 70 - (GROUND_TOP - dragon.y) * 0.15, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(dragon.x, dragon.y);
    if (!dragon.alive) ctx.rotate(-dragon.facing * Math.min(1.3, dragon.deathTimer * 0.03)); // falls over
    ctx.scale(dragon.facing, 1); // drawn looking right; flip to look left

    const flying = !dragonOnGround();
    const flap = flying ? Math.sin(frameCount * 0.22) : 0.15;
    const tired = dragon.phase === "rest";
    const breath = tired ? Math.sin(frameCount * 0.15) * 3 : 0;

    const scales = ctx.createLinearGradient(0, -110, 0, 0);
    scales.addColorStop(0, "#d63a1f");
    scales.addColorStop(1, "#6e1010");

    // Back wing (darker, behind the body)
    drawDragonWing(-10, -72, flap, "rgba(110, 20, 20, 0.9)");

    // Tail with spikes
    ctx.fillStyle = scales;
    ctx.beginPath();
    ctx.moveTo(-40, -60);
    ctx.quadraticCurveTo(-110, -55, -125, -20);
    ctx.quadraticCurveTo(-118, -38, -40, -38);
    ctx.fill();
    ctx.fillStyle = "#ffb347";
    ctx.beginPath(); // arrow tip of the tail
    ctx.moveTo(-125, -20);
    ctx.lineTo(-138, -30);
    ctx.lineTo(-128, -8);
    ctx.fill();

    // Legs
    ctx.fillStyle = "#7a1414";
    for (const legX of [-25, 22]) {
      ctx.beginPath();
      ctx.roundRect(legX - 9, -34, 18, flying ? 26 : 34, 6);
      ctx.fill();
      if (!flying) { // claws
        ctx.fillStyle = "#f3e2c0";
        for (let c = -1; c <= 1; c++) {
          ctx.beginPath();
          ctx.moveTo(legX + 6 + c * 5, 0);
          ctx.lineTo(legX + 12 + c * 5, -2);
          ctx.lineTo(legX + 6 + c * 5, -5);
          ctx.fill();
        }
        ctx.fillStyle = "#7a1414";
      }
    }

    // Body
    ctx.fillStyle = scales;
    ctx.beginPath();
    ctx.ellipse(0, -58 + breath * 0.3, 58, 32 + breath, 0, 0, Math.PI * 2);
    ctx.fill();
    // Golden belly with stripes
    ctx.fillStyle = "#f2b45a";
    ctx.beginPath();
    ctx.ellipse(10, -46, 40, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(150, 80, 20, 0.5)";
    ctx.lineWidth = 2;
    for (let s = -20; s <= 40; s += 12) {
      ctx.beginPath();
      ctx.moveTo(s, -60);
      ctx.quadraticCurveTo(s + 4, -46, s, -30);
      ctx.stroke();
    }
    // Spikes on the back
    ctx.fillStyle = "#ffb347";
    for (let s = -40; s <= 20; s += 15) {
      ctx.beginPath();
      ctx.moveTo(s - 6, -84 + Math.abs(s) * 0.15);
      ctx.lineTo(s, -100 + Math.abs(s) * 0.15);
      ctx.lineTo(s + 6, -84 + Math.abs(s) * 0.15);
      ctx.fill();
    }

    // Neck and head
    const headDrop = tired ? 18 : 0;
    ctx.fillStyle = scales;
    ctx.beginPath();
    ctx.moveTo(25, -80);
    ctx.quadraticCurveTo(60, -100 + headDrop, 62, -84 + headDrop);
    ctx.lineTo(48, -55);
    ctx.fill();
    ctx.save();
    ctx.translate(68, -90 + headDrop);
    // Head
    ctx.fillStyle = "#c22e18";
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 17, 0.1, 0, Math.PI * 2);
    ctx.fill();
    // Snout and open jaw (wide open while breathing fire)
    const jaw = dragon.phase === "breathe" ? 10 : (tired ? 5 : 2);
    ctx.beginPath();
    ctx.ellipse(22, 4, 18, 10, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#5a0a0a";
    ctx.beginPath();
    ctx.moveTo(8, 10);
    ctx.lineTo(40, 8);
    ctx.lineTo(36, 10 + jaw);
    ctx.lineTo(10, 12 + jaw * 0.6);
    ctx.fill();
    ctx.fillStyle = "white"; // teeth
    for (let tx = 14; tx < 38; tx += 6) {
      ctx.beginPath();
      ctx.moveTo(tx, 9);
      ctx.lineTo(tx + 2, 13);
      ctx.lineTo(tx + 4, 9);
      ctx.fill();
    }
    // Horns
    ctx.fillStyle = "#f3e2c0";
    for (const hx of [-14, -2]) {
      ctx.beginPath();
      ctx.moveTo(hx, -12);
      ctx.quadraticCurveTo(hx - 14, -30, hx - 22, -34);
      ctx.quadraticCurveTo(hx - 10, -22, hx + 6, -14);
      ctx.fill();
    }
    // Glowing eye (closed while sleeping)
    if (dragon.phase === "sleep") {
      ctx.strokeStyle = "#3a0505";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(4, -4, 5, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(255, 220, 0, 0.35)";
      ctx.beginPath();
      ctx.arc(4, -5, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd400";
      ctx.beginPath();
      ctx.ellipse(4, -5, 6, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "black";
      ctx.beginPath();
      ctx.ellipse(6, -5, 1.6, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Smoke from the nose
    if (dragon.phase === "sleep" || tired) {
      ctx.fillStyle = "rgba(90, 80, 80, 0.4)";
      for (let p = 0; p < 3; p++) {
        const rise = (frameCount * 0.6 + p * 15) % 45;
        ctx.beginPath();
        ctx.arc(40 + rise * 0.3, -2 - rise, 3 + rise * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Front wing (on top of the body)
    drawDragonWing(5, -75, flap, "rgba(190, 45, 30, 0.92)");
    ctx.restore();

    // Sleeping: "Z z z"
    if (dragon.alive && dragon.phase === "sleep") {
      for (let z = 0; z < 3; z++) {
        const rise = (frameCount * 0.5 + z * 25) % 75;
        ctx.globalAlpha = 1 - rise / 75;
        drawText("Z", dragon.x + dragon.facing * 70 + rise * 0.4, dragon.y - 120 - rise, 14 + z * 4, "white", "rgba(0, 0, 0, 0.5)");
      }
      ctx.globalAlpha = 1;
    }
    // Resting = the moment to attack!
    if (dragon.alive && dragon.phase === "rest") {
      const hint = currentWeapon ? "!תקוף עכשיו" : "!צריך נשק";
      drawText(hint, dragon.x, dragon.y - 140 + Math.sin(frameCount * 0.15) * 3, 18, "#ffe08a", "rgba(0, 0, 0, 0.7)");
    }
    drawFlames();
  }

  // A bat-like dragon wing: bones and skin. flap goes from -1 (down) to 1 (up)
  function drawDragonWing(x, y, flap, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.4 - flap * 0.7);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-20, -95);
    ctx.quadraticCurveTo(-35, -60, -60, -70);
    ctx.quadraticCurveTo(-60, -35, -85, -38);
    ctx.quadraticCurveTo(-60, -10, -40, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#4a0808";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-20, -95);
    ctx.moveTo(-8, -40); ctx.lineTo(-60, -70);
    ctx.moveTo(-8, -40); ctx.lineTo(-85, -38);
    ctx.stroke();
    ctx.restore();
  }

  // The boss's health bar at the top of the screen
  function drawBossBar() {
    if (currentLevel !== 2 || gameState !== "play" || !dragon.alive) return;
    if (player.x + player.width / 2 < ARENA_LEFT - 350) return;
    const x = GAME_WIDTH / 2 - 120;
    const y = GAME_HEIGHT - 54; // at the bottom, so it doesn't hide the messages
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.beginPath();
    ctx.roundRect(x, y, 240, 44, 10);
    ctx.fill();
    drawText("🐉 דרקון האש", GAME_WIDTH / 2, y + 13, 14, "#ffcf8a");
    for (let i = 0; i < DRAGON_MAX_HITS; i++) {
      const full = i < dragon.hits;
      const bar = ctx.createLinearGradient(0, y + 25, 0, y + 37);
      bar.addColorStop(0, full ? "#ff7a3a" : "#444");
      bar.addColorStop(1, full ? "#b81d0a" : "#222");
      ctx.fillStyle = bar;
      ctx.beginPath();
      ctx.roundRect(x + 14 + i * 72, y + 25, 66, 12, 4);
      ctx.fill();
    }
  }

  function checkFinish() {
    if (currentLevel === 2 && player.x + player.width / 2 >= FINISH_X) {
      gameState = "won";
      finishTime = timerFrames / 60;
      endingTimer = 0;
      journey.push({ x: player.x + player.width / 2, y: player.y + player.height });
      keys.left = false;
      keys.right = false;
      keys.jump = false;
      spawnConfetti();
      pickTitle(); // a new brave title for this win
      playVictorySound();
    }
  }

  // ===== Winning: confetti and fireworks =====
  const confetti = [];
  const fireworkSparks = [];
  const PARTY_COLORS = ["#ff5c8a", "#ffe14d", "#5cd6ff", "#7dff7d", "#b57bff", "#ff9d3a"];

  function spawnConfetti() {
    for (let i = 0; i < 160; i++) {
      confetti.push({
        x: randomBetween(0, GAME_WIDTH),
        y: randomBetween(-250, 0),
        vx: randomBetween(-1, 1),
        vy: randomBetween(1.5, 3.5),
        angle: randomBetween(0, Math.PI * 2),
        spin: randomBetween(-0.2, 0.2),
        width: randomBetween(6, 10),
        height: randomBetween(3, 5),
        color: randomItem(PARTY_COLORS)
      });
    }
  }

  function spawnFirework(x = randomBetween(120, GAME_WIDTH - 120), y = randomBetween(60, 200)) {
    const color = randomItem(PARTY_COLORS);
    for (let i = 0; i < 60; i++) {
      const angle = (i / 60) * Math.PI * 2;
      const speed = randomBetween(1, 4);
      fireworkSparks.push({
        x: x, y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: randomBetween(45, 70),
        maxLife: 70,
        color: color
      });
    }
  }

  function updateCelebration() {
    for (const piece of confetti) {
      piece.x += piece.vx + Math.sin(piece.y * 0.05) * 0.6; // swaying in the air
      piece.y += piece.vy;
      piece.angle += piece.spin;
    }
    for (let i = confetti.length - 1; i >= 0; i--) {
      if (confetti[i].y > GAME_HEIGHT + 20) confetti.splice(i, 1);
    }

    endingTimer++;
    const part = endingPart(endingTimer);
    if (part === "party" && endingTimer % 30 === 0) spawnFirework();
    if (part === "summary" && endingTimer % 50 === 0) spawnFirework(randomBetween(60, 160), randomBetween(80, 300));

    // When a star pops in: a burst of sparks!
    const starTime = endingTimer - PARTY_TIME - MAP_TIME - starsStartTime();
    for (let i = 0; i < countStars(hitsTaken); i++) {
      if (starTime === i * 15) spawnFirework(320 + i * 80, 345);
    }
    for (const spark of fireworkSparks) {
      spark.x += spark.vx;
      spark.y += spark.vy;
      spark.vx *= 0.97;
      spark.vy = spark.vy * 0.97 + 0.04; // slow down and fall a little
      spark.life--;
    }
    for (let i = fireworkSparks.length - 1; i >= 0; i--) {
      if (fireworkSparks[i].life <= 0) fireworkSparks.splice(i, 1);
    }
  }

  function drawCelebration() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter"; // fireworks glow
    for (const spark of fireworkSparks) {
      ctx.globalAlpha = Math.max(0, spark.life / spark.maxLife);
      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    for (const piece of confetti) {
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.angle);
      ctx.scale(1, Math.cos(piece.angle * 2)); // flipping in the air
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.width / 2, -piece.height / 2, piece.width, piece.height);
      ctx.restore();
    }
  }

  // ===== The ending scene =====
  // Part 1: party with our friend.  Part 2: a map of our whole journey.
  // Part 3: the game summary with stars.
  const PARTY_TIME = 180;   // frames for part 1 (3 seconds)
  const MAP_TIME = 300;     // frames for part 2 (5 seconds)
  const MAP_DRAW_TIME = 220; // how long the journey line takes to draw

  function endingPart(time) {
    if (time < PARTY_TIME) return "party";
    if (time < PARTY_TIME + MAP_TIME) return "map";
    return "summary";
  }

  // 3 stars = almost never hit. 2 stars = sometimes hit. 1 star = you made it!
  function countStars(hits) {
    if (hits <= 3) return 3;
    if (hits <= 9) return 2;
    return 1;
  }

  // More brave titles (Noam's idea): every win picks one title from the list of its stars
  const RANK_TITLES = {
    3: ["!אלוף הסליימים", "!אגדת הסליימים", "!בלתי ניתן לעצירה", "!מלך הקפיצות"],
    2: ["!גיבור אמיץ", "!לוחם ללא חת", "!אביר הג'לי", "!שומר הממלכה"],
    1: ["!הצלחת, כל הכבוד", "!לא ויתרת", "!שורד אמיתי", "!הרפתקן אמיץ"]
  };
  let titlePick = 0; // which title from the list (picked once, when you win)

  function pickTitle() {
    titlePick = Math.floor(Math.random() * 4);
  }

  function rankTitle(stars) {
    const titles = RANK_TITLES[stars] || RANK_TITLES[1];
    return titles[titlePick % titles.length];
  }

  // How far we walked, in "meters" (40 pixels = 1 meter)
  function journeyMeters() {
    let distance = 0;
    for (let i = 1; i < journey.length; i++) {
      const step = Math.abs(journey[i].x - journey[i - 1].x);
      if (step < 200) distance += step; // big jumps = going back to a checkpoint, not walking
    }
    return Math.round(distance / 40);
  }

  function coinsCollected() {
    return coins.filter(c => c.collected).length;
  }

  function drawStar(x, y, size, full) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 === 0 ? size : size * 0.45;
      ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
    }
    ctx.closePath();
    if (full) {
      const gold = ctx.createRadialGradient(x - size * 0.3, y - size * 0.3, 1, x, y, size);
      gold.addColorStop(0, "#fff6c9");
      gold.addColorStop(0.5, "#ffd23f");
      gold.addColorStop(1, "#c98f00");
      ctx.fillStyle = gold;
    } else {
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
    }
    ctx.fill();
    ctx.strokeStyle = full ? "#7a5200" : "rgba(255, 255, 255, 0.3)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // A dark background panel for the ending
  function drawEndingPanel(fadeIn) {
    ctx.globalAlpha = Math.min(1, fadeIn / 20);
    const bg = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    bg.addColorStop(0, "#1b1440");
    bg.addColorStop(1, "#3a1d4f");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    ctx.globalAlpha = 1;
  }

  // --- Part 1: party! ---
  function drawEndingParty(t) {
    ctx.fillStyle = "rgba(20, 10, 40, " + Math.min(0.55, t / 40) + ")";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Title pops in
    const pop = Math.min(1, t / 20) * (1 + Math.sin(t * 0.12) * 0.04);
    ctx.save();
    ctx.translate(GAME_WIDTH / 2, 95);
    ctx.scale(pop, pop);
    if (!dragon.alive) {
      drawText("VICTORY!", 0, -10, 58, "#ffd56a", "#5a3a00");
    } else {
      drawText(friend.state === "free" ? "!הצלת את החבר" : "!הגעת לסיום", 0, 0, 50, "#ffd56a", "#5a3a00");
    }
    ctx.restore();
    if (!dragon.alive) {
      drawText(friend.state === "free" ? "!ניצחת את דרקון האש והצלת את החבר" : "!ניצחת את דרקון האש",
        GAME_WIDTH / 2, 145, 24, "white", "rgba(0, 0, 0, 0.6)");
    }

    // The two friends jump together
    const heroJump = Math.abs(Math.sin(t * 0.12)) * 45;
    const friendJump = Math.abs(Math.sin(t * 0.12 + 1.2)) * 45;
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    for (const x of [330, 470]) {
      ctx.beginPath();
      ctx.ellipse(x, 335, 50, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSlime(330, 330 - heroJump, 2.6, 2.6, currentSkin, 2, false, "happy");
    drawSlime(470, 330 - friendJump, 2.6, 2.6, friendSkin(), -2, false, "happy");

    // Little hearts float up between them
    for (let i = 0; i < 5; i++) {
      const rise = (t * 1.2 + i * 40) % 200;
      ctx.globalAlpha = 1 - rise / 200;
      drawHeart(400 + Math.sin(t * 0.05 + i * 2) * 25, 300 - rise, 7, true);
    }
    ctx.globalAlpha = 1;

    drawText("!ביחד לנצח", GAME_WIDTH / 2, 395, 26, "white", "rgba(0, 0, 0, 0.6)");
  }

  // --- Part 2: the map of our journey ---
  function drawEndingMap(t) {
    drawEndingPanel(t);
    drawText("!המסע שלך", GAME_WIDTH / 2, 45, 32, "#ffd56a", "#3b2414");

    const left = 70;
    const right = 730;
    const groundY = 300;
    const scale = (right - left) / WORLD_WIDTH;
    const mapX = x => left + x * scale;

    // Sky box
    ctx.fillStyle = "rgba(90, 160, 230, 0.25)";
    ctx.beginPath();
    ctx.roundRect(left - 20, 80, right - left + 40, 265, 14);
    ctx.fill();

    // The cave (a rock hill)
    ctx.fillStyle = "#7a6a5c";
    ctx.beginPath();
    ctx.moveTo(mapX(CAVE_START - 170), groundY);
    ctx.quadraticCurveTo(mapX((CAVE_START + CAVE_END) / 2), groundY - 140, mapX(CAVE_END + 170), groundY);
    ctx.fill();
    ctx.fillStyle = "#2a211c";
    ctx.fillRect(mapX(CAVE_START), groundY - 30, mapX(CAVE_END) - mapX(CAVE_START), 30);

    // Ground (with gaps for the pits)
    let from = 0;
    for (const pit of [...pits, { x1: WORLD_WIDTH, x2: WORLD_WIDTH }]) {
      ctx.fillStyle = "#3a8a26";
      ctx.fillRect(mapX(from), groundY, mapX(pit.x1) - mapX(from), 6);
      ctx.fillStyle = "#5a3d22";
      ctx.fillRect(mapX(from), groundY + 6, mapX(pit.x1) - mapX(from), 20);
      from = pit.x2;
    }

    // Little fireballs and the prison
    for (const fireball of fireballs) {
      ctx.fillStyle = "#ff8a00";
      ctx.beginPath();
      ctx.arc(mapX(fireball.minX || fireball.x), groundY - 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#8d8d92";
    ctx.fillRect(mapX(JAIL_X), groundY - 26, mapX(JAIL_X + JAIL_WIDTH) - mapX(JAIL_X), 26);

    // Labels with pictures
    const labels = [
      [SHOP_X + 75, "🛒"], [(CAVE_START + CAVE_END) / 2, "🌋"], [WEAPON_SHOP_X + 75, "⚔️"],
      [knights[0].minX + 100, "💂"], [JAIL_X + JAIL_WIDTH / 2, "🏰"], [FINISH_X, "🏁"]
    ];
    for (const [x, icon] of labels) {
      drawText(icon, mapX(x), groundY - (icon === "🌋" ? 90 : 45), 22, "white");
    }

    // The line of our journey: it draws itself bit by bit!
    const shown = Math.floor(Math.min(1, t / MAP_DRAW_TIME) * journey.length);
    const pointX = p => mapX(p.x);
    const pointY = p => groundY - 2 - (GROUND_TOP - p.y) * 0.35;
    ctx.save();
    ctx.strokeStyle = currentSkin.mid;
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.shadowColor = currentSkin.light;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let i = 0; i < shown; i++) {
      const p = journey[i];
      const jumpedBack = i > 0 && Math.abs(p.x - journey[i - 1].x) > 200; // went back to a checkpoint
      if (i === 0 || jumpedBack) ctx.moveTo(pointX(p), pointY(p));
      else ctx.lineTo(pointX(p), pointY(p));
    }
    ctx.stroke();
    ctx.restore();

    // Red X where we got hit
    for (const index of hitSpots) {
      if (index >= shown || !journey[index]) continue;
      const p = journey[index];
      ctx.strokeStyle = "#ff3b3b";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(pointX(p) - 5, pointY(p) - 5);
      ctx.lineTo(pointX(p) + 5, pointY(p) + 5);
      ctx.moveTo(pointX(p) + 5, pointY(p) - 5);
      ctx.lineTo(pointX(p) - 5, pointY(p) + 5);
      ctx.stroke();
    }

    // Our slime walks along the line
    if (shown > 0) {
      const head = journey[shown - 1];
      drawSlime(pointX(head), pointY(head), 0.55, 0.55, currentSkin, 2, false, "happy");
    }

    const hitsSoFar = hitSpots.filter(index => index < shown).length;
    drawText("פגיעות בדרך: " + hitsSoFar, GAME_WIDTH / 2, 370, 18, "#ff9b9b");
    drawText("הקו הוא הדרך שעשית   •   ✖ = נפגעת", GAME_WIDTH / 2, 400, 15, "#cfc6ff");
  }

  // --- Part 3: the summary with stars ---
  const SUMMARY_ROW_GAP = 22; // frames between rows appearing
  function summaryRows() {
    return [
      ["⏱", "זמן", finishTime, " שניות", 1],
      ["🪙", "מטבעות", coinsCollected(), " / " + coins.length, 0],
      ["❤️", "לבבות שנשארו", playerHearts, " / " + MAX_HEARTS, 0],
      ["💥", "פגיעות", hitsTaken, "", 0],
      ["🦘", "קפיצות", jumpsCount, "", 0],
      ["⚔️", "מכות לאבירים", guardHits, currentWeapon ? " (" + currentWeapon.name + ")" : "", 0],
      ["📏", "מרחק", journeyMeters(), " מטר", 0]
    ];
  }

  function starsStartTime() {
    return summaryRows().length * SUMMARY_ROW_GAP + 20;
  }

  function drawEndingSummary(t) {
    drawEndingPanel(t);
    drawText("!סיכום המשחק", GAME_WIDTH / 2, 42, 32, "#ffd56a", "#3b2414");

    // Rows slide in one after another, and the numbers count up
    const rows = summaryRows();
    for (let i = 0; i < rows.length; i++) {
      const rowTime = t - i * SUMMARY_ROW_GAP;
      if (rowTime < 0) continue;
      const [icon, label, value, after, decimals] = rows[i];
      const slide = Math.max(0, 1 - rowTime / 15) * 300;
      const y = 90 + i * 34;
      const shownValue = Math.min(1, rowTime / 30) * value;

      ctx.fillStyle = i % 2 === 0 ? "rgba(255, 255, 255, 0.07)" : "rgba(255, 255, 255, 0.03)";
      ctx.beginPath();
      ctx.roundRect(170 + slide, y - 15, 460, 30, 8);
      ctx.fill();
      drawText(icon, 600 + slide, y, 18, "white");
      drawText(label, 500 + slide, y, 17, "#e6ddff");
      drawText(shownValue.toFixed(decimals) + after, 260 + slide, y, 18, "#ffe08a");
    }

    // Stars pop in one by one
    const stars = countStars(hitsTaken);
    const starTime = t - starsStartTime();
    for (let i = 0; i < 3; i++) {
      const myTime = starTime - i * 15;
      if (myTime < 0) continue;
      const pop = Math.min(1, myTime / 10) * (1 + Math.max(0, 1 - myTime / 20) * 0.4);
      ctx.save();
      ctx.translate(320 + i * 80, 345);
      ctx.scale(pop, pop);
      drawStar(0, 0, 26, i < stars);
      ctx.restore();
    }

    // The title you earned
    if (starTime > 50) {
      const pop = Math.min(1, (starTime - 50) / 12);
      ctx.save();
      ctx.translate(GAME_WIDTH / 2, 395);
      ctx.scale(pop, pop);
      drawText(rankTitle(stars), 0, 0, 30, "#7dff7d", "#0d3d14");
      ctx.restore();
    }

    // Play again (blinking)
    if (starTime > 80 && Math.floor(frameCount / 30) % 2 === 0) {
      drawText(touchMode ? "גע במסך כדי לשחק שוב" : "לחץ Enter כדי לשחק שוב", GAME_WIDTH / 2, 432, 16, "white");
    }
  }

  function drawEnding() {
    const part = endingPart(endingTimer);
    if (part === "party") drawEndingParty(endingTimer);
    else if (part === "map") drawEndingMap(endingTimer - PARTY_TIME);
    else drawEndingSummary(endingTimer - PARTY_TIME - MAP_TIME);

    if (part !== "summary") {
      drawText(touchMode ? "גע = דלג" : "Enter = דלג", GAME_WIDTH - 60, GAME_HEIGHT - 18, 13, "rgba(255, 255, 255, 0.6)");
    }
  }

  function restartGame() {
    player.x = START_X;
    player.y = GROUND_TOP - player.height;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.hurtTimer = 0;
    player.knockback = 0;
    player.attackTimer = 0;
    resetMovingPlatforms();
    timerFrames = 0;
    confetti.length = 0;
    fireworkSparks.length = 0;

    // Hearts and the summary numbers start over
    playerHearts = MAX_HEARTS;
    hitsTaken = 0;
    timesOut = 0;
    jumpsCount = 0;
    guardHits = 0;
    journey.length = 0;
    hitSpots.length = 0;
    endingTimer = 0;

    // Coins, score, weapons, the knights and the prison all start over
    coinCount = 0;
    score = 0;
    scorePops.length = 0;
    for (const coin of coins) coin.collected = false;
    ownedWeapons.length = 0;
    currentWeapon = null;
    resetGuardAndJail();
    chest.opened = false;   // the treasure chest is full again
    chest.openTimer = 0;
    shieldTimer = 0;
    for (const h of heartPickups) h.taken = false; // the hearts are back
    gameOverTimer = 0;
    currentLevel = 1;      // back to level 1
    doorTimer = 0;
    levelTitleTimer = 0;
    keys.left = false; keys.right = false; keys.jump = false;
    gameState = "play";
  }

  // ===== Start screen (Lesson 12, Noam's design) =====
  // Only a Start button and the instructions. Press Start: the slime falls from the sky!
  const TOUCH_INSTRUCTIONS = [
    { key: "◀ ▶", text: "ללכת" },
    { key: "▲",   text: "לקפוץ" },
    { key: "חרב", text: "להכות עם נשק" },
    { key: "דוכן", text: "גע בו כדי להיכנס" }
  ];
  const INSTRUCTIONS = [
    { key: "← →",   text: "ללכת" },
    { key: "Space", text: "לקפוץ" },
    { key: "X",     text: "להכות עם נשק" },
    { key: "↓",     text: "להיכנס לחנות" },
    { key: "P",     text: "לעצור את המשחק" },
    { key: "M",     text: "להשתיק את הסאונד" }
  ];

  function startButton() {
    return { x: GAME_WIDTH / 2 - 110, y: 135, width: 220, height: 62 };
  }

  function startGame() {
    gameState = "play";
    player.x = START_X;
    player.y = -70;          // above the top of the screen
    player.vx = 0;
    player.vy = 0;
    player.onGround = false; // in the air: gravity does the rest!
    keys.left = false; keys.right = false; keys.jump = false;
  }

  function drawStartScreen() {
    ctx.fillStyle = "rgba(10, 15, 40, 0.5)";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    drawText("מבצע חילוץ: סליים", GAME_WIDTH / 2, 75, 50, "#ffd56a", "#3b2414");

    // The Start button (it glows and grows a little)
    const b = startButton();
    const glow = 0.5 + Math.sin(frameCount * 0.07) * 0.5;
    ctx.save();
    ctx.translate(GAME_WIDTH / 2, b.y + b.height / 2);
    ctx.scale(1 + glow * 0.04, 1 + glow * 0.04);
    ctx.shadowColor = "#ffd23f";
    ctx.shadowBlur = 10 + glow * 16;
    const green = ctx.createLinearGradient(0, -b.height / 2, 0, b.height / 2);
    green.addColorStop(0, "#6be36b");
    green.addColorStop(1, "#1f8a1f");
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.roundRect(-b.width / 2, -b.height / 2, b.width, b.height, 18);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawText("▶ Start", 0, 1, 34, "white", "rgba(0, 60, 0, 0.6)");
    ctx.restore();

    // The instructions: a key on one side, what it does on the other
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.beginPath();
    ctx.roundRect(230, 217, 340, touchMode ? 139 : 203, 16);
    ctx.fill();
    (touchMode ? TOUCH_INSTRUCTIONS : INSTRUCTIONS).forEach((line, i) => {
      const y = 239 + i * 32;
      ctx.fillStyle = "#f4f4f4";
      ctx.beginPath();
      ctx.roundRect(250, y - 14, 84, 28, 7);
      ctx.fill();
      ctx.fillStyle = "#b5b5b5"; // the bottom edge of the key
      ctx.fillRect(255, y + 10, 74, 4);
      drawText(line.key, 292, y - 1, 18, "#222");
      drawText(line.text, 455, y, 20, "white");
    });
  }

  // Click the Start button with the mouse
  canvas.addEventListener("click", event => {
    if (gameState !== "start") return;
    const box = canvas.getBoundingClientRect();
    const mouseX = (event.clientX - box.left) * GAME_WIDTH / box.width;
    const mouseY = (event.clientY - box.top) * GAME_HEIGHT / box.height;
    const b = startButton();
    if (mouseX > b.x && mouseX < b.x + b.width && mouseY > b.y && mouseY < b.y + b.height) startGame();
  });

  // ===== Pause (Lesson 12, Noam's design) =====
  // P or the little button on the side stops the game. A Toggle: again = continue!
  const pauseButton = { x: 748, y: 84, width: 40, height: 36 };
  const resumeButton = { x: 240, y: 265, width: 320, height: 60 };

  function togglePause() {
    if (gameState === "play") gameState = "paused";
    else if (gameState === "paused") gameState = "play";
    keys.left = false; keys.right = false; keys.jump = false;
  }

  // The pause symbol: two white bars
  function drawPauseBars(x, y, size) {
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.roundRect(x - size * 0.45, y - size / 2, size * 0.32, size, size * 0.08);
    ctx.roundRect(x + size * 0.13, y - size / 2, size * 0.32, size, size * 0.08);
    ctx.fill();
  }

  function drawPauseButton() {
    if (gameState !== "play") return;
    const b = pauseButton;
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.width, b.height, 8);
    ctx.fill();
    drawPauseBars(b.x + b.width / 2, b.y + b.height / 2, 18);
  }

  function drawPauseScreen() {
    ctx.fillStyle = "rgba(10, 15, 40, 0.65)";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
    ctx.beginPath();
    ctx.arc(GAME_WIDTH / 2, 125, 52, 0, Math.PI * 2);
    ctx.fill();
    drawPauseBars(GAME_WIDTH / 2, 125, 52);
    drawText("עצרת את המשחק באמצע", GAME_WIDTH / 2, 220, 34, "#ffd56a", "#3b2414");
    const b = resumeButton;
    const green = ctx.createLinearGradient(0, b.y, 0, b.y + b.height);
    green.addColorStop(0, "#6be36b");
    green.addColorStop(1, "#1f8a1f");
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.width, b.height, 16);
    ctx.fill();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawText("לחץ כאן בשביל להמשיך", GAME_WIDTH / 2, b.y + b.height / 2 + 1, 25, "white", "rgba(0, 60, 0, 0.6)");
    if (!touchMode) drawText("או לחץ P", GAME_WIDTH / 2, b.y + b.height + 25, 17, "rgba(255, 255, 255, 0.8)");
  }

  // Click the pause button, or the "continue" button
  canvas.addEventListener("click", event => {
    const b = gameState === "play" ? pauseButton : (gameState === "paused" ? resumeButton : null);
    if (!b) return;
    const box = canvas.getBoundingClientRect();
    const mouseX = (event.clientX - box.left) * GAME_WIDTH / box.width;
    const mouseY = (event.clientY - box.top) * GAME_HEIGHT / box.height;
    if (mouseX > b.x && mouseX < b.x + b.width && mouseY > b.y && mouseY < b.y + b.height) togglePause();
  });

  // ===== Mute (Lesson 12) =====
  // M or the speaker button turns the sound off and on (a Toggle). The browser remembers it.
  const muteButton = { x: 700, y: 84, width: 40, height: 36 };

  function toggleMute() {
    playerMuted = !playerMuted;
    try { localStorage.setItem("slimeMuted", playerMuted ? "yes" : "no"); } catch (error) { }
    if (!playerMuted) playCoinSound(); // "ding!" = the sound is back
  }

  function isMuteButtonShown() {
    return gameState === "play" || gameState === "paused"; // (Noam: not on the start screen)
  }

  function drawMuteButton() {
    if (!isMuteButtonShown()) return;
    const b = muteButton;
    ctx.fillStyle = playerMuted ? "rgba(150, 20, 20, 0.7)" : "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.width, b.height, 8);
    ctx.fill();
    // The speaker
    const x = b.x + 8;
    const y = b.y + b.height / 2;
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x + 5, y - 4);
    ctx.lineTo(x + 12, y - 10);
    ctx.lineTo(x + 12, y + 10);
    ctx.lineTo(x + 5, y + 4);
    ctx.lineTo(x, y + 4);
    ctx.fill();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    if (playerMuted) { // an X = no sound
      ctx.moveTo(x + 16, y - 4); ctx.lineTo(x + 24, y + 4);
      ctx.moveTo(x + 24, y - 4); ctx.lineTo(x + 16, y + 4);
    } else {           // sound waves
      ctx.arc(x + 13, y, 5, -0.9, 0.9);
      ctx.moveTo(x + 13 + 10 * Math.cos(0.9), y - 10 * Math.sin(0.9));
      ctx.arc(x + 13, y, 10, -0.9, 0.9);
    }
    ctx.stroke();
  }

  canvas.addEventListener("click", event => {
    if (!isMuteButtonShown()) return;
    const b = muteButton;
    const box = canvas.getBoundingClientRect();
    const mouseX = (event.clientX - box.left) * GAME_WIDTH / box.width;
    const mouseY = (event.clientY - box.top) * GAME_HEIGHT / box.height;
    if (mouseX > b.x && mouseX < b.x + b.width && mouseY > b.y && mouseY < b.y + b.height) toggleMute();
  });

  // ===== Touch screen (Lesson 13, Noam's design) =====
  // Arrows on the left side, jump and attack on the right side.
  // To enter a shop: touch the stall itself!
  const touchButtons = {
    left:   { x: 14,  y: 364, width: 80, height: 80 },
    right:  { x: 106, y: 364, width: 80, height: 80 },
    attack: { x: 614, y: 364, width: 80, height: 80 },
    jump:   { x: 706, y: 364, width: 80, height: 80 }
  };
  let touchMode = false; // true on phones and tablets

  function turnOnTouchMode() {
    touchMode = true;
    document.body.classList.add("touch"); // (the CSS makes the game fill the screen)
    fitCanvas(); // the game got a new size: make it sharp again
  }
  if (window.matchMedia("(pointer: coarse)").matches) turnOnTouchMode(); // "coarse" = a finger, not a mouse
  window.addEventListener("touchstart", turnOnTouchMode, { passive: true });

  // Scaling: the canvas can be shown big or small, so turn a place
  // on the real screen into a place in the 800 x 450 game
  function screenToGame(clientX, clientY, box) {
    return {
      x: (clientX - box.left) * GAME_WIDTH / box.width,
      y: (clientY - box.top) * GAME_HEIGHT / box.height
    };
  }

  // extra = how many pixels around the button also count (fingers are big!)
  function isPointIn(p, r, extra = 0) {
    return p.x > r.x - extra && p.x < r.x + r.width + extra &&
           p.y > r.y - extra && p.y < r.y + r.height + extra;
  }

  // Which buttons are the fingers holding right now? (more than one finger is OK)
  function holdTouchButtons(points) {
    const playing = gameState === "play";
    keys.left  = playing && points.some(p => isPointIn(p, touchButtons.left, 6));
    keys.right = playing && points.some(p => isPointIn(p, touchButtons.right, 6));
    keys.jump  = playing && points.some(p => isPointIn(p, touchButtons.jump, 6));
  }

  // Is the finger on a shop stall? (stallX = where the stall is in the world)
  function isTouchingStall(p, stallX) {
    return isPointIn({ x: p.x + cameraX, y: p.y },
      { x: stallX - 15, y: GROUND_TOP - 190, width: SHOP_WIDTH + 30, height: 190 });
  }

  // A new finger touched the screen while playing
  function tapWhilePlaying(p) {
    if (Object.values(touchButtons).some(b => isPointIn(p, b, 6))) {
      if (isPointIn(p, touchButtons.attack, 6)) startAttack();
    } else if (isPointIn(p, pauseButton, 4)) {
      togglePause();
    } else if (isPointIn(p, muteButton, 4)) {
      toggleMute();
    } else if (isTouchingStall(p, SHOP_X)) {
      if (isNearShop()) openShop("skins");
      else showMessage("!צריך להתקרב לחנות");
    } else if (isTouchingStall(p, WEAPON_SHOP_X)) {
      if (isNearWeaponShop()) openShop("weapons");
      else showMessage("!צריך להתקרב לחנות");
    }
  }

  function handleTouch(event) {
    const box = canvas.getBoundingClientRect();
    const toPoints = list => [...list].map(t => screenToGame(t.clientX, t.clientY, box));
    if (gameState === "play") {
      if (event.cancelable) event.preventDefault(); // no zoom, no scroll, no extra "click"
      if (event.type === "touchstart") toPoints(event.changedTouches).forEach(tapWhilePlaying);
    }
    holdTouchButtons(toPoints(event.targetTouches));
  }
  for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
    canvas.addEventListener(type, handleTouch, { passive: false });
  }
  // Holding a finger down must not open the browser's menu
  canvas.addEventListener("contextmenu", event => { if (touchMode) event.preventDefault(); });

  // On the ending screens, a tap (or a click) is like pressing Enter
  canvas.addEventListener("click", () => { if (gameState === "won") nextEndingPart(); });

  function drawTouchButtons() {
    if (!touchMode || gameState !== "play") return;
    for (const name in touchButtons) {
      const b = touchButtons[name];
      const x = b.x + b.width / 2;
      const y = b.y + b.height / 2;
      const pressed = keys[name] || (name === "attack" && player.attackTimer > 0);
      ctx.fillStyle = pressed ? "rgba(255, 255, 255, 0.5)" : "rgba(255, 255, 255, 0.2)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, b.width / 2 - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = 0.85;
      if (name === "attack") {
        // A little sword
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.moveTo(-4, 6); ctx.lineTo(-4, -20); ctx.lineTo(0, -27); ctx.lineTo(4, -20); ctx.lineTo(4, 6);
        ctx.fill();
        ctx.fillRect(-12, 6, 24, 5);
        ctx.fillRect(-2.5, 11, 5, 13);
      } else {
        // An arrow: left, right or up
        ctx.rotate({ left: -Math.PI / 2, right: Math.PI / 2, jump: 0 }[name]);
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.moveTo(0, -20); ctx.lineTo(19, 12); ctx.lineTo(-19, 12);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ===== Game Over screen (Lesson 8) =====
  let gameOverTimer = 0; // counts frames on the Game Over screen

  function restartButton() {
    return { x: GAME_WIDTH / 2 - 100, y: 290, width: 200, height: 54 };
  }

  function drawGameOver() {
    gameOverTimer++;
    const fadeIn = Math.min(1, gameOverTimer / 40);

    // Dark red curtain over the game
    ctx.fillStyle = "rgba(20, 0, 0, " + (0.75 * fadeIn) + ")";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    ctx.globalAlpha = fadeIn;

    // Big shaking "GAME OVER"
    const shake = gameOverTimer < 50 ? Math.sin(gameOverTimer * 0.9) * (50 - gameOverTimer) * 0.15 : 0;
    drawText("GAME OVER", GAME_WIDTH / 2 + shake, 140, 72, "#ff3030", "rgba(0, 0, 0, 0.9)");
    drawText("!נגמרו הלבבות", GAME_WIDTH / 2, 205, 26, "white");

    // The sad slime (with a tear) in the middle
    drawSlime(GAME_WIDTH / 2, 268, 1.2, 1.2, currentSkin, 0, false, "sad");

    // The Restart button (it glows a little)
    const b = restartButton();
    const glow = 0.5 + Math.sin(gameOverTimer * 0.1) * 0.5;
    ctx.save();
    ctx.shadowColor = "#ffd23f";
    ctx.shadowBlur = 10 + glow * 12;
    const buttonColor = ctx.createLinearGradient(0, b.y, 0, b.y + b.height);
    buttonColor.addColorStop(0, "#5fd35f");
    buttonColor.addColorStop(1, "#1f8a1f");
    ctx.fillStyle = buttonColor;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.width, b.height, 14);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.width, b.height, 14);
    ctx.stroke();
    drawText("↻ Restart", GAME_WIDTH / 2, b.y + b.height / 2, 28, "white", "rgba(0, 60, 0, 0.6)");
    if (!touchMode) drawText("או לחץ Enter", GAME_WIDTH / 2, b.y + b.height + 24, 16, "rgba(255, 255, 255, 0.75)");
    ctx.globalAlpha = 1;
  }

  // Click the Restart button with the mouse
  canvas.addEventListener("click", event => {
    if (gameState !== "gameover") return;
    const box = canvas.getBoundingClientRect();
    const mouseX = (event.clientX - box.left) * GAME_WIDTH / box.width;
    const mouseY = (event.clientY - box.top) * GAME_HEIGHT / box.height;
    const b = restartButton();
    if (mouseX > b.x && mouseX < b.x + b.width && mouseY > b.y && mouseY < b.y + b.height) {
      restartGame();
    }
  });

  function resetGuardAndJail() {
    for (const k of knights) resetKnight(k);
    resetBat();
    resetDragon();
    jail.doorOpen = 0;
    resetKey();
    friend.x = (CELL_LEFT + CELL_RIGHT) / 2;
    friend.state = "jailed";
    friend.hop = 0;
    friend.thanksTimer = 0;
  }

  // ===== Camera =====
  // The camera keeps the slime in the middle of the screen,
  // but never shows outside the world
  function updateCamera() {
    const target = player.x + player.width / 2 - GAME_WIDTH / 2;
    cameraX = Math.max(levelLeft(), Math.min(levelRight() - GAME_WIDTH, target));
  }

  let hitFlash = 0; // red flash when something hits (1 = strong, 0 = none)

  // A shiny, realistic heart (Lesson 8). (x, y) = the top middle, size = half the width.
  // Empty heart = dark and cracked.
  function drawRealHeart(x, y, size, full) {
    ctx.save();
    ctx.translate(x, y + size * 0.5);
    ctx.scale(size, size);
    ctx.translate(0, -0.5);

    // The heart shape (made of 2 round tops and a point at the bottom)
    function heartPath() {
      ctx.beginPath();
      ctx.moveTo(0, 0.25);
      ctx.bezierCurveTo(0, -0.15, -0.5, -0.3, -0.85, -0.05);
      ctx.bezierCurveTo(-1.2, 0.25, -1.05, 0.75, 0, 1.45);
      ctx.bezierCurveTo(1.05, 0.75, 1.2, 0.25, 0.85, -0.05);
      ctx.bezierCurveTo(0.5, -0.3, 0, -0.15, 0, 0.25);
      ctx.closePath();
    }

    // Little shadow under the heart
    ctx.save();
    ctx.translate(0.08, 0.1);
    heartPath();
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fill();
    ctx.restore();

    heartPath();
    if (full) {
      // Light from the top-left: pink highlight -> red -> dark red edge
      const red = ctx.createRadialGradient(-0.45, 0.15, 0.05, 0, 0.55, 1.3);
      red.addColorStop(0, "#ff8a8a");
      red.addColorStop(0.35, "#e8202a");
      red.addColorStop(0.8, "#a80d16");
      red.addColorStop(1, "#5e050a");
      ctx.fillStyle = red;
      ctx.fill();
      ctx.strokeStyle = "#4a0307";
      ctx.lineWidth = 0.08;
      ctx.stroke();
      // Shiny reflection (like glass)
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx.beginPath();
      ctx.ellipse(-0.5, 0.15, 0.2, 0.12, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.arc(-0.28, 0.02, 0.06, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Empty: dark gray, with a crack down the middle
      const gray = ctx.createRadialGradient(-0.4, 0.2, 0.05, 0, 0.55, 1.3);
      gray.addColorStop(0, "#5a5050");
      gray.addColorStop(1, "#1e1818");
      ctx.fillStyle = gray;
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
      ctx.lineWidth = 0.08;
      ctx.stroke();
      ctx.strokeStyle = "rgba(10, 5, 5, 0.9)";
      ctx.lineWidth = 0.09;
      ctx.beginPath();
      ctx.moveTo(0, 0.25);
      ctx.lineTo(-0.15, 0.55);
      ctx.lineTo(0.12, 0.8);
      ctx.lineTo(-0.08, 1.1);
      ctx.lineTo(0, 1.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Timer in the top corner
  function drawHUD() {
    if (gameState === "start" || gameState === "shop" || gameState === "won") return;

    // Our 5 realistic hearts. They beat like a real heart: "lub-dub"!
    // Fewer hearts left = the heart beats faster (we are scared!)
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(616, 10, 172, 38, 8);
    ctx.fill();
    const beatTime = playerHearts <= 1 ? 26 : (playerHearts <= 2 ? 40 : 70); // frames per beat
    for (let i = 0; i < MAX_HEARTS; i++) {
      const t = ((frameCount + i * 3) % beatTime) / beatTime; // 0 to 1
      let pulse = 0;
      if (t < 0.12) pulse = Math.sin(t / 0.12 * Math.PI) * 0.16;                       // lub
      else if (t > 0.18 && t < 0.3) pulse = Math.sin((t - 0.18) / 0.12 * Math.PI) * 0.08; // dub
      const full = i < playerHearts;
      drawRealHeart(642 + i * 30, 17, 11 * (full ? 1 + pulse : 1), full);
    }

    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(12, 12, 110, 32, 8);
    ctx.fill();
    drawText("⏱ " + (timerFrames / 60).toFixed(1), 67, 29, 17, "white");

    // Which level are we in? (Lesson 10)
    ctx.fillStyle = currentLevel === 2 ? "rgba(140, 30, 0, 0.6)" : "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(12, 50, 110, 24, 8);
    ctx.fill();
    drawText("World " + currentLevel, 67, 63, 15, currentLevel === 2 ? "#ffb347" : "white"); // (Noam: every level is a world for now)

    // Coins
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(130, 12, 80, 32, 8);
    ctx.fill();
    drawCoin(150, 28, 9);
    drawText(String(coinCount), 182, 29, 17, "#ffe08a");

    // Weapon in hand
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(218, 12, 100, 32, 8);
    ctx.fill();
    drawText(currentWeapon ? currentWeapon.name : "אין נשק", 268, 29, 15, currentWeapon ? "white" : "#bbb");

    // Score ⭐ (Lesson 9)
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(476, 12, 132, 32, 8);
    ctx.fill();
    drawText("⭐ " + score, 542, 29, 18, "#fff27a");

    // High score 🏆 (Lesson 11)
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(616, 54, 172, 24, 8);
    ctx.fill();
    drawText("🏆 " + highScore, 702, 67, 15, score > 0 && score === highScore ? "#7dff7d" : "#ffe08a");

    // Shield timer (counts down from 8 seconds)
    if (shieldTimer > 0) {
      ctx.fillStyle = "rgba(0, 60, 90, 0.55)";
      ctx.beginPath();
      ctx.roundRect(326, 12, 90, 32, 8);
      ctx.fill();
      drawText("🛡 " + (shieldTimer / 60).toFixed(1), 371, 29, 17, "#bff0ff");
    }

    // Near the knights: tell the player what to do
    if (gameState === "play" && isSlimeAngry()) {
      const hint = currentWeapon ? (touchMode ? "!קפוץ על ראש האביר, או תכה אותו" : "!קפוץ על ראש האביר, או לחץ X") : "!קפוץ על ראש האביר";
      drawText(hint, GAME_WIDTH / 2, 70, 20, "white", "rgba(120, 0, 0, 0.7)");
    }
  }

  // ===== Draw everything =====
  // Order matters! Things drawn later appear IN FRONT of earlier things.
  function draw() {
    // --- Far away things (they move slowly or not at all) ---
    // Going through the palace gate: everything shakes!
    const shake = gateShake() * 6;
    // Every game pixel is drawn as pixelScale real pixels (big and sharp screen)
    ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
    ctx.save();
    ctx.translate(randomBetween(-shake, shake), randomBetween(-shake, shake));

    drawSky();
    sun.angle += sun.spinSpeed;
    if (currentLevel !== 2) drawSun(); // (Lava Land has a volcano instead of the sun)
    for (const layer of mountainLayers) {
      drawMountainLayer(layer);
    }
    drawClouds();
    if (currentLevel === 2) {
      // Lava Land: the mountains turn dark, the clouds become smoke,
      // then the big volcano and the embers flying up
      ctx.fillStyle = "rgba(45, 6, 0, 0.72)";
      ctx.fillRect(0, 0, GAME_WIDTH, GROUND_TOP);
      drawVolcano();
      drawEmbers();
    }

    // --- The world (moves with the camera) ---
    ctx.save();
    ctx.translate(-cameraX, 0);
    drawCaveBackground();
    drawGround();
    drawShopStall();
    drawWeaponStall();
    drawJail();
    drawFinishLine();
    drawGate();
    drawPlatforms();
    drawSwordStone();
    drawFireWall();
    drawChest();
    drawHeartPickups();
    drawCoins();
    for (const k of knights) drawKnight(k);
    drawFriend();
    drawKey();
    drawLavaPools();
    drawFireballs();
    drawSpinningBlades();
    drawFallingKnives();
    if (batInGame) drawBat();
    drawDragon();
    drawDragonFireballs();
    drawLavaDrips();
    drawLavaSparks();
    drawDust();
    drawScorePops();
    if (gameState !== "start") drawPlayer(); // (before Start it is still up in the sky)
    drawCaveDarkness();
    drawShopHint();
    ctx.restore();
    ctx.restore(); // (end of the shaking)

    // Red flash after a hit
    if (hitFlash > 0) {
      ctx.fillStyle = "rgba(255, 40, 0, " + (0.4 * hitFlash) + ")";
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      hitFlash -= 0.04;
    }

    drawHUD();
    drawBossBar();
    if (gameState === "shop") drawShop();
    drawPauseButton();
    if (gameState === "start") drawStartScreen();
    if (gameState === "paused") drawPauseScreen();
    drawMuteButton();
    drawTouchButtons();

    // Short messages ("You bought a sword!")
    if (messageTimer > 0) {
      ctx.globalAlpha = Math.min(1, messageTimer / 30);
      drawText(message, GAME_WIDTH / 2, gameState === "shop" || gameState === "start" ? 425 : 105, 22, "#ffe08a", "rgba(0, 0, 0, 0.75)");
      ctx.globalAlpha = 1;
    }
    drawLevelTitle();
    drawFog();
    if (gameState === "gameover") drawGameOver();
    if (gameState === "won") {
      drawEnding();
      if (endingPart(endingTimer) !== "map") drawCelebration(); // confetti and fireworks on top
    }
  }

  // ===== Game Loop =====
  // Runs about 60 times every second, forever
  function gameLoop() {
    frameCount++;
    if (gameState === "play") {
      worldTime++;
      timerFrames++;
      // Remember where we are (for the journey map at the end)
      if (timerFrames % 4 === 0) {
        journey.push({ x: player.x + player.width / 2, y: player.y + player.height });
      }
      updateMovingPlatforms();
      updatePlayer();
      moveObstacles();
      checkHits();
      collectCoins();
      updateAttack();
      updateKnights();
      if (batInGame) updateBat();
      updateDragon();
      updateSwordStone();
      updateChestAndShield();
      collectHeartPickups();
      updateJailAndFriend();
      checkGate();
      checkFinish();
    }
    if (gameState === "door") updateGate();
    if (messageTimer > 0) messageTimer--;
    if (gameState === "won") updateCelebration();
    if (gameState !== "paused") { // during a pause everything freezes
      updateDust();
      updateScorePops();
      updateLavaSparks();
    }
    updateCamera();
    draw();
    requestAnimationFrame(gameLoop);
  }

  gameLoop();

  // ===== Automatic tests =====
  // Open F12 -> Console and type: runTests()
  function runTests() {
    let passed = 0;
    let failed = 0;
    soundsMuted = true; // the tests jump a lot: keep them quiet!
    const savedBatInGame = batInGame;
    batInGame = true; // (the bat tests still check that it works)
    // The tests earn points too: remember the real high score, and put it back at the end
    const savedHighScore = highScore;
    const savedHighScoreText = localStorage.getItem(HIGH_SCORE_KEY);
    const savedChecksumText = localStorage.getItem(CHECKSUM_KEY);

    function check(name, condition) {
      if (condition) {
        console.log("%cPASS%c " + name, "color: green; font-weight: bold", "");
        passed++;
      } else {
        console.log("%cFAIL%c " + name, "color: red; font-weight: bold", "");
        failed++;
      }
    }

    // Lesson 1: the canvas is 800 x 450
    check("Canvas width is 800", GAME_WIDTH === 800);
    check("Canvas height is 450", GAME_HEIGHT === 450);
    // After Lesson 15: big and sharp screen. The world stays 800 x 450, the real canvas grows
    check("Sharp screen: the real canvas is the game size times pixelScale",
      pixelScale >= 1 && canvas.width === Math.round(GAME_WIDTH * pixelScale) &&
      canvas.height === Math.round(GAME_HEIGHT * pixelScale));
    check("Sharp screen: the game is drawn bigger by pixelScale",
      Math.abs(ctx.getTransform().a - pixelScale) < 0.001 && Math.abs(ctx.getTransform().d - pixelScale) < 0.001);
    const bigBox = canvas.getBoundingClientRect();
    check("Big screen: a click in the middle of the screen is the middle of the game",
      Math.abs(screenToGame(bigBox.left + bigBox.width / 2, bigBox.top + bigBox.height / 2, bigBox).x - GAME_WIDTH / 2) < 1);

    // Clouds upgrade: there are 5 clouds, all up in the sky
    check("There are 5 clouds", clouds.length === 5);
    check("All clouds are in the sky (above the ground)",
      clouds.every(c => c.y < GAME_HEIGHT - GROUND_HEIGHT - 50));

    // Sun, mountains and grass upgrade
    check("The sun is in the sky", sun.y + sun.radius < GROUND_TOP);
    check("The sun has rays", sun.rayCount > 0);
    check("There are back and front mountains", mountainLayers.length >= 2);
    check("Mountains are not taller than the sky",
      mountainLayers.every(layer => layer.points.every(p => p.y > 0)));
    check("Grass covers the whole width", grassBlades.length >= GAME_WIDTH / 4);

    // Realistic upgrade
    check("Every cloud is made of many puffs", clouds.every(c => c.puffs.length >= 8));
    check("Mountains are bumpy (many points)", mountainLayers.every(layer => layer.points.length > 100));

    // Lesson 2: jump and gravity
    // Save the real game state, so the test doesn't mess up the game
    const savedPlayer = { ...player };
    const savedKeys = { ...keys };
    const savedCameraX = cameraX;
    const savedState = gameState;
    const savedLevel = currentLevel;
    currentLevel = 1;
    const savedSkin = currentSkin;
    const savedTimer = timerFrames;
    const savedStats = { playerHearts, hitsTaken, timesOut, jumpsCount, guardHits, endingTimer };
    const savedJourney = [...journey];
    const savedHitSpots = [...hitSpots];
    playerHearts = MAX_HEARTS;
    const savedCoinCount = coinCount;
    const savedCollected = coins.map(c => c.collected);
    const savedOwned = [...ownedWeapons];
    const savedWeapon = currentWeapon;
    const savedKnights = knights.map(k => ({ ...k }));
    const savedFriend = { ...friend };
    const savedJail = { ...jail };

    // Start standing on the ground, no keys pressed
    player.x = 380; player.y = GROUND_TOP - player.height;
    player.vx = 0; player.vy = 0; player.onGround = true;
    keys.left = false; keys.right = false; keys.jump = false;
    updatePlayer();
    check("Slime stands still on the ground", player.y + player.height === GROUND_TOP && player.vy === 0);

    // Press jump for one frame
    keys.jump = true;
    updatePlayer();
    keys.jump = false;
    check("Jump makes the slime go up", player.vy < 0 && player.y + player.height < GROUND_TOP);

    // Let gravity work for 3 seconds (180 frames)
    const dustBefore = dustParticles.length;
    let highestY = player.y;
    for (let i = 0; i < 180; i++) {
      updatePlayer();
      highestY = Math.min(highestY, player.y);
    }
    const jumpHeight = (GROUND_TOP - player.height) - highestY;
    check("Gravity brings the slime back to the ground",
      player.onGround && player.y + player.height === GROUND_TOP);
    check("The jump was high enough (more than 50 pixels)", jumpHeight > 50);
    check("The jump is about 2.5 slimes high (70-90 pixels)", jumpHeight >= 70 && jumpHeight <= 90);

    // Upgrade: landing makes a dust cloud
    check("Landing makes a dust cloud", dustParticles.length > dustBefore);

    // Walk right, then let go: the slime should stop (no sliding forever)
    keys.right = true;
    for (let i = 0; i < 20; i++) updatePlayer();
    keys.right = false;
    check("Right arrow moves the slime right", player.x > 380);
    for (let i = 0; i < 60; i++) updatePlayer();
    check("Friction stops the slime", player.vx === 0);

    // Moon test: with very weak gravity, the slime must stay inside the screen
    const savedGravity = gravity;
    gravity = 0.1;
    player.x = 380; player.y = GROUND_TOP - player.height;
    player.vx = 0; player.vy = 0; player.onGround = true;
    keys.jump = true;
    updatePlayer();
    keys.jump = false;
    let leftScreen = false;
    for (let i = 0; i < 600; i++) {
      updatePlayer();
      if (player.y < 0) leftScreen = true;
    }
    check("On the moon, the slime doesn't fly out of the screen", !leftScreen);

    // Heavy planet test: with strong gravity, the jump is much lower
    gravity = 1.5;
    player.x = 380; player.y = GROUND_TOP - player.height;
    player.vx = 0; player.vy = 0; player.onGround = true;
    keys.jump = true;
    updatePlayer();
    keys.jump = false;
    let heavyHighestY = player.y;
    for (let i = 0; i < 180; i++) {
      updatePlayer();
      heavyHighestY = Math.min(heavyHighestY, player.y);
    }
    const heavyJumpHeight = (GROUND_TOP - player.height) - heavyHighestY;
    check("On a heavy planet, the jump is lower than normal", heavyJumpHeight < jumpHeight / 2);
    gravity = savedGravity;

    // Upgrade: camera follows the slime
    check("The world is wider than the screen", WORLD_WIDTH > GAME_WIDTH);
    player.x = 1500;
    updateCamera();
    const slimeOnScreen = player.x - cameraX;
    check("Camera follows the slime (slime stays on screen)",
      cameraX > 0 && slimeOnScreen > 0 && slimeOnScreen < GAME_WIDTH);
    player.x = 0;
    updateCamera();
    check("Camera doesn't go past the left edge", cameraX === 0);
    player.x = WORLD_WIDTH;
    updateCamera();
    check("Camera doesn't go past the right edge", cameraX === levelRight() - GAME_WIDTH);

    // Upgrade: fireballs send the slime back to the start
    check("The start point is on the left", START_X < 100);
    check("There are fireballs", fireballs.length > 0);
    check("No fireball at the start point", fireballs.every(f => (f.minX || f.x) > START_X + 200));
    const fireball = fireballs[0];
    player.hurtTimer = 0;
    player.x = fireball.x - player.width / 2;
    player.y = fireball.y - player.height / 2;
    checkHits();
    // (Changed: a fireball used to send us to the start. Now it takes 1 heart.)
    check("Touching a fireball takes 1 heart", playerHearts === MAX_HEARTS - 1);
    player.x = fireball.x - player.width / 2;
    player.y = fireball.y - player.height / 2;
    checkHits();
    check("Right after a hit, the slime is safe for a moment", playerHearts === MAX_HEARTS - 1);
    playerHearts = MAX_HEARTS;

    // Upgrade: the cave and its obstacles
    // (The world got longer, so we check the middle of the path from the start to the prison)
    check("The cave is in the middle of the path",
      CAVE_START > JAIL_X * 0.2 && CAVE_END < JAIL_X * 0.8);
    check("All cave obstacles are inside the cave",
      [...lavaPools.map(p => p.center), ...spinningBlades.map(b => b.x),
       ...fallingKnives.map(k => k.x), ...lavaDrips.map(d => d.x)].every(isInCave));

    cameraX = CAVE_START - 100; // only the cave entrance is on the screen
    check("The cave shows when only its entrance is on screen", isAreaVisible(CAVE_START - 170, CAVE_END + 170));
    cameraX = savedCameraX;

    // Helper: put the slime somewhere, then check if something hits it
    function hitAt(x, y) {
      player.hurtTimer = 0;
      player.x = x - player.width / 2;
      player.y = y;
      checkHits();
      return player.hurtTimer > 0; // a hit starts the blinking timer
    }
    const pool = lavaPools[0];
    check("Lava pool sends the slime back", hitAt(pool.center, GROUND_TOP - player.height));
    const blade = spinningBlades[0];
    check("Spinning knives send the slime back", hitAt(blade.x, blade.y - player.height / 2));
    const knife = fallingKnives[0];
    const savedTip = knife.tip;
    knife.tip = GROUND_TOP + 8; // pretend the knife is down
    check("A falling knife sends the slime back", hitAt(knife.x, GROUND_TOP - player.height));
    knife.tip = knife.topTip;   // pretend the knife is up
    check("A knife that is up high doesn't hit the slime", !hitAt(knife.x, GROUND_TOP - player.height));
    knife.tip = savedTip;
    check("Knives next to each other take turns", fallingKnives[0].offset !== fallingKnives[1].offset);
    const drip = lavaDrips[0];
    const savedDrip = { ...drip };
    drip.falling = true;
    drip.y = GROUND_TOP - 16;
    check("A falling lava drop sends the slime back", hitAt(drip.x, GROUND_TOP - player.height));
    Object.assign(drip, savedDrip);
    check("Nothing hits the slime at the start point", !hitAt(START_X + player.width / 2, GROUND_TOP - player.height));

    // Upgrade: skin shop
    check("The shop has at least 6 skins", skins.length >= 6);
    check("The shop is at the start", SHOP_X < 300);
    player.x = SHOP_X + SHOP_WIDTH / 2 - player.width / 2;
    player.y = GROUND_TOP - player.height;
    player.onGround = true;
    check("Standing at the shop = near the shop", isNearShop());
    player.x = 1000;
    check("Far away = not near the shop", !isNearShop());
    equipSkin(3);
    check("Choosing a skin changes the slime color", currentSkin === skins[3]);
    equipSkin(skins.indexOf(savedSkin));

    // Upgrade: finish line
    check("The finish line is near the end of the world", FINISH_X > WORLD_WIDTH - 400 && FINISH_X < WORLD_WIDTH);
    gameState = "play";
    currentLevel = 2; // (the finish line is in level 2 now)
    player.x = FINISH_X;
    checkFinish();
    check("Crossing the finish line wins the game", gameState === "won");
    check("Winning makes confetti", confetti.length > 0);
    restartGame();
    check("Play again starts from the beginning", gameState === "play" && player.x === START_X && timerFrames === 0);

    // Upgrade: longer world, coins, weapons, the guard and the friend in prison
    check("The world is longer now (at least 6000)", WORLD_WIDTH >= 6000);
    check("The prison is before the finish line", JAIL_X + JAIL_WIDTH < FINISH_X);
    check("There are many gold coins (enough for the best weapon)",
      coins.length >= Math.max(...weapons.map(w => w.price)));
    check("No coin sits on a jumping fireball or lava pool", coins.every(c => !isNearObstacle(c.x)));
    coinCount = 0;
    const coin = coins[0];
    coin.collected = false;
    player.x = coin.x - player.width / 2;
    player.y = coin.y - player.height / 2;
    collectCoins();
    check("Touching a coin collects it", coin.collected && coinCount === 1);

    check("There are 3 weapons to buy", weapons.length === 3);
    check("The weapon shop is before the knights", knights.every(k => WEAPON_SHOP_X + SHOP_WIDTH < k.minX));
    ownedWeapons.length = 0;
    currentWeapon = null;
    coinCount = 3;
    check("Can't buy a sword with only 3 coins", !buyOrEquipWeapon(0) && currentWeapon === null && coinCount === 3);
    coinCount = 7;
    check("Buying a sword costs 5 coins", buyOrEquipWeapon(0) && currentWeapon === weapons[0] && coinCount === 2);

    // Lesson 8: the 2 knights in front of the prison
    resetGuardAndJail();
    check("There are 2 knights", knights.length === 2);
    check("The knights are low enough to jump on", knights.every(k => k.height < 70));
    check("The knights are in front of the prison", knights.every(k => k.maxX < JAIL_X));
    const k1 = knights[0];
    const k2 = knights[1];
    player.x = k1.x - 250;
    player.y = GROUND_TOP - player.height;
    check("The slime is angry when it sees a knight", isSlimeAngry());
    player.x = 1000;
    check("The slime is not angry far away", !isSlimeAngry());

    // Patrol: walk back and forth, but stay in their area
    const startX = k1.x;
    let turnedAround = false;
    for (let i = 0; i < 400; i++) {
      const facingBefore = k1.facing;
      updateKnights();
      if (k1.facing !== facingBefore) turnedAround = true;
    }
    check("Knights walk back and forth (patrol)", k1.x !== startX && turnedAround);
    check("Knights stay in their area", knights.every(k => k.x >= k.minX && k.x <= k.maxX));
    resetGuardAndJail();

    // Attack without a weapon: nothing happens
    currentWeapon = null;
    player.attackTimer = 0;
    startAttack();
    for (let i = 0; i < ATTACK_TIME; i++) updateAttack();
    check("Without a weapon, the knight loses no hearts", k1.hearts === k1.maxHearts);

    // Attack with the sword: 1 heart
    currentWeapon = weapons[0];
    player.x = k1.x - k1.width / 2 - player.width + 8;
    startAttack();
    for (let i = 0; i < ATTACK_TIME; i++) updateAttack();
    check("Hitting a knight with a sword takes 1 heart", k1.hearts === k1.maxHearts - 1);

    // Jump on a knight's head: he is beaten, and we bounce up
    player.hurtTimer = 0;
    playerHearts = MAX_HEARTS;
    player.x = k2.x - player.width / 2;
    player.vy = 4; // falling down
    player.y = GROUND_TOP - k2.height - player.height + 2; // our bottom just touches his head
    updateKnights();
    check("Jumping on a knight's head beats him", !k2.alive);
    check("After the jump, the slime bounces up", player.vy < 0);
    check("Jumping on a knight doesn't hurt us", playerHearts === MAX_HEARTS);

    // Only one knight beaten: the prison stays closed
    for (let i = 0; i < 200; i++) updateJailAndFriend();
    check("One knight is not enough: the prison stays closed", jail.doorOpen === 0);

    // Beat the second knight with the sword: the prison opens, the friend is free
    k1.hearts = 1;
    player.x = k1.x - k1.width / 2 - player.width + 8;
    player.y = GROUND_TOP - player.height;
    startAttack();
    for (let i = 0; i < ATTACK_TIME; i++) updateAttack();
    check("A knight is beaten at 0 hearts", !k1.alive);
    for (let i = 0; i < 300; i++) {
      updateKnights();
      updateJailAndFriend();
    }
    // (Noam's key: the prison doesn't open by itself anymore. The key flies to the bridge)
    check("Key: after both knights fall, the key lands on the bridge platform",
      key.state === "waiting" && key.x === KEY_LAND_X && key.y < KEY_PLATFORM.top);
    check("Key: without the key the prison stays closed", jail.doorOpen === 0 && friend.state === "jailed");
    // Jump up and take the key
    player.x = KEY_LAND_X - player.width / 2;
    player.y = KEY_PLATFORM.top - player.height;
    updateJailAndFriend();
    check("Key: touching the key takes it", key.state === "carried");
    // Bring it to the prison
    player.x = JAIL_X + JAIL_WIDTH / 2 - player.width / 2;
    player.y = GROUND_TOP - player.height;
    for (let i = 0; i < 120; i++) updateJailAndFriend();
    check("The prison door opens after both knights fall", jail.doorOpen === 1);
    check("The friend is free", friend.state === "free");
    check("Key: the key was used to open the prison", key.state === "used");
    check("Key: Restart hides the key again",
      resetGuardAndJail.toString().includes("resetKey()") && (resetKey(), key.state === "hidden"));
    key.state = "used"; // (put it back: the other tests go on with an open prison)

    // Lesson 8: the bat in the cave
    resetBat();
    check("The bat lives in the cave", isInCave(bat.minX) && isInCave(bat.maxX));
    player.x = 1000; player.y = GROUND_TOP - player.height; player.vy = 0;
    let batLowest = 0, batHighest = GAME_HEIGHT;
    for (let i = 0; i < 400; i++) {
      updateBat();
      batLowest = Math.max(batLowest, bat.y);
      batHighest = Math.min(batHighest, bat.y);
    }
    check("The bat flies back and forth in its area", bat.x >= bat.minX && bat.x <= bat.maxX);
    check("The bat swoops low enough to jump on", GROUND_TOP - (batLowest - bat.height / 2) < 60);
    check("The bat flies higher than the slime sometimes", batHighest + bat.height / 2 < GROUND_TOP - SLIME_HEIGHT);
    // Touch the bat from the side: lose a heart
    resetBat(); // (back to the middle of its area, flying right)
    playerHearts = MAX_HEARTS;
    player.hurtTimer = 0;
    player.x = bat.x + bat.direction * 1.6 - player.width / 2;
    player.y = batFlyingY() + 1.2 - player.height / 2; // (where the bat will be next frame)
    player.vy = 0;
    updateBat();
    check("Touching the bat takes 1 heart", playerHearts === MAX_HEARTS - 1 && bat.alive);
    // Land on the bat from above: it loses 1 heart (Noam: the bat has 3 hearts)
    resetBat();
    check("The bat has 3 hearts", bat.hearts === 3);
    check("The bat is big (wider than the slime)", bat.width > SLIME_WIDTH);
    player.hurtTimer = 0;
    player.x = bat.x + bat.direction * 1.6 - player.width / 2;
    player.vy = 4;
    bat.time++;
    player.y = batFlyingY() - bat.height / 2 - player.height + 2;
    bat.time--;
    updateBat();
    check("Jumping on the bat takes 1 of its hearts", bat.alive && bat.hearts === 2 && player.vy < 0);
    // Right after the jump, the bat can't hurt us (we bounce away safely)
    playerHearts = MAX_HEARTS;
    updateBat();
    check("Bouncing off the bat doesn't hurt us", playerHearts === MAX_HEARTS);
    // Hit the bat with a sword
    resetBat();
    currentWeapon = weapons[0];
    player.attackTimer = 0;
    player.x = bat.x - bat.width / 2 - player.width;
    player.y = bat.y + bat.height / 2 - player.height + 10; // the bat is at our height
    startAttack();
    for (let i = 0; i < ATTACK_TIME; i++) updateAttack();
    check("Hitting the bat with a sword takes 1 heart", bat.hearts === 2);
    // The axe takes 4 hearts: the bat is beaten
    currentWeapon = weapons[2];
    startAttack();
    for (let i = 0; i < ATTACK_TIME; i++) updateAttack();
    check("The bat is beaten at 0 hearts", !bat.alive);
    // Too far away: the weapon can't reach
    resetBat();
    player.x = bat.x - 200;
    startAttack();
    for (let i = 0; i < ATTACK_TIME; i++) updateAttack();
    check("A weapon can't reach a bat that is far away", bat.hearts === 3);
    currentWeapon = null;
    resetBat();
    playerHearts = MAX_HEARTS;

    // Lesson 8: Game Over (Noam chose: back to the very start, no checkpoints)
    gameState = "play";
    player.hurtTimer = 0;
    playerHearts = 1;
    player.x = fireballs[3].x - player.width / 2;
    player.y = fireballs[3].y - player.height / 2;
    checkHits();
    check("Out of hearts = Game Over", gameState === "gameover" && playerHearts === 0);
    handleKeyDown({ code: "ArrowRight", preventDefault() {} });
    check("During Game Over, the arrows don't move the slime", !keys.right && gameState === "gameover");
    handleKeyDown({ code: "Enter", preventDefault() {} });
    check("Restart (Enter) starts the game again", gameState === "play");
    check("Restart goes back to the very start", player.x === START_X);
    check("Restart gives all the hearts back", playerHearts === MAX_HEARTS);

    // Our hearts
    check("The slime starts with 5 hearts", MAX_HEARTS === 5 && playerHearts === 5);
    player.hurtTimer = 0;
    resetGuardAndJail();
    const knight = knights[0];
    player.x = knight.x - player.width / 2; // walk right into the knight from the side
    player.y = GROUND_TOP - player.height;
    player.vy = 0;
    updateKnights();
    check("Touching a knight from the side takes 1 heart", playerHearts === MAX_HEARTS - 1 && knight.alive);
    playerHearts = MAX_HEARTS;

    // Pits
    check("There are at least 4 pits", pits.length >= 4);
    check("No pit in the cave or on a fireball",
      pits.every(p => !isInCave(p.x1) && !isInCave(p.x2) &&
        fireballs.every(f => f.type !== "jump" || f.x < p.x1 - 40 || f.x > p.x2 + 40)));
    check("There is a pit between the prison and the finish line",
      pits.some(p => p.x1 > JAIL_X + JAIL_WIDTH && p.x2 < FINISH_X));
    const pit = pits[0];
    // Walk into the pit: fall, lose a heart, come back right before the pit
    player.hurtTimer = 0;
    player.x = pit.x1 + 10;
    player.y = GROUND_TOP - player.height;
    player.vx = 0; player.vy = 0; player.onGround = true;
    player.knockback = 0; // (the guard test above pushed us, stop that)
    keys.left = false; keys.right = false; keys.jump = false;
    let fellIn = false;
    for (let i = 0; i < 120; i++) {
      updatePlayer();
      if (player.y > GROUND_TOP) fellIn = true;
    }
    check("Standing over a pit makes the slime fall", fellIn);
    check("Falling into a pit takes 1 heart", playerHearts === MAX_HEARTS - 1);
    check("After falling, the slime is back before the pit", player.x + player.width < pit.x1 && player.onGround);
    // Jump over the pit while running: no falling!
    playerHearts = MAX_HEARTS;
    player.hurtTimer = 0;
    player.x = pit.x1 - 45;
    player.y = GROUND_TOP - player.height;
    player.vx = 4.8; player.vy = 0; player.onGround = true;
    keys.right = true;
    keys.jump = true;
    updatePlayer();
    keys.jump = false;
    for (let i = 0; i < 60; i++) updatePlayer();
    keys.right = false;
    check("Running and jumping gets over the pit", playerHearts === MAX_HEARTS && player.x > pit.x2 && player.onGround);

    // The prison is far from the finish line
    check("The prison is far from the finish line", FINISH_X - (JAIL_X + JAIL_WIDTH) >= 600);

    // The ending scene
    check("3 stars when you almost never got hit", countStars(2) === 3);
    check("2 stars when you got hit a few times", countStars(6) === 2);
    check("1 star when you got hit a lot", countStars(20) === 1);

    // More brave titles: 4 titles for every number of stars, and the old ones are still there
    check("Titles: 4 brave titles for 1, 2 and 3 stars",
      [1, 2, 3].every(s => RANK_TITLES[s].length === 4));
    check("Titles: the first titles are still the old ones",
      RANK_TITLES[3][0] === "!אלוף הסליימים" && RANK_TITLES[2][0] === "!גיבור אמיץ" &&
      RANK_TITLES[1][0] === "!הצלחת, כל הכבוד");
    const savedTitlePick = titlePick;
    let titlesOk = true;
    for (let i = 0; i < 20; i++) {
      pickTitle();
      const t = rankTitle(3);
      if (!RANK_TITLES[3].includes(t) || rankTitle(3) !== t) titlesOk = false; // same title all the win
    }
    check("Titles: a win picks a 3-star title, and it doesn't jump around", titlesOk);
    titlePick = savedTitlePick;
    check("The ending has 3 parts in order",
      endingPart(0) === "party" && endingPart(PARTY_TIME) === "map" && endingPart(PARTY_TIME + MAP_TIME) === "summary");
    journey.length = 0;
    // Walk 100 -> 250 -> 400 (300 pixels = 7.5 meters), then a big jump (a checkpoint, not walking)
    journey.push({ x: 100, y: GROUND_TOP }, { x: 250, y: GROUND_TOP }, { x: 400, y: GROUND_TOP }, { x: 5000, y: GROUND_TOP });
    check("Going back to a checkpoint doesn't count as walking", journeyMeters() === 8);
    check("The summary shows 7 things", summaryRows().length === 7);

    // Easier: cheaper weapons
    check("All weapons are cheap (15 coins or less)", weapons.every(w => w.price <= 15));

    // Lesson 4: platforms and collision
    check("There are 6 platforms", platforms.length === 6);
    check("3 platforms at the start, 3 near the end (not at the finish)",
      platforms.filter(p => p.x < CAVE_START).length === 3 &&
      platforms.filter(p => p.x > JAIL_X && p.x + p.width < FINISH_X - 300).length === 3);
    check("Every platform can be reached (each step is 2 slimes or less)",
      platforms.every((p, i) => {
        const below = (i === 0 || i === 3) ? 0 : platforms[i - 1].height;
        return p.height - below <= 64;
      }));
    check("The slime can walk under the lowest platforms",
      platforms.every(p => p.height - PLATFORM_THICKNESS > SLIME_HEIGHT));
    // Fall onto the first platform from above: land on top
    const firstPlatform = platforms[0];
    playerHearts = MAX_HEARTS;
    player.hurtTimer = 0;
    player.x = firstPlatform.x + 10; player.y = firstPlatform.top - 100;
    player.vx = 0; player.vy = 0; player.knockback = 0; player.onGround = false;
    for (let i = 0; i < 60; i++) updatePlayer();
    check("Falling onto a platform lands on top of it",
      player.onGround && player.y + player.height === firstPlatform.top);
    // Jump from under a platform: go up through it, then land on top
    player.x = firstPlatform.x + 10; player.y = GROUND_TOP - player.height;
    player.vx = 0; player.vy = 0; player.onGround = true;
    keys.jump = true;
    updatePlayer();
    keys.jump = false;
    for (let i = 0; i < 60; i++) updatePlayer();
    check("Jumping from below goes through and lands on top",
      player.onGround && player.y + player.height === firstPlatform.top);
    // Walk off the platform: fall back to the ground (no jumping in the air!)
    keys.left = true;
    for (let i = 0; i < 12; i++) updatePlayer();
    keys.left = false;
    for (let i = 0; i < 60; i++) updatePlayer();
    check("Walking off a platform falls back to the ground",
      player.onGround && player.y + player.height === GROUND_TOP);

    // Lesson 5: animation states
    player.x = 3000; player.y = GROUND_TOP - player.height;
    player.vx = 0; player.vy = 0; player.knockback = 0; player.onGround = true;
    keys.left = false; keys.right = false; keys.jump = false;
    for (let i = 0; i < 5; i++) updatePlayer();
    check("Standing still = idle animation", getAnimationState() === "idle" && player.walkTime === 0);
    keys.right = true;
    for (let i = 0; i < 10; i++) updatePlayer();
    check("Walking = walk animation", getAnimationState() === "walk");
    check("The walking animation moves forward in time", player.walkTime > 3);
    keys.right = false;
    keys.jump = true;
    updatePlayer();
    keys.jump = false;
    check("Going up = jump animation", getAnimationState() === "jump");
    // Wait until the slime starts coming down (works for any jumpForce)
    for (let i = 0; i < 120 && player.vy <= 0; i++) updatePlayer();
    updatePlayer();
    check("Coming down = fall animation", getAnimationState() === "fall");
    for (let i = 0; i < 60; i++) updatePlayer();
    check("Back on the ground and stopped = idle again", getAnimationState() === "idle");
    check("After walking right and stopping, the eyes still look right", eyeLook() > 0);
    keys.left = true;
    for (let i = 0; i < 5; i++) updatePlayer();
    check("Walking left = the eyes look left", eyeLook() < 0);
    keys.left = false;
    for (let i = 0; i < 40; i++) updatePlayer();
    check("After walking left and stopping, the eyes still look left", eyeLook() < 0);

    // Lesson 7: sounds and particles
    player.x = 3000; player.y = GROUND_TOP - player.height;
    player.vx = 0; player.vy = 0; player.onGround = true;
    let soundsBefore = soundsPlayed;
    keys.jump = true;
    updatePlayer();
    keys.jump = false;
    check("Jumping plays a sound", soundsPlayed === soundsBefore + 1);
    soundsBefore = soundsPlayed;
    const dustBeforeLanding = dustParticles.length;
    for (let i = 0; i < 60; i++) updatePlayer();
    check("Landing plays a sound", soundsPlayed === soundsBefore + 1);
    check("Landing makes dust particles", dustParticles.length > dustBeforeLanding);
    soundsBefore = soundsPlayed;
    for (let i = 0; i < 30; i++) updatePlayer();
    check("Standing still makes no sound", soundsPlayed === soundsBefore);
    check("The tests are quiet (sounds muted)", soundsMuted === true);

    // More sounds (Noam's list): every new sound plays, and it is played in the right place
    const newSounds = [playHurtSound, playSwingSound, playKnightDefeatSound,
                       playBuySound, playFriendFreeSound, playVictorySound];
    check("New sounds: all 6 new sounds play",
      newSounds.every(play => { const before = soundsPlayed; play(); return soundsPlayed > before; }));
    check("New sounds: getting hurt plays the ouch sound", hurtPlayer.toString().includes("playHurtSound()"));
    check("New sounds: swinging a weapon plays the whoosh", startAttack.toString().includes("playSwingSound()"));
    check("New sounds: beating a knight plays ta-da", defeatKnight.toString().includes("playKnightDefeatSound()"));
    check("New sounds: buying a weapon plays cha-ching", buyOrEquipWeapon.toString().includes("playBuySound()"));
    check("New sounds: freeing the friend plays a happy song", updateJailAndFriend.toString().includes("playFriendFreeSound()"));
    check("New sounds: winning plays the fanfare", checkFinish.toString().includes("playVictorySound()"));

    // Lesson 9: the golden treasure chest and the shield
    const savedChestOpened = chest.opened;
    const savedChestTimer = chest.openTimer;
    const savedShield = shieldTimer;
    chest.opened = false;
    shieldTimer = 0;
    check("The chest is at the end of the cave", isInCave(chest.x) && CAVE_END - chest.x < 50);
    check("The chest is not on an obstacle", !isNearObstacle(chest.x));
    player.x = 3000; player.y = GROUND_TOP - player.height;
    updateChestAndShield();
    check("Far from the chest: it stays closed", !chest.opened && shieldTimer === 0);
    player.x = chest.x - player.width / 2;
    player.y = chest.y - player.height;
    updateChestAndShield();
    check("Touching the chest opens it", chest.opened);
    check("The chest gives a shield for 8 seconds", shieldTimer === 8 * 60);
    // With the shield, a fireball doesn't take a heart
    playerHearts = MAX_HEARTS;
    player.hurtTimer = 0;
    hurtPlayer(player.x + 50);
    check("With the shield, nothing takes a heart", playerHearts === MAX_HEARTS);
    // After 8 seconds the shield turns off by itself
    for (let i = 0; i < 8 * 60; i++) updateChestAndShield();
    check("The shield turns off after 8 seconds", shieldTimer === 0);
    updateChestAndShield();
    check("An open chest doesn't give the shield again", shieldTimer === 0);
    player.hurtTimer = 0;
    hurtPlayer(player.x + 50);
    check("Without the shield, a hit takes a heart again", playerHearts === MAX_HEARTS - 1);
    playerHearts = MAX_HEARTS;
    player.hurtTimer = 0;
    chest.opened = savedChestOpened;
    chest.openTimer = savedChestTimer;
    shieldTimer = savedShield;

    // Lesson 9: coin sound
    const soundCoin = coins[1];
    const savedSoundCoin = soundCoin.collected;
    soundCoin.collected = false;
    player.x = soundCoin.x - player.width / 2;
    player.y = soundCoin.y - player.height / 2;
    const soundsBeforeCoin = soundsPlayed;
    collectCoins();
    check("Taking a coin plays a ding sound", soundCoin.collected && soundsPlayed > soundsBeforeCoin);
    const soundsAfterCoin = soundsPlayed;
    collectCoins();
    check("A taken coin doesn't ding again", soundsPlayed === soundsAfterCoin);
    soundCoin.collected = savedSoundCoin;

    // Lesson 9: score
    const savedScore = score;
    score = 0;
    const scoreCoin = coins[2];
    const savedScoreCoin = scoreCoin.collected;
    scoreCoin.collected = false;
    player.x = scoreCoin.x - player.width / 2;
    player.y = scoreCoin.y - player.height / 2;
    collectCoins();
    check("A coin gives 10 points", score === 10);
    collectCoins();
    check("The same coin doesn't give points twice", score === 10);
    scoreCoin.collected = savedScoreCoin;
    score = 0;
    resetGuardAndJail();
    defeatKnight(knights[0]);
    check("Beating a knight gives 100 points", score === 100);
    score = 0;
    currentWeapon = weapons[2]; // the axe: beats the bat in one hit
    damageBat(currentWeapon.damage);
    check("Beating the bat gives 100 points", score === 100 && !bat.alive);
    score = 0;
    chest.opened = false;
    player.x = chest.x - player.width / 2;
    player.y = chest.y - player.height;
    updateChestAndShield();
    check("Opening the chest gives 50 points", score === 50);
    score = 0;
    jail.doorOpen = 1;
    friend.state = "jailed";
    updateJailAndFriend();
    check("Freeing the friend gives 500 points", score === 500);
    restartGame();
    check("Restart sets the score back to 0", score === 0);
    score = savedScore;
    scorePops.length = 0;
    currentWeapon = null;
    resetBat();
    resetGuardAndJail();
    shieldTimer = 0;
    playerHearts = MAX_HEARTS;
    chest.opened = savedChestOpened;
    chest.openTimer = savedChestTimer;

    // Lesson 9: hearts to collect
    const savedTaken = heartPickups.map(h => h.taken);
    heartPickups.forEach(h => h.taken = false);
    check("There are 3 hearts to collect", heartPickups.length === 3);
    check("One heart before the cave, one after it, one before the knights",
      heartPickups[0].x < CAVE_START && heartPickups[1].x > CAVE_END &&
      heartPickups[2].x < Math.min(...knights.map(k => k.minX)));
    check("No heart sits on an obstacle or a pit",
      heartPickups.every(h => !isNearObstacle(h.x) && !isPitAt(h.x) && !isInCave(h.x)));
    const pickup = heartPickups[0];
    player.x = pickup.x - player.width / 2;
    player.y = GROUND_TOP - player.height;
    playerHearts = MAX_HEARTS;
    collectHeartPickups();
    check("With full hearts, the heart waits for later", !pickup.taken && playerHearts === MAX_HEARTS);
    playerHearts = 2;
    collectHeartPickups();
    check("Taking a heart gives back 1 heart", pickup.taken && playerHearts === 3);
    collectHeartPickups();
    check("A heart can be taken only once", playerHearts === 3);
    restartGame();
    check("Restart puts the hearts back", heartPickups.every(h => !h.taken));
    heartPickups.forEach((h, i) => h.taken = savedTaken[i]);
    chest.opened = savedChestOpened; // (restartGame closed the chest, put it back)
    chest.openTimer = savedChestTimer;
    shieldTimer = savedShield;
    playerHearts = MAX_HEARTS;

    // Lesson 10: the palace gate and level 2
    const savedDoorTimer = doorTimer;
    const savedTitleTimer = levelTitleTimer;
    restartGame();
    check("The game starts in level 1", currentLevel === 1);
    check("The palace gate is at the end of level 1, after the prison",
      DOOR_X > JAIL_X + JAIL_WIDTH && DOOR_X < LEVEL1_END);
    check("Level 2 is after level 1", LEVEL2_START > LEVEL1_END && FINISH_X > LEVEL2_START);
    player.x = LEVEL1_END + 500;
    updatePlayer();
    check("In level 1 you can't walk into level 2", player.x + player.width <= LEVEL1_END);
    player.x = 6000;
    updateCamera();
    player.x = LEVEL1_END;
    updateCamera();
    check("In level 1 the camera doesn't show level 2", cameraX + GAME_WIDTH <= LEVEL1_END);
    // Free the friend, then walk into the gate
    friend.state = "free";
    player.x = DOOR_X - player.width / 2;
    player.y = GROUND_TOP - player.height;
    const soundsBeforeGate = soundsPlayed;
    checkGate();
    check("Walking into the gate starts the trip through it", gameState === "door");
    check("The gate plays a happy sound (the notes go up)",
      soundsPlayed === soundsBeforeGate + MAGIC_NOTES.length && MAGIC_NOTES.every((note, i) => i === 0 || note > MAGIC_NOTES[i - 1]));
    const soundsAfterGate = soundsPlayed;
    for (let i = 0; i < DOOR_OPEN_TIME - 5; i++) updateGate();
    check("The screen shakes in the gate", gateShake() > 0.5);
    check("Fog covers the screen in the gate", gateFog() > 0.9);
    check("Still in level 1 while the doors open", currentLevel === 1);
    for (let i = 0; i < DOOR_TOTAL_TIME; i++) {
      if (gameState === "door") updateGate();
    }
    check("After the gate: we are in level 2", currentLevel === 2 && player.x >= LEVEL2_START);
    check("Arriving at level 2 plays a winning sound", soundsPlayed > soundsAfterGate);
    check("After the gate: we can play again", gameState === "play");
    check("The fog is gone", gateFog() === 0);
    check("Our friend came with us to level 2", Math.abs(friend.x - player.x) < 100);
    player.x = LEVEL2_START - 200;
    updatePlayer();
    check("In level 2 you can't walk back to level 1", player.x >= LEVEL2_START);
    updateCamera();
    check("In level 2 the camera doesn't show level 1", cameraX >= LEVEL2_START);
    player.x = DOOR_X - player.width / 2;
    gameState = "play";
    checkGate();
    check("The gate works only in level 1", gameState === "play");
    restartGame();
    check("Restart goes back to level 1", currentLevel === 1);

    // Lesson 10: the moving platform in level 2
    currentLevel = 2;
    const mover = movingPlatforms[0];
    const bigPit = pits.find(p => p.x1 >= LEVEL2_START);
    check("There is a moving platform in level 2", movingPlatforms.length >= 1 && mover.x >= LEVEL2_START);
    check("Level 2 has a pit too wide to jump over", bigPit && bigPit.x2 - bigPit.x1 >= 250);

    // Noam's worlds: World 2 is Lava Land
    const savedWorld = currentLevel;
    const skyColor = () => {
      const p = ctx.getImageData(Math.round(400 * pixelScale), Math.round(20 * pixelScale), 1, 1).data;
      return { r: p[0], g: p[1], b: p[2] };
    };
    currentLevel = 1;
    drawSky();
    const grassSky = skyColor();
    currentLevel = 2;
    drawSky();
    const lavaSky = skyColor();
    check("Lava Land: World 1 has a blue sky", grassSky.b > grassSky.r);
    check("Lava Land: World 2 has a dark red smoky sky", lavaSky.r > lavaSky.b && lavaSky.r < 120);
    check("Lava Land: glowing lava cracks cover the ground of World 2",
      lavaCracks.length > 20 && lavaCracks.every(c => c.x >= LEVEL2_START));
    check("Lava Land: embers fly in the sky", embers.length === 40);
    let volcanoOk = true;
    try { drawVolcano(); drawEmbers(); drawLavaGround(); } catch (e) { volcanoOk = false; }
    check("Lava Land: the volcano, embers and lava ground draw without errors", volcanoOk);
    check("Lava Land: the dragon (the boss) lives in World 2", dragon.x >= LEVEL2_START);
    currentLevel = savedWorld;
    check("The moving platform stays over the pit",
      mover.minX >= bigPit.x1 && mover.maxX + mover.width <= bigPit.x2);
    resetMovingPlatforms();
    updateMovingPlatforms();
    check("The moving platform moves", mover.x > mover.startX);
    mover.x = mover.maxX - 0.5;
    mover.dir = 1;
    updateMovingPlatforms();
    updateMovingPlatforms();
    check("The moving platform turns around at the end", mover.dir === -1 && mover.x <= mover.maxX);
    // Stand on it at the left side of the pit and ride across
    resetMovingPlatforms();
    playerHearts = MAX_HEARTS;
    player.hurtTimer = 0;
    player.knockback = 0;
    player.x = mover.x + mover.width / 2 - player.width / 2;
    player.y = mover.top - player.height;
    player.vx = 0; player.vy = 0; player.onGround = true;
    keys.left = false; keys.right = false; keys.jump = false;
    updatePlayer();
    check("The slime can stand on the moving platform", player.standingOn === mover && player.onGround);
    const rideStartX = player.x;
    for (let i = 0; i < 60; i++) { updateMovingPlatforms(); updatePlayer(); }
    check("The moving platform carries the slime", player.x - rideStartX > 50 && player.standingOn === mover);
    // Ride to the far end, then jump off to the right
    while (mover.dir === 1) { updateMovingPlatforms(); updatePlayer(); }
    keys.right = true;
    keys.jump = true;
    updateMovingPlatforms(); updatePlayer();
    keys.jump = false;
    for (let i = 0; i < 60; i++) { updateMovingPlatforms(); updatePlayer(); }
    keys.right = false;
    check("Riding the platform gets you over the pit", player.x > bigPit.x2 && player.onGround && playerHearts === MAX_HEARTS);
    resetMovingPlatforms();

    // Lesson 10 part B: the fire dragon boss
    const savedDragonScore = score;
    const savedDragonWeapon = currentWeapon;
    const savedDragonOwned = ownedWeapons.slice();
    resetDragon();
    function standAt(x) {
      player.x = x - player.width / 2;
      player.y = GROUND_TOP - player.height;
      player.vx = 0; player.vy = 0; player.onGround = true;
      player.knockback = 0; player.hurtTimer = 0; player.attackTimer = 0;
      playerHearts = MAX_HEARTS;
    }
    function runDragonUntil(phase) {
      for (let i = 0; i < 1000 && dragon.phase !== phase; i++) updateDragon();
    }
    check("The dragon is in level 2, before the finish line",
      dragon.x > LEVEL2_START && dragon.x < FIRE_WALL_X && FIRE_WALL_X < FINISH_X);
    check("The dragon needs 3 hits", dragon.hits === 3 && DRAGON_MAX_HITS === 3);
    standAt(ARENA_LEFT - 200);
    updateDragon();
    check("The dragon sleeps until you come close", dragon.phase === "sleep");
    standAt(ARENA_LEFT + 20);
    updateDragon();
    check("The dragon wakes up when you come close", dragon.phase === "up");
    standAt(FIRE_WALL_X + 10);
    updateDragon();
    check("A wall of fire blocks the way while the dragon lives", player.x + player.width <= FIRE_WALL_X);
    // Flying: spits fireballs, and our weapon can't reach it up there
    standAt(ARENA_LEFT + 20);
    player.hurtTimer = 9999; // (don't get hurt while we watch)
    runDragonUntil("fly");
    check("The dragon flies up", dragon.y < GROUND_TOP - 100);
    for (let i = 0; i < 60; i++) updateDragon();
    check("The flying dragon spits fireballs", dragonFireballs.length > 0);
    standAt(dragon.x);
    check("The weapon can't reach the dragon while it flies", !dragonInReach());
    // A fireball hits the slime
    dragonFireballs.length = 0;
    standAt(ARENA_LEFT + 20);
    dragonFireballs.push({ x: player.x + player.width / 2, y: player.y + player.height / 2, vx: 0, vy: 0 });
    updateDragonFireballs();
    check("A dragon fireball takes 1 heart", playerHearts === MAX_HEARTS - 1 && dragonFireballs.length === 0);
    // Landing and fire breath
    player.hurtTimer = 9999;
    runDragonUntil("breathe");
    check("The dragon lands on the ground", dragonOnGround());
    for (let i = 0; i < 20; i++) updateDragon();
    const fire = flameBox();
    standAt((fire.left + fire.right) / 2);
    updateDragon();
    check("The fire breath takes 1 heart", playerHearts === MAX_HEARTS - 1);
    // Resting: hit it! Without a weapon nothing happens
    player.hurtTimer = 9999;
    runDragonUntil("rest");
    standAt(dragon.x - dragon.facing * 80);
    player.hurtTimer = 0;
    currentWeapon = null;
    startAttack();
    for (let i = 0; i < ATTACK_TIME; i++) updateAttack();
    check("Without a weapon the dragon loses nothing", dragon.hits === 3);
    // With a weapon: 3 hits (it flies away after each hit, then comes back to rest)
    currentWeapon = weapons[2]; // even the axe = only 1 hit
    score = 0;
    for (let round = 0; round < 3; round++) {
      player.hurtTimer = 9999;
      runDragonUntil("rest");
      standAt(dragon.x - dragon.facing * 80);
      player.hurtTimer = 9999;
      startAttack();
      for (let i = 0; i < ATTACK_TIME; i++) updateAttack();
      if (round === 0) check("A weapon hit takes 1 from the dragon, and it flies away", dragon.hits === 2 && dragon.phase === "up");
    }
    check("3 hits beat the dragon", !dragon.alive && dragon.hits === 0);
    check("Beating the dragon gives 1000 points", score === POINTS.boss);
    standAt(FIRE_WALL_X + 10);
    updateDragon();
    check("After the dragon is beaten, the way is open", player.x + player.width > FIRE_WALL_X);
    // The sword in the stone: only if you have no weapon
    currentWeapon = null;
    ownedWeapons.length = 0;
    standAt(SWORD_STONE_X);
    updateSwordStone();
    check("No weapon? The sword in the stone gives you a sword", currentWeapon === weapons[0]);
    currentWeapon = weapons[1];
    updateSwordStone();
    check("With a weapon, the sword stone doesn't change it", currentWeapon === weapons[1]);
    resetDragon();
    check("Restart brings the dragon back", dragon.alive && dragon.hits === 3 && dragon.phase === "sleep");
    score = savedDragonScore;
    scorePops.length = 0;
    currentWeapon = savedDragonWeapon;
    ownedWeapons.length = 0;
    ownedWeapons.push(...savedDragonOwned);
    player.hurtTimer = 0;
    playerHearts = MAX_HEARTS;
    doorTimer = savedDoorTimer;
    levelTitleTimer = savedTitleTimer;
    currentLevel = savedLevel;

    // Lesson 14: QA day. Noam's 4 Edge Cases, so they never break again (Regression)
    const qaKey = code => handleKeyDown({ code: code, preventDefault() {} });
    const qaScore = score;
    const qaChest = { opened: chest.opened, openTimer: chest.openTimer };
    const qaShield = shieldTimer;
    const qaTaken = heartPickups.map(h => h.taken);
    currentLevel = 1;
    gameState = "play";
    // Edge Case 1: both arrows together
    player.x = START_X;
    player.y = GROUND_TOP - player.height;
    player.vx = 0; player.vy = 0; player.knockback = 0;
    player.onGround = true;
    keys.left = true; keys.right = true; keys.jump = false;
    for (let i = 0; i < 30; i++) updatePlayer();
    check("Edge Case: both arrows together, the slime stays in place",
      player.vx === 0 && Math.abs(player.x - START_X) < 0.01);
    keys.left = false; keys.right = false;
    // Edge Case 2: P in the middle of a jump, and P inside the gate
    player.vy = -jumpForce;
    player.onGround = false;
    qaKey("KeyP");
    const pausedInAir = gameState === "paused";
    qaKey("KeyP");
    check("Edge Case: P in the middle of a jump pauses, and the jump goes on after",
      pausedInAir && gameState === "play" && player.vy === -jumpForce);
    gameState = "door";
    qaKey("KeyP");
    check("Edge Case: P inside the gate doesn't stop the gate", gameState === "door");
    gameState = "play";
    // Edge Case 3: buying with no coins
    coinCount = 0;
    ownedWeapons.length = 0;
    currentWeapon = null;
    check("Edge Case: no coins, so you can't buy a weapon",
      !buyOrEquipWeapon(0) && coinCount === 0 && ownedWeapons.length === 0 && currentWeapon === null);
    coinCount = weapons[0].price;
    check("Edge Case: exactly enough coins buys it, and coins go to 0 (not below)",
      buyOrEquipWeapon(0) && coinCount === 0);
    // Edge Case 4: dying again and again, then Restart
    for (let i = 0; i < 3; i++) {
      coinCount = 12; score = 300; playerHearts = 0;
      ownedWeapons.push(weapons[1]);
      player.x = 3000;
      gameState = "gameover";
      qaKey("Enter");
    }
    check("Edge Case: after dying 3 times, Restart brings everything back to the start",
      gameState === "play" && coinCount === 0 && score === 0 && playerHearts === MAX_HEARTS &&
      ownedWeapons.length === 0 && player.x === START_X && currentLevel === 1);
    score = qaScore;
    scorePops.length = 0;
    chest.opened = qaChest.opened;
    chest.openTimer = qaChest.openTimer;
    shieldTimer = qaShield;
    heartPickups.forEach((h, i) => h.taken = qaTaken[i]);
    currentLevel = savedLevel;

    // Lesson 15: the game is split into 3 files (index.html, style.css, game.js)
    check("Split: the game code comes from game.js",
      document.querySelector('script[src="game.js"]') !== null);
    check("Split: the look comes from style.css (body is dark)",
      document.querySelector('link[href="style.css"]') !== null &&
      getComputedStyle(document.body).backgroundColor === "rgb(34, 34, 34)");

    // Put everything back
    Object.assign(player, savedPlayer);
    Object.assign(keys, savedKeys);
    cameraX = savedCameraX;
    ({ playerHearts, hitsTaken, timesOut, jumpsCount, guardHits, endingTimer } = savedStats);
    journey.length = 0;
    journey.push(...savedJourney);
    hitSpots.length = 0;
    hitSpots.push(...savedHitSpots);
    gameState = savedState;
    timerFrames = savedTimer;
    coinCount = savedCoinCount;
    coins.forEach((c, i) => c.collected = savedCollected[i]);
    ownedWeapons.length = 0;
    ownedWeapons.push(...savedOwned);
    currentWeapon = savedWeapon;
    knights.forEach((k, i) => Object.assign(k, savedKnights[i]));
    Object.assign(friend, savedFriend);
    Object.assign(jail, savedJail);
    messageTimer = 0;
    gameState = savedState;
    timerFrames = savedTimer;
    hitFlash = 0;
    confetti.length = 0;
    fireworkSparks.length = 0;

    // Lesson 3: debugging. A typo in a name (like "updatePlayr") freezes the game,
    // so check that every function the game loop calls really exists
    const loopFunctions = [updatePlayer, moveObstacles, checkHits,
      collectCoins, updateAttack, updateKnights, updateBat, updateChestAndShield, collectHeartPickups, updateJailAndFriend, checkFinish];
    check("All game loop functions exist (no typos)",
      loopFunctions.every(f => typeof f === "function"));
    check("jumpForce is a number (no typo)", typeof jumpForce === "number");

    // Lesson 12: the start screen, and the slime falls from the sky
    currentLevel = 1;
    gameState = "start";
    handleKeyDown({ code: "ArrowRight", preventDefault() {} });
    check("The game waits on the start screen until we press Start", gameState === "start" && !keys.right);
    handleKeyDown({ code: "Enter", preventDefault() {} });
    check("Enter on the start screen starts the game", gameState === "play");
    check("After Start, the slime is up in the sky", player.y < 0 && !player.onGround);
    dustParticles.length = 0;
    for (let i = 0; i < 120 && !player.onGround; i++) updatePlayer();
    check("The slime falls from the sky and lands on the ground",
      player.onGround && player.y + player.height === GROUND_TOP && player.x === START_X);
    const skyDust = dustParticles.length;
    dustParticles.length = 0;
    spawnDust(100, GROUND_TOP, 10); // the dust of a normal jump
    check("A higher fall makes a bigger dust cloud", skyDust > dustParticles.length * 1.5);
    dustParticles.length = 0;
    currentLevel = savedLevel;
    Object.assign(player, savedPlayer);
    Object.assign(keys, savedKeys);
    gameState = savedState;

    // Lesson 12: pause
    const pressKey = code => handleKeyDown({ code: code, preventDefault() {} });
    gameState = "play";
    keys.right = true;
    pressKey("KeyP");
    check("P pauses the game", gameState === "paused" && !keys.right);
    pressKey("ArrowRight");
    pressKey("KeyX");
    check("During a pause, the slime can't move or attack", !keys.right && player.attackTimer === 0);
    pressKey("KeyP");
    check("P again continues the game", gameState === "play");
    gameState = "gameover";
    pressKey("KeyP");
    check("P doesn't pause the Game Over screen", gameState === "gameover");

    // Lesson 12: mute
    const savedMuted = playerMuted;
    const savedMutedText = localStorage.getItem("slimeMuted");
    playerMuted = false;
    check("With the sound on, sounds can play", canPlaySound(false));
    pressKey("KeyM");
    check("M turns the sound off", playerMuted && !canPlaySound(false));
    check("The browser remembers that the sound is off", localStorage.getItem("slimeMuted") === "yes");
    pressKey("KeyM");
    check("M again turns the sound back on", !playerMuted && canPlaySound(false));
    gameState = "start";
    pressKey("KeyM");
    check("On the start screen you can't mute", !playerMuted && !isMuteButtonShown());
    playerMuted = savedMuted;
    if (savedMutedText === null) localStorage.removeItem("slimeMuted");
    else localStorage.setItem("slimeMuted", savedMutedText);

    // Noam's change: no weapons in the first shop, and no bat
    openShop("skins");
    pressKey("Tab");
    check("The first shop sells only skins", shopTab === "skins" && shopTabs().length === 1);
    openShop("weapons");
    check("The weapon shop still sells weapons", shopTab === "weapons" && shopTabs().includes("weapons"));
    batInGame = savedBatInGame;
    check("The bat is not in the game", !batInGame);
    Object.assign(keys, savedKeys);
    gameState = savedState;

    // Lesson 13: touch screen and scaling
    const middle = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    const touchLevel = currentLevel;
    currentLevel = 1;
    gameState = "play";
    holdTouchButtons([middle(touchButtons.right), middle(touchButtons.jump)]);
    check("Two fingers work together: right + jump", keys.right && keys.jump && !keys.left);
    holdTouchButtons([middle(touchButtons.left)]);
    check("The left touch button goes left", keys.left && !keys.right && !keys.jump);
    holdTouchButtons([]);
    check("Lifting the fingers stops the slime", !keys.left && !keys.right && !keys.jump);
    currentWeapon = weapons[0];
    player.attackTimer = 0;
    tapWhilePlaying(middle(touchButtons.attack));
    check("The sword touch button attacks", player.attackTimer > 0);
    player.attackTimer = 0;
    currentWeapon = savedWeapon;
    tapWhilePlaying(middle(pauseButton));
    check("Touching the pause button pauses", gameState === "paused");
    holdTouchButtons([middle(touchButtons.right)]);
    check("During a pause the touch buttons do nothing", !keys.right);
    gameState = "play";
    cameraX = 0;
    player.y = GROUND_TOP - player.height;
    player.onGround = true;
    player.x = SHOP_X + SHOP_WIDTH + 200;
    const stallPoint = { x: SHOP_X + SHOP_WIDTH / 2, y: GROUND_TOP - 100 };
    tapWhilePlaying(stallPoint);
    check("Touching the stall from far away doesn't open the shop", gameState === "play");
    player.x = SHOP_X + SHOP_WIDTH / 2;
    tapWhilePlaying(stallPoint);
    check("Touching the stall when near it opens the shop", gameState === "shop");
    const halfSize = screenToGame(110, 70, { left: 10, top: 20, width: 400, height: 225 });
    check("Scaling: touches are right on a small screen too", halfSize.x === 200 && halfSize.y === 100);
    const shownBox = canvas.getBoundingClientRect();
    check("Scaling: the whole game fits the width of the screen", shownBox.width <= document.documentElement.clientWidth + 1);
    currentLevel = touchLevel;
    cameraX = savedCameraX;
    messageTimer = 0;
    Object.assign(player, savedPlayer);
    Object.assign(keys, savedKeys);
    gameState = savedState;

    // Lesson 11: anti-cheat. The game's variables are hidden from the Console
    check("The Console can't reach the game's variables (Scope)",
      window.player === undefined && window.gameLoop === undefined && window.addScore === undefined);
    check("Typing score = 999999 in the Console doesn't change the real score",
      (function () { const before = score; window.score = 999999; const same = score === before; delete window.score; return same; })());
    check("runTests() still works from the Console", typeof window.runTests === "function");

    // Lesson 11: the high score and its Checksum
    localStorage.removeItem(HIGH_SCORE_KEY);
    localStorage.removeItem(CHECKSUM_KEY);
    check("No saved high score: starts from 0, and nobody cheated", loadHighScore() && highScore === 0);
    const scoreBeforeHigh = score;
    score = 0;
    addScore(50, 0, 0);
    check("A new best score becomes the high score", highScore === 50);
    score = 0;
    addScore(10, 0, 0);
    check("A lower score doesn't change the high score", highScore === 50);
    highScore = 0;
    check("The high score is remembered after closing the game", loadHighScore() && highScore === 50);
    localStorage.setItem(HIGH_SCORE_KEY, "999999"); // a cheater!
    check("A fake high score is caught (wrong Checksum) and goes back to 0", !loadHighScore() && highScore === 0);
    check("After catching a cheater, the saved high score is clean", loadHighScore() && highScore === 0);
    localStorage.setItem(HIGH_SCORE_KEY, "banana");
    check("A high score that isn't a number is caught too", !loadHighScore() && highScore === 0);
    score = scoreBeforeHigh;
    scorePops.length = 0;
    // Put the player's real high score back
    highScore = savedHighScore;
    if (savedHighScoreText === null) localStorage.removeItem(HIGH_SCORE_KEY);
    else localStorage.setItem(HIGH_SCORE_KEY, savedHighScoreText);
    if (savedChecksumText === null) localStorage.removeItem(CHECKSUM_KEY);
    else localStorage.setItem(CHECKSUM_KEY, savedChecksumText);

    soundsMuted = false; // sounds back on for the game
    console.log("Done: " + passed + " passed, " + failed + " failed");
  }

  // The only door out of the IIFE: the tests, so we can still type runTests() in the Console
  window.runTests = runTests;
})();
