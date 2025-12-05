// ============================================
// VARIABLES GLOBALES
// ============================================

let scene, camera, renderer, snake, food, controls, composer;
let gameActive = false;
let gamePaused = false;
let glitchSequence = [];
const correctSequence = [0, 1, 2, 3, 4, 5];
let score = 0;
let level = 1;

// Éléments visuels
let buildings = [];
let obstacles = [];
let backgroundParticles = [];

// Snake
let snakeBody = [];
let snakeDirection = { x: 1, y: 0 };
let nextDirection = { x: 1, y: 0 };
const segmentSize = 1;
const gridSize = 40;
let moveSpeed = 150;
let speedMultiplier = 1.0;
let lastMoveTime = 0;

// Position de la nourriture
let foodPos = { x: 0, y: 0 };

// Object Pooling
const particlePool = [];
const trailPool = [];
const maxPoolSize = 500;

// Performance tracking
let lastParticleUpdate = 0;
const particleUpdateInterval = 50;
let lastBuildingUpdate = 0;
const buildingUpdateInterval = 100;

// ============================================
// LOADING
// ============================================

window.addEventListener('load', () => {
    simulateLoading();
});

function simulateLoading() {
    let progress = 0;
    const progressBar = document.getElementById('loadingProgress');
    const loadingScreen = document.getElementById('loading');
    
    const interval = setInterval(() => {
        progress += Math.random() * 15;
        if (progress >= 100) {
            progress = 100;
            clearInterval(interval);
            setTimeout(() => {
                loadingScreen.classList.add('hidden');
            }, 500);
        }
        progressBar.style.width = progress + '%';
    }, 200);
}

// ============================================
// SYSTÈME DE PARTICULES SOURIS
// ============================================

document.addEventListener('mousemove', (e) => {
    const glitchElements = document.querySelectorAll('.glitch-text:hover');
    if (glitchElements.length > 0 && Math.random() > 0.7) {
        createParticle(e.clientX, e.clientY);
    }
});

function createParticle(x, y) {
    const particle = document.createElement('div');
    particle.className = 'particle';
    particle.style.left = x + 'px';
    particle.style.top = y + 'px';
    document.body.appendChild(particle);

    const angle = Math.random() * Math.PI * 2;
    const distance = Math.random() * 100 + 50;
    const tx = x + Math.cos(angle) * distance;
    const ty = y + Math.sin(angle) * distance;

    setTimeout(() => {
        particle.style.transition = 'all 1s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
        particle.style.opacity = '0';
        particle.style.transform = `translate(${tx - x}px, ${ty - y}px) scale(0)`;
        setTimeout(() => particle.remove(), 1000);
    }, 10);
}

// ============================================
// ACTIVATION SECRÈTE
// ============================================

document.querySelectorAll('.glitch-text').forEach(element => {
    element.addEventListener('click', function() {
        const index = parseInt(this.getAttribute('data-index'));
        glitchSequence.push(index);
        
        this.style.color = '#ff00ff';
        this.style.textShadow = '0 0 20px #ff00ff';
        
        // Particules lors du clic
        const rect = this.getBoundingClientRect();
        for (let i = 0; i < 5; i++) {
            setTimeout(() => {
                createParticle(
                    rect.left + rect.width / 2,
                    rect.top + rect.height / 2
                );
            }, i * 50);
        }
        
        if (glitchSequence.length <= correctSequence.length) {
            const isCorrect = glitchSequence.every((val, idx) => val === correctSequence[idx]);
            
            if (!isCorrect) {
                document.body.style.animation = 'shake 0.3s';
                setTimeout(() => {
                    document.body.style.animation = '';
                    glitchSequence = [];
                    document.querySelectorAll('.glitch-text').forEach(el => {
                        el.style.color = '';
                        el.style.textShadow = '';
                    });
                }, 300);
            } else if (glitchSequence.length === correctSequence.length) {
                activateGame();
            }
        }
    });
});

// ============================================
// ACTIVATION DU JEU
// ============================================

function activateGame() {
    const mainSite = document.getElementById('mainSite');
    const canvas = document.getElementById('game-canvas');
    const gameUI = document.getElementById('gameUI');
    const scanlines = document.getElementById('scanlines');
    const miniMap = document.getElementById('miniMap');
    
    mainSite.style.opacity = '0';
    mainSite.style.transform = 'scale(1.2)';
    mainSite.style.filter = 'blur(20px)';
    
    setTimeout(() => {
        mainSite.style.display = 'none';
        canvas.classList.add('active');
        gameUI.classList.add('active');
        scanlines.classList.add('active');
        miniMap.classList.add('active');
        gameActive = true;
        initGame();
    }, 1500);
}

