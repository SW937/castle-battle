// ===== 角色定义 =====
const CHARACTERS = [
  {
    id: 'warrior',
    name: '铁甲骑士',
    icon: '⚔️',
    desc: '高血量近战战士，擅长正面冲锋',
    hp: 220,
    speed: 3,
    damage: 25,
    attackRange: 60,
    attackSpeed: 500,
    skillCooldown: 5000,
    skillDamage: 60,
    skillRadius: 100,
    skillName: '旋风斩',
    color: '#4a90d9',
    tags: ['高血量', '近战'],
    human: true,
    role: 'melee',
    outfitColor: '#2471a3',
    hairColor: '#5d4037',
  },
  {
    id: 'mage',
    name: '火焰法师',
    icon: '🔮',
    desc: '远程魔法攻击，技能造成范围爆炸',
    hp: 120,
    speed: 2.5,
    damage: 35,
    attackRange: 200,
    attackSpeed: 700,
    skillCooldown: 4000,
    skillDamage: 80,
    skillRadius: 120,
    skillName: '火焰爆炸',
    color: '#e74c3c',
    tags: ['高伤害', '远程'],
    human: true,
    role: 'mage',
    outfitColor: '#922b21',
    hairColor: '#1a1a2e',
  },
  {
    id: 'archer',
    name: '精灵射手',
    icon: '🏹',
    desc: '高速远程射击，灵活走位',
    hp: 160,
    speed: 4,
    damage: 20,
    attackRange: 250,
    attackSpeed: 350,
    skillCooldown: 6000,
    skillDamage: 15,
    skillRadius: 0,
    skillArrows: 8,
    skillName: '箭雨',
    color: '#2ecc71',
    tags: ['移动快', '远程'],
    human: true,
    role: 'ranged',
    outfitColor: '#1e8449',
    hairColor: '#8e6f4e',
  },
];

// ===== 地图常量 =====
const MAP_W = 30;
const MAP_H = 20;
const TILE = 40;
const CANVAS_W = MAP_W * TILE;
const CANVAS_H = MAP_H * TILE;

const PLAYER_RADIUS = 16;

function isBlockingTile(tile) {
  return tile === 1 || tile === 2;
}

function canStandOnMap(map, x, y, radius = PLAYER_RADIUS) {
  const corners = [
    [x - radius, y - radius],
    [x + radius, y - radius],
    [x - radius, y + radius],
    [x + radius, y + radius],
  ];
  return corners.every(([cx, cy]) => {
    const col = Math.floor(cx / TILE);
    const row = Math.floor(cy / TILE);
    if (row < 0 || row >= MAP_H || col < 0 || col >= MAP_W) return false;
    return !isBlockingTile(map[row][col]);
  });
}

function countUnreachableTiles(map) {
  const startX = CANVAS_W / 2;
  const startY = CANVAS_H / 2;
  const step = 4;
  const visited = new Set();
  const key = (x, y) => `${Math.round(x / step)},${Math.round(y / step)}`;
  const queue = [[startX, startY]];
  visited.add(key(startX, startY));

  while (queue.length) {
    const [x, y] = queue.shift();
    for (const dx of [-step, 0, step]) {
      for (const dy of [-step, 0, step]) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < PLAYER_RADIUS || ny < PLAYER_RADIUS || nx > CANVAS_W - PLAYER_RADIUS || ny > CANVAS_H - PLAYER_RADIUS) continue;
        const k = key(nx, ny);
        if (!visited.has(k) && canStandOnMap(map, nx, ny)) {
          visited.add(k);
          queue.push([nx, ny]);
        }
      }
    }
  }

  let unreachable = 0;
  for (let r = 1; r < MAP_H - 1; r++) {
    for (let c = 1; c < MAP_W - 1; c++) {
      if (isBlockingTile(map[r][c])) continue;
      const x = c * TILE + TILE / 2;
      const y = r * TILE + TILE / 2;
      if (canStandOnMap(map, x, y) && !visited.has(key(x, y))) unreachable++;
    }
  }
  return unreachable;
}

function ensureMapReachable(map) {
  if (countUnreachableTiles(map) === 0) return map;

  const pillars = [];
  for (let r = 1; r < MAP_H - 1; r++) {
    for (let c = 1; c < MAP_W - 1; c++) {
      if (map[r][c] === 2) pillars.push([r, c]);
    }
  }
  for (const [r, c] of pillars) {
    map[r][c] = 0;
    if (countUnreachableTiles(map) === 0) return map;
    map[r][c] = 2;
  }
  for (const [r, c] of pillars) map[r][c] = 0;
  return map;
}

function resizeMap(smallMap) {
  const oldH = smallMap.length;
  const oldW = smallMap[0].length;
  const inner = smallMap.slice(1, oldH - 1).map((row) => row.slice(1, oldW - 1));
  const innerH = inner.length;
  const innerW = inner[0].length;
  const map = Array.from({ length: MAP_H }, (_, r) =>
    Array.from({ length: MAP_W }, (_, c) =>
      (r === 0 || r === MAP_H - 1 || c === 0 || c === MAP_W - 1) ? 1 : 0
    )
  );
  const offsetR = Math.floor((MAP_H - innerH) / 2);
  const offsetC = Math.floor((MAP_W - innerW) / 2);
  for (let r = 0; r < innerH; r++) {
    for (let c = 0; c < innerW; c++) {
      map[offsetR + r][offsetC + c] = inner[r][c];
    }
  }
  return ensureMapReachable(map);
}
// 0=地板 1=墙 2=柱子 3=治愈泉 4=泥沼(减速) 5=熔岩(伤害) 6=灵风草地(加速) 7=力量圣地(增伤) 8=护盾祭坛(回血护盾)
const WAVES_PER_LEVEL = 3;

function createLevelMap({ seed, pillars, heals, mud, lava, pattern, boosts = 2 }) {
  const H = MAP_H;
  const W = MAP_W;
  const map = Array.from({ length: H }, (_, r) =>
    Array.from({ length: W }, (_, c) =>
      (r === 0 || r === H - 1 || c === 0 || c === W - 1) ? 1 : 0
    )
  );
  let s = seed;
  const rng = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const pillarSpots = [
    [2, 2], [2, W - 3], [H - 3, 2], [H - 3, W - 3],
    [4, 6], [4, W - 7], [H - 5, 6], [H - 5, W - 7],
    [Math.floor(H / 2), 4], [Math.floor(H / 2), W - 5], [5, Math.floor(W / 2)], [H - 6, Math.floor(W / 2)],
  ];
  for (let i = 0; i < pillars; i++) {
    const [r, c] = pillarSpots[(i + seed) % pillarSpots.length];
    if (map[r][c] === 0) map[r][c] = 2;
  }
  const healSpots = [
    [4, 5], [4, W - 6], [H - 5, 5], [H - 5, W - 6],
    [Math.floor(H / 2), Math.floor(W / 2) - 1], [Math.floor(H / 2), Math.floor(W / 2) + 1], [Math.floor(H / 2) + 1, Math.floor(W / 2)],
  ];
  for (let i = 0; i < heals; i++) {
    const [r, c] = healSpots[i % healSpots.length];
    if (map[r][c] === 0) map[r][c] = 3;
  }
  const boostSpots = [
    [3, Math.floor(W / 2) - 2], [3, Math.floor(W / 2) + 2],
    [H - 4, Math.floor(W / 2) - 2], [H - 4, Math.floor(W / 2) + 2],
    [Math.floor(H / 2) - 2, 3], [Math.floor(H / 2) - 2, W - 4],
    [Math.floor(H / 2) + 1, Math.floor(W / 2) - 3], [Math.floor(H / 2) + 1, Math.floor(W / 2) + 3],
    [Math.floor(H * 0.65), Math.floor(W / 2) - 2], [Math.floor(H * 0.65), Math.floor(W / 2) + 2],
  ];
  const boostTypes = [6, 7, 8];
  for (let i = 0; i < boosts; i++) {
    const [r, c] = boostSpots[(i + seed * 3) % boostSpots.length];
    if (map[r][c] === 0) map[r][c] = boostTypes[i % boostTypes.length];
  }
  if (pattern === 'boost_garden') {
    for (let r = Math.floor(H * 0.3); r <= Math.floor(H * 0.6); r++) {
      for (let c = Math.floor(W * 0.23); c <= Math.floor(W * 0.5); c++) {
        if (map[r][c] !== 0) continue;
        const v = rng();
        if (v < 0.25) map[r][c] = 6;
        else if (v < 0.45) map[r][c] = 7;
        else if (v < 0.6) map[r][c] = 8;
      }
    }
  } else if (pattern === 'cross_lava') {
    for (let r = Math.floor(H * 0.3); r <= Math.floor(H * 0.6); r++) {
      for (let c = Math.floor(W * 0.35); c <= Math.floor(W * 0.5); c++) {
        if (map[r][c] === 0) map[r][c] = 5;
      }
    }
  } else if (pattern === 'mud_sides') {
    for (let r = 4; r <= H - 5; r++) {
      if (map[r][4] === 0) map[r][4] = 4;
      if (map[r][W - 5] === 0) map[r][W - 5] = 4;
    }
  } else if (pattern === 'lava_corners') {
    [[3, Math.floor(W * 0.23)], [3, Math.floor(W * 0.5)], [H - 4, Math.floor(W * 0.23)], [H - 4, Math.floor(W * 0.5)]].forEach(([r, c]) => {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (map[r + dr] && map[r + dr][c + dc] === 0) map[r + dr][c + dc] = 5;
        }
      }
    });
  } else if (pattern === 'mud_center') {
    for (let r = Math.floor(H * 0.35); r <= Math.floor(H * 0.55); r++) {
      for (let c = Math.floor(W * 0.3); c <= Math.floor(W * 0.5); c++) {
        if (map[r][c] === 0 && rng() > 0.35) map[r][c] = 4;
      }
    }
  } else if (pattern === 'mixed') {
    for (let r = 3; r < H - 3; r++) {
      for (let c = 3; c < W - 3; c++) {
        if (map[r][c] !== 0) continue;
        const v = rng();
        if (v < lava * 0.008) map[r][c] = 5;
        else if (v < (lava + mud) * 0.008) map[r][c] = 4;
        else if (v < (lava + mud) * 0.008 + 0.012) map[r][c] = boostTypes[Math.floor(rng() * 3)];
      }
    }
  }
  return ensureMapReachable(map);
}

