const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const messageEl = document.getElementById('message');
const restartButton = document.getElementById('restartButton');

const TILE_SIZE = 40;
const COLS = 20;
const ROWS = 16;
const WIDTH = TILE_SIZE * COLS;
const HEIGHT = TILE_SIZE * ROWS;
const FOV = Math.PI / 3;
const NUM_RAYS = 160;
const MAX_DEPTH = 16;
const PROJ_PLANE = (WIDTH / 2) / Math.tan(FOV / 2);
canvas.width = WIDTH;
canvas.height = HEIGHT;
canvas.tabIndex = 0;
canvas.style.outline = 'none';
canvas.focus();
canvas.addEventListener('click', () => canvas.focus());

const layers = [
  '####################',
  '#......#...........#',
  '#.####.#.########..#',
  '#.#....#.#......#..#',
  '#.#.####.#.####.#..#',
  '#.#......#....#.#..#',
  '#.#.##########.#...#',
  '#.#.............#..#',
  '#.#.##########.#...#',
  '#.#..............#.#',
  '#.##############.#.#',
  '#........#.......#.#',
  '####.###.#.#####.#.#',
  '#....#...#.....#...#',
  '#.##.########.#.##.#',
  '####################'
];

const map = layers.map(row => row.split('').map(tile => ({
  type: tile === '#' ? 'wall' : 'street'
})));

const state = {
  player: { x: 2, y: 2, dir: 0 },
  enemies: [],
  gameOver: false,
  tick: 0,
};

const directions = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

function resetLevel() {
  state.player = { x: 2, y: 2, dir: 0 };
  state.enemies = [
    { x: 10, y: 8, color: '#9b59b6', mode: 'chase' }
  ];
  state.gameOver = false;
  messageEl.textContent = '';
}

function setRestartVisible(visible) {
  restartButton.style.display = visible ? 'block' : 'none';
}

function startGame() {
  resetLevel();
  messageEl.textContent = 'Click on the game area and use arrow keys: Up/Down to move, Left/Right to turn.';
  setRestartVisible(false);
}

function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

function isStreet(x, y) {
  return inBounds(x, y) && map[y][x].type === 'street';
}

function getDirVector(direction) {
  const vec = [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 }
  ];
  return vec[((direction % 4) + 4) % 4];
}

function getPlayerAngle() {
  return state.player.dir * (Math.PI / 2);
}

function castRay(angle) {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  let mapX = Math.floor(state.player.x + 0.5);
  let mapY = Math.floor(state.player.y + 0.5);

  const deltaDistX = Math.abs(dirX < 1e-6 ? 1e6 : 1 / dirX);
  const deltaDistY = Math.abs(dirY < 1e-6 ? 1e6 : 1 / dirY);

  let stepX;
  let stepY;
  let sideDistX;
  let sideDistY;

  if (dirX < 0) {
    stepX = -1;
    sideDistX = (state.player.x + 0.5 - mapX) * deltaDistX;
  } else {
    stepX = 1;
    sideDistX = (mapX + 1.0 - state.player.x - 0.5) * deltaDistX;
  }
  if (dirY < 0) {
    stepY = -1;
    sideDistY = (state.player.y + 0.5 - mapY) * deltaDistY;
  } else {
    stepY = 1;
    sideDistY = (mapY + 1.0 - state.player.y - 0.5) * deltaDistY;
  }

  let hit = false;
  let side = 0;
  let distance = 0;

  while (!hit && distance < MAX_DEPTH) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaDistX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaDistY;
      mapY += stepY;
      side = 1;
    }
    if (!inBounds(mapX, mapY) || map[mapY][mapX].type === 'wall') {
      hit = true;
    }
  }

  if (!hit) {
    return { distance: MAX_DEPTH, side };
  }

  if (side === 0) {
    distance = (mapX - state.player.x - 0.5 + (1 - stepX) / 2) / dirX;
  } else {
    distance = (mapY - state.player.y - 0.5 + (1 - stepY) / 2) / dirY;
  }
  return { distance: Math.abs(distance), side };
}

function getEnemyDirection(enemy) {
  const dx = state.player.x - enemy.x;
  const dy = state.player.y - enemy.y;
  if (enemy.mode === 'patrol') {
    return [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }][state.tick % 4];
  }
  if (Math.abs(dx) > Math.abs(dy)) {
    return { x: Math.sign(dx), y: 0 };
  }
  return { x: 0, y: Math.sign(dy) };
}