// ============================================
// INITIALISATION DU JEU
// ============================================

function initGame() {
    const canvas = document.getElementById('game-canvas');
    
    // Scène
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000515, 0.004);
    
    // Caméra
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 45, 45);
    camera.lookAt(0, 0, 0);
    
    // Renderer optimisé
    renderer = new THREE.WebGLRenderer({ 
        canvas: canvas, 
        antialias: true,
        alpha: true,
        powerPreference: "high-performance"
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Limite pour performance
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ReinhardToneMapping;
    renderer.toneMappingExposure = 1.5;
    
    // Contrôles OrbitControls
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 25;
    controls.maxDistance = 100;
    controls.maxPolarAngle = Math.PI / 2.1;
    controls.target.set(0, 0, 0);
    
    // Post-processing
    setupPostProcessing();
    
    // Création des éléments
    createHolographicGrid();
    createCyberpunkBuildings();
    createOptimizedParticles();
    createSnake();
    createFood();
    spawnObstacles();
    setupLighting();
    setupControls();
    
    // Lancement
    animate();
}

// ============================================
// POST-PROCESSING OPTIMISÉ
// ============================================

function setupPostProcessing() {
    composer = new THREE.EffectComposer(renderer);
    
    const renderPass = new THREE.RenderPass(scene, camera);
    composer.addPass(renderPass);
    
    // Bloom avec résolution réduite pour performance
    const bloomPass = new THREE.UnrealBloomPass(
        new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2),
        1.5,  // Strength
        0.4,  // Radius
        0.85  // Threshold
    );
    composer.addPass(bloomPass);
    
    // Glitch Pass occasionnel
    const glitchPass = new THREE.GlitchPass();
    glitchPass.goWild = false;
    composer.addPass(glitchPass);
    
    setInterval(() => {
        if (gameActive && Math.random() < 0.08) {
            glitchPass.goWild = true;
            setTimeout(() => glitchPass.goWild = false, 50);
        }
    }, 4000);
}

// ============================================
// GRILLE HOLOGRAPHIQUE
// ============================================

function createHolographicGrid() {
    const size = 100;
    const divisions = 50;
    
    // Grille principale cyan
    const gridHelper1 = new THREE.GridHelper(size, divisions, 0x00ffff, 0x0088ff);
    gridHelper1.material.opacity = 0.5;
    gridHelper1.material.transparent = true;
    scene.add(gridHelper1);
    
    // Grille secondaire magenta
    const gridHelper2 = new THREE.GridHelper(size, divisions, 0xff00ff, 0xaa00aa);
    gridHelper2.material.opacity = 0.25;
    gridHelper2.material.transparent = true;
    gridHelper2.position.y = -1;
    scene.add(gridHelper2);
    
    // Plan réfléchissant
    const planeGeometry = new THREE.PlaneGeometry(size, size);
    const planeMaterial = new THREE.MeshStandardMaterial({
        color: 0x001122,
        metalness: 0.9,
        roughness: 0.1,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide
    });
    const plane = new THREE.Mesh(planeGeometry, planeMaterial);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.1;
    plane.receiveShadow = true;
    scene.add(plane);
}

// ============================================
// BÂTIMENTS CYBERPUNK AVEC LOD
// ============================================