// ===== 多关卡地图 =====
const LEVELS = [
  {
    name: '城堡大厅',
    map: resizeMap([
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,2,0,0,0,2,0,0,0,6,0,7,0,0,2,0,0,0,2,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,3,0,0,0,0,0,8,0,0,0,0,3,0,0,0,0,0,1],
      [1,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,0,1],
      [1,0,0,0,0,3,0,0,0,0,0,0,0,0,0,0,3,0,0,0,0,0,1],
      [1,0,0,0,0,0,2,0,0,0,0,0,0,0,0,2,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,0,1],
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    ]),
    boss: { name: '石像守卫', icon: '🗿', trait: 'Boss', hp: 350, speed: 0.35, damage: 22, radius: 26, color: '#6c5ce7', attackRange: 45, attackSpeed: 1100 },
  },
  {
    name: '幽暗地牢',
    map: resizeMap([
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,2,2,0,0,0,2,0,0,0,0,0,0,0,2,0,0,0,2,2,0,1],
      [1,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,1],
      [1,0,0,0,0,0,0,0,0,5,5,5,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,4,4,0,0,5,5,5,0,0,4,4,0,0,0,0,0,0,1],
      [1,0,0,0,0,4,4,0,0,5,5,5,0,0,4,4,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,5,5,5,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,3,0,0,0,0,0,0,0,0,0,0,3,0,0,0,0,0,1],
      [1,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,1],
      [1,0,2,2,0,0,0,2,0,0,0,0,0,0,0,2,0,0,0,2,2,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,1],
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    ]),
    boss: { name: '暗影领主', icon: '👑', trait: 'Boss', hp: 500, speed: 0.45, damage: 28, radius: 28, color: '#2c003e', attackRange: 50, attackSpeed: 900 },
  },
  {
    name: '王座之巅',
    map: resizeMap([
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,4,4,0,0,0,2,0,6,0,7,0,2,0,0,0,4,4,0,0,1],
      [1,0,0,4,4,0,0,0,0,0,0,8,0,0,0,0,0,0,4,4,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,3,3,3,3,3,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,3,3,3,3,3,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,4,4,0,0,0,0,0,0,0,0,0,0,0,0,0,4,4,0,0,1],
      [1,0,0,4,4,0,0,0,2,0,0,0,0,0,2,0,0,0,4,4,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    ]),
    boss: { name: '冰霜女巫', icon: '❄️', trait: 'Boss', hp: 550, speed: 0.4, damage: 26, radius: 24, color: '#74b9ff', attackRange: 48, attackSpeed: 950 },
  },
  {
    name: '熔岩深渊',
    map: resizeMap([
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0,5,5,0,0,1],
      [1,0,5,5,0,0,2,0,0,0,0,0,0,0,0,2,0,0,5,5,0,0,1],
      [1,0,0,0,0,0,0,0,0,5,5,5,5,5,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,3,0,0,0,0,5,5,5,5,5,0,0,0,3,0,0,0,0,1],
      [1,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,1],
      [1,0,0,0,3,0,0,0,0,5,5,5,5,5,0,0,0,3,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,5,5,5,5,5,0,0,0,0,0,0,0,0,1],
      [1,0,5,5,0,0,2,0,0,0,0,0,0,0,0,2,0,0,5,5,0,0,1],
      [1,0,5,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0,5,5,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    ]),
    boss: { name: '熔岩巨兽', icon: '🌋', trait: 'Boss', hp: 650, speed: 0.3, damage: 32, radius: 30, color: '#e17055', attackRange: 50, attackSpeed: 1000 },
  },
  {
    name: '亡灵墓穴',
    map: resizeMap([
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,2,2,2,0,0,0,0,0,0,0,0,0,0,0,0,0,2,2,2,0,1],
      [1,0,2,0,0,0,0,4,4,0,0,0,0,0,4,4,0,0,0,0,2,0,1],
      [1,0,0,0,0,0,0,4,4,0,0,0,0,0,4,4,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,3,0,3,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,3,0,3,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,4,4,0,0,0,0,0,4,4,0,0,0,0,0,0,1],
      [1,0,2,0,0,0,0,4,4,0,0,0,0,0,4,4,0,0,0,0,2,0,1],
      [1,0,2,2,2,0,0,0,0,0,0,0,0,0,0,0,0,0,2,2,2,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    ]),
    boss: { name: '亡灵将军', icon: '⚰️', trait: 'Boss', hp: 720, speed: 0.42, damage: 30, radius: 27, color: '#636e72', attackRange: 48, attackSpeed: 850 },
  },
  {
    name: '炼狱前厅',
    map: resizeMap([
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,5,5,5,0,0,0,2,0,0,0,5,5,5,0,0,0,0,0,1],
      [1,0,0,0,5,5,5,0,0,0,0,0,0,0,5,5,5,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,3,3,3,3,3,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,3,3,3,3,3,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,5,5,5,0,0,0,0,0,0,0,5,5,5,0,0,0,0,0,1],
      [1,0,0,0,5,5,5,0,0,0,2,0,0,0,5,5,5,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    ]),
    boss: { name: '地狱三头犬', icon: '🐺', trait: 'Boss', hp: 820, speed: 0.48, damage: 34, radius: 30, color: '#922b21', attackRange: 52, attackSpeed: 750 },
  },
  {
    name: '迷雾森林',
    map: createLevelMap({ seed: 7, pillars: 6, heals: 3, mud: 8, lava: 0, pattern: 'mud_sides', boosts: 4 }),
    boss: { name: '森林守护者', icon: '🌲', trait: 'Boss', hp: 480, speed: 0.38, damage: 24, radius: 26, color: '#27ae60', attackRange: 46, attackSpeed: 1000 },
  },
  {
    name: '冰封矿洞',
    map: createLevelMap({ seed: 8, pillars: 5, heals: 2, mud: 0, lava: 0, pattern: 'mud_center' }),
    boss: { name: '冰霜魔像', icon: '🧊', trait: 'Boss', hp: 560, speed: 0.28, damage: 28, radius: 28, color: '#74b9ff', attackRange: 44, attackSpeed: 1200 },
  },
  {
    name: '诅咒神殿',
    map: createLevelMap({ seed: 9, pillars: 8, heals: 2, mud: 4, lava: 0, pattern: 'mixed' }),
    boss: { name: '诅咒祭司', icon: '📿', trait: 'Boss', hp: 520, speed: 0.42, damage: 26, radius: 24, color: '#8e44ad', attackRange: 160, attackSpeed: 900, ranged: true },
  },
  {
    name: '毒雾沼泽',
    map: createLevelMap({ seed: 10, pillars: 4, heals: 3, mud: 12, lava: 0, pattern: 'mud_center' }),
    boss: { name: '毒液领主', icon: '🐍', trait: 'Boss', hp: 540, speed: 0.44, damage: 27, radius: 25, color: '#16a085', attackRange: 48, attackSpeed: 850, poison: { dps: 12, duration: 4000 } },
  },
  {
    name: '龙骨荒原',
    map: createLevelMap({ seed: 11, pillars: 6, heals: 2, mud: 0, lava: 6, pattern: 'lava_corners' }),
    boss: { name: '骨龙', icon: '🐉', trait: 'Boss', hp: 620, speed: 0.36, damage: 30, radius: 30, color: '#bdc3c7', attackRange: 50, attackSpeed: 950 },
  },
  {
    name: '暗影回廊',
    map: createLevelMap({ seed: 12, pillars: 10, heals: 2, mud: 0, lava: 0, pattern: 'mixed' }),
    boss: { name: '影袭之主', icon: '🥷', trait: 'Boss', hp: 580, speed: 0.62, damage: 32, radius: 22, color: '#2c003e', attackRange: 42, attackSpeed: 650 },
  },
  {
    name: '水晶洞穴',
    map: createLevelMap({ seed: 13, pillars: 5, heals: 4, mud: 0, lava: 0, pattern: 'boost_garden', boosts: 6 }),
    boss: { name: '水晶元素', icon: '💎', trait: 'Boss', hp: 640, speed: 0.32, damage: 29, radius: 27, color: '#a29bfe', attackRange: 170, attackSpeed: 800, ranged: true },
  },
  {
    name: '雷霆高塔',
    map: createLevelMap({ seed: 14, pillars: 4, heals: 2, mud: 0, lava: 10, pattern: 'cross_lava' }),
    boss: { name: '雷霆泰坦', icon: '⚡', trait: 'Boss', hp: 680, speed: 0.34, damage: 33, radius: 29, color: '#f39c12', attackRange: 52, attackSpeed: 900 },
  },
  {
    name: '血月祭坛',
    map: createLevelMap({ seed: 15, pillars: 6, heals: 3, mud: 6, lava: 8, pattern: 'mixed' }),
    boss: { name: '血月化身', icon: '🌙', trait: 'Boss', hp: 700, speed: 0.46, damage: 34, radius: 26, color: '#c0392b', attackRange: 48, attackSpeed: 780 },
  },
  {
    name: '虚空裂隙',
    map: createLevelMap({ seed: 16, pillars: 3, heals: 2, mud: 0, lava: 14, pattern: 'lava_corners' }),
    boss: { name: '虚空行者', icon: '🌀', trait: 'Boss', hp: 720, speed: 0.55, damage: 35, radius: 24, color: '#6c5ce7', attackRange: 160, attackSpeed: 700, ranged: true },
  },
  {
    name: '古代竞技场',
    map: createLevelMap({ seed: 17, pillars: 2, heals: 4, mud: 0, lava: 0, pattern: 'boost_garden', boosts: 5 }),
    boss: { name: '竞技冠军', icon: '🏆', trait: 'Boss', hp: 760, speed: 0.5, damage: 36, radius: 28, color: '#d4ac0d', attackRange: 50, attackSpeed: 680 },
  },
  {
    name: '龙巢入口',
    map: createLevelMap({ seed: 18, pillars: 7, heals: 2, mud: 0, lava: 12, pattern: 'cross_lava' }),
    boss: { name: '幼龙守卫', icon: '🐲', trait: 'Boss', hp: 800, speed: 0.4, damage: 37, radius: 30, color: '#e17055', attackRange: 55, attackSpeed: 850, burn: { dps: 15, duration: 3500 } },
  },
  {
    name: '炼狱之门',
    map: createLevelMap({ seed: 19, pillars: 5, heals: 2, mud: 0, lava: 18, pattern: 'mixed' }),
    boss: { name: '炼狱守门人', icon: '🔥', trait: 'Boss', hp: 850, speed: 0.38, damage: 38, radius: 31, color: '#922b21', attackRange: 52, attackSpeed: 820 },
  },
  {
    name: '恶魔王座',
    map: resizeMap([
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,5,5,5,0,0,0,2,0,0,0,5,5,5,0,0,0,0,0,1],
      [1,0,0,0,5,5,5,0,0,0,0,0,0,0,5,5,5,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,3,3,3,3,3,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,3,3,3,3,3,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,3,3,3,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,5,5,5,0,0,0,0,0,0,0,5,5,5,0,0,0,0,0,1],
      [1,0,0,0,5,5,5,0,0,0,2,0,0,0,5,5,5,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
      [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    ]),
    boss: { name: '魔王', icon: '😈', trait: '最终Boss', hp: 1200, speed: 0.55, damage: 42, radius: 34, color: '#c0392b', attackRange: 58, attackSpeed: 650, isFinalBoss: true },
  },
];

// ===== 加成掉落 =====
const BUFF_TYPES = [
  { id: 'damage', name: '攻击强化', icon: '⚔️', stat: 'damage', mult: 1.3, duration: 12000, color: '#e74c3c' },
  { id: 'speed', name: '疾风', icon: '💨', stat: 'speed', mult: 1.3, duration: 12000, color: '#3498db' },
  { id: 'regen', name: '生命恢复', icon: '💚', stat: 'regenRate', value: 10, duration: 15000, color: '#2ecc71' },
  { id: 'shield', name: '护盾', icon: '🛡️', stat: 'maxHp', mult: 1.2, duration: 15000, color: '#9b59b6', instantHeal: 0.2 },
];

const TERRAIN_INFO = {
  3: { name: '治愈泉', color: '#1abc9c', healRate: 5 },
  4: { name: '泥沼', color: '#8b6914', speedMod: 0.5 },
  5: { name: '熔岩', color: '#e67e22', damageRate: 8 },
  6: { name: '灵风草地', color: '#2ecc71', speedMod: 1.4 },
  7: { name: '力量圣地', color: '#e74c3c', damageMod: 1.35 },
  8: { name: '护盾祭坛', color: '#9b59b6', healRate: 3, shieldRate: 0.02 },
};

