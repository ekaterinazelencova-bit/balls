import Phaser from 'phaser'

const PALETTE = [
  { key: 'red',  name: 'красных', color: 0xff4d4d },
  { key: 'green',name: 'зелёных', color: 0x66cc66 },
  { key: 'blue', name: 'синих',   color: 0x4d79ff },
  { key: 'yellow',name: 'жёлтых',  color: 0xffd24d }
]

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene')

    // configuration
    this.startTime = 30 // seconds
    this.penaltySeconds = 2
    this.gridCols = 3
    this.cellRadius = 36
    this.buttonsCount = Phaser.Math.Between(9, 12)
  }

  preload() {
    // No external images required — we'll draw circles
  }

  create() {
    // UI
    this.add.text(16, 8, 'Поймай шарик', { font: '26px Arial', fill: '#000' })

    this.score = 0
    this.scoreText = this.add.text(16, 42, 'Счёт: 0', { font: '20px Arial', fill: '#000' })

    this.remaining = this.startTime
    this.timeText = this.add.text(650, 16, `Время: ${this.remaining}s`, { font: '20px Arial', fill: '#000' })

    // Target color display
    this.target = Phaser.Utils.Array.GetRandom(PALETTE)
    this.targetText = this.add.text(300, 12, `Бей ${this.target.name}!`, { font: '22px Arial', fill: '#000' })
    this.targetBox = this.add.circle(420, 24, 12, this.target.color)

    // Grid setup (3 cols, rows depending on buttonsCount)
    this.gridCols = 3
    this.gridRows = Math.ceil(this.buttonsCount / this.gridCols)
    this.gridCells = []

    const gridWidth = this.gridCols * (this.cellRadius * 2 + 10) - 10
    const gridHeight = this.gridRows * (this.cellRadius * 2 + 10) - 10
    const startX = (800 - gridWidth) / 2 + this.cellRadius
    const startY = 120 + this.cellRadius

    for (let r = 0; r < this.gridRows; r++) {
      for (let c = 0; c < this.gridCols; c++) {
        if (this.gridCells.length >= this.buttonsCount) break
        const x = startX + c * (this.cellRadius * 2 + 10)
        const y = startY + r * (this.cellRadius * 2 + 10)
        this.gridCells.push({ x, y, occupied: false })
      }
    }

    // container for active buttons
    this.activeButtons = new Set()

    // Spawn loop: try to spawn a new button frequently
    this.spawnTimer = this.time.addEvent({
      delay: 350,
      callback: this.trySpawn,
      callbackScope: this,
      loop: true
    })

    // Game timer
    this.gameTimer = this.time.addEvent({
      delay: 1000,
      callback: this.onTick,
      callbackScope: this,
      loop: true
    })

    // Input handling: listen for gameobjectdown
    this.input.on('gameobjectdown', this.onButtonDown, this)

    // small message for penalties
    this.penaltyTweenText = this.add.text(400, 80, '', { font: '20px Arial', fill: '#ff0000' }).setOrigin(0.5)

    // simple sound via WebAudio (generated tones)
    this.playTone = (freq = 880, duration = 0.08) => {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext
        const ctx = new Ctx()
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        o.type = 'sine'
        o.frequency.value = freq
        g.gain.value = 0.08
        o.connect(g)
        g.connect(ctx.destination)
        o.start()
        o.stop(ctx.currentTime + duration)
      } catch (e) {
        // ignore on very old browsers
      }
    }

    // Start with a few spawns
    for (let i = 0; i < 3; i++) this.trySpawn()
  }

  trySpawn() {
    // limit simultaneous on-screen buttons
    if (this.activeButtons.size >= 6) return

    // pick a free cell
    const free = this.gridCells.filter(cell => !cell.occupied)
    if (!free.length) return
    const cell = Phaser.Utils.Array.GetRandom(free)
    this.spawnButton(cell)
  }

  spawnButton(cell) {
    cell.occupied = true

    const colorObj = Phaser.Utils.Array.GetRandom(PALETTE)
    const { x, y } = cell
    const radius = this.cellRadius

    // draw circle
    const g = this.add.graphics({ x: 0, y: 0 })
    g.fillStyle(colorObj.color, 1)
    g.fillCircle(x, y, radius)
    // white outline
    g.lineStyle(3, 0xffffff)
    g.strokeCircle(x, y, radius)

    // make interactive with circle hit area
    g.setInteractive(new Phaser.Geom.Circle(x, y, radius), Phaser.Geom.Circle.Contains)
    g.data = new Phaser.Data.DataManager(this)
    g.data.set('colorKey', colorObj.key)
    g.data.set('colorName', colorObj.name)
    g.data.set('cell', cell)

    // floating tween
    this.tweens.add({
      targets: g,
      y: `-=${6}`,
      ease: 'Sine.easeInOut',
      duration: 700,
      yoyo: true,
      repeat: -1
    })

    this.activeButtons.add(g)

    // lifespan
    const life = Phaser.Math.Between(500, 2000)
    g._lifeTimer = this.time.delayedCall(life, () => {
      this.removeButton(g)
    }, [], this)
  }

  onButtonDown(pointer, gameObject) {
    // ignore if already removed
    if (!this.activeButtons.has(gameObject)) return

    const colorKey = gameObject.data.get('colorKey')
    const colorName = gameObject.data.get('colorName')

    // destroy immediately
    if (gameObject._lifeTimer) gameObject._lifeTimer.remove(false)
    this.removeButton(gameObject)

    if (colorKey === this.target.key) {
      // correct
      this.score += 1
      this.scoreText.setText('Счёт: ' + this.score)
      this.playTone(1200, 0.06)
      // small reward: +0.5s
      this.remaining = Math.min(this.startTime, this.remaining + 0.5)
      this.showFloatingText(`+1`, gameObject.x, gameObject.y, '#00aa00')
    } else {
      // penalty
      this.score = Math.max(0, this.score - 1)
      this.scoreText.setText('Счёт: ' + this.score)
      this.playTone(200, 0.12)
      if (navigator.vibrate) navigator.vibrate(180)
      this.remaining = Math.max(0, this.remaining - this.penaltySeconds)
      this.showPenaltyMessage(`Ошибся: -${this.penaltySeconds}s`)
    }
  }

  removeButton(g) {
    if (!this.activeButtons.has(g)) return
    const cell = g.data.get('cell')
    cell.occupied = false
    g.destroy()
    this.activeButtons.delete(g)
  }

  onTick() {
    this.remaining = Math.max(0, Math.floor((this.remaining - 1) * 10) / 10)
    this.remaining -= 1
    // keep it to one decimal is okay but we show integer seconds
    this.timeText.setText(`Время: ${Math.max(0, Math.ceil(this.remaining))}s`)

    if (this.remaining <= 0) {
      this.gameOver()
    }
  }

  showFloatingText(text, x, y, color = '#000') {
    const t = this.add.text(x, y, text, { font: '18px Arial', fill: color }).setOrigin(0.5)
    this.tweens.add({ targets: t, y: y - 30, alpha: 0, duration: 700, onComplete: () => t.destroy() })
  }

  showPenaltyMessage(msg) {
    this.penaltyTweenText.setText(msg)
    this.tweens.killTweensOf(this.penaltyTweenText)
    this.penaltyTweenText.alpha = 1
    this.tweens.add({ targets: this.penaltyTweenText, alpha: 0, duration: 1200, delay: 300 })
  }

  gameOver() {
    // stop timers
    if (this.spawnTimer) this.spawnTimer.remove(false)
    if (this.gameTimer) this.gameTimer.remove(false)

    // remove active buttons
    this.activeButtons.forEach(b => {
      if (b._lifeTimer) b._lifeTimer.remove(false)
      b.destroy()
    })
    this.activeButtons.clear()

    this.add.rectangle(400, 300, 420, 240, 0x000000, 0.6)
    this.add.text(400, 260, 'Игра окончена', { font: '36px Arial', fill: '#fff' }).setOrigin(0.5)
    this.add.text(400, 310, `Счёт: ${this.score}`, { font: '26px Arial', fill: '#fff' }).setOrigin(0.5)

    // restart button
    const b = this.add.text(400, 360, 'Играть заново', { font: '20px Arial', fill: '#00ff00' }).setOrigin(0.5).setInteractive()
    b.on('pointerdown', () => this.scene.restart())
  }
}
