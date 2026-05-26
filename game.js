const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const restartBtn = document.getElementById("restartBtn");

const playerHpText = document.getElementById("playerHp");
const enemyHpText = document.getElementById("enemyHp");
const playerBar = document.getElementById("playerBar");
const enemyBar = document.getElementById("enemyBar");
const statusLine = document.getElementById("statusLine");

const TAU = Math.PI * 2;
const ARENA_SIZE = 900;
const FOV = Math.PI / 2.4;
const MAX_VIEW_DISTANCE = 1200;
const BALANCE = {
  playerDamageMin: 18,
  playerDamageMax: 28,
  enemyDamageMin: 7,
  enemyDamageMax: 12,
  playerShotAngleTolerance: 0.18,
  enemyShotAngleTolerance: 0.09,
  playerCooldown: 0.38,
  enemyCooldown: 0.82,
  enemyTurnRate: 1.05,
  enemyMoveSpeed: 118,
  enemyFireChanceScale: 0.38
};

const keys = {
  ArrowLeft: false,
  ArrowRight: false,
  ArrowUp: false,
  ArrowDown: false,
  Space: false
};

const player = {
  x: 200,
  y: 200,
  angle: 0,
  hp: 100,
  fireCooldown: 0
};

const enemy = {
  x: 700,
  y: 700,
  angle: Math.PI,
  hp: 100,
  fireCooldown: 0,
  strafeTimer: 0,
  strafeDir: 1
};

let gameOver = false;
let lastTime = performance.now();
let timeSinceStatus = 0;
let flashTimer = 0;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeAngle(angle) {
  let a = angle % TAU;
  if (a < -Math.PI) {
    a += TAU;
  } else if (a > Math.PI) {
    a -= TAU;
  }
  return a;
}

function distance(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.hypot(dx, dy);
}

function updateHud() {
  playerHpText.textContent = `${Math.max(0, Math.round(player.hp))}`;
  enemyHpText.textContent = `${Math.max(0, Math.round(enemy.hp))}`;
  playerBar.style.width = `${clamp(player.hp, 0, 100)}%`;
  enemyBar.style.width = `${clamp(enemy.hp, 0, 100)}%`;
}

function setStatus(text) {
  statusLine.textContent = text;
}

function shoot(shooter, target, shooterName) {
  if (shooter.fireCooldown > 0 || gameOver) {
    return;
  }

  const isPlayer = shooterName === "Player";
  shooter.fireCooldown = isPlayer ? BALANCE.playerCooldown : BALANCE.enemyCooldown;

  const dx = target.x - shooter.x;
  const dy = target.y - shooter.y;
  const targetAngle = Math.atan2(dy, dx);
  const angleDiff = Math.abs(normalizeAngle(targetAngle - shooter.angle));
  const dist = Math.hypot(dx, dy);
  const angleTolerance = isPlayer
    ? BALANCE.playerShotAngleTolerance
    : BALANCE.enemyShotAngleTolerance;

  if (angleDiff < angleTolerance && dist < 650) {
    const damage = isPlayer
      ? BALANCE.playerDamageMin + Math.random() * (BALANCE.playerDamageMax - BALANCE.playerDamageMin)
      : BALANCE.enemyDamageMin + Math.random() * (BALANCE.enemyDamageMax - BALANCE.enemyDamageMin);
    target.hp = clamp(target.hp - damage, 0, 100);
    flashTimer = 0.08;

    if (isPlayer) {
      setStatus(`Hit! Enemy took ${Math.round(damage)} damage.`);
    } else {
      setStatus(`You've been hit for ${Math.round(damage)} damage!`);
    }
    updateHud();
  } else if (shooterName === "Player") {
    setStatus("Missed shot.");
  }
}

function handlePlayerInput(dt) {
  const rotateSpeed = 1.8;
  const moveSpeed = 210;

  if (keys.ArrowLeft) {
    player.angle -= rotateSpeed * dt;
  }
  if (keys.ArrowRight) {
    player.angle += rotateSpeed * dt;
  }

  const forward = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
  if (forward !== 0) {
    player.x += Math.cos(player.angle) * moveSpeed * dt * forward;
    player.y += Math.sin(player.angle) * moveSpeed * dt * forward;
  }

  player.x = clamp(player.x, 30, ARENA_SIZE - 30);
  player.y = clamp(player.y, 30, ARENA_SIZE - 30);

  if (keys.Space) {
    shoot(player, enemy, "Player");
  }
}