function createCyberpunkBuildings() {
    const buildingCount = 30; // Réduit pour performance
    const areaSize = 60;
    
    for (let i = 0; i < buildingCount; i++) {
        const x = (Math.random() - 0.5) * areaSize * 2;
        const z = (Math.random() - 0.5) * areaSize * 2;
        
        // Éviter la zone de jeu
        if (Math.abs(x) < 25 && Math.abs(z) < 25) continue;
        
        const height = Math.random() * 30 + 10;
        const width = Math.random() * 3 + 1;
        const depth = Math.random() * 3 + 1;
        
        const lod = new THREE.LOD();
        const color = Math.random() > 0.5 ? 0x00ffff : 0xff00ff;
        
        // Haute qualité (proche)
        const highGeometry = new THREE.BoxGeometry(width, height, depth, 2, 4, 2);
        const highMaterial = new THREE.MeshStandardMaterial({
            color: color,
            emissive: color,
            emissiveIntensity: 0.6,
            metalness: 0.8,
            roughness: 0.2
        });
        const highMesh = new THREE.Mesh(highGeometry, highMaterial);
        highMesh.castShadow = true;
        lod.addLevel(highMesh, 0);
        
        // Qualité moyenne
        const medGeometry = new THREE.BoxGeometry(width, height, depth);
        const medMesh = new THREE.Mesh(medGeometry, highMaterial);
        lod.addLevel(medMesh, 40);
        
        // Basse qualité (loin)
        const lowMaterial = new THREE.MeshBasicMaterial({ 
            color: color,
            fog: true
        });
        const lowMesh = new THREE.Mesh(medGeometry, lowMaterial);
        lod.addLevel(lowMesh, 80);
        
        lod.position.set(x, height / 2, z);
        scene.add(lod);
        
        buildings.push({
            mesh: lod,
            originalY: height / 2,
            pulseSpeed: Math.random() * 0.5 + 0.3,
            pulseOffset: Math.random() * Math.PI * 2
        });
    }
}

// ============================================
// PARTICULES OPTIMISÉES AVEC BUFFERG
// ============================================

function createOptimizedParticles() {
    const particleCount = 3000; // Réduit pour performance
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);
    
    for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 200;
        positions[i * 3 + 1] = Math.random() * 100;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 200;
        
        const color = Math.random() > 0.5 
            ? new THREE.Color(0x00ffff) 
            : new THREE.Color(0xff00ff);
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
        
        sizes[i] = Math.random() * 2 + 0.5;
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    
    const material = new THREE.PointsMaterial({
        size: 1,
        vertexColors: true,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        fog: true
    });
    
    const particleSystem = new THREE.Points(geometry, material);
    scene.add(particleSystem);
    backgroundParticles.push(particleSystem);
}

// ============================================
// ÉCLAIRAGE OPTIMISÉ
// ============================================

function setupLighting() {
    // Lumière ambiante
    const ambientLight = new THREE.AmbientLight(0x0088ff, 0.3);
    scene.add(ambientLight);
    
    // Lumière directionnelle (une seule pour performance)
    const directionalLight = new THREE.DirectionalLight(0x00ffff, 0.8);
    directionalLight.position.set(50, 100, 50);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 1024; // Réduit pour performance
    directionalLight.shadow.mapSize.height = 1024;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 500;
    directionalLight.shadow.camera.left = -50;
    directionalLight.shadow.camera.right = 50;
    directionalLight.shadow.camera.top = 50;
    directionalLight.shadow.camera.bottom = -50;
    scene.add(directionalLight);
    
    // Point lights stratégiques seulement
    const pointLight1 = new THREE.PointLight(0xff00ff, 1, 50);
    pointLight1.position.set(20, 10, 20);
    scene.add(pointLight1);
    
    const pointLight2 = new THREE.PointLight(0x00ffff, 1, 50);
    pointLight2.position.set(-20, 10, -20);
    scene.add(pointLight2);
}

// ============================================
// CRÉATION DU SNAKE
// ============================================

function createSnake() {
    snakeBody = [
        { x: 0, y: 0 },
        { x: -1, y: 0 },
        { x: -2, y: 0 }
    ];
    
    snake = new THREE.Group();
    snakeBody.forEach((segment, index) => {
        createSnakeSegment(segment.x, segment.y, index === 0);
    });
    scene.add(snake);
    updateLengthDisplay();
}

function createSnakeSegment(x, y, isHead) {
    const segmentGroup = new THREE.Group();
    
    // Corps du segment avec effet néon
    const geometry = new THREE.BoxGeometry(segmentSize * 0.9, segmentSize * 0.9, segmentSize * 0.9);
    const material = new THREE.MeshStandardMaterial({
        color: isHead ? 0x00ffff : 0x0088ff,
        emissive: isHead ? 0x00ffff : 0x0088ff,
        emissiveIntensity: isHead ? 1.2 : 0.8,
        metalness: 0.8,
        roughness: 0.2,
        transparent: true,
        opacity: 1
    });
    
    const cube = new THREE.Mesh(geometry, material);
    cube.castShadow = true;
    cube.receiveShadow = true;
    segmentGroup.add(cube);
    
    // Bordure lumineuse
    const edgesGeometry = new THREE.EdgesGeometry(geometry);
    const edgesMaterial = new THREE.LineBasicMaterial({ 
        color: 0x00ffff,
        transparent: true,
        opacity: 0.8
    });
    const edges = new THREE.LineSegments(edgesGeometry, edgesMaterial);
    segmentGroup.add(edges);
    
    segmentGroup.position.set(x * segmentSize, segmentSize / 2, y * segmentSize);
    snake.add(segmentGroup);
}

