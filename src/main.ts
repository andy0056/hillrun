import Phaser from 'phaser';
import './style.css';
import { createGameConfig } from './config';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { GameOverScene } from './scenes/GameOverScene';
import { inject } from '@vercel/analytics';

const game = new Phaser.Game(createGameConfig([BootScene, MenuScene, GameScene, GameOverScene]));

// Initialize Vercel Web Analytics
inject({
  mode: (import.meta as any).env?.DEV ? 'development' : 'production',
});

// Expose game instance for debugging in development only
if ((import.meta as any).env?.DEV) {
  (window as unknown as Record<string, unknown>).__GAME__ = game;
}