function runEnemyAI(dt) {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  const targetAngle = Math.atan2(dy, dx);

  let diff = normalizeAngle(targetAngle - enemy.angle);
  enemy.angle += clamp(diff, -BALANCE.enemyTurnRate * dt, BALANCE.enemyTurnRate * dt);

  enemy.strafeTimer -= dt;
  if (enemy.strafeTimer <= 0) {
    enemy.strafeDir *= -1;
    enemy.strafeTimer = 1.1 + Math.random() * 1.1;
  }

  const moveSpeed = BALANCE.enemyMoveSpeed;
  if (dist > 260) {
    enemy.x += Math.cos(enemy.angle) * moveSpeed * dt;
    enemy.y += Math.sin(enemy.angle) * moveSpeed * dt;
  } else if (dist < 150) {
    enemy.x -= Math.cos(enemy.angle) * moveSpeed * dt;
    enemy.y -= Math.sin(enemy.angle) * moveSpeed * dt;
  }

  const strafeAngle = enemy.angle + (Math.PI / 2) * enemy.strafeDir;
  enemy.x += Math.cos(strafeAngle) * moveSpeed * 0.4 * dt;
  enemy.y += Math.sin(strafeAngle) * moveSpeed * 0.4 * dt;

  enemy.x = clamp(enemy.x, 30, ARENA_SIZE - 30);
  enemy.y = clamp(enemy.y, 30, ARENA_SIZE - 30);

  if (Math.abs(diff) < 0.12 && dist < 560 && Math.random() < BALANCE.enemyFireChanceScale * dt * 8) {
    shoot(enemy, player, "Enemy");
  }
}

function drawBackground() {
  const w = canvas.width;
  const h = canvas.height;
  const horizon = h * 0.5;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#4d6189");
  sky.addColorStop(1, "#263656");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon);

  const floor = ctx.createLinearGradient(0, horizon, 0, h);
  floor.addColorStop(0, "#393f57");
  floor.addColorStop(1, "#202633");
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, w, h - horizon);
}

function projectPoint(worldX, worldY) {
  const dx = worldX - player.x;
  const dy = worldY - player.y;
  const dist = Math.hypot(dx, dy);
  const ang = normalizeAngle(Math.atan2(dy, dx) - player.angle);

  if (Math.abs(ang) > FOV * 0.72 || dist < 10 || dist > MAX_VIEW_DISTANCE) {
    return null;
  }

  const normalizedX = ang / (FOV / 2);
  const screenX = (normalizedX * 0.5 + 0.5) * canvas.width;
  return { screenX, dist };
}