// ============================================
// CRÉATION DE LA NOURRITURE
// ============================================

function createFood() {
    do {
        foodPos.x = Math.floor(Math.random() * gridSize) - gridSize / 2;
        foodPos.y = Math.floor(Math.random() * gridSize) - gridSize / 2;
    } while (snakeBody.some(seg => seg.x === foodPos.x && seg.y === foodPos.y) ||
             obstacles.some(obs => obs.x === foodPos.x && obs.y === foodPos.y));
    
    const foodGroup = new THREE.Group();
    
    // Corps principal
    const geometry = new THREE.OctahedronGeometry(0.6, 0);
    const material = new THREE.MeshStandardMaterial({
        color: 0xff0088,
        emissive: 0xff0088,
        emissiveIntensity: 2,
        metalness: 0.9,
        roughness: 0.1
    });
    
    const foodMesh = new THREE.Mesh(geometry, material);
    foodGroup.add(foodMesh);
    
    // Anneau rotatif
    const ringGeometry = new THREE.TorusGeometry(0.8, 0.1, 8, 24);
    const ringMaterial = new THREE.MeshBasicMaterial({
        color: 0xff00ff,
        transparent: true,
        opacity: 0.6
    });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = Math.PI / 2;
    foodGroup.add(ring);
    foodGroup.userData.ring = ring;
    
    foodGroup.position.set(
        foodPos.x * segmentSize,
        0.8,
        foodPos.y * segmentSize
    );
    
    food = foodGroup;
    scene.add(food);
    updateMiniMap();
}

// ============================================
// OBSTACLES
// ============================================

function spawnObstacles() {
    obstacles = [];
    const obstacleCount = level * 2 + 3;
    
    for (let i = 0; i < obstacleCount; i++) {
        let x, y;
        let attempts = 0;
        
        do {
            x = Math.floor(Math.random() * (gridSize - 4)) - (gridSize / 2 - 2);
            y = Math.floor(Math.random() * (gridSize - 4)) - (gridSize / 2 - 2);
            attempts++;
        } while ((snakeBody.some(seg => seg.x === x && seg.y === y) ||
                  obstacles.some(obs => obs.x === x && obs.y === y) ||
                  (Math.abs(x) < 3 && Math.abs(y) < 3)) && attempts < 50);
        
        if (attempts >= 50) continue;
        
        const geometry = new THREE.BoxGeometry(segmentSize, segmentSize * 1.5, segmentSize);
        const material = new THREE.MeshStandardMaterial({
            color: 0xff3300,
            emissive: 0xff3300,
            emissiveIntensity: 1.5,
            metalness: 0.7,
            roughness: 0.3
        });
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x * segmentSize, segmentSize * 0.75, y * segmentSize);
        mesh.castShadow = true;
        scene.add(mesh);
        
        obstacles.push({ x, y, mesh });
    }
    
    updateMiniMap();
}

function clearObstacles() {
    obstacles.forEach(obs => scene.remove(obs.mesh));
    obstacles = [];
}

// ============================================
// MINI-MAP
// ============================================