// ===== 游戏状态 =====
let canvas, ctx;
let selectedChar = null;
let gameState = 'select';
let player = null;
let enemies = [];
let allies = [];
let projectiles = [];
let particles = [];
let pickups = [];
let keys = {};
let mouse = { x: 0, y: 0 };
let kills = 0;
let level = 1;
let waveInLevel = 1;
let awaitingNextWave = false;
let waveSpawned = false;
let lastAttack = 0;
let lastSkill = 0;
let skillReady = true;
let animFrame = 0;
let canvasListenersBound = false;
let terrainSpeedMod = 1;
let bossSpawnedThisWave = false;
let exitPortal = null;
let awaitingLevelExit = false;
let lastSummon = 0;
let summonReady = true;
let qKeyLatch = false;
const SUMMON_COOLDOWN = 12000;

// ===== 音效 =====
const Sound = {
  unlocked: false,
  lastDamageAt: 0,
  lastHealAt: 0,
  DAMAGE_COOLDOWN: 500,
  HEAL_COOLDOWN: 700,

  files: {
    bgm: '背景音乐.wav',
    damage: '掉血音效.wav',
    heal: '回血.wav',
    levelUp: '过关.wav',
    defeat: '失败阵亡.wav',
  },

  _cache: {},

  _get(key) {
    if (!this._cache[key]) {
      const audio = new Audio(this.files[key]);
      if (key === 'bgm') {
        audio.loop = true;
        audio.volume = 0.35;
      } else {
        audio.volume = 0.65;
      }
      this._cache[key] = audio;
    }
    return this._cache[key];
  },

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    Object.keys(this.files).forEach((key) => {
      if (key === 'bgm') return;
      const audio = this._get(key);
      audio.play().then(() => {
        audio.pause();
        audio.currentTime = 0;
      }).catch(() => {});
    });
  },

  _play(key) {
    if (!this.unlocked) return;
    const src = this._get(key);
    const audio = src.cloneNode();
    audio.volume = src.volume;
    audio.play().catch(() => {});
  },

  playBGM() {
    if (!this.unlocked) return;
    const bgm = this._get('bgm');
    bgm.currentTime = 0;
    bgm.play().catch(() => {});
  },

  stopBGM() {
    const bgm = this._cache.bgm;
    if (bgm) {
      bgm.pause();
      bgm.currentTime = 0;
    }
  },

  playDamage() {
    const now = Date.now();
    if (now - this.lastDamageAt < this.DAMAGE_COOLDOWN) return;
    this.lastDamageAt = now;
    this._play('damage');
  },

  playHeal() {
    const now = Date.now();
    if (now - this.lastHealAt < this.HEAL_COOLDOWN) return;
    this.lastHealAt = now;
    this._play('heal');
  },

  playLevelComplete() {
    this._play('levelUp');
  },

  playDefeat() {
    this.stopBGM();
    this._play('defeat');
  },
};

function isFriendly(entity) {
  return entity === player || allies.includes(entity);
}

function changeHp(entity, delta, options = {}) {
  if (!entity || delta === 0) return 0;
  const { silent = false } = options;
  const prev = entity.hp;
  if (delta < 0) {
    entity.hp = Math.max(0, entity.hp + delta);
  } else {
    entity.hp = Math.min(entity.maxHp, entity.hp + delta);
  }
  const actual = entity.hp - prev;
  if (!silent && actual !== 0 && isFriendly(entity)) {
    if (actual < 0) Sound.playDamage();
    else Sound.playHeal();
  }
  return actual;
}

// ===== DOM =====
const selectScreen = document.getElementById('select-screen');
const gameScreen = document.getElementById('game-screen');
const endScreen = document.getElementById('end-screen');
const charGrid = document.getElementById('char-grid');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');

function getCurrentMap() {
  return LEVELS[level - 1].map;
}

function getCurrentLevelInfo() {
  return LEVELS[level - 1];
}

// ===== 初始化角色选择 =====
function initCharSelect() {
  CHARACTERS.forEach((char) => {
    const card = document.createElement('div');
    card.className = 'char-card';
    card.innerHTML = `
      <div class="char-icon">${char.icon}</div>
      <div class="char-name">${char.name}</div>
      <div class="char-desc">${char.desc}</div>
      <div class="char-stats">
        <span class="stat">❤️ ${char.hp}</span>
        <span class="stat">⚡ ${char.speed}</span>
        <span class="stat">💥 ${char.damage}</span>
      </div>
      <div class="char-tags">${char.tags.map((t) => `<span class="tag">${t}</span>`).join('')}</div>
    `;
    card.addEventListener('click', () => {
      document.querySelectorAll('.char-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedChar = char;
      startBtn.disabled = false;
    });
    charGrid.appendChild(card);
  });

  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', () => {
    Sound.stopBGM();
    endScreen.classList.add('hidden');
    selectScreen.classList.remove('hidden');
    gameState = 'select';
    selectedChar = null;
    startBtn.disabled = true;
    document.querySelectorAll('.char-card').forEach((c) => c.classList.remove('selected'));
  });
}

// ===== 碰撞与地形 =====
function getTileAt(x, y) {
  const col = Math.floor(x / TILE);
  const row = Math.floor(y / TILE);
  const map = getCurrentMap();
  if (row < 0 || row >= map.length || col < 0 || col >= map[0].length) return 1;
  return map[row][col];
}

function isWall(x, y) {
  const tile = getTileAt(x, y);
  return tile !== 0 && tile !== 3 && tile !== 4 && tile !== 5 && tile !== 6 && tile !== 7 && tile !== 8;
}