function drawArenaWalls() {
  const corners = [
    { x: 0, y: 0 },
    { x: ARENA_SIZE, y: 0 },
    { x: ARENA_SIZE, y: ARENA_SIZE },
    { x: 0, y: ARENA_SIZE }
  ];

  for (let i = 0; i < corners.length; i += 1) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    const pa = projectPoint(a.x, a.y);
    const pb = projectPoint(b.x, b.y);
    if (!pa && !pb) {
      continue;
    }

    const a2 = pa || { screenX: pb.screenX, dist: pb.dist };
    const b2 = pb || { screenX: pa.screenX, dist: pa.dist };
    const midDist = (a2.dist + b2.dist) * 0.5;
    const wallHeight = clamp((80000 / midDist), 35, canvas.height * 0.8);
    const yTop = canvas.height * 0.5 - wallHeight * 0.5;
    const alpha = clamp(1 - midDist / 1400, 0.18, 0.8);

    ctx.fillStyle = `rgba(121, 144, 204, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(a2.screenX, yTop);
    ctx.lineTo(b2.screenX, yTop);
    ctx.lineTo(b2.screenX, yTop + wallHeight);
    ctx.lineTo(a2.screenX, yTop + wallHeight);
    ctx.closePath();
    ctx.fill();
  }
}

function drawEnemy() {
  const p = projectPoint(enemy.x, enemy.y);
  if (!p) {
    return;
  }
  const spriteH = clamp(9000 / p.dist, 18, canvas.height * 0.52);
  const spriteW = spriteH * 0.5;
  const x = p.screenX - spriteW / 2;
  const y = canvas.height * 0.5 - spriteH * 0.65;
  const shade = clamp(1 - p.dist / 1200, 0.35, 1);
  const pulse = 0.7 + Math.sin(performance.now() * 0.01) * 0.25;

  // Legs
  const legW = spriteW * 0.22;
  const legH = spriteH * 0.34;
  const legY = y + spriteH * 0.66;
  ctx.fillStyle = `rgba(65, 18, 18, ${0.95 * shade})`;
  ctx.fillRect(x + spriteW * 0.16, legY, legW, legH);
  ctx.fillRect(x + spriteW * 0.62, legY, legW, legH);

  // Torso armor
  const torsoX = x + spriteW * 0.11;
  const torsoY = y + spriteH * 0.32;
  const torsoW = spriteW * 0.78;
  const torsoH = spriteH * 0.43;
  ctx.fillStyle = `rgba(170, 44, 44, ${0.95 * shade})`;
  ctx.fillRect(torsoX, torsoY, torsoW, torsoH);

  // Shoulder pads
  ctx.fillStyle = `rgba(112, 24, 24, ${0.95 * shade})`;
  ctx.fillRect(x + spriteW * 0.02, y + spriteH * 0.35, spriteW * 0.16, spriteH * 0.12);
  ctx.fillRect(x + spriteW * 0.82, y + spriteH * 0.35, spriteW * 0.16, spriteH * 0.12);

  // Chest plate detail
  const chestGrad = ctx.createLinearGradient(torsoX, torsoY, torsoX, torsoY + torsoH);
  chestGrad.addColorStop(0, `rgba(245, 85, 85, ${0.95 * shade})`);
  chestGrad.addColorStop(1, `rgba(115, 24, 24, ${0.95 * shade})`);
  ctx.fillStyle = chestGrad;
  ctx.fillRect(x + spriteW * 0.24, y + spriteH * 0.38, spriteW * 0.52, spriteH * 0.2);
  ctx.fillStyle = `rgba(245, 164, 66, ${0.7 * shade * pulse})`;
  ctx.fillRect(x + spriteW * 0.44, y + spriteH * 0.46, spriteW * 0.12, spriteH * 0.06);

  // Helmet
  const headX = x + spriteW * 0.26;
  const headY = y + spriteH * 0.1;
  const headW = spriteW * 0.48;
  const headH = spriteH * 0.25;
  ctx.fillStyle = `rgba(140, 36, 36, ${0.96 * shade})`;
  ctx.fillRect(headX, headY, headW, headH);
  ctx.fillStyle = `rgba(70, 14, 14, ${0.95 * shade})`;
  ctx.fillRect(headX, headY + headH * 0.72, headW, headH * 0.28);

  // Glowing visor
  ctx.fillStyle = `rgba(255, 232, 127, ${0.75 * pulse * shade})`;
  ctx.fillRect(headX + headW * 0.12, headY + headH * 0.34, headW * 0.76, headH * 0.18);
  ctx.fillStyle = `rgba(255, 255, 208, ${0.5 * pulse * shade})`;
  ctx.fillRect(headX + headW * 0.2, headY + headH * 0.36, headW * 0.22, headH * 0.12);

  // Arms
  ctx.fillStyle = `rgba(108, 23, 23, ${0.92 * shade})`;
  ctx.fillRect(x + spriteW * 0.04, y + spriteH * 0.46, spriteW * 0.14, spriteH * 0.28);
  ctx.fillRect(x + spriteW * 0.82, y + spriteH * 0.46, spriteW * 0.14, spriteH * 0.28);

  // Weapon (enemy right hand)
  const gunX = x + spriteW * 0.87;
  const gunY = y + spriteH * 0.53;
  const gunW = spriteW * 0.34;
  const gunH = spriteH * 0.08;
  ctx.fillStyle = `rgba(48, 54, 76, ${0.95 * shade})`;
  ctx.fillRect(gunX, gunY, gunW, gunH);
  ctx.fillStyle = `rgba(26, 31, 43, ${0.95 * shade})`;
  ctx.fillRect(gunX + gunW * 0.2, gunY + gunH, gunW * 0.2, gunH * 0.85);
  ctx.fillStyle = `rgba(255, 105, 86, ${0.65 * pulse * shade})`;
  ctx.fillRect(gunX + gunW * 0.86, gunY + gunH * 0.2, gunW * 0.14, gunH * 0.6);

  // Subtle outline for readability
  ctx.strokeStyle = `rgba(30, 7, 7, ${0.85 * shade})`;
  ctx.lineWidth = Math.max(1, spriteH * 0.02);
  ctx.strokeRect(x + spriteW * 0.11, y + spriteH * 0.32, spriteW * 0.78, spriteH * 0.43);
  ctx.strokeRect(headX, headY, headW, headH);

  const hpRatio = clamp(enemy.hp / 100, 0, 1);
  ctx.fillStyle = "#1b2238";
  ctx.fillRect(x, y - 11, spriteW, 5);
  ctx.fillStyle = "#ff6363";
  ctx.fillRect(x, y - 11, spriteW * hpRatio, 5);
}

function drawWeaponAndCrosshair() {
  const w = canvas.width;
  const h = canvas.height;

  ctx.strokeStyle = "rgba(230, 240, 255, 0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 12, h / 2);
  ctx.lineTo(w / 2 + 12, h / 2);
  ctx.moveTo(w / 2, h / 2 - 12);
  ctx.lineTo(w / 2, h / 2 + 12);
  ctx.stroke();

  ctx.fillStyle = "rgba(35, 42, 58, 0.95)";
  ctx.fillRect(w * 0.35, h * 0.78, w * 0.3, h * 0.25);
  ctx.fillStyle = "rgba(85, 98, 130, 0.95)";
  ctx.fillRect(w * 0.48, h * 0.66, w * 0.09, h * 0.2);
}

function drawMinimap() {
  const size = 135;
  const pad = 14;
  const mapX = canvas.width - size - pad;
  const mapY = pad;
  const scale = size / ARENA_SIZE;

  ctx.fillStyle = "rgba(10, 16, 30, 0.72)";
  ctx.fillRect(mapX, mapY, size, size);
  ctx.strokeStyle = "rgba(121, 140, 202, 0.9)";
  ctx.strokeRect(mapX, mapY, size, size);

  ctx.fillStyle = "#4cf2a4";
  ctx.beginPath();
  ctx.arc(mapX + player.x * scale, mapY + player.y * scale, 4, 0, TAU);
  ctx.fill();

  ctx.fillStyle = "#ff7b6a";
  ctx.beginPath();
  ctx.arc(mapX + enemy.x * scale, mapY + enemy.y * scale, 4, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = "#a8ffd8";
  ctx.beginPath();
  ctx.moveTo(mapX + player.x * scale, mapY + player.y * scale);
  ctx.lineTo(
    mapX + (player.x + Math.cos(player.angle) * 45) * scale,
    mapY + (player.y + Math.sin(player.angle) * 45) * scale
  );
  ctx.stroke();
}

function drawHudOverlay() {
  const panelW = canvas.width * 0.58;
  const panelH = 68;
  const x = canvas.width * 0.21;
  const y = canvas.height - panelH - 14;
  const playerRatio = clamp(player.hp / 100, 0, 1);
  const enemyRatio = clamp(enemy.hp / 100, 0, 1);
  const weaponReady = player.fireCooldown <= 0;
  const cooldownRatio = weaponReady
    ? 1
    : clamp(1 - player.fireCooldown / BALANCE.playerCooldown, 0, 1);

  ctx.fillStyle = "rgba(11, 16, 28, 0.76)";
  ctx.fillRect(x, y, panelW, panelH);
  ctx.strokeStyle = "rgba(110, 133, 196, 0.95)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, panelW, panelH);

  const barW = panelW * 0.36;
  const barH = 12;

  ctx.fillStyle = "rgba(38, 45, 69, 0.95)";
  ctx.fillRect(x + 18, y + 20, barW, barH);
  ctx.fillStyle = "#42e39e";
  ctx.fillRect(x + 18, y + 20, barW * playerRatio, barH);
  ctx.fillStyle = "#d9e3ff";
  ctx.font = "bold 14px Segoe UI";
  ctx.fillText(`HP ${Math.round(player.hp)}`, x + 18, y + 14);

  const enemyX = x + panelW - barW - 18;
  ctx.fillStyle = "rgba(38, 45, 69, 0.95)";
  ctx.fillRect(enemyX, y + 20, barW, barH);
  ctx.fillStyle = "#ff6f6f";
  ctx.fillRect(enemyX, y + 20, barW * enemyRatio, barH);
  ctx.fillStyle = "#ffd6d6";
  ctx.fillText(`ENEMY ${Math.round(enemy.hp)}`, enemyX, y + 14);

  const midX = x + panelW * 0.5;
  const chargeW = panelW * 0.2;
  ctx.fillStyle = "rgba(26, 33, 54, 0.95)";
  ctx.fillRect(midX - chargeW / 2, y + 19, chargeW, 14);
  ctx.fillStyle = weaponReady ? "#79c7ff" : "#5d74cf";
  ctx.fillRect(midX - chargeW / 2, y + 19, chargeW * cooldownRatio, 14);
  ctx.fillStyle = weaponReady ? "#cbe8ff" : "#aebfed";
  ctx.font = "12px Segoe UI";
  ctx.fillText(weaponReady ? "WEAPON READY" : "RECHARGING", midX - 38, y + 48);
  ctx.fillStyle = "rgba(204, 216, 255, 0.75)";
  ctx.fillText("ARROWS MOVE/AIM   SPACE SHOOT", midX - 82, y + 62);
}

function render() {
  drawBackground();
  drawArenaWalls();
  drawEnemy();
  drawWeaponAndCrosshair();
  drawMinimap();
  drawHudOverlay();

  if (flashTimer > 0) {
    ctx.fillStyle = "rgba(255, 90, 90, 0.22)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function endGame(playerWon) {
  gameOver = true;
  overlay.classList.remove("hidden");
  overlayTitle.textContent = playerWon ? "You Win!" : "You Were Defeated";
  overlayText.textContent = playerWon
    ? "Enemy eliminated. Nice shooting."
    : "The opponent took you down.";
  setStatus(playerWon ? "Victory! Press Play Again." : "Defeat. Press Play Again.");
}

function update(dt) {
  if (gameOver) {
    return;
  }

  player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  enemy.fireCooldown = Math.max(0, enemy.fireCooldown - dt);
  flashTimer = Math.max(0, flashTimer - dt);

  handlePlayerInput(dt);
  runEnemyAI(dt);

  if (enemy.hp <= 0) {
    endGame(true);
  } else if (player.hp <= 0) {
    endGame(false);
  }

  timeSinceStatus += dt;
  if (timeSinceStatus > 3.4 && !gameOver) {
    const dist = distance(player.x, player.y, enemy.x, enemy.y);
    setStatus(
      dist < 220
        ? "Enemy very close! Keep moving."
        : "Track the enemy on your minimap and line up shots."
    );
    timeSinceStatus = 0;
  }
}

function gameLoop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.033);
  lastTime = now;
  update(dt);
  render();
  requestAnimationFrame(gameLoop);
}

function resetGame() {
  player.x = 170;
  player.y = 170;
  player.angle = 0;
  player.hp = 100;
  player.fireCooldown = 0;

  enemy.x = 730;
  enemy.y = 730;
  enemy.angle = Math.PI;
  enemy.hp = 100;
  enemy.fireCooldown = 0;
  enemy.strafeTimer = 0;
  enemy.strafeDir = 1;

  gameOver = false;
  overlay.classList.add("hidden");
  setStatus("Round in progress...");
  updateHud();
}

function onKeyChange(event, isDown) {
  const key = event.code;
  if (!(key in keys)) {
    return;
  }
  event.preventDefault();
  keys[key] = isDown;
}

window.addEventListener("keydown", (event) => onKeyChange(event, true));
window.addEventListener("keyup", (event) => onKeyChange(event, false));

restartBtn.addEventListener("click", resetGame);

updateHud();
setStatus("Round in progress...");
requestAnimationFrame((now) => {
  lastTime = now;
  gameLoop(now);
});