function updateMiniMap() {
    const canvas = document.getElementById('mapCanvas');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const scale = 200 / gridSize;
    
    // Fond
    ctx.fillStyle = 'rgba(0, 10, 20, 0.95)';
    ctx.fillRect(0, 0, 200, 200);
    
    // Grille
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.2)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= gridSize; i++) {
        const pos = i * scale;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, 200);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(200, pos);
        ctx.stroke();
    }
    
    // Obstacles
    ctx.fillStyle = '#ff3300';
    ctx.shadowColor = '#ff3300';
    ctx.shadowBlur = 10;
    obstacles.forEach(obs => {
        const x = (obs.x + gridSize / 2) * scale;
        const y = (obs.y + gridSize / 2) * scale;
        ctx.fillRect(x - 2, y - 2, 4, 4);
    });
    
    // Nourriture
    ctx.fillStyle = '#ff0088';
    ctx.shadowColor = '#ff0088';
    ctx.shadowBlur = 15;
    const fx = (foodPos.x + gridSize / 2) * scale;
    const fy = (foodPos.y + gridSize / 2) * scale;
    ctx.beginPath();
    ctx.arc(fx, fy, 4, 0, Math.PI * 2);
    ctx.fill();
    
    // Snake
    ctx.fillStyle = '#00ffff';
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 15;
    snakeBody.forEach((seg, i) => {
        const x = (seg.x + gridSize / 2) * scale;
        const y = (seg.y + gridSize / 2) * scale;
        const size = i === 0 ? 5 : 3;
        ctx.fillRect(x - size/2, y - size/2, size, size);
    });
    
    ctx.shadowBlur = 0;
}

// ============================================
// CONTRÔLES
// ============================================

function setupControls() {
    document.addEventListener('keydown', (e) => {
        if (!gameActive && !gamePaused) return;
        
        // Pause
        if (e.key === 'Escape') {
            if (gamePaused) {
                resumeGame();
            } else {
                pauseGame();
            }
            return;
        }
        
        // Restart
        if (e.key === 'r' || e.key === 'R') {
            resetGame();
            return;
        }
        
        if (gamePaused) return;
        
        // Directions
        switch(e.key) {
            case 'ArrowUp':
            case 'w':
            case 'W':
                if (snakeDirection.y === 0) nextDirection = { x: 0, y: -1 };
                break;
            case 'ArrowDown':
            case 's':
            case 'S':
                if (snakeDirection.y === 0) nextDirection = { x: 0, y: 1 };
                break;
            case 'ArrowLeft':
            case 'a':
            case 'A':
                if (snakeDirection.x === 0) nextDirection = { x: -1, y: 0 };
                break;
            case 'ArrowRight':
            case 'd':
            case 'D':
                if (snakeDirection.x === 0) nextDirection = { x: 1, y: 0 };
                break;
        }
    });
}

// ============================================
// MOUVEMENT DU SNAKE
// ============================================

function moveSnake() {
    const currentTime = Date.now();
    if (currentTime - lastMoveTime < moveSpeed) return;
    
    lastMoveTime = currentTime;
    snakeDirection = { ...nextDirection };
    
    const head = snakeBody[0];
    const newHead = {
        x: head.x + snakeDirection.x,
        y: head.y + snakeDirection.y
    };
    
    // Collision avec les murs
    if (newHead.x < -gridSize/2 || newHead.x >= gridSize/2 ||
        newHead.y < -gridSize/2 || newHead.y >= gridSize/2) {
        gameOver();
        return;
    }
    
    // Collision avec obstacles
    if (obstacles.some(obs => obs.x === newHead.x && obs.y === newHead.y)) {
        gameOver();
        return;
    }
    
    // Auto-collision
    if (snakeBody.some(seg => seg.x === newHead.x && seg.y === newHead.y)) {
        gameOver();
        return;
    }
    
    snakeBody.unshift(newHead);
    
    // Traînée optimisée
    if (snakeBody.length > 1) {
        const tail = snakeBody[snakeBody.length - 1];
        createOptimizedTrail(tail.x, tail.y);
    }
    
    // Vérification nourriture
    if (newHead.x === foodPos.x && newHead.y === foodPos.y) {
        score += 10 * level;
        document.getElementById('score').textContent = String(score).padStart(4, '0');
        
        // Augmenter vitesse
        speedMultiplier = Math.min(3.0, speedMultiplier + 0.05);
        moveSpeed = Math.max(50, 150 / speedMultiplier);
        document.getElementById('speed').textContent = speedMultiplier.toFixed(1) + 'x';
        
        // Level up tous les 10 points
        if (score > 0 && score % 100 === 0) {
            levelUp();
        }
        
        createExplosion(food.position);
        createShockwave(food.position);
        scene.remove(food);
        createFood();
    } else {
        snakeBody.pop();
    }
    
    // Redessiner le serpent
    scene.remove(snake);
    snake = new THREE.Group();
    snakeBody.forEach((segment, index) => {
        createSnakeSegment(segment.x, segment.y, index === 0);
    });
    scene.add(snake);
    
    updateLengthDisplay();
    updateMiniMap();
}

