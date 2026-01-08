import Phaser from 'phaser'
import GameScene from './scenes/GameScene.js'

const config = {
  type: Phaser.AUTO,
  width: 800,
  height: 600,
  backgroundColor: '#87CEEB',
  parent: 'game',
  scene: [GameScene]
}

window.addEventListener('load', () => {
  new Phaser.Game(config)
})