function canMove(x, y, radius) {
  const corners = [
    [x - radius, y - radius],
    [x + radius, y - radius],
    [x - radius, y + radius],
    [x + radius, y + radius],
  ];
  return corners.every(([cx, cy]) => !isWall(cx, cy));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// ===== 玩家 =====
function createPlayer(char) {
  return {
    x: CANVAS_W / 2,
    y: CANVAS_H / 2,
    radius: 16,
    hp: char.hp,
    maxHp: char.hp,
    speed: char.speed,
    damage: char.damage,
    attackRange: char.attackRange,
    attackSpeed: char.attackSpeed,
    skillCooldown: char.skillCooldown,
    skillDamage: char.skillDamage,
    skillRadius: char.skillRadius,
    skillArrows: char.skillArrows || 0,
    color: char.color,
    char,
    human: char.human || false,
    role: char.role || 'melee',
    outfitColor: char.outfitColor || char.color,
    hairColor: char.hairColor || '#5d4037',
    facing: 0,
    invincible: 0,
    ultimatePulse: 0,
    buffs: [],
    regenRate: 1,
    terrainDamageMod: 1,
    terrainSpeedMod: 1,
    baseStats: {
      damage: char.damage,
      speed: char.speed,
      maxHp: char.hp,
      regenRate: 1,
    },
  };
}

// ===== 加成系统 =====
function applyBuff(target, buffType) {
  const buff = { ...buffType, expiresAt: buffType.duration ? Date.now() + buffType.duration : Infinity };

  if (buff.stat === 'damage' && buff.mult) {
    target.damage = Math.round(target.baseStats.damage * buff.mult);
  } else if (buff.stat === 'speed' && buff.mult) {
    target.speed = target.baseStats.speed * buff.mult;
  } else if (buff.stat === 'regenRate' && buff.value) {
    target.regenRate = target.baseStats.regenRate + buff.value;
  } else if (buff.stat === 'maxHp' && buff.mult) {
    const oldMax = target.maxHp;
    target.maxHp = Math.round(target.baseStats.maxHp * buff.mult);
    changeHp(target, target.maxHp - oldMax);
    if (buff.instantHeal) {
      changeHp(target, Math.round(target.maxHp * buff.instantHeal));
    }
  }

  target.buffs.push(buff);
  spawnParticles(target.x, target.y, buff.color, 10);
}

function updateBuffs(target, dt) {
  const now = Date.now();
  target.buffs = target.buffs.filter((b) => {
    if (b.expiresAt <= now) {
      if (b.stat === 'damage') target.damage = target.baseStats.damage;
      else if (b.stat === 'speed') target.speed = target.baseStats.speed;
      else if (b.stat === 'regenRate') target.regenRate = target.baseStats.regenRate;
      else if (b.stat === 'maxHp') {
        const ratio = target.hp / target.maxHp;
        target.maxHp = target.baseStats.maxHp;
        target.hp = Math.min(target.maxHp, Math.round(target.maxHp * ratio));
      }
      return false;
    }
    return true;
  });
}

function onEnemyDeath(enemy) {
  const dropChance = enemy.isBoss ? 1 : 0.25;
  if (Math.random() < dropChance) {
    const buff = BUFF_TYPES[Math.floor(Math.random() * BUFF_TYPES.length)];
    pickups.push({
      x: enemy.x, y: enemy.y,
      buff,
      radius: 14,
      life: 20000,
      pulse: 0,
    });
  }
}

function resetEntityBuffs(entity) {
  entity.buffs = [];
  entity.damage = entity.baseStats.damage;
  entity.speed = entity.baseStats.speed;
  entity.maxHp = entity.baseStats.maxHp;
  entity.regenRate = entity.baseStats.regenRate;
  entity.hp = Math.min(entity.hp, entity.maxHp);
}

function updatePickups(dt) {
  pickups.forEach((p) => {
    p.life -= dt;
    p.pulse += dt * 0.005;
    const collectors = [player, ...allies.filter((a) => a.hp > 0)];
    let nearest = null;
    let nearestDist = Infinity;
    collectors.forEach((c) => {
      const d = dist(p, c);
      if (d < p.radius + c.radius && d < nearestDist) {
        nearest = c;
        nearestDist = d;
      }
    });
    if (nearest) {
      applyBuff(nearest, p.buff);
      if (nearest !== player) {
        spawnParticles(nearest.x, nearest.y, p.buff.color, 6);
      }
      p.life = 0;
    }
  });
  pickups = pickups.filter((p) => p.life > 0);
}

function applyTerrainEffects(dt) {
  terrainSpeedMod = 1;

  const entities = [player, ...allies.filter((a) => a.hp > 0)];
  entities.forEach((entity) => {
    entity.terrainDamageMod = 1;
    entity.terrainSpeedMod = 1;
    const tile = getTileAt(entity.x, entity.y);
    const info = TERRAIN_INFO[tile];
    if (!info) return;

    if (tile === 3) {
      changeHp(entity, info.healRate * dt / 1000);
      if (entity === player && Math.random() < 0.05) {
        spawnParticles(entity.x, entity.y, '#1abc9c', 2);
      }
    } else if (tile === 4) {
      if (entity === player) terrainSpeedMod = info.speedMod;
      entity.terrainSpeedMod = info.speedMod;
    } else if (tile === 5 && entity.invincible <= 0) {
      changeHp(entity, -(info.damageRate * dt / 1000));
      if (entity === player) entity.invincible = 200;
      spawnParticles(entity.x, entity.y, '#e67e22', 2);
    } else if (tile === 6) {
      entity.terrainSpeedMod = info.speedMod;
      if (entity === player) terrainSpeedMod = info.speedMod;
      if (Math.random() < 0.03) spawnParticles(entity.x, entity.y, '#2ecc71', 2);
    } else if (tile === 7) {
      entity.terrainDamageMod = info.damageMod;
      if (Math.random() < 0.03) spawnParticles(entity.x, entity.y, '#e74c3c', 2);
    } else if (tile === 8) {
      changeHp(entity, info.healRate * dt / 1000);
      if (Math.random() < 0.04) spawnParticles(entity.x, entity.y, '#9b59b6', 2);
    }
  });
}

// ===== 敌人 =====
const ENEMY_TYPES = [
  { name: '骷髅兵', icon: '💀', trait: '普通', hp: 35, speed: 0.5, damage: 10, radius: 14, color: '#bdc3c7', attackRange: 35, attackSpeed: 1000 },
  { name: '暗影刺客', icon: '🗡️', trait: '极速', hp: 25, speed: 0.9, damage: 12, radius: 12, color: '#8e44ad', attackRange: 30, attackSpeed: 700 },
  { name: '石像鬼', icon: '🦇', trait: '高血量', hp: 110, speed: 0.25, damage: 18, radius: 20, color: '#7f8c8d', attackRange: 40, attackSpeed: 1300 },
  { name: '狂战士', icon: '👹', trait: '高攻击', hp: 55, speed: 0.6, damage: 25, radius: 16, color: '#c0392b', attackRange: 35, attackSpeed: 900 },
  { name: '哥布林', icon: '👺', trait: '成群', hp: 22, speed: 0.85, damage: 8, radius: 11, color: '#27ae60', attackRange: 28, attackSpeed: 750 },
  { name: '骷髅弓手', icon: '🏹', trait: '远程', hp: 32, speed: 0.4, damage: 14, radius: 13, color: '#95a5a6', attackRange: 165, attackSpeed: 1200, ranged: true },
  { name: '毒蛛', icon: '🕷️', trait: '剧毒', hp: 42, speed: 0.65, damage: 11, radius: 13, color: '#6c3483', attackRange: 32, attackSpeed: 900, poison: { dps: 6, duration: 3000 } },
  { name: '食尸鬼', icon: '🧟', trait: '嗜血', hp: 48, speed: 0.75, damage: 16, radius: 14, color: '#16a085', attackRange: 35, attackSpeed: 850 },
  { name: '铁甲卫兵', icon: '🛡️', trait: '重装', hp: 145, speed: 0.2, damage: 15, radius: 18, color: '#34495e', attackRange: 38, attackSpeed: 1400 },
  { name: '亡灵法师', icon: '🔮', trait: '法师', hp: 52, speed: 0.35, damage: 18, radius: 14, color: '#9b59b6', attackRange: 175, attackSpeed: 1100, ranged: true },
  { name: '火焰小鬼', icon: '👿', trait: '燃烧', hp: 40, speed: 0.7, damage: 13, radius: 12, color: '#d35400', attackRange: 30, attackSpeed: 750, burn: { dps: 8, duration: 2500 } },
  { name: '幽灵', icon: '👻', trait: '飘忽', hp: 34, speed: 0.95, damage: 14, radius: 11, color: '#aab7b8', attackRange: 30, attackSpeed: 650 },
  { name: '狼人', icon: '🐺', trait: '迅捷', hp: 58, speed: 0.88, damage: 20, radius: 14, color: '#566573', attackRange: 34, attackSpeed: 720 },
  { name: '鹰身女妖', icon: '🦅', trait: '空袭', hp: 36, speed: 0.55, damage: 16, radius: 12, color: '#a569bd', attackRange: 160, attackSpeed: 1050, ranged: true },
  { name: '地穴蠕虫', icon: '🪱', trait: '钻地', hp: 88, speed: 0.32, damage: 14, radius: 17, color: '#784212', attackRange: 36, attackSpeed: 1100 },
  { name: '邪教徒', icon: '🧛', trait: '吸血', hp: 50, speed: 0.58, damage: 17, radius: 14, color: '#641e16', attackRange: 33, attackSpeed: 880 },
  { name: '水晶魔', icon: '🔷', trait: '魔抗', hp: 135, speed: 0.22, damage: 16, radius: 19, color: '#5dade2', attackRange: 38, attackSpeed: 1350 },
  { name: '蛮牛兽', icon: '🐂', trait: '冲撞', hp: 92, speed: 0.72, damage: 28, radius: 17, color: '#935116', attackRange: 36, attackSpeed: 950 },
  { name: '邪灵', icon: '☠️', trait: '诅咒', hp: 44, speed: 0.68, damage: 15, radius: 12, color: '#4a235a', attackRange: 32, attackSpeed: 820, poison: { dps: 8, duration: 3500 } },
  { name: '黑骑士', icon: '⚫', trait: '精英', hp: 105, speed: 0.45, damage: 24, radius: 16, color: '#1c2833', attackRange: 40, attackSpeed: 900 },
  { name: '熔岩元素', icon: '🌋', trait: '爆燃', hp: 72, speed: 0.38, damage: 19, radius: 15, color: '#e74c3c', attackRange: 42, attackSpeed: 980, burn: { dps: 10, duration: 3000 } },
  { name: '冰霜狼', icon: '❄️', trait: '减速', hp: 54, speed: 0.78, damage: 17, radius: 13, color: '#85c1e9', attackRange: 34, attackSpeed: 780 },
  { name: '瘟疫鼠', icon: '🐀', trait: '瘟疫', hp: 28, speed: 1.0, damage: 9, radius: 10, color: '#7d6608', attackRange: 26, attackSpeed: 680, poison: { dps: 5, duration: 2500 } },
  { name: '恶魔猎犬', icon: '🐕', trait: '猎杀', hp: 46, speed: 0.92, damage: 18, radius: 12, color: '#922b21', attackRange: 32, attackSpeed: 700 },
];

function pickEnemyType() {
  const poolSize = Math.min(ENEMY_TYPES.length, 3 + Math.floor(level / 1.5));
  const pool = ENEMY_TYPES.slice(0, poolSize);
  return pool[Math.floor(Math.random() * pool.length)];
}

function spawnEnemyAt(type, x, y) {
  const scale = 1 + (level - 1) * 0.15 + (waveInLevel - 1) * 0.05;
  enemies.push({
    ...type,
    x, y,
    hp: Math.round(type.hp * scale),
    maxHp: Math.round(type.hp * scale),
    damage: Math.round(type.damage * (1 + (level - 1) * 0.1)),
    lastAttack: 0,
    flash: 0,
    isBoss: type.isBoss || false,
  });
}

function findSpawnPos(radius) {
  const margin = 60;
  let x, y, attempts = 0;
  do {
    x = margin + Math.random() * (CANVAS_W - margin * 2);
    y = margin + Math.random() * (CANVAS_H - margin * 2);
    attempts++;
  } while (!canMove(x, y, radius) && attempts < 30);
  return { x, y };
}

function spawnEnemy(type) {
  const side = Math.floor(Math.random() * 4);
  let x, y;
  const margin = 60;
  switch (side) {
    case 0: x = margin + Math.random() * (CANVAS_W - margin * 2); y = margin; break;
    case 1: x = CANVAS_W - margin; y = margin + Math.random() * (CANVAS_H - margin * 2); break;
    case 2: x = margin + Math.random() * (CANVAS_W - margin * 2); y = CANVAS_H - margin; break;
    default: x = margin; y = margin + Math.random() * (CANVAS_H - margin * 2);
  }
  let attempts = 0;
  while (!canMove(x, y, type.radius) && attempts < 20) {
    const pos = findSpawnPos(type.radius);
    x = pos.x; y = pos.y;
    attempts++;
  }
  spawnEnemyAt(type, x, y);
}

function spawnBoss() {
  const bossType = { ...getCurrentLevelInfo().boss, isBoss: true };
  const pos = findSpawnPos(bossType.radius);
  spawnEnemyAt(bossType, pos.x, pos.y);
  bossSpawnedThisWave = true;
}

function spawnWave() {
  enemies = [];
  bossSpawnedThisWave = false;

  if (waveInLevel === WAVES_PER_LEVEL) {
    spawnBoss();
    const minionCount = Math.max(2, waveInLevel + Math.floor(level / 4) + 1);
    for (let i = 0; i < minionCount; i++) spawnEnemy(pickEnemyType());
    if (level >= 5) spawnEnemy(pickEnemyType());
    if (level >= 10) spawnEnemy(pickEnemyType());
  } else {
    const count = waveInLevel + level + Math.floor(level / 3) + 3;
    for (let i = 0; i < count; i++) spawnEnemy(pickEnemyType());
    if (waveInLevel >= 2 && Math.random() < 0.35) spawnEnemy(pickEnemyType());
  }

  waveSpawned = true;
  awaitingNextWave = false;
  updateHUD();
}

// ===== AI队友 =====
const ALLY_TEMPLATES = [
  {
    name: '神射手',
    icon: '🎯',
    role: 'ranged',
    human: true,
    hp: 165,
    speed: 3.4,
    damage: 34,
    attackRange: 210,
    attackSpeed: 460,
    radius: 13,
    color: '#27ae60',
    outfitColor: '#1e8449',
    hairColor: '#5d4037',
    regenRate: 2,
    ultimate: { name: '箭雨风暴', cooldown: 14000, damage: 55, arrows: 10, radius: 180 },
  },
  {
    name: '烈焰射手',
    icon: '🔥',
    role: 'ranged',
    human: true,
    hp: 155,
    speed: 3.1,
    damage: 40,
    attackRange: 190,
    attackSpeed: 580,
    radius: 13,
    color: '#e67e22',
    outfitColor: '#ba4a00',
    hairColor: '#c0392b',
    burn: { dps: 15, duration: 4000 },
    regenRate: 2,
    ultimate: { name: '烈焰风暴', cooldown: 13000, damage: 70, radius: 110, burn: { dps: 20, duration: 5000 } },
  },
  {
    name: '圣骑士',
    icon: '⚔️',
    role: 'melee',
    human: true,
    hp: 250,
    speed: 3.0,
    damage: 42,
    attackRange: 55,
    attackSpeed: 560,
    radius: 14,
    color: '#3498db',
    outfitColor: '#2471a3',
    hairColor: '#f4d03f',
    regenRate: 3,
    ultimate: { name: '圣光审判', cooldown: 15000, damage: 85, radius: 100, knockback: 40 },
  },
  {
    name: '牧师·艾琳',
    icon: '✨',
    role: 'healer',
    human: true,
    hp: 190,
    speed: 3.2,
    damage: 16,
    attackRange: 52,
    attackSpeed: 780,
    radius: 13,
    color: '#2ecc71',
    outfitColor: '#ecf0f1',
    hairColor: '#8e6f4e',
    healAmount: 32,
    healCooldown: 1000,
    healRange: 60,
    healThreshold: 0.92,
    regenRate: 4,
    ultimate: { name: '神圣祈愿', cooldown: 16000, healAmount: 80, radius: 200 },
  },
  {
    name: '影刃客',
    icon: '🗡️',
    role: 'melee',
    human: true,
    hp: 145,
    speed: 4.0,
    damage: 48,
    attackRange: 48,
    attackSpeed: 420,
    radius: 12,
    color: '#7f8c8d',
    outfitColor: '#2c3e50',
    hairColor: '#1a1a2e',
    regenRate: 2,
    ultimate: { name: '影袭连斩', cooldown: 12000, damage: 35, hits: 5, radius: 120 },
  },
];

function getAllyOffsets(count) {
  const offsets = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 / count) * i - Math.PI / 2;
    offsets.push([Math.cos(angle) * 52, Math.sin(angle) * 42]);
  }
  return offsets;
}

function createAlly(template, offsetX, offsetY, index) {
  return {
    ...template,
    x: CANVAS_W / 2 + offsetX,
    y: CANVAS_H / 2 + offsetY,
    maxHp: template.hp,
    lastAttack: 0,
    lastHeal: 0,
    flash: 0,
    invincible: 0,
    followDist: 70,
    state: 'follow',
    formationIndex: index,
    facing: 0,
    strafeDir: index % 2 === 0 ? 1 : -1,
    strafeTimer: 0,
    repositionTimer: 0,
    idleTimer: 0,
    healPulse: 0,
    ultimatePulse: 0,
    lastUltimate: 0,
    preferredRange: template.role === 'healer'
      ? template.healRange * 0.85
      : template.attackRange * 0.75,
    buffs: [],
    regenRate: template.regenRate || 0,
    baseStats: {
      damage: template.damage,
      speed: template.speed,
      maxHp: template.hp,
      regenRate: template.regenRate || 0,
    },
  };
}