// ============================================
// LEVEL UP
// ============================================

function levelUp() {
    level++;
    document.getElementById('level').textContent = String(level).padStart(2, '0');
    clearObstacles();
    spawnObstacles();
    cameraShake(1, 300);
}

// ============================================
// EFFETS VISUELS OPTIMISÉS
// ============================================

function createOptimizedTrail(x, y) {
    let trail = trailPool.pop();
    
    if (!trail) {
        const geometry = new THREE.PlaneGeometry(segmentSize * 0.8, segmentSize * 0.8);
        const material = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.3,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending
        });
        trail = new THREE.Mesh(geometry, material);
    }
    
    trail.position.set(x * segmentSize, 0.1, y * segmentSize);
    trail.rotation.x = -Math.PI / 2;
    trail.visible = true;
    trail.material.opacity = 0.4;
    scene.add(trail);
    
    let life = 1.0;
    function fade() {
        if (life <= 0) {
            scene.remove(trail);
            trail.visible = false;
            if (trailPool.length < maxPoolSize) {
                trailPool.push(trail);
            }
            return;
        }
        life -= 0.03;
        trail.material.opacity = life * 0.4;
        requestAnimationFrame(fade);
    }
    fade();
}

function createExplosion(position) {
    const particleCount = 30; // Réduit pour performance
    
    for (let i = 0; i < particleCount; i++) {
        let particle = particlePool.pop();
        
        if (!particle) {
            const geometry = new THREE.SphereGeometry(0.15, 6, 6);
            const material = new THREE.MeshBasicMaterial({
                color: Math.random() > 0.5 ? 0xff0088 : 0xff00ff,
                transparent: true,
                opacity: 1
            });
            particle = new THREE.Mesh(geometry, material);
        }
        
        particle.position.copy(position);
        particle.material.opacity = 1;
        particle.visible = true;
        
        particle.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 0.4,
            Math.random() * 0.4,
            (Math.random() - 0.5) * 0.4
        );
        
        scene.add(particle);
        animateParticle(particle);
    }
}

function animateParticle(particle) {
    let life = 1.0;
    
    function update() {
        if (life <= 0) {
            scene.remove(particle);
            particle.visible = false;
            if (particlePool.length < maxPoolSize) {
                particlePool.push(particle);
            }
            return;
        }
        
        particle.position.add(particle.velocity);
        particle.velocity.y -= 0.02;
        particle.velocity.multiplyScalar(0.96);
        
        life -= 0.02;
        particle.material.opacity = life;
        
        requestAnimationFrame(update);
    }
    
    update();
}

function createShockwave(position) {
    const geometry = new THREE.RingGeometry(0.1, 0.3, 32);
    const material = new THREE.MeshBasicMaterial({
        color: 0xff0088,
        transparent: true,
        opacity: 1.0,
        side: THREE.DoubleSide
    });
    
    const shockwave = new THREE.Mesh(geometry, material);
    shockwave.position.copy(position);
    shockwave.position.y = 0.1;
    shockwave.rotation.x = -Math.PI / 2;
    scene.add(shockwave);
    
    let scale = 1;
    let opacity = 1.0;
    
    function animate() {
        if (opacity <= 0) {
            scene.remove(shockwave);
            shockwave.geometry.dispose();
            shockwave.material.dispose();
            return;
        }
        
        scale += 0.5;
        opacity -= 0.02;
        
        shockwave.scale.set(scale, scale, 1);
        shockwave.material.opacity = opacity;
        
        requestAnimationFrame(animate);
    }
    
    animate();
}

// ============================================
// CAMERA SHAKE
// ============================================

function cameraShake(intensity = 0.5, duration = 200) {
    const originalPos = camera.position.clone();
    const startTime = Date.now();
    
    function shake() {
        const elapsed = Date.now() - startTime;
        if (elapsed < duration) {
            camera.position.x = originalPos.x + (Math.random() - 0.5) * intensity;
            camera.position.y = originalPos.y + (Math.random() - 0.5) * intensity;
            camera.position.z = originalPos.z + (Math.random() - 0.5) * intensity;
            requestAnimationFrame(shake);
        } else {
            camera.position.copy(originalPos);
        }
    }
    
    shake();
}

// ============================================
// PAUSE & MENUS
// ============================================

function pauseGame() {
    if (!gameActive) return;
    gamePaused = true;
    document.getElementById('pauseMenu').classList.add('active');
}

