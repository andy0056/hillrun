import Phaser from 'phaser';
import './style.css';
import { createGameConfig } from './config';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { GameOverScene } from './scenes/GameOverScene';
import { TutorialScene } from './scenes/TutorialScene';
import { ChaiStallScene } from './scenes/ChaiStallScene';
import { DevSabhaScene } from './scenes/DevSabhaScene';
import { inject } from '@vercel/analytics';

const game = new Phaser.Game(createGameConfig([BootScene, MenuScene, TutorialScene, GameScene, GameOverScene, ChaiStallScene, DevSabhaScene]));

// Initialize Vercel Web Analytics
inject();

// Expose game instance for debugging in development only
if ((import.meta as any).env?.DEV) {
  (window as unknown as Record<string, unknown>).__GAME__ = game;
}