function moveEnemies() {
  state.enemies.forEach(enemy => {
    const direction = getEnemyDirection(enemy);
    if (isStreet(enemy.x + direction.x, enemy.y + direction.y)) {
      enemy.dir = direction;
    } else {
      const valid = Object.values(directions).filter(d => isStreet(enemy.x + d.x, enemy.y + d.y));
      enemy.dir = valid[Math.floor(Math.random() * valid.length)] || { x: 0, y: 0 };
    }
    if (isStreet(enemy.x + enemy.dir.x, enemy.y + enemy.dir.y)) {
      enemy.x += enemy.dir.x;
      enemy.y += enemy.dir.y;
    }
  });
}

function collectGoals() {
  // no goals in the single-room demo
}

function checkCollisions() {
  for (const enemy of state.enemies) {
    if (enemy.x === state.player.x && enemy.y === state.player.y) {
      state.player = { x: 2, y: 2, dir: 0 };
      messageEl.textContent = 'You were caught! Restart to try again.';
      state.gameOver = true;
      setRestartVisible(true);
      break;
    }
  }
}

function drawMiniMap() {
  const mapScale = 10;
  const mapWidth = COLS * mapScale;
  const mapHeight = ROWS * mapScale;
  const xOffset = WIDTH - mapWidth - 16;
  const yOffset = 16;

  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(xOffset - 8, yOffset - 8, mapWidth + 16, mapHeight + 16);
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1;
  ctx.strokeRect(xOffset - 8, yOffset - 8, mapWidth + 16, mapHeight + 16);

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const tile = map[y][x];
      ctx.fillStyle = tile.type === 'wall' ? 'rgba(220,220,220,0.2)' : 'rgba(10,10,10,0.55)';
      ctx.fillRect(xOffset + x * mapScale, yOffset + y * mapScale, mapScale, mapScale);
    }
  }

  ctx.fillStyle = '#32cd32';
  ctx.fillRect(xOffset + state.player.x * mapScale + 2, yOffset + state.player.y * mapScale + 2, 6, 6);
  const angle = getPlayerAngle();
  ctx.strokeStyle = '#32cd32';
  ctx.beginPath();
  ctx.moveTo(xOffset + state.player.x * mapScale + 5, yOffset + state.player.y * mapScale + 5);
  ctx.lineTo(xOffset + state.player.x * mapScale + 5 + Math.cos(angle) * 12, yOffset + state.player.y * mapScale + 5 + Math.sin(angle) * 12);
  ctx.stroke();

  state.enemies.forEach(enemy => {
    ctx.fillStyle = '#9b59b6';
    ctx.fillRect(xOffset + enemy.x * mapScale + 2, yOffset + enemy.y * mapScale + 2, 6, 6);
  });
}