function spawnAllies() {
  const offsets = getAllyOffsets(ALLY_TEMPLATES.length);
  allies = ALLY_TEMPLATES.map((t, i) => createAlly(t, offsets[i][0], offsets[i][1], i));
}

function findNearestEnemy(from) {
  let nearest = null;
  let minDist = Infinity;
  enemies.forEach((e) => {
    const d = dist(from, e);
    if (d < minDist) { minDist = d; nearest = e; }
  });
  return nearest;
}

function findNearestThreat(enemy) {
  const targets = [player, ...allies.filter((a) => a.hp > 0)];
  let nearest = player;
  let minDist = dist(enemy, player);
  targets.forEach((t) => {
    const d = dist(enemy, t);
    if (d < minDist) { minDist = d; nearest = t; }
  });
  return nearest;
}

function moveEntity(entity, targetX, targetY, speed) {
  const dx = targetX - entity.x;
  const dy = targetY - entity.y;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const step = Math.min(speed, len);
  const ex = entity.x + (dx / len) * step;
  const ey = entity.y + (dy / len) * step;
  if (canMove(ex, ey, entity.radius)) { entity.x = ex; entity.y = ey; }
  else if (canMove(ex, entity.y, entity.radius)) { entity.x = ex; }
  else if (canMove(entity.x, ey, entity.radius)) { entity.y = ey; }
}

function findNearestHealTile(from) {
  const map = getCurrentMap();
  let best = null;
  let minDist = Infinity;
  for (let row = 0; row < map.length; row++) {
    for (let col = 0; col < map[row].length; col++) {
      if (map[row][col] !== 3) continue;
      const tx = col * TILE + TILE / 2;
      const ty = row * TILE + TILE / 2;
      const d = Math.hypot(from.x - tx, from.y - ty);
      if (d < minDist) { minDist = d; best = { x: tx, y: ty }; }
    }
  }
  return best;
}

function getFormationPos(ally) {
  const angle = (Math.PI * 2 / allies.length) * ally.formationIndex - Math.PI / 2;
  const dist = 55 + ally.formationIndex * 8;
  return {
    x: player.x + Math.cos(angle) * dist,
    y: player.y + Math.sin(angle) * dist,
  };
}

function findHealTarget(ally) {
  const friendlies = [player, ...allies.filter((a) => a.hp > 0 && a !== ally)];
  let target = null;
  let lowestRatio = ally.healThreshold || 0.95;
  friendlies.forEach((f) => {
    const ratio = f.hp / f.maxHp;
    if (ratio < lowestRatio) {
      lowestRatio = ratio;
      target = f;
    }
  });
  return target;
}

function tryAllyAttack(ally, target) {
  if (!target) return;
  const d = dist(ally, target);
  const now = Date.now();
  if (now - ally.lastAttack < ally.attackSpeed) return;

  if (ally.role === 'healer') {
    const healTarget = findHealTarget(ally);
    if (healTarget && dist(ally, healTarget) <= ally.healRange) {
      if (now - ally.lastHeal >= ally.healCooldown) {
        ally.lastHeal = now;
        ally.healPulse = 400;
        changeHp(healTarget, ally.healAmount);
        spawnParticles(healTarget.x, healTarget.y - 10, '#2ecc71', 10);
        spawnParticles(ally.x, ally.y, '#a9dfbf', 6);
      }
      return;
    }
    if (d <= ally.attackRange && d > 0) {
      ally.lastAttack = now;
      ally.facing = Math.atan2(target.y - ally.y, target.x - ally.x);
      target.hp -= ally.damage * (ally.terrainDamageMod || 1);
      target.flash = 200;
      spawnParticles(target.x, target.y, ally.color, 3);
    }
    return;
  } else if (ally.role === 'melee') {
    if (d > ally.attackRange) return;
    if (ally.state === 'retreat' || ally.state === 'follow') return;
    ally.lastAttack = now;
    ally.facing = Math.atan2(target.y - ally.y, target.x - ally.x);
    target.hp -= ally.damage * (ally.terrainDamageMod || 1);
    target.flash = 200;
    spawnParticles(
      ally.x + Math.cos(ally.facing) * 20,
      ally.y + Math.sin(ally.facing) * 20,
      ally.color,
      5
    );
    return;
  } else {
    const tooClose = d < ally.attackRange * 0.45;
    const tooFar = d > ally.attackRange;
    if (tooClose || tooFar) return;
    if (ally.state === 'retreat' || ally.state === 'follow') return;
    if (ally.state === 'reposition' && Math.random() < 0.6) return;
  }

  const angle = Math.atan2(target.y - ally.y, target.x - ally.x);
  ally.facing = angle;
  ally.lastAttack = now;
  createProjectile(ally.x, ally.y, angle, ally.damage * (ally.terrainDamageMod || 1), 8, ally.color, 'ally', {
    burn: ally.burn || null,
  });
}

function castAllyUltimate(ally, target) {
  const ult = ally.ultimate;
  if (!ult) return;
  ally.lastUltimate = Date.now();
  ally.ultimatePulse = 600;
  const dmgMod = ally.terrainDamageMod || 1;

  if (ally.name === '神射手') {
    for (let i = 0; i < ult.arrows; i++) {
      const angle = (Math.PI * 2 / ult.arrows) * i;
      createProjectile(ally.x, ally.y, angle, ult.damage * dmgMod, 10, '#f1c40f', 'ally');
    }
    spawnParticles(ally.x, ally.y, '#f1c40f', 18);
    particles.push({ x: ally.x, y: ally.y, vx: 0, vy: 0, life: 400, maxLife: 400, color: '#f1c40f', radius: ult.radius, isRing: true });
  } else if (ally.name === '烈焰射手') {
    enemies.forEach((e) => {
      if (dist(ally, e) < ult.radius) {
        e.hp -= ult.damage * dmgMod;
        e.flash = 300;
        if (ult.burn) applyBurn(e, ult.burn);
      }
    });
    spawnParticles(ally.x, ally.y, '#e67e22', 25);
    particles.push({ x: ally.x, y: ally.y, vx: 0, vy: 0, life: 450, maxLife: 450, color: '#e67e22', radius: ult.radius, isRing: true });
  } else if (ally.name === '圣骑士') {
    enemies.forEach((e) => {
      if (dist(ally, e) < ult.radius) {
        e.hp -= ult.damage * dmgMod;
        e.flash = 300;
        const pushAngle = Math.atan2(e.y - ally.y, e.x - ally.x);
        const nx = e.x + Math.cos(pushAngle) * ult.knockback;
        const ny = e.y + Math.sin(pushAngle) * ult.knockback;
        if (canMove(nx, ny, e.radius)) { e.x = nx; e.y = ny; }
      }
    });
    spawnParticles(ally.x, ally.y, '#3498db', 20);
    particles.push({ x: ally.x, y: ally.y, vx: 0, vy: 0, life: 350, maxLife: 350, color: '#5dade2', radius: ult.radius, isRing: true });
  } else if (ally.name === '牧师·艾琳') {
    const friendlies = [player, ...allies.filter((a) => a.hp > 0)];
    friendlies.forEach((f) => {
      if (dist(ally, f) < ult.radius) {
        changeHp(f, ult.healAmount);
        spawnParticles(f.x, f.y - 10, '#2ecc71', 8);
      }
    });
    ally.healPulse = 500;
    particles.push({ x: ally.x, y: ally.y, vx: 0, vy: 0, life: 500, maxLife: 500, color: '#2ecc71', radius: ult.radius, isRing: true });
  } else if (ally.name === '影刃客' && target) {
    ally.facing = Math.atan2(target.y - ally.y, target.x - ally.x);
    for (let i = 0; i < ult.hits; i++) {
      target.hp -= ult.damage * dmgMod;
      target.flash = 200;
      spawnParticles(
        target.x + (Math.random() - 0.5) * 20,
        target.y + (Math.random() - 0.5) * 20,
        '#7f8c8d',
        4
      );
    }
    ally.x = target.x + Math.cos(ally.facing) * -30;
    ally.y = target.y + Math.sin(ally.facing) * -30;
    spawnParticles(ally.x, ally.y, '#2c3e50', 15);
    particles.push({ x: target.x, y: target.y, vx: 0, vy: 0, life: 300, maxLife: 300, color: '#7f8c8d', radius: 40, isRing: true });
  }

  showFloatingText(`${ally.icon} ${ult.name}!`, ally.color);
}

function tryAllyUltimate(ally, target) {
  const ult = ally.ultimate;
  if (!ult || !target) return;
  const now = Date.now();
  if (now - ally.lastUltimate < ult.cooldown) return;
  const nearbyEnemies = enemies.filter((e) => dist(ally, e) < ult.radius * 0.85).length;
  if (nearbyEnemies < 2 && !(target && dist(ally, target) < ult.radius * 0.6)) return;
  if (ally.role === 'healer') {
    const friendlies = [player, ...allies.filter((a) => a.hp > 0)];
    const injured = friendlies.some((f) => f.hp / f.maxHp < 0.7);
    if (!injured && nearbyEnemies < 3) return;
  }
  castAllyUltimate(ally, target);
}

function summonAllies() {
  if (!summonReady || gameState !== 'playing') return;

  const living = allies.filter((a) => a.hp > 0);
  if (living.length === 0) {
    showFloatingText('无存活队友可召唤', '#888');
    return;
  }

  lastSummon = Date.now();
  summonReady = false;

  const offsets = getAllyOffsets(living.length);
  let teleported = 0;
  let livingIndex = 0;

  allies.forEach((a) => {
    if (a.hp <= 0) return;
    const pos = {
      x: player.x + offsets[livingIndex][0],
      y: player.y + offsets[livingIndex][1],
    };
    livingIndex++;
    if (canMove(pos.x, pos.y, a.radius)) {
      a.x = pos.x;
      a.y = pos.y;
    } else {
      a.x = player.x + offsets[livingIndex - 1][0] * 0.5;
      a.y = player.y + offsets[livingIndex - 1][1] * 0.5;
    }
    teleported++;
    spawnParticles(a.x, a.y, '#f1c40f', 10);
  });

  const deadCount = allies.length - living.length;
  const msg = deadCount > 0
    ? `队友已集结！${deadCount} 名阵亡无法召唤`
    : '队友已集结到身边！';
  showFloatingText(msg, '#f1c40f');
  particles.push({
    x: player.x, y: player.y, vx: 0, vy: 0,
    life: 500, maxLife: 500, color: '#f1c40f', radius: 80, isRing: true,
  });
}