function resumeGame() {
    gamePaused = false;
    document.getElementById('pauseMenu').classList.remove('active');
}

function restartGame() {
    resumeGame();
    resetGame();
}

function quitGame() {
    location.reload();
}

// ============================================
// GAME OVER
// ============================================

function gameOver() {
    gameActive = false;
    
    let glitchCount = 0;
    const glitchInterval = setInterval(() => {
        snake.visible = !snake.visible;
        glitchCount++;
        
        if (glitchCount > 10) {
            clearInterval(glitchInterval);
            snake.visible = true;
            
            setTimeout(() => {
                alert(`╔═══════ GAME OVER ═══════╗\n\n` +
                      `FINAL SCORE: ${score}\n` +
                      `LENGTH: ${snakeBody.length}\n` +
                      `LEVEL: ${level}\n` +
                      `SPEED: ${speedMultiplier.toFixed(1)}x\n\n` +
                      `Press OK to restart`);
                resetGame();
            }, 300);
        }
    }, 100);
}

function resetGame() {
    score = 0;
    level = 1;
    speedMultiplier = 1.0;
    moveSpeed = 150;
    
    document.getElementById('score').textContent = '0000';
    document.getElementById('level').textContent = '01';
    document.getElementById('speed').textContent = '1.0x';
    
    snakeDirection = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };
    
    scene.remove(snake);
    scene.remove(food);
    clearObstacles();
    
    // Nettoyer les pools
    particlePool.forEach(p => {
        if (p.geometry) p.geometry.dispose();
        if (p.material) p.material.dispose();
    });
    particlePool.length = 0;
    
    trailPool.forEach(t => {
        if (t.geometry) t.geometry.dispose();
        if (t.material) t.material.dispose();
    });
    trailPool.length = 0;
    
    createSnake();
    createFood();
    spawnObstacles();
    gameActive = true;
}

// ============================================
// MISE À JOUR AFFICHAGE
// ============================================

function updateLengthDisplay() {
    document.getElementById('length').textContent = String(snakeBody.length).padStart(3, '0');
}

// ============================================
// BOUCLE D'ANIMATION PRINCIPALE
// ============================================

let time = 0;

function animate() {
    requestAnimationFrame(animate);
    
    if (!gameActive || gamePaused) {
        controls.update();
        composer.render();
        return;
    }
    
    time += 0.01;
    const now = Date.now();
    
    moveSnake();
    
    // Animation nourriture (toujours)
    if (food) {
        food.rotation.y += 0.04;
        const pulse = Math.sin(time * 4) * 0.2 + 1;
        food.scale.set(pulse, pulse, pulse);
        
        if (food.userData.ring) {
            food.userData.ring.rotation.z += 0.06;
            const ringPulse = Math.sin(time * 5) * 0.4 + 1;
            food.userData.ring.scale.set(ringPulse, ringPulse, 1);
        }
        
        food.position.y = 0.8 + Math.sin(time * 3) * 0.3;
    }
    
    // Animation obstacles
    obstacles.forEach(obs => {
        const pulse = Math.sin(time * 3) * 0.1 + 1;
        obs.mesh.scale.set(1, pulse, 1);
    });
    
    // Bâtiments (throttled)
    if (now - lastBuildingUpdate > buildingUpdateInterval) {
        buildings.forEach(building => {
            const pulse = Math.sin(time * building.pulseSpeed + building.pulseOffset) * 0.5 + building.originalY;
            building.mesh.position.y = pulse;
        });
        lastBuildingUpdate = now;
    }
    
    // Particules (throttled)
    if (now - lastParticleUpdate > particleUpdateInterval) {
        backgroundParticles.forEach(particleSystem => {
            particleSystem.rotation.y += 0.001;
            const positions = particleSystem.geometry.attributes.position.array;
            for (let i = 0; i < positions.length; i += 9) { // Skip some for performance
                positions[i + 1] += Math.sin(time + i) * 0.01;
            }
            particleSystem.geometry.attributes.position.needsUpdate = true;
        });
        lastParticleUpdate = now;
    }
    
    controls.update();
    composer.render();
}

// ============================================
// REDIMENSIONNEMENT
// ============================================

window.addEventListener('resize', () => {
    if (camera && renderer && composer) {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        composer.setSize(window.innerWidth, window.innerHeight);
    }
});