function drawAvatarView() {
  const armColor = '#32cd32';
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = armColor;

  const leftStartX = WIDTH * 0.35;
  const rightStartX = WIDTH * 0.65;
  const armTopY = HEIGHT * 0.58;
  const handY = HEIGHT * 0.84;

  ctx.beginPath();
  ctx.moveTo(leftStartX, armTopY);
  ctx.lineTo(WIDTH * 0.25, handY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(rightStartX, armTopY);
  ctx.lineTo(WIDTH * 0.75, handY);
  ctx.stroke();

  ctx.fillStyle = armColor;
  ctx.beginPath();
  ctx.arc(WIDTH * 0.25, handY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(WIDTH * 0.75, handY, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(50, 205, 50, 0.25)';
  ctx.beginPath();
  ctx.moveTo(WIDTH * 0.4, HEIGHT * 0.74);
  ctx.lineTo(WIDTH * 0.6, HEIGHT * 0.74);
  ctx.lineTo(WIDTH * 0.58, HEIGHT * 0.86);
  ctx.lineTo(WIDTH * 0.42, HEIGHT * 0.86);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(WIDTH / 2 - 10, HEIGHT / 2);
  ctx.lineTo(WIDTH / 2 + 10, HEIGHT / 2);
  ctx.moveTo(WIDTH / 2, HEIGHT / 2 - 10);
  ctx.lineTo(WIDTH / 2, HEIGHT / 2 + 10);
  ctx.stroke();
}

function renderFirstPerson() {
  const skyGradient = ctx.createLinearGradient(0, 0, 0, HEIGHT / 2);
  skyGradient.addColorStop(0, '#222');
  skyGradient.addColorStop(1, '#0a0a0a');
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT / 2);

  const floorGradient = ctx.createLinearGradient(0, HEIGHT / 2, 0, HEIGHT);
  floorGradient.addColorStop(0, '#050505');
  floorGradient.addColorStop(1, '#101010');
  ctx.fillStyle = floorGradient;
  ctx.fillRect(0, HEIGHT / 2, WIDTH, HEIGHT / 2);

  const playerAngle = getPlayerAngle();
  const rayStep = FOV / NUM_RAYS;
  for (let ray = 0; ray < NUM_RAYS; ray++) {
    const rayAngle = playerAngle - FOV / 2 + ray * rayStep;
    const result = castRay(rayAngle);
    const correctedDistance = result.distance * Math.cos(rayAngle - playerAngle);

    let sliceHeight = (TILE_SIZE * PROJ_PLANE) / Math.max(correctedDistance, 0.2);
    sliceHeight = Math.min(sliceHeight, HEIGHT);

    const light = 220 - Math.min(Math.floor(correctedDistance * 12), 180);
    const shade = result.side === 1 ? 0.74 : 1;
    let wallColor = `rgba(${Math.floor(light * shade)}, ${Math.floor(light * shade)}, ${Math.floor(light * shade)}, 1)`;
    if (correctedDistance < 1.3) {
      wallColor = `rgba(${Math.min(255, Math.floor(light * 1.2))}, ${Math.min(255, Math.floor(light * 1.2))}, ${Math.min(255, Math.floor(light * 1.2))}, 1)`;
    }
    const x = Math.floor(ray * (WIDTH / NUM_RAYS));
    const sliceWidth = Math.ceil(WIDTH / NUM_RAYS);

    ctx.fillStyle = wallColor;
    ctx.fillRect(x, (HEIGHT / 2) - sliceHeight / 2, sliceWidth, sliceHeight);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;
    if (ray % 5 === 0) {
      ctx.beginPath();
      ctx.moveTo(x + sliceWidth * 0.5, (HEIGHT / 2) - sliceHeight / 2);
      ctx.lineTo(x + sliceWidth * 0.5, (HEIGHT / 2) + sliceHeight / 2);
      ctx.stroke();
    }
  }

  const floorLines = 32;
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= floorLines; i++) {
    const y = HEIGHT / 2 + (HEIGHT / 2) * (i / floorLines);
    const opacity = 0.04 * (1 - i / floorLines);
    ctx.strokeStyle = `rgba(255,255,255,${opacity})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }

  drawMiniMap();
  drawAvatarView();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(WIDTH * 0.04, HEIGHT * 0.02, WIDTH * 0.2, HEIGHT * 0.14);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(WIDTH * 0.04, HEIGHT * 0.02, WIDTH * 0.2, HEIGHT * 0.14);
  ctx.fillStyle = '#ffffff';
  ctx.font = '15px Inter, sans-serif';
  ctx.fillText('First-person view', WIDTH * 0.05, HEIGHT * 0.05);
  ctx.fillText(`Facing: ${['North','East','South','West'][state.player.dir]}`, WIDTH * 0.05, HEIGHT * 0.09);
}

function drawEntities() {
  renderFirstPerson();
}

function update() {
  if (state.gameOver) {
    return;
  }
  state.tick += 1;
  if (state.tick % 15 === 0) {
    moveEnemies();
    checkCollisions();
  }
}

function render() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawEntities();
}

function loop() {
  update();
  render();
  requestAnimationFrame(loop);
}

function movePlayerBy(dir) {
  const nextX = state.player.x + dir.x;
  const nextY = state.player.y + dir.y;
  if (isStreet(nextX, nextY)) {
    state.player.x = nextX;
    state.player.y = nextY;
    checkCollisions();
  }
}

window.addEventListener('keydown', event => {
  if (state.gameOver && event.key === 'Enter') {
    event.preventDefault();
    startGame();
    return;
  }

  switch (event.key) {
    case 'ArrowUp':
      event.preventDefault();
      movePlayerBy(getDirVector(state.player.dir));
      break;
    case 'ArrowDown':
      event.preventDefault();
      movePlayerBy(getDirVector(state.player.dir + 2));
      break;
    case 'ArrowLeft':
      event.preventDefault();
      state.player.dir = (state.player.dir + 3) % 4;
      break;
    case 'ArrowRight':
      event.preventDefault();
      state.player.dir = (state.player.dir + 1) % 4;
      break;
  }
});

restartButton.addEventListener('click', () => {
  startGame();
});

startGame();
loop();