function updateAllies(dt) {
  allies.forEach((ally) => {
    if (ally.hp <= 0) return;
    updateBuffs(ally, dt);
    if (ally.flash > 0) ally.flash -= dt;
    if (ally.invincible > 0) ally.invincible -= dt;

    if (ally.regenRate > 0 && ally.hp < ally.maxHp) {
      const allyInCombat = enemies.some((e) => dist(e, ally) < 200);
      const regen = allyInCombat ? ally.regenRate * 0.3 : ally.regenRate;
      changeHp(ally, regen * dt / 1000);
    }

    ally.strafeTimer -= dt;
    ally.repositionTimer -= dt;
    ally.idleTimer -= dt;
    if (ally.healPulse > 0) ally.healPulse -= dt;
    if (ally.ultimatePulse > 0) ally.ultimatePulse -= dt;

    const target = findNearestEnemy(ally);
    const healTarget = ally.role === 'healer' ? findHealTarget(ally) : null;
    const dToPlayer = dist(ally, player);
    const hpRatio = ally.hp / ally.maxHp;
    const formation = getFormationPos(ally);

    if (ally.role === 'healer' && healTarget && healTarget.hp / healTarget.maxHp < (ally.healThreshold || 0.88)) {
      ally.state = dist(ally, healTarget) > ally.healRange ? 'heal_support' : 'heal_cast';
    } else if (hpRatio < 0.35) {
      ally.state = 'retreat';
    } else if (!target || dist(ally, target) > 300) {
      ally.state = dToPlayer > 90 ? 'follow' : 'idle';
    } else {
      const d = dist(ally, target);
      if (ally.role === 'melee') {
        if (d > ally.attackRange * 0.95) ally.state = 'engage';
        else if (d < ally.attackRange * 0.35) ally.state = 'kite';
        else ally.state = 'reposition';
      } else if (d < ally.preferredRange * 0.6) {
        ally.state = 'kite';
      } else if (d > ally.attackRange * 0.9) {
        ally.state = 'engage';
      } else {
        ally.state = 'reposition';
      }
    }

    switch (ally.state) {
      case 'heal_support':
        moveEntity(ally, healTarget.x, healTarget.y, ally.speed * (ally.terrainSpeedMod || 1) * 1.05);
        ally.facing = Math.atan2(healTarget.y - ally.y, healTarget.x - ally.x);
        break;
      case 'heal_cast':
        if (target && dist(ally, target) < ally.attackRange + 20) {
          const awayAngle = Math.atan2(ally.y - target.y, ally.x - target.x);
          moveEntity(
            ally,
            ally.x + Math.cos(awayAngle) * 40,
            ally.y + Math.sin(awayAngle) * 40,
            ally.speed * (ally.terrainSpeedMod || 1) * 0.8
          );
        }
        ally.facing = Math.atan2(healTarget.y - ally.y, healTarget.x - ally.x);
        break;
      case 'follow':
        moveEntity(ally, formation.x, formation.y, ally.speed * (ally.terrainSpeedMod || 1));
        if (Math.abs(formation.x - ally.x) > 2 || Math.abs(formation.y - ally.y) > 2) {
          ally.facing = Math.atan2(formation.y - ally.y, formation.x - ally.x);
        }
        break;
      case 'idle':
        if (ally.idleTimer <= 0) {
          ally.idleTimer = 800 + Math.random() * 1200;
          const wanderAngle = (Math.PI * 2 / allies.length) * ally.formationIndex + Math.random() * 0.8;
          ally.wanderX = ally.x + Math.cos(wanderAngle) * 30;
          ally.wanderY = ally.y + Math.sin(wanderAngle) * 30;
        }
        moveEntity(ally, ally.wanderX || formation.x, ally.wanderY || formation.y, ally.speed * (ally.terrainSpeedMod || 1) * 0.5);
        break;
      case 'engage': {
        const flankAngle = Math.atan2(target.y - ally.y, target.x - ally.x)
          + (ally.formationIndex % 2 === 0 ? 0.5 : -0.5);
        const destX = target.x - Math.cos(flankAngle) * (ally.preferredRange || ally.attackRange * 0.7);
        const destY = target.y - Math.sin(flankAngle) * (ally.preferredRange || ally.attackRange * 0.7);
        moveEntity(ally, destX, destY, ally.speed * (ally.terrainSpeedMod || 1) * 0.85);
        ally.facing = Math.atan2(target.y - ally.y, target.x - ally.x);
        break;
      }
      case 'kite': {
        const awayAngle = Math.atan2(ally.y - target.y, ally.x - target.x);
        const destX = ally.x + Math.cos(awayAngle) * 60;
        const destY = ally.y + Math.sin(awayAngle) * 60;
        moveEntity(ally, destX, destY, ally.speed * (ally.terrainSpeedMod || 1));
        break;
      }
      case 'retreat': {
        const healTile = findNearestHealTile(ally);
        const dest = healTile && hpRatio < 0.5 ? healTile : { x: player.x, y: player.y };
        moveEntity(ally, dest.x, dest.y, ally.speed * (ally.terrainSpeedMod || 1) * 1.1);
        break;
      }
      case 'reposition': {
        if (ally.strafeTimer <= 0) {
          ally.strafeTimer = 600 + Math.random() * 800;
          ally.strafeDir *= -1;
        }
        const toTarget = Math.atan2(target.y - ally.y, target.x - ally.x);
        const strafeAngle = toTarget + Math.PI / 2 * ally.strafeDir;
        const destX = ally.x + Math.cos(strafeAngle) * 50;
        const destY = ally.y + Math.sin(strafeAngle) * 50;
        moveEntity(ally, destX, destY, ally.speed * (ally.terrainSpeedMod || 1) * 0.7);
        break;
      }
    }

    tryAllyUltimate(ally, target);
    tryAllyAttack(ally, target);
  });
}

function reviveAllies() {
  const offsets = getAllyOffsets(allies.length);
  let revived = 0;
  allies.forEach((a, i) => {
    resetEntityBuffs(a);
    if (a.hp <= 0) {
      a.hp = a.maxHp;
      a.x = CANVAS_W / 2 + offsets[i][0];
      a.y = CANVAS_H / 2 + offsets[i][1];
      a.invincible = 2500;
      a.state = 'follow';
      revived++;
      spawnParticles(a.x, a.y, '#2ecc71', 15);
    } else {
      changeHp(a, Math.round(a.maxHp * 0.3));
    }
  });
  return revived;
}

function spawnExitPortal() {
  exitPortal = {
    x: CANVAS_W / 2,
    y: CANVAS_H - TILE * 2.5,
    radius: 30,
    pulse: 0,
  };
}

// ===== 投射物 =====
function applyPoison(target, poison) {
  target.poison = {
    dps: poison.dps,
    expiresAt: Date.now() + poison.duration,
  };
}

function updatePoisonEffects(dt) {
  const now = Date.now();
  const targets = [player, ...allies.filter((a) => a.hp > 0)];
  targets.forEach((t) => {
    if (!t.poison) return;
    if (t.poison.expiresAt <= now) {
      t.poison = null;
      return;
    }
    if (t.invincible <= 0) {
      changeHp(t, -(t.poison.dps * dt / 1000));
      if (Math.random() < 0.08) spawnParticles(t.x, t.y, '#8e44ad', 2);
    }
  });
}

function applyBurn(enemy, burn) {
  enemy.burn = {
    dps: burn.dps,
    expiresAt: Date.now() + burn.duration,
  };
}

function updateBurnEffects(dt) {
  const now = Date.now();
  enemies.forEach((e) => {
    if (!e.burn) return;
    if (e.burn.expiresAt <= now) {
      e.burn = null;
      return;
    }
    e.hp -= e.burn.dps * dt / 1000;
    if (Math.random() < 0.1) spawnParticles(e.x, e.y - e.radius * 0.5, '#e67e22', 2);
  });
}

function createProjectile(x, y, angle, damage, speed, color, owner, opts = {}) {
  projectiles.push({
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    damage,
    radius: 5,
    color,
    owner,
    life: 2000,
    burn: opts.burn || null,
  });
}

// ===== 粒子 =====
function spawnParticles(x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 3;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 300 + Math.random() * 300,
      maxLife: 600,
      color,
      radius: 2 + Math.random() * 3,
    });
  }
}

function showFloatingText(text, color = '#f0c878') {
  particles.push({
    x: CANVAS_W / 2, y: CANVAS_H / 2 - 40,
    vx: 0, vy: 0, life: 2200, maxLife: 2200,
    color, radius: 0, isText: true, text,
  });
}

// ===== 关卡推进 =====
function advanceToNextLevel() {
  if (level >= LEVELS.length) {
    Sound.playLevelComplete();
    Sound.stopBGM();
    gameState = 'ended';
    gameScreen.classList.add('hidden');
    endScreen.classList.remove('hidden');
    document.getElementById('end-title').textContent = '🏆 城堡守护成功！';
    document.getElementById('end-stats').innerHTML =
      `你击败了魔王，守护了城堡！<br>击杀: <strong>${kills}</strong> &nbsp;|&nbsp; 通关关卡: <strong>${level}</strong><br>角色: ${selectedChar.icon} ${selectedChar.name}`;
    return;
  }

  Sound.playLevelComplete();
  level++;
  waveInLevel = 1;
  awaitingLevelExit = false;
  exitPortal = null;
  player.x = CANVAS_W / 2;
  player.y = CANVAS_H / 2;
  changeHp(player, Math.round(player.maxHp * 0.3));
  const revived = reviveAllies();
  pickups = [];
  const reviveMsg = revived > 0 ? ` ${revived} 名队友已复活！` : '';
  showFloatingText(`进入 ${getCurrentLevelInfo().name}！${reviveMsg}`, '#2ecc71');
  setTimeout(() => {
    if (gameState === 'playing') spawnWave();
  }, 2500);
}

// ===== 开始游戏 =====
function startGame() {
  if (!selectedChar) return;
  selectScreen.classList.add('hidden');
  gameScreen.classList.remove('hidden');
  gameState = 'playing';

  canvas = document.getElementById('game-canvas');
  ctx = canvas.getContext('2d');

  player = createPlayer(selectedChar);
  enemies = [];
  allies = [];
  projectiles = [];
  particles = [];
  pickups = [];
  kills = 0;
  level = 1;
  waveInLevel = 1;
  awaitingNextWave = false;
  waveSpawned = false;
  awaitingLevelExit = false;
  exitPortal = null;
  lastAttack = 0;
  lastSkill = 0;
  skillReady = true;
  terrainSpeedMod = 1;
  lastSummon = 0;
  summonReady = true;
  qKeyLatch = false;

  spawnAllies();
  Sound.unlock();
  Sound.playBGM();
  document.getElementById('player-name').textContent = `${selectedChar.icon} ${selectedChar.name}`;
  updateHUD();
  spawnWave();

  if (!canvasListenersBound) {
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
      mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) attack();
      if (e.button === 2) useSkill();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvasListenersBound = true;
  }

  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

// ===== 攻击 =====
function attack() {
  const now = Date.now();
  if (now - lastAttack < player.attackSpeed) return;
  lastAttack = now;

  const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  player.facing = angle;

  if (player.attackRange > 100) {
    createProjectile(player.x, player.y, angle, player.damage * (player.terrainDamageMod || 1), 8, player.color, 'player');
  } else {
    const hitX = player.x + Math.cos(angle) * player.attackRange * 0.7;
    const hitY = player.y + Math.sin(angle) * player.attackRange * 0.7;
    spawnParticles(hitX, hitY, player.color, 5);
    const dmg = player.damage * (player.terrainDamageMod || 1);
    enemies.forEach((e) => {
      if (dist({ x: hitX, y: hitY }, e) < player.attackRange) {
        e.hp -= dmg;
        e.flash = 200;
        spawnParticles(e.x, e.y, '#ff6b6b', 4);
      }
    });
  }
}

// ===== 技能 =====
function useSkill() {
  if (!skillReady) return;
  lastSkill = Date.now();
  skillReady = false;

  if (player.char.id === 'archer') {
    for (let i = 0; i < player.skillArrows; i++) {
      const angle = (Math.PI * 2 / player.skillArrows) * i;
      createProjectile(player.x, player.y, angle, player.skillDamage * (player.terrainDamageMod || 1), 10, '#f1c40f', 'player');
    }
  } else if (player.char.id === 'mage') {
    const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    const tx = player.x + Math.cos(angle) * 150;
    const ty = player.y + Math.sin(angle) * 150;
    enemies.forEach((e) => {
      if (dist({ x: tx, y: ty }, e) < player.skillRadius) {
        e.hp -= player.skillDamage * (player.terrainDamageMod || 1);
        e.flash = 300;
      }
    });
    spawnParticles(tx, ty, '#e74c3c', 20);
    particles.push({ x: tx, y: ty, vx: 0, vy: 0, life: 400, maxLife: 400, color: '#e74c3c', radius: player.skillRadius, isRing: true });
  } else {
    enemies.forEach((e) => {
      if (dist(player, e) < player.skillRadius) {
        e.hp -= player.skillDamage * (player.terrainDamageMod || 1);
        e.flash = 300;
        const pushAngle = Math.atan2(e.y - player.y, e.x - player.x);
        const nx = e.x + Math.cos(pushAngle) * 30;
        const ny = e.y + Math.sin(pushAngle) * 30;
        if (canMove(nx, ny, e.radius)) { e.x = nx; e.y = ny; }
      }
    });
    spawnParticles(player.x, player.y, player.color, 15);
    particles.push({ x: player.x, y: player.y, vx: 0, vy: 0, life: 300, maxLife: 300, color: player.color, radius: player.skillRadius, isRing: true });
  }

  player.ultimatePulse = 600;
  showFloatingText(`${player.char.icon} ${player.char.skillName}!`, player.color);
}

// ===== 更新 =====
function update(dt) {
  if (gameState !== 'playing') return;
  animFrame++;

  if (!skillReady && Date.now() - lastSkill >= player.skillCooldown) skillReady = true;
  if (!summonReady && Date.now() - lastSummon >= SUMMON_COOLDOWN) summonReady = true;

  updateBuffs(player, dt);

  // 玩家移动
  let dx = 0, dy = 0;
  if (keys['w'] || keys['arrowup']) dy -= 1;
  if (keys['s'] || keys['arrowdown']) dy += 1;
  if (keys['a'] || keys['arrowleft']) dx -= 1;
  if (keys['d'] || keys['arrowright']) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    const speed = player.speed * terrainSpeedMod;
    dx = (dx / len) * speed;
    dy = (dy / len) * speed;
    const nx = player.x + dx;
    const ny = player.y + dy;
    if (canMove(nx, player.y, player.radius)) player.x = nx;
    if (canMove(player.x, ny, player.radius)) player.y = ny;
    player.facing = Math.atan2(dy, dx);
  }

  if (player.invincible > 0) player.invincible -= dt;
  if (player.ultimatePulse > 0) player.ultimatePulse -= dt;

  // 被动回血（脱战时更快）
  const inCombat = enemies.some((e) => dist(e, player) < 200);
  const regen = inCombat ? player.regenRate * 0.3 : player.regenRate;
  if (player.hp > 0 && player.hp < player.maxHp) {
    changeHp(player, regen * dt / 1000);
  }

  applyTerrainEffects(dt);
  updatePickups(dt);
  updateAllies(dt);

  if (awaitingLevelExit && exitPortal) {
    exitPortal.pulse += dt * 0.004;
    if (dist(player, exitPortal) < exitPortal.radius + player.radius) {
      awaitingLevelExit = false;
      exitPortal = null;
      advanceToNextLevel();
      return;
    }
  }

  // 敌人 AI
  enemies.forEach((e) => {
    if (e.flash > 0) e.flash -= dt;
    const threat = findNearestThreat(e);
    const dToThreat = dist(e, threat);
    const angle = Math.atan2(threat.y - e.y, threat.x - e.x);
    const attackRange = e.attackRange + (threat.radius || 16);

    if (e.ranged && dToThreat > e.attackRange * 0.4) {
      if (dToThreat > e.attackRange * 0.85) {
        const ex = e.x + Math.cos(angle) * e.speed;
        const ey = e.y + Math.sin(angle) * e.speed;
        if (canMove(ex, ey, e.radius)) { e.x = ex; e.y = ey; }
        else if (canMove(ex, e.y, e.radius)) { e.x = ex; }
        else if (canMove(e.x, ey, e.radius)) { e.y = ey; }
      } else if (dToThreat < e.attackRange * 0.55) {
        const ex = e.x - Math.cos(angle) * e.speed;
        const ey = e.y - Math.sin(angle) * e.speed;
        if (canMove(ex, ey, e.radius)) { e.x = ex; e.y = ey; }
      }
      if (dToThreat < attackRange) {
        const now = Date.now();
        if (now - e.lastAttack > e.attackSpeed) {
          e.lastAttack = now;
          createProjectile(e.x, e.y, angle, e.damage, 6, e.color, 'enemy');
        }
      }
    } else {
      const ex = e.x + Math.cos(angle) * e.speed;
      const ey = e.y + Math.sin(angle) * e.speed;
      if (canMove(ex, ey, e.radius)) { e.x = ex; e.y = ey; }
      else if (canMove(ex, e.y, e.radius)) { e.x = ex; }
      else if (canMove(e.x, ey, e.radius)) { e.y = ey; }

      if (dToThreat < attackRange) {
        const now = Date.now();
        if (now - e.lastAttack > e.attackSpeed) {
          if (threat.invincible !== undefined && threat.invincible > 0) return;
          e.lastAttack = now;
          changeHp(threat, -e.damage);
          if (e.burn) applyBurn(threat, e.burn);
          if (e.poison) applyPoison(threat, e.poison);
          if (threat.invincible !== undefined) threat.invincible = 500;
          spawnParticles(threat.x, threat.y, '#e74c3c', 6);
        }
      }
    }
  });

  updateBurnEffects(dt);
  updatePoisonEffects(dt);

  // 移除死亡敌人 + 掉落
  const dying = enemies.filter((e) => e.hp <= 0);
  dying.forEach(onEnemyDeath);
  const dead = dying.length;
  if (dead > 0) {
    kills += dead;
    updateHUD();
  }
  enemies = enemies.filter((e) => e.hp > 0);

  // 投射物
  projectiles.forEach((p) => {
    p.x += p.vx;
    p.y += p.vy;
    p.life -= dt;
    if (p.owner === 'player' || p.owner === 'ally') {
      enemies.forEach((e) => {
        if (dist(p, e) < p.radius + e.radius) {
          e.hp -= p.damage;
          e.flash = 200;
          if (p.burn) applyBurn(e, p.burn);
          spawnParticles(p.x, p.y, p.color, 3);
          p.life = 0;
        }
      });
    } else if (p.owner === 'enemy') {
      const targets = [player, ...allies.filter((a) => a.hp > 0)];
      targets.forEach((t) => {
        if (dist(p, t) < p.radius + t.radius && t.invincible <= 0) {
          changeHp(t, -p.damage);
          t.invincible = 500;
          t.flash = 200;
          spawnParticles(t.x, t.y, '#e74c3c', 4);
          p.life = 0;
        }
      });
    }
  });
  projectiles = projectiles.filter((p) => p.life > 0 && !isWall(p.x, p.y));

  // 粒子
  particles.forEach((p) => {
    if (!p.isRing && !p.isText) {
      p.x += p.vx; p.y += p.vy;
      p.vx *= 0.95; p.vy *= 0.95;
    }
    p.life -= dt;
  });
  particles = particles.filter((p) => p.life > 0);

  // 波次 / 关卡推进
  if (enemies.length === 0 && waveSpawned && !awaitingNextWave) {
    awaitingNextWave = true;
    waveSpawned = false;

    if (waveInLevel === WAVES_PER_LEVEL) {
      const boss = getCurrentLevelInfo().boss;
      if (boss.isFinalBoss) {
        showFloatingText('🎉 魔王已被击败！', '#f1c40f');
        setTimeout(() => advanceToNextLevel(), 2500);
      } else {
        const deadAllies = allies.filter((a) => a.hp <= 0).length;
        const reviveHint = deadAllies > 0 ? ' 队友下关复活' : '';
        showFloatingText(`第 ${level} 关完成！前往底部传送门${reviveHint}`, '#f0c878');
        spawnExitPortal();
        awaitingLevelExit = true;
      }
    } else {
      showFloatingText(`波次 ${waveInLevel} 完成！`, '#f0c878');
      setTimeout(() => {
        if (gameState === 'playing') {
          waveInLevel++;
          spawnWave();
        }
      }, 2000);
    }
  }

  // 游戏结束
  if (player.hp <= 0) {
    Sound.playDefeat();
    gameState = 'ended';
    gameScreen.classList.add('hidden');
    endScreen.classList.remove('hidden');
    document.getElementById('end-title').textContent = '💀 城堡沦陷';
    document.getElementById('end-stats').innerHTML =
      `击杀: <strong>${kills}</strong> &nbsp;|&nbsp; 到达关卡: <strong>${level}</strong> - 波次 <strong>${waveInLevel}</strong><br>角色: ${selectedChar.icon} ${selectedChar.name}`;
  }

  updateHUD();
}

// ===== 绘制 =====
function drawCastle() {
  const map = getCurrentMap();
  for (let row = 0; row < map.length; row++) {
    for (let col = 0; col < map[row].length; col++) {
      const x = col * TILE;
      const y = row * TILE;
      const tile = map[row][col];

      if (tile === 1) {
        ctx.fillStyle = '#3d2b1f';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = '#5a4030';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
        ctx.fillStyle = '#4a3525';
        ctx.fillRect(x + 4, y + 4, TILE / 2 - 4, 8);
        ctx.fillRect(x + TILE / 2 + 2, y + 14, TILE / 2 - 4, 8);
        ctx.fillRect(x + 4, y + 24, TILE / 2 - 4, 8);
      } else if (tile === 2) {
        ctx.fillStyle = '#2c1810';
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + TILE / 2, TILE / 2 - 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6b4423';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (tile === 3) {
        const shade = ((row + col) % 2 === 0) ? '#2a1f35' : '#251a30';
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, TILE, TILE);
        const pulse = Math.sin(animFrame * 0.05) * 0.15 + 0.85;
        ctx.fillStyle = `rgba(26, 188, 156, ${0.3 * pulse})`;
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + TILE / 2, TILE / 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '14px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💧', x + TILE / 2, y + TILE / 2);
      } else if (tile === 4) {
        ctx.fillStyle = '#3d3520';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = 'rgba(139, 105, 20, 0.4)';
        ctx.fillRect(x + 4, y + 4, TILE - 8, TILE - 8);
      } else if (tile === 5) {
        const shade = ((row + col) % 2 === 0) ? '#2a1f35' : '#251a30';
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, TILE, TILE);
        const pulse = Math.sin(animFrame * 0.08 + row) * 0.2 + 0.6;
        ctx.fillStyle = `rgba(230, 126, 34, ${pulse})`;
        ctx.fillRect(x + 6, y + 6, TILE - 12, TILE - 12);
      } else if (tile === 6) {
        const shade = ((row + col) % 2 === 0) ? '#2a1f35' : '#251a30';
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, TILE, TILE);
        const pulse = Math.sin(animFrame * 0.06 + col) * 0.15 + 0.75;
        ctx.fillStyle = `rgba(46, 204, 113, ${0.25 * pulse})`;
        ctx.fillRect(x + 4, y + 4, TILE - 8, TILE - 8);
        ctx.font = '14px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🌿', x + TILE / 2, y + TILE / 2);
      } else if (tile === 7) {
        const shade = ((row + col) % 2 === 0) ? '#2a1f35' : '#251a30';
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, TILE, TILE);
        const pulse = Math.sin(animFrame * 0.07) * 0.2 + 0.7;
        ctx.fillStyle = `rgba(231, 76, 60, ${0.22 * pulse})`;
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + TILE / 2, TILE / 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '14px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡', x + TILE / 2, y + TILE / 2);
      } else if (tile === 8) {
        const shade = ((row + col) % 2 === 0) ? '#2a1f35' : '#251a30';
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, TILE, TILE);
        const pulse = Math.sin(animFrame * 0.05 + row * 0.5) * 0.15 + 0.8;
        ctx.fillStyle = `rgba(155, 89, 182, ${0.28 * pulse})`;
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + TILE / 2, TILE / 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '14px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🛡️', x + TILE / 2, y + TILE / 2);
      } else {
        const shade = ((row + col) % 2 === 0) ? '#2a1f35' : '#251a30';
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, TILE, TILE);
      }
    }
  }
}

function drawExitPortal() {
  if (!exitPortal) return;
  const pulse = Math.sin(exitPortal.pulse) * 4;
  const r = exitPortal.radius + pulse;
  ctx.save();
  ctx.globalAlpha = 0.35 + Math.sin(exitPortal.pulse * 2) * 0.15;
  ctx.fillStyle = '#3498db';
  ctx.beginPath();
  ctx.arc(exitPortal.x, exitPortal.y, r + 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.7 + Math.sin(exitPortal.pulse * 1.5) * 0.2;
  ctx.strokeStyle = '#5dade2';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(exitPortal.x, exitPortal.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = '22px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 1;
  ctx.fillText('🌀', exitPortal.x, exitPortal.y);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#aed6f1';
  ctx.fillText('下一关', exitPortal.x, exitPortal.y + r + 14);
  ctx.restore();
}

function drawPickups() {
  pickups.forEach((p) => {
    const pulse = Math.sin(p.pulse) * 3;
    ctx.save();
    ctx.globalAlpha = 0.6 + Math.sin(p.pulse * 2) * 0.3;
    ctx.fillStyle = p.buff.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '16px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 1;
    ctx.fillText(p.buff.icon, p.x, p.y);
    ctx.restore();
  });
}

function drawHumanCharacter(entity, alpha, isPlayer = false) {
  const bob = Math.sin(animFrame * 0.1 + (entity.formationIndex || 0)) * 1.2;
  const x = entity.x;
  const y = entity.y + bob;
  const facing = entity.facing || 0;
  const walk = Math.abs(Math.sin(animFrame * 0.15 + (entity.formationIndex || 0))) * 3;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(facing);
  ctx.globalAlpha = alpha;

  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 14, isPlayer ? 12 : 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2c3e50';
  ctx.fillRect(-5 + walk * 0.3, 8, 4, 8);
  ctx.fillRect(1 - walk * 0.3, 8, 4, 8);

  ctx.fillStyle = entity.outfitColor || entity.color;
  ctx.fillRect(-8, -2, 16, 14);
  if (entity.role === 'healer') {
    ctx.fillStyle = '#d5dbdb';
    ctx.beginPath();
    ctx.moveTo(-9, -2);
    ctx.lineTo(0, -14);
    ctx.lineTo(9, -2);
    ctx.closePath();
    ctx.fill();
  } else if (entity.role === 'mage') {
    ctx.fillStyle = '#641e16';
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(0, -16);
    ctx.lineTo(10, -2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = entity.skinColor || '#f5cba7';
  ctx.beginPath();
  ctx.arc(0, -10, isPlayer ? 8 : 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = entity.hairColor || '#5d4037';
  ctx.beginPath();
  ctx.arc(0, -12, isPlayer ? 8 : 7, Math.PI, 0);
  ctx.fill();

  if (entity.role === 'healer') {
    ctx.strokeStyle = '#8b6914';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, -6);
    ctx.lineTo(12, 16);
    ctx.stroke();
    ctx.fillStyle = entity.healPulse > 0 ? '#58d68d' : '#2ecc71';
    ctx.beginPath();
    ctx.arc(12, -8, 5, 0, Math.PI * 2);
    ctx.fill();
    if (entity.healPulse > 0) {
      ctx.strokeStyle = `rgba(46, 204, 113, ${0.4 + entity.healPulse / 800})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22 + (400 - entity.healPulse) * 0.05, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (entity.role === 'mage') {
    ctx.strokeStyle = '#8b6914';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, -4);
    ctx.lineTo(12, 16);
    ctx.stroke();
    ctx.fillStyle = entity.ultimatePulse > 0 ? '#f39c12' : '#e74c3c';
    ctx.beginPath();
    ctx.arc(12, -6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(241, 196, 15, 0.5)';
    ctx.beginPath();
    ctx.arc(12, -6, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (entity.role === 'melee') {
    ctx.fillStyle = '#bdc3c7';
    ctx.fillRect(10, -4, 3, 18);
    ctx.fillStyle = '#ecf0f1';
    ctx.beginPath();
    ctx.moveTo(11, -8);
    ctx.lineTo(16, -2);
    ctx.lineTo(11, 2);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#8b6914';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-12, 0, 10, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.strokeStyle = entity.color;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(-22, 0);
    ctx.stroke();
  }

  if (entity.ultimatePulse > 0) {
    ctx.strokeStyle = `rgba(241, 196, 15, ${0.5 + entity.ultimatePulse / 600})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 24 + (600 - entity.ultimatePulse) * 0.06, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  if (isPlayer) {
    const ringY = y - 28;
    const pulse = Math.sin(animFrame * 0.08) * 1.5;
    ctx.strokeStyle = '#f1c40f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, ringY + pulse, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(241, 196, 15, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, ringY + pulse, 12, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawHumanAlly(ally, alpha) {
  drawHumanCharacter(ally, alpha, false);
}

function drawPlayer() {
  if (player.invincible > 0 && Math.floor(animFrame / 4) % 2 === 0) return;
  const alpha = 1;
  if (player.human) {
    drawHumanCharacter(player, alpha, true);
  } else {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.facing);
    ctx.fillStyle = player.color;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawAllies() {
  allies.forEach((a) => {
    if (a.hp <= 0) {
      ctx.globalAlpha = 0.4;
      ctx.font = '16px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💀', a.x, a.y);
      ctx.globalAlpha = 1;
      return;
    }
    const alpha = a.flash > 0 ? 0.5 + Math.sin(animFrame * 0.5) * 0.5 : 1;
    const barW = 28;
    const hpPct = a.hp / a.maxHp;
    ctx.fillStyle = '#333';
    ctx.fillRect(a.x - barW / 2, a.y - a.radius - 22, barW, 3);
    ctx.fillStyle = a.role === 'healer' ? '#2ecc71' : '#3498db';
    ctx.fillRect(a.x - barW / 2, a.y - a.radius - 22, barW * hpPct, 3);
    ctx.font = '9px sans-serif';
    ctx.fillStyle = '#ecf0f1';
    ctx.textAlign = 'center';
    ctx.fillText(a.name, a.x, a.y - a.radius - 28);

    if (a.human) {
      drawHumanAlly(a, alpha);
    } else {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = '14px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(a.icon, a.x, a.y);
      ctx.globalAlpha = 1;
    }
  });
}

function drawEnemies() {
  enemies.forEach((e) => {
    const alpha = e.flash > 0 ? 0.5 + Math.sin(animFrame * 0.5) * 0.5 : 1;
    ctx.globalAlpha = alpha;
    const barW = e.isBoss ? 60 : 30;
    const hpPct = e.hp / e.maxHp;
    ctx.fillStyle = '#333';
    ctx.fillRect(e.x - barW / 2, e.y - e.radius - (e.isBoss ? 20 : 14), barW, e.isBoss ? 6 : 4);
    ctx.fillStyle = e.isBoss ? '#9b59b6' : '#e74c3c';
    ctx.fillRect(e.x - barW / 2, e.y - e.radius - (e.isBoss ? 20 : 14), barW * hpPct, e.isBoss ? 6 : 4);
    ctx.font = e.isBoss ? '11px sans-serif' : '9px sans-serif';
    ctx.fillStyle = e.isBoss ? '#f1c40f' : '#f0c878';
    ctx.textAlign = 'center';
    ctx.fillText(e.isBoss ? e.name : e.trait, e.x, e.y - e.radius - (e.isBoss ? 26 : 18));
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
    ctx.fill();
    if (e.burn && e.burn.expiresAt > Date.now()) {
      const pulse = Math.sin(animFrame * 0.15) * 0.25 + 0.65;
      ctx.strokeStyle = `rgba(230, 126, 34, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = e.isBoss ? '#f1c40f' : '#222';
    ctx.lineWidth = e.isBoss ? 2.5 : 1.5;
    ctx.stroke();
    ctx.font = e.isBoss ? '22px serif' : '16px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(e.icon, e.x, e.y);
    ctx.globalAlpha = 1;
  });
}

function drawProjectiles() {
  projectiles.forEach((p) => {
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  });
}

function drawParticles() {
  particles.forEach((p) => {
    const alpha = p.life / p.maxLife;
    ctx.globalAlpha = alpha;
    if (p.isText) {
      ctx.font = 'bold 28px sans-serif';
      ctx.fillStyle = p.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, p.x, p.y);
    } else if (p.isRing) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * (1 - alpha * 0.5), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}

function draw() {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawCastle();
  drawExitPortal();
  drawPickups();
  drawParticles();
  drawProjectiles();
  drawEnemies();
  drawAllies();
  drawPlayer();

  if (player.attackRange > 100) {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.attackRange, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(mouse.x, mouse.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function updateHUD() {
  if (!player) return;
  const hpPct = Math.max(0, player.hp / player.maxHp * 100);
  document.getElementById('player-hp-bar').style.width = hpPct + '%';
  document.getElementById('player-hp-text').textContent = `${Math.max(0, Math.ceil(player.hp))}/${player.maxHp}`;
  document.getElementById('score').textContent = `击杀: ${kills}`;
  document.getElementById('level').textContent = `关卡: ${level}/${LEVELS.length} - ${getCurrentLevelInfo().name}`;
  document.getElementById('wave').textContent = `波次: ${waveInLevel}/${WAVES_PER_LEVEL}`;
  document.getElementById('enemies-left').textContent = `剩余: ${enemies.length}`;

  const skillPct = skillReady ? 100 : Math.min(100, (Date.now() - lastSkill) / player.skillCooldown * 100);
  document.getElementById('skill-bar').style.width = skillPct + '%';

  const summonBar = document.getElementById('summon-bar');
  if (summonBar) {
    const summonPct = summonReady ? 100 : Math.min(100, (Date.now() - lastSummon) / SUMMON_COOLDOWN * 100);
    summonBar.style.width = summonPct + '%';
  }

  const buffEl = document.getElementById('active-buffs');
  if (buffEl) {
    buffEl.innerHTML = player.buffs
      .filter((b) => b.duration > 0)
      .map((b) => `<span class="buff-icon" title="${b.name}">${b.icon}</span>`)
      .join('');
  }

  const allyEl = document.getElementById('ally-status');
  if (allyEl) {
    allyEl.innerHTML = allies.map((a) => {
      const status = a.hp <= 0 ? '💀下关复活' : `${a.icon}${Math.ceil(a.hp)}`;
      const cls = a.hp <= 0 ? 'ally-tag dead' : 'ally-tag';
      const buffIcons = a.buffs
        .filter((b) => b.duration > 0)
        .map((b) => b.icon)
        .join('');
      return `<span class="${cls}" title="${a.name}">${status}${buffIcons ? buffIcons : ''}</span>`;
    }).join('');
  }
}

// ===== 游戏循环 =====
let lastTime = 0;
function gameLoop(timestamp) {
  const dt = timestamp - lastTime;
  lastTime = timestamp;
  if (gameState === 'playing') {
    update(Math.min(dt, 50));
    draw();
    requestAnimationFrame(gameLoop);
  }
}

// ===== 键盘 =====
document.addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (e.key.toLowerCase() === 'q' && gameState === 'playing' && !qKeyLatch) {
    qKeyLatch = true;
    if (summonReady) summonAllies();
  }
});
document.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
  if (e.key.toLowerCase() === 'q') qKeyLatch = false;
});

// ===== 启动 =====
initCharSelect();
